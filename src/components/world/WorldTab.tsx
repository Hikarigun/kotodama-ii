import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Compass, Crown, Flame, Infinity as InfinityIcon, Lock, Play } from 'lucide-react';
import { sfxEngine } from '@/core/sfx';
import { CAMPAIGN_ACTS, CAMPAIGN_REGIONS, INFINITE_TOWER } from '@/data/regions';
import { useGameStore } from '@/store/useGameStore';
import type { LogicalAction } from '@/types/input';

interface WorldTabProps {
  externalActionRef?: React.MutableRefObject<((action: LogicalAction) => void) | null>;
}

export function WorldTab({ externalActionRef }: WorldTabProps) {
  const {
    profile,
    regionProgress,
    vocab,
    kanji,
    sentences,
    travelToRegion,
    startTowerBattle,
  } = useGameStore();

  const [selectedAct, setSelectedAct] = useState<1 | 2 | 3>(1);
  const [focusedRegionIdx, setFocusedRegionIdx] = useState<number>(0);
  const [selectedModifier, setSelectedModifier] = useState<string>(INFINITE_TOWER.modifiers[0]!.id);

  const actRegions = CAMPAIGN_REGIONS.filter((r) => r.act === selectedAct);
  const actMeta = CAMPAIGN_ACTS.find((a) => a.act === selectedAct)!;
  const towerUnlocked = Boolean(profile?.sealsEarned.includes(INFINITE_TOWER.unlockAfterRegionId));

  // DualSense navigation across all 3 Acts / 36 Regions & Infinite Tower (zero L2/R2)
  useEffect(() => {
    if (!externalActionRef) return;
    externalActionRef.current = (action: LogicalAction) => {
      if (action === 'NAV_RIGHT') {
        setFocusedRegionIdx((i) => (i + 1) % actRegions.length);
        sfxEngine.play('ui_move');
      } else if (action === 'NAV_LEFT') {
        setFocusedRegionIdx((i) => (i - 1 + actRegions.length) % actRegions.length);
        sfxEngine.play('ui_move');
      } else if (action === 'NAV_DOWN') {
        setFocusedRegionIdx((i) => (i + 3) % actRegions.length);
        sfxEngine.play('ui_move');
      } else if (action === 'NAV_UP') {
        setFocusedRegionIdx((i) => (i - 3 + actRegions.length) % actRegions.length);
        sfxEngine.play('ui_move');
      } else if (action === 'INSPECT') {
        setSelectedAct((a) => (a === 1 ? 2 : a === 2 ? 3 : 1));
        setFocusedRegionIdx(0);
        sfxEngine.play('ui_move');
      } else if (action === 'CONFIRM') {
        const reg = actRegions[focusedRegionIdx];
        if (!reg) return;
        const st = regionProgress[reg.id]?.status ?? (reg.id === 'reg-01' ? 'unlocked' : 'locked');
        if (st !== 'locked') {
          void travelToRegion(reg.id);
        } else {
          sfxEngine.play('wrong');
        }
      } else if (action === 'END_TURN' && towerUnlocked && profile) {
        startTowerBattle(Math.max(1, profile.towerBestFloor + 1), selectedModifier);
      }
    };
    return () => {
      externalActionRef.current = null;
    };
  }, [
    externalActionRef,
    actRegions,
    focusedRegionIdx,
    regionProgress,
    towerUnlocked,
    profile,
    selectedModifier,
    travelToRegion,
    startTowerBattle,
  ]);

  if (!profile) return null;

  return (
    <div className="space-y-5">
      {/* Act Selector Header (SPEC §4 & §6.2) */}
      <div className="rounded-panel border border-border-primary bg-bg-surface p-4 shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-ink-accent">
              <Compass className="h-4 w-4" />
              <span>CARTOGRAFIA DA REDE · 3 ATOS / 36 REGIÕES</span>
            </div>
            <p className="mt-1 text-xs text-ink-secondary">
              Selos restaurados: <strong className="text-ink-accent">{profile.sealsEarned.length}/36</strong> ·
              Região ativa: <strong className="text-ink-primary">{profile.currentRegionId.toUpperCase()}</strong>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {CAMPAIGN_ACTS.map((act) => {
              const active = selectedAct === act.act;
              const actSeals = CAMPAIGN_REGIONS.filter(
                (r) => r.act === act.act && profile.sealsEarned.includes(r.id),
              ).length;
              return (
                <button
                  key={act.act}
                  type="button"
                  onClick={() => setSelectedAct(act.act)}
                  className={`rounded-control border px-3.5 py-2 text-left text-xs transition ${
                    active
                      ? 'border-ink-accent bg-ink-accent/15 text-ink-accent'
                      : 'border-border-primary bg-bg-app text-ink-secondary hover:border-border-strong'
                  }`}
                >
                  <div className="font-bold">
                    {act.code} · JLPT N{act.jlpt}
                  </div>
                  <div className="text-[10px]">
                    {act.name} ({actSeals}/12)
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-3 rounded border border-border-subtle bg-bg-app/80 p-3 text-xs">
          <div className="flex items-center gap-2 font-bold text-ink-warn">
            <span>{actMeta.code}: {actMeta.name}</span>
            <span className="jp-text font-normal text-ink-secondary">({actMeta.jpName})</span>
          </div>
          <p className="mt-1 text-ink-secondary">{actMeta.description}</p>
        </div>
      </div>

      {/* 12 Regions Grid for Selected Act */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {actRegions.map((region, idx) => {
          const prog = regionProgress[region.id];
          const status = prog?.status ?? (region.id === 'reg-01' ? 'unlocked' : 'locked');
          const isCurrent = profile.currentRegionId === region.id;
          const isLocked = status === 'locked';
          const isCleared = status === 'cleared';
          const isFocused = focusedRegionIdx === idx;
          const nodesCleared = prog?.nodesCleared ?? 0;

          const regVocabCount = vocab.filter((v) => v.regionId === region.id).length;
          const regKanjiCount = kanji.filter((k) => k.regionId === region.id).length;
          const regSentCount = sentences.filter((s) => s.regionId === region.id).length;

          return (
            <div
              key={region.id}
              data-gamepad-focused={isFocused ? 'true' : undefined}
              onMouseEnter={() => setFocusedRegionIdx(idx)}
              className={`flex flex-col justify-between rounded-panel border p-4 shadow-panel transition ${
                isCurrent
                  ? 'border-ink-accent bg-bg-elevated'
                  : isLocked
                    ? 'border-border-subtle bg-bg-surface/60 opacity-70'
                    : 'border-border-primary bg-bg-surface hover:border-border-strong'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded border bg-bg-app ${
                        isCleared
                          ? 'border-ink-warn text-ink-warn'
                          : isCurrent
                            ? 'border-ink-accent text-ink-accent'
                            : 'border-border-primary text-ink-secondary'
                      }`}
                    >
                      <span className="jp-text text-xl font-bold">{region.glyph}</span>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                        SETOR {String(region.number).padStart(2, '0')} · N{region.jlpt}
                      </div>
                      <h3 className="text-sm font-bold text-ink-primary">{region.name}</h3>
                      <div className="jp-text text-[11px] text-ink-secondary">{region.jpName}</div>
                    </div>
                  </div>

                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                      isCleared
                        ? 'border-ink-warn/60 text-ink-warn'
                        : isLocked
                          ? 'border-border-subtle text-ink-muted'
                          : 'border-ink-accent/60 text-ink-accent'
                    }`}
                  >
                    {nodesCleared}/8
                  </span>
                </div>

                <p className="mt-2.5 text-[11px] leading-relaxed text-ink-secondary">{region.lore}</p>

                <div className="mt-2.5 rounded border border-border-subtle bg-bg-app/75 p-2 text-[11px]">
                  <div className="text-ink-accent">Foco: {region.linguisticFocus}</div>
                  <div className="mt-1 flex flex-wrap gap-2 text-[10px] text-ink-muted">
                    <span>Vocab: {regVocabCount}</span>
                    <span>· Kanjis: {regKanjiCount}</span>
                    <span>· Frases: {regSentCount}</span>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-2.5 text-xs">
                <div className="flex items-center gap-1 text-[11px] text-ink-warn">
                  <Crown className="h-3.5 w-3.5" />
                  <span className="truncate max-w-[140px]">{region.boss.name}</span>
                </div>

                {isLocked ? (
                  <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                    <Lock className="h-3.5 w-3.5" /> Bloqueado
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void travelToRegion(region.id)}
                    className={`inline-flex items-center gap-1 rounded-control border px-3 py-1 text-[11px] font-bold ${
                      isCurrent
                        ? 'border-ink-accent bg-ink-accent/20 text-ink-accent'
                        : 'border-border-strong bg-bg-app text-ink-primary hover:border-ink-accent hover:text-ink-accent'
                    }`}
                  >
                    {isCleared ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-ink-warn" />
                    ) : (
                      <Play className="h-3 w-3" />
                    )}
                    {isCurrent ? 'Entrar' : 'Viajar'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Infinite Tower Panel (Pós-1º Selo — SPEC §4 & §6.2) */}
      <div className="rounded-panel border border-ink-warn/60 bg-bg-surface p-5 shadow-panel">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-ink-warn">
              <InfinityIcon className="h-4 w-4" />
              <span>
                {INFINITE_TOWER.name.toUpperCase()} ({INFINITE_TOWER.jpName}) · MODO INFINITO SRS
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              {INFINITE_TOWER.description}
            </p>
            <div className="mt-2 flex items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1 text-ink-accent">
                <Award className="h-3.5 w-3.5" /> Recorde: Andar {profile.towerBestFloor}
              </span>
              <span className="text-ink-muted">
                Status: {towerUnlocked ? 'DESBLOQUEADA' : 'Requer 1º Selo (O Santuário Esquecido)'}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={!towerUnlocked}
            onClick={() => startTowerBattle(Math.max(1, profile.towerBestFloor + 1), selectedModifier)}
            className="inline-flex items-center gap-2 rounded-control border border-ink-warn bg-ink-warn/15 px-4 py-2.5 text-xs font-bold text-ink-warn hover:bg-ink-warn/25 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Flame className="h-4 w-4" />
            {towerUnlocked
              ? `ESCALAR ANDAR ${Math.max(1, profile.towerBestFloor + 1)}`
              : 'SELE A REGIÃO 01 PARA DESBLOQUEAR'}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {INFINITE_TOWER.modifiers.map((mod) => {
            const active = selectedModifier === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                disabled={!towerUnlocked}
                onClick={() => setSelectedModifier(mod.id)}
                className={`rounded-card border p-2.5 text-left text-xs transition ${
                  active
                    ? 'border-ink-warn bg-ink-warn/15 text-ink-primary'
                    : 'border-border-primary bg-bg-app/80 text-ink-secondary hover:border-border-strong'
                } disabled:opacity-50`}
              >
                <div className="font-bold text-ink-warn">{mod.name}</div>
                <div className="mt-1 text-[11px] leading-snug text-ink-secondary">
                  {mod.description}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
