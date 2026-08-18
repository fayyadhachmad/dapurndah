import Image from "next/image";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { images } from "@/config/images";
import { ChefHat, ShieldCheck, Heart, MessageCircle } from "lucide-react";
import { buildWhatsappUrlFromNumber } from "@/lib/whatsapp";

const features = [
  {
    icon: ChefHat,
    title: "Dapur Rumahan",
    description: "Setiap produk dibuat di dapur kami dengan lingkungan yang bersih dan higienis.",
  },
  {
    icon: ShieldCheck,
    title: "Bahan Pilihan",
    description: "Kami seleksi bahan-bahan premium untuk hasil yang terbaik.",
  },
  {
    icon: Heart,
    title: "Penuh Kasih Sayang",
    description: "Dibuat dengan cinta dan dedikasi untuk kepuasan pelanggan.",
  },
];

export default function About({ whatsapp }: { whatsapp: string }) {
  return (
    <section
      id="tentang"
      className="w-full py-12 lg:py-20 bg-surface"
      aria-labelledby="about-heading"
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          {/* Image side */}
          <ScrollReveal className="relative">
            <div className="relative w-full aspect-square rounded-[2rem] overflow-hidden shadow-xl shadow-primary/10">
              <Image
                src={images.about.main}
                alt="Dapur N'dah — Proses pembuatan kue homemade"
                fill
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 50vw"
              />
            </div>
            {/* Stats floating card */}
            <div className="absolute -bottom-6 -right-4 md:right-6 bg-surface-container-lowest rounded-2xl shadow-lg p-6 border border-outline-variant/20">
              <div className="flex gap-6">
                <div className="flex flex-col items-center">
                  <span className="font-headline text-headline-md text-primary font-bold">500+</span>
                  <span className="font-body text-body-md text-on-surface-variant text-sm text-center">Pelanggan</span>
                </div>
                <div className="w-px bg-outline-variant/40" />
                <div className="flex flex-col items-center">
                  <span className="font-headline text-headline-md text-primary font-bold">5★</span>
                  <span className="font-body text-body-md text-on-surface-variant text-sm text-center">Rating</span>
                </div>
                <div className="w-px bg-outline-variant/40" />
                <div className="flex flex-col items-center">
                  <span className="font-headline text-headline-md text-primary font-bold">3+</span>
                  <span className="font-body text-body-md text-on-surface-variant text-sm text-center">Tahun</span>
                </div>
              </div>
            </div>
          </ScrollReveal>

          {/* Text side */}
          <ScrollReveal delay={200}>
            <div className="flex flex-col gap-8">
              <SectionHeading
                eyebrow="Tentang Kami"
                title="Dibuat dari Hati, Dinikmati Sepenuh Hati"
                description="Dapur N'dah lahir dari kecintaan kami terhadap seni memasak dan kerinduan akan cita rasa rumahan yang autentik. Sejak pertama kali membuka dapur, kami berkomitmen untuk menghadirkan kue-kue berkualitas premium dengan sentuhan personal yang hangat."
                align="left"
              />

              <div className="flex flex-col gap-5">
                {features.map(({ icon: Icon, title, description }) => (
                  <div key={title} className="flex items-start gap-4">
                    {/* Fixed-size icon container */}
                    <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-secondary-container/50 flex items-center justify-center">
                      <Icon
                        className="h-6 w-6 text-secondary"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    </div>
                    <div>
                      <h3 className="font-body font-semibold text-title-sm text-on-surface mb-1">
                        {title}
                      </h3>
                      <p className="font-body text-body-md text-on-surface-variant">
                        {description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-4 pt-4">
                <a
                  href={buildWhatsappUrlFromNumber(whatsapp, "Halo Dapur N'dah, saya ingin tahu lebih lanjut tentang kalian.")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 bg-primary text-on-primary px-6 py-3 rounded-2xl font-body font-semibold text-body-md shadow-md shadow-primary/20 hover:bg-primary/90 transition-all hover:-translate-y-0.5"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Hubungi Kami
                </a>
                <a
                  href="#katalog"
                  className="inline-flex items-center gap-2 text-primary border-2 border-primary/20 px-6 py-3 rounded-2xl font-body font-semibold text-body-md hover:border-primary/40 hover:bg-primary/5 transition-all hover:-translate-y-0.5"
                >
                  Lihat Produk
                </a>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
