# KOTODAMA II // 言霊 (OS 1994 EDITION)

> **Deckbuilder RPG Offline-First para Estudo de Japonês (JLPT N5 → N3)** com combate em turnos, SRS automático, 30.000 verbetes JMdict offline, animação de traços KanjiVG + Canvas, Leitor Graduado, Mineração em 1 Clique, suporte nativo ao **Controle de PS5 DualSense (sem usar gatilhos L2/R2)** e **Estúdio de Temas** (OS 1994 CRT, Windows 95, Frutiger Aero e Normal Moderno).

🌐 **Acesse online / Instale como PWA 100% Offline:** `https://hikarigun.github.io/kotodama-ii/`

---

## Conteúdo Real Empacotado (100% Offline)

| Base | Quantidade | Detalhamento |
| --- | ---: | --- |
| **Vocabulário JLPT N5–N3** | **3.520** | N5: 807 · N4: 705 · N3: 2.008 (100% N5 e N4 em PT-BR curado · 333 grupos homófonos desambiguados) |
| **Dicionário Offline (JMdict)** | **30.000** | 20 chunks lazy (`public/data/dict/`) · 68.817 chaves indexadas + desinflexão offline |
| **Kanjis com KanjiVG SVG real** | **720** | N5: 85 · N4: 186 · N3: 449 · Radicais KRADFILE + ordem de traços animada + canvas opcional |
| **Frases Reais (Tatoeba)** | **8.000** | N5: 2.000 · N4: 2.500 · N3: 3.500 (3.481 PT-BR + 4.519 EN) |
| **Gramática Progressiva (PT-BR)** | **156** | 52 N5 + 52 N4 + 52 N3 — distratores 100% curados e explicação específica por alternativa errada |
| **Verbos + Adjetivos** | **1.006** | Motor programático completo (415 Godan incl. 145 Godan `-る`, 207 Ichidan, 35 する, 来る, 114 Adj-い, 234 Adj-な) |
| **Diálogos da Campanha** | **60** | 20 por Ato (36/36 regiões) com dicionário popup offline e mineração em 1 clique |
| **Campanha & Deckbuilder** | **3 Atos · 36 Regiões** | + Torre Infinita, 36 Cartas únicas (3 presets + upgrades), 24 Relíquias passivas |

---

## Qualidade Zero-Erro & Controles
- **Protocolo `i+1` estrito:** nenhum item inédito entra em combate sem Briefing prévio da Yui (ou Nivelamento Rápido no Dojo).
- **Validador blindado de 4 alternativas (`quizValidator.ts`):** mesma classe gramatical, anti-sinônimo, anti-homófono, zero duplicatas e auditoria automatizada de **10.000 questões reais** (`npm run qa:questions` = 0 erros).
- **PS5 DualSense Nativo (Zero L2/R2):**
  - Padrão **Botões Frontais** (`△` Alt.1 · `□` Alt.2 · `○` Alt.3 · `✕` Alt.4 · `L1` Áudio · `R1` Furigana) ou **Menu JRPG Clássico** (`D-Pad + ✕`).
  - Montagem de Frases & Blocos de Kana com salto automático de blocos usados.
  - Leitor / Arquivo: `D-Pad` navega palavras · `✕` Dicionário Offline · `Create/Touchpad` minera em 1 clique para o SRS e Cartas de Eco Pessoal.
- **Estúdio de Temas (7 Skins · 100% WCAG 2.1 AA/AAA):** OS 1994 Verde, OS 1994 Âmbar, Windows 95 (`KOTODAMA 95`), Frutiger Aero Claro Aquático, Frutiger Aero Aurora Noturno, Normal Moderno Escuro e Claro.

---

## Scripts Locais

```bash
npm install
npm run dev            # Servidor de desenvolvimento Vite
npm run data:verify    # Valida metas quantitativas e saneamento dos datasets
npm run qa:questions   # Simula e valida 10.000 questões reais (exige 0 erros)
npm test               # Executa todas as 12 suítes Vitest (44 testes)
npm run build          # TypeScript check + build lazy + PWA Workbox
```
