package handlers

import (
	"errors"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
	"shipment-admin/backend/internal/database"
	"shipment-admin/backend/internal/middleware"
	"shipment-admin/backend/internal/models"
)

func bad(c *gin.Context, status int, message string) { c.JSON(status, gin.H{"message": message}) }
func db() *gorm.DB                                   { return database.DB }
func parseID(c *gin.Context) (uint, bool) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		bad(c, 400, "ID không hợp lệ")
		return 0, false
	}
	return uint(id), true
}
func roleNames(roles []models.Role) []string {
	result := make([]string, 0, len(roles))
	for _, role := range roles {
		result = append(result, role.RoleName)
	}
	return result
}

func isGmailAddress(value string) bool {
	return strings.HasSuffix(strings.ToLower(strings.TrimSpace(value)), "@gmail.com")
}

func hasOpenShipperAssignments(tx *gorm.DB, userID uint) (bool, error) {
	var count int64
	err := tx.Table("shipments AS sh").
		Joins("JOIN orders o ON o.order_id = sh.order_id").
		Joins("JOIN order_statuses os ON os.status_id = o.status_id").
		Where("sh.shipper_id = ? AND os.status_code NOT IN ?", userID, []string{"DELIVERED", "FAILED", "CANCELLED"}).
		Count(&count).Error
	return count > 0, err
}

func assignRoles(tx *gorm.DB, user *models.User, names []string) error {
	if len(names) == 0 {
		return errors.New("Tài khoản phải có ít nhất một vai trò")
	}
	for _, name := range names {
		if name != "Admin" && name != "Shipper" {
			return errors.New("Chỉ hỗ trợ vai trò Admin và Shipper trong phạm vi hệ thống")
		}
	}
	var shipperProfileCount int64
	if err := tx.Model(&models.Shipper{}).Where("user_id = ?", user.UserID).Count(&shipperProfileCount).Error; err != nil {
		return err
	}
	if shipperProfileCount > 0 && !hasRole(names, "Shipper") {
		hasOpen, err := hasOpenShipperAssignments(tx, user.UserID)
		if err != nil {
			return err
		}
		if hasOpen {
			return errors.New("Không thể thu hồi quyền Shipper khi còn vận đơn chưa hoàn tất")
		}
	}
	if hasRole(names, "Shipper") && shipperProfileCount == 0 {
		return errors.New("Vui lòng tạo hồ sơ nhân viên vận chuyển tại mục quản lý nhân viên vận chuyển")
	}
	roles := make([]models.Role, 0, len(names))
	for _, name := range names {
		var role models.Role
		if err := tx.Where("role_name = ?", name).First(&role).Error; err != nil {
			return errors.New("Vai trò không tồn tại: " + name)
		}
		roles = append(roles, role)
	}
	return tx.Model(user).Association("Roles").Replace(roles)
}

func hashPassword(raw string) (string, error) {
	if len(raw) < 8 || len(raw) > 72 {
		return "", errors.New("Mật khẩu phải dài từ 8 đến 72 byte")
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(raw), bcrypt.DefaultCost)
	return string(hash), err
}

type LoginRequest struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
}

func Login(c *gin.Context) {
	var input LoginRequest
	if err := c.ShouldBindJSON(&input); err != nil {
		bad(c, 400, "Vui lòng nhập email và mật khẩu hợp lệ")
		return
	}
	var user models.User
	if err := db().Preload("Roles").Where("email = ?", strings.ToLower(strings.TrimSpace(input.Email))).First(&user).Error; err != nil {
		bad(c, 401, "Email hoặc mật khẩu không chính xác")
		return
	}
	if user.Status != "active" {
		bad(c, 403, "Tài khoản đã bị khóa hoặc ngừng hoạt động")
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(input.Password)) != nil {
		bad(c, 401, "Email hoặc mật khẩu không chính xác")
		return
	}
	roles := roleNames(user.Roles)
	if !hasRole(roles, "Admin") && !hasRole(roles, "Shipper") {
		bad(c, 403, "Tài khoản chưa được cấp quyền truy cập hệ thống")
		return
	}
	if hasRole(roles, "Shipper") && !hasRole(roles, "Admin") {
		var profileCount int64
		if err := db().Model(&models.Shipper{}).Where("user_id = ?", user.UserID).Count(&profileCount).Error; err != nil {
			bad(c, 500, "Không thể kiểm tra hồ sơ nhân viên vận chuyển")
			return
		}
		if profileCount == 0 {
			bad(c, 403, "Tài khoản chưa có hồ sơ nhân viên vận chuyển")
			return
		}
	}
	token, err := middleware.GenerateToken(user.UserID, user.Email, roles)
	if err != nil {
		bad(c, 500, "Không thể tạo phiên đăng nhập")
		return
	}
	c.JSON(200, gin.H{"token": token, "user": gin.H{
		"user_id": user.UserID, "full_name": user.FullName, "email": user.Email,
		"phone": user.Phone, "address": user.Address, "roles": user.Roles, "status": user.Status,
	}})
}
func Me(c *gin.Context) {
	id := c.GetUint("user_id")
	var user models.User
	if err := db().Preload("Roles").First(&user, id).Error; err != nil {
		bad(c, 404, "Không tìm thấy tài khoản")
		return
	}
	c.JSON(200, gin.H{"data": user})
}

func ListRoles(c *gin.Context) {
	var roles []models.Role
	if err := db().Where("role_name IN ?", []string{"Admin", "Shipper"}).Order("role_id ASC").Find(&roles).Error; err != nil {
		bad(c, 500, "Không thể tải vai trò")
		return
	}
	c.JSON(200, gin.H{"data": roles})
}

type UserInput struct {
	FullName string   `json:"full_name" binding:"required"`
	Email    string   `json:"email" binding:"required,email"`
	Phone    string   `json:"phone"`
	Password string   `json:"password"`
	Address  string   `json:"address"`
	Status   string   `json:"status" binding:"omitempty,oneof=active inactive"`
	Roles    []string `json:"roles"`
}

func ListUsers(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 10
	}
	q := strings.TrimSpace(c.Query("q"))
	query := db().Model(&models.User{}).Preload("Roles").Where("EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.role_id = ur.role_id WHERE ur.user_id = users.user_id AND r.role_name IN ?)", []string{"Admin", "Shipper"})
	if q != "" {
		like := "%" + q + "%"
		query = query.Where("full_name ILIKE ? OR email ILIKE ? OR phone ILIKE ?", like, like, like)
	}
	if status := c.Query("status"); status != "" {
		query = query.Where("status = ?", status)
	}
	if role := c.Query("role"); role != "" {
		query = query.Where("users.user_id IN (SELECT ur.user_id FROM user_roles ur JOIN roles r ON r.role_id=ur.role_id WHERE r.role_name=?)", role)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		bad(c, 500, "Không thể đếm tài khoản")
		return
	}
	var users []models.User
	if err := query.Order("user_id DESC").Offset((page - 1) * limit).Limit(limit).Find(&users).Error; err != nil {
		bad(c, 500, "Không thể tải danh sách tài khoản")
		return
	}
	c.JSON(200, gin.H{"data": users, "pagination": gin.H{"page": page, "limit": limit, "total": total}})
}
func CreateUser(c *gin.Context) {
	var input UserInput
	if err := c.ShouldBindJSON(&input); err != nil {
		bad(c, 400, "Dữ liệu tài khoản chưa hợp lệ")
		return
	}
	if !isGmailAddress(input.Email) {
		bad(c, 400, "Email tài khoản phải sử dụng địa chỉ @gmail.com")
		return
	}
	if len(input.Password) < 8 {
		bad(c, 400, "Mật khẩu phải có ít nhất 8 ký tự")
		return
	}
	hash, err := hashPassword(input.Password)
	if err != nil {
		bad(c, 500, "Không thể mã hóa mật khẩu")
		return
	}
	status := input.Status
	if status == "" {
		status = "active"
	}
	user := models.User{FullName: input.FullName, Email: strings.ToLower(strings.TrimSpace(input.Email)), Phone: input.Phone, Password: hash, Address: input.Address, Status: status}
	err = db().Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&user).Error; err != nil {
			return err
		}
		return assignRoles(tx, &user, input.Roles)
	})
	if err != nil {
		bad(c, 400, "Không thể tạo tài khoản. Email/số điện thoại có thể đã tồn tại hoặc vai trò không hợp lệ")
		return
	}
	db().Preload("Roles").First(&user, user.UserID)
	c.JSON(201, gin.H{"message": "Tạo tài khoản thành công", "data": user})
}
func UpdateUser(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var input UserInput
	if err := c.ShouldBindJSON(&input); err != nil {
		bad(c, 400, "Dữ liệu cập nhật chưa hợp lệ")
		return
	}
	if !isGmailAddress(input.Email) {
		bad(c, 400, "Email tài khoản phải sử dụng địa chỉ @gmail.com")
		return
	}
	if id == c.GetUint("user_id") && (input.Status == "inactive" || (input.Roles != nil && !hasRole(input.Roles, "Admin"))) {
		bad(c, 400, "Không thể tự khóa hoặc thu hồi quyền Admin của chính mình")
		return
	}
	var user models.User
	if err := db().Preload("Roles").First(&user, id).Error; err != nil {
		bad(c, 404, "Không tìm thấy tài khoản")
		return
	}
	if input.Status == "inactive" && hasRole(roleNames(user.Roles), "Shipper") {
		hasOpen, err := hasOpenShipperAssignments(db(), id)
		if err != nil {
			bad(c, 500, "Không thể kiểm tra vận đơn đang được phân công")
			return
		}
		if hasOpen {
			bad(c, 400, "Không thể khóa Shipper khi còn vận đơn chưa hoàn tất")
			return
		}
	}
	err := db().Transaction(func(tx *gorm.DB) error {
		updates := map[string]interface{}{"full_name": input.FullName, "email": strings.ToLower(strings.TrimSpace(input.Email)), "phone": input.Phone, "address": input.Address}
		if input.Status != "" {
			updates["status"] = input.Status
		}
		if input.Password != "" {
			if len(input.Password) < 8 {
				return errors.New("Mật khẩu phải có ít nhất 8 ký tự")
			}
			hash, e := hashPassword(input.Password)
			if e != nil {
				return e
			}
			updates["password"] = hash
		}
		if err := tx.Model(&user).Updates(updates).Error; err != nil {
			return err
		}
		if input.Roles != nil {
			return assignRoles(tx, &user, input.Roles)
		}
		return nil
	})
	if err != nil {
		bad(c, 400, "Không thể cập nhật. Kiểm tra dữ liệu, email, số điện thoại và vai trò.")
		return
	}
	db().Preload("Roles").First(&user, id)
	c.JSON(200, gin.H{"message": "Cập nhật tài khoản thành công", "data": user})
}
func UpdateUserStatus(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var input struct {
		Status string `json:"status" binding:"required,oneof=active inactive"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		bad(c, 400, "Trạng thái không hợp lệ")
		return
	}
	if id == c.GetUint("user_id") && input.Status == "inactive" {
		bad(c, 400, "Không thể tự khóa tài khoản đang đăng nhập")
		return
	}
	if input.Status == "inactive" {
		var account models.User
		if err := db().Preload("Roles").First(&account, id).Error; err == nil && hasRole(roleNames(account.Roles), "Shipper") {
			hasOpen, err := hasOpenShipperAssignments(db(), id)
			if err != nil {
				bad(c, 500, "Không thể kiểm tra vận đơn đang được phân công")
				return
			}
			if hasOpen {
				bad(c, 400, "Không thể khóa Shipper khi còn vận đơn chưa hoàn tất")
				return
			}
		}
	}
	result := db().Model(&models.User{}).Where("user_id = ?", id).Update("status", input.Status)
	if result.Error != nil {
		bad(c, 500, "Không thể cập nhật trạng thái")
		return
	}
	if result.RowsAffected == 0 {
		bad(c, 404, "Không tìm thấy tài khoản")
		return
	}
	c.JSON(200, gin.H{"message": "Cập nhật trạng thái tài khoản thành công"})
}

type ShipperInput struct {
	FullName       string `json:"full_name" binding:"required"`
	Email          string `json:"email" binding:"required,email"`
	Phone          string `json:"phone"`
	Password       string `json:"password"`
	Address        string `json:"address"`
	Area           string `json:"area"`
	VehiclePlate   string `json:"vehicle_plate"`
	IdentityNumber string `json:"identity_number" binding:"max=20"`
	Status         string `json:"status" binding:"omitempty,oneof=active inactive"`
	Notes          string `json:"notes"`
}
type ShipperDTO struct {
	ShipperID      uint   `json:"shipper_id"`
	UserID         uint   `json:"user_id"`
	FullName       string `json:"full_name"`
	Email          string `json:"email"`
	Phone          string `json:"phone"`
	Address        string `json:"address"`
	Area           string `json:"area"`
	VehiclePlate   string `json:"vehicle_plate"`
	IdentityNumber string `json:"identity_number"`
	Status         string `json:"status" binding:"omitempty,oneof=active inactive"`
	Notes          string `json:"notes"`
}

func shipperDTO(s models.Shipper) ShipperDTO {
	return ShipperDTO{
		ShipperID: s.ShipperID, UserID: s.UserID, FullName: s.User.FullName,
		Email: s.User.Email, Phone: s.User.Phone, Address: s.User.Address,
		Area: s.Area, VehiclePlate: s.VehiclePlate, IdentityNumber: s.IdentityNumber,
		Status: s.User.Status, Notes: s.Notes,
	}
}
func ListShippers(c *gin.Context) {
	var rows []models.Shipper
	q := strings.TrimSpace(c.Query("q"))
	query := db().Preload("User")
	if q != "" {
		like := "%" + q + "%"
		query = query.Joins("JOIN users ON users.user_id = shippers.user_id").Where("users.full_name ILIKE ? OR users.email ILIKE ? OR users.phone ILIKE ? OR shippers.area ILIKE ?", like, like, like, like)
	}
	if err := query.Order("shipper_id DESC").Find(&rows).Error; err != nil {
		bad(c, 500, "Không thể tải danh sách nhân viên vận chuyển")
		return
	}
	out := make([]ShipperDTO, 0, len(rows))
	for _, r := range rows {
		out = append(out, shipperDTO(r))
	}
	c.JSON(200, gin.H{"data": out})
}
func CreateShipper(c *gin.Context) {
	var in ShipperInput
	if err := c.ShouldBindJSON(&in); err != nil {
		bad(c, 400, "Dữ liệu nhân viên vận chuyển chưa hợp lệ")
		return
	}
	if !isGmailAddress(in.Email) {
		bad(c, 400, "Email nhân viên phải sử dụng địa chỉ @gmail.com")
		return
	}
	if len(in.Password) < 8 {
		bad(c, 400, "Mật khẩu phải có ít nhất 8 ký tự")
		return
	}
	hash, err := hashPassword(in.Password)
	if err != nil {
		bad(c, 500, "Không thể mã hóa mật khẩu")
		return
	}
	status := in.Status
	if status == "" {
		status = "active"
	}
	var shipper models.Shipper
	err = db().Transaction(func(tx *gorm.DB) error {
		u := models.User{FullName: in.FullName, Email: strings.ToLower(strings.TrimSpace(in.Email)), Phone: in.Phone, Password: hash, Address: in.Address, Status: status}
		if e := tx.Create(&u).Error; e != nil {
			return e
		}
		shipper = models.Shipper{UserID: u.UserID, Area: in.Area, VehiclePlate: in.VehiclePlate, IdentityNumber: strings.TrimSpace(in.IdentityNumber), Notes: in.Notes}
		if e := tx.Create(&shipper).Error; e != nil {
			return e
		}
		return assignRoles(tx, &u, []string{"Shipper"})
	})
	if err != nil {
		bad(c, 400, "Không thể tạo nhân viên vận chuyển. Email, số điện thoại hoặc CCCD/CMND có thể đã tồn tại")
		return
	}
	db().Preload("User").First(&shipper, shipper.ShipperID)
	c.JSON(201, gin.H{"message": "Tạo nhân viên vận chuyển thành công", "data": shipperDTO(shipper)})
}
func UpdateShipper(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var in ShipperInput
	if err := c.ShouldBindJSON(&in); err != nil {
		bad(c, 400, "Dữ liệu cập nhật chưa hợp lệ")
		return
	}
	if !isGmailAddress(in.Email) {
		bad(c, 400, "Email nhân viên phải sử dụng địa chỉ @gmail.com")
		return
	}
	var s models.Shipper
	if err := db().First(&s, id).Error; err != nil {
		bad(c, 404, "Không tìm thấy nhân viên vận chuyển")
		return
	}
	if s.UserID == c.GetUint("user_id") && in.Status == "inactive" {
		bad(c, 400, "Không thể tự khóa tài khoản đang đăng nhập")
		return
	}
	if in.Status == "inactive" {
		hasOpen, err := hasOpenShipperAssignments(db(), s.UserID)
		if err != nil {
			bad(c, 500, "Không thể kiểm tra vận đơn đang được phân công")
			return
		}
		if hasOpen {
			bad(c, 400, "Không thể khóa Shipper khi còn vận đơn chưa hoàn tất")
			return
		}
	}
	err := db().Transaction(func(tx *gorm.DB) error {
		updates := map[string]interface{}{"full_name": in.FullName, "email": strings.ToLower(strings.TrimSpace(in.Email)), "phone": in.Phone, "address": in.Address}
		if in.Status != "" {
			updates["status"] = in.Status
		}
		if in.Password != "" {
			h, e := hashPassword(in.Password)
			if e != nil {
				return e
			}
			updates["password"] = h
		}
		if e := tx.Model(&models.User{}).Where("user_id = ?", s.UserID).Updates(updates).Error; e != nil {
			return e
		}
		return tx.Model(&s).Updates(map[string]interface{}{"area": in.Area, "vehicle_plate": in.VehiclePlate, "identity_number": strings.TrimSpace(in.IdentityNumber), "notes": in.Notes}).Error
	})
	if err != nil {
		bad(c, 400, "Không thể cập nhật nhân viên vận chuyển")
		return
	}
	db().Preload("User").First(&s, id)
	c.JSON(200, gin.H{"message": "Cập nhật nhân viên vận chuyển thành công", "data": shipperDTO(s)})
}
func UpdateShipperStatus(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var in struct {
		Status string `json:"status" binding:"required,oneof=active inactive"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		bad(c, 400, "Trạng thái không hợp lệ")
		return
	}
	var s models.Shipper
	if err := db().First(&s, id).Error; err != nil {
		bad(c, 404, "Không tìm thấy nhân viên vận chuyển")
		return
	}
	if s.UserID == c.GetUint("user_id") && in.Status == "inactive" {
		bad(c, 400, "Không thể tự khóa tài khoản đang đăng nhập")
		return
	}
	if in.Status == "inactive" {
		hasOpen, err := hasOpenShipperAssignments(db(), s.UserID)
		if err != nil {
			bad(c, 500, "Không thể kiểm tra vận đơn đang được phân công")
			return
		}
		if hasOpen {
			bad(c, 400, "Không thể khóa Shipper khi còn vận đơn chưa hoàn tất")
			return
		}
	}
	if err := db().Model(&models.User{}).Where("user_id = ?", s.UserID).Update("status", in.Status).Error; err != nil {
		bad(c, 500, "Không thể cập nhật trạng thái")
		return
	}
	c.JSON(200, gin.H{"message": "Cập nhật trạng thái nhân viên vận chuyển thành công"})
}

// DeleteShipper removes a shipper from the active roster without breaking historical records.
// Admin accounts retain their active account and Admin role. Other accounts with
// history are disabled and preserved; unreferenced accounts can be hard-deleted.
func DeleteShipper(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}

	message := "Đã xóa nhân viên vận chuyển thành công"
	err := db().Transaction(func(tx *gorm.DB) error {
		var shipper models.Shipper
		if err := tx.First(&shipper, id).Error; err != nil {
			return err
		}

		var user models.User
		if err := tx.Preload("Roles").First(&user, shipper.UserID).Error; err != nil {
			return err
		}
		isAdmin := hasRole(roleNames(user.Roles), "Admin")
		if user.UserID == c.GetUint("user_id") && !isAdmin {
			return errors.New("Không thể tự khóa hoặc thu hồi quyền Admin của chính mình")
		}

		hasOpen, err := hasOpenShipperAssignments(tx, user.UserID)
		if err != nil {
			return err
		}
		if hasOpen {
			return errors.New("Không thể xóa nhân viên khi còn vận đơn chưa hoàn tất. Vui lòng hoàn tất hoặc xử lý các đơn đang giao trước")
		}

		// Check all user foreign-key references that must remain valid for audit/history.
		references := []struct {
			table  string
			column string
		}{
			{table: "shipments", column: "shipper_id"},
			{table: "shipment_tracking_events", column: "scanned_by"},
			{table: "order_status_history", column: "changed_by"},
			{table: "warehouse_staff", column: "user_id"},
			{table: "inventory_transactions", column: "performed_by"},
			{table: "orders", column: "customer_id"},
			{table: "shops", column: "user_id"},
		}

		var hasHistory bool
		for _, ref := range references {
			var count int64
			if err := tx.Table(ref.table).Where(ref.column+" = ?", user.UserID).Count(&count).Error; err != nil {
				return err
			}
			if count > 0 {
				hasHistory = true
				break
			}
		}

		var shipperRole models.Role
		if err := tx.Where("role_name = ?", "Shipper").First(&shipperRole).Error; err != nil {
			return err
		}

		if hasHistory || isAdmin {
			// Preserve the user row for old shipments/tracking events, but remove
			// personal shipper details before soft-deleting the profile.
			if err := tx.Model(&shipper).Updates(map[string]interface{}{
				"identity_number": "",
				"vehicle_plate":   "",
				"area":            "",
				"notes":           "",
			}).Error; err != nil {
				return err
			}
			if err := tx.Delete(&shipper).Error; err != nil {
				return err
			}
			if err := tx.Model(&user).Association("Roles").Delete(&shipperRole); err != nil {
				return err
			}
			if isAdmin {
				message = "Đã xóa hồ sơ Shipper khỏi danh sách. Tài khoản Quản trị viên vẫn được giữ nguyên"
			} else {
				archivedEmail := "archived-shipper-" + strconv.FormatUint(uint64(user.UserID), 10) + "@deleted.invalid"
				if err := tx.Model(&models.User{}).Where("user_id = ?", user.UserID).Updates(map[string]interface{}{
					"status":  "inactive",
					"email":   archivedEmail,
					"phone":   "",
					"address": "",
				}).Error; err != nil {
					return err
				}
				message = "Đã xóa hồ sơ khỏi danh sách. Tài khoản đã bị khóa, thông tin liên hệ được ẩn và lịch sử vận đơn được giữ nguyên"
			}
			return nil
		}

		// No operational references exist, so the account can be fully removed.
		if err := tx.Model(&user).Association("Roles").Clear(); err != nil {
			return err
		}
		if err := tx.Unscoped().Delete(&shipper).Error; err != nil {
			return err
		}
		if err := tx.Delete(&user).Error; err != nil {
			return err
		}
		return nil
	})

	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			bad(c, 404, "Không tìm thấy nhân viên vận chuyển")
			return
		}
		if strings.Contains(err.Error(), "vận đơn chưa hoàn tất") {
			bad(c, 409, err.Error())
			return
		}
		bad(c, 400, "Không thể xóa nhân viên vận chuyển. Dữ liệu liên quan chưa được thay đổi")
		return
	}

	c.JSON(200, gin.H{"message": message})
}
