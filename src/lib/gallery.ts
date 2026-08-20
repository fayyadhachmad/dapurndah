/**
 * src/lib/gallery.ts
 *
 * Server-side data service for gallery items.
 * Fetches from Neon PostgreSQL via pg; falls back to local data on any error.
 *
 * IMPORTANT: The `span` field (wide/tall/normal) controls the bento-grid CSS
 * layout and is NOT stored in the database. It is always sourced from local
 * data and merged by slug, keeping the gallery layout identical regardless
 * of which data source is active.
 *
 * NOTE: src/data/gallery.ts is intentionally kept as the local fallback.
 *       Do NOT delete it.
 */

import "server-only";
import { Pool } from "pg";
import { galleryItems as localGalleryItems, type GalleryItem } from "@/data/gallery";

// ── Database pool ─────────────────────────────────────────────────────────────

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

/** Shape of a row returned from public.gallery. */
export interface NeonGalleryRow {
  id: string;
  slug: string;
  title: string;
  image_url: string;
  alt_text: string;
  sort_order: number;
  is_active: boolean;
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Returns active gallery items ordered by sort_order, fetched from Neon.
 * Falls back to local data on any DB error.
 *
 * - `image_url`, `alt_text`, and `title` (→ category) come from the database.
 * - `span` comes from local data (merged by slug).
 *
 * Must only be called from Server Components or API Routes.
 */
export async function getGallery(): Promise<GalleryItem[]> {
  try {
    const db = getPool();
    const result = await db.query<NeonGalleryRow>(`
      SELECT id, slug, title, image_url, alt_text, sort_order, is_active
      FROM public.gallery
      WHERE is_active = true
      ORDER BY sort_order ASC
    `);

    if (!result.rows || result.rows.length === 0) {
      console.warn("[getGallery] Neon returned 0 rows, using local fallback");
      return localGalleryItems;
    }

    // Merge: DB provides image_url, alt_text, and title (→ category).
    // Local data provides span (by slug match, fallback to index).
    return result.rows.map((row, i) => {
      const local =
        localGalleryItems.find((item) => item.slug === row.slug) ||
        localGalleryItems[i];
      return {
        id:       String(row.id),
        slug:     row.slug,
        src:      row.image_url,
        alt:      row.alt_text,
        category: row.title,
        span:     local?.span,
      };
    });
  } catch (err) {
    console.error("[getGallery] Neon query failed, using local fallback:", err);
    return localGalleryItems;
  }
}


/**
 * Returns all gallery items for the CMS, bypassing local fallback merges.
 * Fetches all rows (active and inactive) ordered by sort_order.
 */
export async function getAdminGallery(): Promise<NeonGalleryRow[]> {
  try {
    const db = getPool();
    const result = await db.query<NeonGalleryRow>(`
      SELECT id, slug, title, image_url, alt_text, sort_order, is_active
      FROM public.gallery
      ORDER BY sort_order ASC
    `);
    return result.rows;
  } catch (err) {
    console.error("[getAdminGallery] failed:", err);
    throw err;
  }
}
