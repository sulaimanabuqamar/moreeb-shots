import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";
import BetaTracker from "@/components/BetaTracker";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: "Moreeb Shots at Tal Moreeb, Liwa",
  description: "Your climb, shot by a local photographer.",
};

export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${archivo.variable} min-h-svh font-sans antialiased`}>
        <BetaTracker />
        {children}
      </body>
    </html>
  );
}
