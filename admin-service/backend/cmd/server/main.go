package main

import (
	"context"
	"log"
	"os"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	"shipment-admin/backend/internal/database"
	"shipment-admin/backend/internal/handlers"
	"shipment-admin/backend/internal/middleware"
	"shipment-admin/backend/internal/tracking"
)

func main() {
	_ = godotenv.Load()
	if len(os.Getenv("JWT_SECRET")) < 32 || os.Getenv("JWT_SECRET") == "please-change-this-secret-before-deployment" {
		log.Fatal("Hãy cấu hình JWT_SECRET ngẫu nhiên ít nhất 32 ký tự trong .env")
	}
	if err := database.Connect(); err != nil {
		log.Fatalf("Không thể kết nối PostgreSQL: %v", err)
	}
	if err := database.Migrate(); err != nil {
		log.Fatalf("Không thể migrate database: %v", err)
	}
	if err := database.Seed(); err != nil {
		log.Fatalf("Không thể tạo dữ liệu ban đầu: %v", err)
	}

	// Kafka consumer runs in the background. The API can still start while Kafka is
	// starting; GPS submissions return 503 until the broker becomes available.
	tracking.StartConsumer(context.Background(), database.DB)

	if os.Getenv("GIN_MODE") == "release" {
		gin.SetMode(gin.ReleaseMode)
	}
	router := gin.Default()
	_ = router.SetTrustedProxies(nil)
	allowed := strings.Split(getEnv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174"), ",")
	router.Use(middleware.CORS(allowed))

	router.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{"status": "ok", "service": "shipment-admin-api"})
	})

	api := router.Group("/api/v1")

	// Public customer lookup. Only shipment progress is returned.
	api.GET("/tracking/:code", handlers.PublicTrackOrder)

	// Server-to-server integration used by the Customer/Client order service.
	integrations := api.Group("/integrations")
	integrations.Use(middleware.IntegrationKeyRequired())
	{
		integrations.POST("/orders", handlers.CreateOrderAndAssignShipper)
		integrations.POST("/orders/:id/assign", handlers.AssignExistingOrder)
	}

	auth := api.Group("/auth")
	{
		auth.POST("/login", handlers.Login)
		auth.GET("/me", middleware.AuthRequired(), handlers.Me)
	}

	admin := api.Group("/admin")
	admin.Use(middleware.AuthRequired(), middleware.RequireRoles("Admin"))
	{
		admin.GET("/dashboard/summary", handlers.DashboardSummary)

		admin.GET("/users", handlers.ListUsers)
		admin.POST("/users", handlers.CreateUser)
		admin.PUT("/users/:id", handlers.UpdateUser)
		admin.PATCH("/users/:id/status", handlers.UpdateUserStatus)

		admin.GET("/roles", handlers.ListRoles)

		admin.GET("/shippers", handlers.ListShippers)
		admin.POST("/shippers", handlers.CreateShipper)
		admin.PUT("/shippers/:id", handlers.UpdateShipper)
		admin.PATCH("/shippers/:id/status", handlers.UpdateShipperStatus)
		admin.DELETE("/shippers/:id", handlers.DeleteShipper)

		admin.GET("/tracking/locations", handlers.ListTrackingLocations)
		admin.POST("/tracking/ws-ticket", handlers.CreateTrackingWSTicket)

	}

	// WebSocket authentication uses a short-lived, one-use ticket issued to Admin.
	api.GET("/admin/tracking/ws", handlers.TrackingWebSocket)

	shipper := api.Group("/shipper")
	shipper.Use(middleware.AuthRequired(), middleware.RequireRoles("Shipper"))
	{
		shipper.POST("/location", handlers.SubmitShipperLocation)
		shipper.GET("/profile", handlers.GetShipperProfile)
		shipper.PUT("/profile", handlers.UpdateShipperProfile)
		shipper.GET("/orders", handlers.ShipperOrders)
		shipper.PATCH("/orders/:id/status", handlers.UpdateShipperOrderStatus)
	}

	port := getEnv("APP_PORT", "8080")
	log.Printf("API đang chạy tại http://localhost:%s (APP_HOST=%s)", port, getEnv("APP_HOST", "0.0.0.0"))
	if err := router.Run(getEnv("APP_HOST", "0.0.0.0") + ":" + port); err != nil {
		log.Fatal(err)
	}
}

func getEnv(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
