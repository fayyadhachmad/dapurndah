/**
 * src/lib/bot-session.ts
 *
 * Server-side wizard session store using Neon PostgreSQL.
 * The bot_sessions table is created automatically on first use.
 * Only one admin exists so no concurrency conflicts are expected.
 *
 * SECURITY: server-only — never imported by client components.
 */

import "server-only";
import { Pool } from "pg";

// ── Types ──────────────────────────────────────────────────────────────────────

export type WizardState =
  | "WAITING_NAME"
  | "WAITING_SLUG"
  | "WAITING_DESCRIPTION"
  | "WAITING_PRICE"
  | "WAITING_CATEGORY"
  | "WAITING_BADGE"
  | "WAITING_ACTIVE"
  | "CONFIRM_CREATE";

/** Data accumulated step-by-step during a product creation wizard. */
export interface ProductDraft {
  name?:        string;
  slug?:        string;
  description?: string;
  price?:       number;
  category?:    string;
  badge?:       string | null;
  is_active?:   boolean;
}

export interface BotSession {
  state: WizardState;
  draft: ProductDraft;
}

// ── Pool ───────────────────────────────────────────────────────────────────────

let _pool: Pool | null = null;

function getPool(): Pool {
  if (!_pool) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
    _pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max:                    3,
      idleTimeoutMillis:  30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return _pool;
}

// ── Table bootstrap (idempotent) ───────────────────────────────────────────────

let _tableReady = false;

async function ensureTable(): Promise<void> {
  if (_tableReady) return;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS public.bot_sessions (
      user_id    BIGINT      PRIMARY KEY,
      state      TEXT        NOT NULL,
      draft      JSONB       NOT NULL DEFAULT '{}',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  _tableReady = true;
}

// ── Public API ─────────────────────────────────────────────────────────────────

export async function getSession(userId: number): Promise<BotSession | null> {
  await ensureTable();
  const { rows } = await getPool().query<{ state: string; draft: ProductDraft }>(
    "SELECT state, draft FROM public.bot_sessions WHERE user_id = $1",
    [userId]
  );
  if (rows.length === 0) return null;
  return { state: rows[0].state as WizardState, draft: rows[0].draft };
}

export async function setSession(
  userId: number,
  state:  WizardState,
  draft:  ProductDraft
): Promise<void> {
  await ensureTable();
  await getPool().query(
    `INSERT INTO public.bot_sessions (user_id, state, draft, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (user_id) DO UPDATE
       SET state      = EXCLUDED.state,
           draft      = EXCLUDED.draft,
           updated_at = NOW()`,
    [userId, state, JSON.stringify(draft)]
  );
}

export async function clearSession(userId: number): Promise<void> {
  await ensureTable();
  await getPool().query(
    "DELETE FROM public.bot_sessions WHERE user_id = $1",
    [userId]
  );
}
