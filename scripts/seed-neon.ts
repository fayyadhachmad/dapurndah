/**
 * scripts/seed-neon.ts
 *
 * Migrates local Dapur N'dah data to Neon PostgreSQL.
 *
 * Usage:
 *   Preview (no DB writes):
 *     npx tsx scripts/seed-neon.ts
 *
 *   Execute (writes to DB):
 *     npx tsx scripts/seed-neon.ts --execute
 */

import * as dotenv from "dotenv";
import { Client } from "pg";
import * as path from "path";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("Missing DATABASE_URL in .env.local");
  process.exit(1);
}

const isExecute = process.argv.includes("--execute");

const images = {
  products: {
    brownies:   "/images/products/brownies.webp",
    cookies:    "/images/products/cookies.webp",
    dessertBox: "/images/products/dessert-box.webp",
  },
  gallery: {
    image01: "/images/hero/wajik.jpeg",
    image02: "/images/products/dessert-box.webp",
    image03: "/images/products/cookies.webp",
    image04: "/images/hero/kue2.jpeg",
    image05: "/images/products/brownies.webp",
    image06: "/images/products/dessert-box.webp",
  },
};

const productsData = [
  { slug: "classic-fudgy-brownies", name: "Classic Fudgy Brownies", description: "Cokelat pekat yang meleleh di mulut dengan topping sea salt yang menyeimbangkan rasa manisnya.", price: 45000, category: "kue-basah", image_url: images.products.brownies, badge: "BEST SELLER", is_active: true, sort_order: 0 },
  { slug: "chunky-choco-cookies", name: "Chunky Choco Cookies", description: "Tekstur renyah di luar, lembut di dalam dengan potongan cokelat Belgia premium yang melimpah.", price: 35000, category: "kue-kering", image_url: images.products.cookies, badge: "NEW", is_active: true, sort_order: 1 },
  { slug: "berry-delight-box", name: "Berry Delight Box", description: "Perpaduan sponge cake lembut, krim segar, dan buah beri pilihan dalam satu kemasan cantik. Cocok untuk hadiah.", price: 50000, category: "dessert-box", image_url: images.products.dessertBox, badge: null, is_active: true, sort_order: 2 },
  { slug: "custom-birthday-cake", name: "Custom Birthday Cake", description: "Kue ulang tahun custom sesuai tema dan keinginan Anda. Tersedia berbagai ukuran dan rasa.", price: 250000, category: "kue-ulang-tahun", image_url: images.products.brownies, badge: "LIMITED", is_active: true, sort_order: 3 },
  { slug: "nastar-premium", name: "Nastar Premium", description: "Kue nastar dengan selai nanas pilihan, tekstur lembut dan gurih yang meleleh di mulut.", price: 85000, category: "kue-kering", image_url: images.products.cookies, badge: "BEST SELLER", is_active: true, sort_order: 4 },
  { slug: "lapis-legit", name: "Lapis Legit", description: "Kue lapis legit dengan lapisan sempurna, aroma rempah yang khas dan rasa yang autentik.", price: 180000, category: "kue-basah", image_url: images.products.dessertBox, badge: null, is_active: true, sort_order: 5 },
];

const galleryData = [
  { slug: "gallery-01", title: "Kue Basah Tradisional", image_url: images.gallery.image01, alt_text: "Wajik tradisional dengan cita rasa manis legit dan tekstur ketan yang lembut dari Dapur N'dah.", sort_order: 0, is_active: true },
  { slug: "gallery-02", title: "Dessert Box", image_url: images.gallery.image02, alt_text: "Berry Delight Box yang cantik untuk hadiah dari Dapur N'dah", sort_order: 1, is_active: true },
  { slug: "gallery-03", title: "Kue Kering", image_url: images.gallery.image03, alt_text: "Chunky Choco Cookies premium Dapur N'dah", sort_order: 2, is_active: true },
  { slug: "gallery-04", title: "Aneka Kue", image_url: images.gallery.image04, alt_text: "Aneka kue homemade lezat Dapur N'dah", sort_order: 3, is_active: true },
  { slug: "gallery-05", title: "Kue Ulang Tahun", image_url: images.gallery.image05, alt_text: "Custom birthday cake spesial Dapur N'dah", sort_order: 4, is_active: true },
  { slug: "gallery-06", title: "Dessert Box", image_url: images.gallery.image06, alt_text: "Dessert box premium untuk hampers dari Dapur N'dah", sort_order: 5, is_active: true },
];

const settingsData = [
  { key: "brand_name",           value: "Dapur N'dah" },
  { key: "tagline",              value: "Artisan Homemade Bakery" },
  { key: "description",          value: "Menghadirkan kehangatan dan keaslian cita rasa rumahan dalam setiap sajian premium yang kami buat dengan penuh kasih sayang." },
  { key: "whatsapp",             value: "6289609960259" },
  { key: "whatsapp_display",     value: "+62 896-0996-0259" },
  { key: "instagram",            value: "https://www.instagram.com/dapur.ndah/" },
  { key: "instagram_handle",     value: "@dapur.ndah" },
  { key: "tiktok",               value: "https://www.tiktok.com/@dapurndah" },
  { key: "tiktok_handle",        value: "@dapurndah" },
  { key: "address",              value: "Jl. Gg. Batu Alam 3, Rw. Panjang, Kec. Bojonggede, Depok, Jawa Barat 16443" },
  { key: "opening_hours",        value: "Senin - Sabtu: 08.00 - 18.00" },
  { key: "google_maps_url",      value: "https://maps.google.com/maps?q=-6.446464290614806,106.81328693825667&z=17&output=embed" },
  { key: "google_maps_location", value: "Jl. Gg. Batu Alam 3, Bojonggede, Depok" },
  { key: "email",                value: "dapurndah@gmail.com" },
  { key: "year",                 value: "2024" },
];

function printPreview() {
  console.log("\n==========================================");
  console.log("  DAPUR N'DAH -> NEON SEED PREVIEW");
  console.log("==========================================\n");

  console.log("PRODUCTS (" + productsData.length + " rows)");
  console.log("------------------------------------------");
  productsData.forEach((p, i) => {
    console.log("  " + (i + 1) + ". " + p.slug);
    console.log("     name      : " + p.name);
    console.log("     category  : " + p.category);
    console.log("     price     : " + p.price);
    console.log("     badge     : " + (p.badge ?? "(none)"));
    console.log("     image_url : " + p.image_url);
  });

  console.log("\nGALLERY (" + galleryData.length + " rows)");
  console.log("------------------------------------------");
  galleryData.forEach((g, i) => {
    console.log("  " + (i + 1) + ". " + g.slug);
    console.log("     title     : " + g.title);
    console.log("     image_url : " + g.image_url);
  });

  console.log("\nSITE SETTINGS (" + settingsData.length + " rows)");
  console.log("------------------------------------------");
  settingsData.forEach(s => {
    const display = s.key === "google_maps_url" ? s.value.substring(0, 60) + "..." : s.value;
    console.log("  " + s.key.padEnd(24) + " = " + display);
  });

  console.log("\n==========================================");
  console.log("  MODE: PREVIEW - No data written to DB");
  console.log("  Run with --execute to commit changes.");
  console.log("==========================================\n");
}

async function execute() {
  const client = new Client({ connectionString: DATABASE_URL });

  try {
    await client.connect();
    console.log("\n==========================================");
    console.log("  DAPUR N'DAH -> NEON SEED EXECUTE");
    console.log("==========================================\n");

    // 1. Products
    console.log("[Products] Upserting " + productsData.length + " rows...");
    let productSuccess = 0;
    for (const p of productsData) {
      await client.query(
        `INSERT INTO public.products
           (slug, name, description, price, category, image_url, badge, is_active, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (slug) DO UPDATE SET
           name        = EXCLUDED.name,
           description = EXCLUDED.description,
           price       = EXCLUDED.price,
           category    = EXCLUDED.category,
           image_url   = EXCLUDED.image_url,
           badge       = EXCLUDED.badge,
           is_active   = EXCLUDED.is_active,
           sort_order  = EXCLUDED.sort_order`,
        [p.slug, p.name, p.description, p.price, p.category, p.image_url, p.badge, p.is_active, p.sort_order]
      );
      productSuccess++;
    }
    console.log("  Products: " + productSuccess + "/" + productsData.length + " upserted");

    // 2. Gallery
    console.log("\n[Gallery] Upserting " + galleryData.length + " rows...");
    let gallerySuccess = 0;
    for (const g of galleryData) {
      await client.query(
        `INSERT INTO public.gallery
           (slug, title, image_url, alt_text, sort_order, is_active)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (slug) DO UPDATE SET
           title      = EXCLUDED.title,
           image_url  = EXCLUDED.image_url,
           alt_text   = EXCLUDED.alt_text,
           sort_order = EXCLUDED.sort_order,
           is_active  = EXCLUDED.is_active`,
        [g.slug, g.title, g.image_url, g.alt_text, g.sort_order, g.is_active]
      );
      gallerySuccess++;
    }
    console.log("  Gallery: " + gallerySuccess + "/" + galleryData.length + " upserted");

    // 3. Site Settings
    console.log("\n[Site Settings] Upserting " + settingsData.length + " rows...");
    let settingsSuccess = 0;
    for (const s of settingsData) {
      await client.query(
        `INSERT INTO public.site_settings (key, value)
         VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [s.key, s.value]
      );
      settingsSuccess++;
    }
    console.log("  Settings: " + settingsSuccess + "/" + settingsData.length + " upserted");

    // 4. Verify
    console.log("\n[Verify] Querying row counts...");
    const pCount = await client.query("SELECT COUNT(*) FROM public.products");
    const gCount = await client.query("SELECT COUNT(*) FROM public.gallery");
    const sCount = await client.query("SELECT COUNT(*) FROM public.site_settings");

    const dbProducts = parseInt(pCount.rows[0].count, 10);
    const dbGallery  = parseInt(gCount.rows[0].count, 10);
    const dbSettings = parseInt(sCount.rows[0].count, 10);

    console.log("\n==========================================");
    console.log("  FINAL REPORT");
    console.log("==========================================");
    console.log("  Local products   : " + productsData.length);
    console.log("  DB products      : " + dbProducts + "  " + (dbProducts >= productsData.length ? "PASS" : "WARN"));
    console.log("  Local gallery    : " + galleryData.length);
    console.log("  DB gallery       : " + dbGallery + "  " + (dbGallery >= galleryData.length ? "PASS" : "WARN"));
    console.log("  Local settings   : " + settingsData.length);
    console.log("  DB settings      : " + dbSettings + "  " + (dbSettings >= settingsData.length ? "PASS" : "WARN"));
    console.log("");
    console.log("  Seed             : " + (productSuccess + gallerySuccess + settingsSuccess > 0 ? "PASS" : "FAIL"));
    console.log("  Duplicate safe   : PASS (ON CONFLICT DO UPDATE)");
    console.log("==========================================\n");

  } catch (err) {
    console.error("\nSeed failed:", err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

if (isExecute) {
  execute().catch(err => {
    console.error(err);
    process.exit(1);
  });
} else {
  printPreview();
}
