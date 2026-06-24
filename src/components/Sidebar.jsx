import React, { useState } from 'react';
import { 
  MessageSquarePlus, 
  PanelLeftClose, 
  Search, 
  Library, 
  FolderOpen, 
  LayoutGrid, 
  Code2, 
  MoreHorizontal,
  Gift,
  User
} from 'lucide-react';
import { useGoogleLogin, googleLogout } from '@react-oauth/google';

const Sidebar = ({ chats, currentChatId, isSidebarOpen, createNewChat, switchChat, toggleSidebar, user, setUser }) => {
  const [isProfilePopupOpen, setIsProfilePopupOpen] = useState(false);

  const login = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      try {
        const userInfo = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
        }).then(res => res.json());
        
        setUser({
          name: userInfo.name,
          email: userInfo.email,
          picture: userInfo.picture,
        });
        setIsProfilePopupOpen(false);
      } catch (err) {
        console.error('Failed to fetch user info', err);
      }
    },
    onError: error => console.log('Login Failed:', error)
  });

  const handleLogout = () => {
    googleLogout();
    setUser(null);
    setIsProfilePopupOpen(false);
  };

  return (
    <div className={`sidebar ${!isSidebarOpen ? 'closed' : ''}`}>
      <div className="sidebar-header">
        <button className="new-chat-btn" onClick={createNewChat}>
          <MessageSquarePlus size={18} />
          New chat
        </button>
        <button className="icon-btn" aria-label="Close sidebar" onClick={toggleSidebar}>
          <PanelLeftClose size={20} />
        </button>
      </div>

      <nav className="sidebar-nav">
        <a href="#" className="nav-item">
          <Search className="nav-icon" />
          Search chats
        </a>
        <a href="#" className="nav-item">
          <Library className="nav-icon" />
          Library
        </a>
        <a href="#" className="nav-item">
          <FolderOpen className="nav-icon" />
          Projects
        </a>
        <a href="#" className="nav-item">
          <LayoutGrid className="nav-icon" />
          Apps
        </a>
        <a href="#" className="nav-item">
          <Code2 className="nav-icon" />
          Codex
        </a>
        <a href="#" className="nav-item">
          <MoreHorizontal className="nav-icon" />
          More
        </a>
      </nav>

      <div className="sidebar-section-title">
        Recents
      </div>
      
      <div className="recents-list">
        {chats.map(chat => (
          <button 
            key={chat.id} 
            className={`nav-item recent-chat-item ${currentChatId === chat.id ? 'active' : ''}`}
            onClick={() => switchChat(chat.id)}
            style={{ padding: '8px 12px', fontSize: '13px', border: 'none', background: currentChatId === chat.id ? 'var(--bg-hover)' : 'transparent', width: '100%', textAlign: 'left', cursor: 'pointer' }}
          >
            {chat.title}
          </button>
        ))}
      </div>

      <div style={{ position: 'relative', marginTop: 'auto' }}>
        {isProfilePopupOpen && (
          <div style={{
            position: 'absolute',
            bottom: '100%',
            left: 0,
            width: '100%',
            marginBottom: '8px',
            backgroundColor: '#1f1f1f',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            zIndex: 100,
            boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
          }}>
            {!user ? (
              <>
                <button 
                  className="nav-item" 
                  onClick={() => login()}
                  style={{ justifyContent: 'center', background: 'transparent', border: '1px solid var(--border-color)', width: '100%', padding: '10px' }}
                >
                  <img src="https://www.google.com/favicon.ico" alt="Google" style={{ width: '16px', height: '16px', marginRight: '8px' }} />
                  Continue with Google
                </button>
                
                <div style={{ textAlign: 'center', fontSize: '12px', color: 'var(--text-secondary)' }}>or</div>

                <button 
                  className="nav-item" 
                  onClick={() => setIsProfilePopupOpen(false)}
                  style={{ justifyContent: 'center', background: 'var(--text-primary)', color: 'var(--bg-main)', border: 'none', width: '100%', padding: '10px', fontWeight: '600' }}
                >
                  Sign up
                </button>
              </>
            ) : (
              <button 
                className="nav-item" 
                onClick={handleLogout}
                style={{ justifyContent: 'center', background: 'transparent', border: '1px solid var(--border-color)', width: '100%', padding: '10px', color: '#ef4444' }}
              >
                Log out
              </button>
            )}
          </div>
        )}

        <div className="sidebar-footer" onClick={() => setIsProfilePopupOpen(!isProfilePopupOpen)}>
          {user ? (
            <img src={user.picture} alt="Profile" className="profile-pic" style={{ objectFit: 'cover' }} />
          ) : (
            <div className="profile-pic" style={{ backgroundColor: '#2d2d2d' }}>
              <User size={16} color="var(--text-secondary)" />
            </div>
          )}
          <div className="upgrade-plan">
            <span className="upgrade-title">{user ? user.name : "Sign in"}</span>
            <span className="upgrade-subtitle">{user ? "Free" : "to sync chats"}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Sidebar;
