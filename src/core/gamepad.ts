import {
  DUALSENSE_BUTTON_INDEX,
  FORBIDDEN_TRIGGER_INDICES,
  type DualSenseButton,
  type GamepadEngineConfig,
  type InputMode,
  type LogicalAction,
} from '@/types/input';
import type { IGamepadEngine } from './contracts';

export type GamepadContext =
  | 'combat'
  | 'quiz-face'
  | 'quiz-jrpg'
  | 'quiz-feedback'
  | 'assemble'
  | 'archive';

export interface GamepadSnapshotButton {
  pressed: boolean;
  value?: number;
}

export interface GamepadSnapshot {
  id: string;
  connected: boolean;
  buttons: ReadonlyArray<GamepadSnapshotButton>;
  axes: ReadonlyArray<number>;
  vibrationActuator?: {
    playEffect?: (
      type: 'dual-rumble',
      params?: { duration?: number; strongMagnitude?: number; weakMagnitude?: number },
    ) => Promise<unknown>;
  };
}

export const DEFAULT_GAMEPAD_CONFIG: GamepadEngineConfig = {
  deadzone: 0.28,
  initialRepeatDelayMs: 300,
  repeatIntervalMs: 105,
  hapticsEnabled: true,
};

const FORBIDDEN_SET = new Set<number>(FORBIDDEN_TRIGGER_INDICES);

/**
 * Pure mapping from DualSense button + UI context to LogicalAction (SPEC §7.2).
 * NEVER binds triggers L2 (6) or R2 (7).
 */
export function mapButtonToAction(
  button: DualSenseButton,
  context: GamepadContext,
): LogicalAction | null {
  if (button === 'DPAD_LEFT') return 'NAV_LEFT';
  if (button === 'DPAD_RIGHT') return 'NAV_RIGHT';
  if (button === 'DPAD_UP') return 'NAV_UP';
  if (button === 'DPAD_DOWN') return 'NAV_DOWN';

  if (button === 'OPTIONS') {
    return context === 'quiz-face' ? 'CANCEL' : 'TOGGLE_HELP';
  }

  switch (context) {
    case 'combat':
      if (button === 'CROSS') return 'CONFIRM';
      if (button === 'TRIANGLE') return 'END_TURN';
      if (button === 'SQUARE') return 'INSPECT';
      if (button === 'CIRCLE') return 'CANCEL';
      if (button === 'L1') return 'TAB_PREV';
      if (button === 'R1') return 'TAB_NEXT';
      return null;

    case 'quiz-face':
      // SPEC §7.2 Default Face-Button Layout: △=1 (top), □=2 (left), ○=3 (right), ✕=4 (bottom)
      if (button === 'TRIANGLE') return 'ANSWER_1';
      if (button === 'SQUARE') return 'ANSWER_2';
      if (button === 'CIRCLE') return 'ANSWER_3';
      if (button === 'CROSS') return 'ANSWER_4';
      if (button === 'L1') return 'REPEAT_AUDIO';
      if (button === 'R1') return 'TOGGLE_FURIGANA';
      return null;

    case 'quiz-jrpg':
      // SPEC §7.2 Alternative Classic JRPG Menu: D-Pad + ✕ confirm, □ audio, △ furigana, ○ cancel
      if (button === 'CROSS') return 'CONFIRM';
      if (button === 'SQUARE') return 'REPEAT_AUDIO';
      if (button === 'TRIANGLE') return 'TOGGLE_FURIGANA';
      if (button === 'CIRCLE') return 'CANCEL';
      return null;

    case 'quiz-feedback':
      if (button === 'CROSS') return 'CONFIRM';
      if (button === 'L1') return 'REPEAT_AUDIO';
      if (button === 'CIRCLE') return 'CANCEL';
      return null;

    case 'assemble':
      // SPEC §7.2 Sentence Assembly / Type Kana Blocks: D-Pad + ✕ pick, ○ undo, R1 submit, L1 audio
      if (button === 'CROSS') return 'CONFIRM';
      if (button === 'CIRCLE') return 'CANCEL';
      if (button === 'R1') return 'END_TURN';
      if (button === 'L1') return 'REPEAT_AUDIO';
      return null;

    case 'archive':
      // SPEC §7.2 Archive / Dialogues: D-Pad navigate, ✕ dictionary, ○ close, □ audio, △ furigana, Create/Touchpad mine, L1/R1 tabs
      if (button === 'CROSS') return 'CONFIRM';
      if (button === 'CIRCLE') return 'CANCEL';
      if (button === 'SQUARE') return 'REPEAT_AUDIO';
      if (button === 'TRIANGLE') return 'TOGGLE_FURIGANA';
      if (button === 'CREATE' || button === 'TOUCHPAD') return 'MINE_WORD';
      if (button === 'L1') return 'TAB_PREV';
      if (button === 'R1') return 'TAB_NEXT';
      return null;
  }
}

const REPEATABLE_ACTIONS = new Set<LogicalAction>([
  'NAV_LEFT',
  'NAV_RIGHT',
  'NAV_UP',
  'NAV_DOWN',
]);

interface HoldState {
  pressedSince: number;
  lastEmittedAt: number;
}

export class DualSenseEngine implements IGamepadEngine {
  private config: GamepadEngineConfig = { ...DEFAULT_GAMEPAD_CONFIG };
  private context: GamepadContext = 'combat';
  private inputMode: InputMode = 'keyboard';
  private connected = false;
  private rafId: number | null = null;
  private holdStates = new Map<string, HoldState>();
  private onAction: ((action: LogicalAction) => void) | null = null;
  private onInputModeChange: ((mode: InputMode) => void) | null = null;
  private onConnectionChange: ((connected: boolean, padId: string | null) => void) | null = null;
  private onRightStickScroll: ((deltaY: number) => void) | null = null;
  private readonly getGamepadsFn: () => ReadonlyArray<GamepadSnapshot | null>;
  private readonly nowFn: () => number;

  constructor(deps?: {
    getGamepads?: () => ReadonlyArray<GamepadSnapshot | null>;
    now?: () => number;
  }) {
    this.getGamepadsFn =
      deps?.getGamepads ??
      (() => (typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []));
    this.nowFn = deps?.now ?? (() => performance.now());
  }

  setContext(context: GamepadContext): void {
    this.context = context;
  }

  getContext(): GamepadContext {
    return this.context;
  }

  setConfig(patch: Partial<GamepadEngineConfig>): void {
    this.config = { ...this.config, ...patch };
  }

  setConnectionListener(cb: ((connected: boolean, padId: string | null) => void) | null): void {
    this.onConnectionChange = cb;
  }

  setRightStickScrollListener(cb: ((deltaY: number) => void) | null): void {
    this.onRightStickScroll = cb;
  }

  notifyKeyboardInput(): void {
    if (this.inputMode !== 'keyboard') {
      this.inputMode = 'keyboard';
      this.onInputModeChange?.('keyboard');
    }
  }

  private activateGamepadMode(): void {
    if (this.inputMode !== 'gamepad') {
      this.inputMode = 'gamepad';
      this.onInputModeChange?.('gamepad');
    }
  }

  start(
    config: GamepadEngineConfig,
    onAction: (action: LogicalAction) => void,
    onInputModeChange: (mode: InputMode) => void,
  ): void {
    this.config = { ...DEFAULT_GAMEPAD_CONFIG, ...config };
    this.onAction = onAction;
    this.onInputModeChange = onInputModeChange;
    this.stop();

    if (typeof requestAnimationFrame === 'function') {
      const tick = () => {
        this.pollOnce(this.nowFn());
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }
  }

  stop(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.holdStates.clear();
  }

  /**
   * Executes one deterministic polling frame (also callable directly in unit tests).
   */
  pollOnce(now = this.nowFn()): LogicalAction[] {
    const pads = this.getGamepadsFn();
    const pad = pads.find((p): p is GamepadSnapshot => Boolean(p && p.connected));

    if (!pad) {
      if (this.connected) {
        this.connected = false;
        this.onConnectionChange?.(false, null);
      }
      this.holdStates.clear();
      return [];
    }

    if (!this.connected) {
      this.connected = true;
      this.onConnectionChange?.(true, pad.id);
    }

    const activeSignals = new Map<string, LogicalAction>();
    const deadzone = this.config.deadzone;

    // 1. Check all allowed DualSense buttons — explicitly skip forbidden trigger indices 6 (L2) and 7 (R2)
    for (const [btnName, index] of Object.entries(DUALSENSE_BUTTON_INDEX) as Array<
      [DualSenseButton, number]
    >) {
      if (FORBIDDEN_SET.has(index)) continue;
      const btn = pad.buttons[index];
      if (btn && btn.pressed) {
        this.activateGamepadMode();
        const action = mapButtonToAction(btnName, this.context);
        if (action) {
          activeSignals.set(`btn:${btnName}`, action);
        }
      }
    }

    // 2. Left analog stick (axes 0 = X, 1 = Y) with deadzone 0.28
    const lx = pad.axes[0] ?? 0;
    const ly = pad.axes[1] ?? 0;
    if (Math.abs(lx) >= deadzone || Math.abs(ly) >= deadzone) {
      this.activateGamepadMode();
      if (Math.abs(lx) >= Math.abs(ly)) {
        activeSignals.set(lx < 0 ? 'axis:left' : 'axis:right', lx < 0 ? 'NAV_LEFT' : 'NAV_RIGHT');
      } else {
        activeSignals.set(ly < 0 ? 'axis:up' : 'axis:down', ly < 0 ? 'NAV_UP' : 'NAV_DOWN');
      }
    }

    // 3. Right analog stick vertical scroll (axis 3 = RY) for long texts in Archive/Dialogues
    const ry = pad.axes[3] ?? 0;
    if (Math.abs(ry) >= deadzone && this.onRightStickScroll) {
      this.activateGamepadMode();
      this.onRightStickScroll(ry * 16);
    }

    // 4. Release any held signals no longer active
    for (const key of Array.from(this.holdStates.keys())) {
      if (!activeSignals.has(key)) {
        this.holdStates.delete(key);
      }
    }

    // 5. Emit newly pressed signals & handle ergonomic repeat delay (300ms initial / 105ms continuous)
    const emitted: LogicalAction[] = [];
    for (const [key, action] of activeSignals.entries()) {
      const prev = this.holdStates.get(key);
      if (!prev) {
        this.holdStates.set(key, { pressedSince: now, lastEmittedAt: now });
        emitted.push(action);
        this.onAction?.(action);
      } else if (REPEATABLE_ACTIONS.has(action)) {
        const heldMs = now - prev.pressedSince;
        const sinceLastMs = now - prev.lastEmittedAt;
        if (
          heldMs >= this.config.initialRepeatDelayMs &&
          sinceLastMs >= this.config.repeatIntervalMs
        ) {
          prev.lastEmittedAt = now;
          emitted.push(action);
          this.onAction?.(action);
        }
      }
    }

    return emitted;
  }

  pulseHaptic(intensity: number, durationMs: number): void {
    if (!this.config.hapticsEnabled) return;
    const pad = this.getGamepadsFn().find((p): p is GamepadSnapshot => Boolean(p && p.connected));
    const actuator = pad?.vibrationActuator;
    if (!actuator?.playEffect) return;

    const clamped = Math.max(0, Math.min(1, intensity));
    void actuator
      .playEffect('dual-rumble', {
        duration: Math.max(15, Math.min(400, durationMs)),
        strongMagnitude: clamped,
        weakMagnitude: clamped * 0.65,
      })
      .catch(() => {
        // Ignore unsupported browser haptic calls cleanly
      });
  }
}

export const dualSenseEngine = new DualSenseEngine();
