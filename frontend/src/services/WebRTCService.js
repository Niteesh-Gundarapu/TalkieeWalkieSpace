/**
 * WebRTCService - WebRTC peer connection management
 * Handles peer connection lifecycle, signaling (offers/answers),
 * ICE candidate exchange, connection state monitoring, and cleanup
 */

import eventEmitter from './EventEmitter';

const STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' }
];

const TURN_SERVERS = [
  {
    urls: 'turn:turnserver.example.com',
    username: 'user',
    credential: 'pass'
  }
];

class WebRTCService {
  constructor() {
    this.peers = new Map(); // peerId -> RTCPeerConnection
    this.localStream = null;
    this.iceServers = [...STUN_SERVERS];
    this.signalingTimeouts = new Map();
    this.signalingTimeoutMs = 10000;
  }

  /**
   * Create peer connection
   */
  createPeerConnection(peerId, isInitiator = false) {
    const trace = eventEmitter.startTrace('webrtc.createPeerConnection', { peerId, isInitiator });

    try {
      if (this.peers.has(peerId)) {
        eventEmitter.warn('Peer connection already exists', { peerId });
        return this.peers.get(peerId);
      }

      const config = {
        iceServers: this.iceServers,
        iceTransportPolicy: 'all'
      };

      const pc = new RTCPeerConnection(config);

      // Add local tracks
      if (this.localStream) {
        this.localStream.getTracks().forEach(track => {
          pc.addTrack(track, this.localStream);
        });
      }

      // Connection state monitoring
      pc.onconnectionstatechange = () => this._onConnectionStateChange(peerId, pc);
      pc.oniceconnectionstatechange = () => this._onIceConnectionStateChange(peerId, pc);
      pc.onsignalingstatechange = () => this._onSignalingStateChange(peerId, pc);

      // Remote track handler
      pc.ontrack = (event) => this._onRemoteTrack(peerId, event);

      // ICE candidate handler
      pc.onicecandidate = (event) => this._onIceCandidate(peerId, event);

      // Error handlers
      pc.onicegatheringstatechange = () => this._onIceGatheringStateChange(peerId, pc);

      // Store peer connection
      this.peers.set(peerId, pc);

      eventEmitter.info('Peer connection created', { peerId, isInitiator });
      trace.end({ peerId });

      // Create offer if initiator
      if (isInitiator) {
        this._createOffer(peerId, pc);
      }

      return pc;

    } catch (error) {
      trace.error(error, { peerId });
      eventEmitter.error('Failed to create peer connection', { peerId, error: error.message });
      throw error;
    }
  }

  /**
   * Add local stream to all peer connections
   */
  addLocalStream(stream) {
    this.localStream = stream;

    this.peers.forEach((pc, peerId) => {
      try {
        stream.getTracks().forEach(track => {
          // Check if track already added
          const sender = pc.getSenders().find(s => s.track?.kind === track.kind);
          if (sender) {
            sender.replaceTrack(track);
          } else {
            pc.addTrack(track, stream);
          }
        });
      } catch (error) {
        eventEmitter.error('Failed to add track to peer', { peerId, error: error.message });
      }
    });

    eventEmitter.debug('Local stream added to all peers', { streamId: stream.id });
  }

  /**
   * Set remote description (answer/offer)
   */
  async setRemoteDescription(peerId, description) {
    const trace = eventEmitter.startTrace('webrtc.setRemoteDescription', { peerId });

    try {
      const pc = this.peers.get(peerId);
      if (!pc) {
        throw new Error('Peer connection not found');
      }

      if (pc.signalingState === 'stable' && description.type === 'answer') {
        eventEmitter.warn('Ignoring answer in stable state', { peerId });
        return;
      }

      const rtcDesc = new RTCSessionDescription(description);
      await pc.setRemoteDescription(rtcDesc);

      eventEmitter.debug('Remote description set', { peerId, type: description.type });

      // Create answer if we received offer
      if (description.type === 'offer' && pc.signalingState === 'have-remote-offer') {
        await this._createAnswer(peerId, pc);
      }

      trace.end({ peerId });

    } catch (error) {
      trace.error(error, { peerId });
      eventEmitter.error('Failed to set remote description', { 
        peerId, 
        error: error.message,
        signalingState: this.peers.get(peerId)?.signalingState 
      });
      throw error;
    }
  }

  /**
   * Add ICE candidate
   */
  async addIceCandidate(peerId, candidate) {
    try {
      if (!candidate || !candidate.candidate) {
        return; // Null candidate marks end of candidates
      }

      const pc = this.peers.get(peerId);
      if (!pc) {
        eventEmitter.warn('Peer not found for ICE candidate', { peerId });
        return;
      }

      const iceCandidate = new RTCIceCandidate(candidate);
      await pc.addIceCandidate(iceCandidate);

      eventEmitter.debug('ICE candidate added', { peerId, candidate: candidate.candidate });

    } catch (error) {
      eventEmitter.warn('Failed to add ICE candidate', { 
        peerId, 
        error: error.message,
        candidate: candidate?.candidate 
      });
    }
  }

  /**
   * Get peer connection
   */
  getPeerConnection(peerId) {
    return this.peers.get(peerId);
  }

  /**
   * Get all peer connections
   */
  getAllPeers() {
    return Object.fromEntries(this.peers);
  }

  /**
   * Remove peer connection
   */
  removePeerConnection(peerId) {
    const pc = this.peers.get(peerId);
    if (pc) {
      try {
        pc.close();
        this.peers.delete(peerId);
        this._clearSignalingTimeout(peerId);
        eventEmitter.info('Peer connection closed', { peerId });
      } catch (error) {
        eventEmitter.error('Error closing peer connection', { peerId, error: error.message });
      }
    }
  }

  /**
   * Get connection state
   */
  getConnectionState(peerId) {
    const pc = this.peers.get(peerId);
    if (!pc) {
      return null;
    }

    return {
      peerId,
      connectionState: pc.connectionState,
      iceConnectionState: pc.iceConnectionState,
      signalingState: pc.signalingState,
      iceGatheringState: pc.iceGatheringState
    };
  }

  /**
   * Get connection statistics
   */
  async getStats(peerId) {
    try {
      const pc = this.peers.get(peerId);
      if (!pc) {
        return null;
      }

      const stats = await pc.getStats();
      const report = {
        peerId,
        inbound: {},
        outbound: {},
        candidate: {}
      };

      stats.forEach(stat => {
        if (stat.type === 'inbound-rtp' && stat.kind === 'audio') {
          report.inbound = {
            bytesReceived: stat.bytesReceived,
            packetsReceived: stat.packetsReceived,
            packetsLost: stat.packetsLost,
            jitter: stat.jitter,
            lastPacketReceivedTimestamp: stat.lastPacketReceivedTimestamp
          };
        }
        if (stat.type === 'outbound-rtp' && stat.kind === 'audio') {
          report.outbound = {
            bytesSent: stat.bytesSent,
            packetsSent: stat.packetsSent,
            qualityLimitation: stat.qualityLimitation
          };
        }
        if (stat.type === 'candidate-pair' && stat.state === 'succeeded') {
          report.candidate = {
            currentRoundTripTime: stat.currentRoundTripTime,
            availableOutgoingBitrate: stat.availableOutgoingBitrate,
            availableIncomingBitrate: stat.availableIncomingBitrate
          };
        }
      });

      return report;

    } catch (error) {
      eventEmitter.error('Failed to get stats', { peerId, error: error.message });
      return null;
    }
  }

  /**
   * Close all peer connections
   */
  closeAll() {
    const peers = Array.from(this.peers.keys());
    peers.forEach(peerId => this.removePeerConnection(peerId));
    this.localStream = null;
    eventEmitter.info('All peer connections closed');
  }

  // Private methods

  async _createOffer(peerId, pc) {
    try {
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: false
      });

      await pc.setLocalDescription(offer);

      this._setSignalingTimeout(peerId);

      eventEmitter.emit('webrtc:offer', { peerId, offer });

    } catch (error) {
      eventEmitter.error('Failed to create offer', { peerId, error: error.message });
    }
  }

  async _createAnswer(peerId, pc) {
    try {
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      this._setSignalingTimeout(peerId);

      eventEmitter.emit('webrtc:answer', { peerId, answer });

    } catch (error) {
      eventEmitter.error('Failed to create answer', { peerId, error: error.message });
    }
  }

  _onIceCandidate(peerId, event) {
    if (event.candidate) {
      eventEmitter.emit('webrtc:ice-candidate', { peerId, candidate: event.candidate });
    } else {
      eventEmitter.debug('ICE gathering complete', { peerId });
    }
  }

  _onRemoteTrack(peerId, event) {
    eventEmitter.debug('Remote track received', { peerId, kind: event.track.kind });
    eventEmitter.emit('webrtc:remote-track', { peerId, track: event.track, stream: event.streams[0] });
  }

  _onConnectionStateChange(peerId, pc) {
    eventEmitter.debug('Connection state changed', { peerId, state: pc.connectionState });

    if (pc.connectionState === 'connected' || pc.connectionState === 'completed') {
      this._clearSignalingTimeout(peerId);
    }

    if (pc.connectionState === 'failed') {
      eventEmitter.error('Peer connection failed', { peerId });
    }

    eventEmitter.emit('webrtc:connection-state-change', { peerId, state: pc.connectionState });
  }

  _onIceConnectionStateChange(peerId, pc) {
    eventEmitter.debug('ICE connection state changed', { peerId, state: pc.iceConnectionState });

    if (pc.iceConnectionState === 'failed') {
      eventEmitter.error('ICE connection failed', { peerId });
    }

    eventEmitter.emit('webrtc:ice-connection-state-change', { peerId, state: pc.iceConnectionState });
  }

  _onSignalingStateChange(peerId, pc) {
    eventEmitter.debug('Signaling state changed', { peerId, state: pc.signalingState });
  }

  _onIceGatheringStateChange(peerId, pc) {
    eventEmitter.debug('ICE gathering state changed', { peerId, state: pc.iceGatheringState });
  }

  _setSignalingTimeout(peerId) {
    this._clearSignalingTimeout(peerId);

    const timeout = setTimeout(() => {
      const pc = this.peers.get(peerId);
      if (pc && (pc.connectionState === 'new' || pc.connectionState === 'connecting')) {
        eventEmitter.error('Signaling timeout', { peerId });
        this.removePeerConnection(peerId);
      }
    }, this.signalingTimeoutMs);

    this.signalingTimeouts.set(peerId, timeout);
  }

  _clearSignalingTimeout(peerId) {
    const timeout = this.signalingTimeouts.get(peerId);
    if (timeout) {
      clearTimeout(timeout);
      this.signalingTimeouts.delete(peerId);
    }
  }
}

// Singleton instance
const webrtcService = new WebRTCService();

export default webrtcService;
