package server

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"log"
	"net/http"
	"sync"
	"time"

	"ican-p2p-signaling/pool"

	"github.com/gorilla/websocket"
	"github.com/pion/webrtc/v3"
)

var upgrader = websocket.Upgrader{
	CheckOrigin:     func(r *http.Request) bool { return true },
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
}

// Message represents a signaling message
type Message struct {
	Type string                     `json:"type"` // join, offer, answer, candidate
	To   string                     `json:"to,omitempty"`
	From string                     `json:"from,omitempty"`
	SDP  *webrtc.SessionDescription `json:"sdp,omitempty"`
	ICE  *webrtc.ICECandidateInit   `json:"ice,omitempty"`
	Data map[string]interface{}     `json:"data,omitempty"` // for custom data
}

// Client represents a connected WebSocket client
type Client struct {
	conn     *websocket.Conn
	sendChan chan Message
	userID   string
	mu       sync.Mutex
}

// Server manages WebSocket connections and message routing
type Server struct {
	clients sync.Map // map[userID]*Client
	pool    *pool.Pool
	ctx     context.Context
	cancel  context.CancelFunc

	// Stats
	statsMu        sync.RWMutex
	messagesRouted uint64
	activeClients  int64
}

// NewServer creates a new signaling server with a worker pool
func NewServer(poolSize int) *Server {
	ctx, cancel := context.WithCancel(context.Background())
	return &Server{
		pool:   pool.New(poolSize),
		ctx:    ctx,
		cancel: cancel,
	}
}

// Run starts the HTTP server and listens for WebSocket connections
func (s *Server) Run(addr string) error {
	http.HandleFunc("/ws", s.handleWS)
	http.HandleFunc("/health", s.handleHealth)
	http.HandleFunc("/stats", s.handleStats)

	log.Printf("🚀 Signaling server starting on %s", addr)
	log.Printf("📊 Worker pool size: %d goroutines", 100)

	return http.ListenAndServe(addr, nil)
}

// handleWS handles WebSocket upgrade and client initialization
func (s *Server) handleWS(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("❌ Upgrade error: %v", err)
		return
	}

	// Check if client provided a user ID in query params
	requestedUserID := r.URL.Query().Get("userId")
	var userID string

	if requestedUserID != "" {
		// Client wants to reuse an existing ID
		if _, exists := s.clients.Load(requestedUserID); exists {
			// ID is already in use by another active connection
			log.Printf("⚠️  Requested user ID %s already in use, generating new ID", requestedUserID)
			userID = s.generateUserID()
		} else {
			// Reuse the requested ID
			userID = requestedUserID
			log.Printf("♻️  Reusing user ID: %s", userID)
		}
	} else {
		// Generate unique user ID
		userID = s.generateUserID()
	}

	client := &Client{
		conn:     conn,
		sendChan: make(chan Message, 100),
		userID:   userID,
	}

	s.clients.Store(userID, client)
	s.incrementClients()

	log.Printf("✅ User connected: %s (total: %d)", userID, s.getActiveClients())

	// Send join acknowledgment with assigned userID
	ackMsg := Message{
		Type: "joined",
		From: "server",
		Data: map[string]interface{}{
			"userID": userID,
			"time":   time.Now().Unix(),
		},
	}
	client.sendChan <- ackMsg

	// Start reader/writer goroutines
	go s.readPump(client)
	go s.writePump(client)
}

// generateUserID creates a unique user ID
func (s *Server) generateUserID() string {
	for {
		// Generate random 8-character hex string
		bytes := make([]byte, 4)
		if _, err := rand.Read(bytes); err != nil {
			log.Printf("⚠️  Error generating user ID: %v", err)
			continue
		}
		userID := hex.EncodeToString(bytes)

		// Check if ID already exists
		if _, exists := s.clients.Load(userID); !exists {
			return userID
		}
	}
}

// readPump reads messages from WebSocket and routes them
func (s *Server) readPump(c *Client) {
	defer func() {
		s.disconnectClient(c.userID)
		log.Printf("👋 User disconnected: %s (total: %d)", c.userID, s.getActiveClients())
	}()

	c.conn.SetReadLimit(65536) // 64KB max message size
	c.conn.SetReadDeadline(time.Now().Add(60 * time.Second))
	c.conn.SetPongHandler(func(string) error {
		c.conn.SetReadDeadline(time.Now().Add(60 * time.Second))
		return nil
	})

	for {
		_, msgBytes, err := c.conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				log.Printf("⚠️  WebSocket error for %s: %v", c.userID, err)
			}
			break
		}

		// Process message in worker pool to avoid blocking
		s.pool.Submit(func() {
			var msg Message
			if err := json.Unmarshal(msgBytes, &msg); err != nil {
				log.Printf("❌ Invalid message from %s: %v", c.userID, err)
				return
			}

			msg.From = c.userID // Ensure sender is correct

			// Route message to recipient
			if msg.To == "" {
				log.Printf("⚠️  Message from %s has no recipient", c.userID)
				return
			}

			if destClient, ok := s.clients.Load(msg.To); ok {
				dest := destClient.(*Client)
				select {
				case dest.sendChan <- msg:
					s.incrementMessagesRouted()
				default:
					log.Printf("⚠️  Send buffer full for user %s, dropping message", msg.To)
				}
			} else {
				// Recipient not connected, send error back
				errMsg := Message{
					Type: "error",
					From: "server",
					Data: map[string]interface{}{
						"message": "recipient not connected",
						"to":      msg.To,
					},
				}
				select {
				case c.sendChan <- errMsg:
				default:
				}
			}
		})
	}
}

// writePump writes messages to WebSocket with heartbeat
func (s *Server) writePump(c *Client) {
	ticker := time.NewTicker(30 * time.Second)
	defer func() {
		ticker.Stop()
		c.conn.Close()
	}()

	for {
		select {
		case msg, ok := <-c.sendChan:
			c.conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if !ok {
				c.conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}

			if err := c.conn.WriteJSON(msg); err != nil {
				log.Printf("❌ Write error for %s: %v", c.userID, err)
				return
			}

		case <-ticker.C:
			c.conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}

		case <-s.ctx.Done():
			return
		}
	}
}

// disconnectClient removes client from active connections
func (s *Server) disconnectClient(userID string) {
	if clientInterface, ok := s.clients.LoadAndDelete(userID); ok {
		client := clientInterface.(*Client)
		close(client.sendChan)
		client.conn.Close()
		s.decrementClients()
	}
}

// handleHealth returns server health status
func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status": "healthy",
		"time":   time.Now().Unix(),
	})
}

// handleStats returns server statistics
func (s *Server) handleStats(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	stats := map[string]interface{}{
		"activeClients":  s.getActiveClients(),
		"messagesRouted": s.getMessagesRouted(),
		"time":           time.Now().Unix(),
	}

	json.NewEncoder(w).Encode(stats)
}

// Stats helper methods
func (s *Server) incrementClients() {
	s.statsMu.Lock()
	s.activeClients++
	s.statsMu.Unlock()
}

func (s *Server) decrementClients() {
	s.statsMu.Lock()
	s.activeClients--
	s.statsMu.Unlock()
}

func (s *Server) incrementMessagesRouted() {
	s.statsMu.Lock()
	s.messagesRouted++
	s.statsMu.Unlock()
}

func (s *Server) getActiveClients() int64 {
	s.statsMu.RLock()
	defer s.statsMu.RUnlock()
	return s.activeClients
}

func (s *Server) getMessagesRouted() uint64 {
	s.statsMu.RLock()
	defer s.statsMu.RUnlock()
	return s.messagesRouted
}

// Shutdown gracefully shuts down the server
func (s *Server) Shutdown() {
	log.Println("🛑 Shutting down server...")
	s.cancel()

	// Disconnect all clients
	s.clients.Range(func(key, value interface{}) bool {
		client := value.(*Client)
		s.disconnectClient(client.userID)
		return true
	})

	s.pool.Close()
	log.Println("✅ Server shutdown complete")
}
