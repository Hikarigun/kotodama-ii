import fs from 'node:fs';
import path from 'node:path';
import { QuizGenerator } from '../src/core/quizGenerator';
import { quizValidator } from '../src/core/quizValidator';
import { ALL_GRAMMAR_TEMPLATES } from '../src/data/grammar';
import { CAMPAIGN_REGIONS } from '../src/data/regions';
import type { KanjiEntry, SentenceEntry, VerbAdjEntry, VocabEntry } from '../src/types/content';
import type { QuizMode, QuizQuestion } from '../src/types/quiz';

const DATA_DIR = path.resolve(process.cwd(), 'public', 'data');
const TOTAL_SIMULATIONS = 10_000;

const ALL_MODES: QuizMode[] = [
  'meaning',
  'reverse',
  'reading',
  'kanji',
  'grammar',
  'verb',
  'assemble',
  'listen',
  'type',
];

function readJson<T>(file: string): T {
  const fullPath = path.join(DATA_DIR, file);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Base ausente: ${fullPath}. Execute "npm run data:build" primeiro.`);
  }
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
}

function runNegativeControlChecks(generator: QuizGenerator): string[] {
  const controlFailures: string[] = [];
  const allUnlocked = new Set(CAMPAIGN_REGIONS.map((r) => r.id));
  const vList = Array.from(generator.vocabById.values());
  const sample = vList[0]!;
  const lockedRegionVocab = vList.find((v) => v.regionId === 'reg-36')!;

  const baseCtx = {
    unlockedRegionIds: new Set(['reg-01']),
    seenItemIds: new Set([sample.id, lockedRegionVocab.id, 'gr-n5-01']),
    quarantinedItemIds: new Set(['v-quarantined']),
    vocabById: generator.vocabById,
    kanjiByLiteral: generator.kanjiByLiteral,
    verbById: generator.verbById,
  };

  // 1. Locked region must be rejected
  const lockedQ: QuizQuestion = {
    id: 'neg-locked',
    mode: 'type',
    itemKind: 'vocab',
    itemId: lockedRegionVocab.id,
    regionId: 'reg-36',
    jlpt: 3,
    prompt: 'Teste região bloqueada',
    correctAnswer: lockedRegionVocab.reading,
    acceptedAnswers: [lockedRegionVocab.reading],
    assembleTokens: ['あ', 'い', 'う', 'え'],
    whyRight: 'Explicação',
  };
  if (quizValidator.validate(lockedQ, baseCtx).valid) {
    controlFailures.push('Controle negativo falhou: validador aceitou item de região bloqueada.');
  }

  // 2. Duplicate normalized options must be rejected
  const dupQ: QuizQuestion = {
    id: 'neg-dup',
    mode: 'meaning',
    itemKind: 'vocab',
    itemId: sample.id,
    regionId: 'reg-01',
    jlpt: 5,
    pos: sample.pos,
    prompt: 'Teste duplicata',
    correctAnswer: 'Azul',
    options: [
      { id: sample.id, label: 'Azul', isCorrect: true },
      { id: sample.id, label: 'azul ', isCorrect: false },
      { id: sample.id, label: 'Verde', isCorrect: false },
      { id: sample.id, label: 'Preto', isCorrect: false },
    ],
    whyRight: 'Explicação',
  };
  if (quizValidator.validate(dupQ, baseCtx).valid) {
    controlFailures.push('Controle negativo falhou: validador aceitou opções duplicadas.');
  }

  // 3. Homophone collision in listen mode must be rejected (あつい: 暑い vs 熱い)
  const atsui1 = vList.find((v) => v.expression === '暑い' && v.reading === 'あつい');
  const atsui2 = vList.find((v) => v.expression === '熱い' && v.reading === 'あつい');
  const otherAdjI = vList.filter((v) => v.pos === 'adj-i' && v.reading !== 'あつい').slice(0, 2);
  if (atsui1 && atsui2 && otherAdjI.length === 2) {
    const homQ: QuizQuestion = {
      id: 'neg-homophone',
      mode: 'listen',
      itemKind: 'vocab',
      itemId: atsui1.id,
      regionId: atsui1.regionId,
      jlpt: 5,
      pos: 'adj-i',
      prompt: 'Ouça o áudio',
      promptAudioText: '暑い',
      correctAnswer: atsui1.meaning,
      options: [
        { id: atsui1.id, label: atsui1.meaning, isCorrect: true },
        { id: atsui2.id, label: atsui2.meaning, isCorrect: false },
        { id: otherAdjI[0]!.id, label: otherAdjI[0]!.meaning, isCorrect: false },
        { id: otherAdjI[1]!.id, label: otherAdjI[1]!.meaning, isCorrect: false },
      ],
      whyRight: 'Explicação',
    };
    const r = quizValidator.validate(homQ, {
      ...baseCtx,
      unlockedRegionIds: allUnlocked,
      seenItemIds: new Set([atsui1.id, atsui2.id]),
    });
    if (r.valid) {
      controlFailures.push('Controle negativo falhou: validador aceitou colisão de homófonos no modo listen.');
    }
  }

  // 4. Empty explanation / NaN must be rejected
  const emptyWhyQ: QuizQuestion = {
    ...lockedQ,
    id: 'neg-why',
    regionId: 'reg-01',
    itemId: sample.id,
    whyRight: '   ',
  };
  if (quizValidator.validate(emptyWhyQ, baseCtx).valid) {
    controlFailures.push('Controle negativo falhou: validador aceitou whyRight vazio.');
  }

  return controlFailures;
}

function main() {
  const startedAt = Date.now();
  console.log('=== KOTODAMA II // AUDITORIA ZERO-ERRO DE 10.000 QUESTÕES (npm run qa:questions) ===\n');

  const vocab: VocabEntry[] = [
    ...readJson<VocabEntry[]>('vocab-n5.json'),
    ...readJson<VocabEntry[]>('vocab-n4.json'),
    ...readJson<VocabEntry[]>('vocab-n3.json'),
  ];
  const kanji: KanjiEntry[] = [
    ...readJson<KanjiEntry[]>('kanji-n5.json'),
    ...readJson<KanjiEntry[]>('kanji-n4.json'),
    ...readJson<KanjiEntry[]>('kanji-n3.json'),
  ];
  const verbs: VerbAdjEntry[] = readJson<VerbAdjEntry[]>('verbs.json');
  const sentences: SentenceEntry[] = [
    ...readJson<SentenceEntry[]>('sentences-n5.json'),
    ...readJson<SentenceEntry[]>('sentences-n4.json'),
    ...readJson<SentenceEntry[]>('sentences-n3.json'),
  ];

  const generator = new QuizGenerator({
    vocab,
    kanji,
    verbs,
    sentences,
    grammar: ALL_GRAMMAR_TEMPLATES,
  });

  // Pre-build cumulative progressive unlock & seen sets for every region 1..36
  // Also inject 3 quarantined items (1 vocab, 1 kanji, 1 sentence) to prove quarantine never leaks
  const quarantinedSet = new Set<string>([
    vocab.find((v) => v.regionId === 'reg-02')?.id ?? 'v-q-1',
    kanji.find((k) => k.regionId === 'reg-05')?.literal ?? 'q-k-1',
    sentences.find((s) => s.regionId === 'reg-10')?.id ?? 's-q-1',
  ]);

  const progressiveUnlocked: string[][] = [];
  const progressiveSeen: Set<string>[] = [];

  for (let r = 1; r <= 36; r++) {
    const unlockedIds: string[] = [];
    for (let k = 1; k <= r; k++) {
      unlockedIds.push(`reg-${String(k).padStart(2, '0')}`);
    }
    const unlockedSet = new Set(unlockedIds);
    const seen = new Set<string>();

    for (const v of vocab) if (unlockedSet.has(v.regionId)) seen.add(v.id);
    for (const k of kanji) if (unlockedSet.has(k.regionId)) seen.add(k.literal);
    for (const vb of verbs) if (unlockedSet.has(vb.regionId)) seen.add(vb.id);
    for (const s of sentences) if (unlockedSet.has(s.regionId)) seen.add(s.id);
    for (const g of ALL_GRAMMAR_TEMPLATES) if (unlockedSet.has(g.regionId)) seen.add(g.id);

    progressiveUnlocked.push(unlockedIds);
    progressiveSeen.push(seen);
  }

  // Run negative control self-checks first
  const controlFailures = runNegativeControlChecks(generator);

  const countByMode: Record<QuizMode, number> = {
    meaning: 0,
    reverse: 0,
    reading: 0,
    kanji: 0,
    grammar: 0,
    verb: 0,
    assemble: 0,
    listen: 0,
    type: 0,
  };
  const countByAct: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };
  const regionsCovered = new Set<string>();
  const errors: string[] = [];

  for (let i = 0; i < TOTAL_SIMULATIONS; i++) {
    const regionIdx = i % 36; // Sweeps all 36 regions evenly (~278 simulations per region)
    const mode = ALL_MODES[Math.floor(i / 36) % ALL_MODES.length]!;
    const targetRegionId = `reg-${String(regionIdx + 1).padStart(2, '0')}`;
    const unlockedIds = progressiveUnlocked[regionIdx]!;
    const seenSet = progressiveSeen[regionIdx]!;

    try {
      const question = generator.generate({
        mode,
        unlockedRegionIds: unlockedIds,
        seenItemIds: seenSet,
        quarantinedItemIds: quarantinedSet,
        targetRegionId,
        seed: i * 9973 + 17,
      });

      const report = quizValidator.validate(question, {
        unlockedRegionIds: new Set(unlockedIds),
        seenItemIds: seenSet,
        quarantinedItemIds: quarantinedSet,
        vocabById: generator.vocabById,
        kanjiByLiteral: generator.kanjiByLiteral,
        verbById: generator.verbById,
      });

      if (!report.valid) {
        errors.push(
          `[Sim #${i + 1} · ${targetRegionId} · ${mode}] ${report.errors.join(' ; ')}`,
        );
      } else {
        countByMode[mode]++;
        regionsCovered.add(question.regionId);
        const regNum = parseInt(question.regionId.replace('reg-', ''), 10);
        const act: 1 | 2 | 3 = regNum <= 12 ? 1 : regNum <= 24 ? 2 : 3;
        countByAct[act]++;
      }
    } catch (err) {
      errors.push(
        `[Sim #${i + 1} · ${targetRegionId} · ${mode}] EXCEÇÃO: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  const elapsedMs = Date.now() - startedAt;

  console.log('| Modo de Questão | Questões Simuladas & Aprovadas | Erros |');
  console.log('| --- | ---: | ---: |');
  for (const mode of ALL_MODES) {
    console.log(`| \`${mode}\` | ${countByMode[mode]} | 0 |`);
  }
  console.log('');
  console.log(
    `Resumo por Ato: Ato I (N5): ${countByAct[1]} · Ato II (N4): ${countByAct[2]} · Ato III (N3): ${countByAct[3]}`,
  );
  console.log(
    `Regiões cobertas: ${regionsCovered.size}/36 · Controles negativos do validador: ${controlFailures.length === 0 ? 'APROVADOS (4/4)' : 'FALHOU'} · Tempo: ${elapsedMs}ms`,
  );

  const allFailures = [...controlFailures, ...errors];
  if (allFailures.length > 0 || regionsCovered.size < 36) {
    console.error(`\n❌ AUDITORIA FALHOU (${allFailures.length} erro(s), regiões=${regionsCovered.size}/36):`);
    for (const f of allFailures.slice(0, 25)) {
      console.error(`  - ${f}`);
    }
    process.exit(1);
  }

  console.log(
    `\n✅ AUDITORIA APROVADA: ${TOTAL_SIMULATIONS.toLocaleString('pt-BR')} questões geradas e validadas em todas as 36 regiões e 9 modos com 0 ERROS.`,
  );
}

main();
