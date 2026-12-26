import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eraser,
  Eye,
  EyeOff,
  Hash,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Undo2,
  Volume2,
  X,
} from 'lucide-react';
import { sfxEngine } from '@/core/sfx';
import { srsMasteryEngine } from '@/core/srsMastery';
import { ttsEngine } from '@/core/tts';
import { CAMPAIGN_REGIONS } from '@/data/regions';
import { useGameStore } from '@/store/useGameStore';
import type { KanjiEntry, VocabEntry } from '@/types/content';
import type { SrsItemRecord } from '@/types/save';

export type MasteryFilter = 'all' | 'unseen' | 'learning' | 'mastered' | 'leech';

interface KanjiStudioProps {
  initialLiteral?: string | null;
  onOpenWordPopup: (payload: {
    surface: string;
    reading?: string;
    baseForm?: string;
    sourceTitle?: string;
  }) => void;
}

/** Extracts the starting (x, y) coordinates from an SVG path `M x,y ...` in KanjiVG 109x109 space. */
function getPathStartPoint(d: string): { x: number; y: number } {
  const m = d.match(/[Mm]\s*(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)/);
  if (!m) return { x: 10, y: 15 };
  return { x: Number(m[1]), y: Number(m[2]) };
}

function matchesMastery(rec: SrsItemRecord | undefined, filter: MasteryFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'unseen') return !rec || !rec.seen;
  if (!rec || !rec.seen) return false;
  if (filter === 'mastered') return srsMasteryEngine.isMastered(rec);
  if (filter === 'leech') return srsMasteryEngine.isLeech(rec);
  return !srsMasteryEngine.isMastered(rec);
}

const PAGE_SIZE = 48;

export function KanjiStudio({ initialLiteral, onOpenWordPopup }: KanjiStudioProps) {
  const { kanji, vocab, srsMap, settings } = useGameStore();

  const [query, setQuery] = useState('');
  const [actFilter, setActFilter] = useState<0 | 1 | 2 | 3>(0);
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [masteryFilter, setMasteryFilter] = useState<MasteryFilter>('all');
  const [radicalFilter, setRadicalFilter] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const [selectedLiteral, setSelectedLiteral] = useState<string>(
    initialLiteral || kanji[0]?.literal || '日',
  );

  // KanjiVG stroke-by-stroke animation state
  const [visibleStrokes, setVisibleStrokes] = useState<number>(999);
  const [animatingStrokeIdx, setAnimatingStrokeIdx] = useState<number | null>(null);
  const [strokeProgress, setStrokeProgress] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<0.6 | 1.0 | 1.5>(1.0);
  const [showNumbers, setShowNumbers] = useState<boolean>(true);

  // Optional drawing practice canvas state
  const [canvasMode, setCanvasMode] = useState<boolean>(false);
  const [showCanvasGuide, setShowCanvasGuide] = useState<boolean>(true);
  const [drawnStrokes, setDrawnStrokes] = useState<Array<Array<{ x: number; y: number }>>>([]);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (initialLiteral) {
      setSelectedLiteral(initialLiteral);
    }
  }, [initialLiteral]);

  const vocabById = useMemo(() => new Map(vocab.map((v) => [v.id, v])), [vocab]);
  const regionById = useMemo(() => new Map(CAMPAIGN_REGIONS.map((r) => [r.id, r])), []);

  const filteredRegions = useMemo(
    () => (actFilter === 0 ? CAMPAIGN_REGIONS : CAMPAIGN_REGIONS.filter((r) => r.act === actFilter)),
    [actFilter],
  );

  const filteredKanjis = useMemo(() => {
    const q = query.trim().toLowerCase();
    return kanji.filter((k) => {
      if (actFilter !== 0) {
        const expectedJlpt = actFilter === 1 ? 5 : actFilter === 2 ? 4 : 3;
        if (k.jlpt !== expectedJlpt) return false;
      }
      if (regionFilter !== 'all' && k.regionId !== regionFilter) return false;
      if (radicalFilter && !k.radicals.includes(radicalFilter)) return false;
      if (!matchesMastery(srsMap[k.literal], masteryFilter)) return false;

      if (!q) return true;
      return (
        k.literal === q ||
        k.literal.includes(q) ||
        k.meaning.toLowerCase().includes(q) ||
        k.meaningEn.toLowerCase().includes(q) ||
        k.onReadings.some((r) => r.toLowerCase().includes(q)) ||
        k.kunReadings.some((r) => r.toLowerCase().includes(q)) ||
        k.radicals.some((r) => r.includes(q))
      );
    });
  }, [kanji, query, actFilter, regionFilter, radicalFilter, masteryFilter, srsMap]);

  useEffect(() => {
    setPage(0);
  }, [query, actFilter, regionFilter, radicalFilter, masteryFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredKanjis.length / PAGE_SIZE));
  const pagedKanjis = useMemo(
    () => filteredKanjis.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    [filteredKanjis, page],
  );

  const selectedKanji: KanjiEntry | undefined = useMemo(
    () =>
      kanji.find((k) => k.literal === selectedLiteral) ??
      filteredKanjis[0] ??
      kanji[0],
    [kanji, selectedLiteral, filteredKanjis],
  );

  // Reset animation & canvas when switching kanji
  useEffect(() => {
    if (!selectedKanji) return;
    setIsPlaying(false);
    setAnimatingStrokeIdx(null);
    setStrokeProgress(1);
    setVisibleStrokes(selectedKanji.svgPaths.length);
    setDrawnStrokes([]);
  }, [selectedKanji?.literal]);

  // Smooth rAF stroke-by-stroke animation engine
  useEffect(() => {
    if (!isPlaying || !selectedKanji) return;
    const total = selectedKanji.svgPaths.length;
    if (total === 0) {
      setIsPlaying(false);
      return;
    }

    let currentIdx = animatingStrokeIdx ?? 0;
    if (currentIdx >= total) currentIdx = 0;

    let rafId = 0;
    let strokeStart = performance.now();
    const durationPerStrokeMs = Math.round(620 / speed);
    const pauseBetweenMs = Math.round(130 / speed);

    const tick = (now: number) => {
      const elapsed = now - strokeStart;
      if (elapsed <= durationPerStrokeMs) {
        const p = Math.min(1, elapsed / durationPerStrokeMs);
        setAnimatingStrokeIdx(currentIdx);
        setVisibleStrokes(currentIdx);
        setStrokeProgress(p);
        rafId = requestAnimationFrame(tick);
      } else if (elapsed <= durationPerStrokeMs + pauseBetweenMs) {
        setVisibleStrokes(currentIdx + 1);
        setStrokeProgress(1);
        rafId = requestAnimationFrame(tick);
      } else {
        currentIdx += 1;
        if (currentIdx >= total) {
          setVisibleStrokes(total);
          setAnimatingStrokeIdx(null);
          setStrokeProgress(1);
          setIsPlaying(false);
          return;
        }
        strokeStart = now;
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, speed, selectedKanji]);

  // Redraw optional practice canvas whenever strokes change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const accent =
      getComputedStyle(document.documentElement).getPropertyValue('--text-accent').trim() || '#b2ff82';

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = accent;

    for (const stroke of drawnStrokes) {
      if (stroke.length === 0) continue;
      ctx.beginPath();
      ctx.moveTo(stroke[0]!.x, stroke[0]!.y);
      for (let i = 1; i < stroke.length; i++) {
        ctx.lineTo(stroke[i]!.x, stroke[i]!.y);
      }
      ctx.stroke();
    }
  }, [drawnStrokes, canvasMode]);

  const handlePlayToggle = () => {
    if (!selectedKanji) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    const total = selectedKanji.svgPaths.length;
    if (visibleStrokes >= total) {
      setVisibleStrokes(0);
      setAnimatingStrokeIdx(0);
      setStrokeProgress(0);
    } else {
      setAnimatingStrokeIdx(visibleStrokes);
      setStrokeProgress(0);
    }
    setIsPlaying(true);
    sfxEngine.play('ui_confirm');
  };

  const handleStep = (delta: -1 | 1) => {
    if (!selectedKanji) return;
    setIsPlaying(false);
    setAnimatingStrokeIdx(null);
    setStrokeProgress(1);
    setVisibleStrokes((cur) => Math.max(0, Math.min(selectedKanji.svgPaths.length, cur + delta)));
    sfxEngine.play('ui_move');
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = e.currentTarget.width / rect.width;
    const scaleY = e.currentTarget.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    setIsDrawing(true);
    setDrawnStrokes((prev) => [...prev, [pt]]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const pt = getCanvasPoint(e);
    setDrawnStrokes((prev) => {
      if (prev.length === 0) return [[pt]];
      const copy = [...prev];
      copy[copy.length - 1] = [...copy[copy.length - 1]!, pt];
      return copy;
    });
  };

  const handlePointerUp = () => {
    if (isDrawing) {
      setIsDrawing(false);
      sfxEngine.play('ui_move');
    }
  };

  const exampleVocabs: VocabEntry[] = useMemo(() => {
    if (!selectedKanji) return [];
    const out: VocabEntry[] = [];
    const seen = new Set<string>();
    for (const id of selectedKanji.exampleVocabIds) {
      const v = vocabById.get(id);
      if (v && !seen.has(v.id)) {
        seen.add(v.id);
        out.push(v);
      }
    }
    if (out.length < 6) {
      for (const v of vocab) {
        if (!seen.has(v.id) && v.expression.includes(selectedKanji.literal)) {
          seen.add(v.id);
          out.push(v);
          if (out.length >= 6) break;
        }
      }
    }
    return out.slice(0, 6);
  }, [selectedKanji, vocabById, vocab]);

  const selectedSrs = selectedKanji ? srsMap[selectedKanji.literal] : undefined;
  const selectedRegion = selectedKanji ? regionById.get(selectedKanji.regionId) : undefined;
  const strokeCountMatch =
    selectedKanji && drawnStrokes.length > 0
      ? drawnStrokes.length === selectedKanji.strokeCount
        ? 'exact'
        : drawnStrokes.length < selectedKanji.strokeCount
          ? 'few'
          : 'many'
      : null;

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="rounded-panel border border-border-primary bg-bg-surface p-3 shadow-panel">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar kanji, leitura, significado ou radical..."
            className="rounded-control border border-border-primary bg-bg-app px-3 py-1.5 text-xs text-ink-primary placeholder:text-ink-muted focus:border-ink-accent focus:outline-none"
          />

          <select
            value={actFilter}
            onChange={(e) => {
              const nextAct = Number(e.target.value) as 0 | 1 | 2 | 3;
              setActFilter(nextAct);
              setRegionFilter('all');
            }}
            className="rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-xs text-ink-primary"
          >
            <option value={0}>Todos os Atos (720 Kanjis)</option>
            <option value={1}>Ato I · JLPT N5 (85)</option>
            <option value={2}>Ato II · JLPT N4 (186)</option>
            <option value={3}>Ato III · JLPT N3 (449)</option>
          </select>

          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-xs text-ink-primary"
          >
            <option value="all">Todas as Regiões</option>
            {filteredRegions.map((r) => (
              <option key={r.id} value={r.id}>
                {String(r.number).padStart(2, '0')} · {r.name}
              </option>
            ))}
          </select>

          <select
            value={masteryFilter}
            onChange={(e) => setMasteryFilter(e.target.value as MasteryFilter)}
            className="rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-xs text-ink-primary"
          >
            <option value="all">Maestria: Todos</option>
            <option value="unseen">Não vistos</option>
            <option value="learning">Em treino (Caixas 0–5)</option>
            <option value="mastered">Dominados (Caixa 6+)</option>
            <option value="leech">Instáveis (Leeches)</option>
          </select>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Exibindo <strong className="text-ink-accent">{filteredKanjis.length}</strong> de{' '}
              {kanji.length} kanjis com SVG KanjiVG real
            </span>
            {radicalFilter && (
              <button
                type="button"
                onClick={() => setRadicalFilter(null)}
                className="inline-flex items-center gap-1 rounded border border-ink-warn bg-ink-warn/15 px-2 py-0.5 text-[11px] font-bold text-ink-warn"
              >
                <span>Radical: {radicalFilter}</span>
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="rounded border border-border-primary bg-bg-app p-1 text-ink-secondary disabled:opacity-40"
                aria-label="Página anterior"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span>
                Pág. {page + 1}/{totalPages}
              </span>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="rounded border border-border-primary bg-bg-app p-1 text-ink-secondary disabled:opacity-40"
                aria-label="Próxima página"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Split: Kanji Studio Detail + Selector Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: KanjiVG Studio & Canvas (5 cols) */}
        {selectedKanji && (
          <section className="space-y-3 rounded-panel border border-border-strong bg-bg-surface p-4 shadow-panel lg:col-span-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded border border-ink-accent bg-ink-accent/15 px-1.5 py-0.5 text-[10px] font-bold text-ink-accent">
                    N{selectedKanji.jlpt}
                  </span>
                  <span className="text-[11px] text-ink-muted">
                    {selectedKanji.strokeCount} traços ·{' '}
                    {selectedRegion
                      ? `Região ${String(selectedRegion.number).padStart(2, '0')} (${selectedRegion.name})`
                      : selectedKanji.regionId}
                  </span>
                </div>
                <h3 className="mt-1 text-base font-bold text-ink-primary">
                  <span className="jp-text mr-2 text-2xl text-ink-accent">
                    {selectedKanji.literal}
                  </span>
                  {selectedKanji.meaning}
                </h3>
                <div className="text-[11px] text-ink-muted">EN: {selectedKanji.meaningEn}</div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const speakSample =
                    selectedKanji.kunReadings[0]?.replace(/[.\-]/g, '') ||
                    selectedKanji.onReadings[0] ||
                    selectedKanji.literal;
                  ttsEngine.speak(speakSample, settings?.ttsRate ?? 0.85);
                }}
                className="inline-flex items-center gap-1 rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-[11px] font-semibold text-ink-accent hover:border-ink-accent"
                title="Ouvir leitura principal"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Áudio</span>
              </button>
            </div>

            {/* Mode Switch: KanjiVG Animation vs Optional Drawing Canvas */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCanvasMode(false)}
                className={`flex-1 rounded-control border px-2.5 py-1.5 text-xs font-semibold ${
                  !canvasMode
                    ? 'border-ink-accent bg-ink-accent/15 text-ink-accent'
                    : 'border-border-primary bg-bg-app text-ink-secondary'
                }`}
              >
                Animação KanjiVG
              </button>
              <button
                type="button"
                onClick={() => {
                  setCanvasMode(true);
                  setIsPlaying(false);
                }}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-control border px-2.5 py-1.5 text-xs font-semibold ${
                  canvasMode
                    ? 'border-ink-accent bg-ink-accent/15 text-ink-accent'
                    : 'border-border-primary bg-bg-app text-ink-secondary'
                }`}
              >
                <PenTool className="h-3.5 w-3.5" />
                <span>Prática em Canvas</span>
              </button>
            </div>

            {/* Interactive 109x109 Stage */}
            <div className="relative mx-auto aspect-square w-full max-w-[260px] overflow-hidden rounded-panel border border-border-strong bg-bg-app">
              {/* Calligraphy Crosshair Grid */}
              <svg
                viewBox="0 0 109 109"
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-label={`Ordem de traços KanjiVG de ${selectedKanji.literal}`}
              >
                <line
                  x1="54.5"
                  y1="0"
                  x2="54.5"
                  y2="109"
                  stroke="currentColor"
                  strokeDasharray="2 3"
                  strokeWidth="0.6"
                  className="text-border-primary opacity-70"
                />
                <line
                  x1="0"
                  y1="54.5"
                  x2="109"
                  y2="54.5"
                  stroke="currentColor"
                  strokeDasharray="2 3"
                  strokeWidth="0.6"
                  className="text-border-primary opacity-70"
                />

                {/* Faint Ghost Guide of All KanjiVG Strokes */}
                {(!canvasMode || showCanvasGuide) &&
                  selectedKanji.svgPaths.map((d, idx) => (
                    <path
                      key={`ghost-${idx}`}
                      d={d}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="text-ink-muted opacity-20"
                    />
                  ))}

                {/* Animated & Completed Strokes (when not in canvas mode) */}
                {!canvasMode &&
                  selectedKanji.svgPaths.map((d, idx) => {
                    const isActive = animatingStrokeIdx === idx;
                    const isDone = idx < visibleStrokes;
                    if (!isDone && !isActive) return null;
                    return (
                      <path
                        key={`stroke-${idx}`}
                        d={d}
                        pathLength={1}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={isActive ? 4.4 : 3.8}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeDasharray={isActive ? '1' : undefined}
                        strokeDashoffset={isActive ? String(1 - strokeProgress) : undefined}
                        className={isActive ? 'text-ink-warn' : 'text-ink-accent'}
                      />
                    );
                  })}

                {/* Stroke Order Numbers */}
                {showNumbers &&
                  (!canvasMode || showCanvasGuide) &&
                  selectedKanji.svgPaths.map((d, idx) => {
                    const pt = getPathStartPoint(d);
                    const highlight = !canvasMode && animatingStrokeIdx === idx;
                    return (
                      <text
                        key={`num-${idx}`}
                        x={Math.max(4, Math.min(100, pt.x - 2))}
                        y={Math.max(8, Math.min(104, pt.y - 1))}
                        fontSize="6.5"
                        fontWeight="bold"
                        fill="currentColor"
                        className={
                          highlight
                            ? 'text-ink-warn'
                            : canvasMode
                              ? 'text-ink-muted opacity-55'
                              : 'text-ink-secondary opacity-85'
                        }
                      >
                        {idx + 1}
                      </text>
                    );
                  })}
              </svg>

              {/* Optional HTML5 Drawing Canvas Overlay */}
              {canvasMode && (
                <canvas
                  ref={canvasRef}
                  width={260}
                  height={260}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{ touchAction: 'none' }}
                  className="relative z-10 h-full w-full cursor-crosshair"
                />
              )}
            </div>

            {/* Controls for Animation OR Canvas */}
            {!canvasMode ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleStep(-1)}
                    className="rounded-control border border-border-primary bg-bg-app p-1.5 text-ink-secondary hover:border-ink-accent hover:text-ink-accent"
                    title="Traço anterior"
                  >
                    <SkipBack className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handlePlayToggle}
                    className="inline-flex items-center gap-1.5 rounded-control border border-ink-accent bg-ink-accent/15 px-3 py-1.5 text-xs font-bold text-ink-accent"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{isPlaying ? 'Pausar' : 'Animar Traços'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStep(1)}
                    className="rounded-control border border-border-primary bg-bg-app p-1.5 text-ink-secondary hover:border-ink-accent hover:text-ink-accent"
                    title="Próximo traço"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setAnimatingStrokeIdx(null);
                      setVisibleStrokes(selectedKanji.svgPaths.length);
                    }}
                    className="rounded-control border border-border-primary bg-bg-app p-1.5 text-ink-secondary hover:border-ink-accent"
                    title="Mostrar kanji completo"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-ink-muted">
                  <span>
                    Traço:{' '}
                    <strong className="text-ink-accent">
                      {Math.min(visibleStrokes, selectedKanji.svgPaths.length)}/
                      {selectedKanji.svgPaths.length}
                    </strong>
                  </span>
                  <div className="flex items-center gap-1">
                    {([0.6, 1.0, 1.5] as const).map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => setSpeed(sp)}
                        className={`rounded border px-1.5 py-0.5 text-[10px] ${
                          speed === sp
                            ? 'border-ink-accent bg-ink-accent/15 text-ink-accent'
                            : 'border-border-primary bg-bg-app text-ink-muted'
                        }`}
                      >
                        {sp}x
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setShowNumbers((v) => !v)}
                      className={`ml-1 inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px] ${
                        showNumbers
                          ? 'border-ink-accent text-ink-accent'
                          : 'border-border-primary text-ink-muted'
                      }`}
                      title="Alternar números de traço"
                    >
                      <Hash className="h-3 w-3" />
                      <span>Nº</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowCanvasGuide((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-[11px] text-ink-secondary hover:border-ink-accent"
                  >
                    {showCanvasGuide ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{showCanvasGuide ? 'Ocultar Guia' : 'Mostrar Guia'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={drawnStrokes.length === 0}
                    onClick={() => setDrawnStrokes((prev) => prev.slice(0, -1))}
                    className="inline-flex items-center gap-1 rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-[11px] text-ink-secondary disabled:opacity-40"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    <span>Desfazer</span>
                  </button>
                  <button
                    type="button"
                    disabled={drawnStrokes.length === 0}
                    onClick={() => setDrawnStrokes([])}
                    className="inline-flex items-center gap-1 rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-[11px] text-ink-danger disabled:opacity-40"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    <span>Limpar</span>
                  </button>
                </div>

                <div className="rounded border border-border-subtle bg-bg-app px-2.5 py-1.5 text-center text-[11px]">
                  Traços desenhados:{' '}
                  <strong className="text-ink-accent">{drawnStrokes.length}</strong> /{' '}
                  {selectedKanji.strokeCount}
                  {strokeCountMatch === 'exact' && (
                    <span className="ml-2 font-bold text-ink-accent">✓ Contagem exata!</span>
                  )}
                  {strokeCountMatch === 'few' && (
                    <span className="ml-2 text-ink-muted">(continue traçando)</span>
                  )}
                  {strokeCountMatch === 'many' && (
                    <span className="ml-2 text-ink-warn">(acima do esperado)</span>
                  )}
                </div>
              </div>
            )}

            {/* Radicals (KRADFILE — clickable filter!) */}
            <div className="rounded border border-border-subtle bg-bg-app p-2.5 text-xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Radicais (clique para filtrar semelhantes)
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {selectedKanji.radicals.length > 0 ? (
                  selectedKanji.radicals.map((rad) => (
                    <button
                      key={rad}
                      type="button"
                      onClick={() => setRadicalFilter((cur) => (cur === rad ? null : rad))}
                      className={`jp-text rounded border px-2 py-0.5 text-sm font-bold transition ${
                        radicalFilter === rad
                          ? 'border-ink-warn bg-ink-warn/20 text-ink-warn'
                          : 'border-border-primary bg-bg-surface text-ink-accent hover:border-ink-accent'
                      }`}
                    >
                      {rad}
                    </button>
                  ))
                ) : (
                  <span className="text-ink-muted">—</span>
                )}
              </div>
            </div>

            {/* Readings & Automatic SRS Mastery */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded border border-border-subtle bg-bg-app p-2.5">
                <div className="text-[10px] font-bold text-ink-muted">ON (音読み)</div>
                <div className="jp-text mt-1 text-ink-primary">
                  {selectedKanji.onReadings.length > 0
                    ? selectedKanji.onReadings.join(' · ')
                    : '—'}
                </div>
              </div>
              <div className="rounded border border-border-subtle bg-bg-app p-2.5">
                <div className="text-[10px] font-bold text-ink-muted">KUN (訓読み)</div>
                <div className="jp-text mt-1 text-ink-primary">
                  {selectedKanji.kunReadings.length > 0
                    ? selectedKanji.kunReadings.slice(0, 5).join(' · ')
                    : '—'}
                </div>
              </div>
            </div>

            {/* SRS Bar */}
            <div className="rounded border border-border-subtle bg-bg-app p-2.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Maestria SRS Automática</span>
                <span className="font-bold text-ink-accent">
                  {selectedSrs?.seen
                    ? `Caixa ${selectedSrs.box}/9 · ${selectedSrs.masteryPct}%`
                    : 'Não visto em combate'}
                </span>
              </div>
              <div className="kd-progress-track mt-1.5 h-1.5 w-full overflow-hidden rounded bg-bg-surface">
                <div
                  className="kd-progress-fill h-full bg-ink-accent transition-all"
                  style={{ width: `${selectedSrs?.masteryPct ?? 0}%` }}
                />
              </div>
            </div>

            {/* Example Words (clickable -> Offline Popup Dictionary + 1-Click Mine) */}
            {exampleVocabs.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Palavras de Exemplo (clique para dicionário / minerar)
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {exampleVocabs.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() =>
                        onOpenWordPopup({
                          surface: v.expression,
                          reading: v.reading,
                          baseForm: v.expression,
                          sourceTitle: `Estúdio KanjiVG (${selectedKanji.literal})`,
                        })
                      }
                      className="rounded border border-border-primary bg-bg-app px-2.5 py-1.5 text-left text-xs transition hover:border-ink-accent"
                    >
                      <div className="jp-text font-bold text-ink-accent">
                        {v.expression}{' '}
                        <span className="text-[11px] font-normal text-ink-muted">
                          ({v.reading})
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-ink-secondary">{v.meaning}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Right: 720-Kanji Selector Grid (7 cols) */}
        <section className="rounded-panel border border-border-primary bg-bg-surface p-3 shadow-panel lg:col-span-7">
          {pagedKanjis.length === 0 ? (
            <div className="py-12 text-center text-xs text-ink-muted">
              Nenhum kanji encontrado com os filtros atuais.
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
              {pagedKanjis.map((k) => {
                const active = selectedKanji?.literal === k.literal;
                const rec = srsMap[k.literal];
                const mastered = rec ? srsMasteryEngine.isMastered(rec) : false;
                return (
                  <button
                    key={k.literal}
                    type="button"
                    onClick={() => {
                      setSelectedLiteral(k.literal);
                      sfxEngine.play('ui_move');
                    }}
                    className={`flex flex-col items-center rounded-control border p-2 text-center transition ${
                      active
                        ? 'border-ink-accent bg-ink-accent/15 text-ink-accent'
                        : 'border-border-primary bg-bg-app text-ink-primary hover:border-border-strong'
                    }`}
                  >
                    <span className="jp-text text-2xl font-bold leading-none">{k.literal}</span>
                    <span className="mt-1 w-full truncate text-[9px] text-ink-secondary">
                      {k.meaning}
                    </span>
                    <div className="mt-1 flex w-full items-center justify-between text-[8px] text-ink-muted">
                      <span>N{k.jlpt}</span>
                      <span className={mastered ? 'font-bold text-ink-accent' : ''}>
                        {rec?.seen ? `${rec.masteryPct}%` : `${k.strokeCount}t`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
