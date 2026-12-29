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
let cachedCloudAvailable: boolean | null = null;

/**
 * Quietly pre-warms the AI segmentation ONNX model in the background when
 * the user opens /customize so real photographs segment much faster.
 */
export function preloadBackgroundRemovalEngine(): void {
  if (preloaded || typeof window === 'undefined') return;
  preloaded = true;
  import('@imgly/background-removal')
    .then(({ preload }) => preload({ model: 'isnet_quint8' }))
    .catch(() => {
      // ignore offline/prefetch failure; fallback handles it cleanly
    });
}

async function isCloudBgApiConfigured(): Promise<boolean> {
  if (cachedCloudAvailable !== null) return cachedCloudAvailable;
  try {
    const res = await fetch('/api/remove-bg', { method: 'GET' });
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) {
      cachedCloudAvailable = false;
      return false;
    }
    const json = (await res.json()) as { configured?: boolean };
    cachedCloudAvailable = Boolean(json?.configured);
    return cachedCloudAvailable;
  } catch {
    cachedCloudAvailable = false;
    return false;
  }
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
  cornersMatching: number;
  isUniformStudio: boolean;
  isDarkBackdrop: boolean;
  alreadyTransparent: boolean;
}

/**
 * Inspects perimeter ring, corners, and alpha channel to decide if the image already has
 * transparency or sits on a clean solid/studio background (light or dark poster).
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
  if (totalEdgeSamples > 0 && transparentCount / totalEdgeSamples >= 0.42) {
    return {
      refR: 255,
      refG: 255,
      refB: 255,
      uniformRatio: 1,
      cornersMatching: 4,
      isUniformStudio: false,
      isDarkBackdrop: false,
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
  const bgLum = 0.299 * refR + 0.587 * refG + 0.114 * refB;

  let matching = 0;
  for (const [r, g, b] of samples) {
    if (rgbDist(r, g, b, refR, refG, refB) <= 28) {
      matching++;
    }
  }

  const cornerCoords: Array<[number, number]> = [
    [ring, ring],
    [Math.max(0, width - 1 - ring), ring],
    [ring, Math.max(0, height - 1 - ring)],
    [Math.max(0, width - 1 - ring), Math.max(0, height - 1 - ring)],
  ];
  let cornersMatching = 0;
  for (const [cx, cy] of cornerCoords) {
    const idx = (cy * width + cx) * 4;
    if (rgbDist(data[idx], data[idx + 1], data[idx + 2], refR, refG, refB) <= 32) {
      cornersMatching++;
    }
  }

  const uniformRatio = samples.length > 0 ? matching / samples.length : 0;
  return {
    refR,
    refG,
    refB,
    uniformRatio,
    cornersMatching,
    isUniformStudio: uniformRatio >= 0.72 || (uniformRatio >= 0.6 && cornersMatching >= 3),
    isDarkBackdrop: bgLum < 95,
    alreadyTransparent: false,
  };
}

/**
 * Precision Pixel + Topological Hole + Color-Decontamination Matte Extractor.
 * - Outer BFS flood-fill removes uniform backgrounds from edges with smooth alpha feather.
 * - Topological connected-component hole punching clears interior loops in typography ('O', 'A', 'R', '8', '4')
 *   WITHOUT destroying interior eyes, hair, dark face shadows, or portrait highlights.
 * - Alpha-matting color decontamination removes white/black edge halos when printed on dark or white cotton.
 */
export async function manualRemoveBorderBackground(
  imageDataUrl: string,
  toleranceOrOpts: number | ManualCutoutOptions = 34,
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
          tolerance: 34,
          punchHoles: true,
          defringe: true,
          ...toleranceOrOpts,
        };

  const tolerance = opts.tolerance ?? 34;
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
  const totalPixels = width * height;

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

  const bgLum = 0.299 * refR + 0.587 * refG + 0.114 * refB;
  const bgChroma = Math.max(refR, refG, refB) - Math.min(refR, refG, refB);
  const isNeutralBg = bgChroma <= 24;
  const isDarkBg = bgLum < 95;
  const isLightBg = bgLum >= 165;

  const noiseFloor = Math.max(6, Math.min(18, Math.round(tolerance * 0.25)));
  const hardDist = isDarkBg ? Math.min(tolerance, 30) : tolerance;
  const featherDist = hardDist + (isDarkBg ? 26 : 16);

  // Step 1: 4-connected BFS flood-fill from borders (and samplePoint if clicked)
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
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

  const bgMatchScore = (idx: number): number => {
    if (data[idx + 3] === 0) return 0;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const d = rgbDist(r, g, b, refR, refG, refB);
    if (isNeutralBg) {
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      if (chroma > bgChroma + 26 && d > noiseFloor) {
        return d + chroma * 0.6;
      }
    }
    return d;
  };

  while (head < tail) {
    const pos = queue[head++];
    const idx = pos * 4;
    const d = bgMatchScore(idx);

    if (d <= featherDist) {
      if (d <= noiseFloor || d <= hardDist * 0.72) {
        data[idx + 3] = 0;
      } else {
        const t = Math.min(1, Math.max(0, (d - hardDist * 0.72) / Math.max(1, featherDist - hardDist * 0.72)));
        const smooth = t * t * (3 - 2 * t);
        data[idx + 3] = Math.round(data[idx + 3] * smooth);
      }

      // Only continue propagating BFS when clearly background-like so dark hair/faces aren't invaded
      if (d <= hardDist + 8) {
        const x = pos % width;
        const y = (pos - x) / width;
        if (x > 0) seed(x - 1, y);
        if (x < width - 1) seed(x + 1, y);
        if (y > 0) seed(x, y - 1);
        if (y < height - 1) seed(x, y + 1);
      }
    }
  }

  // Step 2: Topological Connected-Component Interior Hole Punching
  // Clears true background pockets inside closed letterforms ('O', 'A', 'R', '8', '4')
  // while leaving interior portrait eyes/hair/shadows intact.
  if (punchHoles) {
    const compVisited = new Uint8Array(totalPixels);
    const holeMaxDist = isDarkBg
      ? Math.min(24, Math.max(12, hardDist * 0.78))
      : Math.min(34, Math.max(16, hardDist * 0.85));
    const holeFeather = holeMaxDist + 14;
    const maxHoleArea = Math.floor(totalPixels * 0.045);

    const isHoleCandidate = (idx: number): boolean => {
      if (data[idx + 3] < 20) return false;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const d = rgbDist(r, g, b, refR, refG, refB);
      if (d > holeMaxDist) return false;
      if (isNeutralBg) {
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);
        if (chroma > bgChroma + 20) return false;
      }
      return true;
    };

    const compCells: number[] = [];
    const compQueue: number[] = [];

    for (let start = 0; start < totalPixels; start++) {
      if (compVisited[start] || data[start * 4 + 3] === 0) continue;
      if (!isHoleCandidate(start * 4)) continue;

      compCells.length = 0;
      compQueue.length = 0;
      compVisited[start] = 1;
      compQueue.push(start);

      let qHead = 0;
      let sumDist = 0;
      let brightRimHits = 0;
      let rimSamples = 0;

      while (qHead < compQueue.length) {
        const cur = compQueue[qHead++];
        compCells.push(cur);

        const cIdx = cur * 4;
        sumDist += rgbDist(data[cIdx], data[cIdx + 1], data[cIdx + 2], refR, refG, refB);

        const cx = cur % width;
        const cy = (cur - cx) / width;

        const neighbors = [
          cx > 0 ? cur - 1 : -1,
          cx < width - 1 ? cur + 1 : -1,
          cy > 0 ? cur - width : -1,
          cy < height - 1 ? cur + width : -1,
        ];

        for (const n of neighbors) {
          if (n < 0) continue;
          if (data[n * 4 + 3] === 0) continue;
          if (compVisited[n]) continue;
          if (isHoleCandidate(n * 4)) {
            compVisited[n] = 1;
            compQueue.push(n);
          } else {
            // Immediate foreground boundary pixel surrounding this pocket
            const nIdx = n * 4;
            const nr = data[nIdx];
            const ng = data[nIdx + 1];
            const nb = data[nIdx + 2];
            const nLum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
            const nChroma = Math.max(nr, ng, nb) - Math.min(nr, ng, nb);
            rimSamples++;
            if (isDarkBg) {
              if (nLum >= 238 || nChroma >= 26) {
                brightRimHits++;
              }
            } else if (isLightBg) {
              if (nLum <= bgLum - 45 || nChroma >= 22) {
                brightRimHits++;
              }
            } else if (rgbDist(nr, ng, nb, refR, refG, refB) >= 45) {
              brightRimHits++;
            }
          }
        }
      }

      if (compCells.length < 4 || compCells.length > maxHoleArea) continue;

      const meanDist = sumDist / compCells.length;
      const rimRatio = rimSamples > 0 ? brightRimHits / rimSamples : 0;

      // Require clear high-contrast foreground rim on dark posters (protects B&W faces/eyes/hair!),
      // and clean uniform neutrality on light posters (punches 'O', 'A', 'R' cleanly).
      const shouldPunch = isDarkBg
        ? rimRatio >= 0.62 && meanDist <= Math.min(18, holeMaxDist * 0.85)
        : rimRatio >= 0.42 && meanDist <= holeMaxDist * 0.9;

      if (!shouldPunch) continue;

      for (const cell of compCells) {
        data[cell * 4 + 3] = 0;
      }

      // Softly feather 1px transition rim around punched hole
      for (const cell of compCells) {
        const cx = cell % width;
        const cy = (cell - cx) / width;
        const neighbors = [
          cx > 0 ? cell - 1 : -1,
          cx < width - 1 ? cell + 1 : -1,
          cy > 0 ? cell - width : -1,
          cy < height - 1 ? cell + width : -1,
        ];
        for (const n of neighbors) {
          if (n < 0) continue;
          const nIdx = n * 4;
          if (data[nIdx + 3] === 0) continue;
          const d = rgbDist(data[nIdx], data[nIdx + 1], data[nIdx + 2], refR, refG, refB);
          if (d <= holeFeather) {
            const ratio = Math.min(1, Math.max(0, (d - holeMaxDist * 0.5) / Math.max(1, holeFeather - holeMaxDist * 0.5)));
            data[nIdx + 3] = Math.round(data[nIdx + 3] * ratio);
          }
        }
      }
    }
  }

  // Step 3: Anti-halo boundary cleanup + alpha-matting color decontamination
  if (defringe) {
    const alphaSnap = new Uint8ClampedArray(totalPixels);
    for (let i = 0; i < totalPixels; i++) {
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
          const edgeThreshold = featherDist + (isDarkBg ? 12 : 20);
          if (d <= edgeThreshold && (!isNeutralBg || chroma <= bgChroma + 28)) {
            a = Math.round(a * Math.min(1, d / edgeThreshold) * 0.72);
            data[idx + 3] = a < 24 ? 0 : a;
          }
        }

        // Un-mix background color spill from semi-transparent edge pixels
        if (a > 0 && a < 248) {
          const af = a / 255;
          const denom = Math.max(0.22, af);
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

async function runCloudRemoveBg(imageDataUrl: string): Promise<string | null> {
  try {
    const apiRes = await fetch('/api/remove-bg', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl }),
    });
    const contentType = apiRes.headers.get('content-type') || '';
    if (!apiRes.ok || !contentType.includes('application/json')) return null;
    const payload = (await apiRes.json()) as {
      ok?: boolean;
      configured?: boolean;
      transparentDataUrl?: string;
    };
    if (payload?.ok && payload.transparentDataUrl) {
      return payload.transparentDataUrl;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Automatic Hybrid Background Remover:
 * 1. Preserves existing transparent PNGs untouched.
 * 2. If server-side Cloud AI (REMOVE_BG_API_KEY) is configured, uses it for ChatGPT-grade
 *    segmentation across both complex photos and multi-layer posters (except when user explicitly chooses 'studio').
 * 3. Otherwise runs Topological Studio Matte for uniform posters/graphics (preserving faces/shadows & punching letter loops),
 *    and in-browser neural segmentation (@imgly/background-removal 'isnet_quint8') for complex photo scenes.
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

    // Prefer Cloud AI when REMOVE_BG_API_KEY is configured (unless explicit 'studio' matte requested)
    if (mode !== 'studio') {
      const cloudReady = await isCloudBgApiConfigured();
      if (cloudReady) {
        onProgress?.({ stage: 'Running Cloud AI subject cutout...', progress: 45 });
        const cloudUrl = await runCloudRemoveBg(imageDataUrl);
        if (cloudUrl) {
          onProgress?.({ stage: 'Cloud AI transparent PNG ready', progress: 100 });
          return {
            ok: true,
            transparentDataUrl: cloudUrl,
            engineUsed: 'ai-api',
            backdropDetected: isUniformStudio ? 'uniform' : 'complex',
          };
        }
      }
    }

    if (mode === 'studio' || (mode === 'auto' && isUniformStudio)) {
      onProgress?.({
        stage: 'Extracting studio matte, text holes & edge polish...',
        progress: 58,
      });
      const studioCutout = await manualRemoveBorderBackground(imageDataUrl, {
        tolerance: 34,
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

    onProgress?.({ stage: 'Initializing fast AI subject model...', progress: 25 });

    const { removeBackground } = await import('@imgly/background-removal');
    const response = await fetch(imageDataUrl);
    const inputBlob = await response.blob();

    const resultBlob = await removeBackground(inputBlob, {
      model: 'isnet_quint8',
      output: {
        format: 'image/png',
        quality: 0.95,
      },
      progress: (key: string, current: number, total: number) => {
        const ratio = total > 0 ? current / total : 0;
        const pct = Math.min(94, Math.max(28, Math.round(28 + ratio * 66)));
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
