/**
 * images.ts — Central image path registry for Dapur N'dah.
 *
 * HOW TO UPDATE:
 *   • Replace the file in public/images/ keeping the same filename → done, no code changes needed.
 *   • Change a filename → update the path here only; all components follow automatically.
 *
 * All paths are relative to /public and served from the root URL.
 */

export const images = {
  // ─── Logo ──────────────────────────────────────────────────────────────────
  logo: {
    main: "/images/logo/logo.webp",
  },

  // ─── Hero ──────────────────────────────────────────────────────────────────
  hero: {
    main: "/images/hero/wajik.jpeg",
  },

  // ─── About ─────────────────────────────────────────────────────────────────
  // Currently reusing hero-main; add about/about-main.webp to use a dedicated shot.
  about: {
    main: "/images/hero/kue2.jpeg",
  },

  // ─── Products ──────────────────────────────────────────────────────────────
  products: {
    brownies:   "/images/products/brownies.webp",
    cookies:    "/images/products/cookies.webp",
    dessertBox: "/images/products/dessert-box.webp",
  },

  // ─── Custom Cake ───────────────────────────────────────────────────────────
  customCake: {
    // Using dessert-box shot as placeholder; replace with custom-cake/custom-cake-main.webp
    main: "/images/products/dessert-box.webp",
  },

  // ─── Gallery ───────────────────────────────────────────────────────────────
  gallery: {
    image01: "/images/hero/wajik.jpeg",          // Wajik tradisional
    image02: "/images/products/dessert-box.webp",
    image03: "/images/products/cookies.webp",
    image04: "/images/hero/kue2.jpeg",           // Aneka kue (hero-main.webp sudah dihapus)
    image05: "/images/products/brownies.webp",
    image06: "/images/products/dessert-box.webp",
    image07: "/images/gallery/kue5.jpeg",        // Foto tambahan
  },

} as const;

export type Images = typeof images;
