import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { auditThemePalette } from '@/core/themeContrast';
import { THEME_CATALOG } from '@/data/themes';
import type { ThemeId } from '@/types/theme';

const TOKENS_CSS = fs.readFileSync(
  path.resolve(process.cwd(), 'src/styles/tokens.css'),
  'utf-8',
);
const THEMES_CSS = fs.readFileSync(
  path.resolve(process.cwd(), 'src/styles/themes.css'),
  'utf-8',
);

function extractThemeBlock(css: string, themeId: ThemeId): string {
  const marker = `[data-theme='${themeId}']`;
  const start = css.indexOf(marker);
  if (start < 0) return '';
  const openBrace = css.indexOf('{', start);
  const closeBrace = css.indexOf('}', openBrace);
  return css.slice(openBrace + 1, closeBrace);
}

function readCssVar(block: string, varName: string): string | null {
  const re = new RegExp(`${varName}\\s*:\\s*([^;]+);`);
  const m = block.match(re);
  return m ? m[1]!.trim() : null;
}

describe('Phase 6 — Theme Studio: 7 Skins, WCAG AA/AAA Contrast, Kanji Crispness & DualSense Focus', () => {
  it('defines all 4 required families / 7 complete skins in THEME_CATALOG and tokens.css', () => {
    const ids = THEME_CATALOG.map((t) => t.id);
    expect(ids).toEqual([
      'os1994-green',
      'os1994-amber',
      'win95',
      'frutiger-light',
      'frutiger-aurora',
      'modern-dark',
      'modern-light',
    ]);

    for (const theme of THEME_CATALOG) {
      const block = extractThemeBlock(TOKENS_CSS, theme.id);
      expect(block.length).toBeGreaterThan(50);

      // Verify exact 1:1 parity between THEME_CATALOG audited palette and tokens.css!
      expect(readCssVar(block, '--bg-app')).toBe(theme.palette.bgApp);
      expect(readCssVar(block, '--bg-surface')).toBe(theme.palette.bgSurface);
      expect(readCssVar(block, '--bg-arena')).toBe(theme.palette.bgArena);
      expect(readCssVar(block, '--text-primary')).toBe(theme.palette.textPrimary);
      expect(readCssVar(block, '--text-secondary')).toBe(theme.palette.textSecondary);
      expect(readCssVar(block, '--text-muted')).toBe(theme.palette.textMuted);
      expect(readCssVar(block, '--text-accent')).toBe(theme.palette.textAccent);
      expect(readCssVar(block, '--text-warning')).toBe(theme.palette.textWarning);
      expect(readCssVar(block, '--text-danger')).toBe(theme.palette.textDanger);
      expect(readCssVar(block, '--text-info')).toBe(theme.palette.textInfo);
      expect(readCssVar(block, '--text-heal')).toBe(theme.palette.textHeal);
      expect(readCssVar(block, '--text-echo')).toBe(theme.palette.textEcho);
      expect(readCssVar(block, '--focus-ring')).toBe(theme.palette.focusRing);

      // Ruby line-height >= 1.9 in EVERY theme (SPEC §8)
      const rubyLh = Number(readCssVar(block, '--ruby-line-height'));
      expect(rubyLh).toBeGreaterThanOrEqual(1.9);
    }

    // Noto Sans JP always configured in root & themes.css
    expect(TOKENS_CSS).toContain("'Noto Sans JP'");
    expect(THEMES_CSS).toContain('font-family: var(--font-jp) !important;');
  });

  it('passes strict WCAG 2.1 AA/AAA contrast audit on ALL 7 themes (including DualSense focus & arena)', () => {
    for (const theme of THEME_CATALOG) {
      const report = auditThemePalette(theme.palette);
      const failures = report.checks.filter((c) => !c.pass);
      expect(failures, `Falha WCAG no tema ${theme.id}: ${JSON.stringify(failures)}`).toEqual([]);
      expect(report.allPassed).toBe(true);
      expect(report.primaryRatio).toBeGreaterThanOrEqual(7.0); // AAA on primary kanji/text
      expect(report.minRatio).toBeGreaterThanOrEqual(4.5); // AA+ across every semantic role
    }
  });

  it('includes dedicated Win95 bevels/titlebars/segmented progress/taskbar and Frutiger Aero glass/glossy rules', () => {
    expect(THEMES_CSS).toContain("[data-theme='win95'] .kd-win95-titlebar");
    expect(THEMES_CSS).toContain('#000080');
    expect(THEMES_CSS).toContain('repeating-linear-gradient');
    expect(THEMES_CSS).toContain("[data-theme='win95'] .kd-taskbar");
    expect(THEMES_CSS).toContain("[data-theme='win95'] button.rounded-card:not(:disabled):active");
    expect(THEMES_CSS).toContain("[data-theme='frutiger-light'] .rounded-panel");
    expect(THEMES_CSS).toContain("[data-theme='frutiger-aurora'] .rounded-panel");
    expect(THEMES_CSS).toContain('backdrop-filter: blur(14px)');
    expect(THEMES_CSS).toContain("[data-gamepad-focused='true']");
  });
});
