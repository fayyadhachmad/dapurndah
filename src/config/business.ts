// Business configuration — change this file to update all business info
export const businessConfig = {
  name: "Dapur N'dah",
  tagline: "Artisan Homemade Bakery",
  description:
    "Menghadirkan kehangatan dan keaslian cita rasa rumahan dalam setiap sajian premium yang kami buat dengan penuh kasih sayang.",
  whatsapp: "6289609960259",
  whatsappDisplay: "+62 896-0996-0259",
  instagram: "https://www.instagram.com/dapurndah",
  instagramHandle: "@dapurndah",
  tiktok: "https://www.tiktok.com/@dapurndah",
  tiktokHandle: "@dapurndah",
  address: "Kota Jakarta, Indonesia",
  openingHours: "Senin – Sabtu: 08.00 – 18.00",
  googleMapsUrl:
    "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d126748.89498041748!2d106.72209895!3d-6.229728!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x2e69f3e945e34b9d%3A0x5371bf0fdad786a2!2sJakarta!5e0!3m2!1sen!2sid!4v1234567890",
  googleMapsLocation: "Jakarta, Indonesia",
  email: "dapurndah@gmail.com",
  year: "2024",
};

export function buildWhatsappUrl(message: string): string {
  return `https://wa.me/${businessConfig.whatsapp}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsappOrderMessage(product: string): string {
  return `Halo Dapur N'dah, saya mau pesan ${product} 🍰`;
}
