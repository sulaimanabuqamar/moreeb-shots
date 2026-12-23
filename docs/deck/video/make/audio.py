# Voice-over placed on the video's timeline, soft music under it, light tap and shutter sounds; loudness evened, no peaks.
# Usage: python3 audio.py timeline.json taps(comma seconds) shutters(comma seconds) out.m4a
import json, os, subprocess, sys
tl = json.load(open(sys.argv[1])); taps = [float(x) for x in sys.argv[2].split(",") if x]; shut = [float(x) for x in sys.argv[3].split(",") if x]; OUT = sys.argv[4]
VO = os.environ.get("VOICE", "voiceover-closing.mp3")  # our recorded voice-over
SEGS = [(0.65, 3.95), (4.60, 7.10), (7.75, 10.75), (12.50, 16.50), (16.80, 18.10), (19.05, 24.55), (26.75, 27.95), (28.40, 30.05),
        (34.70, 36.05), (36.55, 41.70), (43.76, 45.10), (45.90, 50.85), (53.70, 56.65), (56.90, 60.85), (61.35, 67.30)]
T = tl["TOTAL"]; S = tl["S"]
# sounds made here: a soft tap and a camera shutter
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "aevalsrc='0.5*sin(2*PI*1800*t)*exp(-t*90)':s=48000:d=0.08", "tap.wav"], check=True)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i",
                "aevalsrc='0.6*(random(0)-0.5)*2*(exp(-t*60)*lt(t,0.05)+exp(-(t-0.09)*45)*gt(t,0.09))':s=48000:d=0.2", "-af", "highpass=f=900,lowpass=f=7000", "shutter.wav"], check=True)
# music: a slow, quiet chord pad (made here, no licence needed), fading in and out
chords = [(146.83, 220.0, 293.66, 369.99), (123.47, 185.0, 246.94, 293.66), (130.81, 196.0, 261.63, 329.63), (110.0, 164.81, 220.0, 277.18)]
expr = "+".join(f"0.05*sin(2*PI*{f}*t)*between(mod(t,16),{4*i},{4*i+4})" for i, ch in enumerate(chords) for f in ch)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"aevalsrc='{expr}':s=48000:d={T}",
                "-af", f"lowpass=f=1200,aecho=0.8:0.7:120|240:0.3|0.2,volume=0.55,afade=t=in:d=1.5,afade=t=out:st={T-2.0}:d=2.0", "music.wav"], check=True)
inputs = ["-i", VO, "-i", "music.wav"] + sum([["-i", "tap.wav"] for _ in taps], []) + sum([["-i", "shutter.wav"] for _ in shut], [])
f = []; labels = []
for k, ((a, b), s) in enumerate(zip(SEGS, S)):
    f.append(f"[0:a]atrim={a}:{b},asetpts=PTS-STARTPTS,afade=t=in:d=0.03,afade=t=out:st={b-a-0.05}:d=0.05,adelay={int(s*1000)}|{int(s*1000)}[v{k}]"); labels.append(f"[v{k}]")
f.append("".join(labels) + f"amix=inputs={len(labels)}:normalize=0,apad=whole_dur={T},asplit=2[vo][vo2]")
f.append("[1:a]volume=1.0[mus]")
fx = []
for j, t in enumerate(taps): f.append(f"[{2+j}:a]volume=0.35,adelay={int(t*1000)}|{int(t*1000)}[t{j}]"); fx.append(f"[t{j}]")
for j, t in enumerate(shut): f.append(f"[{2+len(taps)+j}:a]volume=0.5,adelay={int(t*1000)}|{int(t*1000)}[s{j}]"); fx.append(f"[s{j}]")
f.append("[mus][vo]sidechaincompress=threshold=0.05:ratio=6:attack=20:release=400[duck]")
f.append("[duck][vo2]" + "".join(fx) + f"amix=inputs={2+len(fx)}:normalize=0,atrim=0:{T},loudnorm=I=-16:TP=-2:LRA=9,volume=-1.5dB,alimiter=limit=0.7:level=disabled[out]")
subprocess.run(["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", ";".join(f), "-map", "[out]", "-ar", "48000", "-c:a", "aac", "-b:a", "192k", OUT], check=True)
r = subprocess.run(["ffmpeg", "-i", OUT, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
print([l.strip() for l in r.splitlines() if l.strip().startswith(("I:", "Peak:", "LRA:"))][-3:])
