import React, { useRef, useMemo, useEffect, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Points, PointMaterial, Environment } from '@react-three/drei';
import * as THREE from 'three';
import { useWebRTC } from '../context/WebRTCContext';
import eventEmitter from '../services/EventEmitter';

const ParticleField = ({ isWindowFocused, particleCount = 1000 }) => {
  const ref = useRef();
  const { isTransmitting, audioLevel } = useWebRTC();

  const positions = useMemo(() => {
    const pos = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 15;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 15;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 15;
    }
    return pos;
  }, [particleCount]);

  useFrame((state, delta) => {
    if (!ref.current || !isWindowFocused) {
      return; // Pause animation if window not focused
    }

    // Base rotation (slower for performance)
    ref.current.rotation.x -= delta / 20;
    ref.current.rotation.y -= delta / 30;

    // Audio reactivity
    if (isTransmitting && audioLevel > 10) {
      const scaleMod = 1 + (audioLevel / 255) * 0.3;
      ref.current.scale.lerp(new THREE.Vector3(scaleMod, scaleMod, scaleMod), 0.05);
      ref.current.material.color.setHex(0x00ff88);
      eventEmitter.metric('particles.audioReactive', audioLevel);
    } else {
      ref.current.scale.lerp(new THREE.Vector3(1, 1, 1), 0.05);
      ref.current.material.color.setHex(0x00f0ff);
    }
  });

  return (
    <group rotation={[0, 0, Math.PI / 4]}>
      <Points ref={ref} positions={positions} stride={3} frustumCulled={false}>
        <PointMaterial
          transparent
          color="#00f0ff"
          size={0.05}
          sizeAttenuation={true}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </Points>
    </group>
  );
};

const SceneBackground = () => {
  const [isWindowFocused, setIsWindowFocused] = useState(true);
  const [particleCount, setParticleCount] = useState(1000);

  useEffect(() => {
    // Handle window focus/blur
    const handleFocus = () => {
      setIsWindowFocused(true);
      eventEmitter.debug('Window focused - resuming particles');
    };

    const handleBlur = () => {
      setIsWindowFocused(false);
      eventEmitter.debug('Window blurred - pausing particles');
    };

    window.addEventListener('focus', handleFocus);
    window.addEventListener('blur', handleBlur);

    // Adjust particle count based on device performance
    const detectedPerformance = detectDevicePerformance();
    if (detectedPerformance === 'low') {
      setParticleCount(500);
      eventEmitter.debug('Low-performance device detected, reducing particles');
    } else if (detectedPerformance === 'high') {
      setParticleCount(1500);
    }

    return () => {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  return (
    <div 
      id="canvas-container"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        zIndex: 0,
        backgroundColor: '#0a0a0f'
      }}
    >
      <Canvas 
        camera={{ position: [0, 0, 5], fov: 60 }}
        dpr={window.devicePixelRatio > 1 ? 1 : 0.5} // Reduce pixel ratio on high-DPI
      >
        <color attach="background" args={['#0a0a0f']} />
        <ambientLight intensity={0.3} />
        <ParticleField isWindowFocused={isWindowFocused} particleCount={particleCount} />
        <Environment preset="night" />
      </Canvas>
    </div>
  );
};

/**
 * Detect device performance capability
 */
function detectDevicePerformance() {
  // Check if device has high-performance GPU support
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl');
  
  if (!gl) return 'low';

  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
  if (!debugInfo) return 'medium';

  const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
  
  // High-performance indicators
  if (renderer?.includes('RTX') || renderer?.includes('RTX') || renderer?.includes('3080')) {
    return 'high';
  }
  
  // Low-performance indicators
  if (renderer?.includes('Intel') || renderer?.includes('Mali') || renderer?.includes('Adreno')) {
    return 'low';
  }

  // Default to medium
  return 'medium';
}

export default SceneBackground;
