package middleware

import (
	"crypto/subtle"

	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"dc-post/manager-product-and-warehouse/pkg/response"
	"github.com/gin-gonic/gin"
)

func InternalAPIKeyAuth(expectedKey string) gin.HandlerFunc {
	key := []byte(expectedKey)
	return func(c *gin.Context) {
		values := c.Request.Header.Values("X-API-Key")
		if len(key) == 0 || len(values) != 1 || subtle.ConstantTimeCompare([]byte(values[0]), key) != 1 {
			c.Abort()
			response.JSONError(c, apperror.ErrUnauthorized)
			return
		}
		c.Next()
	}
}
