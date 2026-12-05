package main

import (
	"log"
	"os"
	"strings"

	"shipment-admin/backend/internal/database"
	"shipment-admin/backend/internal/handlers"
	"shipment-admin/backend/internal/middleware"

	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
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

	if os.Getenv("GIN_MODE") == "release" {
		gin.SetMode(gin.ReleaseMode)
	}
	router := gin.Default()
	_ = router.SetTrustedProxies(nil)
	allowed := strings.Split(getEnv("CORS_ORIGINS", "http://localhost:5173"), ",")
	router.Use(middleware.CORS(allowed))

	router.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{"status": "ok", "service": "shipment-admin-api"})
	})

	api := router.Group("/api/v1")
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

		admin.GET("/shops", handlers.ListShops)
		admin.POST("/shops", handlers.CreateShop)
		admin.PUT("/shops/:id", handlers.UpdateShop)
		admin.PATCH("/shops/:id/status", handlers.UpdateShopStatus)

		admin.GET("/shippers", handlers.ListShippers)
		admin.POST("/shippers", handlers.CreateShipper)
		admin.PUT("/shippers/:id", handlers.UpdateShipper)
		admin.PATCH("/shippers/:id/status", handlers.UpdateShipperStatus)

		admin.GET("/warehouses", handlers.ListWarehouses)
		admin.POST("/warehouses", handlers.CreateWarehouse)
		admin.PUT("/warehouses/:id", handlers.UpdateWarehouse)
		admin.PATCH("/warehouses/:id/status", handlers.UpdateWarehouseStatus)

		admin.GET("/orders", handlers.ListOrders)
		admin.POST("/orders", handlers.CreateOrder)
		admin.PATCH("/orders/:id/dispatch", handlers.DispatchOrder)
		admin.PATCH("/orders/:id/status", handlers.ChangeOrderStatus)
		admin.GET("/options", handlers.Options)
		admin.GET("/statistics", handlers.Statistics)
		admin.GET("/orders/:id", handlers.GetOrder)
	}

	shipper := api.Group("/shipper")
	shipper.Use(middleware.AuthRequired(), middleware.RequireRoles("Shipper"))
	{
		shipper.GET("/profile", handlers.GetShipperProfile)
		shipper.GET("/orders", handlers.ShipperOrders)
		shipper.PATCH("/orders/:id/status", handlers.UpdateShipperOrderStatus)
	}

	port := getEnv("APP_PORT", "8080")
	log.Printf("API đang chạy tại http://localhost:%s", port)
	if err := router.Run(getEnv("APP_HOST", "127.0.0.1") + ":" + port); err != nil {
		log.Fatal(err)
	}
}

func getEnv(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
