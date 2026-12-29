import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Sparkles,
  Trash2,
  RefreshCw,
  AlertTriangle,
  Wand2,
  Image as ImageIcon,
  Check,
  RotateCcw,
  UserCheck,
} from 'lucide-react';
import { ArtworkPlacement, SideArtwork } from '../../types';
import {
  BgRemovalMode,
  fileToNormalizedDataUrl,
  manualRemoveBorderBackground,
  preloadBackgroundRemovalEngine,
  removeImageBackground,
} from '../../lib/bgRemoval';

interface ArtworkUploaderPanelProps {
  side: 'front' | 'back';
  title: string;
  artwork: SideArtwork | null;
  onChange: (next: SideArtwork | null) => void;
  onFocusSide: () => void;
}

const DEFAULT_PLACEMENT: ArtworkPlacement = {
  x: 0,
  y: 0,
  scale: 0.9,
  rotation: 0,
};

export function ArtworkUploaderPanel({
  side,
  title,
  artwork,
  onChange,
  onFocusSide,
}: ArtworkUploaderPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragPadRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [progressInfo, setProgressInfo] = useState<{ stage: string; progress: number }>({
    stage: '',
    progress: 0,
  });
  const [manualTolerance, setManualTolerance] = useState(34);
  const [punchHoles, setPunchHoles] = useState(true);
  const [previewOnDark, setPreviewOnDark] = useState(false);
  const [cutoutEngineLabel, setCutoutEngineLabel] = useState<string>('');
  const [showComparePreview, setShowComparePreview] = useState(false);

  useEffect(() => {
    preloadBackgroundRemovalEngine();
  }, []);

  const engineDisplayName = (engine?: string) => {
    if (engine === 'studio-matte') return 'Auto Graphic & Text Matte';
    if (engine === 'ai-api') return 'Cloud AI Subject Cutout';
    if (engine === 'ai-local') return 'AI Subject Segmentation';
    return 'Custom Cutout';
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      alert('Please upload a JPG, JPEG, PNG, or WEBP image.');
      return;
    }

    onFocusSide();
    const originalDataUrl = await fileToNormalizedDataUrl(file, 1400);

    const initialArtwork: SideArtwork = {
      originalDataUrl,
      originalFileName: file.name,
      processedDataUrl: null,
      useBgRemoved: false,
      bgRemovalStatus: 'processing',
      placement: artwork?.placement ?? { ...DEFAULT_PLACEMENT },
    };
    onChange(initialArtwork);
    setShowComparePreview(true);

    const res = await removeImageBackground(
      originalDataUrl,
      (info) => {
        setProgressInfo(info);
      },
      'auto'
    );

    if (res.ok && res.transparentDataUrl) {
      setCutoutEngineLabel(engineDisplayName(res.engineUsed));
      onChange({
        ...initialArtwork,
        processedDataUrl: res.transparentDataUrl,
        useBgRemoved: true,
        bgRemovalStatus: 'succeeded',
      });
    } else {
      onChange({
        ...initialArtwork,
        processedDataUrl: null,
        useBgRemoved: false,
        bgRemovalStatus: 'failed',
        bgRemovalError: res.error || 'Automatic background removal failed.',
      });
    }
  };

  const rerunAutoBgRemoval = async (mode: BgRemovalMode = 'auto') => {
    if (!artwork) return;
    onFocusSide();
    onChange({
      ...artwork,
      bgRemovalStatus: 'processing',
      bgRemovalError: undefined,
    });

    const res = await removeImageBackground(
      artwork.originalDataUrl,
      (info) => {
        setProgressInfo(info);
      },
      mode
    );

    if (res.ok && res.transparentDataUrl) {
      setCutoutEngineLabel(engineDisplayName(res.engineUsed));
      onChange({
        ...artwork,
        processedDataUrl: res.transparentDataUrl,
        useBgRemoved: true,
        bgRemovalStatus: 'succeeded',
        bgRemovalError: undefined,
      });
    } else {
      onChange({
        ...artwork,
        bgRemovalStatus: 'failed',
        useBgRemoved: false,
        bgRemovalError: res.error || 'Automatic background removal failed.',
      });
    }
  };

  const runManualFallback = async (
    samplePoint?: { nx: number; ny: number },
    overrideTolerance?: number,
    overrideHoles?: boolean
  ) => {
    if (!artwork) return;
    try {
      const cutout = await manualRemoveBorderBackground(artwork.originalDataUrl, {
        tolerance: overrideTolerance ?? manualTolerance,
        punchHoles: overrideHoles ?? punchHoles,
        defringe: true,
        samplePoint,
      });
      setCutoutEngineLabel('Precision Matte & Hole Punch');
      onChange({
        ...artwork,
        processedDataUrl: cutout,
        useBgRemoved: true,
        bgRemovalStatus: 'succeeded',
        bgRemovalError: undefined,
      });
    } catch {
      // keep state unchanged
    }
  };

  const updatePlacement = (patch: Partial<ArtworkPlacement>) => {
    if (!artwork) return;
    onFocusSide();
    onChange({
      ...artwork,
      placement: { ...artwork.placement, ...patch },
    });
  };

  return (
    <div className="rounded-[24px] border border-[#E4D9C8] bg-white p-6 space-y-4 shadow-xs">
      <div className="flex items-center justify-between">
        <div>
          <span
            className={`inline-block px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-[0.16em] ${
              side === 'front' ? 'bg-[#F2E8D8] text-[#7A5C34]' : 'bg-[#EFE5D5] text-[#141414]'
            }`}
          >
            {side === 'front' ? 'Step 2 · Front Garment Canvas' : 'Step 3 · Back Garment Canvas'}
          </span>
          <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#141414] mt-1.5">
            {title}
          </h3>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={handleFileSelect}
          className="hidden"
          data-testid={`upload-input-${side}`}
        />

        {artwork && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-[0.12em] border border-[#E2D9C8] hover:border-[#141414] cursor-pointer"
            >
              Change Image
            </button>
            <button
              type="button"
              onClick={() => onChange(null)}
              aria-label={`Remove ${side} image`}
              className="p-1.5 rounded-full text-[#6B7280] hover:text-red-600 border border-[#E2D9C8] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Upload Dropzone when empty */}
      {!artwork && (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full rounded-2xl border-2 border-dashed border-[#C2A67D] hover:border-[#A68555] bg-[#F3ECE1] hover:bg-[#EFE5D5]/55 transition-colors p-7 flex flex-col items-center justify-center text-center gap-2.5 cursor-pointer"
        >
          <span className="w-11 h-11 rounded-2xl bg-white text-[#8C6B3F] flex items-center justify-center shadow-xs">
            <Upload className="w-5 h-5" />
          </span>
          <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#141414]">
            {title}
          </span>
          <span className="text-[11px] text-[#5C564E]">
            JPG, JPEG, PNG, WEBP · Auto Background Removal Enabled
          </span>
        </button>
      )}

      {/* Active Artwork Controls & AI Background Removal Status */}
      {artwork && (
        <div className="space-y-4">
          {/* Processing Indicator */}
          {artwork.bgRemovalStatus === 'processing' && (
            <div className="rounded-2xl bg-[#141414] text-white p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[#D4B990] animate-pulse" />
                  {progressInfo.stage || 'Removing background...'}
                </span>
                <span>{progressInfo.progress}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#C8AE86] to-[#8E6E44] transition-all duration-300"
                  style={{ width: `${progressInfo.progress}%` }}
                />
              </div>
            </div>
          )}

          {/* Explicit Error Banner if Automatic Background Removal Failed (never fake success!) */}
          {artwork.bgRemovalStatus === 'failed' && (
            <div className="border border-amber-300 bg-amber-50 p-3.5 space-y-2.5 text-xs text-amber-950">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <div>
                  <p className="font-semibold">Automatic Background Removal Unavailable</p>
                  <p className="text-[11px] text-amber-800 mt-0.5">{artwork.bgRemovalError}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => rerunAutoBgRemoval('auto')}
                  className="px-2.5 py-1.5 bg-white border border-amber-400 text-[10px] uppercase tracking-[0.14em] font-medium cursor-pointer"
                >
                  Retry Auto Cut
                </button>
                <button
                  type="button"
                  onClick={() => runManualFallback()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#0A0A0A] text-white text-[10px] uppercase tracking-[0.14em] cursor-pointer"
                >
                  <Wand2 className="w-3 h-3" /> Manual Cutout Fallback
                </button>
              </div>
            </div>
          )}

          {/* Background Removal Mode Toggle & Preview Before Applying */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F3ECE1] p-2.5 border border-[#E4D9C8]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!artwork.processedDataUrl}
                onClick={() => onChange({ ...artwork, useBgRemoved: true })}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-[0.12em] border transition-colors cursor-pointer disabled:opacity-40 ${
                  artwork.useBgRemoved && artwork.processedDataUrl
                    ? 'bg-[#9E7E52] text-white border-[#A68555]'
                    : 'bg-white text-[#141414] border-[#E2D9C8]'
                }`}
              >
                {artwork.useBgRemoved && artwork.processedDataUrl && <Check className="w-3 h-3" />}
                Remove Background
              </button>

              <button
                type="button"
                onClick={() => onChange({ ...artwork, useBgRemoved: false })}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-[0.12em] border transition-colors cursor-pointer ${
                  !artwork.useBgRemoved
                    ? 'bg-[#141414] text-white border-[#141414]'
                    : 'bg-white text-[#141414] border-[#E2D9C8]'
                }`}
              >
                <ImageIcon className="w-3 h-3" /> Original Image
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowComparePreview((v) => !v)}
              className="text-[10px] font-bold uppercase tracking-[0.12em] underline text-[#8C6B3F] hover:text-[#8C6B3F] cursor-pointer pr-1"
            >
              {showComparePreview ? 'Hide Preview' : 'Preview Cutout'}
            </button>
          </div>

          {/* Side-by-side Original vs Transparent PNG Preview */}
          {showComparePreview && (
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl border border-[#E4D9C8] bg-[#FBF8F3]">
              <div className="space-y-1">
                <p className="text-[10px] uppercase tracking-[0.12em] font-semibold text-[#6B7280]">
                  Original (Click to sample BG)
                </p>
                <div
                  className="aspect-square rounded-xl border border-[#E4D9C8] bg-white overflow-hidden cursor-crosshair"
                  title="Click any background pixel for manual color-key removal"
                  onClick={(ev) => {
                    const rect = ev.currentTarget.getBoundingClientRect();
                    const nx = (ev.clientX - rect.left) / rect.width;
                    const ny = (ev.clientY - rect.top) / rect.height;
                    runManualFallback({ nx, ny });
                  }}
                >
                  <img
                    src={artwork.originalDataUrl}
                    alt="Original upload"
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] uppercase tracking-[0.12em] font-semibold text-[#6B7280]">
                    Transparent PNG
                  </p>
                  <button
                    type="button"
                    onClick={() => setPreviewOnDark((v) => !v)}
                    className="text-[9px] font-bold uppercase tracking-[0.1em] text-[#8C6B3F] underline cursor-pointer"
                  >
                    {previewOnDark ? 'Grid BG' : 'Dark Cotton BG'}
                  </button>
                </div>
                <div
                  className={`aspect-square rounded-xl border border-[#E4D9C8] overflow-hidden flex items-center justify-center p-1.5 ${
                    previewOnDark ? 'bg-[#141414]' : 'checkerboard-bg'
                  }`}
                >
                  {artwork.processedDataUrl ? (
                    <img
                      src={artwork.processedDataUrl}
                      alt="Transparent subject"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-[11px] text-[#6B7280] px-3 text-center">
                      {artwork.bgRemovalStatus === 'processing'
                        ? 'Isolating subject...'
                        : 'No cutout yet — click Manual Key or sample BG'}
                    </span>
                  )}
                </div>
              </div>

              {/* Cutout Controls: Tolerance Slider + Enclosed Holes + AI Subject Mode */}
              <div className="col-span-2 space-y-2.5 pt-1">
                <div className="flex items-center justify-between gap-3">
                  <label className="text-[10px] uppercase tracking-[0.12em] font-semibold text-[#5C564E] shrink-0">
                    Tolerance ({manualTolerance})
                  </label>
                  <input
                    type="range"
                    min={10}
                    max={85}
                    value={manualTolerance}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setManualTolerance(val);
                      if (artwork.useBgRemoved) {
                        runManualFallback(undefined, val, punchHoles);
                      }
                    }}
                    className="flex-1 accent-[#9E7E52]"
                  />
                  <button
                    type="button"
                    onClick={() => runManualFallback()}
                    className="px-3 py-1.5 rounded-full bg-white border border-[#E2D9C8] text-[10px] font-bold uppercase tracking-[0.12em] hover:border-[#A68555] cursor-pointer"
                  >
                    Manual Key
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                  <label className="inline-flex items-center gap-1.5 font-semibold text-[#5C564E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={punchHoles}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setPunchHoles(checked);
                        runManualFallback(undefined, manualTolerance, checked);
                      }}
                    />
                    Clear Inner Text Holes (O, A, R)
                  </label>

                  <div className="flex items-center gap-1.5">
                    {cutoutEngineLabel && (
                      <span className="px-2 py-0.5 rounded-full bg-[#EFE5D5] text-[#7A5C34] font-bold">
                        {cutoutEngineLabel}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => rerunAutoBgRemoval('ai')}
                      title="Use neural AI segmentation (best for photos with complex scenes)"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#E2D9C8] font-bold uppercase tracking-[0.1em] hover:border-[#141414] cursor-pointer"
                    >
                      <UserCheck className="w-3 h-3" /> AI Subject
                    </button>
                    <button
                      type="button"
                      onClick={() => rerunAutoBgRemoval('auto')}
                      title="Re-run smart hybrid cutout"
                      className="p-1.5 rounded-full bg-white border border-[#E2D9C8] hover:border-[#141414] cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Live Placement Controls: Position X/Y, Scale, Rotation */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">
                Drag, Resize & Rotate ({side})
              </span>
              <button
                type="button"
                onClick={() => updatePlacement({ ...DEFAULT_PLACEMENT })}
                className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.14em] text-neutral-500 hover:text-black cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Center
              </button>
            </div>

            {/* Interactive 2D Drag-to-Reposition Pad */}
            <div
              ref={dragPadRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setDragging(true);
                const rect = e.currentTarget.getBoundingClientRect();
                const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 0.9;
                const ny = ((e.clientY - rect.top) / rect.height - 0.42) * 0.9;
                updatePlacement({
                  x: Math.max(-0.45, Math.min(0.45, Number(nx.toFixed(2)))),
                  y: Math.max(-0.35, Math.min(0.55, Number(ny.toFixed(2)))),
                });
              }}
              onPointerMove={(e) => {
                if (!dragging) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 0.9;
                const ny = ((e.clientY - rect.top) / rect.height - 0.42) * 0.9;
                updatePlacement({
                  x: Math.max(-0.45, Math.min(0.45, Number(nx.toFixed(2)))),
                  y: Math.max(-0.35, Math.min(0.55, Number(ny.toFixed(2)))),
                });
              }}
              onPointerUp={() => setDragging(false)}
              onPointerCancel={() => setDragging(false)}
              className="relative h-28 rounded-2xl border border-dashed border-[#DFD6C7] bg-[#F3ECE1] flex items-center justify-center overflow-hidden touch-none cursor-grab active:cursor-grabbing select-none"
            >
              <span className="pointer-events-none text-[10px] uppercase tracking-[0.14em] text-[#8C6D46]">
                Drag Artwork Position Inside Garment Zone
              </span>
              <div
                className="pointer-events-none absolute w-11 h-11 rounded-xl checkerboard-bg border border-[#A68555] shadow-sm p-1 flex items-center justify-center"
                style={{
                  left: `${50 + (artwork.placement.x / 0.9) * 100}%`,
                  top: `${42 + (artwork.placement.y / 0.9) * 100}%`,
                  transform: `translate(-50%, -50%) rotate(${artwork.placement.rotation}deg)`,
                }}
              >
                <img
                  src={
                    artwork.useBgRemoved && artwork.processedDataUrl
                      ? artwork.processedDataUrl
                      : artwork.originalDataUrl
                  }
                  alt="Drag handle"
                  className="w-full h-full object-contain"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-600">
                  <span>Horizontal (X)</span>
                  <span>{Math.round(artwork.placement.x * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={-0.45}
                  max={0.45}
                  step={0.01}
                  value={artwork.placement.x}
                  onChange={(e) => updatePlacement({ x: Number(e.target.value) })}
                  className="w-full accent-[#9E7E52]"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-600">
                  <span>Vertical (Y)</span>
                  <span>{Math.round(artwork.placement.y * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={-0.35}
                  max={0.55}
                  step={0.01}
                  value={artwork.placement.y}
                  onChange={(e) => updatePlacement({ y: Number(e.target.value) })}
                  className="w-full accent-[#9E7E52]"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-600">
                  <span>Size / Scale</span>
                  <span>{artwork.placement.scale.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={1.55}
                  step={0.02}
                  value={artwork.placement.scale}
                  onChange={(e) => updatePlacement({ scale: Number(e.target.value) })}
                  className="w-full accent-[#9E7E52]"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px] text-neutral-600">
                  <span>Rotation</span>
                  <span>{artwork.placement.rotation}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={artwork.placement.rotation}
                  onChange={(e) => updatePlacement({ rotation: Number(e.target.value) })}
                  className="w-full accent-[#9E7E52]"
                />
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
