package middleware

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
)

func TestJWTAuthAndRequireRoles(t *testing.T) {
	const secret = "test-secret"
	now := time.Now()
	for _, tc := range []struct {
		name, role, key string
		method          jwt.SigningMethod
		expires         time.Time
		userID          any
		want            int
		code            string
	}{
		{"missing", "", "", nil, now, nil, 401, "ERR_UNAUTHORIZED"},
		{"invalid signature", "STAFF", "wrong key", jwt.SigningMethodHS256, now.Add(time.Hour), 19, 401, "ERR_UNAUTHORIZED"},
		{"wrong algorithm", "STAFF", secret, jwt.SigningMethodHS384, now.Add(time.Hour), 19, 401, "ERR_UNAUTHORIZED"},
		{"expired", "STAFF", secret, jwt.SigningMethodHS256, now.Add(-time.Minute), 19, 401, "ERR_UNAUTHORIZED"},
		{"missing expiration", "STAFF", secret, jwt.SigningMethodHS256, time.Time{}, 19, 401, "ERR_UNAUTHORIZED"},
		{"missing role", "", secret, jwt.SigningMethodHS256, now.Add(time.Hour), 19, 401, "ERR_UNAUTHORIZED"},
		{"fractional user", "STAFF", secret, jwt.SigningMethodHS256, now.Add(time.Hour), 1.5, 401, "ERR_UNAUTHORIZED"},
		{"customer forbidden", "CUSTOMER", secret, jwt.SigningMethodHS256, now.Add(time.Hour), 19, 403, "ERR_FORBIDDEN"},
		{"staff allowed", "STAFF", secret, jwt.SigningMethodHS256, now.Add(time.Hour), 19, 200, ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/", nil)
			if tc.method != nil {
				claims := jwt.MapClaims{"user_id": tc.userID, "email": "staff@example.test", "role": tc.role}
				if !tc.expires.IsZero() {
					claims["exp"] = tc.expires.Unix()
				}
				token, err := jwt.NewWithClaims(tc.method, claims).SignedString([]byte(tc.key))
				if err != nil {
					t.Fatal(err)
				}
				req.Header.Set("Authorization", "Bearer "+token)
			}
			router := gin.New()
			router.GET("/", JWTAuth(secret), RequireRoles("STAFF", "ADMIN"), func(c *gin.Context) {
				actor := ActorFromContext(c)
				if actor.UserID != 19 || actor.Role != "STAFF" || c.GetString("email") != "staff@example.test" {
					t.Fatalf("incorrect actor: %+v", actor)
				}
				c.Status(http.StatusOK)
			})
			rec := httptest.NewRecorder()
			router.ServeHTTP(rec, req)
			if rec.Code != tc.want || !strings.Contains(rec.Body.String(), tc.code) {
				t.Fatalf("got %d %s, want %d %s", rec.Code, rec.Body, tc.want, tc.code)
			}
		})
	}
}

func TestJWTAuthRoleClaims(t *testing.T) {
	const secret = "test-secret"
	for _, tc := range []struct {
		name     string
		legacy   string
		roles    any
		wantRole string
	}{
		{name: "legacy admin", legacy: "ADMIN", wantRole: "ADMIN"},
		{name: "legacy staff", legacy: "STAFF", wantRole: "STAFF"},
		{name: "legacy customer", legacy: "CUSTOMER", wantRole: "CUSTOMER"},
		{name: "admin", roles: []string{"Admin"}, wantRole: "ADMIN"},
		{name: "warehouse staff", roles: []string{"WarehouseStaff"}, wantRole: "STAFF"},
		{name: "staff alias", roles: []string{"Staff"}, wantRole: "STAFF"},
		{name: "trim and case", roles: []string{"  wAREhousesTAFF  "}, wantRole: "STAFF"},
		{name: "admin first", roles: []string{"Admin", "WarehouseStaff"}, wantRole: "ADMIN"},
		{name: "admin last", roles: []string{"WarehouseStaff", " aDmIn "}, wantRole: "ADMIN"},
		{name: "admin across both claims", legacy: "STAFF", roles: []string{"Admin"}, wantRole: "ADMIN"},
		{name: "legacy admin with staff array", legacy: "ADMIN", roles: []string{"WarehouseStaff"}, wantRole: "ADMIN"},
		{name: "staff with shipper", roles: []string{"Shipper", "WarehouseStaff"}, wantRole: "STAFF"},
		{name: "shipper only", roles: []string{"Shipper"}},
		{name: "unknown roles", roles: []string{"Unknown", "Customer", " "}},
		{name: "unknown legacy role", legacy: "Shipper"},
		{name: "empty array", roles: []string{}},
		{name: "malformed array", roles: "Admin"},
		{name: "malformed array member", roles: []any{"WarehouseStaff", 1}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			claims := jwt.MapClaims{"user_id": 19, "email": "staff@example.test", "exp": time.Now().Add(time.Hour).Unix()}
			if tc.legacy != "" {
				claims["role"] = tc.legacy
			}
			if tc.roles != nil {
				claims["roles"] = tc.roles
			}
			token, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(secret))
			if err != nil {
				t.Fatal(err)
			}
			router := gin.New()
			router.GET("/", JWTAuth(secret), func(c *gin.Context) {
				actor := ActorFromContext(c)
				if actor.UserID != 19 || actor.Role != tc.wantRole || c.GetString("email") != "staff@example.test" {
					t.Fatalf("incorrect actor: %+v", actor)
				}
				c.Status(http.StatusOK)
			})
			req := httptest.NewRequest(http.MethodGet, "/", nil)
			req.Header.Set("Authorization", "Bearer "+token)
			rec := httptest.NewRecorder()
			router.ServeHTTP(rec, req)
			if tc.wantRole == "" {
				if rec.Code != http.StatusUnauthorized || !strings.Contains(rec.Body.String(), "ERR_UNAUTHORIZED") {
					t.Fatalf("got %d %s, want 401 ERR_UNAUTHORIZED", rec.Code, rec.Body)
				}
			} else if rec.Code != http.StatusOK {
				t.Fatalf("got %d %s, want 200", rec.Code, rec.Body)
			}
		})
	}
}

func TestCORSAndRecovery(t *testing.T) {
	router := gin.New()
	router.Use(RecoveryLogger(), CORS())
	router.GET("/panic", func(*gin.Context) { panic("private panic message") })

	preflight := httptest.NewRequest(http.MethodOptions, "/panic", nil)
	preflight.Header.Set("Origin", "https://client.example.test")
	preflight.Header.Set("Access-Control-Request-Method", "GET")
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, preflight)
	if rec.Code != 204 || rec.Header().Get("Access-Control-Allow-Origin") != "*" ||
		!strings.Contains(rec.Header().Get("Access-Control-Allow-Headers"), "Authorization") {
		t.Fatalf("unexpected CORS response: %d %v", rec.Code, rec.Header())
	}

	rec = httptest.NewRecorder()
	router.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/panic", nil))
	if rec.Code != 500 || !strings.Contains(rec.Body.String(), "ERR_INTERNAL_SERVER") ||
		strings.Contains(rec.Body.String(), "private panic message") {
		t.Fatalf("unexpected panic response: %d %s", rec.Code, rec.Body)
	}
}
