import { describe, expect, it } from 'vitest';
import { quizValidator, normalizeOptionText } from '@/core/quizValidator';
import {
  ALL_DIALOGUES,
  DIALOGUES_ACT1,
  DIALOGUES_ACT2,
  DIALOGUES_ACT3,
} from '@/data/dialogues';
import {
  ALL_GRAMMAR_TEMPLATES,
  GRAMMAR_N3,
  GRAMMAR_N4,
  GRAMMAR_N5,
} from '@/data/grammar';
import type { QuizQuestion } from '@/types/quiz';

describe('Phase 4 — Act III (JLPT N3): 50+ Curated Grammar (150+ Total) & 20 Final Dialogues (60 Total)', () => {
  it('provides >= 50 curated PT-BR N3 grammar structures spanning all 12 Act III regions with 0 validation errors', () => {
    expect(GRAMMAR_N3.length).toBeGreaterThanOrEqual(50);

    const ids = new Set<string>();
    const structureIds = new Set<string>();
    const coveredRegions = new Set<string>();
    const unlockedN3 = new Set(
      Array.from({ length: 12 }, (_, i) => `reg-${String(i + 25).padStart(2, '0')}`),
    );
    const seenAll = new Set(GRAMMAR_N3.map((g) => g.id));

    for (const g of GRAMMAR_N3) {
      expect(ids.has(g.id)).toBe(false);
      expect(structureIds.has(g.structureId)).toBe(false);
      ids.add(g.id);
      structureIds.add(g.structureId);
      coveredRegions.add(g.regionId);

      expect(g.jlpt).toBe(3);
      expect(unlockedN3.has(g.regionId)).toBe(true);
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
        jlpt: 3,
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
        unlockedRegionIds: unlockedN3,
        seenItemIds: seenAll,
        quarantinedItemIds: new Set(),
      });
      expect(report.errors).toEqual([]);
      expect(report.valid).toBe(true);
    }

    expect(coveredRegions.size).toBe(12);
  });

  it('reaches >= 150 unique curated grammar structures across all 36 regions (N5 + N4 + N3) with zero ID/structureId collisions', () => {
    expect(ALL_GRAMMAR_TEMPLATES.length).toBeGreaterThanOrEqual(150);
    expect(ALL_GRAMMAR_TEMPLATES.length).toBe(
      GRAMMAR_N5.length + GRAMMAR_N4.length + GRAMMAR_N3.length,
    );

    const allIds = new Set<string>();
    const allStructures = new Set<string>();
    const allRegions = new Set<string>();

    for (const g of ALL_GRAMMAR_TEMPLATES) {
      expect(allIds.has(g.id)).toBe(false);
      expect(allStructures.has(g.structureId)).toBe(false);
      allIds.add(g.id);
      allStructures.add(g.structureId);
      allRegions.add(g.regionId);
    }

    expect(allRegions.size).toBe(36);
  });

  it('provides 20 final Act III narrative dialogues (60 total across 36 regions) with lossless clickable tokenization', () => {
    expect(DIALOGUES_ACT3).toHaveLength(20);
    expect(ALL_DIALOGUES).toHaveLength(60);
    expect(ALL_DIALOGUES.length).toBe(
      DIALOGUES_ACT1.length + DIALOGUES_ACT2.length + DIALOGUES_ACT3.length,
    );

    const ids = new Set<string>();
    const regions = new Set<string>();
    const expectedRegions = new Set(
      Array.from({ length: 12 }, (_, i) => `reg-${String(i + 25).padStart(2, '0')}`),
    );
    const orders = new Set<number>();

    for (const dlg of DIALOGUES_ACT3) {
      expect(ids.has(dlg.id)).toBe(false);
      ids.add(dlg.id);
      expect(expectedRegions.has(dlg.regionId)).toBe(true);
      regions.add(dlg.regionId);
      expect(dlg.act).toBe(3);
      expect(dlg.jlpt).toBe(3);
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
        expect(line.tokens.map((t) => t.surface).join('').replace(/\s+/g, '')).toBe(
          line.jp.replace(/\s+/g, ''),
        );
      }
    }

    expect(regions.size).toBe(12);
    expect(orders.size).toBe(20);

    // Ensure all 60 dialogues across all 3 Acts have unique IDs and cover all 36 regions
    const allDialogueIds = new Set(ALL_DIALOGUES.map((d) => d.id));
    const allDialogueRegions = new Set(ALL_DIALOGUES.map((d) => d.regionId));
    expect(allDialogueIds.size).toBe(60);
    expect(allDialogueRegions.size).toBe(36);
  });
});
