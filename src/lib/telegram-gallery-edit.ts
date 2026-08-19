/**
 * src/lib/telegram-gallery-edit.ts
 *
 * Edit Gallery wizard for Telegram CMS.
 *
 * Flow (metadata fields):
 *   gallery_edit → list → gallery_edit_select:<id> → detail
 *   gallery_edit_field:title|slug|alt|active:<id>
 *     → GALLERY_EDIT_WAITING_* (text input) or inline keyboard (active)
 *     → GALLERY_EDIT_CONFIRM_FIELD (review)
 *     → gallery_edit_confirm_save → UPDATE public.gallery
 *
 * Flow (image replacement):
 *   gallery_edit_field:image:<id>
 *     → GALLERY_EDIT_WAITING_IMAGE (awaiting photo)
 *     → upload Blob → GALLERY_EDIT_CONFIRM_IMAGE (review)
 *     → gallery_edit_image_save → UPDATE image_url, delete old Blob
 *
 * SECURITY: server-only, parameterized SQL, no secrets logged,
 *           column whitelist for UPDATE, atomic image replacement.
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
const SLUG_RE        = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Magic byte signatures
const MAGIC: Array<{ bytes: number[]; mime: string }> = [
  { bytes: [0xff, 0xd8, 0xff],       mime: "image/jpeg" },
  { bytes: [0x89, 0x50, 0x4e, 0x47], mime: "image/png"  },
  { bytes: [0x52, 0x49, 0x46, 0x46], mime: "image/webp" }, // RIFF....WEBP
];

// ── Field whitelist (prevents SQL injection) ───────────────────────────────────

/** Maps wizard field key → DB column name. Never expose to users. */
const COL_MAP: Record<string, string> = {
  title:  "title",
  slug:   "slug",
  alt:    "alt_text",
  active: "is_active",
  // 'image' → handled separately (image_url), not in this map
};

const FIELD_LABEL: Record<string, string> = {
  title:  "Judul",
  slug:   "Slug",
  alt:    "Alt Text",
  active: "Status",
  image:  "Gambar",
};

// ── DB types ───────────────────────────────────────────────────────────────────

interface GalleryRow {
  id:         string;
  title:      string;
  slug:       string;
  alt_text:   string;
  image_url:  string | null;
  is_active:  boolean;
  sort_order: number;
}

// ── Keyboards ──────────────────────────────────────────────────────────────────

const GALLERY_MENU_KB: InlineKeyboardMarkup = {
  inline_keyboard: [[{ text: "\u{1F5BC}\uFE0F Kelola Gallery", callback_data: "menu_gallery" }]],
};

function buildFieldSelectorKB(galleryId: string): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: "\u{1F4DD} Judul",           callback_data: `gallery_edit_field:title:${galleryId}`  }],
      [{ text: "\u{1F517} Slug",            callback_data: `gallery_edit_field:slug:${galleryId}`   }],
      [{ text: "\u{1F5BC}\uFE0F Ganti Gambar", callback_data: `gallery_edit_field:image:${galleryId}` }],
      [{ text: "\u267F Alt Text",           callback_data: `gallery_edit_field:alt:${galleryId}`    }],
      [{ text: "\u{1F504} Status",          callback_data: `gallery_edit_field:active:${galleryId}` }],
      [{ text: "\u2B05\uFE0F Kembali",      callback_data: "gallery_edit"                           }],
    ],
  };
}

const ACTIVE_KB: InlineKeyboardMarkup = {
  inline_keyboard: [
    [
      { text: "\u2705 Aktif",    callback_data: "gallery_edit_active_yes" },
      { text: "\u26D4 Nonaktif", callback_data: "gallery_edit_active_no"  },
    ],
    [{ text: "\u274C Batalkan", callback_data: "gallery_edit_cancel" }],
  ],
};

const CONFIRM_FIELD_KB: InlineKeyboardMarkup = {
  inline_keyboard: [
    [{ text: "\u2705 Simpan Perubahan", callback_data: "gallery_edit_confirm_save"   }],
    [{ text: "\u274C Batalkan",         callback_data: "gallery_edit_confirm_cancel" }],
  ],
};

const CONFIRM_IMAGE_KB: InlineKeyboardMarkup = {
  inline_keyboard: [
    [{ text: "\u2705 Simpan Gambar", callback_data: "gallery_edit_image_save"   }],
    [{ text: "\u274C Batalkan",      callback_data: "gallery_edit_image_cancel" }],
  ],
};

// ── DB helpers ─────────────────────────────────────────────────────────────────

async function getAllGalleries(): Promise<Array<{ id: string; title: string; is_active: boolean }>> {
  const { rows } = await getPool().query<{ id: string; title: string; is_active: boolean }>(
    "SELECT id, title, is_active FROM public.gallery ORDER BY sort_order ASC"
  );
  return rows;
}

async function getGalleryById(id: string): Promise<GalleryRow | null> {
  const { rows } = await getPool().query<GalleryRow>(
    "SELECT id, title, slug, alt_text, image_url, is_active, sort_order FROM public.gallery WHERE id = $1",
    [id]
  );
  return rows[0] ?? null;
}

async function isSlugTakenExcluding(slug: string, excludeId: string): Promise<boolean> {
  const { rows } = await getPool().query(
    "SELECT id FROM public.gallery WHERE slug = $1 AND id != $2 LIMIT 1",
    [slug, excludeId]
  );
  return rows.length > 0;
}

// ── Image helpers ──────────────────────────────────────────────────────────────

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
  if (!gfJson.ok || !gfJson.result?.file_path) throw new Error("getFile failed");

  const filePath = gfJson.result.file_path;
  const fileSize = gfJson.result.file_size ?? declaredSize ?? 0;
  if (fileSize > MAX_FILE_BYTES) throw new UserFacingError("\u274C Ukuran gambar maksimal 10 MB.");

  const dlRes = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`);
  if (!dlRes.ok) throw new Error(`Download HTTP ${dlRes.status}`);

  const buffer = Buffer.from(await dlRes.arrayBuffer());
  if (buffer.byteLength > MAX_FILE_BYTES) throw new UserFacingError("\u274C Ukuran gambar maksimal 10 MB.");

  const mime = detectMime(buffer);
  if (!mime || !(ALLOWED_MIMES as readonly string[]).includes(mime)) {
    throw new UserFacingError("\u274C Format gambar tidak didukung. Gunakan JPEG, PNG, atau WebP.");
  }
  return { buffer, mime };
}

async function uploadToBlob(buffer: Buffer, mime: string): Promise<{ url: string; pathname: string }> {
  const ext      = extForMime(mime);
  const pathname = `gallery/edit-${Date.now()}.${ext}`;
  const result   = await put(pathname, buffer, {
    access:          "public",
    contentType:     mime,
    addRandomSuffix: false,
  });
  return { url: result.url, pathname: result.pathname };
}

async function tryDeleteBlob(blobUrl: string): Promise<void> {
  try {
    await del(blobUrl);
    console.log("[gallery-edit] Blob cleanup succeeded");
  } catch (err) {
    console.error("[gallery-edit] Blob cleanup failed:", err instanceof Error ? err.message : "unknown");
  }
}

// ── Text helpers ───────────────────────────────────────────────────────────────

function buildDetailText(g: GalleryRow): string {
  return (
    "<b>\u270F\uFE0F Edit Gallery</b>\n\n" +
    `Judul: <b>${g.title}</b>\n` +
    `Slug: <code>${g.slug}</code>\n` +
    `Alt: ${g.alt_text}\n` +
    `Gambar: ${g.image_url ? "\u2705 tersedia" : "\u274C tidak ada"}\n` +
    `Status: ${g.is_active ? "Aktif \u2705" : "Nonaktif \u26D4"}\n` +
    `Sort order: ${g.sort_order}\n\n` +
    "Pilih field yang ingin diubah:"
  );
}

// ── Public API ─────────────────────────────────────────────────────────────────

/** Show list of all galleries for edit selection. */
export async function showGalleryEditList(chatId: number): Promise<void> {
  try {
    const list = await getAllGalleries();
    if (list.length === 0) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: "Belum ada gallery.",
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
      return;
    }
    const rows = list.map(g => [{
      text:          `\u270F\uFE0F ${g.title}${g.is_active ? "" : " (nonaktif)"}`,
      callback_data: `gallery_edit_select:${g.id}`,
    }]);
    rows.push([{ text: "\u2B05\uFE0F Kembali", callback_data: "menu_gallery" }]);
    await sendTelegramMessage({
      chat_id: chatId,
      text: "<b>\u270F\uFE0F Edit Gallery</b>\n\nPilih gallery yang ingin diedit:",
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: rows },
    });
  } catch (err) {
    console.error("[gallery-edit] showList:", err instanceof Error ? err.message : "unknown");
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u274C Gagal memuat daftar gallery.",
      parse_mode: "HTML",
      reply_markup: GALLERY_MENU_KB,
    });
  }
}

/** Show detail + field selector for a specific gallery. */
export async function showGalleryEditDetail(
  chatId:    number,
  userId:    number,
  galleryId: string
): Promise<void> {
  await clearSession(userId);
  try {
    const g = await getGalleryById(galleryId);
    if (!g) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Gallery tidak ditemukan.",
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
      return;
    }
    await sendTelegramMessage({
      chat_id: chatId,
      text: buildDetailText(g),
      parse_mode: "HTML",
      reply_markup: buildFieldSelectorKB(g.id),
    });
  } catch (err) {
    console.error("[gallery-edit] showDetail:", err instanceof Error ? err.message : "unknown");
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u274C Gagal memuat detail gallery.",
      parse_mode: "HTML",
      reply_markup: GALLERY_MENU_KB,
    });
  }
}

/** Start editing a specific field for a gallery. */
export async function handleGalleryEditFieldSelect(
  chatId:    number,
  userId:    number,
  field:     string,
  galleryId: string
): Promise<void> {
  const knownFields = ["title", "slug", "alt", "active", "image"];
  if (!knownFields.includes(field)) {
    await sendTelegramMessage({ chat_id: chatId, text: "\u274C Field tidak dikenal.", parse_mode: "HTML" });
    return;
  }

  try {
    const g = await getGalleryById(galleryId);
    if (!g) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Gallery tidak ditemukan.",
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
      return;
    }

    if (field === "title") {
      await setSession(userId, "GALLERY_EDIT_WAITING_TITLE", {
        galleryEditId:    galleryId,
        galleryEditField: "title",
        galleryEditOldValue: g.title,
      });
      await sendTelegramMessage({
        chat_id: chatId,
        text: `<b>Edit Judul</b>\n\nJudul saat ini: <b>${g.title}</b>\n\nMasukkan judul baru:`,
        parse_mode: "HTML",
      });

    } else if (field === "slug") {
      await setSession(userId, "GALLERY_EDIT_WAITING_SLUG", {
        galleryEditId:    galleryId,
        galleryEditField: "slug",
        galleryEditOldValue: g.slug,
      });
      await sendTelegramMessage({
        chat_id: chatId,
        text: `<b>Edit Slug</b>\n\nSlug saat ini: <code>${g.slug}</code>\n\nMasukkan slug baru:`,
        parse_mode: "HTML",
      });

    } else if (field === "alt") {
      await setSession(userId, "GALLERY_EDIT_WAITING_ALT", {
        galleryEditId:    galleryId,
        galleryEditField: "alt",
        galleryEditOldValue: g.alt_text,
      });
      await sendTelegramMessage({
        chat_id: chatId,
        text: `<b>Edit Alt Text</b>\n\nAlt saat ini: ${g.alt_text}\n\nMasukkan alt text baru:`,
        parse_mode: "HTML",
      });

    } else if (field === "active") {
      const currentStatus = g.is_active ? "Aktif \u2705" : "Nonaktif \u26D4";
      await setSession(userId, "GALLERY_EDIT_WAITING_ACTIVE", {
        galleryEditId:    galleryId,
        galleryEditField: "active",
        galleryEditOldValue: String(g.is_active),
      });
      await sendTelegramMessage({
        chat_id: chatId,
        text: `<b>Edit Status</b>\n\nStatus saat ini: ${currentStatus}\n\nPilih status baru:`,
        parse_mode: "HTML",
        reply_markup: ACTIVE_KB,
      });

    } else if (field === "image") {
      await setSession(userId, "GALLERY_EDIT_WAITING_IMAGE", {
        galleryEditId:    galleryId,
        galleryEditField: "image",
        galleryEditOldBlobUrl: g.image_url ?? "",
      });
      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "<b>\u{1F5BC}\uFE0F Ganti Gambar</b>\n\n" +
          "Kirim gambar baru.\n" +
          "<i>Format: JPEG, PNG, atau WebP. Maks. 10 MB.</i>",
        parse_mode: "HTML",
      });
    }

  } catch (err) {
    console.error("[gallery-edit] fieldSelect:", err instanceof Error ? err.message : "unknown");
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u274C Gagal memproses permintaan.",
      parse_mode: "HTML",
      reply_markup: GALLERY_MENU_KB,
    });
    await clearSession(userId);
  }
}

/**
 * Handle text messages during gallery edit wizard.
 * States: GALLERY_EDIT_WAITING_TITLE | SLUG | ALT
 */
export async function handleGalleryEditText(
  chatId: number,
  userId: number,
  text:   string
): Promise<void> {
  const session = await getSession(userId);
  if (!session) return;

  const { state, draft } = session;
  const galleryId = draft.galleryEditId;
  if (!galleryId) { await clearSession(userId); return; }

  switch (state) {
    case "GALLERY_EDIT_WAITING_TITLE": {
      const newTitle = text.trim();
      if (!newTitle || newTitle.length > 200) {
        await sendTelegramMessage({
          chat_id: chatId,
          text: "\u274C Judul tidak valid (kosong atau terlalu panjang). Coba lagi:",
          parse_mode: "HTML",
        });
        return;
      }
      await setSession(userId, "GALLERY_EDIT_CONFIRM_FIELD", { ...draft, galleryEditNewValue: newTitle });
      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "<b>Review Perubahan</b>\n\n" +
          `Lama: ${draft.galleryEditOldValue ?? "-"}\n` +
          `Baru: <b>${newTitle}</b>\n\n` +
          "Simpan perubahan?",
        parse_mode: "HTML",
        reply_markup: CONFIRM_FIELD_KB,
      });
      break;
    }

    case "GALLERY_EDIT_WAITING_SLUG": {
      const newSlug = text.trim().toLowerCase();
      if (!SLUG_RE.test(newSlug)) {
        await sendTelegramMessage({
          chat_id: chatId,
          text: "\u274C Slug tidak valid. Gunakan huruf kecil, angka, dan tanda hubung.\nContoh: <code>gallery-08</code>\n\nCoba lagi:",
          parse_mode: "HTML",
        });
        return;
      }
      if (await isSlugTakenExcluding(newSlug, galleryId)) {
        await sendTelegramMessage({
          chat_id: chatId,
          text: `\u274C Slug <code>${newSlug}</code> sudah digunakan gallery lain. Masukkan slug lain:`,
          parse_mode: "HTML",
        });
        return;
      }
      await setSession(userId, "GALLERY_EDIT_CONFIRM_FIELD", { ...draft, galleryEditNewValue: newSlug });
      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "<b>Review Perubahan</b>\n\n" +
          `Lama: <code>${draft.galleryEditOldValue ?? "-"}</code>\n` +
          `Baru: <code>${newSlug}</code>\n\n` +
          "Simpan perubahan?",
        parse_mode: "HTML",
        reply_markup: CONFIRM_FIELD_KB,
      });
      break;
    }

    case "GALLERY_EDIT_WAITING_ALT": {
      const newAlt = text.trim();
      if (!newAlt || newAlt.length > 300) {
        await sendTelegramMessage({
          chat_id: chatId,
          text: "\u274C Alt text tidak valid. Coba lagi:",
          parse_mode: "HTML",
        });
        return;
      }
      await setSession(userId, "GALLERY_EDIT_CONFIRM_FIELD", { ...draft, galleryEditNewValue: newAlt });
      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "<b>Review Perubahan</b>\n\n" +
          `Lama: ${draft.galleryEditOldValue ?? "-"}\n` +
          `Baru: ${newAlt}\n\n` +
          "Simpan perubahan?",
        parse_mode: "HTML",
        reply_markup: CONFIRM_FIELD_KB,
      });
      break;
    }

    case "GALLERY_EDIT_WAITING_ACTIVE":
    case "GALLERY_EDIT_CONFIRM_FIELD":
    case "GALLERY_EDIT_CONFIRM_IMAGE":
    case "GALLERY_EDIT_WAITING_IMAGE":
      await sendTelegramMessage({
        chat_id: chatId,
        text: "Silakan gunakan tombol di atas untuk melanjutkan.",
        parse_mode: "HTML",
      });
      break;

    default:
      break;
  }
}

/**
 * Handle photo sent during GALLERY_EDIT_WAITING_IMAGE.
 * The caller (route.ts) already selected the largest photo.
 */
export async function handleGalleryEditPhoto(
  chatId:  number,
  userId:  number,
  photos:  TelegramPhotoSize[]
): Promise<void> {
  const session = await getSession(userId);
  if (!session || session.state !== "GALLERY_EDIT_WAITING_IMAGE") return;

  const { draft } = session;
  const galleryId = draft.galleryEditId;
  if (!galleryId) { await clearSession(userId); return; }

  const photo = photos[0];

  try {
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u23F3 Mengupload gambar baru ke Vercel Blob...",
      parse_mode: "HTML",
    });

    const { buffer, mime } = await downloadAndValidate(photo.file_id, photo.file_size);
    const { url, pathname } = await uploadToBlob(buffer, mime);

    await setSession(userId, "GALLERY_EDIT_CONFIRM_IMAGE", {
      ...draft,
      galleryEditNewBlobUrl:  url,
      galleryEditNewBlobPath: pathname,
    });

    await sendTelegramMessage({
      chat_id: chatId,
      text:
        "<b>\u{1F5BC}\uFE0F Ganti Gambar</b>\n\n" +
        `Gambar lama: ${draft.galleryEditOldBlobUrl ? "\u2705 tersedia" : "\u274C tidak ada"}\n` +
        "Gambar baru: \u2705 berhasil di-upload\n\n" +
        "Ganti gambar sekarang?",
      parse_mode: "HTML",
      reply_markup: CONFIRM_IMAGE_KB,
    });

  } catch (err) {
    if (err instanceof UserFacingError) {
      await sendTelegramMessage({ chat_id: chatId, text: err.message, parse_mode: "HTML" });
      return;
    }
    console.error("[gallery-edit] handlePhoto:", err instanceof Error ? err.message : "unknown");
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u274C Gagal mengupload gambar. Silakan coba lagi.",
      parse_mode: "HTML",
    });
  }
}

/**
 * Cancel the gallery edit wizard.
 * Cleans up any uploaded blob that was pending confirmation.
 */
export async function cancelGalleryEditWizard(
  chatId: number,
  userId: number
): Promise<void> {
  const session    = await getSession(userId);
  const newBlobUrl = session?.draft?.galleryEditNewBlobUrl;
  await clearSession(userId);
  if (newBlobUrl) await tryDeleteBlob(newBlobUrl);
  await sendTelegramMessage({
    chat_id: chatId,
    text: "\u274C Edit gallery dibatalkan.",
    parse_mode: "HTML",
    reply_markup: GALLERY_MENU_KB,
  });
}

/**
 * Handle all gallery_edit_* callbacks.
 * Returns true if the callback was handled by this module.
 */
export async function handleGalleryEditCallback(
  chatId: number,
  userId: number,
  data:   string
): Promise<boolean> {

  // ── gallery_edit_select:<uuid> ─────────────────────────────────────────────
  if (data.startsWith("gallery_edit_select:")) {
    const id = data.slice("gallery_edit_select:".length);
    if (id) await showGalleryEditDetail(chatId, userId, id);
    return true;
  }

  // ── gallery_edit_field:<field>:<uuid> ──────────────────────────────────────
  if (data.startsWith("gallery_edit_field:")) {
    const rest  = data.slice("gallery_edit_field:".length);
    const colon = rest.indexOf(":");
    if (colon !== -1) {
      const field = rest.slice(0, colon);
      const id    = rest.slice(colon + 1);
      if (field && id) await handleGalleryEditFieldSelect(chatId, userId, field, id);
    }
    return true;
  }

  // ── gallery_edit_active_yes/no ─────────────────────────────────────────────
  if (data === "gallery_edit_active_yes" || data === "gallery_edit_active_no") {
    const session = await getSession(userId);
    if (!session || session.state !== "GALLERY_EDIT_WAITING_ACTIVE") return false;

    const isActive   = data === "gallery_edit_active_yes";
    const statusNew  = isActive ? "Aktif \u2705" : "Nonaktif \u26D4";
    const statusOld  = session.draft.galleryEditOldValue === "true" ? "Aktif \u2705" : "Nonaktif \u26D4";

    await setSession(userId, "GALLERY_EDIT_CONFIRM_FIELD", {
      ...session.draft,
      galleryEditNewValue: String(isActive),
    });
    await sendTelegramMessage({
      chat_id: chatId,
      text:
        "<b>Review Perubahan</b>\n\n" +
        `Lama: ${statusOld}\n` +
        `Baru: ${statusNew}\n\n` +
        "Simpan perubahan?",
      parse_mode: "HTML",
      reply_markup: CONFIRM_FIELD_KB,
    });
    return true;
  }

  // ── gallery_edit_confirm_save ──────────────────────────────────────────────
  if (data === "gallery_edit_confirm_save") {
    const session = await getSession(userId);
    if (!session || session.state !== "GALLERY_EDIT_CONFIRM_FIELD") return true;

    const { galleryEditId, galleryEditField, galleryEditNewValue } = session.draft;
    if (!galleryEditId || !galleryEditField || galleryEditNewValue === undefined) {
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Data tidak lengkap. Gunakan /cancel lalu mulai ulang.",
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
      return true;
    }

    // Column from whitelist ONLY — never user input
    const column = COL_MAP[galleryEditField];
    if (!column) {
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Field tidak dikenal.",
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
      return true;
    }

    try {
      // Cast boolean for is_active
      const dbValue: string | boolean =
        galleryEditField === "active"
          ? galleryEditNewValue === "true"
          : galleryEditNewValue;

      // Column name comes from COL_MAP whitelist — safe to interpolate
      await getPool().query(
        `UPDATE public.gallery SET ${column} = $1, updated_at = NOW() WHERE id = $2`,
        [dbValue, galleryEditId]
      );
      await clearSession(userId);

      const label = FIELD_LABEL[galleryEditField] ?? galleryEditField;
      await sendTelegramMessage({
        chat_id: chatId,
        text: `\u2705 ${label} berhasil diperbarui.`,
        parse_mode: "HTML",
        reply_markup: {
          inline_keyboard: [
            [{ text: "\u270F\uFE0F Edit lagi",              callback_data: `gallery_edit_select:${galleryEditId}` }],
            [{ text: "\u2B05\uFE0F Kembali ke Gallery", callback_data: "menu_gallery"                       }],
          ],
        },
      });
    } catch (err) {
      console.error("[gallery-edit] confirm_save UPDATE:", err instanceof Error ? err.message : "unknown");
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Gagal menyimpan perubahan.",
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
    }
    return true;
  }

  // ── gallery_edit_confirm_cancel ────────────────────────────────────────────
  if (data === "gallery_edit_confirm_cancel" || data === "gallery_edit_cancel") {
    const session   = await getSession(userId);
    const galleryId = session?.draft?.galleryEditId;
    await clearSession(userId);
    if (galleryId) {
      await showGalleryEditDetail(chatId, userId, galleryId);
    } else {
      await showGalleryEditList(chatId);
    }
    return true;
  }

  // ── gallery_edit_image_save ────────────────────────────────────────────────
  if (data === "gallery_edit_image_save") {
    const session = await getSession(userId);
    if (!session || session.state !== "GALLERY_EDIT_CONFIRM_IMAGE") return true;

    const { galleryEditId, galleryEditNewBlobUrl, galleryEditOldBlobUrl } = session.draft;
    if (!galleryEditId || !galleryEditNewBlobUrl) {
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Data tidak lengkap.",
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
      return true;
    }

    try {
      // Step 1: UPDATE DB → new URL
      await getPool().query(
        "UPDATE public.gallery SET image_url = $1, updated_at = NOW() WHERE id = $2",
        [galleryEditNewBlobUrl, galleryEditId]
      );

      // Step 2: Clear session (DB is now consistent)
      await clearSession(userId);

      // Step 3: Try delete old blob (non-critical, failure is logged only)
      if (galleryEditOldBlobUrl) {
        await tryDeleteBlob(galleryEditOldBlobUrl);
      }

      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u2705 Gambar berhasil diganti.",
        parse_mode: "HTML",
        reply_markup: {
          inline_keyboard: [
            [{ text: "\u270F\uFE0F Edit lagi",              callback_data: `gallery_edit_select:${galleryEditId}` }],
            [{ text: "\u2B05\uFE0F Kembali ke Gallery", callback_data: "menu_gallery"                       }],
          ],
        },
      });

    } catch (err) {
      console.error("[gallery-edit] image_save UPDATE:", err instanceof Error ? err.message : "unknown");
      // DB UPDATE failed → delete the NEW blob to avoid orphan
      await tryDeleteBlob(galleryEditNewBlobUrl);
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Gagal mengganti gambar. Blob baru telah dihapus. Coba lagi.",
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
    }
    return true;
  }

  // ── gallery_edit_image_cancel ──────────────────────────────────────────────
  if (data === "gallery_edit_image_cancel") {
    const session    = await getSession(userId);
    const newBlobUrl = session?.draft?.galleryEditNewBlobUrl;
    const galleryId  = session?.draft?.galleryEditId;
    await clearSession(userId);
    if (newBlobUrl) await tryDeleteBlob(newBlobUrl);
    if (galleryId) {
      await showGalleryEditDetail(chatId, userId, galleryId);
    } else {
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Ganti gambar dibatalkan.",
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
    }
    return true;
  }

  return false;
}