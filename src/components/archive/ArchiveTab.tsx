import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileText,
  Languages,
  MessageSquareText,
  Pickaxe,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  Workflow,
} from 'lucide-react';
import { CONJUGATION_FORM_LABELS_PT, conjugator } from '@/core/conjugator';
import { formatConjugationClassPt, formatPosPt } from '@/core/labels';
import { searchOfflineDictionary } from '@/core/japaneseText';
import { flushRomajiToHiragana } from '@/core/ime';
import { sfxEngine } from '@/core/sfx';
import { srsMasteryEngine } from '@/core/srsMastery';
import { ttsEngine } from '@/core/tts';
import { ALL_DIALOGUES } from '@/data/dialogues';
import { ALL_GRAMMAR_TEMPLATES } from '@/data/grammar';
import { CAMPAIGN_REGIONS } from '@/data/regions';
import { useGameStore } from '@/store/useGameStore';
import type { ConjugationForm } from '@/core/contracts';
import type { ConjugationClass, DictEntry, VerbAdjEntry } from '@/types/content';
import type { LogicalAction } from '@/types/input';
import type { SrsItemRecord } from '@/types/save';
import { DialoguesReader } from './DialoguesReader';
import { ImportTextReader } from './ImportTextReader';
import { KanjiStudio, type MasteryFilter } from './KanjiStudio';
import { WordPopupModal, type WordPopupTarget } from './WordPopupModal';

type ArchiveSubTab = 'words' | 'kanji' | 'grammar' | 'verbs' | 'dialogues' | 'import';

interface ArchiveTabProps {
  externalActionRef: React.MutableRefObject<((action: LogicalAction) => void) | null>;
}

const SUB_TABS: Array<{ id: ArchiveSubTab; label: string; icon: typeof BookOpen }> = [
  { id: 'words', label: 'Palavras & Dicionário', icon: BookOpen },
  { id: 'kanji', label: 'Kanjis (KanjiVG)', icon: Languages },
  { id: 'grammar', label: 'Gramática (156)', icon: BookMarked },
  { id: 'verbs', label: 'Verbos (1.006)', icon: Workflow },
  { id: 'dialogues', label: `Diálogos (${ALL_DIALOGUES.length})`, icon: MessageSquareText },
  { id: 'import', label: 'Importar Meu Texto', icon: FileText },
];

const VERB_CONJ_FORMS: ConjugationForm[] = [
  'masu',
  'masen',
  'mashita',
  'te',
  'ta',
  'nai',
  'potential',
  'volitional',
  'passive',
  'causative',
  'conditional_ba',
  'imperative',
];

const ADJ_CONJ_FORMS: ConjugationForm[] = [
  'masu',
  'masen',
  'mashita',
  'masendeshita',
  'nai',
  'ta',
  'nakatta',
  'te',
  'conditional_ba',
];

function matchesMastery(rec: SrsItemRecord | undefined, filter: MasteryFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'unseen') return !rec || !rec.seen;
  if (!rec || !rec.seen) return false;
  if (filter === 'mastered') return srsMasteryEngine.isMastered(rec);
  if (filter === 'leech') return srsMasteryEngine.isLeech(rec);
  return !srsMasteryEngine.isMastered(rec);
}

const PAGE_SIZE = 36;

export function ArchiveTab({ externalActionRef }: ArchiveTabProps) {
  const {
    vocab,
    kanji,
    verbs,
    srsMap,
    minedItems,
    settings,
    mineWordToNetwork,
    removeMinedWord,
  } = useGameStore();

  const [subTab, setSubTab] = useState<ArchiveSubTab>('words');
  const [popupTarget, setPopupTarget] = useState<WordPopupTarget | null>(null);
  const [popupMineCounter, setPopupMineCounter] = useState<number>(0);
  const [studioKanjiLiteral, setStudioKanjiLiteral] = useState<string | null>(null);
  const readerActionRef = useRef<((action: LogicalAction) => void) | null>(null);

  // --- Shared Filters for Words / Grammar / Verbs ---
  const [wordQuery, setWordQuery] = useState('');
  const [wordAct, setWordAct] = useState<0 | 1 | 2 | 3>(0);
  const [wordRegion, setWordRegion] = useState<string>('all');
  const [wordMastery, setWordMastery] = useState<MasteryFilter | 'mined'>('all');
  const [wordPage, setWordPage] = useState(0);
  const [dictSearchHits, setDictSearchHits] = useState<DictEntry[]>([]);
  const [dictSearching, setDictSearching] = useState(false);

  const [gramQuery, setGramQuery] = useState('');
  const [gramAct, setGramAct] = useState<0 | 1 | 2 | 3>(0);
  const [gramRegion, setGramRegion] = useState<string>('all');
  const [gramMastery, setGramMastery] = useState<MasteryFilter>('all');
  const [selectedGrammarId, setSelectedGrammarId] = useState<string>(
    ALL_GRAMMAR_TEMPLATES[0]?.id ?? 'gr-n5-01',
  );

  const [verbQuery, setVerbQuery] = useState('');
  const [verbAct, setVerbAct] = useState<0 | 1 | 2 | 3>(0);
  const [verbClass, setVerbClass] = useState<'all' | ConjugationClass | 'godan-ru'>('all');
  const [verbMastery, setVerbMastery] = useState<MasteryFilter>('all');
  const [verbPage, setVerbPage] = useState(0);
  const [selectedVerbId, setSelectedVerbId] = useState<string>(verbs[0]?.id ?? '');

  const regionById = useMemo(() => new Map(CAMPAIGN_REGIONS.map((r) => [r.id, r])), []);
  const minedExprSet = useMemo(() => new Set(minedItems.map((m) => m.expression)), [minedItems]);

  // Forward DualSense & Keyboard logical actions in Archive context (SPEC §7.2)
  useEffect(() => {
    externalActionRef.current = (action: LogicalAction) => {
      if (popupTarget) {
        if (action === 'CANCEL') {
          setPopupTarget(null);
          sfxEngine.play('ui_move');
        } else if (action === 'MINE_WORD') {
          setPopupMineCounter((c) => c + 1);
        } else if (action === 'REPEAT_AUDIO') {
          ttsEngine.speak(popupTarget.baseForm ?? popupTarget.surface, settings?.ttsRate ?? 0.85);
        }
        return;
      }

      if (subTab === 'dialogues' || subTab === 'import') {
        readerActionRef.current?.(action);
        return;
      }

      // On Codex sub-tabs (Palavras / Kanjis / Gramática / Verbos), △ cycles sub-tabs on DualSense
      if (action === 'TOGGLE_FURIGANA') {
        const idx = SUB_TABS.findIndex((t) => t.id === subTab);
        const next = SUB_TABS[(idx + 1) % SUB_TABS.length]!;
        setSubTab(next.id);
        sfxEngine.play('ui_move');
      }
    };
    return () => {
      externalActionRef.current = null;
    };
  }, [popupTarget, subTab, settings?.ttsRate, externalActionRef]);

  // Instant Offline JMdict (30k) search when typing in Words tab
  useEffect(() => {
    if (subTab !== 'words') return;
    const q = wordQuery.trim();
    if (q.length < 1) {
      setDictSearchHits([]);
      return;
    }
    let cancelled = false;
    setDictSearching(true);
    const timer = setTimeout(() => {
      void searchOfflineDictionary(q, 18)
        .then((hits) => {
          if (!cancelled) {
            setDictSearchHits(hits);
            setDictSearching(false);
          }
        })
        .catch(() => {
          if (!cancelled) setDictSearching(false);
        });
    }, 160);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [wordQuery, subTab]);

  // Filtered Words (3,520 JLPT N5-N3)
  const filteredWords = useMemo(() => {
    if (wordMastery === 'mined') return [];
    const rawQ = wordQuery.trim().toLowerCase();
    const hiraQ = /^[a-zA-Z'\-\s]+$/.test(rawQ) ? flushRomajiToHiragana(rawQ) : '';

    return vocab.filter((v) => {
      if (wordAct !== 0) {
        const expected = wordAct === 1 ? 5 : wordAct === 2 ? 4 : 3;
        if (v.jlpt !== expected) return false;
      }
      if (wordRegion !== 'all' && v.regionId !== wordRegion) return false;
      if (!matchesMastery(srsMap[v.id], wordMastery)) return false;

      if (!rawQ) return true;
      return (
        v.expression.includes(rawQ) ||
        v.reading.includes(rawQ) ||
        (hiraQ.length > 0 && v.reading.includes(hiraQ)) ||
        v.meaning.toLowerCase().includes(rawQ) ||
        v.meaningEn.toLowerCase().includes(rawQ)
      );
    });
  }, [vocab, wordQuery, wordAct, wordRegion, wordMastery, srsMap]);

  useEffect(() => {
    setWordPage(0);
  }, [wordQuery, wordAct, wordRegion, wordMastery]);

  const wordTotalPages = Math.max(1, Math.ceil(filteredWords.length / PAGE_SIZE));
  const pagedWords = useMemo(
    () => filteredWords.slice(wordPage * PAGE_SIZE, (wordPage + 1) * PAGE_SIZE),
    [filteredWords, wordPage],
  );

  // Filtered Grammar (156 structures)
  const filteredGrammar = useMemo(() => {
    const q = gramQuery.trim().toLowerCase();
    return ALL_GRAMMAR_TEMPLATES.filter((g) => {
      if (gramAct !== 0) {
        const expected = gramAct === 1 ? 5 : gramAct === 2 ? 4 : 3;
        if (g.jlpt !== expected) return false;
      }
      if (gramRegion !== 'all' && g.regionId !== gramRegion) return false;
      if (!matchesMastery(srsMap[g.id], gramMastery)) return false;
      if (!q) return true;
      return (
        g.pattern.toLowerCase().includes(q) ||
        g.title.toLowerCase().includes(q) ||
        g.explanationPt.toLowerCase().includes(q) ||
        g.prompt.includes(q) ||
        g.translationPt.toLowerCase().includes(q)
      );
    });
  }, [gramQuery, gramAct, gramRegion, gramMastery, srsMap]);

  const selectedGrammar = useMemo(
    () =>
      ALL_GRAMMAR_TEMPLATES.find((g) => g.id === selectedGrammarId) ??
      filteredGrammar[0] ??
      ALL_GRAMMAR_TEMPLATES[0],
    [selectedGrammarId, filteredGrammar],
  );

  // Filtered Verbs & Adjectives (1,006 entries)
  const filteredVerbs = useMemo(() => {
    const rawQ = verbQuery.trim().toLowerCase();
    const hiraQ = /^[a-zA-Z'\-\s]+$/.test(rawQ) ? flushRomajiToHiragana(rawQ) : '';
    return verbs.filter((vb) => {
      if (verbAct !== 0) {
        const expected = verbAct === 1 ? 5 : verbAct === 2 ? 4 : 3;
        if (vb.jlpt !== expected) return false;
      }
      if (verbClass === 'godan-ru') {
        if (!vb.isGodanRuException) return false;
      } else if (verbClass !== 'all' && vb.conjugationClass !== verbClass) {
        return false;
      }
      if (!matchesMastery(srsMap[vb.id], verbMastery)) return false;

      if (!rawQ) return true;
      return (
        vb.dictionaryForm.includes(rawQ) ||
        vb.reading.includes(rawQ) ||
        (hiraQ.length > 0 && vb.reading.includes(hiraQ)) ||
        vb.meaning.toLowerCase().includes(rawQ) ||
        vb.meaningEn.toLowerCase().includes(rawQ)
      );
    });
  }, [verbs, verbQuery, verbAct, verbClass, verbMastery, srsMap]);

  useEffect(() => {
    setVerbPage(0);
  }, [verbQuery, verbAct, verbClass, verbMastery]);

  const verbTotalPages = Math.max(1, Math.ceil(filteredVerbs.length / PAGE_SIZE));
  const pagedVerbs = useMemo(
    () => filteredVerbs.slice(verbPage * PAGE_SIZE, (verbPage + 1) * PAGE_SIZE),
    [filteredVerbs, verbPage],
  );

  const selectedVerb: VerbAdjEntry | undefined = useMemo(
    () => verbs.find((v) => v.id === selectedVerbId) ?? filteredVerbs[0] ?? verbs[0],
    [verbs, selectedVerbId, filteredVerbs],
  );

  const verbRegionsForSelect = useMemo(
    () => (wordAct === 0 ? CAMPAIGN_REGIONS : CAMPAIGN_REGIONS.filter((r) => r.act === wordAct)),
    [wordAct],
  );
  const gramRegionsForSelect = useMemo(
    () => (gramAct === 0 ? CAMPAIGN_REGIONS : CAMPAIGN_REGIONS.filter((r) => r.act === gramAct)),
    [gramAct],
  );

  return (
    <div className="space-y-4">
      {/* Header & 6 Sub-Tabs (SPEC §6.4) */}
      <div className="rounded-panel border border-border-primary bg-bg-surface p-3.5 shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold tracking-wider text-ink-accent">
              ARQUIVO // CODEX, ESTÚDIO KANJIVG, LEITOR &amp; MINERAÇÃO OFFLINE
            </h2>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              {vocab.length} palavras JLPT · 30.000 verbetes JMdict · {kanji.length} kanjis SVG ·{' '}
              {ALL_GRAMMAR_TEMPLATES.length} estruturas gramaticais · {ALL_DIALOGUES.length}{' '}
              diálogos
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setSubTab('words');
              setWordMastery('mined');
              sfxEngine.play('ui_move');
            }}
            className="inline-flex items-center gap-1.5 rounded-control border border-ink-warn bg-ink-warn/15 px-3 py-1.5 text-xs font-bold text-ink-warn hover:bg-ink-warn/25"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Minha Rede / Eco Pessoal ({minedItems.length})</span>
          </button>
        </div>

        <nav className="mt-3 flex flex-wrap gap-1.5" aria-label="Sub-abas do Arquivo">
          {SUB_TABS.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSubTab(t.id);
                  sfxEngine.play('ui_move');
                }}
                className={`inline-flex items-center gap-1.5 rounded-control border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'border-ink-accent bg-ink-accent/15 text-ink-accent'
                    : 'border-border-primary bg-bg-app text-ink-secondary hover:border-border-strong hover:text-ink-primary'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* ===================== SUB-TAB 1: PALAVRAS & DICIONÁRIO OFFLINE ===================== */}
      {subTab === 'words' && (
        <div className="space-y-4">
          <div className="rounded-panel border border-border-primary bg-bg-surface p-3 shadow-panel">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-ink-muted" />
                <input
                  type="text"
                  value={wordQuery}
                  onChange={(e) => setWordQuery(e.target.value)}
                  placeholder="Buscar JP, kana, romaji, PT ou EN..."
                  className="w-full rounded-control border border-border-primary bg-bg-app py-1.5 pl-8 pr-3 text-xs text-ink-primary placeholder:text-ink-muted focus:border-ink-accent focus:outline-none"
                />
              </div>

              <select
                value={wordAct}
                onChange={(e) => {
                  setWordAct(Number(e.target.value) as 0 | 1 | 2 | 3);
                  setWordRegion('all');
                }}
                className="rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-xs text-ink-primary"
              >
                <option value={0}>Todos os Atos (3.520 palavras)</option>
                <option value={1}>Ato I · JLPT N5</option>
                <option value={2}>Ato II · JLPT N4</option>
                <option value={3}>Ato III · JLPT N3</option>
              </select>

              <select
                value={wordRegion}
                onChange={(e) => setWordRegion(e.target.value)}
                className="rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-xs text-ink-primary"
              >
                <option value="all">Todas as Regiões</option>
                {verbRegionsForSelect.map((r) => (
                  <option key={r.id} value={r.id}>
                    {String(r.number).padStart(2, '0')} · {r.name}
                  </option>
                ))}
              </select>

              <select
                value={wordMastery}
                onChange={(e) => setWordMastery(e.target.value as MasteryFilter | 'mined')}
                className="rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-xs text-ink-primary"
              >
                <option value="all">Maestria: Todos</option>
                <option value="mined">★ Minerados / Eco Pessoal ({minedItems.length})</option>
                <option value="unseen">Não vistos</option>
                <option value="learning">Em treino (Caixas 0–5)</option>
                <option value="mastered">Dominados (Caixa 6+)</option>
                <option value="leech">Instáveis (Leeches)</option>
              </select>
            </div>
          </div>

          {/* Mined / Personal Echo专用 View */}
          {wordMastery === 'mined' ? (
            <div className="rounded-panel border border-ink-warn/50 bg-bg-surface p-4 shadow-panel">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-ink-warn">
                    MINHA REDE // ITENS MINERADOS (ECO PESSOAL &amp; SRS)
                  </h3>
                  <p className="text-xs text-ink-secondary">
                    Todas as palavras extraídas nos Diálogos, em Importar Meu Texto ou no Dicionário entram automaticamente nas Cartas de Eco Pessoal e na fila SRS do Dojo.
                  </p>
                </div>
              </div>

              {minedItems.length === 0 ? (
                <div className="mt-4 rounded border border-border-subtle bg-bg-app p-6 text-center text-xs text-ink-muted">
                  Você ainda não extraiu nenhuma palavra. Abra a aba <strong>Diálogos</strong> ou{' '}
                  <strong>Importar Meu Texto</strong>, clique em qualquer termo e aperte{' '}
                  <strong>Extrair para minha Rede</strong>!
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                  {minedItems.map((m) => {
                    const rec = srsMap[m.id];
                    return (
                      <div
                        key={m.id}
                        className="rounded-control border border-border-primary bg-bg-app p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setPopupTarget({
                                surface: m.expression,
                                reading: m.reading,
                                baseForm: m.expression,
                                sourceSentence: m.sourceSentence,
                                sourceTitle: m.sourceTitle,
                              })
                            }
                            className="text-left hover:text-ink-accent"
                          >
                            <div className="jp-text text-base font-bold text-ink-warn">
                              {m.expression}{' '}
                              <span className="text-xs font-normal text-ink-secondary">
                                ({m.reading})
                              </span>
                            </div>
                            <div className="mt-0.5 text-ink-primary">{m.meaning}</div>
                          </button>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => ttsEngine.speak(m.expression, settings?.ttsRate ?? 0.85)}
                              className="rounded border border-border-primary p-1 text-ink-secondary hover:border-ink-accent hover:text-ink-accent"
                            >
                              <Volume2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void removeMinedWord(m.id)}
                              className="rounded border border-border-primary p-1 text-ink-muted hover:border-ink-danger hover:text-ink-danger"
                              title="Remover da Minha Rede"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {m.sourceSentence && (
                          <div className="jp-text mt-2 truncate rounded bg-bg-surface px-2 py-1 text-[11px] text-ink-secondary">
                            「{m.sourceSentence}」
                          </div>
                        )}

                        <div className="mt-2 flex items-center justify-between text-[10px] text-ink-muted">
                          <span>{m.sourceTitle ?? 'Mineração Offline'}</span>
                          <span className="font-bold text-ink-accent">
                            SRS Caixa {rec?.box ?? 0}/9 ({rec?.masteryPct ?? 0}%)
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Live 30,000-entry Offline JMdict Hits when searching */}
              {wordQuery.trim().length > 0 && (
                <div className="rounded-panel border border-ink-accent/40 bg-bg-surface p-3.5 shadow-panel">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-ink-accent">
                      DICIONÁRIO OFFLINE JMdict (30.000 verbetes){' '}
                      {dictSearching ? '· Buscando...' : `· ${dictSearchHits.length} resultados`}
                    </span>
                    <span className="text-[10px] text-ink-muted">
                      Suporta busca por kanji, kana, romaji e desinflexão
                    </span>
                  </div>
                  {dictSearchHits.length > 0 && (
                    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {dictSearchHits.slice(0, 9).map((d) => {
                        const expr = d.k[0] ?? d.r[0] ?? '';
                        const reading = d.r[0] ?? expr;
                        const isMined = minedExprSet.has(expr);
                        return (
                          <div
                            key={d.id}
                            className="flex items-start justify-between gap-2 rounded border border-border-primary bg-bg-app p-2.5 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setPopupTarget({
                                  surface: expr,
                                  reading,
                                  baseForm: expr,
                                  sourceTitle: 'Dicionário Offline JMdict',
                                })
                              }
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="jp-text truncate font-bold text-ink-accent">
                                {expr}{' '}
                                {d.k[0] && d.r[0] && (
                                  <span className="text-[11px] font-normal text-ink-secondary">
                                    ({reading})
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[11px] text-ink-primary">{d.m}</div>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                void mineWordToNetwork({
                                  expression: expr,
                                  reading,
                                  meaning: d.m,
                                  jmdictId: d.id,
                                  sourceTitle: 'Dicionário Offline JMdict',
                                })
                              }
                              className={`shrink-0 rounded border px-1.5 py-1 text-[10px] font-bold ${
                                isMined
                                  ? 'border-ink-warn bg-ink-warn/20 text-ink-warn'
                                  : 'border-border-primary text-ink-secondary hover:border-ink-accent hover:text-ink-accent'
                              }`}
                              title="Extrair para Minha Rede (SRS + Eco Pessoal)"
                            >
                              <Pickaxe className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Campaign Vocabulary List (3,520) */}
              <div className="rounded-panel border border-border-primary bg-bg-surface p-3.5 shadow-panel">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                  <span>
                    Vocabulário da Campanha:{' '}
                    <strong className="text-ink-accent">{filteredWords.length}</strong> palavras
                  </span>
                  {wordTotalPages > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={wordPage === 0}
                        onClick={() => setWordPage((p) => Math.max(0, p - 1))}
                        className="rounded border border-border-primary bg-bg-app p-1 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <span>
                        Pág. {wordPage + 1}/{wordTotalPages}
                      </span>
                      <button
                        type="button"
                        disabled={wordPage + 1 >= wordTotalPages}
                        onClick={() => setWordPage((p) => Math.min(wordTotalPages - 1, p + 1))}
                        className="rounded border border-border-primary bg-bg-app p-1 disabled:opacity-40"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {pagedWords.length === 0 ? (
                  <div className="py-8 text-center text-xs text-ink-muted">
                    Nenhuma palavra da campanha encontrada para este filtro.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {pagedWords.map((v) => {
                      const rec = srsMap[v.id];
                      const isMined = minedExprSet.has(v.expression);
                      const reg = regionById.get(v.regionId);
                      return (
                        <div
                          key={v.id}
                          className="flex flex-col justify-between rounded-control border border-border-primary bg-bg-app p-2.5 text-xs transition hover:border-border-strong"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setPopupTarget({
                                  surface: v.expression,
                                  reading: v.reading,
                                  baseForm: v.expression,
                                  sourceTitle: reg ? `Região ${reg.number} · ${reg.name}` : 'Codex',
                                })
                              }
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="jp-text truncate text-sm font-bold text-ink-accent">
                                {v.expression}
                              </div>
                              <div className="jp-text text-[11px] text-ink-secondary">
                                {v.reading}
                              </div>
                            </button>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  ttsEngine.speak(v.expression, settings?.ttsRate ?? 0.85)
                                }
                                className="rounded border border-border-primary p-1 text-ink-secondary hover:border-ink-accent hover:text-ink-accent"
                                title="Ouvir pronúncia"
                              >
                                <Volume2 className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void mineWordToNetwork({
                                    expression: v.expression,
                                    reading: v.reading,
                                    meaning: v.meaning,
                                    jmdictId: v.jmdictId,
                                    sourceTitle: reg ? `Região ${reg.number} · ${reg.name}` : 'Codex',
                                  })
                                }
                                className={`rounded border p-1 ${
                                  isMined
                                    ? 'border-ink-warn bg-ink-warn/20 text-ink-warn'
                                    : 'border-border-primary text-ink-secondary hover:border-ink-warn hover:text-ink-warn'
                                }`}
                                title="Extrair para Minha Rede (Eco Pessoal)"
                              >
                                <Pickaxe className="h-3 w-3" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-1.5 flex items-center gap-1.5 text-ink-primary">
                            <span className="truncate">{v.meaning}</span>
                            {v.meaningLang === 'en' && (settings?.showEnBadge ?? true) && (
                              <span className="shrink-0 rounded border border-ink-warn/60 px-1 text-[9px] font-bold text-ink-warn">
                                EN
                              </span>
                            )}
                          </div>

                          <div className="mt-2 flex items-center justify-between text-[10px] text-ink-muted">
                            <span>
                              N{v.jlpt} · {formatPosPt(v.pos)} · {reg ? `R${reg.number}` : v.regionId}
                            </span>
                            <span className={rec?.seen ? 'font-bold text-ink-accent' : ''}>
                              {rec?.seen ? `C${rec.box} · ${rec.masteryPct}%` : 'Não visto'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ===================== SUB-TAB 2: ESTÚDIO DE KANJI (KANJIVG + CANVAS) ===================== */}
      {subTab === 'kanji' && (
        <KanjiStudio
          initialLiteral={studioKanjiLiteral}
          onOpenWordPopup={(target) => setPopupTarget(target)}
        />
      )}

      {/* ===================== SUB-TAB 3: GRAMÁTICA PROGRESSIVA (156 ESTRUTURAS) ===================== */}
      {subTab === 'grammar' && (
        <div className="space-y-4">
          <div className="rounded-panel border border-border-primary bg-bg-surface p-3 shadow-panel">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                value={gramQuery}
                onChange={(e) => setGramQuery(e.target.value)}
                placeholder="Buscar padrão (ex.: わけだ, ておく, ために)..."
                className="rounded-control border border-border-primary bg-bg-app px-3 py-1.5 text-xs text-ink-primary placeholder:text-ink-muted focus:border-ink-accent focus:outline-none"
              />
              <select
                value={gramAct}
                onChange={(e) => {
                  setGramAct(Number(e.target.value) as 0 | 1 | 2 | 3);
                  setGramRegion('all');
                }}
                className="rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-xs text-ink-primary"
              >
                <option value={0}>Todos os Atos ({ALL_GRAMMAR_TEMPLATES.length})</option>
                <option value={1}>Ato I · JLPT N5 (52)</option>
                <option value={2}>Ato II · JLPT N4 (52)</option>
                <option value={3}>Ato III · JLPT N3 (52)</option>
              </select>
              <select
                value={gramRegion}
                onChange={(e) => setGramRegion(e.target.value)}
                className="rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-xs text-ink-primary"
              >
                <option value="all">Todas as 36 Regiões</option>
                {gramRegionsForSelect.map((r) => (
                  <option key={r.id} value={r.id}>
                    {String(r.number).padStart(2, '0')} · {r.name}
                  </option>
                ))}
              </select>
              <select
                value={gramMastery}
                onChange={(e) => setGramMastery(e.target.value as MasteryFilter)}
                className="rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-xs text-ink-primary"
              >
                <option value="all">Maestria: Todos</option>
                <option value="unseen">Não vistos</option>
                <option value="learning">Em treino</option>
                <option value="mastered">Dominados</option>
                <option value="leech">Instáveis</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <aside className="max-h-[580px] space-y-1.5 overflow-y-auto rounded-panel border border-border-primary bg-bg-surface p-2.5 shadow-panel lg:col-span-5">
              {filteredGrammar.map((g) => {
                const active = selectedGrammar?.id === g.id;
                const rec = srsMap[g.id];
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setSelectedGrammarId(g.id);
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
                        N{g.jlpt} · {regionById.get(g.regionId)?.name ?? g.regionId}
                      </span>
                      <span className="text-ink-muted">
                        {rec?.seen ? `C${rec.box} (${rec.masteryPct}%)` : 'Novo'}
                      </span>
                    </div>
                    <div className="jp-text mt-0.5 font-bold text-ink-primary">{g.pattern}</div>
                    <div className="truncate text-[11px] text-ink-secondary">{g.title}</div>
                  </button>
                );
              })}
            </aside>

            {selectedGrammar && (
              <section className="space-y-4 rounded-panel border border-border-strong bg-bg-surface p-5 shadow-panel lg:col-span-7">
                <div className="flex items-start justify-between gap-2 border-b border-border-primary pb-3">
                  <div>
                    <div className="text-[10px] font-bold text-ink-accent">
                      JLPT N{selectedGrammar.jlpt} ·{' '}
                      {regionById.get(selectedGrammar.regionId)?.name ?? selectedGrammar.regionId}
                    </div>
                    <h3 className="jp-text mt-1 text-xl font-bold text-ink-primary">
                      {selectedGrammar.pattern}
                    </h3>
                    <div className="text-xs font-semibold text-ink-secondary">
                      {selectedGrammar.title}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      ttsEngine.speak(
                        selectedGrammar.prompt.replace('___', selectedGrammar.answer),
                        settings?.ttsRate ?? 0.85,
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-control border border-ink-accent bg-ink-accent/15 px-3 py-1.5 text-xs font-bold text-ink-accent"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Ouvir Exemplo</span>
                  </button>
                </div>

                <div className="rounded border border-border-subtle bg-bg-app p-3 text-xs leading-relaxed text-ink-primary">
                  <div className="text-[10px] font-bold uppercase text-ink-muted">
                    Explicação em PT-BR
                  </div>
                  <p className="mt-1">{selectedGrammar.explanationPt}</p>
                </div>

                <div className="rounded border border-ink-accent/50 bg-bg-app p-3.5">
                  <div className="text-[10px] font-bold uppercase text-ink-muted">
                    Exemplo Curado em Contexto
                  </div>
                  <div className="jp-text mt-1.5 text-lg text-ink-primary">
                    {selectedGrammar.prompt.split('___')[0]}
                    <span className="mx-1 rounded bg-ink-accent/20 px-1.5 py-0.5 font-bold text-ink-accent">
                      {selectedGrammar.answer}
                    </span>
                    {selectedGrammar.prompt.split('___')[1]}
                  </div>
                  <div className="mt-1 text-xs text-ink-secondary">
                    {selectedGrammar.translationPt}
                  </div>
                  <div className="mt-2 border-t border-border-subtle pt-2 text-[11px] text-ink-accent">
                    ✓ {selectedGrammar.whyRight}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase text-ink-muted">
                    Comparação &amp; Erros Comuns Evitados
                  </div>
                  {selectedGrammar.distractors.map((d) => (
                    <div
                      key={d}
                      className="rounded border border-border-subtle bg-bg-app px-3 py-2 text-xs"
                    >
                      <span className="jp-text font-bold text-ink-danger">✕ 「{d}」:</span>{' '}
                      <span className="text-ink-secondary">
                        {selectedGrammar.whyWrongByOption[d]}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 4: VERBOS & ADJETIVOS (TABELA CONJUGADA) ===================== */}
      {subTab === 'verbs' && (
        <div className="space-y-4">
          <div className="rounded-panel border border-border-primary bg-bg-surface p-3 shadow-panel">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                value={verbQuery}
                onChange={(e) => setVerbQuery(e.target.value)}
                placeholder="Buscar verbo/adjetivo (JP, kana, romaji, PT)..."
                className="rounded-control border border-border-primary bg-bg-app px-3 py-1.5 text-xs text-ink-primary placeholder:text-ink-muted focus:border-ink-accent focus:outline-none"
              />
              <select
                value={verbAct}
                onChange={(e) => setVerbAct(Number(e.target.value) as 0 | 1 | 2 | 3)}
                className="rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-xs text-ink-primary"
              >
                <option value={0}>Todos os Atos ({verbs.length})</option>
                <option value={1}>Ato I · JLPT N5</option>
                <option value={2}>Ato II · JLPT N4</option>
                <option value={3}>Ato III · JLPT N3</option>
              </select>
              <select
                value={verbClass}
                onChange={(e) =>
                  setVerbClass(e.target.value as 'all' | ConjugationClass | 'godan-ru')
                }
                className="rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-xs text-ink-primary"
              >
                <option value="all">Todas as Classes</option>
                <option value="godan">Godan (五段)</option>
                <option value="godan-ru">★ Exceções Godan -る (145)</option>
                <option value="ichidan">Ichidan (一段)</option>
                <option value="suru">Compostos する</option>
                <option value="kuru">Irregular 来る</option>
                <option value="i-adj">Adjetivo い</option>
                <option value="na-adj">Adjetivo な</option>
              </select>
              <select
                value={verbMastery}
                onChange={(e) => setVerbMastery(e.target.value as MasteryFilter)}
                className="rounded-control border border-border-primary bg-bg-app px-2.5 py-1.5 text-xs text-ink-primary"
              >
                <option value="all">Maestria: Todos</option>
                <option value="unseen">Não vistos</option>
                <option value="learning">Em treino</option>
                <option value="mastered">Dominados</option>
                <option value="leech">Instáveis</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Verb Selector List */}
            <aside className="space-y-2 rounded-panel border border-border-primary bg-bg-surface p-3 shadow-panel lg:col-span-5">
              <div className="flex items-center justify-between text-[11px] text-ink-muted">
                <span>{filteredVerbs.length} entradas</span>
                {verbTotalPages > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={verbPage === 0}
                      onClick={() => setVerbPage((p) => Math.max(0, p - 1))}
                      className="rounded border border-border-primary bg-bg-app p-1 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3 w-3" />
                    </button>
                    <span>
                      {verbPage + 1}/{verbTotalPages}
                    </span>
                    <button
                      type="button"
                      disabled={verbPage + 1 >= verbTotalPages}
                      onClick={() => setVerbPage((p) => Math.min(verbTotalPages - 1, p + 1))}
                      className="rounded border border-border-primary bg-bg-app p-1 disabled:opacity-40"
                    >
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>

              <div className="max-h-[520px] space-y-1.5 overflow-y-auto">
                {pagedVerbs.map((vb) => {
                  const active = selectedVerb?.id === vb.id;
                  return (
                    <button
                      key={vb.id}
                      type="button"
                      onClick={() => {
                        setSelectedVerbId(vb.id);
                        sfxEngine.play('ui_move');
                      }}
                      className={`w-full rounded-control border p-2 text-left text-xs transition ${
                        active
                          ? 'border-ink-accent bg-ink-accent/15'
                          : 'border-border-primary bg-bg-app hover:border-border-strong'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="jp-text font-bold text-ink-accent">
                          {vb.dictionaryForm}{' '}
                          <span className="font-normal text-ink-secondary">({vb.reading})</span>
                        </span>
                        <span className="text-[10px] text-ink-muted">
                          {formatConjugationClassPt(vb.conjugationClass, vb.isGodanRuException)} · N{vb.jlpt}
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-ink-primary">{vb.meaning}</div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Real-Time Conjugation Table */}
            {selectedVerb && (
              <section className="space-y-3 rounded-panel border border-border-strong bg-bg-surface p-5 shadow-panel lg:col-span-7">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border-primary pb-3">
                  <div>
                    <div className="flex items-center gap-2 text-[10px]">
                      <span className="rounded border border-ink-accent bg-ink-accent/15 px-1.5 py-0.5 font-bold text-ink-accent">
                        {formatConjugationClassPt(selectedVerb.conjugationClass, selectedVerb.isGodanRuException).toUpperCase()}
                      </span>
                      {selectedVerb.isGodanRuException && (
                        <span className="rounded border border-ink-warn bg-ink-warn/15 px-1.5 py-0.5 font-bold text-ink-warn">
                          EXCEÇÃO GODAN -る
                        </span>
                      )}
                      <span className="text-ink-muted">JLPT N{selectedVerb.jlpt}</span>
                    </div>
                    <h3 className="jp-text mt-1 text-2xl font-bold text-ink-primary">
                      {selectedVerb.dictionaryForm}{' '}
                      <span className="text-sm font-normal text-ink-secondary">
                        【{selectedVerb.reading}】
                      </span>
                    </h3>
                    <div className="text-xs text-ink-secondary">{selectedVerb.meaning}</div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setPopupTarget({
                        surface: selectedVerb.dictionaryForm,
                        reading: selectedVerb.reading,
                        baseForm: selectedVerb.dictionaryForm,
                        sourceTitle: 'Tabela de Verbos',
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-control border border-ink-warn bg-ink-warn/15 px-2.5 py-1.5 text-xs font-bold text-ink-warn"
                  >
                    <Pickaxe className="h-3.5 w-3.5" />
                    <span>Dicionário / Minerar</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(selectedVerb.conjugationClass === 'i-adj' ||
                  selectedVerb.conjugationClass === 'na-adj'
                    ? ADJ_CONJ_FORMS
                    : VERB_CONJ_FORMS
                  ).map((form) => {
                    const result = conjugator.conjugate(selectedVerb, form);
                    return (
                      <div
                        key={form}
                        className="flex items-center justify-between gap-2 rounded border border-border-primary bg-bg-app px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="text-[10px] text-ink-muted">
                            {CONJUGATION_FORM_LABELS_PT[form]}
                          </div>
                          <div className="jp-text mt-0.5 text-sm font-bold text-ink-accent">
                            {result}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => ttsEngine.speak(result, settings?.ttsRate ?? 0.85)}
                          className="rounded border border-border-primary p-1 text-ink-secondary hover:border-ink-accent hover:text-ink-accent"
                          title={`Ouvir ${result}`}
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 5: LEITOR DE DIÁLOGOS (60 CENAS) ===================== */}
      {subTab === 'dialogues' && (
        <DialoguesReader
          onOpenWordPopup={(target) => setPopupTarget(target)}
          readerActionRef={readerActionRef}
        />
      )}

      {/* ===================== SUB-TAB 6: IMPORTAR MEU TEXTO ===================== */}
      {subTab === 'import' && (
        <ImportTextReader
          onOpenWordPopup={(target) => setPopupTarget(target)}
          readerActionRef={readerActionRef}
        />
      )}

      {/* Offline Popup Dictionary & 1-Click Mining Modal */}
      <WordPopupModal
        target={popupTarget}
        onClose={() => setPopupTarget(null)}
        onOpenKanjiInStudio={(lit) => {
          setStudioKanjiLiteral(lit);
          setSubTab('kanji');
        }}
        mineSignalCounter={popupMineCounter}
      />
    </div>
  );
}
