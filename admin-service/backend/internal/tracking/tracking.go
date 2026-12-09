package tracking

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/segmentio/kafka-go"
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
			Balancer: &kafka.Hash{}, RequiredAcks: kafka.RequireAll,
			Async: false, BatchTimeout: 50 * time.Millisecond,
			ReadTimeout: 5 * time.Second, WriteTimeout: 5 * time.Second, MaxAttempts: 3,
		}
	}
	return producer
}

func PublishLocation(ctx context.Context, event LocationEvent) error {
	if err := validateEvent(event); err != nil {
		return err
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
