/**
 * src/lib/telegram-product-image-edit.ts
 *
 * Product image replacement wizard for Telegram CMS.
 *
 * Flow:
 *   edit_field:image:<productId>  (triggered from field selector in telegram-edit-product.ts)
 *   → PRODUCT_EDIT_IMAGE_WAITING  (send photo or document)
 *   → download + validate (magic bytes, size)
 *   → upload to Vercel Blob: products/<timestamp>.<ext>
 *   → PRODUCT_EDIT_IMAGE_CONFIRM  (review screen)
 *   → product_image_save  → UPDATE public.products SET image_url = $1 WHERE id = $2
 *                        → delete old Blob if Vercel Blob URL
 *   → product_image_cancel / /cancel → delete new Blob, clearSession
 *
 * SECURITY:
 *  - server-only
 *  - admin whitelist enforced by caller
 *  - productId validated: from session, not callback alone
 *  - parameterized SQL only
 *  - magic-byte MIME validation
 *  - no bot token, file_id, Blob URL, or DB URL logged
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
const ALLOWED_MIMES  = ["image/jpeg", "image/png", "image/webp"] as const;

// Magic byte signatures
const MAGIC: Array<{ bytes: number[]; mime: string }> = [
  { bytes: [0xff, 0xd8, 0xff],       mime: "image/jpeg" },
  { bytes: [0x89, 0x50, 0x4e, 0x47], mime: "image/png"  },
  { bytes: [0x52, 0x49, 0x46, 0x46], mime: "image/webp" }, // RIFF....WEBP
];

// ── Keyboards ──────────────────────────────────────────────────────────────────

const PRODUCTS_MENU_KB: InlineKeyboardMarkup = {
  inline_keyboard: [[{ text: "\u{1F4E6} Kelola Produk", callback_data: "menu_products" }]],
};

const CONFIRM_IMAGE_KB: InlineKeyboardMarkup = {
  inline_keyboard: [
    [{ text: "\u2705 Simpan Gambar", callback_data: "product_image_save"   }],
    [{ text: "\u274C Batalkan",      callback_data: "product_image_cancel" }],
  ],
};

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
    console.warn("[product-image-edit] Blob cleanup warning:", err instanceof Error ? err.message : "unknown");
  }
}

// ── DB helpers ─────────────────────────────────────────────────────────────────

interface ProductRow {
  id:        string;
  name:      string;
  image_url: string | null;
}

async function getProductById(id: string): Promise<ProductRow | null> {
  const { rows } = await getPool().query<ProductRow>(
    "SELECT id, name, image_url FROM public.products WHERE id = $1 LIMIT 1",
    [id]
  );
  return rows[0] ?? null;
}

// ── Public API ─────────────────────────────────────────────────────────────────

/**
 * Start the product image replacement wizard.
 * Called when admin selects "🖼️ Ganti Gambar" from field selector.
 * productId comes from callback data — validated against DB.
 */
export async function startProductImageEdit(
  chatId:    number,
  userId:    number,
  productId: string
): Promise<void> {
  try {
    const product = await getProductById(productId);
    if (!product) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Produk tidak ditemukan.",
        parse_mode: "HTML",
        reply_markup: PRODUCTS_MENU_KB,
      });
      return;
    }

    await setSession(userId, "PRODUCT_EDIT_IMAGE_WAITING", {
      productImageId:     product.id,
      productImageName:   product.name,
      productImageOldUrl: product.image_url ?? "",
    });

    await sendTelegramMessage({
      chat_id: chatId,
      text:
        "<b>\u{1F5BC}\uFE0F Ganti Gambar</b>\n\n" +
        `Produk: <b>${product.name}</b>\n\n` +
        `Gambar saat ini: ${product.image_url ? "\u2705 tersedia" : "\u274C belum ada"}\n\n` +
        "Kirim gambar baru.\n" +
        "<i>Format: JPEG, PNG, atau WebP. Maksimal 10 MB.\n" +
        "Bisa dikirim sebagai foto atau file/dokumen.</i>",
      parse_mode: "HTML",
    });
  } catch (err) {
    console.error("[product-image-edit] startProductImageEdit:", err instanceof Error ? err.message : "unknown");
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u274C Gagal memulai ganti gambar. Coba lagi.",
      parse_mode: "HTML",
      reply_markup: PRODUCTS_MENU_KB,
    });
  }
}

/**
 * Handle photo/document message when state = PRODUCT_EDIT_IMAGE_WAITING.
 * Downloads, validates, uploads to Vercel Blob, then shows confirm screen.
 */
export async function handleProductImagePhoto(
  chatId:   number,
  userId:   number,
  photos:   TelegramPhotoSize[]
): Promise<void> {
  const session = await getSession(userId);
  if (!session || session.state !== "PRODUCT_EDIT_IMAGE_WAITING") return;

  const { productImageId, productImageName, productImageOldUrl } = session.draft;
  if (!productImageId) {
    await clearSession(userId);
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u274C Sesi tidak valid. Ketik /cancel dan mulai ulang.",
      parse_mode: "HTML",
      reply_markup: PRODUCTS_MENU_KB,
    });
    return;
  }

  const photo = photos.reduce((best, cur) => {
    const bs = best.file_size ?? best.width * best.height;
    const cs = cur.file_size  ?? cur.width  * cur.height;
    return cs > bs ? cur : best;
  });

  console.log("[product-image-edit] Product image replacement started");

  let newBlobUrl: string | null = null;
  let newBlobPath: string | null = null;

  try {
    const { buffer, mime } = await downloadAndValidate(photo.file_id, photo.file_size);
    const ext      = extForMime(mime);
    const blobName = `products/${Date.now()}.${ext}`;

    const blob = await put(blobName, buffer, {
      access:      "public",
      contentType: mime,
    });
    newBlobUrl  = blob.url;
    newBlobPath = blob.pathname;

    // Save to session for confirmation
    await setSession(userId, "PRODUCT_EDIT_IMAGE_CONFIRM", {
      productImageId,
      productImageName,
      productImageOldUrl,
      productImageNewUrl:  newBlobUrl,
      productImageNewPath: newBlobPath,
    });

    await sendTelegramMessage({
      chat_id: chatId,
      text:
        "<b>\u{1F5BC}\uFE0F Ganti Gambar</b>\n\n" +
        `Produk: <b>${productImageName ?? productImageId}</b>\n\n` +
        `Gambar lama: ${productImageOldUrl ? "\u2705 tersedia" : "\u274C tidak ada"}\n` +
        "Gambar baru: \u2705 berhasil di-upload\n\n" +
        "Ganti gambar sekarang?",
      parse_mode: "HTML",
      reply_markup: CONFIRM_IMAGE_KB,
    });

  } catch (err) {
    // Cleanup new blob if upload succeeded but something failed after
    if (newBlobUrl && isVercelBlobUrl(newBlobUrl)) {
      await tryDeleteBlob(newBlobUrl);
    }
    const msg = err instanceof UserFacingError
      ? err.message
      : "\u274C Gambar gagal di-upload. Coba lagi.";
    if (!(err instanceof UserFacingError)) {
      console.error("[product-image-edit] photo upload:", err instanceof Error ? err.message : "unknown");
    }
    await sendTelegramMessage({
      chat_id: chatId,
      text: msg,
      parse_mode: "HTML",
    });
  }
}

/**
 * Cancel product image edit wizard. Cleans up any new Blob that was uploaded.
 */
export async function cancelProductImageEdit(
  chatId: number,
  userId: number
): Promise<void> {
  const session = await getSession(userId);
  if (session) {
    const { productImageNewUrl } = session.draft;
    if (productImageNewUrl && isVercelBlobUrl(productImageNewUrl)) {
      await tryDeleteBlob(productImageNewUrl);
    }
  }
  await clearSession(userId);
  await sendTelegramMessage({
    chat_id: chatId,
    text: "\u274C Penggantian gambar dibatalkan.",
    parse_mode: "HTML",
    reply_markup: PRODUCTS_MENU_KB,
  });
}

/**
 * Handle product_image_save / product_image_cancel callbacks.
 * Returns true if consumed.
 */
export async function handleProductImageCallback(
  chatId: number,
  userId: number,
  data:   string
): Promise<boolean> {

  // ── product_image_save ──────────────────────────────────────────────────────
  if (data === "product_image_save") {
    const session = await getSession(userId);

    if (!session || session.state !== "PRODUCT_EDIT_IMAGE_CONFIRM") {
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Sesi tidak valid. Silakan mulai ulang.",
        parse_mode: "HTML",
        reply_markup: PRODUCTS_MENU_KB,
      });
      return true;
    }

    const {
      productImageId,
      productImageName,
      productImageNewUrl,
      productImageNewPath,
      productImageOldUrl,
    } = session.draft;

    // Validate all required session fields
    if (!productImageId || !productImageNewUrl || !productImageNewPath) {
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Data sesi tidak lengkap. Gunakan /cancel dan mulai ulang.",
        parse_mode: "HTML",
        reply_markup: PRODUCTS_MENU_KB,
      });
      return true;
    }

    // Re-verify product still exists (race safety)
    let product: ProductRow | null;
    try {
      product = await getProductById(productImageId);
    } catch (err) {
      console.error("[product-image-edit] re-verify:", err instanceof Error ? err.message : "unknown");
      product = null;
    }
    if (!product) {
      // Cleanup new blob since DB row is gone
      if (isVercelBlobUrl(productImageNewUrl)) await tryDeleteBlob(productImageNewUrl);
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Produk tidak ditemukan. Gambar baru dihapus.",
        parse_mode: "HTML",
        reply_markup: PRODUCTS_MENU_KB,
      });
      return true;
    }

    // UPDATE database — parameterized, productImageId from session (trusted)
    try {
      const result = await getPool().query(
        "UPDATE public.products SET image_url = $1, updated_at = NOW() WHERE id = $2",
        [productImageNewUrl, productImageId]
      );

      if ((result.rowCount ?? 0) === 0) {
        // DB update failed silently — cleanup new blob
        if (isVercelBlobUrl(productImageNewUrl)) await tryDeleteBlob(productImageNewUrl);
        await clearSession(userId);
        await sendTelegramMessage({
          chat_id: chatId,
          text: "\u274C Gambar gagal disimpan (produk tidak ditemukan).",
          parse_mode: "HTML",
          reply_markup: PRODUCTS_MENU_KB,
        });
        return true;
      }

      // DB updated — clear session first
      await clearSession(userId);
      console.log("[product-image-edit] Product image updated");

      // Cleanup old Blob ONLY if it is a Vercel Blob URL
      if (productImageOldUrl && isVercelBlobUrl(productImageOldUrl)) {
        await tryDeleteBlob(productImageOldUrl);
      }

      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "\u2705 Gambar produk berhasil diganti.\n\n" +
          `Produk: <b>${productImageName ?? productImageId}</b>\n` +
          "Gambar baru: \u2705 tersimpan",
        parse_mode: "HTML",
        reply_markup: PRODUCTS_MENU_KB,
      });

    } catch (err) {
      // DB failed — cleanup new blob, preserve old
      console.error("[product-image-edit] UPDATE:", err instanceof Error ? err.message : "unknown");
      if (isVercelBlobUrl(productImageNewUrl)) await tryDeleteBlob(productImageNewUrl);
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Gambar gagal disimpan. Gambar lama tetap aktif.",
        parse_mode: "HTML",
        reply_markup: PRODUCTS_MENU_KB,
      });
    }
    return true;
  }

  // ── product_image_cancel ────────────────────────────────────────────────────
  if (data === "product_image_cancel") {
    await cancelProductImageEdit(chatId, userId);
    return true;
  }

  return false;
}