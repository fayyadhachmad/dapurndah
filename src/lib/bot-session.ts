/**
 * src/lib/bot-session.ts
 *
 * Server-side wizard session store using Neon PostgreSQL.
 * The bot_sessions table is created automatically on first use.
 *
 * SECURITY: server-only — never imported by client components.
 */

import "server-only";
import { Pool } from "pg";

// ── Types ──────────────────────────────────────────────────────────────────────

export type WizardState =
  // Product creation
  | "WAITING_NAME"
  | "WAITING_SLUG"
  | "WAITING_DESCRIPTION"
  | "WAITING_PRICE"
  | "WAITING_CATEGORY"
  | "WAITING_BADGE"
  | "WAITING_ACTIVE"
  | "CONFIRM_CREATE"
  // Product edit
  | "EDIT_WAITING_VALUE"
  | "EDIT_CONFIRM_VALUE"
  // Gallery creation
  | "GALLERY_WAITING_IMAGE"
  | "GALLERY_WAITING_TITLE"
  | "GALLERY_WAITING_ALT"
  | "GALLERY_WAITING_SLUG"
  | "GALLERY_CONFIRM"
  // Gallery edit
  | "GALLERY_EDIT_WAITING_TITLE"
  | "GALLERY_EDIT_WAITING_SLUG"
  | "GALLERY_EDIT_WAITING_ALT"
  | "GALLERY_EDIT_WAITING_ACTIVE"
  | "GALLERY_EDIT_WAITING_IMAGE"
  | "GALLERY_EDIT_CONFIRM_FIELD"
  | "GALLERY_EDIT_CONFIRM_IMAGE"
  // Gallery delete
  | "GALLERY_DELETE_CONFIRM"
  // Settings edit
  | "SETTINGS_EDIT_WAITING_VALUE"
  | "SETTINGS_EDIT_CONFIRM"
  // Product image replacement
  | "PRODUCT_EDIT_IMAGE_WAITING"
  | "PRODUCT_EDIT_IMAGE_CONFIRM"
  // Page image replacement
  | "PAGE_IMAGE_WAITING_IMAGE"
  | "PAGE_IMAGE_CONFIRM"
  // Testimonial create wizard
  | "TESTIMONIAL_CREATE_WAITING_NAME"
  | "TESTIMONIAL_CREATE_WAITING_CONTENT"
  | "TESTIMONIAL_CREATE_WAITING_RATING"
  | "TESTIMONIAL_CREATE_WAITING_STATUS"
  | "TESTIMONIAL_CREATE_WAITING_SORT"
  | "TESTIMONIAL_CREATE_CONFIRM"

  // Testimonial edit wizard
  | "TESTIMONIAL_EDIT_WAITING_VALUE"
  | "TESTIMONIAL_EDIT_CONFIRM"

  // Testimonial delete flow
  | "TESTIMONIAL_DELETE_CONFIRM";


/** Data for product creation wizard. */
export interface ProductDraft {
  name?:        string;
  slug?:        string;
  description?: string;
  price?:       number;
  category?:    string;
  badge?:       string | null;
  is_active?:   boolean;
}

/** Data for product edit wizard. */
export interface EditDraft {
  productId?:    string;
  field?:        string;
  oldValue?:     string;
  newValue?:     string;
}

/** Data for gallery creation wizard. */
export interface GalleryDraft {
  imageUrl?:    string;   // Vercel Blob URL (public)
  blobPath?:    string;   // Blob pathname for cleanup on cancel/error
  title?:       string;
  altText?:     string;
  gallerySlug?: string;   // named to avoid collision with ProductDraft.slug
  sortOrder?:   number;
}

/** Data for gallery edit wizard. */
export interface GalleryEditDraft {
  galleryEditId?:          string;  // UUID of gallery being edited
  galleryEditField?:       string;  // field key: title|slug|alt|active|image
  galleryEditOldValue?:    string;  // previous value (string representation)
  galleryEditNewValue?:    string;  // new value pending save
  galleryEditNewBlobUrl?:  string;  // new Blob URL (image edit, pending confirmation)
  galleryEditNewBlobPath?: string;  // new Blob pathname (for cleanup on cancel)
  galleryEditOldBlobUrl?:  string;  // old Blob URL (to delete after successful image update)
}

/** Data for gallery delete wizard. */
export interface GalleryDeleteDraft {
  galleryDeleteId?:       string;  // UUID of gallery pending deletion
  galleryDeleteTitle?:    string;  // title for display only
  galleryDeleteSlug?:     string;  // slug for display only
  galleryDeleteImageUrl?: string;  // image URL (for Blob cleanup check)
}

/** Data for settings edit wizard. */
export interface SettingsEditDraft {
  settingKey?:   string;  // key being edited (from ALLOWED_KEYS whitelist)
  settingOld?:   string;  // previous value (for display in review)
  settingNew?:   string;  // new value pending confirmation
}

/** Data for product image replacement wizard. */
export interface ProductImageEditDraft {
  productImageId?:        string;  // UUID of product being edited
  productImageName?:      string;  // product name for display only
  productImageOldUrl?:    string;  // old image_url (for Blob cleanup check)
  productImageNewUrl?:    string;  // new Blob URL (pending confirmation)
  productImageNewPath?:   string;  // new Blob pathname (for cleanup on cancel)
}

/** Data for page image replacement wizard. */
export interface PageImageEditDraft {
  pageImageKey?:        string;
  pageImageOldUrl?:     string;
  pageImageNewUrl?:     string;
  pageImageNewPath?:    string;
}

export interface TestimonialDraft {
  testimonialName?: string;
  testimonialContent?: string;
  testimonialRating?: number;
  testimonialActive?: boolean;
  testimonialSort?: number;
}

export interface TestimonialEditDraft {
  testimonialEditId?: string;
  testimonialEditField?: "name" | "content" | "rating" | "is_active" | "sort_order";
  testimonialEditOldValue?: string | number | boolean;
  testimonialEditNewValue?: string | number | boolean;
}

/**
 * Combined session data — all wizard types share the same JSONB column.
 * All fields are optional so any wizard can write its subset.
 */
export type SessionData =
  ProductDraft &
  EditDraft &
  GalleryDraft &
  GalleryEditDraft &
  GalleryDeleteDraft &
  SettingsEditDraft &
  ProductImageEditDraft &
  PageImageEditDraft &
  TestimonialDraft &
  TestimonialEditDraft &
  { testimonialDeleteId?: string };

export interface BotSession {
  state: WizardState;
  draft: SessionData;
}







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

// ── Table bootstrap (idempotent) ───────────────────────────────────────────────

let _tableReady = false;

async function ensureTable(): Promise<void> {
  if (_tableReady) return;
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS public.bot_sessions (
      user_id    BIGINT      PRIMARY KEY,
      state      TEXT        NOT NULL,
      draft      JSONB       NOT NULL DEFAULT '{}',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  _tableReady = true;
}

// ── Public API ─────────────────────────────────────────────────────────────────

export async function getSession(userId: number): Promise<BotSession | null> {
  await ensureTable();
  const { rows } = await getPool().query<{ state: string; draft: SessionData }>(
    "SELECT state, draft FROM public.bot_sessions WHERE user_id = $1",
    [userId]
  );
  if (rows.length === 0) return null;
  return { state: rows[0].state as WizardState, draft: rows[0].draft };
}

export async function setSession(
  userId: number,
  state:  WizardState,
  draft:  SessionData
): Promise<void> {
  await ensureTable();
  await getPool().query(
    `INSERT INTO public.bot_sessions (user_id, state, draft, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (user_id) DO UPDATE
       SET state      = EXCLUDED.state,
           draft      = EXCLUDED.draft,
           updated_at = NOW()`,
    [userId, state, JSON.stringify(draft)]
  );
}

export async function clearSession(userId: number): Promise<void> {
  await ensureTable();
  await getPool().query(
    "DELETE FROM public.bot_sessions WHERE user_id = $1",
    [userId]
  );
}
