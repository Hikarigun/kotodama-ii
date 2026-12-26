import type { JlptLevel } from '@/types/content';

/**
 * Curated grammar question template (SPEC §2).
 * NEVER uses random distractors: every item declares exact prompt, answer,
 * 3 unambiguously wrong distractors, whyRight, and whyWrongByOption.
 */
export interface GrammarQuestionTemplate {
  id: string;
  structureId: string;
  pattern: string;
  title: string;
  jlpt: JlptLevel;
  regionId: string;
  explanationPt: string;
  prompt: string;
  promptReading: string;
  translationPt: string;
  answer: string;
  distractors: [string, string, string];
  whyRight: string;
  whyWrongByOption: Record<string, string>;
}
