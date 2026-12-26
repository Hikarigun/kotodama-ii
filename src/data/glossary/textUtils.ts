const CORRUPTED_TEXT_REGEX =
  /[\uFFFD\u0000-\u0008\u000B\u000C\u000E-\u001F]|&(?:amp|lt|gt|quot|#\d+);|Ã[£©¡ª³º§]|â€/;

export function isCorruptedText(text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  if (CORRUPTED_TEXT_REGEX.test(t)) return true;
  return false;
}

const PT_EN_STOPWORDS = new Set([
  'a', 'o', 'e', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'um', 'uma', 'para', 'por', 'com', 'sem', 'se', 'ao', 'aos', 'ou', 'que', 'os', 'as',
  'to', 'the', 'of', 'in', 'on', 'at', 'for', 'with', 'from', 'by', 'an', 'or', 'and',
  'be', 'is', 'are', 'something', 'someone', 'algo', 'alguem', 'pessoa', 'coisa',
  'sufixo', 'prefixo', 'contador', 'polido', 'formal', 'informal', 'humilde', 'honorifico',
  'adjetivo', 'verbo', 'intransitivo', 'transitivo', 'auxiliar', 'meu', 'minha',
]);

/**
 * Extracts normalized semantic tokens (accent-folded lowercase words) from PT + EN meanings
 * for airtight anti-synonym intersection blocking in quizValidator.ts.
 */
export function extractSemanticTokens(texts: string[]): string[] {
  const tokens = new Set<string>();
  for (const raw of texts) {
    if (!raw) continue;
    const withoutParens = raw.replace(/\([^)]*\)/g, ' ');
    const folded = withoutParens
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ');
    for (const tok of folded.split(' ')) {
      if (tok.length >= 2 && !PT_EN_STOPWORDS.has(tok)) {
        tokens.add(tok);
      }
    }
  }
  return Array.from(tokens).sort();
}
