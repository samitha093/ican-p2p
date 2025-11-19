import { useState, useRef, useEffect } from 'react';
import { useChatContext } from '../context/ChatContext';

interface ChatWindowProps {
  showOnMobile: boolean;
}

export const ChatWindow: React.FC<ChatWindowProps> = ({ showOnMobile }) => {
  const { currentChat, messages, sendMessage, userId, contacts, setCurrentChat } = useChatContext();
  const [inputMessage, setInputMessage] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const currentContact = contacts.find((c) => c.id === currentChat);
  const chatMessages = currentChat ? messages.get(currentChat) || [] : [];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  useEffect(() => {
    if (currentChat) {
      inputRef.current?.focus();
    }
  }, [currentChat]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!inputMessage.trim() || !currentChat) return;

    sendMessage(currentChat, inputMessage.trim());
    setInputMessage('');
  };

  const handleBackClick = () => {
    setCurrentChat(null);
  };

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (!currentChat) {
    return (
      <div className={`${showOnMobile ? 'flex' : 'hidden'} md:flex flex-1 items-center justify-center bg-gray-50`}>
        <div className="text-center">
          <div className="text-6xl mb-4">💬</div>
          <h3 className="text-xl font-semibold text-gray-700 mb-2">Welcome to P2P Chat</h3>
          <p className="text-gray-500">Select a chat or start a new conversation</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`${showOnMobile ? 'flex' : 'hidden'} md:flex flex-1 flex-col bg-gray-50`}>
      {/* Chat Header */}
      <div className="bg-white border-b border-gray-200 p-3 md:p-4 flex items-center gap-2 md:gap-3">
        {/* Back button for mobile */}
        <button
          onClick={handleBackClick}
          className="md:hidden text-gray-600 hover:text-gray-800 -ml-1"
          aria-label="Back to chats"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="relative flex-shrink-0">
          <div className="w-9 h-9 md:w-10 md:h-10 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-semibold text-sm md:text-base">
            {currentContact?.name.substring(0, 2).toUpperCase()}
          </div>
          <div
            className={`absolute bottom-0 right-0 w-2.5 h-2.5 md:w-3 md:h-3 rounded-full border-2 border-white ${
              currentContact?.status === 'online' ? 'bg-green-500' : 'bg-gray-400'
            }`}
          />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="font-semibold text-gray-800 text-sm md:text-base truncate">{currentContact?.name}</h2>
          <p className="text-xs md:text-sm text-gray-500">
            {currentContact?.status === 'online' ? 'Online' : 'Offline'}
          </p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 md:p-4 space-y-3 md:space-y-4">
        {chatMessages.length === 0 ? (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm md:text-base">
            No messages yet. Start the conversation!
          </div>
        ) : (
          chatMessages.map((message) => {
            const isOwn = message.from === userId;
            return (
              <div
                key={message.id}
                className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`max-w-[85%] md:max-w-[70%] ${isOwn ? 'order-2' : 'order-1'}`}>
                  <div
                    className={`px-3 md:px-4 py-2 rounded-2xl text-sm md:text-base ${
                      isOwn
                        ? 'bg-blue-600 text-white rounded-br-md'
                        : 'bg-white text-gray-800 rounded-bl-md shadow-sm'
                    }`}
                  >
                    <p className="break-words">{message.text}</p>
                  </div>
                  <div
                    className={`mt-1 text-xs text-gray-500 flex items-center gap-1 ${
                      isOwn ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <span>{formatTime(message.timestamp)}</span>
                    {message.connectionType && (
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-medium ${
                          message.connectionType === 'direct'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-orange-100 text-orange-700'
                        }`}
                        title={message.connectionType === 'direct' ? 'Direct P2P Connection' : 'Via TURN Relay'}
                      >
                        {message.connectionType === 'direct' ? '⚡ P2P' : '🔄 Relay'}
                      </span>
                    )}
                    {isOwn && (
                      <span>
                        {message.status === 'sending' && '⏳'}
                        {message.status === 'sent' && '✓'}
                        {message.status === 'delivered' && '✓✓'}
                        {message.status === 'failed' && '❌'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="bg-white border-t border-gray-200 p-3 md:p-4">
        <form onSubmit={handleSend} className="flex gap-2">
          <input
            ref={inputRef}
            type="text"
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 px-4 py-2 md:py-3 border border-gray-300 rounded-full focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm md:text-base"
          />
          <button
            type="submit"
            disabled={!inputMessage.trim()}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 md:px-6 py-2 md:py-3 rounded-full transition disabled:opacity-50 disabled:cursor-not-allowed font-medium text-sm md:text-base"
          >
            Send
          </button>
        </form>
      </div>
    </div>
  );
};
