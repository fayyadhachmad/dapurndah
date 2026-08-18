import * as dotenv from "dotenv";
import * as path from "path";
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
import { Client } from "pg";

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  const countResult = await client.query("SELECT COUNT(*) FROM public.site_settings");
  const count = parseInt(countResult.rows[0].count, 10);
  console.log("COUNT:", count, count === 15 ? "PASS" : "FAIL (expected 15)");
  console.log("");

  const rows = await client.query<{ key: string; value: string }>(
    "SELECT key, value FROM public.site_settings ORDER BY key"
  );

  const expected = [
    "address","brand_name","description","email","google_maps_location",
    "google_maps_url","instagram","instagram_handle","opening_hours",
    "tagline","tiktok","tiktok_handle","whatsapp","whatsapp_display","year"
  ];

  for (const row of rows.rows) {
    const ok = expected.includes(row.key) ? "OK" : "UNEXPECTED";
    console.log(ok.padEnd(10), row.key.padEnd(25), "->", row.value.substring(0, 60));
  }

  console.log("");
  const foundKeys = rows.rows.map(r => r.key).sort();
  const missing = expected.filter(k => !foundKeys.includes(k));
  if (missing.length === 0) {
    console.log("ALL KEYS PRESENT: PASS");
  } else {
    console.log("MISSING KEYS:", missing.join(", "));
  }

  await client.end();
}

main().catch(e => { console.error(e); process.exit(1); });