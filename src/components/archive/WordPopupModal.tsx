import { useEffect, useState } from 'react';
import { BookOpen, Check, Pickaxe, Sparkles, Trash2, Volume2, X } from 'lucide-react';
import { PsButtonIcon } from '@/components/icons/DualSenseIcons';
import { lookupOfflineWord, type OfflineWordLookupResult } from '@/core/japaneseText';
import { formatPosPt } from '@/core/labels';
import { srsMasteryEngine } from '@/core/srsMastery';
import { ttsEngine } from '@/core/tts';
import { useAppStore } from '@/store/useAppStore';
import { useGameStore } from '@/store/useGameStore';

export interface WordPopupTarget {
  surface: string;
  reading?: string;
  baseForm?: string;
  sourceSentence?: string;
  sourceTitle?: string;
}

interface WordPopupModalProps {
  target: WordPopupTarget | null;
  onClose: () => void;
  onOpenKanjiInStudio: (literal: string) => void;
  mineSignalCounter?: number;
}

export function WordPopupModal({
  target,
  onClose,
  onOpenKanjiInStudio,
  mineSignalCounter = 0,
}: WordPopupModalProps) {
  const { inputMode } = useAppStore();
  const {
    vocab,
    kanji,
    sentences,
    srsMap,
    minedItems,
    settings,
    mineWordToNetwork,
    removeMinedWord,
  } = useGameStore();

  const [result, setResult] = useState<OfflineWordLookupResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [justMined, setJustMined] = useState(false);

  useEffect(() => {
    if (!target) {
      setResult(null);
      setJustMined(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setJustMined(false);
    void lookupOfflineWord(target.surface, {
      vocab,
      kanji,
      sentences,
      baseFormHint: target.baseForm,
    }).then((res) => {
      if (!cancelled) {
        setResult(res);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [target, vocab, kanji, sentences]);

  const primaryDict = result?.dictEntries[0];
  const primaryVocab = result?.matchedVocab[0];

  const resolvedExpression =
    primaryVocab?.expression ?? primaryDict?.k[0] ?? primaryDict?.r[0] ?? target?.baseForm ?? target?.surface ?? '';
  const resolvedReading =
    primaryVocab?.reading ?? primaryDict?.r[0] ?? target?.reading ?? resolvedExpression;
  const resolvedMeaning =
    primaryVocab?.meaning ?? primaryDict?.m ?? primaryDict?.en[0] ?? target?.surface ?? '';
  const resolvedJmdictId = primaryVocab?.jmdictId ?? primaryDict?.id ?? null;

  const minedRecord = minedItems.find((m) => m.id === `mined:${resolvedExpression}`);
  const srsRec =
    (primaryVocab ? srsMap[primaryVocab.id] : undefined) ??
    (minedRecord ? srsMap[minedRecord.id] : undefined);

  const handleMine = async () => {
    if (!target || !resolvedExpression) return;
    await mineWordToNetwork({
      expression: resolvedExpression,
      reading: resolvedReading,
      meaning: resolvedMeaning,
      jmdictId: resolvedJmdictId,
      sourceSentence: target.sourceSentence,
      sourceTitle: target.sourceTitle,
    });
    setJustMined(true);
  };

  // Trigger 1-click mining when DualSense Create / Touchpad sends MINE_WORD while popup is open
  useEffect(() => {
    if (mineSignalCounter > 0 && target && !loading && resolvedExpression) {
      void handleMine();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mineSignalCounter]);

  if (!target) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Dicionário Popup Offline"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-panel border border-border-strong bg-bg-surface p-5 shadow-panel">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border-primary pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                <BookOpen className="h-3.5 w-3.5 text-ink-accent" />
                Dicionário Offline JMdict (30.000 verbetes)
              </span>
              {primaryVocab && (
                <span className="rounded border border-ink-accent bg-ink-accent/15 px-1.5 py-0.5 text-[10px] font-bold text-ink-accent">
                  JLPT N{primaryVocab.jlpt}
                </span>
              )}
              {minedRecord && (
                <span className="inline-flex items-center gap-1 rounded border border-ink-warn bg-ink-warn/15 px-1.5 py-0.5 text-[10px] font-bold text-ink-warn">
                  <Sparkles className="h-3 w-3" />
                  Na sua Rede (Eco Pessoal)
                </span>
              )}
            </div>

            <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5">
              <span className="jp-text text-2xl font-bold text-ink-accent">
                {resolvedExpression}
              </span>
              {resolvedReading && resolvedReading !== resolvedExpression && (
                <span className="jp-text text-sm text-ink-secondary">【{resolvedReading}】</span>
              )}
              {target.surface !== resolvedExpression && (
                <span className="rounded bg-bg-app px-1.5 py-0.5 text-[10px] text-ink-muted">
                  forma no texto: {target.surface}
                </span>
              )}
            </div>
            <div className="mt-1 text-sm font-semibold text-ink-primary">{resolvedMeaning}</div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-control border border-border-primary bg-bg-app p-1.5 text-ink-secondary hover:border-ink-accent hover:text-ink-accent"
            aria-label="Fechar dicionário"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Action Bar: TTS + 1-Click Mining to SRS & Eco Pessoal */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => ttsEngine.speak(resolvedExpression, settings?.ttsRate ?? 0.85)}
            className="inline-flex items-center gap-1.5 rounded-control border border-border-primary bg-bg-app px-3 py-1.5 text-xs font-semibold text-ink-primary hover:border-ink-accent hover:text-ink-accent"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Ouvir Áudio</span>
            {inputMode === 'gamepad' && <PsButtonIcon icon="square" size={14} />}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleMine()}
            className={`inline-flex items-center gap-1.5 rounded-control border px-3 py-1.5 text-xs font-bold transition ${
              minedRecord || justMined
                ? 'border-ink-accent bg-ink-accent/20 text-ink-accent'
                : 'border-ink-warn bg-ink-warn/15 text-ink-warn hover:bg-ink-warn/25'
            }`}
          >
            {minedRecord || justMined ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Pickaxe className="h-3.5 w-3.5" />
            )}
            <span>
              {minedRecord || justMined
                ? 'Atualizar na minha Rede (SRS + Eco)'
                : 'Extrair para minha Rede (1 Clique)'}
            </span>
          </button>

          {minedRecord && (
            <button
              type="button"
              onClick={() => void removeMinedWord(minedRecord.id)}
              className="inline-flex items-center gap-1 rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-[11px] text-ink-danger hover:border-ink-danger"
              title="Remover dos minerados"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Remover</span>
            </button>
          )}
        </div>

        {srsRec && (
          <div className="mt-3 flex items-center justify-between rounded border border-border-subtle bg-bg-app px-3 py-1.5 text-[11px]">
            <span className="text-ink-muted">
              SRS Atual:{' '}
              <strong className="text-ink-accent">
                Caixa {srsRec.box}/9 ({srsRec.masteryPct}%)
              </strong>
            </span>
            <span className="text-ink-muted">
              {srsMasteryEngine.isMastered(srsRec)
                ? 'Dominado (Furigana oculto no modo inteligente)'
                : 'Em aprendizagem'}
            </span>
          </div>
        )}

        {target.sourceSentence && (
          <div className="mt-3 rounded border border-border-subtle bg-bg-app p-2.5 text-xs">
            <div className="text-[10px] font-bold uppercase text-ink-muted">
              Contexto Capturado {target.sourceTitle ? `· ${target.sourceTitle}` : ''}
            </div>
            <div className="jp-text mt-1 text-ink-primary">{target.sourceSentence}</div>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="py-6 text-center text-xs text-ink-muted">
            Consultando chunks offline JMdict + desinflexão...
          </div>
        )}

        {/* JMdict Entries */}
        {!loading && result && (
          <div className="mt-4 space-y-4">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Verbetes JMdict Offline ({result.dictEntries.length})
              </div>
              {result.dictEntries.length === 0 ? (
                <div className="mt-1.5 rounded border border-border-subtle bg-bg-app p-3 text-xs text-ink-muted">
                  Nenhum verbete exato encontrado nos 30.000 itens indexados para 「{target.surface}」 — mas você ainda pode extrair o termo para a sua Rede SRS.
                </div>
              ) : (
                <div className="mt-1.5 space-y-2">
                  {result.dictEntries.slice(0, 5).map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded border border-border-primary bg-bg-app p-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="jp-text font-bold text-ink-accent">
                          {entry.k[0] ?? entry.r[0]}{' '}
                          {entry.k[0] && entry.r[0] && (
                            <span className="font-normal text-ink-secondary">({entry.r[0]})</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 text-[10px]">
                          {entry.jlpt && (
                            <span className="rounded border border-ink-accent/60 px-1 text-ink-accent">
                              N{entry.jlpt}
                            </span>
                          )}
                          <span className="rounded border border-border-primary px-1 text-ink-muted">
                            {formatPosPt(entry.pos)}
                          </span>
                          {entry.mLang === 'en' && (settings?.showEnBadge ?? true) && (
                            <span className="rounded border border-ink-warn/70 px-1 font-bold text-ink-warn">
                              EN
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="mt-1 text-ink-primary">{entry.m}</div>
                      {entry.mLang === 'en' && entry.en.length > 1 && (
                        <div className="mt-0.5 text-[11px] text-ink-muted">
                          Acepcões EN: {entry.en.slice(0, 4).join('; ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Kanji Decomposition */}
            {result.kanjiBreakdown.length > 0 && (
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Decomposição de Kanjis (clique para abrir no Estúdio KanjiVG)
                </div>
                <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {result.kanjiBreakdown.map((k) => (
                    <button
                      key={k.literal}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenKanjiInStudio(k.literal);
                      }}
                      className="flex items-center gap-3 rounded border border-border-primary bg-bg-app p-2.5 text-left transition hover:border-ink-accent"
                    >
                      <span className="jp-text text-3xl font-bold text-ink-accent">{k.literal}</span>
                      <div className="min-w-0 flex-1 text-xs">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-bold text-ink-primary">{k.meaning}</span>
                          <span className="text-[10px] text-ink-muted">N{k.jlpt}</span>
                        </div>
                        <div className="jp-text truncate text-[10px] text-ink-secondary">
                          On: {k.onReadings.slice(0, 3).join(', ') || '—'} · Kun:{' '}
                          {k.kunReadings.slice(0, 2).join(', ') || '—'}
                        </div>
                        <div className="text-[10px] text-ink-muted">
                          Radicais: {k.radicals.join(' ')} · {k.strokeCount} traços
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Tatoeba Sentences */}
            {result.exampleSentences.length > 0 && (
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Exemplos Reais (Tatoeba)
                </div>
                <div className="mt-1.5 space-y-1.5">
                  {result.exampleSentences.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-start justify-between gap-2 rounded border border-border-subtle bg-bg-app p-2 text-xs"
                    >
                      <div>
                        <div className="jp-text text-ink-primary">{s.jp}</div>
                        <div className="mt-0.5 text-[11px] text-ink-secondary">
                          {s.translation}
                          {s.translationLang === 'en' && (settings?.showEnBadge ?? true) && (
                            <span className="ml-1.5 rounded border border-ink-warn/70 px-1 text-[9px] font-bold text-ink-warn">
                              EN
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => ttsEngine.speak(s.jp, settings?.ttsRate ?? 0.85)}
                        className="shrink-0 rounded border border-border-primary p-1 text-ink-secondary hover:border-ink-accent hover:text-ink-accent"
                        title="Ouvir frase"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* DualSense Footer Hint */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5 text-[10px] text-ink-muted">
          <span>
            {inputMode === 'gamepad'
              ? 'DualSense: □ Áudio · Create/Touchpad Extrair para Rede · ○ Fechar'
              : 'Teclado: Esc fecha · Clique em qualquer Kanji para ver os traços no Estúdio'}
          </span>
          <span>Offline-First · SRS Automático</span>
        </div>
      </div>
    </div>
  );
}
