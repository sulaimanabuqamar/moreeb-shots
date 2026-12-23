import type { Metadata, Viewport } from "next";
import "./globals.css";
import BetaTracker from "@/components/BetaTracker";
import { THEME_BOOT } from "@/lib/themeBoot";

export const metadata: Metadata = {
  title: "Moreeb Shots at Tal Moreeb, Liwa",
  description: "Your climb, shot by a local photographer.",
  appleWebApp: { capable: true, title: "Moreeb Shots", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Light or dark, before the first paint: light unless the person picked otherwise on Home. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="min-h-svh antialiased">
        {/* Arabic is right to left: set the direction before the first paint (the choice kept on the phone, else the phone's language). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var k=localStorage.getItem("ms_lang"),p=((navigator.languages&&navigator.languages[0])||navigator.language||"").toLowerCase();if(k==="ar"||(k!=="en"&&p.indexOf("ar")===0)){document.documentElement.lang="ar";document.documentElement.dir="rtl"}}catch(e){}`,
          }}
        />
        <BetaTracker />
        {children}
      </body>
    </html>
  );
}
