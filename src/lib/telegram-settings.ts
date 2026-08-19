/**
 * src/lib/telegram-settings.ts
 *
 * Site Settings viewer for Telegram CMS.
 *
 * Fetches all rows from public.site_settings directly (no fallback).
 * Does NOT use the frontend getSiteSettings() which merges with local config.
 *
 * SECURITY: server-only, parameterized query, no secrets logged.
 */

import "server-only";
import { Pool } from "pg";
import { sendTelegramMessage } from "@/lib/telegram";
import type { InlineKeyboardMarkup } from "@/lib/telegram-types";

// ── Pool ───────────────────────────────────────────────────────────────────────

let _pool: Pool | null = null;

function getPool(): Pool {
  if (!_pool) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
    _pool = new Pool({
      connectionString: process.env.DATABASE_URL.replace("sslmode=require", "sslmode=verify-full"),
      max: 3,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return _pool;
}

// ── Types ──────────────────────────────────────────────────────────────────────

interface SettingRow {
  key:        string;
  value:      string;
  updated_at: Date | null;
}

// ── Keyboards ──────────────────────────────────────────────────────────────────

const BACK_TO_SETTINGS_KB: InlineKeyboardMarkup = {
  inline_keyboard: [[{ text: "\u2B05\uFE0F Kembali", callback_data: "menu_settings" }]],
};

const BACK_TO_MAIN_KB: InlineKeyboardMarkup = {
  inline_keyboard: [[{ text: "\u2B05\uFE0F Kembali ke Menu", callback_data: "back_main" }]],
};

export const SETTINGS_MENU_KB: InlineKeyboardMarkup = {
  inline_keyboard: [
    [{ text: "\u{1F4CB} Lihat Settings", callback_data: "settings_list" }],
    [{ text: "\u270F\uFE0F Edit Setting",  callback_data: "settings_edit" }],
    [{ text: "\u2B05\uFE0F Kembali",       callback_data: "back_main"      }],
  ],
};

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Truncate long values for readability (URLs, long text). */
function truncateValue(value: string, max = 80): string {
  if (value.length <= max) return value;
  return value.slice(0, max) + "\u2026";
}

// ── Public API ─────────────────────────────────────────────────────────────────

/** Show Site Settings menu. */
export async function showSettingsMenu(chatId: number): Promise<void> {
  await sendTelegramMessage({
    chat_id: chatId,
    text: "<b>\u2699\uFE0F Site Settings</b>\n\nPilih aksi:",
    parse_mode: "HTML",
    reply_markup: SETTINGS_MENU_KB,
  });
}

/** Fetch all settings from Neon and display in chat. */
export async function handleSettingsList(chatId: number): Promise<void> {
  try {
    // Direct raw query — no fallback to local config (CMS must show real DB data)
    const { rows } = await getPool().query<SettingRow>(
      "SELECT key, value, updated_at FROM public.site_settings ORDER BY key ASC"
    );

    if (rows.length === 0) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u26A0\uFE0F Tidak ada settings di database.",
        parse_mode: "HTML",
        reply_markup: BACK_TO_SETTINGS_KB,
      });
      return;
    }

    // Build message — each key/value pair on its own block
    const lines: string[] = [
      `<b>\u2699\uFE0F Site Settings</b>\n\nTotal: ${rows.length} settings\n`,
    ];

    for (const row of rows) {
      const display = truncateValue(row.value);
      lines.push(`<b>${row.key}:</b>\n${display}`);
    }

    const text = lines.join("\n\n");

    // Telegram message limit is 4096 chars
    if (text.length <= 4096) {
      await sendTelegramMessage({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        reply_markup: BACK_TO_SETTINGS_KB,
      });
    } else {
      // Split into chunks if message is too long
      const header = lines[0];
      const entries = lines.slice(1);
      const CHUNK_SIZE = 3800;

      let chunk = header + "\n\n";
      let first = true;

      for (const entry of entries) {
        if ((chunk + "\n\n" + entry).length > CHUNK_SIZE) {
          await sendTelegramMessage({
            chat_id: chatId,
            text: chunk,
            parse_mode: "HTML",
            reply_markup: first ? undefined : undefined,
          });
          chunk = entry;
          first = false;
        } else {
          chunk = first ? chunk + entry : chunk + "\n\n" + entry;
          first = false;
        }
      }

      // Last chunk with the back button
      if (chunk.trim()) {
        await sendTelegramMessage({
          chat_id: chatId,
          text: chunk,
          parse_mode: "HTML",
          reply_markup: BACK_TO_SETTINGS_KB,
        });
      }
    }

  } catch (err) {
    console.error("[settings] handleSettingsList:", err instanceof Error ? err.message : "unknown");
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u274C Data Site Settings tidak dapat diambil.",
      parse_mode: "HTML",
      reply_markup: BACK_TO_MAIN_KB,
    });
  }
}