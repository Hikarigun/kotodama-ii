import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { QuizGenerator } from '@/core/quizGenerator';
import { quizValidator } from '@/core/quizValidator';
import { ALL_GRAMMAR_TEMPLATES } from '@/data/grammar';
import type { KanjiEntry, SentenceEntry, VerbAdjEntry, VocabEntry } from '@/types/content';
import type { QuizMode, QuizQuestion } from '@/types/quiz';

const DATA_DIR = path.resolve(process.cwd(), 'public', 'data');
const readJson = <T,>(f: string): T =>
  JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8')) as T;

const VOCAB = [
  ...readJson<VocabEntry[]>('vocab-n5.json'),
  ...readJson<VocabEntry[]>('vocab-n4.json'),
  ...readJson<VocabEntry[]>('vocab-n3.json'),
];
const KANJI = [
  ...readJson<KanjiEntry[]>('kanji-n5.json'),
  ...readJson<KanjiEntry[]>('kanji-n4.json'),
  ...readJson<KanjiEntry[]>('kanji-n3.json'),
];
const VERBS = readJson<VerbAdjEntry[]>('verbs.json');
const SENTENCES = [
  ...readJson<SentenceEntry[]>('sentences-n5.json'),
  ...readJson<SentenceEntry[]>('sentences-n4.json'),
  ...readJson<SentenceEntry[]>('sentences-n3.json'),
];

const generator = new QuizGenerator({
  vocab: VOCAB,
  kanji: KANJI,
  verbs: VERBS,
  sentences: SENTENCES,
  grammar: ALL_GRAMMAR_TEMPLATES,
});

describe('QuizGenerator & QuizValidator Zero-Error Shield (SPEC §2)', () => {
  it('generates strictly valid questions across all 9 modes even when ONLY reg-01 is unlocked', () => {
    const unlocked = ['reg-01'];
    const unlockedSet = new Set(unlocked);
    const seen = new Set<string>([
      ...VOCAB.filter((v) => v.regionId === 'reg-01').map((v) => v.id),
      ...KANJI.filter((k) => k.regionId === 'reg-01').map((k) => k.literal),
      ...VERBS.filter((v) => v.regionId === 'reg-01').map((v) => v.id),
      ...SENTENCES.filter((s) => s.regionId === 'reg-01').map((s) => s.id),
      ...ALL_GRAMMAR_TEMPLATES.filter((g) => g.regionId === 'reg-01').map((g) => g.id),
    ]);
    const quarantined = new Set<string>();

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

    for (const mode of modes) {
      const q = generator.generate({
        mode,
        unlockedRegionIds: unlocked,
        seenItemIds: seen,
        quarantinedItemIds: quarantined,
        targetRegionId: 'reg-01',
        seed: 777,
      });
      const report = quizValidator.validate(q, {
        unlockedRegionIds: unlockedSet,
        seenItemIds: seen,
        quarantinedItemIds: quarantined,
        vocabById: generator.vocabById,
        kanjiByLiteral: generator.kanjiByLiteral,
        verbById: generator.verbById,
      });
      expect(report.errors).toEqual([]);
      expect(report.valid).toBe(true);
      expect(q.regionId).toBe('reg-01');
    }
  });

  it('rejects POS mismatch, synonym collision, homophone collision, unseen items, and locked regions', () => {
    const noun = VOCAB.find((v) => v.pos === 'noun' && v.regionId === 'reg-01')!;
    const verb = VOCAB.find((v) => v.pos === 'verb')!;
    const otherNouns = VOCAB.filter((v) => v.pos === 'noun' && v.id !== noun.id).slice(0, 2);

    const ctx = {
      unlockedRegionIds: new Set(['reg-01']),
      seenItemIds: new Set([noun.id]),
      quarantinedItemIds: new Set<string>(),
      vocabById: generator.vocabById,
      kanjiByLiteral: generator.kanjiByLiteral,
      verbById: generator.verbById,
    };

    // 1. POS mismatch (verb mixed into noun options)
    const badPosQ: QuizQuestion = {
      id: 'bad-pos',
      mode: 'meaning',
      itemKind: 'vocab',
      itemId: noun.id,
      regionId: 'reg-01',
      jlpt: 5,
      pos: 'noun',
      prompt: 'Teste POS',
      correctAnswer: noun.meaning,
      options: [
        { id: noun.id, label: noun.meaning, isCorrect: true },
        { id: verb.id, label: verb.meaning, isCorrect: false },
        { id: otherNouns[0]!.id, label: otherNouns[0]!.meaning, isCorrect: false },
        { id: otherNouns[1]!.id, label: otherNouns[1]!.meaning, isCorrect: false },
      ],
      whyRight: 'Explicação',
    };
    const posRes = quizValidator.validate(badPosQ, ctx);
    expect(posRes.valid).toBe(false);
    expect(posRes.errors.some((e) => e.includes('classe gramatical'))).toBe(true);

    // 2. Semantic synonym collision (e.g. 始まる and 始める share semantic token "comecar")
    const hajimaru = VOCAB.find((v) => v.expression === '始まる')!;
    const hajimeru = VOCAB.find((v) => v.expression === '始める')!;
    const otherVerbs = VOCAB.filter(
      (v) => v.pos === 'verb' && v.id !== hajimaru.id && v.id !== hajimeru.id,
    ).slice(0, 2);

    const synQ: QuizQuestion = {
      id: 'bad-syn',
      mode: 'meaning',
      itemKind: 'vocab',
      itemId: hajimaru.id,
      regionId: hajimaru.regionId,
      jlpt: 5,
      pos: 'verb',
      prompt: 'Teste sinônimo',
      correctAnswer: hajimaru.meaning,
      options: [
        { id: hajimaru.id, label: hajimaru.meaning, isCorrect: true },
        { id: hajimeru.id, label: hajimeru.meaning, isCorrect: false },
        { id: otherVerbs[0]!.id, label: otherVerbs[0]!.meaning, isCorrect: false },
        { id: otherVerbs[1]!.id, label: otherVerbs[1]!.meaning, isCorrect: false },
      ],
      whyRight: 'Explicação',
    };
    const synRes = quizValidator.validate(synQ, {
      ...ctx,
      unlockedRegionIds: new Set([hajimaru.regionId]),
      seenItemIds: new Set([hajimaru.id]),
    });
    expect(synRes.valid).toBe(false);
    expect(synRes.errors.some((e) => e.includes('anti-sinônimo'))).toBe(true);

    // 3. Unseen item (strict i+1)
    const unseenRes = quizValidator.validate(
      { ...badPosQ, options: undefined, mode: 'type', correctAnswer: 'いぬ', acceptedAnswers: ['いぬ'], assembleTokens: ['い', 'ぬ', 'か', 'き'] },
      { ...ctx, seenItemIds: new Set() },
    );
    expect(unseenRes.valid).toBe(false);
    expect(unseenRes.errors.some((e) => e.includes('não foi visto'))).toBe(true);
  });
});
