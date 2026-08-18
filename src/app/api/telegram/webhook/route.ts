/**
 * src/app/api/telegram/webhook/route.ts
 *
 * Telegram Bot webhook endpoint.
 *
 * POST /api/telegram/webhook
 *
 * SECURITY:
 * - Verifies X-Telegram-Bot-Api-Secret-Token header.
 * - Silently ignores messages from non-admin users (HTTP 200, no response).
 * - Never logs the full update object (may contain PII).
 * - Never logs the bot token or webhook secret.
 */

import { NextRequest, NextResponse } from "next/server";
import { isTelegramAdmin, isValidWebhookSecret } from "@/lib/telegram-auth";
import {
  sendTelegramMessage,
  answerCallbackQuery,
  sendMainMenu,
  mainMenuKeyboard,
} from "@/lib/telegram";
import type { TelegramUpdate } from "@/lib/telegram-types";

// ── Route config ───────────────────────────────────────────────────────────────

// Always run server-side; never cache webhook responses
export const dynamic = "force-dynamic";

// ── Command texts ──────────────────────────────────────────────────────────────

const HELP_TEXT =
  "<b>Dapur N'dah CMS — Commands</b>\n\n" +
  "/start — Buka menu utama CMS\n" +
  "/help  — Tampilkan daftar perintah\n" +
  "/cancel — Batalkan operasi yang sedang aktif\n\n" +
  "Gunakan menu inline di bawah untuk mengelola konten.";

const CANCEL_TEXT = "✅ Operasi dibatalkan. Ketik /start untuk kembali ke menu.";

const COMING_SOON_TEXT =
  "⏳ Fitur ini akan tersedia pada tahap berikutnya.\n\n" +
  "Ketik /start untuk kembali ke menu.";

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Returns HTTP 200 with empty JSON — tells Telegram the update was received */
function ok(): NextResponse {
  return NextResponse.json({ ok: true });
}

/** Returns HTTP 401 for invalid webhook secret */
function unauthorized(): NextResponse {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

// ── Handler ────────────────────────────────────────────────────────────────────

export async function POST(request: NextRequest): Promise<NextResponse> {
  // 1. Verify webhook secret
  const secretHeader = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
  if (!isValidWebhookSecret(secretHeader)) {
    return unauthorized();
  }

  // 2. Parse update — validate it is a proper JSON object
  let update: TelegramUpdate;
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || !("update_id" in body)) {
      console.warn("[webhook] Received malformed Telegram update");
      return ok();
    }
    update = body as TelegramUpdate;
  } catch {
    console.warn("[webhook] Failed to parse request body as JSON");
    return ok();
  }

  // 3. Route to handler
  try {
    if (update.callback_query) {
      await handleCallbackQuery(update);
    } else if (update.message) {
      await handleMessage(update);
    }
    // Other update types (edited_message, etc.) are silently ignored
  } catch (err) {
    // Log error type only — never log full error which may contain user data
    console.error("[webhook] Handler error:", err instanceof Error ? err.message : "unknown");
  }

  return ok();
}

// ── Message handler ────────────────────────────────────────────────────────────

async function handleMessage(update: TelegramUpdate): Promise<void> {
  const message = update.message;
  if (!message) return;

  const fromId = message.from?.id;
  const chatId = message.chat.id;
  const text = message.text?.trim() ?? "";

  // Security: silently ignore non-admin users
  if (!fromId || !isTelegramAdmin(fromId)) {
    // Return 200 to Telegram but send nothing back — do not reveal the bot exists
    return;
  }

  // Extract command (strip @BotUsername suffix if present)
  const command = text.split("@")[0].toLowerCase();

  switch (command) {
    case "/start":
      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "<b>Dapur N'dah CMS</b>\n\n" +
          "Selamat datang, Admin.\n\n" +
          "CMS Telegram siap digunakan.",
        parse_mode: "HTML",
        reply_markup: mainMenuKeyboard(),
      });
      break;

    case "/help":
      await sendTelegramMessage({
        chat_id: chatId,
        text: HELP_TEXT,
        parse_mode: "HTML",
      });
      break;

    case "/cancel":
      await sendTelegramMessage({
        chat_id: chatId,
        text: CANCEL_TEXT,
        parse_mode: "HTML",
      });
      break;

    default:
      // Unknown command or plain text — show the main menu
      await sendMainMenu(chatId);
      break;
  }
}

// ── Callback query handler ─────────────────────────────────────────────────────

async function handleCallbackQuery(update: TelegramUpdate): Promise<void> {
  const cbq = update.callback_query;
  if (!cbq) return;

  const fromId = cbq.from.id;
  const chatId = cbq.message?.chat.id;
  const data = cbq.data ?? "";

  // Security: silently ignore non-admin callback queries
  if (!isTelegramAdmin(fromId)) {
    await answerCallbackQuery({ callback_query_id: cbq.id });
    return;
  }

  // Always acknowledge the callback to dismiss the loading spinner
  await answerCallbackQuery({ callback_query_id: cbq.id });

  if (!chatId) return;

  switch (data) {
    case "menu_products":
    case "menu_gallery":
    case "menu_settings":
      await sendTelegramMessage({
        chat_id: chatId,
        text: COMING_SOON_TEXT,
        parse_mode: "HTML",
      });
      break;

    default:
      // Unknown callback — show main menu
      await sendMainMenu(chatId);
      break;
  }
}
