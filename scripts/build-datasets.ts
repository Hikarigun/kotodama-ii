import fs from 'node:fs';
import path from 'node:path';
import { ensureAllSources, SOURCE_VERSIONS } from './sources';
import { CAMPAIGN_ACTS, CAMPAIGN_REGIONS, INFINITE_TOWER } from '../src/data/regions';
import {
  extractSemanticTokens,
  isCorruptedText,
  lookupCuratedPtBr,
  lookupCuratedPtBrFallbackExpr,
  sanitizeEnglishGloss,
  sanitizeKanjiPtGlosses,
} from '../src/data/glossary';
import type {
  CanonicalPos,
  ConjugationClass,
  DatasetManifest,
  DictEntry,
  DictIndex,
  GodanEnding,
  JlptLevel,
  KanjiEntry,
  RegionDefinition,
  SentenceEntry,
  SpecialConjugationRule,
  VerbAdjEntry,
  VocabEntry,
} from '../src/types/content';

const OUT_DIR = path.resolve(process.cwd(), 'public', 'data');
const DICT_DIR = path.join(OUT_DIR, 'dict');
const DATA_PT_DIR = path.resolve(process.cwd(), 'scripts', 'data-pt');

// Advanced keigo patterns disallowed in JLPT N5 example sentences
const KEIGO_N5_RE =
  /おいで|いらっしゃ|召し上が|おっしゃ|ござい|いたし|まいり|ご覧|存じ|拝見|恐縮|くださっ|いただき|なさっ|おられる|賜|申し上げ|伺い|お待たせ|お疲れ様|お邪魔|おかげさま|失礼いたし|存じ上げ|頂戴|お召し/;

function loadOptionalPtJson(filename: string): Record<string, string> {
  const full = path.join(DATA_PT_DIR, filename);
  if (!fs.existsSync(full)) return {};
  return JSON.parse(fs.readFileSync(full, 'utf8')) as Record<string, string>;
}

// ======================== RAW UPSTREAM INTERFACES ========================

interface RawJmdictWord {
  id: string;
  kanji: Array<{ common: boolean; text: string; tags: string[] }>;
  kana: Array<{ common: boolean; text: string; tags: string[]; appliesToKanji: string[] }>;
  sense: Array<{
    partOfSpeech: string[];
    misc: string[];
    gloss: Array<{ lang: string; text: string }>;
    examples?: Array<{
      source: { type: string; value: string };
      text: string;
      sentences: Array<{ lang: string; text: string }>;
    }>;
  }>;
}

interface RawKanjidicChar {
  literal: string;
  misc: {
    grade: number | null;
    strokeCounts: number[];
    frequency: number | null;
    jlptLevel: number | null;
  };
  readingMeaning: {
    groups: Array<{
      readings: Array<{ type: string; value: string }>;
      meanings: Array<{ lang: string; value: string }>;
    }>;
    nanori: string[];
  } | null;
}

interface RawJouyouMeta {
  strokes: number;
  grade: number | null;
  freq: number | null;
  jlpt_old: number | null;
  jlpt_new: number | null;
  meanings: string[];
  readings_on: string[];
  readings_kun: string[];
}

// ======================== UTILITIES ========================

const KANJI_CHAR_RE = /[\u4E00-\u9FAF\u3400-\u4DBF]/g;

function extractKanjiChars(text: string): string[] {
  const matches = text.match(KANJI_CHAR_RE);
  return matches ? Array.from(new Set(matches)) : [];
}

function parseCsvLine(line: string): string[] {
  const res: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
      continue;
    }
    if (ch === ',' && !inQ) {
      res.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  res.push(cur);
  return res;
}

function cleanCsvToken(raw: string): string {
  let s = (raw || '').trim();
  s = s.replace(/\s*\(かん\)\s*/g, '');
  s = s.replace(/\s*\([^)]*\)\s*/g, '').trim();
  if (s.includes(';')) s = s.split(';')[0]!.trim();
  s = s.replace(/^[～〜]+/, '').replace(/[～〜]+$/, '').trim();
  return s;
}

// Curated pedagogical POS overrides fixing known JMdict primary-tag quirks
const POS_OVERRIDES: Record<string, CanonicalPos> = {
  // Adverbs frequently misclassified as adj-na/noun by secondary JMdict tags
  そう: 'adverb',
  まだ: 'adverb',
  多分: 'adverb',
  余り: 'adverb',
  あまり: 'adverb',
  いかが: 'adverb',
  随分: 'adverb',
  中々: 'adverb',
  なかなか: 'adverb',
  かなり: 'adverb',
  さっぱり: 'adverb',
  案外: 'adverb',
  そっくり: 'adverb',
  ぴったり: 'adverb',
  たっぷり: 'adverb',
  大抵: 'adverb',
  たいてい: 'adverb',
  沢山: 'adverb',
  たくさん: 'adverb',
  一杯: 'adverb',
  いっぱい: 'adverb',
  直: 'adverb',
  あいにく: 'adverb',
  突然: 'adverb',
  一生懸命: 'adverb',
  まっすぐ: 'adverb',
  あちこち: 'adverb',
  もうすぐ: 'adverb',
  できるだけ: 'adverb',
  実は: 'adverb',
  そのうち: 'adverb',
  どうしても: 'adverb',
  直接: 'adverb',
  // Nouns frequently misclassified as adj-na/pronoun/expression
  アウト: 'noun',
  大人: 'noun',
  黄色: 'noun',
  本当: 'noun',
  オーバー: 'noun',
  ソフト: 'noun',
  クラシック: 'noun',
  味: 'noun',
  格好: 'noun',
  神: 'noun',
  冒険: 'noun',
  自然: 'noun',
  順: 'noun',
  馬鹿: 'noun',
  発明: 'noun',
  非常: 'noun',
  骨: 'noun',
  優: 'noun',
  心配: 'noun',
  失礼: 'noun',
  寝坊: 'noun',
  反対: 'noun',
  邪魔: 'noun',
  安心: 'noun',
  楽しみ: 'noun',
  秘密: 'noun',
  お母さん: 'noun',
  お父さん: 'noun',
  お宅: 'noun',
  チーズ: 'noun',
  嘘: 'noun',
  挨拶: 'noun',
  味噌: 'noun',
  最後: 'noun',
  草: 'noun',
  汗: 'noun',
  棒: 'noun',
  禁煙: 'noun',
  方々: 'noun',
  キロ: 'noun',
  屋: 'noun',
  様: 'noun',
  // Core JLPT adj-na words whose JMdict sense[0] lists 'n' before 'adj-na'
  安全: 'adj-na',
  危険: 'adj-na',
  自由: 'adj-na',
  不便: 'adj-na',
  便利: 'adj-na',
  健康: 'adj-na',
  暇: 'adj-na',
  大変: 'adj-na',
  別: 'adj-na',
  だめ: 'adj-na',
  駄目: 'adj-na',
  嫌い: 'adj-na',
  元気: 'adj-na',
  上手: 'adj-na',
  好き: 'adj-na',
  下手: 'adj-na',
  複雑: 'adj-na',
  残念: 'adj-na',
  丁寧: 'adj-na',
  無理: 'adj-na',
  適当: 'adj-na',
  親切: 'adj-na',
  熱心: 'adj-na',
  真面目: 'adj-na',
  特別: 'adj-na',
  意外: 'adj-na',
  見事: 'adj-na',
  豊富: 'adj-na',
  // Expressions, pronouns & conjunctions
  久しぶり: 'expression',
  なるほど: 'expression',
  どうも: 'expression',
  ただいま: 'expression',
  よろしく: 'expression',
  まさか: 'expression',
  みんな: 'pronoun',
  これ: 'pronoun',
  それ: 'pronoun',
  あれ: 'pronoun',
  どれ: 'pronoun',
  何か: 'pronoun',
  いずれ: 'pronoun',
  でも: 'conjunction',
  あるいは: 'conjunction',
  だって: 'conjunction',
  ところで: 'conjunction',
  そのうえ: 'conjunction',
  更に: 'conjunction',
  しかも: 'conjunction',
};

function mapPosListOrdered(posList: string[]): CanonicalPos | null {
  const set = new Set(posList);
  for (const p of posList) {
    if (p.startsWith('v5') || p === 'v1' || p === 'v1-s' || p === 'vk' || p === 'vs-i' || p === 'vs-s') {
      return 'verb';
    }
  }
  if (set.has('adj-i') || set.has('adj-ix')) return 'adj-i';
  if (set.has('ctr')) return 'counter';
  if (set.has('prt')) return 'particle';
  if (set.has('conj')) return 'conjunction';
  // Walk JMdict's own primary-first tag order so e.g. ['n','adj-na'] -> noun and ['adj-na','n'] -> adj-na
  for (const p of posList) {
    if (p === 'pn') return 'pronoun';
    if (p === 'int' || p === 'exp') return 'expression';
    if (p === 'adv' || p === 'adv-to') return 'adverb';
    if (p === 'adj-na') return 'adj-na';
    if (
      p === 'n' ||
      p === 'n-t' ||
      p === 'n-adv' ||
      p === 'n-pref' ||
      p === 'n-suf' ||
      p === 'vs' ||
      p === 'num'
    ) {
      return 'noun';
    }
  }
  return null;
}

function mapCanonicalPos(
  sense0Pos: string[],
  allPos: string[],
  expression?: string,
  reading?: string,
): CanonicalPos {
  if (expression && reading && POS_OVERRIDES[`${expression}|${reading}`]) {
    return POS_OVERRIDES[`${expression}|${reading}`]!;
  }
  if (expression && POS_OVERRIDES[expression]) {
    return POS_OVERRIDES[expression]!;
  }
  const primary = mapPosListOrdered(sense0Pos);
  if (primary) return primary;
  return mapPosListOrdered(allPos) ?? 'other';
}

function normalizeForDupCheck(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Known upstream CSV normalization fixes caught during audit
const CSV_CORRECTIONS: Record<string, Array<{ expression: string; reading: string }>> = {
  'いただく|頂く': [{ expression: '頂く', reading: 'いただく' }],
  '回る、回す|まわる、まわす': [
    { expression: '回る', reading: 'まわる' },
    { expression: '回す', reading: 'まわす' },
  ],
  '終る|おわる': [{ expression: '終わる', reading: 'おわる' }],
  '曲る|まがる': [{ expression: '曲がる', reading: 'まがる' }],
  '落る|おちる': [{ expression: '落ちる', reading: 'おちる' }],
  '楽む|たのしむ': [{ expression: '楽しむ', reading: 'たのしむ' }],
  '落す|おとす': [{ expression: '落とす', reading: 'おとす' }],
  '真中|まんなか': [{ expression: '真ん中', reading: 'まんなか' }],
  '堅|かたい': [{ expression: '堅い', reading: 'かたい' }],
  'お金持ち|かねもち': [{ expression: 'お金持ち', reading: 'おかねもち' }],
  'お金持ち|かねもち; おかねもち': [{ expression: 'お金持ち', reading: 'おかねもち' }],
  '答|こたえ': [{ expression: '答え', reading: 'こたえ' }],
  '伯父|おじさん': [{ expression: 'おじさん', reading: 'おじさん' }],
  '伯母さん|おばさん': [{ expression: 'おばさん', reading: 'おばさん' }],
  '在る|ある': [{ expression: '有る', reading: 'ある' }],
  '反る|かえる': [{ expression: '反る', reading: 'そる' }],
};

// Core N5 & N4 supplements verified in JMdict to hit SPEC §1 targets (N5 ~800, N4 ~700)
// and guarantee all SPEC §2 critical homophones & verb exceptions exist in the base.
const SUPPLEMENT_VOCAB: Array<{ jlpt: JlptLevel; expression: string; reading: string }> = [
  // N5 core months, greetings, everyday words
  { jlpt: 5, expression: '一月', reading: 'いちがつ' },
  { jlpt: 5, expression: '二月', reading: 'にがつ' },
  { jlpt: 5, expression: '三月', reading: 'さんがつ' },
  { jlpt: 5, expression: '四月', reading: 'しがつ' },
  { jlpt: 5, expression: '五月', reading: 'ごがつ' },
  { jlpt: 5, expression: '六月', reading: 'ろくがつ' },
  { jlpt: 5, expression: '七月', reading: 'しちがつ' },
  { jlpt: 5, expression: '八月', reading: 'はちがつ' },
  { jlpt: 5, expression: '九月', reading: 'くがつ' },
  { jlpt: 5, expression: '十月', reading: 'じゅうがつ' },
  { jlpt: 5, expression: '十一月', reading: 'じゅういちがつ' },
  { jlpt: 5, expression: '十二月', reading: 'じゅうにがつ' },
  { jlpt: 5, expression: 'おはよう', reading: 'おはよう' },
  { jlpt: 5, expression: 'こんにちは', reading: 'こんにちは' },
  { jlpt: 5, expression: 'こんばんは', reading: 'こんばんは' },
  { jlpt: 5, expression: 'さようなら', reading: 'さようなら' },
  { jlpt: 5, expression: 'ありがとう', reading: 'ありがとう' },
  { jlpt: 5, expression: 'ごめんなさい', reading: 'ごめんなさい' },
  { jlpt: 5, expression: 'おやすみなさい', reading: 'おやすみなさい' },
  { jlpt: 5, expression: 'いただきます', reading: 'いただきます' },
  { jlpt: 5, expression: 'ただいま', reading: 'ただいま' },
  { jlpt: 5, expression: '日本', reading: 'にほん' },
  { jlpt: 5, expression: '日本語', reading: 'にほんご' },
  { jlpt: 5, expression: '日本人', reading: 'にほんじん' },
  { jlpt: 5, expression: '東京', reading: 'とうきょう' },
  { jlpt: 5, expression: '京都', reading: 'きょうと' },
  { jlpt: 5, expression: 'ブラジル', reading: 'ブラジル' },
  { jlpt: 5, expression: 'ポルトガル語', reading: 'ポルトガルご' },
  { jlpt: 5, expression: '中国', reading: 'ちゅうごく' },
  { jlpt: 5, expression: '韓国', reading: 'かんこく' },
  { jlpt: 5, expression: '寿司', reading: 'すし' },
  { jlpt: 5, expression: 'ラーメン', reading: 'ラーメン' },
  { jlpt: 5, expression: 'りんご', reading: 'りんご' },
  { jlpt: 5, expression: 'みかん', reading: 'みかん' },
  { jlpt: 5, expression: 'バナナ', reading: 'バナナ' },
  { jlpt: 5, expression: 'チーズ', reading: 'チーズ' },
  { jlpt: 5, expression: 'ジュース', reading: 'ジュース' },
  { jlpt: 5, expression: 'ビール', reading: 'ビール' },
  { jlpt: 5, expression: 'ワイン', reading: 'ワイン' },
  { jlpt: 5, expression: 'アイスクリーム', reading: 'アイスクリーム' },
  { jlpt: 5, expression: 'チョコレート', reading: 'チョコレート' },
  { jlpt: 5, expression: 'スマホ', reading: 'スマホ' },
  { jlpt: 5, expression: 'インターネット', reading: 'インターネット' },
  { jlpt: 5, expression: 'メール', reading: 'メール' },
  { jlpt: 5, expression: 'ゲーム', reading: 'ゲーム' },
  { jlpt: 5, expression: 'アニメ', reading: 'アニメ' },
  { jlpt: 5, expression: 'サッカー', reading: 'サッカー' },
  { jlpt: 5, expression: '野球', reading: 'やきゅう' },
  { jlpt: 5, expression: '銀行員', reading: 'ぎんこういん' },
  { jlpt: 5, expression: '会社員', reading: 'かいしゃいん' },
  { jlpt: 5, expression: '教科書', reading: 'きょうかしょ' },
  { jlpt: 5, expression: '黒板', reading: 'こくばん' },
  { jlpt: 5, expression: '信号', reading: 'しんごう' },
  { jlpt: 5, expression: '歩道', reading: 'ほどう' },
  { jlpt: 5, expression: 'コンビニ', reading: 'コンビニ' },
  { jlpt: 5, expression: '薬局', reading: 'やっきょく' },
  { jlpt: 5, expression: '本屋', reading: 'ほんや' },
  { jlpt: 5, expression: '花屋', reading: 'はなや' },
  { jlpt: 5, expression: 'パン屋', reading: 'パンや' },
  { jlpt: 5, expression: '魚屋', reading: 'さかなや' },
  { jlpt: 5, expression: '肉屋', reading: 'にくや' },
  { jlpt: 5, expression: '美容院', reading: 'びよういん' },
  { jlpt: 5, expression: '温泉', reading: 'おんせん' },
  { jlpt: 5, expression: '改札', reading: 'かいさつ' },
  { jlpt: 5, expression: 'ホーム', reading: 'ホーム' },
  { jlpt: 5, expression: '新幹線', reading: 'しんかんせん' },
  { jlpt: 5, expression: '船', reading: 'ふね' },
  { jlpt: 5, expression: '週末', reading: 'しゅうまつ' },
  { jlpt: 5, expression: '平日', reading: 'へいじつ' },
  { jlpt: 5, expression: '祝日', reading: 'しゅくじつ' },
  { jlpt: 5, expression: '休み時間', reading: 'やすみじかん' },
  { jlpt: 5, expression: '昼寝', reading: 'ひるね' },
  { jlpt: 5, expression: '早起き', reading: 'はやおき' },
  { jlpt: 5, expression: '落とし物', reading: 'おとしもの' },
  { jlpt: 5, expression: '歯ブラシ', reading: 'はブラシ' },
  { jlpt: 5, expression: 'タオル', reading: 'タオル' },
  { jlpt: 5, expression: '枕', reading: 'まくら' },
  { jlpt: 5, expression: '毛布', reading: 'もうふ' },
  { jlpt: 5, expression: '茶色い', reading: 'ちゃいろい' },
  { jlpt: 5, expression: '紫色', reading: 'むらさきいろ' },
  { jlpt: 5, expression: 'ピンク', reading: 'ピンク' },
  { jlpt: 5, expression: 'オレンジ', reading: 'オレンジ' },
  { jlpt: 5, expression: '灰色', reading: 'はいいろ' },
  { jlpt: 5, expression: '金色', reading: 'きんいろ' },
  { jlpt: 5, expression: '銀色', reading: 'ぎんいろ' },
  { jlpt: 5, expression: '音楽会', reading: 'おんがくかい' },
  { jlpt: 5, expression: '時計台', reading: 'とけいだい' },
  { jlpt: 5, expression: '切符売り場', reading: 'きっぷうりば' },
  { jlpt: 5, expression: '学生証', reading: 'がくせいしょう' },
  { jlpt: 5, expression: '桜', reading: 'さくら' },
  { jlpt: 5, expression: '花火', reading: 'はなび' },
  { jlpt: 5, expression: 'おにぎり', reading: 'おにぎり' },
  { jlpt: 5, expression: 'うどん', reading: 'うどん' },
  { jlpt: 5, expression: '天ぷら', reading: 'てんぷら' },
  { jlpt: 5, expression: '味噌汁', reading: 'みそしる' },
  { jlpt: 5, expression: '小学生', reading: 'しょうがくせい' },
  { jlpt: 5, expression: '中学生', reading: 'ちゅうがくせい' },
  { jlpt: 5, expression: '夕日', reading: 'ゆうひ' },
  { jlpt: 5, expression: '星空', reading: 'ほしぞら' },
  { jlpt: 5, expression: '青空', reading: 'あおぞら' },
  { jlpt: 5, expression: '雨傘', reading: 'あまがさ' },
  { jlpt: 5, expression: '紅葉', reading: 'もみじ' },
  { jlpt: 5, expression: '富士山', reading: 'ふじさん' },
  { jlpt: 5, expression: 'いちご', reading: 'いちご' },
  { jlpt: 5, expression: 'もも', reading: 'もも' },
  { jlpt: 5, expression: 'すいか', reading: 'すいか' },
  { jlpt: 5, expression: 'トマト', reading: 'トマト' },

  // N4 core supplements + SPEC §2 verb exceptions & homophones
  { jlpt: 4, expression: '喋る', reading: 'しゃべる' },
  { jlpt: 4, expression: '治す', reading: 'なおす' },
  { jlpt: 4, expression: '効く', reading: 'きく' },
  { jlpt: 4, expression: '硬い', reading: 'かたい' },
  { jlpt: 4, expression: '固い', reading: 'かたい' },
  { jlpt: 4, expression: '神', reading: 'かみ' },
  { jlpt: 4, expression: '描く', reading: 'かく' },
  { jlpt: 4, expression: '診る', reading: 'みる' },
  { jlpt: 4, expression: '減る', reading: 'へる' },
  { jlpt: 4, expression: '握る', reading: 'にぎる' },
  { jlpt: 4, expression: '蹴る', reading: 'ける' },
  { jlpt: 4, expression: '限る', reading: 'かぎる' },
  { jlpt: 4, expression: '散る', reading: 'ちる' },
  { jlpt: 4, expression: '焦る', reading: 'あせる' },
  { jlpt: 4, expression: '裏切る', reading: 'うらぎる' },
  { jlpt: 4, expression: '通訳', reading: 'つうやく' },
  { jlpt: 4, expression: '割引', reading: 'わりびき' },
  { jlpt: 4, expression: '無料', reading: 'むりょう' },
  { jlpt: 4, expression: '有料', reading: 'ゆうりょう' },
  { jlpt: 4, expression: '禁止', reading: 'きんし' },
  { jlpt: 4, expression: '注意報', reading: 'ちゅういほう' },
  { jlpt: 4, expression: '非常口', reading: 'ひじょうぐち' },
  { jlpt: 4, expression: '案内所', reading: 'あんないじょ' },
  { jlpt: 4, expression: '自動販売機', reading: 'じどうはんばいき' },
  { jlpt: 4, expression: '電子レンジ', reading: 'でんしレンジ' },
  { jlpt: 4, expression: '洗濯機', reading: 'せんたくき' },
  { jlpt: 4, expression: '掃除機', reading: 'そうじき' },
  { jlpt: 4, expression: '目覚まし時計', reading: 'めざましどけい' },
  { jlpt: 4, expression: '腕時計', reading: 'うでどけい' },
  { jlpt: 4, expression: '携帯電話', reading: 'けいたいでんわ' },
  { jlpt: 4, expression: '定期券', reading: 'ていきけん' },
  { jlpt: 4, expression: '往復', reading: 'おうふく' },
  { jlpt: 4, expression: '片道', reading: 'かたみち' },
  { jlpt: 4, expression: '満員', reading: 'まんいん' },
  { jlpt: 4, expression: '渋滞', reading: 'じゅうたい' },
  { jlpt: 4, expression: '横断歩道', reading: 'おうだんほどう' },
  { jlpt: 4, expression: '救急車', reading: 'きゅうきゅうしゃ' },
  { jlpt: 4, expression: '消防車', reading: 'しょうぼうしゃ' },
  { jlpt: 4, expression: '体調', reading: 'たいちょう' },
  { jlpt: 4, expression: '頭痛', reading: 'ずつう' },
  { jlpt: 4, expression: '腹痛', reading: 'ふくつう' },
  { jlpt: 4, expression: '食欲', reading: 'しょくよく' },
  { jlpt: 4, expression: '睡眠', reading: 'すいみん' },
  { jlpt: 4, expression: '栄養', reading: 'えいよう' },
  { jlpt: 4, expression: '健康', reading: 'けんこう' },
  { jlpt: 4, expression: '感想', reading: 'かんそう' },
  { jlpt: 4, expression: '記憶', reading: 'きおく' },
  { jlpt: 4, expression: '秘密', reading: 'ひみつ' },
  { jlpt: 4, expression: '看護師', reading: 'かんごし' },
  { jlpt: 4, expression: '予約席', reading: 'よやくせき' },
  { jlpt: 4, expression: '笑顔', reading: 'えがお' },
  { jlpt: 4, expression: '涙', reading: 'なみだ' },
  { jlpt: 4, expression: '汗', reading: 'あせ' },
  { jlpt: 4, expression: '影', reading: 'かげ' },
  { jlpt: 4, expression: '嵐', reading: 'あらし' },
  { jlpt: 4, expression: '雷', reading: 'かみなり' },
  { jlpt: 4, expression: '霧', reading: 'きり' },
  { jlpt: 4, expression: '虹', reading: 'にじ' },
  { jlpt: 4, expression: '宝物', reading: 'たからもの' },
  { jlpt: 4, expression: '冒険', reading: 'ぼうけん' },
];

// ======================== KANJIVG PARSER ========================

function parseKanjiVgXml(xmlContent: string): Map<string, { svgPaths: string[]; svg: string }> {
  const result = new Map<string, { svgPaths: string[]; svg: string }>();
  const kanjiBlockRe = /<kanji\s+id="kvg:kanji_([0-9a-fA-F]+)">([\s\S]*?)<\/kanji>/g;
  const pathDRe = /<path[^>]*\bd="([^"]+)"/g;

  let match: RegExpExecArray | null;
  while ((match = kanjiBlockRe.exec(xmlContent)) !== null) {
    const hex = match[1]!;
    const body = match[2]!;
    const codePoint = parseInt(hex, 16);
    if (!Number.isFinite(codePoint)) continue;
    const literal = String.fromCodePoint(codePoint);

    const svgPaths: string[] = [];
    pathDRe.lastIndex = 0;
    let pm: RegExpExecArray | null;
    while ((pm = pathDRe.exec(body)) !== null) {
      const d = pm[1]!.trim();
      if (d) svgPaths.push(d);
    }

    if (svgPaths.length > 0) {
      const pathTags = svgPaths
        .map((d, idx) => `<path data-stroke="${idx + 1}" d="${d}"/>`)
        .join('');
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 109 109" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${pathTags}</svg>`;
      result.set(literal, { svgPaths, svg });
    }
  }
  return result;
}

// ======================== REGION ASSIGNMENT ========================

function chooseThematicOffsetN5(entry: VocabEntry): number | null {
  const m = normalizeForDupCheck(`${entry.meaning} ${entry.meaningEn}`);
  if (entry.pos === 'pronoun' || /saudac|obrigad|bom dia|ola|adeus|desculp|sim\b|nao\b|nome/.test(m)) return 0;
  if (/janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|segunda|terca|quarta|quinta|sexta|sabado|domingo|hora|minuto|dia|semana|mes|ano|manha|tarde|noite|relogio|ontem|hoje|amanha|numero|zero|cem|mil|dez/.test(m)) return 1;
  if (/estacao|trem|metro|onibus|taxi|carro|bicicleta|aviao|navio|rua|caminho|mapa|norte|sul|leste|oeste|direita|esquerda|cruzamento|semaforo|calcada|entrada|saida|ponte/.test(m)) return 2;
  if (/comida|comer|beber|agua|cha|cafe|leite|pao|arroz|carne|peixe|fruta|maca|banana|legume|verdura|doce|bolo|restaurante|loja|comprar|vender|dinheiro|iene|preco|barato|caro|contador/.test(m)) return 3;
  if (/casa|quarto|cozinha|banheiro|janela|porta|mesa|cadeira|cama|sofa|familia|pai|mae|irmao|irma|avo|filho|roupa|camisa|sapato|bolsa|chave|guarda-chuva|oculos|chapeu/.test(m)) return 4;
  if (entry.pos === 'verb') return 5;
  if (entry.pos === 'adj-i' || entry.pos === 'adj-na' || /cor|azul|vermelho|branco|preto|verde|amarelo|chuva|neve|vento|ceu|sol|nuvem|montanha|rio|mar|flor|arvore|jardim|gato|cachorro|passaro|animal|primavera|verao|outono|inverno/.test(m)) return 6;
  if (/corpo|cabeca|olho|orelha|nariz|boca|dente|mao|pe|barriga|hospital|medico|remedio|doenca|saude|cansad|dormir|banho/.test(m)) return 7;
  if (/viagem|hotel|aeroporto|escola|universidade|trabalho|empresa|escritorio|banco|correios|esporte|futebol|natacao|cinema|filme|musica|parque/.test(m)) return 8;
  if (/livro|ler|escrever|estudo|aula|prova|dicionario|kanji|hiragana|katakana|idioma|japones|ingles|caneta|lapis|caderno|biblioteca|jornal|revista|carta/.test(m)) return 9;
  if (entry.pos === 'adverb' || entry.pos === 'conjunction' || entry.pos === 'expression' || /conversa|falar|pergunt|respond|amigo|pessoa/.test(m)) return 10;
  return null;
}

function assignBalancedRegions(items: VocabEntry[], jlpt: JlptLevel): void {
  const baseIdx = jlpt === 5 ? 0 : jlpt === 4 ? 12 : 24;
  const buckets: VocabEntry[][] = Array.from({ length: 12 }, () => []);
  const overflow: VocabEntry[] = [];
  const targetPerRegion = Math.ceil(items.length / 12);
  const softCap = Math.ceil(targetPerRegion * 1.15);

  for (const item of items) {
    if (jlpt === 5) {
      const thematic = chooseThematicOffsetN5(item);
      if (thematic !== null && buckets[thematic]!.length < softCap) {
        buckets[thematic]!.push(item);
        continue;
      }
    }
    overflow.push(item);
  }

  // Sort overflow by kanji complexity & frequency so earlier regions are gentler
  overflow.sort((a, b) => {
    const ka = a.kanjiChars.length;
    const kb = b.kanjiChars.length;
    if (ka !== kb) return ka - kb;
    if (a.common !== b.common) return a.common ? -1 : 1;
    return a.reading.localeCompare(b.reading, 'ja');
  });

  // Fill buckets smoothly respecting pedagogical progression
  for (const item of overflow) {
    let bestIdx = 0;
    let minLen = buckets[0]!.length;
    for (let i = 1; i < 12; i++) {
      if (buckets[i]!.length < minLen) {
        minLen = buckets[i]!.length;
        bestIdx = i;
      }
    }
    buckets[bestIdx]!.push(item);
  }

  for (let i = 0; i < 12; i++) {
    const regionId = `reg-${String(baseIdx + i + 1).padStart(2, '0')}`;
    for (const item of buckets[i]!) {
      item.regionId = regionId;
    }
  }
}

// ======================== VERB / ADJ CLASSIFICATION ========================

const GODAN_TAG_TO_ENDING: Record<string, GodanEnding> = {
  v5u: 'う',
  'v5u-s': 'う',
  v5k: 'く',
  'v5k-s': 'く',
  v5g: 'ぐ',
  v5s: 'す',
  v5t: 'つ',
  v5n: 'ぬ',
  v5b: 'ぶ',
  v5m: 'む',
  v5r: 'る',
  'v5r-i': 'る',
};

function classifyConjugation(
  vocab: VocabEntry,
): {
  conjugationClass: ConjugationClass;
  godanEnding: GodanEnding | null;
  isGodanRuException: boolean;
  specialRule: SpecialConjugationRule;
  transitivity: 'vt' | 'vi' | 'both' | null;
} | null {
  const posSet = new Set(vocab.jmdictPos);
  const hasVt = posSet.has('vt');
  const hasVi = posSet.has('vi');
  const transitivity: 'vt' | 'vi' | 'both' | null =
    hasVt && hasVi ? 'both' : hasVt ? 'vt' : hasVi ? 'vi' : null;

  if (posSet.has('vk') || vocab.expression === '来る') {
    return {
      conjugationClass: 'kuru',
      godanEnding: null,
      isGodanRuException: false,
      specialRule: 'kuru',
      transitivity,
    };
  }
  if (posSet.has('vs-i') || vocab.expression === 'する' || vocab.expression.endsWith('する')) {
    return {
      conjugationClass: 'suru',
      godanEnding: null,
      isGodanRuException: false,
      specialRule: 'suru',
      transitivity,
    };
  }

  for (const tag of vocab.jmdictPos) {
    const ending = GODAN_TAG_TO_ENDING[tag];
    if (ending) {
      let specialRule: SpecialConjugationRule = null;
      if (tag === 'v5k-s' || vocab.expression === '行く') specialRule = 'iku';
      else if (tag === 'v5r-i' || vocab.reading === 'ある') specialRule = 'aru';

      // Verify dictionary form actually ends with expected kana (avoids honorific mismatch)
      if (!vocab.reading.endsWith(ending)) return null;

      return {
        conjugationClass: 'godan',
        godanEnding: ending,
        isGodanRuException: ending === 'る',
        specialRule,
        transitivity,
      };
    }
  }

  if (posSet.has('v1') || posSet.has('v1-s')) {
    if (!vocab.reading.endsWith('る')) return null;
    return {
      conjugationClass: 'ichidan',
      godanEnding: null,
      isGodanRuException: false,
      specialRule: null,
      transitivity,
    };
  }

  if (posSet.has('adj-ix') || vocab.expression === 'いい' || vocab.expression === '良い') {
    return {
      conjugationClass: 'i-adj',
      godanEnding: null,
      isGodanRuException: false,
      specialRule: 'ii',
      transitivity: null,
    };
  }

  if (posSet.has('adj-i') && vocab.reading.endsWith('い')) {
    return {
      conjugationClass: 'i-adj',
      godanEnding: null,
      isGodanRuException: false,
      specialRule: null,
      transitivity: null,
    };
  }

  if (posSet.has('adj-na') && vocab.pos === 'adj-na') {
    return {
      conjugationClass: 'na-adj',
      godanEnding: null,
      isGodanRuException: false,
      specialRule: null,
      transitivity: null,
    };
  }

  return null;
}

// ======================== MAIN ETL PIPELINE ========================

async function main() {
  console.log('=== KOTODAMA II // ETL DE DADOS REAIS (FASE 1) ===');
  const sources = await ensureAllSources();

  console.log('1) Carregando JMdict (com exemplos Tatoeba)...');
  const jmdictRaw = JSON.parse(fs.readFileSync(sources.jmdictJson, 'utf8')) as {
    version: string;
    words: RawJmdictWord[];
  };
  const jmdictById = new Map<string, RawJmdictWord>();
  const jmdictByKR = new Map<string, RawJmdictWord[]>();
  const jmdictByR = new Map<string, RawJmdictWord[]>();

  const isWordCommon = (w: RawJmdictWord): boolean =>
    w.kanji.some((k) => k.common) || w.kana.some((k) => k.common);

  for (const w of jmdictRaw.words) {
    jmdictById.set(w.id, w);
    const ks = w.kanji.map((k) => k.text);
    const rs = w.kana.map((r) => r.text);
    for (const r of rs) {
      if (!jmdictByR.has(r)) jmdictByR.set(r, []);
      jmdictByR.get(r)!.push(w);
      for (const k of ks) {
        const key = `${k}|${r}`;
        if (!jmdictByKR.has(key)) jmdictByKR.set(key, []);
        jmdictByKR.get(key)!.push(w);
      }
    }
  }

  for (const arr of jmdictByKR.values()) {
    arr.sort((a, b) => Number(isWordCommon(b)) - Number(isWordCommon(a)));
  }
  for (const arr of jmdictByR.values()) {
    arr.sort((a, b) => Number(isWordCommon(b)) - Number(isWordCommon(a)));
  }

  // ======================== STAGE B: JLPT N5-N3 VOCAB ========================
  console.log('2) Construindo e saneando vocabulário JLPT N5–N3 (100% PT-BR)...');

  // Load curated modular PT-BR dictionaries from scripts/data-pt/
  const modularVocabN5Pt = loadOptionalPtJson('vocab-n5-pt.json');
  const modularVocabN4Pt = loadOptionalPtJson('vocab-n4-pt.json');
  const modularVocabN3Pt = loadOptionalPtJson('vocab-n3-pt.json');
  const modularVocabPt: Record<string, string> = {
    ...modularVocabN3Pt,
    ...modularVocabN4Pt,
    ...modularVocabN5Pt,
  };
  const ptAltByVocabId = new Map<string, string[]>();

  const seenJmdictIds = new Set<string>();
  const seenExprRead = new Set<string>();
  const allVocab: VocabEntry[] = [];

  function findJmdictMatch(
    expression: string,
    reading: string,
    preferCounter: boolean,
  ): RawJmdictWord | null {
    const exactList = jmdictByKR.get(`${expression}|${reading}`) ?? [];
    if (preferCounter) {
      const ctr = exactList.find((w) => w.sense.some((s) => s.partOfSpeech.includes('ctr')));
      if (ctr) return ctr;
    } else if (exactList.length > 0) {
      const nonCtr = exactList.find((w) => !w.sense[0]?.partOfSpeech.includes('ctr'));
      return nonCtr ?? exactList[0]!;
    }

    const readList = jmdictByR.get(reading) ?? [];
    if (preferCounter) {
      const ctr = readList.find((w) => w.sense.some((s) => s.partOfSpeech.includes('ctr')));
      if (ctr) return ctr;
    }
    // Prefer kana-only entry when expression === reading
    if (expression === reading) {
      const ukMatch = readList.find(
        (w) =>
          w.kanji.length === 0 ||
          w.sense.some((s) => s.misc.includes('uk')),
      );
      if (ukMatch) return ukMatch;
    }
    return readList[0] ?? null;
  }

  function addVocabCandidate(
    jlpt: JlptLevel,
    rawExpr: string,
    rawRead: string,
    csvMeaningHint: string,
  ): void {
    const rawKey = `${rawExpr}|${rawRead}`;
    const corrections = CSV_CORRECTIONS[rawKey];
    if (corrections) {
      for (const c of corrections) {
        addVocabCandidate(jlpt, c.expression, c.reading, csvMeaningHint);
      }
      return;
    }

    if (rawExpr.includes('～') || rawRead.includes('～')) {
      // Skip multi-word grammar pattern rows like いくら～ても
      if (!rawExpr.startsWith('～') && !rawExpr.endsWith('～')) return;
    }

    const expression = cleanCsvToken(rawExpr);
    let reading = cleanCsvToken(rawRead);
    if (expression && !expression.endsWith('する') && reading.endsWith('する') && reading.length > 2) {
      reading = reading.slice(0, -2);
    }
    if (!expression && !reading) return;
    const finalExpr = expression || reading;
    const finalRead = reading || expression;

    const preferCounter =
      /counter for|~ years|~ months|~ days|~ hours|~ minutes|~ weeks|~ times|stories \(floors\)/i.test(
        csvMeaningHint,
      );

    const jm = findJmdictMatch(finalExpr, finalRead, preferCounter);
    if (!jm) return;

    const erKey = `${finalExpr}|${finalRead}${preferCounter ? '|ctr' : ''}`;
    if (seenJmdictIds.has(jm.id) || seenExprRead.has(erKey)) return;

    const sense0Pos = jm.sense[0]?.partOfSpeech ?? [];
    const allPos = Array.from(new Set(jm.sense.flatMap((s) => s.partOfSpeech)));
    const canonicalPos =
      preferCounter && allPos.includes('ctr')
        ? 'counter'
        : mapCanonicalPos(sense0Pos, allPos, finalExpr, finalRead);

    const enSenseGlosses = jm.sense.flatMap((s) =>
      s.gloss.filter((g) => g.lang === 'eng').map((g) => g.text),
    );
    const primaryEn = sanitizeEnglishGloss(
      jm.sense[0]?.gloss.filter((g) => g.lang === 'eng').map((g) => g.text) ?? enSenseGlosses,
    );
    if (!primaryEn || isCorruptedText(primaryEn)) return;

    const modularExact =
      modularVocabPt[`${finalExpr}|${finalRead}`] ??
      (finalExpr === finalRead ? modularVocabPt[`${finalRead}|${finalRead}`] : undefined);

    const curated =
      lookupCuratedPtBr(finalExpr, finalRead, preferCounter) ??
      (modularExact ? { pt: modularExact } : null) ??
      (jlpt <= 4 ? null : lookupCuratedPtBrFallbackExpr(finalExpr));

    let meaning: string;
    let meaningLang: 'pt' | 'en';
    let meaningPt: string | undefined;
    let disambiguator: string | undefined;
    const altMeanings: string[] = [];
    const ptAlts: string[] = [];

    if (curated && !isCorruptedText(curated.pt)) {
      meaning = curated.pt.trim();
      meaningLang = 'pt';
      meaningPt = meaning;
      disambiguator = curated.disambiguator;
      if (curated.altPt) {
        altMeanings.push(...curated.altPt);
        ptAlts.push(...curated.altPt);
      }
    } else {
      meaning = primaryEn;
      meaningLang = 'en';
    }

    for (const g of enSenseGlosses.slice(0, 8)) {
      const cleaned = g.trim();
      if (cleaned && !isCorruptedText(cleaned) && !altMeanings.includes(cleaned)) {
        altMeanings.push(cleaned);
      }
    }

    const semanticTokens = extractSemanticTokens([meaning, primaryEn, ...altMeanings]);
    if (semanticTokens.length === 0) return;

    seenJmdictIds.add(jm.id);
    seenExprRead.add(erKey);
    if (ptAlts.length > 0) ptAltByVocabId.set(`v-${jm.id}`, ptAlts);

    allVocab.push({
      id: `v-${jm.id}`,
      jmdictId: jm.id,
      expression: finalExpr,
      reading: finalRead,
      jlpt,
      regionId: 'reg-01',
      pos: canonicalPos,
      jmdictPos: allPos,
      meaning,
      meaningLang,
      ...(meaningPt ? { meaningPt } : {}),
      meaningEn: primaryEn,
      altMeanings: altMeanings.slice(0, 6),
      semanticTokens,
      ...(disambiguator ? { disambiguator } : {}),
      homophoneKey: finalRead,
      hasHomophone: false,
      common: isWordCommon(jm),
      kanjiChars: extractKanjiChars(finalExpr),
    });
  }

  // Load CSVs in strict N5 -> N4 -> N3 order (so lower JLPT level always wins duplicates)
  for (const [jlpt, csvPath] of [
    [5, sources.jlptN5Csv],
    [4, sources.jlptN4Csv],
    [3, sources.jlptN3Csv],
  ] as const) {
    const lines = fs.readFileSync(csvPath, 'utf8').trim().split(/\r?\n/).slice(1);
    for (const ln of lines) {
      if (!ln.trim()) continue;
      const [expr, read, meaning] = parseCsvLine(ln);
      addVocabCandidate(jlpt, expr ?? '', read ?? '', meaning ?? '');
    }
    // Inject curated supplements for this level right after its CSV
    for (const sup of SUPPLEMENT_VOCAB.filter((s) => s.jlpt === jlpt)) {
      addVocabCandidate(sup.jlpt, sup.expression, sup.reading, '');
    }
  }

  // === Post-pass 1: Mark homophones & ensure homophones have distinct meanings ===
  const byReading = new Map<string, VocabEntry[]>();
  for (const v of allVocab) {
    if (!byReading.has(v.homophoneKey)) byReading.set(v.homophoneKey, []);
    byReading.get(v.homophoneKey)!.push(v);
  }
  let homophoneGroupCount = 0;
  for (const group of byReading.values()) {
    const distinctExprs = new Set(group.map((g) => g.expression));
    if (distinctExprs.size > 1) {
      homophoneGroupCount++;
      for (const item of group) {
        item.hasHomophone = true;
      }
      // Guarantee distinct display meaning within every homophone group (NEVER pulling English glosses into PT-BR!)
      const seenMeaningInGroup = new Map<string, VocabEntry>();
      for (const item of group) {
        const key = normalizeForDupCheck(item.meaning);
        const prev = seenMeaningInGroup.get(key);
        if (prev) {
          // Disambiguate both items if neither had a parenthetical specifier
          if (!prev.meaning.includes('(')) {
            const prevPool = prev.meaningLang === 'pt' ? (ptAltByVocabId.get(prev.id) ?? []) : prev.altMeanings;
            const extraPrev = prevPool.find(
              (a) => normalizeForDupCheck(a) !== key && a.length <= 24,
            );
            const tagPrev = extraPrev ?? prev.expression;
            prev.meaning = `${prev.meaning} (${tagPrev})`;
            if (prev.meaningLang === 'pt') prev.meaningPt = prev.meaning;
            prev.disambiguator = prev.disambiguator ?? tagPrev;
          }
          if (!item.meaning.includes('(')) {
            const curPool = item.meaningLang === 'pt' ? (ptAltByVocabId.get(item.id) ?? []) : item.altMeanings;
            const extraCur = curPool.find(
              (a) => normalizeForDupCheck(a) !== key && a.length <= 24,
            );
            const tagCur = extraCur ?? item.expression;
            item.meaning = `${item.meaning} (${tagCur})`;
            if (item.meaningLang === 'pt') item.meaningPt = item.meaning;
            item.disambiguator = item.disambiguator ?? tagCur;
          }
          if (normalizeForDupCheck(prev.meaning) === normalizeForDupCheck(item.meaning)) {
            item.meaning = `${item.meaning} [${item.expression}]`;
            if (item.meaningLang === 'pt') item.meaningPt = item.meaning;
            item.disambiguator = item.expression;
          }
        } else {
          seenMeaningInGroup.set(key, item);
        }
      }
    }
  }

  // === Post-pass 2: Eliminate ANY remaining exact duplicate display meaning within same POS ===
  const byPosMeaning = new Map<string, VocabEntry[]>();
  for (const v of allVocab) {
    const key = `${v.pos}|${normalizeForDupCheck(v.meaning)}`;
    if (!byPosMeaning.has(key)) byPosMeaning.set(key, []);
    byPosMeaning.get(key)!.push(v);
  }
  for (const collisions of byPosMeaning.values()) {
    if (collisions.length <= 1) continue;
    const usedLabels = new Set<string>();
    for (const item of collisions) {
      let candidate = item.meaning;
      let norm = normalizeForDupCheck(candidate);
      if (usedLabels.has(norm)) {
        // Only pull PT-BR secondary labels for PT items; never leak raw English into PT display meaning
        const altPool = item.meaningLang === 'pt' ? (ptAltByVocabId.get(item.id) ?? []) : item.altMeanings;
        const secondary = altPool.find((a) => {
          const na = normalizeForDupCheck(a);
          return na !== norm && a.length >= 2 && a.length <= 28 && !candidate.includes(a);
        });
        if (secondary && !candidate.includes('(')) {
          candidate = `${candidate} (${secondary})`;
          item.disambiguator = item.disambiguator ?? secondary;
        }
        norm = normalizeForDupCheck(candidate);
        if (usedLabels.has(norm)) {
          candidate = `${item.meaning} (${item.expression})`;
          item.disambiguator = item.expression;
          norm = normalizeForDupCheck(candidate);
        }
        item.meaning = candidate;
        if (item.meaningLang === 'pt') item.meaningPt = candidate;
      }
      usedLabels.add(norm);
    }
  }

  const vocabN5 = allVocab.filter((v) => v.jlpt === 5);
  const vocabN4 = allVocab.filter((v) => v.jlpt === 4);
  const vocabN3 = allVocab.filter((v) => v.jlpt === 3);

  assignBalancedRegions(vocabN5, 5);
  assignBalancedRegions(vocabN4, 4);
  assignBalancedRegions(vocabN3, 3);

  const vocabByJmdictId = new Map<string, VocabEntry>();
  for (const v of allVocab) {
    vocabByJmdictId.set(v.jmdictId, v);
  }

  console.log(
    `   Vocab gerado: total=${allVocab.length} (N5=${vocabN5.length}, N4=${vocabN4.length}, N3=${vocabN3.length}, PT=${allVocab.filter((v) => v.meaningLang === 'pt').length}, EN=${allVocab.filter((v) => v.meaningLang === 'en').length})`,
  );

  // ======================== STAGE C: VERBS & ADJECTIVES ========================
  console.log('3) Extraindo base de Verbos e Adjetivos para conjugação...');
  const verbsAndAdjs: VerbAdjEntry[] = [];
  const seenVerbForms = new Set<string>();

  for (const v of allVocab) {
    const cls = classifyConjugation(v);
    if (!cls) continue;
    const key = `${v.expression}|${v.reading}`;
    if (seenVerbForms.has(key)) continue;
    seenVerbForms.add(key);

    verbsAndAdjs.push({
      id: `va-${v.jmdictId}`,
      vocabId: v.id,
      jmdictId: v.jmdictId,
      dictionaryForm: v.expression,
      reading: v.reading,
      jlpt: v.jlpt,
      regionId: v.regionId,
      conjugationClass: cls.conjugationClass,
      godanEnding: cls.godanEnding,
      isGodanRuException: cls.isGodanRuException,
      specialRule: cls.specialRule,
      transitivity: cls.transitivity,
      meaning: v.meaning,
      meaningLang: v.meaningLang,
      meaningEn: v.meaningEn,
      semanticTokens: v.semanticTokens,
      jmdictPos: v.jmdictPos,
    });
  }

  // Also add high-utility N5/N4 compound する-verbs (e.g., 勉強する, 旅行する, 練習する...)
  const SURU_COMPOUNDS = [
    '勉強', '旅行', '練習', '料理', '掃除', '洗濯', '散歩', '結婚', '質問',
    '運転', '予約', '準備', '説明', '約束', '心配', '運動', '連絡', '紹介',
    '経験', '卒業', '入学', '出発', '相談', '利用', '注意', '出席', '復習', '予習',
  ];
  for (const stem of SURU_COMPOUNDS) {
    const baseVocab = allVocab.find((v) => v.expression === stem && v.jmdictPos.includes('vs'));
    if (!baseVocab) continue;
    const dictForm = `${baseVocab.expression}する`;
    const readForm = `${baseVocab.reading}する`;
    const key = `${dictForm}|${readForm}`;
    if (seenVerbForms.has(key)) continue;
    seenVerbForms.add(key);

    verbsAndAdjs.push({
      id: `va-suru-${baseVocab.jmdictId}`,
      vocabId: baseVocab.id,
      jmdictId: baseVocab.jmdictId,
      dictionaryForm: dictForm,
      reading: readForm,
      jlpt: baseVocab.jlpt,
      regionId: baseVocab.regionId,
      conjugationClass: 'suru',
      godanEnding: null,
      isGodanRuException: false,
      specialRule: 'suru',
      transitivity: baseVocab.jmdictPos.includes('vt')
        ? 'vt'
        : baseVocab.jmdictPos.includes('vi')
          ? 'vi'
          : null,
      meaning: `fazer ${baseVocab.meaning}`,
      meaningLang: baseVocab.meaningLang,
      meaningEn: `to do ${baseVocab.meaningEn}`,
      semanticTokens: baseVocab.semanticTokens,
      jmdictPos: ['vs-i'],
    });
  }

  console.log(`   Verbos + Adjetivos gerados: ${verbsAndAdjs.length}`);

  // ======================== STAGE D: KANJIS + KANJIVG ========================
  console.log('4) Compilando Kanjis (KANJIDIC2 + KRADFILE + KanjiVG SVG real)...');
  const kanjidicRaw = JSON.parse(fs.readFileSync(sources.kanjidic2Json, 'utf8')) as {
    characters: RawKanjidicChar[];
  };
  const kradfileRaw = JSON.parse(fs.readFileSync(sources.kradfileJson, 'utf8')) as {
    kanji: Record<string, string[]>;
  };
  const jouyouRaw = JSON.parse(fs.readFileSync(sources.kanjiJouyouJson, 'utf8')) as Record<
    string,
    RawJouyouMeta
  >;
  const kanjivgMap = parseKanjiVgXml(fs.readFileSync(sources.kanjivgXml, 'utf8'));

  const kanjidicMap = new Map<string, RawKanjidicChar>();
  for (const ch of kanjidicRaw.characters) {
    kanjidicMap.set(ch.literal, ch);
  }

  // Count how often each kanji appears in our N5/N4/N3 vocabulary + earliest region
  const kanjiVocabUsage = new Map<
    string,
    { count: number; minJlpt: JlptLevel; vocabIds: string[]; minRegionNum: number }
  >();
  for (const v of allVocab) {
    const regNum = parseInt(v.regionId.replace('reg-', ''), 10);
    for (const k of v.kanjiChars) {
      const cur = kanjiVocabUsage.get(k);
      if (!cur) {
        kanjiVocabUsage.set(k, {
          count: 1,
          minJlpt: v.jlpt,
          vocabIds: [v.id],
          minRegionNum: regNum,
        });
      } else {
        cur.count++;
        if (v.jlpt > cur.minJlpt) cur.minJlpt = v.jlpt; // higher number = easier JLPT (5 > 4 > 3)
        if (regNum < cur.minRegionNum) cur.minRegionNum = regNum;
        if (cur.vocabIds.length < 6) cur.vocabIds.push(v.id);
      }
    }
  }

  // Select all 612 official jlpt_new 5/4/3 kanjis PLUS top vocabulary-used kanjis to exceed >= 650 (target ~720)
  const selectedKanjiLevel = new Map<string, JlptLevel>();

  for (const [lit, meta] of Object.entries(jouyouRaw)) {
    if (meta.jlpt_new === 5 || meta.jlpt_new === 4 || meta.jlpt_new === 3) {
      if (kanjivgMap.has(lit) && kanjidicMap.has(lit)) {
        selectedKanjiLevel.set(lit, meta.jlpt_new);
      }
    }
  }

  // Augment with high-frequency kanjis genuinely appearing in our N5-N3 vocab (and having KanjiVG + KANJIDIC2)
  const extraKanjiCandidates = Array.from(kanjiVocabUsage.entries())
    .filter(([lit]) => !selectedKanjiLevel.has(lit) && kanjivgMap.has(lit) && kanjidicMap.has(lit))
    .map(([lit, usage]) => ({
      lit,
      usage,
      meta: jouyouRaw[lit],
      kd: kanjidicMap.get(lit)!,
    }))
    .sort((a, b) => {
      // Prioritize Kyoiku grades 1-6, then usage count in N5-N3 vocab, then newspaper freq
      const ga = a.meta?.grade ?? a.kd.misc.grade ?? 99;
      const gb = b.meta?.grade ?? b.kd.misc.grade ?? 99;
      const kyoA = ga <= 6 ? 0 : 1;
      const kyoB = gb <= 6 ? 0 : 1;
      if (kyoA !== kyoB) return kyoA - kyoB;
      if (b.usage.count !== a.usage.count) return b.usage.count - a.usage.count;
      return (a.kd.misc.frequency ?? 9999) - (b.kd.misc.frequency ?? 9999);
    });

  for (const cand of extraKanjiCandidates) {
    if (selectedKanjiLevel.size >= 720) break;
    // Assign JLPT level strictly by where it first appears in our vocab (capped at N4/N3 unless grade 1)
    let level: JlptLevel = cand.usage.minJlpt;
    const grade = cand.meta?.grade ?? cand.kd.misc.grade ?? 99;
    if (level === 5 && grade > 2) level = 4;
    if (level === 4 && grade > 4) level = 3;
    selectedKanjiLevel.set(cand.lit, level);
  }

  const allKanjis: KanjiEntry[] = [];
  for (const [literal, jlpt] of selectedKanjiLevel.entries()) {
    const kd = kanjidicMap.get(literal)!;
    const kvg = kanjivgMap.get(literal)!;
    const groups = kd.readingMeaning?.groups ?? [];
    const onReadings = Array.from(
      new Set(
        groups.flatMap((g) =>
          g.readings.filter((r) => r.type === 'ja_on').map((r) => r.value),
        ),
      ),
    );
    const kunReadings = Array.from(
      new Set(
        groups.flatMap((g) =>
          g.readings.filter((r) => r.type === 'ja_kun').map((r) => r.value),
        ),
      ),
    );
    const nanoriReadings = kd.readingMeaning?.nanori ?? [];
    const rawPt = groups.flatMap((g) =>
      g.meanings.filter((m) => m.lang === 'pt').map((m) => m.value),
    );
    const rawEn = groups.flatMap((g) =>
      g.meanings.filter((m) => m.lang === 'en').map((m) => m.value),
    );

    const meaningEn = sanitizeEnglishGloss(rawEn);
    if (!meaningEn || isCorruptedText(meaningEn)) continue;

    const ptSanitized = sanitizeKanjiPtGlosses(literal, rawPt);
    const meaning = ptSanitized ?? meaningEn;
    const meaningLang: 'pt' | 'en' = ptSanitized ? 'pt' : 'en';

    const usage = kanjiVocabUsage.get(literal);
    const radicals = kradfileRaw.kanji[literal] ?? [literal];

    allKanjis.push({
      literal,
      jlpt,
      regionId: 'reg-01',
      grade: kd.misc.grade,
      freq: kd.misc.frequency,
      strokeCount: kd.misc.strokeCounts[0] ?? kvg.svgPaths.length,
      onReadings,
      kunReadings,
      nanoriReadings,
      meaning,
      meaningLang,
      ...(ptSanitized ? { meaningPt: ptSanitized } : {}),
      meaningEn,
      altMeanings: rawEn.slice(0, 6).filter((m) => !isCorruptedText(m)),
      radicals,
      svgPaths: kvg.svgPaths,
      svg: kvg.svg,
      exampleVocabIds: usage?.vocabIds ?? [],
    });
  }

  // Distribute kanjis evenly by stroke count & vocab order across each Act's 12 regions
  for (const jlpt of [5, 4, 3] as const) {
    const baseIdx = jlpt === 5 ? 0 : jlpt === 4 ? 12 : 24;
    const group = allKanjis.filter((k) => k.jlpt === jlpt);
    group.sort((a, b) => {
      const ua = kanjiVocabUsage.get(a.literal)?.minRegionNum ?? 99;
      const ub = kanjiVocabUsage.get(b.literal)?.minRegionNum ?? 99;
      if (ua !== ub) return ua - ub;
      if (a.strokeCount !== b.strokeCount) return a.strokeCount - b.strokeCount;
      return (a.freq ?? 9999) - (b.freq ?? 9999);
    });
    for (let i = 0; i < group.length; i++) {
      const slot = Math.min(11, Math.floor((i * 12) / group.length));
      group[i]!.regionId = `reg-${String(baseIdx + slot + 1).padStart(2, '0')}`;
    }
  }

  const kanjiN5 = allKanjis.filter((k) => k.jlpt === 5);
  const kanjiN4 = allKanjis.filter((k) => k.jlpt === 4);
  const kanjiN3 = allKanjis.filter((k) => k.jlpt === 3);
  const kanjiLevelMap = new Map<string, JlptLevel>(allKanjis.map((k) => [k.literal, k.jlpt]));

  console.log(
    `   Kanjis gerados: total=${allKanjis.length} (N5=${kanjiN5.length}, N4=${kanjiN4.length}, N3=${kanjiN3.length}, PT=${allKanjis.filter((k) => k.meaningLang === 'pt').length})`,
  );

  // ======================== STAGE E: TATOEBA SENTENCES ========================
  console.log('5) Processando frases reais do Tatoeba (100% PT-BR: jpn-por oficial + curadoria PT-BR)...');

  // Load Tatoeba Portuguese sentence map for direct jpn->por enrichment
  const porById = new Map<string, string>();
  const porLines = fs.readFileSync(sources.tatoebaPorSentencesTsv, 'utf8').split(/\r?\n/);
  for (const ln of porLines) {
    if (!ln) continue;
    const parts = ln.split('\t');
    const id = parts[0];
    const text = parts[2];
    if (id && text && !isCorruptedText(text)) {
      porById.set(id, text.trim());
    }
  }

  const jpnIdToPt = new Map<string, string>();
  const linkLines = fs.readFileSync(sources.tatoebaJpnPorLinksTsv, 'utf8').split(/\r?\n/);
  for (const ln of linkLines) {
    if (!ln) continue;
    const [jpnId, porId] = ln.split('\t');
    if (!jpnId || !porId) continue;
    const ptText = porById.get(porId);
    if (!ptText || ptText.length < 3 || ptText.length > 180) continue;
    const existing = jpnIdToPt.get(jpnId);
    if (!existing || ptText.length < existing.length) {
      jpnIdToPt.set(jpnId, ptText);
    }
  }

  // Merge curated PT-BR Tatoeba translations from scripts/data-pt/sentences-pt.json (fills gaps without overwriting official jpn-por)
  const curatedSentencesPt = loadOptionalPtJson('sentences-pt.json');
  let curatedSentenceLoaded = 0;
  for (const [tatId, ptText] of Object.entries(curatedSentencesPt)) {
    const cleanPt = ptText.trim();
    if (!cleanPt || cleanPt.length < 3 || cleanPt.length > 180 || isCorruptedText(cleanPt)) continue;
    if (!jpnIdToPt.has(tatId)) {
      jpnIdToPt.set(tatId, cleanPt);
      curatedSentenceLoaded++;
    }
  }
  console.log(
    `   Mapa Tatoeba PT-BR carregado: ${jpnIdToPt.size} pares (curados extras: ${curatedSentenceLoaded})`,
  );

  // Build fast enhanced surface matcher (2+ char kanji/kata, standalone 1-kanji words, 3+ char N5/N4 kana words, verb/adj kanji stems)
  const SINGLE_KANJI_RE = /[\u4E00-\u9FAF\u3400-\u4DBF]/;
  const surfaceTokens: Array<{ token: string; v: VocabEntry }> = [];
  for (const v of allVocab) {
    const expr = v.expression;
    if (expr.length >= 2 && /[\u4E00-\u9FAF\u30A0-\u30FF]/.test(expr)) {
      surfaceTokens.push({ token: expr, v });
    } else if (expr.length === 1 && SINGLE_KANJI_RE.test(expr)) {
      surfaceTokens.push({ token: expr, v });
    } else if (expr.length >= 3 && !SINGLE_KANJI_RE.test(expr) && v.jlpt >= 4) {
      surfaceTokens.push({ token: expr, v });
    }
    if ((v.pos === 'verb' || v.pos === 'adj-i') && expr.length >= 3 && SINGLE_KANJI_RE.test(expr)) {
      const stem = expr.slice(0, -1);
      if (stem.length >= 2 && SINGLE_KANJI_RE.test(stem)) {
        surfaceTokens.push({ token: stem, v });
      }
    }
  }
  surfaceTokens.sort((a, b) => b.token.length - a.token.length);
  const surfaceByFirstChar = new Map<string, Array<{ token: string; v: VocabEntry }>>();
  for (const st of surfaceTokens) {
    const ch = st.token[0]!;
    if (!surfaceByFirstChar.has(ch)) surfaceByFirstChar.set(ch, []);
    surfaceByFirstChar.get(ch)!.push(st);
  }

  function matchVocabInJapaneseSentence(jp: string): VocabEntry[] {
    const matched: VocabEntry[] = [];
    const seenIds = new Set<string>();
    for (let i = 0; i < jp.length; i++) {
      const candidates = surfaceByFirstChar.get(jp[i]!);
      if (!candidates) continue;
      for (const { token, v } of candidates) {
        if (seenIds.has(v.id)) continue;
        if (jp.startsWith(token, i)) {
          if (token.length === 1) {
            const prev = i > 0 ? jp[i - 1]! : '';
            const next = i + 1 < jp.length ? jp[i + 1]! : '';
            if (SINGLE_KANJI_RE.test(prev) || SINGLE_KANJI_RE.test(next)) continue;
          }
          seenIds.add(v.id);
          matched.push(v);
          if (matched.length >= 8) return matched;
          break;
        }
      }
    }
    return matched;
  }

  // Effective kanji JLPT level: if a kanji is used in N5 vocab (e.g. 私, 家, 犬, 駅),
  // it is accessible in N5 sentences (with furigana support).
  const effectiveKanjiLevel = new Map<string, JlptLevel>(kanjiLevelMap);
  for (const [lit, usage] of kanjiVocabUsage.entries()) {
    const cur = effectiveKanjiLevel.get(lit);
    if (cur === undefined || usage.minJlpt > cur) {
      effectiveKanjiLevel.set(lit, usage.minJlpt);
    }
  }

  interface RawSentenceBucket {
    tatoebaId: string;
    jp: string;
    en?: string;
    pt?: string;
    vocabIds: Set<string>;
    jmdictIds: Set<string>;
    hardestVocabJlpt: JlptLevel;
    maxRegionByAct: Record<JlptLevel, number>;
  }

  const sentenceMap = new Map<string, RawSentenceBucket>();
  const seenJpText = new Set<string>();

  function upsertSentence(
    tatId: string,
    jp: string,
    en: string | undefined,
    pt: string | undefined,
    linkedVocabs: VocabEntry[],
  ): void {
    if (linkedVocabs.length === 0) return;
    const existing = sentenceMap.get(tatId);
    if (existing) {
      if (!existing.en && en) existing.en = en;
      if (!existing.pt && pt) existing.pt = pt;
      for (const v of linkedVocabs) {
        existing.vocabIds.add(v.id);
        existing.jmdictIds.add(v.jmdictId);
        if (v.jlpt < existing.hardestVocabJlpt) existing.hardestVocabJlpt = v.jlpt;
        const regNum = parseInt(v.regionId.replace('reg-', ''), 10);
        if (regNum > existing.maxRegionByAct[v.jlpt]) {
          existing.maxRegionByAct[v.jlpt] = regNum;
        }
      }
      return;
    }

    if (seenJpText.has(jp)) return;
    seenJpText.add(jp);

    let hardestVocabJlpt: JlptLevel = 5;
    const maxRegionByAct: Record<JlptLevel, number> = { 5: 1, 4: 13, 3: 25 };
    const vocabIds = new Set<string>();
    const jmdictIds = new Set<string>();
    for (const v of linkedVocabs) {
      vocabIds.add(v.id);
      jmdictIds.add(v.jmdictId);
      if (v.jlpt < hardestVocabJlpt) hardestVocabJlpt = v.jlpt;
      const regNum = parseInt(v.regionId.replace('reg-', ''), 10);
      if (regNum > maxRegionByAct[v.jlpt]) {
        maxRegionByAct[v.jlpt] = regNum;
      }
    }

    sentenceMap.set(tatId, {
      tatoebaId: tatId,
      jp,
      ...(en ? { en } : {}),
      ...(pt ? { pt } : {}),
      vocabIds,
      jmdictIds,
      hardestVocabJlpt,
      maxRegionByAct,
    });
  }

  // Pass 1: Direct Tatoeba jpn-por human-translated pairs!
  const jpnLines = fs.readFileSync(sources.tatoebaJpnSentencesTsv, 'utf8').split(/\r?\n/);
  for (const ln of jpnLines) {
    if (!ln) continue;
    const parts = ln.split('\t');
    const tatId = parts[0];
    const jp = parts[2]?.trim();
    if (!tatId || !jp) continue;
    const pt = jpnIdToPt.get(tatId);
    if (!pt) continue;
    if (jp.length < 4 || jp.length > 65 || pt.length < 3 || pt.length > 160) continue;
    if (!/[\u3040-\u30ff\u4e00-\u9faf]/.test(jp)) continue;
    if (isCorruptedText(jp) || isCorruptedText(pt)) continue;

    const matched = matchVocabInJapaneseSentence(jp);
    if (matched.length > 0) {
      upsertSentence(tatId, jp, undefined, pt, matched);
    }
  }

  // Pass 2: JMdict Tanaka Corpus Tatoeba sentences (linked to our JLPT vocab AND surface-matched)
  for (const w of jmdictRaw.words) {
    const directVocab = vocabByJmdictId.get(w.id);
    for (const sense of w.sense) {
      for (const ex of sense.examples ?? []) {
        if (ex.source?.type !== 'tatoeba' || !ex.source.value) continue;
        const tatId = ex.source.value;
        const jpObj = ex.sentences.find((s) => s.lang === 'jpn');
        const enObj = ex.sentences.find((s) => s.lang === 'eng');
        if (!jpObj || !enObj) continue;

        const jp = jpObj.text.trim();
        const en = enObj.text.trim();
        if (jp.length < 4 || jp.length > 65 || en.length < 3 || en.length > 160) continue;
        if (!/[\u3040-\u30ff\u4e00-\u9faf]/.test(jp)) continue;
        if (isCorruptedText(jp) || isCorruptedText(en)) continue;

        const rawPt = jpnIdToPt.get(tatId);
        // Campaign sentences MUST have a real PT-BR translation (zero English sentences in campaign)
        if (!rawPt || isCorruptedText(rawPt)) continue;

        const linked: VocabEntry[] = directVocab ? [directVocab] : [];
        const surfaceHits = matchVocabInJapaneseSentence(jp);
        for (const sh of surfaceHits) {
          if (!linked.some((x) => x.id === sh.id)) linked.push(sh);
        }
        if (linked.length === 0) continue;

        upsertSentence(tatId, jp, en, rawPt, linked);
      }
    }
  }

  // Classify sentences into N5 / N4 / N3 cleanly using effectiveKanjiLevel + vocab level + N5 keigo filter
  const classifiedSentences: SentenceEntry[] = [];
  for (const item of sentenceMap.values()) {
    // Strictly enforce 100% PT-BR in campaign sentences
    if (!item.pt || isCorruptedText(item.pt)) continue;
    const translation = item.pt;

    const kanjisInSent = extractKanjiChars(item.jp);
    let hardestLevel: JlptLevel = item.hardestVocabJlpt;
    let outsideKanjiCount = 0;

    for (const k of kanjisInSent) {
      const kLv = effectiveKanjiLevel.get(k);
      if (kLv === undefined) {
        outsideKanjiCount++;
      } else if (kLv < hardestLevel) {
        hardestLevel = kLv;
      }
    }

    if (outsideKanjiCount > 2) continue;
    if (outsideKanjiCount >= 1 && hardestLevel === 5) hardestLevel = 4;
    if (outsideKanjiCount >= 2 && hardestLevel === 4) hardestLevel = 3;
    if (hardestLevel === 5 && item.jp.length > 34) hardestLevel = 4;
    // Never allow advanced keigo inside N5 sentences
    if (hardestLevel === 5 && KEIGO_N5_RE.test(item.jp)) hardestLevel = 4;

    const minActRegion = hardestLevel === 5 ? 1 : hardestLevel === 4 ? 13 : 25;
    const maxActRegion = hardestLevel === 5 ? 12 : hardestLevel === 4 ? 24 : 36;
    const rawReg = item.maxRegionByAct[hardestLevel];
    const boundedReg = Math.max(minActRegion, Math.min(maxActRegion, rawReg));

    classifiedSentences.push({
      id: `s-${item.tatoebaId}`,
      tatoebaId: item.tatoebaId,
      jp: item.jp,
      translation,
      translationLang: 'pt',
      translationPt: item.pt,
      ...(item.en ? { translationEn: item.en } : {}),
      jlpt: hardestLevel,
      regionId: `reg-${String(boundedReg).padStart(2, '0')}`,
      vocabIds: Array.from(item.vocabIds),
      jmdictIds: Array.from(item.jmdictIds),
    });
  }

  // Prioritize concise, rich multi-vocab PT-BR sentences
  classifiedSentences.sort((a, b) => {
    if (b.vocabIds.length !== a.vocabIds.length) return b.vocabIds.length - a.vocabIds.length;
    return a.jp.length - b.jp.length;
  });

  const sentencesN5 = classifiedSentences.filter((s) => s.jlpt === 5).slice(0, 2500);
  const sentencesN4 = classifiedSentences.filter((s) => s.jlpt === 4).slice(0, 2500);
  const sentencesN3 = classifiedSentences.filter((s) => s.jlpt === 3).slice(0, 3500);
  const allSentences = [...sentencesN5, ...sentencesN4, ...sentencesN3];

  // Rebalance sparse regions within each Act while strictly moving only forward (preserving i+1!)
  for (const [jlpt, list] of [
    [5, sentencesN5],
    [4, sentencesN4],
    [3, sentencesN3],
  ] as const) {
    const base = jlpt === 5 ? 1 : jlpt === 4 ? 13 : 25;
    const counts = new Map<string, number>();
    for (let r = base; r < base + 12; r++) {
      counts.set(`reg-${String(r).padStart(2, '0')}`, 0);
    }
    for (const s of list) {
      counts.set(s.regionId, (counts.get(s.regionId) ?? 0) + 1);
    }
    const targetAvg = Math.ceil(list.length / 12);
    for (const s of list) {
      const curCount = counts.get(s.regionId) ?? 0;
      if (curCount <= targetAvg) continue;
      const curNum = parseInt(s.regionId.replace('reg-', ''), 10);
      let bestReg = s.regionId;
      let bestVal = curCount;
      for (const [rk, rv] of counts.entries()) {
        const candNum = parseInt(rk.replace('reg-', ''), 10);
        if (candNum > curNum && rv < bestVal) {
          bestVal = rv;
          bestReg = rk;
        }
      }
      if (bestReg !== s.regionId) {
        counts.set(s.regionId, curCount - 1);
        counts.set(bestReg, bestVal + 1);
        s.regionId = bestReg;
      }
    }
  }

  console.log(
    `   Frases Tatoeba geradas: total=${allSentences.length} (N5=${sentencesN5.length}, N4=${sentencesN4.length}, N3=${sentencesN3.length}, PT=${allSentences.filter((s) => s.translationLang === 'pt').length})`,
  );

  // ======================== STAGE F: OFFLINE DICTIONARY (>= 25.000) ========================
  console.log('6) Indexando Dicionário Offline JMdict (>= 25.000 verbetes em chunks lazy)...');
  const TARGET_DICT_SIZE = 30000;
  const CHUNK_COUNT = 20;

  const sentenceReferencedJmdictIds = new Set<string>(
    allSentences.flatMap((s) => s.jmdictIds),
  );

  const scoredDictCandidates: Array<{ word: RawJmdictWord; score: number }> = [];
  for (const w of jmdictRaw.words) {
    const hasEn = w.sense.some((s) => s.gloss.some((g) => g.lang === 'eng' && g.text.trim()));
    if (!hasEn) continue;
    if (w.kana.length === 0) continue;

    let score = 0;
    const jlptVocab = vocabByJmdictId.get(w.id);
    if (jlptVocab) score += 10000 + jlptVocab.jlpt * 100;
    if (isWordCommon(w)) score += 5000;
    if (sentenceReferencedJmdictIds.has(w.id)) score += 2000;
    if (w.sense.some((s) => (s.examples?.length ?? 0) > 0)) score += 1000;

    // Bonus for entries using N5-N3 kanjis
    const firstK = w.kanji[0]?.text ?? '';
    const ks = extractKanjiChars(firstK);
    if (ks.length > 0 && ks.every((k) => kanjiLevelMap.has(k))) {
      score += 300;
    }

    // Penalize archaic / obscure entries
    const misc = w.sense[0]?.misc ?? [];
    if (misc.includes('arch') || misc.includes('obs') || misc.includes('rare')) {
      score -= 2000;
    }

    if (score > 0) {
      scoredDictCandidates.push({ word: w, score });
    }
  }

  scoredDictCandidates.sort((a, b) => b.score - a.score || a.word.id.localeCompare(b.word.id));

  const dictEntries: DictEntry[] = [];
  for (const { word: w } of scoredDictCandidates) {
    if (dictEntries.length >= TARGET_DICT_SIZE) break;
    const sense0Pos = w.sense[0]?.partOfSpeech ?? [];
    const allPos = Array.from(new Set(w.sense.flatMap((s) => s.partOfSpeech)));
    const rawEnList = w.sense
      .flatMap((s) => s.gloss.filter((g) => g.lang === 'eng').map((g) => g.text.trim()))
      .filter((t) => t && !isCorruptedText(t));
    if (rawEnList.length === 0) continue;

    const primaryEn = sanitizeEnglishGloss(rawEnList);
    if (!primaryEn || isCorruptedText(primaryEn)) continue;

    const linkedVocab = vocabByJmdictId.get(w.id);
    const kList = w.kanji.map((k) => k.text).slice(0, 4);
    const rList = w.kana.map((r) => r.text).slice(0, 4);

    const curatedPt =
      linkedVocab?.meaningPt ??
      lookupCuratedPtBr(kList[0] ?? rList[0] ?? '', rList[0] ?? '')?.pt;

    const m = curatedPt && !isCorruptedText(curatedPt) ? curatedPt : primaryEn;
    const mLang: 'pt' | 'en' = curatedPt && !isCorruptedText(curatedPt) ? 'pt' : 'en';

    dictEntries.push({
      id: w.id,
      k: kList,
      r: rList,
      pos: linkedVocab?.pos ?? mapCanonicalPos(sense0Pos, allPos, kList[0] ?? rList[0], rList[0]),
      jPos: allPos.slice(0, 6),
      m,
      mLang,
      en: Array.from(new Set(rawEnList)).slice(0, 4),
      ...(curatedPt ? { pt: curatedPt } : {}),
      ...(linkedVocab ? { jlpt: linkedVocab.jlpt } : {}),
      ...(isWordCommon(w) ? { common: true } : {}),
    });
  }

  // Partition into lazy chunks and build inverted lookup index
  const dictChunks: DictEntry[][] = Array.from({ length: CHUNK_COUNT }, () => []);
  const dictLookup: Record<string, Array<[number, string]>> = {};

  for (let i = 0; i < dictEntries.length; i++) {
    const entry = dictEntries[i]!;
    const chunkIdx = i % CHUNK_COUNT;
    dictChunks[chunkIdx]!.push(entry);

    const keys = new Set([...entry.k, ...entry.r]);
    for (const key of keys) {
      if (!key) continue;
      if (!dictLookup[key]) dictLookup[key] = [];
      if (dictLookup[key]!.length < 12) {
        dictLookup[key]!.push([chunkIdx, entry.id]);
      }
    }
  }

  console.log(
    `   Dicionário Offline gerado: ${dictEntries.length} verbetes em ${CHUNK_COUNT} chunks (${Object.keys(dictLookup).length} chaves indexadas)`,
  );

  // ======================== STAGE G: WRITE ALL OUTPUTS ========================
  console.log('7) Gravando bases compiladas em public/data/...');
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(DICT_DIR, { recursive: true });

  // Clean stale chunk files if any
  for (const f of fs.readdirSync(DICT_DIR)) {
    if (f.endsWith('.json')) fs.unlinkSync(path.join(DICT_DIR, f));
  }

  const writtenFiles: Record<string, { path: string; count: number; bytes: number }> = {};

  function writeJsonFile(relPath: string, data: unknown, count: number): void {
    const absPath = path.join(OUT_DIR, relPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    const serialized = JSON.stringify(data);
    fs.writeFileSync(absPath, serialized, 'utf8');
    writtenFiles[relPath] = {
      path: `public/data/${relPath}`,
      count,
      bytes: Buffer.byteLength(serialized, 'utf8'),
    };
  }

  writeJsonFile('vocab-n5.json', vocabN5, vocabN5.length);
  writeJsonFile('vocab-n4.json', vocabN4, vocabN4.length);
  writeJsonFile('vocab-n3.json', vocabN3, vocabN3.length);
  writeJsonFile('kanji-n5.json', kanjiN5, kanjiN5.length);
  writeJsonFile('kanji-n4.json', kanjiN4, kanjiN4.length);
  writeJsonFile('kanji-n3.json', kanjiN3, kanjiN3.length);
  writeJsonFile('verbs.json', verbsAndAdjs, verbsAndAdjs.length);
  writeJsonFile('sentences-n5.json', sentencesN5, sentencesN5.length);
  writeJsonFile('sentences-n4.json', sentencesN4, sentencesN4.length);
  writeJsonFile('sentences-n3.json', sentencesN3, sentencesN3.length);

  const chunkMetaList: Array<{ file: string; count: number }> = [];
  for (let i = 0; i < dictChunks.length; i++) {
    const file = `chunk-${String(i).padStart(2, '0')}.json`;
    const chunk = dictChunks[i]!;
    writeJsonFile(`dict/${file}`, chunk, chunk.length);
    chunkMetaList.push({ file, count: chunk.length });
  }

  const dictIndex: DictIndex = {
    version: SOURCE_VERSIONS.jmdictTag,
    totalEntries: dictEntries.length,
    chunkCount: CHUNK_COUNT,
    chunks: chunkMetaList,
    lookup: dictLookup,
  };
  writeJsonFile('dict/index.json', dictIndex, Object.keys(dictLookup).length);

  // Compute exact per-region statistics and export regions.json
  const regionsWithStats: RegionDefinition[] = CAMPAIGN_REGIONS.map((region) => ({
    ...region,
    stats: {
      vocabCount: allVocab.filter((v) => v.regionId === region.id).length,
      kanjiCount: allKanjis.filter((k) => k.regionId === region.id).length,
      verbAdjCount: verbsAndAdjs.filter((va) => va.regionId === region.id).length,
      sentenceCount: allSentences.filter((s) => s.regionId === region.id).length,
    },
  }));

  writeJsonFile(
    'regions.json',
    {
      acts: CAMPAIGN_ACTS,
      regions: regionsWithStats,
      infiniteTower: INFINITE_TOWER,
    },
    regionsWithStats.length,
  );

  const manifest: DatasetManifest = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    sources: {
      jmdictRelease: `jmdict-simplified ${SOURCE_VERSIONS.jmdictTag}`,
      kanjivgRelease: `KanjiVG ${SOURCE_VERSIONS.kanjivgTag}`,
      jlptSource: 'open-anki-jlpt-decks (Tanos/Waller) + kanji-data (jlpt_new)',
      tatoebaSource: 'Tatoeba Tanaka Corpus (via jmdict-examples) + Tatoeba jpn-por',
    },
    counts: {
      vocab: {
        total: allVocab.length,
        n5: vocabN5.length,
        n4: vocabN4.length,
        n3: vocabN3.length,
        ptCurated: allVocab.filter((v) => v.meaningLang === 'pt').length,
        enFallback: allVocab.filter((v) => v.meaningLang === 'en').length,
        homophoneGroups: homophoneGroupCount,
      },
      dictionary: {
        totalEntries: dictEntries.length,
        chunkCount: CHUNK_COUNT,
        indexedKeys: Object.keys(dictLookup).length,
      },
      kanji: {
        total: allKanjis.length,
        n5: kanjiN5.length,
        n4: kanjiN4.length,
        n3: kanjiN3.length,
        withRealSvg: allKanjis.filter((k) => k.svgPaths.length > 0 && k.svg.includes('<path')).length,
        ptCurated: allKanjis.filter((k) => k.meaningLang === 'pt').length,
        enFallback: allKanjis.filter((k) => k.meaningLang === 'en').length,
      },
      sentences: {
        total: allSentences.length,
        n5: sentencesN5.length,
        n4: sentencesN4.length,
        n3: sentencesN3.length,
        ptAvailable: allSentences.filter((s) => s.translationLang === 'pt').length,
        enFallback: allSentences.filter((s) => s.translationLang === 'en').length,
      },
      verbsAndAdjectives: {
        total: verbsAndAdjs.length,
        godan: verbsAndAdjs.filter((v) => v.conjugationClass === 'godan').length,
        ichidan: verbsAndAdjs.filter((v) => v.conjugationClass === 'ichidan').length,
        suru: verbsAndAdjs.filter((v) => v.conjugationClass === 'suru').length,
        kuru: verbsAndAdjs.filter((v) => v.conjugationClass === 'kuru').length,
        iAdj: verbsAndAdjs.filter((v) => v.conjugationClass === 'i-adj').length,
        naAdj: verbsAndAdjs.filter((v) => v.conjugationClass === 'na-adj').length,
        godanRuExceptions: verbsAndAdjs.filter((v) => v.isGodanRuException).length,
      },
      campaign: {
        acts: CAMPAIGN_ACTS.length,
        regions: regionsWithStats.length,
        hasInfiniteTower: true,
      },
    },
    files: writtenFiles,
  };

  fs.writeFileSync(
    path.join(OUT_DIR, 'manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf8',
  );

  console.log('\n=== ETL CONCLUÍDO COM SUCESSO ===');
}

main().catch((err) => {
  console.error('ERRO NO ETL:', err);
  process.exit(1);
});
