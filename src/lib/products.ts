/**
 * src/lib/products.ts
 *
 * Server-side data service for products.
 * Fetches from Neon PostgreSQL via pg; falls back to local data on any error.
 *
 * IMPORTANT: This module runs ONLY on the server (Node.js runtime).
 * It must never be imported from a Client Component directly.
 * Data is fetched in the Server Component (app/page.tsx) and passed as props.
 *
 * NOTE: src/data/products.ts is intentionally kept as the local fallback.
 *       Do NOT delete it.
 */

import "server-only";
import { Pool } from "pg";
import {
  products as localProducts,
  productCategories as localProductCategories,
  type Product,
} from "@/data/products";

// ── Database pool ─────────────────────────────────────────────────────────────
// Module-level pool so connections are reused within the same server process.
// In Next.js serverless each invocation may create a new pool, which is fine
// because Pool handles lifecycle and idle-timeout cleanup automatically.

let _pool: Pool | null = null;

function getPool(): Pool {
  if (!_pool) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL environment variable is not set");
    }
    _pool = new Pool({
      connectionString: process.env.DATABASE_URL.replace("sslmode=require", "sslmode=verify-full"),
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return _pool;
}

// ── Types ─────────────────────────────────────────────────────────────────────

/** Shape of a row returned from public.products. */
interface NeonProductRow {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  category: string;
  image_url: string | null;
  badge: string | null;
  is_active: boolean;
  sort_order: number;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const categoryLabelMap: Record<string, string> = {
  "kue-ulang-tahun": "Kue Ulang Tahun",
  "kue-kering":      "Kue Kering",
  "kue-basah":       "Kue Basah",
  "dessert-box":     "Dessert Box",
};

function formatPriceDisplay(price: number): string {
  return `Rp ${new Intl.NumberFormat("id-ID").format(price)}`;
}

const badgeTypeMap: Record<string, "primary" | "secondary"> = {
  "BEST SELLER": "secondary",
  LIMITED:       "secondary",
  NEW:           "primary",
};

/** Map a Neon DB row to the Product shape expected by UI components. */
function mapRow(row: NeonProductRow): Product {
  const category  = row.category as Product["category"];
  const badge     = (row.badge ?? undefined) as Product["badge"] | undefined;
  const badgeType = badge ? badgeTypeMap[badge] : undefined;

  return {
    id:            String(row.id),
    name:          row.name,
    slug:          row.slug,
    category,
    categoryLabel: categoryLabelMap[row.category] ?? row.category,
    description:   row.description,
    price:         Number(row.price),
    priceDisplay:  formatPriceDisplay(Number(row.price)),
    image:         row.image_url ?? "",
    badge,
    badgeType,
  };
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Returns active products ordered by sort_order, fetched from Neon PostgreSQL.
 * Falls back to local data on any DB error.
 *
 * Must only be called from Server Components or API Routes — never from
 * Client Components, as it uses the Node.js pg driver and DATABASE_URL.
 */
export async function getProducts(): Promise<Product[]> {
  try {
    const db = getPool();
    const result = await db.query<NeonProductRow>(`
      SELECT
        id,
        name,
        slug,
        description,
        price,
        category,
        image_url,
        badge,
        is_active,
        sort_order
      FROM public.products
      WHERE is_active = true
      ORDER BY sort_order ASC
    `);

    if (!result.rows || result.rows.length === 0) {
      console.warn("[getProducts] Neon returned 0 rows, using local fallback");
      return localProducts;
    }

    return result.rows.map(mapRow);
  } catch (err) {
    console.error("[getProducts] Neon query failed, using local fallback:", err);
    return localProducts;
  }
}

/**
 * Returns product categories for the filter tabs.
 * Always sourced from local data — categories are UI constants, not DB content.
 */
export function getProductCategories() {
  return localProductCategories;
}

