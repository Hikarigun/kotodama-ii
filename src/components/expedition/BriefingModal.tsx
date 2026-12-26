import { BookOpen, CheckCircle2, Radio, Volume2, X } from 'lucide-react';
import { ControlPrompt } from '@/components/icons/DualSenseIcons';
import { formatConjugationClassPt, formatPosPt } from '@/core/labels';
import { ttsEngine } from '@/core/tts';
import { CAMPAIGN_REGIONS } from '@/data/regions';
import { useAppStore } from '@/store/useAppStore';
import { useGameStore } from '@/store/useGameStore';

export function BriefingModal() {
  const inputMode = useAppStore((s) => s.inputMode);
  const { activeBriefing, settings, sentences, completeActiveBriefing, closeBriefing } =
    useGameStore();

  if (!activeBriefing) return null;

  const region = CAMPAIGN_REGIONS.find((r) => r.id === activeBriefing.regionId);
  const ttsRate = settings?.ttsRate ?? 0.85;
  const showEnBadge = settings?.showEnBadge ?? true;

  const findExampleForVocab = (vocabId: string, maxJlpt: number) => {
    const matches = sentences.filter((s) => s.vocabIds.includes(vocabId));
    if (matches.length === 0) return undefined;
    // Prefer PT-BR sentences matching the region's JLPT level (or easier) and concise length
    const levelFriendly = matches.filter((s) => s.jlpt >= maxJlpt);
    const pool = levelFriendly.length > 0 ? levelFriendly : matches;
    return [...pool].sort((a, b) => {
      if (a.translationLang !== b.translationLang) return a.translationLang === 'pt' ? -1 : 1;
      return a.jp.length - b.jp.length;
    })[0];
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Briefing de Transmissão da Yui"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-panel border border-border-strong bg-bg-surface shadow-panel">
        {/* Header */}
        <div className="kd-win95-titlebar flex items-center justify-between border-b border-border-primary bg-bg-elevated px-5 py-3">
          <div className="kd-titlebar-text flex items-center gap-2.5">
            <Radio className="h-4 w-4 animate-pulse text-ink-accent" />
            <div>
              <h2 className="text-sm font-bold tracking-wider text-ink-accent">
                TRANSMISSÃO DA YUI // BRIEFING #{activeBriefing.batchIndex} (PROTOCOLO i+1)
              </h2>
              <p className="text-xs text-ink-secondary">
                {region ? `${region.name} (${region.jpName}) · JLPT N${region.jlpt}` : activeBriefing.regionId} —
                Revise este lote antes que ele entre na rotação de batalha.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeBriefing}
            className="rounded-control border border-border-primary p-1.5 text-ink-secondary hover:border-border-strong hover:text-ink-primary"
            aria-label="Fechar Briefing"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Vocabulary Section */}
          {activeBriefing.vocab.length > 0 && (
            <section>
              <h3 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-warn">
                <BookOpen className="h-3.5 w-3.5" />
                Vocabulário do Lote ({activeBriefing.vocab.length})
              </h3>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {activeBriefing.vocab.map((v) => {
                  const ex = findExampleForVocab(v.id, region?.jlpt ?? v.jlpt);
                  return (
                    <div
                      key={v.id}
                      className="rounded-card border border-border-primary bg-bg-app/80 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="jp-text text-lg font-bold text-ink-primary">
                            {v.expression !== v.reading ? (
                              <ruby>
                                {v.expression}
                                <rt>{v.reading}</rt>
                              </ruby>
                            ) : (
                              v.expression
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-accent">
                            <span>{v.meaning}</span>
                            {showEnBadge && v.meaningLang === 'en' && (
                              <span className="rounded border border-ink-warn/60 px-1 py-0.2 text-[9px] font-bold text-ink-warn">
                                EN
                              </span>
                            )}
                            <span className="rounded border border-border-subtle px-1 text-[10px] text-ink-muted">
                              {formatPosPt(v.pos)}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => ttsEngine.speak(v.expression, ttsRate)}
                          className="rounded-control border border-border-primary bg-bg-elevated p-1.5 text-ink-accent hover:border-border-strong"
                          title="Ouvir pronúncia (ja-JP)"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {ex && (
                        <div className="mt-2 border-t border-border-subtle pt-1.5 text-[11px] text-ink-secondary">
                          <div className="jp-text text-ink-primary">{ex.jp}</div>
                          <div>{ex.translation}</div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Kanjis Section */}
          {activeBriefing.kanji.length > 0 && (
            <section>
              <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-ink-info">
                Kanjis do Setor ({activeBriefing.kanji.length}) · Ordem de Traços KanjiVG
              </h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {activeBriefing.kanji.map((k) => (
                  <div
                    key={k.literal}
                    className="flex items-center gap-3 rounded-card border border-border-primary bg-bg-app/80 p-3"
                  >
                    <div
                      className="h-14 w-14 shrink-0 rounded border border-border-primary bg-bg-surface p-1 text-ink-accent"
                      dangerouslySetInnerHTML={{ __html: k.svg }}
                    />
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="jp-text text-base font-bold text-ink-primary">
                          {k.literal}
                        </span>
                        <span className="text-[10px] text-ink-muted">{k.strokeCount} traços</span>
                      </div>
                      <div className="font-semibold text-ink-accent">{k.meaning}</div>
                      <div className="truncate text-[10px] text-ink-secondary">
                        On: {k.onReadings.slice(0, 2).join('・') || '—'} | Kun:{' '}
                        {k.kunReadings.slice(0, 2).join('・') || '—'}
                      </div>
                      <div className="text-[10px] text-ink-muted">
                        Radicais: {k.radicals.join(' ')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Grammar & Verbs Section */}
          {(activeBriefing.grammar.length > 0 || activeBriefing.verbs.length > 0) && (
            <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {activeBriefing.grammar.map((g) => (
                <div
                  key={g.id}
                  className="rounded-card border border-ink-warn/50 bg-bg-app/85 p-3 text-xs"
                >
                  <div className="font-bold text-ink-warn">
                    GRAMÁTICA · {g.pattern} ({g.title})
                  </div>
                  <p className="mt-1 text-ink-secondary">{g.explanationPt}</p>
                  <div className="mt-2 rounded border border-border-subtle bg-bg-surface p-2">
                    <div className="jp-text text-sm text-ink-primary">
                      {g.prompt.replace('___', `【${g.answer}】`)}
                    </div>
                    <div className="text-[11px] text-ink-accent">{g.translationPt}</div>
                  </div>
                </div>
              ))}
              {activeBriefing.verbs.length > 0 && (
                <div className="rounded-card border border-border-primary bg-bg-app/85 p-3 text-xs">
                  <div className="font-bold text-ink-accent">
                    VERBOS / ADJETIVOS DO LOTE ({activeBriefing.verbs.length})
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {activeBriefing.verbs.map((vb) => (
                      <div
                        key={vb.id}
                        className="flex items-center justify-between border-b border-border-subtle pb-1 last:border-none"
                      >
                        <div>
                          <span className="jp-text font-bold text-ink-primary">
                            {vb.dictionaryForm}
                          </span>{' '}
                          <span className="jp-text text-ink-secondary">({vb.reading})</span>
                          <span className="ml-2 text-ink-accent">{vb.meaning}</span>
                        </div>
                        <span className="rounded border border-border-subtle px-1 text-[10px] text-ink-muted">
                          {formatConjugationClassPt(vb.conjugationClass, vb.isGodanRuException)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Footer Action */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-primary bg-bg-elevated px-5 py-3">
          <div className="flex items-center gap-3 text-xs text-ink-secondary">
            <ControlPrompt inputMode={inputMode} keyLabel="Enter" psIcon="cross" label="Assimilar e Combater" />
            <ControlPrompt inputMode={inputMode} keyLabel="Esc" psIcon="circle" label="Fechar" />
          </div>
          <button
            type="button"
            onClick={() => void completeActiveBriefing()}
            className="inline-flex items-center gap-2 rounded-control border border-ink-accent bg-ink-accent/15 px-4 py-2 text-xs font-bold text-ink-accent hover:bg-ink-accent/25"
          >
            <CheckCircle2 className="h-4 w-4" />
            ASSIMILAR LOTE E INICIAR EXPEDIÇÃO
          </button>
        </div>
      </div>
    </div>
  );
}
