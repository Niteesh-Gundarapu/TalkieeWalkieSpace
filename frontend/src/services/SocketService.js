/**
 * SocketService - Socket.io connection management with reconnection
 * Handles connection lifecycle, reconnection with exponential backoff,
 * event emission with acknowledgments, and error recovery
 */

import { io } from 'socket.io-client';
import eventEmitter from './EventEmitter';

class SocketService {
  constructor() {
    this.socket = null;
    this.url = null;
    this.isConnected = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 15;
    this.reconnectDelay = 1000; // Starting delay in ms
    this.maxReconnectDelay = 30000; // Max delay in ms
    this.heartbeatInterval = null;
    this.heartbeatTimeout = null;
    this.listeners = new Map(); // Track listeners for cleanup
    this.pendingEvents = []; // Queue for offline events
    this.isReconnecting = false;
  }

  /**
   * Initialize socket connection
   */
  connect(url, options = {}) {
    return new Promise((resolve, reject) => {
      try {
        const trace = eventEmitter.startTrace('socket.connect', { url });

        this.url = url;

        const socketOptions = {
          reconnection: false, // We handle reconnection manually
          transports: ['websocket', 'polling'],
          reconnectionDelay: 1000,
          reconnectionDelayMax: 5000,
          ...options
        };

        this.socket = io(url, socketOptions);

        // Connection successful
        this.socket.on('connect', () => {
          this._onConnect();
          trace.end({ success: true });
          resolve(this.socket);
        });

        // Connection error
        this.socket.on('connect_error', (error) => {
          eventEmitter.warn('Socket connection error', { error: error.message });
          this._onConnectError(error);
          if (this.reconnectAttempts === 0) {
            reject(error);
          }
        });

        // Disconnection
        this.socket.on('disconnect', (reason) => {
          this._onDisconnect(reason);
        });

      } catch (error) {
        eventEmitter.error('Socket connection failed', { error: error.message });
        reject(error);
      }
    });
  }

  /**
   * Disconnect socket
   */
  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
    }
    this._cleanup();
  }

  /**
   * Emit event with optional acknowledgment
   */
  emit(event, data = null, timeout = 5000) {
    return new Promise((resolve, reject) => {
      if (!this.isConnected && !this._isReliableEvent(event)) {
        eventEmitter.warn('Socket not connected, queuing event', { event, data });
        this.pendingEvents.push({ event, data, timeout, resolve, reject });
        return;
      }

      try {
        eventEmitter.debug('Socket emit', { event, hasData: !!data });

        if (timeout > 0) {
          // Use ackTimeout for acknowledgment
          this.socket.timeout(timeout).emit(event, data, (error, response) => {
            if (error) {
              eventEmitter.error('Socket emit error', { event, error });
              reject(new Error(`Socket error: ${error}`));
            } else {
              eventEmitter.debug('Socket emit acknowledged', { event });
              resolve(response);
            }
          });
        } else {
          // Fire and forget
          this.socket.emit(event, data);
          resolve(null);
        }
      } catch (error) {
        eventEmitter.error('Socket emit exception', { event, error: error.message });
        reject(error);
      }
    });
  }

  /**
   * Listen to event (with automatic cleanup tracking)
   */
  on(event, handler) {
    if (!this.socket) {
      eventEmitter.warn('Socket not initialized, cannot listen to event', { event });
      return () => {};
    }

    const wrappedHandler = (data) => {
      try {
        eventEmitter.debug('Socket received event', { event });
        handler(data);
      } catch (error) {
        eventEmitter.error('Error handling socket event', { event, error: error.message });
      }
    };

    // Track listener for cleanup
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event).push(wrappedHandler);

    this.socket.on(event, wrappedHandler);

    // Return unsubscribe function
    return () => this.off(event, wrappedHandler);
  }

  /**
   * Listen to event once
   */
  once(event, handler) {
    if (!this.socket) {
      eventEmitter.warn('Socket not initialized, cannot listen to event once', { event });
      return;
    }

    this.socket.once(event, (data) => {
      try {
        handler(data);
      } catch (error) {
        eventEmitter.error('Error handling socket event once', { event, error: error.message });
      }
    });
  }

  /**
   * Stop listening to event
   */
  off(event, handler) {
    if (!this.socket) return;

    this.socket.off(event, handler);

    // Remove from tracking
    if (this.listeners.has(event)) {
      const handlers = this.listeners.get(event);
      const index = handlers.indexOf(handler);
      if (index > -1) {
        handlers.splice(index, 1);
      }
    }
  }

  /**
   * Get connection status
   */
  getStatus() {
    return {
      isConnected: this.isConnected,
      isReconnecting: this.isReconnecting,
      reconnectAttempts: this.reconnectAttempts,
      socketId: this.socket?.id || null,
      url: this.url
    };
  }

  /**
   * Check if socket is connected
   */
  connected() {
    return this.isConnected && this.socket?.connected;
  }

  // Private methods

  _onConnect() {
    this.isConnected = true;
    this.isReconnecting = false;
    this.reconnectAttempts = 0;
    this.reconnectDelay = 1000;

    eventEmitter.info('Socket connected', { socketId: this.socket.id });

    // Start heartbeat
    this._startHeartbeat();

    // Process queued events
    this._processQueuedEvents();

    // Emit connect event
    eventEmitter.emit('socket:connected', { socketId: this.socket.id });
  }

  _onDisconnect(reason) {
    this.isConnected = false;
    eventEmitter.warn('Socket disconnected', { reason });

    // Stop heartbeat
    this._stopHeartbeat();

    // Attempt reconnection if not deliberate disconnect
    if (reason !== 'io client namespace disconnect' && reason !== 'io server namespace disconnect') {
      this._attemptReconnect();
    }

    eventEmitter.emit('socket:disconnected', { reason });
  }

  _onConnectError(error) {
    eventEmitter.error('Socket connection error', { error: error.message });
    this._attemptReconnect();
  }

  _attemptReconnect() {
    if (this.isReconnecting || this.reconnectAttempts >= this.maxReconnectAttempts) {
      if (this.reconnectAttempts >= this.maxReconnectAttempts) {
        eventEmitter.error('Max reconnection attempts reached', { attempts: this.reconnectAttempts });
        eventEmitter.emit('socket:reconnect-failed', { attempts: this.reconnectAttempts });
      }
      return;
    }

    this.isReconnecting = true;
    this.reconnectAttempts++;

    const delay = Math.min(
      this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1),
      this.maxReconnectDelay
    );

    eventEmitter.info('Attempting socket reconnection', { 
      attempt: this.reconnectAttempts, 
      delay,
      maxAttempts: this.maxReconnectAttempts 
    });

    eventEmitter.emit('socket:reconnecting', { 
      attempt: this.reconnectAttempts, 
      delay,
      maxAttempts: this.maxReconnectAttempts 
    });

    setTimeout(() => {
      if (!this.isConnected && this.socket) {
        this.socket.connect();
      }
    }, delay);
  }

  _startHeartbeat() {
    this._stopHeartbeat();

    this.heartbeatInterval = setInterval(() => {
      if (!this.isConnected || !this.socket) {
        return;
      }

      this.socket.timeout(5000).emit('ping', (error) => {
        if (error) {
          eventEmitter.warn('Heartbeat ping failed', { error });
          this._onConnectError(error);
        } else {
          eventEmitter.debug('Heartbeat ping successful');
        }
      });
    }, 30000); // Heartbeat every 30 seconds
  }

  _stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.heartbeatTimeout) {
      clearTimeout(this.heartbeatTimeout);
      this.heartbeatTimeout = null;
    }
  }

  _processQueuedEvents() {
    const events = this.pendingEvents.splice(0);
    
    if (events.length > 0) {
      eventEmitter.info('Processing queued events', { count: events.length });
    }

    events.forEach(({ event, data, timeout, resolve, reject }) => {
      this.emit(event, data, timeout)
        .then(resolve)
        .catch(reject);
    });
  }

  _isReliableEvent(event) {
    // Events that should be retried on reconnect
    const reliableEvents = ['join_room', 'leave_room', 'send_emoji'];
    return reliableEvents.includes(event);
  }

  _cleanup() {
    this._stopHeartbeat();
    
    // Clear all listeners
    if (this.socket) {
      this.listeners.forEach((handlers, event) => {
        handlers.forEach(handler => {
          this.socket.off(event, handler);
        });
      });
    }
    
    this.listeners.clear();
    this.pendingEvents = [];
    this.isConnected = false;
    this.isReconnecting = false;
    this.reconnectAttempts = 0;
  }
}

// Singleton instance
const socketService = new SocketService();

export default socketService;
