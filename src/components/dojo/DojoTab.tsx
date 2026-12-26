import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Brain,
  CheckCircle2,
  Dumbbell,
  Flame,
  GraduationCap,
  Play,
  Radio,
  Sparkles,
} from 'lucide-react';
import { srsMasteryEngine } from '@/core/srsMastery';
import { ACHIEVEMENTS } from '@/data/achievements';
import { ALL_GRAMMAR_TEMPLATES } from '@/data/grammar';
import { CAMPAIGN_REGIONS } from '@/data/regions';
import { useGameStore } from '@/store/useGameStore';
import type { LogicalAction } from '@/types/input';
import type { QuizMode } from '@/types/quiz';
import { PlacementModal } from './PlacementModal';

interface DojoTabProps {
  externalActionRef?: React.MutableRefObject<((action: LogicalAction) => void) | null>;
}

const FREE_MODE_OPTIONS: Array<{ id: QuizMode | 'mixed'; label: string }> = [
  { id: 'mixed', label: 'Misto (Todos os modos)' },
  { id: 'meaning', label: 'Significado (JP → PT)' },
  { id: 'reverse', label: 'Reverso (PT → JP)' },
  { id: 'reading', label: 'Leitura (Kanji → Kana)' },
  { id: 'kanji', label: 'Kanji' },
  { id: 'grammar', label: 'Gramática & Partículas' },
  { id: 'verb', label: 'Conjugação Verbal' },
  { id: 'assemble', label: 'Montagem de Frases (Tatoeba)' },
  { id: 'listen', label: 'Escuta (Áudio ja-JP)' },
  { id: 'type', label: 'Escrita Kana (IME / Blocos)' },
];

export function DojoTab({ externalActionRef }: DojoTabProps) {
  const {
    profile,
    srsMap,
    vocab,
    kanji,
    verbs,
    minedItems,
    dailyStatsHistory,
    achievements,
    getUnlockedRegionIds,
    getUnseenCountForRegion,
    openBriefingForRegion,
    startDojoSession,
    syncAchievements,
  } = useGameStore();

  const [freeCount, setFreeCount] = useState<10 | 20>(10);
  const [freeRegion, setFreeRegion] = useState<string>('all');
  const [freeMode, setFreeMode] = useState<QuizMode | 'mixed'>('mixed');
  const [placementOpen, setPlacementOpen] = useState(false);

  // DualSense quick controls in Dojo (✕ SRS Review, □ Free Practice, △ Placement, ○ close Placement)
  useEffect(() => {
    if (!externalActionRef) return;
    externalActionRef.current = (action: LogicalAction) => {
      if (placementOpen) {
        if (action === 'CANCEL') setPlacementOpen(false);
        return;
      }
      if (action === 'CONFIRM') {
        const dueCount = Object.values(srsMap).filter((i) => i.seen && srsMasteryEngine.isDue(i)).length;
        if (dueCount > 0) {
          startDojoSession({ kind: 'srs-review', count: Math.min(20, dueCount), regionId: 'all', mode: 'mixed' });
        } else {
          startDojoSession({ kind: 'free-practice', count: freeCount, regionId: freeRegion, mode: freeMode });
        }
      } else if (action === 'INSPECT') {
        startDojoSession({ kind: 'free-practice', count: freeCount, regionId: freeRegion, mode: freeMode });
      } else if (action === 'END_TURN') {
        setPlacementOpen(true);
      }
    };
    return () => {
      externalActionRef.current = null;
    };
  }, [externalActionRef, placementOpen, srsMap, freeCount, freeRegion, freeMode, startDojoSession]);

  useEffect(() => {
    void syncAchievements();
  }, [syncAchievements]);

  if (!profile) return null;

  const now = Date.now();
  const srsItems = Object.values(srsMap);
  const seenItems = srsItems.filter((i) => i.seen);
  const masteredItems = seenItems.filter((i) => srsMasteryEngine.isMastered(i));
  const dueItems = seenItems.filter((i) => srsMasteryEngine.isDue(i, now));
  const leeches = seenItems.filter((i) => srsMasteryEngine.isLeech(i));
  const forecast = srsMasteryEngine.forecastNext7Days(seenItems, now);
  const maxForecast = Math.max(1, ...forecast);

  const totalCorrect = dailyStatsHistory.reduce((a, d) => a + d.correctAnswers, 0);
  const totalWrong = dailyStatsHistory.reduce((a, d) => a + d.wrongAnswers, 0);
  const totalAnswers = totalCorrect + totalWrong;
  const globalAccuracy = totalAnswers > 0 ? Math.round((totalCorrect / totalAnswers) * 100) : 100;

  const unlockedRegionIds = getUnlockedRegionIds();
  const currentUnseen = getUnseenCountForRegion(profile.currentRegionId);

  const resolveItemLabel = (itemId: string): { main: string; sub: string } => {
    const v = vocab.find((x) => x.id === itemId);
    if (v) return { main: `${v.expression} (${v.reading})`, sub: v.meaning };
    const k = kanji.find((x) => x.literal === itemId);
    if (k) return { main: `Kanji ${k.literal}`, sub: k.meaning };
    const vb = verbs.find((x) => x.id === itemId);
    if (vb) return { main: `${vb.dictionaryForm} (${vb.reading})`, sub: vb.meaning };
    const g = ALL_GRAMMAR_TEMPLATES.find((x) => x.id === itemId);
    if (g) return { main: g.pattern, sub: g.title };
    const m = minedItems.find((x) => x.id === itemId);
    if (m) return { main: `★ ${m.expression} (${m.reading})`, sub: `${m.meaning} [Eco Pessoal]` };
    return { main: itemId, sub: 'Item SRS' };
  };

  const dayLabels = ['Hoje', '+1d', '+2d', '+3d', '+4d', '+5d', '+6d'];
  const unlockedAchCount = Object.values(achievements).filter((a) => a.unlockedAt !== null).length;

  return (
    <div className="space-y-5">
      {/* Top KPI Dashboard (SPEC §6.5) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-panel border border-border-primary bg-bg-surface p-3.5 shadow-panel">
          <div className="text-[10px] uppercase text-ink-muted">REVISÕES DEVIDAS</div>
          <div className="mt-1 text-2xl font-bold text-ink-warn">{dueItems.length}</div>
          <div className="text-[10px] text-ink-secondary">Fila SRS pronta</div>
        </div>
        <div className="rounded-panel border border-border-primary bg-bg-surface p-3.5 shadow-panel">
          <div className="text-[10px] uppercase text-ink-muted">ITENS DOMINADOS</div>
          <div className="mt-1 text-2xl font-bold text-ink-accent">{masteredItems.length}</div>
          <div className="text-[10px] text-ink-secondary">de {seenItems.length} vistos</div>
        </div>
        <div className="rounded-panel border border-border-primary bg-bg-surface p-3.5 shadow-panel">
          <div className="text-[10px] uppercase text-ink-muted">PRECISÃO GLOBAL</div>
          <div className="mt-1 text-2xl font-bold text-ink-accent">{globalAccuracy}%</div>
          <div className="text-[10px] text-ink-secondary">{totalCorrect} acertos</div>
        </div>
        <div className="rounded-panel border border-border-primary bg-bg-surface p-3.5 shadow-panel">
          <div className="text-[10px] uppercase text-ink-muted">MEMÓRIAS INSTÁVEIS</div>
          <div className="mt-1 text-2xl font-bold text-ink-danger">{leeches.length}</div>
          <div className="text-[10px] text-ink-secondary">Leeches ativos</div>
        </div>
        <div className="rounded-panel border border-border-primary bg-bg-surface p-3.5 shadow-panel">
          <div className="text-[10px] uppercase text-ink-muted">RITUAL DIÁRIO</div>
          <div className="mt-1 text-2xl font-bold text-ink-info">
            {profile.dailyDoneCount}/{profile.dailyGoal}
          </div>
          <div className="text-[10px] text-ink-secondary">Streak: {profile.streakDays} dia(s)</div>
        </div>
        <div className="rounded-panel border border-border-primary bg-bg-surface p-3.5 shadow-panel">
          <div className="text-[10px] uppercase text-ink-muted">CONQUISTAS</div>
          <div className="mt-1 text-2xl font-bold text-ink-warn">
            {unlockedAchCount}/{ACHIEVEMENTS.length}
          </div>
          <div className="text-[10px] text-ink-secondary">Desbloqueadas</div>
        </div>
      </div>

      {/* Main 2-Column Dojo Operations */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: SRS Review + Free Practice + Briefing + Quick Placement */}
        <div className="space-y-4 lg:col-span-7">
          {/* Revisão Espaçada (SRS) */}
          <section className="rounded-panel border border-ink-accent/70 bg-bg-surface p-4 shadow-panel">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-ink-accent">
                  <Brain className="h-4 w-4" />
                  <span>REVISÃO ESPAÇADA AUTOMÁTICA (SRS · SEM DANO)</span>
                </div>
                <p className="mt-1 text-xs text-ink-secondary">
                  Sem botões manuais estilo Anki: cada acerto ou erro ajusta automaticamente sua caixa de Maestria (0 a 9).
                </p>
              </div>
              <button
                type="button"
                disabled={dueItems.length === 0}
                onClick={() =>
                  startDojoSession({
                    kind: 'srs-review',
                    count: Math.min(20, Math.max(5, dueItems.length)),
                    regionId: 'all',
                    mode: 'mixed',
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-control border border-ink-accent bg-ink-accent/20 px-4 py-2 text-xs font-bold text-ink-accent hover:bg-ink-accent/30 disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5" />
                INICIAR REVISÃO ({dueItems.length})
              </button>
            </div>
          </section>

          {/* Treino Livre (10 / 20 desafios sem perda de HP) */}
          <section className="rounded-panel border border-border-primary bg-bg-surface p-4 shadow-panel space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-ink-primary">
              <Dumbbell className="h-4 w-4 text-ink-accent" />
              <span>TREINO LIVRE (10 OU 20 DESAFIOS · ZERO PERDA DE HP)</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
              <div>
                <label className="mb-1 block text-[10px] uppercase text-ink-muted">Quantidade</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {([10, 20] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setFreeCount(cnt)}
                      className={`rounded border py-1.5 font-bold ${
                        freeCount === cnt
                          ? 'border-ink-accent bg-ink-accent/15 text-ink-accent'
                          : 'border-border-primary bg-bg-app text-ink-secondary'
                      }`}
                    >
                      {cnt} questões
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] uppercase text-ink-muted">
                  Região Desbloqueada
                </label>
                <select
                  value={freeRegion}
                  onChange={(e) => setFreeRegion(e.target.value)}
                  className="w-full rounded border border-border-primary bg-bg-app px-2.5 py-1.5 text-ink-primary"
                >
                  <option value="all">Todas desbloqueadas ({unlockedRegionIds.length})</option>
                  {unlockedRegionIds.map((rid) => {
                    const reg = CAMPAIGN_REGIONS.find((r) => r.id === rid);
                    return (
                      <option key={rid} value={rid}>
                        {String(reg?.number ?? 1).padStart(2, '0')} · {reg?.name ?? rid}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10px] uppercase text-ink-muted">Modo</label>
                <select
                  value={freeMode}
                  onChange={(e) => setFreeMode(e.target.value as QuizMode | 'mixed')}
                  className="w-full rounded border border-border-primary bg-bg-app px-2.5 py-1.5 text-ink-primary"
                >
                  {FREE_MODE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-ink-muted">
                Respeita i+1 estrito: somente itens já vistos em Briefing ou Nivelamento.
              </span>
              <button
                type="button"
                onClick={() =>
                  startDojoSession({
                    kind: 'free-practice',
                    count: freeCount,
                    regionId: freeRegion,
                    mode: freeMode,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-control border border-ink-accent bg-ink-accent/15 px-4 py-2 text-xs font-bold text-ink-accent hover:bg-ink-accent/25"
              >
                <Flame className="h-3.5 w-3.5" />
                INICIAR TREINO ({freeCount})
              </button>
            </div>
          </section>

          {/* Briefing & Nivelamento Rápido (SPEC §2.1 & §6.5) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col justify-between rounded-panel border border-border-primary bg-bg-surface p-4 shadow-panel text-xs">
              <div>
                <div className="flex items-center gap-1.5 font-bold text-ink-warn">
                  <Radio className="h-4 w-4" />
                  <span>BRIEFING DE NOVOS CONTEÚDOS</span>
                </div>
                <p className="mt-1 text-ink-secondary">
                  Assimilação guiada pela Yui de novos vocábulos, kanjis, verbos e gramática antes de entrarem em rotação.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openBriefingForRegion(profile.currentRegionId)}
                className="mt-3 rounded-control border border-ink-warn bg-ink-warn/15 px-3 py-2 font-bold text-ink-warn hover:bg-ink-warn/25"
              >
                Abrir Briefing ({currentUnseen} inéditos na região atual)
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-panel border border-border-primary bg-bg-surface p-4 shadow-panel text-xs">
              <div>
                <div className="flex items-center gap-1.5 font-bold text-ink-info">
                  <GraduationCap className="h-4 w-4" />
                  <span>NIVELAMENTO RÁPIDO (N5)</span>
                </div>
                <p className="mt-1 text-ink-secondary">
                  Já sabe japonês básico? Marque blocos fundamentais de N5 como "Já domino" para avançar mais rápido.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlacementOpen(true)}
                className="mt-3 rounded-control border border-ink-info bg-ink-info/15 px-3 py-2 font-bold text-ink-info hover:bg-ink-info/25"
              >
                {profile.placementCompleted ? 'Ajustar Nivelamento N5' : 'Iniciar Nivelamento Rápido'}
              </button>
            </div>
          </div>
        </div>

        {/* Right: 7-Day Forecast & Leeches (Memórias Instáveis) */}
        <div className="space-y-4 lg:col-span-5">
          {/* 7-Day SRS Forecast */}
          <section className="rounded-panel border border-border-primary bg-bg-surface p-4 shadow-panel">
            <div className="mb-3 flex items-center gap-2 text-xs font-bold text-ink-accent">
              <BarChart3 className="h-4 w-4" />
              <span>PREVISÃO DE REVISÕES (PRÓXIMOS 7 DIAS)</span>
            </div>
            <div className="grid h-32 grid-cols-7 items-end gap-2 rounded border border-border-subtle bg-bg-app p-3">
              {forecast.map((val, idx) => {
                const heightPct = Math.max(8, Math.round((val / maxForecast) * 100));
                return (
                  <div key={dayLabels[idx]} className="flex h-full flex-col items-center justify-end gap-1">
                    <span className="text-[10px] font-bold text-ink-primary">{val}</span>
                    <div
                      className={`w-full rounded-t-sm transition-all ${
                        idx === 0 ? 'bg-ink-warn' : 'bg-ink-accent/80'
                      }`}
                      style={{ height: `${val === 0 ? 4 : heightPct}%` }}
                    />
                    <span className="text-[9px] text-ink-muted">{dayLabels[idx]}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Leeches / Memórias Instáveis */}
          <section className="rounded-panel border border-border-primary bg-bg-surface p-4 shadow-panel">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-ink-danger">
                <AlertTriangle className="h-4 w-4" />
                <span>MEMÓRIAS INSTÁVEIS (LEECHES · {leeches.length})</span>
              </div>
              {leeches.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    startDojoSession({
                      kind: 'leech-drill',
                      count: Math.min(10, Math.max(5, leeches.length)),
                      regionId: 'all',
                      mode: 'mixed',
                    })
                  }
                  className="rounded border border-ink-danger bg-ink-danger/15 px-2.5 py-1 text-[10px] font-bold text-ink-danger"
                >
                  Treinar Leeches
                </button>
              )}
            </div>

            {leeches.length === 0 ? (
              <p className="rounded border border-border-subtle bg-bg-app p-3 text-xs text-ink-secondary">
                Nenhuma Memória Instável detectada! Itens com erros repetidos aparecerão aqui automaticamente para reforço dirigido.
              </p>
            ) : (
              <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1 text-xs">
                {leeches.slice(0, 12).map((l) => {
                  const info = resolveItemLabel(l.itemId);
                  const errRate = Math.round(
                    (l.wrongCount / Math.max(1, l.correctCount + l.wrongCount)) * 100,
                  );
                  return (
                    <div
                      key={l.id}
                      className="flex items-center justify-between rounded border border-ink-danger/40 bg-bg-app px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="jp-text truncate font-bold text-ink-primary">{info.main}</div>
                        <div className="truncate text-[10px] text-ink-secondary">{info.sub}</div>
                      </div>
                      <span className="shrink-0 text-[10px] font-bold text-ink-danger">
                        {l.lapses} lapsos ({errRate}% erro)
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Conquistas (SPEC §6.5) */}
      <section className="rounded-panel border border-border-primary bg-bg-surface p-4 shadow-panel">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-ink-warn">
            <Award className="h-4 w-4" />
            <span>CONQUISTAS DA REDE ({unlockedAchCount}/{ACHIEVEMENTS.length})</span>
          </div>
          <Sparkles className="h-4 w-4 text-ink-warn" />
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {ACHIEVEMENTS.map((def) => {
            const rec = achievements[def.id];
            const progress = Math.min(def.target, rec?.progress ?? 0);
            const unlocked = Boolean(rec?.unlockedAt);
            const pct = Math.round((progress / def.target) * 100);
            return (
              <div
                key={def.id}
                className={`rounded-card border p-3 text-xs ${
                  unlocked
                    ? 'border-ink-warn bg-bg-elevated'
                    : 'border-border-subtle bg-bg-app/75 opacity-80'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-ink-primary">{def.title}</span>
                  {unlocked ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-ink-warn" />
                  ) : (
                    <span className="jp-text text-[10px] text-ink-muted">{def.jpBadge}</span>
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-ink-secondary">{def.description}</p>
                <div className="mt-2">
                  <div className="mb-0.5 flex justify-between text-[10px] text-ink-muted">
                    <span>{unlocked ? 'CONQUISTADA' : 'PROGRESSO'}</span>
                    <span>
                      {progress}/{def.target}
                    </span>
                  </div>
                  <div className="kd-progress-track h-1.5 w-full overflow-hidden rounded-sm bg-bg-surface">
                    <div
                      className={`kd-progress-fill h-full ${unlocked ? 'bg-ink-warn' : 'bg-ink-accent/70'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <PlacementModal open={placementOpen} onClose={() => setPlacementOpen(false)} />
    </div>
  );
}
