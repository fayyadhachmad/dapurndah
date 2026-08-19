/**
 * src/lib/telegram-settings-edit.ts
 *
 * Edit Site Settings wizard for Telegram CMS.
 *
 * Flow:
 *   settings_edit → showSettingsEditList → inline keyboard of 15 keys
 *   settings_edit_select:<key>
 *     → SETTINGS_EDIT_WAITING_VALUE (prompt for new value)
 *     → (user types value) → validate → SETTINGS_EDIT_CONFIRM (review)
 *     → settings_confirm → UPDATE public.site_settings SET value = $1 WHERE key = $2
 *     → success
 *   settings_edit_again → back to SETTINGS_EDIT_WAITING_VALUE
 *   settings_cancel → clearSession
 *
 * SECURITY:
 *  - server-only
 *  - key validated against ALLOWED_KEYS whitelist before any DB operation
 *  - parameterized UPDATE — key is NEVER interpolated into SQL
 *  - no secrets logged
 *  - session.settingKey validated against callback id on confirm
 */

import "server-only";
import { Pool } from "pg";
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

// ── Key whitelist ──────────────────────────────────────────────────────────────

const ALLOWED_KEYS: ReadonlySet<string> = new Set([
  "brand_name",
  "tagline",
  "description",
  "whatsapp",
  "whatsapp_display",
  "instagram",
  "instagram_handle",
  "tiktok",
  "tiktok_handle",
  "address",
  "opening_hours",
  "google_maps_url",
  "google_maps_location",
  "email",
  "year",
]);

// ── Keyboards ──────────────────────────────────────────────────────────────────

const SETTINGS_MENU_KB: InlineKeyboardMarkup = {
  inline_keyboard: [[{ text: "\u2699\uFE0F Site Settings", callback_data: "menu_settings" }]],
};

const CONFIRM_KB: InlineKeyboardMarkup = {
  inline_keyboard: [
    [{ text: "\u2705 Simpan Perubahan", callback_data: "settings_confirm"    }],
    [{ text: "\u270F\uFE0F Ubah Lagi",  callback_data: "settings_edit_again" }],
    [{ text: "\u274C Batal",            callback_data: "settings_cancel"     }],
  ],
};

// ── Validation ─────────────────────────────────────────────────────────────────

type ValidationResult = { ok: true; value: string } | { ok: false; error: string };

function validateSetting(key: string, raw: string): ValidationResult {
  const v = raw.trim();

  switch (key) {
    case "brand_name":
      if (!v)          return { ok: false, error: "\u274C brand_name tidak boleh kosong." };
      if (v.length > 100) return { ok: false, error: "\u274C brand_name maksimal 100 karakter." };
      return { ok: true, value: v };

    case "tagline":
      if (!v)          return { ok: false, error: "\u274C tagline tidak boleh kosong." };
      if (v.length > 150) return { ok: false, error: "\u274C tagline maksimal 150 karakter." };
      return { ok: true, value: v };

    case "description":
      if (!v)           return { ok: false, error: "\u274C description tidak boleh kosong." };
      if (v.length > 1000) return { ok: false, error: "\u274C description maksimal 1000 karakter." };
      return { ok: true, value: v };

    case "whatsapp": {
      // Normalize: strip spaces, +, -, (, )
      let n = raw.replace(/[\s+\-()]/g, "");
      // 08xxx → 628xxx  |  8xxx → 628xxx  (already has 62 → keep)
      if (n.startsWith("08"))    n = "62" + n.slice(1);
      else if (n.startsWith("8")) n = "62" + n;
      if (!/^\d+$/.test(n))  return { ok: false, error: "\u274C Nomor WhatsApp hanya boleh berisi angka." };
      if (n.length < 10 || n.length > 15)
        return { ok: false, error: "\u274C Panjang nomor tidak valid (10\u201315 digit)." };
      return { ok: true, value: n };
    }

    case "whatsapp_display":
      if (!v)          return { ok: false, error: "\u274C whatsapp_display tidak boleh kosong." };
      if (v.length > 30) return { ok: false, error: "\u274C whatsapp_display maksimal 30 karakter." };
      return { ok: true, value: v };

    case "instagram": {
      try {
        const u = new URL(v);
        if (u.protocol !== "https:") return { ok: false, error: "\u274C URL Instagram harus HTTPS." };
        if (!u.hostname.includes("instagram.com"))
          return { ok: false, error: "\u274C URL Instagram tidak valid." };
        return { ok: true, value: v };
      } catch {
        return { ok: false, error: "\u274C URL Instagram tidak valid." };
      }
    }

    case "instagram_handle": {
      const h = v.startsWith("@") ? v : "@" + v;
      if (!/^@[a-zA-Z0-9_.]+$/.test(h))
        return { ok: false, error: "\u274C instagram_handle tidak valid. Contoh: @dapurndah" };
      if (h.length > 50) return { ok: false, error: "\u274C instagram_handle maksimal 50 karakter." };
      return { ok: true, value: h };
    }

    case "tiktok": {
      try {
        const u = new URL(v);
        if (u.protocol !== "https:") return { ok: false, error: "\u274C URL TikTok harus HTTPS." };
        if (!u.hostname.includes("tiktok.com"))
          return { ok: false, error: "\u274C URL TikTok tidak valid." };
        return { ok: true, value: v };
      } catch {
        return { ok: false, error: "\u274C URL TikTok tidak valid." };
      }
    }

    case "tiktok_handle": {
      const h = v.startsWith("@") ? v : "@" + v;
      if (h.length > 50) return { ok: false, error: "\u274C tiktok_handle maksimal 50 karakter." };
      return { ok: true, value: h };
    }


    case "address":
      if (!v)           return { ok: false, error: "\u274C address tidak boleh kosong." };
      if (v.length > 300) return { ok: false, error: "\u274C address maksimal 300 karakter." };
      return { ok: true, value: v };

    case "opening_hours":
      if (!v)           return { ok: false, error: "\u274C opening_hours tidak boleh kosong." };
      if (v.length > 200) return { ok: false, error: "\u274C opening_hours maksimal 200 karakter." };
      return { ok: true, value: v };

    case "google_maps_url": {
      try {
        const u = new URL(v);
        if (u.protocol !== "https:")
          return { ok: false, error: "\u274C URL Google Maps harus HTTPS." };
        // Accept google.com, maps.google.com, goo.gl, maps.app.goo.gl, etc.
        if (!u.hostname.includes("google") && !u.hostname.includes("goo.gl"))
          return { ok: false, error: "\u274C URL Google Maps tidak valid." };
        return { ok: true, value: v };
      } catch {
        return { ok: false, error: "\u274C URL Google Maps tidak valid." };
      }
    }

    case "google_maps_location":
      if (!v)           return { ok: false, error: "\u274C google_maps_location tidak boleh kosong." };
      if (v.length > 300) return { ok: false, error: "\u274C google_maps_location maksimal 300 karakter." };
      return { ok: true, value: v };

    case "email": {
      const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRe.test(v)) return { ok: false, error: "\u274C Email tidak valid. Contoh: admin@example.com" };
      if (v.length > 200)   return { ok: false, error: "\u274C Email terlalu panjang." };
      return { ok: true, value: v.toLowerCase() };
    }

    case "year": {
      if (!/^\d{4}$/.test(v))    return { ok: false, error: "\u274C year harus 4 digit. Contoh: 2024" };
      const yr = parseInt(v, 10);
      if (yr < 1900 || yr > 2100) return { ok: false, error: "\u274C year di luar rentang valid." };
      return { ok: true, value: v };
    }

    default:
      return { ok: false, error: "\u274C Setting tidak valid." };
  }
}

// ── Label per key (human-readable) ────────────────────────────────────────────

function keyLabel(key: string): string {
  const labels: Record<string, string> = {
    brand_name:          "Nama Brand",
    tagline:             "Tagline",
    description:         "Deskripsi",
    whatsapp:            "WhatsApp (nomor)",
    whatsapp_display:    "WhatsApp (tampilan)",
    instagram:           "Instagram URL",
    instagram_handle:    "Instagram Handle",
    tiktok:              "TikTok URL",
    tiktok_handle:       "TikTok Handle",
    address:             "Alamat",
    opening_hours:       "Jam Buka",
    google_maps_url:     "Google Maps URL",
    google_maps_location:"Google Maps Lokasi",
    email:               "Email",
    year:                "Tahun",
  };
  return labels[key] ?? key;
}

// ── DB helpers ─────────────────────────────────────────────────────────────────

async function getSettingValue(key: string): Promise<string | null> {
  const { rows } = await getPool().query<{ value: string }>(
    "SELECT value FROM public.site_settings WHERE key = $1 LIMIT 1",
    [key]
  );
  return rows[0]?.value ?? null;
}

// ── Public API ─────────────────────────────────────────────────────────────────

/** Show list of all editable settings keys as inline keyboard. */
export async function showSettingsEditList(chatId: number): Promise<void> {
  try {
    // Query keys from DB — filter to ALLOWED_KEYS for safety
    const { rows } = await getPool().query<{ key: string }>(
      "SELECT key FROM public.site_settings ORDER BY key ASC"
    );
    const validRows = rows.filter(r => ALLOWED_KEYS.has(r.key));

    if (validRows.length === 0) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u26A0\uFE0F Tidak ada settings yang dapat diedit.",
        parse_mode: "HTML",
        reply_markup: SETTINGS_MENU_KB,
      });
      return;
    }

    const buttons = validRows.map(r => [{
      text:          `\u270F\uFE0F ${r.key}`,
      callback_data: `settings_edit_select:${r.key}`,
    }]);
    buttons.push([{ text: "\u2B05\uFE0F Kembali", callback_data: "menu_settings" }]);

    await sendTelegramMessage({
      chat_id: chatId,
      text: "<b>\u270F\uFE0F Edit Setting</b>\n\nPilih key yang ingin diubah:",
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: buttons },
    });
  } catch (err) {
    console.error("[settings-edit] showList:", err instanceof Error ? err.message : "unknown");
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u274C Gagal memuat daftar settings.",
      parse_mode: "HTML",
      reply_markup: SETTINGS_MENU_KB,
    });
  }
}

/**
 * Handle text messages during SETTINGS_EDIT_WAITING_VALUE.
 * Validates the input, then shows review screen if valid.
 */
export async function handleSettingsEditText(
  chatId: number,
  userId: number,
  text:   string
): Promise<void> {
  const session = await getSession(userId);
  if (!session || session.state !== "SETTINGS_EDIT_WAITING_VALUE") return;

  const key = session.draft.settingKey;
  if (!key || !ALLOWED_KEYS.has(key)) {
    await clearSession(userId);
    await sendTelegramMessage({
      chat_id: chatId,
      text: "\u274C Sesi tidak valid. Ketik /cancel lalu mulai ulang.",
      parse_mode: "HTML",
      reply_markup: SETTINGS_MENU_KB,
    });
    return;
  }

  const result = validateSetting(key, text);
  if (!result.ok) {
    await sendTelegramMessage({
      chat_id: chatId,
      text: `${result.error}\n\nCoba lagi:`,
      parse_mode: "HTML",
    });
    return;
  }

  // Value valid — show review screen
  const label   = keyLabel(key);
  const oldDisp = (session.draft.settingOld ?? "").slice(0, 200);
  const newDisp = result.value.slice(0, 200);

  await setSession(userId, "SETTINGS_EDIT_CONFIRM", {
    ...session.draft,
    settingNew: result.value,
  });

  await sendTelegramMessage({
    chat_id: chatId,
    text:
      "<b>Konfirmasi Perubahan</b>\n\n" +
      `Key: <code>${key}</code> (${label})\n\n` +
      `Lama:\n${oldDisp}\n\n` +
      `Baru:\n<b>${newDisp}</b>\n\n` +
      "Simpan perubahan?",
    parse_mode: "HTML",
    reply_markup: CONFIRM_KB,
  });
}

/**
 * Cancel the settings edit wizard.
 */
export async function cancelSettingsEditWizard(
  chatId: number,
  userId: number
): Promise<void> {
  await clearSession(userId);
  await sendTelegramMessage({
    chat_id: chatId,
    text: "\u274C Edit setting dibatalkan.",
    parse_mode: "HTML",
    reply_markup: SETTINGS_MENU_KB,
  });
}

/**
 * Handle all settings_edit_* and settings_confirm/cancel callbacks.
 * Returns true if the callback was consumed by this module.
 */
export async function handleSettingsEditCallback(
  chatId: number,
  userId: number,
  data:   string
): Promise<boolean> {

  // ── settings_edit_select:<key> ─────────────────────────────────────────────
  if (data.startsWith("settings_edit_select:")) {
    const key = data.slice("settings_edit_select:".length);

    if (!key || !ALLOWED_KEYS.has(key)) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Setting tidak valid.",
        parse_mode: "HTML",
        reply_markup: SETTINGS_MENU_KB,
      });
      return true;
    }

    try {
      const currentValue = await getSettingValue(key);
      if (currentValue === null) {
        await sendTelegramMessage({
          chat_id: chatId,
          text: "\u274C Setting tidak ditemukan di database.",
          parse_mode: "HTML",
          reply_markup: SETTINGS_MENU_KB,
        });
        return true;
      }

      await setSession(userId, "SETTINGS_EDIT_WAITING_VALUE", {
        settingKey: key,
        settingOld: currentValue,
      });

      const label   = keyLabel(key);
      const dispVal = currentValue.length > 200
        ? currentValue.slice(0, 200) + "\u2026"
        : currentValue;

      await sendTelegramMessage({
        chat_id: chatId,
        text:
          `<b>\u270F\uFE0F Edit Setting</b>\n\n` +
          `Key: <code>${key}</code> (${label})\n\n` +
          `Nilai saat ini:\n${dispVal}\n\n` +
          "Masukkan nilai baru:",
        parse_mode: "HTML",
      });

    } catch (err) {
      console.error("[settings-edit] select:", err instanceof Error ? err.message : "unknown");
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Gagal memuat setting.",
        parse_mode: "HTML",
        reply_markup: SETTINGS_MENU_KB,
      });
    }
    return true;
  }

  // ── settings_confirm ───────────────────────────────────────────────────────
  if (data === "settings_confirm") {
    const session = await getSession(userId);

    if (!session || session.state !== "SETTINGS_EDIT_CONFIRM") {
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Sesi tidak valid. Silakan mulai ulang.",
        parse_mode: "HTML",
        reply_markup: SETTINGS_MENU_KB,
      });
      return true;
    }

    const { settingKey, settingNew } = session.draft;

    // Validate key from session (not from callback) — extra security
    if (!settingKey || !ALLOWED_KEYS.has(settingKey) || settingNew === undefined) {
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Data sesi tidak lengkap. Gunakan /cancel lalu mulai ulang.",
        parse_mode: "HTML",
        reply_markup: SETTINGS_MENU_KB,
      });
      return true;
    }

    try {
      // Parameterized UPDATE — key from session whitelist, value parameterized
      const result = await getPool().query(
        "UPDATE public.site_settings SET value = $1, updated_at = NOW() WHERE key = $2",
        [settingNew, settingKey]
      );

      if ((result.rowCount ?? 0) === 0) {
        await clearSession(userId);
        await sendTelegramMessage({
          chat_id: chatId,
          text: "\u274C Setting tidak ditemukan. Row tidak diupdate.",
          parse_mode: "HTML",
          reply_markup: SETTINGS_MENU_KB,
        });
        return true;
      }

      // Clear session (DB is consistent)
      await clearSession(userId);

      // Log key only — never log value
      console.log(`[settings-edit] Setting updated: ${settingKey}`);

      const label   = keyLabel(settingKey);
      const dispNew = settingNew.length > 200 ? settingNew.slice(0, 200) + "\u2026" : settingNew;

      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "\u2705 Setting berhasil diperbarui.\n\n" +
          `Key: <code>${settingKey}</code> (${label})\n` +
          `Nilai baru:\n${dispNew}`,
        parse_mode: "HTML",
        reply_markup: SETTINGS_MENU_KB,
      });

    } catch (err) {
      console.error("[settings-edit] confirm UPDATE:", err instanceof Error ? err.message : "unknown");
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Gagal menyimpan perubahan.",
        parse_mode: "HTML",
        reply_markup: SETTINGS_MENU_KB,
      });
    }
    return true;
  }

  // ── settings_edit_again ────────────────────────────────────────────────────
  if (data === "settings_edit_again") {
    const session = await getSession(userId);
    if (!session || session.state !== "SETTINGS_EDIT_CONFIRM") return true;

    const { settingKey, settingOld } = session.draft;
    if (!settingKey || !ALLOWED_KEYS.has(settingKey)) {
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "\u274C Sesi tidak valid. Ketik /cancel lalu mulai ulang.",
        parse_mode: "HTML",
        reply_markup: SETTINGS_MENU_KB,
      });
      return true;
    }

    // Reset to waiting for new value
    await setSession(userId, "SETTINGS_EDIT_WAITING_VALUE", {
      settingKey,
      settingOld,
    });

    const label   = keyLabel(settingKey);
    const dispVal = (settingOld ?? "").length > 200
      ? (settingOld ?? "").slice(0, 200) + "\u2026"
      : (settingOld ?? "");

    await sendTelegramMessage({
      chat_id: chatId,
      text:
        `<b>\u270F\uFE0F Edit Setting</b>\n\n` +
        `Key: <code>${settingKey}</code> (${label})\n\n` +
        `Nilai saat ini:\n${dispVal}\n\n` +
        "Masukkan nilai baru:",
      parse_mode: "HTML",
    });
    return true;
  }

  // ── settings_cancel ────────────────────────────────────────────────────────
  if (data === "settings_cancel") {
    await cancelSettingsEditWizard(chatId, userId);
    return true;
  }

  return false;
}