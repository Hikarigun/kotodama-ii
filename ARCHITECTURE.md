# ARCHITECTURE — KOTODAMA II // 言霊 (OS 1994 EDITION)

> Arquitetura técnica do deckbuilder RPG offline-first para estudo de japonês (JLPT N5 → N3), com blindagem zero-erro de questões, suporte nativo ao controle PS5 DualSense (sem uso de gatilhos L2/R2) e sistema de temas semânticos via `data-theme`.

---

## 1. Visão Geral e Pilares Invioláveis

1. **Offline-First Real (PWA + IndexedDB):**
   - Interface pré-cacheada via `vite-plugin-pwa` (Workbox).
   - Bases reais em `public/data/` carregadas sob demanda (lazy chunks) e cacheadas localmente pelo Service Worker.
   - Todo o estado de campanha, SRS, baralhos, relíquias, itens minerados, quarentena e preferências reside no **IndexedDB** via **Dexie.js**, com backup portável `.json` versionado e validado por **Zod**.
2. **Blindagem Zero-Erro (`i+1` estrito + saneamento ETL):**
   - Nenhuma palavra, kanji, conjugação ou estrutura gramatical de região bloqueada ou não apresentada em Briefing entra em batalha ou Dojo.
   - Todo distrator em múltipla escolha passa por `quizValidator.ts` (mesma classe gramatical, bloqueio de interseção semântica/sinônimos, bloqueio de colisão de homófonos/homógrafos, desambiguação contextual).
   - Glossário PT-BR curado e revisado para o núcleo N5–N4 e N3 prioritário; fallback explícito e limpo para inglês do JMdict (`meaningLang: 'en'`) com badge `EN` onde não houver tradução PT-BR confiável.
3. **Controle PS5 DualSense Nativo (Zero Uso de Gatilhos L2/R2):**
   - Entrada unificada (`keyboard | gamepad`) com troca automática dos prompts visuais.
   - Mapeamento ergonômico sem `L2`/`R2`: D-Pad/Analógico Esquerdo, `△ □ ○ ✕`, `L1`/`R1`, `Options`, `Create/Share` e Analógico Direito para rolagem.
4. **Identidade OS 1994 CRT + Estúdio de Temas Semânticos (`data-theme`):**
   - Todos os componentes consomem variáveis CSS semânticas (`--bg-*`, `--text-*`, `--border-*`, `--accent-*`, `--focus-*`, `--ruby-line-height`).
   - Tema padrão: `os1994-green` (CRT Verde-Fósforo `#060e0a` / `#b2ff82`), preparado desde a Fase 0 para `os1994-amber`, `win95`, `frutiger-light`, `frutiger-aurora`, `modern-dark` e `modern-light` na Fase 6.

---

## 2. Estrutura de Diretórios

```text
Kotodama II/
├── ARCHITECTURE.md               # Este documento
├── SPEC.md                       # Especificação mestre do projeto
├── package.json                  # Scripts (dev, build, test, data:build, data:verify, qa:questions)
├── vite.config.ts                # Vite + React + vite-plugin-pwa (Workbox)
├── vitest.config.ts              # Configuração Vitest
├── tsconfig.json                 # TypeScript strict
├── tailwind.config.ts            # Tailwind mapeado para CSS Custom Properties semânticas
├── index.html                    # Entrypoint HTML com data-theme="os1994-green"
├── .data-cache/                  # Cache local de downloads brutos do ETL (gitignored)
├── public/
│   ├── icons/                    # Ícones vetoriais PWA
│   └── data/                     # Bases reais compiladas e verificadas por npm run data:verify
│       ├── manifest.json         # Metadados, versões, contagens reais e checksums
│       ├── regions.json          # 3 Atos · 36 Regiões/Selos + Torre Infinita
│       ├── vocab-n5.json         # Vocabulário JLPT N5 saneado (~800)
│       ├── vocab-n4.json         # Vocabulário JLPT N4 saneado (~700)
│       ├── vocab-n3.json         # Vocabulário JLPT N3 saneado (~1.500+)
│       ├── kanji-n5.json         # Kanjis N5 (KANJIDIC2 + KRADFILE + KanjiVG SVG real)
│       ├── kanji-n4.json         # Kanjis N4 (KANJIDIC2 + KRADFILE + KanjiVG SVG real)
│       ├── kanji-n3.json         # Kanjis N3 (KANJIDIC2 + KRADFILE + KanjiVG SVG real)
│       ├── verbs.json            # 120+ verbos e adjetivos com metadados de conjugação
│       ├── sentences-n5.json     # Frases Tatoeba N5 vinculadas por vocabId
│       ├── sentences-n4.json     # Frases Tatoeba N4 vinculadas por vocabId
│       ├── sentences-n3.json     # Frases Tatoeba N3 vinculadas por vocabId
│       └── dict/                 # Dicionário offline (>= 25.000 verbetes em chunks lazy)
│           ├── index.json        # Índice compacto de busca (kanji/kana -> chunks)
│           └── chunk-00.json..19.json
├── scripts/
│   ├── build-datasets.ts         # ETL real (JMdict + KANJIDIC2 + KRADFILE + KanjiVG + Tatoeba + JLPT)
│   ├── verify-datasets.ts        # Trava anti-conteúdo raso e auditoria de saneamento (exit 1 se falhar)
│   └── qa-questions.ts           # [Fase 2] Auditoria automatizada de 10.000 questões
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── styles/
    │   ├── tokens.css            # Variáveis semânticas de tema e regras de <ruby>
    │   └── index.css             # Tailwind + estilos CRT scanlines + foco DualSense
    ├── types/
    │   ├── content.ts            # Vocab, Kanji, VerbAdj, Sentence, DictEntry, Region, Manifest
    │   ├── game.ts               # Cards, Relics, BattleState, Enemy, Act/Node
    │   ├── quiz.ts               # QuizMode, QuizQuestion, ValidationResult
    │   ├── save.ts               # Schemas de persistência, SRS, Quarentena, Backup
    │   ├── input.ts              # InputMode, DualSenseAction, GamepadConfig
    │   └── theme.ts              # ThemeId e contrato de skins
    ├── data/
    │   ├── regions.ts            # Definição canônica dos 3 Atos, 36 Regiões e Torre Infinita
    │   └── glossary/             # Glossário PT-BR curado (N5, N4, N3 prioritário, Kanjis e Homófonos)
    │       ├── ptBrN5.ts
    │       ├── ptBrN4.ts
    │       ├── ptBrN3Priority.ts
    │       ├── ptBrKanji.ts
    │       └── index.ts
    ├── db/
    │   ├── database.ts           # Instância Dexie (KotodamaDB) e inicialização idempotente
    │   ├── backup.ts             # Schemas Zod + exportar/importar JSON versionado
    │   └── repositories.ts       # Operações transacionais de perfil, SRS, decks, quarentena e mineração
    ├── core/
    │   ├── dataLoader.ts         # Loader lazy com cache em memória para public/data/
    │   └── contracts.ts          # Contratos TypeScript dos motores (Fases 2–5)
    ├── store/
    │   └── useAppStore.ts        # Estado global Zustand (aba ativa, tema, inputMode, manifest)
    └── test/
        └── db.test.ts            # Testes unitários Dexie + Backup Zod + Contratos
```

---

## 3. Schema IndexedDB (Dexie.js — `KotodamaDB`)

| Tabela | Chave Primária | Índices Secundários | Responsabilidade |
| --- | --- | --- | --- |
| `profile` | `id` (`'main'`) | — | Dados do Viajante: HP, XP, nível, Fragmentos, Selos, Ato/Região atual, Relíquias equipadas (máx. 3), upgrades de cartas (+0 a +3), meta diária, streak, status de Nivelamento Rápido. |
| `regionProgress` | `regionId` (`reg-01..36`) | `act`, `status` | Estado por região (`locked`, `unlocked`, `cleared`), nós concluídos (`0..8`), lotes de Briefing da Yui concluídos, chefe derrotado e melhor precisão. |
| `decks` | `id` (`slot-1..3`) | — | 3 presets salvos de baralho (8 a 15 cartas cada), nome e foco temático. |
| `srsItems` | `id` (`kind:itemId`) | `kind`, `regionId`, `jlpt`, `box`, `nextReviewAt`, `seen`, `lapses`, `[kind+nextReviewAt]` | Histórico SRS de milhares de itens. Caixas `0..9` (`0%..100%` de maestria automática). O campo `seen` impõe a trava `i+1`. |
| `minedItems` | `id` | `jmdictId`, `createdAt` | Palavras e frases extraídas dos Diálogos ou de *Importar Meu Texto* ("Extrair para minha Rede") que alimentam o SRS e as cartas de Eco Pessoal. |
| `quarantinedItems` | `id` | `itemId`, `kind`, `mode`, `createdAt` | Itens marcados pelo jogador via botão "Reportar/Ocultar item". Excluídos da rotação e exportáveis como log de QA. |
| `achievements` | `id` | `unlockedAt` | Conquistas desbloqueadas e contadores de progresso. |
| `dailyStats` | `date` (`YYYY-MM-DD`) | — | Métricas diárias: revisões, batalhas, precisão, combo máximo, novos itens e XP. |
| `settings` | `id` (`'main'`) | — | Tema (`data-theme`), scanlines, modo de furigana (`all \| unmastered \| off`), TTS (velocidade `0.7 / 0.85 / 1.0`), SFX, layout do DualSense (`face-buttons \| jrpg-menu`), háptica e confirmações. |
| `importedTexts` | `id` | `updatedAt` | Textos em japonês importados pelo usuário para leitura com dicionário offline e mineração. |

### Backup Portável (`.json` validado por Zod)
- Envelope versionado: `{ schemaVersion: 1, app: "kotodama-ii", exportedAt: ISO8601, checksum: sha256/fnv, payload: { ...todas as tabelas } }`.
- A importação valida integralmente via `BackupEnvelopeSchema.safeParse()` antes de executar uma transação atômica `db.transaction('rw', ...)` para evitar corrupção parcial do save.

---

## 4. Contratos dos Motores Core (`src/core/contracts.ts`)

1. **`IBattleEngine` (`battleEngine.ts`, Fase 2):**
   - Combate em turnos com 3 de energia/turno, escudo persistente, intenção inimiga transparente, bônus de combo a cada 3 acertos consecutivos, chefe em 2 fases com transmissão da Yui.
   - Pilhas reais: `drawPile → hand (5 cartas, garantindo >= 1 ofensiva jogável se existir no baralho) → discardPile (+ exhaustPile)`.
   - Suporte a upgrades (+1..+3), Ressonância/Sinergia entre tipos de carta, 24+ Relíquias passivas e modificadores de inimigo/Torre Infinita.
2. **`ISrsMasteryEngine` (`srsMastery.ts`, Fase 2):**
   - Caixas `0..9` (`0%` a `100%`) atualizadas **automaticamente** por acertos/erros reais (sem autoavaliação manual estilo Anki).
   - Identifica *Memórias Instáveis (Leeches)* por `lapses` e taxa de erro, calcula previsão de revisões para 7 dias e responde se um item é dominado para o furigana inteligente (`unmastered`).
3. **`IQuizGenerator` & `IQuizValidator` (`quizGenerator.ts` / `quizValidator.ts`, Fase 2):**
   - Modos: `meaning`, `reverse`, `reading`, `kanji`, `grammar`, `verb`, `assemble`, `listen`, `type`.
   - Invariantes obrigatórios verificados antes de retornar qualquer questão:
     - `i+1` estrito: somente itens de regiões desbloqueadas com `seen === true` (ou do lote atual do Briefing).
     - Exatamente 4 opções únicas após normalização (nos modos de múltipla escolha) e gabarito presente.
     - Mesma classe gramatical (`pos`) entre alvo e 3 distratores.
     - Interseção vazia de `semanticTokens` (anti-sinônimo).
     - Bloqueio de homófonos (`homophoneKey`) e homógrafos nos modos `reading`/`listen`, e presença obrigatória de desambiguador nos modos `meaning`/`reverse`.
     - Explicação (`whyRight` e `whyWrongByOption` em gramática) nunca vazia.
     - Exclusão automática de itens em `quarantinedItems`.
4. **`IConjugator` (`conjugator.ts`, Fase 2):**
   - Motor 100% programático para Godan (`v5*`), Ichidan (`v1`), irregulares (`する`, compostos `〜する`, `来る`), exceções (`行く → 行って/行った`, `いい → よくない/よかった`, `ある → ない`), Godan terminados em `る` (`帰る`, `走る`, `入る`, `知る`, `切る`, `喋る`, etc.) e adjetivos `い`/`な`.
   - Gera 3 distratores distintos e inequivocamente errados da mesma palavra.
5. **`IImeEngine` (`ime.ts`, Fase 2):**
   - Conversor Romaji→Hiragana/Katakana em tempo real para teclado, e gerador de grade de blocos de moras/sílabas para o modo DualSense na carta `type`.
6. **`IGamepadEngine` (`gamepad.ts`, Fase 2):**
   - Polling em `requestAnimationFrame`, deadzone `0.28`, repeat `300ms` inicial / `105ms` contínuo, detecção automática `keyboard | gamepad`, háptica opcional via `vibrationActuator`.
   - **Proibição estrutural:** índices `6` (`L2`) e `7` (`R2`) do mapeamento Standard Gamepad **nunca** são vinculados a ações do jogo.
7. **`IDeinflector` (`deinflect.ts`, Fase 5) & `IDataLoader` (`dataLoader.ts`, Fase 1):**
   - Desinflexão japonesa para busca no dicionário offline em chunks (`public/data/dict/`) com resolução em `< 10ms`.
8. **`ISfxEngine` (`sfx.ts`, Fase 3) & `ITtsEngine` (`tts.ts`, Fase 3):**
   - Web Speech API (`ja-JP`, `0.7x / 0.85x / 1.0x`) e sintetizador Web Audio API retrô (sem arquivos MP3 pesados, desligável).

---

## 5. Input Unificado — Teclado + PS5 DualSense (Zero L2/R2)

| Ação Lógica | Teclado | DualSense (Padrão: Botões Frontais) | DualSense (Alternativo: Menu JRPG) |
| --- | --- | --- | --- |
| Navegar cartas / listas | `← → ↑ ↓` | D-Pad / Analógico Esquerdo | D-Pad / Analógico Esquerdo |
| Jogar carta / Confirmar | `1–5` / `Enter` / `Espaço` | `✕` (Botão 0) | `✕` (Botão 0) |
| Encerrar turno | `E` | `△` (Botão 3) | `△` (Botão 3) |
| Inspecionar inimigo / relíquias | `I` | `□` (Botão 2) | `□` (Botão 2) |
| Trocar entre as 5 abas | `Tab` / `Q` / `W` | `L1` (4) / `R1` (5) fora de desafio | `L1` (4) / `R1` (5) fora de desafio |
| Responder 4 alternativas | `1`, `2`, `3`, `4` | `△` (1), `□` (2), `○` (3), `✕` (4) | D-Pad + `✕` |
| Repetir áudio TTS | `R` | `L1` (Botão 4) | `□` (Botão 2) |
| Alternar Furigana | `F` | `R1` (Botão 5) | `△` (Botão 3) |
| Cancelar / Voltar / Desfazer bloco | `Esc` | `○` (fora desafio) / `Options` (no desafio) | `○` (Botão 1) |
| Minerar palavra no Arquivo/Diálogo | `M` | `Create/Share` (8) ou Touchpad (17) | `Create/Share` (8) ou Touchpad (17) |
| Rolar textos longos | Roda / `PgUp/PgDn` | Analógico Direito | Analógico Direito |
| Overlay Mapa de Controles | `?` | `Options` (Botão 9) | `Options` (Botão 9) |
| **Gatilhos `L2` (6) / `R2` (7)** | — | **DESATIVADOS / NÃO USADOS** | **DESATIVADOS / NÃO USADOS** |

---

## 6. Design Tokens e Sistema `data-theme`

Todos os estilos visuais derivam de tokens em `src/styles/tokens.css`, alternados no atributo `<html data-theme="...">`:
- `os1994-green` *(Padrão Fases 0–5)*: fundo `#060e0a`, superfície `#0b1710`, borda `#294332`, primário `#b2ff82`, aviso/ouro `#eac875`, perigo/dano `#ffaaa0`, fontes `IBM Plex Mono` + `Noto Sans JP`.
- `os1994-amber` *(Fase 6)*: CRT âmbar retrô.
- `win95` *(Fase 6)*: desktop `#008080`, janelas `#c0c0c0`, bordas 3D chanfradas, barras `#000080`.
- `frutiger-light` & `frutiger-aurora` *(Fase 6)*: painéis translúcidos com `backdrop-filter: blur()`, brilho sutil e contraste AA/AAA.
- `modern-dark` & `modern-light` *(Fase 6)*: grafite `#0f1115` / `#171a21` e claro suave sem efeitos retrô.
- Regra tipográfica global: todo container com `<ruby>` usa `line-height >= 1.9` e fonte `Noto Sans JP` nítida.

---

## 7. Pipeline de Dados Reais (`scripts/build-datasets.ts` & `verify-datasets.ts`)

1. **Fontes Oficiais Abertas:**
   - `jmdict-simplified` (`jmdict-examples-eng`, `kanjidic2-all`, `kradfile`) — CC BY-SA 4.0 / EDRDG.
   - `KanjiVG` (`kanjivg-*.xml.gz`) — CC BY-SA 3.0 (ordem real de traços SVG).
   - `open-anki-jlpt-decks` (mapeamento JLPT N5–N3 baseado em Tanos/Waller) + `kanji-data` (`jlpt_new`).
   - `Tatoeba` (Tanaka Corpus vinculado via JMdict + pares `jpn-por` oficiais do Tatoeba) — CC BY 2.0 FR.
2. **Saneamento e Qualidade no ETL:**
   - Glossário PT-BR curado para o núcleo N5–N4 e N3 prioritário, livre de tradução automática quebrada.
   - Fallback explícito para inglês limpo do JMdict com `meaningLang: 'en'`.
   - Rejeição automática de traduções vazias, caracteres corrompidos (`\uFFFD`, HTML entities, mojibake) e duplicatas exatas sem desambiguador.
   - Desambiguação explícita de homófonos (`あつい`, `はし`, `あめ`, `かえる`, `きく`, `きる`, `みる`, `とる`, `あう`, `はやい`, etc.) e extração de `semanticTokens` para o bloqueio anti-sinônimo.
   - Classificação rigorosa de verbos e adjetivos diretamente pelas tags POS oficiais do JMdict (`v5*`, `v1`, `vs-i`, `vk`, `adj-i`, `adj-ix`, `adj-na`), incluindo `行く`, `いい`, `ある` e verbos Godan em `る`.
3. **Trava `npm run data:verify`:**
   - Valida integridade estrutural, contagens mínimas da Seção 1 (`>= 3.000` vocabulário N5–N3, `>= 25.000` verbetes no dicionário offline, `>= 650` kanjis com SVGs reais KanjiVG, `>= 5.000` frases Tatoeba, `>= 120` verbos/adjetivos, `3` Atos / `36` Regiões), ausência de corrupção/duplicatas e cobertura das 36 regiões. Sai com código `1` diante de qualquer violação.
