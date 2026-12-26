import Dexie, { type EntityTable } from 'dexie';
import type {
  AchievementRecord,
  DailyStatRecord,
  DeckSlotRecord,
  ImportedTextRecord,
  MinedItemRecord,
  PlayerProfileRecord,
  QuarantinedItemRecord,
  RegionProgressRecord,
  SettingsRecord,
  SrsItemRecord,
} from '@/types/save';
import { CAMPAIGN_REGIONS } from '@/data/regions';

export class KotodamaDB extends Dexie {
  profile!: EntityTable<PlayerProfileRecord, 'id'>;
  regionProgress!: EntityTable<RegionProgressRecord, 'regionId'>;
  decks!: EntityTable<DeckSlotRecord, 'id'>;
  srsItems!: EntityTable<SrsItemRecord, 'id'>;
  minedItems!: EntityTable<MinedItemRecord, 'id'>;
  quarantinedItems!: EntityTable<QuarantinedItemRecord, 'id'>;
  achievements!: EntityTable<AchievementRecord, 'id'>;
  dailyStats!: EntityTable<DailyStatRecord, 'date'>;
  settings!: EntityTable<SettingsRecord, 'id'>;
  importedTexts!: EntityTable<ImportedTextRecord, 'id'>;

  constructor(name = 'KotodamaII_DB') {
    super(name);
    this.version(1).stores({
      profile: 'id',
      regionProgress: 'regionId, act, status',
      decks: 'id',
      srsItems: 'id, kind, regionId, jlpt, box, nextReviewAt, seen, lapses, [kind+nextReviewAt]',
      minedItems: 'id, jmdictId, createdAt',
      quarantinedItems: 'id, itemId, kind, mode, createdAt',
      achievements: 'id, unlockedAt',
      dailyStats: 'date',
      settings: 'id',
      importedTexts: 'id, updatedAt',
    });
  }
}

export const db = new KotodamaDB();

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createDefaultProfile(now = Date.now()): PlayerProfileRecord {
  return {
    id: 'main',
    playerName: 'Viajante',
    level: 1,
    xp: 0,
    hp: 100,
    maxHp: 100,
    fragments: 50,
    unlockedAct: 1,
    currentRegionId: 'reg-01',
    sealsEarned: [],
    towerBestFloor: 0,
    dailyGoal: 25,
    dailyDoneCount: 0,
    dailyDate: getTodayIsoDate(),
    streakDays: 1,
    activeDeckSlotId: 'slot-1',
    equippedRelicIds: [],
    ownedRelicIds: [],
    unlockedCardIds: [
      'corte-lexical',
      'barreira-leitura',
      'chama-kanji',
      'elo-particulas',
      'memoria-vital',
      'eco-santuario',
      'lamina-dupla',
      'concentracao',
      'tecelao-frases',
      'tempestade-verbal',
      'tinta-viajante',
      'metamorfose',
      'fluxo-memoria',
    ],
    cardUpgrades: {},
    placementCompleted: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function createDefaultSettings(): SettingsRecord {
  return {
    id: 'main',
    theme: 'os1994-green',
    scanlines: true,
    furiganaMode: 'unmastered',
    ttsEnabled: true,
    ttsRate: 0.85,
    sfxEnabled: true,
    sfxVolume: 0.65,
    gamepadQuizLayout: 'face-buttons',
    gamepadHaptics: true,
    confirmEndTurnWithEnergy: true,
    showEnBadge: true,
  };
}

export function createDefaultDecks(now = Date.now()): DeckSlotRecord[] {
  return [
    {
      id: 'slot-1',
      name: 'Balanceado',
      focusTag: 'Geral',
      cardIds: [
        'corte-lexical',
        'corte-lexical',
        'barreira-leitura',
        'barreira-leitura',
        'chama-kanji',
        'elo-particulas',
        'memoria-vital',
        'eco-santuario',
        'lamina-dupla',
        'tempestade-verbal',
      ],
      updatedAt: now,
    },
    {
      id: 'slot-2',
      name: 'Foco Kanji/Leitura',
      focusTag: 'Kanji & Leitura',
      cardIds: [
        'chama-kanji',
        'chama-kanji',
        'barreira-leitura',
        'barreira-leitura',
        'corte-lexical',
        'concentracao',
        'memoria-vital',
        'eco-santuario',
        'lamina-dupla',
        'tinta-viajante',
      ],
      updatedAt: now,
    },
    {
      id: 'slot-3',
      name: 'Foco Gramática/Verbos',
      focusTag: 'Gramática & Verbos',
      cardIds: [
        'elo-particulas',
        'elo-particulas',
        'tempestade-verbal',
        'tempestade-verbal',
        'tecelao-frases',
        'barreira-leitura',
        'memoria-vital',
        'concentracao',
        'corte-lexical',
        'metamorfose',
      ],
      updatedAt: now,
    },
  ];
}

export function createInitialRegionProgress(now = Date.now()): RegionProgressRecord[] {
  return CAMPAIGN_REGIONS.map((region) => ({
    regionId: region.id,
    act: region.act,
    status: region.id === 'reg-01' ? 'unlocked' : 'locked',
    nodesCleared: 0,
    briefedBatchIds: [],
    bossDefeated: false,
    bestAccuracy: 0,
    attempts: 0,
    updatedAt: now,
  }));
}

/**
 * Idempotently seeds required tables on first launch without overwriting existing save data.
 */
export async function initializeDatabase(database: KotodamaDB = db): Promise<void> {
  const now = Date.now();
  await database.transaction(
    'rw',
    [database.profile, database.settings, database.decks, database.regionProgress],
    async () => {
      const existingProfile = await database.profile.get('main');
      if (!existingProfile) {
        await database.profile.put(createDefaultProfile(now));
      }

      const existingSettings = await database.settings.get('main');
      if (!existingSettings) {
        await database.settings.put(createDefaultSettings());
      }

      const deckCount = await database.decks.count();
      if (deckCount === 0) {
        await database.decks.bulkPut(createDefaultDecks(now));
      }

      const existingRegions = await database.regionProgress.toArray();
      const existingIds = new Set(existingRegions.map((r) => r.regionId));
      const missingRegions = createInitialRegionProgress(now).filter(
        (r) => !existingIds.has(r.regionId),
      );
      if (missingRegions.length > 0) {
        await database.regionProgress.bulkPut(missingRegions);
      }
    },
  );
}
