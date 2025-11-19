import { config } from '../config';
import type { Message } from '../types';

export class SignalingService {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 5;
  private readonly reconnectDelay = 2000;
  private userId: string | null = null;
  private onMessageCallback?: (message: Message) => void;
  private onConnectedCallback?: () => void;
  private onDisconnectedCallback?: () => void;
  private isConnecting = false;
  private heartbeatInterval: number | null = null;
  private readonly heartbeatFrequency = 30000; // 30 seconds
  private isPageVisible = true;
  private reconnectTimer: number | null = null;
  private readonly USER_ID_STORAGE_KEY = 'p2p_user_id';

  constructor() {
    // Handle page visibility changes (screen on/off, tab switching)
    document.addEventListener('visibilitychange', () => {
      this.isPageVisible = !document.hidden;
      console.log(`📱 Page visibility changed: ${this.isPageVisible ? 'visible' : 'hidden'}`);
      
      if (this.isPageVisible) {
        // Page became visible - check connection and reconnect if needed
        if (!this.isConnected() && this.userId) {
          console.log('🔄 Page visible again, attempting to reconnect...');
          this.reconnectAttempts = 0; // Reset reconnect attempts
          this.attemptReconnect();
        }
      } else {
        // Page hidden - stop heartbeat to save resources
        this.stopHeartbeat();
      }
    });
  }

  private saveUserId(userId: string) {
    try {
      localStorage.setItem(this.USER_ID_STORAGE_KEY, userId);
      console.log('💾 User ID saved to localStorage:', userId);
    } catch (error) {
      console.error('Failed to save user ID to localStorage:', error);
    }
  }

  private loadUserId(): string | null {
    try {
      const savedUserId = localStorage.getItem(this.USER_ID_STORAGE_KEY);
      if (savedUserId) {
        console.log('📂 Loaded user ID from localStorage:', savedUserId);
      } else {
        console.log('📂 No user ID found in localStorage');
      }
      return savedUserId;
    } catch (error) {
      console.error('Failed to load user ID from localStorage:', error);
      return null;
    }
  }

  getOrCreateUserId(): string {
    const savedUserId = this.loadUserId();
    if (savedUserId) {
      console.log('♻️  Reusing existing user ID:', savedUserId);
      return savedUserId;
    }
    
    // Generate new user ID
    const newUserId = `user_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
    console.log('🆕 Generated new user ID:', newUserId);
    this.saveUserId(newUserId);
    return newUserId;
  }

  private startHeartbeat() {
    this.stopHeartbeat(); // Clear any existing heartbeat
    
    this.heartbeatInterval = globalThis.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send(JSON.stringify({ type: 'ping' }));
          console.log('💓 Heartbeat sent');
        } catch (error) {
          console.error('Failed to send heartbeat:', error);
        }
      }
    }, this.heartbeatFrequency);
  }

  private stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  connect(userId: string): Promise<void> {
    return new Promise((resolve, reject) => {
      // Prevent multiple simultaneous connection attempts
      if (this.isConnecting) {
        console.log('Connection already in progress');
        reject(new Error('Connection already in progress'));
        return;
      }

      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        console.log('Already connected');
        resolve();
        return;
      }

      this.isConnecting = true;
      this.userId = userId;
      
      // Append userId to WebSocket URL if provided
      const wsUrl = userId ? `${config.wsUrl}?userId=${encodeURIComponent(userId)}` : config.wsUrl;
      console.log(`Connecting to ${wsUrl}`);

      try {
        this.ws = new WebSocket(wsUrl);

        this.ws.onopen = () => {
          console.log('WebSocket connected, waiting for server-assigned user ID...');
          this.reconnectAttempts = 0;
          this.startHeartbeat(); // Start keeping connection alive
        };

        this.ws.onmessage = (event) => {
          try {
            const message: Message = JSON.parse(event.data);
            console.log('Received message:', message);

            if (message.type === 'joined') {
              const assignedUserId = message.data?.userID as string;
              if (assignedUserId) {
                // Check if server gave us a different ID than we requested
                if (this.userId && assignedUserId !== this.userId) {
                  console.log(`⚠️  Server assigned different ID: requested ${this.userId}, got ${assignedUserId}`);
                } else {
                  console.log(`✅ Server confirmed user ID: ${assignedUserId}`);
                }
                // Always save the confirmed ID to localStorage
                this.saveUserId(assignedUserId);
                this.userId = assignedUserId;
                this.isConnecting = false;
                this.onConnectedCallback?.();
                resolve();
              }
            } else if (this.onMessageCallback) {
              this.onMessageCallback(message);
            }
          } catch (error) {
            console.error('Error parsing message:', error);
          }
        };

        this.ws.onerror = (error) => {
          console.error('WebSocket error:', error);
          this.isConnecting = false;
          reject(new Error('WebSocket connection error'));
        };

        this.ws.onclose = () => {
          console.log('WebSocket disconnected');
          this.isConnecting = false;
          this.stopHeartbeat(); // Stop heartbeat when disconnected
          this.onDisconnectedCallback?.();
          this.attemptReconnect();
        };
      } catch (error) {
        console.error('Error creating WebSocket:', error);
        this.isConnecting = false;
        reject(error instanceof Error ? error : new Error('Failed to create WebSocket'));
      }
    });
  }

  private attemptReconnect() {
    // Don't reconnect if page is hidden or already attempting
    if (!this.isPageVisible || this.reconnectTimer) {
      return;
    }

    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('Max reconnect attempts reached');
      return;
    }

    this.reconnectAttempts++;
    console.log(`Attempting to reconnect (${this.reconnectAttempts}/${this.maxReconnectAttempts})...`);

    this.reconnectTimer = globalThis.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.userId) {
        this.connect(this.userId).catch((error) => {
          console.error('Reconnect failed:', error);
        });
      }
    }, this.reconnectDelay * this.reconnectAttempts);
  }

  send(message: Message) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      console.error('WebSocket is not connected');
      return false;
    }

    try {
      this.ws.send(JSON.stringify(message));
      return true;
    } catch (error) {
      console.error('Error sending message:', error);
      return false;
    }
  }

  onMessage(callback: (message: Message) => void) {
    this.onMessageCallback = callback;
  }

  onConnected(callback: () => void) {
    this.onConnectedCallback = callback;
  }

  onDisconnected(callback: () => void) {
    this.onDisconnectedCallback = callback;
  }

  disconnect() {
    this.stopHeartbeat();
    
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    
    if (this.ws) {
      this.reconnectAttempts = this.maxReconnectAttempts; // Prevent reconnection
      this.ws.close();
      this.ws = null;
    }
  }

  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  getUserId(): string | null {
    return this.userId;
  }
}

export const signalingService = new SignalingService();
