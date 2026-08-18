import { buildWhatsappUrlFromNumber } from "@/lib/whatsapp";
import { MessageCircle, BadgeCheck, Star, Clock } from "lucide-react";

export default function FinalCTA({ whatsapp }: { whatsapp: string }) {
  return (
    <section
      className="w-full py-16 lg:py-24 bg-primary relative overflow-hidden"
      aria-labelledby="cta-heading"
    >
      {/* Decorative blobs */}
      <div className="absolute -top-16 -left-16 w-64 h-64 rounded-full bg-secondary/20 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-16 -right-16 w-64 h-64 rounded-full bg-on-primary/10 blur-3xl pointer-events-none" />

      <div className="max-w-4xl mx-auto px-6 text-center relative z-10">
        <span className="font-label text-label-caps text-on-primary/70 uppercase tracking-widest mb-4 inline-block">
          Siap Memesan?
        </span>
        <h2
          id="cta-heading"
          className="font-headline text-headline-md-mobile lg:text-headline-md text-on-primary mb-4"
        >
          Wujudkan Momen Spesial Anda Bersama Kami
        </h2>
        <p className="font-body text-body-md text-on-primary/80 max-w-xl mx-auto mb-10">
          Dari perayaan ulang tahun hingga hampers spesial — kami siap membantu Anda
          menciptakan kenangan manis yang tak terlupakan.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <a
            href={buildWhatsappUrlFromNumber(whatsapp, "Halo Dapur N'dah, saya ingin memesan kue! 🍰")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-3 bg-on-primary text-primary px-8 py-4 rounded-2xl font-body font-semibold text-title-sm shadow-xl hover:bg-on-primary/90 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl"
            aria-label="Pesan kue via WhatsApp"
          >
            <MessageCircle className="h-5 w-5 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Pesan via WhatsApp
          </a>
          <a
            href="#pesan"
            className="inline-flex items-center gap-2 text-on-primary border-2 border-on-primary/30 px-8 py-4 rounded-2xl font-body font-semibold text-title-sm hover:bg-on-primary/10 hover:border-on-primary/50 transition-all duration-300 hover:-translate-y-1"
          >
            Isi Formulir Pesanan
          </a>
        </div>

        {/* Trust indicators */}
        <div className="mt-12 flex flex-wrap items-center justify-center gap-6 text-on-primary/70">
          <div className="flex items-center gap-2">
            <BadgeCheck className="h-5 w-5 flex-shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span className="font-label text-label-caps text-[11px] uppercase tracking-wider">
              500+ Pelanggan Puas
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Star className="h-5 w-5 flex-shrink-0 fill-current" strokeWidth={1.5} aria-hidden="true" />
            <span className="font-label text-label-caps text-[11px] uppercase tracking-wider">
              Rating 4.9/5
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 flex-shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span className="font-label text-label-caps text-[11px] uppercase tracking-wider">
              Respons Cepat
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
