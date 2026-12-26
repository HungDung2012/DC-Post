package usecase

import (
	"dc-post/manager-product-and-warehouse/internal/owner"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
)

func attachOwners(t *testing.T, uc *ShipmentUsecase) {
	t.Helper()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if strings.HasPrefix(r.URL.Path, "/internal/staff/") {
			id, _ := strconv.Atoi(strings.TrimPrefix(r.URL.Path, "/internal/staff/"))
			json.NewEncoder(w).Encode(owner.Staff{StaffID: id, Active: true, Roles: []string{"Shipper"}})
			return
		}
		code := r.URL.Path[strings.LastIndex(r.URL.Path, "/")+1:]
		fmt.Fprintf(w, `{"customerId":9000000000,"shipment":{"trackingCode":%q,"senderName":"Canonical","createdAt":"2026-12-04T00:00:00Z"}}`, code)
	}))
	t.Cleanup(server.Close)
	uc.SetOwners(owner.NewCustomer(server.URL, "secret", server.Client()), owner.NewStaff(server.URL, "secret", server.Client()))
}
