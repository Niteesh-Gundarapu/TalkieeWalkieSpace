# Architecture Refactoring Blueprint
**Phase 2: Architecture Analysis & Design**

---

## Proposed Architecture (PRODUCTION-GRADE)

```
┌──────────────────────────────────────────────────────────────┐
│                   React Components Layer                      │
│  (Welcome, Dashboard, Room, Settings, Diagnostics)           │
└──────────────────────────┬───────────────────────────────────┘
                           │
        ┌──────────────────┼──────────────────┐
        │                  │                  │
        ▼                  ▼                  ▼
   ┌─────────┐      ┌──────────┐      ┌──────────┐
   │  Hooks  │      │ Contexts │      │ Services │
   │  Layer  │      │  Layer   │      │  Layer   │
   └─────────┘      └──────────┘      └──────────┘
        │                  │                  │
        └──────────────────┼──────────────────┘
                           │
     ┌─────────────────────┼─────────────────────┐
     │                     │                     │
     ▼                     ▼                     ▼
┌──────────────┐  ┌─────────────────┐  ┌─────────────────┐
│ Socket       │  │ WebRTC          │  │ Audio           │
│ Service      │  │ Service         │  │ Service         │
│              │  │                 │  │                 │
│ • Connect    │  │ • Signaling     │  │ • Capture       │
│ • Events     │  │ • Peers         │  │ • Processing    │
│ • Reconnect  │  │ • ICE           │  │ • Encoding      │
│ • Heartbeat  │  │ • Renegotiation │  │ • Transmission  │
└──────┬───────┘  └────────┬────────┘  └────────┬────────┘
       │                   │                    │
       └───────────────────┼────────────────────┘
                           │
       ┌───────────────────┼────────────────────┐
       │                   │                    │
       ▼                   ▼                    ▼
  ┌──────────┐       ┌──────────┐        ┌───────────┐
  │ State    │       │ Error    │        │ Event     │
  │ Manager  │       │ Boundary │        │ Emitter   │
  │          │       │          │        │           │
  │ • Rooms  │       │ • Errors │        │ • Logging │
  │ • Users  │       │ • Recovery       │ • Debug   │
  │ • Peers  │       │ • UI notify       │ • Metrics │
  └──────────┘       └──────────┘        └───────────┘
       │                   │                    │
       └───────────────────┼────────────────────┘
                           │
                  ┌────────▼────────┐
                  │   Event Bus     │
                  │  (Pub/Sub)      │
                  └────────┬────────┘
                           │
        ┌──────────────────┼──────────────────┐
        │                  │                  │
        ▼                  ▼                  ▼
   Backend Socket    Browser APIs      Platform Services
   (Node.js)         (WebRTC, Media)    (Analytics, Logging)
```

---

## Service Layer Architecture

### 1. **SocketService** (Connection & Signaling)
**Responsibilities**:
- Manage Socket.io connection lifecycle
- Reconnection with exponential backoff
- Emit/on event handlers with acknowledgments
- Heartbeat/ping system
- Error handling and recovery

**Interface**:
```javascript
class SocketService {
  connect(url, options)
  disconnect()
  reconnect()
  emit(event, data, callback?)
  on(event, handler)
  once(event, handler)
  off(event, handler)
  isConnected()
  getConnectionState()
}
```

### 2. **WebRTCService** (Peer Connections)
**Responsibilities**:
- Create/manage peer connections
- Handle SDP offer/answer
- ICE candidate management
- Connection state monitoring
- Error recovery
- Peer connection cleanup

**Interface**:
```javascript
class WebRTCService {
  createPeerConnection(peerId, isInitiator, constraints?)
  addTrack(peerId, track)
  removeTrack(peerId, track)
  setLocalDescription(peerId, description)
  setRemoteDescription(peerId, description)
  addIceCandidate(peerId, candidate)
  closePeerConnection(peerId)
  getConnectionState(peerId)
  getStats(peerId)
}
```

### 3. **AudioService** (Audio Capture & Processing)
**Responsibilities**:
- Microphone access with permission handling
- Audio stream capture
- Audio processing (echo cancellation, noise suppression)
- Audio encoding (Opus)
- Volume monitoring and normalization
- Track enable/disable

**Interface**:
```javascript
class AudioService {
  requestMicrophone(constraints?)
  startCapture()
  stopCapture()
  getLocalStream()
  setAudioSettings(settings)
  getAudioLevel()
  enableEchoCancellation()
  enableNoiseSuppression()
  applyGain(value)
}
```

### 4. **StateManager** (Centralized State)
**Responsibilities**:
- Room/user state
- Peer connections tracking
- Connection state
- UI state
- Notifications
- Error state

**Interface**:
```javascript
class StateManager {
  // Room management
  addRoom(roomId, metadata)
  removeRoom(roomId)
  getRooms()
  
  // User management
  addUser(roomId, userId, metadata)
  removeUser(roomId, userId)
  getUsers(roomId)
  
  // Peer management
  addPeer(peerId, metadata)
  removePeer(peerId)
  getPeers()
  
  // State queries
  subscribe(listener)
  getState()
}
```

### 5. **ErrorBoundary** (Error Handling & Recovery)
**Responsibilities**:
- Catch all errors
- Log errors with context
- Attempt recovery
- Notify UI
- Report to monitoring

**Interface**:
```javascript
class ErrorBoundary {
  handle(error, context)
  recover(errorType)
  notify(message, severity)
  getErrorState()
  clearErrors()
}
```

### 6. **EventEmitter** (Event Bus & Logging)
**Responsibilities**:
- Application-level events
- Structured logging
- Debug tracing
- Metrics collection
- Analytics

**Interface**:
```javascript
class EventEmitter {
  emit(event, data)
  on(event, handler)
  off(event, handler)
  log(level, message, context?)
  metric(name, value)
  trace(operation, data)
}
```

---

## Data Flow Diagrams

### Push-to-Talk Flow (New User Joins & Transmits)
```
User Joins Room
      │
      ▼
┌─────────────────────┐
│ Socket: join_room   │ ──► Backend: Add user to room
└─────────────────────┘
      │
      ▼
┌─────────────────────────────────┐
│ Socket: room_users (get peers)  │ ◄── Backend: Send existing users
└─────────────────────────────────┘
      │
      ▼
┌────────────────────────────────────┐
│ For each peer:                     │
│ - Create PeerConnection            │
│ - Send Offer (WebRTC Signaling)    │
└────────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────┐
│ Socket: ice-candidate           │ ◄───► Backend ──► Other peers
└─────────────────────────────────┘
      │
      ▼
┌──────────────────────────────────────────┐
│ User Presses PTT Button (SPACEBAR)      │
└──────────────────────────────────────────┘
      │
      ▼
┌────────────────────────────────────┐
│ AudioService: startCapture()       │
│ - Get microphone                   │
│ - Start stream                     │
└────────────────────────────────────┘
      │
      ▼
┌──────────────────────────────────────┐
│ For each peer PeerConnection:       │
│ - Add audio track                  │
│ - Audio starts flowing P2P         │
└──────────────────────────────────────┘
      │
      ▼
┌──────────────────────────────────────┐
│ User Releases PTT Button            │
│ - Disable audio track              │
│ - Audio stops (still connected)    │
└──────────────────────────────────────┘
```

### Reconnection Flow
```
Network Drops
      │
      ▼
┌─────────────────────────┐
│ Socket: disconnect      │
└─────────────────────────┘
      │
      ▼
┌────────────────────────────────┐
│ SocketService:                 │
│ Attempt reconnect (backoff)    │
└────────────────────────────────┘
      │
      ├─ Success? ──────┐
      │                 │
      No                Yes
      │                 │
      ▼                 ▼
  Retry          ┌──────────────────┐
  (1s, 2s, 4s)  │ Re-join room      │
      │         │ Rebuild peers     │
      │         │ Resume audio      │
      │         └──────────────────┘
      │                 │
      └─────────────────┘
```

### Error Recovery Flow
```
Error Detected (socket, WebRTC, audio)
      │
      ▼
┌─────────────────────────┐
│ ErrorBoundary: handle() │
└─────────────────────────┘
      │
      ▼
┌──────────────────────────────────────┐
│ Classify Error:                      │
│ - Network error                      │
│ - Permission error                   │
│ - ICE failure                        │
│ - Timeout                            │
└──────────────────────────────────────┘
      │
      ▼
┌──────────────────────────────────────┐
│ Attempt Recovery:                    │
│ - Reconnect socket                   │
│ - Refresh peer connections           │
│ - Request permissions again          │
│ - Switch STUN/TURN                   │
└──────────────────────────────────────┘
      │
      ▼
┌──────────────────────────────────────┐
│ Notify UI with status               │
│ Show diagnostics if needed           │
└──────────────────────────────────────┘
```

---

## New Folder Structure

```
frontend/src/
├── components/
│   ├── Welcome.jsx
│   ├── Dashboard.jsx
│   ├── Room.jsx
│   ├── SceneBackground.jsx
│   ├── Settings.jsx (NEW)
│   ├── Diagnostics.jsx (NEW)
│   └── ErrorBoundary.jsx (NEW)
│
├── context/
│   ├── WebRTCContext.jsx (REFACTORED - thin wrapper)
│   └── StateContext.jsx (NEW)
│
├── services/
│   ├── SocketService.js (NEW)
│   ├── WebRTCService.js (NEW)
│   ├── AudioService.js (NEW)
│   ├── StateManager.js (NEW)
│   ├── ErrorBoundary.js (NEW)
│   └── EventEmitter.js (NEW)
│
├── hooks/
│   ├── useSocket.js (NEW)
│   ├── useWebRTC.js (REFACTORED)
│   ├── useAudio.js (NEW)
│   ├── useRoom.js (NEW)
│   └── useConnectionState.js (NEW)
│
├── utils/
│   ├── constants.js (NEW)
│   ├── logger.js (NEW)
│   ├── errors.js (NEW)
│   └── validators.js (NEW)
│
├── types/
│   ├── index.d.ts (NEW - JSDoc for now)
│
└── tests/
    ├── services/
    │   ├── SocketService.test.js (NEW)
    │   ├── WebRTCService.test.js (NEW)
    │   └── AudioService.test.js (NEW)
    ├── hooks/
    │   ├── useSocket.test.js (NEW)
    │   └── useRoom.test.js (NEW)
    └── integration/
        ├── reconnection.test.js (NEW)
        ├── audioTransmission.test.js (NEW)
        └── errorRecovery.test.js (NEW)

backend/
├── src/
│   ├── server.js (REFACTORED)
│   ├── services/
│   │   ├── SocketManager.js (NEW)
│   │   ├── RoomManager.js (NEW)
│   │   └── UserManager.js (NEW)
│   ├── middleware/
│   │   ├── auth.js (NEW)
│   │   ├── cors.js (NEW)
│   │   └── errorHandler.js (NEW)
│   └── config/
│       ├── index.js (NEW)
│       └── stun-turn.js (NEW)
│
└── tests/
    ├── socket.test.js (NEW)
    └── integration.test.js (NEW)
```

---

## Technology Stack Updates

### Frontend (Current → Recommended)
| Layer | Current | New | Reason |
|-------|---------|-----|--------|
| Runtime | React 19 | React 19 | No change |
| Build | Vite | Vite | No change |
| Testing | Vitest | Vitest + Playwright | Add integration testing |
| Realtime | Socket.io 4.8 | Socket.io 4.8 | No change, improved usage |
| Audio | Web Audio API | Web Audio API + Audio Worklet | Add processing |
| WebRTC | Native | Native | No change, improved usage |
| State | React Context | React Context + Custom Hooks | Better isolation |
| Animations | Framer Motion | Framer Motion | No change |
| UI | Custom CSS | Custom CSS | Minor improvements |
| Types | None | JSDoc/TypeScript (optional) | Better DX |

### Backend (Current → Recommended)
| Layer | Current | New | Reason |
|-------|---------|-----|--------|
| Server | Express 5 | Express 5 | No change |
| Realtime | Socket.io 4.8 | Socket.io 4.8 | Improved usage |
| Auth | None | JWT + Socket.io auth | Security |
| Database | None | Redis (optional) | State persistence |
| Logging | console.log | Winston/Pino | Structured logging |
| Validation | None | Joi/Zod | Input validation |
| Testing | None | Jest | Full test coverage |
| Monitoring | None | Application Insights (optional) | Production monitoring |

---

## Implementation Phases

### Phase 3A: Create Service Layer (Days 1-2)
1. Create SocketService with reconnection
2. Create WebRTCService with proper lifecycle
3. Create AudioService with processing
4. Create StateManager
5. Create ErrorBoundary
6. Create EventEmitter

### Phase 3B: Refactor Frontend (Days 3-4)
1. Replace context with services
2. Create new hooks (useSocket, useRoom, etc.)
3. Fix component memory leaks
4. Add error boundaries
5. Add logging

### Phase 3C: Refactor Backend (Day 5)
1. Add SocketManager
2. Add RoomManager
3. Add UserManager
4. Add error handling
5. Add validation

### Phase 4: Features (Days 6-7)
1. Add voice activity detection
2. Add presence indicators
3. Add audio compression
4. Add quality indicators
5. Add settings panel

### Phase 5: Testing & Deployment (Days 8-10)
1. Unit tests
2. Integration tests
3. Performance testing
4. Security audit
5. Documentation

---

## Breaking Changes & Migration

### For Users:
- ✅ No breaking changes to UI
- ✅ Automatic background improvements
- ✅ Seamless reconnection
- ✅ Better audio quality
- ✅ New settings/diagnostics panels

### For Deployment:
- ✅ Same port (8000)
- ✅ Same dependencies
- ✅ Optional: Environment variables for config
- ✅ Optional: Redis for scaling

---

## Performance Targets

| Metric | Current | Target | Method |
|--------|---------|--------|--------|
| Audio Latency | 500ms+ | <150ms | Opus codec, lower buffer |
| Connection Time | 3-5s | <1s | Connection pooling |
| CPU (idle) | 40-60% | <3% | Pause particles on blur |
| Memory (1 hour) | 400MB+ | <80MB | Proper cleanup |
| Reconnection Time | Never | <5s | Backoff + cache |
| Bandwidth (voice) | 50Mbps | 64Kbps | Opus encoding |

---

## Success Criteria (Phase 2 Complete)

✅ Service layer designed and documented  
✅ Data flow diagrams created  
✅ Error recovery strategy defined  
✅ New folder structure planned  
✅ Implementation phases outlined  
✅ Performance targets set  
✅ Migration path defined  

**Ready for Phase 3: Systematic Refactoring & Fixes**
