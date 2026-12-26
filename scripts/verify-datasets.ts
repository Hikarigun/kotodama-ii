import fs from 'node:fs';
import path from 'node:path';
import { isCorruptedText } from '../src/data/glossary';
import type {
  DatasetManifest,
  DictEntry,
  DictIndex,
  InfiniteTowerDefinition,
  KanjiEntry,
  RegionDefinition,
  SentenceEntry,
  VerbAdjEntry,
  VocabEntry,
} from '../src/types/content';

const DATA_DIR = path.resolve(process.cwd(), 'public', 'data');

const MINIMUMS = {
  vocabTotal: 3000,
  vocabN5: 800,
  vocabN4: 700,
  vocabN3: 1500,
  dictTotal: 25000,
  kanjiTotal: 650,
  sentencesTotal: 5000,
  verbsAdjTotal: 120,
  acts: 3,
  regions: 36,
} as const;

const REQUIRED_ACT1_TITLES = [
  'O Santuário Esquecido',
  'A Torre dos Relógios',
  'A Estação Fantasma',
  'O Mercado da Lua',
  'O Bairro Suspenso',
  'A Forja dos Verbos',
  'O Jardim Invertido',
  'O Hospital das Memórias',
  'O Porto Celeste',
  'A Biblioteca Profunda',
  'A Cidade das Vozes',
  'O Castelo do Último Nome',
];

const REQUIRED_SPEC_VERBS = ['行く', 'いい', '有る', '帰る', '走る', '入る', '知る', '切る', '喋る', '来る', 'する'];
const REQUIRED_SPEC_HOMOPHONES: Array<[string, string[]]> = [
  ['あつい', ['暑い', '熱い', '厚い']],
  ['はし', ['橋', '箸']],
  ['あめ', ['雨', '飴']],
  ['かえる', ['帰る', '変える']],
];

function readJson<T>(relPath: string): T {
  const fullPath = path.join(DATA_DIR, relPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Arquivo obrigatório ausente: public/data/${relPath}`);
  }
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function main() {
  const errors: string[] = [];
  const check = (cond: boolean, msg: string) => {
    if (!cond) errors.push(msg);
  };

  console.log('=== KOTODAMA II // VERIFICADOR DE BASES (npm run data:verify) ===\n');

  const manifest = readJson<DatasetManifest>('manifest.json');
  const vocabN5 = readJson<VocabEntry[]>('vocab-n5.json');
  const vocabN4 = readJson<VocabEntry[]>('vocab-n4.json');
  const vocabN3 = readJson<VocabEntry[]>('vocab-n3.json');
  const allVocab = [...vocabN5, ...vocabN4, ...vocabN3];

  const kanjiN5 = readJson<KanjiEntry[]>('kanji-n5.json');
  const kanjiN4 = readJson<KanjiEntry[]>('kanji-n4.json');
  const kanjiN3 = readJson<KanjiEntry[]>('kanji-n3.json');
  const allKanji = [...kanjiN5, ...kanjiN4, ...kanjiN3];

  const sentencesN5 = readJson<SentenceEntry[]>('sentences-n5.json');
  const sentencesN4 = readJson<SentenceEntry[]>('sentences-n4.json');
  const sentencesN3 = readJson<SentenceEntry[]>('sentences-n3.json');
  const allSentences = [...sentencesN5, ...sentencesN4, ...sentencesN3];

  const verbs = readJson<VerbAdjEntry[]>('verbs.json');
  const regionsPayload = readJson<{
    acts: Array<{ act: number; name: string }>;
    regions: RegionDefinition[];
    infiniteTower: InfiniteTowerDefinition;
  }>('regions.json');

  const dictIndex = readJson<DictIndex>('dict/index.json');
  const dictEntryIds = new Set<string>();
  let dictTotalLoaded = 0;
  let dictCorrupted = 0;
  for (const ch of dictIndex.chunks) {
    const entries = readJson<DictEntry[]>(`dict/${ch.file}`);
    dictTotalLoaded += entries.length;
    for (const e of entries) {
      dictEntryIds.add(e.id);
      if (!e.m || isCorruptedText(e.m) || e.r.length === 0) {
        dictCorrupted++;
      }
    }
  }

  // 1. Quantitative minimum gates (SPEC §1)
  check(
    allVocab.length >= MINIMUMS.vocabTotal,
    `Vocabulário total insuficiente: ${allVocab.length} < ${MINIMUMS.vocabTotal}`,
  );
  check(vocabN5.length >= MINIMUMS.vocabN5, `Vocabulário N5 insuficiente: ${vocabN5.length} < ${MINIMUMS.vocabN5}`);
  check(vocabN4.length >= MINIMUMS.vocabN4, `Vocabulário N4 insuficiente: ${vocabN4.length} < ${MINIMUMS.vocabN4}`);
  check(vocabN3.length >= MINIMUMS.vocabN3, `Vocabulário N3 insuficiente: ${vocabN3.length} < ${MINIMUMS.vocabN3}`);

  check(
    dictEntryIds.size >= MINIMUMS.dictTotal && dictTotalLoaded >= MINIMUMS.dictTotal,
    `Dicionário offline insuficiente: ${dictEntryIds.size} < ${MINIMUMS.dictTotal}`,
  );
  check(dictCorrupted === 0, `Dicionário offline contém ${dictCorrupted} entradas vazias/corrompidas.`);

  check(allKanji.length >= MINIMUMS.kanjiTotal, `Kanjis insuficientes: ${allKanji.length} < ${MINIMUMS.kanjiTotal}`);
  check(
    allSentences.length >= MINIMUMS.sentencesTotal,
    `Frases Tatoeba insuficientes: ${allSentences.length} < ${MINIMUMS.sentencesTotal}`,
  );
  check(
    verbs.length >= MINIMUMS.verbsAdjTotal,
    `Verbos/adjetivos insuficientes: ${verbs.length} < ${MINIMUMS.verbsAdjTotal}`,
  );
  check(
    regionsPayload.acts.length === MINIMUMS.acts,
    `Número de Atos inválido: ${regionsPayload.acts.length} !== ${MINIMUMS.acts}`,
  );
  check(
    regionsPayload.regions.length === MINIMUMS.regions,
    `Número de Regiões inválido: ${regionsPayload.regions.length} !== ${MINIMUMS.regions}`,
  );
  check(
    regionsPayload.infiniteTower?.id === 'infinite-tower',
    'Definição da Torre Infinita ausente em regions.json.',
  );

  // 2. Act I canonical regions check (SPEC §4)
  for (let i = 0; i < REQUIRED_ACT1_TITLES.length; i++) {
    const actual = regionsPayload.regions[i]?.name;
    check(
      actual === REQUIRED_ACT1_TITLES[i],
      `Região ${i + 1} diverge do clássico KOTODAMA: esperado "${REQUIRED_ACT1_TITLES[i]}", obtido "${actual}"`,
    );
  }

  // 3. Translation sanitization, duplicate & homophone gates (SPEC §2)
  let vocabCorrupted = 0;
  let vocabEmptyTokens = 0;
  let vocabMissingDictLink = 0;
  const seenVocabIds = new Set<string>();
  const posMeaningSet = new Set<string>();
  let exactDupCount = 0;

  for (const v of allVocab) {
    if (seenVocabIds.has(v.id)) {
      errors.push(`ID duplicado no vocabulário: ${v.id}`);
    }
    seenVocabIds.add(v.id);

    if (!v.meaning || isCorruptedText(v.meaning) || !v.meaningEn || isCorruptedText(v.meaningEn)) {
      vocabCorrupted++;
    }
    if (v.meaningLang !== 'pt' && v.meaningLang !== 'en') {
      vocabCorrupted++;
    }
    if (!v.semanticTokens || v.semanticTokens.length === 0) {
      vocabEmptyTokens++;
    }
    if (!dictEntryIds.has(v.jmdictId)) {
      vocabMissingDictLink++;
    }
    const pmKey = `${v.pos}|${normalizeText(v.meaning)}`;
    if (posMeaningSet.has(pmKey)) {
      exactDupCount++;
    }
    posMeaningSet.add(pmKey);
  }

  check(vocabCorrupted === 0, `Vocabulário contém ${vocabCorrupted} traduções vazias ou corrompidas.`);
  check(vocabEmptyTokens === 0, `Vocabulário contém ${vocabEmptyTokens} entradas sem semanticTokens.`);
  check(exactDupCount === 0, `Vocabulário contém ${exactDupCount} duplicatas exatas de (POS + significado) sem desambiguador.`);
  check(
    vocabMissingDictLink === 0,
    `${vocabMissingDictLink} palavras do vocabulário JLPT não estão indexadas no dicionário offline.`,
  );

  // Check PT-BR curated coverage for N5 & N4 core
  const n5PtRate = vocabN5.filter((v) => v.meaningLang === 'pt').length / Math.max(1, vocabN5.length);
  const n4PtRate = vocabN4.filter((v) => v.meaningLang === 'pt').length / Math.max(1, vocabN4.length);
  check(
    n5PtRate >= 0.95,
    `Cobertura PT-BR curada do N5 abaixo do esperado: ${(n5PtRate * 100).toFixed(1)}% (< 95%)`,
  );
  check(
    n4PtRate >= 0.95,
    `Cobertura PT-BR curada do N4 abaixo do esperado: ${(n4PtRate * 100).toFixed(1)}% (< 95%)`,
  );

  // Check SPEC §2 canonical homophones exist and are cleanly disambiguated
  for (const [reading, exprs] of REQUIRED_SPEC_HOMOPHONES) {
    const matches = allVocab.filter((v) => v.reading === reading && exprs.includes(v.expression));
    check(
      matches.length === exprs.length,
      `Homófonos obrigatórios ausentes para "${reading}": encontrados ${matches.map((m) => m.expression).join(', ')}`,
    );
    const uniqueMeanings = new Set(matches.map((m) => normalizeText(m.meaning)));
    check(
      uniqueMeanings.size === matches.length,
      `Colisão de significado entre homófonos de "${reading}": ${matches.map((m) => `${m.expression}=${m.meaning}`).join(' | ')}`,
    );
    check(
      matches.every((m) => m.hasHomophone),
      `Flag hasHomophone ausente para grupo "${reading}".`,
    );
  }

  // 4. Kanji & KanjiVG SVG verification
  let kanjiInvalidSvg = 0;
  let kanjiCorrupted = 0;
  let kanjiNoReadings = 0;
  const seenKanji = new Set<string>();
  for (const k of allKanji) {
    if (seenKanji.has(k.literal)) errors.push(`Kanji duplicado: ${k.literal}`);
    seenKanji.add(k.literal);

    if (
      !k.svg ||
      !k.svg.startsWith('<svg') ||
      !k.svg.includes('viewBox="0 0 109 109"') ||
      k.svgPaths.length === 0 ||
      k.svgPaths.some((d) => !/[MmLlCcQqSsTtZz0-9]/.test(d))
    ) {
      kanjiInvalidSvg++;
    }
    if (!k.meaning || isCorruptedText(k.meaning) || /[0-9]/.test(k.meaning)) {
      kanjiCorrupted++;
    }
    if (k.onReadings.length === 0 && k.kunReadings.length === 0) {
      kanjiNoReadings++;
    }
  }
  check(kanjiInvalidSvg === 0, `${kanjiInvalidSvg} kanjis sem SVG real válido do KanjiVG.`);
  check(kanjiCorrupted === 0, `${kanjiCorrupted} kanjis com tradução vazia, numérica ou corrompida.`);
  check(kanjiNoReadings === 0, `${kanjiNoReadings} kanjis sem leituras on/kun.`);

  // 5. Sentences verification
  let sentCorrupted = 0;
  let sentUnlinked = 0;
  const seenSentIds = new Set<string>();
  for (const s of allSentences) {
    if (seenSentIds.has(s.tatoebaId)) errors.push(`Frase Tatoeba duplicada: ${s.tatoebaId}`);
    seenSentIds.add(s.tatoebaId);
    if (!s.jp || !s.translation || isCorruptedText(s.jp) || isCorruptedText(s.translation)) {
      sentCorrupted++;
    }
    if (s.vocabIds.length === 0) {
      sentUnlinked++;
    }
  }
  check(sentCorrupted === 0, `${sentCorrupted} frases Tatoeba corrompidas ou vazias.`);
  check(sentUnlinked === 0, `${sentUnlinked} frases Tatoeba sem vínculo de vocabId.`);

  // 6. Verbs & Adjectives critical SPEC §2 checks
  for (const form of REQUIRED_SPEC_VERBS) {
    const found = verbs.find((v) => v.dictionaryForm === form || v.reading === form);
    check(Boolean(found), `Verbo/adjetivo obrigatório da Seção 2 ausente em verbs.json: ${form}`);
  }
  const iku = verbs.find((v) => v.dictionaryForm === '行く');
  check(iku?.specialRule === 'iku', 'Exceção specialRule="iku" ausente em 行く.');
  const ii = verbs.find((v) => v.dictionaryForm === 'いい');
  check(ii?.specialRule === 'ii', 'Exceção specialRule="ii" ausente em いい.');
  const aru = verbs.find((v) => v.reading === 'ある');
  check(aru?.specialRule === 'aru', 'Exceção specialRule="aru" ausente em ある.');

  for (const godanRu of ['帰る', '走る', '入る', '知る', '切る', '喋る']) {
    const entry = verbs.find((v) => v.dictionaryForm === godanRu);
    check(
      entry?.conjugationClass === 'godan' && entry?.isGodanRuException === true,
      `Verbo Godan terminado em る mal classificado: ${godanRu}`,
    );
  }

  // 7. Coverage across all 36 regions (no empty region!)
  for (const reg of regionsPayload.regions) {
    const vCnt = allVocab.filter((v) => v.regionId === reg.id).length;
    const kCnt = allKanji.filter((k) => k.regionId === reg.id).length;
    const sCnt = allSentences.filter((s) => s.regionId === reg.id).length;
    check(vCnt >= 20, `Região ${reg.id} (${reg.name}) tem pouco vocabulário: ${vCnt}`);
    check(kCnt >= 4, `Região ${reg.id} (${reg.name}) tem poucos kanjis: ${kCnt}`);
    check(sCnt >= 10, `Região ${reg.id} (${reg.name}) tem poucas frases Tatoeba: ${sCnt}`);
  }

  // Print summary table
  const rows = [
    ['Vocabulário JLPT N5–N3', allVocab.length, `>= ${MINIMUMS.vocabTotal}`, `N5:${vocabN5.length} | N4:${vocabN4.length} | N3:${vocabN3.length} | PT:${allVocab.filter((v) => v.meaningLang === 'pt').length} (${(n5PtRate * 100).toFixed(0)}% N5 / ${(n4PtRate * 100).toFixed(0)}% N4) | EN:${allVocab.filter((v) => v.meaningLang === 'en').length}`],
    ['Dicionário Offline (JMdict)', dictEntryIds.size, `>= ${MINIMUMS.dictTotal}`, `${dictIndex.chunkCount} chunks lazy | ${Object.keys(dictIndex.lookup).length} chaves indexadas`],
    ['Kanjis com KanjiVG SVG real', allKanji.length, `>= ${MINIMUMS.kanjiTotal}`, `N5:${kanjiN5.length} | N4:${kanjiN4.length} | N3:${kanjiN3.length} | PT:${allKanji.filter((k) => k.meaningLang === 'pt').length}`],
    ['Frases Tatoeba vinculadas', allSentences.length, `>= ${MINIMUMS.sentencesTotal}`, `N5:${sentencesN5.length} | N4:${sentencesN4.length} | N3:${sentencesN3.length} | PT:${allSentences.filter((s) => s.translationLang === 'pt').length} | EN:${allSentences.filter((s) => s.translationLang === 'en').length}`],
    ['Verbos + Adjetivos (Conjug.)', verbs.length, `>= ${MINIMUMS.verbsAdjTotal}`, `Godan:${manifest.counts.verbsAndAdjectives.godan} (る:${manifest.counts.verbsAndAdjectives.godanRuExceptions}) | Ichidan:${manifest.counts.verbsAndAdjectives.ichidan} | Suru:${manifest.counts.verbsAndAdjectives.suru} | Kuru:${manifest.counts.verbsAndAdjectives.kuru} | Adj-i:${manifest.counts.verbsAndAdjectives.iAdj} | Adj-na:${manifest.counts.verbsAndAdjectives.naAdj}`],
    ['Campanha Mundial', `${regionsPayload.acts.length} Atos · ${regionsPayload.regions.length} Regiões`, '3 Atos · 36 Regiões', '12 clássicas do Ato I preservadas + Torre Infinita'],
  ];

  console.log('| Base de Conteúdo | Real Gerado | Meta SPEC §1 | Detalhamento |');
  console.log('| --- | --- | --- | --- |');
  for (const [name, actual, target, detail] of rows) {
    console.log(`| ${name} | ${actual} | ${target} | ${detail} |`);
  }
  console.log('');

  if (errors.length > 0) {
    console.error(`❌ VERIFICAÇÃO FALHOU (${errors.length} erro(s)):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log('✅ TODAS AS METAS QUANTITATIVAS (SEÇÃO 1) E TRAVAS DE SANEAMENTO (SEÇÃO 2) FORAM APROVADAS COM 0 ERROS.');
}

main();
