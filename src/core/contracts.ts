import type {
  DictEntry,
  JlptLevel,
  KanjiEntry,
  SentenceEntry,
  VerbAdjEntry,
  VocabEntry,
} from '@/types/content';
import type { BattleState, CardDefinition, RelicDefinition } from '@/types/game';
import type { GamepadEngineConfig, InputMode, LogicalAction } from '@/types/input';
import type { QuizMode, QuizQuestion, QuizValidationReport } from '@/types/quiz';
import type { SrsItemRecord } from '@/types/save';

/** Phase 2: Turn-based deckbuilder battle engine contract */
export interface IBattleEngine {
  initBattle(params: {
    regionId: string;
    nodeIndex: number;
    deckCardIds: string[];
    playerHp: number;
    playerMaxHp: number;
    relics: RelicDefinition[];
  }): BattleState;
  drawHand(state: BattleState, count?: number): BattleState;
  resolveCardAnswer(
    state: BattleState,
    card: CardDefinition,
    upgradeLevel: number,
    isCorrect: boolean,
  ): BattleState;
  endTurn(state: BattleState): BattleState;
}

/** Phase 2: Automatic SRS mastery engine (boxes 0..9 / 0%..100%, zero manual Anki rating) */
export interface ISrsMasteryEngine {
  recordOutcome(item: SrsItemRecord, isCorrect: boolean, now?: number): SrsItemRecord;
  isDue(item: SrsItemRecord, now?: number): boolean;
  isMastered(item: SrsItemRecord): boolean;
  isLeech(item: SrsItemRecord): boolean;
  forecastNext7Days(items: SrsItemRecord[], now?: number): number[];
}

/** Phase 2: Strict zero-error quiz validator contract */
export interface IQuizValidator {
  validate(
    question: QuizQuestion,
    context: {
      unlockedRegionIds: Set<string>;
      seenItemIds: Set<string>;
      quarantinedItemIds: Set<string>;
      vocabById?: Map<string, VocabEntry>;
    },
  ): QuizValidationReport;
}

/** Phase 2: Quiz generator contract */
export interface IQuizGenerator {
  generate(params: {
    mode: QuizMode;
    unlockedRegionIds: string[];
    seenItemIds: Set<string>;
    quarantinedItemIds: Set<string>;
    targetRegionId?: string;
    seed?: number;
  }): QuizQuestion;
}

/** Phase 2: Programmatic Japanese conjugator contract */
export type ConjugationForm =
  | 'masu'
  | 'masen'
  | 'mashita'
  | 'masendeshita'
  | 'te'
  | 'ta'
  | 'nai'
  | 'nakatta'
  | 'potential'
  | 'volitional'
  | 'passive'
  | 'causative'
  | 'conditional_ba'
  | 'imperative';

export interface IConjugator {
  conjugate(entry: VerbAdjEntry, form: ConjugationForm): string;
  generateDistractors(entry: VerbAdjEntry, targetForm: ConjugationForm): string[];
}

/** Phase 2: Internal Romaji->Kana IME and DualSense kana-block contract */
export interface IImeEngine {
  romajiToHiragana(input: string): string;
  romajiToKatakana(input: string): string;
  buildDualSenseKanaBlocks(targetKana: string): string[];
}

/** Phase 2: PS5 DualSense gamepad engine (ZERO L2/R2 usage) */
export interface IGamepadEngine {
  start(
    config: GamepadEngineConfig,
    onAction: (action: LogicalAction) => void,
    onInputModeChange: (mode: InputMode) => void,
  ): void;
  stop(): void;
  pulseHaptic(intensity: number, durationMs: number): void;
}

/** Phase 3: TTS & retro SFX contracts */
export interface ITtsEngine {
  speak(text: string, rate: 0.7 | 0.85 | 1.0): void;
  cancel(): void;
}

export interface ISfxEngine {
  play(cue: 'draw' | 'attack' | 'shield' | 'heal' | 'crit' | 'hit' | 'correct' | 'wrong' | 'victory'): void;
}

/** Phase 5: Deinflector & offline dictionary lookup contract */
export interface IDeinflector {
  deinflect(surface: string): string[];
}

export interface IDataLoader {
  loadVocab(level: JlptLevel): Promise<VocabEntry[]>;
  loadKanji(level: JlptLevel): Promise<KanjiEntry[]>;
  loadSentences(level: JlptLevel): Promise<SentenceEntry[]>;
  loadVerbs(): Promise<VerbAdjEntry[]>;
  lookupDictionary(query: string): Promise<DictEntry[]>;
}
