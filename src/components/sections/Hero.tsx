import Image from "next/image";
import { Sparkles, ArrowRight } from "lucide-react";
import { images } from "@/config/images";

// Social proof avatar initials — derived from real customer names
const socialProofAvatars = [
  { initial: "S", bg: "bg-secondary-container",  text: "text-on-secondary-container" },
  { initial: "B", bg: "bg-primary-fixed",         text: "text-on-primary-fixed-variant" },
  { initial: "D", bg: "bg-tertiary-fixed",        text: "text-on-tertiary-fixed-variant" },
];

export default function Hero() {
  return (
    <section
      id="beranda"
      className="relative w-full overflow-hidden bg-surface-container-low min-h-[90vh] flex items-center pt-24 pb-16 lg:pt-32 lg:pb-24"
      aria-label="Hero section"
    >
      {/* Background gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-surface via-surface-container-low to-surface-container-high opacity-50 z-0" />

      {/* Decorative blur blobs */}
      <div className="absolute -top-[20%] -right-[10%] w-[60vw] h-[60vw] rounded-full bg-secondary-fixed/20 blur-[120px] mix-blend-multiply z-0 animate-float pointer-events-none" />
      <div
        className="absolute -bottom-[20%] -left-[10%] w-[50vw] h-[50vw] rounded-full bg-primary-fixed/20 blur-[100px] mix-blend-multiply z-0 animate-float pointer-events-none"
        style={{ animationDelay: "-4s" }}
      />

      <div className="max-w-7xl mx-auto px-6 w-full relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Text Content */}
          <div className="col-span-1 lg:col-span-5 flex flex-col gap-6 order-2 lg:order-1 mt-12 lg:mt-0">
            {/* Eyebrow badge */}
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface shadow-sm border border-outline-variant/30 w-fit animate-fade-up">
              <Sparkles
                className="h-4 w-4 text-secondary flex-shrink-0"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span className="font-label text-label-caps text-primary uppercase tracking-widest">
                Artisan Bakery
              </span>
            </div>

            {/* Headline */}
            <h1 className="font-headline text-display-lg-mobile lg:text-display-lg text-on-surface leading-tight tracking-tight animate-fade-up delay-100">
              Kelezatan Homemade,{" "}
              <br />
              <span className="text-primary italic">Dibuat dengan Cinta</span>
            </h1>

            {/* Description */}
            <p className="font-body text-body-md text-on-surface-variant max-w-md animate-fade-up delay-200">
              Nikmati aneka sajian premium yang dibuat fresh setiap hari dari
              dapur kami. Dibuat dengan bahan berkualitas dan resep rahasia
              untuk menemani momen spesial Anda.
            </p>

            {/* CTAs */}
            <div className="flex flex-wrap items-center gap-4 mt-4 animate-fade-up delay-300">
              <a
                href="#katalog"
                className="inline-flex items-center justify-center gap-2 bg-primary text-on-primary px-8 py-4 rounded-2xl font-body font-semibold text-title-sm shadow-md shadow-primary/20 hover:bg-primary/90 hover:shadow-lg hover:shadow-primary/40 transition-all duration-300 transform hover:-translate-y-1"
              >
                Pesan Sekarang
              </a>
              <a
                href="#katalog"
                className="inline-flex items-center justify-center gap-2 bg-transparent text-primary border-2 border-primary/20 px-8 py-4 rounded-2xl font-body font-semibold text-title-sm hover:border-primary/40 hover:bg-primary/5 transition-all duration-300 transform hover:-translate-y-1 group"
              >
                Lihat Koleksi Kue
                <ArrowRight
                  className="h-5 w-5 flex-shrink-0 group-hover:translate-x-1 transition-transform"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </a>
            </div>

            {/* Social proof */}
            <div className="flex items-center gap-6 mt-8 pt-8 border-t border-outline-variant/30 animate-fade-up delay-400">
              {/* Initial avatars */}
              <div className="flex -space-x-3">
                {socialProofAvatars.map(({ initial, bg, text }) => (
                  <div
                    key={initial}
                    className={`w-10 h-10 rounded-full border-2 border-surface shadow-sm flex items-center justify-center shrink-0 font-body font-semibold text-sm select-none ${bg} ${text}`}
                    aria-hidden="true"
                  >
                    {initial}
                  </div>
                ))}
                {/* Rating bubble */}
                <div className="w-10 h-10 rounded-full border-2 border-surface bg-secondary text-on-secondary flex items-center justify-center font-label shadow-sm text-xs select-none">
                  4.9+
                </div>
              </div>

              {/* Rating text */}
              <div className="flex flex-col">
                <div className="flex items-center gap-0.5" aria-label="Rating 5 bintang">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <svg
                      key={star}
                      className="h-4 w-4 fill-amber-500 text-amber-500 flex-shrink-0"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                    </svg>
                  ))}
                </div>
                <span className="font-body text-body-md text-on-surface-variant text-sm mt-1">
                  Lebih dari 500+ pelanggan puas
                </span>
              </div>
            </div>
          </div>

          {/* Hero Image */}
          <div className="col-span-1 lg:col-span-7 order-1 lg:order-2 relative animate-fade-up delay-200">
            <div className="relative w-full aspect-square md:aspect-[4/3] lg:aspect-square rounded-[2rem] overflow-hidden shadow-2xl shadow-[#4D3A34]/10 transform hover:scale-[1.02] transition-transform duration-700">
              <Image
                src={images.hero.main}
                alt="Aneka kue homemade lezat dari Dapur N'dah"
                fill
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 58vw"
                priority
              />

              {/* Floating badge overlay */}
              <div className="absolute bottom-6 left-6 bg-surface/90 backdrop-blur-md px-6 py-4 rounded-2xl shadow-lg border border-white/20 flex flex-col gap-1 hover:-translate-y-2 transition-transform duration-300">
                <span className="font-body font-semibold text-title-sm text-primary">
                  100% Freshly Baked
                </span>
                <span className="font-body text-body-md text-on-surface-variant text-sm">
                  Dibuat sesuai pesanan
                </span>
              </div>
            </div>

            {/* Decorative element */}
            <div className="absolute -top-6 -right-6 w-32 h-32 bg-secondary-container/50 rounded-full blur-2xl -z-10 animate-float" />
          </div>
        </div>
      </div>
    </section>
  );
}
