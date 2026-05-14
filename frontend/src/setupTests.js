import '@testing-library/jest-dom';

// Mock WebRTC globally since it's not present in JSDOM
global.RTCPeerConnection = vi.fn().mockImplementation(() => ({
  createOffer: vi.fn().mockResolvedValue({}),
  createAnswer: vi.fn().mockResolvedValue({}),
  setLocalDescription: vi.fn().mockResolvedValue(),
  setRemoteDescription: vi.fn().mockResolvedValue(),
  addIceCandidate: vi.fn().mockResolvedValue(),
  close: vi.fn(),
}));

global.navigator.mediaDevices = {
  getUserMedia: vi.fn().mockResolvedValue({
    getTracks: vi.fn().mockReturnValue([{
      enabled: true,
      stop: vi.fn(),
    }]),
    getAudioTracks: vi.fn().mockReturnValue([{
      enabled: true,
      stop: vi.fn(),
    }]),
  }),
};

// Mock AudioContext
global.window.AudioContext = vi.fn().mockImplementation(() => ({
  createAnalyser: vi.fn().mockReturnValue({
    frequencyBinCount: 128,
    getByteFrequencyData: vi.fn(),
  }),
  createMediaStreamSource: vi.fn().mockReturnValue({
    connect: vi.fn(),
  }),
}));
