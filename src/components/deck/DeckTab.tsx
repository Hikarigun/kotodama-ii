import { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Check,
  Coins,
  Layers,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import { sfxEngine } from '@/core/sfx';
import { formatQuizModePt } from '@/core/labels';
import { ALL_CARDS, CARD_BY_ID, getCardUnlockCost, getCardUpgradeCost } from '@/data/cards';
import { ALL_RELICS } from '@/data/relics';
import { useGameStore } from '@/store/useGameStore';
import type { CardType } from '@/types/game';
import type { LogicalAction } from '@/types/input';

interface DeckTabProps {
  externalActionRef?: React.MutableRefObject<((action: LogicalAction) => void) | null>;
}

type CardFilter = 'all' | CardType;

const FILTER_LABELS: Array<{ id: CardFilter; label: string }> = [
  { id: 'all', label: 'Todas (36)' },
  { id: 'attack', label: 'Ataque' },
  { id: 'shield', label: 'Escudo' },
  { id: 'heal', label: 'Cura' },
  { id: 'utility', label: 'Utilidade' },
  { id: 'resonance', label: 'Ressonância' },
  { id: 'echo', label: 'Eco Pessoal' },
];

export function DeckTab({ externalActionRef }: DeckTabProps) {
  const {
    profile,
    decks,
    selectDeckSlot,
    addCardToActiveDeck,
    removeCardFromActiveDeck,
    unlockCardWithFragments,
    upgradeCardWithFragments,
    toggleEquipRelic,
  } = useGameStore();

  const [section, setSection] = useState<'cards' | 'relics'>('cards');
  const [filter, setFilter] = useState<CardFilter>('all');
  const [focusedIdx, setFocusedIdx] = useState<number>(0);

  const activeDeck = decks.find((d) => d.id === profile?.activeDeckSlotId) ?? decks[0];
  const filteredCards =
    filter === 'all' ? ALL_CARDS : ALL_CARDS.filter((c) => c.type === filter);

  // DualSense navigation in Arsenal & Relics (zero L2/R2)
  useEffect(() => {
    if (!externalActionRef || !profile) return;
    const total = section === 'cards' ? filteredCards.length : ALL_RELICS.length;
    externalActionRef.current = (action: LogicalAction) => {
      if (action === 'INSPECT') {
        setSection((s) => (s === 'cards' ? 'relics' : 'cards'));
        setFocusedIdx(0);
        sfxEngine.play('ui_move');
      } else if (action === 'END_TURN' && decks.length > 0) {
        const curSlotIdx = decks.findIndex((d) => d.id === profile.activeDeckSlotId);
        const nextSlot = decks[(curSlotIdx + 1) % decks.length];
        if (nextSlot) void selectDeckSlot(nextSlot.id);
      } else if (total > 0 && action === 'NAV_RIGHT') {
        setFocusedIdx((i) => (i + 1) % total);
        sfxEngine.play('ui_move');
      } else if (total > 0 && action === 'NAV_LEFT') {
        setFocusedIdx((i) => (i - 1 + total) % total);
        sfxEngine.play('ui_move');
      } else if (total > 0 && action === 'NAV_DOWN') {
        setFocusedIdx((i) => (i + 3) % total);
        sfxEngine.play('ui_move');
      } else if (total > 0 && action === 'NAV_UP') {
        setFocusedIdx((i) => (i - 3 + total) % total);
        sfxEngine.play('ui_move');
      } else if (action === 'CONFIRM') {
        if (section === 'cards') {
          const card = filteredCards[focusedIdx];
          if (!card) return;
          if (profile.unlockedCardIds.includes(card.id)) {
            void addCardToActiveDeck(card.id);
          } else {
            void unlockCardWithFragments(card.id);
          }
        } else {
          const rel = ALL_RELICS[focusedIdx];
          if (rel && profile.ownedRelicIds.includes(rel.id)) {
            void toggleEquipRelic(rel.id);
          }
        }
      }
    };
    return () => {
      externalActionRef.current = null;
    };
  }, [
    externalActionRef,
    profile,
    decks,
    section,
    filteredCards,
    focusedIdx,
    selectDeckSlot,
    addCardToActiveDeck,
    unlockCardWithFragments,
    toggleEquipRelic,
  ]);

  if (!profile) return null;

  return (
    <div className="space-y-5">
      {/* Top Bar: Presets + Fragments + Sub-view Switch */}
      <div className="rounded-panel border border-border-primary bg-bg-surface p-4 shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSection('cards')}
              className={`inline-flex items-center gap-1.5 rounded-control border px-3.5 py-2 text-xs font-bold ${
                section === 'cards'
                  ? 'border-ink-accent bg-ink-accent/15 text-ink-accent'
                  : 'border-border-primary bg-bg-app text-ink-secondary'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              ARSENAL DE CARTAS ({ALL_CARDS.length})
            </button>
            <button
              type="button"
              onClick={() => setSection('relics')}
              className={`inline-flex items-center gap-1.5 rounded-control border px-3.5 py-2 text-xs font-bold ${
                section === 'relics'
                  ? 'border-ink-warn bg-ink-warn/15 text-ink-warn'
                  : 'border-border-primary bg-bg-app text-ink-secondary'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              RELÍQUIAS ({profile.ownedRelicIds.length}/{ALL_RELICS.length} · Equipadas{' '}
              {profile.equippedRelicIds.length}/3)
            </button>
          </div>

          <div className="inline-flex items-center gap-2 rounded border border-ink-warn/60 bg-bg-app px-3 py-1.5 text-xs font-bold text-ink-warn">
            <Coins className="h-4 w-4" />
            FRAGMENTOS DISPONÍVEIS: {profile.fragments}
          </div>
        </div>
      </div>

      {section === 'cards' ? (
        <>
          {/* 3 Deck Presets & Current Active Deck (8..15 cards — SPEC §5.1) */}
          <div className="rounded-panel border border-border-primary bg-bg-surface p-4 shadow-panel">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-3">
              <div className="flex flex-wrap gap-2">
                {decks.map((slot) => {
                  const active = slot.id === profile.activeDeckSlotId;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => void selectDeckSlot(slot.id)}
                      className={`rounded-control border px-3 py-1.5 text-xs transition ${
                        active
                          ? 'border-ink-accent bg-ink-accent/15 font-bold text-ink-accent'
                          : 'border-border-primary bg-bg-app text-ink-secondary hover:border-border-strong'
                      }`}
                    >
                      {slot.name} ({slot.cardIds.length}/15)
                    </button>
                  );
                })}
              </div>
              <span className="text-xs text-ink-secondary">
                Baralho válido: <strong className="text-ink-accent">8 a 15 cartas</strong> · Atual:{' '}
                <strong className="text-ink-primary">{activeDeck?.cardIds.length ?? 0}</strong>
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {activeDeck?.cardIds.map((cid, idx) => {
                const card = CARD_BY_ID[cid];
                if (!card) return null;
                const upLv = profile.cardUpgrades[cid] ?? 0;
                return (
                  <div
                    key={`${cid}-${idx}`}
                    className="inline-flex items-center gap-2 rounded border border-border-strong bg-bg-elevated px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-bold text-ink-accent">{card.energyCost}E</span>
                    <span className="font-semibold text-ink-primary">
                      {card.name}
                      {upLv > 0 && <span className="ml-1 text-ink-warn">+{upLv}</span>}
                    </span>
                    <span className="text-[10px] uppercase text-ink-muted">{formatQuizModePt(card.quizMode)}</span>
                    <button
                      type="button"
                      disabled={activeDeck.cardIds.length <= 8}
                      onClick={() => void removeCardFromActiveDeck(idx)}
                      className="text-ink-muted hover:text-ink-danger disabled:opacity-30"
                      title="Remover carta do baralho (mín. 8)"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap gap-1.5">
            {FILTER_LABELS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-control border px-3 py-1 text-xs ${
                  filter === f.id
                    ? 'border-ink-accent bg-ink-accent/15 font-bold text-ink-accent'
                    : 'border-border-primary bg-bg-surface text-ink-secondary hover:border-border-strong'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* 36 Cards Catalog Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCards.map((card, idx) => {
              const unlocked = profile.unlockedCardIds.includes(card.id);
              const upgradeLv = profile.cardUpgrades[card.id] ?? 0;
              const upgradeCost = getCardUpgradeCost(upgradeLv);
              const unlockCost = getCardUnlockCost(card);
              const countInDeck = activeDeck?.cardIds.filter((id) => id === card.id).length ?? 0;
              const effectivePower =
                card.basePower > 0 ? Math.round(card.basePower * (1 + upgradeLv * 0.25)) : 0;

              return (
                <div
                  key={card.id}
                  data-gamepad-focused={section === 'cards' && focusedIdx === idx ? 'true' : undefined}
                  onMouseEnter={() => setFocusedIdx(idx)}
                  className={`flex flex-col justify-between rounded-panel border p-3.5 shadow-panel ${
                    unlocked
                      ? 'border-border-primary bg-bg-surface'
                      : 'border-border-subtle bg-bg-surface/65 opacity-85'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full border border-ink-accent bg-bg-app text-[11px] font-bold text-ink-accent">
                            {card.energyCost}
                          </span>
                          <h3 className="text-sm font-bold text-ink-primary">
                            {card.name}
                            {upgradeLv > 0 && (
                              <span className="ml-1 text-ink-warn">+{upgradeLv}</span>
                            )}
                          </h3>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[10px]">
                          <span className="jp-text text-ink-muted">{card.jpTag}</span>
                          <span className="uppercase text-ink-info">[{formatQuizModePt(card.quizMode)}]</span>
                          <span className="text-ink-muted">
                            {card.classic ? 'CLÁSSICA' : 'TÁTICA'}
                          </span>
                        </div>
                      </div>
                      {countInDeck > 0 && (
                        <span className="rounded border border-ink-accent/60 bg-bg-app px-1.5 py-0.5 text-[10px] font-bold text-ink-accent">
                          ×{countInDeck} no deck
                        </span>
                      )}
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                      {card.description}
                    </p>
                    {effectivePower > 0 && (
                      <div className="mt-1.5 text-[11px] text-ink-accent">
                        Poder atual: <strong>{effectivePower}</strong>
                        {card.hitCount && card.hitCount > 1 ? ` × ${card.hitCount}` : ''}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5">
                    {unlocked ? (
                      <>
                        <button
                          type="button"
                          disabled={(activeDeck?.cardIds.length ?? 0) >= 15 || countInDeck >= 3}
                          onClick={() => void addCardToActiveDeck(card.id)}
                          className="inline-flex items-center gap-1 rounded-control border border-ink-accent bg-ink-accent/15 px-2.5 py-1 text-[11px] font-bold text-ink-accent hover:bg-ink-accent/25 disabled:opacity-35"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Adicionar
                        </button>

                        {upgradeLv < card.maxUpgradeLevel ? (
                          <button
                            type="button"
                            disabled={profile.fragments < upgradeCost}
                            onClick={() => void upgradeCardWithFragments(card.id)}
                            className="inline-flex items-center gap-1 rounded-control border border-ink-warn/70 bg-bg-app px-2.5 py-1 text-[11px] font-semibold text-ink-warn hover:border-ink-warn disabled:opacity-35"
                          >
                            <ArrowUpCircle className="h-3.5 w-3.5" />
                            +{upgradeLv + 1} ({upgradeCost} Frg)
                          </button>
                        ) : (
                          <span className="text-[10px] font-bold text-ink-warn">NÍVEL MÁX (+3)</span>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={profile.fragments < unlockCost}
                        onClick={() => void unlockCardWithFragments(card.id)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-control border border-ink-warn bg-ink-warn/15 px-3 py-1.5 text-xs font-bold text-ink-warn hover:bg-ink-warn/25 disabled:opacity-40"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        Desbloquear ({unlockCost} Fragmentos)
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        /* 24 Passive Relics Grid (SPEC §5.3) */
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ALL_RELICS.map((rel, idx) => {
            const owned = profile.ownedRelicIds.includes(rel.id);
            const equipped = profile.equippedRelicIds.includes(rel.id);

            return (
              <div
                key={rel.id}
                data-gamepad-focused={section === 'relics' && focusedIdx === idx ? 'true' : undefined}
                onMouseEnter={() => setFocusedIdx(idx)}
                className={`flex flex-col justify-between rounded-panel border p-4 shadow-panel ${
                  equipped
                    ? 'border-ink-warn bg-bg-elevated'
                    : owned
                      ? 'border-border-strong bg-bg-surface'
                      : 'border-border-subtle bg-bg-surface/60 opacity-75'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-ink-warn">{rel.name}</div>
                      <div className="jp-text text-[11px] text-ink-muted">{rel.jpName}</div>
                    </div>
                    <span className="rounded border border-border-subtle px-1.5 py-0.5 text-[10px] text-ink-secondary">
                      ATO {rel.actUnlock}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-ink-secondary">{rel.description}</p>
                </div>

                <div className="mt-3 border-t border-border-subtle pt-2.5">
                  {owned ? (
                    <button
                      type="button"
                      disabled={!equipped && profile.equippedRelicIds.length >= 3}
                      onClick={() => void toggleEquipRelic(rel.id)}
                      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-control border px-3 py-1.5 text-xs font-bold ${
                        equipped
                          ? 'border-ink-warn bg-ink-warn/20 text-ink-warn'
                          : 'border-ink-accent bg-ink-accent/15 text-ink-accent disabled:opacity-40'
                      }`}
                    >
                      {equipped ? (
                        <>
                          <Check className="h-3.5 w-3.5" /> EQUIPADA (Desequipar)
                        </>
                      ) : (
                        'EQUIPAR RELÍQUIA'
                      )}
                    </button>
                  ) : (
                    <div className="flex items-center justify-center gap-1.5 text-[11px] text-ink-muted">
                      <Lock className="h-3.5 w-3.5" />
                      Recompensa de Chefe de Selo (Ato {rel.actUnlock}+)
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
