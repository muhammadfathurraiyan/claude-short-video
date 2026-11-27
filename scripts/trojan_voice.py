#!/usr/bin/env python3
"""Generate voice for the Trojan short with macOS `say`: one wav per sentence,
measure durations, allocate word times proportionally inside each sentence,
concat with pauses into voice/voice.wav (48 kHz stereo 24-bit), write words.json."""
import subprocess, wave, json, os, sys, math
import numpy as np

SENTS = [
    "The most famous wooden horse in history may never have existed.",
    "But the story says it ended a ten year war, with one very strange gift.",
    "Outside Troy, the Greeks are exhausted, homesick, and running out of patience.",
    "So they build a gigantic wooden horse, leave it by the gates, and sail away.",
    "The Trojans find it. The enemy camp is empty. The war, apparently, is over.",
    "One cautious man warns them: beware of Greeks bearing gifts.",
    "They ignore him. They drag the horse inside, past the walls they spent years defending.",
    "That night, Greek soldiers climb out of the hollow statue, and open the gates.",
    "The returning army pours in. The city falls, in the story, before sunrise.",
    "You see, the trick isn't really about a horse. It's about trust.",
    "Imagine locking every door, then carrying the stranger's key inside, because it looks like a trophy.",
    "A city's strongest wall can't help, if someone chooses to open the gate from within.",
    "The catch? Archaeologists have found ancient Troy, but no proof of a wooden horse.",
    "So the horse may be history's greatest siege device... or its greatest story.",
]
GAP = [0.55, 0.5, 0.45, 0.45, 0.5, 0.45, 0.45, 0.45, 0.55, 0.5, 0.45, 0.45, 0.5]
RATE = int(sys.argv[1]) if len(sys.argv) > 1 else 210
OUT = "voice"
os.makedirs(OUT, exist_ok=True)
tmp = os.path.join(OUT, "sents")
os.makedirs(tmp, exist_ok=True)

durs = []
for i, s in enumerate(SENTS):
    aiff = os.path.join(tmp, f"s{i:02d}.aiff")
    subprocess.run(["say", "-v", "Samantha", "--rate", str(RATE), "-o", aiff, s], check=True)
    d = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "default=nw=1:nk=1", aiff], capture_output=True, text=True, check=True)
    durs.append(float(d.stdout.strip()))

total = sum(durs) + sum(GAP)
print(f"speech {sum(durs):.2f}s + gaps {sum(GAP):.2f}s = {total:.2f}s total")

# words.json + pcm assembly
sr_out = 48000
chunks = []
words = []
t = 0.0
for i, s in enumerate(SENTS):
    aiff = os.path.join(tmp, f"s{i:02d}.aiff")
    aiff48 = os.path.join(tmp, f"s{i:02d}_48.wav")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", aiff,
                    "-ar", str(sr_out), "-ac", "2", "-c:a", "pcm_s24le", aiff48], check=True)
    toks = s.replace(".", " .").replace(",", " ,").replace(":", " :").replace("?", " ?").replace("!", " !").replace("...", " ... ").replace("'", "'").split()
    toks = [x for x in toks if x != "." and x != ","]
    wdur = durs[i] / max(len(toks), 1)
    wt = t
    for wtok in toks:
        if wtok in (":", "?", "..."):
            wt += wdur * 0.5
            continue
        # strip punctuation for the token text
        text = wtok.strip(".,:?'\"")
        if not text:
            wt += wdur * 0.5
            continue
        words.append({"w": text, "s": round(wt, 3), "e": round(wt + wdur, 3)})
        wt += wdur
    with wave.open(aiff48, "rb") as w:
        assert w.getframerate() == sr_out and w.getnchannels() == 2 and w.getsampwidth() == 3, (w.getframerate(), w.getnchannels(), w.getsampwidth())
        pcm = w.readframes(w.getnframes())
    chunks.append((pcm, durs[i]))
    t += durs[i]
    if i < len(GAP):
        t += GAP[i]
        chunks.append((np.zeros(int(GAP[i] * sr_out) * 6, dtype=np.uint8).tobytes(), GAP[i]))

with wave.open(os.path.join(OUT, "voice.wav"), "wb") as w:
    w.setnchannels(2); w.setsampwidth(3); w.setframerate(sr_out)
    for pcm, _ in chunks:
        w.writeframes(pcm)

with open(os.path.join(OUT, "words.json"), "w") as f:
    json.dump(words, f, indent=0)
print(f"voice.wav written: {t + sum(GAP):.2f}s, {len(words)} words -> voice/words.json")
