import { Gamepad2, Keyboard, X } from 'lucide-react';
import { PsButtonIcon } from '@/components/icons/DualSenseIcons';

interface ControlsModalProps {
  open: boolean;
  onClose: () => void;
}

export function ControlsModal({ open, onClose }: ControlsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Mapa de Controles DualSense e Teclado"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-panel border border-border-strong bg-bg-surface p-5 shadow-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="kd-win95-titlebar -mx-5 -mt-5 mb-4 flex items-center justify-between border-b border-border-primary bg-bg-elevated px-5 py-3">
          <div className="kd-titlebar-text flex items-center gap-2 text-sm font-bold text-ink-accent">
            <Gamepad2 className="h-4 w-4" />
            <span>MAPA DE CONTROLES · PS5 DUALSENSE (SEM L2/R2) &amp; TECLADO</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="kd-win95-titlebar-btn rounded border border-border-primary p-1 text-ink-secondary hover:border-border-strong"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
          {/* DualSense Mapping */}
          <div className="space-y-2.5 rounded-card border border-border-primary bg-bg-app/85 p-4">
            <div className="flex items-center justify-between">
              <span className="font-bold text-ink-accent">PS5 DUALSENSE (USB / BLUETOOTH)</span>
              <span className="rounded border border-ink-danger/60 px-1.5 py-0.5 text-[10px] font-bold text-ink-danger">
                L2 / R2 DESATIVADOS
              </span>
            </div>

            <div className="space-y-1.5 text-ink-secondary">
              <div className="font-semibold text-ink-warn pt-1">Na Expedição (Combate):</div>
              <div className="flex items-center gap-2"><PsButtonIcon icon="dpad-lr" size={16} /> D-Pad / Analógico Esq.: Seleciona cartas</div>
              <div className="flex items-center gap-2"><PsButtonIcon icon="cross" size={16} /> Joga carta selecionada</div>
              <div className="flex items-center gap-2"><PsButtonIcon icon="triangle" size={16} /> Encerra o turno</div>
              <div className="flex items-center gap-2"><PsButtonIcon icon="square" size={16} /> Inspeciona inimigo e relíquias</div>
              <div className="flex items-center gap-2"><PsButtonIcon icon="l1" size={16} /><PsButtonIcon icon="r1" size={16} /> Alterna as 5 abas principais</div>

              <div className="font-semibold text-ink-warn pt-2">No Desafio (Padrão: Botões Frontais):</div>
              <div className="flex items-center gap-2">
                <PsButtonIcon icon="triangle" size={16} /> Alt. 1 (topo) ·
                <PsButtonIcon icon="square" size={16} /> Alt. 2 (esq)
              </div>
              <div className="flex items-center gap-2">
                <PsButtonIcon icon="circle" size={16} /> Alt. 3 (dir) ·
                <PsButtonIcon icon="cross" size={16} /> Alt. 4 (baixo) / Continuar
              </div>
              <div className="flex items-center gap-2"><PsButtonIcon icon="l1" size={16} /> Repetir áudio TTS · <PsButtonIcon icon="r1" size={16} /> Alternar Furigana</div>
              <div className="flex items-center gap-2"><PsButtonIcon icon="options" size={16} /> Abrir mapa de controles / cancelar carta</div>

              <div className="font-semibold text-ink-warn pt-2">Montagem &amp; Escrita Kana:</div>
              <div className="flex items-center gap-2"><PsButtonIcon icon="dpad" size={16} /> + <PsButtonIcon icon="cross" size={16} /> Escolhe blocos · <PsButtonIcon icon="circle" size={16} /> Desfaz · <PsButtonIcon icon="r1" size={16} /> Envia</div>

              <div className="font-semibold text-ink-warn pt-2">No Arquivo / Leitor (Diálogos &amp; Texto Importado):</div>
              <div className="flex items-center gap-2"><PsButtonIcon icon="dpad" size={16} /> Navega palavras · <PsButtonIcon icon="cross" size={16} /> Dicionário Offline · <PsButtonIcon icon="circle" size={16} /> Fecha</div>
              <div className="flex items-center gap-2"><PsButtonIcon icon="square" size={16} /> Áudio TTS · <PsButtonIcon icon="triangle" size={16} /> Furigana (3 modos) · Create/Touchpad: Minerar</div>
            </div>
          </div>

          {/* Keyboard Mapping */}
          <div className="space-y-2.5 rounded-card border border-border-primary bg-bg-app/85 p-4">
            <div className="flex items-center gap-2 font-bold text-ink-accent">
              <Keyboard className="h-4 w-4" />
              <span>ATALHOS DE TECLADO</span>
            </div>
            <ul className="space-y-2 text-ink-secondary">
              <li><kbd className="rounded border border-border-strong px-1.5 py-0.5 text-ink-accent">1</kbd>–<kbd className="rounded border border-border-strong px-1.5 py-0.5 text-ink-accent">5</kbd> Jogar cartas da mão</li>
              <li><kbd className="rounded border border-border-strong px-1.5 py-0.5 text-ink-accent">1</kbd>–<kbd className="rounded border border-border-strong px-1.5 py-0.5 text-ink-accent">4</kbd> Responder alternativas no desafio</li>
              <li><kbd className="rounded border border-border-strong px-1.5 py-0.5 text-ink-accent">←</kbd> <kbd className="rounded border border-border-strong px-1.5 py-0.5 text-ink-accent">→</kbd> Selecionar carta na mão</li>
              <li><kbd className="rounded border border-border-strong px-1.5 py-0.5 text-ink-accent">E</kbd> Encerrar turno</li>
              <li><kbd className="rounded border border-border-strong px-1.5 py-0.5 text-ink-accent">Enter</kbd> / <kbd className="rounded border border-border-strong px-1.5 py-0.5 text-ink-accent">Espaço</kbd> Confirmar / Continuar</li>
              <li><kbd className="rounded border border-border-strong px-1.5 py-0.5 text-ink-accent">R</kbd> Repetir áudio japonês (TTS)</li>
              <li><kbd className="rounded border border-border-strong px-1.5 py-0.5 text-ink-accent">F</kbd> Alternar Furigana (3 modos no Leitor)</li>
              <li><kbd className="rounded border border-border-strong px-1.5 py-0.5 text-ink-accent">M</kbd> Extrair palavra focada para a Rede (Mineração 1 clique)</li>
              <li><kbd className="rounded border border-border-strong px-1.5 py-0.5 text-ink-accent">Esc</kbd> Fechar modal / cancelar carta</li>
              <li><kbd className="rounded border border-border-strong px-1.5 py-0.5 text-ink-accent">?</kbd> Abrir / fechar este mapa de controles</li>
            </ul>
            <div className="mt-3 rounded border border-border-subtle bg-bg-surface p-2.5 text-[11px] text-ink-info">
              Dica: Pressionar qualquer botão permitido do DualSense troca automaticamente todos os ícones da tela para PlayStation. Você também pode alternar para o <strong>Menu JRPG Clássico</strong> em Configurações.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
