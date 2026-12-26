import { useState } from 'react';
import { CheckCircle2, GraduationCap, X } from 'lucide-react';
import { CAMPAIGN_REGIONS } from '@/data/regions';
import { useGameStore } from '@/store/useGameStore';

interface PlacementModalProps {
  open: boolean;
  onClose: () => void;
}

const N5_PLACEMENT_GROUPS = [
  {
    id: 'grp-basic',
    title: 'Fundamentos & Tempo (Regiões 01–02)',
    description: 'Saudações, pronomes (私/これ/それ), números, horas, dias da semana e meses.',
    regionIds: ['reg-01', 'reg-02'],
  },
  {
    id: 'grp-city',
    title: 'Lugares, Transporte & Compras (Regiões 03–04)',
    description: 'Direções, estação, trem, comida, bebidas, dinheiro e contadores básicos.',
    regionIds: ['reg-03', 'reg-04'],
  },
  {
    id: 'grp-daily',
    title: 'Casa, Família & Verbos Essenciais (Regiões 05–06)',
    description: 'Família, objetos de casa, verbos N5 e formas ます / て / ない.',
    regionIds: ['reg-05', 'reg-06'],
  },
  {
    id: 'grp-adj',
    title: 'Natureza, Adjetivos & Saúde (Regiões 07–08)',
    description: 'Clima, cores, adjetivos い/な, corpo, saúde, permissão e proibição.',
    regionIds: ['reg-07', 'reg-08'],
  },
  {
    id: 'grp-adv-n5',
    title: 'Viagens, Estudo, Comparações & Síntese N5 (Regiões 09–12)',
    description: 'Desejo (たい), experiência (たことがある), comparações (より/いちばん) e opinião (と思う).',
    regionIds: ['reg-09', 'reg-10', 'reg-11', 'reg-12'],
  },
];

export function PlacementModal({ open, onClose }: PlacementModalProps) {
  const { applyQuickPlacement } = useGameStore();
  const [selectedGroups, setSelectedGroups] = useState<string[]>(['grp-basic']);
  const [appliedCount, setAppliedCount] = useState<number | null>(null);

  if (!open) return null;

  const toggleGroup = (id: string) => {
    setSelectedGroups((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleApply = async () => {
    const regionIds = N5_PLACEMENT_GROUPS.filter((g) => selectedGroups.includes(g.id)).flatMap(
      (g) => g.regionIds,
    );
    if (regionIds.length === 0) return;
    const count = await applyQuickPlacement(regionIds);
    setAppliedCount(count);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Nivelamento Rápido JLPT N5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-panel border border-border-strong bg-bg-surface shadow-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border-primary bg-bg-elevated px-5 py-3">
          <div className="flex items-center gap-2 text-sm font-bold text-ink-accent">
            <GraduationCap className="h-4 w-4" />
            <span>NIVELAMENTO RÁPIDO · MARCAR N5 COMO "JÁ DOMINO"</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-border-primary p-1 text-ink-secondary hover:border-border-strong"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5 text-xs">
          <p className="leading-relaxed text-ink-secondary">
            Já conhece o básico de japonês? Selecione os blocos do Ato I (N5) que você já domina.
            Eles entrarão no SRS como <strong>Caixa 6 (67% — Dominado)</strong>, liberando revisões
            espaçadas longas, ocultando o furigana no modo inteligente e desbloqueando os setores
            correspondentes sem travar sua progressão.
          </p>

          <div className="space-y-2">
            {N5_PLACEMENT_GROUPS.map((grp) => {
              const checked = selectedGroups.includes(grp.id);
              const regionNames = grp.regionIds
                .map((id) => CAMPAIGN_REGIONS.find((r) => r.id === id)?.name)
                .filter(Boolean)
                .join(' · ');

              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => toggleGroup(grp.id)}
                  className={`flex w-full items-start gap-3 rounded-card border p-3 text-left transition ${
                    checked
                      ? 'border-ink-accent bg-ink-accent/15'
                      : 'border-border-primary bg-bg-app/80 hover:border-border-strong'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? 'border-ink-accent bg-ink-accent text-bg-app'
                        : 'border-border-strong bg-bg-surface'
                    }`}
                  >
                    {checked && <CheckCircle2 className="h-3.5 w-3.5" />}
                  </div>
                  <div>
                    <div className="font-bold text-ink-primary">{grp.title}</div>
                    <div className="mt-0.5 text-ink-secondary">{grp.description}</div>
                    <div className="mt-1 text-[10px] text-ink-muted">{regionNames}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {appliedCount !== null && (
            <div className="rounded border border-ink-accent bg-ink-accent/15 p-3 text-ink-accent">
              Nivelamento aplicado com sucesso! <strong>{appliedCount} itens</strong> foram marcados
              como dominados no SRS e seus setores liberados.
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border-primary bg-bg-elevated px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-control border border-border-primary bg-bg-app px-3.5 py-1.5 text-xs text-ink-secondary"
          >
            Fechar
          </button>
          <button
            type="button"
            disabled={selectedGroups.length === 0}
            onClick={() => void handleApply()}
            className="inline-flex items-center gap-1.5 rounded-control border border-ink-accent bg-ink-accent/20 px-4 py-1.5 text-xs font-bold text-ink-accent hover:bg-ink-accent/30 disabled:opacity-40"
          >
            <CheckCircle2 className="h-4 w-4" />
            CONFIRMAR NIVELAMENTO ({selectedGroups.length} bloco(s))
          </button>
        </div>
      </div>
    </div>
  );
}
