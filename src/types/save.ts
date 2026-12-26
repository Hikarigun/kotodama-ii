import type { JlptLevel } from './content';
import type { FuriganaMode, GamepadQuizLayout, ThemeId } from './theme';
import type { QuizMode } from './quiz';

export interface PlayerProfileRecord {
  id: 'main';
  playerName: string;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  fragments: number;
  unlockedAct: 1 | 2 | 3;
  currentRegionId: string;
  sealsEarned: string[];
  towerBestFloor: number;
  dailyGoal: number;
  dailyDoneCount: number;
  dailyDate: string;
  streakDays: number;
  activeDeckSlotId: 'slot-1' | 'slot-2' | 'slot-3';
  equippedRelicIds: string[];
  ownedRelicIds: string[];
  unlockedCardIds: string[];
  cardUpgrades: Record<string, number>;
  placementCompleted: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface RegionProgressRecord {
  regionId: string;
  act: 1 | 2 | 3;
  status: 'locked' | 'unlocked' | 'cleared';
  nodesCleared: number;
  briefedBatchIds: string[];
  bossDefeated: boolean;
  bestAccuracy: number;
  attempts: number;
  updatedAt: number;
}

export interface DeckSlotRecord {
  id: 'slot-1' | 'slot-2' | 'slot-3';
  name: string;
  focusTag: string;
  cardIds: string[];
  updatedAt: number;
}

export type SrsItemKind = 'vocab' | 'kanji' | 'grammar' | 'verb' | 'mined';

export interface SrsItemRecord {
  id: string;
  kind: SrsItemKind;
  itemId: string;
  regionId: string;
  jlpt: JlptLevel | 0;
  box: number;
  masteryPct: number;
  seen: boolean;
  introducedAt: number;
  correctCount: number;
  wrongCount: number;
  streak: number;
  lapses: number;
  lastReviewedAt: number | null;
  nextReviewAt: number;
}

export interface MinedItemRecord {
  id: string;
  jmdictId: string | null;
  expression: string;
  reading: string;
  meaning: string;
  sourceSentence?: string;
  sourceTitle?: string;
  createdAt: number;
}

export interface QuarantinedItemRecord {
  id: string;
  itemId: string;
  kind: SrsItemKind | 'sentence';
  mode: QuizMode;
  reason?: string;
  snapshotPrompt?: string;
  createdAt: number;
}

export interface AchievementRecord {
  id: string;
  progress: number;
  target: number;
  unlockedAt: number | null;
}

export interface DailyStatRecord {
  date: string;
  reviews: number;
  battlesWon: number;
  battlesLost: number;
  cardsPlayed: number;
  correctAnswers: number;
  wrongAnswers: number;
  maxCombo: number;
  xpEarned: number;
  newItemsLearned: number;
}

export interface SettingsRecord {
  id: 'main';
  theme: ThemeId;
  scanlines: boolean;
  furiganaMode: FuriganaMode;
  ttsEnabled: boolean;
  ttsRate: 0.7 | 0.85 | 1.0;
  sfxEnabled: boolean;
  sfxVolume: number;
  gamepadQuizLayout: GamepadQuizLayout;
  gamepadHaptics: boolean;
  confirmEndTurnWithEnergy: boolean;
  showEnBadge: boolean;
}

export interface ImportedTextRecord {
  id: string;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface KotodamaBackupPayload {
  profile: PlayerProfileRecord[];
  regionProgress: RegionProgressRecord[];
  decks: DeckSlotRecord[];
  srsItems: SrsItemRecord[];
  minedItems: MinedItemRecord[];
  quarantinedItems: QuarantinedItemRecord[];
  achievements: AchievementRecord[];
  dailyStats: DailyStatRecord[];
  settings: SettingsRecord[];
  importedTexts: ImportedTextRecord[];
}

export interface KotodamaBackupEnvelope {
  schemaVersion: 1;
  app: 'kotodama-ii';
  exportedAt: string;
  checksum: string;
  payload: KotodamaBackupPayload;
}
