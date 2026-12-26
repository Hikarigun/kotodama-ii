import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Eye, EyeOff, Pickaxe, Sparkles, Volume2 } from 'lucide-react';
import { PsButtonIcon } from '@/components/icons/DualSenseIcons';
import { shouldShowTokenFurigana } from '@/core/japaneseText';
import { sfxEngine } from '@/core/sfx';
import { ttsEngine } from '@/core/tts';
import { ALL_DIALOGUES } from '@/data/dialogues';
import { CAMPAIGN_REGIONS } from '@/data/regions';
import { useAppStore } from '@/store/useAppStore';
import { useGameStore } from '@/store/useGameStore';
import type { LogicalAction } from '@/types/input';
import type { FuriganaMode } from '@/types/theme';
import type { WordPopupTarget } from './WordPopupModal';

interface DialoguesReaderProps {
  onOpenWordPopup: (target: WordPopupTarget) => void;
  readerActionRef: React.MutableRefObject<((action: LogicalAction) => void) | null>;
}

interface FlatTokenRef {
  lineIdx: number;
  tokIdx: number;
  surface: string;
  reading?: string;
  baseForm?: string;
  sentence: string;
}

const FURIGANA_OPTIONS: Array<{ id: FuriganaMode; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'unmastered', label: 'Não dominados (SRS)' },
  { id: 'off', label: 'Desligado' },
];

export function DialoguesReader({ onOpenWordPopup, readerActionRef }: DialoguesReaderProps) {
  const { inputMode } = useAppStore();
  const { vocab, srsMap, minedItems, settings, patchSettings, mineWordToNetwork } = useGameStore();

  const [actFilter, setActFilter] = useState<0 | 1 | 2 | 3>(0);
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(ALL_DIALOGUES[0]?.id ?? 'dlg-a1-01');
  const [showTranslations, setShowTranslations] = useState<boolean>(true);
  const [focusedFlatIdx, setFocusedFlatIdx] = useState<number>(0);
  const tokenButtonRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  const furiganaMode: FuriganaMode = settings?.furiganaMode ?? 'unmastered';
  const vocabByExpr = useMemo(() => new Map(vocab.map((v) => [v.expression, v])), [vocab]);
  const regionById = useMemo(() => new Map(CAMPAIGN_REGIONS.map((r) => [r.id, r])), []);
  const minedExprSet = useMemo(() => new Set(minedItems.map((m) => m.expression)), [minedItems]);

  const filteredRegions = useMemo(
    () => (actFilter === 0 ? CAMPAIGN_REGIONS : CAMPAIGN_REGIONS.filter((r) => r.act === actFilter)),
    [actFilter],
  );

  const filteredDialogues = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_DIALOGUES.filter((d) => {
      if (actFilter !== 0 && d.act !== actFilter) return false;
      if (regionFilter !== 'all' && d.regionId !== regionFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.jpTitle.includes(q) ||
        d.grammarFocus.toLowerCase().includes(q) ||
        d.summaryPt.toLowerCase().includes(q) ||
        d.lines.some((l) => l.jp.includes(q) || l.pt.toLowerCase().includes(q))
      );
    });
  }, [actFilter, regionFilter, query]);

  const selectedDialogue = useMemo(
    () =>
      ALL_DIALOGUES.find((d) => d.id === selectedId) ??
      filteredDialogues[0] ??
      ALL_DIALOGUES[0],
    [selectedId, filteredDialogues],
  );

  // Flatten clickable tokens for seamless D-Pad navigation + ✕ Dictionary + Create/Touchpad Mine
  const flatTokens: FlatTokenRef[] = useMemo(() => {
    if (!selectedDialogue) return [];
    const list: FlatTokenRef[] = [];
    selectedDialogue.lines.forEach((line, lineIdx) => {
      line.tokens.forEach((tok, tokIdx) => {
        const clean = tok.surface.replace(/[。、！？「」『』（）()\s]/g, '');
        if (!clean) return;
        list.push({
          lineIdx,
          tokIdx,
          surface: tok.surface,
          reading: tok.reading,
          baseForm: tok.baseForm,
          sentence: line.jp,
        });
      });
    });
    return list;
  }, [selectedDialogue]);

  const flatIndexByCoords = useMemo(() => {
    const map = new Map<string, number>();
    flatTokens.forEach((ft, idx) => map.set(`${ft.lineIdx}:${ft.tokIdx}`, idx));
    return map;
  }, [flatTokens]);

  useEffect(() => {
    setFocusedFlatIdx(0);
  }, [selectedDialogue?.id]);

  // Cycle furigana modes (Todos -> Não dominados SRS -> Desligado)
  const cycleFuriganaMode = () => {
    const order: FuriganaMode[] = ['all', 'unmastered', 'off'];
    const next = order[(order.indexOf(furiganaMode) + 1) % order.length]!;
    void patchSettings({ furiganaMode: next });
    sfxEngine.play('ui_move');
  };

  // Register DualSense / keyboard reader actions
  useEffect(() => {
    readerActionRef.current = (action: LogicalAction) => {
      if (flatTokens.length === 0) return;

      if (action === 'NAV_RIGHT') {
        setFocusedFlatIdx((i) => {
          const next = (i + 1) % flatTokens.length;
          tokenButtonRefs.current.get(next)?.scrollIntoView({ block: 'nearest' });
          return next;
        });
        sfxEngine.play('ui_move');
      } else if (action === 'NAV_LEFT') {
        setFocusedFlatIdx((i) => {
          const next = (i - 1 + flatTokens.length) % flatTokens.length;
          tokenButtonRefs.current.get(next)?.scrollIntoView({ block: 'nearest' });
          return next;
        });
        sfxEngine.play('ui_move');
      } else if (action === 'NAV_DOWN') {
        setFocusedFlatIdx((i) => {
          const curLine = flatTokens[i]?.lineIdx ?? 0;
          const nextLineIdx = flatTokens.findIndex((t) => t.lineIdx > curLine);
          const next = nextLineIdx >= 0 ? nextLineIdx : 0;
          tokenButtonRefs.current.get(next)?.scrollIntoView({ block: 'nearest' });
          return next;
        });
        sfxEngine.play('ui_move');
      } else if (action === 'NAV_UP') {
        setFocusedFlatIdx((i) => {
          const curLine = flatTokens[i]?.lineIdx ?? 0;
          let target = flatTokens.length - 1;
          for (let k = flatTokens.length - 1; k >= 0; k--) {
            if (flatTokens[k]!.lineIdx < curLine) {
              const prevLine = flatTokens[k]!.lineIdx;
              target = flatTokens.findIndex((t) => t.lineIdx === prevLine);
              break;
            }
          }
          tokenButtonRefs.current.get(target)?.scrollIntoView({ block: 'nearest' });
          return target;
        });
        sfxEngine.play('ui_move');
      } else if (action === 'CONFIRM') {
        const tok = flatTokens[focusedFlatIdx];
        if (tok && selectedDialogue) {
          sfxEngine.play('ui_confirm');
          onOpenWordPopup({
            surface: tok.surface,
            reading: tok.reading,
            baseForm: tok.baseForm,
            sourceSentence: tok.sentence,
            sourceTitle: `Diálogo: ${selectedDialogue.title}`,
          });
        }
      } else if (action === 'MINE_WORD') {
        const tok = flatTokens[focusedFlatIdx];
        if (tok && selectedDialogue) {
          const expr = tok.baseForm ?? tok.surface.replace(/[。、！？「」『』（）()\s]/g, '');
          const matchedV = vocabByExpr.get(expr) ?? vocabByExpr.get(tok.surface);
          void mineWordToNetwork({
            expression: matchedV?.expression ?? expr,
            reading: matchedV?.reading ?? tok.reading ?? expr,
            meaning: matchedV?.meaning ?? expr,
            jmdictId: matchedV?.jmdictId ?? null,
            sourceSentence: tok.sentence,
            sourceTitle: `Diálogo: ${selectedDialogue.title}`,
          });
        }
      } else if (action === 'REPEAT_AUDIO') {
        const tok = flatTokens[focusedFlatIdx];
        if (tok) {
          ttsEngine.speak(tok.sentence, settings?.ttsRate ?? 0.85);
        }
      } else if (action === 'TOGGLE_FURIGANA') {
        cycleFuriganaMode();
      }
    };

    return () => {
      readerActionRef.current = null;
    };
  }, [
    flatTokens,
    focusedFlatIdx,
    selectedDialogue,
    vocabByExpr,
    furiganaMode,
    settings?.ttsRate,
    onOpenWordPopup,
    mineWordToNetwork,
    readerActionRef,
  ]);

  const speakFullDialogue = () => {
    if (!selectedDialogue) return;
    const text = selectedDialogue.lines.map((l) => l.jp).join(' ');
    ttsEngine.speak(text, settings?.ttsRate ?? 0.85);
  };

  return (
    <div className="space-y-4">
      {/* Top Filters & 3-Mode Furigana Bar (SPEC §6.4) */}
      <div className="rounded-panel border border-border-primary bg-bg-surface p-3 shadow-panel">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar diálogo por título, gramática ou fala..."
            className="rounded-control border border-border-primary bg-bg-app px-3 py-1.5 text-xs text-ink-primary placeholder:text-ink-muted focus:border-ink-accent focus:outline-none"
          />
          <select
            value={actFilter}
            onChange={(e) => {
              setActFilter(Number(e.target.value) as 0 | 1 | 2 | 3);
              setRegionFilter('all');
            }}
            className="rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-xs text-ink-primary"
          >
            <option value={0}>Todos os Atos ({ALL_DIALOGUES.length} Diálogos)</option>
            <option value={1}>Ato I · N5 (20 Diálogos)</option>
            <option value={2}>Ato II · N4 (20 Diálogos)</option>
            <option value={3}>Ato III · N3 (20 Diálogos)</option>
          </select>
          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-xs text-ink-primary"
          >
            <option value="all">Todas as 36 Regiões</option>
            {filteredRegions.map((r) => (
              <option key={r.id} value={r.id}>
                {String(r.number).padStart(2, '0')} · {r.name}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-ink-muted">FURIGANA:</span>
            {FURIGANA_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  void patchSettings({ furiganaMode: opt.id });
                  sfxEngine.play('ui_move');
                }}
                className={`rounded-control border px-2 py-0.5 text-[11px] font-semibold transition ${
                  furiganaMode === opt.id
                    ? 'border-ink-accent bg-ink-accent/15 text-ink-accent'
                    : 'border-border-primary bg-bg-app text-ink-secondary hover:border-border-strong'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowTranslations((v) => !v)}
            className="inline-flex items-center gap-1 rounded-control border border-border-primary bg-bg-app px-2.5 py-1 text-[11px] text-ink-secondary hover:border-ink-accent hover:text-ink-accent"
          >
            {showTranslations ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{showTranslations ? 'Ocultar PT-BR' : 'Mostrar PT-BR'}</span>
          </button>
        </div>
      </div>

      {/* Main Split: Scene List (4 cols) + Interactive Reader (8 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Scene Selector */}
        <aside className="max-h-[620px] space-y-1.5 overflow-y-auto rounded-panel border border-border-primary bg-bg-surface p-2.5 shadow-panel lg:col-span-4">
          {filteredDialogues.length === 0 ? (
            <div className="py-8 text-center text-xs text-ink-muted">
              Nenhum diálogo encontrado.
            </div>
          ) : (
            filteredDialogues.map((dlg) => {
              const active = selectedDialogue?.id === dlg.id;
              const reg = regionById.get(dlg.regionId);
              return (
                <button
                  key={dlg.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(dlg.id);
                    sfxEngine.play('ui_move');
                  }}
                  className={`w-full rounded-control border p-2.5 text-left text-xs transition ${
                    active
                      ? 'border-ink-accent bg-ink-accent/15'
                      : 'border-border-primary bg-bg-app hover:border-border-strong'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-bold text-ink-accent">
                      ATO {dlg.act} · #{String(dlg.orderInAct).padStart(2, '0')} · N{dlg.jlpt}
                    </span>
                    <span className="truncate text-ink-muted">{reg?.name ?? dlg.regionId}</span>
                  </div>
                  <div className="mt-0.5 font-bold text-ink-primary">{dlg.title}</div>
                  <div className="jp-text text-[11px] text-ink-secondary">{dlg.jpTitle}</div>
                  <div className="mt-1 truncate text-[10px] text-ink-muted">
                    Foco: {dlg.grammarFocus}
                  </div>
                </button>
              );
            })
          )}
        </aside>

        {/* Interactive Graded Dialogue Reader */}
        {selectedDialogue && (
          <section className="space-y-4 rounded-panel border border-border-strong bg-bg-surface p-5 shadow-panel lg:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-primary pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[10px]">
                  <span className="rounded border border-ink-accent bg-ink-accent/15 px-1.5 py-0.5 font-bold text-ink-accent">
                    ATO {selectedDialogue.act} · JLPT N{selectedDialogue.jlpt}
                  </span>
                  <span className="text-ink-muted">
                    {regionById.get(selectedDialogue.regionId)?.name ?? selectedDialogue.regionId}
                  </span>
                  <span className="rounded bg-bg-app px-1.5 py-0.5 text-ink-warn">
                    {selectedDialogue.grammarFocus}
                  </span>
                </div>
                <h3 className="mt-1.5 text-base font-bold text-ink-primary">
                  {selectedDialogue.title}{' '}
                  <span className="jp-text ml-1 text-sm font-normal text-ink-accent">
                    // {selectedDialogue.jpTitle}
                  </span>
                </h3>
                <p className="mt-1 text-xs text-ink-secondary">{selectedDialogue.summaryPt}</p>
              </div>

              <button
                type="button"
                onClick={speakFullDialogue}
                className="inline-flex items-center gap-1.5 rounded-control border border-ink-accent bg-ink-accent/15 px-3 py-1.5 text-xs font-bold text-ink-accent"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Ouvir Cena</span>
              </button>
            </div>

            {/* Interactive Guidance Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-border-subtle bg-bg-app px-3 py-2 text-[11px] text-ink-secondary">
              <div className="flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-ink-accent" />
                <span>
                  Clique em qualquer palavra para abrir o <strong>Dicionário Offline</strong> e extrair para o SRS / Eco Pessoal.
                </span>
              </div>
              {inputMode === 'gamepad' && (
                <div className="flex items-center gap-2 text-[10px] text-ink-accent">
                  <span className="inline-flex items-center gap-1">
                    <PsButtonIcon icon="dpad-lr" size={14} /> Navegar
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <PsButtonIcon icon="cross" size={14} /> Dicionário
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <PsButtonIcon icon="triangle" size={14} /> Furigana
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Pickaxe className="h-3 w-3" /> Create: Minerar
                  </span>
                </div>
              )}
            </div>

            {/* Dialogue Lines */}
            <div className="space-y-3">
              {selectedDialogue.lines.map((line, lineIdx) => {
                const speakerTone =
                  line.speaker === 'Yui'
                    ? 'text-ink-accent border-ink-accent/50'
                    : line.speaker === 'Viajante'
                      ? 'text-ink-primary border-border-strong'
                      : line.speaker === 'Chefe'
                        ? 'text-ink-danger border-ink-danger/50'
                        : 'text-ink-warn border-ink-warn/50';

                return (
                  <div
                    key={lineIdx}
                    className="rounded-panel border border-border-primary bg-bg-app p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${speakerTone}`}
                      >
                        {line.speaker}
                      </span>
                      <button
                        type="button"
                        onClick={() => ttsEngine.speak(line.jp, settings?.ttsRate ?? 0.85)}
                        className="inline-flex items-center gap-1 rounded border border-border-primary px-2 py-0.5 text-[10px] text-ink-secondary hover:border-ink-accent hover:text-ink-accent"
                        title="Ouvir esta fala"
                      >
                        <Volume2 className="h-3 w-3" />
                        <span>Ouvir</span>
                      </button>
                    </div>

                    {/* Interactive Tokenized Sentence with 3-Mode SRS Furigana */}
                    <div className="jp-text mt-2.5 flex flex-wrap items-baseline gap-y-1 text-lg leading-[2.1] text-ink-primary">
                      {line.tokens.map((tok, tokIdx) => {
                        const flatIdx = flatIndexByCoords.get(`${lineIdx}:${tokIdx}`);
                        const isClickable = flatIdx !== undefined;
                        const isFocused = isClickable && flatIdx === focusedFlatIdx;
                        const isMined =
                          minedExprSet.has(tok.surface) ||
                          (tok.baseForm ? minedExprSet.has(tok.baseForm) : false);

                        const showRuby = shouldShowTokenFurigana({
                          surface: tok.surface,
                          reading: tok.reading,
                          baseForm: tok.baseForm,
                          mode: furiganaMode,
                          srsMap,
                          vocabByExpr,
                        });

                        const content = showRuby ? (
                          <ruby>
                            {tok.surface}
                            <rt>{tok.reading}</rt>
                          </ruby>
                        ) : (
                          tok.surface
                        );

                        if (!isClickable) {
                          return (
                            <span key={tokIdx} className="select-text">
                              {content}
                            </span>
                          );
                        }

                        return (
                          <button
                            key={tokIdx}
                            ref={(el) => {
                              if (el) tokenButtonRefs.current.set(flatIdx, el);
                              else tokenButtonRefs.current.delete(flatIdx);
                            }}
                            type="button"
                            onMouseEnter={() => setFocusedFlatIdx(flatIdx)}
                            onClick={() => {
                              setFocusedFlatIdx(flatIdx);
                              sfxEngine.play('ui_confirm');
                              onOpenWordPopup({
                                surface: tok.surface,
                                reading: tok.reading,
                                baseForm: tok.baseForm,
                                sourceSentence: line.jp,
                                sourceTitle: `Diálogo: ${selectedDialogue.title}`,
                              });
                            }}
                            className={`rounded px-0.5 transition focus:outline-none ${
                              isFocused
                                ? 'bg-ink-accent/25 text-ink-accent ring-1 ring-ink-accent'
                                : isMined
                                  ? 'bg-ink-warn/15 text-ink-warn hover:bg-ink-accent/20'
                                  : 'hover:bg-ink-accent/15 hover:text-ink-accent'
                            }`}
                          >
                            {content}
                            {isMined && (
                              <Sparkles className="ml-0.5 inline h-2.5 w-2.5 align-super text-ink-warn" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {showTranslations && (
                      <div className="mt-2 border-t border-border-subtle pt-2 text-xs text-ink-secondary">
                        {line.pt}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
