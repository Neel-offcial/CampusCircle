import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import pg from 'pg';
import { CONFIG } from '../config/index.js';

const { Pool } = pg;
const DB_FILE = path.join(CONFIG.DATA_DIR, 'db.json');

export const COLLECTION_TABLES = {
  users: 'users',
  groups: 'groups',
  memberships: 'memberships',
  messages: 'messages',
  assignments: 'assignments',
  announcements: 'announcements',
  confessions: 'confessions',
  personalCompletions: 'personal_completions',
  attendanceRecords: 'attendance_records',
  gpaProfiles: 'gpa_profiles',
  crApplications: 'cr_applications',
  academicDocuments: 'academic_documents',
  examSchedules: 'exam_schedules',
  pushSubscriptions: 'push_subscriptions',
  sentAlerts: 'sent_alerts',
  group_files: 'group_files',
  events: 'events',
  pulses: 'pulses',
  feedPosts: 'feed_posts',
  marketplaceListings: 'marketplace_listings',
  eventRsvps: 'event_rsvps',
  marketplaceConversations: 'marketplace_conversations'
};

const INITIAL_SCHEMA = Object.fromEntries(
  Object.keys(COLLECTION_TABLES).map((k) => [k, []])
);

function createEmptySchema() {
  return Object.fromEntries(Object.keys(INITIAL_SCHEMA).map((k) => [k, []]));
}

export function getTableName(collectionName) {
  if (COLLECTION_TABLES[collectionName]) {
    return COLLECTION_TABLES[collectionName];
  }
  const snake = String(collectionName)
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_');
  if (!/^[a-z][a-z0-9_]*$/.test(snake)) {
    throw new Error(`Invalid collection name: ${collectionName}`);
  }
  return snake;
}

function getNestedValue(obj, dotPath) {
  if (!dotPath.includes('.')) return obj?.[dotPath];
  return dotPath.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);
}

class HybridDatabase {
  constructor() {
    this.data = createEmptySchema();
    this.pool = null;
    this.isPostgres = Boolean(process.env.DATABASE_URL);
    this.initialized = false;
    this.ensuredTables = new Set();
    this.writeQueue = Promise.resolve();

    // Load local JSON immediately if running without DATABASE_URL
    if (!this.isPostgres) {
      this.loadLocalJson();
      this.initialized = true;
    }
  }

  loadLocalJson() {
    try {
      if (!fs.existsSync(CONFIG.DATA_DIR)) {
        fs.mkdirSync(CONFIG.DATA_DIR, { recursive: true });
      }

      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        this.data = { ...createEmptySchema(), ...JSON.parse(raw) };
      } else {
        this.saveLocalJson();
      }
    } catch (err) {
      console.error('[DB] Failed to load db.json, using in-memory state:', err);
      this.data = createEmptySchema();
    }
  }

  saveLocalJson() {
    try {
      if (!fs.existsSync(CONFIG.DATA_DIR)) {
        fs.mkdirSync(CONFIG.DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('[DB] Error writing to db.json:', err);
    }
  }

  async ensureTable(tableName) {
    if (!this.pool || this.ensuredTables.has(tableName)) return;
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS "${tableName}" (
        id TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    this.ensuredTables.add(tableName);
  }

  async init() {
    this.isPostgres = Boolean(process.env.DATABASE_URL);
    if (!this.isPostgres) {
      if (!this.initialized) {
        this.loadLocalJson();
        this.initialized = true;
      }
      return;
    }

    if (this.initialized && this.pool) return;

    const connStr = process.env.DATABASE_URL;
    const isLocalHost = connStr.includes('localhost') || connStr.includes('127.0.0.1');

    this.pool = new Pool({
      connectionString: connStr,
      ssl: isLocalHost ? false : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 15000
    });

    this.data = createEmptySchema();
    let totalRecords = 0;

    for (const [collectionName, tableName] of Object.entries(COLLECTION_TABLES)) {
      await this.ensureTable(tableName);
      const res = await this.pool.query(`SELECT data FROM "${tableName}" ORDER BY created_at ASC`);
      this.data[collectionName] = res.rows.map((r) => r.data);
      totalRecords += res.rows.length;
    }

    this.initialized = true;
    console.log(
      `🐘 Connected to Neon PostgreSQL (${totalRecords} records loaded across ${Object.keys(COLLECTION_TABLES).length} tables)`
    );
  }

  enqueueSql(task) {
    if (!this.isPostgres || !this.pool) return;
    this.writeQueue = this.writeQueue
      .then(() => task())
      .catch((err) => {
        console.error('[Neon DB] Write sync error:', err.message);
      });
  }

  async flush() {
    await this.writeQueue;
  }

  async close() {
    await this.flush();
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
      this.initialized = false;
    }
  }

  save() {
    if (!this.isPostgres) {
      this.saveLocalJson();
    }
  }

  getCollection(name) {
    if (!this.data[name]) {
      this.data[name] = [];
    }
    return this.data[name];
  }

  matchesFilter(item, filter = {}) {
    for (const [key, val] of Object.entries(filter)) {
      const itemVal = getNestedValue(item, key);
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        if ('$in' in val) {
          if (!val.$in.includes(itemVal)) return false;
        } else if ('$nin' in val) {
          if (val.$nin.includes(itemVal)) return false;
        } else if ('$ne' in val) {
          if (itemVal === val.$ne) return false;
        } else if ('$regex' in val) {
          const reg = new RegExp(val.$regex, val.$options || 'i');
          if (!reg.test(String(itemVal || ''))) return false;
        } else if ('$gt' in val) {
          if (!(itemVal > val.$gt)) return false;
        } else if ('$gte' in val) {
          if (!(itemVal >= val.$gte)) return false;
        } else if ('$lt' in val) {
          if (!(itemVal < val.$lt)) return false;
        } else if ('$lte' in val) {
          if (!(itemVal <= val.$lte)) return false;
        }
      } else {
        if (itemVal !== val) return false;
      }
    }
    return true;
  }

  find(collectionName, filter = {}, options = {}) {
    const col = this.getCollection(collectionName);
    let results = col.filter((item) => this.matchesFilter(item, filter));

    if (options.sort) {
      const [sortField, sortOrder] = Object.entries(options.sort)[0] || [];
      if (sortField) {
        results.sort((a, b) => {
          const va = a[sortField];
          const vb = b[sortField];
          if (va < vb) return sortOrder === -1 ? 1 : -1;
          if (va > vb) return sortOrder === -1 ? -1 : 1;
          return 0;
        });
      }
    }

    if (options.skip) {
      results = results.slice(options.skip);
    }

    if (options.limit) {
      results = results.slice(0, options.limit);
    }

    return JSON.parse(JSON.stringify(results));
  }

  findOne(collectionName, filter = {}) {
    const col = this.getCollection(collectionName);
    const item = col.find((entry) => this.matchesFilter(entry, filter));
    return item ? JSON.parse(JSON.stringify(item)) : null;
  }

  findById(collectionName, id) {
    return this.findOne(collectionName, { _id: id });
  }

  insertOne(collectionName, item) {
    const col = this.getCollection(collectionName);
    const now = new Date().toISOString();
    const doc = {
      _id: item._id || uuidv4(),
      createdAt: item.createdAt || now,
      updatedAt: item.updatedAt || now,
      ...item
    };
    col.push(doc);
    this.save();

    if (this.isPostgres) {
      const snapshot = JSON.parse(JSON.stringify(doc));
      const tableName = getTableName(collectionName);
      this.enqueueSql(async () => {
        await this.ensureTable(tableName);
        await this.pool.query(
          `INSERT INTO "${tableName}" (id, data, created_at, updated_at)
           VALUES ($1, $2::jsonb, $3::timestamptz, $4::timestamptz)
           ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
          [snapshot._id, JSON.stringify(snapshot), snapshot.createdAt || now, snapshot.updatedAt || now]
        );
      });
    }

    return JSON.parse(JSON.stringify(doc));
  }

  insertMany(collectionName, items = []) {
    const col = this.getCollection(collectionName);
    const now = new Date().toISOString();
    const created = items.map((item) => ({
      _id: item._id || uuidv4(),
      createdAt: item.createdAt || now,
      updatedAt: item.updatedAt || now,
      ...item
    }));
    col.push(...created);
    this.save();

    if (this.isPostgres && created.length > 0) {
      const snapshots = JSON.parse(JSON.stringify(created));
      const tableName = getTableName(collectionName);
      this.enqueueSql(async () => {
        await this.ensureTable(tableName);
        for (const doc of snapshots) {
          await this.pool.query(
            `INSERT INTO "${tableName}" (id, data, created_at, updated_at)
             VALUES ($1, $2::jsonb, $3::timestamptz, $4::timestamptz)
             ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
            [doc._id, JSON.stringify(doc), doc.createdAt || now, doc.updatedAt || now]
          );
        }
      });
    }

    return JSON.parse(JSON.stringify(created));
  }

  updateOne(collectionName, filter = {}, update = {}) {
    const col = this.getCollection(collectionName);
    const idx = col.findIndex((item) => this.matchesFilter(item, filter));
    if (idx === -1) return null;

    const current = col[idx];
    const updatedAt = new Date().toISOString();
    const updated = {
      ...current,
      ...update,
      _id: current._id, // preserve id
      updatedAt
    };
    col[idx] = updated;
    this.save();

    if (this.isPostgres) {
      const snapshot = JSON.parse(JSON.stringify(updated));
      const tableName = getTableName(collectionName);
      this.enqueueSql(async () => {
        await this.ensureTable(tableName);
        await this.pool.query(
          `INSERT INTO "${tableName}" (id, data, created_at, updated_at)
           VALUES ($1, $2::jsonb, $3::timestamptz, $4::timestamptz)
           ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
          [snapshot._id, JSON.stringify(snapshot), snapshot.createdAt || updatedAt, updatedAt]
        );
      });
    }

    return JSON.parse(JSON.stringify(updated));
  }

  updateById(collectionName, id, update = {}) {
    return this.updateOne(collectionName, { _id: id }, update);
  }

  deleteOne(collectionName, filter = {}) {
    const col = this.getCollection(collectionName);
    const idx = col.findIndex((item) => this.matchesFilter(item, filter));
    if (idx === -1) return false;

    const removed = col[idx];
    col.splice(idx, 1);
    this.save();

    if (this.isPostgres && removed?._id) {
      const tableName = getTableName(collectionName);
      const id = removed._id;
      this.enqueueSql(async () => {
        await this.ensureTable(tableName);
        await this.pool.query(`DELETE FROM "${tableName}" WHERE id = $1`, [id]);
      });
    }

    return true;
  }

  deleteById(collectionName, id) {
    return this.deleteOne(collectionName, { _id: id });
  }

  deleteMany(collectionName, filter = {}) {
    const col = this.getCollection(collectionName);
    const toRemove = [];
    const remaining = [];
    for (const item of col) {
      if (this.matchesFilter(item, filter)) {
        toRemove.push(item._id);
      } else {
        remaining.push(item);
      }
    }
    this.data[collectionName] = remaining;
    this.save();

    if (this.isPostgres && toRemove.length > 0) {
      const tableName = getTableName(collectionName);
      this.enqueueSql(async () => {
        await this.ensureTable(tableName);
        await this.pool.query(`DELETE FROM "${tableName}" WHERE id = ANY($1::text[])`, [toRemove]);
      });
    }

    return toRemove.length;
  }

  countDocuments(collectionName, filter = {}) {
    return this.find(collectionName, filter).length;
  }
}

export const db = new HybridDatabase();
