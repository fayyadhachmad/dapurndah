export interface Product {
  id: string;
  name: string;
  category: "kue-ulang-tahun" | "kue-kering" | "kue-basah" | "dessert-box";
  categoryLabel: string;
  description: string;
  price: number;
  priceDisplay: string;
  image: string;
  badge?: "BEST SELLER" | "NEW" | "LIMITED";
  badgeType?: "primary" | "secondary";
  slug: string;
}

export const products: Product[] = [
  {
    id: "1",
    name: "Classic Fudgy Brownies",
    category: "kue-basah",
    categoryLabel: "Kue Basah",
    description:
      "Cokelat pekat yang meleleh di mulut dengan topping sea salt yang menyeimbangkan rasa manisnya.",
    price: 45000,
    priceDisplay: "Rp 45.000",
    image: "/images/products/brownies.webp",
    badge: "BEST SELLER",
    badgeType: "secondary",
    slug: "classic-fudgy-brownies",
  },
  {
    id: "2",
    name: "Chunky Choco Cookies",
    category: "kue-kering",
    categoryLabel: "Kue Kering",
    description:
      "Tekstur renyah di luar, lembut di dalam dengan potongan cokelat Belgia premium yang melimpah.",
    price: 35000,
    priceDisplay: "Rp 35.000",
    image: "/images/products/cookies.webp",
    badge: "NEW",
    badgeType: "primary",
    slug: "chunky-choco-cookies",
  },
  {
    id: "3",
    name: "Berry Delight Box",
    category: "dessert-box",
    categoryLabel: "Dessert Box",
    description:
      "Perpaduan sponge cake lembut, krim segar, dan buah beri pilihan dalam satu kemasan cantik. Cocok untuk hadiah.",
    price: 50000,
    priceDisplay: "Rp 50.000",
    image: "/images/products/dessert-box.webp",
    slug: "berry-delight-box",
  },
  {
    id: "4",
    name: "Custom Birthday Cake",
    category: "kue-ulang-tahun",
    categoryLabel: "Kue Ulang Tahun",
    description:
      "Kue ulang tahun custom sesuai tema dan keinginan Anda. Tersedia berbagai ukuran dan rasa.",
    price: 250000,
    priceDisplay: "Mulai Rp 250.000",
    image: "/images/products/brownies.webp",
    badge: "LIMITED",
    badgeType: "secondary",
    slug: "custom-birthday-cake",
  },
  {
    id: "5",
    name: "Nastar Premium",
    category: "kue-kering",
    categoryLabel: "Kue Kering",
    description:
      "Kue nastar dengan selai nanas pilihan, tekstur lembut dan gurih yang meleleh di mulut.",
    price: 85000,
    priceDisplay: "Rp 85.000",
    image: "/images/products/cookies.webp",
    badge: "BEST SELLER",
    badgeType: "secondary",
    slug: "nastar-premium",
  },
  {
    id: "6",
    name: "Lapis Legit",
    category: "kue-basah",
    categoryLabel: "Kue Basah",
    description:
      "Kue lapis legit dengan lapisan sempurna, aroma rempah yang khas dan rasa yang autentik.",
    price: 180000,
    priceDisplay: "Rp 180.000",
    image: "/images/products/dessert-box.webp",
    slug: "lapis-legit",
  },
];

export const productCategories = [
  {
    id: "kue-ulang-tahun",
    label: "Kue Ulang Tahun",
    description: "Custom cake untuk momen spesial",
    icon: "🎂",
    image: "/images/products/brownies.webp",
  },
  {
    id: "kue-kering",
    label: "Kue Kering",
    description: "Renyah dan tahan lama",
    icon: "🍪",
    image: "/images/products/cookies.webp",
  },
  {
    id: "kue-basah",
    label: "Kue Basah",
    description: "Lezat dan fresh setiap hari",
    icon: "🍰",
    image: "/images/products/dessert-box.webp",
  },
];

export type ProductCategory = typeof productCategories[number];
