import { config } from '../config';
import type { Message } from '../types';

export class WebRTCService {
  private readonly peerConnections: Map<string, RTCPeerConnection> = new Map();
  private readonly dataChannels: Map<string, RTCDataChannel> = new Map();
  private readonly connectionTypes: Map<string, 'direct' | 'relay'> = new Map();
  private readonly messageQueues: Map<string, string[]> = new Map();
  private readonly reconnectTimers: Map<string, number> = new Map();
  private readonly disconnectTimers: Map<string, number> = new Map();
  private onMessageCallback?: (from: string, message: string, connectionType: 'direct' | 'relay') => void;
  private onConnectionStateChange?: (userId: string, state: RTCPeerConnectionState) => void;
  private sendSignalingMessage?: (message: Message) => void;
  private readonly reconnectDelay = 2000;
  private readonly disconnectGracePeriod = 5000; // Wait 5s before reconnecting on disconnect

  constructor() {
    console.log('WebRTC Service initialized with ICE servers:', config.iceServers);
    
    // Handle page visibility for WebRTC connections
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        // Page became visible - check all connections
        console.log('📱 Page visible, checking WebRTC connections...');
        this.checkAllConnections();
      }
    });
  }

  setSignalingCallback(callback: (message: Message) => void) {
    this.sendSignalingMessage = callback;
  }

  setMessageCallback(callback: (from: string, message: string, connectionType: 'direct' | 'relay') => void) {
    this.onMessageCallback = callback;
  }

  setConnectionStateCallback(callback: (userId: string, state: RTCPeerConnectionState) => void) {
    this.onConnectionStateChange = callback;
  }

  private async checkConnectionType(userId: string): Promise<'direct' | 'relay'> {
    const peerConnection = this.peerConnections.get(userId);
    if (!peerConnection) return 'direct';

    try {
      const stats = await peerConnection.getStats();
      let connectionType: 'direct' | 'relay' = 'direct';

      for (const report of stats.values()) {
        if (report.type === 'candidate-pair' && report.state === 'succeeded') {
          const localCandidate = stats.get(report.localCandidateId);
          const remoteCandidate = stats.get(report.remoteCandidateId);

          // Check if either candidate is relay (TURN)
          if (localCandidate?.candidateType === 'relay' || remoteCandidate?.candidateType === 'relay') {
            connectionType = 'relay';
            console.log(`🔄 Connection via TURN relay for ${userId}`);
          } else {
            console.log(`⚡ Direct P2P connection for ${userId}`);
          }
        }
      }

      this.connectionTypes.set(userId, connectionType);
      return connectionType;
    } catch (error) {
      console.error('Error checking connection type:', error);
      return 'direct';
    }
  }

  async createPeerConnection(userId: string, isInitiator: boolean): Promise<void> {
    if (this.peerConnections.has(userId)) {
      console.log(`Peer connection already exists for ${userId}`);
      return;
    }

    const peerConnection = new RTCPeerConnection({
      iceServers: config.iceServers,
    });

    this.peerConnections.set(userId, peerConnection);

    // Handle ICE candidates
    peerConnection.onicecandidate = (event) => {
      if (event.candidate && this.sendSignalingMessage) {
        this.sendSignalingMessage({
          type: 'candidate',
          to: userId,
          ice: event.candidate.toJSON(),
        });
      }
    };

    // Handle connection state changes
    peerConnection.onconnectionstatechange = () => {
      console.log(`Connection state for ${userId}:`, peerConnection.connectionState);
      this.onConnectionStateChange?.(userId, peerConnection.connectionState);
      
      if (peerConnection.connectionState === 'failed') {
        console.error(`❌ Connection failed with ${userId}, attempting to reconnect...`);
        this.clearDisconnectTimer(userId);
        this.scheduleReconnect(userId);
      } else if (peerConnection.connectionState === 'disconnected') {
        console.warn(`⚠️ Connection disconnected with ${userId}, waiting before reconnect...`);
        // Don't immediately reconnect on disconnect - might be temporary (screen off)
        // Use a grace period to see if it recovers
        this.scheduleDisconnectHandler(userId);
      } else if (peerConnection.connectionState === 'closed') {
        console.log(`Connection closed with ${userId}`);
        this.clearReconnectTimer(userId);
        this.clearDisconnectTimer(userId);
      } else if (peerConnection.connectionState === 'connected') {
        console.log(`✅ Connection established with ${userId}`);
        this.clearReconnectTimer(userId);
        this.clearDisconnectTimer(userId);
      }
    };

    // Handle ICE connection state changes
    peerConnection.oniceconnectionstatechange = () => {
      console.log(`ICE connection state for ${userId}:`, peerConnection.iceConnectionState);
    };

    if (isInitiator) {
      // Create data channel if we're the initiator
      const dataChannel = peerConnection.createDataChannel('chat', {
        ordered: true,
      });
      this.setupDataChannel(userId, dataChannel);
      this.dataChannels.set(userId, dataChannel);
    } else {
      // Wait for data channel if we're not the initiator
      peerConnection.ondatachannel = (event) => {
        const dataChannel = event.channel;
        this.setupDataChannel(userId, dataChannel);
        this.dataChannels.set(userId, dataChannel);
      };
    }

    if (isInitiator) {
      // Create and send offer
      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);

      if (this.sendSignalingMessage) {
        this.sendSignalingMessage({
          type: 'offer',
          to: userId,
          sdp: offer,
        });
      }
    }
  }

  private setupDataChannel(userId: string, dataChannel: RTCDataChannel) {
    dataChannel.onopen = () => {
      console.log(`Data channel opened with ${userId}`);
      
      // Send any queued messages
      this.flushMessageQueue(userId, dataChannel);
    };

    dataChannel.onclose = () => {
      console.log(`Data channel closed with ${userId}`);
    };

    dataChannel.onerror = (error) => {
      console.error(`Data channel error with ${userId}:`, error);
    };

    dataChannel.onmessage = async (event) => {
      console.log(`Message received from ${userId}:`, event.data);
      const connectionType = await this.checkConnectionType(userId);
      this.onMessageCallback?.(userId, event.data, connectionType);
    };
  }

  private flushMessageQueue(userId: string, dataChannel: RTCDataChannel) {
    const queue = this.messageQueues.get(userId);
    if (!queue || queue.length === 0) return;

    console.log(`📤 Flushing ${queue.length} queued messages for ${userId}`);
    
    while (queue.length > 0 && dataChannel.readyState === 'open') {
      const message = queue.shift();
      if (message) {
        try {
          dataChannel.send(message);
          console.log(`✅ Sent queued message to ${userId}`);
        } catch (error) {
          console.error(`Failed to send queued message to ${userId}:`, error);
          // Put the message back at the front of the queue
          queue.unshift(message);
          break;
        }
      }
    }

    // Clear the queue if all messages were sent
    if (queue.length === 0) {
      this.messageQueues.delete(userId);
    }
  }

  async handleOffer(from: string, sdp: RTCSessionDescriptionInit): Promise<void> {
    await this.createPeerConnection(from, false);
    const peerConnection = this.peerConnections.get(from);
    
    if (!peerConnection) {
      console.error(`No peer connection found for ${from}`);
      return;
    }

    await peerConnection.setRemoteDescription(new RTCSessionDescription(sdp));
    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);

    if (this.sendSignalingMessage) {
      this.sendSignalingMessage({
        type: 'answer',
        to: from,
        sdp: answer,
      });
    }
  }

  async handleAnswer(from: string, sdp: RTCSessionDescriptionInit): Promise<void> {
    const peerConnection = this.peerConnections.get(from);
    
    if (!peerConnection) {
      console.error(`No peer connection found for ${from}`);
      return;
    }

    await peerConnection.setRemoteDescription(new RTCSessionDescription(sdp));
  }

  async handleIceCandidate(from: string, candidate: RTCIceCandidateInit): Promise<void> {
    const peerConnection = this.peerConnections.get(from);
    
    if (!peerConnection) {
      console.error(`No peer connection found for ${from}`);
      return;
    }

    try {
      await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (error) {
      console.error(`Error adding ICE candidate from ${from}:`, error);
    }
  }

  async sendMessage(userId: string, message: string): Promise<'direct' | 'relay' | null> {
    const dataChannel = this.dataChannels.get(userId);
    
    if (!dataChannel) {
      console.error(`No data channel found for ${userId}`);
      return null;
    }

    if (dataChannel.readyState !== 'open') {
      console.warn(`Data channel not ready for ${userId}, queuing message`);
      
      // Queue the message for later delivery
      if (!this.messageQueues.has(userId)) {
        this.messageQueues.set(userId, []);
      }
      this.messageQueues.get(userId)!.push(message);
      
      // Try to reconnect if connection is closed
      if (dataChannel.readyState === 'closed') {
        console.log(`🔄 Data channel closed, attempting to reconnect to ${userId}`);
        // The connection state handler will trigger reconnection
      }
      
      return null;
    }

    try {
      dataChannel.send(message);
      // Check connection type after sending
      const connectionType = await this.checkConnectionType(userId);
      return connectionType;
    } catch (error) {
      console.error(`Error sending message to ${userId}:`, error);
      
      // Queue the message for retry
      if (!this.messageQueues.has(userId)) {
        this.messageQueues.set(userId, []);
      }
      this.messageQueues.get(userId)!.push(message);
      
      return null;
    }
  }

  isConnected(userId: string): boolean {
    const dataChannel = this.dataChannels.get(userId);
    return dataChannel?.readyState === 'open';
  }

  private scheduleReconnect(userId: string) {
    // Clear any existing timer
    this.clearReconnectTimer(userId);
    
    // Don't schedule if already reconnecting
    if (this.reconnectTimers.has(userId)) return;

    console.log(`⏰ Scheduling reconnect for ${userId} in ${this.reconnectDelay}ms`);
    
    const timer = globalThis.setTimeout(() => {
      this.reconnectTimers.delete(userId);
      this.reconnectPeer(userId);
    }, this.reconnectDelay);
    
    this.reconnectTimers.set(userId, timer);
  }

  private clearReconnectTimer(userId: string) {
    const timer = this.reconnectTimers.get(userId);
    if (timer) {
      clearTimeout(timer);
      this.reconnectTimers.delete(userId);
      console.log(`⏹️ Cleared reconnect timer for ${userId}`);
    }
  }

  private clearDisconnectTimer(userId: string) {
    const timer = this.disconnectTimers.get(userId);
    if (timer) {
      clearTimeout(timer);
      this.disconnectTimers.delete(userId);
      console.log(`⏹️ Cleared disconnect timer for ${userId}`);
    }
  }

  private scheduleDisconnectHandler(userId: string) {
    // Clear any existing timer
    this.clearDisconnectTimer(userId);
    
    console.log(`⏰ Scheduling disconnect handler for ${userId} in ${this.disconnectGracePeriod}ms`);
    
    const timer = globalThis.setTimeout(() => {
      this.disconnectTimers.delete(userId);
      
      const peerConnection = this.peerConnections.get(userId);
      if (peerConnection && peerConnection.connectionState === 'disconnected') {
        console.log(`🔄 Connection still disconnected after grace period, attempting ICE restart for ${userId}`);
        this.attemptIceRestart(userId);
      }
    }, this.disconnectGracePeriod);
    
    this.disconnectTimers.set(userId, timer);
  }

  private async attemptIceRestart(userId: string) {
    const peerConnection = this.peerConnections.get(userId);
    if (!peerConnection) {
      console.error(`No peer connection found for ICE restart: ${userId}`);
      return;
    }

    try {
      console.log(`🔄 Attempting ICE restart for ${userId}...`);
      
      // Create new offer with ICE restart
      const offer = await peerConnection.createOffer({ iceRestart: true });
      await peerConnection.setLocalDescription(offer);

      if (this.sendSignalingMessage) {
        this.sendSignalingMessage({
          type: 'offer',
          to: userId,
          sdp: offer,
        });
      }
      
      console.log(`✅ ICE restart offer sent for ${userId}`);
    } catch (error) {
      console.error(`Failed to restart ICE for ${userId}:`, error);
      // If ICE restart fails, try full reconnection
      this.scheduleReconnect(userId);
    }
  }

  private checkAllConnections() {
    console.log('🔍 Checking all WebRTC connections...');
    
    for (const [userId, peerConnection] of this.peerConnections.entries()) {
      const state = peerConnection.connectionState;
      const dataChannel = this.dataChannels.get(userId);
      
      console.log(`  ${userId}: ${state}, channel: ${dataChannel?.readyState || 'none'}`);
      
      // If disconnected or failed, try to recover
      if (state === 'disconnected' || state === 'failed') {
        console.log(`  ⚠️ Connection needs recovery for ${userId}`);
        this.attemptIceRestart(userId);
      }
      
      // If data channel is closed but connection exists, try to reconnect
      if (dataChannel && dataChannel.readyState === 'closed' && state === 'connected') {
        console.log(`  ⚠️ Data channel closed but connection alive for ${userId}, reconnecting...`);
        this.scheduleReconnect(userId);
      }
    }
  }

  private async reconnectPeer(userId: string) {
    console.log(`🔄 Attempting to reconnect to ${userId}...`);
    
    // Close the old connection
    this.closePeerConnection(userId);
    
    // Wait a bit before reconnecting
    await new Promise(resolve => setTimeout(resolve, 500));
    
    try {
      // Create a new connection as initiator
      await this.createPeerConnection(userId, true);
      console.log(`✅ Reconnection initiated for ${userId}`);
    } catch (error) {
      console.error(`Failed to reconnect to ${userId}:`, error);
    }
  }

  closePeerConnection(userId: string) {
    this.clearReconnectTimer(userId);
    this.clearDisconnectTimer(userId);
    
    const dataChannel = this.dataChannels.get(userId);
    if (dataChannel) {
      dataChannel.close();
      this.dataChannels.delete(userId);
    }

    const peerConnection = this.peerConnections.get(userId);
    if (peerConnection) {
      peerConnection.close();
      this.peerConnections.delete(userId);
    }

    console.log(`Closed peer connection with ${userId}`);
  }

  closeAllConnections() {
    // Clear all reconnect timers
    for (const timer of this.reconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.reconnectTimers.clear();
    
    // Clear all disconnect timers
    for (const timer of this.disconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.disconnectTimers.clear();
    
    for (const channel of this.dataChannels.values()) {
      channel.close();
    }
    for (const connection of this.peerConnections.values()) {
      connection.close();
    }
    this.dataChannels.clear();
    this.peerConnections.clear();
    this.connectionTypes.clear();
    this.messageQueues.clear();
  }
}

export const webrtcService = new WebRTCService();
