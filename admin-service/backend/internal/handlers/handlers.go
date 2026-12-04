package handlers

import (
	"errors"
	"strconv"
	"strings"
	"time"

	"shipment-admin/backend/internal/database"
	"shipment-admin/backend/internal/middleware"
	"shipment-admin/backend/internal/models"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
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
func assignRoles(tx *gorm.DB, user *models.User, names []string) error {
	for _, pair := range []struct {
		model interface{}
		role  string
	}{{&models.Shop{}, "Shop"}, {&models.Shipper{}, "Shipper"}} {
		var n int64
		if e := tx.Model(pair.model).Where("user_id=?", user.UserID).Count(&n).Error; e != nil {
			return e
		}
		if n > 0 && !hasRole(names, pair.role) {
			return errors.New("Hồ sơ nghiệp vụ yêu cầu giữ vai trò tương ứng")
		}
	}

	if len(names) == 0 {
		return errors.New("Tài khoản phải có ít nhất một vai trò")
	}
	if hasRole(names, "Shipper") {
		var n int64
		if err := tx.Model(&models.Shipper{}).Where("user_id = ?", user.UserID).Count(&n).Error; err != nil {
			return err
		}
		if n == 0 {
			return errors.New("Vui lòng tạo hồ sơ nhân viên vận chuyển tại mục quản lý nhân viên vận chuyển")
		}
	}
	var roles []models.Role
	for _, name := range names {
		var role models.Role
		if err := tx.Where("role_name = ?", strings.TrimSpace(name)).First(&role).Error; err != nil {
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
	if err := db().Order("role_id ASC").Find(&roles).Error; err != nil {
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
	query := db().Model(&models.User{}).Preload("Roles")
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
		roles := input.Roles
		if len(roles) == 0 {
			roles = []string{"Customer"}
		}
		return assignRoles(tx, &user, roles)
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
	if id == c.GetUint("user_id") && (input.Status == "inactive" || (input.Roles != nil && !hasRole(input.Roles, "Admin"))) {
		bad(c, 400, "Không thể tự khóa hoặc thu hồi quyền Admin của chính mình")
		return
	}
	var user models.User
	if err := db().First(&user, id).Error; err != nil {
		bad(c, 404, "Không tìm thấy tài khoản")
		return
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

type ShopInput struct {
	FullName string `json:"full_name" binding:"required"`
	ShopName string `json:"shop_name" binding:"required"`
	Email    string `json:"email" binding:"required,email"`
	Phone    string `json:"phone"`
	Password string `json:"password"`
	Address  string `json:"address"`
	Status   string `json:"status" binding:"omitempty,oneof=active inactive"`
	Notes    string `json:"notes"`
}
type ShopDTO struct {
	ShopID    uint      `json:"shop_id"`
	UserID    uint      `json:"user_id"`
	ShopName  string    `json:"shop_name"`
	OwnerName string    `json:"owner_name"`
	FullName  string    `json:"full_name"`
	Email     string    `json:"email"`
	Phone     string    `json:"phone"`
	Address   string    `json:"address"`
	Status    string    `json:"status" binding:"omitempty,oneof=active inactive"`
	Notes     string    `json:"notes"`
	CreatedAt time.Time `json:"created_at"`
}

func shopDTO(s models.Shop) ShopDTO {
	return ShopDTO{s.ShopID, s.UserID, s.ShopName, s.OwnerName, s.User.FullName, s.User.Email, s.User.Phone, s.User.Address, s.User.Status, s.Notes, s.CreatedAt}
}
func ListShops(c *gin.Context) {
	var rows []models.Shop
	q := strings.TrimSpace(c.Query("q"))
	query := db().Preload("User")
	if q != "" {
		like := "%" + q + "%"
		query = query.Joins("JOIN users ON users.user_id = shops.user_id").Where("shops.shop_name ILIKE ? OR users.full_name ILIKE ? OR users.email ILIKE ? OR users.phone ILIKE ?", like, like, like, like)
	}
	if err := query.Order("shop_id DESC").Find(&rows).Error; err != nil {
		bad(c, 500, "Không thể tải danh sách Shop")
		return
	}
	out := make([]ShopDTO, 0, len(rows))
	for _, r := range rows {
		out = append(out, shopDTO(r))
	}
	c.JSON(200, gin.H{"data": out})
}
func CreateShop(c *gin.Context) {
	var in ShopInput
	if err := c.ShouldBindJSON(&in); err != nil {
		bad(c, 400, "Dữ liệu Shop chưa hợp lệ")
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
	var shop models.Shop
	err = db().Transaction(func(tx *gorm.DB) error {
		user := models.User{FullName: in.FullName, Email: strings.ToLower(strings.TrimSpace(in.Email)), Phone: in.Phone, Password: hash, Address: in.Address, Status: status}
		if e := tx.Create(&user).Error; e != nil {
			return e
		}
		if e := assignRoles(tx, &user, []string{"Shop"}); e != nil {
			return e
		}
		shop = models.Shop{UserID: user.UserID, ShopName: in.ShopName, OwnerName: in.FullName, Notes: in.Notes}
		return tx.Create(&shop).Error
	})
	if err != nil {
		bad(c, 400, "Không thể tạo Shop. Email hoặc số điện thoại có thể đã tồn tại")
		return
	}
	db().Preload("User").First(&shop, shop.ShopID)
	c.JSON(201, gin.H{"message": "Tạo Shop thành công", "data": shopDTO(shop)})
}
func UpdateShop(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var in ShopInput
	if err := c.ShouldBindJSON(&in); err != nil {
		bad(c, 400, "Dữ liệu cập nhật chưa hợp lệ")
		return
	}
	var shop models.Shop
	if err := db().Preload("User").First(&shop, id).Error; err != nil {
		bad(c, 404, "Không tìm thấy Shop")
		return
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
		if e := tx.Model(&models.User{}).Where("user_id = ?", shop.UserID).Updates(updates).Error; e != nil {
			return e
		}
		return tx.Model(&shop).Updates(map[string]interface{}{"shop_name": in.ShopName, "owner_name": in.FullName, "notes": in.Notes}).Error
	})
	if err != nil {
		bad(c, 400, "Không thể cập nhật Shop")
		return
	}
	db().Preload("User").First(&shop, id)
	c.JSON(200, gin.H{"message": "Cập nhật Shop thành công", "data": shopDTO(shop)})
}
func UpdateShopStatus(c *gin.Context) {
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
	var s models.Shop
	if err := db().First(&s, id).Error; err != nil {
		bad(c, 404, "Không tìm thấy Shop")
		return
	}
	if err := db().Model(&models.User{}).Where("user_id = ?", s.UserID).Update("status", in.Status).Error; err != nil {
		bad(c, 500, "Không thể cập nhật trạng thái")
		return
	}
	c.JSON(200, gin.H{"message": "Cập nhật trạng thái Shop thành công"})
}

func GetShipperProfile(c *gin.Context) {
	userID := c.GetUint("user_id")
	var shipper models.Shipper
	if err := db().Preload("User").Where("user_id = ?", userID).First(&shipper).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			bad(c, 404, "Tài khoản chưa có hồ sơ nhân viên vận chuyển")
			return
		}
		bad(c, 500, "Không thể tải hồ sơ nhân viên vận chuyển")
		return
	}
	c.JSON(200, gin.H{"data": shipperDTO(shipper)})
}

type ShipperInput struct {
	FullName     string `json:"full_name" binding:"required"`
	Email        string `json:"email" binding:"required,email"`
	Phone        string `json:"phone"`
	Password     string `json:"password"`
	Address      string `json:"address"`
	Area         string `json:"area"`
	VehiclePlate string `json:"vehicle_plate"`
	Status       string `json:"status" binding:"omitempty,oneof=active inactive"`
	Notes        string `json:"notes"`
}
type ShipperDTO struct {
	ShipperID    uint   `json:"shipper_id"`
	UserID       uint   `json:"user_id"`
	FullName     string `json:"full_name"`
	Email        string `json:"email"`
	Phone        string `json:"phone"`
	Address      string `json:"address"`
	Area         string `json:"area"`
	VehiclePlate string `json:"vehicle_plate"`
	Status       string `json:"status" binding:"omitempty,oneof=active inactive"`
	Notes        string `json:"notes"`
}

func shipperDTO(s models.Shipper) ShipperDTO {
	return ShipperDTO{s.ShipperID, s.UserID, s.User.FullName, s.User.Email, s.User.Phone, s.User.Address, s.Area, s.VehiclePlate, s.User.Status, s.Notes}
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
		shipper = models.Shipper{UserID: u.UserID, Area: in.Area, VehiclePlate: in.VehiclePlate, Notes: in.Notes}
		if e := tx.Create(&shipper).Error; e != nil {
			return e
		}
		return assignRoles(tx, &u, []string{"Shipper"})
	})
	if err != nil {
		bad(c, 400, "Không thể tạo nhân viên vận chuyển. Email hoặc số điện thoại có thể đã tồn tại")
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
	var s models.Shipper
	if err := db().First(&s, id).Error; err != nil {
		bad(c, 404, "Không tìm thấy nhân viên vận chuyển")
		return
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
		return tx.Model(&s).Updates(map[string]interface{}{"area": in.Area, "vehicle_plate": in.VehiclePlate, "notes": in.Notes}).Error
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
	if err := db().Model(&models.User{}).Where("user_id = ?", s.UserID).Update("status", in.Status).Error; err != nil {
		bad(c, 500, "Không thể cập nhật trạng thái")
		return
	}
	c.JSON(200, gin.H{"message": "Cập nhật trạng thái nhân viên vận chuyển thành công"})
}

type WarehouseInput struct {
	WarehouseName string `json:"warehouse_name" binding:"required"`
	Address       string `json:"address" binding:"required"`
	Phone         string `json:"phone"`
	Area          string `json:"area"`
	Status        string `json:"status" binding:"omitempty,oneof=active inactive"`
}

func ListWarehouses(c *gin.Context) {
	var rows []models.Warehouse
	q := strings.TrimSpace(c.Query("q"))
	query := db().Model(&models.Warehouse{})
	if q != "" {
		like := "%" + q + "%"
		query = query.Where("warehouse_name ILIKE ? OR address ILIKE ? OR area ILIKE ?", like, like, like)
	}
	if err := query.Order("warehouse_id DESC").Find(&rows).Error; err != nil {
		bad(c, 500, "Không thể tải danh sách kho")
		return
	}
	c.JSON(200, gin.H{"data": rows})
}
func CreateWarehouse(c *gin.Context) {
	var in WarehouseInput
	if err := c.ShouldBindJSON(&in); err != nil {
		bad(c, 400, "Tên kho và địa chỉ là bắt buộc")
		return
	}
	status := in.Status
	if status == "" {
		status = "active"
	}
	w := models.Warehouse{WarehouseName: in.WarehouseName, Address: in.Address, Phone: in.Phone, Area: in.Area, Status: status}
	if err := db().Create(&w).Error; err != nil {
		bad(c, 400, "Không thể tạo kho")
		return
	}
	c.JSON(201, gin.H{"message": "Tạo kho thành công", "data": w})
}
func UpdateWarehouse(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var in WarehouseInput
	if err := c.ShouldBindJSON(&in); err != nil {
		bad(c, 400, "Dữ liệu kho chưa hợp lệ")
		return
	}
	var w models.Warehouse
	if err := db().First(&w, id).Error; err != nil {
		bad(c, 404, "Không tìm thấy kho")
		return
	}
	updates := map[string]interface{}{"warehouse_name": in.WarehouseName, "address": in.Address, "phone": in.Phone, "area": in.Area}
	if in.Status != "" {
		updates["status"] = in.Status
	}
	if err := db().Model(&w).Updates(updates).Error; err != nil {
		bad(c, 400, "Không thể cập nhật kho")
		return
	}
	db().First(&w, id)
	c.JSON(200, gin.H{"message": "Cập nhật kho thành công", "data": w})
}
func UpdateWarehouseStatus(c *gin.Context) {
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
	if err := db().Model(&models.Warehouse{}).Where("warehouse_id = ?", id).Update("status", in.Status).Error; err != nil {
		bad(c, 500, "Không thể cập nhật trạng thái kho")
		return
	}
	c.JSON(200, gin.H{"message": "Cập nhật trạng thái kho thành công"})
}

func GetOrder(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var order models.Order
	if err := db().Preload("Customer").Preload("Status").Preload("Shipment").Preload("Shipment.Status").Preload("Shipment.Shipper").Preload("Shipment.CurrentWarehouse").First(&order, id).Error; err != nil {
		bad(c, 404, "Không tìm thấy vận đơn")
		return
	}
	var history []models.OrderStatusHistory
	if err := db().Preload("NewStatus").Preload("Changer").Where("order_id = ?", id).Order("changed_at ASC").Find(&history).Error; err != nil {
		bad(c, 500, "Không tải được lịch sử")
		return
	}
	c.JSON(200, gin.H{"data": order, "history": history})
}
