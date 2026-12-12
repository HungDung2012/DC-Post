package tracking

import (
	"context"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

type socketWriter interface {
	WriteJSON(any) error
	SetWriteDeadline(time.Time) error
	Close() error
}
type authorizationCheck func(context.Context, uint) bool
type hubOptions struct {
	queueSize     int
	checkInterval time.Duration
	ttl           time.Duration
	ready         bool
}

var defaultHubOptions = hubOptions{queueSize: 64, checkInterval: 15 * time.Second, ttl: 15 * time.Minute, ready: true}

type client struct {
	conn  socketWriter
	queue chan any
	done  chan struct{}
	once  sync.Once
}
type Hub struct {
	mu      sync.Mutex
	clients map[*client]struct{}
	latest  map[uint]LocationEvent
	stopped map[uint]time.Time
	closed  bool
	wg      sync.WaitGroup
}

func NewHub() *Hub {
	return &Hub{clients: make(map[*client]struct{}), latest: make(map[uint]LocationEvent), stopped: make(map[uint]time.Time)}
}

var DefaultHub = NewHub()

func (h *Hub) remove(c *client) {
	h.mu.Lock()
	delete(h.clients, c)
	h.mu.Unlock()
	c.once.Do(func() { close(c.done); _ = c.conn.Close() })
}
func (h *Hub) add(conn socketWriter, userID uint, check authorizationCheck, opts hubOptions) *client {
	c := &client{conn: conn, queue: make(chan any, opts.queueSize), done: make(chan struct{})}
	h.mu.Lock()
	if h.closed {
		h.mu.Unlock()
		c.once.Do(func() { close(c.done); _ = conn.Close() })
		return c
	}
	h.clients[c] = struct{}{}
	// Queue readiness under the registration lock, before any GPS events.
	if opts.ready {
		c.queue <- map[string]string{"event": "tracking.ready"}
	}
	h.wg.Add(2)
	h.mu.Unlock()
	go func() {
		defer h.wg.Done()
		defer h.remove(c)
		for {
			select {
			case <-c.done:
				return
			case event := <-c.queue:
				_ = conn.SetWriteDeadline(time.Now().Add(4 * time.Second))
				if err := conn.WriteJSON(event); err != nil {
					return
				}
			}
		}
	}()
	// Checks run independently of the writer so a blocked socket cannot postpone revocation.
	go func() {
		defer h.wg.Done()
		defer h.remove(c)
		ticker := time.NewTicker(opts.checkInterval)
		defer ticker.Stop()
		expiry := time.NewTimer(opts.ttl)
		defer expiry.Stop()
		for {
			select {
			case <-c.done:
				return
			case <-expiry.C:
				return
			case <-ticker.C:
				if check != nil {
					ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
					allowed := check(ctx, userID)
					cancel()
					if !allowed {
						return
					}
				}
			}
		}
	}()
	return c
}
func (h *Hub) Broadcast(event LocationEvent) {
	h.mu.Lock()
	previous := h.latest[event.UserID]
	if h.closed || !event.ReceivedAt.After(h.stopped[event.UserID]) ||
		(!event.RecordedAt.After(previous.RecordedAt) && !event.ReceivedAt.After(previous.ReceivedAt)) {
		h.mu.Unlock()
		return
	}
	h.latest[event.UserID] = event
	slow := h.enqueueLocked(event)
	h.mu.Unlock()
	for _, c := range slow {
		h.remove(c)
	}
}

func (h *Hub) BroadcastStopped(userID uint) {
	h.BroadcastStoppedAt(userID, time.Now())
}

func (h *Hub) BroadcastStoppedAt(userID uint, stoppedAt time.Time) {
	h.mu.Lock()
	if h.closed || !stoppedAt.After(h.stopped[userID]) {
		h.mu.Unlock()
		return
	}
	h.stopped[userID] = stoppedAt
	slow := h.enqueueLocked(map[string]any{"event": "shipper.location.stopped", "shipper_user_id": userID})
	if latest := h.latest[userID]; latest.ReceivedAt.After(stoppedAt) {
		// Replay a resumed point after the stop clears the previous session on clients.
		slow = append(slow, h.enqueueLocked(latest)...)
	} else {
		delete(h.latest, userID)
	}
	h.mu.Unlock()
	for _, c := range slow {
		h.remove(c)
	}
}

func (h *Hub) enqueueLocked(event any) []*client {
	slow := make([]*client, 0)
	for c := range h.clients {
		select {
		case c.queue <- event:
		default:
			delete(h.clients, c)
			slow = append(slow, c)
		}
	}
	return slow
}
func (h *Hub) Serve(conn *websocket.Conn, userID uint, check func(context.Context, uint) bool) {
	c := h.add(conn, userID, check, defaultHubOptions)
	defer h.remove(c)
	conn.SetReadLimit(1024)
	for {
		if _, _, err := conn.ReadMessage(); err != nil {
			return
		}
	}
}
func (h *Hub) Close() {
	h.mu.Lock()
	h.closed = true
	clients := make([]*client, 0, len(h.clients))
	for c := range h.clients {
		clients = append(clients, c)
	}
	h.mu.Unlock()
	for _, c := range clients {
		h.remove(c)
	}
	h.wg.Wait()
}
