/**
 * src/lib/telegram-types.ts
 *
 * Minimal TypeScript types for the Telegram Bot API.
 * Only the fields actually used by this project are typed.
 *
 * Reference: https://core.telegram.org/bots/api
 */

// ── Primitive entities ─────────────────────────────────────────────────────────

export interface TelegramUser {
  id: number;
  is_bot: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export interface TelegramChat {
  id: number;
  type: "private" | "group" | "supergroup" | "channel";
  title?: string;
  username?: string;
  first_name?: string;
  last_name?: string;
}

// ── Keyboard types ─────────────────────────────────────────────────────────────

export interface InlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export interface InlineKeyboardMarkup {
  inline_keyboard: InlineKeyboardButton[][];
}

// ── Photo ──────────────────────────────────────────────────────────────────────

export interface TelegramPhotoSize {
  file_id:        string;
  file_unique_id: string;
  width:          number;
  height:         number;
  file_size?:     number;
}

/** Sent when user uses "Send as File" / document upload */
export interface TelegramDocument {
  file_id:        string;
  file_unique_id: string;
  file_name?:     string;
  mime_type?:     string;
  file_size?:     number;
  thumb?:         TelegramPhotoSize;
}

// ── Message ────────────────────────────────────────────────────────────────────

export interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: TelegramChat;
  date: number;
  text?: string;
  /** Compressed photo — sent when user uses photo picker */
  photo?: TelegramPhotoSize[];
  /** Uncompressed file — sent when user uses "Send as File" */
  document?: TelegramDocument;
  reply_markup?: InlineKeyboardMarkup;
}


// ── Callback query ─────────────────────────────────────────────────────────────

export interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  chat_instance: string;
  data?: string;
}

// ── Update ─────────────────────────────────────────────────────────────────────

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  edited_message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

// ── API response wrapper ───────────────────────────────────────────────────────

export interface TelegramApiResponse<T = unknown> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
}

// ── sendMessage params ─────────────────────────────────────────────────────────

export interface SendMessageParams {
  chat_id: number;
  text: string;
  parse_mode?: "HTML" | "MarkdownV2" | "Markdown";
  reply_markup?: InlineKeyboardMarkup;
  disable_web_page_preview?: boolean;
}

// ── editMessageText params ─────────────────────────────────────────────────────

export interface EditMessageTextParams {
  chat_id: number;
  message_id: number;
  text: string;
  parse_mode?: "HTML" | "MarkdownV2" | "Markdown";
  reply_markup?: InlineKeyboardMarkup;
}

// ── answerCallbackQuery params ─────────────────────────────────────────────────

export interface AnswerCallbackQueryParams {
  callback_query_id: string;
  text?: string;
  show_alert?: boolean;
}
