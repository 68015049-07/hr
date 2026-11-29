import { MongoClient, type Collection } from 'mongodb';
import { createEmptyDb } from './seed';
import type { Db } from './types';
import initialData from '../../data/db.json';

// ใช้เฉพาะฝั่งเซิร์ฟเวอร์ (API routes)
const DB_NAME = process.env.DB_NAME || 'app';
const DOC_ID = 'main';

type StateDoc = Db & { _id: string };

const g = globalThis as unknown as { _conn?: Promise<MongoClient> };

async function col(): Promise<Collection<StateDoc>> {
  const uri = process.env.DATABASE_URL;
  if (!uri) throw new Error('Database not configured');
  if (!g._conn) g._conn = new MongoClient(uri).connect();
  const client = await g._conn;
  return client.db(DB_NAME).collection<StateDoc>(process.env.DB_COLLECTION || 'state');
}

export async function load(): Promise<Db> {
  const c = await col();
  const doc = await c.findOne({ _id: DOC_ID });
  if (doc) {
    const { _id, ...db } = doc;
    void _id;
    return db as Db;
  }
  // ครั้งแรก: ใช้ข้อมูลจาก data/db.json เป็นค่าเริ่มต้น
  const seed = ((initialData as unknown as Db)?.accounts ? (initialData as unknown as Db) : createEmptyDb());
  await c.updateOne({ _id: DOC_ID }, { $setOnInsert: { ...seed, _id: DOC_ID } }, { upsert: true });
  return seed;
}

// บันทึกเฉพาะเมื่อ rev ในฐานข้อมูลยังเป็นค่าเดิม (กันสองคนบันทึกทับกัน)
export async function save(db: Db, prevRev?: number): Promise<boolean> {
  const c = await col();
  const filter = prevRev === undefined ? { _id: DOC_ID } : { _id: DOC_ID, rev: prevRev };
  const r = await c.replaceOne(filter, { ...db, _id: DOC_ID }, { upsert: prevRev === undefined });
  return r.matchedCount > 0 || r.upsertedCount > 0;
}

export const stripPasswords = (db: Db): Db => ({
  ...db,
  accounts: db.accounts.map((a) => ({ ...a, password: '' })),
});
