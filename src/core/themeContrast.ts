export interface RgbColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface ThemePaletteAuditInput {
  bgApp: string;
  bgSurface: string;
  bgElevated: string;
  bgArena: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textAccent: string;
  textWarning: string;
  textDanger: string;
  textInfo: string;
  textHeal: string;
  textEcho: string;
  focusRing: string;
  /** Optional arena-scoped primary text when arena has dark CRT screen inside a light OS (e.g. Win95) */
  arenaTextPrimary?: string;
}

export interface ContrastCheckItem {
  key: string;
  label: string;
  foreground: string;
  background: string;
  ratio: number;
  minRequired: number;
  grade: 'AAA' | 'AA' | 'AA-Large' | 'FAIL';
  pass: boolean;
}

export interface ThemeContrastReport {
  allPassed: boolean;
  minRatio: number;
  primaryRatio: number;
  checks: ContrastCheckItem[];
}

export function parseCssColor(raw: string): RgbColor {
  const s = raw.trim();
  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      return {
        r: parseInt(hex[0]! + hex[0]!, 16),
        g: parseInt(hex[1]! + hex[1]!, 16),
        b: parseInt(hex[2]! + hex[2]!, 16),
        a: 1,
      };
    }
    if (hex.length === 6) {
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
        a: 1,
      };
    }
  }
  const rgba = s.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i,
  );
  if (rgba) {
    return {
      r: Number(rgba[1]),
      g: Number(rgba[2]),
      b: Number(rgba[3]),
      a: rgba[4] !== undefined ? Number(rgba[4]) : 1,
    };
  }
  throw new Error(`Cor CSS não suportada na auditoria WCAG: "${raw}"`);
}

export function compositeOver(fg: RgbColor, bg: RgbColor): RgbColor {
  const a = fg.a;
  return {
    r: Math.round(fg.r * a + bg.r * (1 - a)),
    g: Math.round(fg.g * a + bg.g * (1 - a)),
    b: Math.round(fg.b * a + bg.b * (1 - a)),
    a: 1,
  };
}

function channelToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(rgb: RgbColor): number {
  const r = channelToLinear(rgb.r);
  const g = channelToLinear(rgb.g);
  const b = channelToLinear(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Official WCAG 2.1 contrast ratio between foreground and background (handling alpha compositing).
 */
export function contrastRatio(fgRaw: string, bgRaw: string, baseBgRaw = '#000000'): number {
  const base = parseCssColor(baseBgRaw);
  const bgParsed = parseCssColor(bgRaw);
  const bgOpaque = bgParsed.a < 1 ? compositeOver(bgParsed, base) : bgParsed;
  const fgParsed = parseCssColor(fgRaw);
  const fgOpaque = fgParsed.a < 1 ? compositeOver(fgParsed, bgOpaque) : fgParsed;

  const l1 = relativeLuminance(fgOpaque);
  const l2 = relativeLuminance(bgOpaque);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function wcagGrade(ratio: number): 'AAA' | 'AA' | 'AA-Large' | 'FAIL' {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA-Large';
  return 'FAIL';
}

export function auditThemePalette(p: ThemePaletteAuditInput): ThemeContrastReport {
  const specs: Array<{ key: string; label: string; fg: string; bg: string; min: number }> = [
    { key: 'primary', label: 'Texto Principal / Kanji', fg: p.textPrimary, bg: p.bgSurface, min: 7.0 },
    { key: 'secondary', label: 'Texto Secundário / Furigana', fg: p.textSecondary, bg: p.bgSurface, min: 4.5 },
    { key: 'muted', label: 'Metadados / Auxiliar', fg: p.textMuted, bg: p.bgSurface, min: 4.5 },
    { key: 'accent', label: 'Acento Principal', fg: p.textAccent, bg: p.bgSurface, min: 4.5 },
    { key: 'warning', label: 'Aviso / Ressonância', fg: p.textWarning, bg: p.bgSurface, min: 4.5 },
    { key: 'danger', label: 'Perigo / Dano', fg: p.textDanger, bg: p.bgSurface, min: 4.5 },
    { key: 'info', label: 'Escudo / Info', fg: p.textInfo, bg: p.bgSurface, min: 4.5 },
    { key: 'heal', label: 'Carta Cura', fg: p.textHeal, bg: p.bgSurface, min: 4.5 },
    { key: 'echo', label: 'Carta Eco Pessoal', fg: p.textEcho, bg: p.bgSurface, min: 4.5 },
    { key: 'focus', label: 'Foco DualSense', fg: p.focusRing, bg: p.bgSurface, min: 4.5 },
    {
      key: 'arena',
      label: 'Arena de Combate',
      fg: p.arenaTextPrimary ?? p.textPrimary,
      bg: p.bgArena,
      min: 7.0,
    },
  ];

  const checks: ContrastCheckItem[] = specs.map((s) => {
    const ratio = contrastRatio(s.fg, s.bg, p.bgApp);
    return {
      key: s.key,
      label: s.label,
      foreground: s.fg,
      background: s.bg,
      ratio,
      minRequired: s.min,
      grade: wcagGrade(ratio),
      pass: ratio >= s.min,
    };
  });

  const minRatio = Math.min(...checks.map((c) => c.ratio));
  const primaryRatio = checks[0]?.ratio ?? 0;

  return {
    allPassed: checks.every((c) => c.pass),
    minRatio,
    primaryRatio,
    checks,
  };
}
