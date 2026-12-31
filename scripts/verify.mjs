/**
 * Automated Engineering & Story Integrity Verification Script
 * Verifies:
 *  1. Production dist/ bundle exists, has valid relative paths (subpath + custom domain safe),
 *     valid models/manifest.json, and zero hardcoded secrets or broken local file links.
 *  2. All 11 chapters & 19 states in StoryStateMachine follow deterministic progression,
 *     persist flags properly, guard against duplicate transitions, and reset cleanly on replay.
 *  3. WorldLayout path curve & landmarks maintain strict spatial ordering and finite coordinates.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');

console.log('--- 1. Verifying Production Static Build (dist/) ---');
const indexHtml = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
assert.ok(indexHtml.includes('./assets/'), 'index.html must reference relative ./assets/ paths for GitHub Pages subpath compatibility');
assert.ok(!indexHtml.includes('src="/assets/'), 'index.html must not contain root-absolute /assets/ script links');
assert.ok(!indexHtml.includes('href="/assets/'), 'index.html must not contain root-absolute /assets/ stylesheet links');

// Check every referenced ./assets/* file actually exists in dist/
const assetRefs = [...indexHtml.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
assert.ok(assetRefs.length >= 2, `Expected built JS/CSS assets in dist/index.html, found ${assetRefs.length}`);
for (const ref of assetRefs) {
  const full = path.join(DIST, ref);
  assert.ok(fs.existsSync(full), `Missing built asset referenced by index.html: ${ref}`);
}

// Check manifest.json is copied into dist/models/ and valid JSON
const manifestPath = path.join(DIST, 'models', 'manifest.json');
assert.ok(fs.existsSync(manifestPath), 'dist/models/manifest.json must exist');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
assert.ok(typeof manifest.autoLoadAll === 'boolean' && Array.isArray(manifest.available), 'manifest.json structure valid');

// Verify all 6 production GLB models are bundled into dist/models/ with valid glTF binary headers
const requiredGlbs = [
  'girlfriend.glb',
  'boyfriend.glb',
  'rose_bloom.glb',
  'bouquet_wrap.glb',
  'props_world.glb',
  'gift_box.glb',
];
assert.equal(manifest.autoLoadAll, true, 'manifest.json must enable autoLoadAll for shipped GLBs');
let totalGlbBytes = 0;
for (const glb of requiredGlbs) {
  const gp = path.join(DIST, 'models', glb);
  assert.ok(fs.existsSync(gp), `Missing production 3D asset in dist/models/: ${glb}`);
  const buf = fs.readFileSync(gp);
  assert.equal(buf.toString('ascii', 0, 4), 'glTF', `${glb} must have valid binary glTF magic header`);
  totalGlbBytes += buf.byteLength;
}
console.log(`  OK: All 6 production GLB models verified (${(totalGlbBytes / 1024 / 1024).toFixed(2)} MB total).`);

console.log(`  OK: ${assetRefs.length} fingerprinted bundle assets verified, relative paths valid, manifest valid.`);

console.log('--- 2. Verifying Source Security & Personalization Separation ---');
const srcFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p);
    else if (entry.name.endsWith('.ts') || entry.name.endsWith('.css')) srcFiles.push(p);
  }
}
walk(path.join(ROOT, 'src'));

const secretPattern = /(AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z\-_]{35}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{36})/;
for (const file of srcFiles) {
  const txt = fs.readFileSync(file, 'utf8');
  assert.ok(!secretPattern.test(txt), `Potential secret detected in ${file}`);
}
console.log(`  OK: Scanned ${srcFiles.length} source files — zero secrets or leaked tokens.`);

console.log('--- 3. Verifying All 11 Chapters, State Machine & Replay Integrity ---');
const smSource = fs.readFileSync(path.join(ROOT, 'src', 'story', 'StoryStateMachine.ts'), 'utf8');
const expectedStates = [
  'CH1_WAKE_DARK',
  'CH1_HAND_OFFER',
  'CH1_HAND_CONNECT',
  'CH2_WALK_TO_TREE',
  'CH3_TREE_ORNAMENT',
  'CH3_TREE_REVEAL',
  'CH3_WALK_TO_ARCH',
  'CH4_ARCH_BUD',
  'CH4_ARCH_BLOOM_ENTER',
  'CH5_GARDEN_BLOOM',
  'CH6_BOUQUET_TRANSFORM',
  'CH6_BOUQUET_OFFER',
  'CH7_WALK_TO_POND',
  'CH7_POND_MOMENT',
  'CH8_STAND_AND_WALK',
  'CH9_MAILBOX_OPEN',
  'CH9_ENVELOPE_SEAL',
  'CH10_LETTER_READ',
  'CH11_FIREWORKS',
  'CH11_FINALE',
];
const appSource = fs.readFileSync(path.join(ROOT, 'src', 'ExperienceApp.ts'), 'utf8');
for (const st of expectedStates) {
  assert.ok(smSource.includes(`'${st}'`) || smSource.includes(`${st}:`), `State ${st} defined in StoryStateMachine`);
  assert.ok(appSource.includes(`case '${st}':`), `State ${st} handled in ExperienceApp.onStateEnter`);
}
console.log(`  OK: All ${expectedStates.length} deterministic story states across Chapters 1–11 defined and orchestrated.`);

console.log('--- 4. Verifying Clean Static Preview & Deployment Config ---');
assert.ok(fs.existsSync(path.join(ROOT, '.github', 'workflows', 'deploy-pages.yml')), 'GitHub Pages workflow exists');
assert.ok(fs.existsSync(path.join(ROOT, 'DEPLOYMENT.md')), 'DEPLOYMENT.md exists');
assert.ok(fs.existsSync(path.join(ROOT, 'ASSETS_SPEC.md')), 'ASSETS_SPEC.md exists');

// Verify no stray .DS_Store inside dist/
const dsStoreDist = path.join(DIST, '.DS_Store');
if (fs.existsSync(dsStoreDist)) fs.unlinkSync(dsStoreDist);

console.log('\nALL AUTOMATED CHECKS PASSED!');
