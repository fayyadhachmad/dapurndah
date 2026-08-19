/**
 * src/lib/telegram-pages.ts
 *
 * Page Images manager for Telegram CMS.
 * Uses public.site_settings to store image URLs.
 * 
 * Keys: home_hero_image, about_main_image, about_custom_order_image, logo_main
 */

import "server-only";
import { Pool } from "pg";
import { put, del } from "@vercel/blob";
import { getSession, setSession, clearSession } from "@/lib/bot-session";
import { sendTelegramMessage } from "@/lib/telegram";
import type { InlineKeyboardMarkup, TelegramPhotoSize } from "@/lib/telegram-types";
import { images } from "@/config/images";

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

// ── Constants ──────────────────────────────────────────────────────────────────

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIMES  = ["image/jpeg", "image/png", "image/webp"] as const;

const MAGIC: Array<{ bytes: number[]; mime: string }> = [
  { bytes: [0xff, 0xd8, 0xff],       mime: "image/jpeg" },
  { bytes: [0x89, 0x50, 0x4e, 0x47], mime: "image/png"  },
  { bytes: [0x52, 0x49, 0x46, 0x46], mime: "image/webp" },
];

const PAGE_IMAGE_KEYS = [
  { key: "home_hero_image", label: "\u{1F3E0} Beranda \u2014 Hero", fallback: images.hero.main },
  { key: "about_main_image", label: "\u2139\uFE0F Tentang Kami \u2014 Main Image", fallback: images.about.main },
  { key: "about_custom_order_image", label: "\u{1F382} Tentang Kami \u2014 Custom Order", fallback: images.customCake.main },
  { key: "logo_main", label: "\u{1F3F7}\uFE0F Navbar & Footer \u2014 Logo", fallback: images.logo.main },
];

const PAGE_KEYS_SET = new Set(PAGE_IMAGE_KEYS.map((k) => k.key));

// ── Keyboards ──────────────────────────────────────────────────────────────────

export const PAGES_MENU_KB: InlineKeyboardMarkup = {
  inline_keyboard: [
    [{ text: "\u{1F4CB} Lihat Gambar Halaman", callback_data: "pages_images_list" }],
    [{ text: "\u{1F5BC}\uFE0F Ganti Gambar Halaman", callback_data: "pages_images_edit" }],
    [{ text: "\u2B05\uFE0F Kembali", callback_data: "back_main" }],
  ],
};

const BACK_TO_PAGES_KB: InlineKeyboardMarkup = {
  inline_keyboard: [[{ text: "\u2B05\uFE0F Kembali", callback_data: "menu_pages" }]],
};

const CONFIRM_IMAGE_KB: InlineKeyboardMarkup = {
  inline_keyboard: [
    [{ text: "\u2705 Simpan Gambar", callback_data: "page_image_save"   }],
    [{ text: "\u274C Batalkan",      callback_data: "page_image_cancel" }],
  ],
};

function buildPageSelectorKB(): InlineKeyboardMarkup {
  const keyboard = PAGE_IMAGE_KEYS.map((item) => [
    { text: item.label, callback_data: `page_image_select:${item.key}` },
  ]);
  keyboard.push([{ text: "\u2B05\uFE0F Kembali", callback_data: "menu_pages" }]);
  return { inline_keyboard: keyboard };
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function detectMime(buf: Buffer): string | null {
  for (const sig of MAGIC) {
    if (!sig.bytes.every((b, i) => buf[i] === b)) continue;
    if (sig.mime === "image/webp" && buf.slice(8, 12).toString("ascii") !== "WEBP") continue;
    return sig.mime;
  }
  return null;
}

function extForMime(mime: string): string {
  if (mime === "image/png")  return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

function isVercelBlobUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    return new URL(url).hostname.endsWith(".public.blob.vercel-storage.com");
  } catch { return false; }
}

class UserFacingError extends Error {
  constructor(msg: string) { super(msg); this.name = "UserFacingError"; }
}

async function downloadAndValidate(
  fileId: string,
  declaredSize?: number
): Promise<{ buffer: Buffer; mime: string }> {
  if (declaredSize && declaredSize > MAX_FILE_BYTES) {
    throw new UserFacingError("\u274C Ukuran gambar maksimal 10 MB.");
  }
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN not set");

  const gfRes = await fetch(`https://api.telegram.org/bot${token}/getFile`, {
    method:  "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body:    JSON.stringify({ file_id: fileId }),
  });
  if (!gfRes.ok) throw new Error(`getFile HTTP ${gfRes.status}`);

  const gfJson = await gfRes.json() as {
    ok: boolean;
    result?: { file_path?: string; file_size?: number };
  };
  if (!gfJson.ok || !gfJson.result?.file_path) {
    throw new Error("getFile returned no file_path");
  }

  const { file_path, file_size } = gfJson.result;
  if (file_size && file_size > MAX_FILE_BYTES) {
    throw new UserFacingError("\u274C Ukuran gambar maksimal 10 MB.");
  }

  const dlRes = await fetch(
    `https://api.telegram.org/file/bot${token}/${file_path}`
  );
  if (!dlRes.ok) throw new Error(`download HTTP ${dlRes.status}`);

  const arr = await dlRes.arrayBuffer();
  const buf = Buffer.from(arr);

  if (buf.length > MAX_FILE_BYTES) {
    throw new UserFacingError("\u274C Ukuran gambar maksimal 10 MB.");
  }

  const mime = detectMime(buf);
  if (!mime || !(ALLOWED_MIMES as readonly string[]).includes(mime)) {
    throw new UserFacingError("\u274C Format gambar tidak didukung. Kirim JPEG, PNG, atau WebP.");
  }

  return { buffer: buf, mime };
}

async function tryDeleteBlob(url: string): Promise<void> {
  try {
    await del(url);
  } catch (err) {
    console.warn("[telegram-pages] Blob cleanup warning:", err instanceof Error ? err.message : "unknown");
  }
}

// ── DB Helpers ─────────────────────────────────────────────────────────────────

async function getPageImageUrl(key: string): Promise<string | null> {
  const { rows } = await getPool().query(
    "SELECT value FROM public.site_settings WHERE key = $1 LIMIT 1",
    [key]
  );
  return rows[0]?.value ?? null;
}

// ── Public API ─────────────────────────────────────────────────────────────────

export async function showPagesMenu(chatId: number): Promise<void> {
  await sendTelegramMessage({
    chat_id: chatId,
    text: "<b>\u{1F5A5}\uFE0F Kelola Halaman</b>\n\nPilih aksi:",
    parse_mode: "HTML",
    reply_markup: PAGES_MENU_KB,
  });
}

export async function handlePagesList(chatId: number): Promise<void> {
  try {
    const { rows } = await getPool().query("SELECT key, value FROM public.site_settings");
    const dbMap = new Map<string, string>();
    for (const row of rows) dbMap.set(row.key, row.value);

    let text = "<b>\u{1F5A5}\uFE0F Gambar Halaman</b>\n\n";

    PAGE_IMAGE_KEYS.forEach((item, index) => {
      const dbUrl = dbMap.get(item.key);
      const isCustom = !!dbUrl;
      const currentUrl = dbUrl || item.fallback;
      const storage = isVercelBlobUrl(currentUrl) ? "Vercel Blob" : "Lokal / Eksternal";

      text += `${index + 1}. <b>${item.label}</b>\n`;
      text += `Key: <code>${item.key}</code>\n`;
      text += `Status: ${isCustom ? "\u2705 CMS" : "\u26A0\uFE0F Default"}\n`;
      text += `Storage: ${storage}\n\n`;
    });

    await sendTelegramMessage({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      reply_markup: BACK_TO_PAGES_KB,
    });
  } catch (err) {
    console.error("[telegram-pages] handlePagesList error:", err instanceof Error ? err.message : "unknown");
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u274C Gagal mengambil data gambar halaman.",
      parse_mode: "HTML",
      reply_markup: BACK_TO_PAGES_KB,
    });
  }
}

export async function showPageImageSelector(chatId: number): Promise<void> {
  await sendTelegramMessage({
    chat_id: chatId,
    text: "<b>\u{1F5BC}\uFE0F Ganti Gambar Halaman</b>\n\nPilih slot gambar yang ingin diganti:",
    parse_mode: "HTML",
    reply_markup: buildPageSelectorKB(),
  });
}

export async function startPageImageEdit(chatId: number, userId: number, key: string): Promise<void> {
  if (!PAGE_KEYS_SET.has(key)) return;

  const itemInfo = PAGE_IMAGE_KEYS.find(k => k.key === key);
  const oldUrl = await getPageImageUrl(key);

  await setSession(userId, "PAGE_IMAGE_WAITING_IMAGE", {
    pageImageKey: key,
    pageImageOldUrl: oldUrl ?? "",
  });

  await sendTelegramMessage({
    chat_id: chatId,
    text: 
      `<b>\u{1F5BC}\uFE0F Ganti Gambar Halaman</b>\n\n` +
      `Slot: <b>${itemInfo?.label}</b>\n` +
      `Gambar CMS saat ini: ${oldUrl ? "\u2705 tersedia" : "\u274C belum ada"}\n\n` +
      `Kirim gambar baru.\n` +
      `<i>Format: JPEG, PNG, atau WebP. Maksimal 10 MB.\nBisa dikirim sebagai foto atau file/dokumen.</i>`,
    parse_mode: "HTML",
  });
}

export async function handlePageImagePhoto(chatId: number, userId: number, photos: TelegramPhotoSize[]): Promise<void> {
  const session = await getSession(userId);
  if (!session || session.state !== "PAGE_IMAGE_WAITING_IMAGE") return;

  const { pageImageKey, pageImageOldUrl } = session.draft;
  if (!pageImageKey || !PAGE_KEYS_SET.has(pageImageKey)) {
    await clearSession(userId);
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u274C Sesi tidak valid. Ketik /cancel dan mulai ulang.",
      parse_mode: "HTML",
      reply_markup: BACK_TO_PAGES_KB,
    });
    return;
  }

  const photo = photos.reduce((best, cur) => {
    const bs = best.file_size ?? best.width * best.height;
    const cs = cur.file_size  ?? cur.width  * cur.height;
    return cs > bs ? cur : best;
  });

  console.log("[telegram-pages] Page image replacement started");

  let newBlobUrl: string | null = null;
  let newBlobPath: string | null = null;

  try {
    const { buffer, mime } = await downloadAndValidate(photo.file_id, photo.file_size);
    const ext      = extForMime(mime);
    const blobName = `pages/${pageImageKey}-${Date.now()}.${ext}`;

    const blob = await put(blobName, buffer, {
      access:      "public",
      contentType: mime,
    });
    newBlobUrl  = blob.url;
    newBlobPath = blob.pathname;

    await setSession(userId, "PAGE_IMAGE_CONFIRM", {
      pageImageKey,
      pageImageOldUrl,
      pageImageNewUrl:  newBlobUrl,
      pageImageNewPath: newBlobPath,
    });

    const itemInfo = PAGE_IMAGE_KEYS.find(k => k.key === pageImageKey);

    await sendTelegramMessage({
      chat_id: chatId,
      text:
        "<b>\u{1F5BC}\uFE0F Ganti Gambar</b>\n\n" +
        `Slot: <b>${itemInfo?.label}</b>\n\n` +
        `Gambar lama: ${pageImageOldUrl ? "\u2705 tersedia" : "\u274C tidak ada (default)"}\n` +
        "Gambar baru: \u2705 berhasil di-upload\n\n" +
        "Simpan perubahan?",
      parse_mode: "HTML",
      reply_markup: CONFIRM_IMAGE_KB,
    });

  } catch (err) {
    if (newBlobUrl && isVercelBlobUrl(newBlobUrl)) {
      await tryDeleteBlob(newBlobUrl);
    }
    const msg = err instanceof UserFacingError
      ? err.message
      : "\u274C Gambar gagal di-upload. Coba lagi.";
    if (!(err instanceof UserFacingError)) {
      console.error("[telegram-pages] photo upload error:", err instanceof Error ? err.message : "unknown");
    }
    await sendTelegramMessage({
      chat_id: chatId,
      text: msg,
      parse_mode: "HTML",
    });
  }
}

export async function cancelPageImageEdit(chatId: number, userId: number): Promise<void> {
  const session = await getSession(userId);
  if (session) {
    const { pageImageNewUrl } = session.draft;
    if (pageImageNewUrl && isVercelBlobUrl(pageImageNewUrl)) {
      await tryDeleteBlob(pageImageNewUrl);
    }
  }
  await clearSession(userId);
  await sendTelegramMessage({
    chat_id: chatId,
    text: "\u274C Penggantian gambar dibatalkan.",
    parse_mode: "HTML",
    reply_markup: BACK_TO_PAGES_KB,
  });
}

export async function handlePageImageCallback(
  chatId: number,
  userId: number,
  data:   string
): Promise<boolean> {

  if (data === "page_image_save") {
    const session = await getSession(userId);

    if (!session || session.state !== "PAGE_IMAGE_CONFIRM") {
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Sesi tidak valid. Silakan mulai ulang.",
        parse_mode: "HTML",
        reply_markup: BACK_TO_PAGES_KB,
      });
      return true;
    }

    const {
      pageImageKey,
      pageImageNewUrl,
      pageImageNewPath,
      pageImageOldUrl,
    } = session.draft;

    if (!pageImageKey || !PAGE_KEYS_SET.has(pageImageKey) || !pageImageNewUrl || !pageImageNewPath) {
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Data sesi tidak lengkap. Gunakan /cancel dan mulai ulang.",
        parse_mode: "HTML",
        reply_markup: BACK_TO_PAGES_KB,
      });
      return true;
    }

    try {
      // Check if row exists
      const { rows } = await getPool().query("SELECT 1 FROM public.site_settings WHERE key = $1", [pageImageKey]);
      
      if (rows.length > 0) {
        await getPool().query(
          "UPDATE public.site_settings SET value = $1, updated_at = NOW() WHERE key = $2",
          [pageImageNewUrl, pageImageKey]
        );
      } else {
        await getPool().query(
          "INSERT INTO public.site_settings (key, value, updated_at) VALUES ($1, $2, NOW())",
          [pageImageKey, pageImageNewUrl]
        );
      }

      await clearSession(userId);
      console.log(`[telegram-pages] Page image updated: ${pageImageKey}`);

      if (pageImageOldUrl && isVercelBlobUrl(pageImageOldUrl)) {
        await tryDeleteBlob(pageImageOldUrl);
      }

      const itemInfo = PAGE_IMAGE_KEYS.find(k => k.key === pageImageKey);

      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "\u2705 Gambar halaman berhasil diganti.\n\n" +
          `Slot: <b>${itemInfo?.label}</b>\n` +
          "Gambar baru: \u2705 tersimpan",
        parse_mode: "HTML",
        reply_markup: BACK_TO_PAGES_KB,
      });

    } catch (err) {
      console.error("[telegram-pages] save UPDATE error:", err instanceof Error ? err.message : "unknown");
      if (isVercelBlobUrl(pageImageNewUrl)) await tryDeleteBlob(pageImageNewUrl);
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Gambar gagal disimpan. Gambar lama tetap aktif.",
        parse_mode: "HTML",
        reply_markup: BACK_TO_PAGES_KB,
      });
    }
    return true;
  }

  if (data === "page_image_cancel") {
    await cancelPageImageEdit(chatId, userId);
    return true;
  }

  return false;
}