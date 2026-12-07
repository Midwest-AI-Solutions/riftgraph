import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "RiftGraph — Cloud9 LoL Video-to-Ontology Scouting & Fearless Draft",
  description:
    "Pro League of Legends macro scouting, Gemini VLM playstyle ontology, and Bo5 Fearless Draft platform powered by official GRID telemetry.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable} dark`}>
      <body className="min-h-screen bg-[#070B14] text-slate-200 antialiased selection:bg-[#00AEEF]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
