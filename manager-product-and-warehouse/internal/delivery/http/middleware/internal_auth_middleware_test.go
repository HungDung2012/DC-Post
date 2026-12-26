package middleware

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestInternalAPIKeyAuth(t *testing.T) {
	for _, tc := range []struct {
		name       string
		configured string
		headers    []string
		want       int
	}{
		{"missing header", "test-key", nil, http.StatusUnauthorized},
		{"empty header", "test-key", []string{""}, http.StatusUnauthorized},
		{"wrong key", "test-key", []string{"wrongkey"}, http.StatusUnauthorized},
		{"unconfigured", "", []string{"test-key"}, http.StatusUnauthorized},
		{"both empty", "", []string{""}, http.StatusUnauthorized},
		{"multiple headers", "test-key", []string{"test-key", "wrongkey"}, http.StatusUnauthorized},
		{"exact match", "test-key", []string{"test-key"}, http.StatusOK},
	} {
		t.Run(tc.name, func(t *testing.T) {
			router := gin.New()
			called := false
			router.GET("/", InternalAPIKeyAuth(tc.configured), func(c *gin.Context) {
				called = true
				c.Status(http.StatusOK)
			})
			req := httptest.NewRequest(http.MethodGet, "/", nil)
			for _, key := range tc.headers {
				req.Header.Add("X-API-Key", key)
			}
			rec := httptest.NewRecorder()
			router.ServeHTTP(rec, req)
			if rec.Code != tc.want || called != (tc.want == http.StatusOK) {
				t.Fatalf("got status %d and called=%t, want status %d", rec.Code, called, tc.want)
			}
			if tc.want == http.StatusUnauthorized && !strings.Contains(rec.Body.String(), `"code":"ERR_UNAUTHORIZED"`) {
				t.Fatalf("unexpected error response: %s", rec.Body)
			}
		})
	}
}
