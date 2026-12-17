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
  marketplaceConversations: 'marketplace_conversations',
  timetables: 'timetables',
  notifications: 'notifications',
  timetableRequests: 'timetable_requests',
  confessionReports: 'confession_reports',
  confessionSuspensions: 'confession_suspensions',
  confessionAuditLogs: 'confession_audit_logs',
  siteAnalytics: 'site_analytics'
};

function createEmptySchema() {
  return Object.fromEntries(Object.keys(COLLECTION_TABLES).map((k) => [k, []]));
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

function setNestedObject(dotPath, value) {
  const parts = dotPath.split('.');
  const root = {};
  let curr = root;
  for (let i = 0; i < parts.length - 1; i++) {
    curr[parts[i]] = {};
    curr = curr[parts[i]];
  }
  curr[parts[parts.length - 1]] = value;
  return root;
}

function buildJsonPathExpr(dotPath, params) {
  const parts = dotPath.split('.');
  const placeholders = parts.map((p) => {
    params.push(p);
    return `$${params.length}`;
  });
  return `jsonb_extract_path_text(data, ${placeholders.join(', ')})`;
}

function buildWhereClause(filter = {}, startParamIndex = 1) {
  const clauses = [];
  const params = [];

  const nextIdx = () => startParamIndex + params.length;

  for (const [key, val] of Object.entries(filter)) {
    if (val === undefined) continue;

    if (key === '_id') {
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        if ('$in' in val) {
          if (!Array.isArray(val.$in) || val.$in.length === 0) {
            clauses.push('FALSE');
          } else {
            params.push(val.$in.map(String));
            clauses.push(`id = ANY($${startParamIndex + params.length - 1}::text[])`);
          }
        } else if ('$nin' in val) {
          if (Array.isArray(val.$nin) && val.$nin.length > 0) {
            params.push(val.$nin.map(String));
            clauses.push(`NOT (id = ANY($${startParamIndex + params.length - 1}::text[]))`);
          }
        } else if ('$ne' in val) {
          params.push(String(val.$ne));
          clauses.push(`id <> $${startParamIndex + params.length - 1}`);
        }
      } else {
        params.push(String(val));
        clauses.push(`id = $${startParamIndex + params.length - 1}`);
      }
      continue;
    }

    if (val && typeof val === 'object' && !Array.isArray(val)) {
      const expr = buildJsonPathExpr(key, params);

      if ('$in' in val) {
        if (!Array.isArray(val.$in) || val.$in.length === 0) {
          clauses.push('FALSE');
        } else {
          params.push(val.$in.map(String));
          clauses.push(`${expr} = ANY($${startParamIndex + params.length - 1}::text[])`);
        }
      } else if ('$nin' in val) {
        if (Array.isArray(val.$nin) && val.$nin.length > 0) {
          params.push(val.$nin.map(String));
          clauses.push(`(${expr} IS NULL OR NOT (${expr} = ANY($${startParamIndex + params.length - 1}::text[])))`);
        }
      } else if ('$ne' in val) {
        if (val.$ne === null) {
          clauses.push(`${expr} IS NOT NULL`);
        } else {
          params.push(String(val.$ne));
          clauses.push(`${expr} IS DISTINCT FROM $${startParamIndex + params.length - 1}`);
        }
      } else if ('$regex' in val) {
        const pattern = val.$regex instanceof RegExp ? val.$regex.source : String(val.$regex);
        const caseInsensitive = !val.$options || String(val.$options).includes('i');
        params.push(pattern);
        clauses.push(`COALESCE(${expr}, '') ${caseInsensitive ? '~*' : '~'} $${startParamIndex + params.length - 1}`);
      } else if ('$gt' in val) {
        if (typeof val.$gt === 'number') {
          params.push(val.$gt);
          clauses.push(`NULLIF(${expr}, '')::numeric > $${startParamIndex + params.length - 1}`);
        } else {
          params.push(String(val.$gt));
          clauses.push(`${expr} > $${startParamIndex + params.length - 1}`);
        }
      } else if ('$gte' in val) {
        if (typeof val.$gte === 'number') {
          params.push(val.$gte);
          clauses.push(`NULLIF(${expr}, '')::numeric >= $${startParamIndex + params.length - 1}`);
        } else {
          params.push(String(val.$gte));
          clauses.push(`${expr} >= $${startParamIndex + params.length - 1}`);
        }
      } else if ('$lt' in val) {
        if (typeof val.$lt === 'number') {
          params.push(val.$lt);
          clauses.push(`NULLIF(${expr}, '')::numeric < $${startParamIndex + params.length - 1}`);
        } else {
          params.push(String(val.$lt));
          clauses.push(`${expr} < $${startParamIndex + params.length - 1}`);
        }
      } else if ('$lte' in val) {
        if (typeof val.$lte === 'number') {
          params.push(val.$lte);
          clauses.push(`NULLIF(${expr}, '')::numeric <= $${startParamIndex + params.length - 1}`);
        } else {
          params.push(String(val.$lte));
          clauses.push(`${expr} <= $${startParamIndex + params.length - 1}`);
        }
      }
    } else if (val === null) {
      const expr = buildJsonPathExpr(key, params);
      clauses.push(`${expr} IS NULL`);
    } else {
      // Exact equality: use GIN-indexed JSONB containment operator
      const containment = key.includes('.') ? setNestedObject(key, val) : { [key]: val };
      params.push(JSON.stringify(containment));
      clauses.push(`data @> $${nextIdx() - 1}::jsonb`);
    }
  }

  return {
    whereSql: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '',
    params
  };
}

function buildOrderClause(sortObj) {
  if (!sortObj || typeof sortObj !== 'object') return '';
  const parts = [];
  for (const [field, dir] of Object.entries(sortObj)) {
    if (!/^[a-zA-Z0-9_]+$/.test(field)) continue;
    const order = dir === -1 || String(dir).toLowerCase() === 'desc' ? 'DESC' : 'ASC';
    if (field === 'createdAt') {
      parts.push(`created_at ${order}`);
    } else if (field === 'updatedAt') {
      parts.push(`updated_at ${order}`);
    } else if (field === '_id') {
      parts.push(`id ${order}`);
    } else {
      parts.push(`data->>'${field}' ${order} NULLS LAST`);
    }
  }
  return parts.length > 0 ? `ORDER BY ${parts.join(', ')}` : '';
}

class AsyncPostgresDatabase {
  constructor() {
    this.data = createEmptySchema();
    this.pool = null;
    this.isPostgres = Boolean(process.env.DATABASE_URL);
    this.initialized = false;
    this.initPromise = null;
    this.ensuredTables = new Set();
    this.userByIdCache = new Map();
    this.USER_CACHE_TTL_MS = 45000;

    if (!this.isPostgres) {
      this.loadLocalJson();
      this.initialized = true;
    }
  }

  getCachedUser(id) {
    if (!id) return null;
    const entry = this.userByIdCache.get(String(id));
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.userByIdCache.delete(String(id));
      return null;
    }
    return JSON.parse(JSON.stringify(entry.doc));
  }

  setCachedUser(doc) {
    if (!doc?._id) return;
    if (this.userByIdCache.size > 2000) {
      this.userByIdCache.clear();
    }
    this.userByIdCache.set(String(doc._id), {
      doc: JSON.parse(JSON.stringify(doc)),
      expiresAt: Date.now() + this.USER_CACHE_TTL_MS
    });
  }

  invalidateUserCache(id) {
    if (!id) {
      this.userByIdCache.clear();
      return;
    }
    this.userByIdCache.delete(String(id));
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
    let extraIndexes = '';
    if (tableName === 'users') {
      extraIndexes = `
        CREATE INDEX IF NOT EXISTS "idx_users_username" ON "users" ((data->>'username'));
        CREATE INDEX IF NOT EXISTS "idx_users_email" ON "users" ((data->>'email'));
      `;
    } else if (tableName === 'memberships') {
      extraIndexes = `
        CREATE INDEX IF NOT EXISTS "idx_memberships_userid" ON "memberships" ((data->>'userId'));
        CREATE INDEX IF NOT EXISTS "idx_memberships_groupid" ON "memberships" ((data->>'groupId'));
      `;
    } else if (tableName === 'assignments') {
      extraIndexes = `
        CREATE INDEX IF NOT EXISTS "idx_assignments_groupid" ON "assignments" ((data->>'groupId'));
      `;
    } else if (tableName === 'notifications') {
      extraIndexes = `
        CREATE INDEX IF NOT EXISTS "idx_notifications_userid" ON "notifications" ((data->>'userId'));
      `;
    } else if (tableName === 'event_rsvps') {
      extraIndexes = `
        CREATE INDEX IF NOT EXISTS "idx_event_rsvps_userid" ON "event_rsvps" ((data->>'userId'));
        CREATE INDEX IF NOT EXISTS "idx_event_rsvps_eventid" ON "event_rsvps" ((data->>'eventId'));
      `;
    }

    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS "${tableName}" (
        id TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS "idx_${tableName}_data_gin" ON "${tableName}" USING GIN (data);
      CREATE INDEX IF NOT EXISTS "idx_${tableName}_created" ON "${tableName}" (created_at DESC);
      ${extraIndexes}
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
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const connStr = process.env.DATABASE_URL;
      const isLocalHost = connStr.includes('localhost') || connStr.includes('127.0.0.1');

      this.pool = new Pool({
        connectionString: connStr,
        ssl: isLocalHost ? false : { rejectUnauthorized: false },
        max: 15,
        idleTimeoutMillis: 60000,
        connectionTimeoutMillis: 15000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000
      });

      const allTables = Object.values(COLLECTION_TABLES);
      const existingRes = await this.pool.query(
        `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`
      );
      const existingSet = new Set(existingRes.rows.map((r) => r.tablename));

      const missingTables = [];
      for (const tableName of allTables) {
        if (existingSet.has(tableName)) {
          this.ensuredTables.add(tableName);
        } else {
          missingTables.push(tableName);
        }
      }

      if (missingTables.length > 0) {
        await Promise.all(missingTables.map((t) => this.ensureTable(t)));
      }

      this.initialized = true;
      console.log(
        `🐘 Connected to Neon PostgreSQL (direct awaited SQL across ${Object.keys(COLLECTION_TABLES).length} indexed tables)`
      );
    })();

    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  async flush() {
    // All writes are directly awaited against Postgres
    return Promise.resolve();
  }

  async close() {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
      this.initialized = false;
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

  async find(collectionName, filter = {}, options = {}) {
    if (this.isPostgres) {
      if (!this.initialized) await this.init();
      const tableName = getTableName(collectionName);
      await this.ensureTable(tableName);

      const { whereSql, params } = buildWhereClause(filter);
      const orderSql = buildOrderClause(options.sort) || 'ORDER BY created_at ASC';
      let limitSql = '';

      if (options.limit) {
        params.push(Number(options.limit));
        limitSql += ` LIMIT $${params.length}`;
      }
      if (options.skip) {
        params.push(Number(options.skip));
        limitSql += ` OFFSET $${params.length}`;
      }

      const sql = `SELECT data FROM "${tableName}" ${whereSql} ${orderSql}${limitSql}`;
      const res = await this.pool.query(sql, params);
      return res.rows.map((r) => r.data);
    }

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

    if (options.skip) results = results.slice(options.skip);
    if (options.limit) results = results.slice(0, options.limit);

    return JSON.parse(JSON.stringify(results));
  }

  async findOne(collectionName, filter = {}) {
    if (this.isPostgres) {
      const rows = await this.find(collectionName, filter, { limit: 1 });
      return rows[0] || null;
    }

    const col = this.getCollection(collectionName);
    const item = col.find((entry) => this.matchesFilter(entry, filter));
    return item ? JSON.parse(JSON.stringify(item)) : null;
  }

  async findById(collectionName, id) {
    if (!id) return null;
    if (collectionName === 'users') {
      const cached = this.getCachedUser(id);
      if (cached) return cached;
    }

    if (this.isPostgres) {
      if (!this.initialized) await this.init();
      const tableName = getTableName(collectionName);
      await this.ensureTable(tableName);
      const res = await this.pool.query(
        `SELECT data FROM "${tableName}" WHERE id = $1 LIMIT 1`,
        [String(id)]
      );
      const doc = res.rows[0]?.data || null;
      if (collectionName === 'users' && doc) {
        this.setCachedUser(doc);
      }
      return doc ? JSON.parse(JSON.stringify(doc)) : null;
    }

    const doc = await this.findOne(collectionName, { _id: id });
    if (collectionName === 'users' && doc) {
      this.setCachedUser(doc);
    }
    return doc;
  }

  async insertOne(collectionName, item) {
    const now = new Date().toISOString();
    const doc = {
      _id: item._id || uuidv4(),
      createdAt: item.createdAt || now,
      updatedAt: item.updatedAt || now,
      ...item
    };

    if (this.isPostgres) {
      if (!this.initialized) await this.init();
      const tableName = getTableName(collectionName);
      await this.ensureTable(tableName);

      await this.pool.query(
        `INSERT INTO "${tableName}" (id, data, created_at, updated_at)
         VALUES ($1, $2::jsonb, $3::timestamptz, $4::timestamptz)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
        [doc._id, JSON.stringify(doc), doc.createdAt || now, doc.updatedAt || now]
      );
      if (collectionName === 'users') this.setCachedUser(doc);
      return JSON.parse(JSON.stringify(doc));
    }

    const col = this.getCollection(collectionName);
    col.push(doc);
    this.saveLocalJson();
    if (collectionName === 'users') this.setCachedUser(doc);
    return JSON.parse(JSON.stringify(doc));
  }

  async insertMany(collectionName, items = []) {
    if (!items || items.length === 0) return [];
    const now = new Date().toISOString();
    const created = items.map((item) => ({
      _id: item._id || uuidv4(),
      createdAt: item.createdAt || now,
      updatedAt: item.updatedAt || now,
      ...item
    }));

    if (this.isPostgres) {
      if (!this.initialized) await this.init();
      const tableName = getTableName(collectionName);
      await this.ensureTable(tableName);

      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        for (const doc of created) {
          await client.query(
            `INSERT INTO "${tableName}" (id, data, created_at, updated_at)
             VALUES ($1, $2::jsonb, $3::timestamptz, $4::timestamptz)
             ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
            [doc._id, JSON.stringify(doc), doc.createdAt || now, doc.updatedAt || now]
          );
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
      return JSON.parse(JSON.stringify(created));
    }

    const col = this.getCollection(collectionName);
    col.push(...created);
    this.saveLocalJson();
    return JSON.parse(JSON.stringify(created));
  }

  async updateOne(collectionName, filter = {}, update = {}) {
    if (this.isPostgres) {
      if (!this.initialized) await this.init();
      const tableName = getTableName(collectionName);
      await this.ensureTable(tableName);

      const current = await this.findOne(collectionName, filter);
      if (!current) return null;

      const updatedAt = new Date().toISOString();
      const updated = {
        ...current,
        ...update,
        _id: current._id,
        updatedAt
      };

      await this.pool.query(
        `UPDATE "${tableName}" SET data = $1::jsonb, updated_at = $2::timestamptz WHERE id = $3`,
        [JSON.stringify(updated), updatedAt, current._id]
      );

      if (collectionName === 'users') this.setCachedUser(updated);
      return JSON.parse(JSON.stringify(updated));
    }

    const col = this.getCollection(collectionName);
    const idx = col.findIndex((item) => this.matchesFilter(item, filter));
    if (idx === -1) return null;

    const current = col[idx];
    const updated = {
      ...current,
      ...update,
      _id: current._id,
      updatedAt: new Date().toISOString()
    };
    col[idx] = updated;
    this.saveLocalJson();
    if (collectionName === 'users') this.setCachedUser(updated);
    return JSON.parse(JSON.stringify(updated));
  }

  async updateById(collectionName, id, update = {}) {
    if (!id) return null;
    return this.updateOne(collectionName, { _id: id }, update);
  }

  async deleteOne(collectionName, filter = {}) {
    if (this.isPostgres) {
      if (!this.initialized) await this.init();
      const tableName = getTableName(collectionName);
      await this.ensureTable(tableName);

      const { whereSql, params } = buildWhereClause(filter);
      const sql = `DELETE FROM "${tableName}" WHERE id IN (SELECT id FROM "${tableName}" ${whereSql} LIMIT 1)`;
      const res = await this.pool.query(sql, params);
      if (collectionName === 'users') {
        this.invalidateUserCache(filter._id);
      }
      return res.rowCount > 0;
    }

    const col = this.getCollection(collectionName);
    const idx = col.findIndex((item) => this.matchesFilter(item, filter));
    if (idx === -1) return false;
    const removed = col[idx];
    col.splice(idx, 1);
    this.saveLocalJson();
    if (collectionName === 'users') this.invalidateUserCache(removed?._id);
    return true;
  }

  async deleteById(collectionName, id) {
    if (!id) return false;
    return this.deleteOne(collectionName, { _id: id });
  }

  async deleteMany(collectionName, filter = {}) {
    if (this.isPostgres) {
      if (!this.initialized) await this.init();
      const tableName = getTableName(collectionName);
      await this.ensureTable(tableName);

      const { whereSql, params } = buildWhereClause(filter);
      const sql = `DELETE FROM "${tableName}" ${whereSql}`;
      const res = await this.pool.query(sql, params);
      if (collectionName === 'users') this.invalidateUserCache(null);
      return res.rowCount || 0;
    }

    const col = this.getCollection(collectionName);
    const initialLen = col.length;
    this.data[collectionName] = col.filter((item) => !this.matchesFilter(item, filter));
    this.saveLocalJson();
    if (collectionName === 'users') this.invalidateUserCache(null);
    return initialLen - this.data[collectionName].length;
  }

  async countDocuments(collectionName, filter = {}) {
    if (this.isPostgres) {
      if (!this.initialized) await this.init();
      const tableName = getTableName(collectionName);
      await this.ensureTable(tableName);

      const { whereSql, params } = buildWhereClause(filter);
      const res = await this.pool.query(`SELECT COUNT(*)::int AS cnt FROM "${tableName}" ${whereSql}`, params);
      return res.rows[0]?.cnt || 0;
    }

    const rows = await this.find(collectionName, filter);
    return rows.length;
  }
}

export const db = new AsyncPostgresDatabase();
