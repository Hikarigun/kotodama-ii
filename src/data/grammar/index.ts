import type { GrammarQuestionTemplate } from './types';
import { GRAMMAR_N5 } from './n5';
import { GRAMMAR_N4 } from './n4';
import { GRAMMAR_N3 } from './n3';

export type { GrammarQuestionTemplate } from './types';
export { GRAMMAR_N5 } from './n5';
export { GRAMMAR_N4 } from './n4';
export { GRAMMAR_N3 } from './n3';

/**
 * Complete JLPT N5 → N3 Curated Grammar Bank:
 * - Act I  (JLPT N5 · reg-01..reg-12): 52 structures
 * - Act II (JLPT N4 · reg-13..reg-24): 52 structures
 * - Act III (JLPT N3 · reg-25..reg-36): 52 structures
 * Total: 156 curated PT-BR structures (exceeding SPEC §1 >= 150).
 */
export const SEED_GRAMMAR_N5: GrammarQuestionTemplate[] = GRAMMAR_N5;
export const SEED_GRAMMAR_N4: GrammarQuestionTemplate[] = GRAMMAR_N4;
export const SEED_GRAMMAR_N3: GrammarQuestionTemplate[] = GRAMMAR_N3;

export const ALL_GRAMMAR_TEMPLATES: GrammarQuestionTemplate[] = [
  ...GRAMMAR_N5,
  ...GRAMMAR_N4,
  ...GRAMMAR_N3,
];
