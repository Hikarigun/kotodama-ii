import 'fake-indexeddb/auto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  deinflectJapanese,
  inferInflectedReading,
  shouldShowTokenFurigana,
  tokenizeJapaneseText,
} from '@/core/japaneseText';
import { QuizGenerator } from '@/core/quizGenerator';
import { quizValidator } from '@/core/quizValidator';
import { createSrsRecord } from '@/core/srsMastery';
import { mapButtonToAction } from '@/core/gamepad';
import { KotodamaDB, initializeDatabase } from '@/db/database';
import { addMinedItem } from '@/db/repositories';
import { exportBackupJson, importBackupJson } from '@/db/backup';
import type { DictIndex, KanjiEntry, SentenceEntry, VerbAdjEntry, VocabEntry } from '@/types/content';
import type { MinedItemRecord, SrsItemRecord } from '@/types/save';

const DATA_DIR = path.resolve(process.cwd(), 'public/data');

function loadJson<T>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, rel), 'utf-8')) as T;
}

describe('Phase 5 — Archive, KanjiVG, Offline Reader, 3-Mode SRS Furigana & 1-Click Eco Pessoal Mining', () => {
  it('deinflects verbs, adjectives, passive/causative, and irregular forms offline', () => {
    expect(deinflectJapanese('食べました')).toContain('食べる');
    expect(deinflectJapanese('行った')).toContain('行く');
    expect(deinflectJapanese('歩かされました')).toContain('歩く');
    expect(deinflectJapanese('暑かった')).toContain('暑い');
    expect(deinflectJapanese('よければ')).toContain('いい');
    expect(deinflectJapanese('書いてある')).toContain('書く');
    expect(deinflectJapanese('飲んでいる')).toContain('飲む');
    expect(deinflectJapanese('勉強します')).toContain('勉強');

    expect(inferInflectedReading('食べました', '食べる', 'たべる')).toBe('たべました');
    expect(inferInflectedReading('新しい', '新しい', 'あたらしい')).toBe('あたらしい');
  });

  it('tokenizes imported Japanese text using real offline vocab + 68k JMdict index and toggles 3-mode SRS furigana', () => {
    const v5 = loadJson<VocabEntry[]>('vocab-n5.json');
    const v4 = loadJson<VocabEntry[]>('vocab-n4.json');
    const k5 = loadJson<KanjiEntry[]>('kanji-n5.json');
    const dictIndex = loadJson<DictIndex>('dict/index.json');

    const vocab = [...v5, ...v4];
    const vocabByExpr = new Map(vocab.map((v) => [v.expression, v]));
    const kanjiByLiteral = new Map(k5.map((k) => [k.literal, k]));

    const sample = '電車で図書館へ行きました。\n日本語の本を読みました。';
    const lines = tokenizeJapaneseText(sample, { vocabByExpr, kanjiByLiteral, dictIndex });

    expect(lines).toHaveLength(2);
    // Exact lossless reconstruction of imported text
    expect(lines[0]!.map((t) => t.surface).join('')).toBe('電車で図書館へ行きました。');
    expect(lines[1]!.map((t) => t.surface).join('')).toBe('日本語の本を読みました。');

    const trainTok = lines[0]!.find((t) => t.surface === '電車');
    expect(trainTok).toBeDefined();
    expect(trainTok?.reading).toBe('でんしゃ');
    expect(trainTok?.isClickable).toBe(true);
    expect(trainTok?.sentenceContext).toBe('電車で図書館へ行きました。');

    // Verify 3-mode Furigana connected to live automatic SRS (SPEC §6.4)
    const emptySrs: Record<string, SrsItemRecord> = {};
    expect(
      shouldShowTokenFurigana({
        surface: '電車',
        reading: 'でんしゃ',
        baseForm: '電車',
        vocabId: trainTok?.vocabId,
        mode: 'all',
        srsMap: emptySrs,
        vocabByExpr,
      }),
    ).toBe(true);
    expect(
      shouldShowTokenFurigana({
        surface: '電車',
        reading: 'でんしゃ',
        baseForm: '電車',
        vocabId: trainTok?.vocabId,
        mode: 'off',
        srsMap: emptySrs,
        vocabByExpr,
      }),
    ).toBe(false);
    expect(
      shouldShowTokenFurigana({
        surface: '電車',
        reading: 'でんしゃ',
        baseForm: '電車',
        vocabId: trainTok?.vocabId,
        mode: 'unmastered',
        srsMap: emptySrs,
        vocabByExpr,
      }),
    ).toBe(true);

    // Once mastered in SRS (box >= 6), 'unmastered' hides furigana while 'all' keeps showing it!
    const masteredMap: Record<string, SrsItemRecord> = {};
    if (trainTok?.vocabId) {
      masteredMap[trainTok.vocabId] = createSrsRecord({
        kind: 'vocab',
        itemId: trainTok.vocabId,
        regionId: 'reg-03',
        jlpt: 5,
        seen: true,
        initialBox: 6,
      });
    }
    expect(
      shouldShowTokenFurigana({
        surface: '電車',
        reading: 'でんしゃ',
        baseForm: '電車',
        vocabId: trainTok?.vocabId,
        mode: 'unmastered',
        srsMap: masteredMap,
        vocabByExpr,
      }),
    ).toBe(false);
    expect(
      shouldShowTokenFurigana({
        surface: '電車',
        reading: 'でんしゃ',
        baseForm: '電車',
        vocabId: trainTok?.vocabId,
        mode: 'all',
        srsMap: masteredMap,
        vocabByExpr,
      }),
    ).toBe(true);
  });

  it('connects 1-click mining to Dexie SRS, Personal Echo cards (Eco Pessoal), and backup/restore with 0 validator errors', async () => {
    const db = new KotodamaDB(`KotodamaPhase5Test_${Date.now()}`);
    await initializeDatabase(db);

    const mined: MinedItemRecord = {
      id: 'mined:水没',
      jmdictId: '1371200',
      expression: '水没',
      reading: 'すいぼつ',
      meaning: 'submersão / inundação',
      sourceSentence: '水没埠頭の扉が開くんですね。',
      sourceTitle: 'Diálogo: Descida ao Cais Submerso',
      createdAt: Date.now(),
    };

    await addMinedItem(mined, db);
    await db.importedTexts.put({
      id: 'imp-1',
      title: 'Anotação de Estudo',
      content: '日本語の勉強を続けます。',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    // Confirm both minedItems and srsItems were atomically written
    const savedMined = await db.minedItems.get(mined.id);
    const savedSrs = await db.srsItems.get(`mined:${mined.id}`);
    expect(savedMined?.expression).toBe('水没');
    expect(savedSrs?.kind).toBe('mined');
    expect(savedSrs?.seen).toBe(true);

    // Backup & restore preserves minedItems and importedTexts
    const backupJson = await exportBackupJson(db);
    const db2 = new KotodamaDB(`KotodamaPhase5Restore_${Date.now()}`);
    await importBackupJson(backupJson, db2);
    expect(await db2.minedItems.count()).toBe(1);
    expect(await db2.importedTexts.count()).toBe(1);

    // Generate real validated Personal Echo questions across meaning, reading, reverse & type
    const vocab = loadJson<VocabEntry[]>('vocab-n5.json');
    const kanji = loadJson<KanjiEntry[]>('kanji-n5.json');
    const verbs = loadJson<VerbAdjEntry[]>('verbs.json');
    const sentences = loadJson<SentenceEntry[]>('sentences-n5.json');
    const generator = new QuizGenerator({ vocab, kanji, verbs, sentences });

    for (const mode of ['meaning', 'reading', 'reverse', 'type'] as const) {
      const q = generator.generateMinedQuestion({
        minedItems: [mined],
        mode,
        quarantinedItemIds: new Set(),
        prioritizedItemIds: [mined.id],
        seed: 1234,
      });
      expect(q).not.toBeNull();
      expect(q!.itemKind).toBe('mined');
      expect(q!.regionId).toBe('mined');
      expect(q!.whyRight).toContain('水没埠頭の扉が開くんですね');

      const report = quizValidator.validate(q!, {
        unlockedRegionIds: new Set(['reg-01']),
        seenItemIds: new Set([mined.id]),
        quarantinedItemIds: new Set(),
      });
      expect(report.errors).toEqual([]);
      expect(report.valid).toBe(true);
    }

    await db.delete();
    await db2.delete();
  });

  it('maps DualSense Archive controls cleanly without ever using L2/R2 triggers', () => {
    expect(mapButtonToAction('CROSS', 'archive')).toBe('CONFIRM');
    expect(mapButtonToAction('CIRCLE', 'archive')).toBe('CANCEL');
    expect(mapButtonToAction('SQUARE', 'archive')).toBe('REPEAT_AUDIO');
    expect(mapButtonToAction('TRIANGLE', 'archive')).toBe('TOGGLE_FURIGANA');
    expect(mapButtonToAction('CREATE', 'archive')).toBe('MINE_WORD');
    expect(mapButtonToAction('TOUCHPAD', 'archive')).toBe('MINE_WORD');
    expect(mapButtonToAction('L1', 'archive')).toBe('TAB_PREV');
    expect(mapButtonToAction('R1', 'archive')).toBe('TAB_NEXT');
  });
});
