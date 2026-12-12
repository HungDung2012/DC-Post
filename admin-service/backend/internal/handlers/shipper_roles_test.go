package handlers

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
	"shipment-admin/backend/internal/database"
	"shipment-admin/backend/internal/models"
)

// Queries return a real account fixture at the GORM boundary. Writes execute
// through the production GORM callbacks into this recording connection, never a
// live database. This verifies which account/profile/role mutations handlers make.
type roleWrite struct {
	query string
	args  []interface{}
}
type roleConn struct{ writes []roleWrite }

func (c *roleConn) ExecContext(_ context.Context, query string, args ...interface{}) (sql.Result, error) {
	c.writes = append(c.writes, roleWrite{query, append([]interface{}(nil), args...)})
	return driver.RowsAffected(1), nil
}
func (*roleConn) PrepareContext(context.Context, string) (*sql.Stmt, error) {
	return nil, errors.New("unexpected prepare")
}
func (*roleConn) QueryContext(context.Context, string, ...interface{}) (*sql.Rows, error) {
	return nil, errors.New("unexpected SQL query")
}
func (*roleConn) QueryRowContext(context.Context, string, ...interface{}) *sql.Row { return &sql.Row{} }
func (c *roleConn) BeginTx(context.Context, *sql.TxOptions) (gorm.ConnPool, error) {
	return &roleTx{roleConn: c}, nil
}

type roleTx struct{ *roleConn }

func (*roleTx) Commit() error   { return nil }
func (*roleTx) Rollback() error { return nil }

func setupRoleHandlerDB(t *testing.T, admin, history, open bool, extraRoles ...models.Role) *roleConn {
	t.Helper()
	conn := &roleConn{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/v1/internal/shippers/7/references" || r.Header.Get("X-API-Key") != "owner-key" {
			t.Errorf("unexpected reference request %s", r.URL)
		}
		count := 0
		if open {
			count = 1
		}
		fmt.Fprintf(w, `{"success":true,"data":{"open_assignments":%d,"has_history":%t}}`, count, history)
	}))
	t.Cleanup(server.Close)
	t.Setenv("WAREHOUSE_BASE_URL", server.URL)
	t.Setenv("WAREHOUSE_API_KEY", "owner-key")
	databaseBefore := database.DB
	db, err := gorm.Open(postgres.New(postgres.Config{Conn: conn}), &gorm.Config{DisableAutomaticPing: true, SkipDefaultTransaction: true, Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	roles := []models.Role{{RoleID: 2, RoleName: "Shipper"}}
	if admin {
		roles = append(roles, models.Role{RoleID: 1, RoleName: "Admin"})
	}
	roles = append(roles, extraRoles...)
	user := models.User{UserID: 7, Status: "active", Email: "admin@gmail.com", Roles: roles}
	if err := db.Callback().Query().Replace("gorm:query", func(tx *gorm.DB) {
		switch out := tx.Statement.Dest.(type) {
		case *models.Shipper:
			*out = models.Shipper{ShipperID: 23, UserID: 7}
		case *models.User:
			*out = user
		case *models.Role:
			*out = models.Role{RoleID: 2, RoleName: "Shipper"}
		case *int64:
			*out = 0
			if (len(tx.Statement.Joins) > 0 && open) || (len(tx.Statement.Joins) == 0 && history) {
				*out = 1
			}
		default:
			t.Fatalf("unexpected query destination %T", out)
		}
		tx.RowsAffected = 1
	}); err != nil {
		t.Fatal(err)
	}
	if err := db.Callback().Query().Replace("gorm:preload", func(*gorm.DB) {}); err != nil {
		t.Fatal(err)
	}
	database.DB = db
	t.Cleanup(func() { database.DB = databaseBefore })
	return conn
}

func callShipperHandler(handler gin.HandlerFunc, actor uint, body string) *httptest.ResponseRecorder {
	gin.SetMode(gin.TestMode)
	response := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(response)
	c.Params = gin.Params{{Key: "id", Value: "23"}} // shipper ID differs from account ID
	c.Set("user_id", actor)
	c.Request = httptest.NewRequest("PATCH", "/shippers/23", strings.NewReader(body))
	c.Request.Header.Set("Content-Type", "application/json")
	handler(c)
	return response
}

func TestShipperEndpointsCannotDisableOwnAdminAccount(t *testing.T) {
	for _, test := range []struct {
		name, body string
		handler    gin.HandlerFunc
	}{
		{"update", `{"full_name":"Admin","email":"admin@gmail.com","status":"inactive"}`, UpdateShipper},
		{"status", `{"status":"inactive"}`, UpdateShipperStatus},
	} {
		t.Run(test.name, func(t *testing.T) {
			conn := setupRoleHandlerDB(t, true, false, false)
			response := callShipperHandler(test.handler, 7, test.body)
			if response.Code != 400 || len(conn.writes) != 0 {
				t.Fatalf("self-disable status=%d body=%s writes=%+v", response.Code, response.Body, conn.writes)
			}
		})
	}
}

func TestShipperStatusUpdatesStillAllowSelfActiveAndOtherInactive(t *testing.T) {
	for _, test := range []struct {
		actor  uint
		status string
	}{{7, "active"}, {99, "inactive"}} {
		conn := setupRoleHandlerDB(t, true, false, false)
		if err := db().Callback().Query().After("gorm:query").Register("test:other_active_admin", func(tx *gorm.DB) {
			if count, ok := tx.Statement.Dest.(*int64); ok {
				*count = 1
			}
		}); err != nil {
			t.Fatal(err)
		}
		response := callShipperHandler(UpdateShipperStatus, test.actor, `{"status":"`+test.status+`"}`)
		if response.Code != 200 || len(conn.writes) != 1 || conn.writes[0].args[0] != test.status {
			t.Fatalf("allowed update actor=%d status=%s: %d %s writes=%+v", test.actor, test.status, response.Code, response.Body, conn.writes)
		}
	}
}

func TestDeleteUnreferencedNonAdminShipperStillRemovesAccount(t *testing.T) {
	conn := setupRoleHandlerDB(t, false, false, false)
	response := callShipperHandler(DeleteShipper, 99, "")
	if response.Code != 200 {
		t.Fatalf("delete: %d %s", response.Code, response.Body)
	}
	deleted := false
	for _, write := range conn.writes {
		if strings.Contains(write.query, `DELETE FROM "staff_accounts"`) {
			deleted = true
		}
	}
	if !deleted {
		t.Fatalf("unreferenced account not removed: %+v", conn.writes)
	}
}

func TestDeleteShipperKeepsAdminAccountAndRemovesOnlyShipperRole(t *testing.T) {
	for _, history := range []bool{false, true} {
		for _, actor := range []uint{7, 99} {
			t.Run(strings.Join([]string{map[bool]string{false: "no-history", true: "history"}[history], map[uint]string{7: "self", 99: "other"}[actor]}, "/"), func(t *testing.T) {
				conn := setupRoleHandlerDB(t, true, history, false)
				response := callShipperHandler(DeleteShipper, actor, "")
				if response.Code != 200 {
					t.Fatalf("delete: %d %s", response.Code, response.Body)
				}
				roleRemoved, profileRemoved := false, false
				for _, write := range conn.writes {
					if strings.Contains(write.query, `DELETE FROM "staff_accounts"`) || strings.Contains(write.query, `UPDATE "staff_accounts"`) {
						t.Errorf("Admin account must remain active/unchanged: %+v", write)
					}
					if strings.Contains(write.query, `DELETE FROM "staff_account_roles"`) {
						if !strings.Contains(write.query, `"role_id"`) || len(write.args) != 2 || write.args[1] != uint(2) {
							t.Errorf("removed Admin role or all roles: %+v", write)
						}
						roleRemoved = true
					}
					if strings.Contains(write.query, `UPDATE "shippers"`) || strings.Contains(write.query, `DELETE FROM "shippers"`) {
						profileRemoved = true
					}
				}
				if !roleRemoved || !profileRemoved {
					t.Fatalf("profile/role not removed: %+v", conn.writes)
				}
			})
		}
	}
}

func TestDeleteShipperCannotRemoveOwnAccountWithoutAdminRole(t *testing.T) {
	conn := setupRoleHandlerDB(t, false, false, false)
	response := callShipperHandler(DeleteShipper, 7, "")
	if response.Code != 400 || len(conn.writes) != 0 {
		t.Fatalf("self-delete: %d %s writes=%+v", response.Code, response.Body, conn.writes)
	}
}

func TestDeleteShipperStillRejectsOpenAssignments(t *testing.T) {
	conn := setupRoleHandlerDB(t, true, false, true)
	response := callShipperHandler(DeleteShipper, 99, "")
	if response.Code != 409 || len(conn.writes) != 0 {
		t.Fatalf("open assignments: %d %s writes=%+v", response.Code, response.Body, conn.writes)
	}
}
