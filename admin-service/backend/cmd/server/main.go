package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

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
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	consumerDone := tracking.StartConsumer(ctx, database.DB)

	if os.Getenv("GIN_MODE") == "release" {
		gin.SetMode(gin.ReleaseMode)
	}
	router := gin.Default()
	router.GET("/internal/staff/:id", handlers.InternalStaff)
	router.GET("/internal/shippers/candidates", handlers.InternalShipperCandidates)
	_ = router.SetTrustedProxies(nil)
	allowed := strings.Split(getEnv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174"), ",")
	router.Use(middleware.CORS(allowed))

	router.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{"status": "ok", "service": "shipment-admin-api"})
	})

	api := router.Group("/api/v1")
	api.GET("/staff/shippers", middleware.AuthRequired(), middleware.RequireRoles("Admin", "WarehouseStaff"), handlers.ListStaffShippers)
	api.GET("/internal/shipments/:code/location", handlers.CustomerShipmentLocation)
	auth := api.Group("/auth")
	{
		auth.POST("/login", handlers.Login)
		auth.POST("/logout", middleware.AuthRequired(), handlers.Logout)
		auth.GET("/me", middleware.AuthRequired(), handlers.Me)
	}

	admin := api.Group("/admin")
	admin.Use(middleware.AuthRequired(), middleware.RequireRoles("Admin"))
	{
		admin.GET("/dashboard/summary", handlers.DashboardSummary)

		admin.GET("/users", handlers.ListUsers)
		admin.POST("/users", handlers.CreateUser)
		admin.PUT("/users/:id", handlers.UpdateUser)
		admin.DELETE("/users/:id", handlers.DeleteUser)
		admin.PATCH("/users/:id/status", handlers.UpdateUserStatus)

		admin.GET("/roles", handlers.ListRoles)

		admin.GET("/shippers", handlers.ListShippers)
		admin.POST("/shippers", handlers.CreateShipper)
		admin.PUT("/shippers/:id", handlers.UpdateShipper)
		admin.PATCH("/shippers/:id/status", handlers.UpdateShipperStatus)
		admin.DELETE("/shippers/:id", handlers.DeleteShipper)

		admin.GET("/tracking/locations", handlers.ListTrackingLocations)
		admin.POST("/tracking/ws-ticket", handlers.CreateTrackingWSTicket)
		admin.PUT("/shipments/:code/shipper", handlers.AssignCustomerShipmentShipper)

	}

	// WebSocket authentication uses a short-lived, one-use ticket issued to Admin.
	api.GET("/admin/tracking/ws", handlers.TrackingWebSocket)

	shipper := api.Group("/shipper")
	shipper.Use(middleware.AuthRequired(), middleware.RequireRoles("Shipper"))
	{
		shipper.POST("/location", handlers.SubmitShipperLocation)
		shipper.POST("/location/stop", handlers.StopShipperLocation)
		shipper.GET("/profile", handlers.GetShipperProfile)
		shipper.PUT("/profile", handlers.UpdateShipperProfile)
		shipper.GET("/orders", handlers.ShipperOrders)
		shipper.GET("/warehouses", handlers.ShipperWarehouses)
		shipper.POST("/orders/:id/handover-warehouse", handlers.HandoverShipperOrderToWarehouse)
		shipper.POST("/orders/:id/accept", handlers.AcceptShipperOrder)
		shipper.POST("/orders/:id/decline", handlers.DeclineShipperOrder)
		shipper.PATCH("/orders/:id/status", handlers.UpdateShipperOrderStatus)
	}

	port := getEnv("APP_PORT", "8080")
	log.Printf("API đang chạy tại http://localhost:%s (APP_HOST=%s)", port, getEnv("APP_HOST", "0.0.0.0"))
	server := &http.Server{Addr: getEnv("APP_HOST", "0.0.0.0") + ":" + port, Handler: router, ReadHeaderTimeout: 5 * time.Second}
	serverDone := make(chan error, 1)
	go func() { serverDone <- server.ListenAndServe() }()
	select {
	case <-ctx.Done():
	case err := <-serverDone:
		if !errors.Is(err, http.ErrServerClosed) {
			log.Printf("HTTP server stopped: %v", err)
		}
		stop()
	}
	shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	tracking.DefaultHub.Close()
	if err := server.Shutdown(shutdown); err != nil {
		log.Printf("HTTP shutdown: %v", err)
		_ = server.Close()
	}
	<-consumerDone
	if err := tracking.CloseProducer(); err != nil {
		log.Printf("Kafka writer close: %v", err)
	}
	if sqlDB, err := database.DB.DB(); err == nil {
		_ = sqlDB.Close()
	}
}

func getEnv(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
