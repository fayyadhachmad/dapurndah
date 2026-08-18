import type { Metadata } from "next";
import "./globals.css";
import { images } from "@/config/images";

export const metadata: Metadata = {
  metadataBase: new URL("https://dapurndah.vercel.app"),
  title: "Dapur N'dah — Kue Homemade untuk Setiap Momen",
  description:
    "Dapur N'dah menyediakan kue ulang tahun, kue kering, kue basah, dan custom cake untuk berbagai momen spesial. Dibuat fresh dengan bahan premium.",
  keywords:
    "kue homemade, brownies, cookies, dessert box, custom cake, kue ulang tahun, kue kering, kue basah, pesan kue Jakarta",
  authors: [{ name: "Dapur N'dah" }],
  creator: "Dapur N'dah",
  openGraph: {
    type: "website",
    locale: "id_ID",
    title: "Dapur N'dah — Kue Homemade untuk Setiap Momen",
    description:
      "Dapur N'dah menyediakan kue ulang tahun, kue kering, kue basah, dan custom cake untuk berbagai momen spesial.",
    siteName: "Dapur N'dah",
    images: [
      {
        url: images.hero.main,
        width: 1200,
        height: 630,
        alt: "Dapur N'dah — Artisan Homemade Bakery",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Dapur N'dah — Kue Homemade untuk Setiap Momen",
    description:
      "Kue ulang tahun, kue kering, kue basah, dan custom cake untuk berbagai momen spesial.",
    images: [images.hero.main],
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: images.logo.main,
    apple: images.logo.main,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
      </head>
      <body className="bg-background text-on-surface antialiased">
        {children}
      </body>
    </html>
  );
}
