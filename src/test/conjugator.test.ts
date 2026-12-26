import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  conjugateReading,
  conjugator,
  explainConjugation,
  getAllowedConjugationForms,
} from '@/core/conjugator';
import type { VerbAdjEntry } from '@/types/content';

const VERBS_PATH = path.resolve(process.cwd(), 'public', 'data', 'verbs.json');
const ALL_VERBS = JSON.parse(fs.readFileSync(VERBS_PATH, 'utf8')) as VerbAdjEntry[];

function findVerb(form: string, reading?: string): VerbAdjEntry {
  const hit = ALL_VERBS.find(
    (v) => v.dictionaryForm === form && (!reading || v.reading === reading),
  );
  if (!hit) throw new Error(`Verbo/adjetivo não encontrado em verbs.json: ${form}`);
  return hit;
}

describe('Conjugator Engine (SPEC §2.2)', () => {
  it('handles critical irregular exceptions: 行く, いい, ある, する, 来る', () => {
    const iku = findVerb('行く');
    expect(conjugator.conjugate(iku, 'te')).toBe('行って');
    expect(conjugator.conjugate(iku, 'ta')).toBe('行った');
    expect(conjugator.conjugate(iku, 'masu')).toBe('行きます');
    expect(conjugator.conjugate(iku, 'nai')).toBe('行かない');
    expect(conjugator.conjugate(iku, 'potential')).toBe('行ける');

    const ii = findVerb('いい');
    expect(conjugator.conjugate(ii, 'masu')).toBe('いいです');
    expect(conjugator.conjugate(ii, 'nai')).toBe('よくない');
    expect(conjugator.conjugate(ii, 'ta')).toBe('よかった');
    expect(conjugator.conjugate(ii, 'nakatta')).toBe('よくなかった');
    expect(conjugator.conjugate(ii, 'te')).toBe('よくて');
    expect(conjugator.conjugate(ii, 'conditional_ba')).toBe('よければ');

    const aru = findVerb('有る', 'ある');
    expect(conjugator.conjugate(aru, 'nai')).toBe('ない');
    expect(conjugator.conjugate(aru, 'nakatta')).toBe('なかった');
    expect(conjugator.conjugate(aru, 'masu')).toBe('有ります');
    expect(conjugator.conjugate(aru, 'te')).toBe('有って');

    const suru = findVerb('する');
    expect(conjugator.conjugate(suru, 'masu')).toBe('します');
    expect(conjugator.conjugate(suru, 'te')).toBe('して');
    expect(conjugator.conjugate(suru, 'potential')).toBe('できる');
    expect(conjugator.conjugate(suru, 'passive')).toBe('される');
    expect(conjugator.conjugate(suru, 'causative')).toBe('させる');

    const benkyou = findVerb('勉強する');
    expect(conjugator.conjugate(benkyou, 'masu')).toBe('勉強します');
    expect(conjugator.conjugate(benkyou, 'te')).toBe('勉強して');
    expect(conjugator.conjugate(benkyou, 'potential')).toBe('勉強できる');

    const kuru = findVerb('来る');
    expect(conjugator.conjugate(kuru, 'masu')).toBe('来ます');
    expect(conjugateReading(kuru, 'masu')).toBe('きます');
    expect(conjugator.conjugate(kuru, 'nai')).toBe('来ない');
    expect(conjugateReading(kuru, 'nai')).toBe('こない');
    expect(conjugateReading(kuru, 'conditional_ba')).toBe('くれば');
    expect(conjugateReading(kuru, 'imperative')).toBe('こい');
  });

  it('conjugates Godan -る exceptions strictly as Godan (帰る, 走る, 入る, 知る, 切る, 喋る)', () => {
    const cases: Array<[string, string, string, string]> = [
      ['帰る', '帰って', '帰らない', '帰ります'],
      ['走る', '走って', '走らない', '走ります'],
      ['入る', '入って', '入らない', '入ります'],
      ['知る', '知って', '知らない', '知ります'],
      ['切る', '切って', '切らない', '切ります'],
      ['喋る', '喋って', '喋らない', '喋ります'],
    ];

    for (const [form, te, nai, masu] of cases) {
      const entry = findVerb(form);
      expect(entry.conjugationClass).toBe('godan');
      expect(entry.isGodanRuException).toBe(true);
      expect(conjugator.conjugate(entry, 'te')).toBe(te);
      expect(conjugator.conjugate(entry, 'nai')).toBe(nai);
      expect(conjugator.conjugate(entry, 'masu')).toBe(masu);
      expect(explainConjugation(entry, 'te')).toContain('Godan');
    }
  });

  it('conjugates Ichidan, all Godan rows, honorific -る, and na-adjectives accurately', () => {
    const taberu = findVerb('食べる');
    expect(conjugator.conjugate(taberu, 'te')).toBe('食べて');
    expect(conjugator.conjugate(taberu, 'nai')).toBe('食べない');
    expect(conjugator.conjugate(taberu, 'potential')).toBe('食べられる');

    const oyogu = findVerb('泳ぐ');
    expect(conjugator.conjugate(oyogu, 'te')).toBe('泳いで');
    expect(conjugator.conjugate(oyogu, 'ta')).toBe('泳いだ');

    const yomu = findVerb('読む');
    expect(conjugator.conjugate(yomu, 'te')).toBe('読んで');
    expect(conjugator.conjugate(yomu, 'causative')).toBe('読ませる');

    const hanasu = findVerb('話す');
    expect(conjugator.conjugate(hanasu, 'te')).toBe('話して');
    expect(conjugator.conjugate(hanasu, 'volitional')).toBe('話そう');

    const irassharu: VerbAdjEntry = {
      id: 'va-irassharu',
      vocabId: 'v-irassharu',
      jmdictId: '1290040',
      dictionaryForm: 'いらっしゃる',
      reading: 'いらっしゃる',
      jlpt: 4,
      regionId: 'reg-22',
      conjugationClass: 'godan',
      godanEnding: 'る',
      isGodanRuException: true,
      specialRule: null,
      transitivity: 'vi',
      meaning: 'ir / vir / estar (honorífico)',
      meaningLang: 'pt',
      meaningEn: 'to go/come/be (hon.)',
      semanticTokens: ['ir', 'vir', 'estar'],
      jmdictPos: ['v5aru'],
    };
    expect(conjugator.conjugate(irassharu, 'masu')).toBe('いらっしゃいます');
    expect(conjugator.conjugate(irassharu, 'te')).toBe('いらっしゃって');

    const shizuka = findVerb('静か');
    expect(conjugator.conjugate(shizuka, 'masu')).toBe('静かです');
    expect(conjugator.conjugate(shizuka, 'nai')).toBe('静かじゃない');
    expect(conjugator.conjugate(shizuka, 'te')).toBe('静かで');
  });

  it('generates 3 unique wrong distractors for EVERY ONE of the 1,006 entries in verbs.json', () => {
    expect(ALL_VERBS.length).toBeGreaterThanOrEqual(120);

    for (const entry of ALL_VERBS) {
      const forms = getAllowedConjugationForms(entry, 3);
      expect(forms.length).toBeGreaterThanOrEqual(8);

      for (const form of forms) {
        const answer = conjugator.conjugate(entry, form);
        const distractors = conjugator.generateDistractors(entry, form);
        expect(answer.trim().length).toBeGreaterThan(0);
        expect(distractors).toHaveLength(3);
        const uniqueAll = new Set([answer, ...distractors]);
        expect(uniqueAll.size).toBe(4);
      }
    }
  });
});
