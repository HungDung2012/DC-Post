package tracking

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/segmentio/kafka-go"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"shipment-admin/backend/internal/models"
)

type locationStore interface {
	Save(context.Context, LocationEvent) (LocationEvent, error)
}
type committer interface {
	CommitMessages(context.Context, ...kafka.Message) error
}
type messageWriter interface {
	WriteMessages(context.Context, ...kafka.Message) error
}
type broadcaster interface{ Broadcast(LocationEvent) }
type retryPolicy struct{ attemptTimeout, initialDelay, maxDelay time.Duration }

var consumerRetry = retryPolicy{attemptTimeout: 5 * time.Second, initialDelay: 250 * time.Millisecond, maxDelay: 10 * time.Second}
var ensureTopicsFn = EnsureTopics

func retry(ctx context.Context, p retryPolicy, fn func(context.Context) error) error {
	delay := p.initialDelay
	for {
		if err := ctx.Err(); err != nil {
			return err
		}
		attempt := ctx
		cancel := func() {}
		if p.attemptTimeout > 0 {
			attempt, cancel = context.WithTimeout(ctx, p.attemptTimeout)
		}
		err := fn(attempt)
		cancel()
		if err == nil {
			return nil
		}
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if permanent(err) {
			return err
		}
		log.Printf("Kafka GPS attempt failed; retry in %s: %v", delay, err)
		timer := time.NewTimer(delay)
		select {
		case <-ctx.Done():
			timer.Stop()
			return ctx.Err()
		case <-timer.C:
		}
		delay *= 2
		if delay > p.maxDelay {
			delay = p.maxDelay
		}
	}
}
func permanent(err error) bool {
	var pgerr *pgconn.PgError
	if errors.As(err, &pgerr) {
		return strings.HasPrefix(pgerr.Code, "22") || strings.HasPrefix(pgerr.Code, "23")
	}
	return false
}
func finite(v float64) bool { return !math.IsNaN(v) && !math.IsInf(v, 0) }
func validateEvent(e LocationEvent) error {
	if e.UserID == 0 || !finite(e.Latitude) || !finite(e.Longitude) || e.Latitude < -90 || e.Latitude > 90 || e.Longitude < -180 || e.Longitude > 180 || e.RecordedAt.IsZero() {
		return errors.New("invalid GPS identity, coordinates or recorded_at")
	}
	if e.AccuracyM != nil && (!finite(*e.AccuracyM) || *e.AccuracyM < 0 || *e.AccuracyM > 100000) {
		return errors.New("invalid GPS accuracy")
	}
	if e.SpeedMPS != nil && (!finite(*e.SpeedMPS) || *e.SpeedMPS < 0) {
		return errors.New("invalid GPS speed")
	}
	if e.HeadingDeg != nil && (!finite(*e.HeadingDeg) || *e.HeadingDeg < 0 || *e.HeadingDeg >= 360) {
		return errors.New("invalid GPS heading")
	}
	return nil
}

type databaseStore struct{ db *gorm.DB }

func (s databaseStore) Save(ctx context.Context, event LocationEvent) (LocationEvent, error) {
	location := models.ShipperLocation{UserID: event.UserID, Latitude: event.Latitude, Longitude: event.Longitude, AccuracyM: event.AccuracyM, SpeedMPS: event.SpeedMPS, HeadingDeg: event.HeadingDeg, RecordedAt: event.RecordedAt, ReceivedAt: event.ReceivedAt, IsSharing: true, StoppedAt: nil}
	result := s.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "user_id"}},
		DoUpdates: clause.AssignmentColumns([]string{"latitude", "longitude", "accuracy_m", "speed_mps", "heading_deg", "recorded_at", "received_at", "is_sharing", "stopped_at"}),
		Where: clause.Where{Exprs: []clause.Expression{clause.Expr{SQL: `(shipper_locations.stopped_at IS NULL AND EXCLUDED.recorded_at > shipper_locations.recorded_at)
			OR EXCLUDED.received_at > shipper_locations.stopped_at`}}},
	}).Create(&location)
	if result.Error != nil {
		return LocationEvent{}, result.Error
	}
	if result.RowsAffected == 0 {
		// A different instance, an earlier event, or a previous process may own
		// this timestamp already. Broadcast the stored winner, including after
		// a restart with an empty hub, so live data agrees with snapshots.
		var stored models.ShipperLocation
		if err := s.db.WithContext(ctx).Where("user_id = ?", event.UserID).Take(&stored).Error; err != nil {
			return LocationEvent{}, err
		}
		if !stored.IsSharing {
			return LocationEvent{}, nil
		}
		event.Latitude = stored.Latitude
		event.Longitude = stored.Longitude
		event.AccuracyM = stored.AccuracyM
		event.SpeedMPS = stored.SpeedMPS
		event.HeadingDeg = stored.HeadingDeg
		event.RecordedAt = stored.RecordedAt
		event.ReceivedAt = stored.ReceivedAt
	}
	return event, nil
}
func processMessage(ctx context.Context, message kafka.Message, store locationStore, commits committer, deadLetters messageWriter, hub broadcaster, policy retryPolicy) error {
	var event LocationEvent
	invalid := json.Unmarshal(message.Value, &event)
	if invalid == nil {
		invalid = validateEvent(event)
	}
	if invalid == nil {
		if event.ReceivedAt.IsZero() {
			event.ReceivedAt = message.Time
		}
		// Match pgx/PostgreSQL microsecond precision before persistence and fanout.
		event.RecordedAt = event.RecordedAt.UTC().Truncate(time.Microsecond)
		if event.ReceivedAt.IsZero() {
			event.ReceivedAt = time.Now().UTC()
		}
		incoming := event
		invalid = retry(ctx, policy, func(attempt context.Context) error {
			var err error
			event, err = store.Save(attempt, incoming)
			return err
		})
		if invalid != nil && !permanent(invalid) {
			return invalid
		}
	}
	if invalid != nil {
		// Preserve bytes without base64 growth that can exceed broker limits.
		reason := invalid.Error()
		if len(reason) > 512 {
			reason = reason[:512]
		}
		sourceTopic := message.Topic
		if len(sourceTopic) > 249 {
			sourceTopic = sourceTopic[:249]
		}
		rejected := kafka.Message{Key: message.Key, Value: message.Value, Time: time.Now().UTC(), Headers: []kafka.Header{
			{Key: "gps-source-topic", Value: []byte(sourceTopic)},
			{Key: "gps-source-partition", Value: []byte(strconv.Itoa(message.Partition))},
			{Key: "gps-source-offset", Value: []byte(strconv.FormatInt(message.Offset, 10))},
			{Key: "gps-error", Value: []byte(reason)},
		}}
		if err := retry(ctx, policy, func(attempt context.Context) error {
			return deadLetters.WriteMessages(attempt, rejected)
		}); err != nil {
			return err
		}
		log.Printf("Kafka GPS quarantined topic=%s partition=%d offset=%d: %v", message.Topic, message.Partition, message.Offset, invalid)
	}
	if err := retry(ctx, policy, func(attempt context.Context) error { return commits.CommitMessages(attempt, message) }); err != nil {
		return err
	}
	// Each instance must publish even when another instance already persisted the event.
	if invalid == nil && event.UserID != 0 {
		hub.Broadcast(event)
	}
	return nil
}
func ConsumerGroup() string {
	group := strings.TrimSpace(os.Getenv("KAFKA_GROUP_ID"))
	if group == "" {
		group = "shipment-gps-tracking"
	}
	instance := strings.TrimSpace(os.Getenv("KAFKA_INSTANCE_ID"))
	if instance == "" {
		instance = "local-single"
	}
	return group + "-" + instance
}

// StartConsumer returns a completion signal. Cancel ctx and wait before closing the DB.
func StartConsumer(ctx context.Context, db *gorm.DB) <-chan struct{} {
	done := make(chan struct{})
	brokerList, topic, group := brokers(), Topic(), ConsumerGroup()
	dlqTopic := topic + ".dlq"
	go func() {
		defer close(done)
		err := retry(ctx, consumerRetry, func(attempt context.Context) error {
			return ensureTopicsFn(attempt, brokerList, topic, dlqTopic)
		})
		if err != nil || ctx.Err() != nil {
			return
		}
		reader := kafka.NewReader(kafka.ReaderConfig{Brokers: brokerList, Topic: topic, GroupID: group, StartOffset: kafka.FirstOffset, MinBytes: 1, MaxBytes: 10e6, CommitInterval: 0, ReadBackoffMin: 250 * time.Millisecond, ReadBackoffMax: time.Second})
		dlq := &kafka.Writer{Addr: kafka.TCP(brokerList...), Topic: dlqTopic, RequiredAcks: kafka.RequireAll, Async: false, ReadTimeout: 5 * time.Second, WriteTimeout: 5 * time.Second, MaxAttempts: 3, AllowAutoTopicCreation: true}
		defer reader.Close()
		defer dlq.Close()
		log.Printf("Kafka GPS consumer topic=%q group=%q brokers=%v", topic, group, brokerList)
		// An empty topic is normal: GPS samples are at least 15 seconds apart.
		// Fetch is a long poll tied to shutdown, not a five-second write attempt.
		fetchRetry := consumerRetry
		fetchRetry.attemptTimeout = 0
		for {
			var message kafka.Message
			err := retry(ctx, fetchRetry, func(attempt context.Context) error {
				var err error
				message, err = reader.FetchMessage(attempt)
				return err
			})
			if err != nil {
				return
			}
			if err := processMessage(ctx, message, databaseStore{db}, reader, dlq, DefaultHub, consumerRetry); err != nil {
				if ctx.Err() == nil {
					log.Printf("Kafka GPS consumer stopped without commit: %v", fmt.Errorf("process offset %d: %w", message.Offset, err))
				}
				return
			}
		}
	}()
	return done
}
