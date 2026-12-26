import { create } from 'zustand';
import { battleEngine } from '@/core/battleEngine';
import { dataLoader, loadManifest } from '@/core/dataLoader';
import { dualSenseEngine } from '@/core/gamepad';
import { QuizGenerator } from '@/core/quizGenerator';
import { sfxEngine } from '@/core/sfx';
import { createSrsRecord, prioritizeSrsItems, srsMasteryEngine } from '@/core/srsMastery';
import { ttsEngine } from '@/core/tts';
import { ACHIEVEMENTS } from '@/data/achievements';
import { ALL_CARDS, CARD_BY_ID, getCardUnlockCost, getCardUpgradeCost } from '@/data/cards';
import { ALL_GRAMMAR_TEMPLATES } from '@/data/grammar';
import type { GrammarQuestionTemplate } from '@/data/grammar/types';
import { CAMPAIGN_REGIONS } from '@/data/regions';
import { pickBossRelicChoices, RELIC_BY_ID } from '@/data/relics';
import { db, getTodayIsoDate, initializeDatabase } from '@/db/database';
import { addMinedItem, quarantineItem, updateSettings, upsertSrsItem } from '@/db/repositories';
import { useAppStore } from '@/store/useAppStore';
import type {
  KanjiEntry,
  SentenceEntry,
  VerbAdjEntry,
  VocabEntry,
} from '@/types/content';
import type { BattleState, CardDefinition, RelicDefinition } from '@/types/game';
import type { QuizMode, QuizQuestion } from '@/types/quiz';
import type {
  AchievementRecord,
  DailyStatRecord,
  DeckSlotRecord,
  ImportedTextRecord,
  MinedItemRecord,
  PlayerProfileRecord,
  RegionProgressRecord,
  SettingsRecord,
  SrsItemRecord,
} from '@/types/save';

export interface BriefingBatch {
  regionId: string;
  batchIndex: number;
  vocab: VocabEntry[];
  kanji: KanjiEntry[];
  verbs: VerbAdjEntry[];
  grammar: GrammarQuestionTemplate[];
  sentences: SentenceEntry[];
}

export interface ActiveChallenge {
  card: CardDefinition;
  cardIndexInHand: number;
  upgradeLevel: number;
  question: QuizQuestion;
  furiganaOverride: boolean | null; // null = follow settings/fog
  answered: boolean;
  isCorrect: boolean | null;
  chosenLabel: string | null;
  srsBeforeBox: number;
  srsAfterBox: number;
}

export interface VictoryRewardState {
  regionId: string;
  nodeIndex: number;
  isBoss: boolean;
  isTower: boolean;
  towerFloor?: number;
  xpEarned: number;
  fragmentsEarned: number;
  sealEarned: string | null;
  relicChoices: RelicDefinition[];
  unlockedRegionName: string | null;
}

export type DojoSessionKind = 'srs-review' | 'leech-drill' | 'free-practice';

export interface DojoSessionState {
  kind: DojoSessionKind;
  title: string;
  totalQuestions: number;
  currentIndex: number;
  correctCount: number;
  wrongCount: number;
  filterRegionId: string | 'all';
  filterMode: QuizMode | 'mixed';
  priorityItemIds: string[];
  question: QuizQuestion;
  furiganaOverride: boolean | null;
  answered: boolean;
  isCorrect: boolean | null;
  chosenLabel: string | null;
  srsBeforeBox: number;
  srsAfterBox: number;
  finished: boolean;
}

interface GameStoreState {
  ready: boolean;
  datasetsFullyLoaded: boolean;
  loadingMessage: string;
  error: string | null;

  // Datasets in memory
  vocab: VocabEntry[];
  kanji: KanjiEntry[];
  verbs: VerbAdjEntry[];
  sentences: SentenceEntry[];
  generator: QuizGenerator | null;

  // Persisted records
  profile: PlayerProfileRecord | null;
  settings: SettingsRecord | null;
  decks: DeckSlotRecord[];
  regionProgress: Record<string, RegionProgressRecord>;
  srsMap: Record<string, SrsItemRecord>;
  quarantinedIds: Set<string>;
  minedItems: MinedItemRecord[];
  importedTexts: ImportedTextRecord[];
  achievements: Record<string, AchievementRecord>;
  dailyStatsHistory: DailyStatRecord[];
  dojoSessionsCompleted: number;

  // Live Expedition & Dojo state
  selectedNodeIndex: number;
  battle: BattleState | null;
  selectedHandIndex: number;
  activeChallenge: ActiveChallenge | null;
  activeBriefing: BriefingBatch | null;
  activeDojoSession: DojoSessionState | null;
  victoryReward: VictoryRewardState | null;
  sessionCorrect: number;
  sessionTotal: number;
  yuiLogs: string[];

  // Actions
  bootGame: () => Promise<void>;
  reloadPersistence: () => Promise<void>;
  patchSettings: (patch: Partial<Omit<SettingsRecord, 'id'>>) => Promise<void>;

  // Region, Briefing (i+1), and Battle
  getSeenItemIdSet: () => Set<string>;
  getUnlockedRegionIds: () => string[];
  getUnseenCountForRegion: (regionId: string) => number;
  openBriefingForRegion: (regionId: string) => boolean;
  completeActiveBriefing: () => Promise<void>;
  closeBriefing: () => void;

  travelToRegion: (regionId: string) => Promise<void>;
  selectNodeIndex: (nodeIndex: number) => void;
  startRegionBattle: (nodeIndex?: number) => void;
  startTowerBattle: (floor?: number, modifierId?: string | null) => void;
  setSelectedHandIndex: (idx: number) => void;
  playCardFromHand: (handIdx: number) => void;
  toggleChallengeFurigana: () => void;
  submitChallengeAnswer: (isCorrect: boolean, chosenLabel: string) => Promise<void>;
  continueAfterChallenge: () => Promise<void>;
  cancelActiveChallenge: () => void;
  quarantineActiveQuestion: (reason?: string) => Promise<void>;
  endPlayerTurn: () => Promise<void>;
  claimBossRelic: (relicId: string | null) => Promise<void>;
  dismissVictoryReward: () => void;

  // Deck & Relics (Arsenal)
  selectDeckSlot: (slotId: 'slot-1' | 'slot-2' | 'slot-3') => Promise<void>;
  addCardToActiveDeck: (cardId: string) => Promise<void>;
  removeCardFromActiveDeck: (indexInDeck: number) => Promise<void>;
  unlockCardWithFragments: (cardId: string) => Promise<void>;
  upgradeCardWithFragments: (cardId: string) => Promise<void>;
  toggleEquipRelic: (relicId: string) => Promise<void>;

  // Dojo, Placement & Achievements (Phase 4)
  syncAchievements: () => Promise<void>;
  startDojoSession: (params: {
    kind: DojoSessionKind;
    count: number;
    regionId: string | 'all';
    mode: QuizMode | 'mixed';
  }) => boolean;
  submitDojoAnswer: (isCorrect: boolean, chosenLabel: string) => Promise<void>;
  nextDojoQuestion: () => Promise<void>;
  toggleDojoFurigana: () => void;
  quarantineDojoQuestion: () => Promise<void>;
  closeDojoSession: () => void;
  applyQuickPlacement: (regionIds: string[]) => Promise<number>;

  // Archive, Mining (1-Click SRS & Eco Pessoal) & Imported Texts (Phase 5)
  mineWordToNetwork: (payload: {
    expression: string;
    reading: string;
    meaning: string;
    jmdictId?: string | null;
    sourceSentence?: string;
    sourceTitle?: string;
  }) => Promise<MinedItemRecord>;
  removeMinedWord: (minedId: string) => Promise<void>;
  saveImportedText: (
    title: string,
    content: string,
    existingId?: string,
  ) => Promise<ImportedTextRecord>;
  deleteImportedText: (id: string) => Promise<void>;
}

function getLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor(xp / 120) + 1);
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  ready: false,
  datasetsFullyLoaded: false,
  loadingMessage: 'Inicializando Rede das Palavras...',
  error: null,

  vocab: [],
  kanji: [],
  verbs: [],
  sentences: [],
  generator: null,

  profile: null,
  settings: null,
  decks: [],
  regionProgress: {},
  srsMap: {},
  quarantinedIds: new Set(),
  minedItems: [],
  importedTexts: [],
  achievements: {},
  dailyStatsHistory: [],
  dojoSessionsCompleted: 0,

  selectedNodeIndex: 0,
  battle: null,
  selectedHandIndex: 0,
  activeChallenge: null,
  activeBriefing: null,
  activeDojoSession: null,
  victoryReward: null,
  sessionCorrect: 0,
  sessionTotal: 0,
  yuiLogs: [
    'YUI: Sinal estabelecido no Terminal OS 1994. Bem-vindo de volta, Viajante.',
    'YUI: Nenhum termo inédito entra em combate sem Briefing prévio (protocolo i+1).',
  ],

  bootGame: async () => {
    try {
      set({ loadingMessage: 'Sincronizando IndexedDB (Dexie)...', error: null });
      await initializeDatabase();
      await get().reloadPersistence();

      set({ loadingMessage: 'Carregando base inicial JLPT N5 e Verbos...' });
      const [manifest, v5, k5, verbs, s5] = await Promise.all([
        loadManifest(),
        dataLoader.loadVocab(5),
        dataLoader.loadKanji(5),
        dataLoader.loadVerbs(),
        dataLoader.loadSentences(5),
      ]);

      useAppStore.getState().setManifest(manifest);
      useAppStore.getState().setDbReady(true);

      const initialGenerator = new QuizGenerator({
        vocab: v5,
        kanji: k5,
        verbs,
        sentences: s5,
        grammar: ALL_GRAMMAR_TEMPLATES,
      });

      const currentRegion = get().profile?.currentRegionId ?? 'reg-01';
      const regProg = get().regionProgress[currentRegion];
      const nextNode = Math.min(7, regProg?.nodesCleared ?? 0);

      set({
        vocab: v5,
        kanji: k5,
        verbs,
        sentences: s5,
        generator: initialGenerator,
        selectedNodeIndex: nextNode,
        ready: true,
        datasetsFullyLoaded: false,
        loadingMessage: 'Terminal pronto (N5 ativo · hidratando N4/N3 em segundo plano).',
      });

      // Lazy background hydration of Act II (N4) & Act III (N3) chunks without blocking first paint
      void Promise.all([
        dataLoader.loadVocab(4),
        dataLoader.loadVocab(3),
        dataLoader.loadKanji(4),
        dataLoader.loadKanji(3),
        dataLoader.loadSentences(4),
        dataLoader.loadSentences(3),
      ])
        .then(([v4, v3, k4, k3, s4, s3]) => {
          const fullVocab = [...v5, ...v4, ...v3];
          const fullKanji = [...k5, ...k4, ...k3];
          const fullSentences = [...s5, ...s4, ...s3];
          const fullGenerator = new QuizGenerator({
            vocab: fullVocab,
            kanji: fullKanji,
            verbs,
            sentences: fullSentences,
            grammar: ALL_GRAMMAR_TEMPLATES,
          });
          set({
            vocab: fullVocab,
            kanji: fullKanji,
            sentences: fullSentences,
            generator: fullGenerator,
            datasetsFullyLoaded: true,
            loadingMessage: 'Terminal pronto (N5–N3 completos em cache).',
          });
        })
        .catch(() => {
          // If completely offline before N4/N3 were ever fetched, N5 remains 100% playable!
        });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Falha crítica ao inicializar o sistema.',
        ready: false,
      });
    }
  },

  reloadPersistence: async () => {
    const [
      profile,
      settings,
      decks,
      regionsArr,
      srsArr,
      quarArr,
      minedArr,
      importedArr,
      achArr,
      statsArr,
    ] = await Promise.all([
      db.profile.get('main'),
      db.settings.get('main'),
      db.decks.toArray(),
      db.regionProgress.toArray(),
      db.srsItems.toArray(),
      db.quarantinedItems.toArray(),
      db.minedItems.toArray(),
      db.importedTexts.toArray(),
      db.achievements.toArray(),
      db.dailyStats.toArray(),
    ]);

    const today = getTodayIsoDate();
    let finalProfile = profile ?? null;
    if (finalProfile && finalProfile.dailyDate !== today) {
      finalProfile = {
        ...finalProfile,
        dailyDate: today,
        dailyDoneCount: 0,
        updatedAt: Date.now(),
      };
      await db.profile.put(finalProfile);
    }

    if (settings) {
      useAppStore.getState().setTheme(settings.theme);
      useAppStore.getState().setScanlines(settings.scanlines);
      ttsEngine.setEnabled(settings.ttsEnabled);
      sfxEngine.configure(settings.sfxEnabled, settings.sfxVolume);
      dualSenseEngine.setConfig({ hapticsEnabled: settings.gamepadHaptics });
    }

    const regionProgress: Record<string, RegionProgressRecord> = {};
    for (const r of regionsArr) regionProgress[r.regionId] = r;

    const srsMap: Record<string, SrsItemRecord> = {};
    for (const s of srsArr) srsMap[s.itemId] = s;

    const achievements: Record<string, AchievementRecord> = {};
    for (const a of achArr) achievements[a.id] = a;

    const dojoAch = achievements['ach-dojo-3'];

    set({
      profile: finalProfile,
      settings: settings ?? null,
      decks,
      regionProgress,
      srsMap,
      quarantinedIds: new Set(quarArr.map((q) => q.itemId)),
      minedItems: minedArr.sort((a, b) => b.createdAt - a.createdAt),
      importedTexts: importedArr.sort((a, b) => b.updatedAt - a.updatedAt),
      achievements,
      dailyStatsHistory: statsArr.sort((a, b) => a.date.localeCompare(b.date)),
      dojoSessionsCompleted: dojoAch?.progress ?? 0,
    });
  },

  patchSettings: async (patch) => {
    const current = get().settings;
    if (!current) return;
    const next = { ...current, ...patch };
    await updateSettings(patch);
    useAppStore.getState().setTheme(next.theme);
    useAppStore.getState().setScanlines(next.scanlines);
    ttsEngine.setEnabled(next.ttsEnabled);
    sfxEngine.configure(next.sfxEnabled, next.sfxVolume);
    dualSenseEngine.setConfig({ hapticsEnabled: next.gamepadHaptics });
    set({ settings: next });
  },

  getSeenItemIdSet: () => {
    const map = get().srsMap;
    const seen = new Set<string>();
    for (const rec of Object.values(map)) {
      if (rec.seen) seen.add(rec.itemId);
    }
    return seen;
  },

  getUnlockedRegionIds: () => {
    const prog = get().regionProgress;
    return CAMPAIGN_REGIONS.filter((r) => {
      const p = prog[r.id];
      return p ? p.status !== 'locked' : r.id === 'reg-01';
    }).map((r) => r.id);
  },

  getUnseenCountForRegion: (regionId) => {
    const seen = get().getSeenItemIdSet();
    const { vocab, kanji, verbs } = get();
    const vCount = vocab.filter((v) => v.regionId === regionId && !seen.has(v.id)).length;
    const kCount = kanji.filter((k) => k.regionId === regionId && !seen.has(k.literal)).length;
    const vbCount = verbs.filter((vb) => vb.regionId === regionId && !seen.has(vb.id)).length;
    const gCount = ALL_GRAMMAR_TEMPLATES.filter((g) => g.regionId === regionId && !seen.has(g.id)).length;
    return vCount + kCount + vbCount + gCount;
  },

  openBriefingForRegion: (regionId) => {
    const { vocab, kanji, verbs, sentences } = get();
    const seen = get().getSeenItemIdSet();

    const regVocab = vocab.filter((v) => v.regionId === regionId && !seen.has(v.id));
    const regKanji = kanji.filter((k) => k.regionId === regionId && !seen.has(k.literal));
    const regVerbs = verbs.filter((vb) => vb.regionId === regionId && !seen.has(vb.id));
    const regGrammar = ALL_GRAMMAR_TEMPLATES.filter((g) => g.regionId === regionId && !seen.has(g.id));
    const regSentences = sentences.filter((s) => s.regionId === regionId && !seen.has(s.id));

    if (
      regVocab.length === 0 &&
      regKanji.length === 0 &&
      regVerbs.length === 0 &&
      regGrammar.length === 0
    ) {
      set((s) => ({
        yuiLogs: [
          `YUI: Todo o conteúdo principal do setor ${regionId.toUpperCase()} já foi transmitido em Briefing!`,
          ...s.yuiLogs.slice(0, 14),
        ],
      }));
      return false;
    }

    // First batch of a region always includes enough same-POS vocab (nouns/pronouns/kanji words)
    // so every single quiz mode (meaning, reverse, reading, kanji, grammar, verb, assemble, listen, type) works cleanly!
    const existingRegSeenVocab = vocab.filter((v) => v.regionId === regionId && seen.has(v.id)).length;
    let vocabBatch: VocabEntry[];
    if (existingRegSeenVocab === 0) {
      const nouns = regVocab.filter((v) => v.pos === 'noun').slice(0, 6);
      const kanjiWords = regVocab
        .filter((v) => v.kanjiChars.length > 0 && !nouns.includes(v))
        .slice(0, 4);
      const others = regVocab
        .filter((v) => !nouns.includes(v) && !kanjiWords.includes(v))
        .slice(0, 4);
      vocabBatch = [...nouns, ...kanjiWords, ...others];
    } else {
      vocabBatch = regVocab.slice(0, 10);
    }

    const kanjiBatch = regKanji.slice(0, existingRegSeenVocab === 0 ? 5 : 3);
    const verbBatch = regVerbs.slice(0, 4);
    const grammarBatch = regGrammar.slice(0, 2);
    const sentenceBatch = regSentences.slice(0, 8);

    const prevBatches = get().regionProgress[regionId]?.briefedBatchIds.length ?? 0;

    set({
      activeBriefing: {
        regionId,
        batchIndex: prevBatches + 1,
        vocab: vocabBatch,
        kanji: kanjiBatch,
        verbs: verbBatch,
        grammar: grammarBatch,
        sentences: sentenceBatch,
      },
    });
    sfxEngine.play('ui_confirm');
    return true;
  },

  completeActiveBriefing: async () => {
    const batch = get().activeBriefing;
    if (!batch) return;
    const now = Date.now();
    const newRecords: SrsItemRecord[] = [];

    for (const v of batch.vocab) {
      newRecords.push(
        createSrsRecord({ kind: 'vocab', itemId: v.id, regionId: v.regionId, jlpt: v.jlpt, seen: true, now }),
      );
    }
    for (const k of batch.kanji) {
      newRecords.push(
        createSrsRecord({ kind: 'kanji', itemId: k.literal, regionId: k.regionId, jlpt: k.jlpt, seen: true, now }),
      );
    }
    for (const vb of batch.verbs) {
      newRecords.push(
        createSrsRecord({ kind: 'verb', itemId: vb.id, regionId: vb.regionId, jlpt: vb.jlpt, seen: true, now }),
      );
    }
    for (const g of batch.grammar) {
      newRecords.push(
        createSrsRecord({ kind: 'grammar', itemId: g.id, regionId: g.regionId, jlpt: g.jlpt, seen: true, now }),
      );
    }
    // Mark batch sentences as seen in memory/srs for assemble mode
    for (const s of batch.sentences) {
      newRecords.push(
        createSrsRecord({ kind: 'vocab', itemId: s.id, regionId: s.regionId, jlpt: s.jlpt, seen: true, now }),
      );
    }

    await db.srsItems.bulkPut(newRecords);

    const regProg = get().regionProgress[batch.regionId];
    if (regProg) {
      const batchId = `${batch.regionId}-b${batch.batchIndex}`;
      const updatedProg: RegionProgressRecord = {
        ...regProg,
        briefedBatchIds: Array.from(new Set([...regProg.briefedBatchIds, batchId])),
        updatedAt: now,
      };
      await db.regionProgress.put(updatedProg);
      set((s) => ({
        regionProgress: { ...s.regionProgress, [batch.regionId]: updatedProg },
      }));
    }

    const updatedSrs = { ...get().srsMap };
    for (const r of newRecords) updatedSrs[r.itemId] = r;

    const region = CAMPAIGN_REGIONS.find((r) => r.id === batch.regionId);
    set((s) => ({
      srsMap: updatedSrs,
      activeBriefing: null,
      yuiLogs: [
        `YUI: Briefing #${batch.batchIndex} de ${region?.name ?? batch.regionId} assimilado (${batch.vocab.length} palavras, ${batch.kanji.length} kanjis, ${batch.verbs.length} verbos).`,
        ...s.yuiLogs.slice(0, 14),
      ],
    }));

    sfxEngine.play('correct');
    if (!get().battle) {
      get().startRegionBattle(get().selectedNodeIndex);
    }
  },

  closeBriefing: () => set({ activeBriefing: null }),

  travelToRegion: async (regionId) => {
    const prog = get().regionProgress[regionId];
    if (!prog || prog.status === 'locked') return;
    const profile = get().profile;
    if (!profile) return;

    const updatedProfile: PlayerProfileRecord = {
      ...profile,
      currentRegionId: regionId,
      updatedAt: Date.now(),
    };
    await db.profile.put(updatedProfile);

    const region = CAMPAIGN_REGIONS.find((r) => r.id === regionId);
    set((s) => ({
      profile: updatedProfile,
      selectedNodeIndex: Math.min(7, prog.nodesCleared),
      battle: null,
      activeChallenge: null,
      victoryReward: null,
      yuiLogs: [
        `YUI: Coordenadas ajustadas para ${region?.name ?? regionId} (${region?.jpName ?? ''}).`,
        ...s.yuiLogs.slice(0, 14),
      ],
    }));
    useAppStore.getState().setActiveTab('expedition');
    sfxEngine.play('ui_confirm');
  },

  selectNodeIndex: (nodeIndex) => {
    set({ selectedNodeIndex: Math.max(0, Math.min(7, nodeIndex)) });
    sfxEngine.play('ui_move');
  },

  startRegionBattle: (nodeIndexOverride) => {
    const { profile, decks, vocab } = get();
    if (!profile) return;
    const regionId = profile.currentRegionId;
    const nodeIndex = nodeIndexOverride ?? get().selectedNodeIndex;

    // Strict i+1 Gate: if player hasn't seen items in this region yet, launch Yui's Briefing first!
    const seen = get().getSeenItemIdSet();
    const seenInRegion = vocab.filter((v) => v.regionId === regionId && seen.has(v.id)).length;
    if (seenInRegion < 4) {
      const opened = get().openBriefingForRegion(regionId);
      if (opened) return;
    }

    const activeDeck = decks.find((d) => d.id === profile.activeDeckSlotId) ?? decks[0];
    const deckCardIds = activeDeck?.cardIds ?? [
      'corte-lexical',
      'barreira-leitura',
      'chama-kanji',
      'elo-particulas',
      'memoria-vital',
      'eco-santuario',
      'lamina-dupla',
      'tempestade-verbal',
    ];
    const relics = profile.equippedRelicIds
      .map((id) => RELIC_BY_ID[id])
      .filter((r): r is RelicDefinition => Boolean(r));

    const battle = battleEngine.initBattle({
      regionId,
      nodeIndex,
      deckCardIds,
      playerHp: profile.hp > 0 ? profile.hp : profile.maxHp,
      playerMaxHp: profile.maxHp,
      relics,
      cardCatalog: CARD_BY_ID,
      seed: Date.now() & 0xfffffff,
    });

    sfxEngine.play('draw');
    set({
      selectedNodeIndex: nodeIndex,
      battle,
      selectedHandIndex: 0,
      activeChallenge: null,
      victoryReward: null,
    });
  },

  startTowerBattle: (floorOverride, modifierId = 'srs-surge') => {
    const { profile, decks } = get();
    if (!profile) return;
    if (!profile.sealsEarned.includes('reg-01')) return;

    const floor = floorOverride ?? Math.max(1, profile.towerBestFloor + 1);
    const activeDeck = decks.find((d) => d.id === profile.activeDeckSlotId) ?? decks[0];
    const deckCardIds = activeDeck?.cardIds ?? [];
    const relics = profile.equippedRelicIds
      .map((id) => RELIC_BY_ID[id])
      .filter((r): r is RelicDefinition => Boolean(r));

    const battle = battleEngine.initBattle({
      regionId: profile.currentRegionId,
      nodeIndex: (floor - 1) % 7,
      deckCardIds,
      playerHp: profile.maxHp,
      playerMaxHp: profile.maxHp,
      relics,
      cardCatalog: CARD_BY_ID,
      seed: Date.now() & 0xfffffff,
      isTower: true,
      towerFloor: floor,
      towerModifierId: modifierId,
    });

    sfxEngine.play('draw');
    useAppStore.getState().setActiveTab('expedition');
    set((s) => ({
      battle,
      selectedHandIndex: 0,
      activeChallenge: null,
      victoryReward: null,
      yuiLogs: [
        `YUI: Entrando na Torre Infinita · Andar ${floor} (priorizando revisões SRS e Memórias Instáveis).`,
        ...s.yuiLogs.slice(0, 14),
      ],
    }));
  },

  setSelectedHandIndex: (idx) => {
    const handLen = get().battle?.hand.length ?? 0;
    if (handLen === 0) return;
    const wrapped = ((idx % handLen) + handLen) % handLen;
    if (wrapped !== get().selectedHandIndex) {
      sfxEngine.play('ui_move');
      set({ selectedHandIndex: wrapped });
    }
  },

  playCardFromHand: (handIdx) => {
    const { battle, generator, profile, srsMap, quarantinedIds, minedItems } = get();
    if (!battle || battle.status !== 'ongoing' || !generator || !profile) return;
    if (get().activeChallenge) return;

    const cardId = battle.hand[handIdx];
    if (!cardId) return;
    const card = CARD_BY_ID[cardId];
    if (!card) return;

    if (!battleEngine.canPlayCard(battle, card)) {
      sfxEngine.play('wrong');
      set((s) => ({
        yuiLogs: [
          `YUI: Energia insuficiente para ${card.name} (custa ${card.energyCost}, disponível ${battle.energy}).`,
          ...s.yuiLogs.slice(0, 14),
        ],
      }));
      return;
    }

    const unlockedRegionIds = get().getUnlockedRegionIds();
    const seenItemIds = get().getSeenItemIdSet();
    const prioritizedSrs = prioritizeSrsItems(Object.values(srsMap)).map((i) => i.itemId);
    const minedIds = minedItems.map((m) => (m.jmdictId ? `v-${m.jmdictId}` : m.id));
    const prioritized =
      card.type === 'echo'
        ? [...minedIds, ...prioritizedSrs]
        : battle.isTower
          ? prioritizedSrs
          : prioritizedSrs.slice(0, 12);

    // Try card's primary mode; for Personal Echo cards (SPEC §5.2 & §6.4), draw EXCLUSIVELY from
    // player-mined words when available before falling back to unlocked SRS pool.
    let question: QuizQuestion | null = null;
    if (card.type === 'echo' && minedItems.length > 0) {
      question = generator.generateMinedQuestion({
        minedItems,
        mode: card.quizMode,
        quarantinedItemIds: quarantinedIds,
        prioritizedItemIds: prioritizedSrs,
        seed: (Date.now() + handIdx * 997) & 0xfffffff,
      });
    }

    if (!question) {
      const modesToTry = [card.quizMode, 'meaning', 'reverse', 'type'] as const;
      for (const mode of modesToTry) {
        try {
          question = generator.generate({
            mode,
            unlockedRegionIds,
            seenItemIds,
            quarantinedItemIds: quarantinedIds,
            targetRegionId: battle.isTower ? undefined : battle.regionId,
            prioritizedItemIds: prioritized,
            seed: (Date.now() + handIdx * 997) & 0xfffffff,
          });
          break;
        } catch {
          // try next eligible mode
        }
      }
    }

    if (!question) {
      get().openBriefingForRegion(battle.regionId);
      return;
    }

    const existingSrs = srsMap[question.itemId];
    const upgradeLevel = profile.cardUpgrades[card.id] ?? 0;

    set({
      selectedHandIndex: handIdx,
      activeChallenge: {
        card,
        cardIndexInHand: handIdx,
        upgradeLevel,
        question,
        furiganaOverride: null,
        answered: false,
        isCorrect: null,
        chosenLabel: null,
        srsBeforeBox: existingSrs?.box ?? 0,
        srsAfterBox: existingSrs?.box ?? 0,
      },
    });

    sfxEngine.play('ui_confirm');
    const rate = get().settings?.ttsRate ?? 0.85;
    if (question.mode === 'listen' && question.promptAudioText) {
      ttsEngine.speak(question.promptAudioText, rate);
    }
  },

  toggleChallengeFurigana: () => {
    const ch = get().activeChallenge;
    const battle = get().battle;
    if (!ch) return;
    if (battle?.enemyFogFurigana && !ch.answered) {
      sfxEngine.play('wrong');
      return;
    }
    set({
      activeChallenge: {
        ...ch,
        furiganaOverride: ch.furiganaOverride === null ? true : !ch.furiganaOverride,
      },
    });
    sfxEngine.play('ui_move');
  },

  submitChallengeAnswer: async (isCorrect, chosenLabel) => {
    const { activeChallenge, battle, profile, srsMap } = get();
    if (!activeChallenge || activeChallenge.answered || !battle || !profile) return;

    const now = Date.now();
    const q = activeChallenge.question;

    // 1. Automatic SRS update (SPEC §2.5 — zero manual Anki buttons)
    const prevSrs =
      srsMap[q.itemId] ??
      createSrsRecord({
        kind: q.itemKind === 'sentence' ? 'vocab' : q.itemKind,
        itemId: q.itemId,
        regionId: q.regionId,
        jlpt: q.jlpt,
        seen: true,
        now,
      });
    const nextSrs = srsMasteryEngine.recordOutcome(prevSrs, isCorrect, now);
    await upsertSrsItem(nextSrs);

    // 2. Resolve card in battle engine
    const nextBattle = battleEngine.resolveCardAnswer(
      battle,
      activeChallenge.card,
      activeChallenge.upgradeLevel,
      isCorrect,
      CARD_BY_ID,
      now & 0xfffffff,
    );

    // 3. Audio SFX & DualSense subtle haptics
    if (isCorrect) {
      if (nextBattle.lastResolution?.triggeredComboCrit) {
        sfxEngine.play('crit');
        dualSenseEngine.pulseHaptic(0.75, 110);
      } else if (activeChallenge.card.type === 'shield') {
        sfxEngine.play('shield');
        dualSenseEngine.pulseHaptic(0.35, 55);
      } else if (activeChallenge.card.type === 'heal') {
        sfxEngine.play('heal');
        dualSenseEngine.pulseHaptic(0.3, 55);
      } else {
        sfxEngine.play('attack');
        dualSenseEngine.pulseHaptic(0.45, 70);
      }
    } else {
      sfxEngine.play('wrong');
      dualSenseEngine.pulseHaptic(0.6, 130);
    }

    // 4. Update daily progress & profile HP
    const today = getTodayIsoDate();
    const updatedProfile: PlayerProfileRecord = {
      ...profile,
      hp: nextBattle.playerHp,
      dailyDate: today,
      dailyDoneCount: profile.dailyDate === today ? profile.dailyDoneCount + 1 : 1,
      updatedAt: now,
    };
    await db.profile.put(updatedProfile);

    const existingStat = await db.dailyStats.get(today);
    await db.dailyStats.put({
      date: today,
      reviews: (existingStat?.reviews ?? 0) + 1,
      battlesWon: existingStat?.battlesWon ?? 0,
      battlesLost: existingStat?.battlesLost ?? 0,
      cardsPlayed: (existingStat?.cardsPlayed ?? 0) + 1,
      correctAnswers: (existingStat?.correctAnswers ?? 0) + (isCorrect ? 1 : 0),
      wrongAnswers: (existingStat?.wrongAnswers ?? 0) + (isCorrect ? 0 : 1),
      maxCombo: Math.max(existingStat?.maxCombo ?? 0, nextBattle.maxCombo),
      xpEarned: existingStat?.xpEarned ?? 0,
      newItemsLearned: existingStat?.newItemsLearned ?? 0,
    });

    const newYuiLogs = [...get().yuiLogs];
    if (nextBattle.lastResolution?.enemyPhaseChanged && nextBattle.yuiMidFightTransmission) {
      newYuiLogs.unshift(`YUI [FASE 2]: "${nextBattle.yuiMidFightTransmission}"`);
    }

    set({
      profile: updatedProfile,
      srsMap: { ...srsMap, [q.itemId]: nextSrs },
      battle: nextBattle,
      selectedHandIndex: Math.min(
        get().selectedHandIndex,
        Math.max(0, nextBattle.hand.length - 1),
      ),
      sessionCorrect: get().sessionCorrect + (isCorrect ? 1 : 0),
      sessionTotal: get().sessionTotal + 1,
      yuiLogs: newYuiLogs.slice(0, 15),
      activeChallenge: {
        ...activeChallenge,
        answered: true,
        isCorrect,
        chosenLabel,
        srsBeforeBox: prevSrs.box,
        srsAfterBox: nextSrs.box,
      },
    });
  },

  continueAfterChallenge: async () => {
    const { battle, profile, regionProgress } = get();
    set({ activeChallenge: null });
    if (!battle || !profile) return;

    if (battle.status === 'victory') {
      sfxEngine.play('victory');
      dualSenseEngine.pulseHaptic(0.65, 160);

      const now = Date.now();
      const region = CAMPAIGN_REGIONS.find((r) => r.id === battle.regionId) ?? CAMPAIGN_REGIONS[0]!;
      const xpEarned = battle.isBoss ? 90 + region.act * 30 : 35 + region.act * 15;
      const baseFrag = battle.isBoss ? 55 + region.act * 15 : 22 + region.act * 8;
      const fragmentsEarned =
        battle.towerModifierId === 'srs-surge' ? Math.round(baseFrag * 1.25) : baseFrag;

      const nextXp = profile.xp + xpEarned;
      const nextLevel = getLevelFromXp(nextXp);
      const nextMaxHp = 100 + (nextLevel - 1) * 5;
      const newSeals = [...profile.sealsEarned];
      let sealEarned: string | null = null;
      let relicChoices: RelicDefinition[] = [];
      let unlockedRegionName: string | null = null;
      let unlockedAct = profile.unlockedAct;

      if (!battle.isTower) {
        const curProg = regionProgress[region.id];
        const nextNodesCleared = Math.max(curProg?.nodesCleared ?? 0, battle.nodeIndex + 1);
        const bossDefeated = Boolean(curProg?.bossDefeated || battle.isBoss);
        const accuracy =
          get().sessionTotal > 0
            ? Math.round((get().sessionCorrect / get().sessionTotal) * 100)
            : 100;

        const updatedRegProg: RegionProgressRecord = {
          regionId: region.id,
          act: region.act,
          status: bossDefeated ? 'cleared' : 'unlocked',
          nodesCleared: Math.min(8, nextNodesCleared),
          briefedBatchIds: curProg?.briefedBatchIds ?? [],
          bossDefeated,
          bestAccuracy: Math.max(curProg?.bestAccuracy ?? 0, accuracy),
          attempts: (curProg?.attempts ?? 0) + 1,
          updatedAt: now,
        };
        await db.regionProgress.put(updatedRegProg);
        const updatedMap = { ...regionProgress, [region.id]: updatedRegProg };

        if (battle.isBoss) {
          if (!newSeals.includes(region.id)) {
            newSeals.push(region.id);
            sealEarned = region.sealName;
          }
          relicChoices = pickBossRelicChoices(profile.ownedRelicIds, region.act);

          // Unlock next sequential region
          const nextRegion = CAMPAIGN_REGIONS.find((r) => r.unlockRequirement === region.id);
          if (nextRegion) {
            const nextProg = updatedMap[nextRegion.id];
            if (nextProg && nextProg.status === 'locked') {
              const unlockedNext: RegionProgressRecord = {
                ...nextProg,
                status: 'unlocked',
                updatedAt: now,
              };
              await db.regionProgress.put(unlockedNext);
              updatedMap[nextRegion.id] = unlockedNext;
              unlockedRegionName = nextRegion.name;
              if (nextRegion.act > unlockedAct) unlockedAct = nextRegion.act;
            }
          }
        }

        set({
          regionProgress: updatedMap,
          selectedNodeIndex: Math.min(7, nextNodesCleared),
        });
      }

      const updatedProfile: PlayerProfileRecord = {
        ...profile,
        xp: nextXp,
        level: nextLevel,
        maxHp: nextMaxHp,
        hp: Math.min(nextMaxHp, battle.playerHp + (battle.isBoss ? 30 : 12)),
        fragments: profile.fragments + fragmentsEarned,
        sealsEarned: newSeals,
        unlockedAct,
        towerBestFloor: battle.isTower
          ? Math.max(profile.towerBestFloor, battle.towerFloor ?? 1)
          : profile.towerBestFloor,
        updatedAt: now,
      };
      await db.profile.put(updatedProfile);

      const today = getTodayIsoDate();
      const stat = await db.dailyStats.get(today);
      if (stat) {
        await db.dailyStats.put({
          ...stat,
          battlesWon: stat.battlesWon + 1,
          xpEarned: stat.xpEarned + xpEarned,
        });
      }

      set((s) => ({
        profile: updatedProfile,
        victoryReward: {
          regionId: battle.regionId,
          nodeIndex: battle.nodeIndex,
          isBoss: battle.isBoss,
          isTower: battle.isTower,
          ...(battle.towerFloor !== undefined ? { towerFloor: battle.towerFloor } : {}),
          xpEarned,
          fragmentsEarned,
          sealEarned,
          relicChoices,
          unlockedRegionName,
        },
        yuiLogs: [
          `YUI: Vitória! +${xpEarned} XP, +${fragmentsEarned} Fragmentos${sealEarned ? ` · ${sealEarned} restaurado!` : '.'}`,
          ...s.yuiLogs.slice(0, 14),
        ],
      }));
    }
  },

  cancelActiveChallenge: () => {
    const ch = get().activeChallenge;
    if (!ch || ch.answered) return;
    ttsEngine.cancel();
    set({ activeChallenge: null });
    sfxEngine.play('ui_move');
  },

  quarantineActiveQuestion: async (reason = 'Reportado pelo jogador em combate') => {
    const { activeChallenge, battle, generator, quarantinedIds } = get();
    if (!activeChallenge || !battle || !generator) return;

    const q = activeChallenge.question;
    await quarantineItem({
      id: `q-${q.itemId}-${Date.now()}`,
      itemId: q.itemId,
      kind: q.itemKind,
      mode: q.mode,
      reason,
      snapshotPrompt: q.prompt,
      createdAt: Date.now(),
    });

    const nextQuarantined = new Set(quarantinedIds);
    nextQuarantined.add(q.itemId);
    set((s) => ({
      quarantinedIds: nextQuarantined,
      yuiLogs: [
        `YUI: Item "${q.itemId}" enviado para quarentena local (exportável no log de QA). Substituindo desafio...`,
        ...s.yuiLogs.slice(0, 14),
      ],
    }));

    // Seamlessly generate a clean replacement question without stalling the turn (SPEC §2.4)
    const handIdx = activeChallenge.cardIndexInHand;
    set({ activeChallenge: null });
    get().playCardFromHand(handIdx);
  },

  endPlayerTurn: async () => {
    const { battle, profile } = get();
    if (!battle || battle.status !== 'ongoing' || !profile) return;
    if (get().activeChallenge) return;

    const hpBefore = battle.playerHp;
    const nextBattle = battleEngine.endTurn(battle, CARD_BY_ID, Date.now() & 0xfffffff);

    if (nextBattle.playerHp < hpBefore) {
      sfxEngine.play('hit');
      dualSenseEngine.pulseHaptic(0.7, 140);
    } else {
      sfxEngine.play('draw');
    }

    const updatedProfile: PlayerProfileRecord = {
      ...profile,
      hp: nextBattle.status === 'defeat' ? profile.maxHp : nextBattle.playerHp,
      updatedAt: Date.now(),
    };
    await db.profile.put(updatedProfile);

    if (nextBattle.status === 'defeat') {
      const today = getTodayIsoDate();
      const stat = await db.dailyStats.get(today);
      if (stat) {
        await db.dailyStats.put({ ...stat, battlesLost: stat.battlesLost + 1 });
      }
    }

    set((s) => ({
      profile: updatedProfile,
      battle: nextBattle,
      selectedHandIndex: 0,
      yuiLogs:
        nextBattle.status === 'defeat'
          ? [
              'YUI: Sinal crítico! Recuamos com segurança e restauramos seu HP no Terminal.',
              ...s.yuiLogs.slice(0, 14),
            ]
          : s.yuiLogs,
    }));
  },

  claimBossRelic: async (relicId) => {
    const profile = get().profile;
    if (!profile) {
      set({ victoryReward: null, battle: null });
      return;
    }

    if (relicId && RELIC_BY_ID[relicId]) {
      const ownedRelicIds = Array.from(new Set([...profile.ownedRelicIds, relicId]));
      const equippedRelicIds =
        profile.equippedRelicIds.length < 3 && !profile.equippedRelicIds.includes(relicId)
          ? [...profile.equippedRelicIds, relicId]
          : profile.equippedRelicIds;

      const updated: PlayerProfileRecord = {
        ...profile,
        ownedRelicIds,
        equippedRelicIds,
        updatedAt: Date.now(),
      };
      await db.profile.put(updated);
      set((s) => ({
        profile: updated,
        victoryReward: null,
        battle: null,
        yuiLogs: [
          `YUI: Relíquia "${RELIC_BY_ID[relicId]?.name}" integrada à Rede!`,
          ...s.yuiLogs.slice(0, 14),
        ],
      }));
      sfxEngine.play('victory');
      return;
    }

    set({ victoryReward: null, battle: null });
  },

  dismissVictoryReward: () => set({ victoryReward: null, battle: null }),

  // ===================== DECK & RELICS MANAGEMENT =====================

  selectDeckSlot: async (slotId) => {
    const profile = get().profile;
    if (!profile) return;
    const updated: PlayerProfileRecord = {
      ...profile,
      activeDeckSlotId: slotId,
      updatedAt: Date.now(),
    };
    await db.profile.put(updated);
    set({ profile: updated });
    sfxEngine.play('ui_confirm');
  },

  addCardToActiveDeck: async (cardId) => {
    const { profile, decks } = get();
    if (!profile) return;
    const deck = decks.find((d) => d.id === profile.activeDeckSlotId);
    if (!deck || deck.cardIds.length >= 15) {
      sfxEngine.play('wrong');
      return;
    }
    const updatedDeck: DeckSlotRecord = {
      ...deck,
      cardIds: [...deck.cardIds, cardId],
      updatedAt: Date.now(),
    };
    await db.decks.put(updatedDeck);
    set({ decks: decks.map((d) => (d.id === deck.id ? updatedDeck : d)) });
    sfxEngine.play('ui_confirm');
  },

  removeCardFromActiveDeck: async (indexInDeck) => {
    const { profile, decks } = get();
    if (!profile) return;
    const deck = decks.find((d) => d.id === profile.activeDeckSlotId);
    if (!deck || deck.cardIds.length <= 8) {
      sfxEngine.play('wrong');
      return;
    }
    const nextCards = [...deck.cardIds];
    nextCards.splice(indexInDeck, 1);
    const updatedDeck: DeckSlotRecord = {
      ...deck,
      cardIds: nextCards,
      updatedAt: Date.now(),
    };
    await db.decks.put(updatedDeck);
    set({ decks: decks.map((d) => (d.id === deck.id ? updatedDeck : d)) });
    sfxEngine.play('ui_move');
  },

  unlockCardWithFragments: async (cardId) => {
    const profile = get().profile;
    const card = CARD_BY_ID[cardId];
    if (!profile || !card || profile.unlockedCardIds.includes(cardId)) return;
    const cost = getCardUnlockCost(card);
    if (profile.fragments < cost) {
      sfxEngine.play('wrong');
      return;
    }
    const updated: PlayerProfileRecord = {
      ...profile,
      fragments: profile.fragments - cost,
      unlockedCardIds: [...profile.unlockedCardIds, cardId],
      updatedAt: Date.now(),
    };
    await db.profile.put(updated);
    set({ profile: updated });
    sfxEngine.play('correct');
  },

  upgradeCardWithFragments: async (cardId) => {
    const profile = get().profile;
    const card = CARD_BY_ID[cardId];
    if (!profile || !card) return;
    const curLv = profile.cardUpgrades[cardId] ?? 0;
    if (curLv >= card.maxUpgradeLevel) return;
    const cost = getCardUpgradeCost(curLv);
    if (profile.fragments < cost) {
      sfxEngine.play('wrong');
      return;
    }
    const updated: PlayerProfileRecord = {
      ...profile,
      fragments: profile.fragments - cost,
      cardUpgrades: { ...profile.cardUpgrades, [cardId]: curLv + 1 },
      updatedAt: Date.now(),
    };
    await db.profile.put(updated);
    set({ profile: updated });
    sfxEngine.play('crit');
  },

  toggleEquipRelic: async (relicId) => {
    const profile = get().profile;
    if (!profile || !profile.ownedRelicIds.includes(relicId)) return;
    const isEquipped = profile.equippedRelicIds.includes(relicId);
    let nextEquipped: string[];
    if (isEquipped) {
      nextEquipped = profile.equippedRelicIds.filter((id) => id !== relicId);
    } else {
      if (profile.equippedRelicIds.length >= 3) {
        sfxEngine.play('wrong');
        return;
      }
      nextEquipped = [...profile.equippedRelicIds, relicId];
    }
    const updated: PlayerProfileRecord = {
      ...profile,
      equippedRelicIds: nextEquipped,
      updatedAt: Date.now(),
    };
    await db.profile.put(updated);
    set({ profile: updated });
    sfxEngine.play('ui_confirm');
  },

  // ===================== DOJO, PLACEMENT & ACHIEVEMENTS (PHASE 4) =====================

  syncAchievements: async () => {
    const { profile, srsMap, dailyStatsHistory, dojoSessionsCompleted, achievements } = get();
    if (!profile) return;
    const now = Date.now();
    const srsItems = Object.values(srsMap);
    const totalCorrect = dailyStatsHistory.reduce((acc, d) => acc + d.correctAnswers, 0);

    const updatedRecords: AchievementRecord[] = [];
    const nextMap: Record<string, AchievementRecord> = { ...achievements };

    for (const def of ACHIEVEMENTS) {
      const prev = achievements[def.id];
      const progress = Math.max(
        prev?.progress ?? 0,
        def.evaluateProgress({ profile, srsItems, totalCorrect, dojoSessionsCompleted }),
      );
      const unlockedAt =
        prev?.unlockedAt ?? (progress >= def.target ? now : null);
      const rec: AchievementRecord = {
        id: def.id,
        progress,
        target: def.target,
        unlockedAt,
      };
      nextMap[def.id] = rec;
      updatedRecords.push(rec);
    }

    await db.achievements.bulkPut(updatedRecords);
    set({ achievements: nextMap });
  },

  startDojoSession: ({ kind, count, regionId, mode }) => {
    const { generator, srsMap, quarantinedIds } = get();
    if (!generator) return false;

    const unlockedIds = get().getUnlockedRegionIds();
    const seenSet = get().getSeenItemIdSet();
    if (seenSet.size < 4) {
      get().openBriefingForRegion(get().profile?.currentRegionId ?? 'reg-01');
      return false;
    }

    const now = Date.now();
    const allSrs = Object.values(srsMap);
    let priorityItemIds: string[] = [];

    if (kind === 'leech-drill') {
      priorityItemIds = allSrs.filter((i) => srsMasteryEngine.isLeech(i)).map((i) => i.itemId);
    } else if (kind === 'srs-review') {
      priorityItemIds = prioritizeSrsItems(allSrs, now)
        .filter((i) => srsMasteryEngine.isDue(i, now))
        .map((i) => i.itemId);
    } else {
      priorityItemIds = prioritizeSrsItems(allSrs, now).slice(0, 20).map((i) => i.itemId);
    }

    const pickMode = (step: number): QuizMode => {
      if (mode !== 'mixed') return mode;
      const cycle: QuizMode[] = ['meaning', 'reverse', 'reading', 'kanji', 'grammar', 'verb', 'listen', 'type'];
      return cycle[step % cycle.length]!;
    };

    const generateNext = (step: number): QuizQuestion | null => {
      // If an SRS Review / Leech Drill prioritizes a mined word, serve it directly!
      const minedItems = get().minedItems;
      if (
        (kind === 'srs-review' || kind === 'leech-drill') &&
        regionId === 'all' &&
        minedItems.length > 0 &&
        priorityItemIds[0] &&
        minedItems.some((m) => m.id === priorityItemIds[0])
      ) {
        const minedQ = generator.generateMinedQuestion({
          minedItems,
          mode: mode === 'mixed' ? 'meaning' : mode,
          quarantinedItemIds: quarantinedIds,
          prioritizedItemIds: priorityItemIds,
          seed: (Date.now() + step * 7919) & 0xfffffff,
        });
        if (minedQ) return minedQ;
      }

      const preferred = pickMode(step);
      const candidates: QuizMode[] =
        mode === 'mixed'
          ? [preferred, 'meaning', 'reverse', 'reading', 'grammar', 'verb', 'kanji', 'type']
          : [preferred, 'meaning', 'reverse'];
      for (const m of candidates) {
        try {
          return generator.generate({
            mode: m,
            unlockedRegionIds: unlockedIds,
            seenItemIds: seenSet,
            quarantinedItemIds: quarantinedIds,
            targetRegionId: regionId === 'all' ? undefined : regionId,
            prioritizedItemIds: priorityItemIds,
            seed: (Date.now() + step * 7919) & 0xfffffff,
          });
        } catch {
          // try next eligible mode
        }
      }
      return null;
    };

    const firstQuestion = generateNext(0);
    if (!firstQuestion) return false;

    const existing = srsMap[firstQuestion.itemId];
    const title =
      kind === 'srs-review'
        ? 'Revisão Espaçada (SRS)'
        : kind === 'leech-drill'
          ? 'Treino de Memórias Instáveis (Leeches)'
          : `Treino Livre Sem Dano (${count} desafios)`;

    set({
      activeDojoSession: {
        kind,
        title,
        totalQuestions: Math.max(1, count),
        currentIndex: 0,
        correctCount: 0,
        wrongCount: 0,
        filterRegionId: regionId,
        filterMode: mode,
        priorityItemIds,
        question: firstQuestion,
        furiganaOverride: null,
        answered: false,
        isCorrect: null,
        chosenLabel: null,
        srsBeforeBox: existing?.box ?? 0,
        srsAfterBox: existing?.box ?? 0,
        finished: false,
      },
    });

    sfxEngine.play('ui_confirm');
    if (firstQuestion.mode === 'listen' && firstQuestion.promptAudioText) {
      ttsEngine.speak(firstQuestion.promptAudioText, get().settings?.ttsRate ?? 0.85);
    }
    return true;
  },

  submitDojoAnswer: async (isCorrect, chosenLabel) => {
    const { activeDojoSession, profile, srsMap } = get();
    if (!activeDojoSession || activeDojoSession.answered || !profile) return;

    const now = Date.now();
    const q = activeDojoSession.question;
    const prevSrs =
      srsMap[q.itemId] ??
      createSrsRecord({
        kind: q.itemKind === 'sentence' ? 'vocab' : q.itemKind,
        itemId: q.itemId,
        regionId: q.regionId,
        jlpt: q.jlpt,
        seen: true,
        now,
      });
    const nextSrs = srsMasteryEngine.recordOutcome(prevSrs, isCorrect, now);
    await upsertSrsItem(nextSrs);

    if (isCorrect) {
      sfxEngine.play('correct');
      dualSenseEngine.pulseHaptic(0.35, 60);
    } else {
      sfxEngine.play('wrong');
      dualSenseEngine.pulseHaptic(0.55, 110);
    }

    const today = getTodayIsoDate();
    const updatedProfile: PlayerProfileRecord = {
      ...profile,
      dailyDate: today,
      dailyDoneCount: profile.dailyDate === today ? profile.dailyDoneCount + 1 : 1,
      updatedAt: now,
    };
    await db.profile.put(updatedProfile);

    const existingStat = await db.dailyStats.get(today);
    const nextStat: DailyStatRecord = {
      date: today,
      reviews: (existingStat?.reviews ?? 0) + 1,
      battlesWon: existingStat?.battlesWon ?? 0,
      battlesLost: existingStat?.battlesLost ?? 0,
      cardsPlayed: existingStat?.cardsPlayed ?? 0,
      correctAnswers: (existingStat?.correctAnswers ?? 0) + (isCorrect ? 1 : 0),
      wrongAnswers: (existingStat?.wrongAnswers ?? 0) + (isCorrect ? 0 : 1),
      maxCombo: existingStat?.maxCombo ?? 0,
      xpEarned: existingStat?.xpEarned ?? 0,
      newItemsLearned: existingStat?.newItemsLearned ?? 0,
    };
    await db.dailyStats.put(nextStat);

    const statsList = await db.dailyStats.toArray();

    set({
      profile: updatedProfile,
      srsMap: { ...srsMap, [q.itemId]: nextSrs },
      dailyStatsHistory: statsList.sort((a, b) => a.date.localeCompare(b.date)),
      sessionCorrect: get().sessionCorrect + (isCorrect ? 1 : 0),
      sessionTotal: get().sessionTotal + 1,
      activeDojoSession: {
        ...activeDojoSession,
        answered: true,
        isCorrect,
        chosenLabel,
        correctCount: activeDojoSession.correctCount + (isCorrect ? 1 : 0),
        wrongCount: activeDojoSession.wrongCount + (isCorrect ? 0 : 1),
        srsBeforeBox: prevSrs.box,
        srsAfterBox: nextSrs.box,
      },
    });
  },

  nextDojoQuestion: async () => {
    const { activeDojoSession, generator, profile, srsMap, quarantinedIds } = get();
    if (!activeDojoSession || !generator || !profile) return;

    const nextIdx = activeDojoSession.currentIndex + 1;
    if (nextIdx >= activeDojoSession.totalQuestions) {
      // Session finished: award safe Dojo XP & Fragments + increment counter + sync achievements
      const xpEarned = Math.max(10, activeDojoSession.correctCount * 4);
      const fragEarned = Math.max(5, activeDojoSession.correctCount * 2);
      const nextXp = profile.xp + xpEarned;
      const nextLevel = getLevelFromXp(nextXp);
      const updatedProfile: PlayerProfileRecord = {
        ...profile,
        xp: nextXp,
        level: nextLevel,
        maxHp: 100 + (nextLevel - 1) * 5,
        fragments: profile.fragments + fragEarned,
        updatedAt: Date.now(),
      };
      await db.profile.put(updatedProfile);
      sfxEngine.play('victory');

      set((s) => ({
        profile: updatedProfile,
        dojoSessionsCompleted: s.dojoSessionsCompleted + 1,
        activeDojoSession: {
          ...activeDojoSession,
          finished: true,
        },
      }));
      await get().syncAchievements();
      return;
    }

    const unlockedIds = get().getUnlockedRegionIds();
    const seenSet = get().getSeenItemIdSet();
    const remainingPriorities = activeDojoSession.priorityItemIds.filter(
      (id) => id !== activeDojoSession.question.itemId,
    );

    const cycle: QuizMode[] = ['meaning', 'reverse', 'reading', 'kanji', 'grammar', 'verb', 'listen', 'type'];
    const preferred =
      activeDojoSession.filterMode === 'mixed'
        ? cycle[nextIdx % cycle.length]!
        : activeDojoSession.filterMode;
    const modesToTry: QuizMode[] =
      activeDojoSession.filterMode === 'mixed'
        ? [preferred, 'meaning', 'reverse', 'reading', 'grammar', 'verb', 'kanji', 'type']
        : [preferred, 'meaning', 'reverse'];

    let nextQ: QuizQuestion | null = null;
    const minedItems = get().minedItems;
    if (
      (activeDojoSession.kind === 'srs-review' || activeDojoSession.kind === 'leech-drill') &&
      activeDojoSession.filterRegionId === 'all' &&
      minedItems.length > 0 &&
      remainingPriorities[0] &&
      minedItems.some((m) => m.id === remainingPriorities[0])
    ) {
      nextQ = generator.generateMinedQuestion({
        minedItems,
        mode: activeDojoSession.filterMode === 'mixed' ? 'meaning' : activeDojoSession.filterMode,
        quarantinedItemIds: quarantinedIds,
        prioritizedItemIds: remainingPriorities,
        seed: (Date.now() + nextIdx * 3571) & 0xfffffff,
      });
    }

    if (!nextQ) {
      for (const m of modesToTry) {
        try {
          nextQ = generator.generate({
            mode: m,
            unlockedRegionIds: unlockedIds,
            seenItemIds: seenSet,
            quarantinedItemIds: quarantinedIds,
            targetRegionId:
              activeDojoSession.filterRegionId === 'all'
                ? undefined
                : activeDojoSession.filterRegionId,
            prioritizedItemIds: remainingPriorities,
            seed: (Date.now() + nextIdx * 3571) & 0xfffffff,
          });
          break;
        } catch {
          // try fallback
        }
      }
    }

    if (!nextQ) {
      set({ activeDojoSession: { ...activeDojoSession, finished: true } });
      return;
    }

    const existing = srsMap[nextQ.itemId];
    set({
      activeDojoSession: {
        ...activeDojoSession,
        currentIndex: nextIdx,
        priorityItemIds: remainingPriorities,
        question: nextQ,
        furiganaOverride: null,
        answered: false,
        isCorrect: null,
        chosenLabel: null,
        srsBeforeBox: existing?.box ?? 0,
        srsAfterBox: existing?.box ?? 0,
      },
    });
    if (nextQ.mode === 'listen' && nextQ.promptAudioText) {
      ttsEngine.speak(nextQ.promptAudioText, get().settings?.ttsRate ?? 0.85);
    }
  },

  toggleDojoFurigana: () => {
    const s = get().activeDojoSession;
    if (!s) return;
    set({
      activeDojoSession: {
        ...s,
        furiganaOverride: s.furiganaOverride === null ? true : !s.furiganaOverride,
      },
    });
    sfxEngine.play('ui_move');
  },

  quarantineDojoQuestion: async () => {
    const { activeDojoSession, quarantinedIds } = get();
    if (!activeDojoSession) return;
    const q = activeDojoSession.question;
    await quarantineItem({
      id: `q-dojo-${q.itemId}-${Date.now()}`,
      itemId: q.itemId,
      kind: q.itemKind,
      mode: q.mode,
      reason: 'Reportado no Dojo',
      snapshotPrompt: q.prompt,
      createdAt: Date.now(),
    });
    const nextQSet = new Set(quarantinedIds);
    nextQSet.add(q.itemId);
    set({ quarantinedIds: nextQSet });
    await get().nextDojoQuestion();
  },

  closeDojoSession: () => {
    ttsEngine.cancel();
    set({ activeDojoSession: null });
  },

  applyQuickPlacement: async (regionIds) => {
    const { profile, vocab, kanji, verbs, sentences, regionProgress, srsMap } = get();
    if (!profile || regionIds.length === 0) return 0;

    const now = Date.now();
    const targetSet = new Set(regionIds);
    const recordsToPut: SrsItemRecord[] = [];

    for (const v of vocab) {
      if (targetSet.has(v.regionId)) {
        recordsToPut.push(
          createSrsRecord({ kind: 'vocab', itemId: v.id, regionId: v.regionId, jlpt: v.jlpt, seen: true, initialBox: 6, now }),
        );
      }
    }
    for (const k of kanji) {
      if (targetSet.has(k.regionId)) {
        recordsToPut.push(
          createSrsRecord({ kind: 'kanji', itemId: k.literal, regionId: k.regionId, jlpt: k.jlpt, seen: true, initialBox: 6, now }),
        );
      }
    }
    for (const vb of verbs) {
      if (targetSet.has(vb.regionId)) {
        recordsToPut.push(
          createSrsRecord({ kind: 'verb', itemId: vb.id, regionId: vb.regionId, jlpt: vb.jlpt, seen: true, initialBox: 6, now }),
        );
      }
    }
    for (const g of ALL_GRAMMAR_TEMPLATES) {
      if (targetSet.has(g.regionId)) {
        recordsToPut.push(
          createSrsRecord({ kind: 'grammar', itemId: g.id, regionId: g.regionId, jlpt: g.jlpt, seen: true, initialBox: 6, now }),
        );
      }
    }
    for (const s of sentences) {
      if (targetSet.has(s.regionId)) {
        recordsToPut.push(
          createSrsRecord({ kind: 'vocab', itemId: s.id, regionId: s.regionId, jlpt: s.jlpt, seen: true, initialBox: 6, now }),
        );
      }
    }

    await db.srsItems.bulkPut(recordsToPut);

    // Unlock selected regions so player can immediately jump ahead or review them
    const updatedProgMap = { ...regionProgress };
    for (const rid of regionIds) {
      const cur = updatedProgMap[rid];
      if (cur && cur.status === 'locked') {
        const unlocked: RegionProgressRecord = { ...cur, status: 'unlocked', updatedAt: now };
        await db.regionProgress.put(unlocked);
        updatedProgMap[rid] = unlocked;
      }
    }

    const updatedProfile: PlayerProfileRecord = {
      ...profile,
      placementCompleted: true,
      updatedAt: now,
    };
    await db.profile.put(updatedProfile);

    const nextSrsMap = { ...srsMap };
    for (const r of recordsToPut) nextSrsMap[r.itemId] = r;

    set((s) => ({
      profile: updatedProfile,
      regionProgress: updatedProgMap,
      srsMap: nextSrsMap,
      yuiLogs: [
        `YUI: Nivelamento Rápido aplicado! ${recordsToPut.length} itens marcados como "Já domino" (Caixa 6 · 67%).`,
        ...s.yuiLogs.slice(0, 14),
      ],
    }));

    await get().syncAchievements();
    sfxEngine.play('victory');
    return recordsToPut.length;
  },

  // ===================== ARCHIVE, MINING & IMPORTED TEXTS (PHASE 5) =====================

  mineWordToNetwork: async ({
    expression,
    reading,
    meaning,
    jmdictId = null,
    sourceSentence,
    sourceTitle,
  }) => {
    const cleanExpr = expression.trim();
    const cleanReading = reading.trim() || cleanExpr;
    const cleanMeaning = meaning.trim() || cleanExpr;
    const id = `mined:${cleanExpr}`;
    const now = Date.now();

    const record: MinedItemRecord = {
      id,
      jmdictId,
      expression: cleanExpr,
      reading: cleanReading,
      meaning: cleanMeaning,
      sourceSentence: sourceSentence?.trim() || undefined,
      sourceTitle: sourceTitle?.trim() || undefined,
      createdAt: now,
    };

    await addMinedItem(record);
    const persistedSrs = await db.srsItems.get(`mined:${id}`);

    set((s) => {
      const nextMined = [record, ...s.minedItems.filter((m) => m.id !== id)];
      const nextSrsMap = { ...s.srsMap };
      if (persistedSrs) {
        nextSrsMap[record.id] = persistedSrs;
      }
      return {
        minedItems: nextMined,
        srsMap: nextSrsMap,
        yuiLogs: [
          `YUI: 「${cleanExpr}」 (${cleanReading}) extraída para a sua Rede! Disponível no SRS e nas Cartas de Eco Pessoal.`,
          ...s.yuiLogs.slice(0, 14),
        ],
      };
    });

    sfxEngine.play('correct');
    dualSenseEngine.pulseHaptic(0.4, 55);
    await get().syncAchievements();
    return record;
  },

  removeMinedWord: async (minedId) => {
    await db.transaction('rw', [db.minedItems, db.srsItems], async () => {
      await db.minedItems.delete(minedId);
      await db.srsItems.delete(`mined:${minedId}`);
    });
    set((s) => {
      const nextSrs = { ...s.srsMap };
      delete nextSrs[minedId];
      return {
        minedItems: s.minedItems.filter((m) => m.id !== minedId),
        srsMap: nextSrs,
      };
    });
    sfxEngine.play('ui_move');
  },

  saveImportedText: async (title, content, existingId) => {
    const now = Date.now();
    const id = existingId ?? `imp-${now}-${Math.floor(Math.random() * 10000)}`;
    const existing = existingId ? await db.importedTexts.get(existingId) : undefined;
    const record: ImportedTextRecord = {
      id,
      title: title.trim() || 'Texto Importado',
      content: content.trim(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await db.importedTexts.put(record);
    set((s) => ({
      importedTexts: [record, ...s.importedTexts.filter((t) => t.id !== id)],
    }));
    sfxEngine.play('ui_confirm');
    return record;
  },

  deleteImportedText: async (id) => {
    await db.importedTexts.delete(id);
    set((s) => ({
      importedTexts: s.importedTexts.filter((t) => t.id !== id),
    }));
    sfxEngine.play('ui_move');
  },
}));

export const TOTAL_CARDS_COUNT = ALL_CARDS.length;
