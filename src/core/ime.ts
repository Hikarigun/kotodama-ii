import type { IImeEngine } from './contracts';

const ROMAJI_TO_HIRAGANA: Record<string, string> = {
  // 4-char sequences
  ltsu: 'っ',
  xtsu: 'っ',
  // 3-char sequences (digraphs & variants)
  kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ',
  gya: 'ぎゃ', gyu: 'ぎゅ', gyo: 'ぎょ',
  sha: 'しゃ', shi: 'し', shu: 'しゅ', she: 'しぇ', sho: 'しょ',
  sya: 'しゃ', syu: 'しゅ', syo: 'しょ',
  cha: 'ちゃ', chi: 'ち', chu: 'ちゅ', che: 'ちぇ', cho: 'ちょ',
  tya: 'ちゃ', tyu: 'ちゅ', tyo: 'ちょ',
  cya: 'ちゃ', cyu: 'ちゅ', cyo: 'ちょ',
  tsu: 'つ',
  jya: 'じゃ', jyu: 'じゅ', jyo: 'じょ',
  zya: 'じゃ', zyu: 'じゅ', zyo: 'じょ',
  dya: 'ぢゃ', dyu: 'ぢゅ', dyo: 'ぢょ',
  nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ',
  hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ',
  bya: 'びゃ', byu: 'びゅ', byo: 'びょ',
  pya: 'ぴゃ', pyu: 'ぴゅ', pyo: 'ぴょ',
  mya: 'みゃ', myu: 'みゅ', myo: 'みょ',
  rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ',
  xtu: 'っ', ltu: 'っ',
  xya: 'ゃ', xyu: 'ゅ', xyo: 'ょ',
  lya: 'ゃ', lyu: 'ゅ', lyo: 'ょ',
  thi: 'てぃ', dhi: 'でぃ',
  // 2-char sequences
  ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ',
  ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
  sa: 'さ', si: 'し', su: 'す', se: 'せ', so: 'そ',
  za: 'ざ', zi: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
  ja: 'じゃ', ji: 'じ', ju: 'じゅ', je: 'じぇ', jo: 'じょ',
  ta: 'た', ti: 'ち', tu: 'つ', te: 'て', to: 'と',
  da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の',
  ha: 'は', hi: 'ひ', hu: 'ふ', he: 'へ', ho: 'ほ',
  fa: 'ふぁ', fi: 'ふぃ', fu: 'ふ', fe: 'ふぇ', fo: 'ふぉ',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ',
  pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も',
  ya: 'や', yu: 'ゆ', yo: 'よ',
  ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ',
  wa: 'わ', wi: 'ゐ', we: 'ゑ', wo: 'を',
  va: 'ゔぁ', vi: 'ゔぃ', vu: 'ゔ', ve: 'ゔぇ', vo: 'ゔぉ',
  xa: 'ぁ', xi: 'ぃ', xu: 'ぅ', xe: 'ぇ', xo: 'ぉ',
  la: 'ぁ', li: 'ぃ', lu: 'ぅ', le: 'ぇ', lo: 'ぉ',
  "n'": 'ん',
  // 1-char vowels & punctuation
  a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お',
  '-': 'ー',
};

const VOWELS = new Set(['a', 'i', 'u', 'e', 'o']);
const SOKUON_CONSONANTS = new Set([
  'k', 'g', 's', 'z', 'j', 't', 'd', 'c', 'h', 'f', 'b', 'p', 'm', 'r', 'w', 'v',
]);

const SMALL_Y_OR_VOWEL = new Set([
  'ゃ', 'ゅ', 'ょ', 'ぁ', 'ぃ', 'ぅ', 'ぇ', 'ぉ',
  'ャ', 'ュ', 'ョ', 'ァ', 'ィ', 'ゥ', 'ェ', 'ォ',
]);

const HIRAGANA_DISTRACTOR_POOL = [
  'あ', 'い', 'う', 'え', 'お', 'か', 'き', 'く', 'け', 'こ',
  'さ', 'し', 'す', 'せ', 'そ', 'た', 'ち', 'つ', 'て', 'と',
  'な', 'に', 'ぬ', 'ね', 'の', 'は', 'ひ', 'ふ', 'へ', 'ほ',
  'ま', 'み', 'む', 'め', 'も', 'や', 'ゆ', 'よ', 'ら', 'り',
  'る', 'れ', 'ろ', 'わ', 'ん', 'が', 'ぎ', 'ぐ', 'だ', 'で',
  'ば', 'び', 'ぱ', 'っ', 'きょ', 'しゃ', 'しゅ', 'ちょ', 'りょ',
];

const KATAKANA_DISTRACTOR_POOL = [
  'ア', 'イ', 'ウ', 'エ', 'オ', 'カ', 'キ', 'ク', 'ケ', 'コ',
  'サ', 'シ', 'ス', 'セ', 'ソ', 'タ', 'チ', 'ツ', 'テ', 'ト',
  'ナ', 'ニ', 'ヌ', 'ネ', 'ノ', 'ハ', 'ヒ', 'フ', 'ヘ', 'ホ',
  'マ', 'ミ', 'ム', 'メ', 'モ', 'ヤ', 'ユ', 'ヨ', 'ラ', 'リ',
  'ル', 'レ', 'ロ', 'ワ', 'ン', 'ガ', 'ギ', 'グ', 'ダ', 'デ',
  'バ', 'ビ', 'パ', 'ッ', 'ー', 'シャ', 'シュ', 'チョ', 'ティ',
];

export function hiraganaToKatakana(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0x3041 && code <= 0x3096) {
      out += String.fromCharCode(code + 0x60);
    } else {
      out += text[i]!;
    }
  }
  return out;
}

export function katakanaToHiragana(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0x30a1 && code <= 0x30f6) {
      out += String.fromCharCode(code - 0x60);
    } else {
      out += text[i]!;
    }
  }
  return out;
}

function convertRomaji(input: string, flushTrailingN: boolean): string {
  const src = input.toLowerCase();
  let out = '';
  let i = 0;

  while (i < src.length) {
    const ch = src[i]!;

    // Handle 'tch' -> っち / っちゃ / っちゅ / っちょ
    if (src.startsWith('tch', i)) {
      out += 'っ';
      i += 1;
      continue;
    }

    // Handle syllabic 'n' accurately like native Japanese IME:
    // - "n'" -> ん (consumes 2)
    // - "nn" before vowel/y (e.g. konnichiha, minna, annai) -> ん (consumes 1, leaving 2nd 'n' for na/ni/nu/ne/no/ny)
    // - "nn" before consonant or end-of-input (e.g. nihonngo, sann) -> ん (consumes 2)
    // - single "n" before consonant (not vowel/y/n) -> ん (consumes 1)
    if (ch === 'n') {
      const next1 = src[i + 1];
      const next2 = src[i + 2];
      if (next1 === "'") {
        out += 'ん';
        i += 2;
        continue;
      }
      if (next1 === 'n') {
        out += 'ん';
        if (next2 && (VOWELS.has(next2) || next2 === 'y')) {
          i += 1;
        } else {
          i += 2;
        }
        continue;
      }
      if (!next1) {
        out += flushTrailingN ? 'ん' : 'n';
        i += 1;
        continue;
      }
      if (!VOWELS.has(next1) && next1 !== 'y') {
        out += 'ん';
        i += 1;
        continue;
      }
    }

    // Handle geminate consonants (kk, ss, tt, pp, etc., never nn)
    const next = src[i + 1];
    if (next && ch === next && SOKUON_CONSONANTS.has(ch)) {
      out += 'っ';
      i += 1;
      continue;
    }

    // Try longest romaji match (4, 3, 2, 1 chars)
    let matched = false;
    for (const len of [4, 3, 2, 1]) {
      if (i + len > src.length) continue;
      const slice = src.slice(i, i + len);
      const kana = ROMAJI_TO_HIRAGANA[slice];
      if (kana) {
        out += kana;
        i += len;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    out += ch;
    i += 1;
  }

  return out;
}

export function splitIntoMoras(kana: string): string[] {
  const moras: string[] = [];
  for (let i = 0; i < kana.length; i++) {
    const ch = kana[i]!;
    const next = kana[i + 1];
    if (next && SMALL_Y_OR_VOWEL.has(next)) {
      moras.push(ch + next);
      i += 1;
    } else {
      moras.push(ch);
    }
  }
  return moras;
}

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function flushRomajiToHiragana(input: string): string {
  return convertRomaji(input, true);
}

export function flushRomajiToKatakana(input: string): string {
  return hiraganaToKatakana(convertRomaji(input, true));
}

/**
 * Checks whether a user's typed answer (Romaji, Hiragana, Katakana, or Kanji)
 * matches any accepted answer for a `type` card.
 */
export function checkTypedAnswer(rawInput: string, acceptedAnswers: string[]): boolean {
  const trimmed = rawInput.trim();
  if (!trimmed) return false;

  const normalizedInputs = new Set<string>([
    trimmed,
    flushRomajiToHiragana(trimmed),
    flushRomajiToKatakana(trimmed),
    katakanaToHiragana(trimmed),
    katakanaToHiragana(flushRomajiToHiragana(trimmed)),
  ]);

  for (const ans of acceptedAnswers) {
    const a = ans.trim();
    if (!a) continue;
    if (normalizedInputs.has(a) || normalizedInputs.has(katakanaToHiragana(a))) {
      return true;
    }
  }
  return false;
}

export const imeEngine: IImeEngine = {
  romajiToHiragana(input: string): string {
    return convertRomaji(input, false);
  },

  romajiToKatakana(input: string): string {
    return hiraganaToKatakana(convertRomaji(input, false));
  },

  buildDualSenseKanaBlocks(targetKana: string): string[] {
    const requiredMoras = splitIntoMoras(targetKana.trim()).filter((m) => m.length > 0);
    if (requiredMoras.length === 0) return [];

    const isKatakana = /[\u30A0-\u30FF]/.test(targetKana) && !/[\u3040-\u309F]/.test(targetKana);
    const pool = isKatakana ? KATAKANA_DISTRACTOR_POOL : HIRAGANA_DISTRACTOR_POOL;
    const blocks = [...requiredMoras];
    const used = new Set(requiredMoras);

    const targetSize = Math.max(8, Math.min(12, requiredMoras.length + 4));
    let seed = deterministicHash(targetKana);
    let safety = 0;

    while (blocks.length < targetSize && safety < 200) {
      safety++;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const pick = pool[seed % pool.length]!;
      if (!used.has(pick)) {
        used.add(pick);
        blocks.push(pick);
      }
    }

    // Deterministic Fisher-Yates shuffle
    for (let i = blocks.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = seed % (i + 1);
      const tmp = blocks[i]!;
      blocks[i] = blocks[j]!;
      blocks[j] = tmp;
    }

    return blocks;
  },
};
