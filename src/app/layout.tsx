import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Moreeb Shots",
  description:
    "Young Al Dhafra photographers shoot visitors' cars on the Tal Moreeb dunes. Find your photos with your claim code.",
};

export const viewport: Viewport = { themeColor: "#3b1d0c", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} min-h-dvh font-sans antialiased`}>
        <header className="mx-auto flex max-w-md items-center justify-between px-5 pt-5">
          <Link href="/" className="flex items-baseline gap-2">
            <span className="text-lg font-black tracking-tight text-dusk">Moreeb Shots</span>
            <span className="text-sm text-dune-dark" lang="ar" dir="rtl">
              لقطات مرعب
            </span>
          </Link>
          <span className="demo-tag">Demo</span>
        </header>
        <main className="mx-auto max-w-md px-5 pb-16 pt-6">{children}</main>
        <footer className="mx-auto max-w-md px-5 pb-10 text-center text-xs text-ink/50">
          Student build for Tatweer Hackathon 2026 (Al Dhafra). No real payments.
          <div className="mt-2 flex justify-center gap-4">
            <Link href="/privacy" className="underline">
              Privacy
            </Link>
            <Link href="/ledger" className="underline">
              Photographer ledger
            </Link>
            <Link href="/admin" className="underline">
              Stats
            </Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
