import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";

// Ensure environment variables are loaded
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseSecretKey) {
  console.error("Error: Missing Supabase credentials in .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseSecretKey);
const BUCKET_NAME = "gambar situs web";

// Simple MIME type map based on extension
function getContentType(filePath: string) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case ".webp": return "image/webp";
    case ".jpeg":
    case ".jpg": return "image/jpeg";
    case ".png": return "image/png";
    case ".gif": return "image/gif";
    case ".svg": return "image/svg+xml";
    default: return "application/octet-stream";
  }
}

async function uploadImage(localUrl: string): Promise<string | null> {
  if (!localUrl.startsWith("/")) return null; // Already a full URL or invalid

  // Local URL is like `/images/products/brownies.webp`
  // Real path is `public/images/products/brownies.webp`
  const filePath = path.join(process.cwd(), "public", localUrl);

  if (!fs.existsSync(filePath)) {
    console.warn(`⚠️ Local file not found: ${filePath}`);
    return null;
  }

  // Desired path in bucket: `images/products/brownies.webp`
  const bucketPath = localUrl.replace(/^\//, ""); // Remove leading slash

  try {
    const fileBuffer = fs.readFileSync(filePath);
    const contentType = getContentType(filePath);

    console.log(`Uploading ${bucketPath}...`);
    const { error } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(bucketPath, fileBuffer, {
        contentType,
        upsert: true, // Don't duplicate if exists, overwrite
      });

    if (error) {
      console.error(`❌ Failed to upload ${localUrl}:`, error.message);
      return null;
    }

    const { data: publicUrlData } = supabase.storage
      .from(BUCKET_NAME)
      .getPublicUrl(bucketPath);

    return publicUrlData.publicUrl;
  } catch (err) {
    console.error(`❌ Exception uploading ${localUrl}:`, err);
    return null;
  }
}

const isExecute = process.argv.includes("--execute");

async function migrateImages() {
  console.log("=== IMAGE MIGRATION SCRIPT ===");
  if (!isExecute) {
    console.log("Mode: PREVIEW (Images will not be uploaded or updated in DB)");
    console.log("Run with --execute to commit changes.");
  } else {
    console.log("Mode: EXECUTE");
  }
  console.log("==============================\n");

  // 1. PRODUCTS
  console.log("[Products] Fetching current products...");
  const { data: products, error: pError } = await supabase.from("products").select("id, slug, image_url");
  if (pError) console.error("Error fetching products:", pError.message);
  else if (products) {
    let migratedCount = 0;
    let pendingCount = 0;
    for (const product of products) {
      if (product.image_url && product.image_url.startsWith("/")) {
        pendingCount++;
        console.log(`- Product "${product.slug}" needs migration (${product.image_url})`);
        if (isExecute) {
          const publicUrl = await uploadImage(product.image_url);
          if (publicUrl) {
            await supabase.from("products").update({ image_url: publicUrl }).eq("id", product.id);
            console.log(`  ✅ Updated to ${publicUrl}`);
            migratedCount++;
          }
        }
      }
    }
    console.log(`[Products] Migrated ${migratedCount}/${pendingCount} pending images.\n`);
  }

  // 2. GALLERY
  console.log("[Gallery] Fetching current gallery items...");
  const { data: gallery, error: gError } = await supabase.from("gallery").select("id, slug, image_url");
  if (gError) console.error("Error fetching gallery:", gError.message);
  else if (gallery) {
    let migratedCount = 0;
    let pendingCount = 0;
    for (const item of gallery) {
      if (item.image_url && item.image_url.startsWith("/")) {
        pendingCount++;
        console.log(`- Gallery "${item.slug}" needs migration (${item.image_url})`);
        if (isExecute) {
          const publicUrl = await uploadImage(item.image_url);
          if (publicUrl) {
            await supabase.from("gallery").update({ image_url: publicUrl }).eq("id", item.id);
            console.log(`  ✅ Updated to ${publicUrl}`);
            migratedCount++;
          }
        }
      }
    }
    console.log(`[Gallery] Migrated ${migratedCount}/${pendingCount} pending images.\n`);
  }

  console.log("=== MIGRATION SCRIPT FINISHED ===");
}

migrateImages().catch(console.error);
