import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, FilePlus2, Pickaxe, Save, Sparkles, Trash2, Volume2 } from 'lucide-react';
import { PsButtonIcon } from '@/components/icons/DualSenseIcons';
import { loadDictIndex } from '@/core/dataLoader';
import {
  shouldShowTokenFurigana,
  tokenizeJapaneseText,
  type ReaderToken,
} from '@/core/japaneseText';
import { sfxEngine } from '@/core/sfx';
import { ttsEngine } from '@/core/tts';
import { useAppStore } from '@/store/useAppStore';
import { useGameStore } from '@/store/useGameStore';
import type { DictIndex } from '@/types/content';
import type { LogicalAction } from '@/types/input';
import type { FuriganaMode } from '@/types/theme';
import type { WordPopupTarget } from './WordPopupModal';

interface ImportTextReaderProps {
  onOpenWordPopup: (target: WordPopupTarget) => void;
  readerActionRef: React.MutableRefObject<((action: LogicalAction) => void) | null>;
}

const SAMPLE_TEXTS = [
  {
    title: 'Diário de Estação (N5/N4)',
    content:
      'きょうは朝早く起きて、電車で図書館へ行きました。\n静かな部屋で日本語の本を二時間くらい読みました。\n新しい漢字は少し難しかったですが、とても楽しかったです。',
  },
  {
    title: 'Crônica da Rede (N4/N3)',
    content:
      '古い記録によると、言葉は人と人をつなぐ一方で、忘れられると消えてしまうそうだ。\nだからこそ、毎日少しずつ復習するようにしている。\n辞書に頼らずに長い文章を読み切れるようになりたい。',
  },
];

const FURIGANA_OPTIONS: Array<{ id: FuriganaMode; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'unmastered', label: 'Não dominados (SRS)' },
  { id: 'off', label: 'Desligado' },
];

export function ImportTextReader({ onOpenWordPopup, readerActionRef }: ImportTextReaderProps) {
  const { inputMode } = useAppStore();
  const {
    vocab,
    kanji,
    srsMap,
    minedItems,
    importedTexts,
    settings,
    patchSettings,
    saveImportedText,
    deleteImportedText,
    mineWordToNetwork,
  } = useGameStore();

  const [activeDocId, setActiveDocId] = useState<string | null>(importedTexts[0]?.id ?? null);
  const [title, setTitle] = useState<string>(importedTexts[0]?.title ?? SAMPLE_TEXTS[0]!.title);
  const [rawText, setRawText] = useState<string>(
    importedTexts[0]?.content ?? SAMPLE_TEXTS[0]!.content,
  );
  const [dictIndex, setDictIndex] = useState<DictIndex | null>(null);
  const [loadingIndex, setLoadingIndex] = useState<boolean>(false);
  const [editorExpanded, setEditorExpanded] = useState<boolean>(true);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [focusedFlatIdx, setFocusedFlatIdx] = useState<number>(0);
  const tokenButtonRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  const furiganaMode: FuriganaMode = settings?.furiganaMode ?? 'unmastered';

  // Lazy-load the 68,817-key offline JMdict index for rich imported-text segmentation
  useEffect(() => {
    let cancelled = false;
    setLoadingIndex(true);
    void loadDictIndex()
      .then((idx) => {
        if (!cancelled) {
          setDictIndex(idx);
          setLoadingIndex(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadingIndex(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const vocabByExpr = useMemo(() => new Map(vocab.map((v) => [v.expression, v])), [vocab]);
  const kanjiByLiteral = useMemo(() => new Map(kanji.map((k) => [k.literal, k])), [kanji]);
  const minedExprSet = useMemo(() => new Set(minedItems.map((m) => m.expression)), [minedItems]);

  const tokenizedLines: ReaderToken[][] = useMemo(
    () =>
      tokenizeJapaneseText(rawText, {
        vocabByExpr,
        kanjiByLiteral,
        dictIndex,
      }),
    [rawText, vocabByExpr, kanjiByLiteral, dictIndex],
  );

  const flatTokens = useMemo(() => {
    const out: Array<{ lineIdx: number; tokIdx: number; token: ReaderToken }> = [];
    tokenizedLines.forEach((line, lineIdx) => {
      line.forEach((token, tokIdx) => {
        if (token.isClickable) {
          out.push({ lineIdx, tokIdx, token });
        }
      });
    });
    return out;
  }, [tokenizedLines]);

  const flatIdxMap = useMemo(() => {
    const m = new Map<string, number>();
    flatTokens.forEach((item, i) => m.set(`${item.lineIdx}:${item.tokIdx}`, i));
    return m;
  }, [flatTokens]);

  useEffect(() => {
    setFocusedFlatIdx(0);
  }, [rawText]);

  const cycleFuriganaMode = () => {
    const order: FuriganaMode[] = ['all', 'unmastered', 'off'];
    const next = order[(order.indexOf(furiganaMode) + 1) % order.length]!;
    void patchSettings({ furiganaMode: next });
    sfxEngine.play('ui_move');
  };

  // DualSense navigation for Imported Text Reader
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
          const idx = flatTokens.findIndex((t) => t.lineIdx > curLine);
          const next = idx >= 0 ? idx : 0;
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
        const entry = flatTokens[focusedFlatIdx];
        if (entry) {
          sfxEngine.play('ui_confirm');
          onOpenWordPopup({
            surface: entry.token.surface,
            reading: entry.token.reading,
            baseForm: entry.token.baseForm,
            sourceSentence: entry.token.sentenceContext,
            sourceTitle: title || 'Texto Importado',
          });
        }
      } else if (action === 'MINE_WORD') {
        const entry = flatTokens[focusedFlatIdx];
        if (entry) {
          const expr = entry.token.baseForm ?? entry.token.surface;
          const matchedV = vocabByExpr.get(expr) ?? vocabByExpr.get(entry.token.surface);
          void mineWordToNetwork({
            expression: matchedV?.expression ?? expr,
            reading: matchedV?.reading ?? entry.token.reading ?? expr,
            meaning: matchedV?.meaning ?? expr,
            jmdictId: matchedV?.jmdictId ?? null,
            sourceSentence: entry.token.sentenceContext,
            sourceTitle: title || 'Texto Importado',
          });
        }
      } else if (action === 'REPEAT_AUDIO') {
        const entry = flatTokens[focusedFlatIdx];
        if (entry) {
          ttsEngine.speak(entry.token.sentenceContext || entry.token.surface, settings?.ttsRate ?? 0.85);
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
    title,
    vocabByExpr,
    furiganaMode,
    settings?.ttsRate,
    onOpenWordPopup,
    mineWordToNetwork,
    readerActionRef,
  ]);

  const handleSave = async () => {
    if (!rawText.trim()) return;
    const saved = await saveImportedText(title, rawText, activeDocId ?? undefined);
    setActiveDocId(saved.id);
    setSavedNotice('Salvo offline no IndexedDB!');
    setTimeout(() => setSavedNotice(null), 2500);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left Sidebar: Saved Texts + Ready Samples (4 cols) */}
      <aside className="space-y-3 rounded-panel border border-border-primary bg-bg-surface p-3 shadow-panel lg:col-span-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink-accent">
            Biblioteca Importada ({importedTexts.length})
          </h3>
          <button
            type="button"
            onClick={() => {
              setActiveDocId(null);
              setTitle('Novo Texto Japonês');
              setRawText('');
              setEditorExpanded(true);
            }}
            className="inline-flex items-center gap-1 rounded border border-border-primary bg-bg-app px-2 py-1 text-[10px] font-semibold text-ink-primary hover:border-ink-accent hover:text-ink-accent"
          >
            <FilePlus2 className="h-3 w-3" />
            <span>Novo</span>
          </button>
        </div>

        <div className="max-h-60 space-y-1.5 overflow-y-auto">
          {importedTexts.length === 0 ? (
            <p className="rounded border border-border-subtle bg-bg-app p-2.5 text-[11px] text-ink-muted">
              Cole qualquer texto em japonês ao lado e clique em <strong>Salvar</strong> para montar sua própria biblioteca offline.
            </p>
          ) : (
            importedTexts.map((doc) => (
              <div
                key={doc.id}
                className={`flex items-center justify-between gap-2 rounded-control border p-2 text-xs ${
                  activeDocId === doc.id
                    ? 'border-ink-accent bg-ink-accent/15'
                    : 'border-border-primary bg-bg-app'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveDocId(doc.id);
                    setTitle(doc.title);
                    setRawText(doc.content);
                    sfxEngine.play('ui_move');
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate font-bold text-ink-primary">{doc.title}</div>
                  <div className="jp-text truncate text-[10px] text-ink-muted">{doc.content}</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void deleteImportedText(doc.id);
                    if (activeDocId === doc.id) setActiveDocId(null);
                  }}
                  className="shrink-0 rounded p-1 text-ink-muted hover:text-ink-danger"
                  title="Excluir texto"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Built-in Samples */}
        <div className="border-t border-border-subtle pt-3">
          <div className="text-[10px] font-bold uppercase text-ink-muted">
            Exemplos Prontos para Testar
          </div>
          <div className="mt-1.5 space-y-1.5">
            {SAMPLE_TEXTS.map((smp, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setActiveDocId(null);
                  setTitle(smp.title);
                  setRawText(smp.content);
                  sfxEngine.play('ui_move');
                }}
                className="w-full rounded border border-border-primary bg-bg-app p-2 text-left text-[11px] hover:border-ink-accent"
              >
                <div className="font-bold text-ink-accent">{smp.title}</div>
                <div className="jp-text mt-0.5 truncate text-ink-muted">{smp.content}</div>
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Right Main Area: Editor + Interactive SRS Furigana Reader (8 cols) */}
      <section className="space-y-4 lg:col-span-8">
        {/* Paste & Save Box */}
        <div className="rounded-panel border border-border-primary bg-bg-surface p-4 shadow-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título do texto (ex.: Capítulo 1, Notícia NHK, Anime...)"
              className="min-w-[220px] flex-1 rounded-control border border-border-primary bg-bg-app px-3 py-1.5 text-xs font-bold text-ink-primary focus:border-ink-accent focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={!rawText.trim()}
                className="inline-flex items-center gap-1.5 rounded-control border border-ink-accent bg-ink-accent/15 px-3 py-1.5 text-xs font-bold text-ink-accent disabled:opacity-40"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Salvar Texto</span>
              </button>
              <button
                type="button"
                onClick={() => setEditorExpanded((v) => !v)}
                className="rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-[11px] text-ink-secondary hover:border-ink-accent"
              >
                {editorExpanded ? 'Recolher Editor' : 'Editar Texto'}
              </button>
            </div>
          </div>

          {savedNotice && (
            <div className="mt-2 text-[11px] font-bold text-ink-accent">✓ {savedNotice}</div>
          )}

          {editorExpanded && (
            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Cole aqui qualquer texto em japonês (diálogos, notícias, mangás, letras de música)..."
              className="jp-text mt-3 w-full rounded-control border border-border-primary bg-bg-app p-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-ink-accent focus:outline-none"
            />
          )}
        </div>

        {/* Interactive Analyzed Reader */}
        <div className="space-y-3 rounded-panel border border-border-strong bg-bg-surface p-5 shadow-panel">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-primary pb-3">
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

            <div className="flex items-center gap-2 text-[11px] text-ink-muted">
              <span>
                {loadingIndex
                  ? 'Indexando JMdict (30k)...'
                  : `${flatTokens.length} termos clicáveis · Offline`}
              </span>
              <button
                type="button"
                disabled={!rawText.trim()}
                onClick={() => ttsEngine.speak(rawText, settings?.ttsRate ?? 0.85)}
                className="inline-flex items-center gap-1 rounded border border-border-primary bg-bg-app px-2 py-1 text-ink-accent hover:border-ink-accent disabled:opacity-40"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Ouvir</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-border-subtle bg-bg-app px-3 py-1.5 text-[11px] text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-ink-accent" />
              Clique ou navegue para consultar no <strong>JMdict Offline</strong> e minerar para as <strong>Cartas de Eco Pessoal</strong>.
            </span>
            {inputMode === 'gamepad' && (
              <span className="inline-flex items-center gap-2 text-[10px] text-ink-accent">
                <PsButtonIcon icon="dpad-lr" size={14} />
                <PsButtonIcon icon="cross" size={14} /> Dicionário ·{' '}
                <Pickaxe className="inline h-3 w-3" /> Create: Minerar
              </span>
            )}
          </div>

          {!rawText.trim() ? (
            <div className="py-10 text-center text-xs text-ink-muted">
              Cole ou digite um texto japonês acima para ativar a leitura interativa.
            </div>
          ) : (
            <div className="space-y-3">
              {tokenizedLines.map((line, lineIdx) => {
                const lineText = line.map((t) => t.surface).join('').trim();
                if (!lineText) return <div key={lineIdx} className="h-2" />;
                return (
                  <div
                    key={lineIdx}
                    className="flex items-start justify-between gap-3 rounded-control border border-border-subtle bg-bg-app p-3"
                  >
                    <div className="jp-text flex flex-wrap items-baseline text-lg leading-[2.15] text-ink-primary">
                      {line.map((tok, tokIdx) => {
                        const flatIdx = flatIdxMap.get(`${lineIdx}:${tokIdx}`);
                        const isFocused = flatIdx !== undefined && flatIdx === focusedFlatIdx;
                        const isMined =
                          minedExprSet.has(tok.surface) ||
                          (tok.baseForm ? minedExprSet.has(tok.baseForm) : false);

                        const showRuby = shouldShowTokenFurigana({
                          surface: tok.surface,
                          reading: tok.reading,
                          baseForm: tok.baseForm,
                          vocabId: tok.vocabId,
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

                        if (flatIdx === undefined) {
                          return <span key={tokIdx}>{content}</span>;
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
                                sourceSentence: tok.sentenceContext,
                                sourceTitle: title || 'Texto Importado',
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

                    <button
                      type="button"
                      onClick={() => ttsEngine.speak(lineText, settings?.ttsRate ?? 0.85)}
                      className="mt-1 shrink-0 rounded border border-border-primary p-1 text-ink-secondary hover:border-ink-accent hover:text-ink-accent"
                      title="Ouvir parágrafo"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
