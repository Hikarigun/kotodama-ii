import { describe, expect, it } from 'vitest';
import {
  CONJUGATION_CLASS_LABELS_PT,
  formatConjugationClassPt,
  formatPosPt,
  formatQuizModePt,
  POS_LABELS_PT,
  QUIZ_MODE_LABELS_PT,
} from '@/core/labels';
import type { CanonicalPos, ConjugationClass } from '@/types/content';
import type { QuizMode } from '@/types/quiz';

describe('Localização PT-BR centralizada (src/core/labels.ts)', () => {
  it('traduz todas as classes gramaticais canônicas sem vazar tags em inglês', () => {
    const allPos: CanonicalPos[] = [
      'noun',
      'verb',
      'adj-i',
      'adj-na',
      'adverb',
      'expression',
      'pronoun',
      'particle',
      'counter',
      'conjunction',
      'other',
    ];
    for (const pos of allPos) {
      const label = formatPosPt(pos);
      expect(label).toBeTruthy();
      expect(label.toLowerCase()).not.toBe(pos);
      expect(POS_LABELS_PT[pos]).toBe(label);
    }
    expect(formatPosPt('noun')).toBe('Substantivo');
    expect(formatPosPt('verb')).toBe('Verbo');
    expect(formatPosPt('adj-i')).toBe('Adjetivo い');
    expect(formatPosPt('adj-na')).toBe('Adjetivo な');
    expect(formatPosPt('adverb')).toBe('Advérbio');
    expect(formatPosPt('prefix')).toBe('Prefixo');
    expect(formatPosPt('suffix')).toBe('Sufixo');
    expect(formatPosPt('other')).toBe('Outro');
  });

  it('traduz todos os modos de quiz para PT-BR', () => {
    const modes: QuizMode[] = [
      'meaning',
      'reverse',
      'reading',
      'kanji',
      'grammar',
      'verb',
      'assemble',
      'listen',
      'type',
    ];
    for (const m of modes) {
      const label = formatQuizModePt(m);
      expect(label).toBeTruthy();
      if (m !== 'kanji') {
        expect(label.toLowerCase()).not.toBe(m);
      }
      expect(QUIZ_MODE_LABELS_PT[m]).toBe(label);
    }
  });

  it('traduz todas as classes de conjugação verbal/adjetival para PT-BR', () => {
    const classes: ConjugationClass[] = ['godan', 'ichidan', 'suru', 'kuru', 'i-adj', 'na-adj'];
    for (const c of classes) {
      const label = formatConjugationClassPt(c);
      expect(label).toBeTruthy();
      expect(CONJUGATION_CLASS_LABELS_PT[c]).toBe(label);
    }
    expect(formatConjugationClassPt('i-adj')).toBe('Adjetivo い');
    expect(formatConjugationClassPt('na-adj')).toBe('Adjetivo な');
  });
});
