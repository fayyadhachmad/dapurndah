import { images } from "@/config/images";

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
    src: images.gallery.image01,
    alt: "Wajik tradisional dengan cita rasa manis legit dan tekstur ketan yang lembut dari Dapur N'dah.",
    category: "Kue Basah Tradisional",
    span: "wide",
  },
  {
    id: "2",
    src: images.gallery.image02,
    alt: "Berry Delight Box yang cantik untuk hadiah dari Dapur N'dah",
    category: "Dessert Box",
    span: "tall",
  },
  {
    id: "3",
    src: images.gallery.image03,
    alt: "Chunky Choco Cookies premium Dapur N'dah",
    category: "Kue Kering",
  },
  {
    id: "4",
    src: images.gallery.image04,
    alt: "Aneka kue homemade lezat Dapur N'dah",
    category: "Aneka Kue",
    span: "wide",
  },
  {
    id: "5",
    src: images.gallery.image05,
    alt: "Custom birthday cake spesial Dapur N'dah",
    category: "Kue Ulang Tahun",
  },
  {
    id: "6",
    src: images.gallery.image06,
    alt: "Dessert box premium untuk hampers dari Dapur N'dah",
    category: "Dessert Box",
  },
];
