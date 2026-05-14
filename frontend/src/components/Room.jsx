import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, MicOff, ArrowLeft, Users, Smile } from 'lucide-react';
import { useWebRTC } from '../context/WebRTCContext';

const FAMOUS_EMOJIS = ["😂","❤️","🤣","👍","😭","🙏","😘","🥰","😍","😊","🎉","😁","💕","🥺","😅","🔥","☺️","🤦","♥️","🤷","🙄","😆","🤗","😉","🎂","🤔","👏","🙂","😳","🥳","😎","👌","💜","😔","💪","✨","💖","👀","😋","😏","😢","👉","💗","📢","💯","⭐","😈","💙","😜","💔","😌","🎶","🤪","😷","🔥","💃","🎈","🎉","🌟","🚀","🏆","🎮","🎧","🎤","🎸","🥂","🍻","🍾","🍔","🍟","🍕","🍩","🍰","🍫","🍎","🍉","🍓","🌻","🌺","🌹","🌲","🌵","🐾","🐶","🐱","🐭","🦊","🐻","🐼","🐨","🐯","🦁","🐮","🐷","🐸","🐒","🦄","🐝","🐛","🦋","🐌","🐞","🐜","🦟","🐢","🐍","🐙","🦑","🦐","🦞","🦀","🐡","🐠","🐟","🐬","🐳","🐋","🦈","🐊","🐅","🐆","🦓","🦍","🦧","🐘","🦛","🦏","🐪","🐫","🦒","🦘","🐃","🐂","🐄","🐎","🐖","🐏","🐑","🦙","🐐","🦌","🐕","🐩","🦮","🐕‍🦺","🐈","🐓","🦃","🦚","🦜","🦢","🦩","🕊️","🐇","🦝","🦨","🦡","🦦","🦥","🐁","🐀","🐿️","🦔"];

const Room = ({ username }) => {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const { 
    joinRoom, 
    leaveRoom, 
    isTransmitting, 
    startTransmitting, 
    stopTransmitting,
    rooms,
    peers,
    emojis,
    sendEmoji
  } = useWebRTC();

  const [localAudioLevel, setLocalAudioLevel] = useState(0);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  useEffect(() => {
    joinRoom(roomId);
    
    // Cleanup on unmount
    return () => {
      leaveRoom();
    };
    // eslint-disable-next-line
  }, [roomId]);

  useEffect(() => {
    // Spacebar listener for PTT
    const handleKeyDown = (e) => {
      if (e.code === 'Space' && !e.repeat && !isTransmitting) {
        e.preventDefault();
        startTransmitting();
      }
    };

    const handleKeyUp = (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        stopTransmitting();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [isTransmitting, startTransmitting, stopTransmitting]);

  const handleBack = () => {
    leaveRoom();
    navigate('/dashboard');
  };

  const handlePointerDown = (e) => {
    // Prevent default to avoid selection issues
    e.preventDefault();
    startTransmitting();
  };

  const handlePointerUp = () => {
    stopTransmitting();
  };

  // Find room details to get active users
  const currentRoomDetails = Object.values(rooms).find(r => r.id === roomId);
  const activeUsersCount = currentRoomDetails ? currentRoomDetails.users.length : 1;

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      padding: '20px',
      maxWidth: '600px',
      margin: '0 auto',
      position: 'relative'
    }}>
      {/* Floating Emojis */}
      <AnimatePresence>
        {emojis.map((emojiObj) => (
          <motion.div
            key={emojiObj.id}
            initial={{ opacity: 1, y: '100vh', x: (Math.random() * 80) + 'vw', scale: 0.5 }}
            animate={{ opacity: 0, y: '-20vh', scale: 2 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 3, ease: 'easeOut' }}
            style={{
              position: 'fixed',
              left: 0,
              bottom: 0,
              fontSize: '4rem',
              zIndex: 100,
              pointerEvents: 'none',
              textShadow: '0 0 10px rgba(0,0,0,0.5)'
            }}
          >
            <div style={{ fontSize: '0.8rem', color: '#fff', textAlign: 'center', marginBottom: '-10px', textShadow: '1px 1px 2px #000' }}>
              {emojiObj.senderName}
            </div>
            {emojiObj.emoji}
          </motion.div>
        ))}
      </AnimatePresence>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <button onClick={handleBack} className="btn-primary" style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ArrowLeft size={16} /> Back
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(0,0,0,0.5)', padding: '5px 15px', borderRadius: '20px' }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#00ff00', boxShadow: '0 0 10px #00ff00' }} />
          <span style={{ fontWeight: 'bold' }}>{roomId}</span>
        </div>
      </div>

      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="glass-panel"
        style={{ 
          flex: 1, 
          display: 'flex', 
          flexDirection: 'column', 
          alignItems: 'center', 
          justifyContent: 'center',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        <div style={{ position: 'absolute', top: '20px', right: '20px', display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-muted)' }}>
          <Users size={18} /> {activeUsersCount} online
        </div>

        <button 
          onClick={() => setShowEmojiPicker(!showEmojiPicker)}
          style={{ position: 'absolute', top: '20px', left: '20px', background: 'rgba(255,255,255,0.1)', padding: '10px', borderRadius: '50%' }}
        >
          <Smile size={24} color="var(--secondary-color)" />
        </button>

        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <h2 style={{ fontSize: '24px', marginBottom: '10px' }}>Walkie Talkie PTT</h2>
          <p style={{ color: 'var(--text-muted)' }}>Hold button or SPACEBAR to broadcast</p>
        </div>

        <motion.button
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onContextMenu={(e) => e.preventDefault()}
          whileTap={{ scale: 0.95 }}
          className={isTransmitting ? "ptt-btn-active" : ""}
          style={{
            width: '180px',
            height: '180px',
            borderRadius: '50%',
            background: isTransmitting 
              ? 'linear-gradient(135deg, #00ff88, #00aaff)' 
              : 'linear-gradient(135deg, #2a2a35, #1a1a25)',
            border: `4px solid ${isTransmitting ? '#00ff88' : 'rgba(255, 255, 255, 0.1)'}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: isTransmitting ? '#000' : 'var(--primary-color)',
            boxShadow: isTransmitting 
              ? '0 0 40px rgba(0, 255, 136, 0.5)' 
              : '0 10px 30px rgba(0, 0, 0, 0.5)',
            cursor: 'pointer',
            transition: 'all 0.2s',
            userSelect: 'none',
            WebkitUserSelect: 'none'
          }}
        >
          {isTransmitting ? <Mic size={64} /> : <MicOff size={64} />}
        </motion.button>
        
        <div style={{ marginTop: '40px', height: '20px', color: isTransmitting ? '#00ff88' : 'var(--text-muted)', fontWeight: 'bold' }}>
          {isTransmitting ? 'TRANSMITTING...' : 'RECEIVING...'}
        </div>
      </motion.div>

      {/* Emoji Picker Modal */}
      {showEmojiPicker && (
        <motion.div 
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel"
          style={{
            position: 'absolute',
            bottom: '40px',
            left: '20px',
            right: '20px',
            height: '300px',
            padding: '20px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(40px, 1fr))',
            gap: '10px',
            overflowY: 'auto',
            background: 'var(--bg-panel)',
            zIndex: 50
          }}
        >
          {FAMOUS_EMOJIS.map((emoji, idx) => (
            <button 
              key={idx} 
              onClick={() => { sendEmoji(emoji); setShowEmojiPicker(false); }}
              style={{ fontSize: '24px', cursor: 'pointer', transition: 'transform 0.1s' }}
              onMouseEnter={(e) => e.target.style.transform = 'scale(1.3)'}
              onMouseLeave={(e) => e.target.style.transform = 'scale(1)'}
            >
              {emoji}
            </button>
          ))}
        </motion.div>
      )}
    </div>
  );
};

export default Room;
