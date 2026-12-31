import assert from 'node:assert/strict';
import { StoryStateMachine, STATE_META } from '../src/story/StoryStateMachine.ts';
import { WorldLayout } from '../src/world/WorldLayout.ts';
import { clamp, damp, dampAngle, easeOutCubic, easeInOutCubic, easeOutBack } from '../src/core/Easing.ts';
import { PERSONALIZATION } from '../src/config/personalization.ts';
import { EXTERNAL_3D_ASSETS } from '../src/config/assetManifest.ts';

// Mock minimal browser localStorage for Node execution
const memStore = new Map<string, string>();
(globalThis as unknown as { window: unknown }).window = {
  localStorage: {
    getItem: (k: string) => memStore.get(k) ?? null,
    setItem: (k: string, v: string) => memStore.set(k, v),
    removeItem: (k: string) => memStore.delete(k),
  },
};

console.log('--- Runtime Unit Tests: StoryStateMachine, WorldLayout, Easing, Config ---');

// 1. Easing & math utilities
assert.equal(clamp(5, 0, 1), 1);
assert.equal(clamp(-2, 0, 1), 0);
assert.ok(damp(0, 10, 5, 0.016) > 0 && damp(0, 10, 5, 0.016) < 10);
assert.ok(Math.abs(dampAngle(Math.PI * 0.99, -Math.PI * 0.99, 10, 0.1)) > 2.5, 'dampAngle takes shortest wrap path');
assert.equal(easeOutCubic(0), 0);
assert.equal(easeOutCubic(1), 1);
assert.equal(easeInOutCubic(0.5), 0.5);
assert.ok(easeOutBack(0.7) > 0.95);

// 2. StoryStateMachine full journey + duplicate guard + persistence + replay reset
const sm = new StoryStateMachine();
assert.equal(sm.state, 'CH1_WAKE_DARK');
assert.equal(sm.chapterNumber, 1);

let transitionCount = 0;
sm.onChange(() => transitionCount++);

assert.equal(sm.transition('CH1_WAKE_DARK'), false, 'Duplicate transition without force must be ignored');
assert.equal(transitionCount, 0);

const journey = Object.keys(STATE_META) as Array<keyof typeof STATE_META>;
for (const st of journey.slice(1)) {
  assert.equal(sm.transition(st), true, `Should transition cleanly to ${st}`);
}
assert.equal(sm.state, 'CH11_FINALE');
assert.equal(sm.chapterNumber, 11);
assert.equal(sm.treeLit, true);
assert.equal(sm.archBloomed, true);
assert.equal(sm.hasBouquet, true);
assert.equal(sm.mailboxOpened, true);
assert.equal(sm.bloomedFlowers.size, 4);

// Verify saved progress round-trips cleanly
const loaded = sm.loadSavedProgress();
assert.ok(loaded !== null, 'Progress should persist to localStorage');
assert.equal(loaded.state, 'CH11_FINALE');
assert.equal(loaded.hasBouquet, true);

// Verify Replay cleanly resets every single environmental flag!
sm.resetForReplay();
assert.equal(sm.state, 'CH1_WAKE_DARK');
assert.equal(sm.chapterNumber, 1);
assert.equal(sm.treeLit, false);
assert.equal(sm.archBloomed, false);
assert.equal(sm.hasBouquet, false);
assert.equal(sm.mailboxOpened, false);
assert.equal(sm.bloomedFlowers.size, 0);
assert.equal(sm.secretsFound.size, 0);

// 3. WorldLayout spatial continuity & hand-holding spacing verification
const layout = new WorldLayout();
const orderedStops = [
  layout.T_START,
  layout.T_TREE,
  layout.T_ARCH_BEFORE,
  layout.T_ARCH_CENTER,
  layout.T_GARDEN,
  layout.T_POND,
  layout.T_MAILBOX,
];
for (let i = 1; i < orderedStops.length; i++) {
  assert.ok(orderedStops[i] > orderedStops[i - 1], `Waypoint ${i} must strictly advance along continuous path`);
}

for (let t = 0; t <= 1.0001; t += 0.1) {
  const couple = layout.getCouplePositionsAt(Math.min(1, t), 0.24);
  const separation = couple.girlfriendPos.distanceTo(couple.boyfriendPos);
  assert.ok(Math.abs(separation - 0.48) < 0.001, `Couple spacing must remain exact 0.48m along curves (got ${separation})`);
  assert.ok(Number.isFinite(couple.yaw), 'Yaw must be finite');
}

// 4. Personalization & 3D Asset Manifest completeness
assert.equal(PERSONALIZATION.flowerWhispers.length, 4);
assert.ok(PERSONALIZATION.letter.paragraphs.length >= 3);
assert.equal(EXTERNAL_3D_ASSETS.length, 6);

console.log('ALL RUNTIME LOGIC & SPATIAL CONTINUITY TESTS PASSED!');
