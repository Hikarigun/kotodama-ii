import { useState } from 'react';
import {
  Award,
  Coins,
  Compass,
  Crown,
  Flame,
  Heart,
  Layers,
  Radio,
  RotateCcw,
  Shield,
  SkipForward,
  Sparkles,
  Swords,
  Zap,
} from 'lucide-react';
import { VectorArena } from '@/components/arena/VectorArena';
import { ControlPrompt } from '@/components/icons/DualSenseIcons';
import { battleEngine } from '@/core/battleEngine';
import { formatQuizModePt } from '@/core/labels';
import { CARD_BY_ID } from '@/data/cards';
import { CAMPAIGN_REGIONS } from '@/data/regions';
import { RELIC_BY_ID } from '@/data/relics';
import { useAppStore } from '@/store/useAppStore';
import { useGameStore } from '@/store/useGameStore';
import type { CardType } from '@/types/game';

interface ExpeditionTabProps {
  showInspectOverlay: boolean;
  onCloseInspectOverlay: () => void;
  onToggleInspectOverlay: () => void;
}

const NODE_LABELS = [
  'Sentinela 01',
  'Espectro da Névoa',
  'Elite SRS',
  'Sentinela 04',
  'Espectro 05',
  'Elite de Memória',
  'Guarda do Selo',
  'CHEFE DE SELO',
];

function getCardTypeAccent(type: CardType): string {
  switch (type) {
    case 'attack': return 'border-ink-accent/60 text-ink-accent';
    case 'shield': return 'border-ink-info/60 text-ink-info';
    case 'heal': return 'border-ink-heal/70 text-ink-heal';
    case 'resonance': return 'border-ink-warn/70 text-ink-warn';
    case 'echo': return 'border-ink-echo/70 text-ink-echo';
    case 'utility': return 'border-border-strong text-ink-secondary';
  }
}

export function ExpeditionTab({
  showInspectOverlay,
  onCloseInspectOverlay,
  onToggleInspectOverlay,
}: ExpeditionTabProps) {
  const inputMode = useAppStore((s) => s.inputMode);
  const {
    profile,
    settings,
    regionProgress,
    selectedNodeIndex,
    battle,
    selectedHandIndex,
    victoryReward,
    sessionCorrect,
    sessionTotal,
    yuiLogs,
    getUnseenCountForRegion,
    openBriefingForRegion,
    selectNodeIndex,
    startRegionBattle,
    startTowerBattle,
    setSelectedHandIndex,
    playCardFromHand,
    endPlayerTurn,
    claimBossRelic,
    dismissVictoryReward,
  } = useGameStore();

  const [confirmEndTurn, setConfirmEndTurn] = useState(false);

  if (!profile) return null;

  const region =
    CAMPAIGN_REGIONS.find((r) => r.id === profile.currentRegionId) ?? CAMPAIGN_REGIONS[0]!;
  const regProg = regionProgress[region.id];
  const unseenCount = getUnseenCountForRegion(region.id);
  const accuracy = sessionTotal > 0 ? Math.round((sessionCorrect / sessionTotal) * 100) : 100;
  const xpInLevel = profile.xp % 120;
  const dailyPct = Math.min(100, Math.round((profile.dailyDoneCount / Math.max(1, profile.dailyGoal)) * 100));

  const hasPlayableCardLeft =
    battle &&
    battle.status === 'ongoing' &&
    battle.hand.some((id) => {
      const def = CARD_BY_ID[id];
      return def ? battleEngine.canPlayCard(battle, def) : false;
    });

  const requestEndTurn = () => {
    if (!battle || battle.status !== 'ongoing') return;
    if (
      settings?.confirmEndTurnWithEnergy &&
      battle.energy > 0 &&
      hasPlayableCardLeft &&
      !confirmEndTurn
    ) {
      setConfirmEndTurn(true);
      return;
    }
    setConfirmEndTurn(false);
    void endPlayerTurn();
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* ===================== COLUNA ESQUERDA: OPERADOR (SPEC §6.1) ===================== */}
      <aside className="space-y-3 lg:col-span-3">
        <div className="rounded-panel border border-border-primary bg-bg-surface p-3.5 shadow-panel">
          <div className="flex items-center justify-between border-b border-border-subtle pb-2">
            <div>
              <div className="text-[10px] uppercase tracking-widest text-ink-muted">OPERADOR</div>
              <div className="text-sm font-bold text-ink-accent">{profile.playerName}</div>
            </div>
            <span className="rounded border border-border-strong bg-bg-app px-2 py-0.5 text-xs font-bold text-ink-warn">
              NV.{profile.level}
            </span>
          </div>

          {/* HP & Shield */}
          <div className="mt-3 space-y-2 text-xs">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-ink-primary">
                  <Heart className="h-3.5 w-3.5 text-ink-danger" /> HP
                </span>
                <span className="font-bold text-ink-primary">
                  {battle ? battle.playerHp : profile.hp} / {profile.maxHp}
                  {battle && battle.playerShield > 0 && (
                    <span className="ml-1.5 text-ink-info">+{battle.playerShield} ESC</span>
                  )}
                </span>
              </div>
              <div className="kd-progress-track h-2 w-full overflow-hidden rounded-sm border border-border-primary bg-bg-app">
                <div
                  className="kd-progress-fill h-full bg-ink-danger transition-all"
                  style={{
                    width: `${Math.round(((battle ? battle.playerHp : profile.hp) / Math.max(1, profile.maxHp)) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* XP */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px] text-ink-secondary">
                <span>XP</span>
                <span>{xpInLevel} / 120</span>
              </div>
              <div className="kd-progress-track h-1.5 w-full overflow-hidden rounded-sm bg-bg-app">
                <div
                  className="kd-progress-fill h-full bg-ink-accent transition-all"
                  style={{ width: `${Math.round((xpInLevel / 120) * 100)}%` }}
                />
              </div>
            </div>

            {/* Fragments & Seals */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="rounded border border-border-subtle bg-bg-app/80 p-2">
                <div className="flex items-center gap-1 text-[10px] text-ink-muted">
                  <Coins className="h-3 w-3 text-ink-warn" /> FRAGMENTOS
                </div>
                <div className="mt-0.5 text-sm font-bold text-ink-warn">{profile.fragments}</div>
              </div>
              <div className="rounded border border-border-subtle bg-bg-app/80 p-2">
                <div className="flex items-center gap-1 text-[10px] text-ink-muted">
                  <Award className="h-3 w-3 text-ink-accent" /> SELOS
                </div>
                <div className="mt-0.5 text-sm font-bold text-ink-accent">
                  {profile.sealsEarned.length}/36
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Equipped Relics */}
        <div className="rounded-panel border border-border-primary bg-bg-surface p-3.5 shadow-panel">
          <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-ink-secondary">
            <span>RELÍQUIAS ATIVAS ({profile.equippedRelicIds.length}/3)</span>
            <Sparkles className="h-3.5 w-3.5 text-ink-warn" />
          </div>
          {profile.equippedRelicIds.length === 0 ? (
            <p className="text-[11px] text-ink-muted">
              Derrote o Chefe de Selo (Nó 8) para conquistar e equipar Relíquias passivas.
            </p>
          ) : (
            <div className="space-y-1.5">
              {profile.equippedRelicIds.map((rid) => {
                const rel = RELIC_BY_ID[rid];
                if (!rel) return null;
                return (
                  <div
                    key={rid}
                    className="rounded border border-border-subtle bg-bg-app/80 px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="font-semibold text-ink-warn">
                      {rel.name} <span className="jp-text font-normal text-ink-muted">{rel.jpName}</span>
                    </div>
                    <div className="text-[10px] text-ink-secondary">{rel.description}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Daily Ritual & Coordinates */}
        <div className="rounded-panel border border-border-primary bg-bg-surface p-3.5 shadow-panel text-xs">
          <div className="mb-1 flex items-center justify-between">
            <span className="font-semibold text-ink-secondary">RITUAL DIÁRIO</span>
            <span className="text-ink-accent">
              {profile.dailyDoneCount}/{profile.dailyGoal}
            </span>
          </div>
          <div className="kd-progress-track h-2 w-full overflow-hidden rounded-sm border border-border-primary bg-bg-app">
            <div className="kd-progress-fill h-full bg-ink-accent transition-all" style={{ width: `${dailyPct}%` }} />
          </div>

          <div className="mt-3 border-t border-border-subtle pt-2.5">
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-ink-muted">
              <Compass className="h-3.5 w-3.5 text-ink-accent" /> COORDENADAS
            </div>
            <div className="mt-1 font-semibold text-ink-primary">
              Ato {region.act} · Setor {String(region.number).padStart(2, '0')} (JLPT N{region.jlpt})
            </div>
            <div className="text-[11px] text-ink-secondary">
              {region.name} · Progresso {regProg?.nodesCleared ?? 0}/8
            </div>
          </div>
        </div>
      </aside>

      {/* ===================== COLUNA CENTRAL: ARENA, TRILHA E MÃO (SPEC §6.1) ===================== */}
      <section className="space-y-3 lg:col-span-6">
        {/* 8-Node Region Trail Header */}
        <div className="rounded-panel border border-border-primary bg-bg-surface p-3 shadow-panel">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-bold text-ink-accent">
              TRILHA DO SETOR · {region.name.toUpperCase()}
            </span>
            <span className="text-[11px] text-ink-secondary">
              Nós concluídos: {regProg?.nodesCleared ?? 0}/8
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
            {NODE_LABELS.map((label, idx) => {
              const cleared = (regProg?.nodesCleared ?? 0) > idx;
              const unlocked = idx <= (regProg?.nodesCleared ?? 0);
              const selected = selectedNodeIndex === idx;
              const isBossNode = idx === 7;
              return (
                <button
                  key={label}
                  type="button"
                  disabled={!unlocked || Boolean(battle && battle.status === 'ongoing')}
                  onClick={() => selectNodeIndex(idx)}
                  title={label}
                  className={`flex flex-col items-center justify-center rounded border px-1 py-1.5 text-[10px] transition ${
                    selected
                      ? 'border-ink-accent bg-ink-accent/20 font-bold text-ink-accent'
                      : cleared
                        ? 'border-border-strong bg-bg-elevated text-ink-primary'
                        : unlocked
                          ? 'border-border-primary bg-bg-app text-ink-secondary hover:border-border-strong'
                          : 'border-border-subtle bg-bg-app/40 text-ink-muted opacity-45'
                  }`}
                >
                  {isBossNode ? <Crown className="h-3.5 w-3.5 text-ink-warn" /> : <span>0{idx + 1}</span>}
                  <span className="mt-0.5 truncate text-[9px]">{isBossNode ? 'CHEFE' : cleared ? 'OK' : 'NÓ'}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Battle OR Pre-Battle Launch Panel */}
        {battle ? (
          <>
            <VectorArena region={region} battle={battle} />

            {/* Turn / Energy / Real Piles Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-panel border border-border-primary bg-bg-surface px-3.5 py-2.5 text-xs shadow-panel">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1 rounded border border-ink-accent/60 bg-bg-app px-2.5 py-1 font-bold text-ink-accent">
                  <Zap className="h-3.5 w-3.5" />
                  ENERGIA {battle.energy}/{battle.maxEnergy}
                </span>
                <span className="text-ink-secondary">TURNO {battle.turn}</span>
                <span className="inline-flex items-center gap-1 text-[11px] text-ink-secondary" title="Pilha de Compra / Descarte / Exílio">
                  <Layers className="h-3.5 w-3.5 text-ink-info" />
                  Compra: <strong className="text-ink-primary">{battle.drawPile.length}</strong> ·
                  Descarte: <strong className="text-ink-primary">{battle.discardPile.length}</strong>
                  {battle.exhaustPile.length > 0 && (
                    <>
                      {' '}· Exílio: <strong className="text-ink-warn">{battle.exhaustPile.length}</strong>
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleInspectOverlay}
                  className="inline-flex items-center gap-1.5 rounded-control border border-border-primary bg-bg-app px-2.5 py-1 text-[11px] text-ink-secondary hover:border-border-strong"
                >
                  <ControlPrompt inputMode={inputMode} keyLabel="I" psIcon="square" label="Inspecionar" size={14} />
                </button>
                <button
                  type="button"
                  disabled={battle.status !== 'ongoing'}
                  onClick={requestEndTurn}
                  className="inline-flex items-center gap-1.5 rounded-control border border-ink-warn bg-ink-warn/15 px-3 py-1 text-xs font-bold text-ink-warn hover:bg-ink-warn/25 disabled:opacity-40"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  <span>ENCERRAR TURNO</span>
                  <ControlPrompt inputMode={inputMode} keyLabel="E" psIcon="triangle" size={14} />
                </button>
              </div>
            </div>

            {confirmEndTurn && battle.status === 'ongoing' && (
              <div className="flex items-center justify-between rounded-control border border-ink-warn bg-bg-surface px-3.5 py-2 text-xs text-ink-warn">
                <span>
                  Você ainda tem {battle.energy} de Energia e carta jogável na mão. Encerrar turno mesmo assim?
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmEndTurn(false)}
                    className="rounded border border-border-primary px-2.5 py-1 text-ink-secondary"
                  >
                    Continuar turno
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmEndTurn(false);
                      void endPlayerTurn();
                    }}
                    className="rounded border border-ink-warn bg-ink-warn/20 px-2.5 py-1 font-bold text-ink-warn"
                  >
                    Confirmar
                  </button>
                </div>
              </div>
            )}

            {/* 5-Card Hand */}
            {battle.status === 'ongoing' ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {battle.hand.map((cardId, idx) => {
                  const card = CARD_BY_ID[cardId];
                  if (!card) return null;
                  const canPlay = battleEngine.canPlayCard(battle, card);
                  const focused = selectedHandIndex === idx;
                  const upgradeLv = profile.cardUpgrades[card.id] ?? 0;
                  const resonanceReady = battleEngine.checkResonance(battle, card);

                  return (
                    <button
                      key={`${cardId}-${idx}`}
                      type="button"
                      data-gamepad-focused={focused ? 'true' : undefined}
                      onMouseEnter={() => setSelectedHandIndex(idx)}
                      onClick={() => playCardFromHand(idx)}
                      className={`group relative flex flex-col justify-between rounded-card border bg-bg-surface p-2.5 text-left transition-all ${
                        focused
                          ? '-translate-y-1.5 border-ink-accent bg-bg-elevated shadow-focus'
                          : 'border-border-primary hover:-translate-y-1 hover:border-border-strong'
                      } ${!canPlay ? 'opacity-50' : ''}`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full border border-ink-accent bg-bg-app text-[11px] font-bold text-ink-accent">
                            {card.energyCost}
                          </span>
                          <span className={`rounded border px-1 py-0.5 text-[9px] uppercase ${getCardTypeAccent(card.type)}`}>
                            {formatQuizModePt(card.quizMode)}
                          </span>
                        </div>
                        <div className="mt-2 text-xs font-bold leading-tight text-ink-primary">
                          {card.name}
                          {upgradeLv > 0 && (
                            <span className="ml-1 text-ink-warn">+{upgradeLv}</span>
                          )}
                        </div>
                        <div className="jp-text text-[10px] text-ink-muted">{card.jpTag}</div>
                        <p className="mt-1.5 text-[10px] leading-snug text-ink-secondary">
                          {card.description}
                        </p>
                      </div>

                      <div className="mt-2 flex items-center justify-between border-t border-border-subtle pt-1.5 text-[10px]">
                        <span className="font-mono text-ink-muted">[{idx + 1}]</span>
                        {resonanceReady ? (
                          <span className="inline-flex items-center gap-0.5 font-bold text-ink-warn">
                            <Flame className="h-3 w-3" /> RESSONÂNCIA
                          </span>
                        ) : (
                          <span className="text-ink-accent">
                            {card.basePower > 0 ? `PODER ${Math.round(card.basePower * (1 + upgradeLv * 0.25))}` : 'TÁTICA'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : battle.status === 'defeat' ? (
              <div className="rounded-panel border border-ink-danger bg-bg-surface p-5 text-center shadow-panel">
                <h3 className="text-base font-bold text-ink-danger">
                  CONEXÃO INTERROMPIDA · RECUO AO TERMINAL SEGURO
                </h3>
                <p className="mt-1 text-xs text-ink-secondary">
                  Seu HP foi restaurado e todo o progresso SRS da batalha foi preservado.
                </p>
                <div className="mt-4 flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => openBriefingForRegion(region.id)}
                    className="rounded-control border border-border-strong bg-bg-elevated px-4 py-2 text-xs font-semibold text-ink-primary"
                  >
                    Revisar Briefing
                  </button>
                  <button
                    type="button"
                    onClick={() => startRegionBattle(selectedNodeIndex)}
                    className="inline-flex items-center gap-1.5 rounded-control border border-ink-accent bg-ink-accent/20 px-4 py-2 text-xs font-bold text-ink-accent"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Tentar Novamente
                  </button>
                </div>
              </div>
            ) : null}
          </>
        ) : (
          /* Pre-Battle Sector Briefing & Launch Panel */
          <div className="rounded-panel border border-border-primary bg-bg-surface p-6 text-center shadow-panel">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-ink-accent bg-bg-app">
              <span className="jp-text text-3xl font-bold text-ink-accent">{region.glyph}</span>
            </div>
            <div className="mt-3 text-xs uppercase tracking-widest text-ink-warn">
              {region.subtitle}
            </div>
            <h2 className="mt-1 text-xl font-bold text-ink-primary">
              {region.name} <span className="jp-text text-base text-ink-secondary">({region.jpName})</span>
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-ink-secondary">
              {region.lore}
            </p>
            <div className="mx-auto mt-3 max-w-lg rounded border border-border-subtle bg-bg-app/80 px-3 py-2 text-[11px] text-ink-accent">
              Foco linguístico: {region.linguisticFocus}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => startRegionBattle(selectedNodeIndex)}
                className="inline-flex items-center gap-2 rounded-control border border-ink-accent bg-ink-accent/20 px-5 py-2.5 text-xs font-bold text-ink-accent hover:bg-ink-accent/30"
              >
                <Swords className="h-4 w-4" />
                INICIAR {NODE_LABELS[selectedNodeIndex]?.toUpperCase()} (NÓ {selectedNodeIndex + 1}/8)
              </button>

              {unseenCount > 0 && (
                <button
                  type="button"
                  onClick={() => openBriefingForRegion(region.id)}
                  className="inline-flex items-center gap-2 rounded-control border border-ink-warn/70 bg-bg-elevated px-4 py-2.5 text-xs font-semibold text-ink-warn hover:border-ink-warn"
                >
                  <Radio className="h-4 w-4" />
                  BRIEFING DA YUI ({unseenCount} inéditos)
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ===================== COLUNA DIREITA: MISSÃO & LOGS DA YUI (SPEC §6.1) ===================== */}
      <aside className="space-y-3 lg:col-span-3">
        <div className="rounded-panel border border-border-primary bg-bg-surface p-3.5 shadow-panel text-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-ink-warn">
            MISSÃO PRINCIPAL
          </div>
          <p className="mt-1 font-semibold text-ink-primary">
            Restaurar o {region.sealName} derrotando {region.boss.name}.
          </p>
          <p className="mt-1 text-[11px] text-ink-secondary">
            Precisão na sessão:{' '}
            <strong className="text-ink-accent">
              {accuracy}% ({sessionCorrect}/{sessionTotal})
            </strong>
          </p>
          <button
            type="button"
            onClick={() => openBriefingForRegion(region.id)}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-control border border-border-strong bg-bg-elevated px-3 py-2 text-xs font-semibold text-ink-accent hover:border-ink-accent"
          >
            <Radio className="h-3.5 w-3.5" />
            Briefing da Yui ({unseenCount} pendentes)
          </button>
        </div>

        {/* Yui Logs & Battle Feed */}
        <div className="rounded-panel border border-border-primary bg-bg-surface p-3.5 shadow-panel">
          <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-ink-accent">
            <span>TRANSMISSÕES DA YUI</span>
            <span className="text-ink-muted">CANAL 01</span>
          </div>
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1 text-[11px]">
            {yuiLogs.map((msg, i) => (
              <div
                key={`${i}-${msg.slice(0, 12)}`}
                className="rounded border border-border-subtle bg-bg-app/80 p-2 leading-snug text-ink-secondary"
              >
                {msg}
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* ===================== OVERLAY: INSPECIONAR INIMIGO & RELÍQUIAS (□) ===================== */}
      {showInspectOverlay && battle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={onCloseInspectOverlay}
        >
          <div
            className="w-full max-w-lg rounded-panel border border-border-strong bg-bg-surface p-5 shadow-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border-primary pb-2">
              <h3 className="text-sm font-bold text-ink-accent">
                INSPEÇÃO TÁTICA · {battle.enemyName}
              </h3>
              <button
                type="button"
                onClick={onCloseInspectOverlay}
                className="text-xs text-ink-secondary hover:text-ink-primary"
              >
                Fechar [Esc / ○]
              </button>
            </div>
            <div className="mt-3 space-y-3 text-xs">
              <div className="rounded border border-border-subtle bg-bg-app p-3">
                <div className="font-bold text-ink-danger">
                  Intenção Atual: {battle.enemyIntent.label} ({battle.enemyIntent.value})
                </div>
                <p className="mt-1 text-ink-secondary">
                  HP: {battle.enemyHp}/{battle.enemyMaxHp} · Escudo: {battle.enemyShield} · Fase:{' '}
                  {battle.enemyPhase}
                </p>
                {battle.enemyFogFurigana && (
                  <p className="mt-1 text-ink-info">
                    Névoa ativa: furigana oculto na próxima carta, mas acertar concede +20% de dano!
                  </p>
                )}
              </div>

              <div className="rounded border border-border-subtle bg-bg-app p-3">
                <div className="font-bold text-ink-warn">Relíquias Equipadas ({battle.activeRelics.length})</div>
                {battle.activeRelics.length === 0 ? (
                  <p className="mt-1 text-ink-muted">Nenhuma relíquia equipada.</p>
                ) : (
                  <ul className="mt-1 space-y-1 text-ink-secondary">
                    {battle.activeRelics.map((r) => (
                      <li key={r.id}>
                        <strong className="text-ink-primary">{r.name}:</strong> {r.description}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="max-h-36 overflow-y-auto rounded border border-border-subtle bg-bg-app p-3">
                <div className="mb-1 font-bold text-ink-secondary">Histórico de Combate</div>
                {battle.log.slice(-6).reverse().map((ev, idx) => (
                  <div key={idx} className="text-[11px] text-ink-secondary">
                    [T{ev.turn}] {ev.message}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL DE VITÓRIA & ESCOLHA DE RELÍQUIA (1 DE 3) ===================== */}
      {victoryReward && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-panel border border-ink-accent bg-bg-surface p-6 shadow-panel">
            <div className="text-center">
              <div className="inline-flex items-center gap-2 rounded border border-ink-accent/60 bg-ink-accent/15 px-3 py-1 text-xs font-bold text-ink-accent">
                <Shield className="h-4 w-4" />
                {victoryReward.isBoss ? 'SELO RESTAURADO!' : 'SETOR PURIFICADO!'}
              </div>
              <h3 className="mt-3 text-lg font-bold text-ink-primary">
                +{victoryReward.xpEarned} XP · +{victoryReward.fragmentsEarned} Fragmentos
              </h3>
              {victoryReward.sealEarned && (
                <p className="mt-1 text-xs font-semibold text-ink-warn">
                  Conquistado: {victoryReward.sealEarned}
                </p>
              )}
              {victoryReward.unlockedRegionName && (
                <p className="mt-1 text-xs text-ink-accent">
                  Nova região desbloqueada no Mapa: {victoryReward.unlockedRegionName}!
                </p>
              )}
            </div>

            {victoryReward.relicChoices.length > 0 ? (
              <div className="mt-5">
                <div className="mb-2 text-center text-xs font-bold uppercase text-ink-warn">
                  ESCOLHA 1 DE 3 RELÍQUIAS PASSIVAS (SELOS DA REDE)
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {victoryReward.relicChoices.map((rel) => (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => void claimBossRelic(rel.id)}
                      className="flex flex-col justify-between rounded-card border border-ink-warn/60 bg-bg-app p-3 text-left hover:border-ink-accent hover:bg-bg-elevated"
                    >
                      <div>
                        <div className="text-xs font-bold text-ink-warn">{rel.name}</div>
                        <div className="jp-text text-[10px] text-ink-muted">{rel.jpName}</div>
                        <p className="mt-1.5 text-[11px] text-ink-secondary">{rel.description}</p>
                      </div>
                      <span className="mt-3 text-[10px] font-bold text-ink-accent">
                        ESCOLHER →
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                {victoryReward.isTower ? (
                  <button
                    type="button"
                    onClick={() => startTowerBattle((victoryReward.towerFloor ?? 1) + 1)}
                    className="rounded-control border border-ink-accent bg-ink-accent/20 px-4 py-2 text-xs font-bold text-ink-accent"
                  >
                    SUBIR AO ANDAR {(victoryReward.towerFloor ?? 1) + 1}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      dismissVictoryReward();
                      startRegionBattle(Math.min(7, victoryReward.nodeIndex + 1));
                    }}
                    className="rounded-control border border-ink-accent bg-ink-accent/20 px-4 py-2 text-xs font-bold text-ink-accent"
                  >
                    PRÓXIMO NÓ
                  </button>
                )}
                <button
                  type="button"
                  onClick={dismissVictoryReward}
                  className="rounded-control border border-border-strong bg-bg-elevated px-4 py-2 text-xs text-ink-primary"
                >
                  Voltar ao Setor
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
