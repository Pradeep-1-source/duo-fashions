import React, { Component, ReactNode, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { RotateCcw, ZoomIn, ZoomOut, RefreshCw, Eye } from 'lucide-react';
import { GarmentFit, SideArtwork } from '../../types';
import { isWebGLAvailable } from '../../lib/three/modelAssets';
import { TShirtModel } from './TShirtModel';

export type CameraPreset = 'front' | 'back' | 'left' | 'right' | 'threeQuarter';

const CAMERA_PRESET_POSITIONS: Record<CameraPreset, [number, number, number]> = {
  front: [0, 0.05, 2.02],
  back: [0, 0.05, -2.02],
  left: [-1.85, 0.1, 0.65],
  right: [1.85, 0.1, 0.65],
  threeQuarter: [0.95, 0.14, 1.82],
};

interface CameraRigProps {
  preset: CameraPreset;
  presetNonce: number;
  zoomDeltaNonce: { dir: number; nonce: number };
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}

function CameraRig({ preset, presetNonce, zoomDeltaNonce, controlsRef }: CameraRigProps) {
  const { camera } = useThree();
  const desiredPos = useRef<THREE.Vector3 | null>(null);

  useEffect(() => {
    const [x, y, z] = CAMERA_PRESET_POSITIONS[preset];
    desiredPos.current = new THREE.Vector3(x, y, z);
  }, [preset, presetNonce]);

  useEffect(() => {
    if (zoomDeltaNonce.nonce === 0) return;
    desiredPos.current = null;
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const step = zoomDeltaNonce.dir > 0 ? 0.24 : -0.24;
    const nextPos = camera.position.clone().addScaledVector(dir, step);
    const dist = nextPos.length();
    if (dist >= 0.95 && dist <= 2.9) {
      camera.position.copy(nextPos);
    }
  }, [zoomDeltaNonce, camera]);

  useFrame((_, delta) => {
    if (!desiredPos.current) return;
    camera.position.lerp(desiredPos.current, Math.min(1, delta * 6.5));
    if (controlsRef.current) {
      controlsRef.current.target.lerp(new THREE.Vector3(0, 0.04, 0), Math.min(1, delta * 6.5));
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(desiredPos.current) < 0.015) {
      camera.position.copy(desiredPos.current);
      desiredPos.current = null;
    }
  });

  // Cancel preset tween immediately when user grabs the model
  useEffect(() => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    const onStart = () => {
      desiredPos.current = null;
    };
    ctrl.addEventListener('start', onStart);
    return () => {
      ctrl.removeEventListener('start', onStart);
    };
  }, [controlsRef]);

  return null;
}

class WebGLErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function GarmentFallbackPreview({
  colorHex,
  frontArtwork,
  backArtwork,
  activeView,
}: {
  colorHex: string;
  frontArtwork: SideArtwork | null;
  backArtwork: SideArtwork | null;
  activeView: 'front' | 'back';
}) {
  const artwork = activeView === 'front' ? frontArtwork : backArtwork;
  const imgSrc = artwork
    ? artwork.useBgRemoved && artwork.processedDataUrl
      ? artwork.processedDataUrl
      : artwork.originalDataUrl
    : null;

  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-[#F4EFE6] p-6 text-center">
      <div className="relative w-64 h-72 flex items-center justify-center">
        <svg viewBox="0 0 320 380" className="w-full h-full drop-shadow-xl">
          <path
            d={
              activeView === 'front'
                ? 'M123,48 Q160,76 197,48 L250,66 L298,132 L263,162 L238,130 L238,336 L82,336 L82,130 L57,162 L22,132 L70,66 Z'
                : 'M123,48 Q160,56 197,48 L250,66 L298,132 L263,162 L238,130 L238,336 L82,336 L82,130 L57,162 L22,132 L70,66 Z'
            }
            fill={colorHex}
            stroke="rgba(140,115,80,0.3)"
            strokeWidth="2"
          />
        </svg>
        {imgSrc && (
          <img
            src={imgSrc}
            alt="Custom artwork fallback"
            className="absolute w-24 h-24 object-contain pointer-events-none"
            style={{
              transform: `translate(${(artwork?.placement.x ?? 0) * 55}px, ${
                (artwork?.placement.y ?? 0) * 65 - 10
              }px) scale(${artwork?.placement.scale ?? 1}) rotate(${artwork?.placement.rotation ?? 0}deg)`,
            }}
          />
        )}
      </div>
      <p className="mt-3 text-xs tracking-wider uppercase text-[#6E675F]">
        2D Studio Fallback ({activeView.toUpperCase()}) — WebGL unavailable on this browser
      </p>
    </div>
  );
}

export interface TShirtCanvasProps {
  fit: GarmentFit;
  colorHex: string;
  frontArtwork?: SideArtwork | null;
  backArtwork?: SideArtwork | null;
  activeView?: CameraPreset;
  onViewChange?: (view: CameraPreset) => void;
  className?: string;
  compactControls?: boolean;
  showAutoRotateToggle?: boolean;
  initialAutoRotate?: boolean;
}

export function TShirtCanvas({
  fit,
  colorHex,
  frontArtwork = null,
  backArtwork = null,
  activeView,
  onViewChange,
  className = 'h-[480px] sm:h-[580px] lg:h-[640px]',
  compactControls = false,
  showAutoRotateToggle = true,
  initialAutoRotate = false,
}: TShirtCanvasProps) {
  const [internalPreset, setInternalPreset] = useState<CameraPreset>(activeView ?? 'threeQuarter');
  const [presetNonce, setPresetNonce] = useState(0);
  const [zoomState, setZoomState] = useState({ dir: 0, nonce: 0 });
  const [autoRotate, setAutoRotate] = useState(initialAutoRotate);
  const [fallbackSide, setFallbackSide] = useState<'front' | 'back'>('front');
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const webglSupported = useMemo(() => isWebGLAvailable(), []);

  useEffect(() => {
    if (activeView) {
      setInternalPreset(activeView);
      setPresetNonce((n) => n + 1);
      if (activeView === 'back') setFallbackSide('back');
      if (activeView === 'front') setFallbackSide('front');
    }
  }, [activeView]);

  const selectPreset = (preset: CameraPreset) => {
    setAutoRotate(false);
    setInternalPreset(preset);
    setPresetNonce((n) => n + 1);
    onViewChange?.(preset);
    if (preset === 'back') setFallbackSide('back');
    if (preset === 'front') setFallbackSide('front');
  };

  const fallbackEl = (
    <GarmentFallbackPreview
      colorHex={colorHex}
      frontArtwork={frontArtwork}
      backArtwork={backArtwork}
      activeView={fallbackSide}
    />
  );

  return (
    <div
      className={`relative w-full overflow-hidden rounded-[24px] bg-[#F3ECE1] border border-[#E4D9C8] shadow-[0_14px_40px_-14px_rgba(17,24,39,0.12)] select-none ${className}`}
      data-testid="tshirt-3d-viewer"
    >
      {/* Vibrant Studio Glow Backdrop */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 20%, rgba(194,166,125,0.12), transparent 45%), radial-gradient(circle at 80% 22%, rgba(20,20,20,0.10), transparent 45%), radial-gradient(circle at 50% 80%, rgba(166,133,85,0.14), transparent 55%), radial-gradient(circle at 50% 42%, #FBF8F3 0%, #F4EFE6 100%)',
        }}
      />

      {/* Top Left Studio Telemetry Badge */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 flex items-center gap-2 max-w-[48%] sm:max-w-none">
        <span className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full bg-white/90 backdrop-blur-md border border-[#E4D9C8] px-3 sm:px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] sm:tracking-[0.16em] text-[#141414] shadow-xs">
          <span className="h-2 w-2 rounded-full bg-[#9E7E52] animate-pulse shrink-0" />
          <span className="hidden sm:inline">3D GARMENT STUDIO ·</span>{' '}
          {fit === 'regular'
            ? 'REGULAR 200G'
            : fit === 'acid_wash'
              ? 'ACID WASH 260G'
              : 'OVERSIZED 250G'}
        </span>
      </div>

      {/* Top Right Quick Zoom & Auto-Rotate Controls */}
      <div className="absolute top-4 right-4 z-10 flex items-center gap-1.5">
        {showAutoRotateToggle && (
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            title="Toggle 360° Auto-Rotate"
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-[0.14em] border transition-colors cursor-pointer shadow-xs ${
              autoRotate
                ? 'bg-[#9E7E52] text-white border-[#A68555]'
                : 'bg-white/92 text-[#141414] border-[#E2D9C8] hover:border-[#141414]'
            }`}
          >
            <RefreshCw className={`w-3 h-3 ${autoRotate ? 'animate-spin' : ''}`} />
            {!compactControls && <span>360°</span>}
          </button>
        )}
        <button
          type="button"
          onClick={() => setZoomState((s) => ({ dir: 1, nonce: s.nonce + 1 }))}
          aria-label="Zoom in"
          className="p-2 rounded-full bg-white/92 border border-[#E2D9C8] text-[#141414] hover:border-[#141414] transition-colors cursor-pointer shadow-xs"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoomState((s) => ({ dir: -1, nonce: s.nonce + 1 }))}
          aria-label="Zoom out"
          className="p-2 rounded-full bg-white/92 border border-[#E2D9C8] text-[#141414] hover:border-[#141414] transition-colors cursor-pointer shadow-xs"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => selectPreset('threeQuarter')}
          aria-label="Reset 3D view"
          className="p-2 rounded-full bg-white/92 border border-[#E2D9C8] text-[#141414] hover:border-[#141414] transition-colors cursor-pointer shadow-xs"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Main 3D WebGL Canvas */}
      {webglSupported ? (
        <WebGLErrorBoundary fallback={fallbackEl}>
          <Canvas
            shadows
            dpr={[1, 2]}
            camera={{ position: [0.95, 0.14, 1.82], fov: 36, near: 0.1, far: 25 }}
            gl={{
              antialias: true,
              preserveDrawingBuffer: true,
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.04,
            }}
          >
            <Suspense fallback={null}>
              {/* Studio 3-Point Architectural Lighting */}
              <ambientLight intensity={0.72} />
              <hemisphereLight args={['#ffffff', '#d0d0cc', 0.55]} />
              <directionalLight
                position={[2.4, 3.2, 2.8]}
                intensity={1.55}
                castShadow
                shadow-mapSize-width={1024}
                shadow-mapSize-height={1024}
                shadow-bias={-0.0005}
              />
              <directionalLight position={[-2.6, 1.8, -2.4]} intensity={0.95} color="#f3f5f8" />
              <directionalLight position={[0, -1.6, 2.2]} intensity={0.35} />

              <TShirtModel
                fit={fit}
                colorHex={colorHex}
                frontArtwork={frontArtwork}
                backArtwork={backArtwork}
                autoRotate={autoRotate}
              />

              <ContactShadows
                position={[0, -0.58, 0]}
                opacity={0.32}
                scale={3.6}
                blur={2.4}
                far={1.6}
              />

              <OrbitControls
                ref={controlsRef}
                makeDefault
                enablePan={false}
                enableDamping
                dampingFactor={0.07}
                minDistance={0.95}
                maxDistance={2.85}
                minPolarAngle={Math.PI * 0.16}
                maxPolarAngle={Math.PI * 0.84}
                rotateSpeed={0.75}
                zoomSpeed={0.8}
              />

              <CameraRig
                preset={internalPreset}
                presetNonce={presetNonce}
                zoomDeltaNonce={zoomState}
                controlsRef={controlsRef}
              />
            </Suspense>
          </Canvas>
        </WebGLErrorBoundary>
      ) : (
        fallbackEl
      )}

      {/* Bottom Camera View Switcher Bar */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 rounded-full bg-white/92 backdrop-blur-md border border-[#E2D9C8] p-1.5 shadow-md">
        {(
          [
            { id: 'front', label: 'Front' },
            { id: 'back', label: 'Back' },
            { id: 'threeQuarter', label: '3/4' },
            { id: 'left', label: 'Left' },
            { id: 'right', label: 'Right' },
          ] as { id: CameraPreset; label: string }[]
        ).map((tab) => {
          const isActive = internalPreset === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectPreset(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#141414] text-white'
                  : 'text-[#5C564E] hover:text-[#8C6B3F]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Drag Hint */}
      <div className="pointer-events-none hidden sm:flex items-center gap-1.5 absolute bottom-4 left-5 z-10 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6B7280]">
        <Eye className="w-3 h-3 text-[#8C6B3F]" />
        <span>Drag to Rotate · Scroll to Zoom</span>
      </div>
    </div>
  );
}
