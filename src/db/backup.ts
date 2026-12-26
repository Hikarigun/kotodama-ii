import { z } from 'zod';
import type { KotodamaBackupEnvelope, KotodamaBackupPayload } from '@/types/save';
import { db, type KotodamaDB } from './database';

const ThemeIdSchema = z.enum([
  'os1994-green',
  'os1994-amber',
  'win95',
  'frutiger-light',
  'frutiger-aurora',
  'modern-dark',
  'modern-light',
]);

const QuizModeSchema = z.enum([
  'meaning',
  'reverse',
  'reading',
  'kanji',
  'grammar',
  'verb',
  'assemble',
  'listen',
  'type',
]);

const PlayerProfileSchema = z.object({
  id: z.literal('main'),
  playerName: z.string().min(1).max(64),
  level: z.number().int().min(1),
  xp: z.number().int().min(0),
  hp: z.number().int().min(0),
  maxHp: z.number().int().min(1),
  fragments: z.number().int().min(0),
  unlockedAct: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  currentRegionId: z.string().min(1),
  sealsEarned: z.array(z.string()),
  towerBestFloor: z.number().int().min(0),
  dailyGoal: z.number().int().min(1).max(500),
  dailyDoneCount: z.number().int().min(0),
  dailyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  streakDays: z.number().int().min(0),
  activeDeckSlotId: z.enum(['slot-1', 'slot-2', 'slot-3']),
  equippedRelicIds: z.array(z.string()).max(3),
  ownedRelicIds: z.array(z.string()),
  unlockedCardIds: z.array(z.string()),
  cardUpgrades: z.record(z.string(), z.number().int().min(0).max(3)),
  placementCompleted: z.boolean(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

const RegionProgressSchema = z.object({
  regionId: z.string().min(1),
  act: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  status: z.enum(['locked', 'unlocked', 'cleared']),
  nodesCleared: z.number().int().min(0).max(8),
  briefedBatchIds: z.array(z.string()),
  bossDefeated: z.boolean(),
  bestAccuracy: z.number().min(0).max(100),
  attempts: z.number().int().min(0),
  updatedAt: z.number(),
});

const DeckSlotSchema = z.object({
  id: z.enum(['slot-1', 'slot-2', 'slot-3']),
  name: z.string().min(1).max(60),
  focusTag: z.string().max(60),
  cardIds: z.array(z.string()).min(8).max(15),
  updatedAt: z.number(),
});

const SrsItemSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['vocab', 'kanji', 'grammar', 'verb', 'mined']),
  itemId: z.string().min(1),
  regionId: z.string().min(1),
  jlpt: z.union([z.literal(5), z.literal(4), z.literal(3), z.literal(0)]),
  box: z.number().int().min(0).max(9),
  masteryPct: z.number().min(0).max(100),
  seen: z.boolean(),
  introducedAt: z.number(),
  correctCount: z.number().int().min(0),
  wrongCount: z.number().int().min(0),
  streak: z.number().int().min(0),
  lapses: z.number().int().min(0),
  lastReviewedAt: z.number().nullable(),
  nextReviewAt: z.number(),
});

const MinedItemSchema = z.object({
  id: z.string().min(1),
  jmdictId: z.string().nullable(),
  expression: z.string().min(1),
  reading: z.string().min(1),
  meaning: z.string().min(1),
  sourceSentence: z.string().optional(),
  sourceTitle: z.string().optional(),
  createdAt: z.number(),
});

const QuarantinedItemSchema = z.object({
  id: z.string().min(1),
  itemId: z.string().min(1),
  kind: z.enum(['vocab', 'kanji', 'grammar', 'verb', 'mined', 'sentence']),
  mode: QuizModeSchema,
  reason: z.string().optional(),
  snapshotPrompt: z.string().optional(),
  createdAt: z.number(),
});

const AchievementSchema = z.object({
  id: z.string().min(1),
  progress: z.number().min(0),
  target: z.number().min(1),
  unlockedAt: z.number().nullable(),
});

const DailyStatSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reviews: z.number().int().min(0),
  battlesWon: z.number().int().min(0),
  battlesLost: z.number().int().min(0),
  cardsPlayed: z.number().int().min(0),
  correctAnswers: z.number().int().min(0),
  wrongAnswers: z.number().int().min(0),
  maxCombo: z.number().int().min(0),
  xpEarned: z.number().int().min(0),
  newItemsLearned: z.number().int().min(0),
});

const SettingsSchema = z.object({
  id: z.literal('main'),
  theme: ThemeIdSchema,
  scanlines: z.boolean(),
  furiganaMode: z.enum(['all', 'unmastered', 'off']),
  ttsEnabled: z.boolean(),
  ttsRate: z.union([z.literal(0.7), z.literal(0.85), z.literal(1.0)]),
  sfxEnabled: z.boolean(),
  sfxVolume: z.number().min(0).max(1),
  gamepadQuizLayout: z.enum(['face-buttons', 'jrpg-menu']),
  gamepadHaptics: z.boolean(),
  confirmEndTurnWithEnergy: z.boolean(),
  showEnBadge: z.boolean(),
});

const ImportedTextSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(200),
  content: z.string().min(1),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const BackupPayloadSchema = z.object({
  profile: z.array(PlayerProfileSchema).min(1).max(1),
  regionProgress: z.array(RegionProgressSchema),
  decks: z.array(DeckSlotSchema).min(1).max(3),
  srsItems: z.array(SrsItemSchema),
  minedItems: z.array(MinedItemSchema),
  quarantinedItems: z.array(QuarantinedItemSchema),
  achievements: z.array(AchievementSchema),
  dailyStats: z.array(DailyStatSchema),
  settings: z.array(SettingsSchema).min(1).max(1),
  importedTexts: z.array(ImportedTextSchema),
});

export const BackupEnvelopeSchema = z.object({
  schemaVersion: z.literal(1),
  app: z.literal('kotodama-ii'),
  exportedAt: z.string().datetime(),
  checksum: z.string().min(8),
  payload: BackupPayloadSchema,
});

/** Deterministic FNV-1a 64-bit hex checksum (works synchronously offline in browser & Node) */
export function computePayloadChecksum(payload: KotodamaBackupPayload): string {
  const serialized = JSON.stringify(payload);
  let h1 = 0xdeadbeef ^ serialized.length;
  let h2 = 0x41c6ce57 ^ serialized.length;
  for (let i = 0; i < serialized.length; i++) {
    const ch = serialized.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

export async function exportBackup(database: KotodamaDB = db): Promise<KotodamaBackupEnvelope> {
  const payload: KotodamaBackupPayload = await database.transaction(
    'r',
    [
      database.profile,
      database.regionProgress,
      database.decks,
      database.srsItems,
      database.minedItems,
      database.quarantinedItems,
      database.achievements,
      database.dailyStats,
      database.settings,
      database.importedTexts,
    ],
    async () => ({
      profile: await database.profile.toArray(),
      regionProgress: await database.regionProgress.toArray(),
      decks: await database.decks.toArray(),
      srsItems: await database.srsItems.toArray(),
      minedItems: await database.minedItems.toArray(),
      quarantinedItems: await database.quarantinedItems.toArray(),
      achievements: await database.achievements.toArray(),
      dailyStats: await database.dailyStats.toArray(),
      settings: await database.settings.toArray(),
      importedTexts: await database.importedTexts.toArray(),
    }),
  );

  return {
    schemaVersion: 1,
    app: 'kotodama-ii',
    exportedAt: new Date().toISOString(),
    checksum: computePayloadChecksum(payload),
    payload,
  };
}

export async function exportBackupJson(database: KotodamaDB = db): Promise<string> {
  const envelope = await exportBackup(database);
  return JSON.stringify(envelope, null, 2);
}

export interface ImportBackupResult {
  ok: boolean;
  error?: string;
  restoredCounts?: {
    srsItems: number;
    regionProgress: number;
    minedItems: number;
    quarantinedItems: number;
    decks: number;
  };
}

export async function importBackupJson(
  rawJson: string,
  database: KotodamaDB = db,
): Promise<ImportBackupResult> {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Arquivo JSON inválido ou malformado.' };
  }

  const parsed = BackupEnvelopeSchema.safeParse(parsedJson);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      error: `Validação Zod falhou em "${firstIssue?.path.join('.') ?? 'root'}": ${firstIssue?.message ?? 'esquema incompatível'}.`,
    };
  }

  const envelope = parsed.data;
  const expectedChecksum = computePayloadChecksum(envelope.payload);
  if (envelope.checksum !== expectedChecksum) {
    return {
      ok: false,
      error: 'Checksum divergente: o arquivo de backup foi alterado ou corrompido.',
    };
  }

  const { payload } = envelope;

  await database.transaction(
    'rw',
    [
      database.profile,
      database.regionProgress,
      database.decks,
      database.srsItems,
      database.minedItems,
      database.quarantinedItems,
      database.achievements,
      database.dailyStats,
      database.settings,
      database.importedTexts,
    ],
    async () => {
      await Promise.all([
        database.profile.clear(),
        database.regionProgress.clear(),
        database.decks.clear(),
        database.srsItems.clear(),
        database.minedItems.clear(),
        database.quarantinedItems.clear(),
        database.achievements.clear(),
        database.dailyStats.clear(),
        database.settings.clear(),
        database.importedTexts.clear(),
      ]);

      await Promise.all([
        database.profile.bulkPut(payload.profile),
        database.regionProgress.bulkPut(payload.regionProgress),
        database.decks.bulkPut(payload.decks),
        database.srsItems.bulkPut(payload.srsItems),
        database.minedItems.bulkPut(payload.minedItems),
        database.quarantinedItems.bulkPut(payload.quarantinedItems),
        database.achievements.bulkPut(payload.achievements),
        database.dailyStats.bulkPut(payload.dailyStats),
        database.settings.bulkPut(payload.settings),
        database.importedTexts.bulkPut(payload.importedTexts),
      ]);
    },
  );

  return {
    ok: true,
    restoredCounts: {
      srsItems: payload.srsItems.length,
      regionProgress: payload.regionProgress.length,
      minedItems: payload.minedItems.length,
      quarantinedItems: payload.quarantinedItems.length,
      decks: payload.decks.length,
    },
  };
}
