# AI tools used

## To build it

| Tool | What it did |
|---|---|
| **Claude** (Anthropic, Claude Opus 5.5) in a chat that runs commands on the team's Mac (built on Claude Code) | Wrote and ran the code, the database, the erase job and the admin page; deployed to Vercel; ran the end-to-end tests on the live site in a headless browser; made the tester guide image and the demo video; drafted the docs in `docs/`. The commits from 9 to 15 December carry a `Co-Authored-By: Claude Opus 5.5` line. |
| **Claude** (Anthropic) in a separate advisor chat | Turned the team's decisions into written briefs for the build chat and checked the reports that came back. |
| **Claude web search** | Found and read the pages behind [what-exists.md](what-exists.md) and the API price used for the cost figures in `/admin`. |

The team (Sulaiman AbuQamar) made every product decision: what to build, consent rules, the price split, what to keep and delete. Many of them are quoted with their date in the commit messages.

## To make the final video (docs/demo-final.mp4)

| Tool | What it did |
|---|---|
| **Pavo AI** (model Agnes Video 2.5 Flash, free tier) | Generated the story scenes: the dunes, the driver in his car, the photographer at the booth, the shoot and the two men on the dune top. Fictional people and places. |
| **Canva AI** (free draft) | Generated the drone scene. Fictional person and place. |
| **whisper.cpp** (model small.en, MIT) | Found when each phrase is spoken in the team's voice recording, so the subtitles change with the voice. |
| **Claude** (the build chat above) | Recorded the app, cut the video and laid the subtitles over it. |

The voice-over was recorded by the team. The music is "Arabian Cinematic - Middle Eastern Trip" by Sonican, from Pixabay. Credits: [credits.md](credits.md).

## Inside the product

| Tool | Where it runs | What it does |
|---|---|---|
| **Mask R-CNN** (torchvision `maskrcnn_resnet50_fpn_v2`, COCO weights, open source, BSD-3) | The erase job on GitHub Actions (`worker/erase.py`) | Finds every vehicle in a photo (car, motorcycle, bus, truck, score 0.5 or more) and its outline. |
| **open-image-models** (YOLOv9 plate detector) and **fast-plate-ocr**, both open source, MIT | The erase job | Find the number plates and read them on our own runner. A car is kept when exactly one vehicle carries the driver's plate. The same detector finds the plate to blur on shared photos. |
| **Claude Sonnet 5.5** (Anthropic API, model `claude-sonnet-5-5`) | The erase job | Asked only when the plate can't be read on the runner. Looks at the numbered vehicles and says which one is the customer's: first by the number plate the driver gave, then, for angles where the plate can't be read, by comparing it with up to 3 shots where the plate matched (or where it was the only car). Low confidence means the photo is held back, never shown. For drone shots, reads the plates the runner couldn't, to file each shot under the right drivers. Each call's tokens and time are logged; `/admin` shows the cost in AED per photo. |
| **LaMa** (big-lama, open source, Apache-2.0) | The erase job | Erases every vehicle that is not the customer's, with its shadow, and fills in the sand. |

Nothing else in the product uses AI. Watermarks, removing location data and resizing are plain image code in the browser.

The first version (9 Dec 2026) blurred faces and car windows in the browser with two open-source models, face-api (SSD MobileNet) and COCO-SSD. That blur was dropped on 9 Dec by the team's decision. The code is still in `src/lib/imaging.ts`, but nothing calls it.
