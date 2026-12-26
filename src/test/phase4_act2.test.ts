import { describe, expect, it } from 'vitest';
import { quizValidator, normalizeOptionText } from '@/core/quizValidator';
import { ALL_DIALOGUES, DIALOGUES_ACT1, DIALOGUES_ACT2 } from '@/data/dialogues';
import { ALL_GRAMMAR_TEMPLATES, GRAMMAR_N4, GRAMMAR_N5 } from '@/data/grammar';
import type { QuizQuestion } from '@/types/quiz';

describe('Phase 4 — Act II (JLPT N4): 50+ Curated Grammar & 20 Narrative Dialogues', () => {
  it('provides >= 50 curated PT-BR N4 grammar structures spanning all 12 Act II regions with 0 validation errors', () => {
    expect(GRAMMAR_N4.length).toBeGreaterThanOrEqual(50);

    const ids = new Set<string>();
    const structureIds = new Set<string>();
    const coveredRegions = new Set<string>();
    const unlockedN4 = new Set(
      Array.from({ length: 12 }, (_, i) => `reg-${String(i + 13).padStart(2, '0')}`),
    );
    const seenAll = new Set(GRAMMAR_N4.map((g) => g.id));

    for (const g of GRAMMAR_N4) {
      expect(ids.has(g.id)).toBe(false);
      expect(structureIds.has(g.structureId)).toBe(false);
      ids.add(g.id);
      structureIds.add(g.structureId);
      coveredRegions.add(g.regionId);

      expect(g.jlpt).toBe(4);
      expect(unlockedN4.has(g.regionId)).toBe(true);
      expect(g.prompt).toContain('___');
      expect(g.promptReading.trim().length).toBeGreaterThan(4);
      expect(g.translationPt.trim().length).toBeGreaterThan(4);
      expect(g.explanationPt.trim().length).toBeGreaterThan(10);
      expect(g.distractors).toHaveLength(3);
      expect(g.whyRight.trim().length).toBeGreaterThan(10);

      // Every distractor must be unique after normalization and have a specific PT-BR explanation
      const normSet = new Set([normalizeOptionText(g.answer)]);
      for (const d of g.distractors) {
        expect(normSet.has(normalizeOptionText(d))).toBe(false);
        normSet.add(normalizeOptionText(d));
        expect(g.whyWrongByOption[d]?.trim().length ?? 0).toBeGreaterThan(10);
      }

      // Validate through strict quizValidator
      const question: QuizQuestion = {
        id: `test-${g.id}`,
        mode: 'grammar',
        itemKind: 'grammar',
        itemId: g.id,
        regionId: g.regionId,
        jlpt: 4,
        prompt: `${g.prompt}\n(${g.translationPt})`,
        promptReading: g.promptReading,
        options: [
          { id: `${g.id}-a`, label: g.answer, isCorrect: true },
          ...g.distractors.map((d, idx) => ({
            id: `${g.id}-d${idx}`,
            label: d,
            isCorrect: false,
          })),
        ],
        correctAnswer: g.answer,
        whyRight: g.whyRight,
        whyWrongByOption: g.whyWrongByOption,
      };

      const report = quizValidator.validate(question, {
        unlockedRegionIds: unlockedN4,
        seenItemIds: seenAll,
        quarantinedItemIds: new Set(),
      });
      expect(report.errors).toEqual([]);
      expect(report.valid).toBe(true);
    }

    expect(coveredRegions.size).toBe(12);
  });

  it('has zero ID or structureId collisions across Act I (N5), Act II (N4), and N3 templates', () => {
    const allIds = new Set<string>();
    const allStructures = new Set<string>();
    for (const g of ALL_GRAMMAR_TEMPLATES) {
      expect(allIds.has(g.id)).toBe(false);
      expect(allStructures.has(g.structureId)).toBe(false);
      allIds.add(g.id);
      allStructures.add(g.structureId);
    }
    expect(GRAMMAR_N5.length + GRAMMAR_N4.length).toBeGreaterThanOrEqual(100);
    expect(ALL_GRAMMAR_TEMPLATES.length).toBeGreaterThanOrEqual(112);
  });

  it('provides 20 graded Act II narrative dialogues spanning all 12 Act II regions with clickable tokens', () => {
    expect(DIALOGUES_ACT2).toHaveLength(20);
    expect(ALL_DIALOGUES.length).toBeGreaterThanOrEqual(
      DIALOGUES_ACT1.length + DIALOGUES_ACT2.length,
    );

    const ids = new Set<string>();
    const regions = new Set<string>();
    const expectedRegions = new Set(
      Array.from({ length: 12 }, (_, i) => `reg-${String(i + 13).padStart(2, '0')}`),
    );
    const orders = new Set<number>();

    for (const dlg of DIALOGUES_ACT2) {
      expect(ids.has(dlg.id)).toBe(false);
      ids.add(dlg.id);
      expect(expectedRegions.has(dlg.regionId)).toBe(true);
      regions.add(dlg.regionId);
      expect(dlg.act).toBe(2);
      expect(dlg.jlpt).toBe(4);
      expect(dlg.orderInAct).toBeGreaterThanOrEqual(1);
      expect(dlg.orderInAct).toBeLessThanOrEqual(20);
      orders.add(dlg.orderInAct);
      expect(dlg.title.trim().length).toBeGreaterThan(3);
      expect(dlg.jpTitle.trim().length).toBeGreaterThan(1);
      expect(dlg.summaryPt.trim().length).toBeGreaterThan(10);
      expect(dlg.grammarFocus.trim().length).toBeGreaterThan(1);
      expect(dlg.lines.length).toBeGreaterThanOrEqual(2);

      for (const line of dlg.lines) {
        expect(line.jp.trim().length).toBeGreaterThan(2);
        expect(line.reading.trim().length).toBeGreaterThan(2);
        expect(line.pt.trim().length).toBeGreaterThan(2);
        expect(line.tokens.length).toBeGreaterThan(0);
        // Lossless full-sentence tokenization ready for Phase 5's clickable popup dictionary
        expect(line.tokens.map((t) => t.surface).join('').replace(/\s+/g, '')).toBe(
          line.jp.replace(/\s+/g, ''),
        );
      }
    }

    expect(regions.size).toBe(12);
    expect(orders.size).toBe(20);
  });
});
