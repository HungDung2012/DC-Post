package handlers

import (
	"context"
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/callbacks"
	"gorm.io/gorm/logger"
	"shipment-admin/backend/internal/database"
	"shipment-admin/backend/internal/middleware"
	"shipment-admin/backend/internal/models"
)

type warehouseStaffConn struct{ *roleConn }

func (c *warehouseStaffConn) BeginTx(context.Context, *sql.TxOptions) (gorm.ConnPool, error) {
	return c, nil
}

func (*warehouseStaffConn) Commit() error   { return nil }
func (*warehouseStaffConn) Rollback() error { return nil }

func (c *warehouseStaffConn) ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error) {
	result, err := c.roleConn.ExecContext(ctx, query, args...)
	return warehouseStaffWriteResult{result}, err
}

type warehouseStaffWriteResult struct{ sql.Result }

// The fixture supplies explicit primary keys for these inserts.
func (warehouseStaffWriteResult) LastInsertId() (int64, error) { return 0, nil }

func warehouseStaffHandlerDB(t *testing.T, user models.User) *roleConn {
	t.Helper()
	roles := []models.Role{
		{RoleID: 1, RoleName: "Admin"},
		{RoleID: 2, RoleName: "Shipper"},
		{RoleID: 3, RoleName: "WarehouseStaff"},
		{RoleID: 4, RoleName: "Customer"},
	}
	conn := &roleConn{}
	mockDB, err := gorm.Open(postgres.New(postgres.Config{Conn: &warehouseStaffConn{conn}, WithoutReturning: true}), &gorm.Config{
		DisableAutomaticPing: true, Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := mockDB.Callback().Query().Replace("gorm:query", func(tx *gorm.DB) {
		callbacks.BuildQuerySQL(tx)
		values := tx.Statement.Vars
		switch out := tx.Statement.Dest.(type) {
		case *models.User:
			*out = user
		case *models.Role:
			if !slices.Contains(values, any("WarehouseStaff")) {
				t.Fatalf("unexpected role lookup: %v", values)
			}
			*out = roles[2]
		case *[]models.Role:
			for _, role := range roles {
				if slices.Contains(values, any(role.RoleName)) {
					*out = append(*out, role)
				}
			}
		case *[]models.User:
			if slices.Contains(values, any("WarehouseStaff")) {
				*out = append(*out, user)
			}
		case *[]models.Shipper:
			*out = nil
		case *int64:
			switch tx.Statement.Table {
			case "shippers":
				*out = 0
			case "staff_accounts":
				if slices.Contains(values, any("WarehouseStaff")) {
					*out = 1
				}
			default:
				t.Fatalf("unexpected count table %s", tx.Statement.Table)
			}
		default:
			t.Fatalf("unexpected query destination %T", out)
		}
		tx.RowsAffected = 1
	}); err != nil {
		t.Fatal(err)
	}
	if err := mockDB.Callback().Query().Replace("gorm:preload", func(*gorm.DB) {}); err != nil {
		t.Fatal(err)
	}
	if err := mockDB.Callback().Create().Before("gorm:create").Register("test:assign_user_id", func(tx *gorm.DB) {
		if newUser, ok := tx.Statement.Dest.(*models.User); ok {
			newUser.UserID = user.UserID
		}
	}); err != nil {
		t.Fatal(err)
	}
	prior := database.DB
	database.DB = mockDB
	t.Cleanup(func() { database.DB = prior })
	return conn
}

func TestWarehouseStaffRoleListing(t *testing.T) {
	warehouseStaffHandlerDB(t, models.User{})
	response := ownerRequest(ListRoles, http.MethodGet, "/admin/roles", "")
	var payload struct{ Data []models.Role }
	if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if got := roleNames(payload.Data); response.Code != http.StatusOK || !slices.Equal(got, []string{"Admin", "Shipper", "WarehouseStaff"}) {
		t.Fatalf("status=%d roles=%v", response.Code, got)
	}
}

func TestWarehouseStaffLoginWithoutShipperProfile(t *testing.T) {
	const secret = "warehouse-staff-test-key"
	t.Setenv("JWT_SECRET", secret)
	t.Setenv("JWT_EXPIRE_HOURS", "1")
	hash, err := bcrypt.GenerateFromPassword([]byte("password123"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name  string
		roles []models.Role
		want  int
	}{
		{"warehouse staff", []models.Role{{RoleName: "WarehouseStaff"}}, http.StatusOK},
		{"shipper", []models.Role{{RoleName: "Shipper"}}, http.StatusForbidden},
		{"warehouse staff with shipper role", []models.Role{{RoleName: "WarehouseStaff"}, {RoleName: "Shipper"}}, http.StatusForbidden},
	} {
		t.Run(tc.name, func(t *testing.T) {
			user := models.User{UserID: 51, Email: "staff@gmail.com", Status: "active", Password: string(hash), Roles: tc.roles}
			warehouseStaffHandlerDB(t, user)
			response := ownerRequest(Login, http.MethodPost, "/auth/login", `{"email":"staff@gmail.com","password":"password123"}`)
			if response.Code != tc.want {
				t.Fatalf("status=%d want=%d body=%s", response.Code, tc.want, response.Body)
			}
			if tc.want == http.StatusOK {
				var payload struct{ Token string }
				if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil {
					t.Fatal(err)
				}
				var claims middleware.Claims
				_, err := jwt.ParseWithClaims(payload.Token, &claims, func(*jwt.Token) (any, error) {
					return []byte(secret), nil
				}, jwt.WithValidMethods([]string{"HS256"}), jwt.WithExpirationRequired())
				if err != nil || claims.UserID != user.UserID || claims.Email != user.Email || !slices.Equal(claims.Roles, []string{"WarehouseStaff"}) {
					t.Fatalf("claims=%+v err=%v", claims, err)
				}
			}
		})
	}
}

func TestWarehouseStaffUserRoleAssignment(t *testing.T) {
	for _, tc := range []struct {
		name, method, path string
		handler            gin.HandlerFunc
		want               int
	}{
		{"create", http.MethodPost, "/admin/users", CreateUser, http.StatusCreated},
		{"update", http.MethodPut, "/admin/users/:id", UpdateUser, http.StatusOK},
	} {
		t.Run(tc.name, func(t *testing.T) {
			conn := warehouseStaffHandlerDB(t, models.User{UserID: 51, Status: "active"})
			response := ownerRequest(tc.handler, tc.method, tc.path, `{"full_name":"Warehouse Staff","email":"staff@gmail.com","password":"password123","roles":["WarehouseStaff"]}`)
			if response.Code != tc.want {
				t.Fatalf("status=%d want=%d body=%s", response.Code, tc.want, response.Body)
			}
			for _, write := range conn.writes {
				if strings.HasPrefix(write.query, `INSERT INTO "staff_account_roles"`) && slices.Equal(write.args, []any{uint(51), uint(3)}) {
					return
				}
			}
			t.Fatalf("missing WarehouseStaff membership write: %+v", conn.writes)
		})
	}
}

func TestWarehouseStaffUserListing(t *testing.T) {
	warehouseStaffHandlerDB(t, models.User{UserID: 51, Roles: []models.Role{{RoleName: "WarehouseStaff"}}})
	response := ownerRequest(ListUsers, http.MethodGet, "/admin/users", "")
	var payload struct {
		Data       []models.User
		Pagination struct{ Total int }
	}
	if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if response.Code != http.StatusOK || payload.Pagination.Total != 1 || len(payload.Data) != 1 || payload.Data[0].UserID != 51 {
		t.Fatalf("status=%d body=%s", response.Code, response.Body)
	}
}

func TestWarehouseStaffInternalStaff(t *testing.T) {
	warehouseStaffHandlerDB(t, models.User{UserID: 51, Status: "active", Roles: []models.Role{{RoleName: "WarehouseStaff"}}})
	t.Setenv("INTERNAL_STAFF_API_KEY", "staff-key")
	router := gin.New()
	router.GET("/internal/staff/:id", InternalStaff)
	req := httptest.NewRequest(http.MethodGet, "/internal/staff/51", nil)
	req.Header.Set("X-API-Key", "staff-key")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, req)
	var staff struct {
		UserID uint `json:"user_id"`
		Active bool
		Roles  []string
	}
	if err := json.Unmarshal(response.Body.Bytes(), &staff); err != nil {
		t.Fatal(err)
	}
	if response.Code != http.StatusOK || staff.UserID != 51 || !staff.Active || !slices.Equal(staff.Roles, []string{"WarehouseStaff"}) {
		t.Fatalf("status=%d body=%s", response.Code, response.Body)
	}
}

func TestWarehouseStaffAccountSurvivesShipperProfileRemoval(t *testing.T) {
	for _, tc := range []struct {
		name    string
		history bool
	}{{"without history", false}, {"with history", true}} {
		t.Run(tc.name, func(t *testing.T) {
			conn := setupRoleHandlerDB(t, false, tc.history, false, models.Role{RoleID: 3, RoleName: "WarehouseStaff"})
			response := callShipperHandler(DeleteShipper, 99, "")
			if response.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", response.Code, response.Body)
			}
			shipperRoleRemoved, profileRemoved := false, false
			for _, write := range conn.writes {
				switch {
				case strings.HasPrefix(write.query, `DELETE FROM "staff_accounts"`), strings.HasPrefix(write.query, `UPDATE "staff_accounts"`):
					t.Errorf("WarehouseStaff account changed: %s", write.query)
				case strings.HasPrefix(write.query, `DELETE FROM "staff_account_roles"`):
					shipperRoleRemoved = slices.Equal(write.args, []any{uint(7), uint(2)})
				case strings.HasPrefix(write.query, `UPDATE "shippers"`), strings.HasPrefix(write.query, `DELETE FROM "shippers"`):
					profileRemoved = true
				}
			}
			if !shipperRoleRemoved || !profileRemoved {
				t.Fatalf("expected only the Shipper role and profile to be removed: %+v", conn.writes)
			}
		})
	}
}
