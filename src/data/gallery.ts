export interface GalleryItem {
  id: string;
  src: string;
  alt: string;
  category: string;
  span?: "wide" | "tall" | "normal";
}

export const galleryItems: GalleryItem[] = [
  {
    id: "1",
    src: "/images/products/brownies.webp",
    alt: "Classic Fudgy Brownies dengan topping sea salt",
    category: "Kue Basah",
    span: "wide",
  },
  {
    id: "2",
    src: "/images/products/dessert-box.webp",
    alt: "Berry Delight Box yang cantik untuk hadiah",
    category: "Dessert Box",
    span: "tall",
  },
  {
    id: "3",
    src: "/images/products/cookies.webp",
    alt: "Chunky Choco Cookies premium",
    category: "Kue Kering",
  },
  {
    id: "4",
    src: "/images/hero/hero-main.webp",
    alt: "Aneka kue homemade Dapur N'dah",
    category: "Aneka Kue",
    span: "wide",
  },
  {
    id: "5",
    src: "/images/products/brownies.webp",
    alt: "Custom birthday cake spesial",
    category: "Kue Ulang Tahun",
  },
  {
    id: "6",
    src: "/images/products/dessert-box.webp",
    alt: "Dessert box untuk hampers",
    category: "Dessert Box",
  },
];
