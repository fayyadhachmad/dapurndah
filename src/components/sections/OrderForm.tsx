"use client";

import { useState, useMemo } from "react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { AlertCircle, Loader2, MessageCircle } from "lucide-react";
import { type Product } from "@/data/products";
import { buildWhatsappUrlFromNumber } from "@/lib/whatsapp";

interface FormData {
  nama: string;
  whatsapp: string;
  jenisPesanan: string;
  produk: string;
  jumlah: string;
  tanggal: string;
  detail: string;
  catatan: string;
}

interface FormErrors {
  nama?: string;
  whatsapp?: string;
  jenisPesanan?: string;
  produk?: string;
  jumlah?: string;
  tanggal?: string;
}

const jenisPesananOptions = [
  "Pembelian Langsung",
  "Custom Cake",
  "Hampers / Kado",
  "Pesanan Massal",
  "Katering / Event",
];

function formatDateID(dateStr: string): string {
  if (!dateStr) return "-";
  const months = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
  ];
  const d = new Date(dateStr);
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

interface OrderFormProps {
  products: Product[];
  whatsapp: string;
  whatsappDisplay: string;
  selectedProduct?: string;
}

// Inline field error component
function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p
      id={id}
      className="flex items-center gap-1 text-error text-sm font-body"
      role="alert"
    >
      <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" strokeWidth={2} aria-hidden="true" />
      {message}
    </p>
  );
}

export default function OrderForm({ products, whatsapp, whatsappDisplay, selectedProduct }: OrderFormProps) {
  // Computed client-side only to avoid SSR/client date mismatch
  const today = useMemo(() => new Date().toISOString().split("T")[0], []);

  const [form, setForm] = useState<FormData>({
    nama: "",
    whatsapp: "",
    jenisPesanan: "",
    produk: selectedProduct || "",
    jumlah: "1",
    tanggal: "",
    detail: "",
    catatan: "",
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // React-recommended pattern: track previous prop value and update state at render time
  const [prevSelectedProduct, setPrevSelectedProduct] = useState<string | undefined>(selectedProduct);
  if (selectedProduct && selectedProduct !== prevSelectedProduct) {
    setPrevSelectedProduct(selectedProduct);
    setForm((prev) => ({ ...prev, produk: selectedProduct }));
  }

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const validate = (): boolean => {
    const newErrors: FormErrors = {};

    if (!form.nama.trim()) newErrors.nama = "Nama tidak boleh kosong";
    if (!form.whatsapp.trim()) {
      newErrors.whatsapp = "Nomor WhatsApp tidak boleh kosong";
    } else if (!/^(\+62|62|0)8[1-9][0-9]{6,11}$/.test(form.whatsapp.replace(/\s|-/g, ""))) {
      newErrors.whatsapp = "Format nomor WhatsApp tidak valid (contoh: 081234567890)";
    }
    if (!form.jenisPesanan) newErrors.jenisPesanan = "Pilih jenis pesanan";
    if (!form.produk) newErrors.produk = "Pilih produk yang ingin dipesan";
    if (!form.jumlah || parseInt(form.jumlah) < 1) newErrors.jumlah = "Jumlah minimal 1";
    if (!form.tanggal) {
      newErrors.tanggal = "Tanggal dibutuhkan wajib diisi";
    } else if (form.tanggal < today) {
      newErrors.tanggal = "Tanggal tidak boleh sebelum hari ini";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const buildMessage = (): string => {
    return `🍰 PESANAN KUE BARU

Nama: ${form.nama}
No. WhatsApp: ${form.whatsapp}

Jenis Pesanan: ${form.jenisPesanan}
Produk: ${form.produk}
Jumlah: ${form.jumlah} pcs
Tanggal Dibutuhkan: ${formatDateID(form.tanggal)}

${form.detail ? `Detail Custom:\n${form.detail}\n\n` : ""}${form.catatan ? `Catatan:\n${form.catatan}\n\n` : ""}Mohon informasi mengenai harga dan ketersediaan pesanan.

Terima kasih.`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      const message = buildMessage();
      const url = buildWhatsappUrlFromNumber(whatsapp, message);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => {
        setForm({ nama: "", whatsapp: "", jenisPesanan: "", produk: "", jumlah: "1", tanggal: "", detail: "", catatan: "" });
        setIsSubmitting(false);
      }, 1000);
    } catch {
      setIsSubmitting(false);
    }
  };

  const inputClass = (field: keyof FormErrors) =>
    `w-full px-4 py-3 bg-surface-container-lowest border rounded-xl font-body text-body-md text-on-surface placeholder-on-surface-variant/50 transition-all focus:outline-none focus:ring-2 ${
      errors[field]
        ? "border-error focus:ring-error/20 focus:border-error"
        : "border-outline-variant focus:ring-secondary/20 focus:border-secondary"
    }`;

  return (
    <section
      id="pesan"
      className="w-full py-12 lg:py-20 bg-surface-container-low"
      aria-labelledby="order-form-heading"
    >
      <div className="max-w-4xl mx-auto px-6">
        <ScrollReveal>
          <div className="text-center mb-10">
            <SectionHeading
              eyebrow="Cara Pesan"
              title="Form Pemesanan"
              description="Isi formulir di bawah ini dan kami akan langsung menghubungi Anda melalui WhatsApp."
              align="center"
            />
          </div>
        </ScrollReveal>

        <ScrollReveal delay={100}>
          <div className="bg-surface-container-lowest rounded-3xl shadow-sm border border-outline-variant/20 p-6 md:p-10">
            <form onSubmit={handleSubmit} noValidate aria-label="Formulir pemesanan kue">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Nama */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="nama" className="font-label text-label-caps text-on-surface uppercase tracking-wider text-[11px]">
                    Nama Lengkap <span className="text-error">*</span>
                  </label>
                  <input
                    suppressHydrationWarning
                    id="nama" name="nama" type="text"
                    value={form.nama} onChange={handleChange}
                    placeholder="Nama lengkap Anda"
                    className={inputClass("nama")}
                    autoComplete="name"
                    aria-describedby={errors.nama ? "nama-error" : undefined}
                    aria-invalid={!!errors.nama}
                  />
                  {errors.nama && <FieldError id="nama-error" message={errors.nama} />}
                </div>

                {/* WhatsApp */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="whatsapp" className="font-label text-label-caps text-on-surface uppercase tracking-wider text-[11px]">
                    Nomor WhatsApp <span className="text-error">*</span>
                  </label>
                  <input
                    suppressHydrationWarning
                    id="whatsapp" name="whatsapp" type="tel"
                    value={form.whatsapp} onChange={handleChange}
                    placeholder="0812-3456-7890"
                    className={inputClass("whatsapp")}
                    autoComplete="tel"
                    aria-describedby={errors.whatsapp ? "wa-error" : undefined}
                    aria-invalid={!!errors.whatsapp}
                  />
                  {errors.whatsapp && <FieldError id="wa-error" message={errors.whatsapp} />}
                </div>

                {/* Jenis Pesanan */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="jenisPesanan" className="font-label text-label-caps text-on-surface uppercase tracking-wider text-[11px]">
                    Jenis Pesanan <span className="text-error">*</span>
                  </label>
                  <select
                    suppressHydrationWarning
                    id="jenisPesanan" name="jenisPesanan"
                    value={form.jenisPesanan} onChange={handleChange}
                    className={inputClass("jenisPesanan")}
                    aria-describedby={errors.jenisPesanan ? "jenis-error" : undefined}
                    aria-invalid={!!errors.jenisPesanan}
                  >
                    <option value="">-- Pilih jenis pesanan --</option>
                    {jenisPesananOptions.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                  {errors.jenisPesanan && <FieldError id="jenis-error" message={errors.jenisPesanan} />}
                </div>

                {/* Produk */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="produk" className="font-label text-label-caps text-on-surface uppercase tracking-wider text-[11px]">
                    Produk <span className="text-error">*</span>
                  </label>
                  <select
                    suppressHydrationWarning
                    id="produk" name="produk"
                    value={form.produk} onChange={handleChange}
                    className={inputClass("produk")}
                    aria-describedby={errors.produk ? "produk-error" : undefined}
                    aria-invalid={!!errors.produk}
                  >
                    <option value="">-- Pilih produk --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.name}>{p.name}</option>
                    ))}
                    <option value="Lainnya">Lainnya (sesuai request)</option>
                  </select>
                  {errors.produk && <FieldError id="produk-error" message={errors.produk} />}
                </div>

                {/* Jumlah */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="jumlah" className="font-label text-label-caps text-on-surface uppercase tracking-wider text-[11px]">
                    Jumlah <span className="text-error">*</span>
                  </label>
                  <input
                    suppressHydrationWarning
                    id="jumlah" name="jumlah" type="number" min="1"
                    value={form.jumlah} onChange={handleChange}
                    placeholder="1"
                    className={inputClass("jumlah")}
                    aria-describedby={errors.jumlah ? "jumlah-error" : undefined}
                    aria-invalid={!!errors.jumlah}
                  />
                  {errors.jumlah && <FieldError id="jumlah-error" message={errors.jumlah} />}
                </div>

                {/* Tanggal */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tanggal" className="font-label text-label-caps text-on-surface uppercase tracking-wider text-[11px]">
                    Tanggal Dibutuhkan <span className="text-error">*</span>
                  </label>
                  <input
                    suppressHydrationWarning
                    id="tanggal" name="tanggal" type="date" min={today}
                    value={form.tanggal} onChange={handleChange}
                    className={inputClass("tanggal")}
                    aria-describedby={errors.tanggal ? "tanggal-error" : undefined}
                    aria-invalid={!!errors.tanggal}
                  />
                  {errors.tanggal && <FieldError id="tanggal-error" message={errors.tanggal} />}
                </div>

                {/* Detail Custom */}
                <div className="flex flex-col gap-1.5 md:col-span-2">
                  <label htmlFor="detail" className="font-label text-label-caps text-on-surface uppercase tracking-wider text-[11px]">
                    Detail Custom <span className="text-on-surface-variant/50">(opsional)</span>
                  </label>
                  <textarea
                    suppressHydrationWarning
                    id="detail" name="detail" rows={3}
                    value={form.detail} onChange={handleChange}
                    placeholder="Ceritakan detail keinginan Anda (tema, warna, tulisan, dsb...)"
                    className="w-full px-4 py-3 bg-surface-container-lowest border border-outline-variant rounded-xl font-body text-body-md text-on-surface placeholder-on-surface-variant/50 transition-all focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary resize-none"
                  />
                </div>

                {/* Catatan */}
                <div className="flex flex-col gap-1.5 md:col-span-2">
                  <label htmlFor="catatan" className="font-label text-label-caps text-on-surface uppercase tracking-wider text-[11px]">
                    Catatan Tambahan <span className="text-on-surface-variant/50">(opsional)</span>
                  </label>
                  <textarea
                    suppressHydrationWarning
                    id="catatan" name="catatan" rows={2}
                    value={form.catatan} onChange={handleChange}
                    placeholder="Alergi, preferensi khusus, atau pertanyaan lainnya..."
                    className="w-full px-4 py-3 bg-surface-container-lowest border border-outline-variant rounded-xl font-body text-body-md text-on-surface placeholder-on-surface-variant/50 transition-all focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary resize-none"
                  />
                </div>
              </div>

              {/* Submit */}
              <div className="mt-8 flex flex-col sm:flex-row items-center gap-4">
                <button
                  suppressHydrationWarning
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-3 bg-secondary text-on-secondary px-8 py-4 rounded-2xl font-body font-semibold text-title-sm shadow-md hover:bg-secondary/90 hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0 cursor-pointer"
                  aria-busy={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-5 w-5 flex-shrink-0 animate-spin" strokeWidth={2} aria-hidden="true" />
                      Memproses...
                    </>
                  ) : (
                    <>
                      <MessageCircle className="h-5 w-5 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      Kirim Pesanan via WhatsApp
                    </>
                  )}
                </button>
                <p className="font-body text-body-md text-on-surface-variant text-sm text-center sm:text-left">
                  Pesanan akan dikirim ke WhatsApp{" "}
                  <span className="text-secondary font-semibold">
                    {whatsappDisplay}
                  </span>
                </p>
              </div>
            </form>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
