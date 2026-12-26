import type {
  DatasetManifest,
  DictEntry,
  DictIndex,
  JlptLevel,
  KanjiEntry,
  RegionDefinition,
  SentenceEntry,
  VerbAdjEntry,
  VocabEntry,
} from '@/types/content';
import type { IDataLoader } from './contracts';

const vocabCache = new Map<JlptLevel, VocabEntry[]>();
const kanjiCache = new Map<JlptLevel, KanjiEntry[]>();
const sentenceCache = new Map<JlptLevel, SentenceEntry[]>();
let verbsCache: VerbAdjEntry[] | null = null;
let regionsCache: RegionDefinition[] | null = null;
let manifestCache: DatasetManifest | null = null;
let dictIndexCache: DictIndex | null = null;
const dictChunkCache = new Map<number, Map<string, DictEntry>>();

/** Resolves `/data/...` respecting Vite's BASE_URL (supports both `/` and GitHub Pages `/kotodama-ii/`). */
export function resolveDataUrl(relativePath: string): string {
  const envBase =
    typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  const cleanBase = envBase.endsWith('/') ? envBase : `${envBase}/`;
  const cleanRel = relativePath.replace(/^\/+/, '');
  return `${cleanBase}data/${cleanRel}`;
}

async function fetchJson<T>(relativePath: string): Promise<T> {
  const url = resolveDataUrl(relativePath);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Falha ao carregar dataset offline: ${url} (HTTP ${res.status})`);
  }
  return (await res.json()) as T;
}

export async function loadManifest(): Promise<DatasetManifest> {
  if (!manifestCache) {
    manifestCache = await fetchJson<DatasetManifest>('manifest.json');
  }
  return manifestCache;
}

export async function loadRegions(): Promise<RegionDefinition[]> {
  if (!regionsCache) {
    const payload = await fetchJson<{ regions: RegionDefinition[] }>('regions.json');
    regionsCache = payload.regions;
  }
  return regionsCache;
}

export async function loadDictIndex(): Promise<DictIndex> {
  if (!dictIndexCache) {
    dictIndexCache = await fetchJson<DictIndex>('dict/index.json');
  }
  return dictIndexCache;
}

async function loadDictChunk(chunkIndex: number): Promise<Map<string, DictEntry>> {
  const cached = dictChunkCache.get(chunkIndex);
  if (cached) return cached;

  const index = await loadDictIndex();
  const meta = index.chunks[chunkIndex];
  if (!meta) {
    return new Map();
  }
  const entries = await fetchJson<DictEntry[]>(`dict/${meta.file}`);
  const map = new Map<string, DictEntry>();
  for (const entry of entries) {
    map.set(entry.id, entry);
  }
  dictChunkCache.set(chunkIndex, map);
  return map;
}

export const dataLoader: IDataLoader = {
  async loadVocab(level: JlptLevel): Promise<VocabEntry[]> {
    const cached = vocabCache.get(level);
    if (cached) return cached;
    const data = await fetchJson<VocabEntry[]>(`vocab-n${level}.json`);
    vocabCache.set(level, data);
    return data;
  },

  async loadKanji(level: JlptLevel): Promise<KanjiEntry[]> {
    const cached = kanjiCache.get(level);
    if (cached) return cached;
    const data = await fetchJson<KanjiEntry[]>(`kanji-n${level}.json`);
    kanjiCache.set(level, data);
    return data;
  },

  async loadSentences(level: JlptLevel): Promise<SentenceEntry[]> {
    const cached = sentenceCache.get(level);
    if (cached) return cached;
    const data = await fetchJson<SentenceEntry[]>(`sentences-n${level}.json`);
    sentenceCache.set(level, data);
    return data;
  },

  async loadVerbs(): Promise<VerbAdjEntry[]> {
    if (!verbsCache) {
      verbsCache = await fetchJson<VerbAdjEntry[]>('verbs.json');
    }
    return verbsCache;
  },

  async lookupDictionary(query: string): Promise<DictEntry[]> {
    const normalized = query.trim();
    if (!normalized) return [];
    const index = await loadDictIndex();
    const hits = index.lookup[normalized];
    if (!hits || hits.length === 0) return [];

    const uniqueChunkIds = Array.from(new Set(hits.map(([chunkIdx]) => chunkIdx)));
    await Promise.all(uniqueChunkIds.map((idx) => loadDictChunk(idx)));

    const results: DictEntry[] = [];
    const seenIds = new Set<string>();
    for (const [chunkIdx, entryId] of hits) {
      if (seenIds.has(entryId)) continue;
      const chunkMap = dictChunkCache.get(chunkIdx);
      const entry = chunkMap?.get(entryId);
      if (entry) {
        seenIds.add(entryId);
        results.push(entry);
      }
    }
    return results;
  },
};
