export interface BgRemovalProgress {
  stage: string;
  progress: number; // 0 to 100
}

export type BgRemovalMode = 'auto' | 'ai' | 'studio';

export type BgRemovalEngine = 'studio-matte' | 'ai-api' | 'ai-local' | 'manual-key';

export interface BgRemovalResult {
  ok: boolean;
  transparentDataUrl?: string;
  engineUsed?: BgRemovalEngine;
  backdropDetected?: 'uniform' | 'complex';
  error?: string;
}

export interface ManualCutoutOptions {
  tolerance?: number;
  punchHoles?: boolean;
  defringe?: boolean;
  samplePoint?: { nx: number; ny: number };
}

let preloaded = false;

/**
 * Quietly pre-warms the AI segmentation ONNX model in the background when
 * the user opens /customize so real photographs segment much faster.
 */
export function preloadBackgroundRemovalEngine(): void {
  if (preloaded || typeof window === 'undefined') return;
  preloaded = true;
  import('@imgly/background-removal')
    .then(({ preload }) => preload({ model: 'isnet_fp16' }))
    .catch(() => {
      // ignore offline/prefetch failure; fallback handles it cleanly
    });
}

/**
 * Downscales large images before segmentation or texture upload
 * to keep mobile memory usage crisp while preserving print detail.
 */
export async function fileToNormalizedDataUrl(
  file: File,
  maxDimension = 1400
): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read uploaded file.'));
    reader.readAsDataURL(file);
  });

  const img = await loadImage(rawUrl);
  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  if (scale === 1 && file.type === 'image/png') {
    return rawUrl;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image.'));
    img.src = src;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to convert PNG blob.'));
    reader.readAsDataURL(blob);
  });
}

function rgbDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt((dr * dr + dg * dg + db * db) / 3);
}

interface BackdropAnalysis {
  refR: number;
  refG: number;
  refB: number;
  uniformRatio: number;
  isUniformStudio: boolean;
  alreadyTransparent: boolean;
}

/**
 * Inspects a perimeter ring + alpha channel to decide if the image already has
 * transparency or sits on a clean solid/studio background (e.g., white poster).
 */
function analyzeBackdrop(
  data: Uint8ClampedArray,
  width: number,
  height: number
): BackdropAnalysis {
  const buckets = new Map<
    string,
    { count: number; sumR: number; sumG: number; sumB: number }
  >();
  const samples: Array<[number, number, number]> = [];
  let transparentCount = 0;

  const stepX = Math.max(1, Math.floor(width / 120));
  const stepY = Math.max(1, Math.floor(height / 120));
  const ring = Math.min(3, Math.floor(Math.min(width, height) / 10));

  const pushSample = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    const a = data[idx + 3];
    if (a < 220) {
      transparentCount++;
      return;
    }
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    samples.push([r, g, b]);
    const key = `${r >> 3},${g >> 3},${b >> 3}`;
    const entry = buckets.get(key);
    if (entry) {
      entry.count++;
      entry.sumR += r;
      entry.sumG += g;
      entry.sumB += b;
    } else {
      buckets.set(key, { count: 1, sumR: r, sumG: g, sumB: b });
    }
  };

  for (let x = 0; x < width; x += stepX) {
    pushSample(x, ring);
    pushSample(x, Math.max(0, height - 1 - ring));
  }
  for (let y = 0; y < height; y += stepY) {
    pushSample(ring, y);
    pushSample(Math.max(0, width - 1 - ring), y);
  }

  const totalEdgeSamples = samples.length + transparentCount;
  if (totalEdgeSamples > 0 && transparentCount / totalEdgeSamples >= 0.45) {
    return {
      refR: 255,
      refG: 255,
      refB: 255,
      uniformRatio: 1,
      isUniformStudio: false,
      alreadyTransparent: true,
    };
  }

  let best = { count: 0, sumR: 255, sumG: 255, sumB: 255 };
  for (const b of buckets.values()) {
    if (b.count > best.count) best = b;
  }

  const refR = best.count > 0 ? Math.round(best.sumR / best.count) : 255;
  const refG = best.count > 0 ? Math.round(best.sumG / best.count) : 255;
  const refB = best.count > 0 ? Math.round(best.sumB / best.count) : 255;

  let matching = 0;
  for (const [r, g, b] of samples) {
    if (rgbDist(r, g, b, refR, refG, refB) <= 32) {
      matching++;
    }
  }

  const uniformRatio = samples.length > 0 ? matching / samples.length : 0;
  return {
    refR,
    refG,
    refB,
    uniformRatio,
    isUniformStudio: uniformRatio >= 0.62,
    alreadyTransparent: false,
  };
}

/**
 * Precision Pixel + Interior-Hole + Color-Decontamination Matte Extractor.
 * Ideal for posters, typography (punching out 'O', 'A', 'R' inner loops),
 * and graphics on solid studio backgrounds, plus manual color-key cleanup.
 */
export async function manualRemoveBorderBackground(
  imageDataUrl: string,
  toleranceOrOpts: number | ManualCutoutOptions = 38,
  maybeSamplePoint?: { nx: number; ny: number }
): Promise<string> {
  const opts: ManualCutoutOptions =
    typeof toleranceOrOpts === 'number'
      ? {
          tolerance: toleranceOrOpts,
          punchHoles: true,
          defringe: true,
          samplePoint: maybeSamplePoint,
        }
      : {
          tolerance: 38,
          punchHoles: true,
          defringe: true,
          ...toleranceOrOpts,
        };

  const tolerance = opts.tolerance ?? 38;
  const punchHoles = opts.punchHoles ?? true;
  const defringe = opts.defringe ?? true;

  const img = await loadImage(imageDataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data, width, height } = imageData;

  const analysis = analyzeBackdrop(data, width, height);
  let { refR, refG, refB } = analysis;

  if (opts.samplePoint) {
    const sx = Math.min(width - 1, Math.max(0, Math.round(opts.samplePoint.nx * width)));
    const sy = Math.min(height - 1, Math.max(0, Math.round(opts.samplePoint.ny * height)));
    const sIdx = (sy * width + sx) * 4;
    if (data[sIdx + 3] > 20) {
      refR = data[sIdx];
      refG = data[sIdx + 1];
      refB = data[sIdx + 2];
    }
  }

  const bgChroma =
    Math.max(refR, refG, refB) - Math.min(refR, refG, refB);
  const isNeutralBg = bgChroma <= 22;

  const hardDist = tolerance;
  const featherDist = tolerance + 16;

  // Step 1: 4-connected BFS flood-fill from borders (and samplePoint if clicked)
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const seed = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const pos = y * width + x;
    if (visited[pos]) return;
    visited[pos] = 1;
    queue[tail++] = pos;
  };

  if (opts.samplePoint) {
    seed(
      Math.min(width - 1, Math.max(0, Math.round(opts.samplePoint.nx * width))),
      Math.min(height - 1, Math.max(0, Math.round(opts.samplePoint.ny * height)))
    );
  }
  for (let x = 0; x < width; x++) {
    seed(x, 0);
    seed(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    seed(0, y);
    seed(width - 1, y);
  }

  const matchesOuter = (idx: number): number => {
    if (data[idx + 3] === 0) return 0;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const d = rgbDist(r, g, b, refR, refG, refB);
    // Extra protection so rich colored foreground graphics near edge aren't eaten on white backdrops
    if (isNeutralBg) {
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      if (chroma > 28 && d > hardDist * 0.5) return d + chroma * 0.55;
    }
    return d;
  };

  while (head < tail) {
    const pos = queue[head++];
    const idx = pos * 4;
    const d = matchesOuter(idx);

    if (d <= featherDist) {
      if (d <= hardDist) {
        data[idx + 3] = 0;
      } else {
        const ratio = (d - hardDist) / Math.max(1, featherDist - hardDist);
        data[idx + 3] = Math.round(data[idx + 3] * ratio);
      }

      const x = pos % width;
      const y = (pos - x) / width;
      if (x > 0) seed(x - 1, y);
      if (x < width - 1) seed(x + 1, y);
      if (y > 0) seed(x, y - 1);
      if (y < height - 1) seed(x, y + 1);
    }
  }

  // Step 2: Interior Enclosed-Hole Punching (punches inside 'O', 'A', 'R', text counters, arm loops)
  if (punchHoles) {
    const holeHard = Math.max(12, hardDist * 0.92);
    const holeFeather = holeHard + 14;
    for (let pos = 0; pos < width * height; pos++) {
      const idx = pos * 4;
      if (data[idx + 3] === 0) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const d = rgbDist(r, g, b, refR, refG, refB);
      if (d > holeFeather) continue;

      if (isNeutralBg) {
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);
        // Protect warm yellow/gold highlights on dark-ink graphics while punching pure neutral background holes
        if (chroma > bgChroma + 22) continue;
      }

      if (d <= holeHard) {
        data[idx + 3] = 0;
      } else {
        const ratio = (d - holeHard) / Math.max(1, holeFeather - holeHard);
        data[idx + 3] = Math.round(data[idx + 3] * ratio);
      }
    }
  }

  // Step 3: Soft edge feather + background color decontamination so zero white/dark halos show on fabric
  if (defringe) {
    const alphaSnap = new Uint8ClampedArray(width * height);
    for (let i = 0; i < width * height; i++) {
      alphaSnap[i] = data[i * 4 + 3];
    }

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const pos = y * width + x;
        const idx = pos * 4;
        let a = data[idx + 3];
        if (a === 0) continue;

        const touchesZero =
          alphaSnap[pos - 1] === 0 ||
          alphaSnap[pos + 1] === 0 ||
          alphaSnap[pos - width] === 0 ||
          alphaSnap[pos + width] === 0;

        if (touchesZero) {
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const d = rgbDist(r, g, b, refR, refG, refB);
          const chroma = Math.max(r, g, b) - Math.min(r, g, b);
          if (d <= featherDist + 24 && (!isNeutralBg || chroma <= 30)) {
            a = Math.round(a * Math.min(1, d / (featherDist + 24)) * 0.72);
            data[idx + 3] = a < 20 ? 0 : a;
          }
        }

        // Alpha-matting color decontamination on semi-transparent border pixels
        if (a > 0 && a < 250) {
          const af = a / 255;
          const denom = Math.max(0.18, af);
          data[idx] = Math.min(255, Math.max(0, Math.round((data[idx] - (1 - af) * refR) / denom)));
          data[idx + 1] = Math.min(255, Math.max(0, Math.round((data[idx + 1] - (1 - af) * refG) / denom)));
          data[idx + 2] = Math.min(255, Math.max(0, Math.round((data[idx + 2] - (1 - af) * refB) / denom)));
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Cleans subtle semi-transparent edge haze left by neural segmentation models.
 */
async function cleanNeuralMaskBlob(blob: Blob): Promise<string> {
  const url = await blobToDataUrl(blob);
  const img = await loadImage(url);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return url;

  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = imageData;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 22) {
      data[i + 3] = 0;
    } else if (a > 240) {
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Automatic Hybrid Background Remover (ChatGPT-level dual pipeline):
 * 1. Inspects border uniformity in < 20ms.
 * 2. In 'auto' mode: if uploaded image is a poster/graphic/logo or portrait on a clean
 *    studio background (like white/cream/black), runs native-resolution Studio Matte +
 *    Interior Hole Punching + Color Decontamination (keeps typography like O, A, R sharp).
 * 3. For busy/natural photographic backgrounds (or when mode === 'ai'):
 *    Tries optional /api/remove-bg (Remove.bg API if configured server-side),
 *    then runs in-browser neural segmentation (@imgly/background-removal 'isnet_fp16')
 *    + crisp alpha cleanup.
 */
export async function removeImageBackground(
  imageDataUrl: string,
  onProgress?: (info: BgRemovalProgress) => void,
  mode: BgRemovalMode = 'auto'
): Promise<BgRemovalResult> {
  try {
    onProgress?.({ stage: 'Analyzing artwork & backdrop...', progress: 10 });

    const img = await loadImage(imageDataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    let isUniformStudio = false;
    let alreadyTransparent = false;

    if (ctx) {
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const analysis = analyzeBackdrop(imgData.data, canvas.width, canvas.height);
      isUniformStudio = analysis.isUniformStudio;
      alreadyTransparent = analysis.alreadyTransparent;
    }

    if (alreadyTransparent) {
      onProgress?.({ stage: 'Transparent PNG preserved', progress: 100 });
      return {
        ok: true,
        transparentDataUrl: imageDataUrl,
        engineUsed: 'studio-matte',
        backdropDetected: 'uniform',
      };
    }

    if (mode === 'studio' || (mode === 'auto' && isUniformStudio)) {
      onProgress?.({
        stage: 'Punching uniform backdrop, text holes & halo fringe...',
        progress: 58,
      });
      const studioCutout = await manualRemoveBorderBackground(imageDataUrl, {
        tolerance: 38,
        punchHoles: true,
        defringe: true,
      });
      onProgress?.({ stage: 'Crisp studio cutout ready', progress: 100 });
      return {
        ok: true,
        transparentDataUrl: studioCutout,
        engineUsed: 'studio-matte',
        backdropDetected: 'uniform',
      };
    }

    // Check optional server-side /api/remove-bg (configured via REMOVE_BG_API_KEY in Vercel/.env)
    onProgress?.({ stage: 'Checking neural cutout service...', progress: 22 });
    try {
      const apiRes = await fetch('/api/remove-bg', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl }),
      });
      const contentType = apiRes.headers.get('content-type') || '';
      if (apiRes.ok && contentType.includes('application/json')) {
        const payload = await apiRes.json();
        if (payload?.ok && payload.transparentDataUrl) {
          onProgress?.({ stage: 'Cloud AI transparent PNG ready', progress: 100 });
          return {
            ok: true,
            transparentDataUrl: payload.transparentDataUrl,
            engineUsed: 'ai-api',
            backdropDetected: 'complex',
          };
        }
      }
    } catch {
      // No server endpoint or local dev; fall cleanly to in-browser AI model
    }

    onProgress?.({ stage: 'Initializing high-precision AI subject model...', progress: 28 });

    const { removeBackground } = await import('@imgly/background-removal');
    const response = await fetch(imageDataUrl);
    const inputBlob = await response.blob();

    const resultBlob = await removeBackground(inputBlob, {
      model: 'isnet_fp16',
      output: {
        format: 'image/png',
        quality: 0.96,
      },
      progress: (key: string, current: number, total: number) => {
        const ratio = total > 0 ? current / total : 0;
        const pct = Math.min(94, Math.max(30, Math.round(30 + ratio * 64)));
        const stage = key.includes('fetch')
          ? 'Loading AI vision model...'
          : 'Segmenting main subject from background...';
        onProgress?.({ stage, progress: pct });
      },
    });

    onProgress?.({ stage: 'Refining cutout edges...', progress: 97 });
    const transparentDataUrl = await cleanNeuralMaskBlob(resultBlob);
    onProgress?.({ stage: 'Transparent PNG ready', progress: 100 });

    return {
      ok: true,
      transparentDataUrl,
      engineUsed: 'ai-local',
      backdropDetected: 'complex',
    };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Automatic background removal failed. Use Original Image or Manual Cutout fallback.';
    return {
      ok: false,
      error: message,
    };
  }
}
