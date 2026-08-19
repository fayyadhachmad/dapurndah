import HomeClient from "./HomeClient";
import { getProducts, getProductCategories } from "@/lib/products";
import { getGallery } from "@/lib/gallery";
import { getSiteSettings } from "@/lib/settings";
import { getTestimonials } from "@/lib/testimonials";

// Revalidate every 60 s so fresh product data is served without a cold deploy.
// Remove or set to 0 to always render dynamically.
export const revalidate = 60;

export default async function Home() {
  const [products, galleryItems, settings, testimonials] = await Promise.all([
    getProducts(),
    getGallery(),
    getSiteSettings(),
    getTestimonials(),
  ]);

  const productCategories = getProductCategories();

  return (
    <HomeClient
      products={products}
      productCategories={productCategories}
      galleryItems={galleryItems}
      testimonials={testimonials}
      settings={settings}
    />
  );
}
