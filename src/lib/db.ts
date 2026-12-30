import { SCHEMA_SQL } from "./schema";
import { seed } from "./seed";

export interface Queryable {
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface Database extends Queryable {
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
}

/** Hosted Postgres (Neon in production). */
export async function createPostgres(connectionString: string): Promise<Database> {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString, max: 5, idleTimeoutMillis: 10_000 });
  // An idle connection dropped by the server must not crash the process.
  pool.on("error", (error) => console.error("Idle database connection failed", error));

  return {
    query: async <T>(sql: string, params?: unknown[]) => (await pool.query(sql, params)).rows as T[],
    exec: async (sql) => void (await pool.query(sql)),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await fn({
          query: async <T>(sql: string, params?: unknown[]) =>
            (await client.query(sql, params)).rows as T[],
        });
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

/** Embedded Postgres for local development (on disk) and tests (in memory when dir is omitted). */
export async function createEmbedded(dir?: string): Promise<Database> {
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = await PGlite.create(dir);
  return {
    query: async <T>(sql: string, params?: unknown[]) => (await pg.query<T>(sql, params)).rows,
    exec: async (sql) => void (await pg.exec(sql)),
    transaction: (fn) =>
      pg.transaction((tx) =>
        fn({ query: async <T>(sql: string, params?: unknown[]) => (await tx.query<T>(sql, params)).rows }),
      ),
  };
}

export async function setupDatabase(db: Database) {
  await db.exec(SCHEMA_SQL);
  await seed(db);
}

async function connect(): Promise<Database> {
  const url = process.env.DATABASE_URL;
  if (url) return createPostgres(url);
  if (process.env.VERCEL) throw new Error("DATABASE_URL must be set for hosted deployments");

  const { mkdir } = await import("node:fs/promises");
  const dir = process.env.LOCAL_DB_DIR || ".data/postgres";
  await mkdir(dir, { recursive: true });
  const db = await createEmbedded(dir);
  await setupDatabase(db);
  return db;
}

// Kept on globalThis so dev-server reloads reuse one connection.
const store = globalThis as unknown as { __db?: Promise<Database> };

export function getDb(): Promise<Database> {
  store.__db ??= connect().catch((error) => {
    store.__db = undefined;
    throw error;
  });
  return store.__db;
}
