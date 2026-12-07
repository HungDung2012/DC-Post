package middleware

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"shipment-admin/backend/internal/database"
)

func TestAuthenticationLookupBoundsDatabaseWorkAndPropagatesCancellation(t *testing.T) {
	for _, cancelled := range []bool{false, true} {
		t.Run(fmt.Sprintf("cancelled=%v", cancelled), func(t *testing.T) {
			db, err := gorm.Open(postgres.Open("host=invalid user=test dbname=test sslmode=disable"), &gorm.Config{DryRun: true, DisableAutomaticPing: true, SkipDefaultTransaction: true})
			if err != nil {
				t.Fatal(err)
			}
			prior := database.DB
			database.DB = db
			t.Cleanup(func() { database.DB = prior })
			checked := false
			db.Callback().Query().Replace("gorm:query", func(tx *gorm.DB) {
				checked = true
				deadline, ok := tx.Statement.Context.Deadline()
				if !ok || time.Until(deadline) > 3*time.Second {
					t.Error("authentication database lookup has no bounded deadline")
				}
				if cancelled && tx.Statement.Context.Err() != context.Canceled {
					t.Error("authentication lost request cancellation")
				}
				tx.AddError(context.DeadlineExceeded)
			})
			t.Setenv("JWT_SECRET", "unit-test-signing-secret")
			token, err := GenerateToken(7, "admin@example.test", []string{"Admin"})
			if err != nil {
				t.Fatal(err)
			}
			response := httptest.NewRecorder()
			c, _ := gin.CreateTestContext(response)
			ctx, cancel := context.WithCancel(context.Background())
			defer cancel()
			if cancelled {
				cancel()
			}
			c.Request = httptest.NewRequest(http.MethodGet, "/tracking/locations", nil).WithContext(ctx)
			c.Request.Header.Set("Authorization", "Bearer "+token)
			AuthRequired()(c)
			if !checked || response.Code != http.StatusUnauthorized {
				t.Fatalf("query=%v status=%d", checked, response.Code)
			}
		})
	}
}
