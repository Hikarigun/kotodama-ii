import { CAMPAIGN_REGIONS } from '@/data/regions';
import type {
  BattleState,
  CardDefinition,
  CardResolutionSummary,
  EnemyIntent,
  RelicDefinition,
} from '@/types/game';
import type { IBattleEngine } from './contracts';

export interface EnemyArchetype {
  id: string;
  name: string;
  jpName: string;
  baseHp: number;
  baseAttack: number;
  pattern: EnemyIntent[];
}

const NODE_ARCHETYPES: EnemyArchetype[] = [
  {
    id: 'sentinel',
    name: 'Sentinela do Ruído',
    jpName: '雑音哨兵',
    baseHp: 46,
    baseAttack: 9,
    pattern: [
      { type: 'attack', value: 9, label: 'Pulso Estático' },
      { type: 'shield', value: 7, label: 'Barreira de Ruído' },
      { type: 'attack', value: 12, label: 'Corte Dissonante' },
    ],
  },
  {
    id: 'mist-specter',
    name: 'Espectro da Névoa',
    jpName: '霧の亡霊',
    baseHp: 52,
    baseAttack: 10,
    pattern: [
      { type: 'fog_furigana', value: 8, label: 'Névoa de Furigana (+20% dano ao acertar)' },
      { type: 'attack', value: 11, label: 'Lâmina da Bruma' },
      { type: 'shield', value: 6, label: 'Véu de Estática' },
    ],
  },
  {
    id: 'srs-elite',
    name: 'Elite de Memória',
    jpName: '記憶の精鋭',
    baseHp: 64,
    baseAttack: 12,
    pattern: [
      { type: 'attack', value: 11, label: 'Eco Corrompido' },
      { type: 'heavy_charge', value: 18, label: 'Golpe Carregado (Memória)' },
      { type: 'shield', value: 10, label: 'Escudo de Registro' },
    ],
  },
];

function deterministicShuffle<T>(arr: readonly T[], seed: number): T[] {
  const copy = [...arr];
  let s = seed >>> 0;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

function getRelicSum(relics: RelicDefinition[], key: string, defaultVal = 0): number {
  let sum = 0;
  for (const r of relics) {
    if (r.effectKey === key) {
      sum += r.value ?? defaultVal;
    }
  }
  return sum;
}

function hasRelic(relics: RelicDefinition[], key: string): boolean {
  return relics.some((r) => r.effectKey === key);
}

function isOffensiveCard(card: CardDefinition | undefined): boolean {
  if (!card) return false;
  return card.type === 'attack' || card.type === 'resonance' || card.type === 'echo';
}

function computeBossIntent(turn: number, phase: 1 | 2, act: 1 | 2 | 3, regionNumber: number): EnemyIntent {
  const scale = 1 + (act - 1) * 0.35 + (regionNumber - 1) * 0.03;
  const base = Math.round(11 * scale);
  if (phase === 2) {
    const step = turn % 3;
    if (step === 0) return { type: 'heavy_charge', value: Math.round(base * 1.9), label: 'Golpe Carregado · Fase 2' };
    if (step === 1) return { type: 'fog_furigana', value: Math.round(base * 1.15), label: 'Névoa do Silêncio (+20% bônus)' };
    return { type: 'shield', value: Math.round(base * 1.1), label: 'Muralha do Devorador' };
  }
  const step = turn % 3;
  if (step === 0) return { type: 'attack', value: base, label: 'Investida de Ruído' };
  if (step === 1) return { type: 'shield', value: Math.round(base * 0.8), label: 'Selo Dissonante' };
  return { type: 'heavy_charge', value: Math.round(base * 1.55), label: 'Golpe Carregado' };
}

function computeRegularEnemyIntent(
  nodeIndex: number,
  turn: number,
  act: 1 | 2 | 3,
  regionNumber: number,
  towerFloor?: number,
  towerModifierId?: string | null,
): EnemyIntent {
  const arch = NODE_ARCHETYPES[nodeIndex % NODE_ARCHETYPES.length]!;
  const template = arch.pattern[(turn - 1) % arch.pattern.length]!;
  const scale = towerFloor
    ? 1 + towerFloor * 0.08
    : 1 + (act - 1) * 0.32 + (regionNumber - 1) * 0.025 + nodeIndex * 0.04;
  const ironMult = towerModifierId === 'iron-combo' && (template.type === 'attack' || template.type === 'heavy_charge') ? 1.15 : 1;
  return {
    ...template,
    value: Math.max(4, Math.round(template.value * scale * ironMult)),
  };
}

export interface ExtendedInitBattleParams {
  regionId: string;
  nodeIndex: number; // 0..7 (7 = Seal Boss)
  deckCardIds: string[];
  playerHp: number;
  playerMaxHp: number;
  relics: RelicDefinition[];
  cardCatalog?: Record<string, CardDefinition>;
  seed?: number;
  isTower?: boolean;
  towerFloor?: number;
  towerModifierId?: string | null;
}

export interface BattleEngineWithCatalog extends IBattleEngine {
  initBattle(params: ExtendedInitBattleParams): BattleState;
  drawHand(
    state: BattleState,
    count?: number,
    cardCatalog?: Record<string, CardDefinition>,
    seed?: number,
  ): BattleState;
  resolveCardAnswer(
    state: BattleState,
    card: CardDefinition,
    upgradeLevel: number,
    isCorrect: boolean,
    cardCatalog?: Record<string, CardDefinition>,
    seed?: number,
  ): BattleState;
  endTurn(
    state: BattleState,
    cardCatalog?: Record<string, CardDefinition>,
    seed?: number,
  ): BattleState;
  canPlayCard(state: BattleState, card: CardDefinition): boolean;
  checkResonance(state: BattleState, card: CardDefinition): boolean;
}

function drawCardsIntoHand(
  state: BattleState,
  count: number,
  cardCatalog?: Record<string, CardDefinition>,
  seed = 1337,
  ensureOffensive = false,
): BattleState {
  let drawPile = [...state.drawPile];
  let discardPile = [...state.discardPile];
  const hand = [...state.hand];
  let localSeed = seed + state.turn * 97 + drawPile.length * 13;

  const pullOne = (): string | undefined => {
    if (drawPile.length === 0) {
      if (discardPile.length === 0) return undefined;
      drawPile = deterministicShuffle(discardPile, localSeed++);
      discardPile = [];
    }
    return drawPile.shift();
  };

  for (let i = 0; i < count; i++) {
    const nextCard = pullOne();
    if (!nextCard) break;
    hand.push(nextCard);
  }

  // SPEC §5.1 Anti-brick guarantee: if hand has NO playable offensive card and deck has one, swap last drawn card
  if (ensureOffensive && cardCatalog && hand.length > 0) {
    const isPlayableOffense = (id: string) => {
      const def = cardCatalog[id];
      return isOffensiveCard(def) && (def?.energyCost ?? 99) <= state.energy;
    };

    if (!hand.some(isPlayableOffense)) {
      const idxInDraw = drawPile.findIndex(isPlayableOffense);
      if (idxInDraw >= 0) {
        const guaranteed = drawPile.splice(idxInDraw, 1)[0]!;
        const replaced = hand.pop()!;
        drawPile.push(replaced);
        hand.push(guaranteed);
      } else {
        const idxInDiscard = discardPile.findIndex(isPlayableOffense);
        if (idxInDiscard >= 0) {
          const guaranteed = discardPile.splice(idxInDiscard, 1)[0]!;
          const replaced = hand.pop()!;
          discardPile.push(replaced);
          hand.push(guaranteed);
        }
      }
    }
  }

  return {
    ...state,
    drawPile,
    discardPile,
    hand,
  };
}

export const battleEngine: BattleEngineWithCatalog = {
  initBattle(params: ExtendedInitBattleParams): BattleState {
    const region =
      CAMPAIGN_REGIONS.find((r) => r.id === params.regionId) ?? CAMPAIGN_REGIONS[0]!;
    const isTower = Boolean(params.isTower);
    const isBoss = !isTower && params.nodeIndex >= 7;
    const seed = params.seed ?? (region.number * 1009 + params.nodeIndex * 37 + 7);
    const shuffledDeck = deterministicShuffle(params.deckCardIds, seed);

    let enemyId: string;
    let enemyName: string;
    let enemyJpName: string;
    let enemyMaxHp: number;
    let enemyIntent: EnemyIntent;
    let yuiMidFightTransmission: string | null = null;

    if (isBoss) {
      enemyId = region.boss.id;
      enemyName = region.boss.name;
      enemyJpName = region.boss.jpName;
      enemyMaxHp = region.boss.hp;
      enemyIntent = computeBossIntent(1, 1, region.act, region.number);
      yuiMidFightTransmission = region.boss.yuiMidFightTransmission;
    } else {
      const arch = NODE_ARCHETYPES[params.nodeIndex % NODE_ARCHETYPES.length]!;
      const scale = isTower
        ? 1 + (params.towerFloor ?? 1) * 0.12
        : 1 + (region.act - 1) * 0.4 + (region.number - 1) * 0.03 + params.nodeIndex * 0.06;
      enemyId = `${arch.id}-${region.id}-${params.nodeIndex}`;
      enemyName = isTower ? `${arch.name} · Andar ${params.towerFloor ?? 1}` : arch.name;
      enemyJpName = arch.jpName;
      enemyMaxHp = Math.round(arch.baseHp * scale);
      enemyIntent = computeRegularEnemyIntent(
        params.nodeIndex,
        1,
        region.act,
        region.number,
        params.towerFloor,
        params.towerModifierId,
      );
    }

    const startShield = getRelicSum(params.relics, 'start_shield', 8);
    const extraFirstDraw = getRelicSum(params.relics, 'draw_first_turn', 1);
    const initialFog =
      enemyIntent.type === 'fog_furigana' || params.towerModifierId === 'mist-furigana';

    const baseState: BattleState = {
      regionId: region.id,
      nodeIndex: params.nodeIndex,
      isBoss,
      isTower,
      ...(params.towerFloor !== undefined ? { towerFloor: params.towerFloor } : {}),
      towerModifierId: params.towerModifierId ?? null,
      turn: 1,
      energy: 3,
      maxEnergy: 3,
      playerHp: Math.max(1, Math.min(params.playerHp, params.playerMaxHp)),
      playerMaxHp: params.playerMaxHp,
      playerShield: startShield,
      combo: 0,
      maxCombo: 0,
      comboGuardUsed: false,
      resonanceEnergyUsedThisTurn: false,
      enemyId,
      enemyName,
      enemyJpName,
      enemyHp: enemyMaxHp,
      enemyMaxHp,
      enemyShield: 0,
      enemyPhase: 1,
      enemyVulnerableTurns: 0,
      enemySilenced: false,
      enemyFogFurigana: initialFog,
      enemyIntent,
      yuiMidFightTransmission,
      yuiTransmissionTriggered: false,
      drawPile: shuffledDeck,
      hand: [],
      discardPile: [],
      exhaustPile: [],
      activeRelics: params.relics.slice(0, 3),
      lastPlayedCardType: null,
      lastPlayedQuizMode: null,
      lastResolution: null,
      log: [
        {
          turn: 1,
          kind: 'system',
          message: `${enemyName} (${enemyJpName}) bloqueia o setor ${region.name}.`,
        },
        ...(startShield > 0
          ? [{ turn: 1, kind: 'system' as const, message: `Relíquia ativa: +${startShield} Escudo inicial.` }]
          : []),
      ],
      status: 'ongoing',
    };

    return drawCardsIntoHand(baseState, 5 + extraFirstDraw, params.cardCatalog, seed + 1, true);
  },

  drawHand(
    state: BattleState,
    count = 5,
    cardCatalog?: Record<string, CardDefinition>,
    seed = 2025,
  ): BattleState {
    if (state.status !== 'ongoing') return state;
    return drawCardsIntoHand(state, count, cardCatalog, seed, true);
  },

  canPlayCard(state: BattleState, card: CardDefinition): boolean {
    if (state.status !== 'ongoing') return false;
    if (state.energy < card.energyCost) return false;
    return state.hand.includes(card.id);
  },

  checkResonance(state: BattleState, card: CardDefinition): boolean {
    if (card.resonanceWith && state.lastPlayedCardType) {
      if (card.resonanceWith.includes(state.lastPlayedCardType)) return true;
    }
    if (card.resonanceQuizModes && state.lastPlayedQuizMode) {
      if (card.resonanceQuizModes.includes(state.lastPlayedQuizMode)) return true;
    }
    // Natural cross-mode synergies (SPEC §5.2): Kanji after Reading, Assemble after Grammar
    if (state.lastPlayedQuizMode === 'reading' && card.quizMode === 'kanji') return true;
    if (state.lastPlayedQuizMode === 'grammar' && card.quizMode === 'assemble') return true;
    return false;
  },

  resolveCardAnswer(
    state: BattleState,
    card: CardDefinition,
    upgradeLevel: number,
    isCorrect: boolean,
    cardCatalog?: Record<string, CardDefinition>,
    seed = 4099,
  ): BattleState {
    if (state.status !== 'ongoing') return state;

    const handIdx = state.hand.indexOf(card.id);
    if (handIdx < 0) return state;
    if (state.energy < card.energyCost) return state;

    const nextHand = [...state.hand];
    nextHand.splice(handIdx, 1);

    const nextDiscard = [...state.discardPile];
    const nextExhaust = [...state.exhaustPile];
    if (card.exhaustOnPlay && isCorrect) {
      nextExhaust.push(card.id);
    } else {
      nextDiscard.push(card.id);
    }

    const log = [...state.log];
    const clampedUpgrade = Math.max(0, Math.min(3, upgradeLevel));
    let energy = state.energy - card.energyCost;
    let playerHp = state.playerHp;
    let playerShield = state.playerShield;
    let combo = state.combo;
    let maxCombo = state.maxCombo;
    let comboGuardUsed = state.comboGuardUsed;
    let resonanceEnergyUsedThisTurn = state.resonanceEnergyUsedThisTurn;
    let enemyHp = state.enemyHp;
    let enemyShield = state.enemyShield;
    let enemyPhase = state.enemyPhase;
    let enemyVulnerableTurns = state.enemyVulnerableTurns;
    let enemySilenced = state.enemySilenced;
    let enemyFogFurigana = state.enemyFogFurigana;
    let enemyIntent = state.enemyIntent;
    let yuiTransmissionTriggered = state.yuiTransmissionTriggered;

    // Wrong answer: card fizzles (no effect), energy spent, combo breaks unless protected by combo_guard relic
    if (!isCorrect) {
      let comboProtectedByRelic = false;
      if (combo > 0 && hasRelic(state.activeRelics, 'combo_guard') && !comboGuardUsed) {
        comboGuardUsed = true;
        comboProtectedByRelic = true;
        log.push({
          turn: state.turn,
          kind: 'system',
          message: `Erro em ${card.name}, mas Relíquia de Proteção manteve seu combo (${combo}x)!`,
        });
      } else {
        combo = 0;
        log.push({
          turn: state.turn,
          kind: 'player',
          message: `Falha em ${card.name}: sinal dissipado e combo reiniciado.`,
        });
      }

      const summary: CardResolutionSummary = {
        cardId: card.id,
        isCorrect: false,
        damageDealt: 0,
        shieldGained: 0,
        hpHealed: 0,
        cardsDrawn: 0,
        energyGained: 0,
        triggeredComboCrit: false,
        triggeredResonance: false,
        triggeredFogBonus: false,
        comboProtectedByRelic,
        enemyPhaseChanged: false,
      };

      return {
        ...state,
        energy,
        combo,
        comboGuardUsed,
        hand: nextHand,
        discardPile: nextDiscard,
        exhaustPile: nextExhaust,
        lastResolution: summary,
        log,
      };
    }

    // Correct answer: activate card power + upgrades + combo crit + resonance + relics + fog bonus
    combo += 1;
    maxCombo = Math.max(maxCombo, combo);

    const critStep = state.towerModifierId === 'iron-combo' ? 2 : 3;
    const triggeredComboCrit = combo > 0 && combo % critStep === 0;
    const triggeredResonance = this.checkResonance(state, card);
    const triggeredFogBonus = enemyFogFurigana && isOffensiveCard(card);

    // Upgrade scaling: +25% per upgrade level
    let multiplier = 1 + clampedUpgrade * 0.25;
    if (triggeredComboCrit) {
      const extraCrit = getRelicSum(state.activeRelics, 'crit_boost', 0.15);
      multiplier *= 1.4 + extraCrit;
    }
    if (triggeredResonance) {
      multiplier *= 1.3;
    }
    if (triggeredFogBonus) {
      multiplier *= 1.2;
      enemyFogFurigana = state.towerModifierId === 'mist-furigana';
    }

    // Relic quiz-mode boosts
    if ((card.quizMode === 'kanji' || card.quizMode === 'reading') && hasRelic(state.activeRelics, 'kanji_boost')) {
      multiplier *= 1 + getRelicSum(state.activeRelics, 'kanji_boost', 0.25);
    }
    if (card.quizMode === 'listen' && hasRelic(state.activeRelics, 'listen_boost')) {
      multiplier *= 1 + getRelicSum(state.activeRelics, 'listen_boost', 0.25);
    }
    if (card.quizMode === 'verb' && hasRelic(state.activeRelics, 'verb_boost')) {
      multiplier *= 1 + getRelicSum(state.activeRelics, 'verb_boost', 0.25);
    }
    if (card.quizMode === 'grammar' && hasRelic(state.activeRelics, 'grammar_boost')) {
      multiplier *= 1 + getRelicSum(state.activeRelics, 'grammar_boost', 0.25);
    }
    if (card.type === 'echo' && hasRelic(state.activeRelics, 'echo_boost')) {
      multiplier *= 1 + getRelicSum(state.activeRelics, 'echo_boost', 0.3);
    }

    let damageDealt = 0;
    let shieldGained = 0;
    let hpHealed = 0;
    let cardsDrawn = card.drawCount ?? 0;
    let energyGained = card.energyGain ?? 0;

    // Damage resolution (attacks, resonance, echo)
    if (isOffensiveCard(card) && card.basePower > 0) {
      const vulnMult = enemyVulnerableTurns > 0 ? 1.35 : 1;
      const hits = card.hitCount ?? 1;
      let totalRaw = Math.round(card.basePower * multiplier * vulnMult) * hits;

      if (enemyShield > 0) {
        const absorbed = Math.min(enemyShield, totalRaw);
        enemyShield -= absorbed;
        totalRaw -= absorbed;
      }
      damageDealt = totalRaw;
      enemyHp = Math.max(0, enemyHp - damageDealt);
    }

    // Shield resolution
    if (card.type === 'shield' || (card.shieldPower && card.shieldPower > 0)) {
      const baseSh = card.shieldPower ?? card.basePower;
      shieldGained = Math.round(baseSh * (1 + clampedUpgrade * 0.25));
      playerShield += shieldGained;
    }

    // Heal resolution
    if (card.type === 'heal' || (card.healPower && card.healPower > 0)) {
      const baseHeal = card.healPower ?? card.basePower;
      const amount = Math.round(baseHeal * (1 + clampedUpgrade * 0.25));
      const before = playerHp;
      playerHp = Math.min(state.playerMaxHp, playerHp + amount);
      hpHealed = playerHp - before;
    }

    // Combo heal relic
    if (triggeredComboCrit && hasRelic(state.activeRelics, 'heal_on_combo')) {
      const bonusHeal = getRelicSum(state.activeRelics, 'heal_on_combo', 5);
      const before = playerHp;
      playerHp = Math.min(state.playerMaxHp, playerHp + bonusHeal);
      hpHealed += playerHp - before;
    }

    // Utility / Debuff / Resonance extra effects
    if (card.applyVulnerableTurns && card.applyVulnerableTurns > 0) {
      enemyVulnerableTurns += card.applyVulnerableTurns;
    }
    if (triggeredResonance) {
      enemyVulnerableTurns += 1;
      if (
        !resonanceEnergyUsedThisTurn &&
        (hasRelic(state.activeRelics, 'resonance_energy') ||
          state.towerModifierId === 'echo-resonance')
      ) {
        energyGained += 1;
        resonanceEnergyUsedThisTurn = true;
      }
      log.push({
        turn: state.turn,
        kind: 'resonance',
        message: `RESSONÂNCIA! ${card.name} amplificou o poder (+30% e Vulnerável).`,
      });
    }
    if (card.silenceEnemy) {
      enemySilenced = true;
    }
    if (energyGained > 0) {
      energy += energyGained;
    }

    if (triggeredComboCrit) {
      log.push({
        turn: state.turn,
        kind: 'crit',
        message: `COMBO CRÍTICO (${combo}x)! Poder ampliado em ${card.name}.`,
      });
    }

    // Boss Phase 2 transition at <= 50% HP with Yui mid-fight transmission (SPEC §5.4)
    let enemyPhaseChanged = false;
    if (state.isBoss && enemyPhase === 1 && enemyHp > 0 && enemyHp <= Math.floor(state.enemyMaxHp * 0.5)) {
      enemyPhase = 2;
      enemyPhaseChanged = true;
      const region = CAMPAIGN_REGIONS.find((r) => r.id === state.regionId) ?? CAMPAIGN_REGIONS[0]!;
      enemyIntent = computeBossIntent(state.turn, 2, region.act, region.number);
      yuiTransmissionTriggered = true;
      log.push({
        turn: state.turn,
        kind: 'yui',
        message: `YUI: "${state.yuiMidFightTransmission ?? 'Fase 2 detectada! Mantenha o foco, Viajante!'}"`,
      });
    }

    const status: BattleState['status'] = enemyHp <= 0 ? 'victory' : 'ongoing';
    if (status === 'victory') {
      log.push({
        turn: state.turn,
        kind: 'system',
        message: `${state.enemyName} purificado! Sinal da Rede restaurado.`,
      });
    }

    const summary: CardResolutionSummary = {
      cardId: card.id,
      isCorrect: true,
      damageDealt,
      shieldGained,
      hpHealed,
      cardsDrawn,
      energyGained,
      triggeredComboCrit,
      triggeredResonance,
      triggeredFogBonus,
      comboProtectedByRelic: false,
      enemyPhaseChanged,
    };

    let nextState: BattleState = {
      ...state,
      energy,
      playerHp,
      playerShield,
      combo,
      maxCombo,
      comboGuardUsed,
      resonanceEnergyUsedThisTurn,
      enemyHp,
      enemyShield,
      enemyPhase,
      enemyVulnerableTurns,
      enemySilenced,
      enemyFogFurigana,
      enemyIntent,
      yuiTransmissionTriggered,
      hand: nextHand,
      discardPile: nextDiscard,
      exhaustPile: nextExhaust,
      lastPlayedCardType: card.type,
      lastPlayedQuizMode: card.quizMode,
      lastResolution: summary,
      log,
      status,
    };

    if (status === 'ongoing' && cardsDrawn > 0) {
      nextState = drawCardsIntoHand(nextState, cardsDrawn, cardCatalog, seed + combo, false);
    }

    return nextState;
  },

  endTurn(
    state: BattleState,
    cardCatalog?: Record<string, CardDefinition>,
    seed = 7919,
  ): BattleState {
    if (state.status !== 'ongoing') return state;

    const log = [...state.log];
    let playerHp = state.playerHp;
    let playerShield = state.playerShield; // SPEC §5: persistent shield absorbs damage!
    let enemyShield = state.enemyShield;
    let enemyFogFurigana = state.towerModifierId === 'mist-furigana';

    // 1. Resolve enemy intent unless silenced
    if (state.enemySilenced) {
      log.push({
        turn: state.turn,
        kind: 'system',
        message: `${state.enemyName} está silenciado e perdeu a ação deste turno.`,
      });
    } else {
      const intent = state.enemyIntent;
      if (intent.type === 'attack' || intent.type === 'heavy_charge' || intent.type === 'fog_furigana') {
        let incoming = intent.value;
        if (playerShield > 0) {
          const blocked = Math.min(playerShield, incoming);
          playerShield -= blocked;
          incoming -= blocked;
        }
        playerHp = Math.max(0, playerHp - incoming);
        if (intent.type === 'fog_furigana') {
          enemyFogFurigana = true;
        }
        log.push({
          turn: state.turn,
          kind: 'enemy',
          message: `${state.enemyName} usou ${intent.label} (${intent.value} bruto, ${incoming} no HP).`,
        });
      } else if (intent.type === 'shield') {
        enemyShield += intent.value;
        log.push({
          turn: state.turn,
          kind: 'enemy',
          message: `${state.enemyName} levantou +${intent.value} Escudo.`,
        });
      } else if (intent.type === 'debuff') {
        enemyFogFurigana = true;
        log.push({
          turn: state.turn,
          kind: 'enemy',
          message: `${state.enemyName} lançou interferência (${intent.label}).`,
        });
      }
    }

    if (playerHp <= 0) {
      log.push({
        turn: state.turn,
        kind: 'system',
        message: 'Conexão do Viajante interrompida. Recuando ao Terminal Seguro.',
      });
      return {
        ...state,
        playerHp: 0,
        playerShield,
        enemyShield,
        enemySilenced: false,
        status: 'defeat',
        log,
      };
    }

    // 2. Start next player turn: discard remaining hand, replenish energy, decrement vulnerable, pick next enemy intent
    const nextTurn = state.turn + 1;
    const region = CAMPAIGN_REGIONS.find((r) => r.id === state.regionId) ?? CAMPAIGN_REGIONS[0]!;
    const nextIntent = state.isBoss
      ? computeBossIntent(nextTurn, state.enemyPhase, region.act, region.number)
      : computeRegularEnemyIntent(
          state.nodeIndex,
          nextTurn,
          region.act,
          region.number,
          state.towerFloor,
          state.towerModifierId,
        );

    const turnShieldBonus = getRelicSum(state.activeRelics, 'turn_shield', 4);
    playerShield += turnShieldBonus;

    const prepared: BattleState = {
      ...state,
      turn: nextTurn,
      energy: state.maxEnergy,
      playerHp,
      playerShield,
      resonanceEnergyUsedThisTurn: false,
      enemyShield,
      enemyVulnerableTurns: Math.max(0, state.enemyVulnerableTurns - 1),
      enemySilenced: false,
      enemyFogFurigana,
      enemyIntent: nextIntent,
      discardPile: [...state.discardPile, ...state.hand],
      hand: [],
      lastPlayedCardType: null,
      lastPlayedQuizMode: null,
      log,
    };

    return drawCardsIntoHand(prepared, 5, cardCatalog, seed + nextTurn * 31, true);
  },
};
