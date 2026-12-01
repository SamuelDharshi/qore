import type { ReactNode } from "react";
import { Bricolage_Grotesque, Geist_Mono, Instrument_Serif, Space_Grotesk } from "next/font/google";
import { GeistPixelSquare } from "geist/font/pixel";
import { WakeBackend } from "../components/WakeBackend";
import "./globals.css";

// Roles: hero = Geist Pixel, titles = Bricolage Grotesque (+ Instrument Serif
// for one accent word), subtitles and UI = Space Grotesk, numbers = Geist Mono.
const title = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-title", display: "swap" });
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-serif", display: "swap" });
const sub = Space_Grotesk({ subsets: ["latin"], variable: "--font-sub", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata = {
  title: "Evac",
  description: "See what a stolen key could take. Fix it with one signature. QoreChain testnet.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${title.variable} ${serif.variable} ${sub.variable} ${mono.variable} ${GeistPixelSquare.variable}`}>
      <body>
        <WakeBackend />
        {children}
      </body>
    </html>
  );
}
