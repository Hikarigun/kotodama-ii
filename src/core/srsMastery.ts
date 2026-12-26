import type { JlptLevel } from '@/types/content';
import type { SrsItemKind, SrsItemRecord } from '@/types/save';
import type { ISrsMasteryEngine } from './contracts';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * Automatic Mastery percentage per SRS box (0..9 -> 0%..100%).
 * No manual Anki rating buttons (SPEC §2.5): mastery updates strictly from real battle/Dojo outcomes.
 */
export const BOX_MASTERY_PCT: readonly number[] = [0, 11, 22, 33, 44, 56, 67, 78, 89, 100];

/** Progressive review intervals in hours for boxes 0..9 */
export const BOX_INTERVAL_HOURS: readonly number[] = [0, 4, 12, 24, 72, 168, 336, 720, 1440, 2880];

export const MASTERED_MIN_BOX = 6; // >= 67% mastery hides furigana in 'unmastered' mode

export function getMasteryPctForBox(box: number): number {
  const clamped = Math.max(0, Math.min(9, Math.round(box)));
  return BOX_MASTERY_PCT[clamped] ?? 0;
}

export function createSrsRecord(params: {
  kind: SrsItemKind;
  itemId: string;
  regionId: string;
  jlpt: JlptLevel | 0;
  seen?: boolean;
  initialBox?: number;
  now?: number;
}): SrsItemRecord {
  const now = params.now ?? Date.now();
  const box = Math.max(0, Math.min(9, params.initialBox ?? 0));
  const intervalMs = (BOX_INTERVAL_HOURS[box] ?? 0) * HOUR_MS;
  return {
    id: `${params.kind}:${params.itemId}`,
    kind: params.kind,
    itemId: params.itemId,
    regionId: params.regionId,
    jlpt: params.jlpt,
    box,
    masteryPct: getMasteryPctForBox(box),
    seen: params.seen ?? true,
    introducedAt: now,
    correctCount: 0,
    wrongCount: 0,
    streak: 0,
    lapses: 0,
    lastReviewedAt: null,
    nextReviewAt: now + intervalMs,
  };
}

export const srsMasteryEngine: ISrsMasteryEngine = {
  recordOutcome(item: SrsItemRecord, isCorrect: boolean, now = Date.now()): SrsItemRecord {
    if (isCorrect) {
      const nextBox = Math.min(9, item.box + 1);
      const intervalMs = (BOX_INTERVAL_HOURS[nextBox] ?? 4) * HOUR_MS;
      return {
        ...item,
        seen: true,
        box: nextBox,
        masteryPct: getMasteryPctForBox(nextBox),
        correctCount: item.correctCount + 1,
        streak: item.streak + 1,
        lastReviewedAt: now,
        nextReviewAt: now + intervalMs,
      };
    }

    // Wrong answer: demote smoothly (harder drop from higher boxes) and schedule fast re-exposure
    const drop = item.box >= 4 ? 2 : 1;
    const nextBox = Math.max(0, item.box - drop);
    const retryDelayMs =
      nextBox === 0 ? 10 * 60 * 1000 : Math.round((BOX_INTERVAL_HOURS[nextBox] ?? 4) * 0.25 * HOUR_MS);

    return {
      ...item,
      seen: true,
      box: nextBox,
      masteryPct: getMasteryPctForBox(nextBox),
      wrongCount: item.wrongCount + 1,
      streak: 0,
      lapses: item.lapses + 1,
      lastReviewedAt: now,
      nextReviewAt: now + retryDelayMs,
    };
  },

  isDue(item: SrsItemRecord, now = Date.now()): boolean {
    return item.seen && item.nextReviewAt <= now;
  },

  isMastered(item: SrsItemRecord): boolean {
    return item.seen && item.box >= MASTERED_MIN_BOX;
  },

  isLeech(item: SrsItemRecord): boolean {
    const total = item.correctCount + item.wrongCount;
    if (item.lapses >= 5) return true;
    if (item.lapses >= 3 && total > 0 && item.wrongCount / total >= 0.35) return true;
    return false;
  },

  forecastNext7Days(items: SrsItemRecord[], now = Date.now()): number[] {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const day0Start = startOfToday.getTime();

    for (const item of items) {
      if (!item.seen) continue;
      if (item.nextReviewAt <= now) {
        counts[0] = (counts[0] ?? 0) + 1;
        continue;
      }
      const dayOffset = Math.floor((item.nextReviewAt - day0Start) / DAY_MS);
      if (dayOffset >= 0 && dayOffset < 7) {
        counts[dayOffset] = (counts[dayOffset] ?? 0) + 1;
      }
    }
    return counts;
  },
};

/**
 * Ranks seen SRS items for review / combat / Infinite Tower:
 * Leeches & overdue items come first, then low-box items, then oldest reviewed.
 */
export function prioritizeSrsItems(items: SrsItemRecord[], now = Date.now()): SrsItemRecord[] {
  return [...items]
    .filter((i) => i.seen)
    .sort((a, b) => {
      const dueA = srsMasteryEngine.isDue(a, now) ? 1 : 0;
      const dueB = srsMasteryEngine.isDue(b, now) ? 1 : 0;
      if (dueA !== dueB) return dueB - dueA;

      const leechA = srsMasteryEngine.isLeech(a) ? 1 : 0;
      const leechB = srsMasteryEngine.isLeech(b) ? 1 : 0;
      if (leechA !== leechB) return leechB - leechA;

      if (a.box !== b.box) return a.box - b.box;
      return a.nextReviewAt - b.nextReviewAt;
    });
}
