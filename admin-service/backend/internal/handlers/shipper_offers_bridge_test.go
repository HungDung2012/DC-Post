package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"shipment-admin/backend/internal/database"
	"shipment-admin/backend/internal/models"
)

func TestShipperOfferActionsProxyAuthenticatedUserAndShipment(t *testing.T) {
	for _, tc := range []struct {
		action, body, reason, message string
	}{
		{"accept", "", "", "Đã chấp nhận đơn hàng"},
		{"decline", `{"reason":"Ngoài khu vực"}`, "Ngoài khu vực", "Đã từ chối đơn hàng"},
		{"decline", "", "", "Đã từ chối đơn hàng"},
	} {
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodPost || r.URL.Path != "/api/v1/internal/shippers/7/offers/51/"+tc.action || r.Header.Get("X-API-Key") != "warehouse-key" {
				t.Errorf("unexpected owner request %s %s", r.Method, r.URL)
			}
			if tc.action == "decline" {
				var body struct{ Reason string }
				if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Reason != tc.reason {
					t.Errorf("owner reason=%q error=%v", body.Reason, err)
				}
			}
			fmt.Fprint(w, `{"success":true,"data":{"shipment_id":51}}`)
		}))
		t.Setenv("WAREHOUSE_BASE_URL", server.URL)
		t.Setenv("WAREHOUSE_API_KEY", "warehouse-key")
		handler := AcceptShipperOrder
		if tc.action == "decline" {
			handler = DeclineShipperOrder
		}
		w := ownerRequest(handler, "POST", "/shipper/orders/:id/"+tc.action, tc.body)
		server.Close()
		if w.Code != 200 || !strings.Contains(w.Body.String(), tc.message) {
			t.Fatalf("status=%d body=%s", w.Code, w.Body)
		}
	}
	w := ownerRequest(DeclineShipperOrder, "POST", "/shipper/orders/:id/decline", `{"reason":"`+strings.Repeat("ế", 501)+`"}`)
	if w.Code != 400 {
		t.Fatalf("long reason: status=%d body=%s", w.Code, w.Body)
	}
}

func TestInternalShipperCandidatesRequiresStaffKey(t *testing.T) {
	t.Setenv("INTERNAL_STAFF_API_KEY", "staff-key")
	w := ownerRequest(InternalShipperCandidates, "GET", "/internal/shippers/candidates", "")
	if w.Code != 401 {
		t.Fatalf("status=%d body=%s", w.Code, w.Body)
	}
}

func TestShipperCandidateAndStaffListsWithPostgres(t *testing.T) {
	dsn := os.Getenv("ADMIN_MIGRATION_TEST_DSN")
	if dsn == "" {
		t.Skip("requires isolated ADMIN_MIGRATION_TEST_DSN")
	}
	parsed, err := url.Parse(dsn)
	if err != nil || parsed.Path != "/ownership_migration_test" {
		t.Fatal("use the disposable ownership_migration_test database")
	}
	config := &gorm.Config{DisableForeignKeyConstraintWhenMigrating: true}
	admin, err := gorm.Open(postgres.Open(dsn), config)
	if err != nil {
		t.Fatal(err)
	}
	schema := fmt.Sprintf("phase5_shippers_%d", time.Now().UnixNano())
	if err := admin.Exec("CREATE SCHEMA " + schema).Error; err != nil {
		t.Fatal(err)
	}
	adminSQL, _ := admin.DB()
	defer adminSQL.Close()
	defer admin.Exec("DROP SCHEMA " + schema + " CASCADE")
	query := parsed.Query()
	query.Set("search_path", schema)
	parsed.RawQuery = query.Encode()
	testDB, err := gorm.Open(postgres.Open(parsed.String()), config)
	if err != nil {
		t.Fatal(err)
	}
	testSQL, _ := testDB.DB()
	defer testSQL.Close()
	before := database.DB
	database.DB = testDB
	defer func() { database.DB = before }()
	if err := testDB.AutoMigrate(&models.Role{}, &models.User{}, &models.Shipper{}, &models.ShipperLocation{}); err != nil {
		t.Fatal(err)
	}
	roles := map[string]models.Role{"Shipper": {RoleID: 1, RoleName: "Shipper"}, "WarehouseStaff": {RoleID: 2, RoleName: "WarehouseStaff"}}
	for _, role := range roles {
		if err := testDB.Create(&role).Error; err != nil {
			t.Fatal(err)
		}
	}
	for i, tc := range []struct{ role, status string }{
		{"Shipper", "active"}, {"Shipper", "active"}, {"Shipper", "inactive"}, {"WarehouseStaff", "active"}, {"Shipper", "active"},
	} {
		id := uint(i + 1)
		user := models.User{UserID: id, FullName: "Thử nghiệm", Email: fmt.Sprintf("test%d@example.test", id), Password: "test", Status: tc.status, Roles: []models.Role{roles[tc.role]}}
		if err := testDB.Create(&user).Error; err != nil {
			t.Fatal(err)
		}
		shipper := models.Shipper{UserID: id, Area: "Hà Nội", VehiclePlate: "29A", IdentityNumber: fmt.Sprint(id), Notes: "private"}
		if err := testDB.Create(&shipper).Error; err != nil {
			t.Fatal(err)
		}
		if id == 5 {
			if err := testDB.Delete(&shipper).Error; err != nil {
				t.Fatal(err)
			}
		}
	}
	for _, sharing := range []struct {
		user   int
		active bool
	}{{1, true}, {2, false}} {
		if err := testDB.Exec("INSERT INTO shipper_locations (user_id, latitude, longitude, recorded_at, received_at, is_sharing) VALUES (?, 21, 105, NOW(), NOW(), ?)", sharing.user, sharing.active).Error; err != nil {
			t.Fatal(err)
		}
	}
	t.Setenv("INTERNAL_STAFF_API_KEY", "staff-key")
	candidates := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(candidates)
	c.Request = httptest.NewRequest(http.MethodGet, "/internal/shippers/candidates", nil)
	c.Request.Header.Set("X-API-Key", "staff-key")
	InternalShipperCandidates(c)
	var listing struct {
		Data []struct {
			UserID    uint     `json:"user_id"`
			GPSActive bool     `json:"gps_active"`
			Latitude  *float64 `json:"latitude"`
		}
	}
	if err := json.Unmarshal(candidates.Body.Bytes(), &listing); err != nil || candidates.Code != 200 || len(listing.Data) != 2 ||
		listing.Data[0].UserID != 1 || !listing.Data[0].GPSActive || listing.Data[0].Latitude == nil || *listing.Data[0].Latitude != 21 ||
		listing.Data[1].UserID != 2 || listing.Data[1].GPSActive || listing.Data[1].Latitude != nil {
		t.Fatalf("candidates: %d %s (%v)", candidates.Code, candidates.Body, err)
	}
	staff := ownerRequest(ListStaffShippers, "GET", "/staff/shippers", "")
	var staffList struct{ Data []map[string]any }
	if err := json.Unmarshal(staff.Body.Bytes(), &staffList); err != nil || staff.Code != 200 || len(staffList.Data) != 2 {
		t.Fatalf("staff list: %d %s (%v)", staff.Code, staff.Body, err)
	}
	for _, row := range staffList.Data {
		for _, field := range []string{"identity_number", "notes", "email", "phone", "address"} {
			if _, exists := row[field]; exists {
				t.Errorf("staff list returned %s", field)
			}
		}
	}
}

func TestShipperOrdersIncludesPendingOffers(t *testing.T) {
	for _, tc := range []struct {
		name, response, want string
	}{
		{"legacy", "", `"pending_offers":[]`},
		{"pending", `,"pending_offers":[{"offer_id":12,"offered_at":"2026-12-12T10:00:00Z","customer":{"shipment":{"trackingCode":"DC51","recipient":{"name":"Người nhận"},"shippingPayer":"RECIPIENT","shippingFee":35000,"codAmount":50000}},"operation":{"shipment_id":51,"tracking_code":"DC51","current_status":"CREATED"}}]`, `"recipient_collect_amount":85000`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				fmt.Fprintf(w, `{"success":true,"data":{"items":[],"pagination":{},"summary":{}%s}}`, tc.response)
			}))
			defer server.Close()
			t.Setenv("WAREHOUSE_BASE_URL", server.URL)
			t.Setenv("WAREHOUSE_API_KEY", "warehouse-key")
			w := ownerRequest(ShipperOrders, "GET", "/shipper/orders", "")
			if w.Code != 200 || !strings.Contains(w.Body.String(), tc.want) {
				t.Fatalf("status=%d body=%s", w.Code, w.Body)
			}
		})
	}
}
