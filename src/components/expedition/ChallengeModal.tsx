import { useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  Delete,
  Eye,
  EyeOff,
  Keyboard,
  Send,
  Volume2,
  XCircle,
} from 'lucide-react';
import { ControlPrompt, PsButtonIcon, type PsIconKind } from '@/components/icons/DualSenseIcons';
import { checkTypedAnswer, imeEngine } from '@/core/ime';
import { formatQuizModePt } from '@/core/labels';
import { BOX_MASTERY_PCT } from '@/core/srsMastery';
import { ttsEngine } from '@/core/tts';
import { useAppStore } from '@/store/useAppStore';
import { useGameStore } from '@/store/useGameStore';
import type { LogicalAction } from '@/types/input';

interface ChallengeModalProps {
  externalActionRef: React.MutableRefObject<((action: LogicalAction) => void) | null>;
}

const FACE_ICONS: PsIconKind[] = ['triangle', 'square', 'circle', 'cross'];

export function ChallengeModal({ externalActionRef }: ChallengeModalProps) {
  const inputMode = useAppStore((s) => s.inputMode);
  const {
    activeChallenge,
    battle,
    settings,
    srsMap,
    submitChallengeAnswer,
    continueAfterChallenge,
    cancelActiveChallenge,
    toggleChallengeFurigana,
    quarantineActiveQuestion,
  } = useGameStore();

  const [jrpgFocusIdx, setJrpgFocusIdx] = useState(0);
  const [selectedBlocks, setSelectedBlocks] = useState<number[]>([]);
  const [blockCursor, setBlockCursor] = useState(0);
  const [typedInput, setTypedInput] = useState('');
  const [forceKanaBlocks, setForceKanaBlocks] = useState(false);
  const [showCancelWarn, setShowCancelWarn] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);

  const q = activeChallenge?.question;
  const quizLayout = settings?.gamepadQuizLayout ?? 'face-buttons';
  const ttsRate = settings?.ttsRate ?? 0.85;
  const showEnBadge = settings?.showEnBadge ?? true;

  // Reset local interactive state when a new question opens
  useEffect(() => {
    setJrpgFocusIdx(0);
    setSelectedBlocks([]);
    setBlockCursor(0);
    setTypedInput('');
    setShowCancelWarn(false);
    setForceKanaBlocks(inputMode === 'gamepad');
    if (q?.mode === 'type' && inputMode === 'keyboard') {
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [q?.id, q?.mode, inputMode]);

  if (!activeChallenge || !q) return null;

  const isMultipleChoice = Boolean(q.options && q.options.length === 4);
  const isAssemble = q.mode === 'assemble';
  const isType = q.mode === 'type';
  const useKanaBlocks = isType && (inputMode === 'gamepad' || forceKanaBlocks);
  const fogLocked = Boolean(battle?.enemyFogFurigana && !activeChallenge.answered);

  // Determine whether Furigana is visible under 3 modes: all | unmastered | off
  const itemSrs = srsMap[q.itemId];
  const isMastered = Boolean(itemSrs && itemSrs.box >= 6);
  const baseFurigana =
    settings?.furiganaMode === 'all'
      ? true
      : settings?.furiganaMode === 'off'
        ? false
        : !isMastered;
  const showFurigana = fogLocked
    ? false
    : activeChallenge.furiganaOverride !== null
      ? activeChallenge.furiganaOverride
      : baseFurigana;

  const playAudio = () => {
    const text = q.promptAudioText ?? q.promptReading ?? q.correctAnswer;
    if (text) ttsEngine.speak(text, ttsRate);
  };

  const handleSelectOption = (idx: number) => {
    if (activeChallenge.answered || !q.options?.[idx]) return;
    const opt = q.options[idx]!;
    void submitChallengeAnswer(opt.isCorrect, opt.label);
  };

  const handleSubmitAssemble = () => {
    if (activeChallenge.answered || !q.assembleTokens) return;
    const built = selectedBlocks.map((i) => q.assembleTokens![i] ?? '').join('');
    const ok = built === q.correctAnswer;
    void submitChallengeAnswer(ok, built || '(vazio)');
  };

  const handleSubmitType = () => {
    if (activeChallenge.answered) return;
    const candidate = useKanaBlocks
      ? selectedBlocks.map((i) => q.assembleTokens?.[i] ?? '').join('')
      : typedInput;
    const ok = checkTypedAnswer(candidate, q.acceptedAnswers ?? [q.correctAnswer]);
    void submitChallengeAnswer(ok, candidate.trim() || '(vazio)');
  };

  const findNextUnusedBlock = (fromIdx: number, delta: number, usedList: number[], total: number): number => {
    if (total <= 0) return 0;
    const step = delta >= 0 ? 1 : -1;
    let candidate = ((fromIdx + delta) % total + total) % total;
    for (let tries = 0; tries < total; tries++) {
      if (!usedList.includes(candidate)) return candidate;
      candidate = ((candidate + step) % total + total) % total;
    }
    return fromIdx;
  };

  const toggleBlockIndex = (idx: number) => {
    if (activeChallenge.answered) return;
    const total = q.assembleTokens?.length ?? 0;
    if (selectedBlocks.includes(idx)) {
      setSelectedBlocks((prev) => prev.filter((x) => x !== idx));
      setBlockCursor(idx);
    } else {
      const nextSelected = [...selectedBlocks, idx];
      setSelectedBlocks(nextSelected);
      if (total > 0) {
        setBlockCursor(findNextUnusedBlock(idx, 1, nextSelected, total));
      }
    }
  };

  // Register live DualSense + Keyboard action handler for this modal
  externalActionRef.current = (action: LogicalAction) => {
    if (action === 'REPEAT_AUDIO') {
      playAudio();
      return;
    }
    if (action === 'TOGGLE_FURIGANA') {
      toggleChallengeFurigana();
      return;
    }

    if (activeChallenge.answered) {
      if (action === 'CONFIRM' || action === 'ANSWER_4') {
        void continueAfterChallenge();
      }
      return;
    }

    if (action === 'CANCEL') {
      if (isAssemble || useKanaBlocks) {
        if (selectedBlocks.length > 0) {
          setSelectedBlocks((prev) => prev.slice(0, -1));
          return;
        }
      }
      if (showCancelWarn) {
        cancelActiveChallenge();
      } else {
        setShowCancelWarn(true);
      }
      return;
    }

    // Multiple-choice actions
    if (isMultipleChoice) {
      if (action === 'ANSWER_1') handleSelectOption(0);
      else if (action === 'ANSWER_2') handleSelectOption(1);
      else if (action === 'ANSWER_3') handleSelectOption(2);
      else if (action === 'ANSWER_4') handleSelectOption(3);
      else if (action === 'NAV_UP' || action === 'NAV_LEFT') {
        setJrpgFocusIdx((p) => (p + 3) % 4);
      } else if (action === 'NAV_DOWN' || action === 'NAV_RIGHT') {
        setJrpgFocusIdx((p) => (p + 1) % 4);
      } else if (action === 'CONFIRM') {
        handleSelectOption(jrpgFocusIdx);
      }
      return;
    }

    // Assemble & DualSense Kana Blocks navigation (skips already-used blocks & supports 4-col row jumps)
    if (isAssemble || useKanaBlocks) {
      const len = q.assembleTokens?.length ?? 0;
      if (len === 0) return;
      const rowStep = useKanaBlocks ? 4 : 1;
      if (action === 'NAV_RIGHT') {
        setBlockCursor((p) => findNextUnusedBlock(p, 1, selectedBlocks, len));
      } else if (action === 'NAV_LEFT') {
        setBlockCursor((p) => findNextUnusedBlock(p, -1, selectedBlocks, len));
      } else if (action === 'NAV_DOWN') {
        setBlockCursor((p) => findNextUnusedBlock(p, rowStep, selectedBlocks, len));
      } else if (action === 'NAV_UP') {
        setBlockCursor((p) => findNextUnusedBlock(p, -rowStep, selectedBlocks, len));
      } else if (action === 'CONFIRM') {
        if (!selectedBlocks.includes(blockCursor)) {
          toggleBlockIndex(blockCursor);
        }
      } else if (action === 'END_TURN' && selectedBlocks.length > 0) {
        // R1 submits in assemble/type DualSense mode (SPEC §7.2)
        if (isAssemble) handleSubmitAssemble();
        else handleSubmitType();
      }
    }
  };

  const renderOptionCard = (idx: number, compactDiamond = false) => {
    const opt = q.options?.[idx];
    if (!opt) return null;

    const isChosen = activeChallenge.chosenLabel === opt.label;
    const isFocused = !activeChallenge.answered && quizLayout === 'jrpg-menu' && jrpgFocusIdx === idx;

    let style = 'border-border-primary bg-bg-elevated hover:border-border-strong';
    if (activeChallenge.answered) {
      if (opt.isCorrect) style = 'border-ink-accent bg-ink-accent/15 text-ink-accent';
      else if (isChosen) style = 'border-ink-danger bg-ink-danger/15 text-ink-danger';
      else style = 'border-border-subtle bg-bg-app/60 opacity-60';
    }

    return (
      <button
        key={opt.id}
        type="button"
        disabled={activeChallenge.answered}
        data-gamepad-focused={isFocused ? 'true' : undefined}
        onClick={() => handleSelectOption(idx)}
        className={`flex w-full items-center justify-between gap-3 rounded-card border px-3.5 py-3 text-left transition ${style} ${
          compactDiamond ? 'min-h-[64px]' : ''
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {inputMode === 'gamepad' && quizLayout === 'face-buttons' ? (
            <PsButtonIcon icon={FACE_ICONS[idx]!} size={22} />
          ) : (
            <kbd className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-border-strong bg-bg-app text-xs font-bold text-ink-accent">
              {idx + 1}
            </kbd>
          )}
          <div className="min-w-0">
            <div className="jp-text break-words text-sm font-semibold text-ink-primary">
              {opt.sublabel && showFurigana && opt.label !== opt.sublabel ? (
                <ruby>
                  {opt.label}
                  <rt>{opt.sublabel}</rt>
                </ruby>
              ) : (
                opt.label
              )}
            </div>
          </div>
        </div>
        {showEnBadge && opt.meaningLang === 'en' && (
          <span className="shrink-0 rounded border border-ink-warn/60 px-1.5 py-0.5 text-[9px] font-bold text-ink-warn">
            EN
          </span>
        )}
      </button>
    );
  };

  const grammarWrongDetail =
    activeChallenge.answered &&
    !activeChallenge.isCorrect &&
    activeChallenge.chosenLabel &&
    q.whyWrongByOption?.[activeChallenge.chosenLabel];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Desafio da Carta"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-panel border border-border-strong bg-bg-surface shadow-panel">
        {/* Card Challenge Header */}
        <div className="kd-win95-titlebar flex flex-wrap items-center justify-between gap-2 border-b border-border-primary bg-bg-elevated px-4 py-3">
          <div className="kd-titlebar-text flex items-center gap-2">
            <span className="rounded border border-ink-accent/60 bg-bg-app px-2 py-0.5 text-[10px] font-bold uppercase text-ink-accent">
              {activeChallenge.card.name}
              {activeChallenge.upgradeLevel > 0 ? ` +${activeChallenge.upgradeLevel}` : ''}
            </span>
            <span className="text-[11px] uppercase text-ink-secondary">
              MODO: {formatQuizModePt(q.mode)} · JLPT N{q.jlpt || '5'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={playAudio}
              className="inline-flex items-center gap-1 rounded-control border border-border-primary bg-bg-app px-2.5 py-1 text-[11px] text-ink-accent hover:border-border-strong"
              title="Ouvir áudio em japonês"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <ControlPrompt
                inputMode={inputMode}
                keyLabel="R"
                psIcon={quizLayout === 'face-buttons' ? 'l1' : 'square'}
                label="Áudio"
                size={14}
              />
            </button>

            <button
              type="button"
              disabled={fogLocked}
              onClick={toggleChallengeFurigana}
              className={`inline-flex items-center gap-1 rounded-control border px-2.5 py-1 text-[11px] ${
                fogLocked
                  ? 'border-ink-info/40 bg-bg-app/50 text-ink-info opacity-75'
                  : 'border-border-primary bg-bg-app text-ink-secondary hover:border-border-strong'
              }`}
              title={fogLocked ? 'Névoa ativa: +20% dano bônus!' : 'Alternar Furigana'}
            >
              {showFurigana ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span>{fogLocked ? 'Névoa (+20%)' : showFurigana ? 'Furigana Ligado' : 'Furigana Desligado'}</span>
            </button>
          </div>
        </div>

        {/* Prompt Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="rounded-card border border-border-primary bg-bg-app/90 p-4 text-center">
            {q.mode === 'listen' ? (
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={playAudio}
                  className="inline-flex items-center gap-2 rounded-full border-2 border-ink-accent bg-ink-accent/15 px-5 py-2.5 text-sm font-bold text-ink-accent hover:bg-ink-accent/25"
                >
                  <Volume2 className="h-5 w-5" />
                  REPRODUZIR TRANSMISSÃO (ja-JP)
                </button>
                <p className="text-xs text-ink-secondary">{q.prompt}</p>
                {activeChallenge.answered && q.promptAudioText && (
                  <p className="jp-text text-lg font-bold text-ink-primary">
                    {q.promptAudioText}{' '}
                    {q.promptReading && q.promptReading !== q.promptAudioText && (
                      <span className="text-sm text-ink-secondary">({q.promptReading})</span>
                    )}
                  </p>
                )}
              </div>
            ) : (
              <div>
                <p className="jp-text whitespace-pre-line text-lg font-bold text-ink-primary">
                  {q.prompt}
                </p>
                {q.promptReading && showFurigana && !q.prompt.includes(q.promptReading) && (
                  <p className="jp-text mt-1 text-sm text-ink-accent">({q.promptReading})</p>
                )}
                {showEnBadge && q.promptLang === 'en' && (
                  <span className="mt-1 inline-block rounded border border-ink-warn/60 px-1.5 py-0.5 text-[10px] font-bold text-ink-warn">
                    EN · glosa JMdict
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 4-Option Multiple Choice (Diamond Face Buttons OR Classic JRPG List) */}
          {isMultipleChoice && (
            <>
              {inputMode === 'gamepad' && quizLayout === 'face-buttons' ? (
                <div className="space-y-2.5">
                  <div className="mx-auto max-w-md">{renderOptionCard(0, true)}</div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {renderOptionCard(1, true)}
                    {renderOptionCard(2, true)}
                  </div>
                  <div className="mx-auto max-w-md">{renderOptionCard(3, true)}</div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {[0, 1, 2, 3].map((idx) => renderOptionCard(idx))}
                </div>
              )}
            </>
          )}

          {/* Sentence Assembly Mode (assemble) */}
          {isAssemble && q.assembleTokens && (
            <div className="space-y-3">
              <div className="min-h-[54px] rounded-card border border-border-strong bg-bg-app p-3">
                <div className="mb-1 text-[10px] uppercase text-ink-muted">
                  Sua frase montada:
                </div>
                <div className="jp-text flex flex-wrap gap-1.5 text-base font-semibold text-ink-accent">
                  {selectedBlocks.length === 0 ? (
                    <span className="text-xs font-normal text-ink-muted">
                      Selecione os blocos abaixo na ordem correta...
                    </span>
                  ) : (
                    selectedBlocks.map((blockIdx, orderPos) => (
                      <button
                        key={`${blockIdx}-${orderPos}`}
                        type="button"
                        disabled={activeChallenge.answered}
                        onClick={() => toggleBlockIndex(blockIdx)}
                        className="rounded border border-ink-accent bg-ink-accent/15 px-2.5 py-1 text-sm text-ink-accent"
                      >
                        {q.assembleTokens![blockIdx]}
                      </button>
                    ))
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {q.assembleTokens.map((tok, idx) => {
                  const used = selectedBlocks.includes(idx);
                  const focused = !activeChallenge.answered && blockCursor === idx;
                  return (
                    <button
                      key={`${tok}-${idx}`}
                      type="button"
                      disabled={used || activeChallenge.answered}
                      data-gamepad-focused={focused ? 'true' : undefined}
                      onClick={() => toggleBlockIndex(idx)}
                      className={`jp-text rounded-control border px-3 py-2 text-sm font-semibold transition ${
                        used
                          ? 'border-border-subtle bg-bg-app/40 text-ink-muted opacity-40'
                          : 'border-border-primary bg-bg-elevated text-ink-primary hover:border-ink-accent'
                      }`}
                    >
                      {tok}
                    </button>
                  );
                })}
              </div>

              {!activeChallenge.answered && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedBlocks((p) => p.slice(0, -1))}
                    className="inline-flex items-center gap-1.5 rounded-control border border-border-primary bg-bg-app px-3 py-1.5 text-xs text-ink-secondary hover:border-border-strong"
                  >
                    <Delete className="h-3.5 w-3.5" /> Desfazer
                    {inputMode === 'gamepad' && <PsButtonIcon icon="circle" size={14} />}
                  </button>
                  <button
                    type="button"
                    disabled={selectedBlocks.length === 0}
                    onClick={handleSubmitAssemble}
                    className="inline-flex items-center gap-1.5 rounded-control border border-ink-accent bg-ink-accent/15 px-4 py-1.5 text-xs font-bold text-ink-accent hover:bg-ink-accent/25 disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" /> Confirmar Frase
                    {inputMode === 'gamepad' && <PsButtonIcon icon="r1" size={14} />}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Type Mode: Live Internal Romaji->Kana IME OR DualSense Kana Blocks */}
          {isType && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[11px] text-ink-secondary">
                <span>
                  {useKanaBlocks
                    ? 'Modo Blocos de Kana (DualSense / Clique)'
                    : 'IME Interno Romaji → Kana ativo (digite ex.: gakkou → がっこう)'}
                </span>
                <button
                  type="button"
                  onClick={() => setForceKanaBlocks((v) => !v)}
                  className="inline-flex items-center gap-1 rounded border border-border-primary px-2 py-0.5 text-[10px] text-ink-accent hover:border-border-strong"
                >
                  <Keyboard className="h-3 w-3" />
                  {useKanaBlocks ? 'Usar Teclado IME' : 'Usar Blocos Kana'}
                </button>
              </div>

              {useKanaBlocks && q.assembleTokens ? (
                <>
                  <div className="min-h-[48px] rounded-card border border-border-strong bg-bg-app px-3 py-2">
                    <span className="jp-text text-xl font-bold tracking-wider text-ink-accent">
                      {selectedBlocks.map((i) => q.assembleTokens![i]).join('') || '・・・'}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {q.assembleTokens.map((mora, idx) => {
                      const used = selectedBlocks.includes(idx);
                      const focused = !activeChallenge.answered && blockCursor === idx;
                      return (
                        <button
                          key={`${mora}-${idx}`}
                          type="button"
                          disabled={used || activeChallenge.answered}
                          data-gamepad-focused={focused ? 'true' : undefined}
                          onClick={() => toggleBlockIndex(idx)}
                          className={`jp-text rounded-control border py-2.5 text-base font-bold ${
                            used
                              ? 'border-border-subtle bg-bg-app/40 text-ink-muted opacity-40'
                              : 'border-border-primary bg-bg-elevated text-ink-primary hover:border-ink-accent'
                          }`}
                        >
                          {mora}
                        </button>
                      );
                    })}
                  </div>
                  {!activeChallenge.answered && (
                    <div className="flex justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => setSelectedBlocks((p) => p.slice(0, -1))}
                        className="inline-flex items-center gap-1.5 rounded-control border border-border-primary bg-bg-app px-3 py-1.5 text-xs text-ink-secondary"
                      >
                        <Delete className="h-3.5 w-3.5" /> Apagar mora
                        {inputMode === 'gamepad' && <PsButtonIcon icon="circle" size={14} />}
                      </button>
                      <button
                        type="button"
                        disabled={selectedBlocks.length === 0}
                        onClick={handleSubmitType}
                        className="inline-flex items-center gap-1.5 rounded-control border border-ink-accent bg-ink-accent/15 px-4 py-1.5 text-xs font-bold text-ink-accent disabled:opacity-40"
                      >
                        <Send className="h-3.5 w-3.5" /> Enviar Kana
                        {inputMode === 'gamepad' && <PsButtonIcon icon="r1" size={14} />}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSubmitType();
                  }}
                  className="flex gap-2"
                >
                  <input
                    ref={inputRef}
                    type="text"
                    disabled={activeChallenge.answered}
                    value={typedInput}
                    onChange={(e) => setTypedInput(imeEngine.romajiToHiragana(e.target.value))}
                    placeholder="Digite em romaji ou kana..."
                    className="jp-text flex-1 rounded-control border border-border-strong bg-bg-app px-3.5 py-2.5 text-lg font-semibold text-ink-accent placeholder:text-ink-muted"
                  />
                  {!activeChallenge.answered && (
                    <button
                      type="submit"
                      className="rounded-control border border-ink-accent bg-ink-accent/15 px-4 py-2 text-xs font-bold text-ink-accent hover:bg-ink-accent/25"
                    >
                      ENVIAR
                    </button>
                  )}
                </form>
              )}
            </div>
          )}

          {/* Cancel Confirmation Warning */}
          {showCancelWarn && !activeChallenge.answered && (
            <div className="flex items-center justify-between rounded-control border border-ink-warn bg-bg-app px-3 py-2 text-xs text-ink-warn">
              <span>Cancelar esta carta e voltar para a mão (sem gastar energia)?</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowCancelWarn(false)}
                  className="rounded border border-border-primary px-2 py-0.5 text-ink-secondary"
                >
                  Continuar
                </button>
                <button
                  type="button"
                  onClick={cancelActiveChallenge}
                  className="rounded border border-ink-warn bg-ink-warn/20 px-2 py-0.5 font-bold text-ink-warn"
                >
                  Confirmar Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Detailed Post-Answer Feedback Panel (SPEC §2) */}
          {activeChallenge.answered && (
            <div
              className={`space-y-2 rounded-card border p-4 text-xs ${
                activeChallenge.isCorrect
                  ? 'border-ink-accent bg-ink-accent/10'
                  : 'border-ink-danger bg-ink-danger/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold">
                  {activeChallenge.isCorrect ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-ink-accent" />
                      <span className="text-ink-accent">SINAL CONFIRMADO! CARTA ATIVADA</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4 text-ink-danger" />
                      <span className="text-ink-danger">INTERFERÊNCIA · RESPOSTA INCORRETA</span>
                    </>
                  )}
                </div>
                <span className="rounded border border-border-primary bg-bg-app px-2 py-0.5 text-[11px] text-ink-secondary">
                  SRS Maestria: Caixa {activeChallenge.srsBeforeBox} →{' '}
                  <strong className="text-ink-accent">
                    Caixa {activeChallenge.srsAfterBox} ({BOX_MASTERY_PCT[activeChallenge.srsAfterBox]}%)
                  </strong>
                </span>
              </div>

              {!activeChallenge.isCorrect && (
                <div className="text-ink-primary">
                  Gabarito correto:{' '}
                  <strong className="jp-text text-ink-accent">{q.correctAnswer}</strong>
                </div>
              )}

              {grammarWrongDetail && (
                <div className="rounded border border-ink-danger/40 bg-bg-app/80 p-2 text-ink-danger">
                  <strong>Por que 「{activeChallenge.chosenLabel}」 falha nesta frase:</strong>{' '}
                  {grammarWrongDetail}
                </div>
              )}

              <p className="leading-relaxed text-ink-primary">{q.whyRight}</p>

              <div className="flex items-center justify-end pt-1">
                <button
                  type="button"
                  onClick={() => void continueAfterChallenge()}
                  className="inline-flex items-center gap-2 rounded-control border border-ink-accent bg-ink-accent/20 px-4 py-2 text-xs font-bold text-ink-accent hover:bg-ink-accent/30"
                >
                  <span>CONTINUAR</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer: Control Hints + Local Quarantine QA Button (SPEC §2.4) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-primary bg-bg-elevated px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-3">
            {activeChallenge.answered ? (
              <ControlPrompt inputMode={inputMode} keyLabel="Enter" psIcon="cross" label="Continuar" />
            ) : isMultipleChoice ? (
              quizLayout === 'face-buttons' && inputMode === 'gamepad' ? (
                <>
                  <ControlPrompt inputMode="gamepad" keyLabel="1-4" psIcon="triangle" label="△□○✕ Responder" />
                  <ControlPrompt inputMode="gamepad" keyLabel="Esc" psIcon="options" label="Cancelar" />
                </>
              ) : (
                <>
                  <ControlPrompt inputMode={inputMode} keyLabel="1–4" psIcon="cross" label="Responder" />
                  <ControlPrompt inputMode={inputMode} keyLabel="Esc" psIcon="circle" label="Cancelar" />
                </>
              )
            ) : (
              <>
                <ControlPrompt inputMode={inputMode} keyLabel="Enter" psIcon="r1" label="Enviar" />
                <ControlPrompt inputMode={inputMode} keyLabel="Esc" psIcon="circle" label="Desfazer / Voltar" />
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => void quarantineActiveQuestion()}
            className="inline-flex items-center gap-1 rounded border border-border-subtle px-2 py-1 text-[10px] text-ink-muted hover:border-ink-warn hover:text-ink-warn"
            title="Coloca este item em quarentena local (exportável como log QA) e sorteia outro sem travar a partida"
          >
            <AlertOctagon className="h-3 w-3" />
            Reportar/Ocultar item
          </button>
        </div>
      </div>
    </div>
  );
}
