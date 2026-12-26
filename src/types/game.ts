import type { QuizMode } from './quiz';

export type CardType = 'attack' | 'shield' | 'heal' | 'utility' | 'resonance' | 'echo';

export interface CardDefinition {
  id: string;
  name: string;
  jpTag: string;
  type: CardType;
  energyCost: number;
  quizMode: QuizMode;
  basePower: number;
  description: string;
  classic: boolean;
  resonanceWith?: CardType[];
  resonanceQuizModes?: QuizMode[];
  drawCount?: number;
  energyGain?: number;
  shieldPower?: number;
  healPower?: number;
  applyVulnerableTurns?: number;
  silenceEnemy?: boolean;
  exhaustOnPlay?: boolean;
  hitCount?: number;
  maxUpgradeLevel: 3;
}

export type RelicEffectKey =
  | 'start_shield'
  | 'combo_guard'
  | 'kanji_boost'
  | 'listen_boost'
  | 'resonance_energy'
  | 'crit_boost'
  | 'turn_shield'
  | 'heal_on_combo'
  | 'draw_first_turn'
  | 'verb_boost'
  | 'grammar_boost'
  | 'echo_boost';

export interface RelicDefinition {
  id: string;
  name: string;
  jpName: string;
  description: string;
  effectKey: RelicEffectKey | string;
  value?: number;
  actUnlock: 1 | 2 | 3;
}

export type EnemyIntentType = 'attack' | 'heavy_charge' | 'debuff' | 'shield' | 'fog_furigana';

export interface EnemyIntent {
  type: EnemyIntentType;
  value: number;
  label: string;
}

export interface BattleEventLog {
  turn: number;
  kind: 'player' | 'enemy' | 'system' | 'yui' | 'resonance' | 'crit';
  message: string;
}

export interface CardResolutionSummary {
  cardId: string;
  isCorrect: boolean;
  damageDealt: number;
  shieldGained: number;
  hpHealed: number;
  cardsDrawn: number;
  energyGained: number;
  triggeredComboCrit: boolean;
  triggeredResonance: boolean;
  triggeredFogBonus: boolean;
  comboProtectedByRelic: boolean;
  enemyPhaseChanged: boolean;
}

export interface BattleState {
  regionId: string;
  nodeIndex: number;
  isBoss: boolean;
  isTower: boolean;
  towerFloor?: number;
  towerModifierId?: string | null;
  turn: number;
  energy: number;
  maxEnergy: number;
  playerHp: number;
  playerMaxHp: number;
  playerShield: number;
  combo: number;
  maxCombo: number;
  comboGuardUsed: boolean;
  resonanceEnergyUsedThisTurn: boolean;
  enemyId: string;
  enemyName: string;
  enemyJpName: string;
  enemyHp: number;
  enemyMaxHp: number;
  enemyShield: number;
  enemyPhase: 1 | 2;
  enemyVulnerableTurns: number;
  enemySilenced: boolean;
  enemyFogFurigana: boolean;
  enemyIntent: EnemyIntent;
  yuiMidFightTransmission: string | null;
  yuiTransmissionTriggered: boolean;
  drawPile: string[];
  hand: string[];
  discardPile: string[];
  exhaustPile: string[];
  activeRelics: RelicDefinition[];
  lastPlayedCardType: CardType | null;
  lastPlayedQuizMode: QuizMode | null;
  lastResolution: CardResolutionSummary | null;
  log: BattleEventLog[];
  status: 'ongoing' | 'victory' | 'defeat';
}
