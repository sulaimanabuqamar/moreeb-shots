# Slide 4 video: how it is made, and how to swap in filmed footage

`moreeb-shots-demo.mp4` (1920x1080, 30 fps, about 56 s) is built from:

- **App screens**: real runs on the live site, filmed by `scripts/record-demo.mjs` on a GitHub runner
  (Actions > Browser run, script `scripts/record-demo.mjs`, args `out`). Download the `out` artifact.
- **Story scenes**: the AI-made clips from the earlier video (`STORY_VIDEO`), each labelled "AI-generated scene".
- **Voice**: our recorded voice-over (`VOICE`), cut into its sentences; captions in Archivo, timed to it.
- **Sound**: a quiet chord pad and tap and shutter sounds made by `audio.py`; loudness evened, peaks under -3 dB.

```bash
python3 compose.py <out-folder> x          # writes build/video_only.mp4 and build/timeline.json
python3 audio.py build/timeline.json "$(python3 -c 'import json;print(",".join(map(str,json.load(open("build/timeline.json"))["TAPS"])))')" "22.3,22.75" build/audio.m4a
ffmpeg -i build/video_only.mp4 -i build/audio.m4a -map 0:v -map 1:a -c copy -movflags +faststart ../moreeb-shots-demo.mp4
```

**To use filmed footage instead:** the deck plays `docs/deck/video/moreeb-shots-demo.mp4`. Replace that one file
(same name, 1920x1080, starting and ending on white so slides 3 and 5 join without a flash). Nothing else changes.
If the new video is a different length, the script's slide 5 time moves by the same amount.
