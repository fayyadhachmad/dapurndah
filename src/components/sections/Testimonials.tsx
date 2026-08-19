"use client";
import { useState } from "react";
import { type Testimonial } from "@/data/testimonials";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Star, ChevronLeft, ChevronRight } from "lucide-react";

// ─── InitialAvatar ────────────────────────────────────────────────────────────

const avatarPalettes = [
  { bg: "bg-secondary-container",    text: "text-on-secondary-container" },
  { bg: "bg-primary-fixed",          text: "text-on-primary-fixed-variant" },
  { bg: "bg-tertiary-fixed",         text: "text-on-tertiary-fixed-variant" },
  { bg: "bg-secondary-fixed-dim",    text: "text-on-secondary-fixed" },
] as const;

function InitialAvatar({ name, index }: { name: string; index: number }) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  const { bg, text } = avatarPalettes[index % avatarPalettes.length];
  return (
    <div
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${bg} ${text} font-body font-semibold text-base select-none`}
      aria-hidden="true"
    >
      {initial}
    </div>
  );
}

// ─── StarRating ───────────────────────────────────────────────────────────────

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

// ─── Testimonials ─────────────────────────────────────────────────────────────

interface TestimonialsProps {
  testimonials: Testimonial[];
}

export default function Testimonials({ testimonials }: TestimonialsProps) {
  const [activeIdx, setActiveIdx] = useState(0);

  const prev = () =>
    setActiveIdx((i) => (i - 1 + testimonials.length) % testimonials.length);
  const next = () =>
    setActiveIdx((i) => (i + 1) % testimonials.length);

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

                <blockquote className="mt-4 flex-grow">
                  <p className="font-body text-body-md text-on-surface-variant leading-relaxed line-clamp-4">
                    &ldquo;{t.review}&rdquo;
                  </p>
                </blockquote>

                <div className="flex items-center gap-3 pt-5 mt-5 border-t border-outline-variant/30">
                  <InitialAvatar name={t.name} index={i} />
                  <p className="font-body font-semibold text-body-md text-on-surface">
                    {t.name}
                  </p>
                </div>
              </article>
            </ScrollReveal>
          ))}
        </div>

        {/* Mobile carousel */}
        <div className="md:hidden">
          <article className="flex flex-col bg-surface-container-lowest rounded-2xl p-6 border border-outline-variant/20 shadow-sm">
            <StarRating rating={testimonials[activeIdx].rating} />

            <blockquote className="mt-4">
              <p className="font-body text-body-md text-on-surface-variant leading-relaxed">
                &ldquo;{testimonials[activeIdx].review}&rdquo;
              </p>
            </blockquote>

            <div className="flex items-center gap-3 pt-5 mt-5 border-t border-outline-variant/30">
              <InitialAvatar name={testimonials[activeIdx].name} index={activeIdx} />
              <p className="font-body font-semibold text-body-md text-on-surface">
                {testimonials[activeIdx].name}
              </p>
            </div>
          </article>

          {/* Carousel controls */}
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
