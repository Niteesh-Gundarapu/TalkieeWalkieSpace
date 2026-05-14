import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Mic } from 'lucide-react';

const Welcome = ({ onSetUsername }) => {
  const [name, setName] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (name.trim()) {
      onSetUsername(name.trim());
    }
  };

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      width: '100vw'
    }}>
      <motion.div 
        initial={{ opacity: 0, y: 50, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="glass-panel"
        style={{ padding: '40px', width: '100%', maxWidth: '400px', textAlign: 'center' }}
      >
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
          style={{ marginBottom: '20px', display: 'inline-block' }}
        >
          <Mic size={48} color="var(--primary-color)" />
        </motion.div>
        
        <h1 style={{ marginBottom: '10px', fontSize: '2rem', background: 'linear-gradient(to right, var(--primary-color), var(--secondary-color))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
          EchoLink 3D
        </h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: '30px' }}>Enter your handle to access the comms channel.</p>
        
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <input 
            type="text" 
            className="input-field" 
            placeholder="Callsign / Handle" 
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />
          <button type="submit" className="btn-primary" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px' }}>
            Initialize <Mic size={18} />
          </button>
        </form>
      </motion.div>
    </div>
  );
};

export default Welcome;
