import type { Metadata, Viewport } from "next";
import "./globals.css";
import BetaTracker from "@/components/BetaTracker";

export const metadata: Metadata = {
  title: "Moreeb Shots at Tal Moreeb, Liwa",
  description: "Your climb, shot by a local photographer.",
  appleWebApp: { capable: true, title: "Moreeb Shots", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-svh antialiased">
        <BetaTracker />
        {children}
      </body>
    </html>
  );
}
