import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Radio, Users, Plus, LogOut } from 'lucide-react';
import { useWebRTC } from '../context/WebRTCContext';

const Dashboard = ({ username, onLogout }) => {
  const navigate = useNavigate();
  const { rooms } = useWebRTC();
  const [newChannel, setNewChannel] = useState('');

  const handleJoin = (roomId) => {
    navigate(`/room/${roomId}`);
  };

  const handleCreateChannel = (e) => {
    e.preventDefault();
    if (newChannel.trim()) {
      handleJoin(newChannel.trim());
    }
  };

  return (
    <div style={{
      padding: '40px 20px',
      maxWidth: '800px',
      margin: '0 auto',
      minHeight: '100vh',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '40px' }}>
        <motion.h1 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          style={{ fontSize: '2rem', display: 'flex', alignItems: 'center', gap: '15px' }}
        >
          <span style={{ color: 'var(--primary-color)' }}>[</span>
          <Radio color="var(--secondary-color)" />
          {username}'s Dashboard
          <span style={{ color: 'var(--primary-color)' }}>]</span>
        </motion.h1>
        
        <button onClick={onLogout} className="btn-danger" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px', fontSize: '14px' }}>
          <LogOut size={16} /> Disconnect
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '30px' }}>
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="glass-panel" 
          style={{ padding: '30px' }}
        >
          <h2 style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Radio size={24} color="var(--primary-color)" />
            Public Bands
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            {Object.values(rooms).filter(r => r.type === 'public').map((room, i) => (
              <motion.div 
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                key={room.id}
                onClick={() => handleJoin(room.id)}
                style={{
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(0, 240, 255, 0.2)',
                  padding: '15px 20px',
                  borderRadius: '12px',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  transition: 'all 0.3s ease'
                }}
              >
                <div style={{ fontWeight: '600' }}>{room.id}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '14px' }}>
                  <Users size={14} /> {room.users.length}
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="glass-panel" 
          style={{ padding: '30px' }}
        >
          <h2 style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Plus size={24} color="var(--secondary-color)" />
            Custom Channels
          </h2>
          
          <form onSubmit={handleCreateChannel} style={{ display: 'flex', gap: '10px', marginBottom: '30px' }}>
            <input 
              type="text" 
              className="input-field" 
              placeholder="Channel Code / Name" 
              value={newChannel}
              onChange={(e) => setNewChannel(e.target.value)}
              required
            />
            <button type="submit" className="btn-primary" style={{ padding: '0 20px' }}>Join</button>
          </form>

          <h3 style={{ fontSize: '16px', color: 'var(--text-muted)', marginBottom: '15px' }}>Active Custom Channels</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {Object.values(rooms).filter(r => r.type === 'custom').length === 0 && (
              <p style={{ color: 'rgba(255, 255, 255, 0.3)', fontSize: '14px', fontStyle: 'italic' }}>No custom channels active.</p>
            )}
            {Object.values(rooms).filter(r => r.type === 'custom').map((room) => (
              <div 
                key={room.id}
                onClick={() => handleJoin(room.id)}
                style={{
                  background: 'rgba(255, 255, 255, 0.03)',
                  padding: '10px 15px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  border: '1px solid rgba(255, 0, 200, 0.2)'
                }}
              >
                <span>{room.id}</span>
                <span style={{ color: 'var(--text-muted)', fontSize: '14px' }}>{room.users.length} online</span>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default Dashboard;
