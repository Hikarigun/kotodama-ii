import { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, Flame, Gamepad2, Palette, ShieldCheck, Sparkles, X, Zap } from 'lucide-react';
import { PsButtonIcon } from '@/components/icons/DualSenseIcons';
import { sfxEngine } from '@/core/sfx';
import { auditThemePalette } from '@/core/themeContrast';
import { THEME_BY_ID, THEME_CATALOG, type ThemeFamilyId } from '@/data/themes';
import { useAppStore } from '@/store/useAppStore';
import { useGameStore } from '@/store/useGameStore';
import type { LogicalAction } from '@/types/input';
import type { ThemeId } from '@/types/theme';

interface ThemeStudioModalProps {
  open: boolean;
  onClose: () => void;
  externalActionRef?: React.MutableRefObject<((action: LogicalAction) => void) | null>;
}

const FAMILY_GROUPS: Array<{ id: ThemeFamilyId; label: string; badge: string }> = [
  { id: 'os1994', label: '1. OS 1994 CRT', badge: 'Identidade Original' },
  { id: 'win95', label: '2. Windows 95', badge: 'KOTODAMA 95' },
  { id: 'frutiger', label: '3. Frutiger Aero', badge: 'Vidro Fosco & Glossy' },
  { id: 'modern', label: '4. Normal Moderno', badge: 'Limpo & Confortável' },
];

export function ThemeStudioModal({ open, onClose, externalActionRef }: ThemeStudioModalProps) {
  const { theme: activeTheme, scanlines } = useAppStore();
  const { patchSettings } = useGameStore();
  const [hoveredTheme, setHoveredTheme] = useState<ThemeId | null>(null);
  const [focusedIdx, setFocusedIdx] = useState<number>(() =>
    Math.max(0, THEME_CATALOG.findIndex((t) => t.id === activeTheme)),
  );
  const [previewFocusedIdx, setPreviewFocusedIdx] = useState<0 | 1>(0);

  useEffect(() => {
    if (!open) {
      setHoveredTheme(null);
    } else {
      setFocusedIdx(Math.max(0, THEME_CATALOG.findIndex((t) => t.id === activeTheme)));
    }
  }, [open, activeTheme]);

  // DualSense navigation in Theme Studio (D-Pad previews live, ✕ applies, ○ closes)
  useEffect(() => {
    if (!externalActionRef || !open) return;
    externalActionRef.current = (action: LogicalAction) => {
      if (action === 'CANCEL') {
        onClose();
      } else if (action === 'NAV_RIGHT' || action === 'NAV_DOWN') {
        setFocusedIdx((i) => {
          const next = (i + 1) % THEME_CATALOG.length;
          setHoveredTheme(THEME_CATALOG[next]!.id);
          sfxEngine.play('ui_move');
          return next;
        });
      } else if (action === 'NAV_LEFT' || action === 'NAV_UP') {
        setFocusedIdx((i) => {
          const next = (i - 1 + THEME_CATALOG.length) % THEME_CATALOG.length;
          setHoveredTheme(THEME_CATALOG[next]!.id);
          sfxEngine.play('ui_move');
          return next;
        });
      } else if (action === 'CONFIRM') {
        const chosen = THEME_CATALOG[focusedIdx];
        if (chosen) {
          void patchSettings({
            theme: chosen.id,
            scanlines: chosen.supportsScanlines ? scanlines : false,
          });
          sfxEngine.play('ui_confirm');
        }
      }
    };
    return () => {
      externalActionRef.current = null;
    };
  }, [externalActionRef, open, focusedIdx, scanlines, patchSettings, onClose]);

  const previewThemeId: ThemeId = hoveredTheme ?? activeTheme;
  const previewDef = THEME_BY_ID[previewThemeId] ?? THEME_CATALOG[0]!;
  const auditReport = useMemo(() => auditThemePalette(previewDef.palette), [previewDef]);

  if (!open) return null;

  const applyTheme = (id: ThemeId) => {
    const def = THEME_BY_ID[id];
    void patchSettings({
      theme: id,
      scanlines: def.supportsScanlines ? scanlines : false,
    });
    sfxEngine.play('ui_confirm');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Estúdio de Temas KOTODAMA II"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-panel border border-border-strong bg-bg-surface shadow-panel">
        {/* Window Header / Win95 #000080 Titlebar */}
        <div className="kd-win95-titlebar flex items-center justify-between border-b border-border-primary bg-bg-elevated px-4 py-2.5">
          <div className="kd-titlebar-text flex items-center gap-2 text-sm font-bold text-ink-accent">
            <Palette className="h-4 w-4" />
            <span>ESTÚDIO DE TEMAS // SKINS DO SISTEMA &amp; AUDITORIA AA/AAA</span>
          </div>
          <div className="flex items-center gap-1.5">
            {activeTheme === 'win95' && (
              <>
                <span className="kd-win95-titlebar-btn inline-flex h-5 w-5 items-center justify-center text-[10px]">
                  _
                </span>
                <span className="kd-win95-titlebar-btn inline-flex h-5 w-5 items-center justify-center text-[10px]">
                  □
                </span>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="kd-win95-titlebar-btn rounded-control border border-border-primary bg-bg-app p-1 text-ink-secondary hover:border-ink-accent hover:text-ink-accent"
              aria-label="Fechar Estúdio de Temas"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-12">
          {/* Left Column: 1-Click Theme Picker (7 cols) */}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
              <span>Clique em qualquer skin para aplicar imediatamente (salvo offline no Dexie).</span>
              {THEME_BY_ID[activeTheme]?.supportsScanlines && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-ink-primary">
                  <input
                    type="checkbox"
                    checked={scanlines}
                    onChange={(e) => void patchSettings({ scanlines: e.target.checked })}
                  />
                  <span>Scanlines CRT</span>
                </label>
              )}
            </div>

            {FAMILY_GROUPS.map((group) => {
              const items = THEME_CATALOG.filter((t) => t.family === group.id);
              return (
                <div key={group.id} className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold uppercase tracking-wider text-ink-accent">
                      {group.label}
                    </span>
                    <span className="text-ink-muted">{group.badge}</span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {items.map((item) => {
                      const isActive = activeTheme === item.id;
                      const isPreviewed = previewThemeId === item.id;
                      const report = auditThemePalette(item.palette);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => {
                            setHoveredTheme(item.id);
                            setFocusedIdx(THEME_CATALOG.findIndex((t) => t.id === item.id));
                          }}
                          onMouseLeave={() => setHoveredTheme(null)}
                          onFocus={() => setHoveredTheme(item.id)}
                          onClick={() => applyTheme(item.id)}
                          data-gamepad-focused={
                            THEME_CATALOG[focusedIdx]?.id === item.id ? 'true' : undefined
                          }
                          className={`flex flex-col justify-between rounded-card border p-3 text-left transition ${
                            isActive
                              ? 'border-ink-accent bg-bg-elevated'
                              : isPreviewed
                                ? 'border-border-strong bg-bg-app'
                                : 'border-border-primary bg-bg-app/85 hover:border-border-strong'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-ink-primary">{item.name}</span>
                              {isActive ? (
                                <span className="inline-flex items-center gap-0.5 rounded border border-ink-accent bg-ink-accent/15 px-1.5 py-0.5 text-[9px] font-bold text-ink-accent">
                                  <Check className="h-3 w-3" /> ATIVO
                                </span>
                              ) : (
                                <span className="rounded border border-border-subtle px-1.5 py-0.5 text-[9px] font-semibold text-ink-muted">
                                  {report.primaryRatio}:1 AAA
                                </span>
                              )}
                            </div>

                            {/* Mini Palette Swatches */}
                            <div className="mt-2 flex items-center gap-1.5">
                              {item.swatches.map((hex, i) => (
                                <span
                                  key={i}
                                  className="h-4 w-7 rounded-sm border border-border-strong"
                                  style={{ backgroundColor: hex }}
                                  title={hex}
                                />
                              ))}
                            </div>

                            <p className="mt-2 text-[11px] leading-snug text-ink-secondary">
                              {item.tagline}
                            </p>
                          </div>

                          <div className="mt-2.5 flex flex-wrap gap-1">
                            {item.highlights.map((h) => (
                              <span
                                key={h}
                                className="rounded border border-border-subtle bg-bg-surface px-1.5 py-0.5 text-[9px] text-ink-muted"
                              >
                                {h}
                              </span>
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Column: Live Scoped Theme Preview + Real-Time WCAG Audit (5 cols) */}
          <div className="space-y-4 lg:col-span-5">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-bold uppercase tracking-wider text-ink-accent">
                  Prévia em Tempo Real
                </span>
                <span className="text-ink-muted">{previewDef.shortName}</span>
              </div>

              {/* Isolated data-theme container rendering the exact preview skin! */}
              <div
                data-theme={previewThemeId}
                className="kd-app-shell overflow-hidden rounded-panel border border-border-strong bg-bg-app p-3 text-ink-primary transition-all"
              >
                <div className="overflow-hidden rounded-panel border border-border-primary bg-bg-surface shadow-panel">
                  {/* Mini Window Title Bar */}
                  <div className="kd-win95-titlebar flex items-center justify-between border-b border-border-subtle bg-bg-elevated px-3 py-1.5 text-[11px]">
                    <span className="kd-titlebar-text font-bold text-ink-accent">
                      KOTODAMA // {previewDef.shortName.toUpperCase()}
                    </span>
                    <div className="flex items-center gap-1">
                      {previewThemeId === 'win95' ? (
                        <>
                          <span className="kd-win95-titlebar-btn inline-flex h-4 w-4 items-center justify-center text-[9px]">
                            _
                          </span>
                          <span className="kd-win95-titlebar-btn inline-flex h-4 w-4 items-center justify-center text-[9px]">
                            ✕
                          </span>
                        </>
                      ) : (
                        <span className="text-[10px] text-ink-muted">PRÉVIA</span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3 p-3">
                    {/* Kanji & Ruby Furigana Crispness Specimen */}
                    <div className="rounded-control border border-border-primary bg-bg-app p-2.5">
                      <div className="text-[10px] font-bold text-ink-muted">
                        NITIDEZ KANJI + FURIGANA (NOTO SANS JP · LINE-HEIGHT 1.95)
                      </div>
                      <div className="jp-text mt-1 text-base font-bold text-ink-primary">
                        <ruby>
                          言霊<rt>ことだま</rt>
                        </ruby>
                        の
                        <ruby>
                          記憶<rt>きおく</rt>
                        </ruby>
                        を
                        <ruby>
                          守<rt>まも</rt>
                        </ruby>
                        る
                      </div>
                      <div className="text-[11px] text-ink-secondary">
                        Proteger as memórias do espírito das palavras.
                      </div>
                    </div>

                    {/* Progress Bar Specimen (Segmented in Win95, Glossy in Aero, Phosphor in CRT) */}
                    <div className="space-y-1 text-[10px]">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-ink-primary">PROGRESSO &amp; HP</span>
                        <span className="font-bold text-ink-accent">72%</span>
                      </div>
                      <div className="kd-progress-track h-2.5 w-full rounded-sm border border-border-primary bg-bg-app">
                        <div className="kd-progress-fill bg-ink-accent" style={{ width: '72%' }} />
                      </div>
                    </div>

                    {/* Playable Cards + Unmistakable DualSense Focus Preview */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewFocusedIdx(0)}
                        data-gamepad-focused={previewFocusedIdx === 0 ? 'true' : undefined}
                        className="rounded-card border border-ink-accent bg-bg-elevated p-2 text-left text-[11px]"
                      >
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-0.5 font-bold text-ink-accent">
                            <Zap className="h-3 w-3" /> 1
                          </span>
                          <span className="text-[9px] font-bold text-ink-warn">
                            <Flame className="inline h-2.5 w-2.5" /> RESSONÂNCIA
                          </span>
                        </div>
                        <div className="mt-1 font-bold text-ink-primary">Chama de kanji</div>
                        <div className="jp-text text-[10px] text-ink-muted">漢字炎 · PODER 22</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPreviewFocusedIdx(1)}
                        data-gamepad-focused={previewFocusedIdx === 1 ? 'true' : undefined}
                        className="rounded-card border border-border-primary bg-bg-surface p-2 text-left text-[11px]"
                      >
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-0.5 font-bold text-ink-echo">
                            <Sparkles className="h-3 w-3" /> 1
                          </span>
                          <span className="text-[9px] font-bold text-ink-heal">ECO</span>
                        </div>
                        <div className="mt-1 font-bold text-ink-primary">Eco pessoal</div>
                        <div className="jp-text text-[10px] text-ink-muted">個人残響 · SRS</div>
                      </button>
                    </div>

                    {/* DualSense Face-Button Prompt Check */}
                    <div className="flex items-center justify-between rounded-control border border-border-subtle bg-bg-app px-2.5 py-1.5 text-[10px]">
                      <span className="inline-flex items-center gap-1 font-bold text-ink-accent">
                        <Gamepad2 className="h-3 w-3" /> FOCO DUALSENSE
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <PsButtonIcon icon="triangle" size={14} />
                        <PsButtonIcon icon="square" size={14} />
                        <PsButtonIcon icon="circle" size={14} />
                        <PsButtonIcon icon="cross" size={14} />
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Live WCAG AA/AAA Contrast Audit Card */}
            <div className="rounded-card border border-border-primary bg-bg-app p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2 border-b border-border-subtle pb-2">
                <div className="flex items-center gap-1.5 font-bold text-ink-accent">
                  <ShieldCheck className="h-4 w-4" />
                  <span>AUDITORIA WCAG 2.1 ({previewDef.shortName})</span>
                </div>
                <span className="inline-flex items-center gap-1 rounded border border-ink-accent bg-ink-accent/15 px-1.5 py-0.5 text-[10px] font-bold text-ink-accent">
                  <CheckCircle2 className="h-3 w-3" />
                  {auditReport.allPassed ? '100% AA/AAA' : 'REVISAR'}
                </span>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px]">
                {auditReport.checks.map((c) => (
                  <div
                    key={c.key}
                    className="flex items-center justify-between rounded border border-border-subtle bg-bg-surface px-2 py-1"
                  >
                    <span className="truncate text-ink-secondary">{c.label}</span>
                    <span className="ml-1 shrink-0 font-mono font-bold text-ink-accent">
                      {c.ratio}:1 {c.grade}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
