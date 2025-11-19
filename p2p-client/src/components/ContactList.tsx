import { useState } from 'react';
import { useChatContext } from '../context/ChatContext';
import type { Contact } from '../types';

interface ContactListProps {
  showOnMobile: boolean;
}

export const ContactList: React.FC<ContactListProps> = ({ showOnMobile }) => {
  const { contacts, currentChat, setCurrentChat, messages, startChat } = useChatContext();
  const [newContactId, setNewContactId] = useState('');
  const [showNewContact, setShowNewContact] = useState(false);

  const handleStartChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactId.trim()) return;

    await startChat(newContactId.trim());
    setNewContactId('');
    setShowNewContact(false);
  };

  const getLastMessage = (contact: Contact) => {
    const chatMessages = messages.get(contact.id);
    if (!chatMessages || chatMessages.length === 0) return null;
    return chatMessages[chatMessages.length - 1];
  };

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));

    if (hours < 24) {
      return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  return (
    <div className={`${showOnMobile ? 'flex' : 'hidden'} md:flex w-full md:w-80 bg-white border-r border-gray-200 flex-col`}>

            {/* New Contact Button */}
      <div className="p-3 border-b border-gray-200">
        {showNewContact ? (
          <form onSubmit={handleStartChat} className="flex gap-2">
            <input
              type="text"
              value={newContactId}
              onChange={(e) => setNewContactId(e.target.value)}
              placeholder="Enter user ID"
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm"
              autoFocus
            />
            <button
              type="submit"
              className="bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded-lg transition text-sm font-medium whitespace-nowrap"
            >
              Start
            </button>
          </form>
        ) : (
          <button
            onClick={() => setShowNewContact(true)}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition text-sm md:text-base"
          >
            + New Chat
          </button>
        )}
      </div>

      {/* Contact List */}
      <div className="flex-1 overflow-y-auto">
        {contacts.length === 0 ? (
          <div className="flex items-center justify-center h-full text-gray-500 text-xs md:text-sm p-4 text-center">
            No chats yet. Click "New Chat" to start a conversation.
          </div>
        ) : (
          <div>
            {contacts.map((contact) => {
              const lastMessage = getLastMessage(contact);
              return (
                <button
                  key={contact.id}
                  onClick={() => setCurrentChat(contact.id)}
                  className={`w-full p-3 md:p-4 flex items-start gap-3 hover:bg-gray-50 transition border-b border-gray-100 ${
                    currentChat === contact.id ? 'bg-blue-50' : ''
                  }`}
                >
                  {/* Avatar */}
                  <div className="relative flex-shrink-0">
                    <div className="w-10 h-10 md:w-12 md:h-12 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-semibold text-sm md:text-base">
                      {contact.name.substring(0, 2).toUpperCase()}
                    </div>
                    <div
                      className={`absolute bottom-0 right-0 w-2.5 h-2.5 md:w-3 md:h-3 rounded-full border-2 border-white ${
                        contact.status === 'online' ? 'bg-green-500' : 'bg-gray-400'
                      }`}
                    />
                  </div>

                  {/* Contact Info */}
                  <div className="flex-1 min-w-0 text-left">
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="font-semibold text-gray-800 truncate text-sm md:text-base">{contact.name}</h3>
                      {lastMessage && (
                        <span className="text-xs text-gray-500 ml-2 flex-shrink-0">
                          {formatTime(lastMessage.timestamp)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between">
                      <p className="text-xs md:text-sm text-gray-600 truncate">
                        {lastMessage ? lastMessage.text : 'No messages yet'}
                      </p>
                      {contact.unreadCount > 0 && (
                        <span className="ml-2 bg-blue-600 text-white text-xs font-semibold px-2 py-0.5 md:py-1 rounded-full flex-shrink-0">
                          {contact.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
