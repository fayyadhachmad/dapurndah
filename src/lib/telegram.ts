/**
 * src/lib/telegram.ts
 *
 * Server-side helper for the Telegram Bot API.
 * All functions call the Telegram API using the bot token from env.
 *
 * SECURITY:
 * - server-only: cannot be imported from Client Components.
 * - TELEGRAM_BOT_TOKEN is never logged or exposed.
 */

import "server-only";
import type {
  SendMessageParams,
  EditMessageTextParams,
  AnswerCallbackQueryParams,
  TelegramApiResponse,
  TelegramMessage,
  InlineKeyboardMarkup,
} from "@/lib/telegram-types";

// â”€â”€ Internal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function getToken(): string {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  return token;
}

function apiUrl(method: string): string {
  return `https://api.telegram.org/bot${getToken()}/${method}`;
}

async function callApi<T>(
  method: string,
  body: unknown
): Promise<TelegramApiResponse<T>> {
  const res = await fetch(apiUrl(method), {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    // Log status only â€” not the body which might contain token hints
    console.error(`[telegram] API error ${res.status} on method ${method}`);
  }

  return res.json() as Promise<TelegramApiResponse<T>>;
}

// â”€â”€ Public API â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Sends a text message to a Telegram chat.
 */
export async function sendTelegramMessage(
  params: SendMessageParams
): Promise<TelegramApiResponse<TelegramMessage>> {
  return callApi<TelegramMessage>("sendMessage", params);
}

/**
 * Edits the text of an existing message.
 */
export async function editTelegramMessage(
  params: EditMessageTextParams
): Promise<TelegramApiResponse<TelegramMessage>> {
  return callApi<TelegramMessage>("editMessageText", params);
}

/**
 * Answers a callback query (dismisses the loading spinner on inline buttons).
 */
export async function answerCallbackQuery(
  params: AnswerCallbackQueryParams
): Promise<TelegramApiResponse<boolean>> {
  return callApi<boolean>("answerCallbackQuery", params);
}

// ——————————————————————————————————————————————————————————————————————————————

/** Main CMS inline keyboard — shown after /start and via /help */
export function mainMenuKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: "\u{1F4E6} Kelola Produk", callback_data: "menu_products" }],
      [{ text: "\u{1F5BC}\uFE0F Kelola Gallery", callback_data: "menu_gallery" }],
      [{ text: "\u{1F5A5}\uFE0F Kelola Halaman", callback_data: "menu_pages" }],
      [{ text: "\u{1F4AC} Kelola Testimoni", callback_data: "menu_testimonials" }],
      [{ text: "\u2699\uFE0F Site Settings", callback_data: "menu_settings" }],
    ],
  };
}

/** Products sub-menu keyboard */
export function productsMenuKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: "\u{1F4CB} Lihat Produk",   callback_data: "products_list"   }],
      [{ text: "\u2795 Tambah Produk",  callback_data: "products_create" }],
      [{ text: "\u270F\uFE0F Edit Produk",    callback_data: "products_edit"   }],
      [{ text: "\u{1F5D1}\uFE0F Hapus Produk",   callback_data: "products_delete" }],
      [{ text: "\u2B05\uFE0F Kembali",        callback_data: "back_main"       }],
    ],
  };
}

/**
 * Sends the main CMS menu to the given chat.
 */
export async function sendMainMenu(chatId: number): Promise<void> {
  await sendTelegramMessage({
    chat_id: chatId,
    text:
      "<b>Dapur N'dah CMS</b>\n\n" +
      "Pilih menu yang ingin dikelola:",
    parse_mode: "HTML",
    reply_markup: mainMenuKeyboard(),
  });
}

export function galleryMenuKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: "\u{1F4CB} Lihat Gallery",  callback_data: "gallery_list"   }],
      [{ text: "\u2795 Tambah Gallery", callback_data: "gallery_create" }],
      [{ text: "\u270F\uFE0F Edit Gallery",   callback_data: "gallery_edit"   }],
      [{ text: "\u{1F5D1}\uFE0F Hapus Gallery",  callback_data: "gallery_delete" }],
      [{ text: "\u2B05\uFE0F Kembali",       callback_data: "back_main"      }],
    ],
  };
}

