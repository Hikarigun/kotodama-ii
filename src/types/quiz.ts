import type { CanonicalPos, JlptLevel, MeaningLang } from './content';

export type QuizMode =
  | 'meaning'
  | 'reverse'
  | 'reading'
  | 'kanji'
  | 'grammar'
  | 'verb'
  | 'assemble'
  | 'listen'
  | 'type';

export interface QuizOption {
  id: string;
  label: string;
  sublabel?: string;
  isCorrect: boolean;
  meaningLang?: MeaningLang;
}

export interface QuizQuestion {
  id: string;
  mode: QuizMode;
  itemKind: 'vocab' | 'kanji' | 'grammar' | 'verb' | 'sentence' | 'mined';
  itemId: string;
  regionId: string;
  jlpt: JlptLevel | 0;
  pos?: CanonicalPos;
  prompt: string;
  promptReading?: string;
  promptAudioText?: string;
  promptLang?: MeaningLang;
  options?: QuizOption[];
  correctAnswer: string;
  acceptedAnswers?: string[];
  assembleTokens?: string[];
  whyRight: string;
  whyWrongByOption?: Record<string, string>;
}

export interface QuizValidationReport {
  valid: boolean;
  errors: string[];
}
