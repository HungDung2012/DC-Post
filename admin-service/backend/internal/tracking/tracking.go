package tracking

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"github.com/segmentio/kafka-go"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"shipment-admin/backend/internal/models"
)

const defaultTopic = "shipper-gps"

type LocationEvent struct {
	Event        string    `json:"event"`
	UserID       uint      `json:"shipper_user_id"`
	FullName     string    `json:"shipper_name"`
	VehiclePlate string    `json:"vehicle_plate"`
	Area         string    `json:"area"`
	Latitude     float64   `json:"latitude"`
	Longitude    float64   `json:"longitude"`
	AccuracyM    *float64  `json:"accuracy_m,omitempty"`
	SpeedMPS     *float64  `json:"speed_mps,omitempty"`
	HeadingDeg   *float64  `json:"heading_deg,omitempty"`
	RecordedAt   time.Time `json:"recorded_at"`
	ReceivedAt   time.Time `json:"received_at"`
}

func Topic() string {
	if v := strings.TrimSpace(os.Getenv("KAFKA_TOPIC")); v != "" {
		return v
	}
	return defaultTopic
}

func brokers() []string {
	raw := strings.TrimSpace(os.Getenv("KAFKA_BROKERS"))
	if raw == "" {
		raw = "localhost:9092"
	}
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, part := range parts {
		if v := strings.TrimSpace(part); v != "" {
			out = append(out, v)
		}
	}
	return out
}

var (
	writerMu sync.Mutex
	producer *kafka.Writer
)

func getProducer() *kafka.Writer {
	writerMu.Lock()
	defer writerMu.Unlock()
	if producer == nil {
		producer = &kafka.Writer{
			Addr: kafka.TCP(brokers()...), Topic: Topic(),
			Balancer: &kafka.Hash{}, RequiredAcks: kafka.RequireOne,
			Async: false, BatchTimeout: 50 * time.Millisecond,
		}
	}
	return producer
}

func PublishLocation(ctx context.Context, event LocationEvent) error {
	if event.UserID == 0 {
		return errors.New("missing shipper user id")
	}
	payload, err := json.Marshal(event)
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(ctx, 6*time.Second)
	defer cancel()
	return getProducer().WriteMessages(ctx, kafka.Message{
		Key:   []byte(strconv.FormatUint(uint64(event.UserID), 10)),
		Value: payload, Time: event.RecordedAt,
	})
}

func CloseProducer() error {
	writerMu.Lock()
	defer writerMu.Unlock()
	if producer == nil {
		return nil
	}
	err := producer.Close()
	producer = nil
	return err
}

type Hub struct {
	mu      sync.Mutex
	clients map[*websocket.Conn]struct{}
}

var DefaultHub = &Hub{clients: make(map[*websocket.Conn]struct{})}

func (h *Hub) add(conn *websocket.Conn) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.clients[conn] = struct{}{}
}
func (h *Hub) remove(conn *websocket.Conn) {
	h.mu.Lock()
	defer h.mu.Unlock()
	delete(h.clients, conn)
	_ = conn.Close()
}
func (h *Hub) Broadcast(event LocationEvent) {
	payload, err := json.Marshal(event)
	if err != nil {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	for conn := range h.clients {
		_ = conn.SetWriteDeadline(time.Now().Add(4 * time.Second))
		if err := conn.WriteMessage(websocket.TextMessage, payload); err != nil {
			delete(h.clients, conn)
			_ = conn.Close()
		}
	}
}

func (h *Hub) Serve(conn *websocket.Conn) {
	h.add(conn)
	defer h.remove(conn)
	conn.SetReadLimit(1024)
	for {
		if _, _, err := conn.ReadMessage(); err != nil {
			return
		}
	}
}

// Short-lived, single-use tickets avoid putting long-lived JWTs in WebSocket URLs.
type ticketRecord struct {
	UserID    uint
	ExpiresAt time.Time
}

var ticketStore = struct {
	sync.Mutex
	items map[string]ticketRecord
}{items: make(map[string]ticketRecord)}

func IssueTicket(userID uint) (string, error) {
	if userID == 0 {
		return "", errors.New("invalid user")
	}
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	token := base64.RawURLEncoding.EncodeToString(buf)
	ticketStore.Lock()
	defer ticketStore.Unlock()
	now := time.Now()
	for key, item := range ticketStore.items {
		if now.After(item.ExpiresAt) {
			delete(ticketStore.items, key)
		}
	}
	ticketStore.items[token] = ticketRecord{UserID: userID, ExpiresAt: now.Add(30 * time.Second)}
	return token, nil
}

func ConsumeTicket(token string) (uint, bool) {
	ticketStore.Lock()
	defer ticketStore.Unlock()
	item, ok := ticketStore.items[token]
	delete(ticketStore.items, token)
	if !ok || time.Now().After(item.ExpiresAt) {
		return 0, false
	}
	return item.UserID, true
}

func CheckOrigin(r *http.Request) bool {
	origin := r.Header.Get("Origin")
	if origin == "" {
		return true
	}
	rawOrigins := strings.TrimSpace(os.Getenv("CORS_ORIGINS"))
	if rawOrigins == "" {
		rawOrigins = "http://localhost:5173,http://127.0.0.1:5173"
	}
	for _, allowed := range strings.Split(rawOrigins, ",") {
		allowed = strings.TrimSpace(allowed)
		if allowed == "*" || allowed == origin {
			return true
		}
	}
	return false
}

func StartConsumer(ctx context.Context, db *gorm.DB) {
	group := strings.TrimSpace(os.Getenv("KAFKA_GROUP_ID"))
	if group == "" {
		group = "shipment-gps-tracking"
	}
	reader := kafka.NewReader(kafka.ReaderConfig{
		Brokers: brokers(), Topic: Topic(), GroupID: group,
		MinBytes: 1, MaxBytes: 10e6, CommitInterval: 0,
	})
	go func() {
		defer reader.Close()
		log.Printf("Kafka GPS consumer đang chờ topic %q tại %v", Topic(), brokers())
		for {
			message, err := reader.FetchMessage(ctx)
			if err != nil {
				if ctx.Err() != nil {
					return
				}
				log.Printf("Kafka GPS: chưa đọc được message: %v", err)
				select {
				case <-ctx.Done():
					return
				case <-time.After(2 * time.Second):
					continue
				}
			}
			var event LocationEvent
			if err := json.Unmarshal(message.Value, &event); err != nil {
				log.Printf("Kafka GPS: bỏ qua message JSON không hợp lệ: %v", err)
				_ = reader.CommitMessages(ctx, message)
				continue
			}
			if event.UserID == 0 || event.Latitude < -90 || event.Latitude > 90 || event.Longitude < -180 || event.Longitude > 180 {
				log.Printf("Kafka GPS: bỏ qua tọa độ không hợp lệ cho user_id=%d", event.UserID)
				_ = reader.CommitMessages(ctx, message)
				continue
			}
			if event.RecordedAt.IsZero() {
				event.RecordedAt = message.Time
			}
			if event.RecordedAt.IsZero() {
				event.RecordedAt = time.Now()
			}
			event.ReceivedAt = time.Now()
			location := models.ShipperLocation{
				UserID: event.UserID, Latitude: event.Latitude, Longitude: event.Longitude,
				AccuracyM: event.AccuracyM, SpeedMPS: event.SpeedMPS, HeadingDeg: event.HeadingDeg,
				RecordedAt: event.RecordedAt, ReceivedAt: event.ReceivedAt,
			}
			for {
				err := db.Clauses(clause.OnConflict{
					Columns:   []clause.Column{{Name: "user_id"}},
					DoUpdates: clause.AssignmentColumns([]string{"latitude", "longitude", "accuracy_m", "speed_mps", "heading_deg", "recorded_at", "received_at"}),
				}).Create(&location).Error
				if err == nil {
					break
				}
				log.Printf("Kafka GPS: không lưu được vị trí user_id=%d: %v", event.UserID, err)
				select {
				case <-ctx.Done():
					return
				case <-time.After(2 * time.Second):
				}
			}
			if err := reader.CommitMessages(ctx, message); err != nil {
				log.Printf("Kafka GPS: commit lỗi: %v", err)
			}
			DefaultHub.Broadcast(event)
		}
	}()
}
