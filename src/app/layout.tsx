import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { getLocale } from "@/i18n/server";
import "./globals.css";

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap", axes: ["opsz", "SOFT"] });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "BUNA Coffee Shop", template: "%s · BUNA" },
  description: "Commandez et payez depuis votre table — BUNA Coffee Shop, 12 boulevard des Batignolles, Paris 17e.",
  applicationName: "BUNA OS",
  robots: { index: true, follow: true },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#f8f3ea",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`${fraunces.variable} ${inter.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
