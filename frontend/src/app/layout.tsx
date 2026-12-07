import type { Metadata } from "next";
import { Barlow, Cinzel, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const cinzel = Cinzel({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-display",
});

const barlow = Barlow({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "RiftGraph — Cloud9 Hextech LoL Scouting & Fearless Draft",
  description:
    "Pro League of Legends macro scouting, Gemini VLM playstyle ontology, and Bo5 Fearless Draft platform powered by official GRID telemetry.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${cinzel.variable} ${barlow.variable} ${mono.variable} dark`}>
      <body className="min-h-[100dvh] bg-[#010A13] font-sans text-[#F0E6D2] antialiased selection:bg-[#C8AA6E]/30 selection:text-[#F0E6D2]">
        {children}
      </body>
    </html>
  );
}
