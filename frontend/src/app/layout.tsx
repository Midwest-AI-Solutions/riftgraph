import type { Metadata } from "next";
import { IBM_Plex_Sans, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
});

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "RiftGraph — Pro Esports Scouting & Fearless Draft Telemetry",
  description:
    "Matchup-centric competitive scouting, Gemini VLM film-to-ontology analysis, and Bo5 Fearless Draft decision engine powered by GRID telemetry.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${ibmPlexSans.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="min-h-[100dvh] bg-[#090C12] font-sans text-[#E8EDF5] antialiased selection:bg-[#009EE3]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
