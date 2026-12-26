# Moreeb Shots · لقطات مرعب

**Drivers at Tal Moreeb get a photo of their own climb. Young photographers from Al Dhafra get paid for taking it.**

Live: **https://moreeb-shots.abuqamar.dev** (open it on a phone) · Tatweer Hackathon Edition 2 (Al Dhafra), Track 2: Community · Team Celestial: Sulaiman AbuQamar and Luna El Mabsout

## In one minute

1. **The driver books on a map.** They scan the QR code, pick a place, and book for now or for a half hour, today or on another day. The first time they type their car and plate and agree to be photographed (for everyone in the car); after that a booking is two taps. No app to download.
2. **Up to three photographers accept.** They see the car's colour and model, the time and the place, and the plate once they accept. The driver can share their live location for 15 minutes, 30 minutes or an hour, so they find the car on a map.
3. **They shoot the climb and send the photos from their phone.** The driver picks from all of them. Location data is stripped on the phone.
4. **The app keeps only the driver's car.** It finds the car by its plate and erases every other car. If it can't tell which car is theirs, it erases nothing: the driver gets the photo as it was taken and is told why. It never guesses.
5. **The driver buys the photo.** AED 25 a photo, AED 20 to the photographer who took it. Payments run in Stripe **test mode**: no money moves.
6. **They come back.** Photos stay in an album, and the next booking is ready in two taps. Besides Tal Moreeb the map has four places in Al Dhafra and Abu Dhabi: the Dune desert road, Dhafeer Fort, the Tropic of Cancer sign and the Emirates National Auto Museum. Photographers choose where they can work.

<p>
<img src="docs/deck/img/screen-hotspots.png" width="200" alt="Driver: the map with five places to book a photographer">
<img src="docs/img/screen-booking.png" width="200" alt="Driver: the booking, step by step, with the photographer's name">
<img src="docs/deck/img/screen-duty.png" width="200" alt="Photographer: on duty, a photo sold, AED 20 earned">
<img src="docs/img/screen-photo.jpg" width="200" alt="Driver: a bought photo, ready to download and share">
</p>

| As shot | What the driver gets |
|---|---|
| <img src="docs/deck/img/own-before.jpg" width="400" alt="An orange Jeep and a white Lexus on Tal Moreeb, as shot"> | <img src="docs/deck/img/own-after.jpg" width="400" alt="Only the white Lexus, the Jeep and its shadow erased"> |

## Try it

| Who | Page | What to do |
|---|---|---|
| Driver | `/driver` (the QR sign is at `/qr`) | Sign up, pick a place, book for now with a made-up plate |
| Photographer | `/photographer` | Sign up, turn on "On duty", accept the job, add photos |
| Both, on one phone | Settings, "Switch to photographer" | Book, switch, accept your own booking and send the photos |
| Anyone | `/demo` | A guided walkthrough with sample photos. Nothing is saved |
| Anyone | `/privacy` | What is kept, for how long, and why, in plain words |


## Submission

| | |
|---|---|
| Pitch deck | [docs/deck/deck.html](docs/deck/deck.html) (10 slides for the pitch and 5 for questions, works offline; open `present.html` to present) and [docs/deck.pdf](docs/deck.pdf) |
| Videos | [docs/deck/video/moreeb-shots-demo.mp4](docs/deck/video/moreeb-shots-demo.mp4) (44 s, plays on slide 5, shows the app as it is now), [docs/demo.mp4](docs/demo.mp4) and [docs/demo-final.mp4](docs/demo-final.mp4). How they were made: [docs/demo-video.md](docs/demo-video.md), credits: [docs/credits.md](docs/credits.md) |
| Testing proof | [docs/testing.md](docs/testing.md) and [docs/testing-anonymous.csv](docs/testing-anonymous.csv): one row per tester outside the team, with no names, emails or plates. Rebuilt from the live database with `npm run proof` |
| Tester guide (December, before the new design) | [docs/tester-guide-driver.png](docs/tester-guide-driver.png) |
| What exists already | [docs/what-exists.md](docs/what-exists.md) |
| AI tools used | [docs/ai-tools.md](docs/ai-tools.md) |

## Privacy (UAE Decree-Law 34/2021 Art. 44; PDPL 45/2021)

- **Consent before any photo.** Every booking records the driver's agreement with its time. Photos are refused without it, and from anyone but the photographers who accepted.
- **Plates** are used only to recognise the driver's car. The plate is shown only to the photographers who accepted, three at most, until they have sent their photos. It is kept in its own record and deleted 3 days after the day of the booking. Photos are found by booking, never by plate.
- **Live location** is on only while the driver shares it, for an hour at most, and only the photographers who accepted see it. Only the latest point is kept, and it is deleted when sharing ends.
- **Location data removed** from every photo. Shared photos carry no name, location or plate (the driver can hide their plate).
- **Private storage.** Full photos open only after a confirmed payment. Unbought photos are deleted after 24 hours.
- **Sign-ups** (name, email, consent) are kept in the test database for the beta and never committed to this repository.

## How the car is picked and the others erased (`worker/`, `.github/workflows/erase.yml`)

A watcher on GitHub Actions checks every few seconds for new photos and starts as soon as the photographer's last photo of a batch is in. On the live site one photo was ready 18 to 27 seconds after upload and four photos 38 to 45 seconds (23 Dec). If a watcher stops halfway, the next one picks the same photos up; nothing is lost. For each photo:

1. **Mask R-CNN** (torchvision, BSD-3) finds every vehicle and its outline. A weaker detection still counts when a number plate sits on it, which catches toy cars.
2. **Plates are read on our own runner** from large, sharpened cut-outs (open-image-models plate detector, fast-plate-ocr, both MIT). A car is kept only if exactly one vehicle carries the driver's plate.
3. When the plate can't be read, **Claude** (Anthropic API) is asked, first by plate, then by comparing with the driver's other shots. If Claude can't be reached, nothing is erased and the driver gets the photo as taken.
4. Every other vehicle and the shadow it throws is erased with **LaMa** (Apache-2.0). A car park far behind the climb is left as it is.

On 27 of our own photos from Tal Moreeb, run through the live app with made-up plates, it picked 19 cars right, none wrong, and wasn't sure in 8 (since 26 Dec the driver gets those as taken): [docs/own-photos-test.md](docs/own-photos-test.md) has every photo, the bad ones included. In the same run, 16 openly licensed photos it had never seen gave 9 right, none wrong and 7 held, and 10 toy car photos 9 right, none wrong and 1 held; both sets are on the `match-test` branch.

**Drone shots** of many cars can be uploaded at once, on the Jobs page: each one is filed under the driver whose plate is in it, and deleted if no plate matches. A booking for a later day never takes today's shots.

## Run it

```bash
npm install
# .env.local needs BLOB_READ_WRITE_TOKEN (Vercel Blob), DATABASE_URL (Neon), ADMIN_PASSWORD (/admin)
# and Stripe test keys. With the project linked, `npx vercel env pull .env.local` fetches them.
npm run dev          # http://localhost:3000
npm test             # automatic tests: bookings and their times, test-mode payments, plate hiding, 24-hour expiry, Arabic on every screen
npm run stage-check  # demo-day check of the live site, PASS or FAIL per step with times
node --env-file=.env.local scripts/cases.mjs  # cancelling, four photographers for three places, live location, other days, drone photos, the test card
npm run proof        # rewrites docs/testing.md and docs/testing-anonymous.csv from the database
```

Open any page with `?t=internal` once on a team phone so its activity is left out of the test results.

## Stack

Next.js 16 (App Router, TypeScript, Tailwind CSS 4) on Vercel · Vercel Blob (private) · Neon Postgres · Stripe (test mode) · GitHub Actions for the erase job · Archivo and Alexandria fonts (OFL, kept in the repo).

## Credits

The photos of Tal Moreeb in the app, the deck and the demo video are our own, taken in December 2026, with plates and other details covered. The slide 5 video was filmed by us in the desert on 24 December 2026, not at Tal Moreeb. Everything else is listed in [docs/credits.md](docs/credits.md).

All code in this repository was written during the hackathon, from 9 December 2026. Claude (Anthropic) wrote and ran the code with the team; see [docs/ai-tools.md](docs/ai-tools.md).
