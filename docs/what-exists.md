# What already exists and how Moreeb Shots differs

Checked 14 Dec 2026. Every service below links to the page we read; we describe only what that page says.

## Similar services

| Service | How people find their photos | Who takes the photos | What it does with other people or cars in the shot |
|---|---|---|---|
| [FindMyShots](https://apps.apple.com/app/id6760175401) (iPhone app, races) | Upload a selfie (face recognition) or type your bib number | Event photographers; the listing does not say who earns | Not mentioned |
| [Kamero](https://www.producthunt.com/products/kamero-ai-ai-event-photo-sharing-2/reviews) (weddings, corporate events) | A selfie (face match); photos can be locked behind a PIN | The event's photographer, under their own brand, uploading straight from the camera | Not mentioned |
| [MarathonFoto](https://www.marathonfoto.com/Home/AboutUs) (running races) | A personal ordering page within days of the race | More than 800 staff photographers | Not mentioned |
| [9pic](https://9pic.ai/use-for/motorsports-track-days/) (track days, karting, motocross) | Search by the number on the car or bike, in the browser, no app | The organiser's photographers | Not mentioned; previews are watermarked |
| Disney PhotoPass (theme parks), as described by [Undercover Tourist](https://www.undercovertourist.com/blog/disneys-photopass-pros-cons/) (Disney's own help pages need JavaScript and could not be read) | The photographer hands you a card with a code, or scans your band or phone; you link the code in the app | Disney's photographers | Not mentioned; photos are watermarked until bought (USD 16.95 a download in that article) |
| [Magic Eraser in Google Photos](https://blog.google/products/photos/magic-eraser/) | Not a photo service: you edit your own photo | You | Suggests people and objects in the background and removes them when you tap |

At Tal Moreeb itself we found no service that sells drivers photos of their own climb. We searched in English and Arabic on 8 Dec and found only press galleries of the Liwa festival. That is the reach of our search, not proof that none exists.

## Where we overlap

- **Finding photos by a number is not new.** Our claim code works like a bib number (FindMyShots, 9pic) or a PhotoPass card code. Searching by a car's number is exactly what 9pic does at track days.
- **Watermarked previews and pay-to-download are standard.** Every photo-sales service above does it.
- **No app to install.** 9pic also works in the browser.
- **Removing other people or cars is not new either.** Magic Eraser does it, but the owner of the photo does it by hand, one photo at a time.

## Where Moreeb Shots is different

- **Consent comes before the photo.** The photographer's upload is refused unless the driver has already agreed and holds a code. In the services above, photographers shoot first and people search afterwards.
- **Other cars are removed before the driver sees the photo.** After upload, our server finds the driver's car by its plate, Claude looks at the photo when the plate can't be read, and LaMa erases every other car. The driver can choose to keep them. A photo where the car can't be picked is held back, never shown. None of the photo services above says it does this.
- **Drone shots are sorted by plate.** A photographer can upload drone shots without codes; each shot goes to the drivers whose plates are in it, and shots with no matching plate are deleted.
- **The photographer is a young person from Al Dhafra with a phone or a drone, not event staff,** and keeps most of each sale (demo split: AED 20 of AED 25).
- **Little is kept.** No names are stored for the photo flow (the beta sign-up is separate); plates are deleted after 3 days; unsold photos after 24 hours.
- **It is built for one place:** cars climbing Tal Moreeb during the Liwa season.

## What this means

The technology is mostly known: number search, watermarks, AI object removal. What is new is putting them together for one local setting: the driver agrees first, gets a photo of only their own car, and a local young photographer earns from it. That combination is the part we have to prove with testers and, later, with sales.
