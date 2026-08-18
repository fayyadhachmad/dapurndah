import Image from "next/image";
import { images } from "@/config/images";
import { MessageCircle, MapPin, Clock, Mail } from "lucide-react";
import { type BusinessConfig } from "@/lib/settings";
import { buildWhatsappUrlFromNumber } from "@/lib/whatsapp";

const footerNavItems = [
  { label: "Beranda", href: "#beranda" },
  { label: "Produk", href: "#katalog" },
  { label: "Tentang Kami", href: "#tentang" },
  { label: "Galeri", href: "#galeri" },
  { label: "Kontak", href: "#kontak" },
];

// Brand social icons — inline SVG (brand colors not in Lucide)
const WhatsAppSVG = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

const InstagramSVG = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
  </svg>
);

const TikTokSVG = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
    <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
  </svg>
);

export default function Footer({ config }: { config: BusinessConfig }) {
  const socialLinks = [
    {
      label: "WhatsApp",
      href: buildWhatsappUrlFromNumber(config.whatsapp, "Halo Dapur N'dah!"),
      icon: WhatsAppSVG,
    },
    {
      label: "Instagram",
      href: config.instagram,
      icon: InstagramSVG,
    },
    {
      label: "TikTok",
      href: config.tiktok,
      icon: TikTokSVG,
    },
  ];

  return (
    <footer className="w-full bg-surface-container-high" aria-labelledby="footer-heading">
      <h2 id="footer-heading" className="sr-only">Footer</h2>
      <div className="max-w-7xl mx-auto px-6 pt-16 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 mb-12">
          {/* Brand */}
          <div className="lg:col-span-2 flex flex-col gap-5">
            <div>
              {/* Logo + Brand name */}
              <div className="flex items-center gap-3 mb-3">
                <div className="relative w-16 h-16 flex-shrink-0">
                  <Image
                    src={images.logo.main}
                    alt={`Logo ${config.name}`}
                    fill
                    className="object-contain"
                    sizes="64px"
                  />
                </div>
                <div>
                  <h3 className="font-headline text-headline-md-mobile text-primary leading-tight">
                    {config.name}
                  </h3>
                  <p className="font-label text-label-caps text-secondary uppercase tracking-widest text-[10px]">
                    {config.tagline}
                  </p>
                </div>
              </div>
              <p className="font-body text-body-md text-on-surface-variant max-w-sm leading-relaxed">
                {config.description}
              </p>
            </div>
            {/* Social links */}
            <div className="flex items-center gap-3">
              {socialLinks.map(({ label, href, icon: Icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Kunjungi ${label} ${config.name}`}
                  className="w-10 h-10 rounded-full bg-surface flex items-center justify-center text-primary hover:bg-secondary hover:text-on-secondary transition-all hover:-translate-y-1 shadow-sm"
                >
                  <Icon />
                </a>
              ))}
            </div>
          </div>

          {/* Navigation */}
          <div className="flex flex-col gap-4">
            <h3 className="font-label text-label-caps text-on-surface uppercase tracking-widest">
              Navigasi
            </h3>
            <nav className="flex flex-col gap-2" aria-label="Footer navigation">
              {footerNavItems.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="font-body text-body-md text-on-surface-variant hover:text-secondary hover:translate-x-1 transition-all inline-flex items-center gap-1 w-fit"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>

          {/* Contact */}
          <div className="flex flex-col gap-4">
            <h3 className="font-label text-label-caps text-on-surface uppercase tracking-widest">
              Kontak Kami
            </h3>
            <div className="flex flex-col gap-3">
              <a
                href={buildWhatsappUrlFromNumber(config.whatsapp, "Halo Dapur N'dah!")}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-3 text-on-surface-variant group"
                aria-label={`Hubungi via WhatsApp ${config.whatsappDisplay}`}
              >
                <MessageCircle
                  className="h-5 w-5 text-secondary flex-shrink-0 mt-0.5 group-hover:scale-110 transition-transform"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span className="font-body text-body-md group-hover:text-secondary transition-colors">
                  {config.whatsappDisplay}
                </span>
              </a>

              <div className="flex items-start gap-3 text-on-surface-variant">
                <MapPin
                  className="h-5 w-5 text-secondary flex-shrink-0 mt-0.5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span className="font-body text-body-md">{config.address}</span>
              </div>

              <div className="flex items-start gap-3 text-on-surface-variant">
                <Clock
                  className="h-5 w-5 text-secondary flex-shrink-0 mt-0.5"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span className="font-body text-body-md">{config.openingHours}</span>
              </div>

              <a
                href={`mailto:${config.email}`}
                className="flex items-start gap-3 text-on-surface-variant group"
              >
                <Mail
                  className="h-5 w-5 text-secondary flex-shrink-0 mt-0.5 group-hover:scale-110 transition-transform"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span className="font-body text-body-md group-hover:text-secondary transition-colors">
                  {config.email}
                </span>
              </a>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="pt-8 border-t border-outline-variant/40 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="font-label text-label-caps text-on-surface-variant/70 text-center sm:text-left">
            © {config.year} {config.name}. Artisan Homemade Bakery.
          </p>
          <p className="font-label text-label-caps text-on-surface-variant/50 text-center sm:text-right text-[11px]">
            Dibuat dengan ❤️ untuk pelanggan setia kami
          </p>
        </div>
      </div>
    </footer>
  );
}
