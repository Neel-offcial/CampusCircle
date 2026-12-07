import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import pg from 'pg';
import { CONFIG } from '../config/index.js';
import { COLLECTION_TABLES, getTableName } from './db.js';

dotenv.config();

const { Pool } = pg;
const DB_FILE = path.join(CONFIG.DATA_DIR, 'db.json');

async function migrateToNeon() {
  const connStr = process.env.DATABASE_URL;
  if (!connStr) {
    console.error('❌ DATABASE_URL is not set.');
    console.error('Usage: DATABASE_URL="postgresql://user:pass@ep-xxx.neon.tech/campuscircle?sslmode=require" npm --prefix server run migrate:neon');
    process.exit(1);
  }

  if (!fs.existsSync(DB_FILE)) {
    console.error(`❌ Local database file not found at ${DB_FILE}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(DB_FILE, 'utf-8');
  const localData = JSON.parse(raw);

  const isLocalHost = connStr.includes('localhost') || connStr.includes('127.0.0.1');
  const pool = new Pool({
    connectionString: connStr,
    ssl: isLocalHost ? false : { rejectUnauthorized: false }
  });

  console.log('🐘 Connecting to Neon PostgreSQL...');
  const client = await pool.connect();

  try {
    let totalMigrated = 0;

    // Ensure all standard tables exist even if currently empty in db.json
    for (const tableName of Object.values(COLLECTION_TABLES)) {
      await client.query(`
        CREATE TABLE IF NOT EXISTS "${tableName}" (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    }

    for (const [collectionName, records] of Object.entries(localData)) {
      if (!Array.isArray(records)) continue;
      const tableName = getTableName(collectionName);

      await client.query(`
        CREATE TABLE IF NOT EXISTS "${tableName}" (
          id TEXT PRIMARY KEY,
          data JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      let count = 0;
      for (const doc of records) {
        if (!doc || !doc._id) continue;
        const now = new Date().toISOString();
        await client.query(
          `INSERT INTO "${tableName}" (id, data, created_at, updated_at)
           VALUES ($1, $2::jsonb, $3::timestamptz, $4::timestamptz)
           ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
          [doc._id, JSON.stringify(doc), doc.createdAt || now, doc.updatedAt || now]
        );
        count++;
        totalMigrated++;
      }

      console.log(`  ✓ ${collectionName.padEnd(26)} -> ${tableName.padEnd(26)} (${count} records)`);
    }

    console.log(`\n🎉 Migration complete! ${totalMigrated} total records synced to Neon PostgreSQL.`);
  } finally {
    client.release();
    await pool.end();
  }
}

migrateToNeon().catch((err) => {
  console.error('❌ Neon migration failed:', err);
  process.exit(1);
});
