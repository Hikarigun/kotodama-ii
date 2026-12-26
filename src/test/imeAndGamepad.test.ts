import { describe, expect, it, vi } from 'vitest';
import {
  checkTypedAnswer,
  flushRomajiToHiragana,
  imeEngine,
  splitIntoMoras,
} from '@/core/ime';
import {
  DEFAULT_GAMEPAD_CONFIG,
  DualSenseEngine,
  mapButtonToAction,
  type GamepadSnapshot,
} from '@/core/gamepad';
import { DUALSENSE_BUTTON_INDEX, FORBIDDEN_TRIGGER_INDICES, type LogicalAction } from '@/types/input';

function makePad(pressedIndices: number[] = [], axes: number[] = [0, 0, 0, 0]): GamepadSnapshot {
  const buttons = Array.from({ length: 18 }, (_, i) => ({
    pressed: pressedIndices.includes(i),
    value: pressedIndices.includes(i) ? 1 : 0,
  }));
  return {
    id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
    connected: true,
    buttons,
    axes,
    vibrationActuator: {
      playEffect: vi.fn().mockResolvedValue('complete'),
    },
  };
}

describe('Internal IME Romaji -> Kana & DualSense Kana Blocks (SPEC §7.2)', () => {
  it('converts digraphs, sokuon, and syllabic n cleanly', () => {
    expect(imeEngine.romajiToHiragana('konnichiha')).toBe('こんにちは');
    expect(imeEngine.romajiToHiragana('minna')).toBe('みんな');
    expect(imeEngine.romajiToHiragana("ten'inn")).toBe('てんいん');
    expect(flushRomajiToHiragana("ten'in")).toBe('てんいん');
    expect(imeEngine.romajiToHiragana('gakkou')).toBe('がっこう');
    expect(imeEngine.romajiToHiragana('chotto')).toBe('ちょっと');
    expect(imeEngine.romajiToHiragana('matcha')).toBe('まっちゃ');
    expect(imeEngine.romajiToHiragana('shashin')).toBe('しゃしn');
    expect(flushRomajiToHiragana('shashin')).toBe('しゃしん');
    expect(imeEngine.romajiToHiragana('nihonngo')).toBe('にほんご');
    expect(imeEngine.romajiToKatakana('ko-hi-')).toBe('コーヒー');
    expect(checkTypedAnswer('nihon', ['にほん', '日本'])).toBe(true);
    expect(checkTypedAnswer('gakkou', ['がっこう', '学校'])).toBe(true);
  });

  it('splits moras cleanly and builds valid DualSense kana blocks', () => {
    expect(splitIntoMoras('きょうしつ')).toEqual(['きょ', 'う', 'し', 'つ']);
    const blocks = imeEngine.buildDualSenseKanaBlocks('きょうしつ');
    expect(blocks.length).toBeGreaterThanOrEqual(8);
    for (const mora of ['きょ', 'う', 'し', 'つ']) {
      expect(blocks).toContain(mora);
    }
  });
});

describe('PS5 DualSense Engine — Zero Triggers L2/R2 (SPEC §7)', () => {
  it('strictly ignores triggers L2 (index 6) and R2 (index 7) in every context', () => {
    let pad = makePad([6, 7]);
    const actions: LogicalAction[] = [];
    const modes: string[] = [];

    const engine = new DualSenseEngine({
      getGamepads: () => [pad],
      now: () => 1000,
    });
    engine.start(
      DEFAULT_GAMEPAD_CONFIG,
      (a) => actions.push(a),
      (m) => modes.push(m),
    );

    for (const ctx of ['combat', 'quiz-face', 'quiz-jrpg', 'quiz-feedback', 'assemble', 'archive'] as const) {
      engine.setContext(ctx);
      engine.pollOnce(1000);
    }

    expect(actions).toEqual([]);
    expect(modes).toEqual([]); // L2/R2 don't even trigger mode switching!
    for (const idx of FORBIDDEN_TRIGGER_INDICES) {
      expect(Object.values(DUALSENSE_BUTTON_INDEX)).not.toContain(idx);
    }
    engine.stop();
  });

  it('maps Face-Button quiz layout (△□○✕) and JRPG alternative cleanly', () => {
    expect(mapButtonToAction('TRIANGLE', 'quiz-face')).toBe('ANSWER_1');
    expect(mapButtonToAction('SQUARE', 'quiz-face')).toBe('ANSWER_2');
    expect(mapButtonToAction('CIRCLE', 'quiz-face')).toBe('ANSWER_3');
    expect(mapButtonToAction('CROSS', 'quiz-face')).toBe('ANSWER_4');
    expect(mapButtonToAction('L1', 'quiz-face')).toBe('REPEAT_AUDIO');
    expect(mapButtonToAction('R1', 'quiz-face')).toBe('TOGGLE_FURIGANA');

    expect(mapButtonToAction('CROSS', 'quiz-jrpg')).toBe('CONFIRM');
    expect(mapButtonToAction('SQUARE', 'quiz-jrpg')).toBe('REPEAT_AUDIO');
    expect(mapButtonToAction('TRIANGLE', 'quiz-jrpg')).toBe('TOGGLE_FURIGANA');
    expect(mapButtonToAction('CIRCLE', 'quiz-jrpg')).toBe('CANCEL');

    expect(mapButtonToAction('CREATE', 'archive')).toBe('MINE_WORD');
    expect(mapButtonToAction('TOUCHPAD', 'archive')).toBe('MINE_WORD');
  });

  it('enforces deadzone 0.28, repeat delay 300ms / 105ms, right stick scroll, and haptics', () => {
    let pad = makePad([], [0.2, 0, 0, 0]); // below deadzone 0.28
    let time = 0;
    const actions: LogicalAction[] = [];
    const scrollDeltas: number[] = [];

    const engine = new DualSenseEngine({
      getGamepads: () => [pad],
      now: () => time,
    });
    engine.setRightStickScrollListener((d) => scrollDeltas.push(d));
    engine.start(DEFAULT_GAMEPAD_CONFIG, (a) => actions.push(a), () => {});

    // Inside deadzone -> no action
    engine.pollOnce(0);
    expect(actions).toEqual([]);

    // Push Left Stick right (> 0.28) at t=100 -> immediate 1st NAV_RIGHT
    pad = makePad([], [0.85, 0, 0, 0.5]);
    time = 100;
    engine.pollOnce(time);
    expect(actions).toEqual(['NAV_RIGHT']);
    expect(scrollDeltas).toHaveLength(1);

    // Hold at t=350 (250ms < 300ms initial delay) -> no repeat yet
    time = 350;
    engine.pollOnce(time);
    expect(actions).toEqual(['NAV_RIGHT']);

    // Hold at t=410 (310ms >= 300ms) -> 2nd NAV_RIGHT
    time = 410;
    engine.pollOnce(time);
    expect(actions).toEqual(['NAV_RIGHT', 'NAV_RIGHT']);

    // Hold at t=520 (110ms >= 105ms continuous interval) -> 3rd NAV_RIGHT
    time = 520;
    engine.pollOnce(time);
    expect(actions).toEqual(['NAV_RIGHT', 'NAV_RIGHT', 'NAV_RIGHT']);

    // Haptics call invokes vibrationActuator cleanly
    engine.pulseHaptic(0.5, 45);
    expect(pad.vibrationActuator?.playEffect).toHaveBeenCalledTimes(1);

    engine.stop();
  });
});
