import { describe, expect, it } from 'vitest';
import { battleEngine } from '@/core/battleEngine';
import {
  BOX_MASTERY_PCT,
  createSrsRecord,
  prioritizeSrsItems,
  srsMasteryEngine,
} from '@/core/srsMastery';
import type { CardDefinition, RelicDefinition } from '@/types/game';

const TEST_CARDS: Record<string, CardDefinition> = {
  'corte-lexical': {
    id: 'corte-lexical',
    name: 'Corte lexical',
    jpTag: '語彙',
    type: 'attack',
    energyCost: 1,
    quizMode: 'meaning',
    basePower: 14,
    description: 'Causa 14 de dano.',
    classic: true,
    maxUpgradeLevel: 3,
  },
  'barreira-leitura': {
    id: 'barreira-leitura',
    name: 'Barreira de leitura',
    jpTag: '読解',
    type: 'shield',
    energyCost: 1,
    quizMode: 'reading',
    basePower: 12,
    shieldPower: 12,
    description: 'Ganha 12 de escudo.',
    classic: true,
    maxUpgradeLevel: 3,
  },
  'chama-kanji': {
    id: 'chama-kanji',
    name: 'Chama de kanji',
    jpTag: '漢字',
    type: 'resonance',
    energyCost: 1,
    quizMode: 'kanji',
    basePower: 18,
    resonanceQuizModes: ['reading'],
    description: 'Causa 18 de dano; Ressonância após Leitura.',
    classic: true,
    maxUpgradeLevel: 3,
  },
  'memoria-vital': {
    id: 'memoria-vital',
    name: 'Memória vital',
    jpTag: '回復',
    type: 'heal',
    energyCost: 1,
    quizMode: 'reverse',
    basePower: 15,
    healPower: 15,
    description: 'Recupera 15 HP.',
    classic: true,
    maxUpgradeLevel: 3,
  },
  'fluxo-memoria': {
    id: 'fluxo-memoria',
    name: 'Fluxo de memória',
    jpTag: '循環',
    type: 'utility',
    energyCost: 1,
    quizMode: 'listen',
    basePower: 0,
    drawCount: 2,
    energyGain: 1,
    description: 'Compra 2 cartas e gera +1 energia.',
    classic: false,
    maxUpgradeLevel: 3,
  },
  'silencio-glacial': {
    id: 'silencio-glacial',
    name: 'Silêncio glacial',
    jpTag: '氷結',
    type: 'utility',
    energyCost: 2,
    quizMode: 'grammar',
    basePower: 0,
    silenceEnemy: true,
    exhaustOnPlay: true,
    description: 'Silencia o inimigo por 1 turno. Exila.',
    classic: true,
    maxUpgradeLevel: 3,
  },
};

const TEST_RELICS: RelicDefinition[] = [
  {
    id: 'rel-shield',
    name: 'Selo de Fósforo',
    jpName: '燐光の印',
    description: '+10 escudo inicial.',
    effectKey: 'start_shield',
    value: 10,
    actUnlock: 1,
  },
  {
    id: 'rel-combo-guard',
    name: 'Estabilizador de Combo',
    jpName: '連鎖保護',
    description: 'Protege o 1º erro sem quebrar combo.',
    effectKey: 'combo_guard',
    actUnlock: 1,
  },
  {
    id: 'rel-res-energy',
    name: 'Bobina de Ressonância',
    jpName: '共鳴器',
    description: '+1 energia na primeira ressonância do turno.',
    effectKey: 'resonance_energy',
    value: 1,
    actUnlock: 1,
  },
];

describe('Battle Engine (SPEC §5)', () => {
  it('draws 5 cards with anti-brick offensive card guarantee and applies start_shield relic', () => {
    const deck = [
      'barreira-leitura',
      'barreira-leitura',
      'memoria-vital',
      'memoria-vital',
      'barreira-leitura',
      'barreira-leitura',
      'memoria-vital',
      'corte-lexical', // only 1 offensive card in entire deck!
    ];
    const state = battleEngine.initBattle({
      regionId: 'reg-01',
      nodeIndex: 0,
      deckCardIds: deck,
      playerHp: 80,
      playerMaxHp: 100,
      relics: [TEST_RELICS[0]!],
      cardCatalog: TEST_CARDS,
      seed: 101,
    });

    expect(state.hand).toHaveLength(5);
    expect(state.hand).toContain('corte-lexical');
    expect(state.playerShield).toBe(10);
    expect(state.energy).toBe(3);
    expect(state.drawPile.length + state.hand.length).toBe(deck.length);
  });

  it('triggers Resonance (Kanji after Reading), Combo Crit at 3x, Combo Guard Relic, and Persistent Shield', () => {
    const deck = [
      'barreira-leitura',
      'chama-kanji',
      'corte-lexical',
      'corte-lexical',
      'fluxo-memoria',
      'barreira-leitura',
      'chama-kanji',
      'memoria-vital',
    ];
    let state = battleEngine.initBattle({
      regionId: 'reg-01',
      nodeIndex: 0,
      deckCardIds: deck,
      playerHp: 90,
      playerMaxHp: 100,
      relics: TEST_RELICS,
      cardCatalog: TEST_CARDS,
      seed: 42,
    });

    // Force deterministic hand and ample enemy HP to test full turn cycle before victory
    state = {
      ...state,
      enemyHp: 120,
      enemyMaxHp: 120,
      hand: ['barreira-leitura', 'chama-kanji', 'corte-lexical', 'silencio-glacial', 'memoria-vital'],
    };

    // 1) Play Reading shield card -> shield += 12, combo = 1
    state = battleEngine.resolveCardAnswer(state, TEST_CARDS['barreira-leitura']!, 0, true, TEST_CARDS);
    expect(state.playerShield).toBe(22);
    expect(state.combo).toBe(1);
    expect(state.energy).toBe(2);

    // 2) Play Kanji resonance card right after Reading -> Resonance +30% damage, +1 energy from relic, Vulnerable!
    const hpBeforeRes = state.enemyHp;
    state = battleEngine.resolveCardAnswer(state, TEST_CARDS['chama-kanji']!, 0, true, TEST_CARDS);
    expect(state.lastResolution?.triggeredResonance).toBe(true);
    expect(state.enemyHp).toBeLessThan(hpBeforeRes - 18); // boosted by 1.3x
    expect(state.enemyVulnerableTurns).toBeGreaterThanOrEqual(1);
    expect(state.energy).toBe(2); // spent 1, gained 1 from resonance_energy relic!
    expect(state.combo).toBe(2);

    // 3) Wrong answer protected by combo_guard relic -> combo remains 2!
    state = battleEngine.resolveCardAnswer(state, TEST_CARDS['memoria-vital']!, 0, false, TEST_CARDS);
    expect(state.lastResolution?.comboProtectedByRelic).toBe(true);
    expect(state.combo).toBe(2);
    expect(state.comboGuardUsed).toBe(true);

    // 4) 3rd correct answer triggers Combo Crit!
    state = battleEngine.resolveCardAnswer(state, TEST_CARDS['corte-lexical']!, 1, true, TEST_CARDS);
    expect(state.combo).toBe(3);
    expect(state.lastResolution?.triggeredComboCrit).toBe(true);

    // 5) End turn -> persistent shield absorbs enemy attack without losing HP (and leftover shield persists!)
    const hpBeforeEnd = state.playerHp;
    const shieldBeforeEnd = state.playerShield;
    const intentDmg = state.enemyIntent.type === 'attack' ? state.enemyIntent.value : 0;
    state = battleEngine.endTurn(state, TEST_CARDS);
    expect(state.turn).toBe(2);
    expect(state.energy).toBe(3);
    expect(state.playerHp).toBe(hpBeforeEnd);
    if (intentDmg > 0) {
      expect(state.playerShield).toBe(shieldBeforeEnd - intentDmg);
    }
  });

  it('handles 2-Phase Seal Boss transition with Yui mid-fight transmission and exhaust cards', () => {
    const deck = Array.from({ length: 8 }, () => 'corte-lexical');
    let state = battleEngine.initBattle({
      regionId: 'reg-01',
      nodeIndex: 7, // Boss node!
      deckCardIds: deck,
      playerHp: 100,
      playerMaxHp: 100,
      relics: [],
      cardCatalog: TEST_CARDS,
      seed: 9,
    });

    expect(state.isBoss).toBe(true);
    expect(state.enemyPhase).toBe(1);
    expect(state.yuiTransmissionTriggered).toBe(false);

    // Drop boss below 50% HP
    state = { ...state, enemyHp: Math.floor(state.enemyMaxHp * 0.52), hand: ['corte-lexical', 'silencio-glacial'] };
    state = battleEngine.resolveCardAnswer(state, TEST_CARDS['corte-lexical']!, 0, true, TEST_CARDS);
    expect(state.enemyPhase).toBe(2);
    expect(state.yuiTransmissionTriggered).toBe(true);
    expect(state.lastResolution?.enemyPhaseChanged).toBe(true);

    // Play exhaust + silence card -> enemy silenced and card goes to exhaustPile
    state = battleEngine.resolveCardAnswer(state, TEST_CARDS['silencio-glacial']!, 0, true, TEST_CARDS);
    expect(state.enemySilenced).toBe(true);
    expect(state.exhaustPile).toContain('silencio-glacial');
    expect(state.discardPile).not.toContain('silencio-glacial');

    // Ending turn while boss is silenced deals 0 damage
    const hpBefore = state.playerHp;
    state = battleEngine.endTurn(state, TEST_CARDS);
    expect(state.playerHp).toBe(hpBefore);
    expect(state.enemySilenced).toBe(false);
  });
});

describe('Automatic SRS Mastery Engine (SPEC §2.5)', () => {
  it('promotes and demotes boxes 0..9 automatically and detects mastery & leeches', () => {
    const t0 = 1_700_000_000_000;
    let item = createSrsRecord({
      kind: 'vocab',
      itemId: 'v-1',
      regionId: 'reg-01',
      jlpt: 5,
      now: t0,
    });

    expect(item.box).toBe(0);
    expect(item.masteryPct).toBe(0);
    expect(srsMasteryEngine.isDue(item, t0)).toBe(true);
    expect(srsMasteryEngine.isMastered(item)).toBe(false);

    // 6 consecutive correct answers -> box 6 (mastered, >= 67%)
    let now = t0;
    for (let i = 0; i < 6; i++) {
      now += 1000;
      item = srsMasteryEngine.recordOutcome(item, true, now);
    }
    expect(item.box).toBe(6);
    expect(item.masteryPct).toBe(BOX_MASTERY_PCT[6]);
    expect(srsMasteryEngine.isMastered(item)).toBe(true);

    // Wrong answer at box 6 demotes by 2 -> box 4, resets streak, increments lapses
    item = srsMasteryEngine.recordOutcome(item, false, now + 5000);
    expect(item.box).toBe(4);
    expect(item.streak).toBe(0);
    expect(item.lapses).toBe(1);

    // Repeated lapses flag leech (Memória Instável)
    for (let i = 0; i < 4; i++) {
      item = srsMasteryEngine.recordOutcome(item, false, now + 10_000 + i * 1000);
    }
    expect(srsMasteryEngine.isLeech(item)).toBe(true);
  });

  it('forecasts next 7 days of reviews and prioritizes due & leech items', () => {
    const now = new Date('2026-06-15T12:00:00Z').getTime();
    const dayMs = 24 * 60 * 60 * 1000;

    const dueItem = createSrsRecord({ kind: 'vocab', itemId: 'due', regionId: 'reg-01', jlpt: 5, now: now - 1000 });
    const leechItem = {
      ...createSrsRecord({ kind: 'vocab', itemId: 'leech', regionId: 'reg-01', jlpt: 5, now: now - 1000 }),
      lapses: 5,
      wrongCount: 5,
    };
    const day2Item = {
      ...createSrsRecord({ kind: 'vocab', itemId: 'day2', regionId: 'reg-01', jlpt: 5, now }),
      nextReviewAt: now + 2 * dayMs,
    };

    const forecast = srsMasteryEngine.forecastNext7Days([dueItem, leechItem, day2Item], now);
    expect(forecast).toHaveLength(7);
    expect(forecast[0]).toBe(2);
    expect(forecast[2]).toBe(1);

    const ranked = prioritizeSrsItems([day2Item, dueItem, leechItem], now);
    expect(ranked[0]?.itemId).toBe('leech');
    expect(ranked[1]?.itemId).toBe('due');
  });
});
