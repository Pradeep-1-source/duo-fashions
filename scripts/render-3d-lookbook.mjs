import http from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const OUT_DIR = join(ROOT, 'public', 'images');
mkdirSync(OUT_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.glb': 'model/gltf-binary',
  '.json': 'application/json',
  '.png': 'image/png',
};

const RENDER_HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>body { margin: 0; overflow: hidden; background: transparent; }</style>
<script type="importmap">
{
  "imports": {
    "three": "/node_modules/three/build/three.module.js",
    "three/addons/": "/node_modules/three/examples/jsm/"
  }
}
</script>
</head>
<body>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
window.__RENDER_ERR__ = null;
try {

const loader = new GLTFLoader();
const glbOversized = await loader.loadAsync('/public/models/tshirt-oversized.glb');
const glbRegular = await loader.loadAsync('/public/models/tshirt-regular.glb');

function createFabricMaps() {
  const size = 256;
  const nc = document.createElement('canvas');
  nc.width = size; nc.height = size;
  const nCtx = nc.getContext('2d');
  const nImg = nCtx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const ribX = Math.sin((x / size) * Math.PI * 64);
      const ribY = Math.cos((y / size) * Math.PI * 48 + ribX * 0.4);
      nImg.data[idx] = Math.round(128 + ribX * 16);
      nImg.data[idx + 1] = Math.round(128 + ribY * 12);
      nImg.data[idx + 2] = 248;
      nImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  const normalMap = new THREE.CanvasTexture(nc);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(10, 12);
  return normalMap;
}
const normalMap = createFabricMaps();

function drawGraphicCanvas(baseHex, printType) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle fabric weave
  ctx.save();
  ctx.globalAlpha = 0.03;
  for (let y = 0; y < 1024; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? '#000' : '#fff';
    ctx.fillRect(0, y, 1024, 1);
  }
  ctx.restore();

  const cx = 512, cy = 435;
  ctx.save();
  if (printType === 'coral-sun') {
    // Bold Midnight + Cream geometric sunburst print
    const grad = ctx.createLinearGradient(360, 290, 660, 580);
    grad.addColorStop(0, '#FFFDF8');
    grad.addColorStop(1, '#FDE68A');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy - 25, 110, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#111827';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(cx - 125, cy - 5 + i * 24, 250, 12);
    }
    ctx.fillStyle = '#FFFDF8';
    ctx.font = '700 38px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SOLARIS // 01', cx, cy + 130);
    ctx.font = '600 18px sans-serif';
    ctx.fillText('DUO FASHIONS STUDIO', cx, cy + 160);
  } else if (printType === 'cobalt-botanical') {
    ctx.strokeStyle = '#FFFDF8';
    ctx.lineWidth = 5;
    ctx.strokeRect(cx - 120, cy - 135, 240, 280);
    ctx.fillStyle = '#FF7854';
    ctx.beginPath(); ctx.arc(cx, cy - 20, 68, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#A78BFA';
    ctx.beginPath(); ctx.ellipse(cx - 40, cy + 25, 45, 22, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 40, cy + 25, 45, 22, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFDF8';
    ctx.font = '700 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ATELIER', cx, cy + 112);
  } else if (printType === 'lavender-aura') {
    const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 120);
    g.addColorStop(0, '#FF5A36');
    g.addColorStop(0.6, '#2563EB');
    g.addColorStop(1, 'rgba(37,99,235,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy - 10, 115, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = '700 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DUO // AURA', cx, cy + 135);
  } else if (printType === 'navy-wave') {
    ctx.lineWidth = 10;
    const colors = ['#FF5A36', '#A78BFA', '#38BDF8', '#FBBF24'];
    colors.forEach((col, i) => {
      ctx.strokeStyle = col;
      ctx.beginPath();
      for (let x = -135; x <= 135; x += 6) {
        const y = cy - 50 + i * 32 + Math.sin(x * 0.045 + i) * 22;
        if (x === -135) ctx.moveTo(cx + x, y);
        else ctx.lineTo(cx + x, y);
      }
      ctx.stroke();
    });
    ctx.fillStyle = '#FFFDF8';
    ctx.font = '700 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KINETIC WAVE', cx, cy + 125);
  } else if (printType === 'ivory-varsity') {
    ctx.fillStyle = '#2563EB';
    ctx.font = '800 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DUO', cx, cy - 45);
    ctx.fillStyle = '#FF5A36';
    ctx.fillRect(cx - 110, cy - 22, 220, 8);
    ctx.fillStyle = '#111827';
    ctx.font = '700 28px sans-serif';
    ctx.fillText('COLLEGIATE 26', cx, cy + 25);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy + 88, 36, 0, Math.PI * 2); ctx.stroke();
    ctx.font = '700 22px sans-serif';
    ctx.fillText('DF', cx, cy + 96);
  } else if (printType === 'mint-studio') {
    ctx.fillStyle = '#111827';
    ctx.beginPath(); ctx.roundRect(cx - 110, cy - 75, 220, 125, 24); ctx.fill();
    ctx.fillStyle = '#34D399';
    ctx.font = '700 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DUO LABS', cx, cy - 12);
    ctx.fillStyle = '#FFFDF8';
    ctx.font = '500 18px sans-serif';
    ctx.fillText('CREATIVE DIVISION', cx, cy + 22);
  } else if (printType === 'ochre-custom') {
    // Bold modern sticker collage aesthetic
    ctx.fillStyle = '#111827';
    ctx.beginPath(); ctx.arc(cx - 30, cy - 20, 78, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FF5A36';
    ctx.beginPath(); ctx.arc(cx + 45, cy + 20, 62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2563EB';
    ctx.beginPath(); ctx.roundRect(cx - 95, cy + 45, 190, 44, 22); ctx.fill();
    ctx.fillStyle = '#FFFDF8';
    ctx.font = '700 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CUSTOM 3D PRINT', cx, cy + 74);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function dressShirt(fit, colorHex, printType) {
  const src = fit === 'oversized' ? glbOversized.scene : glbRegular.scene;
  const clone = src.clone(true);
  const frontTex = drawGraphicCanvas(colorHex, printType);
  const backTex = drawGraphicCanvas(colorHex, printType);

  const fMat = new THREE.MeshStandardMaterial({ map: frontTex, normalMap, normalScale: new THREE.Vector2(0.32, 0.32), roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide });
  const bMat = new THREE.MeshStandardMaterial({ map: backTex, normalMap, normalScale: new THREE.Vector2(0.32, 0.32), roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide });
  const bodyMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(colorHex), normalMap, normalScale: new THREE.Vector2(0.32, 0.32), roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide });
  const innerMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(colorHex).multiplyScalar(0.55), roughness: 0.96, side: THREE.DoubleSide });

  clone.traverse((o) => {
    if (o.isMesh) {
      if (o.name === 'FrontPanel') o.material = fMat;
      else if (o.name === 'BackPanel') o.material = bMat;
      else if (o.name === 'InnerNeckBacking') o.material = innerMat;
      else o.material = bodyMat;
    }
  });
  return clone;
}

window.renderShot = (spec) => {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(spec.width, spec.height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();

  // Gradient background canvas texture
  const bgC = document.createElement('canvas');
  bgC.width = 512; bgC.height = 512;
  const bctx = bgC.getContext('2d');
  const g = bctx.createRadialGradient(256, 210, 20, 256, 256, 360);
  g.addColorStop(0, spec.bgInner);
  g.addColorStop(1, spec.bgOuter);
  bctx.fillStyle = g;
  bctx.fillRect(0, 0, 512, 512);
  const bgTex = new THREE.CanvasTexture(bgC);
  bgTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = bgTex;

  scene.add(new THREE.AmbientLight(0xffffff, 0.85));
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d0c8, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.55);
  key.position.set(2.5, 3.2, 2.8);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xfff5eb, 0.9);
  rim.position.set(-2.5, 1.8, -2.2);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(34, spec.width / spec.height, 0.1, 30);
  camera.position.set(...spec.camPos);
  camera.lookAt(...(spec.lookAt || [0, 0.02, 0]));

  for (const item of spec.shirts) {
    const shirt = dressShirt(item.fit, item.color, item.print);
    shirt.scale.setScalar(item.scale || 1.32);
    shirt.position.set(...(item.pos || [0, 0.02, 0]));
    shirt.rotation.set(...(item.rot || [0, 0, 0]));
    scene.add(shirt);
  }

  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  renderer.dispose();
  return url;
};
window.__RENDER_READY__ = true;
} catch (err) {
  window.__RENDER_ERR__ = String(err && err.stack || err);
}
</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  console.log('REQ:', urlPath);
  if (urlPath === '/render.html') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(RENDER_HTML);
    return;
  }
  const filePath = join(ROOT, urlPath);
  try {
    const data = readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    console.error('404:', urlPath);
    res.writeHead(404);
    res.end('Not found');
  }
});

await new Promise((resolve) => server.listen(4199, '127.0.0.1', resolve));

const userDataDir = mkdtempSync(join(tmpdir(), 'df-render-'));
const edgeProc = spawn(
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  [
    '--headless=new',
    '--remote-debugging-port=9344',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    'about:blank',
  ],
  { stdio: 'ignore' }
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getWsUrl() {
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch('http://127.0.0.1:9344/json/list');
      const list = await r.json();
      const page = list.find((p) => p.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error('Edge CDP failed');
}

try {
  const wsUrl = await getWsUrl();
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) reject(new Error(m.error.message));
      else resolve(m.result);
    } else if (m.method === 'Runtime.exceptionThrown') {
      console.error('PAGE EXCEPTION:', JSON.stringify(m.params.exceptionDetails));
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      console.error('CONSOLE ERR:', m.params.args.map((a) => a.value || a.description).join(' '));
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const cid = ++id;
      pending.set(cid, { resolve, reject });
      ws.send(JSON.stringify({ id: cid, method, params }));
    });
  const evalJs = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result?.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url: 'http://127.0.0.1:4199/render.html' });

  let ready = false;
  for (let i = 0; i < 40; i++) {
    const err = await evalJs('window.__RENDER_ERR__');
    if (err) throw new Error('Render script error: ' + err);
    if (await evalJs('Boolean(window.__RENDER_READY__)')) {
      ready = true;
      break;
    }
    await sleep(250);
  }
  if (!ready) throw new Error('Render page did not become ready');

  const shots = [
    { file: 'tee-coral-print.png', width: 900, height: 1080, bgInner: '#FFF5F0', bgOuter: '#FFD9CC', camPos: [0.35, 0.08, 1.95], shirts: [{ fit: 'oversized', color: '#FF5A36', print: 'coral-sun', rot: [0, -0.18, 0] }] },
    { file: 'tee-cobalt-print.png', width: 900, height: 1080, bgInner: '#F4F7FF', bgOuter: '#D5E3FF', camPos: [-0.35, 0.08, 1.92], shirts: [{ fit: 'regular', color: '#2563EB', print: 'cobalt-botanical', rot: [0, 0.18, 0] }] },
    { file: 'tee-lavender-print.png', width: 900, height: 1080, bgInner: '#F9F6FF', bgOuter: '#E4D8FE', camPos: [0.3, 0.06, 1.95], shirts: [{ fit: 'oversized', color: '#A78BFA', print: 'lavender-aura', rot: [0, -0.15, 0] }] },
    { file: 'tee-navy-wave.png', width: 900, height: 1080, bgInner: '#FFF9EE', bgOuter: '#FFE4B8', camPos: [-0.3, 0.08, 1.95], shirts: [{ fit: 'oversized', color: '#111827', print: 'navy-wave', rot: [0, 0.16, 0] }] },
    { file: 'tee-ivory-varsity.png', width: 900, height: 1080, bgInner: '#F2FBF6', bgOuter: '#CCF0DC', camPos: [0.28, 0.08, 1.95], shirts: [{ fit: 'oversized', color: '#FAF7F0', print: 'ivory-varsity', rot: [0, -0.14, 0] }] },
    { file: 'tee-mint-studio.png', width: 900, height: 1080, bgInner: '#FFF4FA', bgOuter: '#FAD4EA', camPos: [-0.25, 0.06, 1.90], shirts: [{ fit: 'regular', color: '#34D399', print: 'mint-studio', rot: [0, 0.14, 0] }] },
    { file: 'tee-ochre-custom.png', width: 900, height: 1080, bgInner: '#F2FAFF', bgOuter: '#CCE8FF', camPos: [0.32, 0.08, 1.95], shirts: [{ fit: 'oversized', color: '#F59E0B', print: 'ochre-custom', rot: [0, -0.16, 0] }] },
    {
      file: 'hero-studio-trio.png',
      width: 1200,
      height: 980,
      bgInner: '#FFF8F0',
      bgOuter: '#F6E5D8',
      camPos: [0, 0.12, 2.55],
      lookAt: [0, 0.02, 0],
      shirts: [
        { fit: 'oversized', color: '#2563EB', print: 'cobalt-botanical', scale: 1.15, pos: [-0.72, -0.02, -0.22], rot: [0, 0.32, 0] },
        { fit: 'oversized', color: '#A78BFA', print: 'lavender-aura', scale: 1.15, pos: [0.72, -0.02, -0.22], rot: [0, -0.32, 0] },
        { fit: 'oversized', color: '#FF5A36', print: 'coral-sun', scale: 1.30, pos: [0, 0.04, 0.18], rot: [0, 0.04, 0] },
      ],
    },
  ];

  for (const s of shots) {
    const dataUrl = await evalJs(`window.renderShot(${JSON.stringify(s)})`);
    const base64 = dataUrl.split(',')[1];
    writeFileSync(join(OUT_DIR, s.file), Buffer.from(base64, 'base64'));
    console.log(`Rendered public/images/${s.file}`);
  }
} finally {
  edgeProc.kill();
  server.close();
  try { rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}
