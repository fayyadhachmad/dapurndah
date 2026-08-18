/**
 * src/lib/whatsapp.ts
 *
 * Pure client-safe WhatsApp URL helpers.
 * No database dependency — safe to import from Client Components.
 */

/**
 * Builds a WhatsApp URL from a phone number and an arbitrary message.
 */
export function buildWhatsappUrlFromNumber(
  whatsapp: string,
  message: string
): string {
  return `https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}`;
}

/**
 * Builds a WhatsApp URL for a product order message.
 */
export function buildWhatsappOrderUrl(
  whatsapp: string,
  productName: string
): string {
  return buildWhatsappUrlFromNumber(
    whatsapp,
    `Halo Dapur N'dah, saya mau pesan ${productName} \uD83C\uDF70`
  );
}
