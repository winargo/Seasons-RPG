/**
 * The database. With DATABASE_URL it uses your PostgreSQL. Without it, it keeps a small PostgreSQL
 * of its own in .data/ (PGlite), so the server runs with no setup. DATABASE_URL=memory keeps nothing.
 */
export interface Db {
  all<T>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Run a few statements as one: all of them happen, or none. */
  tx<T>(work: (db: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
  kind: 'postgres' | 'pglite';
}

const SCHEMA = `
create table if not exists accounts (
  id text primary key,
  name text,
  key text unique,
  pass text,
  created bigint not null
);
create table if not exists sessions (
  token text primary key,
  account text not null references accounts(id) on delete cascade,
  created bigint not null,
  seen bigint not null
);
create index if not exists sessions_account on sessions(account);
create table if not exists villages (
  account text primary key references accounts(id) on delete cascade,
  data jsonb not null,
  at bigint not null,
  trip jsonb,
  rev integer not null default 0
);`;

export async function openDb(url = process.env.DATABASE_URL, dir = process.env.DATA_DIR ?? '.data/pglite'): Promise<Db> {
  let db: Db;
  if (url && url !== 'memory') {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url, max: Number(process.env.DB_POOL ?? 10) });
    const on = (q: { query: (s: string, p?: unknown[]) => Promise<{ rows: unknown[] }> }): Db['all'] => async <T>(s: string, p?: unknown[]) => (await q.query(s, p)).rows as T[];
    db = {
      kind: 'postgres',
      all: on(pool),
      async tx(work) {
        const client = await pool.connect();
        try {
          await client.query('begin');
          const out = await work({ ...db, all: on(client), tx: (w) => w(db) });
          await client.query('commit');
          return out;
        } catch (e) { await client.query('rollback'); throw e; } finally { client.release(); }
      },
      close: () => pool.end(),
    };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const lite = url === 'memory' ? new PGlite() : new PGlite(dir);
    type Q = { query: (s: string, p?: unknown[]) => Promise<{ rows: unknown[] }> };
    const on = (q: Q): Db['all'] => async <T>(s: string, p?: unknown[]) => (await q.query(s, p)).rows as T[];
    db = {
      kind: 'pglite',
      all: on(lite),
      tx: (work) => lite.transaction((t) => work({ ...db, all: on(t as Q), tx: (w) => w(db) })),
      close: () => lite.close(),
    };
  }
  for (const statement of SCHEMA.split(';').map((s) => s.trim()).filter(Boolean)) await db.all(statement);
  return db;
}
