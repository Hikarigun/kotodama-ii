import type { InputMode } from '@/types/input';

export type PsIconKind =
  | 'cross'
  | 'circle'
  | 'square'
  | 'triangle'
  | 'l1'
  | 'r1'
  | 'dpad'
  | 'dpad-lr'
  | 'options'
  | 'create';

interface PsButtonIconProps {
  icon: PsIconKind;
  size?: number;
  className?: string;
}

/**
 * Lightweight inline SVG PlayStation DualSense icons (SPEC §3 & §7).
 * Intentionally excludes L2/R2 trigger icons — triggers are never used in KOTODAMA II.
 */
export function PsButtonIcon({ icon, size = 18, className = '' }: PsButtonIconProps) {
  switch (icon) {
    case 'cross':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={`inline-block shrink-0 ${className}`} aria-label="Botão X (Cross)">
          <circle cx="12" cy="12" r="10.5" fill="var(--bg-app)" stroke="#7ab8ff" strokeWidth="1.8" />
          <path d="M8 8L16 16M16 8L8 16" stroke="#7ab8ff" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'circle':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={`inline-block shrink-0 ${className}`} aria-label="Botão Círculo">
          <circle cx="12" cy="12" r="10.5" fill="var(--bg-app)" stroke="#ff8f8f" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="5" fill="none" stroke="#ff8f8f" strokeWidth="2.2" />
        </svg>
      );
    case 'square':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={`inline-block shrink-0 ${className}`} aria-label="Botão Quadrado">
          <circle cx="12" cy="12" r="10.5" fill="var(--bg-app)" stroke="#e49bff" strokeWidth="1.8" />
          <rect x="7.5" y="7.5" width="9" height="9" rx="1" fill="none" stroke="#e49bff" strokeWidth="2.1" />
        </svg>
      );
    case 'triangle':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={`inline-block shrink-0 ${className}`} aria-label="Botão Triângulo">
          <circle cx="12" cy="12" r="10.5" fill="var(--bg-app)" stroke="#88f7b2" strokeWidth="1.8" />
          <polygon points="12,6.5 17.2,15.8 6.8,15.8" fill="none" stroke="#88f7b2" strokeWidth="2.1" strokeLinejoin="round" />
        </svg>
      );
    case 'l1':
      return (
        <svg width={Math.round(size * 1.45)} height={size} viewBox="0 0 34 22" className={`inline-block shrink-0 ${className}`} aria-label="Botão L1">
          <rect x="1.5" y="2.5" width="31" height="17" rx="6" fill="var(--bg-app)" stroke="var(--text-accent)" strokeWidth="1.6" />
          <text x="17" y="15" textAnchor="middle" fontSize="10.5" fontWeight="700" fontFamily="IBM Plex Mono, monospace" fill="var(--text-accent)">L1</text>
        </svg>
      );
    case 'r1':
      return (
        <svg width={Math.round(size * 1.45)} height={size} viewBox="0 0 34 22" className={`inline-block shrink-0 ${className}`} aria-label="Botão R1">
          <rect x="1.5" y="2.5" width="31" height="17" rx="6" fill="var(--bg-app)" stroke="var(--text-accent)" strokeWidth="1.6" />
          <text x="17" y="15" textAnchor="middle" fontSize="10.5" fontWeight="700" fontFamily="IBM Plex Mono, monospace" fill="var(--text-accent)">R1</text>
        </svg>
      );
    case 'dpad':
    case 'dpad-lr':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" className={`inline-block shrink-0 ${className}`} aria-label="D-Pad">
          <path
            d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z"
            fill="var(--bg-app)"
            stroke="var(--text-secondary)"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {icon === 'dpad-lr' ? (
            <>
              <path d="M5.5 12h3M15.5 12h3" stroke="var(--text-accent)" strokeWidth="2" strokeLinecap="round" />
            </>
          ) : (
            <circle cx="12" cy="12" r="2" fill="var(--text-accent)" />
          )}
        </svg>
      );
    case 'options':
      return (
        <svg width={Math.round(size * 1.6)} height={size} viewBox="0 0 38 22" className={`inline-block shrink-0 ${className}`} aria-label="Botão Options">
          <rect x="1.5" y="2.5" width="35" height="17" rx="8" fill="var(--bg-app)" stroke="var(--text-warning)" strokeWidth="1.5" />
          <text x="19" y="14.5" textAnchor="middle" fontSize="8.5" fontWeight="700" fontFamily="IBM Plex Mono, monospace" fill="var(--text-warning)">OPT</text>
        </svg>
      );
    case 'create':
      return (
        <svg width={Math.round(size * 1.6)} height={size} viewBox="0 0 38 22" className={`inline-block shrink-0 ${className}`} aria-label="Botão Create">
          <rect x="1.5" y="2.5" width="35" height="17" rx="8" fill="var(--bg-app)" stroke="var(--text-info)" strokeWidth="1.5" />
          <text x="19" y="14.5" textAnchor="middle" fontSize="8" fontWeight="700" fontFamily="IBM Plex Mono, monospace" fill="var(--text-info)">CRT</text>
        </svg>
      );
  }
}

interface ControlPromptProps {
  inputMode: InputMode;
  keyLabel: string;
  psIcon: PsIconKind;
  label?: string;
  size?: number;
}

export function ControlPrompt({
  inputMode,
  keyLabel,
  psIcon,
  label,
  size = 16,
}: ControlPromptProps) {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-ink-secondary">
      {inputMode === 'gamepad' ? (
        <PsButtonIcon icon={psIcon} size={size} />
      ) : (
        <kbd className="rounded border border-border-strong bg-bg-app px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-accent">
          {keyLabel}
        </kbd>
      )}
      {label && <span>{label}</span>}
    </span>
  );
}
