/**
 * src/lib/telegram-delete-product.ts
 *
 * Delete Product flow for the Telegram CMS.
 *
 * Flow:
 *   products_delete
 *     → product_delete:<id>         (select product, show confirm)
 *     → product_delete_confirm:<id> (execute DELETE)
 *     → product_delete_cancel       (cancel)
 *
 * SECURITY:
 * - server-only
 * - Parameterized queries only
 * - No secrets logged
 */

import "server-only";
import { Pool } from "pg";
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

// ── Types ──────────────────────────────────────────────────────────────────────

interface ProductListRow {
  id:        string;
  name:      string;
  is_active: boolean;
}

interface ProductDetailRow {
  id:       string;
  name:     string;
  price:    number;
  category: string;
}

// ── DB helpers ─────────────────────────────────────────────────────────────────

async function getAllProducts(): Promise<ProductListRow[]> {
  const { rows } = await getPool().query<ProductListRow>(
    "SELECT id, name, is_active FROM public.products ORDER BY sort_order ASC"
  );
  return rows;
}

async function getProductDetail(id: string): Promise<ProductDetailRow | null> {
  const { rows } = await getPool().query<ProductDetailRow>(
    "SELECT id, name, price, category FROM public.products WHERE id = $1",
    [id]
  );
  return rows[0] ?? null;
}

// ── Formatters ─────────────────────────────────────────────────────────────────

function fmtPrice(price: number): string {
  return `Rp ${new Intl.NumberFormat("id-ID").format(price)}`;
}

// ── Keyboards ──────────────────────────────────────────────────────────────────

const PRODUCTS_MENU_KB: InlineKeyboardMarkup = {
  inline_keyboard: [[{ text: "📦 Kelola Produk", callback_data: "menu_products" }]],
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function parseIdSuffix(data: string, prefix: string): string | null {
  if (!data.startsWith(prefix + ":")) return null;
  const id = data.slice(prefix.length + 1);
  return id || null;
}

// ── Public API ─────────────────────────────────────────────────────────────────

/** Show list of all products with delete buttons. Called from route.ts products_delete case. */
export async function showDeleteProductList(chatId: number): Promise<void> {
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
        text:          `🗑️ ${p.name}${p.is_active ? "" : " (nonaktif)"}`,
        callback_data: `product_delete:${p.id}`,
      },
    ]);
    rows.push([{ text: "⬅️ Kembali", callback_data: "menu_products" }]);
    await sendTelegramMessage({
      chat_id: chatId,
      text: "<b>🗑️ Hapus Produk</b>\n\nPilih produk yang akan dihapus:",
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: rows },
    });
  } catch (err) {
    console.error("[delete] showDeleteProductList:", err instanceof Error ? err.message : "unknown");
    await sendTelegramMessage({
      chat_id: chatId,
      text: "❌ Gagal memproses permintaan. Silakan coba lagi.",
      parse_mode: "HTML",
      reply_markup: PRODUCTS_MENU_KB,
    });
  }
}

/**
 * Handle all delete-related callbacks.
 * Returns true if the callback was handled; false otherwise.
 */
export async function handleDeleteCallback(
  chatId: number,
  _userId: number,
  data:   string
): Promise<boolean> {

  // ── product_delete:<id> — show confirmation ───────────────────────────────────
  const deleteId = parseIdSuffix(data, "product_delete");
  if (deleteId !== null && !data.startsWith("product_delete_confirm:") && !data.startsWith("product_delete_cancel")) {
    try {
      const product = await getProductDetail(deleteId);
      if (!product) {
        await sendTelegramMessage({ chat_id: chatId, text: "❌ Produk tidak ditemukan.", parse_mode: "HTML", reply_markup: PRODUCTS_MENU_KB });
        return true;
      }
      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "⚠️ <b>Hapus Produk</b>\n\n" +
          `Nama: <b>${product.name}</b>\n` +
          `Harga: ${fmtPrice(product.price)}\n` +
          `Kategori: ${product.category}\n\n` +
          "Tindakan ini akan <b>menghapus data produk dari database</b>.\n\n" +
          "Lanjutkan?",
        parse_mode: "HTML",
        reply_markup: {
          inline_keyboard: [
            [{ text: "✅ Ya, Hapus",  callback_data: `product_delete_confirm:${product.id}` }],
            [{ text: "❌ Batal",       callback_data: "product_delete_cancel"                }],
          ],
        },
      });
    } catch (err) {
      console.error("[delete] product_delete:", err instanceof Error ? err.message : "unknown");
      await sendTelegramMessage({ chat_id: chatId, text: "❌ Gagal memproses permintaan. Silakan coba lagi.", parse_mode: "HTML", reply_markup: PRODUCTS_MENU_KB });
    }
    return true;
  }

  // ── product_delete_confirm:<id> — execute DELETE ──────────────────────────────
  const confirmId = parseIdSuffix(data, "product_delete_confirm");
  if (confirmId !== null) {
    try {
      // Fetch name before deleting (for success message)
      const product = await getProductDetail(confirmId);
      if (!product) {
        await sendTelegramMessage({ chat_id: chatId, text: "❌ Produk tidak ditemukan atau sudah dihapus.", parse_mode: "HTML", reply_markup: PRODUCTS_MENU_KB });
        return true;
      }
      await getPool().query(
        "DELETE FROM public.products WHERE id = $1",
        [confirmId]
      );
      await sendTelegramMessage({
        chat_id: chatId,
        text:
          "✅ Produk berhasil dihapus.\n\n" +
          `Nama: <b>${product.name}</b>`,
        parse_mode: "HTML",
        reply_markup: PRODUCTS_MENU_KB,
      });
    } catch (err) {
      console.error("[delete] product_delete_confirm:", err instanceof Error ? err.message : "unknown");
      await sendTelegramMessage({ chat_id: chatId, text: "❌ Gagal menghapus produk. Silakan coba lagi.", parse_mode: "HTML", reply_markup: PRODUCTS_MENU_KB });
    }
    return true;
  }

  // ── product_delete_cancel — cancel ────────────────────────────────────────────
  if (data === "product_delete_cancel") {
    await sendTelegramMessage({
      chat_id: chatId,
      text: "❌ Penghapusan produk dibatalkan.",
      parse_mode: "HTML",
      reply_markup: PRODUCTS_MENU_KB,
    });
    return true;
  }

  return false;
}
