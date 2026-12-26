import type { CanonicalPos, ConjugationClass } from '@/types/content';
import type { QuizMode } from '@/types/quiz';

/**
 * Centralized PT-BR labels for internal POS tags, conjugation classes, and quiz modes.
 * Zero raw English tags (`noun`, `verb`, `adj-na`, `meaning`, `reverse`, etc.) in the UI.
 */
export const POS_LABELS_PT: Record<CanonicalPos | 'prefix' | 'suffix', string> = {
  noun: 'Substantivo',
  verb: 'Verbo',
  'adj-i': 'Adjetivo い',
  'adj-na': 'Adjetivo な',
  adverb: 'Advérbio',
  pronoun: 'Pronome',
  expression: 'Expressão',
  particle: 'Partícula',
  conjunction: 'Conjunção',
  counter: 'Contador',
  prefix: 'Prefixo',
  suffix: 'Sufixo',
  other: 'Outro',
};

export function formatPosPt(pos: string | undefined | null): string {
  if (!pos) return 'Outro';
  const key = pos.toLowerCase() as keyof typeof POS_LABELS_PT;
  return POS_LABELS_PT[key] ?? 'Outro';
}

export const QUIZ_MODE_LABELS_PT: Record<QuizMode, string> = {
  meaning: 'Significado',
  reverse: 'Reverso',
  reading: 'Leitura',
  kanji: 'Kanji',
  grammar: 'Gramática',
  verb: 'Conjugação',
  assemble: 'Montagem',
  listen: 'Escuta',
  type: 'Escrita',
};

export function formatQuizModePt(mode: QuizMode | string): string {
  return QUIZ_MODE_LABELS_PT[mode as QuizMode] ?? mode;
}

export const CONJUGATION_CLASS_LABELS_PT: Record<ConjugationClass, string> = {
  godan: 'Verbo Godan',
  ichidan: 'Verbo Ichidan',
  suru: 'Composto する',
  kuru: 'Irregular 来る',
  'i-adj': 'Adjetivo い',
  'na-adj': 'Adjetivo な',
};

export function formatConjugationClassPt(
  cls: ConjugationClass | string,
  isGodanRuException = false,
): string {
  if (isGodanRuException && cls === 'godan') return 'Godan -る';
  return CONJUGATION_CLASS_LABELS_PT[cls as ConjugationClass] ?? cls;
}
