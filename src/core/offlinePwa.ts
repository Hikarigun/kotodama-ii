import { loadDictIndex, resolveDataUrl } from '@/core/dataLoader';

export const DATASET_CACHE_NAME = 'kotodama-datasets-v1';

const CORE_DATASET_FILES = [
  'manifest.json',
  'regions.json',
  'verbs.json',
  'vocab-n5.json',
  'vocab-n4.json',
  'vocab-n3.json',
  'kanji-n5.json',
  'kanji-n4.json',
  'kanji-n3.json',
  'sentences-n5.json',
  'sentences-n4.json',
  'sentences-n3.json',
  'dict/index.json',
];

export interface OfflineSyncProgress {
  done: number;
  total: number;
  currentFile: string;
}

export interface OfflineCacheStatus {
  supported: boolean;
  cachedCount: number;
  totalExpected: number;
  fullyCached: boolean;
}

/**
 * Checks how many of KOTODAMA II's offline datasets (N5–N3 + 20 lazy JMdict chunks)
 * are already stored in the browser Cache API for 100% offline / airplane-mode play.
 */
export async function getOfflineCacheStatus(): Promise<OfflineCacheStatus> {
  const totalExpected = CORE_DATASET_FILES.length + 20;
  if (typeof caches === 'undefined') {
    return { supported: false, cachedCount: 0, totalExpected, fullyCached: false };
  }
  try {
    const cache = await caches.open(DATASET_CACHE_NAME);
    const keys = await cache.keys();
    const cachedCount = keys.length;
    return {
      supported: true,
      cachedCount,
      totalExpected,
      fullyCached: cachedCount >= totalExpected,
    };
  } catch {
    return { supported: false, cachedCount: 0, totalExpected, fullyCached: false };
  }
}

/**
 * Pre-warms every campaign dataset AND all 20 lazy JMdict chunks into Cache Storage
 * in small concurrent batches so the user can study 100% offline anywhere.
 */
export async function warmAllOfflineDatasets(
  onProgress?: (p: OfflineSyncProgress) => void,
): Promise<{ cached: number; total: number }> {
  const files = [...CORE_DATASET_FILES];
  try {
    const idx = await loadDictIndex();
    for (const chunk of idx.chunks) {
      files.push(`dict/${chunk.file}`);
    }
  } catch {
    for (let i = 0; i < 20; i++) {
      files.push(`dict/chunk-${String(i).padStart(2, '0')}.json`);
    }
  }

  const total = files.length;
  let done = 0;
  const cache = typeof caches !== 'undefined' ? await caches.open(DATASET_CACHE_NAME) : null;

  // Fetch in modest batches of 4 to stay responsive
  for (let i = 0; i < files.length; i += 4) {
    const batch = files.slice(i, i + 4);
    await Promise.all(
      batch.map(async (rel) => {
        const url = resolveDataUrl(rel);
        try {
          if (cache) {
            const existing = await cache.match(url);
            if (!existing) {
              const res = await fetch(url);
              if (res.ok) await cache.put(url, res.clone());
            }
          } else {
            await fetch(url);
          }
        } finally {
          done += 1;
          onProgress?.({ done, total, currentFile: rel });
        }
      }),
    );
  }

  return { cached: done, total };
}
