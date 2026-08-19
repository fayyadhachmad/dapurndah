/**
 * src/lib/telegram-gallery-delete.ts
 *
 * Delete Gallery wizard for Telegram CMS.
 *
 * Flow:
 *   gallery_delete → list → gallery_delete_select:<id>
 *     → GALLERY_DELETE_CONFIRM (confirm screen)
 *     → gallery_delete_confirm:<id>
 *       → SELECT (race-safety re-check)
 *       → DELETE public.gallery WHERE id = $1
 *       → if success: try delete Vercel Blob (if applicable)
 *
 * SECURITY:
 *  - server-only
 *  - admin whitelist enforced by caller
 *  - session.galleryDeleteId must match callback id (prevents replay)
 *  - parameterized SQL only
 *  - Blob cleanup ONLY for *.public.blob.vercel-storage.com URLs
 *  - no secrets logged
 */

import "server-only";
import { Pool } from "pg";
import { del } from "@vercel/blob";
import { getSession, setSession, clearSession } from "@/lib/bot-session";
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

// ── Vercel Blob URL detection ──────────────────────────────────────────────────

/**
 * Returns true ONLY if the URL is a Vercel Blob URL belonging to this project's store.
 * Local paths (/images/...) and external URLs are NOT deleted.
 */
function isVercelBlobUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    // Vercel Blob public URLs: https://<store-id>.public.blob.vercel-storage.com/...
    return u.hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

// ── DB types ───────────────────────────────────────────────────────────────────

interface GalleryRow {
  id:        string;
  title:     string;
  slug:      string;
  image_url: string | null;
  is_active: boolean;
}

// ── Keyboards ──────────────────────────────────────────────────────────────────

const GALLERY_MENU_KB: InlineKeyboardMarkup = {
  inline_keyboard: [[{ text: "\u{1F5BC}\uFE0F Kelola Gallery", callback_data: "menu_gallery" }]],
};

function buildConfirmKB(galleryId: string): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: "\u2705 Ya, Hapus",    callback_data: `gallery_delete_confirm:${galleryId}` }],
      [{ text: "\u274C Batal",        callback_data: "gallery_delete_cancel"               }],
      [{ text: "\u2B05\uFE0F Kembali", callback_data: "gallery_delete_back"               }],
    ],
  };
}

// ── DB helpers ─────────────────────────────────────────────────────────────────

async function getAllGalleries(): Promise<Array<{ id: string; title: string; is_active: boolean }>> {
  const { rows } = await getPool().query<{ id: string; title: string; is_active: boolean }>(
    "SELECT id, title, is_active FROM public.gallery ORDER BY sort_order ASC"
  );
  return rows;
}

async function getGalleryById(id: string): Promise<GalleryRow | null> {
  const { rows } = await getPool().query<GalleryRow>(
    "SELECT id, title, slug, image_url, is_active FROM public.gallery WHERE id = $1 LIMIT 1",
    [id]
  );
  return rows[0] ?? null;
}

// ── Blob cleanup (non-critical — failure only logs, does not roll back DB) ──────

async function tryDeleteBlob(blobUrl: string): Promise<boolean> {
  try {
    await del(blobUrl);
    console.log("[gallery-delete] Blob cleanup succeeded");
    return true;
  } catch (err) {
    console.error("[gallery-delete] Blob cleanup failed:", err instanceof Error ? err.message : "unknown");
    return false;
  }
}

// ── Public API ─────────────────────────────────────────────────────────────────

/** Show list of all galleries for delete selection. */
export async function showGalleryDeleteList(chatId: number): Promise<void> {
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
      text:          `\u{1F5D1}\uFE0F ${g.title}${g.is_active ? "" : " (nonaktif)"}`,
      callback_data: `gallery_delete_select:${g.id}`,
    }]);
    rows.push([{ text: "\u2B05\uFE0F Kembali", callback_data: "menu_gallery" }]);
    await sendTelegramMessage({
      chat_id: chatId,
      text: "<b>\u{1F5D1}\uFE0F Hapus Gallery</b>\n\nPilih gallery yang ingin dihapus:",
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: rows },
    });
  } catch (err) {
    console.error("[gallery-delete] showList:", err instanceof Error ? err.message : "unknown");
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u274C Gagal memuat daftar gallery.",
      parse_mode: "HTML",
      reply_markup: GALLERY_MENU_KB,
    });
  }
}

/**
 * Handle all gallery_delete_* callbacks.
 * Returns true if the callback was consumed by this module.
 */
export async function handleGalleryDeleteCallback(
  chatId: number,
  userId: number,
  data:   string
): Promise<boolean> {

  // ── gallery_delete_select:<uuid> ───────────────────────────────────────────
  if (data.startsWith("gallery_delete_select:")) {
    const id = data.slice("gallery_delete_select:".length);
    if (!id) return true;

    try {
      const g = await getGalleryById(id);
      if (!g) {
        await sendTelegramMessage({
          chat_id: chatId,
          text: "\u274C Gallery tidak ditemukan.",
          parse_mode: "HTML",
          reply_markup: GALLERY_MENU_KB,
        });
        return true;
      }

      // Store galleryId in session — validated on confirm
      await setSession(userId, "GALLERY_DELETE_CONFIRM", {
        galleryDeleteId:       g.id,
        galleryDeleteTitle:    g.title,
        galleryDeleteSlug:     g.slug,
        galleryDeleteImageUrl: g.image_url ?? "",
      });

      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "<b>\u26A0\uFE0F Hapus Gallery</b>\n\n" +
          `Judul: <b>${g.title}</b>\n` +
          `Slug: <code>${g.slug}</code>\n` +
          `Status: ${g.is_active ? "Aktif \u2705" : "Nonaktif \u26D4"}\n` +
          `Gambar: ${g.image_url ? "\u2705 tersedia" : "\u274C tidak ada"}\n\n` +
          "Gallery ini akan dihapus dari database.\n" +
          "Gambar Vercel Blob terkait juga akan dibersihkan jika aman.\n\n" +
          "<b>Lanjutkan?</b>",
        parse_mode: "HTML",
        reply_markup: buildConfirmKB(g.id),
      });

    } catch (err) {
      console.error("[gallery-delete] select:", err instanceof Error ? err.message : "unknown");
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Gagal memuat detail gallery.",
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
    }
    return true;
  }

  // ── gallery_delete_confirm:<uuid> ──────────────────────────────────────────
  if (data.startsWith("gallery_delete_confirm:")) {
    const callbackId = data.slice("gallery_delete_confirm:".length);
    if (!callbackId) return true;

    const session = await getSession(userId);

    // Security: session state + galleryDeleteId must match callback id
    if (
      !session ||
      session.state !== "GALLERY_DELETE_CONFIRM" ||
      session.draft.galleryDeleteId !== callbackId
    ) {
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Sesi tidak valid. Silakan mulai ulang.",
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
      return true;
    }

    try {
      // Step 1: Re-query DB (race-safety — never rely on session data for delete)
      const g = await getGalleryById(callbackId);
      if (!g) {
        await clearSession(userId);
        await sendTelegramMessage({
          chat_id: chatId,
          text: "\u274C Gallery sudah tidak tersedia.",
          parse_mode: "HTML",
          reply_markup: GALLERY_MENU_KB,
        });
        return true;
      }

      // Step 2: DELETE from DB (parameterized)
      const result = await getPool().query(
        "DELETE FROM public.gallery WHERE id = $1",
        [callbackId]
      );

      if ((result.rowCount ?? 0) === 0) {
        await clearSession(userId);
        await sendTelegramMessage({
          chat_id: chatId,
          text: "\u274C Gallery sudah tidak tersedia atau gagal dihapus.",
          parse_mode: "HTML",
          reply_markup: GALLERY_MENU_KB,
        });
        return true;
      }

      // Step 3: Clear session (DB is now consistent)
      await clearSession(userId);

      // Step 4: Blob cleanup — ONLY if it is a Vercel Blob URL (never local/external)
      let blobCleanupMsg = "";
      if (isVercelBlobUrl(g.image_url)) {
        const ok = await tryDeleteBlob(g.image_url!);
        if (!ok) {
          blobCleanupMsg =
            "\n\n\u26A0\uFE0F Gambar lama gagal dibersihkan dari storage.\n" +
            "Data database sudah terhapus dengan benar.";
        }
      }

      // Step 5: Success response
      const successText =
        "\u2705 Gallery berhasil dihapus.\n\n" +
        `Judul: ${g.title}\n` +
        `Slug: <code>${g.slug}</code>` +
        blobCleanupMsg;

      await sendTelegramMessage({
        chat_id: chatId,
        text: successText,
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });

    } catch (err) {
      console.error("[gallery-delete] confirm:", err instanceof Error ? err.message : "unknown");
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Gallery gagal dihapus.",
        parse_mode: "HTML",
        reply_markup: GALLERY_MENU_KB,
      });
    }
    return true;
  }

  // ── gallery_delete_cancel ──────────────────────────────────────────────────
  if (data === "gallery_delete_cancel") {
    await clearSession(userId);
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u274C Hapus gallery dibatalkan.",
      parse_mode: "HTML",
      reply_markup: GALLERY_MENU_KB,
    });
    return true;
  }

  // ── gallery_delete_back ────────────────────────────────────────────────────
  if (data === "gallery_delete_back") {
    await clearSession(userId);
    await showGalleryDeleteList(chatId);
    return true;
  }

  return false;
}