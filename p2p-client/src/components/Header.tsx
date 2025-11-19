import { useChatContext } from '../context/ChatContext';

export const Header: React.FC = () => {
  const { userId, isConnected } = useChatContext();

  return (
    <div className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white p-3 md:p-4 flex items-center justify-between shadow-lg">
      <div className="flex items-center gap-2 md:gap-3 ps-2 md:ps-5">
        <div className="text-xl md:text-2xl">💬</div>
        <div>
          <h1 className="text-base md:text-lg font-bold">P2P Chat</h1>
          <p className="text-xs md:text-sm opacity-90">WebRTC Powered</p>
        </div>
      </div>

      <div className="flex items-center gap-2 md:gap-4">
        <div className="text-right">
          <p className="text-xs md:text-sm font-medium truncate max-w-[120px] md:max-w-none">{userId}</p>
          <div className="flex items-center gap-1 md:gap-2 justify-end">
            <div
              className={`w-2 h-2 rounded-full ${
                isConnected ? 'bg-green-400' : 'bg-red-400'
              }`}
            />
            <span className="text-xs opacity-90">
              {isConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
