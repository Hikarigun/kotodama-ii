import { useEffect, useRef, useState } from 'react';
import { CloudDownload, Download, FileWarning, Gamepad2, Palette, Settings, Upload, Volume2, Wifi, WifiOff, X } from 'lucide-react';
import { getOfflineCacheStatus, warmAllOfflineDatasets, type OfflineCacheStatus } from '@/core/offlinePwa';
import { sfxEngine } from '@/core/sfx';
import { ttsEngine } from '@/core/tts';
import { THEME_CATALOG } from '@/data/themes';
import { exportBackupJson, importBackupJson } from '@/db/backup';
import { exportQuarantineLogJson } from '@/db/repositories';
import { useGameStore } from '@/store/useGameStore';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onOpenThemeStudio?: () => void;
}

export function SettingsModal({ open, onClose, onOpenThemeStudio }: SettingsModalProps) {
  const { settings, patchSettings, reloadPersistence } = useGameStore();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [offlineStatus, setOfflineStatus] = useState<OfflineCacheStatus | null>(null);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{ done: number; total: number } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    void getOfflineCacheStatus().then(setOfflineStatus);
  }, [open]);

  if (!open || !settings) return null;

  const handleWarmOffline = async () => {
    setSyncingOffline(true);
    setFeedback(null);
    try {
      const res = await warmAllOfflineDatasets((p) =>
        setSyncProgress({ done: p.done, total: p.total }),
      );
      const nextStatus = await getOfflineCacheStatus();
      setOfflineStatus(nextStatus);
      setFeedback(
        `Pacote 100% Offline sincronizado (${res.cached}/${res.total} chunks: N5–N3 + 30.000 verbetes JMdict).`,
      );
    } catch {
      setFeedback('Sem conexão para baixar chunks restantes. Os dados já em cache continuam 100% disponíveis.');
    } finally {
      setSyncingOffline(false);
      setSyncProgress(null);
    }
  };

  const downloadJson = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportSave = async () => {
    const json = await exportBackupJson();
    downloadJson(json, `kotodama-ii-save-${new Date().toISOString().slice(0, 10)}.json`);
    setFeedback('Backup completo (validado por Zod + checksum) exportado.');
  };

  const handleImportSave = async (file: File) => {
    const text = await file.text();
    const res = await importBackupJson(text);
    if (!res.ok) {
      setFeedback(`Erro ao importar: ${res.error}`);
      return;
    }
    await reloadPersistence();
    setFeedback(
      `Save restaurado! (${res.restoredCounts?.srsItems ?? 0} itens SRS, ${res.restoredCounts?.regionProgress ?? 0} regiões).`,
    );
  };

  const handleExportQuarantine = async () => {
    const json = await exportQuarantineLogJson();
    downloadJson(json, `kotodama-ii-quarentena-${new Date().toISOString().slice(0, 10)}.json`);
    setFeedback('Log de QA (itens em quarentena) exportado.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Configurações do Terminal"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-panel border border-border-strong bg-bg-surface shadow-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="kd-win95-titlebar flex items-center justify-between border-b border-border-primary bg-bg-elevated px-5 py-3">
          <div className="kd-titlebar-text flex items-center gap-2 text-sm font-bold text-ink-accent">
            <Settings className="h-4 w-4" />
            <span>CONFIGURAÇÕES // SISTEMA, TEMAS &amp; DUALSENSE</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="kd-win95-titlebar-btn rounded border border-border-primary p-1 text-ink-secondary hover:border-border-strong"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
          {/* Quick 1-Click Theme Switcher + Theme Studio link (SPEC §8) */}
          <section className="space-y-2.5 rounded-card border border-border-primary bg-bg-app/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-ink-accent">
                <Palette className="h-4 w-4" />
                <span>ESTÚDIO DE TEMAS (ALTERNÂNCIA EM 1 CLIQUE)</span>
              </div>
              {onOpenThemeStudio && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenThemeStudio();
                  }}
                  className="rounded-control border border-ink-accent bg-ink-accent/15 px-2.5 py-1 text-[11px] font-bold text-ink-accent"
                >
                  Abrir Estúdio com Prévia
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {THEME_CATALOG.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    void patchSettings({
                      theme: t.id,
                      scanlines: t.supportsScanlines ? settings.scanlines : false,
                    });
                    sfxEngine.play('ui_confirm');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-control border px-2.5 py-1 text-[11px] font-semibold ${
                    settings.theme === t.id
                      ? 'border-ink-accent bg-ink-accent/15 text-ink-accent'
                      : 'border-border-primary bg-bg-surface text-ink-secondary hover:border-border-strong'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-border-strong"
                    style={{ backgroundColor: t.swatches[2] }}
                  />
                  <span>{t.shortName}</span>
                </button>
              ))}
            </div>
          </section>
          {/* DualSense Settings (SPEC §7) */}
          <section className="space-y-3 rounded-card border border-border-primary bg-bg-app/80 p-4">
            <div className="flex items-center gap-2 font-bold text-ink-accent">
              <Gamepad2 className="h-4 w-4" />
              <span>CONTROLE PS5 DUALSENSE (ZERO USO DE L2/R2)</span>
            </div>

            <div>
              <div className="mb-1.5 text-ink-secondary">Modo de Seleção nas 4 Alternativas:</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => void patchSettings({ gamepadQuizLayout: 'face-buttons' })}
                  className={`rounded border p-2.5 text-left ${
                    settings.gamepadQuizLayout === 'face-buttons'
                      ? 'border-ink-accent bg-ink-accent/15 text-ink-accent'
                      : 'border-border-primary bg-bg-surface text-ink-secondary'
                  }`}
                >
                  <div className="font-bold">Botões Frontais (Padrão)</div>
                  <div className="text-[10px]">△ topo · □ esq · ○ dir · ✕ baixo · L1 áudio · R1 furigana</div>
                </button>
                <button
                  type="button"
                  onClick={() => void patchSettings({ gamepadQuizLayout: 'jrpg-menu' })}
                  className={`rounded border p-2.5 text-left ${
                    settings.gamepadQuizLayout === 'jrpg-menu'
                      ? 'border-ink-accent bg-ink-accent/15 text-ink-accent'
                      : 'border-border-primary bg-bg-surface text-ink-secondary'
                  }`}
                >
                  <div className="font-bold">Menu JRPG Clássico</div>
                  <div className="text-[10px]">D-Pad navega · ✕ confirma · □ áudio · △ furigana · ○ cancela</div>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-ink-primary">
                <input
                  type="checkbox"
                  checked={settings.gamepadHaptics}
                  onChange={(e) => void patchSettings({ gamepadHaptics: e.target.checked })}
                />
                Feedback háptico sutil (vibração)
              </label>
              <label className="inline-flex items-center gap-2 text-ink-primary">
                <input
                  type="checkbox"
                  checked={settings.confirmEndTurnWithEnergy}
                  onChange={(e) =>
                    void patchSettings({ confirmEndTurnWithEnergy: e.target.checked })
                  }
                />
                Confirmar fim de turno se sobrar energia
              </label>
            </div>
          </section>

          {/* Audio TTS & SFX Retro */}
          <section className="space-y-3 rounded-card border border-border-primary bg-bg-app/80 p-4">
            <div className="flex items-center gap-2 font-bold text-ink-accent">
              <Volume2 className="h-4 w-4" />
              <span>ÁUDIO TTS (ja-JP) &amp; SINTETIZADOR SFX RETRÔ</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-ink-primary">
                <input
                  type="checkbox"
                  checked={settings.ttsEnabled}
                  onChange={(e) => void patchSettings({ ttsEnabled: e.target.checked })}
                />
                Voz japonesa (Web Speech API)
              </label>
              <div className="flex items-center gap-1.5">
                {([0.7, 0.85, 1.0] as const).map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => {
                      void patchSettings({ ttsRate: rate });
                      ttsEngine.speak('言霊のネットワークへようこそ', rate);
                    }}
                    className={`rounded border px-2 py-1 text-[11px] ${
                      settings.ttsRate === rate
                        ? 'border-ink-accent bg-ink-accent/15 font-bold text-ink-accent'
                        : 'border-border-primary bg-bg-surface text-ink-secondary'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-ink-primary">
                <input
                  type="checkbox"
                  checked={settings.sfxEnabled}
                  onChange={(e) => void patchSettings({ sfxEnabled: e.target.checked })}
                />
                Efeitos sonoros retrô (Web Audio API)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) => void patchSettings({ sfxVolume: Number(e.target.value) })}
                />
                <button
                  type="button"
                  onClick={() => sfxEngine.play('crit')}
                  className="rounded border border-border-strong bg-bg-surface px-2 py-1 text-[10px] text-ink-accent"
                >
                  Testar SFX
                </button>
              </div>
            </div>
          </section>

          {/* Study & Visuals */}
          <section className="space-y-3 rounded-card border border-border-primary bg-bg-app/80 p-4">
            <div className="font-bold text-ink-accent">LEITURA, FURIGANA &amp; MONITOR CRT</div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['all', 'Furigana: Todos'],
                  ['unmastered', 'Furigana: Apenas não dominados (SRS)'],
                  ['off', 'Furigana: Desligado'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => void patchSettings({ furiganaMode: mode })}
                  className={`rounded border px-2.5 py-1 text-[11px] ${
                    settings.furiganaMode === mode
                      ? 'border-ink-accent bg-ink-accent/15 font-bold text-ink-accent'
                      : 'border-border-primary bg-bg-surface text-ink-secondary'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-2 text-ink-primary">
                <input
                  type="checkbox"
                  checked={settings.scanlines}
                  onChange={(e) => void patchSettings({ scanlines: e.target.checked })}
                />
                Scanlines CRT OS 1994
              </label>
              <label className="inline-flex items-center gap-2 text-ink-primary">
                <input
                  type="checkbox"
                  checked={settings.showEnBadge}
                  onChange={(e) => void patchSettings({ showEnBadge: e.target.checked })}
                />
                Mostrar selo discreto EN em verbetes raros do Dicionário Offline sem PT-BR
              </label>
            </div>
          </section>

          {/* Backup JSON, PWA 100% Offline Sync & Quarantine Export */}
          <section className="space-y-2.5 rounded-card border border-border-primary bg-bg-app/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-ink-warn">PERSISTÊNCIA OFFLINE, PWA &amp; LOG DE QA</div>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-ink-accent">
                {typeof navigator !== 'undefined' && navigator.onLine ? (
                  <>
                    <Wifi className="h-3 w-3" /> ONLINE
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3 w-3 text-ink-warn" /> MODO OFFLINE
                  </>
                )}
                {offlineStatus?.supported && (
                  <span className="ml-1 text-ink-secondary">
                    · Cache: {offlineStatus.cachedCount}/{offlineStatus.totalExpected}
                  </span>
                )}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={syncingOffline}
                onClick={() => void handleWarmOffline()}
                className="inline-flex items-center gap-1.5 rounded-control border border-ink-info bg-bg-surface px-3 py-1.5 font-semibold text-ink-info disabled:opacity-50"
              >
                <CloudDownload className="h-3.5 w-3.5" />
                {syncingOffline && syncProgress
                  ? `Baixando ${syncProgress.done}/${syncProgress.total}...`
                  : offlineStatus?.fullyCached
                    ? 'Pacote 100% Offline Pronto'
                    : 'Baixar Pacote 100% Offline'}
              </button>
              <button
                type="button"
                onClick={() => void handleExportSave()}
                className="inline-flex items-center gap-1.5 rounded-control border border-ink-accent bg-bg-surface px-3 py-1.5 text-ink-accent"
              >
                <Download className="h-3.5 w-3.5" /> Exportar Backup (.json)
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-control border border-ink-warn bg-bg-surface px-3 py-1.5 text-ink-warn"
              >
                <Upload className="h-3.5 w-3.5" /> Importar Backup (.json)
              </button>
              <button
                type="button"
                onClick={() => void handleExportQuarantine()}
                className="inline-flex items-center gap-1.5 rounded-control border border-border-strong bg-bg-surface px-3 py-1.5 text-ink-secondary"
              >
                <FileWarning className="h-3.5 w-3.5" /> Exportar Quarentena QA
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportSave(f);
                  e.target.value = '';
                }}
              />
            </div>
            {feedback && <p className="text-[11px] text-ink-accent">{feedback}</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
