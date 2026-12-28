import * as THREE from 'three';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '..', 'public', 'models');
mkdirSync(OUT_DIR, { recursive: true });

function exportSceneToGLB(scene) {
  scene.updateMatrixWorld(true);

  const meshes = [];
  scene.traverse((obj) => {
    if (obj.isMesh && obj.geometry) {
      meshes.push(obj);
    }
  });

  const bufferChunks = [];
  let totalByteLength = 0;

  const bufferViews = [];
  const accessors = [];
  const materials = [];
  const materialMap = new Map();
  const gltfMeshes = [];
  const nodes = [];

  function appendBuffer(typedArray, target) {
    const rawBytes = new Uint8Array(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const pad = (4 - (rawBytes.byteLength % 4)) % 4;
    const padded = new Uint8Array(rawBytes.byteLength + pad);
    padded.set(rawBytes);

    const viewIndex = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset: totalByteLength,
      byteLength: rawBytes.byteLength,
      ...(target ? { target } : {}),
    });
    bufferChunks.push(padded);
    totalByteLength += padded.byteLength;
    return viewIndex;
  }

  function getMaterialIndex(mat) {
    if (materialMap.has(mat)) return materialMap.get(mat);
    const idx = materials.length;
    materialMap.set(mat, idx);
    const c = mat.color ?? new THREE.Color(0xffffff);
    materials.push({
      name: mat.name || `Material_${idx}`,
      pbrMetallicRoughness: {
        baseColorFactor: [c.r, c.g, c.b, mat.opacity ?? 1.0],
        metallicFactor: mat.metalness ?? 0.0,
        roughnessFactor: mat.roughness ?? 0.88,
      },
      doubleSided: mat.side === THREE.DoubleSide,
    });
    return idx;
  }

  for (const mesh of meshes) {
    const geom = mesh.geometry;
    const pos = geom.getAttribute('position');
    const norm = geom.getAttribute('normal');
    const uv = geom.getAttribute('uv');
    const index = geom.getIndex();

    const posArray = new Float32Array(pos.array);
    const posView = appendBuffer(posArray, 34962);

    let min = [Infinity, Infinity, Infinity];
    let max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (x < min[0]) min[0] = x;
      if (y < min[1]) min[1] = y;
      if (z < min[2]) min[2] = z;
      if (x > max[0]) max[0] = x;
      if (y > max[1]) max[1] = y;
      if (z > max[2]) max[2] = z;
    }

    const posAccessor = accessors.length;
    accessors.push({
      bufferView: posView,
      componentType: 5126,
      count: pos.count,
      type: 'VEC3',
      min,
      max,
    });

    const attributes = { POSITION: posAccessor };

    if (norm) {
      const normArray = new Float32Array(norm.array);
      const normView = appendBuffer(normArray, 34962);
      const normAccessor = accessors.length;
      accessors.push({
        bufferView: normView,
        componentType: 5126,
        count: norm.count,
        type: 'VEC3',
      });
      attributes.NORMAL = normAccessor;
    }

    if (uv) {
      const uvArray = new Float32Array(uv.array);
      const uvView = appendBuffer(uvArray, 34962);
      const uvAccessor = accessors.length;
      accessors.push({
        bufferView: uvView,
        componentType: 5126,
        count: uv.count,
        type: 'VEC2',
      });
      attributes.TEXCOORD_0 = uvAccessor;
    }

    let indicesAccessor;
    if (index) {
      const useUint32 = pos.count > 65535;
      const idxArray = useUint32 ? new Uint32Array(index.array) : new Uint16Array(index.array);
      const idxView = appendBuffer(idxArray, 34963);
      indicesAccessor = accessors.length;
      accessors.push({
        bufferView: idxView,
        componentType: useUint32 ? 5125 : 5123,
        count: index.count,
        type: 'SCALAR',
      });
    }

    const matIndex = getMaterialIndex(mesh.material);
    const meshIndex = gltfMeshes.length;
    gltfMeshes.push({
      name: mesh.name,
      primitives: [
        {
          attributes,
          ...(indicesAccessor !== undefined ? { indices: indicesAccessor } : {}),
          material: matIndex,
        },
      ],
    });

    nodes.push({
      name: mesh.name,
      mesh: meshIndex,
    });
  }

  const gltf = {
    asset: { version: '2.0', generator: 'DUO FASHIONS Garment GLB Sculptor v2' },
    scene: 0,
    scenes: [{ name: 'TShirtScene', nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes: gltfMeshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: totalByteLength }],
  };

  const jsonStr = JSON.stringify(gltf);
  const jsonBytesRaw = Buffer.from(jsonStr, 'utf8');
  const jsonPad = (4 - (jsonBytesRaw.byteLength % 4)) % 4;
  const jsonBytes = Buffer.alloc(jsonBytesRaw.byteLength + jsonPad, 0x20);
  jsonBytesRaw.copy(jsonBytes);

  const binBytes = Buffer.concat(bufferChunks.map((c) => Buffer.from(c)));
  const totalGlbLength = 12 + 8 + jsonBytes.byteLength + 8 + binBytes.byteLength;

  const glb = Buffer.alloc(totalGlbLength);
  let offset = 0;

  glb.writeUInt32LE(0x46546c67, offset); offset += 4;
  glb.writeUInt32LE(2, offset); offset += 4;
  glb.writeUInt32LE(totalGlbLength, offset); offset += 4;

  glb.writeUInt32LE(jsonBytes.byteLength, offset); offset += 4;
  glb.writeUInt32LE(0x4e4f534a, offset); offset += 4;
  jsonBytes.copy(glb, offset); offset += jsonBytes.byteLength;

  glb.writeUInt32LE(binBytes.byteLength, offset); offset += 4;
  glb.writeUInt32LE(0x004e4942, offset); offset += 4;
  binBytes.copy(glb, offset);

  return glb;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function buildTShirtScene(fit = 'oversized') {
  const isOversized = fit === 'oversized';

  const yBottom = isOversized ? -0.39 : -0.35;
  const yShoulderNeck = 0.34;
  const yShoulderTip = isOversized ? 0.272 : 0.292;
  const yArmpit = isOversized ? 0.045 : 0.085;

  const neckHalfW = isOversized ? 0.102 : 0.095;
  const shoulderHalfW = isOversized ? 0.285 : 0.232;
  const chestHalfW = isOversized ? 0.282 : 0.232;
  const hemHalfW = isOversized ? 0.280 : 0.228;

  const chestDepthFront = isOversized ? 0.118 : 0.104;
  const chestDepthBack = isOversized ? 0.102 : 0.090;
  const armOpeningZ = isOversized ? 0.086 : 0.074;

  function halfWidthAtY(y) {
    if (y <= yArmpit) {
      const t = clamp((y - yBottom) / (yArmpit - yBottom), 0, 1);
      const waistDip = Math.sin(t * Math.PI);
      const base = THREE.MathUtils.lerp(hemHalfW, chestHalfW, t);
      return base - (isOversized ? 0.005 : 0.014) * waistDip;
    }
    const tArm = clamp((y - yArmpit) / (yShoulderTip - yArmpit), 0, 1);
    return THREE.MathUtils.lerp(chestHalfW, shoulderHalfW, Math.sin(tArm * Math.PI * 0.5));
  }

  function armholeEdgeZ(y) {
    if (y <= yArmpit || y >= yShoulderTip) return 0;
    const t = (y - yArmpit) / (yShoulderTip - yArmpit); // 0..1
    return Math.sin(t * Math.PI) * armOpeningZ;
  }

  function topProfileY(x, isFront) {
    const ax = Math.abs(x);
    if (ax <= neckHalfW) {
      const nt = ax / neckHalfW;
      const scoopDepth = isFront ? (isOversized ? 0.105 : 0.098) : 0.028;
      const curve = 1 - Math.sqrt(Math.max(0, 1 - nt * nt));
      return yShoulderNeck - scoopDepth * (1 - curve);
    }
    const st = clamp((ax - neckHalfW) / (shoulderHalfW - neckHalfW), 0, 1);
    return THREE.MathUtils.lerp(yShoulderNeck, yShoulderTip, st);
  }

  function clothDrapeOffset(x, y, isFront) {
    const hemInfluence = smoothstep(0.08, yBottom, y);
    const centerAttenuation = 0.35 + 0.65 * smoothstep(0.02, 0.22, Math.abs(x));
    const fold1 = Math.sin(x * 24 + (isFront ? 0.4 : 1.7)) * 0.0055;
    const fold2 = Math.cos(x * 41 - y * 6) * 0.0032;
    const fold3 = Math.sin(x * 13 + y * 9) * 0.0035;
    return (fold1 + fold2 + fold3) * hemInfluence * centerAttenuation * (isOversized ? 1.25 : 0.85);
  }

  function torsoZ(x, y, isFront) {
    const hw = halfWidthAtY(y);
    const nx = clamp(x / Math.max(hw, 0.001), -1, 1);
    const radial = Math.sqrt(Math.max(0, 1 - nx * nx));

    const chestBand = Math.exp(-Math.pow((y - 0.12) / 0.22, 2));
    const shoulderBand = Math.exp(-Math.pow((y - 0.26) / 0.12, 2));
    const lowerBand = smoothstep(0.05, yBottom, y);

    let depth;
    if (isFront) {
      depth =
        chestDepthFront * (0.72 + 0.28 * chestBand) -
        0.015 * shoulderBand -
        0.018 * lowerBand;
    } else {
      depth =
        chestDepthBack * (0.74 + 0.24 * chestBand + 0.08 * shoulderBand) -
        0.016 * lowerBand;
    }

    const topY = topProfileY(x, isFront);
    const distFromTop = Math.max(0, topY - y);
    if (Math.abs(x) >= neckHalfW * 0.96) {
      depth *= smoothstep(0.0, 0.045, distFromTop);
    } else {
      const neckProximity = 1 - smoothstep(0.0, 0.06, distFromTop);
      const neckZ = isFront ? 0.072 : 0.068;
      depth = THREE.MathUtils.lerp(depth, neckZ, neckProximity * 0.7);
    }

    // Open the side edge seamlessly into the armhole opening between yArmpit and yShoulderTip
    const edgeArmZ = armholeEdgeZ(y);
    const edgeBlend = Math.pow(Math.abs(nx), 3);
    const bodyZ = radial * depth + clothDrapeOffset(x, y, isFront) * radial;
    const finalZ = bodyZ + edgeBlend * edgeArmZ;
    return isFront ? finalZ : -finalZ;
  }

  // Physically proportional square UV box so uploaded graphics render at true 1:1 aspect ratio
  const torsoHeight = yShoulderNeck - yBottom;
  const uvHalfSpan = Math.max(chestHalfW, torsoHeight * 0.5);
  const uvCenterY = (yBottom + yShoulderNeck) * 0.5;

  function createTorsoPanel(isFront) {
    const segU = 68;
    const segV = 76;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const s = u * 2 - 1;

        const roughY = THREE.MathUtils.lerp(yBottom, yShoulderNeck, v);
        const approxX = s * halfWidthAtY(roughY);
        const topY = topProfileY(approxX, isFront);
        const y = THREE.MathUtils.lerp(yBottom, topY, v);
        const hw = halfWidthAtY(y);
        const x = s * hw;
        const z = torsoZ(x, y, isFront);

        positions.push(x, y, z);

        // True 1:1 meter-to-UV projection centered on torso
        let uvX = 0.5 + x / (uvHalfSpan * 2);
        if (!isFront) uvX = 1 - uvX;
        const uvY = 0.5 + (y - uvCenterY) / (uvHalfSpan * 2);
        uvs.push(uvX, uvY);
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = (iv + 1) * (segU + 1) + iu;
        const d = c + 1;
        if (isFront) {
          indices.push(a, b, d, a, d, c);
        } else {
          indices.push(a, d, b, a, c, d);
        }
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  // Sleeve welded vertex-for-vertex around the torso's exact 3D armhole contour!
  function createSleeve(sideSign /* +1 right, -1 left */) {
    const segRing = 40;
    const segLen = 22;
    const sleeveLength = isOversized ? 0.25 : 0.195;
    const droopAngle = isOversized ? 0.52 : 0.62;

    const positions = [];
    const uvs = [];
    const indices = [];

    const armMidY = (yArmpit + yShoulderTip) * 0.5;
    const armHalfH = (yShoulderTip - yArmpit) * 0.5;

    for (let il = 0; il <= segLen; il++) {
      const isInnerLip = il >= segLen - 1;
      const effT = il === segLen ? 0.96 : il === segLen - 1 ? 1.0 : il / (segLen - 2);
      const clampedT = clamp(effT, 0, 1);

      const dirX = sideSign * Math.cos(droopAngle);
      const dirY = -Math.sin(droopAngle);
      const axialDist = clampedT * sleeveLength;

      const taper = THREE.MathUtils.lerp(1.0, isOversized ? 0.84 : 0.74, clampedT);
      const lipShrink = isInnerLip ? (il === segLen ? 0.94 : 0.985) : 1.0;

      for (let ir = 0; ir <= segRing; ir++) {
        const theta = (ir / segRing) * Math.PI * 2;
        const cosT = Math.cos(theta); // +1 = top shoulder, -1 = armpit
        const sinT = Math.sin(theta); // +1 = front, -1 = back

        // Exact point on torso armhole seam at t=0
        const rootY = armMidY + cosT * armHalfH;
        const rootX = sideSign * halfWidthAtY(rootY);
        const rootZ = sinT * Math.sqrt(Math.max(0, 1 - cosT * cosT)) * armOpeningZ;

        // Cuff cross-section rotated smoothly perpendicular to sleeve axis
        const cuffCenterX = sideSign * ((halfWidthAtY(armMidY)) ) + dirX * sleeveLength;
        const cuffCenterY = armMidY + dirY * sleeveLength;

        const cuffLocalY = cosT * armHalfH * taper * lipShrink;
        const cuffLocalZ = sinT * armOpeningZ * taper * lipShrink;
        const cuffX = cuffCenterX - sideSign * cuffLocalY * Math.sin(droopAngle) * 0.65;
        const cuffY = cuffCenterY + cuffLocalY * Math.cos(droopAngle) * 0.88;
        const cuffZ = cuffLocalZ;

        // Smooth blend from exact welded armhole root (t=0) to angled cuff (t=1)
        const blend = smoothstep(0, 1, clampedT);
        const underDrape = Math.max(0, -cosT) * 0.009 * clampedT;
        const fabricRipple =
          Math.sin(theta * 4 + clampedT * 5) * 0.0025 * Math.sin(clampedT * Math.PI);

        const px = THREE.MathUtils.lerp(rootX, cuffX, blend);
        const py = THREE.MathUtils.lerp(rootY, cuffY, blend) - underDrape;
        const pz = THREE.MathUtils.lerp(rootZ, cuffZ, blend) + fabricRipple;

        positions.push(px, py, pz);
        uvs.push(ir / segRing, clampedT);
      }
    }

    for (let il = 0; il < segLen; il++) {
      for (let ir = 0; ir < segRing; ir++) {
        const a = il * (segRing + 1) + ir;
        const b = a + 1;
        const c = (il + 1) * (segRing + 1) + ir;
        const d = c + 1;
        if (sideSign > 0) {
          indices.push(a, c, d, a, d, b);
        } else {
          indices.push(a, d, c, a, b, d);
        }
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  function createCollarRib() {
    const segRing = 72;
    const segProfile = 10;
    const collarHeight = isOversized ? 0.022 : 0.019;
    const collarThick = 0.0065;

    const positions = [];
    const uvs = [];
    const indices = [];

    for (let ir = 0; ir <= segRing; ir++) {
      const phi = (ir / segRing) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      const x = cosP * neckHalfW;
      const isFront = sinP >= 0;
      const baseTopY = topProfileY(x, isFront);
      const baseZ = sinP * (isFront ? 0.072 : 0.068);

      for (let ip = 0; ip <= segProfile; ip++) {
        const pt = ip / segProfile;
        const angle = pt * Math.PI * 2;
        const radOut = Math.cos(angle) * collarThick;
        const radUp = Math.sin(angle) * collarHeight * 0.5;
        const rib = Math.sin(phi * 48) * 0.0007;

        positions.push(
          x + cosP * (radOut + rib),
          baseTopY + collarHeight * 0.35 + radUp,
          baseZ + sinP * (radOut + rib)
        );
        uvs.push(ir / segRing, pt);
      }
    }

    for (let ir = 0; ir < segRing; ir++) {
      for (let ip = 0; ip < segProfile; ip++) {
        const a = ir * (segProfile + 1) + ip;
        const b = a + 1;
        const c = (ir + 1) * (segProfile + 1) + ip;
        const d = c + 1;
        indices.push(a, c, d, a, d, b);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  function createInnerNeckBacking() {
    const segRing = 48;
    const segV = 12;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iv = 0; iv <= segV; iv++) {
      const t = iv / segV;
      for (let ir = 0; ir <= segRing; ir++) {
        const phi = (ir / segRing) * Math.PI * 2;
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);
        const isFront = sinP >= 0;
        const x = cosP * neckHalfW * (1 + t * 0.35);
        const rimY = topProfileY(cosP * neckHalfW, isFront);
        const y = rimY - t * 0.19;
        const z = sinP * (isFront ? 0.068 : 0.064) * (1 - t * 0.35);

        positions.push(x, y, z);
        uvs.push(ir / segRing, t);
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let ir = 0; ir < segRing; ir++) {
        const a = iv * (segRing + 1) + ir;
        const b = a + 1;
        const c = (iv + 1) * (segRing + 1) + ir;
        const d = c + 1;
        indices.push(a, d, c, a, b, d);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  function createHemLip() {
    const segRing = 64;
    const segProf = 4;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let ir = 0; ir <= segRing; ir++) {
      const phi = (ir / segRing) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      const isFront = sinP >= 0;
      const x = cosP * hemHalfW;
      const z = torsoZ(x, yBottom, isFront);

      for (let ip = 0; ip <= segProf; ip++) {
        const pt = ip / segProf;
        const angle = pt * Math.PI * 2;
        const shrink = Math.cos(angle) * 0.004;
        const dy = Math.sin(angle) * 0.004;
        positions.push(x - cosP * shrink, yBottom + dy, z - sinP * shrink);
        uvs.push(ir / segRing, pt);
      }
    }

    for (let ir = 0; ir < segRing; ir++) {
      for (let ip = 0; ip < segProf; ip++) {
        const a = ir * (segProf + 1) + ip;
        const b = a + 1;
        const c = (ir + 1) * (segProf + 1) + ip;
        const d = c + 1;
        indices.push(a, c, d, a, d, b);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  const scene = new THREE.Scene();

  const frontMat = new THREE.MeshStandardMaterial({
    name: 'FrontFabric',
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const backMat = new THREE.MeshStandardMaterial({
    name: 'BackFabric',
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const bodyMat = new THREE.MeshStandardMaterial({
    name: 'BodyFabric',
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const innerMat = new THREE.MeshStandardMaterial({
    name: 'InnerFabric',
    color: 0xd8d8d8,
    roughness: 0.94,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const frontMesh = new THREE.Mesh(createTorsoPanel(true), frontMat);
  frontMesh.name = 'FrontPanel';

  const backMesh = new THREE.Mesh(createTorsoPanel(false), backMat);
  backMesh.name = 'BackPanel';

  const leftSleeveMesh = new THREE.Mesh(createSleeve(-1), bodyMat);
  leftSleeveMesh.name = 'LeftSleeve';

  const rightSleeveMesh = new THREE.Mesh(createSleeve(1), bodyMat);
  rightSleeveMesh.name = 'RightSleeve';

  const collarMesh = new THREE.Mesh(createCollarRib(), bodyMat);
  collarMesh.name = 'CollarRib';

  const hemMesh = new THREE.Mesh(createHemLip(), bodyMat);
  hemMesh.name = 'HemLip';

  const innerNeckMesh = new THREE.Mesh(createInnerNeckBacking(), innerMat);
  innerNeckMesh.name = 'InnerNeckBacking';

  scene.add(
    frontMesh,
    backMesh,
    leftSleeveMesh,
    rightSleeveMesh,
    collarMesh,
    hemMesh,
    innerNeckMesh
  );

  return scene;
}

for (const fit of ['oversized', 'regular']) {
  const scene = buildTShirtScene(fit);
  const glbBuffer = exportSceneToGLB(scene);
  const outPath = join(OUT_DIR, `tshirt-${fit}.glb`);
  writeFileSync(outPath, glbBuffer);
  console.log(`Generated ${outPath} (${(glbBuffer.byteLength / 1024).toFixed(1)} KB)`);
}
