import Image from "next/image";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { images } from "@/config/images";
import { CheckCircle2, PartyPopper, MessageCircle } from "lucide-react";
import { buildWhatsappUrlFromNumber } from "@/lib/whatsapp";

const customFeatures = [
  "Tema sesuai keinginan Anda",
  "Berbagai ukuran tersedia",
  "Pilihan rasa yang beragam",
  "Dekorasi handmade detail",
  "Kemasan premium & elegan",
  "Konsultasi gratis via WhatsApp",
];

export default function CustomCake({ whatsapp }: { whatsapp: string }) {
  return (
    <section
      id="custom-cake"
      className="w-full py-12 lg:py-20 bg-surface"
      aria-labelledby="custom-cake-heading"
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          {/* Text side */}
          <ScrollReveal>
            <div className="flex flex-col gap-7">
              <SectionHeading
                eyebrow="Custom Cake"
                title="Kue Impian Anda, Kami Wujudkan"
                description="Pesan kue custom Anda sesuai tema, ukuran, dan rasa yang diinginkan. Setiap detail dikerjakan dengan penuh perhatian untuk membuat momen Anda semakin istimewa."
                align="left"
              />

              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {customFeatures.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-center gap-3 text-on-surface-variant"
                  >
                    <CheckCircle2
                      className="h-5 w-5 text-secondary flex-shrink-0"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <span className="font-body text-body-md">{feature}</span>
                  </li>
                ))}
              </ul>

              {/* Baker's Note */}
              <blockquote className="bg-secondary-container/30 border-l-4 border-secondary rounded-r-xl px-5 py-4 mt-2">
                <p className="font-headline italic text-on-surface-variant text-base leading-relaxed">
                  &ldquo;Setiap kue yang kami buat adalah ekspresi kasih sayang dan kreativitas. Ceritakan impian Anda, kami jadikan kenyataan.&rdquo;
                </p>
                <footer className="mt-2 font-label text-label-caps text-secondary uppercase tracking-wider text-xs">
                  — Tim Dapur N&apos;dah
                </footer>
              </blockquote>

              <a
                href={buildWhatsappUrlFromNumber(
                  whatsapp,
                  "Halo Dapur N'dah, saya ingin konsultasi tentang custom cake 🎂"
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-3 bg-secondary text-on-secondary px-8 py-4 rounded-2xl font-body font-semibold text-title-sm shadow-md hover:bg-secondary/90 hover:shadow-lg transition-all duration-300 hover:-translate-y-1 w-fit"
                aria-label="Konsultasi custom cake via WhatsApp"
              >
                <MessageCircle
                  className="h-5 w-5 flex-shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                Konsultasi via WhatsApp
              </a>
            </div>
          </ScrollReveal>

          {/* Image side */}
          <ScrollReveal delay={200}>
            <div className="relative">
              {/* Main image */}
              <div className="relative w-full aspect-[3/4] rounded-[2rem] overflow-hidden shadow-2xl shadow-primary/15">
                <Image
                  src={images.customCake.main}
                  alt="Custom cake eksklusif dari Dapur N'dah"
                  fill
                  className="object-cover"
                  sizes="(max-width: 1024px) 100vw, 50vw"
                />
              </div>

              {/* Floating info card */}
              <div className="absolute -bottom-4 -left-4 md:left-6 bg-surface-container-lowest rounded-2xl shadow-xl p-5 border border-outline-variant/20 max-w-[220px]">
                <div className="flex items-center gap-3 mb-2">
                  <PartyPopper
                    className="h-6 w-6 text-secondary flex-shrink-0"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  <span className="font-body font-semibold text-title-sm text-on-surface">
                    Custom Order
                  </span>
                </div>
                <p className="font-body text-body-md text-on-surface-variant text-sm">
                  Tersedia dari ukuran mini hingga multi-tier
                </p>
              </div>

              {/* Decorative blob */}
              <div className="absolute -top-8 -right-8 w-36 h-36 bg-secondary-container/40 rounded-full blur-3xl -z-10" />
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
