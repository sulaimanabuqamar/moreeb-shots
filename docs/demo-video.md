# Demo video

[demo.mp4](demo.mp4) — 2 min 3 s, 1080×1920, no sound. Recorded on 14 Dec 2026 from the live app at https://moreeb-shots.abuqamar.dev.

One person on one phone-size screen, as in the tester guide:

1. Opens the app and signs up for the test (made-up name and email).
2. Gets a code with a made-up plate (DUBAI G 47213).
3. Taps "Take the photos myself" and uploads two photos: the car alone, then the same car with a red car behind it.
4. Waits while the erase job runs. The wait is sped up; a clock on screen shows the real time since upload (40 s in this recording).
5. Sees the photo with the red car erased, shown next to the photo as uploaded.
6. Sees the feedback screen, buys the photo (demo, no money moves), downloads it and makes a climb card.
7. Opens the photographer side again and shows the drone upload option.

Notes:
- The demo car photo is the old sample photo `public/demo/suv.jpg` (in the repo until 24 Dec 2026) with its number plate painted over with the made-up number, so no real plate appears. Claude could not read the painted plate with confidence, so the app matched the car in the two-car photo by its look, learned from the photo of the car alone. The caption says so.
- The video was recorded in headless Chrome: the live app runs inside a phone frame on a 1080×1920 page that adds the captions, the tap marks and the before/after panel. Nothing in the app was changed for the recording.
- The recording used a team device (`?t=internal`), so it is not counted as a tester in [testing.md](testing.md).
