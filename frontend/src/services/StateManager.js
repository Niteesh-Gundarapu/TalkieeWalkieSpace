/**
 * StateManager - Centralized state management
 * Manages rooms, users, peers, connection state, and provides reactive updates
 */

import eventEmitter from './EventEmitter';

class StateManager {
  constructor() {
    this.state = {
      rooms: {},
      currentRoom: null,
      peers: {},
      currentUser: null,
      connectionState: 'disconnected',
      errors: [],
      notifications: []
    };

    this.subscribers = new Set();
  }

  // State queries

  /**
   * Get full state
   */
  getState() {
    return JSON.parse(JSON.stringify(this.state));
  }

  /**
   * Get rooms
   */
  getRooms() {
    return this.state.rooms;
  }

  /**
   * Get current room
   */
  getCurrentRoom() {
    return this.state.currentRoom;
  }

  /**
   * Get peers in current room
   */
  getPeers() {
    return this.state.peers;
  }

  /**
   * Get peers count
   */
  getPeersCount() {
    return Object.keys(this.state.peers).length;
  }

  /**
   * Get peer by ID
   */
  getPeer(peerId) {
    return this.state.peers[peerId];
  }

  /**
   * Get current user
   */
  getCurrentUser() {
    return this.state.currentUser;
  }

  /**
   * Get connection state
   */
  getConnectionState() {
    return this.state.connectionState;
  }

  /**
   * Get recent errors
   */
  getErrors() {
    return this.state.errors;
  }

  /**
   * Get notifications
   */
  getNotifications() {
    return this.state.notifications;
  }

  // Room management

  /**
   * Add or update room
   */
  setRooms(rooms) {
    if (JSON.stringify(this.state.rooms) === JSON.stringify(rooms)) {
      return;
    }

    this.state.rooms = rooms;
    eventEmitter.debug('Rooms updated', { count: Object.keys(rooms).length });
    this._notifySubscribers({ type: 'rooms', data: rooms });
  }

  /**
   * Set current room
   */
  setCurrentRoom(roomId) {
    if (this.state.currentRoom === roomId) {
      return;
    }

    this.state.currentRoom = roomId;
    eventEmitter.debug('Current room changed', { roomId });
    this._notifySubscribers({ type: 'currentRoom', data: roomId });
  }

  // User management

  /**
   * Set current user
   */
  setCurrentUser(user) {
    this.state.currentUser = user;
    eventEmitter.debug('Current user set', { userId: user?.id, username: user?.username });
    this._notifySubscribers({ type: 'currentUser', data: user });
  }

  /**
   * Get current user ID
   */
  getCurrentUserId() {
    return this.state.currentUser?.id;
  }

  // Peer management

  /**
   * Add peer
   */
  addPeer(peerId, peerData = {}) {
    if (this.state.peers[peerId]) {
      return;
    }

    this.state.peers[peerId] = {
      id: peerId,
      state: 'new',
      connectionState: 'new',
      iceConnectionState: 'new',
      audioLevel: 0,
      ...peerData,
      createdAt: Date.now()
    };

    eventEmitter.debug('Peer added', { peerId, count: Object.keys(this.state.peers).length });
    this._notifySubscribers({ type: 'peerAdded', data: this.state.peers[peerId] });
  }

  /**
   * Update peer
   */
  updatePeer(peerId, data) {
    if (!this.state.peers[peerId]) {
      eventEmitter.warn('Peer not found for update', { peerId });
      return;
    }

    this.state.peers[peerId] = {
      ...this.state.peers[peerId],
      ...data,
      updatedAt: Date.now()
    };

    eventEmitter.debug('Peer updated', { peerId, updates: Object.keys(data) });
    this._notifySubscribers({ type: 'peerUpdated', data: this.state.peers[peerId] });
  }

  /**
   * Remove peer
   */
  removePeer(peerId) {
    if (!this.state.peers[peerId]) {
      return;
    }

    delete this.state.peers[peerId];

    eventEmitter.debug('Peer removed', { peerId, count: Object.keys(this.state.peers).length });
    this._notifySubscribers({ type: 'peerRemoved', data: { peerId } });
  }

  /**
   * Clear all peers
   */
  clearPeers() {
    const oldCount = Object.keys(this.state.peers).length;
    this.state.peers = {};
    eventEmitter.debug('Peers cleared', { count: oldCount });
    this._notifySubscribers({ type: 'peersCleared', data: {} });
  }

  // Connection state

  /**
   * Set connection state
   */
  setConnectionState(state) {
    if (this.state.connectionState === state) {
      return;
    }

    const oldState = this.state.connectionState;
    this.state.connectionState = state;

    eventEmitter.debug('Connection state changed', { from: oldState, to: state });
    this._notifySubscribers({ type: 'connectionStateChanged', data: { oldState, newState: state } });
  }

  // Error and notification management

  /**
   * Add error
   */
  addError(error, context = {}) {
    const errorData = {
      id: `error-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      message: typeof error === 'string' ? error : error.message,
      timestamp: Date.now(),
      ...context
    };

    this.state.errors.unshift(errorData);

    // Keep only last 50 errors
    if (this.state.errors.length > 50) {
      this.state.errors = this.state.errors.slice(0, 50);
    }

    eventEmitter.debug('Error added', { count: this.state.errors.length });
    this._notifySubscribers({ type: 'errorAdded', data: errorData });

    // Auto-remove after 10s
    setTimeout(() => {
      this.removeError(errorData.id);
    }, 10000);
  }

  /**
   * Remove error
   */
  removeError(errorId) {
    this.state.errors = this.state.errors.filter(e => e.id !== errorId);
    this._notifySubscribers({ type: 'errorRemoved', data: { errorId } });
  }

  /**
   * Clear all errors
   */
  clearErrors() {
    this.state.errors = [];
    this._notifySubscribers({ type: 'errorsCleared', data: {} });
  }

  /**
   * Add notification
   */
  addNotification(notification) {
    const notificationData = {
      id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      message: typeof notification === 'string' ? notification : notification.message,
      type: notification.type || 'info',
      timestamp: Date.now(),
      ...notification
    };

    this.state.notifications.unshift(notificationData);

    // Keep only last 20 notifications
    if (this.state.notifications.length > 20) {
      this.state.notifications = this.state.notifications.slice(0, 20);
    }

    eventEmitter.debug('Notification added', { count: this.state.notifications.length });
    this._notifySubscribers({ type: 'notificationAdded', data: notificationData });

    // Auto-remove after 5s
    setTimeout(() => {
      this.removeNotification(notificationData.id);
    }, 5000);
  }

  /**
   * Remove notification
   */
  removeNotification(notificationId) {
    this.state.notifications = this.state.notifications.filter(n => n.id !== notificationId);
    this._notifySubscribers({ type: 'notificationRemoved', data: { notificationId } });
  }

  /**
   * Clear all notifications
   */
  clearNotifications() {
    this.state.notifications = [];
    this._notifySubscribers({ type: 'notificationsCleared', data: {} });
  }

  // Subscription management

  /**
   * Subscribe to state changes
   */
  subscribe(listener) {
    if (typeof listener !== 'function') {
      throw new Error('Subscriber must be a function');
    }

    this.subscribers.add(listener);

    // Return unsubscribe function
    return () => {
      this.subscribers.delete(listener);
    };
  }

  /**
   * Get subscriber count (for debugging)
   */
  getSubscriberCount() {
    return this.subscribers.size;
  }

  // Private methods

  _notifySubscribers(update) {
    this.subscribers.forEach(listener => {
      try {
        listener(update, this.state);
      } catch (error) {
        eventEmitter.error('Error in state subscriber', { error: error.message });
      }
    });
  }

  /**
   * Reset all state
   */
  reset() {
    this.state = {
      rooms: {},
      currentRoom: null,
      peers: {},
      currentUser: null,
      connectionState: 'disconnected',
      errors: [],
      notifications: []
    };

    eventEmitter.debug('State reset');
    this._notifySubscribers({ type: 'stateReset', data: this.state });
  }
}

// Singleton instance
const stateManager = new StateManager();

export default stateManager;
