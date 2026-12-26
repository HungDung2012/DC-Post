package handlers

import (
	"errors"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"shipment-admin/backend/internal/database"
	"shipment-admin/backend/internal/middleware"
	"shipment-admin/backend/internal/models"
)

var staffRoles = []string{"Admin", "Shipper", "WarehouseStaff"}

const invalidPhoneMessage = "Số điện thoại không hợp lệ (chỉ gồm 9 đến 15 chữ số)"

var (
	phonePattern                 = regexp.MustCompile(`^[0-9]{9,15}$`)
	errLastActiveAdmin           = errors.New("Không thể khóa, xóa hoặc gỡ quyền Quản trị viên cuối cùng đang hoạt động")
	errShipperHasOrders          = errors.New("Không thể khóa Shipper khi còn vận đơn chưa hoàn tất")
	errShipperLookup             = errors.New("Không thể kiểm tra vận đơn đang được phân công")
	errStaffOpenAssignments      = errors.New("Không thể xóa nhân viên khi còn vận đơn chưa hoàn tất. Vui lòng hoàn tất hoặc xử lý các đơn đang giao trước")
	errStaffWarehouseAssignments = errors.New("Không thể xóa nhân viên khi vẫn đang được phân công vào kho. Vui lòng gỡ nhân viên khỏi kho trước")
)

func isValidPhone(value string, required bool) bool {
	value = strings.TrimSpace(value)
	if value == "" {
		return !required
	}
	return phonePattern.MatchString(value)
}

func activeAdmins(tx *gorm.DB) *gorm.DB {
	return tx.Model(&models.User{}).Where("staff_accounts.status = ?", "active").Where(`EXISTS (
		SELECT 1 FROM staff_account_roles ur JOIN staff_roles r ON r.role_id = ur.role_id
		WHERE ur.user_id = staff_accounts.user_id AND r.role_name = ?
	)`, "Admin")
}

func isActiveAdmin(user *models.User) bool {
	return user.Status == "active" && hasRole(roleNames(user.Roles), "Admin")
}

func isLastActiveAdmin(tx *gorm.DB, user *models.User) (bool, error) {
	if !isActiveAdmin(user) {
		return false, nil
	}
	var otherAdmins int64
	err := activeAdmins(tx).Where("staff_accounts.user_id <> ?", user.UserID).Count(&otherAdmins).Error
	return otherAdmins == 0, err
}

func loadStaffForChange(tx *gorm.DB, id uint) (models.User, error) {
	var user models.User
	err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Preload("Roles").First(&user, id).Error
	return user, err
}

func protectLastAdmin(tx *gorm.DB, user *models.User) error {
	if !isActiveAdmin(user) {
		return nil
	}
	// Serialize reductions in the active Admin count across server instances.
	var adminRole models.Role
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("role_name = ?", "Admin").Take(&adminRole).Error; err != nil {
		return err
	}
	last, err := isLastActiveAdmin(tx, user)
	if err != nil {
		return err
	}
	if last {
		return errLastActiveAdmin
	}
	return nil
}

func checkShipperDeactivation(tx *gorm.DB, userID uint) error {
	hasOpen, err := hasOpenShipperAssignments(tx, userID)
	if err != nil {
		return errShipperLookup
	}
	if hasOpen {
		return errShipperHasOrders
	}
	return nil
}

func staffChangeError(c *gin.Context, err error, fallbackStatus int, fallbackMessage string) {
	switch {
	case errors.Is(err, errLastActiveAdmin):
		bad(c, 409, errLastActiveAdmin.Error())
	case errors.Is(err, errShipperHasOrders):
		bad(c, 400, errShipperHasOrders.Error())
	case errors.Is(err, errShipperLookup):
		bad(c, 500, errShipperLookup.Error())
	case errors.Is(err, gorm.ErrRecordNotFound):
		bad(c, 404, "Không tìm thấy tài khoản")
	default:
		bad(c, fallbackStatus, fallbackMessage)
	}
}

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
	refs, err := warehouseReferences(tx.Statement.Context, userID)
	return refs.OpenAssignments > 0, err
}

func assignRoles(tx *gorm.DB, user *models.User, names []string) error {
	if len(names) == 0 {
		return errors.New("Tài khoản phải có ít nhất một vai trò")
	}
	for _, name := range names {
		if !hasRole(staffRoles, name) {
			return errors.New("Chỉ hỗ trợ vai trò Admin, Shipper và WarehouseStaff trong phạm vi hệ thống")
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
	if !slices.ContainsFunc(roles, func(role string) bool { return hasRole(staffRoles, role) }) {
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
func Logout(c *gin.Context) {
	if slices.Contains(c.GetStringSlice("roles"), "Shipper") {
		if err := stopShipperLocation(c.Request.Context(), c.GetUint("user_id")); err != nil {
			bad(c, 503, "Chưa thể dừng chia sẻ vị trí. Vui lòng thử lại sau.")
			return
		}
	}
	c.JSON(200, gin.H{"message": "Đã đăng xuất"})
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
	if err := db().Where("role_name IN ?", staffRoles).Order("role_id ASC").Find(&roles).Error; err != nil {
		bad(c, 500, "Không thể tải vai trò")
		return
	}
	c.JSON(200, gin.H{"data": roles})
}

type UserInput struct {
	FullName       string   `json:"full_name" binding:"required"`
	Email          string   `json:"email" binding:"required,email"`
	Phone          string   `json:"phone"`
	Password       string   `json:"password"`
	Address        string   `json:"address"`
	Status         string   `json:"status" binding:"omitempty,oneof=active inactive"`
	Roles          []string `json:"roles"`
	Area           string   `json:"area"`
	VehiclePlate   string   `json:"vehicle_plate"`
	IdentityNumber string   `json:"identity_number" binding:"max=20"`
	Notes          string   `json:"notes"`
}

func (input UserInput) shipperProfile(userID uint) models.Shipper {
	return models.Shipper{
		UserID: userID, Area: strings.TrimSpace(input.Area), VehiclePlate: strings.TrimSpace(input.VehiclePlate),
		IdentityNumber: strings.TrimSpace(input.IdentityNumber), Notes: strings.TrimSpace(input.Notes),
	}
}

type updateUserInput struct {
	UserInput
	Area           *string `json:"area"`
	VehiclePlate   *string `json:"vehicle_plate"`
	IdentityNumber *string `json:"identity_number" binding:"omitempty,max=20"`
	Notes          *string `json:"notes"`
}

func trimmedProfileValue(input *string, existing string) string {
	if input == nil {
		return existing
	}
	return strings.TrimSpace(*input)
}

func saveUserShipperProfile(tx *gorm.DB, userID uint, input updateUserInput) error {
	var existing models.Shipper
	err := tx.Unscoped().Where("user_id = ?", userID).First(&existing).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	existing.UserID = userID
	existing.Area = trimmedProfileValue(input.Area, existing.Area)
	existing.VehiclePlate = trimmedProfileValue(input.VehiclePlate, existing.VehiclePlate)
	existing.IdentityNumber = trimmedProfileValue(input.IdentityNumber, existing.IdentityNumber)
	existing.Notes = trimmedProfileValue(input.Notes, existing.Notes)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return tx.Create(&existing).Error
	}
	fields := map[string]interface{}{
		"area": existing.Area, "vehicle_plate": existing.VehiclePlate,
		"identity_number": existing.IdentityNumber, "notes": existing.Notes,
	}
	if existing.DeletedAt.Valid {
		fields["deleted_at"] = nil
	}
	return tx.Unscoped().Model(&existing).Updates(fields).Error
}

type staffListItem struct {
	models.User
	Area           string `json:"area"`
	VehiclePlate   string `json:"vehicle_plate"`
	IdentityNumber string `json:"identity_number"`
	Notes          string `json:"notes"`
	IsLastAdmin    bool   `json:"is_last_admin"`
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
	query := db().Model(&models.User{}).Preload("Roles").Where("EXISTS (SELECT 1 FROM staff_account_roles ur JOIN staff_roles r ON r.role_id = ur.role_id WHERE ur.user_id = staff_accounts.user_id AND r.role_name IN ?)", staffRoles)
	if q != "" {
		like := "%" + q + "%"
		query = query.Where("full_name ILIKE ? OR email ILIKE ? OR phone ILIKE ?", like, like, like)
	}
	if status := c.Query("status"); status != "" {
		query = query.Where("status = ?", status)
	}
	if role := c.Query("role"); role != "" {
		query = query.Where("staff_accounts.user_id IN (SELECT ur.user_id FROM staff_account_roles ur JOIN staff_roles r ON r.role_id=ur.role_id WHERE r.role_name=?)", role)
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
	var activeAdminCount int64
	if err := activeAdmins(db()).Count(&activeAdminCount).Error; err != nil {
		bad(c, 500, "Không thể đếm tài khoản Quản trị viên đang hoạt động")
		return
	}
	profiles := make(map[uint]models.Shipper, len(users))
	if len(users) > 0 {
		ids := make([]uint, 0, len(users))
		for _, user := range users {
			ids = append(ids, user.UserID)
		}
		var shippers []models.Shipper
		if err := db().Where("user_id IN ?", ids).Find(&shippers).Error; err != nil {
			bad(c, 500, "Không thể tải hồ sơ nhân viên vận chuyển")
			return
		}
		for _, shipper := range shippers {
			profiles[shipper.UserID] = shipper
		}
	}
	items := make([]staffListItem, 0, len(users))
	for _, user := range users {
		profile := profiles[user.UserID]
		items = append(items, staffListItem{
			User: user, Area: profile.Area, VehiclePlate: profile.VehiclePlate,
			IdentityNumber: profile.IdentityNumber, Notes: profile.Notes,
			IsLastAdmin: activeAdminCount == 1 && isActiveAdmin(&user),
		})
	}
	c.JSON(200, gin.H{
		"data": items, "pagination": gin.H{"page": page, "limit": limit, "total": total},
		"active_admin_count": activeAdminCount,
	})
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
	if !isValidPhone(input.Phone, false) {
		bad(c, 400, invalidPhoneMessage)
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
	user := models.User{FullName: input.FullName, Email: strings.ToLower(strings.TrimSpace(input.Email)), Phone: strings.TrimSpace(input.Phone), Password: hash, Address: input.Address, Status: status}
	err = db().WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&user).Error; err != nil {
			return err
		}
		if hasRole(input.Roles, "Shipper") {
			profile := input.shipperProfile(user.UserID)
			if err := tx.Create(&profile).Error; err != nil {
				return err
			}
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
	var input updateUserInput
	if err := c.ShouldBindJSON(&input); err != nil {
		bad(c, 400, "Dữ liệu cập nhật chưa hợp lệ")
		return
	}
	if !isGmailAddress(input.Email) {
		bad(c, 400, "Email tài khoản phải sử dụng địa chỉ @gmail.com")
		return
	}
	if !isValidPhone(input.Phone, false) {
		bad(c, 400, invalidPhoneMessage)
		return
	}
	removingAdmin := input.Status == "inactive" || (input.Roles != nil && !hasRole(input.Roles, "Admin"))
	if id == c.GetUint("user_id") && removingAdmin {
		bad(c, 400, "Không thể tự khóa hoặc thu hồi quyền Admin của chính mình")
		return
	}
	var user models.User
	err := db().WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		var err error
		user, err = loadStaffForChange(tx, id)
		if err != nil {
			return err
		}
		if removingAdmin {
			if err := protectLastAdmin(tx, &user); err != nil {
				return err
			}
		}
		if input.Status == "inactive" && hasRole(roleNames(user.Roles), "Shipper") {
			if err := checkShipperDeactivation(tx, id); err != nil {
				return err
			}
		}
		updates := map[string]interface{}{"full_name": input.FullName, "email": strings.ToLower(strings.TrimSpace(input.Email)), "phone": strings.TrimSpace(input.Phone), "address": input.Address}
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
		if err := tx.Model(&user).Omit(clause.Associations).Updates(updates).Error; err != nil {
			return err
		}
		if input.Roles == nil {
			return nil
		}
		keepsShipper := hasRole(input.Roles, "Shipper")
		if keepsShipper {
			if err := saveUserShipperProfile(tx, id, input); err != nil {
				return err
			}
		}
		if err := assignRoles(tx, &user, input.Roles); err != nil {
			return err
		}
		if !keepsShipper {
			return tx.Where("user_id = ?", id).Delete(&models.Shipper{}).Error
		}
		return nil
	})
	if err != nil {
		staffChangeError(c, err, 400, "Không thể cập nhật. Kiểm tra dữ liệu, email, số điện thoại và vai trò.")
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
	err := db().WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		inactive := input.Status == "inactive"
		user, err := loadStaffForChange(tx, id)
		if err != nil {
			return err
		}
		if inactive {
			if err := protectLastAdmin(tx, &user); err != nil {
				return err
			}
			if hasRole(roleNames(user.Roles), "Shipper") {
				if err := checkShipperDeactivation(tx, id); err != nil {
					return err
				}
			}
		}
		return tx.Model(&user).Omit(clause.Associations).Update("status", input.Status).Error
	})
	if err != nil {
		staffChangeError(c, err, 500, "Không thể cập nhật trạng thái")
		return
	}
	c.JSON(200, gin.H{"message": "Cập nhật trạng thái tài khoản thành công"})
}

func DeleteUser(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	if id == c.GetUint("user_id") {
		bad(c, 400, "Không thể tự xóa tài khoản đang đăng nhập")
		return
	}
	message := "Đã xóa tài khoản nhân viên"
	err := db().WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		user, err := loadStaffForChange(tx, id)
		if err != nil {
			return err
		}
		if err := protectLastAdmin(tx, &user); err != nil {
			return err
		}
		refs, err := warehouseReferences(tx.Statement.Context, id)
		if err != nil {
			return errShipperLookup
		}
		if refs.OpenAssignments > 0 {
			return errStaffOpenAssignments
		}
		if refs.WarehouseAssignments > 0 {
			return errStaffWarehouseAssignments
		}
		if err := tx.Model(&user).Association("Roles").Clear(); err != nil {
			return err
		}
		if !refs.HasHistory {
			if err := tx.Unscoped().Where("user_id = ?", id).Delete(&models.Shipper{}).Error; err != nil {
				return err
			}
			return tx.Delete(&user).Error
		}
		if err := tx.Unscoped().Model(&models.Shipper{}).Where("user_id = ?", id).Updates(map[string]interface{}{
			"area": "", "vehicle_plate": "", "identity_number": "", "notes": "",
		}).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", id).Delete(&models.Shipper{}).Error; err != nil {
			return err
		}
		message = "Đã lưu trữ tài khoản nhân viên và giữ lịch sử vận đơn"
		return tx.Model(&user).Updates(map[string]interface{}{
			"status": "inactive", "email": "archived-user-" + strconv.FormatUint(uint64(id), 10) + "@deleted.invalid",
			"phone": "", "address": "",
		}).Error
	})
	switch {
	case err == nil:
		c.JSON(200, gin.H{"message": message})
	case errors.Is(err, errLastActiveAdmin):
		bad(c, 409, "Không thể xóa tài khoản Quản trị viên cuối cùng đang hoạt động")
	case errors.Is(err, errStaffOpenAssignments), errors.Is(err, errStaffWarehouseAssignments):
		bad(c, 409, err.Error())
	default:
		staffChangeError(c, err, 500, "Không thể xóa tài khoản nhân viên")
	}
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
	listShippers(c, false)
}

func ListStaffShippers(c *gin.Context) {
	listShippers(c, true)
}

func activeShippers(query *gorm.DB) *gorm.DB {
	return query.Joins("JOIN staff_accounts ON staff_accounts.user_id = shippers.user_id").
		Where("staff_accounts.status = ?", "active").
		Where(`EXISTS (SELECT 1 FROM staff_account_roles
			JOIN staff_roles ON staff_roles.role_id = staff_account_roles.role_id
			WHERE staff_account_roles.user_id = shippers.user_id AND staff_roles.role_name = ?)`, "Shipper")
}

func listShippers(c *gin.Context, activeOnly bool) {
	var rows []models.Shipper
	q := strings.TrimSpace(c.Query("q"))
	query := db().WithContext(c.Request.Context()).Preload("User")
	if activeOnly {
		query = activeShippers(query)
	} else if q != "" {
		query = query.Joins("JOIN staff_accounts ON staff_accounts.user_id = shippers.user_id")
	}
	if q != "" {
		like := "%" + q + "%"
		query = query.Where("(staff_accounts.full_name ILIKE ? OR staff_accounts.email ILIKE ? OR staff_accounts.phone ILIKE ? OR shippers.area ILIKE ?)", like, like, like, like)
	}
	if err := query.Order("shipper_id DESC").Find(&rows).Error; err != nil {
		bad(c, 500, "Không thể tải danh sách nhân viên vận chuyển")
		return
	}
	if activeOnly {
		type staffShipper struct {
			UserID       uint   `json:"user_id"`
			FullName     string `json:"full_name"`
			Area         string `json:"area"`
			VehiclePlate string `json:"vehicle_plate"`
			Status       string `json:"status"`
		}
		out := make([]staffShipper, 0, len(rows))
		for _, row := range rows {
			out = append(out, staffShipper{UserID: row.UserID, FullName: row.User.FullName, Area: row.Area,
				VehiclePlate: row.VehiclePlate, Status: row.User.Status})
		}
		c.JSON(200, gin.H{"data": out})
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
	if !isValidPhone(in.Phone, false) {
		bad(c, 400, invalidPhoneMessage)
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
		u := models.User{FullName: in.FullName, Email: strings.ToLower(strings.TrimSpace(in.Email)), Phone: strings.TrimSpace(in.Phone), Password: hash, Address: in.Address, Status: status}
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
	if !isValidPhone(in.Phone, false) {
		bad(c, 400, invalidPhoneMessage)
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
	err := db().WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		user, err := lockShipperAccount(tx, &s)
		if err != nil {
			return err
		}
		if in.Status == "inactive" {
			if err := protectShipperAccountDeactivation(tx, &user); err != nil {
				return err
			}
		}
		updates := map[string]interface{}{"full_name": in.FullName, "email": strings.ToLower(strings.TrimSpace(in.Email)), "phone": strings.TrimSpace(in.Phone), "address": in.Address}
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
		if e := tx.Model(&user).Omit(clause.Associations).Updates(updates).Error; e != nil {
			return e
		}
		return tx.Model(&s).Updates(map[string]interface{}{"area": in.Area, "vehicle_plate": in.VehiclePlate, "identity_number": strings.TrimSpace(in.IdentityNumber), "notes": in.Notes}).Error
	})
	if err != nil {
		staffChangeError(c, err, 400, "Không thể cập nhật nhân viên vận chuyển")
		return
	}
	db().Preload("User").First(&s, id)
	c.JSON(200, gin.H{"message": "Cập nhật nhân viên vận chuyển thành công", "data": shipperDTO(s)})
}

func lockShipperAccount(tx *gorm.DB, profile *models.Shipper) (models.User, error) {
	user, err := loadStaffForChange(tx, profile.UserID)
	if err != nil {
		return user, err
	}
	err = tx.Where("user_id = ?", user.UserID).First(profile, profile.ShipperID).Error
	return user, err
}

func protectShipperAccountDeactivation(tx *gorm.DB, user *models.User) error {
	if err := protectLastAdmin(tx, user); err != nil {
		return err
	}
	return checkShipperDeactivation(tx, user.UserID)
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
	err := db().WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		user, err := lockShipperAccount(tx, &s)
		if err != nil {
			return err
		}
		if in.Status == "inactive" {
			if err := protectShipperAccountDeactivation(tx, &user); err != nil {
				return err
			}
		}
		return tx.Model(&user).Omit(clause.Associations).Update("status", in.Status).Error
	})
	if err != nil {
		staffChangeError(c, err, 500, "Không thể cập nhật trạng thái")
		return
	}
	c.JSON(200, gin.H{"message": "Cập nhật trạng thái nhân viên vận chuyển thành công"})
}

// DeleteShipper removes a shipper from the active roster without breaking historical records.
// Admin and WarehouseStaff accounts retain their account and other roles.
// Shipper-only accounts with history are disabled and preserved; unreferenced
// shipper-only accounts can be hard-deleted.
func DeleteShipper(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}

	message := "Đã xóa nhân viên vận chuyển thành công"
	err := db().WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		var shipper models.Shipper
		if err := tx.First(&shipper, id).Error; err != nil {
			return err
		}

		user, err := lockShipperAccount(tx, &shipper)
		if err != nil {
			return err
		}
		roles := roleNames(user.Roles)
		isAdmin := hasRole(roles, "Admin")
		isWarehouseStaff := hasRole(roles, "WarehouseStaff")
		if user.UserID == c.GetUint("user_id") && !isAdmin {
			return errors.New("Không thể tự khóa hoặc thu hồi quyền Admin của chính mình")
		}

		refs, err := warehouseReferences(tx.Statement.Context, user.UserID)
		if err != nil {
			return err
		}

		if refs.OpenAssignments > 0 {
			return errStaffOpenAssignments
		}
		if refs.WarehouseAssignments > 0 && !isAdmin && !isWarehouseStaff {
			return errStaffWarehouseAssignments
		}

		hasHistory := refs.HasHistory

		var shipperRole models.Role
		if err := tx.Where("role_name = ?", "Shipper").First(&shipperRole).Error; err != nil {
			return err
		}

		if hasHistory || isAdmin || isWarehouseStaff {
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
			} else if isWarehouseStaff {
				message = "Đã xóa hồ sơ Shipper khỏi danh sách. Tài khoản nhân viên kho vẫn được giữ nguyên"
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
		if errors.Is(err, errStaffOpenAssignments) || errors.Is(err, errStaffWarehouseAssignments) {
			bad(c, 409, err.Error())
			return
		}
		bad(c, 400, "Không thể xóa nhân viên vận chuyển. Dữ liệu liên quan chưa được thay đổi")
		return
	}

	c.JSON(200, gin.H{"message": message})
}
