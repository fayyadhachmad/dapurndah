"use client";

import { useState } from "react";
import Image from "next/image";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { type GalleryItem } from "@/data/gallery";
import { ZoomIn, X } from "lucide-react";

export default function Gallery({ galleryItems }: { galleryItems: GalleryItem[] }) {
  const [lightbox, setLightbox] = useState<GalleryItem | null>(null);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") setLightbox(null);
  };

  return (
    <section
      id="galeri"
      className="w-full py-12 lg:py-20 bg-surface-container-low"
      aria-labelledby="gallery-heading"
    >
      <div className="max-w-7xl mx-auto px-6">
        <ScrollReveal>
          <div className="text-center mb-12">
            <SectionHeading
              eyebrow="Galeri Kami"
              title="Karya yang Berbicara Sendiri"
              description="Setiap produk adalah karya seni kuliner yang dibuat dengan cinta dan keahlian."
              align="center"
            />
          </div>
        </ScrollReveal>

        {/*
          Adaptive masonry layout using CSS columns.
          — Each image preserves its natural aspect ratio (width:100%, height:auto).
          — No fixed row heights, no forced crops.
          — Portrait stays portrait, landscape stays landscape, square stays square.
        */}
        <div
          className="
            columns-2
            sm:columns-2
            md:columns-3
            lg:columns-4
            gap-4
            space-y-0
          "
          style={{ columnGap: "1rem" }}
        >
          {galleryItems.map((item, i) => (
            <ScrollReveal
              key={item.id}
              delay={i * 60}
              className="mb-4 break-inside-avoid"
            >
              {/*
                Card wrapper: relative so overlay/zoom icon are positioned correctly.
                overflow-hidden + rounded for premium look.
                The inner image block has width:100%, height:auto so aspect ratio is natural.
              */}
              <div
                onClick={() => setLightbox(item)}
                className="
                  relative
                  w-full
                  rounded-2xl
                  overflow-hidden
                  cursor-pointer
                  group
                  bg-surface-container
                "
                role="button"
                tabIndex={0}
                aria-label={`Lihat gambar: ${item.alt}`}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setLightbox(item);
                }}
              >
                {/*
                  Blurred backdrop layer — fills the card background with a
                  stretched version of the same image so no white/grey gaps
                  appear around non-square photos.
                  Purely decorative, hidden from screen readers.
                */}
                <div
                  className="absolute inset-0 scale-110"
                  aria-hidden="true"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.src}
                    alt=""
                    className="w-full h-full object-cover blur-lg opacity-60 saturate-150"
                    loading="lazy"
                  />
                </div>

                {/* Main image — full natural height, no crop */}
                <div className="relative w-full">
                  <Image
                    src={item.src}
                    alt={item.alt}
                    width={800}
                    height={800}
                    className="
                      relative
                      w-full
                      h-auto
                      object-contain
                      group-hover:scale-105
                      transition-transform
                      duration-700
                    "
                    sizes="(max-width: 640px) 50vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
                    style={{ display: "block" }}
                  />
                </div>

                {/* Hover overlay with category label */}
                <div className="absolute inset-0 bg-gradient-to-t from-on-surface/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-4">
                  <span className="font-label text-label-caps text-surface uppercase tracking-wider text-xs">
                    {item.category}
                  </span>
                </div>

                {/* Zoom icon */}
                <div className="absolute top-3 right-3 w-8 h-8 bg-surface/80 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                  <ZoomIn
                    className="h-4 w-4 text-on-surface flex-shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </div>

      {/* Lightbox — unchanged logic */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-on-surface/80 backdrop-blur-md p-4"
          onClick={() => setLightbox(null)}
          onKeyDown={handleKeyDown}
          role="dialog"
          aria-modal="true"
          aria-label="Tampilan gambar diperbesar"
          tabIndex={-1}
        >
          <div
            className="relative max-w-4xl w-full max-h-[90vh] rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative w-full aspect-video">
              <Image
                src={lightbox.src}
                alt={lightbox.alt}
                fill
                className="object-contain"
                sizes="90vw"
                priority
              />
            </div>
            <div className="absolute bottom-0 left-0 right-0 bg-on-surface/60 backdrop-blur-sm p-4">
              <p className="font-body text-body-md text-surface">{lightbox.alt}</p>
              <span className="font-label text-label-caps text-surface/70 uppercase tracking-wider text-xs">
                {lightbox.category}
              </span>
            </div>
            <button
              onClick={() => setLightbox(null)}
              className="absolute top-4 right-4 w-10 h-10 bg-surface/80 backdrop-blur-sm rounded-full flex items-center justify-center hover:bg-surface transition-colors"
              aria-label="Tutup tampilan gambar"
            >
              <X
                className="h-5 w-5 text-on-surface flex-shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
