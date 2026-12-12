package handlers

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
	"shipment-admin/backend/internal/database"
)

type trackingStopConn struct {
	writes []roleWrite
}

func (s *trackingStopConn) Connect(context.Context) (driver.Conn, error) { return s, nil }
func (s *trackingStopConn) Driver() driver.Driver                        { return s }
func (s *trackingStopConn) Open(string) (driver.Conn, error)             { return s, nil }
func (*trackingStopConn) Close() error                                   { return nil }
func (*trackingStopConn) Begin() (driver.Tx, error)                      { return nil, errors.New("unexpected transaction") }
func (*trackingStopConn) Prepare(string) (driver.Stmt, error) {
	return nil, errors.New("stop must return the persisted timestamp")
}
func (s *trackingStopConn) QueryContext(_ context.Context, query string, args []driver.NamedValue) (driver.Rows, error) {
	write := roleWrite{query: query}
	for _, arg := range args {
		write.args = append(write.args, arg.Value)
	}
	s.writes = append(s.writes, write)
	return &trackingStopRows{}, nil
}

type trackingStopRows struct{ read bool }

func (*trackingStopRows) Columns() []string { return []string{"stopped_at"} }
func (*trackingStopRows) Close() error      { return nil }
func (r *trackingStopRows) Next(row []driver.Value) error {
	if r.read {
		return io.EOF
	}
	r.read = true
	row[0] = time.Now()
	return nil
}

func TestTrackingStopAndShipperLogoutPersistStop(t *testing.T) {
	for _, tc := range []struct {
		name    string
		handler gin.HandlerFunc
		roles   []string
		message string
		writes  int
	}{
		{"manual stop", StopShipperLocation, []string{"Shipper"}, "Đã dừng chia sẻ vị trí", 1},
		{"shipper logout", Logout, []string{"Admin", "Shipper"}, "Đã đăng xuất", 1},
		{"admin logout", Logout, []string{"Admin"}, "Đã đăng xuất", 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			conn := &trackingStopConn{}
			sqlDB := sql.OpenDB(conn)
			defer sqlDB.Close()
			gormDB, err := gorm.Open(postgres.New(postgres.Config{Conn: sqlDB}), &gorm.Config{
				DisableAutomaticPing: true, SkipDefaultTransaction: true, Logger: logger.Default.LogMode(logger.Silent),
			})
			if err != nil {
				t.Fatal(err)
			}
			previous := database.DB
			database.DB = gormDB
			t.Cleanup(func() { database.DB = previous })
			response := httptest.NewRecorder()
			c, _ := gin.CreateTestContext(response)
			c.Request = httptest.NewRequest(http.MethodPost, "/", nil)
			c.Set("user_id", uint(7))
			c.Set("roles", tc.roles)
			tc.handler(c)
			if response.Code != 200 || !strings.Contains(response.Body.String(), tc.message) || len(conn.writes) != tc.writes {
				t.Fatalf("status=%d body=%s writes=%+v", response.Code, response.Body, conn.writes)
			}
			if tc.writes > 0 {
				write := conn.writes[0]
				if !strings.Contains(write.query, `INSERT INTO shipper_locations (user_id`) ||
					!strings.Contains(write.query, `ON CONFLICT (user_id) DO UPDATE SET is_sharing = FALSE, stopped_at = NOW()`) ||
					!strings.Contains(write.query, `RETURNING stopped_at`) ||
					len(write.args) != 1 || write.args[0] != int64(7) {
					t.Fatalf("stop did not target the authenticated account: %+v", write)
				}
			}
		})
	}
}

func TestTrackingBusinessMessages(t *testing.T) {
	router := gin.New()
	router.GET("/tracking", TrackingWebSocket)
	router.GET("/orders", ShipperOrders)
	for _, tc := range []struct {
		path, message string
		status        int
	}{
		{"/tracking", "Phiên theo dõi bản đồ không hợp lệ hoặc đã hết hạn", 401},
		{"/orders?status=invalid", "Trạng thái vận đơn không hợp lệ", 400},
	} {
		w := httptest.NewRecorder()
		router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, tc.path, nil))
		if w.Code != tc.status || !strings.Contains(w.Body.String(), tc.message) {
			t.Errorf("%s: status=%d body=%s", tc.path, w.Code, w.Body)
		}
	}
}
