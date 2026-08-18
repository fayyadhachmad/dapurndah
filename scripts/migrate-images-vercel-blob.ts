/**
 * scripts/migrate-images-vercel-blob.ts
 *
 * Migrates Dapur N'dah image assets from local filesystem to Vercel Blob,
 * then updates image_url columns in Neon PostgreSQL.
 *
 * Usage:
 *   Preview (no uploads, no DB writes):
 *     npx tsx scripts/migrate-images-vercel-blob.ts
 *
 *   Execute (upload + update DB):
 *     npx tsx scripts/migrate-images-vercel-blob.ts --execute
 *
 * Scope:
 *   - Uploads only images referenced in public.products.image_url
 *     and public.gallery.image_url (local /images/... paths only).
 *   - Deduplicates: same file uploaded once, blob URL reused across rows.
 *   - Idempotent: checks if blob already exists before uploading.
 *   - Already-migrated DB rows (non-local URLs) are skipped.
 *   - Never deletes local files.
 *   - Never modifies UI components or source data files.
 */

import * as dotenv from "dotenv";
import * as path from "path";
import * as fs from "fs";
import { Client } from "pg";
import { put, head } from "@vercel/blob";

// ── Mode (determined first so preview never requires Blob token) ─────────────

const isExecute = process.argv.includes("--execute");

// ── Environment ───────────────────────────────────────────────────────────────

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const DATABASE_URL = process.env.DATABASE_URL;
const BLOB_TOKEN   = process.env.BLOB_READ_WRITE_TOKEN;

if (!DATABASE_URL) {
  console.error("ERROR: DATABASE_URL is not set in .env.local");
  process.exit(1);
}

// BLOB_READ_WRITE_TOKEN is only required in execute mode.
// Preview mode queries DB to build the plan but never uploads.
if (isExecute && !BLOB_TOKEN) {
  console.error("ERROR: BLOB_READ_WRITE_TOKEN is not set.");
  console.error("       Add it to .env.local before running --execute.");
  process.exit(1);
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface ImageEntry {
  localPath: string;        // e.g. /images/products/brownies.webp
  blobPath: string;         // e.g. products/brownies.webp
  absPath: string;          // absolute filesystem path
  category: string;         // products | hero | gallery | logo | other
  exists: boolean;          // whether the local file exists on disk
  usedByProducts: string[]; // product slugs referencing this image
  usedByGallery: string[];  // gallery slugs referencing this image
}

interface DbRow {
  slug: string;
  image_url: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Strip /images/ prefix to get the Blob pathname. */
function toBlobPath(localPath: string): string {
  return localPath.replace(/^\/images\//, "");
}

/** Classify an image by its directory. */
function categorise(localPath: string): string {
  if (localPath.startsWith("/images/products/"))    return "products";
  if (localPath.startsWith("/images/hero/"))        return "hero";
  if (localPath.startsWith("/images/gallery/"))     return "gallery";
  if (localPath.startsWith("/images/logo/"))        return "logo";
  if (localPath.startsWith("/images/about/"))       return "about";
  if (localPath.startsWith("/images/testimonials/")) return "testimonials";
  return "other";
}

/** Resolve a public-relative path to an absolute filesystem path. */
function toAbsPath(localPath: string): string {
  return path.join(process.cwd(), "public", localPath);
}

/** True if URL is still a local /images/... path (not yet migrated). */
function isLocalPath(url: string): boolean {
  return url.startsWith("/images/");
}

/** Return the MIME type for a file based on its extension. */
function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case ".webp": return "image/webp";
    case ".jpeg":
    case ".jpg":  return "image/jpeg";
    case ".png":  return "image/png";
    case ".gif":  return "image/gif";
    case ".svg":  return "image/svg+xml";
    default:      return "application/octet-stream";
  }
}

// ── Build image manifest from DB ──────────────────────────────────────────────

async function buildImageMap(client: Client): Promise<Map<string, ImageEntry>> {
  const map = new Map<string, ImageEntry>();

  const ensure = (localPath: string): ImageEntry => {
    if (!map.has(localPath)) {
      const absPath = toAbsPath(localPath);
      map.set(localPath, {
        localPath,
        blobPath: toBlobPath(localPath),
        absPath,
        category: categorise(localPath),
        exists: fs.existsSync(absPath),
        usedByProducts: [],
        usedByGallery: [],
      });
    }
    return map.get(localPath)!;
  };

  // Collect products rows still using local paths
  const pResult = await client.query<DbRow>(
    "SELECT slug, image_url FROM public.products ORDER BY sort_order"
  );
  for (const row of pResult.rows) {
    if (isLocalPath(row.image_url)) {
      ensure(row.image_url).usedByProducts.push(row.slug);
    }
  }

  // Collect gallery rows still using local paths
  const gResult = await client.query<DbRow>(
    "SELECT slug, image_url FROM public.gallery ORDER BY sort_order"
  );
  for (const row of gResult.rows) {
    if (isLocalPath(row.image_url)) {
      ensure(row.image_url).usedByGallery.push(row.slug);
    }
  }

  return map;
}

// ── Check existing Blob ───────────────────────────────────────────────────────

/**
 * Checks whether a blob already exists at the given pathname.
 * Returns the URL if found, null otherwise.
 */
async function checkExistingBlob(blobPath: string): Promise<string | null> {
  try {
    const info = await head(blobPath, { token: BLOB_TOKEN! });
    return info?.url ?? null;
  } catch {
    // head() throws if blob does not exist — treat as not found
    return null;
  }
}

// ── Preview ───────────────────────────────────────────────────────────────────

function printPreview(
  entries: ImageEntry[],
  totalProductRows: number,
  totalGalleryRows: number
) {
  const missing = entries.filter((e) => !e.exists);
  const present = entries.filter((e) => e.exists);
  const dbRows  = entries.reduce(
    (n, e) => n + e.usedByProducts.length + e.usedByGallery.length,
    0
  );

  console.log("\n==========================================");
  console.log("  DAPUR N'DAH -> VERCEL BLOB PREVIEW");
  console.log("==========================================\n");

  console.log("SUMMARY");
  console.log("------------------------------------------");
  console.log("  Unique files to process : " + present.length);
  console.log("  Missing local files     : " + missing.length);
  console.log("  DB rows to update       : " + dbRows +
    " (" + totalProductRows + " products + " + totalGalleryRows + " gallery)");
  console.log("  site_settings images    : 0 (no image settings)");
  console.log("");

  // Group by category
  const byCategory = new Map<string, ImageEntry[]>();
  for (const e of entries) {
    if (!byCategory.has(e.category)) byCategory.set(e.category, []);
    byCategory.get(e.category)!.push(e);
  }

  for (const [cat, items] of Array.from(byCategory.entries())) {
    console.log("CATEGORY: " + cat.toUpperCase() + " (" + items.length + " unique files)");
    console.log("------------------------------------------");
    for (const e of items) {
      const fileStatus = e.exists ? "FILE OK  " : "FILE MISS";
      console.log("  [" + fileStatus + "] " + e.localPath);
      console.log("              blob path : " + e.blobPath);
      if (e.usedByProducts.length > 0) {
        console.log("              products  : " + e.usedByProducts.join(", "));
        for (const slug of e.usedByProducts) {
          console.log("                SQL: UPDATE public.products SET image_url = <blob_url> WHERE slug = '" + slug + "'");
        }
      }
      if (e.usedByGallery.length > 0) {
        console.log("              gallery   : " + e.usedByGallery.join(", "));
        for (const slug of e.usedByGallery) {
          console.log("                SQL: UPDATE public.gallery SET image_url = <blob_url> WHERE slug = '" + slug + "'");
        }
      }
    }
    console.log("");
  }

  if (missing.length > 0) {
    console.log("MISSING FILES");
    console.log("------------------------------------------");
    for (const e of missing) {
      console.log("  MISSING: " + e.absPath);
    }
    console.log("");
  }

  console.log("==========================================");
  console.log("  MODE: PREVIEW - Nothing uploaded or written to DB.");
  console.log("  Run with --execute to migrate.");
  console.log("==========================================\n");
}

// ── Execute ───────────────────────────────────────────────────────────────────

async function execute(client: Client, entries: ImageEntry[]) {
  const stats = {
    blobExisting: 0,
    blobUploaded: 0,
    blobFailed:   0,
    dbUpdated:    0,
    dbFailed:     0,
    skipped:      0,
    failures:     [] as string[],
  };

  // localPath -> resolved Blob URL (from existing or fresh upload)
  const resolvedUrls = new Map<string, string>();

  console.log("\n==========================================");
  console.log("  DAPUR N'DAH -> VERCEL BLOB EXECUTE");
  console.log("==========================================\n");

  // ── Step 1: Resolve blob URLs (check existing, upload if missing) ──────────
  const uploadable = entries.filter((e) => e.exists);
  console.log("[1/3] Resolving " + uploadable.length + " blob(s) (check existing, upload if needed)...\n");

  for (const entry of entries) {
    if (!entry.exists) {
      console.log("  SKIP  [file missing] " + entry.localPath);
      stats.skipped++;
      stats.failures.push(entry.localPath + " [LOCAL FILE NOT FOUND]");
      continue;
    }

    // Check if blob already exists at this pathname
    const existingUrl = await checkExistingBlob(entry.blobPath);
    if (existingUrl) {
      resolvedUrls.set(entry.localPath, existingUrl);
      stats.blobExisting++;
      console.log("  EXIST [blob already present] " + entry.blobPath);
      console.log("        " + existingUrl);
      continue;
    }

    // Upload fresh
    try {
      const fileBuffer  = fs.readFileSync(entry.absPath);
      const contentType = getMimeType(entry.absPath);

      const blob = await put(entry.blobPath, fileBuffer, {
        access: "public",
        contentType,
        addRandomSuffix: false,
        token: BLOB_TOKEN!,
      });

      resolvedUrls.set(entry.localPath, blob.url);
      stats.blobUploaded++;
      console.log("  OK    [uploaded] " + entry.blobPath);
      console.log("        " + blob.url);
    } catch (err) {
      stats.blobFailed++;
      stats.failures.push(entry.localPath + " [UPLOAD ERROR: " + String(err) + "]");
      console.error("  FAIL  [upload] " + entry.localPath + " -> " + String(err));
    }
  }

  // ── Step 2: Update DB rows ─────────────────────────────────────────────────
  const totalDb = entries.reduce(
    (n, e) => n + e.usedByProducts.length + e.usedByGallery.length, 0
  );
  console.log("\n[2/3] Updating " + totalDb + " database row(s)...\n");

  for (const entry of entries) {
    const blobUrl = resolvedUrls.get(entry.localPath);
    if (!blobUrl) {
      // Upload failed for this entry — skip its DB rows
      for (const slug of entry.usedByProducts) {
        stats.dbFailed++;
        stats.failures.push("products/" + slug + " [SKIPPED — blob not resolved]");
      }
      for (const slug of entry.usedByGallery) {
        stats.dbFailed++;
        stats.failures.push("gallery/" + slug + " [SKIPPED — blob not resolved]");
      }
      continue;
    }

    // Update products rows
    for (const slug of entry.usedByProducts) {
      try {
        const result = await client.query(
          "UPDATE public.products SET image_url = $1 WHERE slug = $2",
          [blobUrl, slug]
        );
        if (result.rowCount === 0) {
          throw new Error("No row matched slug '" + slug + "'");
        }
        stats.dbUpdated++;
        console.log("  OK  products [" + slug + "] -> updated");
      } catch (err) {
        stats.dbFailed++;
        stats.failures.push("products/" + slug + " [DB ERROR: " + String(err) + "]");
        console.error("  FAIL products [" + slug + "] -> " + String(err));
      }
    }

    // Update gallery rows
    for (const slug of entry.usedByGallery) {
      try {
        const result = await client.query(
          "UPDATE public.gallery SET image_url = $1 WHERE slug = $2",
          [blobUrl, slug]
        );
        if (result.rowCount === 0) {
          throw new Error("No row matched slug '" + slug + "'");
        }
        stats.dbUpdated++;
        console.log("  OK  gallery  [" + slug + "] -> updated");
      } catch (err) {
        stats.dbFailed++;
        stats.failures.push("gallery/" + slug + " [DB ERROR: " + String(err) + "]");
        console.error("  FAIL gallery  [" + slug + "] -> " + String(err));
      }
    }
  }

  // ── Step 3: Verify ─────────────────────────────────────────────────────────
  console.log("\n[3/3] Verifying database state...\n");

  const pCheck = await client.query<{ slug: string; image_url: string }>(
    "SELECT slug, image_url FROM public.products ORDER BY sort_order"
  );
  const gCheck = await client.query<{ slug: string; image_url: string }>(
    "SELECT slug, image_url FROM public.gallery ORDER BY sort_order"
  );

  let remainingLocal = 0;
  let supabaseUrls   = 0;
  let blobUrls       = 0;

  for (const row of [...pCheck.rows, ...gCheck.rows]) {
    if (isLocalPath(row.image_url))            remainingLocal++;
    if (row.image_url.includes("supabase.co")) supabaseUrls++;
    if (row.image_url.includes("vercel-storage.com") ||
        row.image_url.includes("blob.vercel-storage.com")) blobUrls++;
  }

  // ── Final report ───────────────────────────────────────────────────────────
  const totalEntries = entries.length;
  const totalDbRows  = entries.reduce(
    (n, e) => n + e.usedByProducts.length + e.usedByGallery.length, 0
  );

  console.log("==========================================");
  console.log("  FINAL REPORT");
  console.log("==========================================");
  console.log("  Unique images found     : " + totalEntries);
  console.log("  Blobs already existed   : " + stats.blobExisting);
  console.log("  Blobs newly uploaded    : " + stats.blobUploaded);
  console.log("  Blob failures           : " + stats.blobFailed + "  " +
    (stats.blobFailed === 0 ? "PASS" : "FAIL"));
  console.log("  DB rows updated         : " + stats.dbUpdated + "/" + totalDbRows + "  " +
    (stats.dbFailed === 0 ? "PASS" : "FAIL"));
  console.log("  DB rows failed          : " + stats.dbFailed);
  console.log("  Remaining /images/ URLs : " + remainingLocal + "  " +
    (remainingLocal === 0 ? "PASS" : "WARN — rows still have local paths"));
  console.log("  Blob URLs in DB         : " + blobUrls);
  console.log("  Supabase URLs in DB     : " + supabaseUrls + "  " +
    (supabaseUrls === 0 ? "PASS" : "WARN"));
  console.log("  Local files deleted     : 0 (preserved)");

  if (stats.failures.length > 0) {
    console.log("\n  FAILURES (" + stats.failures.length + "):");
    for (const f of stats.failures) {
      console.log("    - " + f);
    }
  }

  console.log("==========================================\n");
}

// ── Entry point ───────────────────────────────────────────────────────────────

async function main() {
  const client = new Client({ connectionString: DATABASE_URL });

  try {
    await client.connect();

    // Read current DB state to build the manifest
    const imageMap = await buildImageMap(client);
    const entries  = Array.from(imageMap.values());

    // Total row counts for display
    const pRows = await client.query("SELECT COUNT(*) FROM public.products");
    const gRows = await client.query("SELECT COUNT(*) FROM public.gallery");
    const totalProductRows = parseInt(pRows.rows[0].count, 10);
    const totalGalleryRows = parseInt(gRows.rows[0].count, 10);

    if (isExecute) {
      await execute(client, entries);
    } else {
      printPreview(entries, totalProductRows, totalGalleryRows);
    }
  } catch (err) {
    console.error("Fatal error:", err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();