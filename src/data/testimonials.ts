// Type-safe icon key — maps to Lucide React component names
export type WhyIconKey =
  | "favorite"
  | "eco"
  | "schedule"
  | "verified"
  | "local_shipping"
  | "support_agent";

export interface WhyItem {
  icon: WhyIconKey;
  title: string;
  description: string;
}

export interface Testimonial {
  id: string;
  name: string;
  role: string;
  avatar: string;
  rating: number;
  review: string;
  product?: string;
  date: string;
}

export const testimonials: Testimonial[] = [
  {
    id: "1",
    name: "Siti Rahayu",
    role: "Pelanggan Setia",
    avatar: "/images/testimonials/avatar1.webp",
    rating: 5,
    review:
      "Brownies-nya luar biasa! Teksturnya fudgy banget dan rasanya pas manis. Sudah langganan untuk hampers ulang tahun keluarga.",
    product: "Classic Fudgy Brownies",
    date: "Agustus 2024",
  },
  {
    id: "2",
    name: "Budi Santoso",
    role: "Pelanggan",
    avatar: "/images/testimonials/avatar2.webp",
    rating: 5,
    review:
      "Berry Delight Box-nya cantik banget kemasannya! Cocok banget buat hadiah. Rasanya juga enak, segar dan tidak terlalu manis.",
    product: "Berry Delight Box",
    date: "Juli 2024",
  },
  {
    id: "3",
    name: "Dewi Lestari",
    role: "Pelanggan",
    avatar: "/images/testimonials/avatar3.webp",
    rating: 5,
    review:
      "Custom birthday cake dari Dapur N'dah selalu jadi andalan. Desainnya sesuai request dan rasanya enak. Highly recommended!",
    product: "Custom Birthday Cake",
    date: "Juni 2024",
  },
  {
    id: "4",
    name: "Ahmad Fauzi",
    role: "Pelanggan",
    avatar: "/images/testimonials/avatar1.webp",
    rating: 5,
    review:
      "Cookies-nya enak banget! Renyah di luar, lembut di dalam. Pesannya mudah lewat WhatsApp dan pengirimannya cepat.",
    product: "Chunky Choco Cookies",
    date: "Mei 2024",
  },
];

export const whyItems: WhyItem[] = [
  {
    icon: "favorite",
    title: "Dibuat dengan Cinta",
    description:
      "Setiap produk kami dibuat dengan penuh kasih sayang menggunakan resep rumahan yang autentik.",
  },
  {
    icon: "eco",
    title: "Bahan Premium",
    description:
      "Kami hanya menggunakan bahan-bahan pilihan berkualitas tinggi untuk memastikan rasa terbaik.",
  },
  {
    icon: "schedule",
    title: "Fresh Setiap Hari",
    description:
      "Produk dibuat fresh sesuai pesanan, menjamin kesegaran dan kualitas yang optimal.",
  },
  {
    icon: "verified",
    title: "Terpercaya",
    description:
      "Lebih dari 500+ pelanggan puas telah mempercayakan momen spesial mereka kepada kami.",
  },
  {
    icon: "local_shipping",
    title: "Pengiriman Aman",
    description:
      "Kami mengemas produk dengan hati-hati agar sampai di tangan Anda dalam kondisi sempurna.",
  },
  {
    icon: "support_agent",
    title: "Konsultasi Mudah",
    description:
      "Tim kami siap membantu Anda melalui WhatsApp untuk konsultasi pesanan custom.",
  },
];
