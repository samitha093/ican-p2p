import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { signalingService } from '../services/signaling';
import { webrtcService } from '../services/webrtc';
import type { ChatMessage, Contact, Message } from '../types';

interface ChatContextType {
  userId: string | null;
  contacts: Contact[];
  messages: Map<string, ChatMessage[]>;
  isConnected: boolean;
  currentChat: string | null;
  setCurrentChat: (userId: string | null) => void;
  connect: (userId: string) => Promise<void>;
  disconnect: () => void;
  sendMessage: (to: string, text: string) => Promise<void>;
  startChat: (contactId: string) => Promise<void>;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

export const useChatContext = () => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChatContext must be used within ChatProvider');
  }
  return context;
};

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [userId, setUserId] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [messages, setMessages] = useState<Map<string, ChatMessage[]>>(new Map());
  const [currentChat, setCurrentChatState] = useState<string | null>(null);
  const messageIdCounter = useRef(0);
  const currentChatRef = useRef<string | null>(null);

  const setCurrentChat = useCallback((contactId: string | null) => {
    setCurrentChatState(contactId);
    currentChatRef.current = contactId;
    
    // Clear unread count when opening a chat
    if (contactId) {
      setContacts((prev) =>
        prev.map((contact) =>
          contact.id === contactId ? { ...contact, unreadCount: 0 } : contact
        )
      );
    }
  }, []);

  const ensureContactExists = useCallback((contactId: string) => {
    setContacts((prev) => {
      // Check if contact already exists
      if (prev.some((c) => c.id === contactId)) {
        console.log(`Contact ${contactId} already exists`);
        return prev;
      }
      
      // Add new contact
      console.log(`✨ Adding new contact: ${contactId}`);
      const newContact: Contact = {
        id: contactId,
        name: contactId,
        status: 'offline',
        unreadCount: 0,
      };
      return [...prev, newContact];
    });
  }, []);

  const addMessage = useCallback((message: ChatMessage) => {
    setMessages((prev) => {
      const newMessages = new Map(prev);
      const chatKey = message.from === userId ? message.to : message.from;
      const chatMessages = newMessages.get(chatKey) || [];
      newMessages.set(chatKey, [...chatMessages, message]);
      return newMessages;
    });

    // Ensure contact exists for incoming messages
    if (message.from !== userId) {
      ensureContactExists(message.from);
    }

    // Update contact's unread count (use ref to get current value)
    if (message.from !== userId && message.from !== currentChatRef.current) {
      setContacts((prev) =>
        prev.map((contact) =>
          contact.id === message.from
            ? { ...contact, unreadCount: contact.unreadCount + 1 }
            : contact
        )
      );
    }
  }, [userId, ensureContactExists]);

  const updateMessageStatus = useCallback((messageId: string, status: ChatMessage['status']) => {
    setMessages((prev) => {
      const newMessages = new Map(prev);
      for (const [key, msgs] of newMessages.entries()) {
        const updatedMsgs = msgs.map((msg) =>
          msg.id === messageId ? { ...msg, status } : msg
        );
        if (updatedMsgs !== msgs) {
          newMessages.set(key, updatedMsgs);
        }
      }
      return newMessages;
    });
  }, []);

  const handleSignalingMessage = useCallback(async (message: Message) => {
    console.log('📨 Handling signaling message:', message);

    switch (message.type) {
      case 'offer':
        if (message.from && message.sdp) {
          console.log(`📞 Received offer from ${message.from}`);
          // Ensure contact exists when receiving an offer
          ensureContactExists(message.from);
          await webrtcService.handleOffer(message.from, message.sdp);
        }
        break;

      case 'answer':
        if (message.from && message.sdp) {
          console.log(`✅ Received answer from ${message.from}`);
          await webrtcService.handleAnswer(message.from, message.sdp);
        }
        break;

      case 'candidate':
        if (message.from && message.ice) {
          await webrtcService.handleIceCandidate(message.from, message.ice);
        }
        break;

      case 'error':
        console.error('❌ Signaling error:', message.data);
        break;

      default:
        console.warn('⚠️ Unknown message type:', message.type);
    }
  }, [ensureContactExists]);

  const handleWebRTCMessage = useCallback((from: string, messageText: string, connectionType: 'direct' | 'relay') => {
    console.log(`💬 Received WebRTC message from ${from} via ${connectionType}: ${messageText}`);
    const message: ChatMessage = {
      id: `msg-${Date.now()}-${messageIdCounter.current++}`,
      from,
      to: userId!,
      text: messageText,
      timestamp: Date.now(),
      status: 'delivered',
      connectionType,
    };

    addMessage(message);
  }, [userId, addMessage]);

  const handleConnectionStateChange = useCallback((contactUserId: string, state: RTCPeerConnectionState) => {
    setContacts((prev) =>
      prev.map((contact) =>
        contact.id === contactUserId
          ? {
              ...contact,
              status: state === 'connected' ? 'online' : 'offline',
            }
          : contact
      )
    );
  }, []);

  const connect = useCallback(async (_newUserId: string) => {
    try {
      // Get or create persistent user ID
      const persistentUserId = signalingService.getOrCreateUserId();
      console.log('🔑 Using user ID:', persistentUserId);

      // Set up WebRTC callbacks
      webrtcService.setSignalingCallback((message) => {
        signalingService.send(message);
      });
      webrtcService.setMessageCallback(handleWebRTCMessage);
      webrtcService.setConnectionStateCallback(handleConnectionStateChange);

      // Register callbacks BEFORE connecting
      signalingService.onMessage(handleSignalingMessage);
      signalingService.onConnected(() => {
        setIsConnected(true);
        console.log('🟢 Connection established');
      });
      signalingService.onDisconnected(() => {
        setIsConnected(false);
        console.log('🔴 Connection lost');
      });

      // Connect to signaling server (server will assign user ID or confirm existing one)
      await signalingService.connect(persistentUserId);
      
      // Get the actual user ID assigned by server
      const assignedUserId = signalingService.getUserId();
      if (assignedUserId) {
        setUserId(assignedUserId);
        setIsConnected(true); // Ensure state is set
        console.log('✅ Successfully connected with user ID:', assignedUserId);
      }
    } catch (error) {
      console.error('Failed to connect:', error);
      setIsConnected(false);
      throw error;
    }
  }, [handleWebRTCMessage, handleConnectionStateChange, handleSignalingMessage]);

  const disconnect = useCallback(() => {
    signalingService.disconnect();
    webrtcService.closeAllConnections();
    setIsConnected(false);
    setUserId(null);
    setContacts([]);
    setMessages(new Map());
    setCurrentChat(null);
  }, [setCurrentChat]);

  const sendMessage = useCallback(async (to: string, text: string) => {
    if (!userId) return;

    const messageId = `msg-${Date.now()}-${messageIdCounter.current++}`;
    const message: ChatMessage = {
      id: messageId,
      from: userId,
      to,
      text,
      timestamp: Date.now(),
      status: 'sending',
    };

    addMessage(message);

    // Try to send via WebRTC and get connection type
    const connectionType = await webrtcService.sendMessage(to, text);
    
    if (connectionType) {
      // Update message with connection type and status
      setMessages((prev) => {
        const newMessages = new Map(prev);
        const chatMessages = newMessages.get(to) || [];
        const updatedMessages = chatMessages.map((msg) =>
          msg.id === messageId 
            ? { ...msg, status: 'sent' as const, connectionType } 
            : msg
        );
        newMessages.set(to, updatedMessages);
        return newMessages;
      });
    } else {
      updateMessageStatus(messageId, 'failed');
    }
  }, [userId, addMessage, updateMessageStatus]);

  const startChat = useCallback(async (contactId: string) => {
    // Check if contact already exists
    const existingContact = contacts.find((c) => c.id === contactId);
    
    if (!existingContact) {
      // Add new contact
      const newContact: Contact = {
        id: contactId,
        name: contactId,
        status: 'offline',
        unreadCount: 0,
      };
      setContacts((prev) => [...prev, newContact]);
    }

    // Initiate WebRTC connection
    await webrtcService.createPeerConnection(contactId, true);
    
    // Set as current chat (this will also clear unread count)
    setCurrentChat(contactId);
  }, [contacts, setCurrentChat]);

  const value: ChatContextType = {
    userId,
    contacts,
    messages,
    isConnected,
    currentChat,
    setCurrentChat,
    connect,
    disconnect,
    sendMessage,
    startChat,
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
};
