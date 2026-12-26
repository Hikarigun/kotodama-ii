import { describe, expect, it } from 'vitest';
import { quizValidator, normalizeOptionText } from '@/core/quizValidator';
import { ACHIEVEMENTS } from '@/data/achievements';
import { DIALOGUES_ACT1 } from '@/data/dialogues';
import { GRAMMAR_N5 } from '@/data/grammar';
import { createDefaultProfile } from '@/db/database';
import type { QuizQuestion } from '@/types/quiz';

describe('Phase 4 — Act I (JLPT N5): 50+ Curated Grammar, 20 Dialogues & Achievements', () => {
  it('provides >= 50 curated PT-BR N5 grammar structures spanning all 12 Act I regions with 0 validation errors', () => {
    expect(GRAMMAR_N5.length).toBeGreaterThanOrEqual(50);

    const ids = new Set<string>();
    const structureIds = new Set<string>();
    const coveredRegions = new Set<string>();
    const unlockedN5 = new Set(
      Array.from({ length: 12 }, (_, i) => `reg-${String(i + 1).padStart(2, '0')}`),
    );
    const seenAll = new Set(GRAMMAR_N5.map((g) => g.id));

    for (const g of GRAMMAR_N5) {
      expect(ids.has(g.id)).toBe(false);
      expect(structureIds.has(g.structureId)).toBe(false);
      ids.add(g.id);
      structureIds.add(g.structureId);
      coveredRegions.add(g.regionId);

      expect(g.jlpt).toBe(5);
      expect(unlockedN5.has(g.regionId)).toBe(true);
      expect(g.prompt).toContain('___');
      expect(g.distractors).toHaveLength(3);
      expect(g.whyRight.trim().length).toBeGreaterThan(10);

      // Every distractor must have a non-empty specific explanation and no duplicate option
      const normSet = new Set([normalizeOptionText(g.answer)]);
      for (const d of g.distractors) {
        expect(normSet.has(normalizeOptionText(d))).toBe(false);
        normSet.add(normalizeOptionText(d));
        expect(g.whyWrongByOption[d]?.trim().length ?? 0).toBeGreaterThan(10);
      }

      // Pass through strict quizValidator
      const question: QuizQuestion = {
        id: `test-${g.id}`,
        mode: 'grammar',
        itemKind: 'grammar',
        itemId: g.id,
        regionId: g.regionId,
        jlpt: 5,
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
        unlockedRegionIds: unlockedN5,
        seenItemIds: seenAll,
        quarantinedItemIds: new Set(),
      });
      expect(report.errors).toEqual([]);
      expect(report.valid).toBe(true);
    }

    expect(coveredRegions.size).toBe(12);
  });

  it('provides 20 graded Act I narrative dialogues spanning all 12 Act I regions with clickable tokens', () => {
    expect(DIALOGUES_ACT1).toHaveLength(20);
    const ids = new Set<string>();
    const regions = new Set<string>();

    for (const dlg of DIALOGUES_ACT1) {
      expect(ids.has(dlg.id)).toBe(false);
      ids.add(dlg.id);
      regions.add(dlg.regionId);
      expect(dlg.act).toBe(1);
      expect(dlg.jlpt).toBe(5);
      expect(dlg.lines.length).toBeGreaterThanOrEqual(2);

      for (const line of dlg.lines) {
        expect(line.jp.trim().length).toBeGreaterThan(2);
        expect(line.reading.trim().length).toBeGreaterThan(2);
        expect(line.pt.trim().length).toBeGreaterThan(2);
        expect(line.tokens.length).toBeGreaterThan(0);
      }
    }

    expect(regions.size).toBe(12);
  });

  it('evaluates all Dojo achievements cleanly', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(12);
    const profile = createDefaultProfile();
    for (const ach of ACHIEVEMENTS) {
      const val = ach.evaluateProgress({
        profile,
        srsItems: [],
        totalCorrect: 0,
        dojoSessionsCompleted: 0,
      });
      expect(Number.isFinite(val)).toBe(true);
      expect(val).toBeGreaterThanOrEqual(0);
    }
  });
});
