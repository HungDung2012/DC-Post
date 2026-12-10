package owner

import (
	"context"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestCustomerReadRequiresCredentialAndPropagatesFailure(t *testing.T) {
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if r.Header.Get("X-API-Key") != "secret" {
			t.Error("missing owner credential")
		}
		w.WriteHeader(503)
	}))
	defer server.Close()
	client := NewCustomer(server.URL, "", server.Client())
	if _, err := client.Get(context.Background(), "DC-1"); err == nil || calls != 0 {
		t.Fatal("blank credentials must fail closed without request")
	}
	client = NewCustomer(server.URL, "secret", server.Client())
	if _, err := client.Get(context.Background(), "DC-1"); err == nil {
		t.Fatal("owner failure must not return replica")
	}
}
func TestCustomerReadValidatesIdentityAndPreservesSnapshot(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"customerId":7,"shipment":{"trackingCode":"DC-1","senderName":"Canonical","items":[{"quantity":2}]}}`))
	}))
	defer server.Close()
	client := NewCustomer(server.URL, "secret", server.Client())
	got, err := client.Get(context.Background(), "DC-1")
	if err != nil || got.CustomerID == nil || *got.CustomerID != 7 || got.Shipment.TrackingCode != "DC-1" {
		t.Fatalf("%+v %v", got, err)
	}
	if _, err = client.Get(context.Background(), "OTHER"); err == nil {
		t.Fatal("mismatched canonical identity accepted")
	}
}
func TestStaffLookupFailsClosed(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(404) }))
	defer server.Close()
	client := NewStaff(server.URL, "secret", server.Client())
	_, err := client.Get(context.Background(), 3)
	if !errors.Is(err, apperror.ErrResourceNotFound) {
		t.Fatalf("got %v", err)
	}
}
func TestOwnerClientDoesNotForwardCredentialAcrossRedirect(t *testing.T) {
	leaked := false
	target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		leaked = true
		w.Write([]byte(`{"customerId":7,"shipment":{"trackingCode":"DC-1"}}`))
	}))
	defer target.Close()
	redirect := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { http.Redirect(w, r, target.URL, http.StatusFound) }))
	defer redirect.Close()
	client := NewCustomer(redirect.URL, "secret", redirect.Client())
	if _, err := client.Get(context.Background(), "DC-1"); err == nil || leaked {
		t.Fatal("owner redirect leaked credential or accepted different authority")
	}
}
func TestStaffReadsActualAdminOwnerContract(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(`{"user_id":45,"active":true,"roles":["Shipper"],"full_name":"Canonical staff"}`))
	}))
	defer server.Close()
	got, err := NewStaff(server.URL, "secret", server.Client()).Get(context.Background(), 45)
	if err != nil || got.StaffID != 45 || !got.Active {
		t.Fatalf("%+v %v", got, err)
	}
}
func TestOwnerListRejectsMalformedPageInsteadOfReturningFalseEmpty(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write([]byte(`{}`)) }))
	defer server.Close()
	if _, err := NewCustomer(server.URL, "secret", server.Client()).List(context.Background(), 0, 10, "", nil); err == nil {
		t.Fatal("malformed owner response accepted as empty page")
	}
}
