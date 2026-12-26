import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveDataUrl } from '@/core/dataLoader';
import {
  DEFAULT_GAMEPAD_CONFIG,
  DualSenseEngine,
  mapButtonToAction,
  type GamepadContext,
  type GamepadSnapshot,
} from '@/core/gamepad';
import { DATASET_CACHE_NAME } from '@/core/offlinePwa';
import { FORBIDDEN_TRIGGER_INDICES, type LogicalAction } from '@/types/input';

function makePad(pressed: number[]): GamepadSnapshot {
  return {
    id: 'DualSense Wireless Controller',
    connected: true,
    buttons: Array.from({ length: 18 }, (_, i) => ({
      pressed: pressed.includes(i),
      value: pressed.includes(i) ? 1 : 0,
    })),
    axes: [0, 0, 0, 0],
  };
}

describe('Phase 7 — Final PWA Offline Calibration & Full DualSense QA Matrix', () => {
  it('resolves dataset URLs cleanly for both root and subpath PWA deployments', () => {
    expect(resolveDataUrl('manifest.json')).toMatch(/\/data\/manifest\.json$/);
    expect(resolveDataUrl('/dict/index.json')).toMatch(/\/data\/dict\/index\.json$/);
    expect(DATASET_CACHE_NAME).toBe('kotodama-datasets-v1');
  });

  it('verifies PWA Workbox offline config and lazy manualChunks in vite.config.ts', () => {
    const viteCfg = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf-8');
    expect(viteCfg).toContain('VitePWA');
    expect(viteCfg).toContain("handler: 'CacheFirst'");
    expect(viteCfg).toContain('kotodama-datasets-v1');
    expect(viteCfg).toContain('manualChunks');
    expect(viteCfg).toContain("start_url: './'");
    expect(viteCfg).toContain("scope: './'");

    const appTsx = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
    expect(appTsx).toContain('lazy(');
    expect(appTsx).toContain('<Suspense');
  });

  it('calibrates every DualSense context (Face-Buttons, JRPG, Assemble/Kana, Archive, Combat) with ZERO L2/R2 usage', () => {
    const contexts: GamepadContext[] = [
      'combat',
      'quiz-face',
      'quiz-jrpg',
      'quiz-feedback',
      'assemble',
      'archive',
    ];

    // 1. Face-Button quiz layout (△=1, □=2, ○=3, ✕=4, L1=audio, R1=furigana, Options=cancel)
    expect(mapButtonToAction('TRIANGLE', 'quiz-face')).toBe('ANSWER_1');
    expect(mapButtonToAction('SQUARE', 'quiz-face')).toBe('ANSWER_2');
    expect(mapButtonToAction('CIRCLE', 'quiz-face')).toBe('ANSWER_3');
    expect(mapButtonToAction('CROSS', 'quiz-face')).toBe('ANSWER_4');
    expect(mapButtonToAction('L1', 'quiz-face')).toBe('REPEAT_AUDIO');
    expect(mapButtonToAction('R1', 'quiz-face')).toBe('TOGGLE_FURIGANA');
    expect(mapButtonToAction('OPTIONS', 'quiz-face')).toBe('CANCEL');

    // 2. Classic JRPG quiz layout (D-Pad + ✕ confirm, □ audio, △ furigana, ○ cancel)
    expect(mapButtonToAction('DPAD_DOWN', 'quiz-jrpg')).toBe('NAV_DOWN');
    expect(mapButtonToAction('CROSS', 'quiz-jrpg')).toBe('CONFIRM');
    expect(mapButtonToAction('SQUARE', 'quiz-jrpg')).toBe('REPEAT_AUDIO');
    expect(mapButtonToAction('TRIANGLE', 'quiz-jrpg')).toBe('TOGGLE_FURIGANA');
    expect(mapButtonToAction('CIRCLE', 'quiz-jrpg')).toBe('CANCEL');

    // 3. Assemble & Kana Blocks (D-Pad + ✕ pick, ○ undo, R1 submit, L1 audio)
    expect(mapButtonToAction('DPAD_RIGHT', 'assemble')).toBe('NAV_RIGHT');
    expect(mapButtonToAction('CROSS', 'assemble')).toBe('CONFIRM');
    expect(mapButtonToAction('CIRCLE', 'assemble')).toBe('CANCEL');
    expect(mapButtonToAction('R1', 'assemble')).toBe('END_TURN');
    expect(mapButtonToAction('L1', 'assemble')).toBe('REPEAT_AUDIO');

    // 4. Archive & Offline Reader (D-Pad nav, ✕ popup, ○ close, □ audio, △ furigana, Create/Touchpad mine, L1/R1 tabs)
    expect(mapButtonToAction('CROSS', 'archive')).toBe('CONFIRM');
    expect(mapButtonToAction('CIRCLE', 'archive')).toBe('CANCEL');
    expect(mapButtonToAction('SQUARE', 'archive')).toBe('REPEAT_AUDIO');
    expect(mapButtonToAction('TRIANGLE', 'archive')).toBe('TOGGLE_FURIGANA');
    expect(mapButtonToAction('CREATE', 'archive')).toBe('MINE_WORD');
    expect(mapButtonToAction('TOUCHPAD', 'archive')).toBe('MINE_WORD');
    expect(mapButtonToAction('L1', 'archive')).toBe('TAB_PREV');
    expect(mapButtonToAction('R1', 'archive')).toBe('TAB_NEXT');

    // 5. Exhaustive zero-trigger verification: L2 (6) and R2 (7) NEVER emit any action in any context
    const emitted: LogicalAction[] = [];
    const engine = new DualSenseEngine({
      getGamepads: () => [makePad([...FORBIDDEN_TRIGGER_INDICES])],
      now: () => 500,
    });
    engine.start(
      DEFAULT_GAMEPAD_CONFIG,
      (a) => emitted.push(a),
      () => {},
    );
    for (const ctx of contexts) {
      engine.setContext(ctx);
      expect(engine.pollOnce(500)).toEqual([]);
    }
    expect(emitted).toEqual([]);
    engine.stop();
  });
});
