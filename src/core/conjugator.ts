import type { GodanEnding, JlptLevel, VerbAdjEntry } from '@/types/content';
import type { ConjugationForm, IConjugator } from './contracts';

interface GodanRow {
  a: string;
  i: string;
  e: string;
  o: string;
  te: string;
  ta: string;
}

const GODAN_TABLE: Record<GodanEnding, GodanRow> = {
  う: { a: 'わ', i: 'い', e: 'え', o: 'お', te: 'って', ta: 'った' },
  く: { a: 'か', i: 'き', e: 'け', o: 'こ', te: 'いて', ta: 'いた' },
  ぐ: { a: 'が', i: 'ぎ', e: 'げ', o: 'ご', te: 'いで', ta: 'いだ' },
  す: { a: 'さ', i: 'し', e: 'せ', o: 'そ', te: 'して', ta: 'した' },
  つ: { a: 'た', i: 'ち', e: 'て', o: 'と', te: 'って', ta: 'った' },
  ぬ: { a: 'な', i: 'に', e: 'ね', o: 'の', te: 'んで', ta: 'んだ' },
  ぶ: { a: 'ば', i: 'び', e: 'べ', o: 'ぼ', te: 'んで', ta: 'んだ' },
  む: { a: 'ま', i: 'み', e: 'め', o: 'も', te: 'んで', ta: 'んだ' },
  る: { a: 'ら', i: 'り', e: 'れ', o: 'ろ', te: 'って', ta: 'った' },
};

const HONORIFIC_RU_VERBS = new Set([
  'いらっしゃる',
  'おっしゃる',
  'くださる',
  '下さる',
  'なさる',
  'ござる',
]);

export const CONJUGATION_FORM_LABELS_PT: Record<ConjugationForm, string> = {
  masu: 'Forma Polida (ます / です)',
  masen: 'Negativo Polido (ません / じゃないです)',
  mashita: 'Passado Polido (ました / でした)',
  masendeshita: 'Passado Negativo Polido (ませんでした)',
  te: 'Forma て (conexão / pedido)',
  ta: 'Passado Simples (た / かった)',
  nai: 'Negativo Simples (ない / くない)',
  nakatta: 'Passado Negativo Simples (なかった)',
  potential: 'Forma Potencial (poder / conseguir)',
  volitional: 'Forma Volicional (vamos / intenção)',
  passive: 'Voz Passiva (ser ~ado)',
  causative: 'Forma Causativa (fazer / deixar ~ar)',
  conditional_ba: 'Condicional ば (se...)',
  imperative: 'Forma Imperativa (comando)',
};

const N5_VERB_FORMS: ConjugationForm[] = [
  'masu',
  'masen',
  'mashita',
  'masendeshita',
  'te',
  'ta',
  'nai',
  'nakatta',
];

const N4_PLUS_VERB_FORMS: ConjugationForm[] = [
  ...N5_VERB_FORMS,
  'potential',
  'volitional',
  'passive',
  'causative',
  'conditional_ba',
  'imperative',
];

const N5_ADJ_FORMS: ConjugationForm[] = [
  'masu',
  'masen',
  'mashita',
  'masendeshita',
  'te',
  'ta',
  'nai',
  'nakatta',
];

const N4_PLUS_ADJ_FORMS: ConjugationForm[] = [...N5_ADJ_FORMS, 'conditional_ba'];

/**
 * Returns conjugation forms pedagogically valid for the entry's class and JLPT level.
 */
export function getAllowedConjugationForms(
  entry: VerbAdjEntry,
  maxJlpt: JlptLevel = entry.jlpt,
): ConjugationForm[] {
  const isN5Only = maxJlpt === 5;
  if (entry.conjugationClass === 'i-adj' || entry.conjugationClass === 'na-adj') {
    return isN5Only ? [...N5_ADJ_FORMS] : [...N4_PLUS_ADJ_FORMS];
  }
  // ある / 有る does not normally take passive/causative/volitional/imperative in learner drills
  if (entry.specialRule === 'aru') {
    return isN5Only ? [...N5_VERB_FORMS] : [...N5_VERB_FORMS, 'conditional_ba'];
  }
  // Honorific polite verbs skip passive/causative/imperative drills
  if (HONORIFIC_RU_VERBS.has(entry.dictionaryForm) || HONORIFIC_RU_VERBS.has(entry.reading)) {
    return ['masu', 'masen', 'mashita', 'masendeshita', 'te', 'ta', 'nai', 'nakatta'];
  }
  return isN5Only ? [...N5_VERB_FORMS] : [...N4_PLUS_VERB_FORMS];
}

function conjugateSurface(
  surface: string,
  entry: VerbAdjEntry,
  form: ConjugationForm,
  isReading: boolean,
): string {
  const cls = entry.conjugationClass;

  // 1. Irregular 来る (くる) — handles kanji/kana reading shift cleanly
  if (cls === 'kuru' || entry.specialRule === 'kuru') {
    const prefix = surface.endsWith('来る')
      ? surface.slice(0, -2)
      : surface.endsWith('くる')
        ? surface.slice(0, -2)
        : '';
    const usesKanji = !isReading && surface.endsWith('来る');
    const ki = usesKanji ? '来' : 'き';
    const ko = usesKanji ? '来' : 'こ';
    const ku = usesKanji ? '来' : 'く';
    switch (form) {
      case 'masu': return `${prefix}${ki}ます`;
      case 'masen': return `${prefix}${ki}ません`;
      case 'mashita': return `${prefix}${ki}ました`;
      case 'masendeshita': return `${prefix}${ki}ませんでした`;
      case 'te': return `${prefix}${ki}て`;
      case 'ta': return `${prefix}${ki}た`;
      case 'nai': return `${prefix}${ko}ない`;
      case 'nakatta': return `${prefix}${ko}なかった`;
      case 'potential': return `${prefix}${ko}られる`;
      case 'volitional': return `${prefix}${ko}よう`;
      case 'passive': return `${prefix}${ko}られる`;
      case 'causative': return `${prefix}${ko}させる`;
      case 'conditional_ba': return `${prefix}${ku}れば`;
      case 'imperative': return `${prefix}${ko}い`;
    }
  }

  // 2. Irregular する & 〜する compounds
  if (cls === 'suru' || entry.specialRule === 'suru') {
    const stem = surface.endsWith('する') ? surface.slice(0, -2) : surface;
    switch (form) {
      case 'masu': return `${stem}します`;
      case 'masen': return `${stem}しません`;
      case 'mashita': return `${stem}しました`;
      case 'masendeshita': return `${stem}しませんでした`;
      case 'te': return `${stem}して`;
      case 'ta': return `${stem}した`;
      case 'nai': return `${stem}しない`;
      case 'nakatta': return `${stem}しなかった`;
      case 'potential': return `${stem}できる`;
      case 'volitional': return `${stem}しよう`;
      case 'passive': return `${stem}される`;
      case 'causative': return `${stem}させる`;
      case 'conditional_ba': return `${stem}すれば`;
      case 'imperative': return `${stem}しろ`;
    }
  }

  // 3. i-adjectives (including いい / 良い / かっこいい exception)
  if (cls === 'i-adj') {
    const isIiException =
      entry.specialRule === 'ii' ||
      entry.dictionaryForm === 'いい' ||
      entry.dictionaryForm === '良い' ||
      entry.reading === 'いい' ||
      entry.reading.endsWith('かっこいい');

    const stem = isIiException
      ? surface.endsWith('いい')
        ? `${surface.slice(0, -2)}よ`
        : surface.endsWith('良い')
          ? `${surface.slice(0, -2)}${isReading ? 'よ' : '良'}`
          : surface.slice(0, -1)
      : surface.endsWith('い')
        ? surface.slice(0, -1)
        : surface;

    switch (form) {
      case 'masu': return `${surface}です`;
      case 'masen': return `${stem}くないです`;
      case 'mashita': return `${stem}かったです`;
      case 'masendeshita': return `${stem}くなかったです`;
      case 'te': return `${stem}くて`;
      case 'ta': return `${stem}かった`;
      case 'nai': return `${stem}くない`;
      case 'nakatta': return `${stem}くなかった`;
      case 'conditional_ba': return `${stem}ければ`;
      default:
        throw new Error(`Forma verbal "${form}" não aplicável ao adjetivo い "${surface}".`);
    }
  }

  // 4. na-adjectives
  if (cls === 'na-adj') {
    const stem = surface.endsWith('な') ? surface.slice(0, -1) : surface;
    switch (form) {
      case 'masu': return `${stem}です`;
      case 'masen': return `${stem}じゃないです`;
      case 'mashita': return `${stem}でした`;
      case 'masendeshita': return `${stem}じゃなかったです`;
      case 'te': return `${stem}で`;
      case 'ta': return `${stem}だった`;
      case 'nai': return `${stem}じゃない`;
      case 'nakatta': return `${stem}じゃなかった`;
      case 'conditional_ba': return `${stem}なら`;
      default:
        throw new Error(`Forma verbal "${form}" não aplicável ao adjetivo な "${surface}".`);
    }
  }

  // 5. Ichidan verbs (一段)
  if (cls === 'ichidan') {
    const stem = surface.endsWith('る') ? surface.slice(0, -1) : surface;
    switch (form) {
      case 'masu': return `${stem}ます`;
      case 'masen': return `${stem}ません`;
      case 'mashita': return `${stem}ました`;
      case 'masendeshita': return `${stem}ませんでした`;
      case 'te': return `${stem}て`;
      case 'ta': return `${stem}た`;
      case 'nai': return `${stem}ない`;
      case 'nakatta': return `${stem}なかった`;
      case 'potential': return `${stem}られる`;
      case 'volitional': return `${stem}よう`;
      case 'passive': return `${stem}られる`;
      case 'causative': return `${stem}させる`;
      case 'conditional_ba': return `${stem}れば`;
      case 'imperative':
        return entry.reading === 'くれる' ? `${stem}` : `${stem}ろ`;
    }
  }

  // 6. Godan verbs (五段) — including 行く, ある, honorific -る, and all Godan -る verbs
  const ending = (entry.godanEnding ?? surface.slice(-1)) as GodanEnding;
  const row = GODAN_TABLE[ending];
  if (!row) {
    throw new Error(`Terminação Godan desconhecida "${ending}" em "${surface}".`);
  }
  const stem = surface.slice(0, -1);

  // Special rule: ある / 有る → ない / なかった (never あらない)
  if (entry.specialRule === 'aru') {
    if (form === 'nai') return 'ない';
    if (form === 'nakatta') return 'なかった';
  }

  // Special rule: 行く → 行って / 行った (never 行いて / 行いた)
  if (entry.specialRule === 'iku') {
    if (form === 'te') return `${stem}って`;
    if (form === 'ta') return `${stem}った`;
  }

  // Special rule: Honorific Godan -る (いらっしゃる → いらっしゃいます, いらっしゃい)
  const isHonorificRu =
    HONORIFIC_RU_VERBS.has(entry.dictionaryForm) || HONORIFIC_RU_VERBS.has(entry.reading);
  const masuStem = isHonorificRu ? `${stem}い` : `${stem}${row.i}`;

  switch (form) {
    case 'masu': return `${masuStem}ます`;
    case 'masen': return `${masuStem}ません`;
    case 'mashita': return `${masuStem}ました`;
    case 'masendeshita': return `${masuStem}ませんでした`;
    case 'te': return `${stem}${row.te}`;
    case 'ta': return `${stem}${row.ta}`;
    case 'nai': return `${stem}${row.a}ない`;
    case 'nakatta': return `${stem}${row.a}なかった`;
    case 'potential': return `${stem}${row.e}る`;
    case 'volitional': return `${stem}${row.o}う`;
    case 'passive': return `${stem}${row.a}れる`;
    case 'causative': return `${stem}${row.a}せる`;
    case 'conditional_ba': return `${stem}${row.e}ば`;
    case 'imperative': return isHonorificRu ? `${stem}い` : `${stem}${row.e}`;
  }
}

/**
 * Generates pedagogical wrong-morphology trap candidates (e.g., treating a Godan -る verb
 * as Ichidan, or ignoring 行く/いい/ある exceptions) so distractors test real mastery
 * without ever being acceptable alternate forms.
 */
function generateMorphologicalTraps(entry: VerbAdjEntry, targetForm: ConjugationForm): string[] {
  const s = entry.dictionaryForm;
  const traps: string[] = [];

  if (entry.specialRule === 'iku') {
    if (targetForm === 'te') traps.push(`${s.slice(0, -1)}いて`, `${s.slice(0, -1)}んで`);
    if (targetForm === 'ta') traps.push(`${s.slice(0, -1)}いた`, `${s.slice(0, -1)}んだ`);
  }

  if (entry.specialRule === 'aru') {
    if (targetForm === 'nai') traps.push('あらない', 'あない');
    if (targetForm === 'nakatta') traps.push('あらなかった', 'あなかった');
  }

  if (entry.specialRule === 'ii' || entry.dictionaryForm === 'いい') {
    if (targetForm === 'nai') traps.push('いくない');
    if (targetForm === 'ta') traps.push('いかった');
    if (targetForm === 'nakatta') traps.push('いくなかった');
    if (targetForm === 'te') traps.push('いくて');
    if (targetForm === 'conditional_ba') traps.push('いければ');
    if (targetForm === 'masen') traps.push('いくないです');
    if (targetForm === 'mashita') traps.push('いかったです');
    if (targetForm === 'masendeshita') traps.push('いくなかったです');
  }

  // Godan -る verbs (帰る, 走る, 入る, 知る, 切る, 喋る...) mistakenly conjugated as Ichidan
  if (entry.conjugationClass === 'godan' && entry.isGodanRuException) {
    const stem = s.slice(0, -1);
    if (targetForm === 'te') traps.push(`${stem}て`);
    if (targetForm === 'ta') traps.push(`${stem}た`);
    if (targetForm === 'nai') traps.push(`${stem}ない`);
    if (targetForm === 'nakatta') traps.push(`${stem}なかった`);
    if (targetForm === 'masu') traps.push(`${stem}ます`);
    if (targetForm === 'masen') traps.push(`${stem}ません`);
    if (targetForm === 'mashita') traps.push(`${stem}ました`);
    if (targetForm === 'potential') traps.push(`${stem}られる`);
  }

  // Ichidan mistakenly conjugated as Godan -る
  if (entry.conjugationClass === 'ichidan' && s.endsWith('る')) {
    const stem = s.slice(0, -1);
    if (targetForm === 'te') traps.push(`${stem}って`);
    if (targetForm === 'ta') traps.push(`${stem}った`);
    if (targetForm === 'nai') traps.push(`${stem}らない`);
    if (targetForm === 'masu') traps.push(`${stem}ります`);
    if (targetForm === 'volitional') traps.push(`${stem}ろう`);
  }

  return traps;
}

export function explainConjugation(entry: VerbAdjEntry, form: ConjugationForm): string {
  const result = conjugator.conjugate(entry, form);
  const readingResult = conjugateReading(entry, form);
  const label = CONJUGATION_FORM_LABELS_PT[form];

  if (entry.specialRule === 'iku' && (form === 'te' || form === 'ta')) {
    return `Exceção clássica de 「行く」 (${entry.meaning}): na ${label}, não vira 行いて/行いた — contrai irregularmente para 「${result}」 (${readingResult}).`;
  }
  if (entry.specialRule === 'aru' && (form === 'nai' || form === 'nakatta')) {
    return `Exceção de 「${entry.dictionaryForm}」 (${entry.meaning}): o negativo simples substitui totalmente o verbo por 「${result}」.`;
  }
  if (entry.specialRule === 'ii' && form !== 'masu') {
    return `Exceção do adjetivo 「いい」 (${entry.meaning}): todas as flexões usam a raiz original 「よ」 → 「${result}」 (${readingResult}).`;
  }
  if (entry.conjugationClass === 'godan' && entry.isGodanRuException) {
    return `「${entry.dictionaryForm}」 (${entry.reading} · ${entry.meaning}) é um verbo Godan terminado em る (não Ichidan!): na ${label}, conjuga-se como 「${result}」 (${readingResult}).`;
  }
  const classLabels: Record<VerbAdjEntry['conjugationClass'], string> = {
    godan: `verbo Godan (${entry.godanEnding ?? ''})`,
    ichidan: 'verbo Ichidan',
    suru: 'verbo irregular する',
    kuru: 'verbo irregular 来る',
    'i-adj': 'adjetivo い',
    'na-adj': 'adjetivo な',
  };
  return `「${entry.dictionaryForm}」 (${entry.reading} · ${entry.meaning}) é ${classLabels[entry.conjugationClass]}. Na ${label}, a forma correta é 「${result}」 (${readingResult}).`;
}

export function conjugateReading(entry: VerbAdjEntry, form: ConjugationForm): string {
  return conjugateSurface(entry.reading, entry, form, true);
}

export const conjugator: IConjugator = {
  conjugate(entry: VerbAdjEntry, form: ConjugationForm): string {
    return conjugateSurface(entry.dictionaryForm, entry, form, false);
  },

  generateDistractors(entry: VerbAdjEntry, targetForm: ConjugationForm): string[] {
    const correct = this.conjugate(entry, targetForm);
    const distractors: string[] = [];
    const seen = new Set<string>([correct]);

    // 1. Add up to 1-2 crisp morphological traps (strictly invalid forms for this word)
    const traps = generateMorphologicalTraps(entry, targetForm);
    for (const trap of traps) {
      if (!seen.has(trap) && trap.trim().length > 0) {
        seen.add(trap);
        distractors.push(trap);
        if (distractors.length >= 2) break;
      }
    }

    // 2. Fill remaining slots with unambiguously DIFFERENT valid forms of the SAME word
    const allowed = getAllowedConjugationForms(entry, 3);
    // Avoid picking passive when target is potential on ichidan/kuru (both equal られる)
    for (const altForm of allowed) {
      if (altForm === targetForm) continue;
      const candidate = this.conjugate(entry, altForm);
      if (!seen.has(candidate)) {
        seen.add(candidate);
        distractors.push(candidate);
        if (distractors.length === 3) break;
      }
    }

    if (distractors.length !== 3) {
      throw new Error(
        `Falha ao gerar exatamente 3 distratores para "${entry.dictionaryForm}" (${targetForm}).`,
      );
    }
    return distractors;
  },
};
