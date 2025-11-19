export interface Message {
  type: 'join' | 'offer' | 'answer' | 'candidate' | 'joined' | 'error' | 'chat';
  to?: string;
  from?: string;
  sdp?: RTCSessionDescriptionInit;
  ice?: RTCIceCandidateInit;
  data?: any;
}

export interface ChatMessage {
  id: string;
  from: string;
  to: string;
  text: string;
  timestamp: number;
  status: 'sending' | 'sent' | 'delivered' | 'failed';
  connectionType?: 'direct' | 'relay';
}

export interface Contact {
  id: string;
  name: string;
  status: 'online' | 'offline';
  lastSeen?: number;
  unreadCount: number;
}

export interface PeerConnection {
  userId: string;
  connection: RTCPeerConnection;
  dataChannel: RTCDataChannel | null;
  status: 'connecting' | 'connected' | 'disconnected' | 'failed';
}
