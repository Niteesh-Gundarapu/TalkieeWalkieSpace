/**
 * WebRTCContext - Refactored context using service layer
 * Provides minimal wrapper around services for React components
 * Handles socket and WebRTC integration
 */

import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import socketService from '../services/SocketService';
import webrtcService from '../services/WebRTCService';
import audioService from '../services/AudioService';
import stateManager from '../services/StateManager';
import eventEmitter from '../services/EventEmitter';
import errorBoundary from '../services/ErrorBoundary';
import { SOCKET_SERVER_URL, SOCKET_EVENTS, CONNECTION_STATES } from '../utils/constants';

const WebRTCContext = createContext();

export const useWebRTC = () => {
  const context = useContext(WebRTCContext);
  if (!context) {
    throw new Error('useWebRTC must be used within WebRTCProvider');
  }
  return context;
};

export const WebRTCProvider = ({ children, username }) => {
  const [state, setState] = useState(stateManager.getState());
  const [emojis, setEmojis] = useState([]);
  const [audioLevel, setAudioLevel] = useState(0);
  const isInitializedRef = useRef(false);
  const stateUnsubscribeRef = useRef(null);

  // Initialize services on mount
  useEffect(() => {
    if (isInitializedRef.current) return;
    isInitializedRef.current = true;

    const initialize = async () => {
      try {
        eventEmitter.info('Initializing application');

        // Set current user
        stateManager.setCurrentUser({ id: socketService.socket?.id, username });

        // Connect socket
        await socketService.connect(SOCKET_SERVER_URL);

        // Subscribe to state changes
        stateUnsubscribeRef.current = stateManager.subscribe((update, newState) => {
          setState({ ...newState });
        });

        // Setup socket event handlers
        _setupSocketHandlers();

        // Setup WebRTC event handlers
        _setupWebRTCHandlers();

        // Setup audio event handlers
        _setupAudioHandlers();

        // Setup event emitter handlers
        _setupEventEmitterHandlers();

        eventEmitter.info('Application initialized');

      } catch (error) {
        errorBoundary.handle(error, { source: 'initialization' });
      }
    };

    initialize();

    // Cleanup on unmount
    return () => {
      if (stateUnsubscribeRef.current) {
        stateUnsubscribeRef.current();
      }

      // Note: Don't disconnect socket here, let user explicitly disconnect
      // to support navigation within app
    };
  }, [username]);

  // Listen to audio level
  useEffect(() => {
    audioService.onAudioLevel((level) => {
      setAudioLevel(level);
    });
  }, []);

  // Socket event handlers
  const _setupSocketHandlers = () => {
    socketService.on(SOCKET_EVENTS.AVAILABLE_ROOMS, (rooms) => {
      stateManager.setRooms(rooms);
    });

    socketService.on(SOCKET_EVENTS.USER_JOINED, async ({ id, username: peerUsername }) => {
      try {
        // Create peer connection with user who joined
        const pc = webrtcService.createPeerConnection(id, true);
        stateManager.addPeer(id, { username: peerUsername, state: 'new' });
      } catch (error) {
        errorBoundary.handle(error, { source: 'user_joined', peerId: id });
      }
    });

    socketService.on(SOCKET_EVENTS.ROOM_USERS, async (users) => {
      try {
        // Create peer connections for all existing users
        stateManager.clearPeers();
        for (const user of users) {
          const pc = webrtcService.createPeerConnection(user.id, false);
          stateManager.addPeer(user.id, { username: user.username, state: 'new' });
        }
      } catch (error) {
        errorBoundary.handle(error, { source: 'room_users' });
      }
    });

    socketService.on(SOCKET_EVENTS.OFFER, async ({ caller, sdp }) => {
      try {
        let pc = webrtcService.getPeerConnection(caller);
        if (!pc) {
          pc = webrtcService.createPeerConnection(caller, false);
          stateManager.addPeer(caller, { state: 'offer_received' });
        }

        await webrtcService.setRemoteDescription(caller, sdp);
      } catch (error) {
        errorBoundary.handle(error, { source: 'offer_received', peerId: caller });
      }
    });

    socketService.on(SOCKET_EVENTS.ANSWER, async ({ caller, sdp }) => {
      try {
        await webrtcService.setRemoteDescription(caller, sdp);
        stateManager.updatePeer(caller, { state: 'answer_received' });
      } catch (error) {
        errorBoundary.handle(error, { source: 'answer_received', peerId: caller });
      }
    });

    socketService.on(SOCKET_EVENTS.ICE_CANDIDATE, async ({ sender, candidate }) => {
      try {
        await webrtcService.addIceCandidate(sender, candidate);
      } catch (error) {
        eventEmitter.warn('ICE candidate error', { error: error.message, sender });
      }
    });

    socketService.on(SOCKET_EVENTS.USER_LEFT, (userId) => {
      webrtcService.removePeerConnection(userId);
      stateManager.removePeer(userId);
    });

    socketService.on(SOCKET_EVENTS.RECEIVE_EMOJI, (emojiData) => {
      setEmojis(prev => [...prev, emojiData]);
      setTimeout(() => {
        setEmojis(prev => prev.filter(e => e.id !== emojiData.id));
      }, 4000);
    });
  };

  // WebRTC event handlers
  const _setupWebRTCHandlers = () => {
    eventEmitter.on('webrtc:offer', ({ peerId, offer }) => {
      socketService.emit(SOCKET_EVENTS.OFFER, {
        target: peerId,
        caller: socketService.socket.id,
        sdp: offer
      });
    });

    eventEmitter.on('webrtc:answer', ({ peerId, answer }) => {
      socketService.emit(SOCKET_EVENTS.ANSWER, {
        target: peerId,
        caller: socketService.socket.id,
        sdp: answer
      });
    });

    eventEmitter.on('webrtc:ice-candidate', ({ peerId, candidate }) => {
      socketService.emit(SOCKET_EVENTS.ICE_CANDIDATE, {
        target: peerId,
        sender: socketService.socket.id,
        candidate
      });
    });

    eventEmitter.on('webrtc:remote-track', ({ peerId, track, stream }) => {
      const audio = document.createElement('audio');
      audio.srcObject = stream;
      audio.autoplay = true;
      audio.play().catch(e => eventEmitter.warn('Audio play error', { error: e.message }));
      
      stateManager.updatePeer(peerId, { hasRemoteStream: true });
    });

    eventEmitter.on('webrtc:connection-state-change', ({ peerId, state }) => {
      stateManager.updatePeer(peerId, { connectionState: state });

      if (state === 'failed') {
        eventEmitter.warn('Peer connection failed', { peerId });
      }
    });
  };

  // Audio event handlers
  const _setupAudioHandlers = () => {
    eventEmitter.on('audio:microphone-denied', () => {
      stateManager.addError('Microphone permission denied', { source: 'audio' });
    });

    eventEmitter.on('audio:capture-started', () => {
      eventEmitter.debug('Audio capture started');
    });

    eventEmitter.on('audio:capture-stopped', () => {
      eventEmitter.debug('Audio capture stopped');
    });
  };

  // Event emitter handlers
  const _setupEventEmitterHandlers = () => {
    eventEmitter.on('socket:connected', ({ socketId }) => {
      stateManager.setConnectionState(CONNECTION_STATES.CONNECTED);
      stateManager.setCurrentUser(prev => ({ ...prev, id: socketId }));
      eventEmitter.info('Socket connected successfully');
    });

    eventEmitter.on('socket:disconnected', ({ reason }) => {
      stateManager.setConnectionState(CONNECTION_STATES.DISCONNECTED);
    });

    eventEmitter.on('socket:reconnecting', ({ attempt, maxAttempts }) => {
      stateManager.setConnectionState(CONNECTION_STATES.RECONNECTING);
      stateManager.addNotification(`Reconnecting... (${attempt}/${maxAttempts})`);
    });

    eventEmitter.on('socket:reconnect-failed', () => {
      stateManager.setConnectionState(CONNECTION_STATES.FAILED);
      stateManager.addError('Reconnection failed', { severity: 'critical' });
    });

    eventEmitter.on('error:handled', (errorData) => {
      // Error already added by error boundary
    });
  };

  // Public API functions

  const joinRoom = useCallback(async (roomId) => {
    try {
      const trace = eventEmitter.startTrace('action.joinRoom', { roomId });

      // Request microphone
      await audioService.requestMicrophone();

      // Start audio capture
      await audioService.startCapture();

      // Add local stream to WebRTC service
      webrtcService.addLocalStream(audioService.getLocalStream());

      // Emit join_room event
      await socketService.emit(SOCKET_EVENTS.JOIN_ROOM, {
        roomId,
        username
      });

      stateManager.setCurrentRoom(roomId);
      trace.end({ roomId });

    } catch (error) {
      errorBoundary.handle(error, { source: 'joinRoom', roomId });
    }
  }, [username]);

  const leaveRoom = useCallback(async () => {
    try {
      const trace = eventEmitter.startTrace('action.leaveRoom');

      const currentRoom = stateManager.getCurrentRoom();
      if (currentRoom) {
        // Stop audio
        audioService.stopCapture();

        // Close all peer connections
        webrtcService.closeAll();
        stateManager.clearPeers();

        // Emit leave_room event
        await socketService.emit(SOCKET_EVENTS.LEAVE_ROOM, {
          roomId: currentRoom,
          username
        });

        stateManager.setCurrentRoom(null);
      }

      trace.end();

    } catch (error) {
      errorBoundary.handle(error, { source: 'leaveRoom' });
    }
  }, [username]);

  const startTransmitting = useCallback(async () => {
    try {
      if (!audioService.getLocalStream()) {
        await audioService.requestMicrophone();
      }
      await audioService.startCapture();
      stateManager.addNotification('Transmitting...', { type: 'info' });
    } catch (error) {
      errorBoundary.handle(error, { source: 'startTransmitting' });
    }
  }, []);

  const stopTransmitting = useCallback(() => {
    audioService.stopCapture();
  }, []);

  const sendEmoji = useCallback((emoji) => {
    const currentRoom = stateManager.getCurrentRoom();
    if (currentRoom && socketService.connected()) {
      socketService.emit(SOCKET_EVENTS.SEND_EMOJI, {
        roomId: currentRoom,
        emoji,
        username
      });
    }
  }, [username]);

  const disconnect = useCallback(() => {
    try {
      leaveRoom();
      audioService.release();
      webrtcService.closeAll();
      socketService.disconnect();
      stateManager.reset();
    } catch (error) {
      errorBoundary.handle(error, { source: 'disconnect' });
    }
  }, [leaveRoom]);

  const value = {
    // State
    rooms: state.rooms,
    currentRoom: state.currentRoom,
    peers: state.peers,
    currentUser: state.currentUser,
    connectionState: state.connectionState,
    isTransmitting: audioService.isCapturing,
    audioLevel,
    emojis,
    errors: state.errors,
    notifications: state.notifications,

    // Actions
    joinRoom,
    leaveRoom,
    startTransmitting,
    stopTransmitting,
    sendEmoji,
    disconnect,

    // Service access (for advanced features)
    services: {
      socket: socketService,
      webrtc: webrtcService,
      audio: audioService,
      state: stateManager,
      emitter: eventEmitter,
      errors: errorBoundary
    }
  };

  return (
    <WebRTCContext.Provider value={value}>
      {children}
    </WebRTCContext.Provider>
  );
};

export default WebRTCContext;
