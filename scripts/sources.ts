import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const unbzip2 = require('unbzip2-stream') as () => NodeJS.ReadWriteStream;

export const CACHE_DIR = path.resolve(process.cwd(), '.data-cache');

export const SOURCE_VERSIONS = {
  jmdictTag: '3.6.2+20261221203755',
  kanjivgTag: 'r20260714',
  kanjivgDate: '20260714',
} as const;

const JMDICT_TAG_ENC = encodeURIComponent(SOURCE_VERSIONS.jmdictTag);

export const DATA_SOURCES = {
  jmdictExamplesTgz: {
    file: `jmdict-examples-eng-${SOURCE_VERSIONS.jmdictTag}.json.tgz`,
    url: `https://github.com/scriptin/jmdict-simplified/releases/download/${JMDICT_TAG_ENC}/jmdict-examples-eng-${JMDICT_TAG_ENC}.json.tgz`,
  },
  kanjidic2AllTgz: {
    file: `kanjidic2-all-${SOURCE_VERSIONS.jmdictTag}.json.tgz`,
    url: `https://github.com/scriptin/jmdict-simplified/releases/download/${JMDICT_TAG_ENC}/kanjidic2-all-${JMDICT_TAG_ENC}.json.tgz`,
  },
  kradfileTgz: {
    file: `kradfile-${SOURCE_VERSIONS.jmdictTag}.json.tgz`,
    url: `https://github.com/scriptin/jmdict-simplified/releases/download/${JMDICT_TAG_ENC}/kradfile-${JMDICT_TAG_ENC}.json.tgz`,
  },
  kanjivgXmlGz: {
    file: `kanjivg-${SOURCE_VERSIONS.kanjivgDate}.xml.gz`,
    url: `https://github.com/KanjiVG/kanjivg/releases/download/${SOURCE_VERSIONS.kanjivgTag}/kanjivg-${SOURCE_VERSIONS.kanjivgDate}.xml.gz`,
  },
  jlptN5Csv: {
    file: 'jlpt-n5.csv',
    url: 'https://raw.githubusercontent.com/jamsinclair/open-anki-jlpt-decks/main/src/n5.csv',
  },
  jlptN4Csv: {
    file: 'jlpt-n4.csv',
    url: 'https://raw.githubusercontent.com/jamsinclair/open-anki-jlpt-decks/main/src/n4.csv',
  },
  jlptN3Csv: {
    file: 'jlpt-n3.csv',
    url: 'https://raw.githubusercontent.com/jamsinclair/open-anki-jlpt-decks/main/src/n3.csv',
  },
  kanjiJouyouJson: {
    file: 'kanji-jouyou.json',
    url: 'https://raw.githubusercontent.com/davidluzgouveia/kanji-data/master/kanji-jouyou.json',
  },
  tatoebaJpnPorLinksBz2: {
    file: 'jpn-por_links.tsv.bz2',
    url: 'https://downloads.tatoeba.org/exports/per_language/jpn/jpn-por_links.tsv.bz2',
  },
  tatoebaPorSentencesBz2: {
    file: 'por_sentences.tsv.bz2',
    url: 'https://downloads.tatoeba.org/exports/per_language/por/por_sentences.tsv.bz2',
  },
  tatoebaJpnSentencesBz2: {
    file: 'jpn_sentences.tsv.bz2',
    url: 'https://downloads.tatoeba.org/exports/per_language/jpn/jpn_sentences.tsv.bz2',
  },
} as const;

async function downloadFile(url: string, destPath: string): Promise<void> {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size > 0) {
    return;
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  console.log(`  [download] ${path.basename(destPath)} <- ${url}`);
  const res = await fetch(url, {
    headers: { 'User-Agent': 'KotodamaII-ETL/1.0' },
  });
  if (!res.ok || !res.body) {
    throw new Error(`Falha ao baixar ${url}: HTTP ${res.status}`);
  }
  const tmpPath = `${destPath}.tmp`;
  const arrayBuffer = await res.arrayBuffer();
  fs.writeFileSync(tmpPath, Buffer.from(arrayBuffer));
  fs.renameSync(tmpPath, destPath);
}

function extractTgzSingleJson(tgzPath: string, outDir: string): string {
  fs.mkdirSync(outDir, { recursive: true });
  const existingJson = fs
    .readdirSync(outDir)
    .find((f) => f.endsWith('.json') && fs.statSync(path.join(outDir, f)).size > 0);
  if (existingJson) {
    return path.join(outDir, existingJson);
  }
  execFileSync('tar', ['-xzf', tgzPath, '-C', outDir], { stdio: 'pipe' });
  const extracted = fs.readdirSync(outDir).find((f) => f.endsWith('.json'));
  if (!extracted) {
    throw new Error(`Nenhum JSON extraído de ${tgzPath}`);
  }
  return path.join(outDir, extracted);
}

function extractGzFile(gzPath: string, outPath: string): string {
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
    return outPath;
  }
  const compressed = fs.readFileSync(gzPath);
  const decompressed = zlib.gunzipSync(compressed);
  fs.writeFileSync(outPath, decompressed);
  return outPath;
}

async function extractBz2File(bz2Path: string, outPath: string): Promise<string> {
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
    return outPath;
  }
  const tmpPath = `${outPath}.tmp`;
  await pipeline(
    fs.createReadStream(bz2Path),
    unbzip2(),
    fs.createWriteStream(tmpPath),
  );
  fs.renameSync(tmpPath, outPath);
  return outPath;
}

export interface PreparedSourcePaths {
  jmdictJson: string;
  kanjidic2Json: string;
  kradfileJson: string;
  kanjivgXml: string;
  jlptN5Csv: string;
  jlptN4Csv: string;
  jlptN3Csv: string;
  kanjiJouyouJson: string;
  tatoebaJpnPorLinksTsv: string;
  tatoebaPorSentencesTsv: string;
  tatoebaJpnSentencesTsv: string;
}

export async function ensureAllSources(): Promise<PreparedSourcePaths> {
  fs.mkdirSync(CACHE_DIR, { recursive: true });

  await Promise.all(
    Object.values(DATA_SOURCES).map((src) =>
      downloadFile(src.url, path.join(CACHE_DIR, src.file)),
    ),
  );

  const jmdictJson = extractTgzSingleJson(
    path.join(CACHE_DIR, DATA_SOURCES.jmdictExamplesTgz.file),
    path.join(CACHE_DIR, 'jmdict-examples'),
  );
  const kanjidic2Json = extractTgzSingleJson(
    path.join(CACHE_DIR, DATA_SOURCES.kanjidic2AllTgz.file),
    path.join(CACHE_DIR, 'kanjidic2-all'),
  );
  const kradfileJson = extractTgzSingleJson(
    path.join(CACHE_DIR, DATA_SOURCES.kradfileTgz.file),
    path.join(CACHE_DIR, 'kradfile'),
  );
  const kanjivgXml = extractGzFile(
    path.join(CACHE_DIR, DATA_SOURCES.kanjivgXmlGz.file),
    path.join(CACHE_DIR, `kanjivg-${SOURCE_VERSIONS.kanjivgDate}.xml`),
  );

  const [tatoebaJpnPorLinksTsv, tatoebaPorSentencesTsv, tatoebaJpnSentencesTsv] = await Promise.all([
    extractBz2File(
      path.join(CACHE_DIR, DATA_SOURCES.tatoebaJpnPorLinksBz2.file),
      path.join(CACHE_DIR, 'jpn-por_links.tsv'),
    ),
    extractBz2File(
      path.join(CACHE_DIR, DATA_SOURCES.tatoebaPorSentencesBz2.file),
      path.join(CACHE_DIR, 'por_sentences.tsv'),
    ),
    extractBz2File(
      path.join(CACHE_DIR, DATA_SOURCES.tatoebaJpnSentencesBz2.file),
      path.join(CACHE_DIR, 'jpn_sentences.tsv'),
    ),
  ]);

  return {
    jmdictJson,
    kanjidic2Json,
    kradfileJson,
    kanjivgXml,
    jlptN5Csv: path.join(CACHE_DIR, DATA_SOURCES.jlptN5Csv.file),
    jlptN4Csv: path.join(CACHE_DIR, DATA_SOURCES.jlptN4Csv.file),
    jlptN3Csv: path.join(CACHE_DIR, DATA_SOURCES.jlptN3Csv.file),
    kanjiJouyouJson: path.join(CACHE_DIR, DATA_SOURCES.kanjiJouyouJson.file),
    tatoebaJpnPorLinksTsv,
    tatoebaPorSentencesTsv,
    tatoebaJpnSentencesTsv,
  };
}
