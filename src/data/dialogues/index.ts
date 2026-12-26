import type { DialogueScene } from './types';
import { DIALOGUES_ACT1 } from './act1';
import { DIALOGUES_ACT2 } from './act2';
import { DIALOGUES_ACT3 } from './act3';

export type { DialogueLine, DialogueScene, DialogueToken } from './types';
export { DIALOGUES_ACT1 } from './act1';
export { DIALOGUES_ACT2 } from './act2';
export { DIALOGUES_ACT3 } from './act3';

/**
 * Complete 60 Graded Narrative Dialogues of KOTODAMA II (20 per Act across all 36 campaign regions).
 */
export const ALL_DIALOGUES: DialogueScene[] = [
  ...DIALOGUES_ACT1,
  ...DIALOGUES_ACT2,
  ...DIALOGUES_ACT3,
];
