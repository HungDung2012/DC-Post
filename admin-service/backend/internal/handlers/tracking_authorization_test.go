package handlers

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"shipment-admin/backend/internal/database"
	"shipment-admin/backend/internal/models"
	"shipment-admin/backend/internal/tracking"
)

func TestTrackingSocketAuthorizationRechecksDatabaseRoleAndStatus(t *testing.T) {
	setupRoleHandlerDB(t, true, false, false)
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if !trackingAdminActive(ctx, 7) {
		t.Fatal("active Admin rejected")
	}
	for _, state := range []string{"role-revoked", "disabled", "database-error"} {
		t.Run(state, func(t *testing.T) {
			database.DB.Callback().Query().Replace("gorm:query", func(tx *gorm.DB) {
				if _, ok := tx.Statement.Context.Deadline(); !ok {
					t.Error("lookup lost context deadline")
				}
				user := models.User{UserID: 7, Status: "active", Roles: []models.Role{{RoleName: "Admin"}}}
				switch state {
				case "role-revoked":
					user.Roles = nil
				case "disabled":
					user.Status = "inactive"
				case "database-error":
					tx.AddError(context.DeadlineExceeded)
					return
				}
				*tx.Statement.Dest.(*models.User) = user
				tx.RowsAffected = 1
			})
			if trackingAdminActive(ctx, 7) {
				t.Fatalf("socket authorized after %s", state)
			}
		})
	}
}

func TestSubmitGPSRejectsInvalidHeadingBeforeKafka(t *testing.T) {
	setupRoleHandlerDB(t, true, false, false)
	for _, heading := range []string{"-1", "360"} {
		response := httptest.NewRecorder()
		c, _ := gin.CreateTestContext(response)
		c.Set("user_id", uint(7))
		c.Request = httptest.NewRequest(http.MethodPost, "/shipper/location", strings.NewReader(`{"latitude":10,"longitude":106,"heading_deg":`+heading+`}`))
		c.Request.Header.Set("Content-Type", "application/json")
		SubmitShipperLocation(c)
		if response.Code != http.StatusBadRequest {
			t.Fatalf("heading=%s: status=%d body=%s", heading, response.Code, response.Body.String())
		}
	}
}

func TestTrackingRequestQueriesHaveDeadlinesAndPropagateCancellation(t *testing.T) {
	for _, path := range []string{"snapshot", "websocket-auth", "shipper-lookup"} {
		for _, cancelled := range []bool{false, true} {
			t.Run(fmt.Sprintf("%s/cancelled=%v", path, cancelled), func(t *testing.T) {
				setupRoleHandlerDB(t, true, false, false)
				checked := false
				check := func(tx *gorm.DB) {
					checked = true
					deadline, ok := tx.Statement.Context.Deadline()
					if !ok || time.Until(deadline) > 5*time.Second {
						t.Error("query has no bounded request deadline")
					}
					if cancelled && !errors.Is(tx.Statement.Context.Err(), context.Canceled) {
						t.Error("request cancellation not propagated")
					}
					tx.AddError(context.DeadlineExceeded)
				}
				if path == "snapshot" {
					database.DB.Callback().Row().Replace("gorm:row", check)
				} else {
					database.DB.Callback().Query().Replace("gorm:query", check)
				}
				ctx, cancel := context.WithCancel(context.Background())
				defer cancel()
				if cancelled {
					cancel()
				}
				response := httptest.NewRecorder()
				c, _ := gin.CreateTestContext(response)
				c.Request = httptest.NewRequest(http.MethodGet, "/tracking/locations", nil).WithContext(ctx)
				switch path {
				case "snapshot":
					ListTrackingLocations(c)
				case "websocket-auth":
					ticket, err := tracking.IssueTicket(7)
					if err != nil {
						t.Fatal(err)
					}
					c.Request.URL.RawQuery = "ticket=" + ticket
					TrackingWebSocket(c)
				case "shipper-lookup":
					c.Set("user_id", uint(7))
					c.Request = httptest.NewRequest(http.MethodPost, "/shipper/location", strings.NewReader(`{"latitude":10,"longitude":106}`)).WithContext(ctx)
					c.Request.Header.Set("Content-Type", "application/json")
					SubmitShipperLocation(c)
				}
				if !checked {
					t.Fatal("query was not checked")
				}
			})
		}
	}
}

func TestGPSRejectsOversizedJSONBeforeDatabaseOrKafka(t *testing.T) {
	response := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(response)
	c.Request = httptest.NewRequest(http.MethodPost, "/shipper/location", strings.NewReader(`{"latitude":10,"longitude":106,"ignored":"`+strings.Repeat("x", 20*1024)+`"}`))
	c.Request.Header.Set("Content-Type", "application/json")
	SubmitShipperLocation(c)
	if response.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
}
