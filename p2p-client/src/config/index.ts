// Environment configuration
export const config = {
  wsUrl: import.meta.env.VITE_WS_URL || 'ws://localhost:8080/ws',
  iceServers: [
    {
      urls: import.meta.env.VITE_STUN_URL || 'stun:stun.l.google.com:19302',
    },
    {
      urls: [
        import.meta.env.VITE_TURN_URL_UDP || 'turn:turn.lakshan.dev:3478?transport=udp',
        import.meta.env.VITE_TURN_URL_TCP || 'turn:turn.lakshan.dev:3478?transport=tcp',
      ],
      username: import.meta.env.VITE_TURN_USERNAME || 'webrtc',
      credential: import.meta.env.VITE_TURN_CREDENTIAL || 'password123',
    },
  ],
};
