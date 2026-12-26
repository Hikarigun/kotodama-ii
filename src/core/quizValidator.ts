import { extractSemanticTokens, isCorruptedText } from '@/data/glossary/textUtils';
import type { KanjiEntry, VerbAdjEntry, VocabEntry } from '@/types/content';
import type { QuizMode, QuizQuestion, QuizValidationReport } from '@/types/quiz';
import { splitIntoMoras } from './ime';
import type { IQuizValidator } from './contracts';

const MULTIPLE_CHOICE_MODES = new Set<QuizMode>([
  'meaning',
  'reverse',
  'reading',
  'kanji',
  'grammar',
  'verb',
  'listen',
]);

const VOCAB_POS_STRICT_MODES = new Set<QuizMode>(['meaning', 'reverse', 'reading', 'listen']);

export function normalizeOptionText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasTokenIntersection(a: readonly string[], b: readonly string[]): boolean {
  if (a.length === 0 || b.length === 0) return false;
  const setA = new Set(a);
  for (const tok of b) {
    if (setA.has(tok)) return true;
  }
  return false;
}

export function getKanjiSemanticTokens(kanji: KanjiEntry): string[] {
  return extractSemanticTokens([kanji.meaning, kanji.meaningEn, ...kanji.altMeanings]);
}

function hasInvalidPrimitive(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  if (typeof value === 'number' && Number.isNaN(value)) return true;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return true;
    if (trimmed === 'undefined' || trimmed === 'NaN' || trimmed.includes('undefined') || /\bNaN\b/.test(trimmed)) {
      return true;
    }
    if (isCorruptedText(trimmed)) return true;
  }
  return false;
}

export interface ExtendedValidationContext {
  unlockedRegionIds: Set<string>;
  seenItemIds: Set<string>;
  quarantinedItemIds: Set<string>;
  vocabById?: Map<string, VocabEntry>;
  kanjiByLiteral?: Map<string, KanjiEntry>;
  verbById?: Map<string, VerbAdjEntry>;
}

export const quizValidator: IQuizValidator & {
  validate(question: QuizQuestion, context: ExtendedValidationContext): QuizValidationReport;
} = {
  validate(question: QuizQuestion, context: ExtendedValidationContext): QuizValidationReport {
    const errors: string[] = [];

    // 1. Structural & undefined / NaN / empty checks (SPEC §2.3)
    if (hasInvalidPrimitive(question.id)) errors.push('Campo id inválido ou vazio.');
    if (hasInvalidPrimitive(question.itemId)) errors.push('Campo itemId inválido ou vazio.');
    if (hasInvalidPrimitive(question.regionId)) errors.push('Campo regionId inválido ou vazio.');
    if (hasInvalidPrimitive(question.prompt)) errors.push('Campo prompt inválido, vazio ou corrompido.');
    if (hasInvalidPrimitive(question.correctAnswer)) {
      errors.push('Campo correctAnswer inválido, vazio ou corrompido.');
    }
    if (hasInvalidPrimitive(question.whyRight)) {
      errors.push('Explicação whyRight vazia ou inválida.');
    }
    if (typeof question.jlpt !== 'number' || Number.isNaN(question.jlpt)) {
      errors.push('Campo jlpt inválido (NaN).');
    }

    // 2. Strict i+1 & Quarantine Gates (SPEC §2.1 & §2.4)
    const isPersonalMined = question.itemKind === 'mined' && question.regionId === 'mined';
    if (!isPersonalMined && !context.unlockedRegionIds.has(question.regionId)) {
      errors.push(
        `Violação i+1: item "${question.itemId}" pertence à região bloqueada "${question.regionId}".`,
      );
    }
    if (!context.seenItemIds.has(question.itemId)) {
      errors.push(
        `Violação i+1: item "${question.itemId}" ainda não foi visto/apresentado em Briefing.`,
      );
    }
    if (context.quarantinedItemIds.has(question.itemId)) {
      errors.push(
        `Violação de quarentena: item "${question.itemId}" está ocultado pelo jogador.`,
      );
    }

    // 3. Multiple-choice validation (meaning, reverse, reading, kanji, grammar, verb, listen)
    if (MULTIPLE_CHOICE_MODES.has(question.mode)) {
      const options = question.options;
      if (!options || options.length !== 4) {
        errors.push(
          `Modo "${question.mode}" exige exatamente 4 alternativas (obtido: ${options?.length ?? 0}).`,
        );
      } else {
        const normalizedLabels = new Set<string>();
        let correctCount = 0;
        let correctMatchesAnswer = false;

        for (const opt of options) {
          if (hasInvalidPrimitive(opt.id) || hasInvalidPrimitive(opt.label)) {
            errors.push(`Alternativa com id/label inválido: ${JSON.stringify(opt)}`);
            continue;
          }
          const norm = normalizeOptionText(opt.label);
          if (normalizedLabels.has(norm)) {
            errors.push(`Alternativa duplicada após normalização: "${opt.label}"`);
          }
          normalizedLabels.add(norm);

          if (opt.isCorrect) {
            correctCount++;
            if (normalizeOptionText(opt.label) === normalizeOptionText(question.correctAnswer)) {
              correctMatchesAnswer = true;
            }
          }
        }

        if (correctCount !== 1) {
          errors.push(`Esperada exatamente 1 alternativa correta (obtido: ${correctCount}).`);
        }
        if (!correctMatchesAnswer) {
          errors.push(
            `Gabarito "${question.correctAnswer}" ausente ou divergente das alternativas.`,
          );
        }

        // 3a. Vocab POS, Anti-Synonym & Anti-Homophone checks
        if (VOCAB_POS_STRICT_MODES.has(question.mode) && context.vocabById && !isPersonalMined) {
          const resolved: VocabEntry[] = [];
          for (const opt of options) {
            const v = context.vocabById.get(opt.id);
            if (!v) {
              errors.push(`Alternativa "${opt.id}" não encontrada na base de vocabulário.`);
              continue;
            }
            resolved.push(v);
            if (question.pos && v.pos !== question.pos) {
              errors.push(
                `Colisão de classe gramatical: alvo é "${question.pos}", mas distrator "${v.expression}" é "${v.pos}".`,
              );
            }
          }

          // Pairwise checks across all 4 resolved vocab options
          for (let i = 0; i < resolved.length; i++) {
            for (let j = i + 1; j < resolved.length; j++) {
              const a = resolved[i]!;
              const b = resolved[j]!;

              if (a.id === b.id) {
                errors.push(`Vocab duplicado nas alternativas: ${a.id}`);
              }

              // Anti-homophone & anti-homograph (strictly blocked in reading and listen)
              if (question.mode === 'reading' || question.mode === 'listen') {
                if (a.homophoneKey === b.homophoneKey) {
                  errors.push(
                    `Colisão de homófonos no modo "${question.mode}": "${a.expression}" e "${b.expression}" compartilham leitura "${a.homophoneKey}".`,
                  );
                }
                if (a.expression === b.expression) {
                  errors.push(
                    `Colisão de homógrafos no modo "${question.mode}": "${a.expression}".`,
                  );
                }
              }

              // Anti-homophone disambiguation check in meaning / reverse
              if (question.mode === 'meaning' || question.mode === 'reverse') {
                if (a.homophoneKey === b.homophoneKey) {
                  if (!a.meaning.includes('(') && !b.meaning.includes('(') && !a.disambiguator && !b.disambiguator) {
                    errors.push(
                      `Homófonos "${a.expression}" e "${b.expression}" (${a.homophoneKey}) sem desambiguador no modo "${question.mode}".`,
                    );
                  }
                }
              }

              // Anti-synonym semantic intersection check (meaning, reverse, listen)
              if (
                question.mode === 'meaning' ||
                question.mode === 'reverse' ||
                question.mode === 'listen'
              ) {
                if (hasTokenIntersection(a.semanticTokens, b.semanticTokens)) {
                  errors.push(
                    `Colisão semântica (anti-sinônimo) entre "${a.expression}" (${a.meaning}) e "${b.expression}" (${b.meaning}).`,
                  );
                }
              }
            }
          }
        }

        // 3b. Kanji anti-synonym check
        if (question.mode === 'kanji' && context.kanjiByLiteral) {
          const resolvedK: KanjiEntry[] = [];
          for (const opt of options) {
            const k = context.kanjiByLiteral.get(opt.id);
            if (!k) {
              errors.push(`Kanji "${opt.id}" não encontrado na base.`);
              continue;
            }
            resolvedK.push(k);
          }
          for (let i = 0; i < resolvedK.length; i++) {
            for (let j = i + 1; j < resolvedK.length; j++) {
              const ka = resolvedK[i]!;
              const kb = resolvedK[j]!;
              if (ka.literal === kb.literal) {
                errors.push(`Kanji duplicado nas alternativas: ${ka.literal}`);
              }
              if (hasTokenIntersection(getKanjiSemanticTokens(ka), getKanjiSemanticTokens(kb))) {
                errors.push(
                  `Colisão semântica entre kanjis "${ka.literal}" (${ka.meaning}) e "${kb.literal}" (${kb.meaning}).`,
                );
              }
            }
          }
        }

        // 3c. Grammar curated explanation-per-distractor check (SPEC §2.2)
        if (question.mode === 'grammar') {
          if (!question.whyWrongByOption) {
            errors.push('Questão de gramática sem mapa whyWrongByOption.');
          } else {
            for (const opt of options) {
              if (!opt.isCorrect) {
                const reason = question.whyWrongByOption[opt.label];
                if (hasInvalidPrimitive(reason)) {
                  errors.push(
                    `Questão de gramática "${question.itemId}" sem explicação whyWrongByOption para distrator "${opt.label}".`,
                  );
                }
              }
            }
          }
        }

        // 3d. Listen audio prompt check
        if (question.mode === 'listen' && hasInvalidPrimitive(question.promptAudioText)) {
          errors.push('Questão de escuta sem promptAudioText.');
        }
      }
    }

    // 4. Assemble mode checks
    if (question.mode === 'assemble') {
      const tokens = question.assembleTokens;
      if (!tokens || tokens.length < 3) {
        errors.push(`Modo assemble exige >= 3 blocos (obtido: ${tokens?.length ?? 0}).`);
      } else {
        if (tokens.some((t) => hasInvalidPrimitive(t))) {
          errors.push('Modo assemble contém bloco vazio ou inválido.');
        }
        // Verify exact character multiset matches correctAnswer
        const joinedSorted = tokens.join('').split('').sort().join('');
        const targetSorted = question.correctAnswer.split('').sort().join('');
        if (joinedSorted !== targetSorted) {
          errors.push(
            `Blocos de assemble não reconstroem exatamente "${question.correctAnswer}".`,
          );
        }
      }
    }

    // 5. Type mode checks (Romaji->Kana IME + DualSense Kana Blocks)
    if (question.mode === 'type') {
      if (!question.acceptedAnswers || question.acceptedAnswers.length === 0) {
        errors.push('Modo type sem acceptedAnswers.');
      } else if (!question.acceptedAnswers.includes(question.correctAnswer)) {
        errors.push('correctAnswer ausente em acceptedAnswers no modo type.');
      }

      const blocks = question.assembleTokens;
      if (!blocks || blocks.length < 4) {
        errors.push('Modo type sem blocos de kana para DualSense.');
      } else {
        // Every mora of correctAnswer must exist with sufficient multiplicity in blocks
        const reqMoras = splitIntoMoras(question.correctAnswer);
        const avail = [...blocks];
        for (const m of reqMoras) {
          const idx = avail.indexOf(m);
          if (idx < 0) {
            errors.push(`Bloco DualSense ausente para mora "${m}" de "${question.correctAnswer}".`);
            break;
          }
          avail.splice(idx, 1);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  },
};
