# Implementation Guide - New Service Layer Architecture

## Overview

The walkie-talkie application now uses a **production-grade service-oriented architecture**. All business logic is separated into focused, testable services instead of being mixed in React components.

---

## Service Layer Quick Reference

### 1. EventEmitter - Logging & Events

```javascript
import eventEmitter from '../services/EventEmitter';

// Logging
eventEmitter.info('User joined room', { userId, roomId });
eventEmitter.warn('High audio latency detected', { latency: 450 });
eventEmitter.error('Socket connection failed', { error });

// Event publishing
eventEmitter.emit('custom:event', { data });

// Operation tracing
const trace = eventEmitter.startTrace('myOperation', { context });
// ... do work
trace.end({ result: 'success' });
trace.error(error, { details });

// Metrics
eventEmitter.metric('audio.level', 128);
eventEmitter.metric('connection.latency', 45);

// Diagnostics
const diagnostics = eventEmitter.getDiagnostics();
console.log(diagnostics);
```

### 2. SocketService - Connection Management

```javascript
import socketService from '../services/SocketService';

// Connect to server
await socketService.connect('http://localhost:8000');

// Emit event with acknowledgment
await socketService.emit('join_room', { roomId, username });

// Listen to events (auto-cleanup)
socketService.on('user_joined', (data) => {
  console.log('User joined:', data);
});

// Listen once
socketService.once('special_event', (data) => {});

// Check connection status
if (socketService.connected()) {
  console.log('Connected!');
}

// Get status info
const status = socketService.getStatus();
// { isConnected, isReconnecting, reconnectAttempts, socketId }

// Disconnect
socketService.disconnect();
```

**Auto-features**:
- ✅ Reconnects automatically with exponential backoff
- ✅ Queues events when offline, retries on reconnect
- ✅ Heartbeat every 30 seconds
- ✅ Automatic listener cleanup
- ✅ Acknowledgment-based reliable delivery

### 3. AudioService - Microphone & Processing

```javascript
import audioService from '../services/AudioService';

// Request microphone (shows browser permission dialog)
const stream = await audioService.requestMicrophone();

// Start capturing audio
await audioService.startCapture();

// Stop capturing
audioService.stopCapture();

// Monitor audio level (0-255)
audioService.onAudioLevel((level) => {
  console.log('Audio level:', level);
});

// Get current level
const level = audioService.getAudioLevel();

// Mute/unmute
audioService.mute();
audioService.unmute();

// Check if muted
const isMuted = audioService.isMuted();

// Set volume gain (0.0 to 2.0)
audioService.setGain(1.5);

// Get stats
const stats = audioService.getStats();
// { isCapturing, isMuted, audioLevel, trackCount, sampleRate }

// Release all resources
await audioService.release();
```

**Auto-features**:
- ✅ Echo cancellation enabled
- ✅ Noise suppression enabled
- ✅ Auto-gain control enabled
- ✅ 48kHz sample rate
- ✅ Mono channel (bandwidth efficient)
- ✅ Proper cleanup on release

### 4. WebRTCService - Peer Connections

```javascript
import webrtcService from '../services/WebRTCService';

// Create peer connection
const pc = webrtcService.createPeerConnection(peerId, true); // true = initiator

// Add local stream to all peers
webrtcService.addLocalStream(audioStream);

// Set remote description (offer/answer)
await webrtcService.setRemoteDescription(peerId, description);

// Add ICE candidate
await webrtcService.addIceCandidate(peerId, candidate);

// Get connection state
const state = webrtcService.getConnectionState(peerId);
// { connectionState, iceConnectionState, signalingState, iceGatheringState }

// Get connection statistics
const stats = await webrtcService.getStats(peerId);
// { inbound, outbound, candidate }

// Remove peer
webrtcService.removePeerConnection(peerId);

// Close all peers
webrtcService.closeAll();
```

**Auto-features**:
- ✅ Multiple STUN servers for NAT traversal
- ✅ SDP validation
- ✅ Signaling timeout (10 seconds)
- ✅ ICE candidate handling
- ✅ Connection state monitoring
- ✅ Automatic cleanup on failure

### 5. StateManager - Reactive State

```javascript
import stateManager from '../services/StateManager';

// Subscribe to state changes (returns unsubscribe function)
const unsubscribe = stateManager.subscribe((update, state) => {
  console.log('State changed:', update.type);
  console.log('New state:', state);
});

// Unsubscribe
unsubscribe();

// Get full state
const state = stateManager.getState();

// Room management
stateManager.setRooms(roomsObject);
stateManager.setCurrentRoom(roomId);
const rooms = stateManager.getRooms();

// Peer management
stateManager.addPeer(peerId, { username: 'John' });
stateManager.updatePeer(peerId, { connectionState: 'connected' });
stateManager.removePeer(peerId);
stateManager.clearPeers();

// User management
stateManager.setCurrentUser({ id, username });
const user = stateManager.getCurrentUser();

// Connection state
stateManager.setConnectionState('connected');
const connState = stateManager.getConnectionState();

// Error management
stateManager.addError('Something went wrong', { severity: 'high' });
stateManager.removeError(errorId);
stateManager.clearErrors();

// Notifications
stateManager.addNotification('User joined room', { type: 'info' });
stateManager.removeNotification(notifId);
stateManager.clearNotifications();

// Full reset
stateManager.reset();
```

**Auto-features**:
- ✅ Deep copy of state (no mutations)
- ✅ Efficient updates (only triggers on changes)
- ✅ Auto-cleanup of notifications (5s)
- ✅ Auto-cleanup of errors (10s)

### 6. ErrorBoundary - Error Handling

```javascript
import errorBoundary from '../services/ErrorBoundary';

// Handle error
const errorId = errorBoundary.handle(error, { context: 'joinRoom' });

// Register custom handler
errorBoundary.registerHandler('NotAllowedError', (error, context) => {
  console.log('Permission error:', error.message);
});

// Register recovery strategy
errorBoundary.registerRecoveryStrategy('NetworkError', (error) => {
  console.log('Attempting network recovery...');
});
```

**Auto-features**:
- ✅ Global error listener (window.error)
- ✅ Unhandled promise rejection handler
- ✅ Automatic error notification
- ✅ Recovery strategies per error type
- ✅ Error tracking and diagnostics

---

## Data Flow Examples

### Example 1: User Joins Room

```
User clicks "Join Room"
       ↓
Component calls: useWebRTC().joinRoom(roomId)
       ↓
1. AudioService.requestMicrophone()
   - Shows browser permission dialog
   - Returns MediaStream
       ↓
2. AudioService.startCapture()
   - Enables audio track
   - Starts level monitoring
       ↓
3. WebRTCService.addLocalStream()
   - Adds audio track to all peer connections
       ↓
4. SocketService.emit('join_room')
   - Queued if offline
   - Auto-retries on reconnect
       ↓
5. StateManager.setCurrentRoom(roomId)
   - Notifies all subscribers
       ↓
Backend receives join_room
   → Broadcast 'user_joined' to other peers
       ↓
6. Socket listener 'user_joined' fires
   - Creates new WebRTC peer connection
   - Sends offer
       ↓
7. WebRTC signaling (offer/answer/ICE)
   - Exchanged via SocketService
   - Auto-routed via EventEmitter
       ↓
8. Remote stream received
   - Audio plays automatically
   - Peer added to state
```

### Example 2: Socket Disconnect & Reconnect

```
Network drops
       ↓
Socket 'disconnect' event
       ↓
SocketService._onDisconnect()
       ↓
1. StateManager.setConnectionState('disconnecting')
2. SocketService._attemptReconnect()
       ↓
Retry logic:
- Wait 1 second
- Attempt connect
- If fails, wait 2 seconds
- If fails, wait 4 seconds
- Continue until success or 15 attempts
       ↓
Network restored
       ↓
SocketService._onConnect()
       ↓
1. StateManager.setConnectionState('connected')
2. SocketService._processQueuedEvents()
   - Retry all events that failed offline
3. EventEmitter.emit('socket:connected')
       ↓
App auto-rejoins room
Auto-restores peer connections
Audio resumes
```

### Example 3: Error Handling

```
Audio capture fails (no microphone)
       ↓
AudioService throws: NotAllowedError
       ↓
Try-catch in joinRoom catches it
       ↓
errorBoundary.handle(error, context)
       ↓
1. ErrorBoundary normalizes error
2. Finds handler: 'NotAllowedError'
3. Calls handler (shows UI message)
4. Attempts recovery strategy
5. StateManager.addError()
   - Notifies UI
   - Auto-removes after 10s
6. EventEmitter.emit('error:handled')
       ↓
User sees: "Microphone permission denied"
```

---

## React Component Integration

### Using the Context

```javascript
import { useWebRTC } from '../context/WebRTCContext';

function Room() {
  const {
    // State
    rooms,
    peers,
    isTransmitting,
    audioLevel,
    connectionState,
    errors,
    notifications,
    
    // Actions
    joinRoom,
    leaveRoom,
    startTransmitting,
    stopTransmitting,
    sendEmoji,
    disconnect,
    
    // Services (advanced)
    services: {
      socket,
      webrtc,
      audio,
      state,
      emitter,
      errors: errorBoundary
    }
  } = useWebRTC();

  useEffect(() => {
    joinRoom('room-1');
    return () => leaveRoom();
  }, []);

  return (
    <div>
      {errors.map(err => <ErrorNotification key={err.id} error={err} />)}
      {notifications.map(n => <Notification key={n.id} notif={n} />)}
      
      <button onClick={() => startTransmitting()}>
        {isTransmitting ? 'Transmitting' : 'Click to Transmit'}
      </button>
      
      <div>Peers: {Object.keys(peers).length}</div>
      <div>Status: {connectionState}</div>
    </div>
  );
}
```

---

## Debugging & Diagnostics

### Get Diagnostics

```javascript
import eventEmitter from '../services/EventEmitter';

// Enable debug mode
eventEmitter.setDebugMode(true); // Also saved to localStorage

// Get diagnostics
const diag = eventEmitter.getDiagnostics();
console.log(diag);
// {
//   timestamp,
//   logsCount,
//   metricsCount,
//   debugMode,
//   events,
//   recentLogs,
//   metrics: { aggregated metrics }
// }

// Get recent logs
const logs = eventEmitter.getLogs();

// Get metrics
const metrics = eventEmitter.getMetrics();
const socketMetrics = eventEmitter.getMetrics('socket.connect');
```

### Monitor Connection

```javascript
import socketService from '../services/SocketService';

// Poll connection status
setInterval(() => {
  const status = socketService.getStatus();
  console.log('Socket status:', status);
  // { isConnected, isReconnecting, reconnectAttempts, socketId, url }
}, 5000);
```

### Monitor WebRTC

```javascript
import webrtcService from '../services/WebRTCService';

// Get stats for specific peer
const stats = await webrtcService.getStats(peerId);
console.log('Stats:', stats);
// {
//   inbound: { bytesReceived, packetsLost, jitter, ... },
//   outbound: { bytesSent, packetsSent, qualityLimitation, ... },
//   candidate: { currentRoundTripTime, availableOutgoingBitrate, ... }
// }
```

---

## Testing Services

### Unit Test Example

```javascript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import EventEmitter from '../services/EventEmitter';

describe('EventEmitter', () => {
  let emitter;

  beforeEach(() => {
    emitter = new EventEmitter();
  });

  it('should emit and receive events', () => {
    const handler = vi.fn();
    emitter.on('test', handler);
    
    emitter.emit('test', { data: 'value' });
    
    expect(handler).toHaveBeenCalledWith({ data: 'value' });
  });

  it('should allow unsubscribe', () => {
    const handler = vi.fn();
    const unsubscribe = emitter.on('test', handler);
    
    unsubscribe();
    emitter.emit('test', {});
    
    expect(handler).not.toHaveBeenCalled();
  });

  it('should support once', () => {
    const handler = vi.fn();
    emitter.once('test', handler);
    
    emitter.emit('test', {});
    emitter.emit('test', {});
    
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
```

---

## Common Patterns

### Listen for Connection Changes

```javascript
import { useEffect } from 'react';
import { useWebRTC } from '../context/WebRTCContext';
import eventEmitter from '../services/EventEmitter';

function ConnectionMonitor() {
  useEffect(() => {
    const handleConnected = () => console.log('✅ Connected');
    const handleDisconnected = () => console.log('❌ Disconnected');
    const handleReconnecting = (data) => console.log(`🔄 Reconnecting (${data.attempt}/${data.maxAttempts})`);

    eventEmitter.on('socket:connected', handleConnected);
    eventEmitter.on('socket:disconnected', handleDisconnected);
    eventEmitter.on('socket:reconnecting', handleReconnecting);

    return () => {
      eventEmitter.off('socket:connected', handleConnected);
      eventEmitter.off('socket:disconnected', handleDisconnected);
      eventEmitter.off('socket:reconnecting', handleReconnecting);
    };
  }, []);

  return null;
}
```

### Listen for Errors

```javascript
function ErrorMonitor() {
  const { errors } = useWebRTC();

  return (
    <div className="error-list">
      {errors.map(err => (
        <div key={err.id} className="error">
          <strong>{err.message}</strong>
          {err.stack && <pre>{err.stack}</pre>}
        </div>
      ))}
    </div>
  );
}
```

### Track Audio Level

```javascript
function AudioLevelDisplay() {
  const { audioLevel, isTransmitting } = useWebRTC();

  return (
    <div style={{
      width: `${(audioLevel / 255) * 100}%`,
      height: '10px',
      background: isTransmitting ? 'green' : 'gray'
    }} />
  );
}
```

---

## Performance Tips

1. **Don't hold service references in state** - import directly
2. **Use memoization** for expensive operations
3. **Throttle metrics updates** - reduce logging frequency
4. **Clean up subscriptions** - return unsubscribe functions
5. **Use constants** - import from `utils/constants.js`
6. **Monitor diagnostics** - check metrics regularly
7. **Profile with DevTools** - check memory and CPU

---

## Migration Checklist

If upgrading from old architecture:

- [ ] Existing `useWebRTC()` calls still work
- [ ] Services imported from `src/services/`
- [ ] Constants imported from `src/utils/constants.js`
- [ ] Error handling via errorBoundary
- [ ] Logging via eventEmitter
- [ ] No direct socket.io usage
- [ ] No direct WebRTC API usage (use services)
- [ ] No console.log (use eventEmitter.info/debug)

---

## Next: Testing & Deployment

See PHASE_3_REPORT.md and ARCHITECTURE_BLUEPRINT.md for full context.
