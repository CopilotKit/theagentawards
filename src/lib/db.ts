// The ballot database. With DATABASE_URL set it is that Postgres server.
// Without it, it is PGlite: the same Postgres, embedded, with its files in
// .data/ — so `npm run dev` needs no setup and runs the same SQL.

type Db = {
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
};

// Run in order at start-up. Each statement is safe to run again.
const SCHEMA = [
  `create table if not exists ballots (
    device_id text primary key,
    picks jsonb not null,
    via text not null,
    cast_at timestamptz not null default now()
  )`,
  // Coarse facts about the voter's device, for the stage's statistics. No name, no address.
  `alter table ballots add column if not exists meta jsonb not null default '{}'::jsonb`,
  // How many times this device has cast: 1, plus one for every change.
  `alter table ballots add column if not exists casts integer not null default 1`,
  // When this device first cast. cast_at moves on every change.
  `alter table ballots add column if not exists first_at timestamptz`,
  `update ballots set first_at = cast_at where first_at is null`,
];

async function open(): Promise<Db> {
  let db: Db;
  if (process.env.DATABASE_URL) {
    const { Pool } = await import("pg");
    db = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const { mkdir } = await import("node:fs/promises");
    await mkdir(".data", { recursive: true });
    db = new PGlite(".data/ballots");
  }
  for (const statement of SCHEMA) await db.query(statement);
  return db;
}

// One connection for the process, kept across hot reloads in development.
const g = globalThis as unknown as { __agentAwardsDb?: Promise<Db> };

export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  g.__agentAwardsDb ??= open().catch((cause) => {
    g.__agentAwardsDb = undefined; // Let the next request try again.
    throw cause;
  });
  const db = await g.__agentAwardsDb;
  return (await db.query<T>(sql, params)).rows;
}
