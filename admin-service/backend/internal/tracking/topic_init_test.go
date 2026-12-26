package tracking

import (
	"context"
	"errors"
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/segmentio/kafka-go"
)

func TestStartConsumerRetriesInitializationForBothTopics(t *testing.T) {
	t.Setenv("KAFKA_TOPIC", "custom-gps")
	t.Setenv("KAFKA_BROKERS", "broker-one:9092, broker-two:9092")
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	var requests [][]string
	var addresses []string
	original := ensureTopicsFn
	t.Cleanup(func() { ensureTopicsFn = original })
	ensureTopicsFn = func(_ context.Context, brokers []string, topics ...string) error {
		addresses = brokers
		requests = append(requests, topics)
		if len(requests) == 1 {
			return kafka.NotController
		}
		cancel()
		return nil
	}
	select {
	case <-StartConsumer(ctx, nil):
	case <-time.After(3 * time.Second):
		t.Fatal("consumer did not stop after canceled initialization")
	}
	wantTopics := []string{"custom-gps", "custom-gps.dlq"}
	if !reflect.DeepEqual(requests, [][]string{wantTopics, wantTopics}) || !slices.Equal(addresses, []string{"broker-one:9092", "broker-two:9092"}) {
		t.Fatalf("topic initialization brokers=%v requests=%v", addresses, requests)
	}
}

type testTopicConnection struct {
	controller kafka.Broker
	create     func(...kafka.TopicConfig) error
	closed     chan struct{}
}

func (c *testTopicConnection) Controller() (kafka.Broker, error) { return c.controller, nil }
func (c *testTopicConnection) CreateTopics(configs ...kafka.TopicConfig) error {
	return c.create(configs...)
}
func (c *testTopicConnection) Close() error {
	if c.closed != nil {
		close(c.closed)
	}
	return nil
}

func TestEnsureTopicsContinuesWhenOneTopicAlreadyExists(t *testing.T) {
	original := dialTopicConn
	t.Cleanup(func() { dialTopicConn = original })
	var dials, topics []string
	dialTopicConn = func(_ context.Context, address string) (topicConn, error) {
		dials = append(dials, address)
		switch address {
		case "bootstrap:9092":
			return &testTopicConnection{controller: kafka.Broker{Host: "controller", Port: 9093}}, nil
		case "controller:9093":
			return &testTopicConnection{create: func(configs ...kafka.TopicConfig) error {
				for _, config := range configs {
					topics = append(topics, config.Topic)
					if config.NumPartitions != 1 || config.ReplicationFactor != 1 {
						t.Errorf("topic configuration = %+v", config)
					}
					if config.Topic == "gps" {
						return kafka.TopicAlreadyExists
					}
				}
				return nil
			}}, nil
		default:
			return nil, errors.New("unexpected broker address")
		}
	}
	if err := EnsureTopics(t.Context(), []string{"bootstrap:9092"}, "gps", "gps.dlq"); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(dials, []string{"bootstrap:9092", "controller:9093"}) || !slices.Equal(topics, []string{"gps", "gps.dlq"}) {
		t.Fatalf("dials=%v topics=%v", dials, topics)
	}
}

func TestEnsureTopicsCancelsAnInFlightControllerRequest(t *testing.T) {
	original := dialTopicConn
	t.Cleanup(func() { dialTopicConn = original })
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	dialTopicConn = func(_ context.Context, address string) (topicConn, error) {
		if address == "bootstrap:9092" {
			return &testTopicConnection{controller: kafka.Broker{Host: "controller", Port: 9093}}, nil
		}
		controller := &testTopicConnection{closed: make(chan struct{})}
		controller.create = func(...kafka.TopicConfig) error {
			cancel()
			select {
			case <-controller.closed:
				return errors.New("connection closed")
			case <-time.After(time.Second):
				t.Error("controller request was not interrupted by cancellation")
				return errors.New("connection left open after cancellation")
			}
		}
		return controller, nil
	}
	if err := EnsureTopics(ctx, []string{"bootstrap:9092"}, "gps"); !errors.Is(err, context.Canceled) {
		t.Fatalf("initialization error = %v, want context cancellation", err)
	}
}
