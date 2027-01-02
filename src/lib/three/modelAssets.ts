import { GarmentFit } from '../../types';

export interface TShirtAssetSpec {
  fit: GarmentFit;
  label: string;
  glbUrl: string;
  defaultWeightGrams: number;
  meshNames: {
    frontPanel: string;
    backPanel: string;
    bodyParts: string[];
    innerParts: string[];
  };
  printableArea: {
    /** Normalized UV bounds inside FrontPanel / BackPanel planar UV [0..1] */
    minU: number;
    maxU: number;
    minV: number;
    maxV: number;
  };
}

/**
 * Clear asset integration structure for 3D GLB/GLTF garments.
 * Drop external Marvelous Designer / Blender GLB exports into /public/models/
 * matching these mesh names (or update meshNames below) with zero code rewrites.
 */
export const TSHIRT_MODEL_ASSETS: Record<GarmentFit, TShirtAssetSpec> = {
  oversized: {
    fit: 'oversized',
    label: 'Oversized Boxy Fit (250 GSM)',
    glbUrl: '/models/tshirt-oversized.glb',
    defaultWeightGrams: 250,
    meshNames: {
      frontPanel: 'FrontPanel',
      backPanel: 'BackPanel',
      bodyParts: ['LeftSleeve', 'RightSleeve', 'CollarRib', 'HemLip'],
      innerParts: ['InnerNeckBacking'],
    },
    printableArea: {
      minU: 0.21,
      maxU: 0.79,
      minV: 0.14,
      maxV: 0.80,
    },
  },
  regular: {
    fit: 'regular',
    label: 'Tailored Regular Fit (200 GSM)',
    glbUrl: '/models/tshirt-regular.glb',
    defaultWeightGrams: 200,
    meshNames: {
      frontPanel: 'FrontPanel',
      backPanel: 'BackPanel',
      bodyParts: ['LeftSleeve', 'RightSleeve', 'CollarRib', 'HemLip'],
      innerParts: ['InnerNeckBacking'],
    },
    printableArea: {
      minU: 0.24,
      maxU: 0.76,
      minV: 0.15,
      maxV: 0.80,
    },
  },
  acid_wash: {
    fit: 'acid_wash',
    label: 'Vintage Acid Wash Fit (260 GSM)',
    glbUrl: '/models/tshirt-oversized.glb',
    defaultWeightGrams: 260,
    meshNames: {
      frontPanel: 'FrontPanel',
      backPanel: 'BackPanel',
      bodyParts: ['LeftSleeve', 'RightSleeve', 'CollarRib', 'HemLip'],
      innerParts: ['InnerNeckBacking'],
    },
    printableArea: {
      minU: 0.21,
      maxU: 0.79,
      minV: 0.14,
      maxV: 0.80,
    },
  },
};

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}
