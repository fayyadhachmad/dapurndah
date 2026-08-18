"use client";

import { useState } from "react";
import Image from "next/image";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { testimonials } from "@/data/testimonials";
import { Star, ChevronLeft, ChevronRight } from "lucide-react";

function StarRating({ rating }: { rating: number }) {
  return (
    <div
      className="flex items-center gap-0.5"
      aria-label={`Rating ${rating} dari 5 bintang`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`h-4 w-4 flex-shrink-0 ${
            star <= rating ? "fill-amber-500 text-amber-500" : "text-outline-variant"
          }`}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

export default function Testimonials() {
  const [activeIdx, setActiveIdx] = useState(0);

  const prev = () =>
    setActiveIdx((i) => (i - 1 + testimonials.length) % testimonials.length);
  const next = () => setActiveIdx((i) => (i + 1) % testimonials.length);

  return (
    <section
      id="testimoni"
      className="w-full py-12 lg:py-20 bg-surface"
      aria-labelledby="testimonials-heading"
    >
      <div className="max-w-7xl mx-auto px-6">
        <ScrollReveal>
          <div className="text-center mb-12">
            <SectionHeading
              eyebrow="Testimoni"
              title="Apa Kata Pelanggan Kami?"
              description="Kepuasan pelanggan adalah kebanggaan utama kami."
              align="center"
            />
          </div>
        </ScrollReveal>

        {/* Desktop grid */}
        <div className="hidden md:grid grid-cols-2 lg:grid-cols-4 gap-6">
          {testimonials.map((t, i) => (
            <ScrollReveal key={t.id} delay={i * 100}>
              <article className="flex flex-col bg-surface-container-lowest rounded-2xl p-6 border border-outline-variant/20 hover:-translate-y-2 hover:shadow-lg transition-all duration-300 h-full">
                <StarRating rating={t.rating} />

                <blockquote className="mt-4 mb-6 flex-grow">
                  <p className="font-body text-body-md text-on-surface-variant leading-relaxed line-clamp-3">
                    &ldquo;{t.review}&rdquo;
                  </p>
                </blockquote>

                {t.product && (
                  <div className="mb-4">
                    <span className="inline-flex items-center px-3 py-1 rounded-full bg-secondary-container/40 font-label text-label-caps text-secondary uppercase tracking-wider text-[10px]">
                      {t.product}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-3 pt-4 border-t border-outline-variant/30">
                  <div className="relative w-10 h-10 rounded-full overflow-hidden flex-shrink-0">
                    <Image
                      src={t.avatar}
                      alt={t.name}
                      fill
                      className="object-cover"
                      sizes="40px"
                    />
                  </div>
                  <div>
                    <p className="font-body font-semibold text-body-md text-on-surface">
                      {t.name}
                    </p>
                    <p className="font-label text-label-caps text-on-surface-variant text-[10px]">
                      {t.date}
                    </p>
                  </div>
                </div>
              </article>
            </ScrollReveal>
          ))}
        </div>

        {/* Mobile carousel */}
        <div className="md:hidden">
          <article className="flex flex-col bg-surface-container-lowest rounded-2xl p-6 border border-outline-variant/20 shadow-sm">
            <StarRating rating={testimonials[activeIdx].rating} />

            <blockquote className="mt-4 mb-6">
              <p className="font-body text-body-md text-on-surface-variant leading-relaxed">
                &ldquo;{testimonials[activeIdx].review}&rdquo;
              </p>
            </blockquote>

            {testimonials[activeIdx].product && (
              <div className="mb-4">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-secondary-container/40 font-label text-label-caps text-secondary uppercase tracking-wider text-[10px]">
                  {testimonials[activeIdx].product}
                </span>
              </div>
            )}

            <div className="flex items-center gap-3 pt-4 border-t border-outline-variant/30">
              <div className="relative w-10 h-10 rounded-full overflow-hidden flex-shrink-0">
                <Image
                  src={testimonials[activeIdx].avatar}
                  alt={testimonials[activeIdx].name}
                  fill
                  className="object-cover"
                  sizes="40px"
                />
              </div>
              <div>
                <p className="font-body font-semibold text-body-md text-on-surface">
                  {testimonials[activeIdx].name}
                </p>
                <p className="font-label text-label-caps text-on-surface-variant text-[10px]">
                  {testimonials[activeIdx].date}
                </p>
              </div>
            </div>
          </article>

          {/* Controls */}
          <div className="flex items-center justify-center gap-4 mt-6">
            <button
              onClick={prev}
              className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center hover:bg-primary hover:text-on-primary transition-colors"
              aria-label="Testimoni sebelumnya"
            >
              <ChevronLeft className="h-5 w-5 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <div className="flex gap-2">
              {testimonials.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setActiveIdx(i)}
                  className={`transition-all rounded-full ${
                    i === activeIdx ? "w-6 h-2 bg-primary" : "w-2 h-2 bg-outline-variant"
                  }`}
                  aria-label={`Lihat testimoni ${i + 1}`}
                />
              ))}
            </div>
            <button
              onClick={next}
              className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center hover:bg-primary hover:text-on-primary transition-colors"
              aria-label="Testimoni berikutnya"
            >
              <ChevronRight className="h-5 w-5 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
