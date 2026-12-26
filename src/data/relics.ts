import type { RelicDefinition } from '@/types/game';

/**
 * 24 unique passive Relics (Selos da Rede) — 8 per Act (SPEC §1 & §5.3).
 * Players choose 1 of 3 upon defeating a Seal Boss and may equip up to 3 active relics.
 */
export const ALL_RELICS: RelicDefinition[] = [
  // ===================== ATO I — SELOS DA REDE ESQUECIDA (8) =====================
  {
    id: 'rel-fosforo-inicial',
    name: 'Selo de Fósforo',
    jpName: '燐光の印',
    description: 'Inicia cada combate com +10 de Escudo persistente.',
    effectKey: 'start_shield',
    value: 10,
    actUnlock: 1,
  },
  {
    id: 'rel-estabilizador-combo',
    name: 'Estabilizador de Combo',
    jpName: '連鎖保護器',
    description: 'Absorve o 1º erro de cada batalha sem quebrar sua sequência de Combo.',
    effectKey: 'combo_guard',
    value: 1,
    actUnlock: 1,
  },
  {
    id: 'rel-lente-kanji',
    name: 'Lente de Ideogramas',
    jpName: '漢字眼鏡',
    description: 'Cartas de Kanji e Leitura ganham +25% de poder.',
    effectKey: 'kanji_boost',
    value: 0.25,
    actUnlock: 1,
  },
  {
    id: 'rel-receptor-yui',
    name: 'Receptor da Yui',
    jpName: 'ユイ受信機',
    description: 'Cartas de Escuta (áudio) ganham +25% de poder.',
    effectKey: 'listen_boost',
    value: 0.25,
    actUnlock: 1,
  },
  {
    id: 'rel-bobina-ressonancia',
    name: 'Bobina de Ressonância',
    jpName: '共鳴コイル',
    description: 'A primeira Ressonância de cada turno concede +1 de Energia.',
    effectKey: 'resonance_energy',
    value: 1,
    actUnlock: 1,
  },
  {
    id: 'rel-pulso-forja',
    name: 'Brasa da Forja',
    jpName: '鍛冶の火種',
    description: 'Cartas de Conjugação Verbal ganham +25% de poder.',
    effectKey: 'verb_boost',
    value: 0.25,
    actUnlock: 1,
  },
  {
    id: 'rel-caderno-estacao',
    name: 'Bilhete da Estação Zero',
    jpName: '零番切符',
    description: 'Compra +1 carta adicional no 1º turno de cada combate.',
    effectKey: 'draw_first_turn',
    value: 1,
    actUnlock: 1,
  },
  {
    id: 'rel-coroa-santuario',
    name: 'Amuleto do Santuário',
    jpName: '忘れ社のお守り',
    description: 'Cada Combo Crítico restaura +6 HP automaticamente.',
    effectKey: 'heal_on_combo',
    value: 6,
    actUnlock: 1,
  },

  // ===================== ATO II — SELOS SUBMERSOS (8) =====================
  {
    id: 'rel-casco-submerso',
    name: 'Casco Submerso',
    jpName: '水没装甲',
    description: 'Ganha +5 de Escudo persistente no início de cada novo turno.',
    effectKey: 'turn_shield',
    value: 5,
    actUnlock: 2,
  },
  {
    id: 'rel-prisma-sintatico',
    name: 'Prisma Sintático',
    jpName: '文法分光器',
    description: 'Cartas de Gramática e Partículas ganham +25% de poder.',
    effectKey: 'grammar_boost',
    value: 0.25,
    actUnlock: 2,
  },
  {
    id: 'rel-diapasao-critico',
    name: 'Diapasão Crítico',
    jpName: '会心音叉',
    description: 'Aumenta o multiplicador de Combo Crítico em +20%.',
    effectKey: 'crit_boost',
    value: 0.2,
    actUnlock: 2,
  },
  {
    id: 'rel-espelho-eco',
    name: 'Espelho do Eco Pessoal',
    jpName: '個人残響鏡',
    description: 'Cartas de Eco Pessoal ganham +30% de poder.',
    effectKey: 'echo_boost',
    value: 0.3,
    actUnlock: 2,
  },
  {
    id: 'rel-barreira-mare',
    name: 'Âncora da Maré',
    jpName: '潮汐の錨',
    description: 'Inicia cada combate com +14 de Escudo persistente.',
    effectKey: 'start_shield',
    value: 14,
    actUnlock: 2,
  },
  {
    id: 'rel-sino-protocolo',
    name: 'Sino do Protocolo',
    jpName: '礼節の鈴',
    description: 'Cartas de Gramática ganham +30% de poder nos Setores Submersos.',
    effectKey: 'grammar_boost',
    value: 0.3,
    actUnlock: 2,
  },
  {
    id: 'rel-turbina-verbal',
    name: 'Turbina de Flexões',
    jpName: '活用タービン',
    description: 'Cartas de Verbos/Adjetivos ganham +30% de poder.',
    effectKey: 'verb_boost',
    value: 0.3,
    actUnlock: 2,
  },
  {
    id: 'rel-farol-abissal',
    name: 'Lente do Farol Abissal',
    jpName: '深淵灯台のレンズ',
    description: 'Cartas de Kanji e Leitura ganham +30% de poder.',
    effectKey: 'kanji_boost',
    value: 0.3,
    actUnlock: 2,
  },

  // ===================== ATO III — SELOS DO NÚCLEO (8) =====================
  {
    id: 'rel-nucleo-harmonia',
    name: 'Núcleo de Harmonia',
    jpName: '調和の核',
    description: 'Primeira Ressonância do turno gera +1 Energia extra.',
    effectKey: 'resonance_energy',
    value: 1,
    actUnlock: 3,
  },
  {
    id: 'rel-coroa-critica',
    name: 'Coroa da Precisão',
    jpName: '精密の冠',
    description: 'Amplifica o bônus de Combo Crítico em +30%.',
    effectKey: 'crit_boost',
    value: 0.3,
    actUnlock: 3,
  },
  {
    id: 'rel-escudo-cristal',
    name: 'Égide de Cristal',
    jpName: '水晶の盾',
    description: 'Ganha +7 de Escudo persistente no início de cada turno.',
    effectKey: 'turn_shield',
    value: 7,
    actUnlock: 3,
  },
  {
    id: 'rel-fonte-kotodama',
    name: 'Fonte do Kotodama',
    jpName: '言霊の泉',
    description: 'Cada Combo Crítico restaura +10 HP automaticamente.',
    effectKey: 'heal_on_combo',
    value: 10,
    actUnlock: 3,
  },
  {
    id: 'rel-antena-antiga',
    name: 'Antena das Vozes Antigas',
    jpName: '古声アンテナ',
    description: 'Cartas de Escuta ganham +35% de poder.',
    effectKey: 'listen_boost',
    value: 0.35,
    actUnlock: 3,
  },
  {
    id: 'rel-arquivo-vivo',
    name: 'Selo do Arquivo Vivo',
    jpName: '生きた書庫印',
    description: 'Cartas de Eco Pessoal ganham +40% de poder.',
    effectKey: 'echo_boost',
    value: 0.4,
    actUnlock: 3,
  },
  {
    id: 'rel-fluxo-central',
    name: 'Barramento Central',
    jpName: '中核バス',
    description: 'Compra +2 cartas adicionais no 1º turno de cada combate.',
    effectKey: 'draw_first_turn',
    value: 2,
    actUnlock: 3,
  },
  {
    id: 'rel-selo-supremo',
    name: 'Selo Supremo do Viajante',
    jpName: '旅人の究極印',
    description: 'Inicia cada combate com +18 de Escudo persistente.',
    effectKey: 'start_shield',
    value: 18,
    actUnlock: 3,
  },
];

export const RELIC_BY_ID: Record<string, RelicDefinition> = Object.fromEntries(
  ALL_RELICS.map((r) => [r.id, r]),
);

export function pickBossRelicChoices(ownedIds: string[], act: 1 | 2 | 3): RelicDefinition[] {
  const owned = new Set(ownedIds);
  const eligible = ALL_RELICS.filter((r) => !owned.has(r.id) && r.actUnlock <= act);
  const fallback = ALL_RELICS.filter((r) => !owned.has(r.id));
  const pool = eligible.length >= 3 ? eligible : fallback;
  return pool.slice(0, 3);
}
