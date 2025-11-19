# P2P Chat Application

A real-time peer-to-peer chat application built with React, TypeScript, WebRTC, and WebSocket signaling. Messages are sent directly between peers using WebRTC data channels, ensuring privacy and low latency.

## Features

- 🔐 **Direct P2P Communication**: Messages sent directly between peers using WebRTC
- 🌐 **WebSocket Signaling**: Efficient signaling server for connection establishment
- 🔄 **Real-time Messaging**: Instant message delivery with delivery status
- 👥 **Multiple Contacts**: Chat with multiple users simultaneously
- 📱 **Modern UI**: Clean, WhatsApp-inspired interface built with Tailwind CSS
- 🔌 **NAT Traversal**: STUN/TURN servers for connectivity across different networks
- 📊 **Connection Status**: Real-time online/offline status indicators
- 💬 **Unread Messages**: Visual indicators for unread message counts

## Setup Instructions

### Prerequisites

- Node.js (v20.18+)
- npm or yarn
- Running signaling server (see `/signal` directory)

### Installation

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   The `.env` file is already configured with defaults:
   ```env
   VITE_WS_URL=ws://localhost:8080/ws
   VITE_STUN_URL=stun:stun.l.google.com:19302
   VITE_TURN_URL_UDP=turn:turn.lakshan.dev:3478?transport=udp
   VITE_TURN_URL_TCP=turn:turn.lakshan.dev:3478?transport=tcp
   VITE_TURN_USERNAME=webrtc
   VITE_TURN_CREDENTIAL=password123
   ```

3. **Start the signaling server**:
   ```bash
   cd ../signal
   make run
   ```

4. **Start the development server**:
   ```bash
   npm run dev
   ```

5. **Open in browser**:
   Navigate to `http://localhost:5173`

## Usage

### Starting a Chat

1. **Login**: Enter a unique user ID (e.g., "alice", "bob")
2. **Create New Chat**: Click "New Chat" button
3. **Enter Contact ID**: Type the recipient's user ID
4. **Start Messaging**: WebRTC connection will be established automatically

### Testing with Multiple Users

1. Open the app in two different browser windows/tabs
2. Login with different user IDs (e.g., "alice" and "bob")
3. In one window, start a chat with the other user's ID
4. Messages will be sent directly P2P via WebRTC

## Architecture

```
p2p-client/
├── src/
│   ├── components/        # React components
│   ├── context/          # State management
│   ├── services/         # WebRTC & signaling logic
│   ├── types/            # TypeScript types
│   └── config/           # Environment config
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `VITE_WS_URL` | WebSocket signaling server | `ws://localhost:8080/ws` |
| `VITE_STUN_URL` | STUN server | `stun:stun.l.google.com:19302` |
| `VITE_TURN_URL_UDP` | TURN server (UDP) | `turn:turn.lakshan.dev:3478?transport=udp` |
| `VITE_TURN_URL_TCP` | TURN server (TCP) | `turn:turn.lakshan.dev:3478?transport=tcp` |
| `VITE_TURN_USERNAME` | TURN username | `webrtc` |
| `VITE_TURN_CREDENTIAL` | TURN password | `password123` |

## Development

```bash
npm run dev      # Start dev server
npm run build    # Build for production
npm run lint     # Run linter
npm run preview  # Preview production build
```

## Troubleshooting

### Cannot connect to signaling server
- Ensure the signaling server is running on port 8080
- Check the `VITE_WS_URL` in `.env`

### WebRTC connection fails
- Verify STUN/TURN server configuration
- Check both users are online and connected to signaling server
- Look for errors in browser console

### Messages not sending
- Ensure WebRTC data channel is open (check console logs)
- Verify both peers are connected

## Technology Stack

- React 19 + TypeScript
- Vite
- Tailwind CSS v4
- WebRTC APIs
- WebSocket

## License

MIT
