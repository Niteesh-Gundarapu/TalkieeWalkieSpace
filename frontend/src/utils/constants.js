/**
 * Constants - Application-wide constants and configuration
 */

// Server configuration
// export const SOCKET_SERVER_URL = process.env.REACT_APP_SOCKET_URL || process.env.VITE_SOCKET_URL || 'http://localhost:8000';
export const SOCKET_SERVER_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:8000';

// Socket events
export const SOCKET_EVENTS = {
  // Room management
  JOIN_ROOM: 'join_room',
  LEAVE_ROOM: 'leave_room',
  AVAILABLE_ROOMS: 'available_rooms',
  ROOM_USERS: 'room_users',
  USER_JOINED: 'user_joined',
  USER_LEFT: 'user_left',
  
  // WebRTC signaling
  OFFER: 'offer',
  ANSWER: 'answer',
  ICE_CANDIDATE: 'ice-candidate',
  
  // Emoji
  SEND_EMOJI: 'send_emoji',
  RECEIVE_EMOJI: 'receive_emoji',
  
  // System
  PING: 'ping',
  PONG: 'pong',
};

// WebRTC configuration
export const WEBRTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ],
  iceTransportPolicy: 'all',
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require'
};

// Audio constraints
export const AUDIO_CONSTRAINTS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: 1,
  sampleRate: { ideal: 48000 },
  sampleSize: 16
};

// Connection states
export const CONNECTION_STATES = {
  DISCONNECTED: 'disconnected',
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
  RECONNECTING: 'reconnecting',
  FAILED: 'failed'
};

// Peer connection states
export const PEER_CONNECTION_STATES = {
  NEW: 'new',
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnected',
  FAILED: 'failed',
  CLOSED: 'closed'
};

// Signaling timeouts (ms)
export const TIMEOUTS = {
  SOCKET_CONNECT: 5000,
  SOCKET_EMIT: 5000,
  WEBRTC_SIGNALING: 10000,
  AUDIO_REQUEST: 5000
};

// Reconnection settings
export const RECONNECTION = {
  MAX_ATTEMPTS: 15,
  INITIAL_DELAY: 1000, // 1s
  MAX_DELAY: 30000, // 30s
  BACKOFF_MULTIPLIER: 2
};

// UI settings
export const UI = {
  NOTIFICATION_DURATION: 5000,
  ERROR_NOTIFICATION_DURATION: 10000,
  EMOJI_ANIMATION_DURATION: 4000
};

// Feature flags
export const FEATURES = {
  VOICE_ACTIVITY_DETECTION: true,
  AUDIO_COMPRESSION: true,
  CONNECTION_QUALITY_MONITOR: true,
  PRESENCE_INDICATOR: true
};

export default {
  SOCKET_SERVER_URL,
  SOCKET_EVENTS,
  WEBRTC_CONFIG,
  AUDIO_CONSTRAINTS,
  CONNECTION_STATES,
  PEER_CONNECTION_STATES,
  TIMEOUTS,
  RECONNECTION,
  UI,
  FEATURES
};
