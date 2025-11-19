import { useState, useEffect, useRef } from 'react';
import { ChatProvider, useChatContext } from './context/ChatContext';
import { Header } from './components/Header';
import { ContactList } from './components/ContactList';
import { ChatWindow } from './components/ChatWindow';

function ChatApp() {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showContacts, setShowContacts] = useState(true);
  const { connect, isConnected, currentChat } = useChatContext();
  const hasAttemptedConnection = useRef(false);

  // On mobile, hide contacts when a chat is selected
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setShowContacts(true);
      } else {
        setShowContacts(!currentChat);
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [currentChat]);

  useEffect(() => {
    // Prevent multiple connection attempts
    if (hasAttemptedConnection.current || isConnected) {
      return;
    }

    hasAttemptedConnection.current = true;

    const autoConnect = async () => {
      try {
        setIsLoading(true);
        setError(null);
        await connect('');
      } catch (err) {
        console.error('Auto-connect failed:', err);
        setError('Failed to connect to server. Please refresh the page.');
        hasAttemptedConnection.current = false; // Allow retry
      } finally {
        setIsLoading(false);
      }
    };

    // Small delay to avoid React strict mode double mount
    const timer = setTimeout(autoConnect, 100);
    
    return () => clearTimeout(timer);
  }, [connect, isConnected]);

  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-blue-600 mx-auto mb-4"></div>
          <h2 className="text-xl font-semibold text-gray-800 mb-2">Connecting...</h2>
          <p className="text-gray-600">Setting up your secure connection</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
        <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md">
          <div className="text-center">
            <div className="text-6xl mb-4">❌</div>
            <h2 className="text-xl font-semibold text-gray-800 mb-2">Connection Failed</h2>
            <p className="text-gray-600 mb-4">{error}</p>
            <button
              onClick={() => {
                hasAttemptedConnection.current = false;
                window.location.reload();
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-6 rounded-lg transition"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col">
      <Header />
      <div className="flex-1 flex overflow-hidden">
        <ContactList showOnMobile={showContacts} />
        <ChatWindow showOnMobile={!showContacts} />
      </div>
    </div>
  );
}

function App() {
  return (
    <ChatProvider>
      <ChatApp />
    </ChatProvider>
  );
}

export default App;
