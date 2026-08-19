import { createClient } from "@supabase/supabase-js";
import { products } from "../src/data/products";
import { galleryItems } from "../src/data/gallery";
import { businessConfig } from "../src/config/business";

// Ensure environment variables are loaded (via npx tsx --env-file=.env.local)
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
// DO NOT use NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY here!
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseSecretKey) {
  console.error(
    "Error: Missing Supabase credentials. Please ensure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are set in .env.local"
  );
  process.exit(1);
}

// Create a Supabase client with the service role / secret key
const supabase = createClient(supabaseUrl, supabaseSecretKey);

const isExecute = process.argv.includes("--execute");

async function seed() {
  console.log("=== SUPABASE SEED SCRIPT ===");
  if (!isExecute) {
    console.log("Mode: PREVIEW (Data will not be written to DB)");
    console.log("Run with --execute to commit changes.");
  } else {
    console.log("Mode: EXECUTE (Writing to DB...)");
  }
  console.log("===========================\n");

  // 1. PRODUCTS
  console.log(`[Products] Preparing to upsert ${products.length} items...`);
  const productsData = products.map((p, index) => ({
    name: p.name,
    slug: p.slug, // Stable identifier
    description: p.description,
    price: p.price,
    category: p.category,
    image_url: p.image, // Still local path, will be updated in Phase B
    badge: p.badge || null,
    is_active: true,
    sort_order: index,
  }));

  if (!isExecute) {
    console.log("Preview Products:", productsData.map((p) => p.slug));
  } else {
    const { error } = await supabase
      .from("products")
      .upsert(productsData, { onConflict: "slug" });
    if (error) console.error("❌ Error seeding products:", error.message);
    else console.log("✅ Products seeded successfully.");
  }

  // 2. GALLERY
  console.log(`\n[Gallery] Preparing to upsert ${galleryItems.length} items...`);
  const galleryData = galleryItems.map((g, index) => ({
    slug: g.slug, // Stable identifier
    title: g.category,
    image_url: g.src, // Still local path, will be updated in Phase B
    alt_text: g.alt,
    sort_order: index,
    is_active: true,
  }));

  if (!isExecute) {
    console.log("Preview Gallery:", galleryData.map((g) => g.slug));
  } else {
    const { error } = await supabase
      .from("gallery")
      .upsert(galleryData, { onConflict: "slug" });
    if (error) console.error("❌ Error seeding gallery:", error.message);
    else console.log("✅ Gallery seeded successfully.");
  }

  // 3. SITE SETTINGS
  const settingsData = [
    { key: "brand_name", value: businessConfig.name },
    { key: "tagline", value: businessConfig.tagline },
    { key: "description", value: businessConfig.description },
    { key: "whatsapp", value: businessConfig.whatsapp },
    { key: "whatsapp_display", value: businessConfig.whatsappDisplay },
    { key: "instagram", value: businessConfig.instagram },
    { key: "instagram_handle", value: businessConfig.instagramHandle },
    { key: "tiktok", value: businessConfig.tiktok },
    { key: "tiktok_handle", value: businessConfig.tiktokHandle },
    { key: "address", value: businessConfig.address },
    { key: "opening_hours", value: businessConfig.openingHours },
    { key: "google_maps_url", value: businessConfig.googleMapsUrl },
    { key: "google_maps_location", value: businessConfig.googleMapsLocation },
    { key: "email", value: businessConfig.email },
    { key: "year", value: businessConfig.year },
  ];

  console.log(`\n[Settings] Preparing to upsert ${settingsData.length} keys...`);

  if (!isExecute) {
    console.log(
      "Preview Settings:",
      settingsData.map((s) => s.key)
    );
  } else {
    const { error } = await supabase
      .from("site_settings")
      .upsert(settingsData, { onConflict: "key" });
    if (error) console.error("❌ Error seeding site_settings:", error.message);
    else console.log("✅ Site settings seeded successfully.");
  }

  console.log("\n=== SEED SCRIPT FINISHED ===");
}

seed().catch(console.error);
