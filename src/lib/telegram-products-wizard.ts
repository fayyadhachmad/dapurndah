/**
 * src/lib/telegram-products-wizard.ts
 *
 * Wizard logic for the Tambah Produk flow.
 * Handles multi-step text input collection and final Neon INSERT.
 *
 * SECURITY:
 * - server-only
 * - Parameterized queries only — no string interpolation in SQL
 * - Never logs DATABASE_URL, token, or full user data
 */

import "server-only";
import { Pool } from "pg";
import { getSession, setSession, clearSession } from "@/lib/bot-session";
import type { ProductDraft } from "@/lib/bot-session";
import { sendTelegramMessage } from "@/lib/telegram";
import type { InlineKeyboardMarkup } from "@/lib/telegram-types";

// ── Pool ───────────────────────────────────────────────────────────────────────

let _pool: Pool | null = null;

function getPool(): Pool {
  if (!_pool) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
    _pool = new Pool({
      connectionString: process.env.DATABASE_URL.replace("sslmode=require", "sslmode=verify-full"),
      max:                    3,
      idleTimeoutMillis:  30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return _pool;
}

// ── Keyboards ──────────────────────────────────────────────────────────────────

const PRODUCTS_MENU_KB: InlineKeyboardMarkup = {
  inline_keyboard: [[{ text: "📦 Kelola Produk", callback_data: "menu_products" }]],
};

const ACTIVE_KB: InlineKeyboardMarkup = {
  inline_keyboard: [
    [
      { text: "✅ Aktif",    callback_data: "wizard_active_yes" },
      { text: "⛔ Nonaktif", callback_data: "wizard_active_no"  },
    ],
    [{ text: "❌ Batal", callback_data: "wizard_confirm_cancel" }],
  ],
};

const CONFIRM_KB: InlineKeyboardMarkup = {
  inline_keyboard: [
    [{ text: "✅ Simpan", callback_data: "wizard_confirm_save"   }],
    [{ text: "✏️ Ubah",  callback_data: "wizard_confirm_edit"   }],
    [{ text: "❌ Batal",  callback_data: "wizard_confirm_cancel" }],
  ],
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function formatPrice(price: number): string {
  return `Rp ${new Intl.NumberFormat("id-ID").format(price)}`;
}

function buildReviewText(d: ProductDraft): string {
  return (
    "<b>Review Produk</b>\n\n" +
    `Nama: <b>${d.name}</b>\n` +
    `Slug: <code>${d.slug}</code>\n` +
    `Deskripsi: ${d.description}\n` +
    `Harga: ${formatPrice(d.price ?? 0)}\n` +
    `Kategori: ${d.category}\n` +
    `Badge: ${d.badge ?? "-"}\n` +
    `Status: ${d.is_active ? "Aktif ✅" : "Nonaktif ⛔"}\n\n` +
    "Simpan produk ini?"
  );
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function isSlugTaken(slug: string): Promise<boolean> {
  const { rows } = await getPool().query(
    "SELECT id FROM public.products WHERE slug = $1 LIMIT 1",
    [slug]
  );
  return rows.length > 0;
}

function suggestSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

// ── Public API ─────────────────────────────────────────────────────────────────

/** Called when admin taps Tambah Produk. Initialises a fresh wizard session. */
export async function startProductCreate(chatId: number, userId: number): Promise<void> {
  await setSession(userId, "WAITING_NAME", {});
  await sendTelegramMessage({
    chat_id: chatId,
    text:
      "<b>➕ Tambah Produk</b>\n\n" +
      "Masukkan nama produk:\n" +
      "<i>Contoh: Classic Fudgy Brownies</i>",
    parse_mode: "HTML",
  });
}

/**
 * Handle a text message while admin is in an active wizard state.
 * Must only be called after verifying the sender is an admin.
 */
export async function handleWizardMessage(
  chatId: number,
  userId: number,
  text:   string
): Promise<void> {
  const session = await getSession(userId);
  if (!session) return;

  const { state, draft } = session;

  switch (state) {

    case "WAITING_NAME": {
      const name = text.trim();
      if (!name) {
        await sendTelegramMessage({ chat_id: chatId, text: "❌ Nama tidak boleh kosong. Coba lagi:", parse_mode: "HTML" });
        return;
      }
      await setSession(userId, "WAITING_SLUG", { ...draft, name });
      await sendTelegramMessage({
        chat_id: chatId,
        text:
          `✅ Nama: <b>${name}</b>\n\n` +
          "Masukkan slug produk:\n" +
          `<i>Saran: <code>${suggestSlug(name)}</code></i>\n` +
          "<i>(huruf kecil, angka, dan tanda hubung saja)</i>",
        parse_mode: "HTML",
      });
      break;
    }

    case "WAITING_SLUG": {
      const slug = text.trim().toLowerCase();
      if (!SLUG_RE.test(slug)) {
        await sendTelegramMessage({
          chat_id: chatId,
          text:
            "❌ Slug tidak valid. Gunakan huruf kecil, angka, dan tanda hubung.\n" +
            "Contoh: <code>classic-brownies</code>\n\nCoba lagi:",
          parse_mode: "HTML",
        });
        return;
      }
      if (await isSlugTaken(slug)) {
        await sendTelegramMessage({
          chat_id: chatId,
          text:
            `❌ Slug <code>${slug}</code> sudah digunakan.\n` +
            "Masukkan slug lain:",
          parse_mode: "HTML",
        });
        return;
      }
      await setSession(userId, "WAITING_DESCRIPTION", { ...draft, slug });
      await sendTelegramMessage({
        chat_id: chatId,
        text: `✅ Slug: <code>${slug}</code>\n\nMasukkan deskripsi produk:`,
        parse_mode: "HTML",
      });
      break;
    }

    case "WAITING_DESCRIPTION": {
      const description = text.trim();
      if (!description) {
        await sendTelegramMessage({ chat_id: chatId, text: "❌ Deskripsi tidak boleh kosong. Coba lagi:", parse_mode: "HTML" });
        return;
      }
      await setSession(userId, "WAITING_PRICE", { ...draft, description });
      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "✅ Deskripsi tersimpan.\n\n" +
          "Masukkan harga dalam Rupiah:\n" +
          "<i>Contoh: 45000 (angka saja)</i>",
        parse_mode: "HTML",
      });
      break;
    }

    case "WAITING_PRICE": {
      const raw = text.trim().replace(/\D/g, "");
      const price = parseInt(raw, 10);
      if (!raw || isNaN(price) || price < 0) {
        await sendTelegramMessage({
          chat_id: chatId,
          text:
            "❌ Harga tidak valid. Masukkan angka saja.\n" +
            "Contoh: <code>45000</code>\n\nCoba lagi:",
          parse_mode: "HTML",
        });
        return;
      }
      await setSession(userId, "WAITING_CATEGORY", { ...draft, price });
      await sendTelegramMessage({
        chat_id: chatId,
        text:
          `✅ Harga: <b>${formatPrice(price)}</b>\n\n` +
          "Masukkan kategori produk:\n" +
          "<i>Pilihan: kue-ulang-tahun, kue-kering, kue-basah, dessert-box</i>",
        parse_mode: "HTML",
      });
      break;
    }

    case "WAITING_CATEGORY": {
      const category = text.trim();
      if (!category) {
        await sendTelegramMessage({ chat_id: chatId, text: "❌ Kategori tidak boleh kosong. Coba lagi:", parse_mode: "HTML" });
        return;
      }
      await setSession(userId, "WAITING_BADGE", { ...draft, category });
      await sendTelegramMessage({
        chat_id: chatId,
        text:
          `✅ Kategori: <b>${category}</b>\n\n` +
          "Masukkan badge atau ketik <code>none</code>:\n" +
          "<i>Contoh: BEST SELLER, NEW, LIMITED, none</i>",
        parse_mode: "HTML",
      });
      break;
    }

    case "WAITING_BADGE": {
      const raw = text.trim();
      const badge = raw.toLowerCase() === "none" ? null : (raw || null);
      await setSession(userId, "WAITING_ACTIVE", { ...draft, badge });
      await sendTelegramMessage({
        chat_id: chatId,
        text: `✅ Badge: <b>${badge ?? "-"}</b>\n\nPilih status produk:`,
        parse_mode: "HTML",
        reply_markup: ACTIVE_KB,
      });
      break;
    }

    // WAITING_ACTIVE and CONFIRM_CREATE only accept inline button presses
    default:
      await sendTelegramMessage({
        chat_id: chatId,
        text: "Silakan gunakan tombol di atas untuk melanjutkan.",
        parse_mode: "HTML",
      });
      break;
  }
}

/**
 * Handle a callback query that belongs to the wizard.
 * Returns true if the callback was handled; false if the caller should continue.
 */
export async function handleWizardCallback(
  chatId:       number,
  userId:       number,
  callbackData: string
): Promise<boolean> {

  switch (callbackData) {

    // ── Status selection ────────────────────────────────────────────────────────
    case "wizard_active_yes":
    case "wizard_active_no": {
      const session = await getSession(userId);
      if (!session) return false;
      const is_active = callbackData === "wizard_active_yes";
      const draft = { ...session.draft, is_active };
      await setSession(userId, "CONFIRM_CREATE", draft);
      await sendTelegramMessage({
        chat_id: chatId,
        text: buildReviewText(draft),
        parse_mode: "HTML",
        reply_markup: CONFIRM_KB,
      });
      return true;
    }

    // ── Confirm: save ───────────────────────────────────────────────────────────
    case "wizard_confirm_save": {
      const session = await getSession(userId);
      if (!session) return false;
      const d = session.draft;

      if (
        !d.name || !d.slug || !d.description ||
        d.price === undefined || !d.category || d.is_active === undefined
      ) {
        await clearSession(userId);
        await sendTelegramMessage({
          chat_id: chatId,
          text: "❌ Data tidak lengkap. Gunakan /cancel lalu mulai ulang.",
          parse_mode: "HTML",
          reply_markup: PRODUCTS_MENU_KB,
        });
        return true;
      }

      try {
        const { rows } = await getPool().query<{
          name: string; price: number; category: string;
        }>(
          `INSERT INTO public.products
             (name, slug, description, price, category, image_url, badge, is_active, sort_order)
           VALUES ($1, $2, $3, $4, $5, NULL, $6, $7,
             (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM public.products))
           RETURNING name, price, category`,
          [d.name, d.slug, d.description, d.price, d.category, d.badge ?? null, d.is_active]
        );
        await clearSession(userId);
        const p = rows[0];
        await sendTelegramMessage({
          chat_id: chatId,
          text:
            "✅ Produk berhasil ditambahkan.\n\n" +
            `Nama: <b>${p.name}</b>\n` +
            `Harga: <b>${formatPrice(p.price)}</b>\n` +
            `Kategori: ${p.category}\n\n` +
            "<i>Gambar belum ditambahkan.</i>",
          parse_mode: "HTML",
          reply_markup: PRODUCTS_MENU_KB,
        });
      } catch (err) {
        console.error(
          "[products-wizard] Insert error:",
          err instanceof Error ? err.message : "unknown"
        );
        await clearSession(userId);
        await sendTelegramMessage({
          chat_id: chatId,
          text: "❌ Gagal menyimpan produk. Silakan coba lagi.",
          parse_mode: "HTML",
          reply_markup: PRODUCTS_MENU_KB,
        });
      }
      return true;
    }

    // ── Confirm: edit (restart from name, preserve draft) ──────────────────────
    case "wizard_confirm_edit": {
      const session = await getSession(userId);
      const existing = session?.draft ?? {};
      await setSession(userId, "WAITING_NAME", existing);
      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "<b>Ubah Data Produk</b>\n\n" +
          "Masukkan nama produk:\n" +
          `<i>Sebelumnya: ${existing.name ?? "-"}</i>`,
        parse_mode: "HTML",
      });
      return true;
    }

    // ── Cancel ──────────────────────────────────────────────────────────────────
    case "wizard_confirm_cancel": {
      await clearSession(userId);
      await sendTelegramMessage({
        chat_id: chatId,
        text: "❌ Penambahan produk dibatalkan.",
        parse_mode: "HTML",
        reply_markup: PRODUCTS_MENU_KB,
      });
      return true;
    }

    default:
      return false;
  }
}
