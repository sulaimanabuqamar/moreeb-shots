# Slide 4 video: how it is made, and how to swap in filmed footage

`moreeb-shots-demo.mp4` (1920x1080, 30 fps, 54.5 s) is built from:

- **App screens**: one real run on the live site, filmed in WebKit on a Mac at iPhone 15 size (393 pt wide, 3x) by
  `node scripts/record-demo-webkit.mjs <out-folder>`: full-size frames, their times, and `marks.json` with every step.
  The big panel zooms in on the part the voice is talking about (`focus` in `compose.py`); the small phone shows the whole screen.
- **Drone scene**: one upload of 4 of our own photos taken from up the dune, filmed by `node scripts/record-drone-webkit.mjs <out-folder>`. Put its
  video, `marks.json` (as `drone-marks.json`) and first frame time (`first.json`) next to the other recordings.
- **Last screen**: a driver books his next climb, filmed by `node scripts/record-book-webkit.mjs <out-folder>`. Put its video
  (as `book.mp4`) and its marks with the first frame's time (as `book-marks.json`) next to the other recordings.
- **Story scenes**: the AI-made clips from the earlier video (`STORY_VIDEO`), each labelled "AI-generated scene".
- **Voice**: our recorded voice-over (`VOICE`), cut into its sentences; captions in Archivo, timed to it.
- **Sound**: a quiet chord pad and tap and shutter sounds made by `audio.py`; loudness evened, peaks under -3 dB.

```bash
python3 compose.py <out-folder> x          # writes build/video_only.mp4 and build/timeline.json
python3 audio.py build/timeline.json "$(python3 -c 'import json;print(",".join(map(str,json.load(open("build/timeline.json"))["TAPS"])))')" "22.5,23.0" build/audio.m4a
ffmpeg -i build/video_only.mp4 -i build/audio.m4a -map 0:v -map 1:a -c copy -movflags +faststart ../moreeb-shots-demo.mp4
```

**To use filmed footage instead:** the deck plays `docs/deck/video/moreeb-shots-demo.mp4`. Replace that one file
(same name, 1920x1080, starting and ending on white so slides 3 and 5 join without a flash). Nothing else changes.
If the new video is a different length, the script's slide 5 time moves by the same amount.
