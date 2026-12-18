package tracking

import (
	"bytes"
	"context"
	"errors"
	"log"
	"strings"
	"testing"
	"time"
)

func TestIdleFetchCanWaitForMessageWithoutAttemptDeadline(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	policy := quickPolicy()
	policy.attemptTimeout = 0 // Fetch waits for data until application shutdown.
	attempts := 0
	var hadDeadline bool
	message := make(chan struct{})
	timer := time.AfterFunc(40*time.Millisecond, func() { close(message) })
	defer timer.Stop()
	// Guard a regression without letting a failed test wait forever.
	guard := time.AfterFunc(time.Second, cancel)
	defer guard.Stop()
	err := retry(ctx, policy, func(attempt context.Context) error {
		attempts++
		if _, ok := attempt.Deadline(); ok {
			hadDeadline = true
		}
		select {
		case <-attempt.Done():
			return attempt.Err()
		case <-message:
			return nil
		}
	})
	if err != nil || hadDeadline || attempts != 1 {
		t.Fatalf("idle fetch treated as failure: err=%v deadline=%v attempts=%d", err, hadDeadline, attempts)
	}
}

func TestIdleFetchStillRetriesRealErrors(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	policy := quickPolicy()
	policy.attemptTimeout = 0
	attempts := 0
	err := retry(ctx, policy, func(context.Context) error {
		attempts++
		if attempts < 3 {
			return errors.New("broker disconnected")
		}
		return nil
	})
	if err != nil || attempts != 3 {
		t.Fatalf("err=%v attempts=%d", err, attempts)
	}
}

func TestShutdownCancelsIdleFetchWithoutLoggingKafkaFailure(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	policy := quickPolicy()
	policy.attemptTimeout = 0
	var output bytes.Buffer
	previous := log.Writer()
	log.SetOutput(&output)
	defer log.SetOutput(previous)
	err := retry(ctx, policy, func(attempt context.Context) error {
		cancel()
		<-attempt.Done()
		return attempt.Err()
	})
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("shutdown returned %v", err)
	}
	if strings.Contains(output.String(), "Kafka GPS attempt failed") {
		t.Fatalf("normal shutdown logged as broker failure: %s", output.String())
	}
}
