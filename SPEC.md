# SPEC MESTRE — KOTODAMA II // 言霊 (OS 1994 EDITION)
## Deckbuilder RPG Offline-First para Estudo de Japonês (JLPT N5 → N3)

Atue como um Engenheiro Full-Stack Sênior, Game Designer de Deckbuilders (referência: Slay the Spire / Mega Man Battle Network) e Especialista em Linguística e Didática da Língua Japonesa.

Vamos construir a versão definitiva e massivamente expandida de **KOTODAMA // 言霊**, mantendo integralmente o conceito e a identidade do jogo: um **card game RPG em turnos** ambientado em um terminal retrô ("Rede das Palavras"), onde o jogador ("Viajante"), guiado pela voz **Yui**, restaura regiões tomadas pelo ruído até enfrentar **O Devorador de Nomes** — e onde **cada carta do baralho só ativa seu efeito quando você acerta um desafio real de japonês**.

O app deve ser uma **Web App / PWA 100% offline-first** (IndexedDB + backup JSON), desenhado para **vários meses de uso real (JLPT N5 até N3)**, com **qualidade cirúrgica nas questões (zero erros)**, **suporte nativo ao Controle de PS5 DualSense (sem usar gatilhos L2/R2)** e **estética principal Terminal CRT OS 1994** (com skins alternáveis na Fase 6).

---

## 1. METAS QUANTITATIVAS MÍNIMAS (TRAVA ANTI-CONTEÚDO RASO)

O script `npm run data:verify` **DEVE FALHAR** se o projeto não atingir no mínimo estes volumes reais empacotados em `public/data/` (proibido mock ou listas reduzidas hardcoded):

| Base de Conteúdo | Mínimo Obrigatório | Fonte / Origem |
| --- | --- | --- |
| **Vocabulário JLPT N5–N3** | **>= 3.000 palavras** (N5 ~800, N4 ~700, N3 ~1.500+) | `jmdict-simplified` + mapeamento JLPT real |
| **Dicionário Offline (Leitor)** | **>= 25.000 verbetes indexados** (em chunks lazy) | `jmdict-simplified` com busca e desinflexão |
| **Kanjis com Ordem de Traços** | **>= 650 kanjis** (N5–N3) com **SVGs reais** | `KANJIDIC2` + `KanjiVG` |
| **Frases Reais em Contexto** | **>= 5.000 frases** vinculadas por ID | `Tatoeba` filtrado e classificado por nível |
| **Gramática Progressiva (PT-BR)** | **>= 150 estruturas** (50 N5 + 50 N4 + 50 N3) | Curadoria modular em `src/data/grammar/` |
| **Verbos + Adjetivos (Conjugação)** | **>= 120 verbos/adjetivos** + motor programático | `src/core/conjugator.ts` validado |
| **Diálogos e Leituras Graduadas** | **>= 60 cenas narrativas** (20 por Ato) | Campanha da Yui e Viajante com dicionário clicável |
| **Campanha Mundial** | **3 Atos · 36 Regiões/Selos** + Torre Infinita | Expansão direta das 12 regiões originais |
| **Cartas + Relíquias** | **>= 36 Cartas únicas** + **>= 24 Relíquias** | 20 clássicas do KOTODAMA + novas sinergias |

---

## 2. BLINDAGEM ZERO-ERRO NAS QUESTÕES (REGRA MÁXIMA)

Este é o pilar mais crítico do projeto. Nenhuma questão mal feita, ambígua, com tradução quebrada ou com conteúdo inédito sem aviso pode chegar ao jogador:

1. **ZERO CONTEÚDO NÃO ABORDADO ANTES (i+1 ESTRITO):**
   - O combate e o Dojo NUNCA cobram palavras, kanjis, partículas ou conjugações de regiões bloqueadas ou que o usuário ainda não viu.
   - **Briefing de Transmissão da Yui:** Antes que um lote novo de vocabulário/kanji/gramática entre na rotação de batalha, o jogo apresenta um Briefing rápido e agradável (japonês, furigana, áudio, explicação em PT-BR e exemplo real). O usuário também pode usar o **Nivelamento Rápido** para marcar conteúdos básicos de N5 como "Já domino".
2. **VALIDADOR RÍGIDO DE 4 ALTERNATIVAS (`src/core/quizValidator.ts`):**
   - **Zero sorteio cego do dicionário:** Toda questão de 4 opções deve passar pelo `quizValidator.ts` antes de ser exibida.
   - **Mesma classe gramatical:** Substantivo só compete com substantivo, verbo com verbo, adjetivo い com adjetivo い, adjetivo な com adjetivo な, advérbio com advérbio.
   - **Anti-Sinônimo (Interseção Semântica):** Normalize e compare os sentidos das 4 opções (incluindo sinônimos secundários na base). Se dois itens compartilharem significado equivalente (ex.: duas palavras que significam "começar", "olhar", "grande" ou "rápido"), o validador **bloqueia** o distrator e seleciona outro.
   - **Anti-Homófono e Anti-Homógrafo:** Palavras com o mesmo kana e kanjis diferentes (ex.: `あつい` = `暑い` calor clima / `熱い` quente ao toque / `厚い` grosso; `はし` = `橋` ponte / `箸` palitos; `あめ` = `雨` chuva / `飴` bala; `かえる` = `帰る` voltar / `変える` mudar / `買う` potencial) NUNCA podem colidir como distratores no modo Leitura ou Escuta, e no modo Significado/Reverso devem exibir o contexto/especificador entre parênteses (ex.: `"quente (clima)"` vs `"quente (ao toque)"`).
   - **Saneamento de Traduções (Anti-Glosa Quebrada):** No pipeline ETL (`build-datasets.ts`), valide todas as traduções PT-BR. Como glosas em português de bases abertas podem conter erros de tradução automática, termos obscuros ou vazios:
     - Mantenha um **glossário curado e revisado em PT-BR** para o núcleo N5–N4 (e N3 prioritário) sem traduções estranhas ou arcaicas.
     - Para termos restantes do JMdict sem glosa PT-BR confiável, faça fallback explícito e limpo para o inglês principal do JMdict com badge discreto `EN` (nunca use tradução quebrada ou literal sem sentido).
     - Rejeite no ETL qualquer entrada com tradução vazia, caracteres corrompidos, ou duplicata exata sem desambiguador.
   - **Gramática e Partículas 100% Curadas:** Questões de lacuna gramatical NUNCA sorteiam alternativas aleatoriamente. Cada template em `src/data/grammar/` declara explicitamente: `prompt`, `answer`, `distractors` (exatamente 3 opções gramaticalmente erradas naquela frase), `whyRight` e `whyWrongByOption` (explicação específica do porquê cada alternativa errada falha naquela frase). Nunca coloque partículas intercambiáveis (ex.: `は` vs `が` ou `に` vs `へ`) sem contexto explícito que torne apenas 1 correta.
   - **Conjugação 100% Programática e Testada:** `src/core/conjugator.ts` deve tratar rigorosamente verbos Godan, Ichidan, irregulares (`する`, `来る`, compostos com `する`), exceções (`行く → 行って / 行った`, `いい → よくない / よかった`, `ある → ない`) e verbos Godan que terminam em `る` (`帰る`, `走る`, `入る`, `知る`, `切る`, `喋る`). Os 3 distratores são gerados como formas distintas e inequivocamente erradas do mesmo verbo/adjetivo.
3. **AUDITORIA AUTOMATIZADA DE 10.000 QUESTÕES (`npm run qa:questions`):**
   - Crie um script executável em Node/Vitest que simula **10.000 gerações reais de questões** varrendo todas as 36 regiões e todos os modos (`meaning`, `reverse`, `reading`, `kanji`, `grammar`, `verb`, `assemble`, `listen`, `type`).
   - O script **DEVE FALHAR COM EXIT CODE 1** se encontrar **sequer 1 caso** de:
     - menos ou mais de 4 alternativas (nos modos de múltipla escolha);
     - alternativas duplicadas após normalização;
     - gabarito ausente nas opções;
     - colisão de sinônimos ou homófonos sem desambiguação;
     - item cobrado pertencendo a uma região ainda bloqueada;
     - explicação vazia ou campo `undefined`/`NaN`.
4. **BOTÃO DE QUARENTENA LOCAL:** Toda tela de questão traz um botão discreto **"Reportar/Ocultar item"** para colocar qualquer questão suspeita em quarentena local (exportável como log de QA) sem jamais travar a partida.
5. **SEM AUTOAVALIAÇÃO MANUAL TIPO ANKI:** O SRS e a barra de Maestria (caixas 0 a 9 / 0% a 100%) sobem ou descem **automaticamente** conforme os acertos e erros reais em batalha e no Dojo.

---

## 3. STACK TÉCNICA E PERSISTÊNCIA

- **Frontend:** React 18+ + TypeScript (strict) + Vite + Tailwind CSS (usando CSS Custom Properties semânticas com `data-theme` desde a Fase 0).
- **PWA / Offline:** `vite-plugin-pwa` (Workbox) com precache da interface e cache dos chunks em `public/data/`.
- **Persistência:** IndexedDB via **Dexie.js** (save do RPG, progresso dos 3 Atos / 36 Regiões, 3 slots de baralho, relíquias, upgrades, histórico SRS de milhares de itens, itens minerados, itens em quarentena, conquistas, estatísticas e preferências).
- **Backup Portável:** Exportação e importação em 1 clique de `.json` versionado validado por **Zod**.
- **Estado:** Zustand.
- **Áudio:** Web Speech API (`ja-JP`, velocidades `0.7x / 0.85x / 1.0x`) + **Sintetizador Retro Web Audio API (`src/core/sfx.ts`)** com efeitos sutis de terminal/card game (compra de carta, ataque, escudo, crítico de combo, vitória, erro) — desligável nas configurações.
- **Gráficos Leves:** Lucide React + SVGs próprios para ícones do **PS5 DualSense** (`✕`, `○`, `□`, `△`, `L1`, `R1`, `D-Pad`, `Options`) + ilustrações/arenas vetoriais CRT leves por região (proibido PNG base64 gigante no CSS).
- **Testes:** Vitest.

---

## 4. CAMPANHA EM 3 ATOS (36 REGIÕES) E CONTEÚDO

- **ATO I — A REDE ESQUECIDA (JLPT N5 · Regiões 01 a 12):** Preserva e expande as 12 regiões originais do KOTODAMA (*O Santuário Esquecido, A Torre dos Relógios, A Estação Fantasma, O Mercado da Lua, O Bairro Suspenso, A Forja dos Verbos, O Jardim Invertido, O Hospital das Memórias, O Porto Celeste, A Biblioteca Profunda, A Cidade das Vozes, O Castelo do Último Nome*) com seus glifos, chefes e diálogos da Yui.
- **ATO II — OS SETORES SUBMERSOS (JLPT N4 · Regiões 13 a 24):** Continuação direta da história após selar o Devorador de Nomes pela primeira vez, cobrindo todo o vocabulário, kanjis, verbos e 50 estruturas de N4 (condicionais ば/なら/と, transitivos vs intransitivos, passivo, causativo, causativo-passivo, ようになる, ておく, てしまう, keigo introdutório, etc.).
- **ATO III — O NÚCLEO DA LINGUAGEM (JLPT N3 · Regiões 25 a 36):** Camada avançada com vocabulário, kanjis e 50 estruturas de alta frequência do N3 (わけだ, はずだ, にとって, について, によって, かわりに, うちに, ばかり, っぱなし, etc.) para meses de progressão contínua.
- **Torre Infinita (Pós-1º Selo):** Andares infinitos com modificadores táticos que misturam todo o conteúdo desbloqueado, priorizando itens devidos no SRS e erros recentes.

---

## 5. MECÂNICAS DO CARD GAME (KOTODAMA EVOLUÍDO)

Preserve a legibilidade e o ritmo imediato do combate original (3 de energia/turno, escudo persistente que absorve dano, intenção inimiga clara, bônus de combo a cada 3 acertos seguidos, chefes com golpe carregado), acrescentando profundidade real de deckbuilder:

1. **Pilhas Reais e Deckbuilding:**
   - Baralho configurável de **8 a 15 cartas**, com **3 presets salvos** (ex.: *Balanceado*, *Foco Kanji/Leitura*, *Foco Gramática/Verbos*).
   - **Pilha de Compra → Mão (5 cartas) → Pilha de Descarte (+ Exílio)**, sempre garantindo ao menos 1 carta ofensiva jogável na mão se o baralho possuir uma.
2. **36+ Cartas Únicas (20 clássicas + 16 novas táticas):**
   - Mantém todas as 20 cartas clássicas do KOTODAMA (*Corte lexical, Barreira de leitura, Chama de kanji, Elo de partículas, Memória vital, Eco do santuário, Lâmina dupla, Selo de absorção, Incêndio digital, Tecelão de frases, Concentração, Silêncio glacial, Metamorfose, Muralha ancestral, Tinta do viajante, Tempestade verbal, Restauração, Corte do vazio, Memória perfeita, Última palavra*).
   - Novas cartas estratégicas: **Compra/Ciclo** (*Fluxo de Memória*), **Ressonância/Sinergia** (jogar *Kanji* após *Leitura* ou *Sintaxe* após *Gramática* dá bônus de dano, compra de carta ou Vulnerável), **Contexto Real** (*Lâmina de Frase* usando lacunas do Tatoeba) e **Cartas de Eco Pessoal** (puxam exclusivamente palavras/frases que o jogador minerou nos Diálogos ou textos importados).
   - **Upgrades (+1 a +3)** com Fragmentos entre encontros.
3. **24+ Relíquias Passivas (Selos da Rede):**
   - Derrotar um Chefe de Região libera o Selo + escolha de 1 entre 3 Relíquias passivas (equipa até **3 Relíquias ativas**). Ex.: escudo inicial, proteção de 1º erro sem quebrar combo, bônus em cartas de escuta/kanji, energia extra em ressonância.
4. **Inimigos com Arquétipos e Trilha de 8 Nós por Região:**
   - 7 nós progressivos (com escolhas leves entre *Sentinela*, *Elite de Revisão SRS*, *Terminal de Descanso/Briefing da Yui* ou *Diálogo da Região*) + 1 **Chefe de Selo** com 2 fases e transmissão da Yui no meio da luta.
   - Modificadores temáticos justos (ex.: *Espectro da Névoa* oculta furigana na próxima carta dando +20% de dano bônus se você acertar).

---

## 6. AS 5 ABAS PRINCIPAIS (ARQUITETURA FIEL AO KOTODAMA)

1. **Expedição (Combate):** Layout de 3 colunas (Esquerda: Operador, HP, XP, Fragmentos, Selos, Relíquias equipadas, Ritual Diário, Coordenadas; Centro: Capítulo, Arena vetorial CRT com efeitos de dano/escudo/combo, Barra de Turno/Energia/Pilhas de Compra e Descarte, Mão de 5 Cartas; Direita: Missão Principal, Logs da Yui, Precisão e botão rápido de Briefing).
2. **Mundo (Cartografia):** Seletor de **Ato I (N5)**, **Ato II (N4)** e **Ato III (N3)** com as 12 regiões de cada ato, progresso `0/8`, história, foco linguístico e acesso à **Torre Infinita**.
3. **Baralho (Arsenal):** Gerenciador de cartas com filtros, 3 presets de deck, upgrades com Fragmentos e gerenciador de **Relíquias**.
4. **Arquivo (Codex + Estúdio de Kanji + Leitor + Mineração):**
   - Abas internas: **Palavras**, **Kanjis** (radicais, leituras on/kun, animação de traços **KanjiVG** + canvas opcional), **Gramática** (explicações ricas em PT-BR), **Verbos** (tabelas conjugadas), **Diálogos da Campanha** e **Importar Meu Texto**.
   - **Furigana em 3 modos:** `Todos`, `Apenas itens não dominados` (ligado ao SRS) e `Desligado`.
   - **Dicionário Popup Offline + Mineração em 1 Clique:** Nos Diálogos e em *Importar Meu Texto*, clicar (ou focar com D-Pad + `✕` no DualSense) em qualquer palavra mostra leitura, significados JMdict e decomposição de kanjis, com botão **"Extrair para minha Rede"** (entra no SRS e nas cartas de Eco Pessoal).
5. **Dojo (Treino Sem Dano & Revisão SRS):**
   - Dashboard de estatísticas (acertos, precisão, itens dominados, revisões pendentes, previsão dos próximos 7 dias, lista de *Memórias Instáveis / Leeches*).
   - **Revisão Espaçada (SRS)** e **Treinos Livres (10/20 desafios sem perda de HP)** por Ato/Região e modo.
   - **Briefing de Novos Conteúdos**, **Nivelamento Rápido** e **Conquistas**.

---

## 7. SUPORTE COMPLETO AO CONTROLE DE PS5 (DUALSENSE) E TECLADO (SEM GATILHOS)

O jogo inteiro deve funcionar como um **RPG de console nativo** no **DualSense** (USB/Bluetooth via Web Gamepad API), **sem usar gatilhos (`L2`/`R2`)** e sem exigir teclado ou mouse em nenhuma tela.

### 7.1. Motor de Gamepad (`src/core/gamepad.ts` e `src/hooks/useGamepadNavigation.ts`)
- Polling estável em `requestAnimationFrame` com deadzone (`0.28`) e repeat delay ergonômico (`300ms` inicial / `105ms` contínuo).
- **Detecção automática (`inputMode: 'keyboard' | 'gamepad'`):** Ao apertar qualquer botão do DualSense, exibe `DUALSENSE CONECTADO` na statusline e troca todas as dicas de atalho na tela pelos ícones PlayStation (`✕`, `○`, `□`, `△`, `L1`, `R1`, `D-Pad`, `Options`).
- **Feedback Háptico Sutil (Opcional):** Se o navegador expor `vibrationActuator`, vibrar levemente em golpes, críticos, acertos/erros e vitórias (configurável on/off).

### 7.2. Mapeamento Ergonômico do DualSense (Zero Uso de L2/R2)
- **Na Expedição (Combate):**
  - **D-Pad Esquerda/Direita ou Analógico Esquerdo:** Seleciona cartas na mão (com elevação visual nítida da carta focada).
  - **`✕` (Cross / Botão 0):** Joga a carta selecionada.
  - **`△` (Triangle / Botão 3):** Encerra o turno (com confirmação rápida se ainda houver energia e carta jogável, configurável).
  - **`□` (Square / Botão 2):** Inspeciona intenção inimiga, status e relíquias.
  - **`L1` / `R1`:** Alterna entre as 5 abas principais (*Expedição, Mundo, Baralho, Arquivo, Dojo*) fora de desafios.
- **Durante o Desafio da Carta (4 Alternativas):**
  - **Modo Padrão — Botões Frontais (`△ □ ○ ✕`):** As 4 alternativas aparecem em layout ergonômico mapeado aos botões frontais:
    - **`△` (Triangle):** Alternativa 1 (topo)
    - **`□` (Square):** Alternativa 2 (esquerda)
    - **`○` (Circle):** Alternativa 3 (direita)
    - **`✕` (Cross):** Alternativa 4 (baixo)
    - **`L1`:** Repetir áudio TTS.
    - **`R1`:** Alternar Furigana (quando permitido).
    - **Após responder:** **`✕`** avança para continuar (e `L1` ouve a resposta).
  - **Modo Alternativo — Menu JRPG Clássico (Configurações):** Navega nas 4 alternativas com **D-Pad / Analógico Esquerdo** e confirma com **`✕`**, usando `□` para áudio, `△` para furigana e `○` para cancelar carta (com aviso).
- **Na Montagem de Frases e Carta de Escrita (`type`):**
  - Montagem de Frases: **D-Pad + `✕`** escolhe blocos, **`○`** desfaz o último, **`R1`** (ou botão Confirmar + `✕`) envia a frase.
  - Carta de Escrita (`type`): no teclado usa **IME interno Romaji→Kana** (sem trocar teclado do SO); no DualSense ativa automaticamente o **Modo Blocos de Kana** (seleciona moras/sílabas com D-Pad + `✕`).
- **No Arquivo / Diálogos:** D-Pad navega palavras; `✕` abre dicionário offline; `Create/Share` (ou clique no Touchpad) minera para a Rede SRS; Analógico Direito rola textos longos.
- **`Options` (Botão 9):** Abre/fecha overlay do mapa de botões (e permite cancelar carta durante o desafio no Modo Botões Frontais).

### 7.3. Atalhos de Teclado (`src/hooks/useShortcuts.ts`)
- `1–5` jogam cartas da mão; `1–4` respondem alternativas; `E` encerra turno; `Enter`/`Espaço` confirma/continua; `R` repete áudio; `F` alterna furigana; `Esc` fecha/cancela; `?` abre manual e mapa de controles.

---

## 8. ESTÉTICA PRINCIPAL E ESTÚDIO DE TEMAS (FASE DEDICADA)

- **Identidade Padrão (Fases 3–5): `KOTODAMA // OS 1994` (CRT Verde-Fósforo):**
  - Fiel ao visual original (`#060e0a`, `#0b1710`, `#294332`, `#b2ff82`, `#eac875`, `#ffaaa0`, `IBM Plex Mono` + `Noto Sans JP`), com scanlines ligáveis/desligáveis, arenas vetoriais CRT por região e `line-height >= 1.9` em textos com `<ruby>`.
- **Fase 6 — Estúdio de Skins de Sistema (Alternáveis em 1 clique via `data-theme`):**
  1. **OS 1994 CRT (Verde-Fósforo + Variante Âmbar Retrô).**
  2. **Windows 95 (KOTODAMA 95):** Desktop `#008080`, janelas `#C0C0C0` com bordas chanfradas 3D reais, barras de título `#000080`, botões/cartas que afundam no clique, progresso segmentado e barra de tarefas retrô com status do DualSense e meta diária.
  3. **Frutiger Aero (Claro Aquático + Aurora Noturno):** Painéis translúcidos com `backdrop-filter: blur()`, botões e cartas glossy sutis, gradientes atmosféricos e alto contraste AA/AAA nos kanjis/furiganas.
  4. **Normal Moderno (Escuro Confortável / Claro Suave):** Grafite limpo (`#0F1115` / `#171A21`) sem efeitos retrô.
  *(Em todos os temas, mantenha `Noto Sans JP` sempre nítida e o foco do DualSense inconfundível.)*

---

## 9. PLANO DE EXECUÇÃO EM FASES (SIGA RIGOROSAMENTE ESTA ORDEM)

NÃO tente construir tudo de uma vez. Valide com `npm run build` e `npm test` ao final de cada fase:

- **Fase 0 — Arquitetura, Design Tokens e Scaffold:** Crie `ARCHITECTURE.md` detalhando estrutura, schemas Dexie, contratos dos motores, tokens de tema e input unificado (Teclado + DualSense sem gatilhos). Inicialize Vite + React + TS + Tailwind + Dexie + Zustand + Zod + Vitest + PWA.
- **Fase 1 — Pipeline de Dados Reais (N5–N3) + Saneamento + Persistência:** Implemente `scripts/build-datasets.ts` e `scripts/verify-datasets.ts` atingindo **todas** as metas quantitativas da Seção 1 (3.000+ palavras saneadas, 25.000+ verbetes JMdict, 650+ kanjis com SVGs KanjiVG, 5.000+ frases Tatoeba, 120+ verbos/adjetivos, 3 Atos / 36 Regiões). Crie Dexie + Exportar/Importar Backup JSON. Rode `npm run data:verify` e mostre os números reais.
- **Fase 2 — Motores Core + Auditoria de 10.000 Questões Zero-Erro:** Implemente `battleEngine.ts`, `srsMastery.ts`, `quizGenerator.ts`, `quizValidator.ts` (com travas anti-sinônimo, anti-homófono, mesma classe e i+1 estrito), `conjugator.ts`, `ime.ts` e `gamepad.ts` (sem gatilhos). Implemente `npm run qa:questions` simulando **10.000 questões** e garanta **0 erros** junto aos testes unitários Vitest.
- **Fase 3 — Interface OS 1994, Expedição, Mundo, Baralho, TTS/SFX e DualSense:** Construa o shell fiel ao KOTODAMA OS 1994, arenas vetoriais CRT, combate completo na Expedição (com Briefing da Yui antes de conteúdo inédito, feedback explicativo detalhado e quarentena de questão), Mundo (3 Atos + Torre Infinita), Baralho (36+ cartas + presets + upgrades + 24+ Relíquias), TTS + SFX retrô e suporte completo ao **DualSense sem gatilhos** (`△ □ ○ ✕` + opção JRPG).
- **Fase 4 — Conteúdo Gramatical Completo (150+ estruturas N5/N4/N3), 60+ Diálogos e Dojo:** Popule a gramática em PT-BR com distratores curados e explicação por erro (em sub-etapas: primeiro Ato I N5, depois Ato II N4, depois Ato III N3), os 60+ diálogos narrativos e a aba Dojo completa (SRS, treinos livres, Nivelamento Rápido, Leeches e Conquistas). Re-rode `npm run qa:questions` provando **0 erros** em todas as 150+ estruturas.
- **Fase 5 — Arquivo, Estúdio de Kanji (KanjiVG), Leitor + Dicionário Offline e Mineração:** Construa a aba Arquivo com busca/filtros, radicais + animação/canvas KanjiVG, leitor nos Diálogos e aba *Importar Meu Texto* com furigana inteligente por maestria, dicionário popup offline (mouse ou D-Pad/`✕`) e Mineração em 1 clique conectada ao SRS e às Cartas de Eco Pessoal.
- **Fase 6 — Estúdio de Temas (OS 1994, Windows 95, Frutiger Aero e Normal):** Fase exclusiva de design. Implemente os 4 estilos completos com variantes, preview em tempo real, estilização dedicada de cartas/janelas/arenas e validação de contraste, furigana e foco do DualSense em todos os temas.
- **Fase 7 — Polimento PWA Offline, Calibração DualSense e QA Final:** Verifique carregamento lazy, funcionamento 100% offline, calibração final do controle de PS5 em todas as telas e rode a bateria completa: `npm run data:verify`, `npm run qa:questions`, `npm test` e `npm run build`.

### COMANDO INICIAL:
Execute **agora apenas a Fase 0 e a Fase 1**. Ao concluir, rode `npm run data:verify` e `npm run build`, me mostre o resumo da arquitetura e a tabela real de quantidades geradas em cada base, e **aguarde minha confirmação** antes de iniciar a Fase 2.