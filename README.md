# Moreeb Shots · لقطات مرعب

Live: https://moreeb-shots.abuqamar.dev (also https://moreeb-shots.vercel.app)

**Tatweer Hackathon Edition 2 (Al Dhafra) · Track 2: Community — "From visitors to opportunity"**
Team Celestial · Sulaiman AbuQamar and Luna El Mabsout

## Team Celestial

<table>
<tr>
<td align="center" width="200"><img src="docs/team/sulaiman.png" width="150" alt="Sulaiman AbuQamar"><br><b>Sulaiman AbuQamar</b><br>Team lead, built the app</td>
<td align="center" width="200"><img src="docs/team/luna.png" width="150" alt="Luna El Mabsout"><br><b>Luna El Mabsout</b><br>User testing and outreach</td>
</tr>
</table>

## Submission

| | |
|---|---|
| Live app | https://moreeb-shots.abuqamar.dev (open it on a phone). Testers follow [the one-page guide](docs/tester-guide-driver.png). |
| Demo video | [docs/demo.mp4](docs/demo.mp4), 2 min 3 s, the live app used by one person on one phone. How it was made: [docs/demo-video.md](docs/demo-video.md). |
| Final video | [docs/demo-final.mp4](docs/demo-final.mp4), 1 min 13 s, narrated by the team: the story of one climb, then the request-a-photographer flow as two people, and drone shots. Credits: [docs/credits.md](docs/credits.md). |
| Testing proof | [docs/testing.md](docs/testing.md) and [docs/testing-anonymous.csv](docs/testing-anonymous.csv): one row per tester outside the team, with no names, emails or plates. Rebuilt from the live database with `npm run proof`. |
| What exists and how we differ | [docs/what-exists.md](docs/what-exists.md) |
| AI tools used | [docs/ai-tools.md](docs/ai-tools.md) |
| Pitch deck | [docs/deck.pdf](docs/deck.pdf), 5 slides. Built from [docs/deck/deck.html](docs/deck/deck.html) with `node docs/deck/render.mjs`. |
| How to run | [Run it](#run-it), below. |

Young Al Dhafra photographers shoot visitors' cars climbing the dunes at Tal Moreeb (Liwa).
The driver opts in **before** any photo is taken and gets a claim code. Later the visitor finds
their photos by that code, buys them, and the photographer earns most of each sale.
The visitor takes home a "My climb" story card; a local young person takes home income.

> Student demo. **Payments run in Stripe test mode: no money moves** (AED 25/photo, 80% to the photographer — demo figures). Apple Pay, Google Pay or a test card; the photo unlocks only after Stripe confirms the test payment (`src/app/api/pay`).

## The flow

| Who | Page | What happens |
|---|---|---|
| Anyone | `/` | Tal Moreeb, Liwa. Two choices: I'm a driver, I'm a photographer |
| Driver | `/driver/new` (QR sign at `/qr`) | Number plate (only to recognise the car in the photos) + one consent checkbox (the driver agrees for everyone in the car) → claim code (e.g. `MS-7KQ2`), shown full screen to hold up or put on the windscreen |
| Driver | `/driver` → `/c/MS-XXXX` | Enters the code → watermarked previews → "Buy" (mock) → full photo download + **My climb card** (1080×1920, shares to WhatsApp / Instagram stories) |
| Photographer | `/photographer/new` | Gets an anonymous photographer code (`P-XXXXXX`). No name stored |
| Photographer | `/photographer` | Enters their code → reads the driver's claim code (must have consent on record) → picks as many photos as they like (up to 30 per car) → uploads when they're done. The phone makes the watermarked preview and strips location data |
| Photographer | `/ledger` | Photos uploaded, sold, AED earned (demo) |
| Team | `/admin` | Beta-test admin behind a password: people, sessions, funnel, errors with the actions before them, feedback, consent changes, erase-job results and cost, CSV downloads with or without names |
| Anyone | `/demo` | Guided walkthrough of both sides with sample photos. Static: nothing is saved or counted |
| Anyone | `/privacy` | Everything above about consent, plates, names, GPS and deletion, in plain words |

## Privacy and legal design (UAE Decree-Law 34/2021 Art. 44; PDPL 45/2021)

- **Consent before capture.** No claim code → the photographer's page refuses the upload.
- **No blur, by the owner's decision (9 Dec 2026).** The photos are for the driver, so faces and cars appear as taken. The driver agrees for themselves and everyone in their car before the photographer may upload. Earlier versions blurred faces and car windows on the phone; that was removed.
- **Plates.** The driver's plate is stored to recognise their car in the photos and, when the driver asks for a photographer from the car, shown to the one photographer who accepts so they can find the car. It sits in its own record that the store deletes after 3 days. Photos are found by claim code only, never by plate.
- **No names.** The consent record is the code and a timestamp. Photographers are anonymous codes (`P-XXXXXX`, code + timestamp only); an upload is refused unless both the photographer code and the claim code exist.
- **EXIF/GPS removed.** Every photo is re-encoded through a canvas.
- **Private storage.** Vercel Blob store with `private` access; every image is streamed through the API.
  Full-resolution files are only served after the (demo) purchase.
- **24-hour deletion.** Every photo is uploaded with a 1-day TTL, so the storage provider deletes it
  automatically; the app hides unsold photos at 24 h. Bought photos are kept 7 days from upload.

## The erase job: removing other cars (`worker/`, `.github/workflows/erase.yml`)

Photos are processed a few minutes after upload. An hourly GitHub Actions schedule starts a watcher (`worker/poll.sh`) that runs about 85 minutes, so one is always running with the next queued. Every 20 s it asks the app (`/api/pending`, answered from the database, so the photo store is not touched when nothing is waiting). An upload sets the flag; when it is set the watcher runs one pass, then clears it (it proves itself with an HMAC of the photo-store token both sides already hold, so no extra secret). "Run workflow" by hand: empty = start a watcher now, or one claim code = process it once. Each pass:

1. `pull.mjs` downloads the photos that have no `ready.json` / `held.json` yet, with the plate the driver gave (`plates/MS-XXXX.json`, deleted by the store after 3 days).
2. `erase.py` finds every vehicle and its outline (Mask R-CNN, torchvision, BSD-3), numbers them on a copy, and asks **Claude** (Anthropic API) which one is the customer's car: first by the plate, then, for angles where the plate can't be read, by comparing with the shots where it matched. Every other vehicle, plus its shadow, is erased with **LaMa** (open source, Apache-2.0) and the sand is filled in. If the customer's car can't be picked, the photo is held back and never shown.
**Drone shots.** A photographer can also upload shots without a code (`unsorted/P-XXXXXX/<id>/full.jpg`, 3-day TTL). Within minutes, Claude reads the plates in each shot against the plates of current codes; the shot is filed under every matching driver (other cars erased unless that driver kept them), and the original is deleted. Shots with no matching plate are deleted.

3. `push.mjs` writes the new full photo and watermarked preview and marks the photo ready. The driver sees it from then on, for 24 hours unless bought.

Secrets the Action needs: `BLOB_READ_WRITE_TOKEN`, `ANTHROPIC_API_KEY`. Run it by hand from the Actions tab ("Run workflow").

## Stack

Next.js 16 (App Router, TypeScript, Tailwind CSS 4) on Vercel · Vercel Blob (private store, TTL) ·
`qrcode` · Archivo (Google Fonts, OFL).
Codes, photos and plates are small objects in the private store (see `src/lib/codes.ts` for the layout). The beta test (sign-ups, events, errors, feedback) is recorded in a free Neon Postgres database (`src/lib/db.ts`); names and emails stay there, apart from photos and plates.

## Run it

```bash
npm install
# .env.local needs BLOB_READ_WRITE_TOKEN (Vercel Blob store), DATABASE_URL (Neon) and ADMIN_PASSWORD (for /admin).
# With the project linked, `npx vercel env pull .env.local` fetches them.
npm run dev      # http://localhost:3000
npm run proof    # rewrites docs/testing.md and docs/testing-anonymous.csv from the database
```

Open any page with `?t=internal` once on a team phone so its activity is left out of the test results.

## Image credit

Home page photo: "A car kicks up sand in the desert" by Liwa Desert Safari Abu Dhabi
([@liwadesertsafari](https://unsplash.com/@liwadesertsafari)) on
[Unsplash](https://unsplash.com/photos/JyXDZIaXVes), used under the
[Unsplash License](https://unsplash.com/license).

Demo walkthrough (`/demo`) sample photos, both under the Unsplash License, resized for the web:
- "white suv on brown sand" by Haris Khan on [Unsplash](https://unsplash.com/photos/o9w0oygbXEc)
- "A car kicks up sand in a desert" by Abdul Haseeb M M on [Unsplash](https://unsplash.com/photos/oxrg3b981Q8)

## AI tools used

Claude (Anthropic) wrote and ran the code with the team. In the product, Mask R-CNN finds the vehicles, Claude Sonnet 5.5 picks the customer's car and LaMa erases the others. Details: [docs/ai-tools.md](docs/ai-tools.md).

All code in this repository was written during the hackathon, starting 9 December 2026.

## Submission material

See [Submission](#submission) at the top.
