import type { JlptLevel } from '@/types/content';

export interface DialogueToken {
  surface: string;
  reading?: string;
  baseForm?: string;
}

export interface DialogueLine {
  speaker: 'Yui' | 'Viajante' | 'Eco' | 'Chefe';
  jp: string;
  reading: string;
  pt: string;
  tokens: DialogueToken[];
}

export interface DialogueScene {
  id: string;
  act: 1 | 2 | 3;
  jlpt: JlptLevel;
  regionId: string;
  orderInAct: number;
  title: string;
  jpTitle: string;
  summaryPt: string;
  grammarFocus: string;
  lines: DialogueLine[];
}
