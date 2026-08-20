"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { MessageCircle, Menu, X } from "lucide-react";
import { type BusinessConfig } from "@/lib/settings";
import { buildWhatsappUrlFromNumber } from "@/lib/whatsapp";

const navItems = [
  { label: "Beranda", href: "#beranda" },
  { label: "Produk", href: "#katalog" },
  { label: "Tentang Kami", href: "#tentang" },
  { label: "Galeri", href: "#galeri" },
  { label: "Kontak", href: "#kontak" },
];

export default function Navbar({ config }: { config: BusinessConfig }) {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("beranda");

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);

      // Sections listed in DOM order (top → bottom).
      // reverse() iterates bottom-up so the last section whose offsetTop
      // has been passed wins — correct behaviour for a sticky navbar spy.
      const sections = ["beranda", "tentang", "katalog", "galeri", "kontak"];
      for (const section of [...sections].reverse()) {
        const el = document.getElementById(section);
        if (el && window.scrollY >= el.offsetTop - 120) {
          setActiveSection(section);
          break;
        }
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) setIsMobileOpen(false);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    document.body.style.overflow = isMobileOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [isMobileOpen]);

  const handleNavClick = (href: string) => {
    setIsMobileOpen(false);
    const id = href.replace("#", "");
    const el = document.getElementById(id);
    if (el) {
      // Compensate for the fixed 80px navbar (h-20) so the section top
      // is never hidden behind it.
      const NAVBAR_HEIGHT = 80;
      const top = el.getBoundingClientRect().top + window.scrollY - NAVBAR_HEIGHT;
      window.scrollTo({ top, behavior: "smooth" });
    }
  };

  const getSectionFromHref = (href: string) => href.replace("#", "");
  
  const whatsappUrl = buildWhatsappUrlFromNumber(config.whatsapp, "Halo Dapur N'dah, saya ingin bertanya tentang produk.");

  return (
    <>
      <header
        id="main-nav"
        className={`fixed top-0 w-full z-50 transition-all duration-500 ${
          isScrolled
            ? "bg-surface/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(77,58,52,0.08)]"
            : "bg-surface/0 backdrop-blur-none shadow-none"
        }`}
      >
        <div className="h-20 max-w-7xl mx-auto px-6 flex items-center justify-between">
          {/* Logo */}
          <a
            href="#beranda"
            onClick={(e) => { e.preventDefault(); handleNavClick("#beranda"); }}
            className="flex items-center gap-2.5 group"
            aria-label="Dapur N'dah — Kembali ke beranda"
          >
            <div className="relative w-10 h-10 flex-shrink-0">
              <Image
                src={config.logoMain}
                alt={`${config.name} logo`}
                fill
                className="object-contain"
                sizes="40px"
                priority
              />
            </div>
            <span className="font-headline text-base sm:text-headline-md-mobile text-primary tracking-tight group-hover:text-secondary transition-colors">
              {config.name}
            </span>
          </a>

          {/* Desktop Nav */}
          <nav className="hidden lg:flex items-center gap-8" aria-label="Navigasi utama">
            {navItems.map((item) => {
              const isActive = activeSection === getSectionFromHref(item.href);
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => { e.preventDefault(); handleNavClick(item.href); }}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative font-body text-body-md transition-colors
                    after:content-[''] after:absolute after:-bottom-1 after:left-0 after:w-full after:h-0.5 after:bg-primary after:transition-transform after:origin-left
                    ${isActive
                      ? "text-primary font-semibold after:scale-x-100"
                      : "text-on-surface-variant hover:text-primary after:scale-x-0 hover:after:scale-x-100"
                    }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Desktop CTA */}
          <div className="hidden lg:flex items-center gap-4">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="animate-pulse-ring inline-flex items-center gap-2 bg-secondary text-on-secondary px-5 py-2.5 rounded-full font-label text-label-caps uppercase tracking-widest hover:bg-secondary/90 transition-all shadow-sm hover:shadow-md hover:-translate-y-0.5"
              aria-label="Pesan via WhatsApp"
            >
              <MessageCircle className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
              Pesan via WhatsApp
            </a>
          </div>

          {/* Mobile hamburger */}
          <button
            onClick={() => setIsMobileOpen(!isMobileOpen)}
            className="lg:hidden flex items-center justify-center p-2 rounded-md hover:bg-surface-container transition-colors"
            aria-label={isMobileOpen ? "Tutup menu" : "Buka menu"}
            aria-expanded={isMobileOpen}
            aria-controls="mobile-menu"
          >
            {isMobileOpen
              ? <X className="h-6 w-6 text-primary" strokeWidth={1.75} aria-hidden="true" />
              : <Menu className="h-6 w-6 text-primary" strokeWidth={1.75} aria-hidden="true" />
            }
          </button>
        </div>
      </header>

      {/* Mobile Menu Overlay */}
      <div
        id="mobile-menu"
        className={`fixed inset-0 z-40 lg:hidden transition-all duration-300 ${
          isMobileOpen ? "visible opacity-100" : "invisible opacity-0"
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="Menu navigasi mobile"
      >
        {/* Backdrop */}
        <div
          className="absolute inset-0 bg-on-surface/20 backdrop-blur-sm"
          onClick={() => setIsMobileOpen(false)}
        />

        {/* Menu Panel */}
        <div
          className={`absolute top-0 right-0 h-full w-80 max-w-full bg-surface-container-lowest shadow-2xl flex flex-col pt-24 pb-8 px-6 transition-transform duration-300 ${
            isMobileOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <nav className="flex flex-col gap-1" aria-label="Menu navigasi mobile">
            {navItems.map((item) => {
              const isActive = activeSection === getSectionFromHref(item.href);
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => { e.preventDefault(); handleNavClick(item.href); }}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center gap-3 py-3 px-4 rounded-xl font-body text-title-sm transition-all ${
                    isActive
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-on-surface-variant hover:bg-surface-container hover:text-primary"
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="mt-auto pt-6 border-t border-outline-variant/30">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full bg-secondary text-on-secondary px-6 py-4 rounded-2xl font-label text-label-caps uppercase tracking-widest hover:bg-secondary/90 transition-all"
              onClick={() => setIsMobileOpen(false)}
              aria-label="Pesan via WhatsApp"
            >
              <MessageCircle className="h-5 w-5 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
              Pesan via WhatsApp
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
