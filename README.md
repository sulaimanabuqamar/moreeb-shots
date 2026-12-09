# Moreeb Shots · لقطات مرعب

**Tatweer Hackathon Edition 2 (Al Dhafra) · Track 2: Community — "From visitors to opportunity"**
Team Celestial · Sulaiman AbuQamar

Young Al Dhafra photographers shoot visitors' cars climbing the dunes at Tal Moreeb (Liwa).
The driver opts in **before** any photo is taken and gets a claim code. Later the visitor finds
their photos by that code, buys them, and the photographer earns most of each sale.
The visitor takes home a "My climb" story card; a local young person takes home income.

> Student demo. **All payments are simulated** (AED 25/photo, 80% to the photographer — demo figures).

## The flow

| Who | Page | What happens |
|---|---|---|
| Anyone | `/` | Tal Moreeb, Liwa. Two choices: I'm a driver, I'm a photographer |
| Driver | `/driver/new` (QR sign at `/qr`) | One consent checkbox → claim code (e.g. `MS-7KQ2`), shown full screen to hold up or put on the windscreen |
| Driver | `/driver` → `/c/MS-XXXX` | Enters the code → watermarked previews → "Buy" (mock) → full photo download + **My climb card** (1080×1920, shares to WhatsApp / Instagram stories) |
| Photographer | `/photographer/new` | Gets an anonymous photographer code (`P-XXXXXX`). No name stored |
| Photographer | `/photographer` | Enters their code → reads the driver's claim code (must have consent on record) → picks photos → faces detected and pixelated **on the phone** → reviews every photo, taps to blur anything missed → uploads |
| Photographer | `/ledger` | Photos uploaded, sold, AED earned (demo) |
| Anyone | `/admin` | Aggregate stats: codes, cars photographed, claims, uploads, sales |
| Anyone | `/demo` | Guided walkthrough of both sides with sample photos. Static: nothing is saved or counted |
| Anyone | `/privacy` | Everything above about consent, blurring, plates, names, GPS and deletion, in plain words |

## Privacy and legal design (UAE Decree-Law 34/2021 Art. 44; PDPL 45/2021)

- **Consent before capture.** No claim code → the photographer's page refuses the upload.
- **Cars only, faces blurred.** Face detection (SSD MobileNet v1 via the open-source
  [`@vladmandic/face-api`](https://github.com/vladmandic/face-api), MIT) runs in the photographer's
  browser on the whole photo plus overlapping 2×2 and 3×3 tiles (small faces behind windscreens).
  Faces are pixelated before anything is uploaded; the unblurred original never leaves the phone.
  The photographer must confirm every photo and can tap to blur anything the detector missed.
- **No plates.** Number plates are never read, stored or indexed. Photos are found by claim code only.
- **No names.** The consent record is the code and a timestamp. Photographers are anonymous codes (`P-XXXXXX`, code + timestamp only); an upload is refused unless both the photographer code and the claim code exist.
- **EXIF/GPS removed.** Every photo is re-encoded through a canvas.
- **Private storage.** Vercel Blob store with `private` access; every image is streamed through the API.
  Full-resolution files are only served after the (demo) purchase.
- **24-hour deletion.** Every photo is uploaded with a 1-day TTL, so the storage provider deletes it
  automatically; the app hides unsold photos at 24 h. Bought photos are kept 7 days from upload.

## Stack

Next.js 16 (App Router, TypeScript, Tailwind CSS 4) on Vercel · Vercel Blob (private store, TTL) ·
`@vladmandic/face-api` (loaded from jsDelivr) · `qrcode` · Archivo (Google Fonts, OFL).
No database: every record is a small object in the private store (see `src/lib/codes.ts` for the layout).

## Run it

```bash
npm install
# .env.local needs BLOB_READ_WRITE_TOKEN (from the Vercel Blob store)
npm run dev
```

## Image credit

Home page photo: "A car kicks up sand in the desert" by Liwa Desert Safari Abu Dhabi
([@liwadesertsafari](https://unsplash.com/@liwadesertsafari)) on
[Unsplash](https://unsplash.com/photos/JyXDZIaXVes), used under the
[Unsplash License](https://unsplash.com/license).

Demo walkthrough (`/demo`) sample photos, both under the Unsplash License, with faces and plates pixelated
before they were added to this repo:
- "white suv on brown sand" by Haris Khan on [Unsplash](https://unsplash.com/photos/o9w0oygbXEc)
- "A car kicks up sand in a desert" by Abdul Haseeb M M on [Unsplash](https://unsplash.com/photos/oxrg3b981Q8)

## AI tools used

- **Claude** (Anthropic) — planning, writing and reviewing the code, run from a chat that executes
  commands on the team's machine.
- **Claude Code** (Anthropic) — coding assistant.

All code in this repository was written during the hackathon, starting 9 December 2026.

## Submission material

See [`docs/`](docs/): demo video, pitch deck, "what already exists and how we differ", test evidence.
