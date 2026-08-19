/**
 * src/lib/telegram-edit-product.ts
 *
 * Edit Product wizard for the Telegram CMS.
 *
 * Flow:
 *   products_edit
 *     → product_edit:<id>        (select product)
 *     → edit_field:<field>:<id>  (select field)
 *     → [text input]             (EDIT_WAITING_VALUE session)
 *     OR edit_active_yes/no:<id> (for boolean field)
 *     → EDIT_CONFIRM_VALUE session
 *     → edit_confirm_save / edit_confirm_cancel
 *     → UPDATE public.products
 *
 * SECURITY:
 * - server-only
 * - Column names come from FIELD_CONFIG whitelist, never from user input
 * - All queries parameterized
 * - No secrets logged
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

// ── Field whitelist ────────────────────────────────────────────────────────────
// Column names come ONLY from this map — never from user input.

type FieldType = "text" | "slug" | "price" | "badge" | "boolean";

interface FieldConfig {
  label:  string;
  column: string;
  type:   FieldType;
}

const FIELD_CONFIG: Record<string, FieldConfig> = {
  name:        { label: "Nama",      column: "name",        type: "text"    },
  slug:        { label: "Slug",      column: "slug",        type: "slug"    },
  description: { label: "Deskripsi", column: "description", type: "text"    },
  price:       { label: "Harga",     column: "price",       type: "price"   },
  category:    { label: "Kategori",  column: "category",    type: "text"    },
  badge:       { label: "Badge",     column: "badge",       type: "badge"   },
  active:      { label: "Status",    column: "is_active",   type: "boolean" },
};

// ── DB types ───────────────────────────────────────────────────────────────────

interface ProductRow {
  id:          string;
  name:        string;
  slug:        string;
  description: string;
  price:       number;
  category:    string;
  badge:       string | null;
  is_active:   boolean;
}

interface ProductListRow {
  id:        string;
  name:      string;
  is_active: boolean;
}

// ── DB helpers ─────────────────────────────────────────────────────────────────

async function getAllProducts(): Promise<ProductListRow[]> {
  const { rows } = await getPool().query<ProductListRow>(
    "SELECT id, name, is_active FROM public.products ORDER BY sort_order ASC"
  );
  return rows;
}

async function getProductById(id: string): Promise<ProductRow | null> {
  const { rows } = await getPool().query<ProductRow>(
    `SELECT id, name, slug, description, price, category, badge, is_active
     FROM public.products WHERE id = $1`,
    [id]
  );
  return rows[0] ?? null;
}

// ── Formatters ─────────────────────────────────────────────────────────────────

function fmtPrice(price: number): string {
  return `Rp ${new Intl.NumberFormat("id-ID").format(price)}`;
}

function fmtFieldValue(field: string, raw: string | number | boolean | null): string {
  if (raw === null || raw === undefined) return "-";
  if (field === "price") return fmtPrice(Number(raw));
  if (field === "active") return raw ? "Aktif ✅" : "Nonaktif ⛔";
  return String(raw);
}

function buildProductDetailsText(p: ProductRow): string {
  return (
    `<b>Edit Produk</b>\n\n` +
    `Nama: <b>${p.name}</b>\n` +
    `Slug: <code>${p.slug}</code>\n` +
    `Deskripsi: ${p.description}\n` +
    `Harga: ${fmtPrice(p.price)}\n` +
    `Kategori: ${p.category}\n` +
    `Badge: ${p.badge ?? "-"}\n` +
    `Status: ${p.is_active ? "Aktif ✅" : "Nonaktif ⛔"}\n\n` +
    "Pilih field yang ingin diubah:"
  );
}

function buildFieldSelectorKeyboard(productId: string): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: "\u270F\uFE0F Nama",        callback_data: `edit_field:name:${productId}`        }],
      [{ text: "\u{1F517} Slug",          callback_data: `edit_field:slug:${productId}`        }],
      [{ text: "\u{1F4DD} Deskripsi",     callback_data: `edit_field:description:${productId}` }],
      [{ text: "\u{1F4B0} Harga",         callback_data: `edit_field:price:${productId}`       }],
      [{ text: "\u{1F3F7}\uFE0F Kategori", callback_data: `edit_field:category:${productId}`    }],
      [{ text: "\u{1F3F7}\uFE0F Badge",    callback_data: `edit_field:badge:${productId}`       }],
      [{ text: "\u{1F504} Status",         callback_data: `edit_field:active:${productId}`      }],
      [{ text: "\u{1F5BC}\uFE0F Ganti Gambar", callback_data: `product_edit_image:${productId}` }],
      [{ text: "\u2B05\uFE0F Kembali",    callback_data: "edit_cancel"                         }],
    ],
  };
}


const PRODUCTS_MENU_KB: InlineKeyboardMarkup = {
  inline_keyboard: [[{ text: "📦 Kelola Produk", callback_data: "menu_products" }]],
};

const CONFIRM_KB: InlineKeyboardMarkup = {
  inline_keyboard: [
    [{ text: "✅ Simpan Perubahan", callback_data: "edit_confirm_save"   }],
    [{ text: "❌ Batalkan",         callback_data: "edit_confirm_cancel" }],
  ],
};

// ── Parse helpers ──────────────────────────────────────────────────────────────

function parseEditFieldCallback(data: string): { field: string; id: string } | null {
  // Format: "edit_field:<field>:<id>"
  if (!data.startsWith("edit_field:")) return null;
  const rest = data.slice("edit_field:".length);
  const colon = rest.indexOf(":");
  if (colon === -1) return null;
  const field = rest.slice(0, colon);
  const id    = rest.slice(colon + 1);
  if (!FIELD_CONFIG[field] || !id) return null;
  return { field, id };
}

function parseIdSuffix(data: string, prefix: string): string | null {
  if (!data.startsWith(prefix + ":")) return null;
  const id = data.slice(prefix.length + 1);
  return id || null;
}

// ── Validation ────────────────────────────────────────────────────────────────

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function validateEditValue(
  field: string,
  text:  string,
  currentProductId: string
): Promise<
  | { ok: true;  typedValue: string | number | boolean | null; displayNew: string }
  | { ok: false; error: string }
> {
  const cfg = FIELD_CONFIG[field];
  if (!cfg) return { ok: false, error: "Field tidak dikenal." };

  switch (cfg.type) {
    case "text": {
      const v = text.trim();
      if (!v) return { ok: false, error: `❌ ${cfg.label} tidak boleh kosong.` };
      return { ok: true, typedValue: v, displayNew: v };
    }

    case "slug": {
      const slug = text.trim().toLowerCase();
      if (!SLUG_RE.test(slug)) {
        return {
          ok: false,
          error:
            "❌ Slug tidak valid. Gunakan huruf kecil, angka, dan tanda hubung.\n" +
            "Contoh: <code>classic-brownies</code>",
        };
      }
      // Allow same slug (product is editing its own slug)
      const { rows } = await getPool().query(
        "SELECT id FROM public.products WHERE slug = $1 AND id != $2 LIMIT 1",
        [slug, currentProductId]
      );
      if (rows.length > 0) {
        return { ok: false, error: `❌ Slug <code>${slug}</code> sudah digunakan oleh produk lain.` };
      }
      return { ok: true, typedValue: slug, displayNew: `<code>${slug}</code>` };
    }

    case "price": {
      const raw = text.trim().replace(/\D/g, "");
      const price = parseInt(raw, 10);
      if (!raw || isNaN(price) || price < 0) {
        return { ok: false, error: "❌ Harga tidak valid. Masukkan angka saja. Contoh: <code>45000</code>" };
      }
      return { ok: true, typedValue: price, displayNew: fmtPrice(price) };
    }

    case "badge": {
      const raw = text.trim();
      const v   = raw.toLowerCase() === "none" ? null : (raw || null);
      return { ok: true, typedValue: v, displayNew: v ?? "-" };
    }

    default:
      return { ok: false, error: "Field tidak didukung." };
  }
}

// ── Public API ─────────────────────────────────────────────────────────────────

/** Show list of all products with edit buttons. Called from route.ts products_edit case. */
export async function showEditProductList(chatId: number): Promise<void> {
  try {
    const products = await getAllProducts();
    if (products.length === 0) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: "Belum ada produk.",
        parse_mode: "HTML",
        reply_markup: PRODUCTS_MENU_KB,
      });
      return;
    }
    const rows = products.map((p) => [
      {
        text:          `✏️ ${p.name}${p.is_active ? "" : " (nonaktif)"}`,
        callback_data: `product_edit:${p.id}`,
      },
    ]);
    rows.push([{ text: "⬅️ Kembali", callback_data: "menu_products" }]);
    await sendTelegramMessage({
      chat_id: chatId,
      text: "<b>✏️ Edit Produk</b>\n\nPilih produk:",
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: rows },
    });
  } catch (err) {
    console.error("[edit] showEditProductList:", err instanceof Error ? err.message : "unknown");
    await sendTelegramMessage({
      chat_id: chatId,
      text: "❌ Gagal memproses permintaan. Silakan coba lagi.",
      parse_mode: "HTML",
      reply_markup: PRODUCTS_MENU_KB,
    });
  }
}

/**
 * Handle all edit-related callbacks.
 * Returns true if the callback was handled; false otherwise.
 */
export async function handleEditCallback(
  chatId: number,
  userId: number,
  data:   string
): Promise<boolean> {

  // ── product_edit:<id> — show field selector ──────────────────────────────────
  const editId = parseIdSuffix(data, "product_edit");
  if (editId !== null) {
    try {
      const product = await getProductById(editId);
      if (!product) {
        await sendTelegramMessage({ chat_id: chatId, text: "❌ Produk tidak ditemukan.", parse_mode: "HTML", reply_markup: PRODUCTS_MENU_KB });
        return true;
      }
      await sendTelegramMessage({
        chat_id: chatId,
        text: buildProductDetailsText(product),
        parse_mode: "HTML",
        reply_markup: buildFieldSelectorKeyboard(editId),
      });
    } catch (err) {
      console.error("[edit] product_edit:", err instanceof Error ? err.message : "unknown");
      await sendTelegramMessage({ chat_id: chatId, text: "❌ Gagal memproses permintaan. Silakan coba lagi.", parse_mode: "HTML", reply_markup: PRODUCTS_MENU_KB });
    }
    return true;
  }

  // ── edit_field:<field>:<id> — start editing a field ──────────────────────────
  const fieldParsed = parseEditFieldCallback(data);
  if (fieldParsed !== null) {
    const { field, id } = fieldParsed;
    try {
      const product = await getProductById(id);
      if (!product) {
        await sendTelegramMessage({ chat_id: chatId, text: "❌ Produk tidak ditemukan.", parse_mode: "HTML", reply_markup: PRODUCTS_MENU_KB });
        return true;
      }
      const cfg = FIELD_CONFIG[field];

      // Determine oldValue string for display
      let oldVal: string;
      switch (field) {
        case "name":        oldVal = product.name;                         break;
        case "slug":        oldVal = product.slug;                         break;
        case "description": oldVal = product.description;                  break;
        case "price":       oldVal = fmtPrice(product.price);              break;
        case "category":    oldVal = product.category;                     break;
        case "badge":       oldVal = product.badge ?? "-";                 break;
        case "active":      oldVal = product.is_active ? "Aktif" : "Nonaktif"; break;
        default:            oldVal = "-";
      }

      await setSession(userId, "EDIT_WAITING_VALUE", {
        productId: id,
        field,
        oldValue:  oldVal,
      });

      if (field === "active") {
        // Use inline keyboard for boolean — no text input needed
        await sendTelegramMessage({
          chat_id: chatId,
          text:
            `<b>Ubah ${cfg.label}</b>\n\n` +
            `Produk: <b>${product.name}</b>\n` +
            `Status saat ini: <b>${oldVal}</b>\n\n` +
            "Pilih status baru:",
          parse_mode: "HTML",
          reply_markup: {
            inline_keyboard: [
              [
                { text: "✅ Aktif",    callback_data: `edit_active_yes:${id}` },
                { text: "⛔ Nonaktif", callback_data: `edit_active_no:${id}`  },
              ],
              [{ text: "❌ Batal", callback_data: "edit_confirm_cancel" }],
            ],
          },
        });
      } else {
        const hint = field === "badge"
          ? "\n<i>Ketik <code>none</code> untuk menghapus badge.</i>"
          : field === "slug"
          ? "\n<i>(huruf kecil, angka, tanda hubung)</i>"
          : field === "price"
          ? "\n<i>(angka saja, tanpa titik/koma)</i>"
          : "";

        await sendTelegramMessage({
          chat_id: chatId,
          text:
            `<b>Ubah ${cfg.label}</b>\n\n` +
            `Produk: <b>${product.name}</b>\n` +
            `Nilai saat ini: <b>${oldVal}</b>\n\n` +
            `Masukkan ${cfg.label.toLowerCase()} baru:${hint}`,
          parse_mode: "HTML",
        });
      }
    } catch (err) {
      console.error("[edit] edit_field:", err instanceof Error ? err.message : "unknown");
      await sendTelegramMessage({ chat_id: chatId, text: "❌ Gagal memproses permintaan. Silakan coba lagi.", parse_mode: "HTML", reply_markup: PRODUCTS_MENU_KB });
    }
    return true;
  }

  // ── edit_active_yes/no:<id> — boolean field confirm ───────────────────────────
  const isActiveYes = data.startsWith("edit_active_yes:");
  const isActiveNo  = data.startsWith("edit_active_no:");
  if (isActiveYes || isActiveNo) {
    const id = parseIdSuffix(data, isActiveYes ? "edit_active_yes" : "edit_active_no");
    if (!id) return false;
    try {
      const session = await getSession(userId);
      if (!session || session.draft.productId !== id) {
        await sendTelegramMessage({ chat_id: chatId, text: "❌ Sesi tidak valid. Mulai ulang.", parse_mode: "HTML", reply_markup: PRODUCTS_MENU_KB });
        await clearSession(userId);
        return true;
      }
      const is_active = isActiveYes;
      const newLabel  = is_active ? "Aktif ✅" : "Nonaktif ⛔";
      const draft = { ...session.draft, newValue: String(is_active) };
      await setSession(userId, "EDIT_CONFIRM_VALUE", draft);

      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "<b>Konfirmasi Perubahan</b>\n\n" +
          `Field: ${FIELD_CONFIG.active.label}\n` +
          `Lama: <b>${session.draft.oldValue ?? "?"}</b>\n` +
          `Baru: <b>${newLabel}</b>\n\n` +
          "Simpan perubahan?",
        parse_mode: "HTML",
        reply_markup: CONFIRM_KB,
      });
    } catch (err) {
      console.error("[edit] edit_active:", err instanceof Error ? err.message : "unknown");
      await sendTelegramMessage({ chat_id: chatId, text: "❌ Gagal memproses permintaan. Silakan coba lagi.", parse_mode: "HTML", reply_markup: PRODUCTS_MENU_KB });
    }
    return true;
  }

  // ── edit_confirm_save — execute UPDATE ────────────────────────────────────────
  if (data === "edit_confirm_save") {
    try {
      const session = await getSession(userId);
      if (!session) {
        await sendTelegramMessage({ chat_id: chatId, text: "❌ Sesi tidak valid. Mulai ulang.", parse_mode: "HTML", reply_markup: PRODUCTS_MENU_KB });
        return true;
      }
      const { productId, field, newValue, oldValue } = session.draft;
      if (!productId || !field || newValue === undefined || newValue === null) {
        await clearSession(userId);
        await sendTelegramMessage({ chat_id: chatId, text: "❌ Data sesi tidak lengkap. Mulai ulang.", parse_mode: "HTML", reply_markup: PRODUCTS_MENU_KB });
        return true;
      }
      const cfg = FIELD_CONFIG[field];
      if (!cfg) {
        await clearSession(userId);
        await sendTelegramMessage({ chat_id: chatId, text: "❌ Field tidak valid.", parse_mode: "HTML", reply_markup: PRODUCTS_MENU_KB });
        return true;
      }

      // Parse typed value — column name from whitelist only
      let typedValue: string | number | boolean | null;
      switch (cfg.type) {
        case "price":   typedValue = parseInt(newValue, 10); break;
        case "boolean": typedValue = newValue === "true";    break;
        case "badge":   typedValue = newValue === "-" || newValue === "" ? null : newValue; break;
        default:        typedValue = newValue;
      }

      // Safe UPDATE: column from whitelist, values parameterized
      await getPool().query(
        `UPDATE public.products SET ${cfg.column} = $1, updated_at = NOW() WHERE id = $2`,
        [typedValue, productId]
      );

      await clearSession(userId);

      const product = await getProductById(productId);
      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "✅ Perubahan berhasil disimpan.\n\n" +
          `Produk: <b>${product?.name ?? productId}</b>\n` +
          `Field: ${cfg.label}\n` +
          `Lama: ${oldValue ?? "?"}\n` +
          `Baru: ${fmtFieldValue(field, typedValue)}`,
        parse_mode: "HTML",
        reply_markup: PRODUCTS_MENU_KB,
      });
    } catch (err) {
      console.error("[edit] edit_confirm_save:", err instanceof Error ? err.message : "unknown");
      await clearSession(userId);
      await sendTelegramMessage({ chat_id: chatId, text: "❌ Gagal menyimpan perubahan. Silakan coba lagi.", parse_mode: "HTML", reply_markup: PRODUCTS_MENU_KB });
    }
    return true;
  }

  // ── edit_confirm_cancel — cancel, back to menu ────────────────────────────────
  if (data === "edit_confirm_cancel") {
    await clearSession(userId);
    await sendTelegramMessage({
      chat_id: chatId,
      text: "❌ Perubahan dibatalkan.",
      parse_mode: "HTML",
      reply_markup: PRODUCTS_MENU_KB,
    });
    return true;
  }

  // ── edit_cancel — cancel entirely ────────────────────────────────────────────
  if (data === "edit_cancel") {
    await clearSession(userId);
    await sendTelegramMessage({
      chat_id: chatId,
      text: "❌ Edit produk dibatalkan.",
      parse_mode: "HTML",
      reply_markup: PRODUCTS_MENU_KB,
    });
    return true;
  }

  return false;
}

/**
 * Handle text input while session state is EDIT_WAITING_VALUE.
 * Validates and moves to EDIT_CONFIRM_VALUE.
 */
export async function handleEditWizardMessage(
  chatId: number,
  userId: number,
  text:   string
): Promise<void> {
  const session = await getSession(userId);
  if (!session || session.state !== "EDIT_WAITING_VALUE") return;

  const { productId, field, oldValue } = session.draft;

  if (!productId || !field) {
    await clearSession(userId);
    await sendTelegramMessage({ chat_id: chatId, text: "❌ Sesi tidak valid. Mulai ulang.", parse_mode: "HTML", reply_markup: PRODUCTS_MENU_KB });
    return;
  }

  // active field: handled by inline keyboard, not text
  if (field === "active") {
    await sendTelegramMessage({ chat_id: chatId, text: "Silakan gunakan tombol di atas untuk memilih status.", parse_mode: "HTML" });
    return;
  }

  const result = await validateEditValue(field, text, productId);
  if (!result.ok) {
    await sendTelegramMessage({ chat_id: chatId, text: result.error, parse_mode: "HTML" });
    return; // Keep same session state — allow retry
  }

  const newValue = String(result.typedValue ?? "");
  await setSession(userId, "EDIT_CONFIRM_VALUE", {
    ...session.draft,
    newValue,
  });

  const cfg = FIELD_CONFIG[field];
  await sendTelegramMessage({
    chat_id: chatId,
    text:
      "<b>Konfirmasi Perubahan</b>\n\n" +
      `Field: ${cfg.label}\n` +
      `Lama: <b>${oldValue ?? "?"}</b>\n` +
      `Baru: <b>${result.displayNew}</b>\n\n` +
      "Simpan perubahan?",
    parse_mode: "HTML",
    reply_markup: CONFIRM_KB,
  });
}
