"use client";

import { useState } from "react";
import Image from "next/image";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { type Product, type ProductCategory } from "@/data/products";
import { buildWhatsappUrlFromNumber } from "@/lib/whatsapp";
import { ShoppingBag, ArrowRight } from "lucide-react";

interface ProductCardProps {
  product: Product;
  onOrderClick: (productName: string) => void;
}

function ProductCard({ product, onOrderClick }: ProductCardProps) {
  const badgeColors = {
    "BEST SELLER": "bg-secondary/90 text-on-secondary",
    NEW: "bg-surface/90 text-primary border border-primary/20",
    LIMITED: "bg-primary/90 text-on-primary",
  };

  return (
    <article className="flex flex-col bg-surface-container-lowest rounded-3xl overflow-hidden shadow-sm hover:-translate-y-3 hover:shadow-2xl hover:shadow-[#4D3A34]/20 transition-all duration-500 group border border-outline-variant/20 relative h-full">
      {/* Image */}
      <div className="relative w-full aspect-square overflow-hidden bg-surface-variant">
        <Image
          src={product.image}
          alt={product.name}
          fill
          className="object-cover group-hover:scale-110 transition-transform duration-700"
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
        />
        {product.badge && (
          <div
            className={`absolute top-4 left-4 backdrop-blur-sm px-3 py-1 rounded-full font-label text-[10px] tracking-wider ${
              badgeColors[product.badge] || "bg-surface/90 text-primary"
            }`}
          >
            {product.badge}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-6 flex flex-col flex-grow bg-tertiary-fixed/10 relative">
        <div className="flex justify-between items-start mb-2">
          <h3 className="font-body font-semibold text-title-sm text-on-surface line-clamp-1 flex-1">
            {product.name}
          </h3>
          <span className="font-body font-bold text-title-sm text-primary whitespace-nowrap ml-4">
            {product.priceDisplay}
          </span>
        </div>
        <span className="font-label text-label-caps text-secondary uppercase tracking-wider mb-2 text-[10px]">
          {product.categoryLabel}
        </span>
        <p className="font-body text-body-md text-on-surface-variant text-sm mb-14 flex-grow line-clamp-2">
          {product.description}
        </p>

        {/* CTA — appears on hover */}
        <div className="absolute bottom-6 left-6 right-6 opacity-0 translate-y-4 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300">
          <button
            onClick={() => onOrderClick(product.name)}
            className="w-full inline-flex items-center justify-center gap-2 bg-surface text-primary border border-primary/20 px-6 py-3 rounded-xl font-body font-semibold text-body-md hover:bg-primary hover:text-on-primary transition-colors duration-300 shadow-sm hover:shadow-md cursor-pointer"
          >
            <ShoppingBag
              className="h-4 w-4 flex-shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            Pesan Sekarang
          </button>
        </div>
      </div>
    </article>
  );
}

interface FeaturedProductsProps {
  products: Product[];
  productCategories: ProductCategory[];
  whatsapp: string;
  onSelectProduct?: (productName: string) => void;
}

export default function FeaturedProducts({
  products,
  productCategories,
  whatsapp,
  onSelectProduct,
}: FeaturedProductsProps) {
  const [activeCategory, setActiveCategory] = useState<string>("all");

  const filteredProducts =
    activeCategory === "all"
      ? products
      : products.filter((p) => p.category === activeCategory);

  const handleOrderClick = (productName: string) => {
    if (onSelectProduct) {
      onSelectProduct(productName);
      const formEl = document.getElementById("pesan");
      if (formEl) formEl.scrollIntoView({ behavior: "smooth" });
    } else {
      const url = buildWhatsappUrlFromNumber(whatsapp, `Halo Dapur N'dah, saya mau pesan ${productName} 🍰`);
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <section
      id="katalog"
      className="w-full py-12 lg:py-20 bg-surface"
      aria-labelledby="products-heading"
    >
      <div className="max-w-7xl mx-auto px-6">
        <ScrollReveal>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <SectionHeading
              eyebrow="Menu Spesial Kami"
              title="Pilihan Kue Favorit"
              description="Setiap gigitan adalah perpaduan bahan premium dan resep rumahan yang autentik."
              align="left"
            />
            <a
              href="#pesan"
              className="hidden md:inline-flex items-center gap-2 text-primary font-body font-semibold text-title-sm hover:text-secondary transition-colors group"
              aria-label="Lihat cara pemesanan"
            >
              Cara Pesan
              <ArrowRight
                className="h-5 w-5 flex-shrink-0 group-hover:translate-x-2 transition-transform"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </a>
          </div>
        </ScrollReveal>

        {/* Category Filter */}
        <ScrollReveal delay={100}>
          <div
            className="flex flex-wrap gap-3 mb-8"
            role="group"
            aria-label="Filter kategori produk"
          >
            <button
              onClick={() => setActiveCategory("all")}
              className={`px-5 py-2 rounded-full font-label text-label-caps uppercase tracking-wider transition-all ${
                activeCategory === "all"
                  ? "bg-primary text-on-primary shadow-md"
                  : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
              }`}
              aria-pressed={activeCategory === "all"}
            >
              Semua
            </button>
            {productCategories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-5 py-2 rounded-full font-label text-label-caps uppercase tracking-wider transition-all ${
                  activeCategory === cat.id
                    ? "bg-primary text-on-primary shadow-md"
                    : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
                }`}
                aria-pressed={activeCategory === cat.id}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </ScrollReveal>

        {/* Product Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProducts.map((product, i) => (
            <ScrollReveal key={product.id} delay={i * 100}>
              <ProductCard product={product} onOrderClick={handleOrderClick} />
            </ScrollReveal>
          ))}
        </div>

        {/* Mobile see all */}
        <div className="mt-10 text-center md:hidden">
          <a
            href="#pesan"
            className="inline-flex items-center gap-2 text-primary font-body font-semibold text-title-sm hover:text-secondary transition-colors group"
          >
            Cara Pesan
            <ArrowRight
              className="h-5 w-5 flex-shrink-0 group-hover:translate-x-1 transition-transform"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </a>
        </div>
      </div>
    </section>
  );
}
