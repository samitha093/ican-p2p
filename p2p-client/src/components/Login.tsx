import { useState } from 'react';
import { useChatContext } from '../context/ChatContext';

interface LoginProps {
  onLogin: (userId: string) => void;
}

export const Login: React.FC<LoginProps> = ({ onLogin }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const { connect } = useChatContext();

  const handleConnect = async () => {
    setIsLoading(true);
    setError('');

    try {
      // Pass empty string - server will assign user ID
      await connect('');
      onLogin('');
    } catch (err) {
      setError('Failed to connect. Please try again.');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800 mb-2">P2P Chat</h1>
          <p className="text-gray-600">WebRTC-powered messaging</p>
        </div>

        <div className="space-y-4">
          <div className="text-center text-gray-700">
            <p className="mb-2">Click connect to get started</p>
            <p className="text-sm text-gray-500">A unique ID will be assigned to you</p>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <button
            onClick={handleConnect}
            disabled={isLoading}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-4 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? 'Connecting...' : 'Connect'}
          </button>
        </div>

        <div className="mt-6 text-center text-sm text-gray-500">
          <p>🔐 Secure peer-to-peer messaging</p>
        </div>
      </div>
    </div>
  );
};
