import type { PlayerProfileRecord, SrsItemRecord } from '@/types/save';
import { srsMasteryEngine } from '@/core/srsMastery';

export interface AchievementDefinition {
  id: string;
  title: string;
  jpBadge: string;
  description: string;
  target: number;
  evaluateProgress: (ctx: {
    profile: PlayerProfileRecord;
    srsItems: SrsItemRecord[];
    totalCorrect: number;
    dojoSessionsCompleted: number;
  }) => number;
}

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'ach-first-briefing',
    title: 'Primeiro Enlace',
    jpBadge: '初信号',
    description: 'Assimilar ao menos 10 itens no Briefing da Yui ou Nivelamento.',
    target: 10,
    evaluateProgress: ({ srsItems }) => srsItems.filter((s) => s.seen).length,
  },
  {
    id: 'ach-first-seal',
    title: 'Selo do Santuário',
    jpBadge: '初封印',
    description: 'Restaurar o 1º Selo derrotando o Chefe de O Santuário Esquecido.',
    target: 1,
    evaluateProgress: ({ profile }) => profile.sealsEarned.length,
  },
  {
    id: 'ach-50-correct',
    title: 'Sinal Firme',
    jpBadge: '五十正答',
    description: 'Alcançar 50 respostas corretas em batalha ou no Dojo.',
    target: 50,
    evaluateProgress: ({ totalCorrect }) => totalCorrect,
  },
  {
    id: 'ach-250-correct',
    title: 'Frequência Pura',
    jpBadge: '二百五十',
    description: 'Alcançar 250 respostas corretas na Rede das Palavras.',
    target: 250,
    evaluateProgress: ({ totalCorrect }) => totalCorrect,
  },
  {
    id: 'ach-master-25',
    title: 'Guardião de Memórias',
    jpBadge: '記憶守',
    description: 'Dominar 25 itens no SRS automático (Caixa >= 6).',
    target: 25,
    evaluateProgress: ({ srsItems }) => srsItems.filter((s) => srsMasteryEngine.isMastered(s)).length,
  },
  {
    id: 'ach-master-100',
    title: 'Arquivista N5',
    jpBadge: '百語達人',
    description: 'Dominar 100 itens no SRS automático (Caixa >= 6).',
    target: 100,
    evaluateProgress: ({ srsItems }) => srsItems.filter((s) => srsMasteryEngine.isMastered(s)).length,
  },
  {
    id: 'ach-kanji-20',
    title: 'Olhar de Ideogramas',
    jpBadge: '漢字眼',
    description: 'Estudar 20 kanjis distintos no sistema SRS.',
    target: 20,
    evaluateProgress: ({ srsItems }) => srsItems.filter((s) => s.seen && s.kind === 'kanji').length,
  },
  {
    id: 'ach-grammar-15',
    title: 'Tecelão de Partículas',
    jpBadge: '助詞匠',
    description: 'Praticar 15 estruturas gramaticais distintas.',
    target: 15,
    evaluateProgress: ({ srsItems }) => srsItems.filter((s) => s.seen && s.kind === 'grammar').length,
  },
  {
    id: 'ach-act1-complete',
    title: 'Herói da Rede Esquecida',
    jpBadge: '第一幕完',
    description: 'Conquistar todos os 12 Selos do Ato I (JLPT N5).',
    target: 12,
    evaluateProgress: ({ profile }) =>
      profile.sealsEarned.filter((id) => parseInt(id.replace('reg-', ''), 10) <= 12).length,
  },
  {
    id: 'ach-relic-trio',
    title: 'Tríade de Relíquias',
    jpBadge: '三遺物',
    description: 'Conquistar 3 Relíquias passivas de Chefes de Selo.',
    target: 3,
    evaluateProgress: ({ profile }) => profile.ownedRelicIds.length,
  },
  {
    id: 'ach-card-upgrade',
    title: 'Forjador de Cartas',
    jpBadge: '強化師',
    description: 'Realizar 3 upgrades de cartas no Baralho.',
    target: 3,
    evaluateProgress: ({ profile }) =>
      Object.values(profile.cardUpgrades).reduce((acc, v) => acc + v, 0),
  },
  {
    id: 'ach-daily-ritual',
    title: 'Ritual Cumprido',
    jpBadge: '日課達成',
    description: 'Completar a meta diária de desafios em um dia.',
    target: 1,
    evaluateProgress: ({ profile }) => (profile.dailyDoneCount >= profile.dailyGoal ? 1 : 0),
  },
  {
    id: 'ach-placement',
    title: 'Calibração Rápida',
    jpBadge: '実力判定',
    description: 'Usar o Nivelamento Rápido no Dojo.',
    target: 1,
    evaluateProgress: ({ profile }) => (profile.placementCompleted ? 1 : 0),
  },
  {
    id: 'ach-dojo-3',
    title: 'Discípulo do Dojo',
    jpBadge: '道場修練',
    description: 'Concluir 3 sessões de treino livre ou revisão SRS no Dojo.',
    target: 3,
    evaluateProgress: ({ dojoSessionsCompleted }) => dojoSessionsCompleted,
  },
  {
    id: 'ach-tower-5',
    title: 'Escalador da Torre',
    jpBadge: '無限登頂',
    description: 'Alcançar o Andar 5 na Torre Infinita.',
    target: 5,
    evaluateProgress: ({ profile }) => profile.towerBestFloor,
  },
  {
    id: 'ach-all-36',
    title: 'Mestre do Kotodama',
    jpBadge: '言霊極',
    description: 'Restaurar todos os 36 Selos da campanha (N5 → N3).',
    target: 36,
    evaluateProgress: ({ profile }) => profile.sealsEarned.length,
  },
];
