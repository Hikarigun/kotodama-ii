import { PT_BR_N5, type CuratedGlossaryItem } from './ptBrN5';
import { PT_BR_N4 } from './ptBrN4';
import { PT_BR_N3_PRIORITY } from './ptBrN3Priority';
import { isCorruptedText } from './textUtils';

export type { CuratedGlossaryItem };
export { PT_BR_KANJI_CURATED, sanitizeKanjiPtGlosses } from './ptBrKanji';
export { extractSemanticTokens, isCorruptedText } from './textUtils';

const COMBINED_BY_KEY = new Map<string, CuratedGlossaryItem>();
const COMBINED_BY_EXPR = new Map<string, CuratedGlossaryItem>();

function registerMap(source: Record<string, CuratedGlossaryItem>, overwrite: boolean) {
  for (const [key, value] of Object.entries(source)) {
    if (overwrite || !COMBINED_BY_KEY.has(key)) {
      COMBINED_BY_KEY.set(key, value);
    }
    const [expr] = key.split('|');
    if (expr && !COMBINED_BY_EXPR.has(expr)) {
      COMBINED_BY_EXPR.set(expr, value);
    }
  }
}

// Register priority: N5 > N4 > N3Priority for exact key lookup
registerMap(PT_BR_N3_PRIORITY, true);
registerMap(PT_BR_N4, true);
registerMap(PT_BR_N5, true);

export function lookupCuratedPtBr(
  expression: string,
  reading: string,
  isCounter = false,
): CuratedGlossaryItem | null {
  if (isCounter) {
    const counterHit = COMBINED_BY_KEY.get(`${expression}|${reading}_ctr`);
    if (counterHit) return counterHit;
  }
  const exact = COMBINED_BY_KEY.get(`${expression}|${reading}`);
  if (exact) return exact;
  if (expression === reading) {
    const readHit = COMBINED_BY_KEY.get(`${reading}|${reading}`);
    if (readHit) return readHit;
  }
  return null;
}

export function lookupCuratedPtBrFallbackExpr(expression: string): CuratedGlossaryItem | null {
  return COMBINED_BY_EXPR.get(expression) ?? null;
}

export function sanitizeEnglishGloss(rawGlosses: string[]): string {
  const cleaned: string[] = [];
  for (const g of rawGlosses) {
    let s = g.trim();
    if (!s || isCorruptedText(s)) continue;
    // Strip leading/trailing technical markers but keep informative short glosses
    s = s.replace(/\s+/g, ' ').trim();
    if (s.length > 64) {
      s = s.replace(/\s*\([^)]{16,}\)/g, '').trim();
    }
    if (!s || s.length > 72) continue;
    if (!cleaned.some((c) => c.toLowerCase() === s.toLowerCase())) {
      cleaned.push(s);
    }
    if (cleaned.length >= 2) break;
  }
  if (cleaned.length === 0) {
    const first = rawGlosses.find((g) => g.trim() && !isCorruptedText(g));
    return first ? first.trim().slice(0, 72) : '';
  }
  return cleaned.join(' / ');
}
