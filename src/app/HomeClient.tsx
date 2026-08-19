"use client";

import { useState } from "react";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import Hero from "@/components/sections/Hero";
import About from "@/components/sections/About";
import FeaturedProducts from "@/components/sections/FeaturedProducts";
import CustomCake from "@/components/sections/CustomCake";
import WhyChooseUs from "@/components/sections/WhyChooseUs";
import Gallery from "@/components/sections/Gallery";
import Testimonials from "@/components/sections/Testimonials";
import OrderForm from "@/components/sections/OrderForm";
import Location from "@/components/sections/Location";
import FinalCTA from "@/components/sections/FinalCTA";
import { type Product, type ProductCategory } from "@/data/products";
import { type GalleryItem } from "@/data/gallery";
import { type BusinessConfig } from "@/lib/settings";
import { type Testimonial } from "@/data/testimonials";

interface HomeClientProps {
  products: Product[];
  productCategories: ProductCategory[];
  galleryItems: GalleryItem[];
  testimonials: Testimonial[];
  settings: BusinessConfig;
}

export default function HomeClient({
  products,
  productCategories,
  galleryItems,
  testimonials,
  settings,
}: HomeClientProps) {
  const [selectedProduct, setSelectedProduct] = useState<string>("");

  const handleProductSelect = (productName: string) => {
    setSelectedProduct(productName);
  };

  return (
    <>
      <Navbar config={settings} />
      <main id="main-content">
        <Hero image={settings.homeHeroImage} />
        <About whatsapp={settings.whatsapp} image={settings.aboutMainImage} />
        <FeaturedProducts
          products={products}
          productCategories={productCategories}
          whatsapp={settings.whatsapp}
          onSelectProduct={handleProductSelect}
        />
        <CustomCake whatsapp={settings.whatsapp} image={settings.aboutCustomOrderImage} />
        <WhyChooseUs />
        <Gallery galleryItems={galleryItems} />
        <Testimonials testimonials={testimonials} />
        <OrderForm
          products={products}
          whatsapp={settings.whatsapp}
          whatsappDisplay={settings.whatsappDisplay}
          selectedProduct={selectedProduct}
        />
        <Location config={settings} />
        <FinalCTA whatsapp={settings.whatsapp} />
      </main>
      <Footer config={settings} />
    </>
  );
}
