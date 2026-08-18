// Business configuration — change this file to update all business info
export const businessConfig = {
  name: "Dapur N'dah",
  tagline: "Artisan Homemade Bakery",
  description:
    "Menghadirkan kehangatan dan keaslian cita rasa rumahan dalam setiap sajian premium yang kami buat dengan penuh kasih sayang.",
  whatsapp: "6289609960259",
  whatsappDisplay: "+62 896-0996-0259",
  instagram: "https://www.instagram.com/dapur.ndah/",
  instagramHandle: "@dapur.ndah",
  tiktok: "https://www.tiktok.com/@dapurndah",
  tiktokHandle: "@dapurndah",
  address: "Jl. Gg. Batu Alam 3, Rw. Panjang, Kec. Bojonggede, Depok, Jawa Barat 16443",
  openingHours: "Senin – Sabtu: 08.00 – 18.00",
  googleMapsUrl:
    "https://maps.google.com/maps?q=-6.446464290614806,106.81328693825667&z=17&output=embed",
  googleMapsLocation: "Jl. Gg. Batu Alam 3, Bojonggede, Depok",
  email: "dapurndah@gmail.com",
  year: "2024",
};

export function buildWhatsappUrl(message: string): string {
  return `https://wa.me/${businessConfig.whatsapp}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsappOrderMessage(product: string): string {
  return `Halo Dapur N'dah, saya mau pesan ${product} 🍰`;
}
