import type {
  MinedItemRecord,
  PlayerProfileRecord,
  QuarantinedItemRecord,
  SettingsRecord,
  SrsItemRecord,
} from '@/types/save';
import { db, type KotodamaDB } from './database';

export async function getProfile(database: KotodamaDB = db): Promise<PlayerProfileRecord | undefined> {
  return database.profile.get('main');
}

export async function getSettings(database: KotodamaDB = db): Promise<SettingsRecord | undefined> {
  return database.settings.get('main');
}

export async function updateSettings(
  patch: Partial<Omit<SettingsRecord, 'id'>>,
  database: KotodamaDB = db,
): Promise<void> {
  await database.settings.update('main', patch);
}

export async function upsertSrsItem(
  item: SrsItemRecord,
  database: KotodamaDB = db,
): Promise<void> {
  await database.srsItems.put(item);
}

export async function quarantineItem(
  record: QuarantinedItemRecord,
  database: KotodamaDB = db,
): Promise<void> {
  await database.quarantinedItems.put(record);
}

export async function exportQuarantineLogJson(database: KotodamaDB = db): Promise<string> {
  const items = await database.quarantinedItems.orderBy('createdAt').reverse().toArray();
  return JSON.stringify(
    {
      app: 'kotodama-ii',
      type: 'qa-quarantine-log',
      exportedAt: new Date().toISOString(),
      count: items.length,
      items,
    },
    null,
    2,
  );
}

export async function addMinedItem(
  item: MinedItemRecord,
  database: KotodamaDB = db,
): Promise<void> {
  const now = Date.now();
  await database.transaction('rw', [database.minedItems, database.srsItems], async () => {
    await database.minedItems.put(item);
    const srsId = `mined:${item.id}`;
    const existing = await database.srsItems.get(srsId);
    if (!existing) {
      await database.srsItems.put({
        id: srsId,
        kind: 'mined',
        itemId: item.id,
        regionId: 'mined',
        jlpt: 0,
        box: 0,
        masteryPct: 0,
        seen: true,
        introducedAt: now,
        correctCount: 0,
        wrongCount: 0,
        streak: 0,
        lapses: 0,
        lastReviewedAt: null,
        nextReviewAt: now,
      });
    }
  });
}
