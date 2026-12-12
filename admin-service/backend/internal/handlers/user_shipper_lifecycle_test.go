package handlers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/callbacks"
	"shipment-admin/backend/internal/models"
)

func callUserHandler(handler gin.HandlerFunc, actor uint, body string) *httptest.ResponseRecorder {
	gin.SetMode(gin.TestMode)
	response := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(response)
	c.Params = gin.Params{{Key: "id", Value: "7"}}
	c.Set("user_id", actor)
	c.Request = httptest.NewRequest("PUT", "/api/v1/admin/users/7", strings.NewReader(body))
	c.Request.Header.Set("Content-Type", "application/json")
	handler(c)
	return response
}

func TestCreateUserCreatesShipperProfileBeforeAssigningRole(t *testing.T) {
	setupRoleHandlerDB(t, false, false, false)
	var profile models.Shipper
	created := []string{}
	if err := db().Callback().Create().Replace("gorm:create", func(tx *gorm.DB) {
		switch row := tx.Statement.Dest.(type) {
		case *models.User:
			row.UserID = 7
			created = append(created, "account")
			if row.Phone != "012345678" {
				t.Errorf("saved phone = %q", row.Phone)
			}
		case *models.Shipper:
			profile = *row
			created = append(created, "profile")
		}
		tx.RowsAffected = 1
	}); err != nil {
		t.Fatal(err)
	}
	if err := db().Callback().Query().Replace("gorm:query", func(tx *gorm.DB) {
		switch row := tx.Statement.Dest.(type) {
		case *int64:
			if profile.UserID == 7 {
				*row = 1
			}
		case *models.Role:
			*row = models.Role{RoleID: 2, RoleName: "Shipper"}
			created = append(created, "role")
		}
		tx.RowsAffected = 1
	}); err != nil {
		t.Fatal(err)
	}
	response := callUserHandler(CreateUser, 99, `{"full_name":"Test","email":"test@gmail.com","phone":" 012345678 ","password":"password","roles":["Shipper"],"area":" North ","vehicle_plate":" 12AB ","identity_number":" 100 ","notes":" note "}`)
	if response.Code != 201 || !slices.Equal(created, []string{"account", "profile", "role"}) {
		t.Fatalf("create status=%d body=%s writes=%v", response.Code, response.Body, created)
	}
	if profile.UserID != 7 || profile.Area != "North" || profile.VehiclePlate != "12AB" || profile.IdentityNumber != "100" || profile.Notes != "note" {
		t.Fatalf("saved profile = %+v", profile)
	}
}

func TestPhoneValidationRejectsInvalidInputBeforeWrites(t *testing.T) {
	for _, tc := range []struct {
		name    string
		handler gin.HandlerFunc
	}{
		{"create user", CreateUser},
		{"update user", UpdateUser},
		{"create shipper", CreateShipper},
		{"update shipper", UpdateShipper},
		{"update own shipper profile", UpdateShipperProfile},
	} {
		t.Run(tc.name, func(t *testing.T) {
			conn := setupRoleHandlerDB(t, false, false, false)
			response := callUserHandler(tc.handler, 99, `{"full_name":"Test","email":"test@gmail.com","phone":"+012345678","password":"password","roles":["Shipper"]}`)
			if response.Code != 400 || !strings.Contains(response.Body.String(), "Số điện thoại không hợp lệ") || len(conn.writes) != 0 {
				t.Fatalf("invalid phone status=%d body=%s writes=%v", response.Code, response.Body, conn.writes)
			}
		})
	}
}

func TestLastActiveAdminCannotBeLockedOrDemoted(t *testing.T) {
	for _, tc := range []struct {
		name, body string
		handler    gin.HandlerFunc
		shipper    bool
	}{
		{"update status", `{"status":"inactive"}`, UpdateUserStatus, false},
		{"update account status", `{"full_name":"Admin","email":"admin@gmail.com","status":"inactive"}`, UpdateUser, false},
		{"remove Admin role", `{"full_name":"Admin","email":"admin@gmail.com","roles":["WarehouseStaff"]}`, UpdateUser, false},
		{"lock through shipper status", `{"status":"inactive"}`, UpdateShipperStatus, true},
		{"lock through shipper edit", `{"full_name":"Admin","email":"admin@gmail.com","status":"inactive"}`, UpdateShipper, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			conn := setupRoleHandlerDB(t, true, false, false)
			call := callUserHandler
			if tc.shipper {
				call = callShipperHandler
			}
			response := call(tc.handler, 99, tc.body)
			if response.Code != 409 || !strings.Contains(response.Body.String(), "cuối cùng đang hoạt động") {
				t.Fatalf("last admin status=%d body=%s writes=%v", response.Code, response.Body, conn.writes)
			}
		})
	}
}

func TestListUsersIncludesShipperProfileAndGlobalAdminCount(t *testing.T) {
	setupRoleHandlerDB(t, true, false, false)
	if err := db().Callback().Query().Replace("gorm:query", func(tx *gorm.DB) {
		switch rows := tx.Statement.Dest.(type) {
		case *int64:
			*rows = 1
		case *[]models.User:
			*rows = []models.User{{UserID: 7, Status: "active", Roles: []models.Role{{RoleName: "Admin"}, {RoleName: "Shipper"}}}}
		case *[]models.Shipper:
			*rows = []models.Shipper{{UserID: 7, Area: "North", VehiclePlate: "12AB", IdentityNumber: "100", Notes: "note"}}
		default:
			t.Fatalf("unexpected query destination %T", rows)
		}
		tx.RowsAffected = 1
	}); err != nil {
		t.Fatal(err)
	}
	response := callUserHandler(ListUsers, 99, "")
	var payload struct {
		ActiveAdminCount int64 `json:"active_admin_count"`
		Data             []struct {
			IsLastAdmin    bool   `json:"is_last_admin"`
			Area           string `json:"area"`
			VehiclePlate   string `json:"vehicle_plate"`
			IdentityNumber string `json:"identity_number"`
			Notes          string `json:"notes"`
		} `json:"data"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil || response.Code != 200 || payload.ActiveAdminCount != 1 || len(payload.Data) != 1 {
		t.Fatalf("list users status=%d body=%s error=%v", response.Code, response.Body, err)
	}
	row := payload.Data[0]
	if !row.IsLastAdmin || row.Area != "North" || row.VehiclePlate != "12AB" || row.IdentityNumber != "100" || row.Notes != "note" {
		t.Fatalf("user row = %+v", row)
	}
}

func TestDashboardSummaryCountsWarehouseStaff(t *testing.T) {
	setupRoleHandlerDB(t, false, false, false)
	if err := db().Callback().Query().Replace("gorm:query", func(tx *gorm.DB) {
		callbacks.BuildQuerySQL(tx)
		count := tx.Statement.Dest.(*int64)
		if tx.Statement.Table == "staff_accounts" && slices.Contains(tx.Statement.Vars, any("WarehouseStaff")) {
			*count = 1
		}
		tx.RowsAffected = 1
	}); err != nil {
		t.Fatal(err)
	}
	response := callUserHandler(DashboardSummary, 99, "")
	var payload struct {
		Data struct {
			Users            int64 `json:"users"`
			InactiveAccounts int64 `json:"inactive_accounts"`
		} `json:"data"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil || response.Code != 200 || payload.Data.Users != 1 || payload.Data.InactiveAccounts != 1 {
		t.Fatalf("dashboard status=%d body=%s error=%v", response.Code, response.Body, err)
	}
}

func TestUpdateUserKeepsShipperProfileInSync(t *testing.T) {
	for _, tc := range []struct {
		name, roles, sql string
		deleted, open    bool
		status           int
	}{
		{"edit active profile", `["Shipper"]`, `UPDATE "shippers" SET "area"`, false, false, 200},
		{"restore deleted profile", `["Shipper"]`, `"deleted_at"=`, true, false, 200},
		{"remove Shipper role", `["WarehouseStaff"]`, `UPDATE "shippers" SET "deleted_at"`, false, false, 200},
		{"keep assigned Shipper", `["WarehouseStaff"]`, "", false, true, 400},
	} {
		t.Run(tc.name, func(t *testing.T) {
			conn := setupRoleHandlerDB(t, false, false, tc.open)
			if err := db().Callback().Query().Replace("gorm:query", func(tx *gorm.DB) {
				switch row := tx.Statement.Dest.(type) {
				case *int64:
					if !tc.deleted {
						*row = 1
					}
					for _, write := range conn.writes {
						if strings.Contains(write.query, `UPDATE "shippers"`) {
							*row = 1
						}
					}
				case *models.User:
					*row = models.User{UserID: 7, Status: "active", Roles: []models.Role{{RoleID: 2, RoleName: "Shipper"}}}
				case *models.Shipper:
					*row = models.Shipper{ShipperID: 23, UserID: 7}
					if tc.deleted {
						row.DeletedAt = gorm.DeletedAt{Time: time.Now(), Valid: true}
					}
				case *models.Role:
					*row = models.Role{RoleID: 3, RoleName: "WarehouseStaff"}
					if tc.roles == `["Shipper"]` {
						*row = models.Role{RoleID: 2, RoleName: "Shipper"}
					}
				}
				tx.RowsAffected = 1
			}); err != nil {
				t.Fatal(err)
			}
			if err := db().Callback().Create().Replace("gorm:create", func(tx *gorm.DB) { tx.RowsAffected = 1 }); err != nil {
				t.Fatal(err)
			}
			response := callUserHandler(UpdateUser, 99, `{"full_name":"Test","email":"test@gmail.com","roles":`+tc.roles+`,"area":" North "}`)
			if response.Code != tc.status {
				t.Fatalf("update status=%d body=%s writes=%v", response.Code, response.Body, conn.writes)
			}
			for _, write := range conn.writes {
				if tc.open && strings.Contains(write.query, `UPDATE "shippers"`) {
					t.Fatalf("assigned profile should remain active: %v", write)
				}
				if tc.sql != "" && strings.Contains(write.query, tc.sql) {
					if tc.roles == `["Shipper"]` && !slices.Contains(write.args, "North") {
						t.Errorf("profile values were not trimmed: %v", write.args)
					}
					return
				}
			}
			if tc.sql != "" {
				t.Fatalf("missing profile change %s in %v", tc.sql, conn.writes)
			}
		})
	}
}

func TestUpdateUserPreservesOmittedShipperDetails(t *testing.T) {
	conn := setupRoleHandlerDB(t, false, false, false)
	if err := db().Callback().Query().Replace("gorm:query", func(tx *gorm.DB) {
		switch row := tx.Statement.Dest.(type) {
		case *int64:
			*row = 1
		case *models.User:
			*row = models.User{UserID: 7, Status: "active", Roles: []models.Role{{RoleID: 2, RoleName: "Shipper"}}}
		case *models.Shipper:
			*row = models.Shipper{ShipperID: 23, UserID: 7, Area: "North", VehiclePlate: "12AB", IdentityNumber: "100", Notes: "Keep"}
		case *models.Role:
			*row = models.Role{RoleID: 2, RoleName: "Shipper"}
		}
		tx.RowsAffected = 1
	}); err != nil {
		t.Fatal(err)
	}
	if err := db().Callback().Create().Replace("gorm:create", func(tx *gorm.DB) { tx.RowsAffected = 1 }); err != nil {
		t.Fatal(err)
	}
	response := callUserHandler(UpdateUser, 99, `{"full_name":"Test","email":"test@gmail.com","roles":["Shipper"],"notes":""}`)
	if response.Code != 200 {
		t.Fatalf("update status=%d body=%s", response.Code, response.Body)
	}
	for _, write := range conn.writes {
		if strings.Contains(write.query, `UPDATE "shippers"`) {
			want := []interface{}{"North", "100", "", "12AB"}
			if len(write.args) < len(want) || !slices.Equal(write.args[:len(want)], want) {
				t.Fatalf("profile update = %+v, want preserved details and cleared notes", write)
			}
			return
		}
	}
	t.Fatalf("missing profile update: %v", conn.writes)
}

func TestShipperChangesStopWhenProfileDisappearsAfterAccountLock(t *testing.T) {
	for _, tc := range []struct {
		name, body string
		handler    gin.HandlerFunc
	}{
		{"legacy edit", `{"full_name":"Test","email":"test@gmail.com","status":"active"}`, UpdateShipper},
		{"legacy status", `{"status":"active"}`, UpdateShipperStatus},
		{"legacy delete", "", DeleteShipper},
		{"own profile", `{"full_name":"Test","phone":"012345678"}`, UpdateShipperProfile},
	} {
		t.Run(tc.name, func(t *testing.T) {
			conn := setupRoleHandlerDB(t, false, false, false)
			accountLocked := false
			if err := db().Callback().Query().Replace("gorm:query", func(tx *gorm.DB) {
				switch row := tx.Statement.Dest.(type) {
				case *models.User:
					_, accountLocked = tx.Statement.Clauses["FOR"]
					*row = models.User{UserID: 7, Status: "inactive"}
				case *models.Shipper:
					if accountLocked {
						_ = tx.AddError(gorm.ErrRecordNotFound)
					} else {
						*row = models.Shipper{ShipperID: 23, UserID: 7}
					}
				case *models.Role:
					*row = models.Role{RoleID: 2, RoleName: "Shipper"}
				}
				tx.RowsAffected = 1
			}); err != nil {
				t.Fatal(err)
			}
			actor := uint(99)
			if tc.name == "own profile" {
				actor = 7
			}
			response := callShipperHandler(tc.handler, actor, tc.body)
			if response.Code != 404 || len(conn.writes) != 0 {
				t.Fatalf("archived profile change status=%d body=%s writes=%v", response.Code, response.Body, conn.writes)
			}
		})
	}
}

func TestDeleteUserChecksReferencesAndPreservesHistory(t *testing.T) {
	for _, tc := range []struct {
		name, references string
		actor            uint
		admin            bool
		status           int
	}{
		{"self", "", 7, false, 400},
		{"last admin", "", 99, true, 409},
		{"open shipment", `{"open_assignments":1,"has_history":true}`, 99, false, 409},
		{"warehouse assignment", `{"open_assignments":0,"has_history":false,"warehouse_assignments":1}`, 99, false, 409},
		{"history", `{"open_assignments":0,"has_history":true}`, 99, false, 200},
		{"no references", `{"open_assignments":0,"has_history":false,"warehouse_assignments":0}`, 99, false, 200},
	} {
		t.Run(tc.name, func(t *testing.T) {
			conn := setupRoleHandlerDB(t, tc.admin, false, false)
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if tc.references == "" {
					t.Error("warehouse lookup should not run")
				}
				_, _ = w.Write([]byte(`{"success":true,"data":` + tc.references + `}`))
			}))
			t.Cleanup(server.Close)
			t.Setenv("WAREHOUSE_BASE_URL", server.URL)
			response := callUserHandler(DeleteUser, tc.actor, "")
			if response.Code != tc.status {
				t.Fatalf("delete status=%d body=%s writes=%v", response.Code, response.Body, conn.writes)
			}
			if tc.status != 200 {
				if len(conn.writes) != 0 {
					t.Fatalf("rejected deletion changed data: %v", conn.writes)
				}
				return
			}
			var rolesCleared, profileRemoved, accountChanged bool
			for _, write := range conn.writes {
				rolesCleared = rolesCleared || strings.Contains(write.query, `DELETE FROM "staff_account_roles"`)
				if tc.name == "history" {
					profileRemoved = profileRemoved || strings.Contains(write.query, `UPDATE "shippers" SET "deleted_at"`)
					accountChanged = accountChanged || strings.Contains(write.query, `UPDATE "staff_accounts"`) && slices.Contains(write.args, "archived-user-7@deleted.invalid")
				} else {
					profileRemoved = profileRemoved || strings.Contains(write.query, `DELETE FROM "shippers"`)
					accountChanged = accountChanged || strings.Contains(write.query, `DELETE FROM "staff_accounts"`)
				}
			}
			if !rolesCleared || !profileRemoved || !accountChanged {
				t.Fatalf("incomplete account removal: %v", conn.writes)
			}
		})
	}
}

func TestDeleteShipperCannotDeleteAccountAssignedToWarehouse(t *testing.T) {
	conn := setupRoleHandlerDB(t, false, false, false)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"success":true,"data":{"open_assignments":0,"has_history":false,"warehouse_assignments":1}}`))
	}))
	t.Cleanup(server.Close)
	t.Setenv("WAREHOUSE_BASE_URL", server.URL)
	response := callShipperHandler(DeleteShipper, 99, "")
	if response.Code != 409 || len(conn.writes) != 0 {
		t.Fatalf("delete status=%d body=%s writes=%v", response.Code, response.Body, conn.writes)
	}
}
