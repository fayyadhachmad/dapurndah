import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { AppIcon } from "@/components/ui/AppIcon";
import { whyItems } from "@/data/testimonials";

export default function WhyChooseUs() {
  return (
    <section
      id="keunggulan"
      className="w-full py-12 lg:py-20 bg-surface-container-low"
      aria-labelledby="why-heading"
    >
      <div className="max-w-7xl mx-auto px-6">
        <ScrollReveal>
          <div className="text-center mb-12">
            <SectionHeading
              eyebrow="Keunggulan Kami"
              title="Mengapa Memilih Dapur N'dah?"
              description="Kami berkomitmen memberikan pengalaman terbaik dari pemesanan hingga produk sampai di tangan Anda."
              align="center"
            />
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {whyItems.map((item, i) => (
            <ScrollReveal key={item.title} delay={i * 100}>
              <div className="flex flex-col items-start p-6 bg-surface-container-lowest rounded-2xl border border-outline-variant/20 hover:-translate-y-2 hover:shadow-lg hover:shadow-primary/10 transition-all duration-300 group h-full">
                {/* Icon container — fixed size so layout never shifts */}
                <div className="w-14 h-14 rounded-2xl bg-secondary-container/40 flex items-center justify-center mb-4 flex-shrink-0 group-hover:bg-secondary-container/70 transition-colors">
                  <AppIcon
                    name={item.icon}
                    className="h-7 w-7 text-secondary"
                    strokeWidth={1.5}
                  />
                </div>
                <h3 className="font-body font-semibold text-title-sm text-on-surface mb-2">
                  {item.title}
                </h3>
                <p className="font-body text-body-md text-on-surface-variant">
                  {item.description}
                </p>
              </div>
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  );
}
