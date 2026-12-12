package handlers

import (
	"strconv"

	"github.com/gin-gonic/gin"
)

func hasRole(roles []string, wanted string) bool {
	for _, r := range roles {
		if r == wanted {
			return true
		}
	}
	return false
}
func paging(c *gin.Context) (int, int) {
	p, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	l, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))
	if p < 1 {
		p = 1
	}
	if l < 1 || l > 100 {
		l = 10
	}
	return p, l
}

var shipperTransitions = map[string][]string{
	"PENDING_PICKUP": {"PICKED_UP"},
	"PICKED_UP":      {"DELIVERING"},
	"DELIVERING":     {"DELIVERED", "FAILED"},
}
