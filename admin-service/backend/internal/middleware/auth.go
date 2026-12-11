package middleware

import (
	"crypto/subtle"
	"net/http"
	"os"
	"shipment-admin/backend/internal/database"
	"shipment-admin/backend/internal/models"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
)

type Claims struct {
	UserID uint     `json:"user_id"`
	Email  string   `json:"email"`
	Roles  []string `json:"roles"`
	jwt.RegisteredClaims
}

func secret() []byte {
	value := os.Getenv("JWT_SECRET")
	return []byte(value)
}

func GenerateToken(userID uint, email string, roles []string) (string, error) {
	hours := 12
	if raw := os.Getenv("JWT_EXPIRE_HOURS"); raw != "" {
		if parsed, err := time.ParseDuration(raw + "h"); err == nil {
			hours = int(parsed.Hours())
		}
	}
	claims := Claims{
		UserID: userID, Email: email, Roles: roles,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Duration(hours) * time.Hour)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
			Issuer:    "shipment-admin",
		},
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(secret())
}

func AuthRequired() gin.HandlerFunc {
	return func(c *gin.Context) {
		header := c.GetHeader("Authorization")
		parts := strings.SplitN(header, " ", 2)
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"message": "Thiếu access token"})
			return
		}
		claims := &Claims{}
		token, err := jwt.ParseWithClaims(parts[1], claims, func(token *jwt.Token) (interface{}, error) {
			if token.Method != jwt.SigningMethodHS256 {
				return nil, jwt.ErrSignatureInvalid
			}
			return secret(), nil
		}, jwt.WithExpirationRequired(), jwt.WithIssuer("shipment-admin"))
		if err != nil || token == nil || !token.Valid {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"message": "Token không hợp lệ hoặc đã hết hạn"})
			return
		}
		var user models.User
		if err := database.DB.Preload("Roles").First(&user, claims.UserID).Error; err != nil || user.Status != "active" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"message": "Tài khoản không còn hoạt động"})
			return
		}
		roles := []string{}
		for _, r := range user.Roles {
			roles = append(roles, r.RoleName)
		}
		c.Set("user_id", claims.UserID)
		c.Set("email", claims.Email)
		c.Set("roles", roles)
		c.Next()
	}
}

func RequireRoles(required ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		raw, exists := c.Get("roles")
		if !exists {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"message": "Không xác định được vai trò"})
			return
		}
		roles, _ := raw.([]string)
		for _, current := range roles {
			for _, wanted := range required {
				if current == wanted {
					c.Next()
					return
				}
			}
		}
		c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"message": "Bạn không có quyền thực hiện chức năng này"})
	}
}

func CORS(origins []string) gin.HandlerFunc {
	return func(c *gin.Context) {
		origin := c.GetHeader("Origin")
		allowed := false
		for _, item := range origins {
			if strings.TrimSpace(item) == origin || strings.TrimSpace(item) == "*" {
				allowed = true
			}
		}
		if allowed {
			c.Writer.Header().Set("Access-Control-Allow-Origin", origin)
			c.Writer.Header().Set("Vary", "Origin")
			c.Writer.Header().Set("Access-Control-Allow-Credentials", "true")
			c.Writer.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Integration-Key")
			c.Writer.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		}
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}

// IntegrationKeyRequired protects server-to-server endpoints used by other ShipFlow services.
// The integration key must never be exposed in browser-side code.
func IntegrationKeyRequired() gin.HandlerFunc {
	return func(c *gin.Context) {
		expected := strings.TrimSpace(os.Getenv("INTEGRATION_API_KEY"))
		if len(expected) < 32 {
			c.AbortWithStatusJSON(http.StatusServiceUnavailable, gin.H{"message": "Dịch vụ tích hợp chưa được cấu hình INTEGRATION_API_KEY"})
			return
		}
		provided := c.GetHeader("X-Integration-Key")
		if len(provided) != len(expected) || subtle.ConstantTimeCompare([]byte(provided), []byte(expected)) != 1 {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"message": "Khóa tích hợp không hợp lệ"})
			return
		}
		c.Next()
	}
}
