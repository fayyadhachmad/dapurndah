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
  productsMenuKeyboard,
} from "@/lib/telegram";
import { getProducts } from "@/lib/products";
import type { TelegramUpdate } from "@/lib/telegram-types";

// ── Route config ───────────────────────────────────────────────────────────────

// Always run server-side; never cache webhook responses
export const dynamic = "force-dynamic";

// ── Constants ──────────────────────────────────────────────────────────────────

const HELP_TEXT =
  "<b>Dapur N'dah CMS — Commands</b>\n\n" +
  "/start — Buka menu utama CMS\n" +
  "/help  — Tampilkan daftar perintah\n" +
  "/cancel — Batalkan operasi yang sedang aktif\n\n" +
  "Gunakan menu inline di bawah untuk mengelola konten.";

const CANCEL_TEXT = "Operasi dibatalkan. Ketik /start untuk kembali ke menu.";

const COMING_SOON_TEXT = "Fitur ini belum tersedia.";

const BACK_KEYBOARD = {
  inline_keyboard: [[{ text: "Kembali", callback_data: "menu_products" }]],
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function ok(): NextResponse {
  return NextResponse.json({ ok: true });
}

function unauthorized(): NextResponse {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

/** Format product price in Indonesian Rupiah style. */
function formatPrice(price: number): string {
  return `Rp ${new Intl.NumberFormat("id-ID").format(price)}`;
}

// ── Handler ────────────────────────────────────────────────────────────────────

export async function POST(request: NextRequest): Promise<NextResponse> {
  // 1. Verify webhook secret
  const secretHeader = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
  if (!isValidWebhookSecret(secretHeader)) {
    return unauthorized();
  }

  // 2. Parse update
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
  } catch (err) {
    console.error(
      "[webhook] Handler error:",
      err instanceof Error ? err.message : "unknown"
    );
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
  if (!fromId || !isTelegramAdmin(fromId)) return;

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
    // ── Main menu ────────────────────────────────────────────────────────────

    case "back_main":
      await sendMainMenu(chatId);
      break;

    // ── Products menu ────────────────────────────────────────────────────────

    case "menu_products":
      await sendTelegramMessage({
        chat_id: chatId,
        text: "<b>Kelola Produk</b>\n\nPilih aksi:",
        parse_mode: "HTML",
        reply_markup: productsMenuKeyboard(),
      });
      break;

    case "products_list":
      await handleProductsList(chatId);
      break;

    case "products_create":
    case "products_edit":
    case "products_delete":
      await sendTelegramMessage({
        chat_id: chatId,
        text: COMING_SOON_TEXT,
        parse_mode: "HTML",
        reply_markup: BACK_KEYBOARD,
      });
      break;

    // ── Gallery / Settings (not yet implemented) ──────────────────────────────

    case "menu_gallery":
    case "menu_settings":
      await sendTelegramMessage({
        chat_id: chatId,
        text: COMING_SOON_TEXT,
        parse_mode: "HTML",
        reply_markup: {
          inline_keyboard: [[{ text: "Kembali", callback_data: "back_main" }]],
        },
      });
      break;

    default:
      await sendMainMenu(chatId);
      break;
  }
}

// ── Products list ──────────────────────────────────────────────────────────────

async function handleProductsList(chatId: number): Promise<void> {
  try {
    const products = await getProducts();

    if (products.length === 0) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: "Tidak ada produk aktif saat ini.",
        parse_mode: "HTML",
        reply_markup: BACK_KEYBOARD,
      });
      return;
    }

    // Build each product entry
    const lines = products.map((p, i) => {
      const badge = p.badge ? `\nBadge: <b>${p.badge}</b>` : "";
      return (
        `<b>${i + 1}. ${p.name}</b>\n` +
        `Kategori: ${p.categoryLabel}\n` +
        `Harga: ${formatPrice(p.price)}` +
        badge
      );
    });

    const body = lines.join("\n\n");
    const text = `<b>Daftar Produk Aktif (${products.length})</b>\n\n${body}`;

    // Telegram message limit is 4096 chars — split if needed
    const MAX = 4000;
    if (text.length <= MAX) {
      await sendTelegramMessage({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        reply_markup: BACK_KEYBOARD,
      });
    } else {
      // Split into chunks
      const chunks: string[] = [];
      let current = `<b>Daftar Produk Aktif (${products.length})</b>\n\n`;
      for (const line of lines) {
        if ((current + "\n\n" + line).length > MAX) {
          chunks.push(current.trimEnd());
          current = line;
        } else {
          current += (current.endsWith("\n\n") ? "" : "\n\n") + line;
        }
      }
      if (current) chunks.push(current.trimEnd());

      for (let i = 0; i < chunks.length; i++) {
        const isLast = i === chunks.length - 1;
        await sendTelegramMessage({
          chat_id: chatId,
          text: chunks[i],
          parse_mode: "HTML",
          reply_markup: isLast ? BACK_KEYBOARD : undefined,
        });
      }
    }
  } catch (err) {
    // Log safely — never expose connection string or stack
    console.error(
      "[products_list] Query error:",
      err instanceof Error ? err.message : "unknown"
    );
    await sendTelegramMessage({
      chat_id: chatId,
      text: "Maaf, data produk sedang tidak dapat diambil.",
      parse_mode: "HTML",
      reply_markup: BACK_KEYBOARD,
    });
  }
}
