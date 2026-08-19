/**
 * src/lib/settings.ts
 *
 * Server-side data service for site settings.
 * Fetches from Neon PostgreSQL `site_settings` table via pg; falls back to
 * local `businessConfig` if the DB is unreachable or settings are missing.
 *
 * Each setting is stored as a key/value pair in `site_settings`.
 * This service assembles them back into the `BusinessConfig` shape expected
 * by all UI components.
 *
 * NOTE: src/config/business.ts is intentionally kept as the local fallback.
 *       Do NOT delete it.
 */

import "server-only";
import { Pool } from "pg";
import { businessConfig as localBusinessConfig } from "@/config/business";
import { images } from "@/config/images";

// ── Database pool ──────────────────────────────────────────────────────────────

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

// ── Types ──────────────────────────────────────────────────────────────────────

/** Shape of a row returned from public.site_settings. */
interface NeonSetting {
  key: string;
  value: string;
}

/** Business config shape expected by all UI components. */
export interface BusinessConfig {
  name: string;
  tagline: string;
  description: string;
  whatsapp: string;
  whatsappDisplay: string;
  instagram: string;
  instagramHandle: string;
  tiktok: string;
  tiktokHandle: string;
  address: string;
  openingHours: string;
  googleMapsUrl: string;
  googleMapsLocation: string;
  email: string;
  year: string;
  homeHeroImage: string;
  aboutMainImage: string;
  aboutCustomOrderImage: string;
  logoMain: string;
}

// ── Public API ─────────────────────────────────────────────────────────────────

/**
 * Returns site settings assembled from Neon `site_settings` table.
 * Falls back to local `businessConfig` on error or if any key is missing.
 *
 * The returned object has the same shape as `businessConfig` from
 * `src/config/business.ts`, so all existing components work unchanged.
 *
 * Must only be called from Server Components or API Routes.
 */
export async function getSiteSettings(): Promise<BusinessConfig> {
  try {
    const db = getPool();
    const result = await db.query<NeonSetting>(
      "SELECT key, value FROM public.site_settings"
    );

    // Build a map from key → value
    const m: Record<string, string> = {};
    if (result.rows && result.rows.length > 0) {
      for (const row of result.rows) {
        m[row.key] = row.value;
      }
    }

    // Merge DB values with local fallback for any missing keys
    const merged: BusinessConfig = {
      name:               m["brand_name"]           ?? localBusinessConfig.name,
      tagline:            m["tagline"]               ?? localBusinessConfig.tagline,
      description:        m["description"]           ?? localBusinessConfig.description,
      whatsapp:           m["whatsapp"]              ?? localBusinessConfig.whatsapp,
      whatsappDisplay:    m["whatsapp_display"]      ?? localBusinessConfig.whatsappDisplay,
      instagram:          m["instagram"]             ?? localBusinessConfig.instagram,
      instagramHandle:    m["instagram_handle"]      ?? localBusinessConfig.instagramHandle,
      tiktok:             m["tiktok"]                ?? localBusinessConfig.tiktok,
      tiktokHandle:       m["tiktok_handle"]         ?? localBusinessConfig.tiktokHandle,
      address:            m["address"]               ?? localBusinessConfig.address,
      openingHours:       m["opening_hours"]         ?? localBusinessConfig.openingHours,
      googleMapsUrl:      m["google_maps_url"]       ?? localBusinessConfig.googleMapsUrl,
      googleMapsLocation: m["google_maps_location"]  ?? localBusinessConfig.googleMapsLocation,
      email:              m["email"]                 ?? localBusinessConfig.email,
      year:               m["year"]                  ?? localBusinessConfig.year,
      homeHeroImage:      m["home_hero_image"]       || images.hero.main,
      aboutMainImage:     m["about_main_image"]      || images.about.main,
      aboutCustomOrderImage: m["about_custom_order_image"] || images.customCake.main,
      logoMain:           m["logo_main"]             || images.logo.main,
    };

    return merged;
  } catch (err) {
    console.error("[getSiteSettings] Neon query failed, using local fallback:", err);
    return {
      ...localBusinessConfig,
      homeHeroImage: images.hero.main,
      aboutMainImage: images.about.main,
      aboutCustomOrderImage: images.customCake.main,
      logoMain: images.logo.main,
    };
  }
}


// buildWhatsappUrlFromNumber has moved to src/lib/whatsapp.ts
// Re-export it here for backward compatibility during transition.
export { buildWhatsappUrlFromNumber } from "@/lib/whatsapp";

