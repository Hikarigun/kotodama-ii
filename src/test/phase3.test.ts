import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { ALL_CARDS, CARD_BY_ID, getCardUnlockCost, getCardUpgradeCost } from '@/data/cards';
import { ALL_RELICS, pickBossRelicChoices, RELIC_BY_ID } from '@/data/relics';
import { createDefaultDecks, createDefaultProfile } from '@/db/database';
import { sfxEngine } from '@/core/sfx';
import { ttsEngine } from '@/core/tts';

const CLASSIC_20_CARD_NAMES = [
  'Corte lexical',
  'Barreira de leitura',
  'Chama de kanji',
  'Elo de partículas',
  'Memória vital',
  'Eco do santuário',
  'Lâmina dupla',
  'Selo de absorção',
  'Incêndio digital',
  'Tecelão de frases',
  'Concentração',
  'Silêncio glacial',
  'Metamorfose',
  'Muralha ancestral',
  'Tinta do viajante',
  'Tempestade verbal',
  'Restauração',
  'Corte do vazio',
  'Memória perfeita',
  'Última palavra',
];

describe('Phase 3 Catalogs: 36+ Cards, 24+ Relics & Audio Engines (SPEC §1, §3, §5)', () => {
  it('provides >= 36 unique cards including all 20 classic KOTODAMA cards', () => {
    expect(ALL_CARDS.length).toBeGreaterThanOrEqual(36);
    expect(new Set(ALL_CARDS.map((c) => c.id)).size).toBe(ALL_CARDS.length);

    const cardNames = new Set(ALL_CARDS.map((c) => c.name));
    for (const classicName of CLASSIC_20_CARD_NAMES) {
      expect(cardNames.has(classicName)).toBe(true);
    }

    // All default profile & 3 deck presets resolve cleanly in CARD_BY_ID
    const defaultProfile = createDefaultProfile();
    for (const id of defaultProfile.unlockedCardIds) {
      expect(CARD_BY_ID[id]).toBeDefined();
    }
    const defaultDecks = createDefaultDecks();
    expect(defaultDecks).toHaveLength(3);
    for (const deck of defaultDecks) {
      expect(deck.cardIds.length).toBeGreaterThanOrEqual(8);
      expect(deck.cardIds.length).toBeLessThanOrEqual(15);
      for (const cid of deck.cardIds) {
        expect(CARD_BY_ID[cid]).toBeDefined();
      }
    }

    expect(getCardUpgradeCost(0)).toBeGreaterThan(0);
    expect(getCardUpgradeCost(3)).toBe(0);
    expect(getCardUnlockCost(ALL_CARDS[0]!)).toBeGreaterThan(0);
  });

  it('provides >= 24 unique passive relics across all 3 Acts and boss choice picker', () => {
    expect(ALL_RELICS.length).toBeGreaterThanOrEqual(24);
    expect(new Set(ALL_RELICS.map((r) => r.id)).size).toBe(ALL_RELICS.length);
    expect(ALL_RELICS.filter((r) => r.actUnlock === 1).length).toBeGreaterThanOrEqual(8);
    expect(ALL_RELICS.filter((r) => r.actUnlock === 2).length).toBeGreaterThanOrEqual(8);
    expect(ALL_RELICS.filter((r) => r.actUnlock === 3).length).toBeGreaterThanOrEqual(8);

    const choices = pickBossRelicChoices([], 1);
    expect(choices).toHaveLength(3);
    for (const c of choices) {
      expect(RELIC_BY_ID[c.id]).toBeDefined();
      expect(c.actUnlock).toBe(1);
    }

    const choicesAfterOwning = pickBossRelicChoices([choices[0]!.id], 1);
    expect(choicesAfterOwning.some((r) => r.id === choices[0]!.id)).toBe(false);
  });

  it('keeps TTS and Retro SFX safe and non-throwing in headless environments', () => {
    expect(() => {
      ttsEngine.setEnabled(true);
      ttsEngine.speak('言霊', 0.85);
      ttsEngine.cancel();
      sfxEngine.configure(true, 0.5);
      sfxEngine.play('attack');
      sfxEngine.play('crit');
      sfxEngine.play('victory');
    }).not.toThrow();
  });
});
