/**
 * AudioService - Audio capture, processing, and transmission
 * Handles microphone access, audio processing (noise suppression, echo cancellation),
 * audio level monitoring, and track management
 */

import eventEmitter from './EventEmitter';

class AudioService {
  constructor() {
    this.localStream = null;
    this.audioContext = null;
    this.analyser = null;
    this.gainNode = null;
    this.mediaStreamSource = null;
    this.processor = null;
    this.isCapturing = false;
    this.audioLevel = 0;
    this.audioLevelCallback = null;
    this.constraintsPref = {
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
        sampleRate: 48000
      },
      video: false
    };
  }

  /**
   * Request microphone access
   */
  async requestMicrophone(constraints = null) {
    const trace = eventEmitter.startTrace('audio.requestMicrophone');

    try {
      if (this.localStream) {
        trace.end({ cached: true });
        return this.localStream;
      }

      const finalConstraints = constraints || this.constraintsPref;

      eventEmitter.info('Requesting microphone access', { constraints: finalConstraints });

      this.localStream = await navigator.mediaDevices.getUserMedia(finalConstraints);

      // Set up audio context for analysis
      await this._setupAudioContext();

      trace.end({ success: true });
      eventEmitter.emit('audio:microphone-granted', { streamId: this.localStream.id });

      return this.localStream;

    } catch (error) {
      trace.error(error, { constraints });

      const errorMessage = this._mapPermissionError(error);
      eventEmitter.error('Microphone request failed', { 
        error: error.message,
        name: error.name,
        mapped: errorMessage 
      });

      eventEmitter.emit('audio:microphone-denied', { error: errorMessage });
      throw error;
    }
  }

  /**
   * Start audio capture
   */
  async startCapture() {
    try {
      if (this.isCapturing && this.localStream) {
        eventEmitter.warn('Audio capture already started');
        return;
      }

      if (!this.localStream) {
        await this.requestMicrophone();
      }

      // Enable all audio tracks
      this.localStream.getAudioTracks().forEach(track => {
        track.enabled = true;
      });

      this.isCapturing = true;

      // Start level monitoring
      this._startLevelMonitoring();

      eventEmitter.info('Audio capture started');
      eventEmitter.emit('audio:capture-started');

    } catch (error) {
      eventEmitter.error('Failed to start audio capture', { error: error.message });
      throw error;
    }
  }

  /**
   * Stop audio capture
   */
  stopCapture() {
    if (!this.isCapturing) {
      return;
    }

    // Disable all audio tracks
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach(track => {
        track.enabled = false;
      });
    }

    this.isCapturing = false;
    this._stopLevelMonitoring();

    eventEmitter.info('Audio capture stopped');
    eventEmitter.emit('audio:capture-stopped');
  }

  /**
   * Get local audio stream
   */
  getLocalStream() {
    return this.localStream;
  }

  /**
   * Release all audio resources
   */
  async release() {
    try {
      this.stopCapture();

      if (this.localStream) {
        this.localStream.getTracks().forEach(track => {
          track.stop();
        });
        this.localStream = null;
      }

      this._cleanupAudioContext();

      eventEmitter.info('Audio resources released');
      eventEmitter.emit('audio:released');

    } catch (error) {
      eventEmitter.error('Error releasing audio resources', { error: error.message });
    }
  }

  /**
   * Get current audio level (0-255)
   */
  getAudioLevel() {
    return this.audioLevel;
  }

  /**
   * Monitor audio level with callback
   */
  onAudioLevel(callback) {
    this.audioLevelCallback = callback;
  }

  /**
   * Set audio constraints/preferences
   */
  setAudioConstraints(constraints) {
    this.constraintsPref.audio = {
      ...this.constraintsPref.audio,
      ...constraints
    };
    eventEmitter.debug('Audio constraints updated', { constraints: this.constraintsPref });
  }

  /**
   * Get audio track
   */
  getAudioTrack() {
    if (!this.localStream || this.localStream.getAudioTracks().length === 0) {
      return null;
    }
    return this.localStream.getAudioTracks()[0];
  }

  /**
   * Mute audio
   */
  mute() {
    const track = this.getAudioTrack();
    if (track) {
      track.enabled = false;
      eventEmitter.info('Audio muted');
      eventEmitter.emit('audio:muted');
    }
  }

  /**
   * Unmute audio
   */
  unmute() {
    const track = this.getAudioTrack();
    if (track) {
      track.enabled = true;
      eventEmitter.info('Audio unmuted');
      eventEmitter.emit('audio:unmuted');
    }
  }

  /**
   * Check if audio is muted
   */
  isMuted() {
    const track = this.getAudioTrack();
    return track ? !track.enabled : true;
  }

  /**
   * Set volume gain (0.0 to 2.0)
   */
  setGain(value) {
    if (!this.gainNode) {
      eventEmitter.warn('Gain node not initialized');
      return;
    }

    const clampedValue = Math.max(0, Math.min(value, 2.0));
    this.gainNode.gain.value = clampedValue;

    eventEmitter.debug('Audio gain set', { value: clampedValue });
    eventEmitter.metric('audio.gain', clampedValue);
  }

  /**
   * Get audio statistics
   */
  getStats() {
    return {
      isCapturing: this.isCapturing,
      isMuted: this.isMuted(),
      audioLevel: this.audioLevel,
      trackCount: this.localStream?.getAudioTracks().length || 0,
      sampleRate: this.audioContext?.sampleRate || 0,
      state: this.localStream?.active ? 'active' : 'inactive'
    };
  }

  // Private methods

  async _setupAudioContext() {
    if (this.audioContext) {
      return;
    }

    try {
      // Use standard or webkit AudioContext
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        throw new Error('AudioContext not supported');
      }

      this.audioContext = new AudioContextClass();

      // Resume context if needed (for autoplay policy)
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }

      // Create analyser for level monitoring
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;

      // Create gain node for volume control
      this.gainNode = this.audioContext.createGain();
      this.gainNode.gain.value = 1.0;

      // Connect stream to analyser
      this.mediaStreamSource = this.audioContext.createMediaStreamSource(this.localStream);
      this.mediaStreamSource.connect(this.gainNode);
      this.gainNode.connect(this.analyser);

      eventEmitter.debug('AudioContext initialized', { 
        sampleRate: this.audioContext.sampleRate,
        state: this.audioContext.state 
      });

    } catch (error) {
      eventEmitter.error('Failed to setup AudioContext', { error: error.message });
      throw error;
    }
  }

  _cleanupAudioContext() {
    if (this.mediaStreamSource) {
      this.mediaStreamSource.disconnect();
      this.mediaStreamSource = null;
    }

    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
    }

    if (this.gainNode) {
      this.gainNode.disconnect();
      this.gainNode = null;
    }

    if (this.audioContext && this.audioContext.state !== 'closed') {
      this.audioContext.close();
      this.audioContext = null;
    }
  }

  _startLevelMonitoring() {
    if (!this.analyser) {
      return;
    }

    const bufferLength = this.analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const updateLevel = () => {
      if (!this.analyser || !this.isCapturing) {
        return;
      }

      this.analyser.getByteFrequencyData(dataArray);

      // Calculate average frequency level
      const sum = dataArray.reduce((a, b) => a + b, 0);
      this.audioLevel = Math.round(sum / bufferLength);

      // Call callback if set
      if (this.audioLevelCallback) {
        this.audioLevelCallback(this.audioLevel);
      }

      // Emit metric periodically
      if (Math.random() < 0.1) { // 10% of frames
        eventEmitter.metric('audio.level', this.audioLevel);
      }

      requestAnimationFrame(updateLevel);
    };

    updateLevel();
  }

  _stopLevelMonitoring() {
    // Stop is handled by the recursive requestAnimationFrame check
    this.audioLevel = 0;
  }

  _mapPermissionError(error) {
    if (error.name === 'NotAllowedError') {
      return 'Microphone permission denied by user';
    } else if (error.name === 'NotFoundError') {
      return 'No microphone found';
    } else if (error.name === 'NotReadableError') {
      return 'Microphone is already in use';
    } else if (error.name === 'SecurityError') {
      return 'Microphone access blocked by security policy (HTTPS required)';
    } else if (error.name === 'TypeError') {
      return 'Invalid audio constraints';
    }
    return error.message;
  }
}

// Singleton instance
const audioService = new AudioService();

export default audioService;
