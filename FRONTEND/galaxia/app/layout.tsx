import type { Metadata } from "next";
import {
  Cormorant_Garamond,
  JetBrains_Mono,
  Manrope,
  Plus_Jakarta_Sans,
} from "next/font/google";
import "./globals.css";
import FloatingChatbot from "./components/FloatingChatbot";
import FloatingCart from "./components/FloatingCart";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope" });

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  weight: ["400", "500", "600", "700"],
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  variable: "--font-cormorant",
  weight: ["500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Galaxia — Premium Experiences",
  description: "Galaxia offers luxury private movie screenings and premium staycation experiences across exclusive resorts and villas.",
  keywords: ["Galaxia", "luxury staycation", "private movie screening", "premium villas", "resort booking", "Karjat"],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${plusJakarta.variable} ${cormorant.variable} ${jetbrainsMono.variable}`}
    >
      <body className="antialiased font-manrope">
        {children}
        <FloatingCart />
        <FloatingChatbot />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
