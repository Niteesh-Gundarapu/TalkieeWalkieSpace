import React, { useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Welcome from './components/Welcome';
import Dashboard from './components/Dashboard';
import Room from './components/Room';
import SceneBackground from './components/SceneBackground';
import { WebRTCProvider } from './context/WebRTCContext';

function App() {
  const [username, setUsername] = useState(localStorage.getItem('wt_username') || '');

  const handleSetUsername = (name) => {
    setUsername(name);
    localStorage.setItem('wt_username', name);
  };

  return (
    <WebRTCProvider username={username}>
      <div style={{ position: 'relative', width: '100vw', height: '100vh' }}>
        <SceneBackground />
        <div style={{ position: 'relative', zIndex: 1, height: '100%', overflowY: 'auto' }}>
          <Routes>
            <Route 
              path="/" 
              element={!username ? <Welcome onSetUsername={handleSetUsername} /> : <Navigate to="/dashboard" />} 
            />
            <Route 
              path="/dashboard" 
              element={username ? <Dashboard username={username} onLogout={() => handleSetUsername('')} /> : <Navigate to="/" />} 
            />
            <Route 
              path="/room/:roomId" 
              element={username ? <Room username={username} /> : <Navigate to="/" />} 
            />
          </Routes>
        </div>
      </div>
    </WebRTCProvider>
  );
}

export default App;
