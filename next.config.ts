import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  async redirects() {
    // Old addresses: printed QR codes (/driver/new), links people kept, and pages of the app before 25 December.
    const moved: [string, string][] = [
      ["/optin", "/driver"],
      ["/find", "/driver"],
      ["/driver/new", "/driver"],
      ["/hotspots", "/driver"],
      ["/driver/code", "/booking"],
      ["/driver/request", "/booking"],
      ["/album", "/photos"],
      ["/shoot", "/photographer"],
      ["/photographer/new", "/photographer"],
      ["/photographer/upload", "/photographer/job"],
      ["/photographer/drone", "/photographer"],
      ["/presentation", "/presentation/deck.html#present"], // the pitch deck (scripts/presentation.mjs)
      ["/scripts", "/scripts/index.html"], // who says what on stage
      ["/script", "/scripts/index.html"],
    ];
    return moved.map(([source, destination]) => ({ source, destination, permanent: false }));
  },
  partialPrefetching: true,
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
