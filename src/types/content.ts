export type JlptLevel = 5 | 4 | 3;

export type MeaningLang = 'pt' | 'en';

export type CanonicalPos =
  | 'noun'
  | 'verb'
  | 'adj-i'
  | 'adj-na'
  | 'adverb'
  | 'expression'
  | 'pronoun'
  | 'particle'
  | 'counter'
  | 'conjunction'
  | 'other';

export interface VocabEntry {
  id: string;
  jmdictId: string;
  expression: string;
  reading: string;
  jlpt: JlptLevel;
  regionId: string;
  pos: CanonicalPos;
  jmdictPos: string[];
  meaning: string;
  meaningLang: MeaningLang;
  meaningPt?: string;
  meaningEn: string;
  altMeanings: string[];
  semanticTokens: string[];
  disambiguator?: string;
  homophoneKey: string;
  hasHomophone: boolean;
  common: boolean;
  kanjiChars: string[];
}

export interface KanjiEntry {
  literal: string;
  jlpt: JlptLevel;
  regionId: string;
  grade: number | null;
  freq: number | null;
  strokeCount: number;
  onReadings: string[];
  kunReadings: string[];
  nanoriReadings: string[];
  meaning: string;
  meaningLang: MeaningLang;
  meaningPt?: string;
  meaningEn: string;
  altMeanings: string[];
  radicals: string[];
  svgPaths: string[];
  svg: string;
  exampleVocabIds: string[];
}

export type ConjugationClass =
  | 'godan'
  | 'ichidan'
  | 'suru'
  | 'kuru'
  | 'i-adj'
  | 'na-adj';

export type GodanEnding = 'う' | 'く' | 'ぐ' | 'す' | 'つ' | 'ぬ' | 'ぶ' | 'む' | 'る';

export type SpecialConjugationRule = 'iku' | 'aru' | 'ii' | 'kuru' | 'suru' | null;

export interface VerbAdjEntry {
  id: string;
  vocabId: string;
  jmdictId: string;
  dictionaryForm: string;
  reading: string;
  jlpt: JlptLevel;
  regionId: string;
  conjugationClass: ConjugationClass;
  godanEnding: GodanEnding | null;
  isGodanRuException: boolean;
  specialRule: SpecialConjugationRule;
  transitivity: 'vt' | 'vi' | 'both' | null;
  meaning: string;
  meaningLang: MeaningLang;
  meaningEn: string;
  semanticTokens: string[];
  jmdictPos: string[];
}

export interface SentenceEntry {
  id: string;
  tatoebaId: string;
  jp: string;
  translation: string;
  translationLang: MeaningLang;
  translationPt?: string;
  translationEn?: string;
  jlpt: JlptLevel;
  regionId: string;
  vocabIds: string[];
  jmdictIds: string[];
}

export interface DictEntry {
  id: string;
  k: string[];
  r: string[];
  pos: CanonicalPos;
  jPos: string[];
  m: string;
  mLang: MeaningLang;
  en: string[];
  pt?: string;
  jlpt?: JlptLevel;
  common?: boolean;
}

export interface DictIndex {
  version: string;
  totalEntries: number;
  chunkCount: number;
  chunks: Array<{
    file: string;
    count: number;
  }>;
  /** Maps normalized kanji/kana lookup token -> array of [chunkIndex, entryId] */
  lookup: Record<string, Array<[number, string]>>;
}

export interface BossDefinition {
  id: string;
  name: string;
  jpName: string;
  title: string;
  hp: number;
  phases: 2;
  yuiMidFightTransmission: string;
}

export interface RegionDefinition {
  id: string;
  number: number;
  act: 1 | 2 | 3;
  jlpt: JlptLevel;
  name: string;
  jpName: string;
  glyph: string;
  sealName: string;
  subtitle: string;
  lore: string;
  linguisticFocus: string;
  arenaTheme: string;
  nodesCount: 8;
  unlockRequirement: string | null;
  boss: BossDefinition;
  stats?: {
    vocabCount: number;
    kanjiCount: number;
    verbAdjCount: number;
    sentenceCount: number;
  };
}

export interface InfiniteTowerDefinition {
  id: 'infinite-tower';
  name: string;
  jpName: string;
  unlockAfterRegionId: 'reg-01';
  description: string;
  modifiers: Array<{
    id: string;
    name: string;
    description: string;
  }>;
}

export interface DatasetManifest {
  schemaVersion: 1;
  generatedAt: string;
  sources: {
    jmdictRelease: string;
    kanjivgRelease: string;
    jlptSource: string;
    tatoebaSource: string;
  };
  counts: {
    vocab: {
      total: number;
      n5: number;
      n4: number;
      n3: number;
      ptCurated: number;
      enFallback: number;
      homophoneGroups: number;
    };
    dictionary: {
      totalEntries: number;
      chunkCount: number;
      indexedKeys: number;
    };
    kanji: {
      total: number;
      n5: number;
      n4: number;
      n3: number;
      withRealSvg: number;
      ptCurated: number;
      enFallback: number;
    };
    sentences: {
      total: number;
      n5: number;
      n4: number;
      n3: number;
      ptAvailable: number;
      enFallback: number;
    };
    verbsAndAdjectives: {
      total: number;
      godan: number;
      ichidan: number;
      suru: number;
      kuru: number;
      iAdj: number;
      naAdj: number;
      godanRuExceptions: number;
    };
    campaign: {
      acts: number;
      regions: number;
      hasInfiniteTower: boolean;
    };
  };
  files: Record<string, { path: string; count: number; bytes: number }>;
}
