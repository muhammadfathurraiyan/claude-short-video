# Picture timeline mirrored (read-only) from src/videos/trojan/story.ts so every sound lands on the frame:
# shots with light/crowd, the build hammer hits, the drag (f 943-1018), the trapdoor (doorU from tau 34.8),
# the gate leaves (gateU from GATE_T 37.8), the army's pour (front() from tau 41.5), and the white flash at f132.
# NOTE: matched to the retimed story.ts (voice 70.04 s, TOTAL 2102); re-check story.ts if the picture moves again.
import math
import numpy as np

FPS = 30
TOTAL = 2102
DUR = 3361909 / 48000         # 70.0398 s - the mix is the voice's exact length (voice.wav, 3,361,909 samples @ 48 kHz)
VOICE_N = 3361909             # mix.wav / stems are exactly this long
fr = lambda f: f / FPS

FLASH = fr(132)               # 4-frame white flash after the hook (f132)
HITS = [9.98, 10.53, 11.09, 12.25]  # hammer beats (s) in the build shot
DRAG0, DRAG1 = fr(943), fr(1018)   # 31.43 - 33.93 s: the horse is dragged through the gate
DOOR_T = 34.8                 # the trapdoor starts opening (soldiers climb out)
GATE_T = 37.8                 # the gate leaves start swinging open
GATE_KICK = 38.35             # gate impact kick
POUR0 = 41.5                  # the army starts pouring through the gate (front() moves)
ARMY_ARRIVE = 41.0            # arrival impact kick


def smooth(u):
    u = min(1.0, max(0.0, u))
    return u * u * (3 - 2 * u)


# id: (first frame, end frame, light, crowd)
SHOTS = {
    1: (0, 119, "day", "none"), 2: (119, 269, "day", "none"), 3: (269, 427, "day", "build"),
    4: (427, 574, "day", "none"), 5: (574, 873, "day", "swarm"), 6: (873, 1034, "day", "pull"),
    7: (1034, 1178, "golden", "none"), 8: (1178, 1370, "golden", "pour"), 9: (1370, 1495, "day", "citizens"),
    10: (1495, 1670, "golden", "key"), 11: (1670, 1821, "day", "none"), 12: (1821, 1986, "day", "dig"),
    13: (1986, TOTAL, "day", "dig"),
}
XFADE = {2: 8, 4: 8, 5: 8, 7: 8, 9: 8, 12: 8}


def shot_t(i):
    a, b = SHOTS[i][:2]
    return fr(a), fr(b)


def shot_at(t):
    f = t * FPS
    for i, (a, b, *_r) in SHOTS.items():
        if a <= f < b:
            return i
    return 13


def tau_of(shot, t):
    return t                    # every shot uses plain picture time in this short


def _lin(pts, x):
    return float(np.interp(x, [p[0] for p in pts], [p[1] for p in pts]))


# the dragged horse: outside z -9 -> inside z 15 over the drag (story.ts horseZ), smooth
def horse_z(t):
    return -9 + 24 * smooth((t - DRAG0) / (DRAG1 - DRAG0))


# the army's front row z while it pours in (story.ts front): waits, then floods through the gate
def army_front(t):
    pts = [(0, -14), (39.3, -14), (41.5, 10), (46.0, 26)]
    return _lin(pts, t)


def march_phase(t):
    return ((t % 1) + 1) % 1     # 2 steps/s


def hh(i, s=0):
    """same hash as cast.ts (IEEE doubles, so it reproduces the JS values)"""
    v = math.sin(i * 127.1 + s * 311.7) * 43758.5453
    return v - math.floor(v)


def easeout(u):
    u = min(1.0, max(0.0, u))
    return 1 - (1 - u) ** 4


# camera -> the horse's distance (m) per shot, from the camera keys in story.ts (frame, move frames, metres)
# used to place the build hammering, the drag, the crowd and the dig at the right level / brightness
HORSE_CAM = {
    1: [(0, 0, 10.0), (55, 30, 7.2)],
    2: [(119, 0, 220.0), (186, 20, 110.0)],
    3: [(269, 0, 14.0), (341, 0, 9.0)],
    4: [(427, 0, 26.0), (499, 0, 160.0)],
    5: [(574, 0, 12.0), (746, 0, 9.0)],
    6: [(873, 0, 16.0), (985, 0, 12.0)],
    7: [(1034, 0, 12.0), (1106, 0, 22.0)],
    8: [(1178, 0, 30.0), (1247, 0, 27.0)],
    9: [(1370, 0, 20.0)],
    10: [(1495, 0, 10.0), (1571, 30, 8.2)],
    11: [(1670, 0, 40.0)],
    12: [(1821, 0, 60.0), (1897, 0, 35.0)],
    13: [(1986, 0, 12.0), (2026, 24, 11.0), (2056, 0, 40.0)],
}


def horse_distance(t):
    s = shot_at(t)
    keys = HORSE_CAM.get(s)
    if not keys:
        return 30.0
    f = t * FPS
    ld = math.log(keys[0][2])
    for kf, dur, d in keys[1:]:
        if f < kf:
            break
        ld = ld + (math.log(d) - ld) * easeout((f - kf) / max(dur, 1))
    return math.exp(ld)


def dist_fx(d):
    """distance -> (gain dB, low-pass Hz, reverb send) used for all placed sounds"""
    d = max(d, 3.5)
    g = -14.0 * math.log10(d / 3.5)
    lpf = float(np.clip(17000 * (3.5 / d) ** 0.55, 1800, 17000))
    send = 0.06 + 0.45 * float(np.clip(math.log(d / 3.5) / math.log(25), 0, 1))
    return g, lpf, send


def pour_steps():
    """the army pouring in (shot 8): rows of boots at the 2 steps/s grid from POUR0 while front() moves"""
    out = []
    for k in range(0, int(DUR * 2) + 1):
        t = k * 0.5
        if not (POUR0 - 0.05 <= t <= 45.5):
            continue
        s = shot_at(t)
        if s != 8:
            continue
        out.append((t, s, k % 2))
    return out


def words(path):
    import json
    return json.load(open(path, encoding="utf-8"))
