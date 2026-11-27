#!/usr/bin/env python3
"""ElevenLabs voice for the Trojan short: one TTS request per sentence (voice Daniel,
steady), 48 kHz stereo 24-bit voice.wav + words.json (proportional word times, gaps counted).
Env: ELEVENLABS_API_KEY (from .env). Free tier: ~1320 chars — script sized to fit."""
import subprocess, json, os, sys, wave
import numpy as np

VOICE_ID = "onwK4e9ZLuTAKqWW03F9"  # Daniel - Steady Broadcaster
MODEL = "eleven_turbo_v2_5"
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
    "So the horse may be history's greatest siege device, or its greatest story.",
]
GAP = [0.55, 0.5, 0.45, 0.45, 0.5, 0.45, 0.45, 0.45, 0.55, 0.5, 0.45, 0.45, 0.5]
sr_out = 48000
OUT = "voice"
os.makedirs(OUT + "/sents", exist_ok=True)

api = None
for line in open(".env"):
    if line.startswith("ELEVENLABS_API_KEY"):
        api = line.strip().split("=", 1)[1]
assert api, "no key in .env"

total_chars = sum(len(s) for s in SENTS)
print(f"chars: {total_chars}")
if total_chars > 1300:
    sys.exit("TOO MANY CHARS for free tier — aborting before spending any")

durs = []
for i, s in enumerate(SENTS):
    mp3 = f"{OUT}/sents/e{i:02d}.mp3"
    if os.path.exists(mp3) and os.path.getsize(mp3) > 1000:
        print(f"s{i:02d} cached")
    else:
        r = subprocess.run([
            "curl", "-s", "--max-time", "60", "-X", "POST",
            f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE_ID}",
            "-H", f"xi-api-key: {api}",
            "-H", "Content-Type: application/json",
            "-d", json.dumps({
                "text": s, "model_id": MODEL,
                "voice_settings": {"stability": 0.55, "similarity_boost": 0.75,
                                   "style": 0.0, "use_speaker_boost": True},
            }),
            "-o", mp3, "-w", "%{http_code}",
        ], capture_output=True, text=True)
        if r.stdout.strip() != "200":
            body = open(mp3, "rb").read()[:300] if os.path.exists(mp3) else b""
            sys.exit(f"s{i:02d} HTTP {r.stdout}: {body}")
    wav = f"{OUT}/sents/e{i:02d}_48.wav"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", mp3,
                    "-ar", str(sr_out), "-ac", "2", "-c:a", "pcm_s24le", wav], check=True)
    with wave.open(wav, "rb") as w:
        assert (w.getnchannels(), w.getsampwidth(), w.getframerate()) == (2, 3, sr_out)
        durs.append(w.getnframes() / sr_out)

speech = sum(durs)
gaps = sum(GAP)
print(f"speech {speech:.2f}s + gaps {gaps:.2f}s = {speech + gaps:.2f}s")
sf = 1.0
if speech + gaps > 69.0:
    sf = (speech + gaps) / 69.0
    print(f"applying atempo {sf:.4f} to fit 69s")

# assemble
chunks = []
words = []
t = 0.0
for i, s in enumerate(SENTS):
    wav = f"{OUT}/sents/e{i:02d}_48.wav"
    if sf != 1.0:
        wav_t = f"{OUT}/sents/e{i:02d}_t.wav"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav,
                        "-filter:a", f"atempo={sf:.4f}", "-c:a", "pcm_s24le", wav_t], check=True)
        wav = wav_t
    with wave.open(wav, "rb") as w:
        d = w.getnframes() / sr_out
        pcm = w.readframes(w.getnframes())
    chunks.append(pcm)
    toks = []
    for x in s.split():
        x = x.strip(".,:?'\"")
        if x and x not in ("—", "-"):
            toks.append(x)
    wdur = d / max(len(toks), 1)
    wt = t
    for tk in toks:
        words.append({"w": tk, "s": round(wt, 3), "e": round(wt + wdur, 3)})
        wt += wdur
    t += d
    if i < len(GAP):
        t += GAP[i]
        chunks.append((np.zeros(int(GAP[i] * sr_out) * 6, dtype=np.uint8)).tobytes())

with wave.open(f"{OUT}/voice.wav", "wb") as w:
    w.setnchannels(2); w.setsampwidth(3); w.setframerate(sr_out)
    for pcm in chunks:
        w.writeframes(pcm)
with open(f"{OUT}/words.json", "w") as f:
    json.dump(words, f, indent=0)
print(f"voice.wav {t:.2f}s, {len(words)} words -> voice/words.json")
