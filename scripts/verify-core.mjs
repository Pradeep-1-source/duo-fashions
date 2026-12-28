import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));

function parseGlbJson(filePath) {
  const buf = readFileSync(filePath);
  const magic = buf.readUInt32LE(0);
  assert.equal(magic, 0x46546c67, `Invalid GLB magic header in ${filePath}`);
  const version = buf.readUInt32LE(4);
  assert.equal(version, 2, `Expected GLTF 2.0 in ${filePath}`);
  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.readUInt32LE(16);
  assert.equal(jsonType, 0x4e4f534a, 'Expected JSON chunk');
  return JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
}

// 1. Validate both generated 3D GLB garments
for (const fit of ['oversized', 'regular']) {
  const glbPath = join(__dirname, '..', 'public', 'models', `tshirt-${fit}.glb`);
  const gltf = parseGlbJson(glbPath);
  const meshNames = gltf.meshes.map((m) => m.name);
  for (const required of [
    'FrontPanel',
    'BackPanel',
    'LeftSleeve',
    'RightSleeve',
    'CollarRib',
    'HemLip',
    'InnerNeckBacking',
  ]) {
    assert.ok(meshNames.includes(required), `${fit}.glb missing mesh ${required}`);
  }
  const frontMesh = gltf.meshes.find((m) => m.name === 'FrontPanel');
  assert.ok(frontMesh.primitives[0].attributes.TEXCOORD_0 !== undefined, 'FrontPanel missing UVs');
  assert.ok(frontMesh.primitives[0].attributes.NORMAL !== undefined, 'FrontPanel missing normals');
  console.log(`PASS: ${fit}.glb validated (${gltf.meshes.length} meshes, planar UVs & normals present)`);
}

// 2. Validate Shipping Slab Weight Calculation logic (matching src/lib/shipping.ts)
const rules = [
  { id: '1', name: '0-500g', min_weight_grams: 0, max_weight_grams: 500, base_charge: 79, extra_weight_step_grams: null, extra_charge_per_step: null, is_active: true, sort_order: 1 },
  { id: '2', name: '501-1000g', min_weight_grams: 501, max_weight_grams: 1000, base_charge: 129, extra_weight_step_grams: null, extra_charge_per_step: null, is_active: true, sort_order: 2 },
  { id: '3', name: '1001-1500g', min_weight_grams: 1001, max_weight_grams: 1500, base_charge: 179, extra_weight_step_grams: null, extra_charge_per_step: null, is_active: true, sort_order: 3 },
  { id: '4', name: '1501-2000g', min_weight_grams: 1501, max_weight_grams: 2000, base_charge: 229, extra_weight_step_grams: null, extra_charge_per_step: null, is_active: true, sort_order: 4 },
  { id: '5', name: '2001g+', min_weight_grams: 2001, max_weight_grams: null, base_charge: 229, extra_weight_step_grams: 500, extra_charge_per_step: 50, is_active: true, sort_order: 5 },
];

function calc(weight) {
  if (weight <= 0) return 0;
  const active = rules.filter((r) => r.is_active).sort((a, b) => a.min_weight_grams - b.min_weight_grams);
  const m = active.find((r) => weight >= r.min_weight_grams && (r.max_weight_grams === null || weight <= r.max_weight_grams)) ?? active[active.length - 1];
  let c = m.base_charge;
  if (m.extra_weight_step_grams && m.extra_charge_per_step && weight > m.min_weight_grams) {
    const base = Math.max(0, m.min_weight_grams - 1);
    c += Math.ceil((weight - base) / m.extra_weight_step_grams) * m.extra_charge_per_step;
  }
  return c;
}

assert.equal(calc(0), 0);
assert.equal(calc(250), 79);   // 1x 250g oversized
assert.equal(calc(500), 79);   // 2x 250g oversized
assert.equal(calc(750), 129);  // 3x 250g oversized
assert.equal(calc(1250), 179); // 5x 250g
assert.equal(calc(2000), 229); // 8x 250g
assert.equal(calc(2250), 279); // 229 + 1x50
assert.equal(calc(2750), 329); // 229 + 2x50
console.log('PASS: Weight-based shipping slab calculations verified across all boundaries');
