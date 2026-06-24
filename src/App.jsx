import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import ChatArea from './components/ChatArea';
import { GoogleOAuthProvider } from '@react-oauth/google';
import './index.css';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || 'dummy-client-id.apps.googleusercontent.com';

function App() {
  const [chats, setChats] = useState(() => {
    const savedChats = localStorage.getItem('vera_chats');
    if (savedChats) {
      try {
        return JSON.parse(savedChats);
      } catch(e) {
        console.error("Failed to parse chats from localStorage", e);
      }
    }
    return [
      {
        id: 1,
        title: 'New chat',
        messages: []
      }
    ];
  });
  const [currentChatId, setCurrentChatId] = useState(() => {
    const savedId = localStorage.getItem('vera_current_chat_id');
    return savedId ? parseInt(savedId, 10) : 1;
  });
  
  useEffect(() => {
    localStorage.setItem('vera_chats', JSON.stringify(chats));
  }, [chats]);

  useEffect(() => {
    localStorage.setItem('vera_current_chat_id', currentChatId.toString());
  }, [currentChatId]);

  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem('vera_user');
    return savedUser ? JSON.parse(savedUser) : null;
  });

  useEffect(() => {
    if (user) {
      localStorage.setItem('vera_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('vera_user');
    }
  }, [user]);

  const [isSidebarOpen, setIsSidebarOpen] = useState(() => window.innerWidth >= 768);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 768) {
        setIsSidebarOpen(false);
      } else {
        setIsSidebarOpen(true);
      }
    };
    
    // We only want to handle initial setup or major device orientation changes
    // to avoid jank while resizing desktop windows, but it's okay for now.
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const createNewChat = () => {
    const newChatId = Date.now();
    const newChat = {
      id: newChatId,
      title: 'New chat',
      messages: []
    };
    setChats(prev => [newChat, ...prev]);
    setCurrentChatId(newChatId);
    
    if (window.innerWidth < 768) setIsSidebarOpen(false);
  };

  const switchChat = (id) => {
    setCurrentChatId(id);
    if (window.innerWidth < 768) setIsSidebarOpen(false);
  };

  const updateChatMessages = (chatId, newMessagesOrUpdater) => {
    setChats(prevChats => prevChats.map(chat => {
      if (chat.id === chatId) {
        const newMessages = typeof newMessagesOrUpdater === 'function' 
          ? newMessagesOrUpdater(chat.messages) 
          : newMessagesOrUpdater;
        
        // Update title if it's the first user message
        let newTitle = chat.title;
        if (chat.messages.length === 0 && newMessages.length > 0 && newMessages[0].isUser) {
          // Take first 20 chars of first message
          newTitle = newMessages[0].text.substring(0, 25) + (newMessages[0].text.length > 25 ? '...' : '');
        }

        return { ...chat, messages: newMessages, title: newTitle };
      }
      return chat;
    }));
  };

  const toggleSidebar = () => {
    setIsSidebarOpen(prev => !prev);
  };

  const currentChat = chats.find(c => c.id === currentChatId) || chats[0];

  return (
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <div className={`app-container ${!isSidebarOpen ? 'sidebar-closed' : ''}`}>
      <div className={`sidebar-overlay ${!isSidebarOpen ? 'closed' : ''}`} onClick={toggleSidebar}></div>
      <Sidebar 
        chats={chats} 
        currentChatId={currentChatId}
        isSidebarOpen={isSidebarOpen}
        createNewChat={createNewChat}
        switchChat={switchChat}
        toggleSidebar={toggleSidebar}
        user={user}
        setUser={setUser}
      />
      <ChatArea 
        currentChat={currentChat}
        updateChatMessages={updateChatMessages}
        isSidebarOpen={isSidebarOpen}
        toggleSidebar={toggleSidebar}
        createNewChat={createNewChat}
      />
    </div>
    </GoogleOAuthProvider>
  );
}

export default App;
