import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  Compass,
  Dumbbell,
  Gamepad2,
  HelpCircle,
  Layers,
  Palette,
  Settings,
  Swords,
  Terminal,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { DojoSessionModal } from '@/components/dojo/DojoSessionModal';
import { BriefingModal } from '@/components/expedition/BriefingModal';
import { ChallengeModal } from '@/components/expedition/ChallengeModal';
import { ExpeditionTab } from '@/components/expedition/ExpeditionTab';
import { ControlPrompt, PsButtonIcon } from '@/components/icons/DualSenseIcons';
import type { GamepadContext } from '@/core/gamepad';
import { sfxEngine } from '@/core/sfx';
import { THEME_BY_ID } from '@/data/themes';
import { useGamepadNavigation } from '@/hooks/useGamepadNavigation';
import { useShortcuts } from '@/hooks/useShortcuts';
import { useAppStore } from '@/store/useAppStore';
import { useGameStore } from '@/store/useGameStore';
import type { LogicalAction } from '@/types/input';
import type { MainTab } from '@/types/theme';

// True Lazy Code-Splitting for secondary tabs & modals (precached offline by Workbox PWA)
const WorldTab = lazy(() =>
  import('@/components/world/WorldTab').then((m) => ({ default: m.WorldTab })),
);
const DeckTab = lazy(() =>
  import('@/components/deck/DeckTab').then((m) => ({ default: m.DeckTab })),
);
const ArchiveTab = lazy(() =>
  import('@/components/archive/ArchiveTab').then((m) => ({ default: m.ArchiveTab })),
);
const DojoTab = lazy(() =>
  import('@/components/dojo/DojoTab').then((m) => ({ default: m.DojoTab })),
);
const ThemeStudioModal = lazy(() =>
  import('@/components/modals/ThemeStudioModal').then((m) => ({ default: m.ThemeStudioModal })),
);
const SettingsModal = lazy(() =>
  import('@/components/modals/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const ControlsModal = lazy(() =>
  import('@/components/modals/ControlsModal').then((m) => ({ default: m.ControlsModal })),
);

const MAIN_TABS: Array<{ id: MainTab; label: string; icon: typeof Swords }> = [
  { id: 'expedition', label: 'Expedição', icon: Swords },
  { id: 'world', label: 'Mundo', icon: Compass },
  { id: 'deck', label: 'Baralho', icon: Layers },
  { id: 'archive', label: 'Arquivo', icon: BookMarked },
  { id: 'dojo', label: 'Dojo', icon: Dumbbell },
];

function TabChunkFallback({ label }: { label: string }) {
  return (
    <div className="mx-auto mt-12 max-w-md rounded-panel border border-border-primary bg-bg-surface p-5 text-center shadow-panel">
      <Terminal className="mx-auto h-6 w-6 animate-pulse text-ink-accent" />
      <div className="mt-2 text-xs font-bold text-ink-accent">CARREGANDO MÓDULO {label}...</div>
    </div>
  );
}

export function App() {
  const {
    activeTab,
    theme,
    scanlines,
    inputMode,
    dualsenseConnected,
    setActiveTab,
    setInputMode,
  } = useAppStore();

  const {
    ready,
    loadingMessage,
    error,
    profile,
    battle,
    selectedHandIndex,
    activeChallenge,
    activeBriefing,
    activeDojoSession,
    settings,
    bootGame,
    completeActiveBriefing,
    closeBriefing,
    setSelectedHandIndex,
    playCardFromHand,
    endPlayerTurn,
    startRegionBattle,
    selectedNodeIndex,
  } = useGameStore();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [themeStudioOpen, setThemeStudioOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const challengeActionRef = useRef<((action: LogicalAction) => void) | null>(null);
  const dojoActionRef = useRef<((action: LogicalAction) => void) | null>(null);
  const archiveActionRef = useRef<((action: LogicalAction) => void) | null>(null);
  const worldActionRef = useRef<((action: LogicalAction) => void) | null>(null);
  const deckActionRef = useRef<((action: LogicalAction) => void) | null>(null);
  const dojoTabActionRef = useRef<((action: LogicalAction) => void) | null>(null);
  const themeStudioActionRef = useRef<((action: LogicalAction) => void) | null>(null);

  useEffect(() => {
    void bootGame();
  }, [bootGame]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Determine exact DualSense context (SPEC §7.2 — Zero L2/R2 usage)
  const activeQuizLike = activeChallenge
    ? { answered: activeChallenge.answered, mode: activeChallenge.question.mode }
    : activeDojoSession
      ? {
          answered: activeDojoSession.answered || activeDojoSession.finished,
          mode: activeDojoSession.question.mode,
        }
      : null;

  const gamepadContext: GamepadContext = activeQuizLike
    ? activeQuizLike.answered
      ? 'quiz-feedback'
      : activeQuizLike.mode === 'assemble' || activeQuizLike.mode === 'type'
        ? 'assemble'
        : settings?.gamepadQuizLayout === 'jrpg-menu'
          ? 'quiz-jrpg'
          : 'quiz-face'
    : activeTab === 'archive'
      ? 'archive'
      : 'combat';

  const handleLogicalAction = (action: LogicalAction) => {
    if (action === 'TOGGLE_HELP') {
      setControlsOpen((v) => !v);
      return;
    }

    if (controlsOpen) {
      if (action === 'CANCEL') setControlsOpen(false);
      return;
    }
    if (themeStudioOpen) {
      if (themeStudioActionRef.current) {
        themeStudioActionRef.current(action);
      } else if (action === 'CANCEL') {
        setThemeStudioOpen(false);
      }
      return;
    }
    if (settingsOpen) {
      if (action === 'CANCEL') setSettingsOpen(false);
      return;
    }
    if (inspectOpen) {
      if (action === 'CANCEL' || action === 'INSPECT') setInspectOpen(false);
      return;
    }

    // Briefing modal actions
    if (activeBriefing) {
      if (action === 'CONFIRM') void completeActiveBriefing();
      else if (action === 'CANCEL') closeBriefing();
      return;
    }

    // Active card challenge modal actions
    if (activeChallenge) {
      challengeActionRef.current?.(action);
      return;
    }

    // Active Dojo session modal actions
    if (activeDojoSession) {
      dojoActionRef.current?.(action);
      return;
    }

    // Tab switching via L1 / R1 outside challenges (SPEC §7.2)
    if (action === 'TAB_PREV' || action === 'TAB_NEXT') {
      const idx = MAIN_TABS.findIndex((t) => t.id === activeTab);
      const next =
        action === 'TAB_NEXT'
          ? (idx + 1) % MAIN_TABS.length
          : (idx - 1 + MAIN_TABS.length) % MAIN_TABS.length;
      setActiveTab(MAIN_TABS[next]!.id);
      sfxEngine.play('ui_move');
      return;
    }

    // Screen-specific DualSense & Keyboard routing across ALL 5 main tabs
    if (activeTab === 'expedition') {
      if (battle && battle.status === 'ongoing') {
        if (action === 'NAV_LEFT') setSelectedHandIndex(selectedHandIndex - 1);
        else if (action === 'NAV_RIGHT') setSelectedHandIndex(selectedHandIndex + 1);
        else if (action === 'CONFIRM') playCardFromHand(selectedHandIndex);
        else if (action === 'END_TURN') void endPlayerTurn();
        else if (action === 'INSPECT') setInspectOpen((v) => !v);
      } else if (action === 'CONFIRM' && !battle) {
        startRegionBattle(selectedNodeIndex);
      }
      return;
    }

    if (activeTab === 'world') {
      worldActionRef.current?.(action);
      return;
    }

    if (activeTab === 'deck') {
      deckActionRef.current?.(action);
      return;
    }

    if (activeTab === 'archive') {
      archiveActionRef.current?.(action);
      return;
    }

    if (activeTab === 'dojo') {
      dojoTabActionRef.current?.(action);
    }
  };

  useGamepadNavigation({
    context: gamepadContext,
    hapticsEnabled: settings?.gamepadHaptics ?? true,
    onAction: handleLogicalAction,
    onRightStickScroll: (deltaY) => {
      window.scrollBy({ top: deltaY, behavior: 'auto' });
    },
  });

  useShortcuts({
    enabled: ready,
    inChallenge: Boolean(activeChallenge || activeDojoSession),
    onPlayCardIndex: (idx) => {
      if (
        activeTab === 'expedition' &&
        battle?.status === 'ongoing' &&
        !activeChallenge &&
        !activeBriefing &&
        !activeDojoSession
      ) {
        playCardFromHand(idx);
      }
    },
    onAction: handleLogicalAction,
  });

  const themeDef = THEME_BY_ID[theme];
  const isWin95 = theme === 'win95';
  const showScanlines = scanlines && (themeDef?.supportsScanlines ?? false);

  return (
    <div
      className={`kd-app-shell flex min-h-screen flex-col bg-bg-app text-ink-primary font-ui ${
        showScanlines ? 'crt-scanlines' : ''
      }`}
    >
      {/* ===================== TOP HEADER + WIN95 TITLEBAR + 5 ABAS ===================== */}
      <header className="kd-header sticky top-0 z-30 border-b border-border-primary bg-bg-surface/95 backdrop-blur-sm">
        {isWin95 && (
          <div className="kd-win95-titlebar flex items-center justify-between px-3 py-1 text-[11px]">
            <div className="kd-titlebar-text flex items-center gap-2">
              <Terminal className="h-3.5 w-3.5" />
              <span>KOTODAMA 95 // 言霊 — Rede das Palavras (JLPT N5 → N3)</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="kd-win95-titlebar-btn inline-flex h-4 w-4 items-center justify-center text-[10px]">
                _
              </span>
              <span className="kd-win95-titlebar-btn inline-flex h-4 w-4 items-center justify-center text-[10px]">
                □
              </span>
              <button
                type="button"
                onClick={() => setThemeStudioOpen(true)}
                title="Trocar Skin no Estúdio de Temas"
                className="kd-win95-titlebar-btn inline-flex h-4 w-4 items-center justify-center text-[10px]"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          {/* Brand Identity */}
          <div className="flex items-center gap-2.5">
            <Terminal className="h-5 w-5 text-ink-accent" />
            <div>
              <h1 className="kd-brand-title text-sm font-bold tracking-wider text-ink-accent">
                {isWin95 ? 'KOTODAMA 95 // ' : 'KOTODAMA II // '}
                <span className="jp-text">言霊</span>{' '}
                <span className="text-ink-warn">
                  [{themeDef?.shortName.toUpperCase() ?? 'OS 1994'}]
                </span>
              </h1>
              <div className="text-[10px] text-ink-muted">REDE DAS PALAVRAS · JLPT N5 → N3</div>
            </div>
          </div>

          {/* 5 Faithful Main Navigation Tabs (SPEC §6) */}
          <nav className="flex flex-wrap items-center gap-1" aria-label="Abas principais">
            {inputMode === 'gamepad' && <PsButtonIcon icon="l1" size={16} className="mr-1" />}
            {MAIN_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    sfxEngine.play('ui_move');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-control border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-ink-accent bg-ink-accent/15 text-ink-accent'
                      : 'border-border-primary bg-bg-app text-ink-secondary hover:border-border-strong hover:text-ink-primary'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
            {inputMode === 'gamepad' && <PsButtonIcon icon="r1" size={16} className="ml-1" />}
          </nav>

          {/* Right Status & Tools */}
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setInputMode(inputMode === 'gamepad' ? 'keyboard' : 'gamepad')}
              title="Alternar visualização de ícones Teclado / PS5 DualSense"
              className={`inline-flex items-center gap-1.5 rounded-control border px-2.5 py-1 text-[10px] font-bold ${
                dualsenseConnected || inputMode === 'gamepad'
                  ? 'border-ink-accent bg-ink-accent/15 text-ink-accent'
                  : 'border-border-primary bg-bg-app text-ink-secondary'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              <span>
                {dualsenseConnected
                  ? 'DUALSENSE CONECTADO'
                  : inputMode === 'gamepad'
                    ? 'MODO DUALSENSE'
                    : 'TECLADO'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setThemeStudioOpen(true)}
              className="inline-flex items-center gap-1 rounded-control border border-border-primary bg-bg-app px-2.5 py-1 text-[11px] font-semibold text-ink-accent hover:border-border-strong"
              title="Estúdio de Temas (OS 1994, Windows 95, Frutiger Aero, Moderno)"
              aria-label="Estúdio de Temas"
            >
              <Palette className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Temas</span>
            </button>

            <button
              type="button"
              onClick={() => setControlsOpen(true)}
              className="rounded-control border border-border-primary bg-bg-app p-1.5 text-ink-secondary hover:border-border-strong hover:text-ink-accent"
              title="Mapa de Controles (? / Options)"
              aria-label="Mapa de Controles"
            >
              <HelpCircle className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="rounded-control border border-border-primary bg-bg-app p-1.5 text-ink-secondary hover:border-border-strong hover:text-ink-accent"
              title="Configurações, PWA Offline & Backup"
              aria-label="Configurações"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* ===================== MAIN CONTENT ===================== */}
      <main className="mx-auto w-full max-w-7xl flex-1 p-4">
        {!ready ? (
          <div className="mx-auto mt-16 max-w-lg rounded-panel border border-border-primary bg-bg-surface p-6 text-center shadow-panel">
            <Terminal className="mx-auto h-8 w-8 animate-pulse text-ink-accent" />
            <h2 className="mt-3 text-sm font-bold text-ink-accent">
              INICIALIZANDO KOTODAMA OS 1994...
            </h2>
            <p className="mt-1 text-xs text-ink-secondary">{loadingMessage}</p>
            {error && (
              <p className="mt-3 rounded border border-ink-danger bg-bg-app p-2 text-xs text-ink-danger">
                ERRO: {error}
              </p>
            )}
          </div>
        ) : activeTab === 'expedition' ? (
          <ExpeditionTab
            showInspectOverlay={inspectOpen}
            onCloseInspectOverlay={() => setInspectOpen(false)}
            onToggleInspectOverlay={() => setInspectOpen((v) => !v)}
          />
        ) : activeTab === 'world' ? (
          <Suspense fallback={<TabChunkFallback label="MUNDO" />}>
            <WorldTab externalActionRef={worldActionRef} />
          </Suspense>
        ) : activeTab === 'deck' ? (
          <Suspense fallback={<TabChunkFallback label="BARALHO" />}>
            <DeckTab externalActionRef={deckActionRef} />
          </Suspense>
        ) : activeTab === 'archive' ? (
          <Suspense fallback={<TabChunkFallback label="ARQUIVO" />}>
            <ArchiveTab externalActionRef={archiveActionRef} />
          </Suspense>
        ) : (
          <Suspense fallback={<TabChunkFallback label="DOJO" />}>
            <DojoTab externalActionRef={dojoTabActionRef} />
          </Suspense>
        )}
      </main>

      {/* ===================== BOTTOM STATUSLINE / WIN95 RETRO TASKBAR ===================== */}
      <footer className="kd-taskbar border-t border-border-primary bg-bg-surface px-4 py-2 text-[11px]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            {isWin95 && (
              <button
                type="button"
                onClick={() => setThemeStudioOpen(true)}
                className="kd-win95-start inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px]"
                title="Iniciar · Estúdio de Temas KOTODAMA 95"
              >
                <Terminal className="h-3.5 w-3.5 text-ink-accent" />
                <span>Iniciar</span>
              </button>
            )}
            <ControlPrompt inputMode={inputMode} keyLabel="← →" psIcon="dpad-lr" label="Navegar" />
            <ControlPrompt inputMode={inputMode} keyLabel="1–5 / Enter" psIcon="cross" label="Confirmar" />
            <ControlPrompt inputMode={inputMode} keyLabel="E" psIcon="triangle" label="Ação / Turno" />
            <ControlPrompt inputMode={inputMode} keyLabel="I" psIcon="square" label="Inspecionar" />
            <ControlPrompt inputMode={inputMode} keyLabel="?" psIcon="options" label="Controles" />
          </div>

          <div
            className={`flex flex-wrap items-center gap-3 text-[10px] ${
              isWin95 ? 'kd-win95-tray px-2.5 py-1 text-ink-primary' : 'text-ink-muted'
            }`}
          >
            <span className="inline-flex items-center gap-1 font-semibold">
              <Gamepad2 className="h-3 w-3 text-ink-accent" />
              {dualsenseConnected
                ? 'DualSense Ativo'
                : inputMode === 'gamepad'
                  ? 'Modo DualSense'
                  : 'Teclado (0 L2/R2)'}
            </span>
            {profile && (
              <span className="font-semibold text-ink-accent">
                Meta Diária: {profile.dailyDoneCount}/{profile.dailyGoal}
              </span>
            )}
            <span className="inline-flex items-center gap-1 font-semibold">
              {isOnline ? (
                <>
                  <Wifi className="h-3 w-3 text-ink-accent" /> PWA Online
                </>
              ) : (
                <>
                  <WifiOff className="h-3 w-3 text-ink-warn" /> PWA 100% Offline
                </>
              )}
            </span>
          </div>
        </div>
      </footer>

      {/* Global Overlays */}
      <BriefingModal />
      <ChallengeModal externalActionRef={challengeActionRef} />
      <DojoSessionModal externalActionRef={dojoActionRef} />
      <Suspense fallback={null}>
        {themeStudioOpen && (
          <ThemeStudioModal
            open={themeStudioOpen}
            onClose={() => setThemeStudioOpen(false)}
            externalActionRef={themeStudioActionRef}
          />
        )}
        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            onOpenThemeStudio={() => setThemeStudioOpen(true)}
          />
        )}
        {controlsOpen && (
          <ControlsModal open={controlsOpen} onClose={() => setControlsOpen(false)} />
        )}
      </Suspense>
    </div>
  );
}

export default App;
