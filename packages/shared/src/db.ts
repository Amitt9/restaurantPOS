/**
 * packages/shared/src/db.ts  — v2
 * Same pools as before. jose added as peer dep (in package.json).
 */

import { config } from "dotenv";
config(); // Load .env file

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

const connectionString =
  process.env.DATABASE_URL ?? "postgres://postgres:root@localhost:5432/restaurant_os";

export const pool = postgres(connectionString, {
  max: 25,
  idle_timeout: 30,
  connect_timeout: 10,
  connection: { statement_timeout: 5000 },
});

export const readPool = postgres(connectionString, {
  max: 5,
  idle_timeout: 20,
  connect_timeout: 10,
  connection: { statement_timeout: 3000 },
});

export const db = drizzle(pool, { schema });
export type DB = typeof db;

export async function acquireTableLock(sql: typeof pool, tableNumber: number): Promise<boolean> {
  const lockKey = 1000 + tableNumber;
  const [row] = await sql<[{ acquired: boolean }]>`
    SELECT pg_try_advisory_xact_lock(${lockKey}) AS acquired
  `;
  return row?.acquired === true;
}
