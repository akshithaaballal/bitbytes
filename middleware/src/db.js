import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');

export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS readers (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    preferences TEXT NOT NULL DEFAULT '{}'
  )`,
  `CREATE TABLE IF NOT EXISTS reader_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES readers(id) ON DELETE CASCADE,
    token_hash TEXT UNIQUE NOT NULL,
    family_id TEXT NOT NULL,
    is_revoked INTEGER NOT NULL DEFAULT 0,
    remember_me INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS reader_progress (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES readers(id) ON DELETE CASCADE,
    post_id TEXT NOT NULL,
    type TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    tz TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    created_at TEXT NOT NULL,
    UNIQUE(user_id, post_id, type)
  )`,
  `CREATE TABLE IF NOT EXISTS login_attempts (
    key TEXT PRIMARY KEY,
    failed_count INTEGER NOT NULL DEFAULT 0,
    locked_until TEXT,
    last_attempt TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON reader_sessions(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_family ON reader_sessions(family_id)`,
  `CREATE INDEX IF NOT EXISTS idx_progress_user ON reader_progress(user_id)`,
];

function isRemoteUrl(val) {
  return (
    typeof val === 'string' &&
    (val.startsWith('libsql://') || val.startsWith('https://') || val.startsWith('http://'))
  );
}

function toHttpEndpoint(rawUrl) {
  const normalized = rawUrl.trim().replace(/^libsql:\/\//i, 'https://').replace(/\/+$/, '');
  return `${normalized}/v2/pipeline`;
}

function encodeArg(val) {
  if (val === null || val === undefined) {
    return { type: 'null' };
  }
  if (typeof val === 'boolean') {
    return { type: 'integer', value: val ? '1' : '0' };
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { type: 'null' };
    return Number.isInteger(val)
      ? { type: 'integer', value: String(val) }
      : { type: 'float', value: val };
  }
  if (Buffer.isBuffer(val) || val instanceof Uint8Array) {
    return { type: 'blob', base64: Buffer.from(val).toString('base64') };
  }
  return { type: 'text', value: String(val) };
}

function decodeCell(cell) {
  if (!cell || cell.type === 'null') return null;
  if (cell.type === 'integer' || cell.type === 'float') return Number(cell.value);
  if (cell.type === 'blob') return Buffer.from(cell.base64 || '', 'base64');
  return cell.value ?? null;
}

function decodeRows(result) {
  const cols = Array.isArray(result?.cols) ? result.cols : [];
  const rawRows = Array.isArray(result?.rows) ? result.rows : [];
  return rawRows.map((row) => {
    const obj = {};
    for (let i = 0; i < cols.length; i++) {
      obj[cols[i].name] = decodeCell(row[i]);
    }
    return obj;
  });
}

async function ensureSchema(adapter) {
  for (const stmt of SCHEMA_STATEMENTS) {
    await adapter.run(stmt);
  }
  // Safe migration for databases created before remember_me existed on reader_sessions
  const cols = await adapter.all('PRAGMA table_info(reader_sessions)');
  if (!cols.some((c) => c.name === 'remember_me')) {
    await adapter.run('ALTER TABLE reader_sessions ADD COLUMN remember_me INTEGER NOT NULL DEFAULT 0');
  }
}

function createTursoAdapter(rawUrl, authToken) {
  const endpoint = toHttpEndpoint(rawUrl);

  async function executePipeline(stmts) {
    const requests = [
      { type: 'execute', stmt: { sql: 'PRAGMA foreign_keys = ON' } },
      ...stmts.map((s) => ({
        type: 'execute',
        stmt: s.args && s.args.length > 0
          ? { sql: s.sql, args: s.args.map(encodeArg) }
          : { sql: s.sql },
      })),
      { type: 'close' },
    ];

    const headers = { 'Content-Type': 'application/json' };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ requests }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Turso HTTP ${res.status}: ${body.slice(0, 200)}`);
    }

    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];
    const statementResults = results.slice(1, 1 + stmts.length);

    return statementResults.map((entry) => {
      if (entry?.type === 'error') {
        throw new Error(entry.error?.message || 'Turso SQL error');
      }
      return entry?.response?.result || {};
    });
  }

  return {
    async get(sql, ...params) {
      const [result] = await executePipeline([{ sql, args: params }]);
      const rows = decodeRows(result);
      return rows[0] || undefined;
    },
    async all(sql, ...params) {
      const [result] = await executePipeline([{ sql, args: params }]);
      return decodeRows(result);
    },
    async run(sql, ...params) {
      const [result] = await executePipeline([{ sql, args: params }]);
      return {
        changes: result?.affected_row_count ?? 0,
        lastInsertRowid: result?.last_insert_rowid ?? null,
      };
    },
    async exec(sql) {
      const stmts = String(sql)
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => ({ sql: s }));
      if (stmts.length > 0) {
        await executePipeline(stmts);
      }
    },
  };
}

async function createSqliteAdapter(resolvedPath) {
  const { DatabaseSync } = await import('node:sqlite');
  const dbDir = path.dirname(resolvedPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const sqlite = new DatabaseSync(resolvedPath);
  sqlite.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
  `);

  return {
    async get(sql, ...params) {
      return sqlite.prepare(sql).get(...params);
    },
    async all(sql, ...params) {
      return sqlite.prepare(sql).all(...params);
    },
    async run(sql, ...params) {
      return sqlite.prepare(sql).run(...params);
    },
    async exec(sql) {
      sqlite.exec(sql);
    },
    close() {
      sqlite.close();
    },
  };
}

export async function createDatabase(options = {}) {
  const tursoUrl = (
    options.tursoUrl ||
    process.env.TURSO_DATABASE_URL ||
    process.env.LIBSQL_URL ||
    (isRemoteUrl(process.env.DATABASE_URL) ? process.env.DATABASE_URL : '') ||
    (isRemoteUrl(process.env.DATABASE_PATH) ? process.env.DATABASE_PATH : '') ||
    ''
  ).trim();

  const tursoToken = (
    options.tursoToken ||
    process.env.TURSO_AUTH_TOKEN ||
    process.env.LIBSQL_AUTH_TOKEN ||
    process.env.DATABASE_AUTH_TOKEN ||
    ''
  ).trim();

  if (tursoUrl) {
    const adapter = createTursoAdapter(tursoUrl, tursoToken);
    await ensureSchema(adapter);
    return {
      db: adapter,
      info: { driver: 'turso-http', persistent: true },
    };
  }

  const rawPath = (
    options.dbPath ||
    (process.env.DATABASE_PATH && !isRemoteUrl(process.env.DATABASE_PATH) ? process.env.DATABASE_PATH : '') ||
    (process.env.RENDER_DISK_PATH ? path.join(process.env.RENDER_DISK_PATH, 'bitbytes.db') : '') ||
    path.join(DATA_DIR, 'bitbytes.db')
  );

  const defaultLocalPath = path.resolve(DATA_DIR, 'bitbytes.db');
  const resolvedPath = path.resolve(rawPath);
  const usingExternalDiskPath = resolvedPath !== defaultLocalPath || Boolean(process.env.RENDER_DISK_PATH);
  const isEphemeralRender = Boolean(process.env.RENDER) && !usingExternalDiskPath;

  const adapter = await createSqliteAdapter(resolvedPath);
  await ensureSchema(adapter);

  return {
    db: adapter,
    info: {
      driver: 'sqlite',
      persistent: !isEphemeralRender,
    },
  };
}

const instance = await createDatabase();

export const db = instance.db;
export const dbInfo = instance.info;

if (dbInfo.driver === 'turso-http') {
  console.log('[db] Connected to persistent Turso/libSQL HTTP database.');
} else if (!dbInfo.persistent) {
  console.warn(
    '[db] WARNING: Using ephemeral container storage on Render. Reader accounts and streaks will reset on redeploy/restart. Set TURSO_DATABASE_URL + TURSO_AUTH_TOKEN (or attach a Render persistent disk via DATABASE_PATH=/var/data/bitbytes.db).'
  );
}
