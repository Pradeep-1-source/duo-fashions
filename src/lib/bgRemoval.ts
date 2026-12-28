export interface BgRemovalProgress {
  stage: string;
  progress: number; // 0 to 100
}

export interface BgRemovalResult {
  ok: boolean;
  transparentDataUrl?: string;
  error?: string;
}

/**
 * Downscales large images before ML segmentation or texture upload
 * to keep mobile memory usage low while preserving crisp print resolution.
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

/**
 * Automatically removes the image background in-browser using @imgly/background-removal
 * (ONNX segmentation model) and returns a genuine transparent PNG data URL.
 * Never fakes success if segmentation fails.
 */
export async function removeImageBackground(
  imageDataUrl: string,
  onProgress?: (info: BgRemovalProgress) => void
): Promise<BgRemovalResult> {
  try {
    onProgress?.({ stage: 'Initializing AI segmentation engine...', progress: 8 });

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
        const pct = Math.min(96, Math.max(12, Math.round(12 + ratio * 84)));
        const stage = key.includes('fetch')
          ? 'Loading segmentation model...'
          : 'Isolating main subject & cutting background...';
        onProgress?.({ stage, progress: pct });
      },
    });

    const transparentDataUrl = await blobToDataUrl(resultBlob);
    onProgress?.({ stage: 'Transparent PNG ready', progress: 100 });

    return {
      ok: true,
      transparentDataUrl,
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

/**
 * Manual Background Cutout Fallback:
 * Samples border/background pixels (or a clicked sample color) and removes matching
 * background regions via flood-fill from image edges + smooth alpha feathering.
 */
export async function manualRemoveBorderBackground(
  imageDataUrl: string,
  tolerance = 36,
  samplePoint?: { nx: number; ny: number }
): Promise<string> {
  const img = await loadImage(imageDataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data, width, height } = imageData;

  const getPixel = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    return [data[idx], data[idx + 1], data[idx + 2], data[idx + 3]];
  };

  // Sample target color either from clicked point or top-left / border corners
  let refR = 255;
  let refG = 255;
  let refB = 255;

  if (samplePoint) {
    const sx = Math.min(width - 1, Math.max(0, Math.round(samplePoint.nx * width)));
    const sy = Math.min(height - 1, Math.max(0, Math.round(samplePoint.ny * height)));
    const [r, g, b] = getPixel(sx, sy);
    refR = r;
    refG = g;
    refB = b;
  } else {
    const corners = [
      getPixel(2, 2),
      getPixel(width - 3, 2),
      getPixel(2, height - 3),
      getPixel(width - 3, height - 3),
    ];
    refR = Math.round(corners.reduce((s, c) => s + c[0], 0) / 4);
    refG = Math.round(corners.reduce((s, c) => s + c[1], 0) / 4);
    refB = Math.round(corners.reduce((s, c) => s + c[2], 0) / 4);
  }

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

  if (samplePoint) {
    seed(
      Math.min(width - 1, Math.max(0, Math.round(samplePoint.nx * width))),
      Math.min(height - 1, Math.max(0, Math.round(samplePoint.ny * height)))
    );
  } else {
    for (let x = 0; x < width; x++) {
      seed(x, 0);
      seed(x, height - 1);
    }
    for (let y = 0; y < height; y++) {
      seed(0, y);
      seed(width - 1, y);
    }
  }

  const maxDistSq = tolerance * tolerance * 3;
  const featherDistSq = (tolerance + 14) * (tolerance + 14) * 3;

  while (head < tail) {
    const pos = queue[head++];
    const idx = pos * 4;
    const dr = data[idx] - refR;
    const dg = data[idx + 1] - refG;
    const db = data[idx + 2] - refB;
    const distSq = dr * dr + dg * dg + db * db;

    if (distSq <= featherDistSq) {
      if (distSq <= maxDistSq) {
        data[idx + 3] = 0;
      } else {
        const ratio = (distSq - maxDistSq) / Math.max(1, featherDistSq - maxDistSq);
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

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}
