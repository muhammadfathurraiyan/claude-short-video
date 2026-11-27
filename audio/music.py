# Original score for the Trojan-horse short, composed and synthesized here (Bb major, 120 bpm: one quarter note =
# one footfall on the 2 steps/s grid). Sections follow the picture: tense drone hook cut by the white flash |
# aerial establishing pad | build percussion locked to the hammer hits | sail-away wonder | caution (sparse pizz) |
# drag strain, chromatic climb, dead stop as the trapdoor opens | dark dusk reveal | the army pours in (full march) |
# reflective trust section | wry music-box for the key | sparse gate-from-within | quiet dig site | wry ending.
import numpy as np
from dsp import SR, ns, rng, pan, place, fades, dbg, make_ir, convolve_st, integrated, lp, hp
import instruments as I
import timeline as T

N = ns(T.DUR)
Q = 0.5  # quarter note (s)

# theme A: (bar, beat, length in quarters, midi)  - whistle / fife register
THEME = [
    (1, 0, 1, 82), (1, 1, .75, 82), (1, 1.75, .25, 84), (1, 2, 1, 86), (1, 3, 1, 82),
    (2, 0, 1, 77), (2, 1, .5, 79), (2, 1.5, .5, 81), (2, 2, 1, 82), (2, 3.5, .5, 77),
    (3, 0, .75, 79), (3, .75, .25, 81), (3, 1, .5, 82), (3, 1.5, .5, 79), (3, 2, 1, 87), (3, 3, .5, 86), (3, 3.5, .5, 84),
    (4, 0, 2, 84), (4, 3.5, .5, 77),
    (5, 0, 1, 82), (5, 1, .75, 82), (5, 1.75, .25, 84), (5, 2, 1, 86), (5, 3, 1, 89),
    (6, 0, .5, 87), (6, .5, .5, 86), (6, 1, .5, 84), (6, 1.5, .5, 82), (6, 2, 1, 81), (6, 3, .5, 82), (6, 3.5, .5, 84),
    (7, 0, .75, 86), (7, .75, .25, 84), (7, 1, .5, 82), (7, 1.5, .5, 81), (7, 2, 1, 79), (7, 3, 1, 84),
    (8, 0, 1, 82), (8, 1, .5, 77), (8, 1.5, .5, 74), (8, 2, 1, 70),
]
PICKUP3 = [(0, 2.5, .5, 74), (0, 3, .5, 75), (0, 3.5, .5, 77)]
CHB = {1: ["Bb"] * 4, 2: ["F", "F", "Bb", "Bb"], 3: ["Cm", "Cm", "Eb", "Eb"], 4: ["F7"] * 4, 5: ["Bb"] * 4,
       6: ["Eb", "Eb", "F", "F"], 7: ["Gm", "Gm", "Cm", "F7"], 8: ["Bb"] * 4}
CH = {
    "Bb": dict(oom=(34, 41), pah=[53, 58, 62], hi=[58, 62, 65]),
    "F": dict(oom=(41, 36), pah=[53, 57, 60], hi=[57, 60, 65]),
    "F7": dict(oom=(41, 36), pah=[51, 57, 60], hi=[57, 60, 63]),
    "Cm": dict(oom=(36, 43), pah=[55, 60, 63], hi=[60, 63, 67]),
    "Eb": dict(oom=(39, 46), pah=[55, 58, 63], hi=[58, 63, 67]),
    "Gm": dict(oom=(43, 38), pah=[55, 58, 62], hi=[58, 62, 67]),
    "F#o7": dict(oom=(42, 42), pah=[54, 57, 60, 63], hi=[57, 60, 63]),
    "G#o7": dict(oom=(44, 44), pah=[56, 59, 62, 65], hi=[59, 62, 65]),
}
F = I.m2f

# where each section of the music sits (used for the cue sheet and the level automation)
S = lambda i: T.shot_t(i)
SECTIONS = [
    ("hook", 0.0, T.FLASH), ("aerial", T.FLASH, S(3)[0]), ("build", S(3)[0], S(4)[0]), ("sail", S(4)[0], S(5)[0]),
    ("caution", S(5)[0], S(6)[0]), ("drag", S(6)[0], T.DOOR_T - 0.05), ("reveal", T.DOOR_T, S(8)[0]),
    ("pour", S(8)[0], S(9)[0]), ("trust", S(9)[0], S(10)[0]), ("key", S(10)[0], S(11)[0]),
    ("gatein", S(11)[0], S(12)[0]), ("dig", S(12)[0], S(13)[0]), ("ending", S(13)[0], T.DUR),
]


def swingb(b):
    fl = np.floor(b)
    fr_ = b - fl
    return fl + (2 / 3 if fr_ in (0.5, 0.75) else (1 / 3 if fr_ == 0.25 else fr_))


def theme(t_bar1, bars=range(1, 9), transpose=0, pickup=False, swing=False, late=0.0):
    ev = []
    for (b, beat, d, m) in THEME + (PICKUP3 if pickup else []):
        if b == 0 and not pickup:
            continue
        if b != 0 and b not in bars:
            continue
        bb = swingb(beat) if swing else beat
        ev.append((t_bar1 + (b - 1) * 4 * Q + bb * Q + late, d * Q, m + transpose))
    return sorted(ev)


class Band:
    def __init__(self):
        self.tr = {}
        self.send = {}
        self.cues = []

    def track(self, name, send):
        if name not in self.tr:
            self.tr[name] = np.zeros((2, N))
            self.send[name] = send
        return self.tr[name]

    def add(self, name, x, t, p=0.0, g=1.0, send=0.15):
        buf = self.track(name, send)
        place(buf, pan(x, p) if np.ndim(x) == 1 else x, t, g)


R = rng(7)


def _r():
    return rng(int(R.integers(1 << 30)))


def oompah(b, t_bar, chords, vel=0.6, every=True, pah_vel=0.4, bounce=False, pah=True):
    """tuba on the beats (root/fifth alternating) + after-beat horns on the &s; bounce = octave eighths"""
    for beat in range(4):
        c = CH[chords[beat]]
        t = t_bar + beat * Q
        if bounce:
            lo = c["oom"][0] if c["oom"][0] >= 36 else c["oom"][0] + 12
            b.add("tuba", I.brass(F(lo), 0.2, vel, _r(), "tuba", scoop=-30), t, -0.1)
            b.add("tuba", I.brass(F(lo + 12), 0.16, vel * 0.85, _r(), "tuba", scoop=-45), t + Q / 2, -0.1)
        elif every or beat in (0, 2):
            m = c["oom"][beat % 2] if every else c["oom"][0 if beat == 0 else 1]
            b.add("tuba", I.brass(F(m), 0.3, vel * (1.0 if beat in (0, 2) else 0.88), _r(), "tuba"), t, -0.1)
        if pah:
            if every:
                for k, m in enumerate(c["pah"]):
                    b.add("pah", I.brass(F(m), 0.15, pah_vel, _r(), "horn", scoop=-12), t + Q / 2 + 0.004 * k, 0.32 - 0.12 * k)
            elif beat in (1, 3):
                for k, m in enumerate(c["pah"]):
                    b.add("pah", I.brass(F(m), 0.17, pah_vel, _r(), "horn", scoop=-12), t + 0.004 * k, 0.32 - 0.12 * k)


SN = {
    "light": [1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 1, 1],
    "march": [3, 0, 1, 1, 2, 0, 1, 0, 3, 0, 1, 1, 2, 0, 1, 0],
    "drive": [2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1],
}


def snare_bar(b, t_bar, pat, vel, steps=range(16), cres=0.0):
    for s in steps:
        v = SN[pat][s]
        if not v:
            continue
        t = t_bar + s * Q / 4
        vv = vel * (1 + cres * s / 16) * {1: 0.5, 2: 0.9, 3: 0.95}[v] * R.uniform(0.93, 1.05)
        if v == 3:
            b.add("snare", I.snare(vv * 0.4, _r()), t - 0.026, 0.05)
        b.add("snare", I.snare(vv, _r()), t + R.normal(0, 0.002), 0.05)


def roll(b, t0, t1, v0, v1, accent=None, at=None):
    for t, v in I.snare_roll(t0, t1, v0, v1, _r()):
        b.add("snare", I.snare(v, _r(), dur=0.14, buzz=True), t, 0.05)
    if accent:
        at = t1 if at is None else at
        b.add("snare", I.snare(accent * 0.4, _r()), at - 0.026, 0.05)
        b.add("snare", I.snare(accent, _r()), at, 0.05)


def melody(b, name, notes, vel, transpose=0, fn="glock", p=0.0, gate=0.9):
    for (t, d, m) in notes:
        m = m + transpose
        if fn == "glock":
            x = I.glock(F(m), vel * R.uniform(0.92, 1.05), _r())
        elif fn == "fife":
            x = I.fife(F(m), d * gate, vel * R.uniform(0.94, 1.04), _r())
        elif fn == "vibes":
            x = I.vibes(F(m), vel * R.uniform(0.92, 1.05), _r(), dur=max(1.2, d + 0.8), damp=d + 0.35)
        elif fn == "musicbox":
            x = I.musicbox(F(m), vel * R.uniform(0.92, 1.05), _r())
        b.add(name, x, t, p)


def chorus(b, name, notes, voices, seed, joins=None, falters=None, spread=0.75, vel=1.0, solo_gain=1.0):
    """several soldiers whistling the same tune: own detune, timing, vibrato, breath and place"""
    rr = rng(seed)
    for v in range(voices):
        rv = rng(seed * 101 + v)
        nv = [(t, d, m, vel * rv.uniform(0.85, 1.0)) for (t, d, m) in notes if joins is None or t >= joins[v] - 1e-6]
        if not nv:
            continue
        fal = (falters[v], -rv.uniform(1.2, 3.2)) if falters else None
        t0, y = I.whistle(nv, rv, detune=rv.uniform(-11, 11) if v else 0.0, jit=0.010, lag=rv.uniform(0, 0.022) if v else 0.0,
                          vib_rate=rv.uniform(5.0, 6.6), vib_depth=rv.uniform(10, 22), breath=rv.uniform(0.04, 0.07), falter=fal)
        g = (solo_gain if v == 0 else rv.uniform(0.45, 0.8))
        p = 0.0 if v == 0 else spread * rr.uniform(-1, 1)
        if v:  # the rest are further away: a little duller
            y = lp(y, rv.uniform(5000, 9000), 1)
        b.add(name, y, t0, p, g)


def build():
    b = Band()
    for name, send in [("whistle", 0.0), ("fife", 0.16), ("glock", 0.22), ("tuba", 0.10), ("pah", 0.18), ("snare", 0.13),
                       ("cymbal", 0.16), ("stab", 0.16), ("timpani", 0.18), ("pad", 0.25), ("vibes", 0.26), ("musicbox", 0.26),
                       ("pluck", 0.18), ("brush", 0.12), ("triangle", 0.25)]:
        b.track(name, send)

    # ============ HOOK 0 - 3.73: tense drone under the close-up, cut by the white flash, button ON the flash
    b.add("pad", I.pad([F(m) for m in [34, 43, 46, 50]], 3.6, 0.5, _r(), att=0.8, rel=0.3, trem=None), 0.0, 0.0)
    b.add("tuba", I.brass(F(34), 3.5, 0.4, _r(), "soft", scoop=-10), 0.0, -0.1)
    hfrag = theme(0.6, bars=[1], transpose=-12)
    melody(b, "glock", [n for n in hfrag if n[0] < 4.3], 0.3, 0, "glock", -0.35)
    for k in range(6):
        b.add("glock", I.glock(F(94 + k % 3), 0.14 + 0.02 * k, _r(), dur=0.5), 3.2 + k * 0.19, -0.35)
    roll(b, 3.5, 4.35, 0.2, 0.6)
    b.cues.append((0.0, "hook: low Gm drone + ticking glock + snare roll into the flash"))
    hook_cut = np.ones(N)
    a, z = ns(T.FLASH - 0.03), ns(T.FLASH + 0.015)
    hook_cut[a:z] = np.linspace(1, 0, z - a)
    hook_cut[z:] = 0
    for k in b.tr:
        b.tr[k] *= hook_cut[None, :]
    for m in [46, 53, 58, 62, 65]:
        b.add("stab", I.brass(F(m), 0.2, 0.8, _r(), "stab", scoop=-15), T.FLASH, (m - 56) / 20)
    b.add("tuba", I.brass(F(34), 0.25, 0.8, _r(), "tuba"), T.FLASH, -0.1)
    b.add("glock", I.glock(F(94), 0.6, _r()), T.FLASH, -0.35)
    b.add("cymbal", I.cymbal(0.4, _r(), dur=1.2), T.FLASH, 0.0)
    b.cues.append((T.FLASH, "Bb button + light clash exactly on the white flash (frame 112)"))

    # ============ AERIAL 3.73 - 7.9: warm establishing pad, soft fife statement of theme A1
    a12 = theme(4.5, bars=[1, 2])
    a12 = [n for n in a12 if n[0] < 8.9]
    melody(b, "fife", a12, 0.34, 0, "fife", 0.25)
    for (ta, tb_, ms) in [(4.3, 6.5, [34, 46, 58, 62]), (6.5, 8.9, [34, 46, 57, 60])]:
        b.add("pad", I.pad([F(m) for m in ms], tb_ - ta, 0.5, _r(), att=0.5, rel=0.6), ta, 0.0)
        b.add("tuba", I.brass(F(ms[0]), tb_ - ta - 0.1, 0.3, _r(), "soft", scoop=-8), ta + 0.05, -0.1)
    b.cues.append((4.4, "aerial: warm Bb pad, soft fife theme, tuba roots - the whole plain at peace"))

    # ============ BUILD 7.9 - 12.87: percussion on the hammer beats (tuba eighths chug + snare + stabs/timpani)
    for tb_ in np.arange(9.0, 13.9, 2.0):
        oompah(b, float(tb_), ["F7"] * 4, 0.5, False, 0.3)
        snare_bar(b, float(tb_), "drive", 0.4, steps=range(8))
    stabs = [(T.HITS[0], [46, 53, 58, 62], 46, 0.6), (T.HITS[1], [41, 53, 57, 60], 41, 0.65),
             (T.HITS[2], [46, 53, 58, 62], 46, 0.68), (T.HITS[3], [46, 53, 58, 62, 65, 70], 46, 0.75)]
    for k, (th, ms, tm, v) in enumerate(stabs):
        for m in ms:
            b.add("stab", I.brass(F(m), 0.18, v, _r(), "stab", scoop=-12), th, (m - 56) / 22)
        b.add("timpani", I.timpani(F(tm), v, _r()), th, -0.1)
        if k == 3:
            b.add("cymbal", I.cymbal(0.3, _r(), dur=1.2), th, 0.0)
    b.cues.append((8.97, "build: chugging F7 tuba eighths + drive snare; brass stab + timpani on each hammer blow (9.98/10.53/11.09/12.25)"))

    # ============ SAIL 12.87 - 17.57: wonder - pad Bb-Eb, vibes arpeggio, glock sparkles
    chords = [(14.35, 16.6, [34, 46, 58, 62, 65]), (16.6, 19.1, [39, 51, 58, 63, 67])]
    for (ta, tb_, ms) in chords:
        b.add("pad", I.pad([F(m) for m in ms], tb_ - ta, 0.5, _r(), att=0.6, rel=0.8), ta, 0.0)
    arp = [46, 53, 58, 62, 65, 62, 58, 53, 46, 53, 58, 62, 65, 70, 65, 62]
    for k, m in enumerate(arp):
        b.add("vibes", I.vibes(F(m), 0.3, _r(), dur=1.2, damp=0.5, trem_depth=0.15), 14.5 + k * 0.25, -0.2)
    for tm, m in [(15.0, 89), (17.0, 86), (18.0, 82)]:
        b.add("glock", I.glock(F(m), 0.4, _r()), tm, 0.25)
    b.cues.append((14.23, "sail: wonder pad Bb -> Eb, vibes arpeggio (2/s), glock sparkles - the sea, the fleet away"))

    # ============ CAUTION 17.57 - 22.87: sparse pizz + one nervous whistle that falter-dies before the warning
    walk = [34, 38, 34, 41, 34, 38, 34, 39, 34, 38, 34, 41]
    for k, m in enumerate(walk):
        b.add("pluck", I.pluck(F(m), 0.5, _r(), dur=0.7), 19.3 + k * Q, -0.05)
    wn = [(21.1, Q, 82), (21.6, Q * 0.75, 82), (21.975, Q * 0.25, 84), (22.1, Q, 86), (22.6, Q, 81), (23.1, Q, 79)]
    chorus(b, "whistle", wn, 1, 22, vel=0.55, solo_gain=0.7, falters=[23.3])
    b.cues.append((19.13, "caution: pizzicato bass alone; a lone whistler tries the theme and it droops dead (23.3)"))

    # ============ DRAG 22.87 - 31.9: strain - low pedal, snare drive, chromatic climb, DEAD STOP at the trapdoor
    oompah(b, 25.1, ["F7"] * 4, 0.62, True, 0.45)
    snare_bar(b, 25.1, "march", 0.5, steps=range(8))
    snare_bar(b, 26.1, "drive", 0.55, steps=range(16), cres=0.3)
    snare_bar(b, 28.1, "drive", 0.62, steps=range(16), cres=0.5)
    climb = [("F7", 29.1), ("F#o7", 30.1), ("Gm", 31.1), ("G#o7", 32.1)]
    for i, (c, t) in enumerate(climb):
        m = CH[c]["oom"][0]
        for k in range(4):
            b.add("tuba", I.brass(F(m), 0.2, 0.6 + 0.05 * i, _r(), "tuba"), t + k * 0.25, -0.1)
        for k, mm in enumerate(CH[c]["pah"]):
            b.add("pah", I.brass(F(mm), 0.14, 0.45 + 0.05 * i, _r(), "horn"), t + 0.25 + 0.004 * k, 0.32 - 0.12 * k)
        for k in range(4):
            b.add("glock", I.glock(F(96 + i), 0.2 + 0.04 * i, _r(), dur=0.5), t + k * Q / 4, -0.35)
    snare_bar(b, 32.3, "drive", 0.66, steps=range(8), cres=0.6)
    roll(b, 33.4, 34.38, 0.5, 1.0)
    stop = np.ones(N)
    a = ns(34.42)
    stop[a:a + ns(0.012)] = np.linspace(1, 0, ns(0.012))
    stop[a + ns(0.012):] = 0
    for k in b.tr:
        b.tr[k] *= stop[None, :]
    b.cues.append((29.1, "drag: F7 pedal + snare drive crescendo as the ropes take the strain"))
    b.cues.append((29.1, "chromatic climb F7 - F#dim7 - Gm - G#dim7, glock ticking 16ths, snare roll"))
    b.cues.append((34.42, "DEAD STOP as the trapdoor groans open - silence through the dusk reveal"))

    # ============ REVEAL 31.95 - 36.37: dark Gm pad, sparse vibes, timpani accent on the gate impact (35.45)
    chords = [(35.0, 37.3, [34, 43, 46, 50]), (37.3, 39.2, [44, 44, 56, 59])]
    for (ta, tb_, ms) in chords:
        b.add("pad", I.pad([F(m) for m in ms], tb_ - ta, 0.45, _r(), att=1.0, rel=0.6, trem=None), ta, 0.0)
    for tm, m in [(35.4, 82), (36.4, 86), (37.8, 87)]:
        b.add("vibes", I.vibes(F(m), 0.35, _r(), dur=1.6, damp=0.9, trem_depth=0.2), tm, -0.25)
    for m in [44, 51, 56, 59, 62]:
        b.add("stab", I.brass(F(m), 0.22, 0.6, _r(), "stab", scoop=-12), T.GATE_KICK, (m - 56) / 22)
    b.add("timpani", I.timpani(F(44), 0.7, _r()), T.GATE_KICK, -0.1)
    b.cues.append((34.8, "dark dusk: Gm pad out of silence, sparse vibes - the soldiers climb out"))
    b.cues.append((38.35, "gate impact: dark brass stab + timpani, then the music breathes"))

    # ============ POUR 36.37 - 41.37: full march, theme A3-A6, bouncing tuba = the army's boots
    a38 = theme(39.7, bars=range(3, 7))
    a38 = [n for n in a38 if n[0] < 45.6]
    melody(b, "glock", a38, 0.5, 12, "glock", -0.35)
    melody(b, "fife", a38, 0.5, 0, "fife", 0.25)
    b.add("cymbal", I.cymbal(0.42, _r()), 39.7, 0.0)
    for bar in range(3, 7):
        tb_ = 39.7 + (bar - 3) * 2
        if tb_ > 45.5:
            break
        oompah(b, tb_, CHB[bar], 0.66, True, 0.46, bounce=tb_ >= 41.5)
        snare_bar(b, tb_, "march", 0.58)
    b.cues.append((39.27, "the pour: full band theme A3-A6, bouncing tuba octaves = the army's boots through the gate"))

    # ============ TRUST 41.37 - 45.47: warm pad + vibes, the calm moral
    chords = [(45.8, 47.8, [46, 58, 62, 65]), (47.8, 49.7, [41, 57, 60, 63])]
    for (ta, tb_, ms) in chords:
        b.add("pad", I.pad([F(m) for m in ms], tb_ - ta, 0.45, _r(), att=0.6, rel=0.7), ta, 0.0)
        b.add("tuba", I.brass(F(ms[0] - 12 if ms[0] > 40 else ms[0]), tb_ - ta - 0.05, 0.3, _r(), "soft", scoop=-8), ta + 0.05, -0.1)
    for tb_, m in [(46.2, 86), (47.2, 84), (48.2, 82), (49.2, 87)]:
        b.add("vibes", I.vibes(F(m), 0.4, _r(), dur=1.6, damp=0.8, trem_depth=0.12), tb_, -0.25)
    b.cues.append((45.67, "trust: warm half-time pad + soft vibes melody - 'the trick is about trust'"))

    # ============ KEY 45.47 - 51.13: wry music-box over pizzicato, one bar per idea
    kn = [(49.9, Q, 82), (50.4, Q, 86), (50.9, Q, 89), (51.4, Q * 1.5, 94), (52.55, Q, 94), (53.05, Q, 92), (53.55, Q, 89), (54.05, Q * 2, 87),
          (55.1, Q, 82)]
    melody(b, "musicbox", kn, 0.6, 0, "musicbox", 0.2)
    walk = [46, 41, 46, 50, 46, 44, 46, 41, 46, 48]
    for k, m in enumerate(walk):
        b.add("pluck", I.pluck(F(m), 0.55, _r(), dur=0.8), 49.9 + k * Q, -0.05)
    for (t, c) in [(50.7, "Bb"), (52.7, "F"), (54.2, "Bb")]:
        for mm in CH[c]["hi"]:
            b.add("vibes", I.vibes(F(mm), 0.2, _r(), dur=0.9, damp=0.3, trem_depth=0.2), t + 0.02, 0.3)
    b.cues.append((49.83, "the key: wry music-box melody + pizzicato bass - locking every door, carrying the stranger's key"))

    # ============ GATEIN 51.13 - 55.8: sparse - one pad chord, two lone notes, air
    b.add("pad", I.pad([F(m) for m in [46, 58, 62, 65]], 4.6, 0.35, _r(), att=1.4, rel=1.0, trem=None), 55.9, 0.0)
    for tm, m in [(57.0, 82), (59.1, 87)]:
        b.add("musicbox", I.musicbox(F(m), 0.45, _r()), tm, 0.15)
    b.cues.append((55.67, "gate from within: one held pad chord, two lone music-box notes - air and a choice"))

    # ============ DIG 55.8 - 60.93: almost nothing - brushes + two distant vibes notes
    for k in range(8):
        t = 61.1 + k * Q
        b.add("brush", I.brush(0.4 if k % 2 else 0.25, _r(), dur=0.4, swish=True), t, 0.1)
    for tm, m in [(62.9, 82), (64.9, 74)]:
        b.add("vibes", I.vibes(F(m), 0.28, _r(), dur=2.0, damp=1.0, trem_depth=0.15), tm, -0.3)
    b.cues.append((60.7, "the dig: brushes at a walking pulse, two distant vibes notes - millennia later"))

    # ============ ENDING 60.93 - end: wry fragment, final chord rings under 'its greatest story'
    en = theme(66.4, bars=[1], transpose=-5)
    en = [n for n in en if n[0] < 68.8]
    melody(b, "musicbox", en, 0.5, 0, "musicbox", 0.2)
    melody(b, "vibes", en, 0.4, 0, "vibes", -0.25)
    b.add("pluck", I.pluck(F(34), 0.9, _r(), dur=1.2), 66.4, -0.05)
    for mm in [46, 53, 58, 62, 65, 70]:
        b.add("pad", I.pad([F(mm)], 2.6, 0.3, _r(), att=0.5, rel=2.0, trem=None), 68.8, (mm - 58) / 24)
    b.add("triangle", I.triangle(0.22, _r(), dur=1.0), 68.8, 0.3)
    b.cues.append((66.4, "ending: the theme returns wry on music-box + vibes (a fifth down), final Bb chord at 68.8"))
    end = np.ones(N)
    a = ns(T.DUR - 0.25)
    end[a:] = np.linspace(1, 0, N - a) ** 1.5
    for k in b.tr:
        b.tr[k] *= end[None, :]
    return b


TARGET = {  # relative balance inside the band (LU, measured on each track's own active span)
    "whistle": 0.0, "fife": -3.0, "glock": -6.0, "tuba": -2.5, "pah": -7.5, "snare": -5.5, "cymbal": -11.0,
    "stab": -3.0, "timpani": -5.0, "pad": -3.5, "vibes": -2.0, "musicbox": -1.5, "pluck": -4.0, "brush": -13.0, "triangle": -15.0,
}


def render(b, ref=-20.0):
    hall = make_ir(1.5, 7, pre=0.018, hf=1.4)
    yard = make_ir(0.9, 8, pre=0.008, hf=1.8, early=[(0.11, 0.5, -0.4), (0.19, 0.35, 0.5)])
    dry = np.zeros((2, N))
    wet_hall = np.zeros((2, N))
    wet_yard = np.zeros((2, N))
    levels = {}
    for k, x in b.tr.items():
        if not np.any(x):
            continue
        L = integrated(x)
        g = dbg(ref + TARGET.get(k, -6) - L)
        levels[k] = (round(L, 1), round(ref + TARGET.get(k, -6), 1))
        x = x * g
        b.tr[k] = x
        dry += x
        if k == "whistle":
            wet_yard += 0.16 * x
        else:
            wet_hall += b.send[k] * x
    out = dry + 0.7 * convolve_st(wet_hall.mean(0), hall) + 0.8 * convolve_st(wet_yard.mean(0), yard)
    out = hp(out, 30, 2)
    return out, levels
