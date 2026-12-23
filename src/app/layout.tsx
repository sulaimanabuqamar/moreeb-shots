import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import BetaTracker from "@/components/BetaTracker";
import { THEME_BOOT } from "@/lib/themeBoot";

// One family: Archivo, with its width axis for the wide, heavy cut. The Arabic (Alexandria) is in globals.css.
const archivo = localFont({
  src: "../fonts/archivo-latin.woff2",
  variable: "--font-archivo",
  weight: "100 900",
  display: "swap",
  adjustFontFallback: false,
  declarations: [
    { prop: "font-stretch", value: "62% 125%" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-200B, U+2010-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
});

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
    <html lang="en" className={archivo.variable} suppressHydrationWarning>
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
