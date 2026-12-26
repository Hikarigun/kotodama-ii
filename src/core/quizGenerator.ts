import { ALL_GRAMMAR_TEMPLATES } from '@/data/grammar';
import { extractSemanticTokens } from '@/data/glossary/textUtils';
import type { GrammarQuestionTemplate } from '@/data/grammar/types';
import type {
  JlptLevel,
  KanjiEntry,
  SentenceEntry,
  VerbAdjEntry,
  VocabEntry,
} from '@/types/content';
import type { QuizMode, QuizOption, QuizQuestion } from '@/types/quiz';
import type { MinedItemRecord } from '@/types/save';
import {
  CONJUGATION_FORM_LABELS_PT,
  conjugator,
  explainConjugation,
  getAllowedConjugationForms,
} from './conjugator';
import { imeEngine, splitIntoMoras } from './ime';
import { formatPosPt } from './labels';
import {
  getKanjiSemanticTokens,
  hasTokenIntersection,
  normalizeOptionText,
  quizValidator,
} from './quizValidator';
import type { IQuizGenerator } from './contracts';

export interface QuizContentBundle {
  vocab: VocabEntry[];
  kanji: KanjiEntry[];
  verbs: VerbAdjEntry[];
  sentences: SentenceEntry[];
  grammar?: GrammarQuestionTemplate[];
}

class SeededRng {
  private state: number;
  constructor(seed: number) {
    this.state = (seed >>> 0) || 1;
  }
  next(): number {
    this.state = (Math.imul(this.state, 1664525) + 1013904223) >>> 0;
    return this.state / 0x100000000;
  }
  int(max: number): number {
    if (max <= 1) return 0;
    return Math.floor(this.next() * max);
  }
  shuffle<T>(items: readonly T[]): T[] {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      const tmp = arr[i]!;
      arr[i] = arr[j]!;
      arr[j] = tmp;
    }
    return arr;
  }
}

const SENTENCE_BREAK_PARTICLES = new Set([
  'は', 'が', 'を', 'に', 'で', 'へ', 'と', 'も', 'の', 'や', '、', '。', '？', '！',
]);

/**
 * Segments a real Japanese Tatoeba sentence into 3..6 readable syntactic blocks
 * whose concatenation equals the exact original sentence.
 */
export function segmentJapaneseSentence(jp: string): string[] {
  const clean = jp.trim();
  if (clean.length < 4) return [clean];

  const rawChunks: string[] = [];
  let current = '';

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]!;
    current += ch;

    const next = clean[i + 1];
    // Keep trailing punctuation attached to current chunk
    if (next && (next === '、' || next === '。' || next === '？' || next === '！')) {
      continue;
    }

    const isKanjiOrKata = (c: string) => /[\u4E00-\u9FAF\u30A0-\u30FF]/.test(c);
    const shouldBreakAfterParticle =
      SENTENCE_BREAK_PARTICLES.has(ch) &&
      current.length >= 2 &&
      next !== undefined &&
      !SENTENCE_BREAK_PARTICLES.has(next);

    // Also break at boundary transitioning from Hiragana into Kanji/Katakana if chunk >= 3
    const shouldBreakBeforeNewWord =
      current.length >= 3 &&
      !isKanjiOrKata(ch) &&
      next !== undefined &&
      isKanjiOrKata(next);

    if (shouldBreakAfterParticle || shouldBreakBeforeNewWord) {
      rawChunks.push(current);
      current = '';
    }
  }
  if (current) rawChunks.push(current);

  // Merge down to at most 6 readable blocks if too fragmented
  const chunks = [...rawChunks];
  while (chunks.length > 6) {
    let minPairIdx = 0;
    let minCombinedLen = Infinity;
    for (let i = 0; i < chunks.length - 1; i++) {
      const len = chunks[i]!.length + chunks[i + 1]!.length;
      if (len < minCombinedLen) {
        minCombinedLen = len;
        minPairIdx = i;
      }
    }
    chunks.splice(minPairIdx, 2, chunks[minPairIdx]! + chunks[minPairIdx + 1]!);
  }

  // If sentence had too few particle breaks (< 3 blocks) and is long enough, split cleanly by moras into 3-4 parts
  if (chunks.length < 3 && clean.length >= 6) {
    const moras = splitIntoMoras(clean);
    if (moras.length >= 4) {
      const targetBlocks = moras.length >= 8 ? 4 : 3;
      const perBlock = Math.ceil(moras.length / targetBlocks);
      const fallback: string[] = [];
      for (let i = 0; i < moras.length; i += perBlock) {
        const piece = moras.slice(i, i + perBlock).join('');
        if (piece) fallback.push(piece);
      }
      if (fallback.length >= 3) return fallback;
    }
  }

  return chunks;
}

function getMaxJlptForRegions(unlockedRegions: string[]): JlptLevel {
  let maxNum = 1;
  for (const r of unlockedRegions) {
    const num = parseInt(r.replace('reg-', ''), 10);
    if (Number.isFinite(num) && num > maxNum) maxNum = num;
  }
  if (maxNum >= 25) return 3;
  if (maxNum >= 13) return 4;
  return 5;
}

export class QuizGenerator implements IQuizGenerator {
  private readonly vocab: VocabEntry[];
  private readonly kanji: KanjiEntry[];
  private readonly verbs: VerbAdjEntry[];
  private readonly sentences: SentenceEntry[];
  private readonly grammar: GrammarQuestionTemplate[];
  readonly vocabById: Map<string, VocabEntry>;
  readonly kanjiByLiteral: Map<string, KanjiEntry>;
  readonly verbById: Map<string, VerbAdjEntry>;
  private readonly kanjiTokensByLiteral: Map<string, string[]>;
  private readonly sentencesByVocabId: Map<string, SentenceEntry[]>;

  constructor(bundle: QuizContentBundle) {
    this.vocab = bundle.vocab;
    this.kanji = bundle.kanji;
    this.verbs = bundle.verbs;
    this.sentences = bundle.sentences;
    this.grammar = bundle.grammar ?? ALL_GRAMMAR_TEMPLATES;

    this.vocabById = new Map(this.vocab.map((v) => [v.id, v]));
    this.kanjiByLiteral = new Map(this.kanji.map((k) => [k.literal, k]));
    this.verbById = new Map(this.verbs.map((v) => [v.id, v]));
    this.kanjiTokensByLiteral = new Map(
      this.kanji.map((k) => [k.literal, getKanjiSemanticTokens(k)]),
    );

    this.sentencesByVocabId = new Map();
    for (const s of this.sentences) {
      for (const vid of s.vocabIds) {
        if (!this.sentencesByVocabId.has(vid)) this.sentencesByVocabId.set(vid, []);
        this.sentencesByVocabId.get(vid)!.push(s);
      }
    }
  }

  generate(params: {
    mode: QuizMode;
    unlockedRegionIds: string[];
    seenItemIds: Set<string>;
    quarantinedItemIds: Set<string>;
    targetRegionId?: string;
    prioritizedItemIds?: string[];
    seed?: number;
  }): QuizQuestion {
    const rng = new SeededRng(params.seed ?? Date.now());
    const unlockedSet = new Set(params.unlockedRegionIds);
    const seenSet = params.seenItemIds;
    const quarantinedSet = params.quarantinedItemIds;

    const validationCtx = {
      unlockedRegionIds: unlockedSet,
      seenItemIds: seenSet,
      quarantinedItemIds: quarantinedSet,
      vocabById: this.vocabById,
      kanjiByLiteral: this.kanjiByLiteral,
      verbById: this.verbById,
    };

    const tryBuild = (attemptSeedOffset: number): QuizQuestion | null => {
      const localRng = new SeededRng((params.seed ?? 42) + attemptSeedOffset * 7919);
      switch (params.mode) {
        case 'meaning':
        case 'reverse':
        case 'reading':
        case 'listen':
          return this.buildVocabMcQuestion(
            params.mode,
            unlockedSet,
            seenSet,
            quarantinedSet,
            params.targetRegionId,
            params.prioritizedItemIds,
            localRng,
          );
        case 'kanji':
          return this.buildKanjiQuestion(
            unlockedSet,
            seenSet,
            quarantinedSet,
            params.targetRegionId,
            localRng,
          );
        case 'grammar':
          return this.buildGrammarQuestion(
            unlockedSet,
            seenSet,
            quarantinedSet,
            params.targetRegionId,
            localRng,
          );
        case 'verb':
          return this.buildVerbQuestion(
            unlockedSet,
            seenSet,
            quarantinedSet,
            params.targetRegionId,
            getMaxJlptForRegions(params.unlockedRegionIds),
            localRng,
          );
        case 'assemble':
          return this.buildAssembleQuestion(
            unlockedSet,
            seenSet,
            quarantinedSet,
            params.targetRegionId,
            localRng,
          );
        case 'type':
          return this.buildTypeQuestion(
            unlockedSet,
            seenSet,
            quarantinedSet,
            params.targetRegionId,
            localRng,
          );
      }
    };

    // Up to 24 attempts with strict validation gate before ever returning a question
    let lastErrors: string[] = [];
    for (let attempt = 0; attempt < 24; attempt++) {
      const q = tryBuild(attempt + rng.int(1000));
      if (!q) continue;
      const report = quizValidator.validate(q, validationCtx);
      if (report.valid) return q;
      lastErrors = report.errors;
    }

    throw new Error(
      `Não foi possível gerar questão válida no modo "${params.mode}" (região=${params.targetRegionId ?? 'any'}): ${lastErrors.join(' | ') || 'pool elegível insuficiente.'}`,
    );
  }

  private pickVocabDistractors(
    target: VocabEntry,
    mode: 'meaning' | 'reverse' | 'reading' | 'listen',
    pool: VocabEntry[],
    rng: SeededRng,
  ): VocabEntry[] | null {
    const labelOf = (v: VocabEntry): string => {
      if (mode === 'meaning' || mode === 'listen') return v.meaning;
      if (mode === 'reverse') return v.expression;
      return v.reading;
    };

    // Filter same-POS candidates first; prefer same meaningLang for meaning/listen
    const baseCandidates = pool.filter(
      (c) =>
        c.id !== target.id &&
        c.pos === target.pos &&
        c.expression !== target.expression,
    );

    const sameLang =
      mode === 'meaning' || mode === 'listen'
        ? baseCandidates.filter((c) => c.meaningLang === target.meaningLang)
        : baseCandidates;
    const otherLang =
      mode === 'meaning' || mode === 'listen'
        ? baseCandidates.filter((c) => c.meaningLang !== target.meaningLang)
        : [];

    const orderedCandidates = [...rng.shuffle(sameLang), ...rng.shuffle(otherLang)];
    const chosen: VocabEntry[] = [target];
    const usedLabels = new Set<string>([normalizeOptionText(labelOf(target))]);

    for (const cand of orderedCandidates) {
      const candLabelNorm = normalizeOptionText(labelOf(cand));
      if (usedLabels.has(candLabelNorm)) continue;

      let conflicts = false;
      for (const prev of chosen) {
        // Anti-homophone / anti-homograph
        if (mode === 'reading' || mode === 'listen') {
          if (cand.homophoneKey === prev.homophoneKey || cand.expression === prev.expression) {
            conflicts = true;
            break;
          }
        }
        if (mode === 'meaning' || mode === 'reverse') {
          if (
            cand.homophoneKey === prev.homophoneKey &&
            !cand.meaning.includes('(') &&
            !prev.meaning.includes('(') &&
            !cand.disambiguator &&
            !prev.disambiguator
          ) {
            conflicts = true;
            break;
          }
        }
        // Anti-synonym semantic intersection
        if (mode === 'meaning' || mode === 'reverse' || mode === 'listen') {
          if (hasTokenIntersection(cand.semanticTokens, prev.semanticTokens)) {
            conflicts = true;
            break;
          }
        }
      }

      if (!conflicts) {
        chosen.push(cand);
        usedLabels.add(candLabelNorm);
        if (chosen.length === 4) {
          return chosen.slice(1);
        }
      }
    }

    return null;
  }

  private buildVocabMcQuestion(
    mode: 'meaning' | 'reverse' | 'reading' | 'listen',
    unlockedSet: Set<string>,
    seenSet: Set<string>,
    quarantinedSet: Set<string>,
    targetRegionId: string | undefined,
    prioritizedItemIds: string[] | undefined,
    rng: SeededRng,
  ): QuizQuestion | null {
    const eligibleAll = this.vocab.filter(
      (v) =>
        unlockedSet.has(v.regionId) &&
        seenSet.has(v.id) &&
        !quarantinedSet.has(v.id) &&
        (mode !== 'reading' || (v.kanjiChars.length > 0 && v.expression !== v.reading)),
    );
    if (eligibleAll.length < 4) return null;

    let targetPool = targetRegionId
      ? eligibleAll.filter((v) => v.regionId === targetRegionId)
      : eligibleAll;
    if (targetPool.length === 0) targetPool = eligibleAll;

    // Respect SRS/leech prioritization when provided
    const prioritized = prioritizedItemIds?.length
      ? targetPool.filter((v) => prioritizedItemIds.includes(v.id))
      : [];
    const orderedTargets = [
      ...rng.shuffle(prioritized),
      ...rng.shuffle(targetPool.filter((v) => !prioritizedItemIds?.includes(v.id))),
    ];

    // Prefer drawing all 3 distractors strictly from seen+unlocked; fallback to same-JLPT unlocked only if rare POS
    const unlockedSamePool = this.vocab.filter((v) => unlockedSet.has(v.regionId));

    for (const target of orderedTargets) {
      let distractors = this.pickVocabDistractors(target, mode, eligibleAll, rng);
      if (!distractors && unlockedSamePool.length > eligibleAll.length) {
        distractors = this.pickVocabDistractors(target, mode, unlockedSamePool, rng);
      }
      if (!distractors) continue;

      const makeOption = (v: VocabEntry, isCorrect: boolean): QuizOption => {
        if (mode === 'meaning' || mode === 'listen') {
          return {
            id: v.id,
            label: v.meaning,
            isCorrect,
            meaningLang: v.meaningLang,
          };
        }
        if (mode === 'reverse') {
          return {
            id: v.id,
            label: v.expression,
            sublabel: v.reading,
            isCorrect,
          };
        }
        return {
          id: v.id,
          label: v.reading,
          isCorrect,
        };
      };

      const options = rng.shuffle([
        makeOption(target, true),
        ...distractors.map((d) => makeOption(d, false)),
      ]);

      const exSent = this.sentencesByVocabId
        .get(target.id)
        ?.find((s) => unlockedSet.has(s.regionId));
      const exNote = exSent ? ` Ex.: 「${exSent.jp}」 (${exSent.translation})` : '';

      const prompt =
        mode === 'meaning'
          ? `Qual é o significado de 「${target.expression}」?`
          : mode === 'reverse'
            ? `Qual palavra em japonês significa "${target.meaning}"?`
            : mode === 'reading'
              ? `Qual é a leitura correta de 「${target.expression}」?`
              : 'Ouça o áudio em japonês e selecione o significado correto.';

      const correctAnswer =
        mode === 'meaning' || mode === 'listen'
          ? target.meaning
          : mode === 'reverse'
            ? target.expression
            : target.reading;

      const whyRight = `「${target.expression}」 (${target.reading}) significa "${target.meaning}" [${formatPosPt(target.pos)} · N${target.jlpt}].${exNote}`;

      return {
        id: `q-${mode}-${target.id}-${rng.int(1e9)}`,
        mode,
        itemKind: 'vocab',
        itemId: target.id,
        regionId: target.regionId,
        jlpt: target.jlpt,
        pos: target.pos,
        prompt,
        ...(mode === 'meaning' ? { promptReading: target.reading } : {}),
        ...(mode === 'listen'
          ? { promptAudioText: target.expression, promptReading: target.reading }
          : { promptAudioText: target.expression }),
        ...(mode === 'reverse' ? { promptLang: target.meaningLang } : {}),
        options,
        correctAnswer,
        whyRight,
      };
    }

    return null;
  }

  private buildKanjiQuestion(
    unlockedSet: Set<string>,
    seenSet: Set<string>,
    quarantinedSet: Set<string>,
    targetRegionId: string | undefined,
    rng: SeededRng,
  ): QuizQuestion | null {
    const eligibleAll = this.kanji.filter(
      (k) => unlockedSet.has(k.regionId) && seenSet.has(k.literal) && !quarantinedSet.has(k.literal),
    );
    if (eligibleAll.length < 4) return null;

    let targetPool = targetRegionId
      ? eligibleAll.filter((k) => k.regionId === targetRegionId)
      : eligibleAll;
    if (targetPool.length === 0) targetPool = eligibleAll;

    for (const target of rng.shuffle(targetPool)) {
      const targetTokens = this.kanjiTokensByLiteral.get(target.literal) ?? [];
      const chosen: KanjiEntry[] = [target];
      const usedLabels = new Set<string>([normalizeOptionText(target.meaning)]);

      for (const cand of rng.shuffle(eligibleAll)) {
        if (cand.literal === target.literal) continue;
        const norm = normalizeOptionText(cand.meaning);
        if (usedLabels.has(norm)) continue;
        const candTokens = this.kanjiTokensByLiteral.get(cand.literal) ?? [];
        if (hasTokenIntersection(candTokens, targetTokens)) continue;
        if (
          chosen.some((prev) =>
            hasTokenIntersection(
              candTokens,
              this.kanjiTokensByLiteral.get(prev.literal) ?? [],
            ),
          )
        ) {
          continue;
        }
        chosen.push(cand);
        usedLabels.add(norm);
        if (chosen.length === 4) break;
      }

      if (chosen.length !== 4) continue;

      const options = rng.shuffle(
        chosen.map((k) => ({
          id: k.literal,
          label: k.meaning,
          isCorrect: k.literal === target.literal,
          meaningLang: k.meaningLang,
        })),
      );

      const onStr = target.onReadings.slice(0, 3).join('・') || '—';
      const kunStr = target.kunReadings.slice(0, 3).join('・') || '—';
      const radStr = target.radicals.join(' ');

      return {
        id: `q-kanji-${target.literal}-${rng.int(1e9)}`,
        mode: 'kanji',
        itemKind: 'kanji',
        itemId: target.literal,
        regionId: target.regionId,
        jlpt: target.jlpt,
        prompt: `Qual é o significado do kanji 「${target.literal}」?`,
        promptAudioText: target.kunReadings[0]?.replace(/\..*/, '') || target.onReadings[0] || target.literal,
        options,
        correctAnswer: target.meaning,
        whyRight: `O kanji 「${target.literal}」 (${target.strokeCount} traços · radicais: ${radStr}) significa "${target.meaning}". Leituras On: ${onStr} | Kun: ${kunStr}.`,
      };
    }

    return null;
  }

  private buildGrammarQuestion(
    unlockedSet: Set<string>,
    seenSet: Set<string>,
    quarantinedSet: Set<string>,
    targetRegionId: string | undefined,
    rng: SeededRng,
  ): QuizQuestion | null {
    const eligible = this.grammar.filter(
      (g) => unlockedSet.has(g.regionId) && seenSet.has(g.id) && !quarantinedSet.has(g.id),
    );
    if (eligible.length === 0) return null;

    let pool = targetRegionId ? eligible.filter((g) => g.regionId === targetRegionId) : eligible;
    if (pool.length === 0) pool = eligible;

    const target = pool[rng.int(pool.length)]!;
    const rawOptions: QuizOption[] = [
      { id: `${target.id}-ans`, label: target.answer, isCorrect: true },
      ...target.distractors.map((d, idx) => ({
        id: `${target.id}-d${idx}`,
        label: d,
        isCorrect: false,
      })),
    ];

    return {
      id: `q-grammar-${target.id}-${rng.int(1e9)}`,
      mode: 'grammar',
      itemKind: 'grammar',
      itemId: target.id,
      regionId: target.regionId,
      jlpt: target.jlpt,
      prompt: `${target.prompt}\n(${target.translationPt})`,
      promptReading: target.promptReading,
      promptAudioText: target.prompt.replace('___', target.answer).replace(/\s+/g, ''),
      options: rng.shuffle(rawOptions),
      correctAnswer: target.answer,
      whyRight: `${target.title} (${target.pattern}): ${target.whyRight}`,
      whyWrongByOption: { ...target.whyWrongByOption },
    };
  }

  private buildVerbQuestion(
    unlockedSet: Set<string>,
    seenSet: Set<string>,
    quarantinedSet: Set<string>,
    targetRegionId: string | undefined,
    maxUnlockedJlpt: JlptLevel,
    rng: SeededRng,
  ): QuizQuestion | null {
    const eligible = this.verbs.filter(
      (v) => unlockedSet.has(v.regionId) && seenSet.has(v.id) && !quarantinedSet.has(v.id),
    );
    if (eligible.length === 0) return null;

    let pool = targetRegionId ? eligible.filter((v) => v.regionId === targetRegionId) : eligible;
    if (pool.length === 0) pool = eligible;

    for (const target of rng.shuffle(pool)) {
      const forms = getAllowedConjugationForms(target, maxUnlockedJlpt);
      if (forms.length === 0) continue;
      const form = forms[rng.int(forms.length)]!;
      const answer = conjugator.conjugate(target, form);
      const distractors = conjugator.generateDistractors(target, form);

      const options: QuizOption[] = rng.shuffle([
        { id: `${target.id}-ans`, label: answer, isCorrect: true },
        ...distractors.map((d, idx) => ({
          id: `${target.id}-d${idx}`,
          label: d,
          isCorrect: false,
        })),
      ]);

      return {
        id: `q-verb-${target.id}-${form}-${rng.int(1e9)}`,
        mode: 'verb',
        itemKind: 'verb',
        itemId: target.id,
        regionId: target.regionId,
        jlpt: target.jlpt,
        prompt: `Conjugue 「${target.dictionaryForm}」 (${target.meaning}) para: ${CONJUGATION_FORM_LABELS_PT[form]}`,
        promptReading: target.reading,
        promptAudioText: answer,
        options,
        correctAnswer: answer,
        whyRight: explainConjugation(target, form),
      };
    }

    return null;
  }

  private buildAssembleQuestion(
    unlockedSet: Set<string>,
    seenSet: Set<string>,
    quarantinedSet: Set<string>,
    targetRegionId: string | undefined,
    rng: SeededRng,
  ): QuizQuestion | null {
    const eligible = this.sentences.filter(
      (s) => unlockedSet.has(s.regionId) && seenSet.has(s.id) && !quarantinedSet.has(s.id),
    );
    if (eligible.length === 0) return null;

    let pool = targetRegionId ? eligible.filter((s) => s.regionId === targetRegionId) : eligible;
    if (pool.length === 0) pool = eligible;

    for (const target of rng.shuffle(pool)) {
      const blocks = segmentJapaneseSentence(target.jp);
      if (blocks.length < 3) continue;

      let shuffled = rng.shuffle(blocks);
      if (shuffled.join('') === target.jp && blocks.length >= 2) {
        shuffled = [...blocks.slice(1), blocks[0]!];
      }

      return {
        id: `q-assemble-${target.id}-${rng.int(1e9)}`,
        mode: 'assemble',
        itemKind: 'sentence',
        itemId: target.id,
        regionId: target.regionId,
        jlpt: target.jlpt,
        prompt: `Monte a frase em japonês: "${target.translation}"`,
        promptLang: target.translationLang,
        promptAudioText: target.jp,
        assembleTokens: shuffled,
        correctAnswer: target.jp,
        whyRight: `Frase completa: 「${target.jp}」 → "${target.translation}" (Tatoeba #${target.tatoebaId}).`,
      };
    }

    return null;
  }

  private buildTypeQuestion(
    unlockedSet: Set<string>,
    seenSet: Set<string>,
    quarantinedSet: Set<string>,
    targetRegionId: string | undefined,
    rng: SeededRng,
  ): QuizQuestion | null {
    const eligible = this.vocab.filter(
      (v) =>
        unlockedSet.has(v.regionId) &&
        seenSet.has(v.id) &&
        !quarantinedSet.has(v.id) &&
        splitIntoMoras(v.reading).length >= 2 &&
        splitIntoMoras(v.reading).length <= 8,
    );
    if (eligible.length === 0) return null;

    let pool = targetRegionId ? eligible.filter((v) => v.regionId === targetRegionId) : eligible;
    if (pool.length === 0) pool = eligible;

    const target = pool[rng.int(pool.length)]!;
    const kanaBlocks = imeEngine.buildDualSenseKanaBlocks(target.reading);
    if (kanaBlocks.length < 4) return null;

    const accepted = Array.from(new Set([target.reading, target.expression]));

    return {
      id: `q-type-${target.id}-${rng.int(1e9)}`,
      mode: 'type',
      itemKind: 'vocab',
      itemId: target.id,
      regionId: target.regionId,
      jlpt: target.jlpt,
      pos: target.pos,
      prompt: `Escreva em kana a palavra que significa: "${target.meaning}"`,
      promptLang: target.meaningLang,
      promptAudioText: target.expression,
      assembleTokens: kanaBlocks,
      correctAnswer: target.reading,
      acceptedAnswers: accepted,
      whyRight: `A leitura correta é 「${target.reading}」 (${target.expression} = "${target.meaning}").`,
    };
  }

  /**
   * Generates a strictly validated question exclusively from the player's Mined Words
   * (Cartas de Eco Pessoal & Dojo SRS Review of mined items — SPEC §5.2 & §6.4).
   */
  generateMinedQuestion(params: {
    minedItems: MinedItemRecord[];
    mode: QuizMode;
    quarantinedItemIds: Set<string>;
    prioritizedItemIds?: string[];
    seed?: number;
  }): QuizQuestion | null {
    const rng = new SeededRng(params.seed ?? Date.now());
    const eligible = params.minedItems.filter(
      (m) =>
        m.expression.trim().length > 0 &&
        m.reading.trim().length > 0 &&
        m.meaning.trim().length > 0 &&
        !params.quarantinedItemIds.has(m.id),
    );
    if (eligible.length === 0) return null;

    const prioSet = new Set(params.prioritizedItemIds ?? []);
    const ordered = [
      ...rng.shuffle(eligible.filter((m) => prioSet.has(m.id))),
      ...rng.shuffle(eligible.filter((m) => !prioSet.has(m.id))),
    ];

    const effectiveMode: 'meaning' | 'reading' | 'reverse' | 'type' =
      params.mode === 'reading' || params.mode === 'reverse' || params.mode === 'type'
        ? params.mode
        : 'meaning';

    const seenSet = new Set(eligible.map((m) => m.id));
    const validationCtx = {
      unlockedRegionIds: new Set<string>(['mined']),
      seenItemIds: seenSet,
      quarantinedItemIds: params.quarantinedItemIds,
    };

    for (const target of ordered) {
      const sourceNote = target.sourceSentence
        ? ` Frase minerada: 「${target.sourceSentence}」`
        : target.sourceTitle
          ? ` Extraído de: ${target.sourceTitle}.`
          : '';

      if (effectiveMode === 'type') {
        const moras = splitIntoMoras(target.reading);
        if (moras.length < 2 || moras.length > 9) continue;
        const blocks = imeEngine.buildDualSenseKanaBlocks(target.reading);
        if (blocks.length < 4) continue;
        const q: QuizQuestion = {
          id: `q-mined-type-${target.id}-${rng.int(1e9)}`,
          mode: 'type',
          itemKind: 'mined',
          itemId: target.id,
          regionId: 'mined',
          jlpt: 0,
          prompt: `[ECO PESSOAL] Escreva em kana: "${target.meaning}"`,
          promptAudioText: target.expression,
          assembleTokens: blocks,
          correctAnswer: target.reading,
          acceptedAnswers: Array.from(new Set([target.reading, target.expression])),
          whyRight: `Item minerado na sua Rede: 「${target.expression}」 (${target.reading}) = "${target.meaning}".${sourceNote}`,
        };
        if (quizValidator.validate(q, validationCtx).valid) return q;
        continue;
      }

      // Skip 'reading' if expression is identical to reading (pure kana) -> fall back to 'meaning'
      const mcMode: 'meaning' | 'reading' | 'reverse' =
        effectiveMode === 'reading' && target.expression === target.reading
          ? 'meaning'
          : effectiveMode;

      const targetTokens = extractSemanticTokens([target.meaning]);
      const matchedVocab = target.jmdictId ? this.vocabById.get(`v-${target.jmdictId}`) : undefined;
      const preferredPos = matchedVocab?.pos;

      const distractorPool = [
        ...rng.shuffle(
          preferredPos ? this.vocab.filter((v) => v.pos === preferredPos) : [],
        ),
        ...rng.shuffle(this.vocab),
      ];

      const labelOfVocab = (v: VocabEntry) =>
        mcMode === 'meaning' ? v.meaning : mcMode === 'reading' ? v.reading : v.expression;
      const correctLabel =
        mcMode === 'meaning'
          ? target.meaning
          : mcMode === 'reading'
            ? target.reading
            : target.expression;

      const usedNorm = new Set<string>([normalizeOptionText(correctLabel)]);
      const chosenDistractors: VocabEntry[] = [];

      for (const cand of distractorPool) {
        if (cand.expression === target.expression || cand.reading === target.reading) continue;
        const lbl = labelOfVocab(cand);
        const norm = normalizeOptionText(lbl);
        if (usedNorm.has(norm)) continue;
        if (hasTokenIntersection(targetTokens, cand.semanticTokens)) continue;
        if (
          chosenDistractors.some(
            (prev) =>
              prev.homophoneKey === cand.homophoneKey ||
              hasTokenIntersection(prev.semanticTokens, cand.semanticTokens),
          )
        ) {
          continue;
        }
        usedNorm.add(norm);
        chosenDistractors.push(cand);
        if (chosenDistractors.length === 3) break;
      }

      if (chosenDistractors.length < 3) continue;

      const options: QuizOption[] = rng.shuffle([
        {
          id: target.id,
          label: correctLabel,
          isCorrect: true,
          sublabel: mcMode === 'reverse' ? target.reading : undefined,
        },
        ...chosenDistractors.map((d) => ({
          id: d.id,
          label: labelOfVocab(d),
          isCorrect: false,
          sublabel: mcMode === 'reverse' ? d.reading : undefined,
          meaningLang: mcMode === 'meaning' ? d.meaningLang : undefined,
        })),
      ]);

      const prompt =
        mcMode === 'meaning'
          ? `[ECO PESSOAL] Qual o significado de 「${target.expression}」?`
          : mcMode === 'reading'
            ? `[ECO PESSOAL] Como se lê 「${target.expression}」?`
            : `[ECO PESSOAL] Qual expressão significa "${target.meaning}"?`;

      const q: QuizQuestion = {
        id: `q-mined-${mcMode}-${target.id}-${rng.int(1e9)}`,
        mode: mcMode,
        itemKind: 'mined',
        itemId: target.id,
        regionId: 'mined',
        jlpt: 0,
        prompt,
        promptReading: mcMode === 'meaning' ? target.reading : undefined,
        promptAudioText: target.expression,
        options,
        correctAnswer: correctLabel,
        whyRight: `Eco Pessoal minerado: 「${target.expression}」 (${target.reading}) significa "${target.meaning}".${sourceNote}`,
      };

      if (quizValidator.validate(q, validationCtx).valid) return q;
    }

    return null;
  }
}
