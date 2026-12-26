import { dataLoader, loadDictIndex } from '@/core/dataLoader';
import { flushRomajiToHiragana } from '@/core/ime';
import { srsMasteryEngine } from '@/core/srsMastery';
import type {
  DictEntry,
  DictIndex,
  KanjiEntry,
  SentenceEntry,
  VocabEntry,
} from '@/types/content';
import type { SrsItemRecord } from '@/types/save';
import type { FuriganaMode } from '@/types/theme';

const KANJI_RE = /[\u4E00-\u9FFF\u3400-\u4DBF]/;
const HIRAGANA_RE = /^[\u3040-\u309Fー]+$/;
const KATAKANA_RE = /^[\u30A0-\u30FFー]+$/;
const JP_CHAR_RE = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF\u3400-\u4DBFー]/;
const ASCII_ROMAJI_RE = /^[a-zA-Z'\-\s]+$/;

export function containsKanji(text: string): boolean {
  return KANJI_RE.test(text);
}

export function extractKanjiChars(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const ch of text) {
    if (KANJI_RE.test(ch) && !seen.has(ch)) {
      seen.add(ch);
      out.push(ch);
    }
  }
  return out;
}

const GODAN_I_TO_U: Record<string, string> = {
  い: 'う',
  き: 'く',
  ぎ: 'ぐ',
  し: 'す',
  ち: 'つ',
  に: 'ぬ',
  び: 'ぶ',
  み: 'む',
  り: 'る',
};

const GODAN_A_TO_U: Record<string, string> = {
  わ: 'う',
  か: 'く',
  が: 'ぐ',
  さ: 'す',
  た: 'つ',
  な: 'ぬ',
  ば: 'ぶ',
  ま: 'む',
  ら: 'る',
};

const GODAN_E_TO_U: Record<string, string> = {
  え: 'う',
  け: 'く',
  げ: 'ぐ',
  せ: 'す',
  て: 'つ',
  ね: 'ぬ',
  べ: 'ぶ',
  め: 'む',
  れ: 'る',
};

const GODAN_O_TO_U: Record<string, string> = {
  お: 'う',
  こ: 'く',
  ご: 'ぐ',
  そ: 'す',
  と: 'つ',
  の: 'ぬ',
  ぼ: 'ぶ',
  も: 'む',
  ろ: 'る',
};

/**
 * Generates candidate Japanese dictionary (base) forms from an inflected surface string.
 * Designed for 100% offline JMdict popup lookup & imported-text tokenization.
 */
export function deinflectJapanese(raw: string): string[] {
  const clean = raw
    .trim()
    .replace(/[。、！？「」『』（）()・\s]+$/g, '')
    .replace(/^[。、！？「」『』（）()・\s]+/g, '');
  if (!clean) return [];

  const candidates = new Set<string>([clean]);
  const queue: Array<{ form: string; depth: number }> = [{ form: clean, depth: 0 }];

  const add = (form: string, depth: number) => {
    if (!form || form.length === 0 || candidates.has(form)) return;
    candidates.add(form);
    if (depth < 3) queue.push({ form, depth });
  };

  while (queue.length > 0) {
    const { form, depth } = queue.shift()!;
    if (depth >= 3) continue;
    const nextDepth = depth + 1;

    // 1. Irregular whole-word & common suffix overrides
    if (form === '行った' || form === '行って' || form === 'いった' || form === 'いって') {
      add(form.startsWith('行') ? '行く' : 'いく', nextDepth);
    }
    if (form === '来た' || form === '来て' || form === '来ます' || form === '来ない') {
      add('来る', nextDepth);
    }
    if (form === 'した' || form === 'して' || form === 'します' || form === 'しない' || form === 'できる' || form === 'できた' || form === 'できます') {
      add('する', nextDepth);
    }
    if (form === 'よかった' || form === 'よくない' || form === 'よければ' || form === 'よく') {
      add('いい', nextDepth);
      add('良い', nextDepth);
    }

    // 2. Strip trailing discourse / copula / auxiliary particles
    for (const tail of [
      'ませんでした',
      'ましょうか',
      'てください',
      'でください',
      'ていました',
      'でいました',
      'ています',
      'でいます',
      'ていない',
      'でいない',
      'ている',
      'でいる',
      'ていた',
      'でいた',
      'てしまった',
      'でしまった',
      'てしまう',
      'でしまう',
      'てみます',
      'てみる',
      'ておきます',
      'ておく',
      'てあります',
      'てある',
      'てきます',
      'てくる',
      'てきました',
      'ていきます',
      'ていく',
      'てくれます',
      'てくれる',
      'てあげます',
      'てあげる',
      'てもらいます',
      'てもらう',
      'んですね',
      'んです',
      'ですね',
      'ですよ',
      'ですか',
      'ますか',
      'ました',
      'ません',
      'ましょう',
      'ます',
      'かった',
      'くない',
      'くなかった',
      'ければ',
      'すぎる',
      'すぎた',
      'すぎました',
      'すぎて',
      'やすい',
      'にくい',
      'たい',
      'たかった',
      'たくない',
      'ながら',
      'ずに',
      'ないで',
      'なくて',
      'なかった',
      'ない',
      'ば',
      'たら',
      'だら',
      'よう',
      'られる',
      'られた',
      'られて',
      'られます',
      'させる',
      'させた',
      'させて',
      'させます',
      'させられる',
      'させられた',
      'させられて',
      'させられました',
      'される',
      'された',
      'されて',
      'されました',
      'れる',
      'れた',
      'れて',
      'れます',
      'せる',
      'せた',
      'せて',
      'せます',
    ]) {
      if (form.length > tail.length && form.endsWith(tail)) {
        const stem = form.slice(0, -tail.length);

        // Suru-verb stem (e.g. 勉強します -> 勉強 / 勉強する)
        if (tail.startsWith('し') || form.endsWith(`し${tail}`)) {
          // handled below too
        }
        if (stem.endsWith('し') && stem.length >= 2) {
          add(stem.slice(0, -1), nextDepth);
          add(`${stem.slice(0, -1)}する`, nextDepth);
        }

        // Direct stem / Ichidan + る / i-adj + い
        add(stem, nextDepth);
        add(`${stem}る`, nextDepth);
        add(`${stem}い`, nextDepth);
        add(`${stem}する`, nextDepth);

        // Re-map stem ending depending on suffix conjugation row
        const lastChar = stem.slice(-1);
        const prefix = stem.slice(0, -1);

        // Masu / stem-i suffixes -> Godan u
        if (
          tail.startsWith('ま') ||
          tail.startsWith('た') ||
          tail.startsWith('すぎ') ||
          tail.startsWith('やす') ||
          tail.startsWith('にく') ||
          tail === 'ながら'
        ) {
          if (GODAN_I_TO_U[lastChar]) add(prefix + GODAN_I_TO_U[lastChar], nextDepth);
        }

        // Nai / Passive / Causative / Causative-Passive (a-row) -> Godan u
        if (
          tail.startsWith('な') ||
          tail === 'ずに' ||
          tail.startsWith('れ') ||
          tail.startsWith('せ') ||
          tail.startsWith('さ')
        ) {
          if (GODAN_A_TO_U[lastChar]) add(prefix + GODAN_A_TO_U[lastChar], nextDepth);
        }

        // Potential / Conditional ba (e-row) -> Godan u
        if (tail === 'ば' || tail.startsWith('れ')) {
          if (GODAN_E_TO_U[lastChar]) add(prefix + GODAN_E_TO_U[lastChar], nextDepth);
        }

        // Te/Ta compound tails -> reconstruct intermediate te-form stem
        if (tail.startsWith('て') || tail.startsWith('で')) {
          add(`${stem}${tail[0]}`, nextDepth);
        }

        // Adj-i inflection stems
        if (tail === 'かった' || tail === 'くない' || tail === 'くなかった' || tail === 'ければ') {
          add(`${stem}い`, nextDepth);
        }

        // Godan causative-passive contracted (歩かされました -> 歩か -> 歩く)
        if (tail.startsWith('され')) {
          if (GODAN_A_TO_U[lastChar]) add(prefix + GODAN_A_TO_U[lastChar], nextDepth);
        }
      }
    }

    // 3. Godan & Ichidan te / ta / de / da endings
    if (form.length >= 2) {
      if (form.endsWith('って') || form.endsWith('った') || form.endsWith('ったら')) {
        const stem = form.replace(/(って|った|ったら)$/, '');
        if (stem) {
          add(`${stem}う`, nextDepth);
          add(`${stem}つ`, nextDepth);
          add(`${stem}る`, nextDepth);
          if (stem.endsWith('行') || stem === 'い') add(`${stem}く`, nextDepth);
        }
      }
      if (form.endsWith('んで') || form.endsWith('んだ') || form.endsWith('んだら')) {
        const stem = form.replace(/(んで|んだ|んだら)$/, '');
        if (stem) {
          add(`${stem}む`, nextDepth);
          add(`${stem}ぶ`, nextDepth);
          add(`${stem}ぬ`, nextDepth);
        }
      }
      if (form.endsWith('いて') || form.endsWith('いた') || form.endsWith('いたら')) {
        const stem = form.replace(/(いて|いた|いたら)$/, '');
        if (stem) add(`${stem}く`, nextDepth);
      }
      if (form.endsWith('いで') || form.endsWith('いだ') || form.endsWith('いだら')) {
        const stem = form.replace(/(いで|いだ|いだら)$/, '');
        if (stem) add(`${stem}ぐ`, nextDepth);
      }
      if (form.endsWith('して') || form.endsWith('した') || form.endsWith('したら')) {
        const stem = form.replace(/(して|した|したら)$/, '');
        if (stem) {
          add(`${stem}す`, nextDepth);
          add(stem, nextDepth);
          add(`${stem}する`, nextDepth);
        }
      }
      if (form.endsWith('て') || form.endsWith('た')) {
        const stem = form.slice(0, -1);
        if (stem) add(`${stem}る`, nextDepth);
      }
      if (form.endsWith('く') && form.length >= 2) {
        add(`${form.slice(0, -1)}い`, nextDepth);
      }
      if (form.endsWith('くて') && form.length >= 3) {
        add(`${form.slice(0, -2)}い`, nextDepth);
      }
      // Godan potential (読める -> 読む, 話せる -> 話す, 書ける -> 書く)
      if (form.endsWith('る') && form.length >= 3) {
        const prev = form.slice(-2, -1);
        if (GODAN_E_TO_U[prev]) {
          add(form.slice(0, -2) + GODAN_E_TO_U[prev], nextDepth);
        }
      }
      // Godan volitional (行こう -> 行く, 飲もう -> 飲む)
      if (form.endsWith('う') && form.length >= 3) {
        const prev = form.slice(-2, -1);
        if (GODAN_O_TO_U[prev]) {
          add(form.slice(0, -2) + GODAN_O_TO_U[prev], nextDepth);
        }
      }
    }
  }

  return Array.from(candidates);
}

export interface ReaderToken {
  surface: string;
  reading?: string;
  baseForm?: string;
  vocabId?: string;
  isClickable: boolean;
  sentenceContext: string;
}

/**
 * Determines whether a token should render <ruby> furigana under the 3 SPEC §6.4 modes:
 * - 'all': show furigana on every token with kanji + distinct reading
 * - 'off': hide all furigana
 * - 'unmastered': hide furigana if the matching vocab/mined SRS record OR every kanji in the token
 *   has reached MASTERED_MIN_BOX (box >= 6) in the player's automatic SRS.
 */
export function shouldShowTokenFurigana(params: {
  surface: string;
  reading?: string;
  baseForm?: string;
  vocabId?: string;
  mode: FuriganaMode;
  srsMap: Record<string, SrsItemRecord>;
  vocabByExpr?: Map<string, VocabEntry>;
}): boolean {
  const { surface, reading, baseForm, vocabId, mode, srsMap, vocabByExpr } = params;
  if (!reading || reading === surface || !containsKanji(surface)) return false;
  if (mode === 'all') return true;
  if (mode === 'off') return false;

  // 'unmastered' mode connected to live automatic SRS:
  const checkIds: string[] = [];
  if (vocabId) checkIds.push(vocabId);
  if (vocabByExpr) {
    const bySurf = vocabByExpr.get(surface);
    if (bySurf) checkIds.push(bySurf.id);
    if (baseForm) {
      const byBase = vocabByExpr.get(baseForm);
      if (byBase) checkIds.push(byBase.id);
    }
  }
  checkIds.push(`mined:${surface}`);
  if (baseForm) checkIds.push(`mined:${baseForm}`);

  for (const id of checkIds) {
    const rec = srsMap[id];
    if (rec && srsMasteryEngine.isMastered(rec)) {
      return false;
    }
  }

  // Also check if EVERY kanji character inside this token is individually mastered
  const kanjis = extractKanjiChars(surface);
  if (kanjis.length > 0) {
    const allKanjiMastered = kanjis.every((k) => {
      const rec = srsMap[k];
      return Boolean(rec && srsMasteryEngine.isMastered(rec));
    });
    if (allKanjiMastered) return false;
  }

  return true;
}

/**
 * Splits a raw imported Japanese text into lines of clickable tokens using longest-match greedy lookup
 * against campaign vocab (3,520), offline JMdict index (68,817 keys), deinflection rules, and 720 kanjis.
 */
export function tokenizeJapaneseText(
  rawText: string,
  deps: {
    vocabByExpr: Map<string, VocabEntry>;
    kanjiByLiteral: Map<string, KanjiEntry>;
    dictIndex?: DictIndex | null;
  },
): ReaderToken[][] {
  const { vocabByExpr, kanjiByLiteral, dictIndex } = deps;
  const dictLookup = dictIndex?.lookup;
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');

  const isKnownSurface = (slice: string): { baseForm: string; reading?: string; vocabId?: string } | null => {
    const directVocab = vocabByExpr.get(slice);
    if (directVocab) {
      return {
        baseForm: directVocab.expression,
        reading: containsKanji(slice) ? directVocab.reading : undefined,
        vocabId: directVocab.id,
      };
    }
    if (dictLookup && dictLookup[slice]) {
      return { baseForm: slice };
    }
    // Check deinflected candidates only when slice contains kanji or length >= 3
    if (containsKanji(slice) && slice.length >= 2) {
      const cands = deinflectJapanese(slice);
      for (const cand of cands) {
        if (cand === slice) continue;
        const v = vocabByExpr.get(cand);
        if (v) {
          return {
            baseForm: v.expression,
            reading: inferInflectedReading(slice, v.expression, v.reading),
            vocabId: v.id,
          };
        }
        if (dictLookup && dictLookup[cand]) {
          return { baseForm: cand };
        }
      }
    }
    return null;
  };

  return lines.map((line) => {
    const tokens: ReaderToken[] = [];
    // Extract sentence spans separated by 。！？
    const sentenceBounds: Array<{ start: number; end: number; text: string }> = [];
    let sStart = 0;
    for (let i = 0; i < line.length; i++) {
      if ('。！？!?'.includes(line[i]!)) {
        sentenceBounds.push({ start: sStart, end: i + 1, text: line.slice(sStart, i + 1).trim() });
        sStart = i + 1;
      }
    }
    if (sStart < line.length) {
      sentenceBounds.push({ start: sStart, end: line.length, text: line.slice(sStart).trim() });
    }
    const getSentenceAt = (pos: number): string => {
      const found = sentenceBounds.find((b) => pos >= b.start && pos < b.end);
      return found?.text || line.trim();
    };

    let i = 0;
    while (i < line.length) {
      const ch = line[i]!;

      // Non-Japanese punctuation / whitespace run
      if (!JP_CHAR_RE.test(ch)) {
        let j = i + 1;
        while (j < line.length && !JP_CHAR_RE.test(line[j]!)) j++;
        tokens.push({
          surface: line.slice(i, j),
          isClickable: false,
          sentenceContext: getSentenceAt(i),
        });
        i = j;
        continue;
      }

      // 1. Greedy longest match (len 9 down to 2)
      let matched = false;
      const maxLen = Math.min(9, line.length - i);
      for (let len = maxLen; len >= 2; len--) {
        const slice = line.slice(i, i + len);
        if (!JP_CHAR_RE.test(slice[len - 1]!)) continue;
        // Avoid matching pure hiragana strings across punctuation or absurd fragments if first char is a particle
        if (HIRAGANA_RE.test(slice) && len > 5) continue;

        const hit = isKnownSurface(slice);
        if (hit) {
          tokens.push({
            surface: slice,
            reading: hit.reading,
            baseForm: hit.baseForm,
            vocabId: hit.vocabId,
            isClickable: true,
            sentenceContext: getSentenceAt(i),
          });
          i += len;
          matched = true;
          break;
        }
      }
      if (matched) continue;

      // 2. Single kanji match (vocab or kanji table)
      if (KANJI_RE.test(ch)) {
        const singleVocab = vocabByExpr.get(ch);
        const singleKanji = kanjiByLiteral.get(ch);
        const fallbackKun = singleKanji?.kunReadings[0]?.replace(/[.\-]/g, '');
        const fallbackOn = singleKanji?.onReadings[0];
        tokens.push({
          surface: ch,
          reading: singleVocab?.reading ?? fallbackKun ?? fallbackOn,
          baseForm: singleVocab?.expression ?? ch,
          vocabId: singleVocab?.id,
          isClickable: true,
          sentenceContext: getSentenceAt(i),
        });
        i += 1;
        continue;
      }

      // 3. Contiguous Katakana run (loanwords)
      if (KATAKANA_RE.test(ch)) {
        let j = i + 1;
        while (j < line.length && KATAKANA_RE.test(line[j]!)) j++;
        const kat = line.slice(i, j);
        tokens.push({
          surface: kat,
          baseForm: kat,
          isClickable: true,
          sentenceContext: getSentenceAt(i),
        });
        i = j;
        continue;
      }

      // 4. Single hiragana char (particle/okurigana)
      tokens.push({
        surface: ch,
        baseForm: ch,
        isClickable: Boolean(vocabByExpr.get(ch) || dictLookup?.[ch]),
        sentenceContext: getSentenceAt(i),
      });
      i += 1;
    }

    return tokens;
  });
}

/**
 * Infers kana reading for an inflected surface given its dictionary kanji form & reading
 * (e.g. surface="食べました", baseExpr="食べる", baseReading="たべる" -> "たべました").
 */
export function inferInflectedReading(
  surface: string,
  baseExpr: string,
  baseReading: string,
): string {
  if (!containsKanji(surface)) return surface;
  if (surface === baseExpr) return baseReading;

  // Find longest common kanji prefix between surface and baseExpr
  let kanjiPrefixLen = 0;
  while (
    kanjiPrefixLen < surface.length &&
    kanjiPrefixLen < baseExpr.length &&
    surface[kanjiPrefixLen] === baseExpr[kanjiPrefixLen]
  ) {
    kanjiPrefixLen++;
  }
  if (kanjiPrefixLen === 0) return baseReading;

  const baseTrailingKana = baseExpr.slice(kanjiPrefixLen);
  if (baseTrailingKana && baseReading.endsWith(baseTrailingKana)) {
    const readingStem = baseReading.slice(0, baseReading.length - baseTrailingKana.length);
    const surfaceTrailing = surface.slice(kanjiPrefixLen);
    return `${readingStem}${surfaceTrailing}`;
  }
  return baseReading;
}

export interface OfflineWordLookupResult {
  query: string;
  candidatesChecked: string[];
  dictEntries: DictEntry[];
  matchedVocab: VocabEntry[];
  kanjiBreakdown: KanjiEntry[];
  exampleSentences: SentenceEntry[];
}

/**
 * Full offline lookup combining:
 * 1. Deinflection + Romaji->Hiragana conversion
 * 2. 30,000-entry chunked JMdict offline lookup (`dataLoader.lookupDictionary`)
 * 3. Campaign Vocab (3,520 entries) with JLPT/Region metadata
 * 4. Kanji decomposition from the 720-kanji KanjiVG database
 * 5. Linked Tatoeba example sentences
 */
export async function lookupOfflineWord(
  rawQuery: string,
  deps: {
    vocab: VocabEntry[];
    kanji: KanjiEntry[];
    sentences: SentenceEntry[];
    baseFormHint?: string;
  },
): Promise<OfflineWordLookupResult> {
  const trimmed = rawQuery.trim();
  const candidates = new Set<string>();

  if (deps.baseFormHint) {
    for (const c of deinflectJapanese(deps.baseFormHint)) candidates.add(c);
  }
  for (const c of deinflectJapanese(trimmed)) candidates.add(c);

  if (ASCII_ROMAJI_RE.test(trimmed) && trimmed.length >= 1) {
    const hira = flushRomajiToHiragana(trimmed.toLowerCase());
    if (hira) candidates.add(hira);
  }

  const candidateList = Array.from(candidates);

  // Lazy-load matching entries from the 30,000-entry offline JMdict chunks
  const dictBuckets = await Promise.all(
    candidateList.slice(0, 12).map((c) => dataLoader.lookupDictionary(c).catch(() => [])),
  );
  const dictMap = new Map<string, DictEntry>();
  for (const bucket of dictBuckets) {
    for (const entry of bucket) {
      if (!dictMap.has(entry.id)) dictMap.set(entry.id, entry);
    }
  }
  const dictEntries = Array.from(dictMap.values()).sort((a, b) => {
    const aExact = a.k.includes(trimmed) || a.r.includes(trimmed) ? 1 : 0;
    const bExact = b.k.includes(trimmed) || b.r.includes(trimmed) ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    const aCommon = a.common ? 1 : 0;
    const bCommon = b.common ? 1 : 0;
    return bCommon - aCommon;
  });

  // Match campaign vocab
  const candSet = new Set(candidateList);
  const matchedVocab = deps.vocab.filter(
    (v) =>
      candSet.has(v.expression) ||
      candSet.has(v.reading) ||
      dictMap.has(v.jmdictId),
  );

  // Kanji decomposition across query + top dict entry
  const kanjiSourceText = [
    trimmed,
    deps.baseFormHint ?? '',
    matchedVocab[0]?.expression ?? '',
    dictEntries[0]?.k[0] ?? '',
  ].join('');
  const kanjiByLit = new Map(deps.kanji.map((k) => [k.literal, k]));
  const kanjiBreakdown = extractKanjiChars(kanjiSourceText)
    .map((ch) => kanjiByLit.get(ch))
    .filter((k): k is KanjiEntry => Boolean(k));

  // Linked Tatoeba sentences (up to 4)
  const vocabIdSet = new Set(matchedVocab.map((v) => v.id));
  const jmdictIdSet = new Set(dictEntries.slice(0, 3).map((d) => d.id));
  const exampleSentences: SentenceEntry[] = [];
  for (const s of deps.sentences) {
    if (
      s.vocabIds.some((id) => vocabIdSet.has(id)) ||
      s.jmdictIds.some((id) => jmdictIdSet.has(id)) ||
      (trimmed.length >= 2 && containsKanji(trimmed) && s.jp.includes(trimmed))
    ) {
      exampleSentences.push(s);
      if (exampleSentences.length >= 4) break;
    }
  }

  return {
    query: trimmed,
    candidatesChecked: candidateList,
    dictEntries: dictEntries.slice(0, 10),
    matchedVocab: matchedVocab.slice(0, 6),
    kanjiBreakdown,
    exampleSentences,
  };
}

/**
 * Search offline JMdict index keys by prefix / exact match (including romaji->kana conversion)
 * for instant Archive Dictionary search across all 30,000 entries.
 */
export async function searchOfflineDictionary(rawQuery: string, limit = 25): Promise<DictEntry[]> {
  const q = rawQuery.trim();
  if (!q) return [];

  const index = await loadDictIndex();
  const terms = new Set<string>([q]);
  if (ASCII_ROMAJI_RE.test(q)) {
    const hira = flushRomajiToHiragana(q.toLowerCase());
    if (hira) terms.add(hira);
  }
  for (const cand of deinflectJapanese(q).slice(0, 6)) {
    terms.add(cand);
  }

  const matchedKeys: string[] = [];
  for (const term of terms) {
    if (index.lookup[term]) matchedKeys.push(term);
  }

  // Prefix scan over indexed keys if fewer than limit exact hits
  if (matchedKeys.length < 8) {
    const primary = Array.from(terms).find((t) => JP_CHAR_RE.test(t)) ?? q;
    if (primary.length >= 1 && JP_CHAR_RE.test(primary)) {
      for (const key of Object.keys(index.lookup)) {
        if (key !== primary && key.startsWith(primary)) {
          matchedKeys.push(key);
          if (matchedKeys.length >= 18) break;
        }
      }
    }
  }

  const outMap = new Map<string, DictEntry>();
  for (const key of matchedKeys) {
    const entries = await dataLoader.lookupDictionary(key);
    for (const entry of entries) {
      if (!outMap.has(entry.id)) {
        outMap.set(entry.id, entry);
        if (outMap.size >= limit) break;
      }
    }
    if (outMap.size >= limit) break;
  }

  return Array.from(outMap.values()).sort((a, b) => {
    const aExact = terms.has(a.k[0] ?? '') || terms.has(a.r[0] ?? '') ? 1 : 0;
    const bExact = terms.has(b.k[0] ?? '') || terms.has(b.r[0] ?? '') ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    return (b.common ? 1 : 0) - (a.common ? 1 : 0);
  });
}
