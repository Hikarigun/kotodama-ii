export type InputMode = 'keyboard' | 'gamepad';

export type DualSenseButton =
  | 'CROSS'
  | 'CIRCLE'
  | 'SQUARE'
  | 'TRIANGLE'
  | 'L1'
  | 'R1'
  | 'CREATE'
  | 'OPTIONS'
  | 'DPAD_UP'
  | 'DPAD_DOWN'
  | 'DPAD_LEFT'
  | 'DPAD_RIGHT'
  | 'TOUCHPAD';

/**
 * Standard Gamepad API indices for PS5 DualSense.
 * IMPORTANT (SPEC §7): Triggers L2 (6) and R2 (7) are intentionally excluded and NEVER bound.
 */
export const DUALSENSE_BUTTON_INDEX: Record<DualSenseButton, number> = {
  CROSS: 0,
  CIRCLE: 1,
  SQUARE: 2,
  TRIANGLE: 3,
  L1: 4,
  R1: 5,
  CREATE: 8,
  OPTIONS: 9,
  DPAD_UP: 12,
  DPAD_DOWN: 13,
  DPAD_LEFT: 14,
  DPAD_RIGHT: 15,
  TOUCHPAD: 17,
};

export const FORBIDDEN_TRIGGER_INDICES = [6, 7] as const;

export type LogicalAction =
  | 'NAV_LEFT'
  | 'NAV_RIGHT'
  | 'NAV_UP'
  | 'NAV_DOWN'
  | 'CONFIRM'
  | 'CANCEL'
  | 'END_TURN'
  | 'INSPECT'
  | 'TAB_PREV'
  | 'TAB_NEXT'
  | 'ANSWER_1'
  | 'ANSWER_2'
  | 'ANSWER_3'
  | 'ANSWER_4'
  | 'REPEAT_AUDIO'
  | 'TOGGLE_FURIGANA'
  | 'MINE_WORD'
  | 'TOGGLE_HELP';

export interface GamepadEngineConfig {
  deadzone: number;
  initialRepeatDelayMs: number;
  repeatIntervalMs: number;
  hapticsEnabled: boolean;
}
