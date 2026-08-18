/**
 * src/lib/telegram-gallery-wizard.ts
 *
 * Gallery creation wizard for the Telegram CMS.
 *
 * Flow:
 *   gallery_create
 *     -> GALLERY_WAITING_IMAGE   (admin sends photo)
 *     -> GALLERY_WAITING_TITLE   (admin types title)
 *     -> GALLERY_WAITING_ALT     (admin types alt text)
 *     -> GALLERY_WAITING_SLUG    (admin types slug; validated + unique-checked)
 *     -> GALLERY_CONFIRM         (review screen)
 *     -> gallery_confirm_save / gallery_confirm_edit / gallery_confirm_cancel
 *     -> INSERT public.gallery
 *
 * SECURITY:
 * - server-only
 * - TELEGRAM_BOT_TOKEN never logged
 * - BLOB_READ_WRITE_TOKEN never logged
 * - DATABASE_URL never logged
 * - Parameterized SQL only
 * - MIME validated via Telegram metadata + magic bytes
 * - File size limited to MAX_FILE_BYTES
 */

import "server-only";
import { Pool } from "pg";
import { put, del } from "@vercel/blob";
import { getSession, setSession, clearSession } from "@/lib/bot-session";
import { sendTelegramMessage } from "@/lib/telegram";
import type { InlineKeyboardMarkup, TelegramPhotoSize } from "@/lib/telegram-types";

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
const ALLOWED_MIMES = ["image/jpeg", "image/png", "image/webp"] as const;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Magic byte signatures for MIME detection
const MAGIC: Array<{ bytes: number[]; mime: string }> = [
  { bytes: [0xff, 0xd8, 0xff],             mime: "image/jpeg" },
  { bytes: [0x89, 0x50, 0x4e, 0x47],       mime: "image/png"  },
  { bytes: [0x52, 0x49, 0x46, 0x46],       mime: "image/webp" }, // RIFF....WEBP
];

// ── Keyboards ──────────────────────────────────────────────────────────────────

const GALLERY_MENU_KB: InlineKeyboardMarkup = {
  inline_keyboard: [[{ text: "\u{1F5BC}\uFE0F Kelola Gallery", callback_data: "menu_gallery" }]],
};

const CONFIRM_KB: InlineKeyboardMarkup = {
  inline_keyboard: [
    [{ text: "\u2705 Simpan",     callback_data: "gallery_confirm_save"   }],
    [{ text: "\u270F\uFE0F Ubah", callback_data: "gallery_confirm_edit"   }],
    [{ text: "\u274C Batal",      callback_data: "gallery_confirm_cancel" }],
  ],
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function detectMimeFromBytes(buf: Buffer): string | null {
  for (const sig of MAGIC) {
    if (sig.bytes.every((b, i) => buf[i] === b)) {
      // Extra WebP check: bytes 8-11 must be "WEBP"
      if (sig.mime === "image/webp") {
        const webp = buf.slice(8, 12).toString("ascii");
        if (webp !== "WEBP") continue;
      }
      return sig.mime;
    }
  }
  return null;
}

function extForMime(mime: string): string {
  if (mime === "image/png")  return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

function safeSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "gallery";
}

async function isGallerySlugTaken(slug: string): Promise<boolean> {
  const { rows } = await getPool().query(
    "SELECT id FROM public.gallery WHERE slug = $1 LIMIT 1",
    [slug]
  );
  return rows.length > 0;
}

async function getNextSortOrder(): Promise<number> {
  const { rows } = await getPool().query<{ max: number | null }>(
    "SELECT MAX(sort_order) AS max FROM public.gallery"
  );
  const max = rows[0]?.max;
  return (max ?? 0) + 1;
}

/**
 * Download a file from Telegram's CDN.
 * Returns the raw buffer and the resolved MIME type.
 * Throws if file is too large or MIME is not allowed.
 */
async function downloadTelegramFile(
  fileId: string,
  declaredSize?: number
): Promise<{ buffer: Buffer; mime: string }> {
  if (declaredSize && declaredSize > MAX_FILE_BYTES) {
    throw new UserFacingError("\u274C Ukuran gambar maksimal 10 MB.");
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN not set");

  // getFile — do not log the URL (contains token)
  const getFileRes = await fetch(
    `https://api.telegram.org/bot${token}/getFile`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ file_id: fileId }),
    }
  );

  if (!getFileRes.ok) throw new Error(`getFile HTTP ${getFileRes.status}`);

  const getFileJson = await getFileRes.json() as {
    ok: boolean;
    result?: { file_path?: string; file_size?: number };
  };

  if (!getFileJson.ok || !getFileJson.result?.file_path) {
    throw new Error("getFile response not ok");
  }

  const filePath  = getFileJson.result.file_path;
  const fileSize  = getFileJson.result.file_size ?? declaredSize ?? 0;

  if (fileSize > MAX_FILE_BYTES) {
    throw new UserFacingError("\u274C Ukuran gambar maksimal 10 MB.");
  }

  // Download — do not log URL (contains token)
  const dlRes = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`);
  if (!dlRes.ok) throw new Error(`Download HTTP ${dlRes.status}`);

  const arrBuf = await dlRes.arrayBuffer();
  const buffer = Buffer.from(arrBuf);

  if (buffer.byteLength > MAX_FILE_BYTES) {
    throw new UserFacingError("\u274C Ukuran gambar maksimal 10 MB.");
  }

  // MIME from magic bytes (never trust Telegram metadata alone)
  const detectedMime = detectMimeFromBytes(buffer);
  if (!detectedMime || !(ALLOWED_MIMES as readonly string[]).includes(detectedMime)) {
    throw new UserFacingError("\u274C Format gambar tidak didukung. Gunakan JPEG, PNG, atau WebP.");
  }

  return { buffer, mime: detectedMime };
}

/**
 * Upload buffer to Vercel Blob.
 * Returns { url, pathname } for session storage.
 */
async function uploadToBlob(
  buffer: Buffer,
  mime: string,
  baseName: string
): Promise<{ url: string; pathname: string }> {
  const ext      = extForMime(mime);
  const pathname = `gallery/${baseName}.${ext}`;

  const result = await put(pathname, buffer, {
    access:      "public",
    contentType: mime,
    addRandomSuffix: false,
  });

  return { url: result.url, pathname: result.pathname };
}

/**
 * Attempt to delete a Blob by its pathname.
 * Errors are swallowed — only non-sensitive info is logged.
 */
async function tryDeleteBlob(blobUrl: string): Promise<void> {
  try {
    await del(blobUrl);
    console.log("[gallery-wizard] Blob cleanup succeeded");
  } catch (err) {
    // Log file size / message only — never log the URL or token
    console.error(
      "[gallery-wizard] Blob cleanup failed:",
      err instanceof Error ? err.message : "unknown error"
    );
  }
}

/** Build the review message text. */
function buildReviewText(draft: {
  title?: string;
  gallerySlug?: string;
  altText?: string;
  sortOrder?: number;
}): string {
  return (
    "<b>Review Gallery</b>\n\n" +
    `Judul: <b>${draft.title ?? "-"}</b>\n` +
    `Slug: <code>${draft.gallerySlug ?? "-"}</code>\n` +
    `Alt: ${draft.altText ?? "-"}\n` +
    `Gambar: \u2705 berhasil di-upload\n` +
    `URL Blob: tersedia\n` +
    `Sort order: ${draft.sortOrder ?? "-"}\n\n` +
    "Simpan gallery?"
  );
}

// ── Error class for user-facing messages ──────────────────────────────────────

class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}

// ── Public API ─────────────────────────────────────────────────────────────────

/** Called when admin taps Tambah Gallery. */
export async function startGalleryCreate(chatId: number, userId: number): Promise<void> {
  await clearSession(userId);
  await setSession(userId, "GALLERY_WAITING_IMAGE", {});
  await sendTelegramMessage({
    chat_id: chatId,
    text:
      "<b>\u2795 Tambah Gallery</b>\n\n" +
      "Kirim gambar/foto yang akan digunakan.\n" +
      "<i>Format: JPEG, PNG, atau WebP. Maks. 10 MB.</i>",
    parse_mode: "HTML",
  });
}

/**
 * Handle a photo message from admin.
 * Called from route.ts when session state is GALLERY_WAITING_IMAGE.
 */
export async function handleGalleryPhoto(
  chatId:  number,
  userId:  number,
  photos:  TelegramPhotoSize[]
): Promise<void> {
  // Telegram sends multiple sizes — pick the largest
  const largest = photos.reduce(
    (best, p) => (p.file_size ?? 0) > (best.file_size ?? 0) ? p : best,
    photos[0]
  );

  try {
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u23F3 Mengupload gambar ke Vercel Blob...",
      parse_mode: "HTML",
    });

    const { buffer, mime } = await downloadTelegramFile(
      largest.file_id,
      largest.file_size
    );

    // Generate safe blob path from timestamp
    const baseName = `gallery-${Date.now()}`;
    const { url, pathname } = await uploadToBlob(buffer, mime, baseName);

    const sortOrder = await getNextSortOrder();

    await setSession(userId, "GALLERY_WAITING_TITLE", {
      imageUrl:   url,
      blobPath:   pathname,
      sortOrder,
    });

    await sendTelegramMessage({
      chat_id: chatId,
      text:
        "\u2705 Gambar berhasil di-upload.\n\n" +
        "Masukkan <b>judul</b> gallery:",
      parse_mode: "HTML",
    });
  } catch (err) {
    if (err instanceof UserFacingError) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: err.message,
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
      await clearSession(userId);
      return;
    }
    console.error("[gallery-wizard] Photo handler error:", err instanceof Error ? err.message : "unknown");
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u274C Gagal mengupload gambar. Silakan coba lagi.",
      parse_mode: "HTML",
      reply_markup: GALLERY_MENU_KB,
    });
    await clearSession(userId);
  }
}

/**
 * Handle text messages during gallery wizard.
 * Covers states: GALLERY_WAITING_TITLE, GALLERY_WAITING_ALT, GALLERY_WAITING_SLUG.
 */
export async function handleGalleryWizardMessage(
  chatId: number,
  userId: number,
  text:   string
): Promise<void> {
  const session = await getSession(userId);
  if (!session) return;

  const { state, draft } = session;

  switch (state) {
    case "GALLERY_WAITING_TITLE": {
      const title = text.trim();
      if (!title) {
        await sendTelegramMessage({ chat_id: chatId, text: "\u274C Judul tidak boleh kosong. Coba lagi:", parse_mode: "HTML" });
        return;
      }
      await setSession(userId, "GALLERY_WAITING_ALT", { ...draft, title });
      await sendTelegramMessage({
        chat_id: chatId,
        text: `\u2705 Judul: <b>${title}</b>\n\nMasukkan <b>alt text</b> gambar:`,
        parse_mode: "HTML",
      });
      break;
    }

    case "GALLERY_WAITING_ALT": {
      const altText = text.trim();
      if (!altText) {
        await sendTelegramMessage({ chat_id: chatId, text: "\u274C Alt text tidak boleh kosong. Coba lagi:", parse_mode: "HTML" });
        return;
      }
      // Suggest a slug from the title
      const suggested = safeSlug(draft.title ?? "gallery");
      await setSession(userId, "GALLERY_WAITING_SLUG", { ...draft, altText });
      await sendTelegramMessage({
        chat_id: chatId,
        text:
          `\u2705 Alt: ${altText}\n\n` +
          "Masukkan <b>slug</b> gallery.\n" +
          `<i>Saran: <code>${suggested}</code></i>\n` +
          "<i>Contoh: gallery-07</i>",
        parse_mode: "HTML",
      });
      break;
    }

    case "GALLERY_WAITING_SLUG": {
      const gallerySlug = text.trim().toLowerCase();
      if (!SLUG_RE.test(gallerySlug)) {
        await sendTelegramMessage({
          chat_id: chatId,
          text:
            "\u274C Slug tidak valid. Gunakan huruf kecil, angka, dan tanda hubung.\n" +
            "Contoh: <code>gallery-07</code>\n\nCoba lagi:",
          parse_mode: "HTML",
        });
        return;
      }
      if (await isGallerySlugTaken(gallerySlug)) {
        await sendTelegramMessage({
          chat_id: chatId,
          text: `\u274C Slug <code>${gallerySlug}</code> sudah digunakan. Masukkan slug lain:`,
          parse_mode: "HTML",
        });
        return;
      }
      const newDraft = { ...draft, gallerySlug };
      await setSession(userId, "GALLERY_CONFIRM", newDraft);
      await sendTelegramMessage({
        chat_id: chatId,
        text: buildReviewText(newDraft),
        parse_mode: "HTML",
        reply_markup: CONFIRM_KB,
      });
      break;
    }

    case "GALLERY_CONFIRM": {
      await sendTelegramMessage({
        chat_id: chatId,
        text: "Silakan gunakan tombol di atas untuk melanjutkan.",
        parse_mode: "HTML",
      });
      break;
    }

    default:
      break;
  }
}

/**
 * Handle gallery confirm/cancel callbacks.
 * Returns true if handled.
 */
export async function handleGalleryCallback(
  chatId: number,
  userId: number,
  data:   string
): Promise<boolean> {

  if (data === "gallery_confirm_save") {
    const session = await getSession(userId);
    if (!session) return true;

    const d = session.draft;
    if (!d.imageUrl || !d.title || !d.altText || !d.gallerySlug || d.sortOrder === undefined) {
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Data tidak lengkap. Gunakan /cancel lalu mulai ulang.",
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
      return true;
    }

    try {
      await getPool().query(
        `INSERT INTO public.gallery
           (slug, title, image_url, alt_text, sort_order, is_active)
         VALUES ($1, $2, $3, $4, $5, true)`,
        [d.gallerySlug, d.title, d.imageUrl, d.altText, d.sortOrder]
      );

      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "\u2705 Gallery berhasil ditambahkan.\n\n" +
          `Judul: <b>${d.title}</b>\n` +
          `Slug: <code>${d.gallerySlug}</code>\n` +
          `Sort order: ${d.sortOrder}`,
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
    } catch (err) {
      console.error("[gallery-wizard] INSERT error:", err instanceof Error ? err.message : "unknown");
      // INSERT failed — attempt Blob cleanup
      if (d.imageUrl) await tryDeleteBlob(d.imageUrl);
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Gagal menyimpan gallery. Silakan coba lagi.",
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
    }
    return true;
  }

  if (data === "gallery_confirm_edit") {
    // Restart from TITLE step — keep imageUrl/blobPath/sortOrder
    const session = await getSession(userId);
    const existing = session?.draft ?? {};
    await setSession(userId, "GALLERY_WAITING_TITLE", existing);
    await sendTelegramMessage({
      chat_id: chatId,
      text:
        "<b>Ubah Data Gallery</b>\n\n" +
        "Masukkan <b>judul</b> gallery:\n" +
        `<i>Sebelumnya: ${existing.title ?? "-"}</i>`,
      parse_mode: "HTML",
    });
    return true;
  }

  if (data === "gallery_confirm_cancel") {
    const session = await getSession(userId);
    const blobUrl = session?.draft?.imageUrl;
    await clearSession(userId);
    if (blobUrl) await tryDeleteBlob(blobUrl);
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u274C Penambahan gallery dibatalkan.",
      parse_mode: "HTML",
      reply_markup: GALLERY_MENU_KB,
    });
    return true;
  }

  return false;
}

/**
 * Called from /cancel handler when session is a gallery wizard state.
 * Cleans up orphaned Blob if upload was done but INSERT not yet executed.
 */
export async function cancelGalleryWizard(
  chatId: number,
  userId: number
): Promise<void> {
  const session = await getSession(userId);
  const blobUrl = session?.draft?.imageUrl;
  await clearSession(userId);
  if (blobUrl) await tryDeleteBlob(blobUrl);
  await sendTelegramMessage({
    chat_id: chatId,
    text: "\u274C Penambahan gallery dibatalkan.",
    parse_mode: "HTML",
    reply_markup: GALLERY_MENU_KB,
  });
}