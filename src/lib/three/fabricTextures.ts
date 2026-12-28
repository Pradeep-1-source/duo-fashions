import * as THREE from 'three';
import { ArtworkPlacement, SideArtwork } from '../../types';
import { loadImage } from '../bgRemoval';

let cachedFabricNormalMap: THREE.CanvasTexture | null = null;
let cachedFabricRoughnessMap: THREE.CanvasTexture | null = null;

/**
 * Generates seamless 250 GSM combed cotton jersey weave normal & roughness maps
 * so the 3D garment exhibits authentic matte textile micro-texture under studio lighting.
 */
export function getCottonFabricMaps(): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  if (cachedFabricNormalMap && cachedFabricRoughnessMap) {
    return {
      normalMap: cachedFabricNormalMap,
      roughnessMap: cachedFabricRoughnessMap,
    };
  }

  const size = 256;

  // 1. Normal map simulating fine knit jersey V-ribs
  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const nCtx = normCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);

  // 2. Roughness map with subtle cotton slub variation
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // Fine knit V-pattern + subtle organic yarn noise
      const ribX = Math.sin((x / size) * Math.PI * 64);
      const ribY = Math.cos((y / size) * Math.PI * 48 + ribX * 0.4);
      const noise = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) - 0.5;

      const nx = Math.round(128 + ribX * 14 + noise * 10);
      const ny = Math.round(128 + ribY * 10 + noise * 10);
      nImg.data[idx] = Math.min(255, Math.max(0, nx));
      nImg.data[idx + 1] = Math.min(255, Math.max(0, ny));
      nImg.data[idx + 2] = 248;
      nImg.data[idx + 3] = 255;

      // Cotton matte roughness in [210..242] range (~0.82 - 0.95)
      const roughVal = Math.round(224 + ribX * 8 + noise * 14);
      const clampedR = Math.min(250, Math.max(200, roughVal));
      rImg.data[idx] = clampedR;
      rImg.data[idx + 1] = clampedR;
      rImg.data[idx + 2] = clampedR;
      rImg.data[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(10, 12);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(10, 12);

  cachedFabricNormalMap = normalMap;
  cachedFabricRoughnessMap = roughnessMap;

  return { normalMap, roughnessMap };
}

/**
 * Draws the solid garment base color + subtle cotton knit grain + uploaded artwork
 * clipped cleanly inside the garment's printable chest/back UV bounds.
 */
export async function paintGarmentPanelCanvas(
  canvas: HTMLCanvasElement,
  baseColorHex: string,
  artwork: SideArtwork | null,
  printableBounds = { minU: 0.14, maxU: 0.86, minV: 0.14, maxV: 0.83 }
): Promise<void> {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = canvas.width;
  const H = canvas.height;

  // Base cotton dye color
  ctx.fillStyle = baseColorHex;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient fabric micro-grain so flat colors look woven
  ctx.save();
  ctx.globalAlpha = 0.035;
  for (let y = 0; y < H; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? '#000000' : '#ffffff';
    ctx.fillRect(0, y, W, 1);
  }
  ctx.restore();

  if (!artwork) return;

  const activeSrc =
    artwork.useBgRemoved && artwork.processedDataUrl
      ? artwork.processedDataUrl
      : artwork.originalDataUrl;

  if (!activeSrc) return;

  try {
    const img = await loadImage(activeSrc);

    // Note: Canvas Y=0 is top (UV V=1), Canvas Y=H is bottom (UV V=0)
    const printX = printableBounds.minU * W;
    const printW = (printableBounds.maxU - printableBounds.minU) * W;
    const printTopY = (1 - printableBounds.maxV) * H;
    const printH = (printableBounds.maxV - printableBounds.minV) * H;

    // Clip strictly inside the garment print zone so artwork NEVER floats outside the shirt
    ctx.save();
    ctx.beginPath();
    ctx.rect(printX, printTopY, printW, printH);
    ctx.clip();

    drawPlacedArtwork(ctx, img, printX, printTopY, printW, printH, artwork.placement);
    ctx.restore();
  } catch {
    // Ignore transient decode issues
  }
}

function drawPlacedArtwork(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  zoneX: number,
  zoneY: number,
  zoneW: number,
  zoneH: number,
  placement: ArtworkPlacement
) {
  const aspect = img.width / Math.max(1, img.height);
  const baseBoxSize = Math.min(zoneW, zoneH) * 0.52;
  const drawW = aspect >= 1 ? baseBoxSize * placement.scale : baseBoxSize * aspect * placement.scale;
  const drawH = aspect >= 1 ? (baseBoxSize / aspect) * placement.scale : baseBoxSize * placement.scale;

  const centerX = zoneX + zoneW * 0.5 + placement.x * zoneW * 0.65;
  const centerY = zoneY + zoneH * 0.38 + placement.y * zoneH * 0.65;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate((placement.rotation * Math.PI) / 180);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

/**
 * Generates a crisp 2D flat studio garment preview image (front or back)
 * used for cart thumbnails and persisted order previews.
 */
export async function generateFlatShirtPreviewDataUrl(
  baseColorHex: string,
  artwork: SideArtwork | null,
  side: 'front' | 'back'
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 760;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F3EFE6';
  ctx.fillRect(0, 0, 640, 760);

  // Draw crisp architectural T-shirt silhouette mask
  ctx.save();
  ctx.beginPath();
  if (side === 'front') {
    ctx.moveTo(246, 98);
    ctx.quadraticCurveTo(320, 152, 394, 98); // front crew scoop
  } else {
    ctx.moveTo(246, 98);
    ctx.quadraticCurveTo(320, 114, 394, 98); // back shallow scoop
  }
  ctx.lineTo(500, 134);
  ctx.lineTo(596, 266);
  ctx.lineTo(526, 326);
  ctx.lineTo(476, 262);
  ctx.lineTo(476, 672);
  ctx.lineTo(164, 672);
  ctx.lineTo(164, 262);
  ctx.lineTo(114, 326);
  ctx.lineTo(44, 266);
  ctx.lineTo(140, 134);
  ctx.closePath();

  ctx.shadowColor = 'rgba(0,0,0,0.16)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = baseColorHex;
  ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(128,128,128,0.28)';
  ctx.stroke();

  // Clip artwork inside torso
  ctx.clip();

  if (artwork) {
    const src =
      artwork.useBgRemoved && artwork.processedDataUrl
        ? artwork.processedDataUrl
        : artwork.originalDataUrl;
    if (src) {
      try {
        const img = await loadImage(src);
        drawPlacedArtwork(ctx, img, 175, 145, 290, 440, artwork.placement);
      } catch {
        // skip
      }
    }
  }
  ctx.restore();

  // Side tag label
  ctx.fillStyle = 'rgba(10,10,10,0.55)';
  ctx.font = '600 12px Inter, sans-serif';
  ctx.fillText(side.toUpperCase(), 24, 34);

  return canvas.toDataURL('image/png', 0.92);
}
