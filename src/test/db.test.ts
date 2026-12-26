import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KotodamaDB, initializeDatabase } from '@/db/database';
import { exportBackupJson, importBackupJson } from '@/db/backup';
import { addMinedItem, exportQuarantineLogJson, quarantineItem, upsertSrsItem } from '@/db/repositories';
import { DUALSENSE_BUTTON_INDEX, FORBIDDEN_TRIGGER_INDICES } from '@/types/input';
import {
  extractSemanticTokens,
  isCorruptedText,
  lookupCuratedPtBr,
  sanitizeKanjiPtGlosses,
} from '@/data/glossary';

describe('KotodamaDB (Dexie) + Backup Zod', () => {
  let testDb: KotodamaDB;

  beforeEach(async () => {
    testDb = new KotodamaDB(`KotodamaTest_${Date.now()}_${Math.random().toString(36).slice(2)}`);
    await initializeDatabase(testDb);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('seeds default profile, settings, 3 decks, and 36 regions idempotently', async () => {
    await initializeDatabase(testDb); // second call must not wipe or duplicate

    const profile = await testDb.profile.get('main');
    const settings = await testDb.settings.get('main');
    const decks = await testDb.decks.toArray();
    const regions = await testDb.regionProgress.toArray();

    expect(profile?.playerName).toBe('Viajante');
    expect(profile?.currentRegionId).toBe('reg-01');
    expect(settings?.theme).toBe('os1994-green');
    expect(settings?.furiganaMode).toBe('unmastered');
    expect(decks).toHaveLength(3);
    expect(regions).toHaveLength(36);
    expect(regions.find((r) => r.regionId === 'reg-01')?.status).toBe('unlocked');
    expect(regions.find((r) => r.regionId === 'reg-02')?.status).toBe('locked');
  });

  it('exports and re-imports full save JSON with Zod validation and checksum', async () => {
    const now = Date.now();
    await upsertSrsItem(
      {
        id: 'vocab:v-1358280',
        kind: 'vocab',
        itemId: 'v-1358280',
        regionId: 'reg-01',
        jlpt: 5,
        box: 3,
        masteryPct: 33,
        seen: true,
        introducedAt: now,
        correctCount: 5,
        wrongCount: 1,
        streak: 3,
        lapses: 1,
        lastReviewedAt: now,
        nextReviewAt: now + 86_400_000,
      },
      testDb,
    );

    await addMinedItem(
      {
        id: 'mine-1',
        jmdictId: '1583080',
        expression: '言霊',
        reading: 'ことだま',
        meaning: 'espírito das palavras',
        sourceTitle: 'Diálogo 01',
        createdAt: now,
      },
      testDb,
    );

    await quarantineItem(
      {
        id: 'q-1',
        itemId: 'v-999',
        kind: 'vocab',
        mode: 'meaning',
        reason: 'Teste de quarentena',
        createdAt: now,
      },
      testDb,
    );

    const exportedJson = await exportBackupJson(testDb);
    const parsed = JSON.parse(exportedJson);
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.app).toBe('kotodama-ii');

    // Import into a brand new empty DB instance
    const restoreDb = new KotodamaDB(`KotodamaRestore_${Date.now()}_${Math.random().toString(36).slice(2)}`);
    try {
      const result = await importBackupJson(exportedJson, restoreDb);
      expect(result.ok).toBe(true);
      expect(result.restoredCounts?.srsItems).toBe(2); // 1 vocab + 1 auto-created mined SRS
      expect(result.restoredCounts?.minedItems).toBe(1);
      expect(result.restoredCounts?.quarantinedItems).toBe(1);
      expect(result.restoredCounts?.regionProgress).toBe(36);

      const qaLog = JSON.parse(await exportQuarantineLogJson(restoreDb));
      expect(qaLog.count).toBe(1);
      expect(qaLog.items[0].itemId).toBe('v-999');
    } finally {
      await restoreDb.delete();
    }
  });

  it('rejects tampered checksum and schema-violating backups', async () => {
    const exportedJson = await exportBackupJson(testDb);
    const tampered = JSON.parse(exportedJson);
    tampered.payload.profile[0].fragments = 999999;

    const checksumFail = await importBackupJson(JSON.stringify(tampered), testDb);
    expect(checksumFail.ok).toBe(false);
    expect(checksumFail.error).toContain('Checksum');

    const schemaFail = await importBackupJson(
      JSON.stringify({ schemaVersion: 1, app: 'kotodama-ii', exportedAt: 'bad', checksum: 'x', payload: {} }),
      testDb,
    );
    expect(schemaFail.ok).toBe(false);
    expect(schemaFail.error).toContain('Zod');
  });
});

describe('Input & Sanitization Invariants (SPEC §2 & §7)', () => {
  it('never binds PS5 DualSense L2 (6) or R2 (7) triggers', () => {
    const boundIndices = Object.values(DUALSENSE_BUTTON_INDEX);
    for (const forbidden of FORBIDDEN_TRIGGER_INDICES) {
      expect(boundIndices).not.toContain(forbidden);
    }
  });

  it('detects corrupted text and cleans KANJIDIC2 anomalies', () => {
    expect(isCorruptedText('')).toBe(true);
    expect(isCorruptedText('texto \uFFFD quebrado')).toBe(true);
    expect(isCorruptedText('a &amp; b')).toBe(true);
    expect(isCorruptedText('quente (clima)')).toBe(false);

    expect(sanitizeKanjiPtGlosses('現', ['presente', 'exist6encia'])).toBe(
      'presente / realidade / aparecer',
    );
    expect(sanitizeKanjiPtGlosses('仮', ['exist6encia'])).toBeNull();
  });

  it('disambiguates SPEC canonical homophones in curated PT-BR glossary', () => {
    const h1 = lookupCuratedPtBr('暑い', 'あつい');
    const h2 = lookupCuratedPtBr('熱い', 'あつい');
    const h3 = lookupCuratedPtBr('厚い', 'あつい');
    expect(h1?.pt).toBe('quente (clima)');
    expect(h2?.pt).toBe('quente (ao toque)');
    expect(h3?.pt).toBe('grosso (espessura)');

    const b1 = lookupCuratedPtBr('橋', 'はし');
    const b2 = lookupCuratedPtBr('箸', 'はし');
    expect(b1?.pt).toBe('ponte');
    expect(b2?.pt).toBe('hashi (palitos)');

    const tokens = extractSemanticTokens(['começar / iniciar', 'to begin']);
    expect(tokens).toContain('comecar');
    expect(tokens).toContain('iniciar');
    expect(tokens).toContain('begin');
  });
});
