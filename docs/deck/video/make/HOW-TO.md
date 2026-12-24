# Slide 4 video: how it is made

`moreeb-shots-demo.mp4` (1920x1080, 25 fps, 44 s) is filmed footage with the app on one phone at the right. No voice-over and no
AI-made scenes: you hear only what the actors say. It starts and ends on white, so slides 3 and 5 join without a flash.

- **Footage**: 8 clips we acted and filmed ourselves on 24 December 2026, `MVI_0851.MP4` to `MVI_0869.MP4`. They are not in the repo.
  The front plate of the car is blurred (`plate` in `render.py`).
- **App screens**: one run of the app, two phones in WebKit (Safari's engine) at iPhone 15 size, filmed by `record-app.mjs`:
  book, accept, send 3 photos, buy in Stripe test mode, "AED 20 to you". Our own photos of the car, with a made-up plate
  (Dubai G 47213), which is also the plate in the app.
- **The card, double-click and face check**: drawn in `wallet.py`, because a test browser has no wallet. The card says "Test card"
  and "No money moves". Apple Pay itself was tested start to finish on an iPhone on 23 December, in test mode.
- **Sound**: the actors' voices with the wind taken down (`gate.py`), and a soft chord pad, shutter clicks and the car's engine (`sound.py`).

## Make it again

`cut.py` holds everything that can change: the shots, the spoken lines with their captions, what the phone shows and when it is tapped.
Work in a folder outside the repo, with these files, `archivo.ttf` (Archivo, variable) and a folder `clips` with the 8 clips.

```bash
mkdir -p a48 lines rec
for c in 0851 0854 0857 0859 0861 0863 0868 0869; do ffmpeg -i clips/MVI_$c.MP4 -ac 1 -ar 48000 a48/$c.wav; done
python3 gate.py                         # cleaned voices, into lines/
node record-app.mjs rec a.jpg b.jpg c.jpg   # from the repo's folder; films the app into rec/ (D.json, P.json, marks.json, frames)
python3 sound.py                        # mix.m4a
python3 render.py video.mp4             # about 2 minutes
ffmpeg -i video.mp4 -i mix.m4a -map 0:v -map 1:a -c copy -movflags +faststart moreeb-shots-demo.mp4
```

If the length changes, the times from slide 5 on in the script move by the same amount.
