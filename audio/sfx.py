# Every sound effect + ambience bed of the Trojan-horse short as a cue list timed to the picture (timeline.py),
# rendered into one stereo SFX stem. Levels follow the user's standard mix: each EVENT has a "naive" level (LU
# relative to the voice stem, measured as the event's max momentary loudness) and is placed SFX_DB = -6 dB under it;
# ambience BEDS (integrated loudness) are not reduced. Distance to the camera adds gain, a low-pass and reverb.
import math
import numpy as np
from dsp import (SR, ns, tt, rng, dbg, lp, hp, bp, peq, shelf, pan, st, place, fades, widen, make_ir, convolve_st,
                 momentary_max, integrated, colored, smooth_noise, modal)
import sfx_gen as G
import timeline as T

N = ns(T.DUR)
SFX_DB = -6.0


class Cue:
    def __init__(self, t, name, desc, gen, naive, kind="event", p=0.0, extra=0.0, lpf=None, send=0.12, group=None, cut=None):
        self.t, self.name, self.desc, self.gen, self.naive = t, name, desc, gen, naive
        self.kind, self.p, self.extra, self.lpf, self.send, self.cut = kind, p, extra, lpf, send, cut
        self.group = group or name
        self.applied = naive + (SFX_DB if kind == "event" else 0.0) + extra
        self.measured = None


def cues():
    C = []
    R = rng(7)
    rr = lambda: rng(int(R.integers(1 << 30)))
    add = C.append

    # ------------------------------------------------ ambience beds (not reduced by the -6 dB event rule)
    def amb_plain(dur, flags=0.2, sea=0.0, seed=1):
        def g():
            r = rng(seed)
            n = ns(dur)
            x = G.breeze(dur, r, 0.9, 0.15, 800)
            if sea > 0:
                x += st(G.sea_bed(dur, r, sea))
            x += pan(G.bird_chirps(dur, r, 0.4, "sparrow") * 0.08, 0.5)
            x += pan(G.bird_chirps(dur, r, 0.3, "sparrow") * 0.05, -0.6)
            x += pan(G.flag_flutter(dur, r) * flags, 0.3)
            return fades(x, 0.4, 0.6), 0.0
        return g
    add(Cue(0.0, "amb_plain", "daytime plain outside Troy: breeze, sparrows, camp flags, faint sea (shots 1-3)",
            _cut(amb_plain(13.8, sea=0.25, seed=1), 13.8, 0.4, 0.8), -30, "bed", send=0.0))
    add(Cue(T.shot_t(4)[0] - 0.2, "amb_sea", "the shore: waves washing, hull timbers, gulls (shot 4)",
            _cut(lambda: (G.sea_bed(5.2, rng(4), 1.0), 0.0), 5.2, 0.5, 0.8), -20, "bed", send=0.0))
    add(Cue(T.shot_t(5)[0] - 0.2, "amb_city", "daytime inside the walls: warm air, sparrows on the roofs (shots 5-6)",
            _cut(amb_plain(15.6, flags=0.1, seed=5), 15.6, 0.5, 0.8), -30, "bed", send=0.0))
    add(Cue(T.shot_t(7)[0], "amb_dusk", "golden-dusk calm: soft breeze, faint crickets, a late blackbird (shots 7-8)",
            _cut(lambda: (_golden(11.0, rng(43)), 0.0), 11.0, 0.6, 0.8), -29, "bed", send=0.0))
    add(Cue(T.shot_t(9)[0] - 0.2, "amb_city2", "city day air around the trophy: breeze, doves, low voices (shots 9-10)",
            _cut(amb_plain(10.2, flags=0.15, seed=9), 10.2, 0.4, 0.8), -30, "bed", send=0.0))
    add(Cue(T.shot_t(11)[0] - 0.2, "amb_still", "the gate from within: still air, a city breathing outside (shot 11)",
            _cut(lambda: (fades(G.breeze(5.2, rng(11), 0.5, 0.1, 500), 0.6, 0.9), 0.0), 5.2, 0.5, 0.8), -32, "bed", send=0.0))
    add(Cue(T.shot_t(12)[0] - 0.2, "amb_dig", "the dig site, millennia later: wind over earth, crickets, one distant bird (shots 12-13)",
            lambda: (_dig(9.5, rng(12)), 0.0), -26, "bed", send=0.0))

    # ------------------------------------------------ hook + flash (f112, 3.733 s)
    add(Cue(T.FLASH - 0.05, "flash_whoosh", "reverse swell into the white flash (frame 112) + soft low whoomp",
            lambda: _flash(rng(112)), -5, send=0.2))
    for f, desc in [(55, "push-in on the horse's head"), (119, "cut up to the aerial plain")]:
        add(Cue(T.fr(f), "whoosh_cam", f"camera {desc}", (lambda r=rr(): (G.whoosh(0.5, r, 0.08, 380, 2300, 0.8, 0.15, 0.18), 0.08)), -12, send=0.1))

    # ------------------------------------------------ the build (shot 3): hammer beats on HITS + workshop creaks
    for k, th in enumerate(T.HITS):
        big = 1.0 if k != 3 else 1.25
        add(Cue(th - 0.09, "hammer_swish", "hammer swing", (lambda r=rr(): (G.whoosh(0.18, r, 0.08, 600, 2500, 0.6, 0.04, 0.2), 0.08)), -20,
                p=0.3, send=0.1, group="hammer"))
        add(Cue(th, "hammer", f"hammer blow {k + 1}/4 on the great plank: steel 'tink' + timber 'thock' + frame",
                (lambda r=rr(), big=big: (G.hammer_hit(r, big), 0.0)), -5 if k < 3 else -4, p=0.3, send=0.22, group="hammer"))
    for tm in [9.4, 11.4, 12.9, 13.9]:
        add(Cue(tm, "saw_creak", "sawing / plank creaks while the horse takes shape",
                (lambda r=rr(): (G.creak(0.5, r, r.uniform(90, 130), r.uniform(170, 240), G.WOOD, rough=0.18) * 0.7, 0.0)), -10,
                p=R.uniform(-0.5, 0.5), lpf=9000, send=0.15, group="build"))
    add(Cue(11.6, "build_clatter", "tools and offcuts clattering around the build site",
            (lambda r=rr(): (G.rattle(1.0, r, 22, np.exp(-np.linspace(0, 1, ns(1.0)) * 1.6), heavy=True) * 0.5, 0.0)), -12, lpf=8000, send=0.2))

    # ------------------------------------------------ sail away (shot 4): sea + hull groans
    for tm, gd in [(14.9, -6.0), (16.6, -8.0), (18.1, -9.0)]:
        add(Cue(tm, "ship_groan", "a beached hull groaning as the fleet pulls away",
                (lambda r=rr(): (G.ship_groan(r), 0.0)), -10, extra=gd, lpf=6000, send=0.2, group="ships"))

    # ------------------------------------------------ Trojans swarm (shot 5)
    add(Cue(19.3, "crowd_murmur", "Trojans milling around the horse: murmur of ~20 voices, awe (shot 5)",
            lambda: (_murmur(5.6, rng(21), 20, early=True), 0.0), -10, lpf=3600, send=0.3))
    for tm in (19.75, 20.3):
        add(Cue(tm, "gasp", "'whoa' / gasps at the horse", (lambda r=rr(): (_whoas(r), 0.0)), -12, lpf=5000, send=0.25, group="gasp"))
    add(Cue(24.9, "cautious_shh", "the cautious man's warning lands: the murmur hushes for a beat",
            lambda: (fades(G.breeze(1.6, rng(229), 0.35, 0.1, 400), 0.3, 0.5), 0.0), -22, "bed", send=0.0))

    # ------------------------------------------------ the drag (shot 6, f799-920 = 26.63-30.67 s): ropes + runners + crowd
    add(Cue(T.DRAG0 - 0.4, "rope_groan", "ropes and the great skids take the strain: creak + low rumble, riding the pull",
            lambda: (G.chain_groan(T.DRAG1 + 0.3 - (T.DRAG0 - 0.4), rng(26), 0.35, 1.0, 20, 42,
                                   beats=[T.DRAG0 + k * 0.55 for k in range(8)], t0=T.DRAG0 - 0.4), 0.0), -7, p=-0.2, send=0.15))
    add(Cue(T.DRAG0 - 0.4, "drag_rumble", "the horse scraping over the ground: slow grainy rumble that follows the pull",
            lambda: (_drag_rumble(T.DRAG1 + 0.3 - (T.DRAG0 - 0.4), rng(27)), 0.0), -9, lpf=4500, send=0.2))
    for tm in (32.0, 32.7, 33.3, 33.8):
        add(Cue(tm, "pull_grunts", "the pullers heave together: 'oof' / 'ugh' on the rope beat",
                (lambda r=rr(): (_groans(r, [(0.0, "oof", 1.0), (0.12, "ugh", 0.6), (0.26, "oof", 0.4)]), 0.0)), -12, lpf=4500,
                send=0.2, group="pull"))
    add(Cue(33.95, "crowd_cheer", "it is inside: celebration cheers + applause swell (shot 6 ends)",
            lambda: (_cheer(2.4, rng(22)), 0.0), -6, lpf=5000, send=0.3))

    # ------------------------------------------------ dusk reveal (shot 7): trapdoor, climbers, gate
    add(Cue(T.DOOR_T, "door_groan", "the hollow flank's trapdoor swings down: long low wood groan",
            lambda: (G.creak(1.6, rng(3195), 30, 60, G.TIMBER, [(0, 0), (0.35, 1), (0.85, 0.7), (1, 0)], 0.22, 0.05), 0.0), -7, p=-0.3, send=0.15))
    for k, tm in enumerate(np.arange(35.2, 37.6, 0.36)):
        add(Cue(float(tm), "climber", f"soldier {k + 1}/7 drops from the flank onto the ground",
                (lambda r=rr(): (_climber(r), 0.0)), -12, p=float(np.clip(-0.5 + 0.16 * k, -0.8, 0.8)), lpf=8000, send=0.15, group="climb"))
    add(Cue(T.GATE_T, "gate_creak", "the gate leaves pushed from within: rising timber + hinge strain",
            lambda: (G.chain_groan(0.95, rng(349), 0.25, 1.0, 18, 55, beats=[T.GATE_KICK], t0=T.GATE_T), 0.0), -6, p=0.1, send=0.15))
    add(Cue(T.GATE_KICK, "gate_thud", "GATE IMPACT: deep timber boom + iron-hinge clank + dust (kick at 35.45)",
            lambda: (G.gate_thud(rng(3545)), 0.0), -3, send=0.18))

    # ------------------------------------------------ the army pours in (shot 8): boots on the 2/s grid + roar
    for (t, shot, foot) in T.pour_steps():
        d = float(np.clip(27.0 - T.army_front(t), 3.5, 40.0))
        g, lpf, send = T.dist_fx(d)
        rise = float(np.clip((t - 36.36) / 3.0, 0.25, 1.0))
        r = rr()

        def gen(r=r, foot=foot, d=d):
            x, pre = G.column_stomp(r, 1.1, foot, boots=18, width=0.9, boom_gain=0.9)
            return peq(x, 2400, 5.0, 0.7), pre
        add(Cue(t, "pour_step", f"the army pours in, a rank of boots (cam {d:.0f} m)", gen, -8,
                extra=max(g, -13.0), lpf=lpf, send=send, group="pour_steps"))
    add(Cue(41.6, "pour_roar", "the returning army's war-roar rolling in through the gate",
            lambda: (_cheer(4.2, rng(366), war=True), 0.0), -7, lpf=4200, send=0.3))

    # ------------------------------------------------ trophy among citizens (shot 9)
    add(Cue(45.9, "citizens_murmur", "citizens strolling past the trophy: light murmur, a child's hurrah",
            lambda: (_murmur(4.2, rng(41), 12, early=True), 0.0), -11, lpf=3200, send=0.3))

    # ------------------------------------------------ the key (shot 10): soft reveal swells
    for tm in (49.9, 52.55):
        add(Cue(tm, "reveal_swell", "a soft airy shimmer - 'it looks like a trophy' / the stranger's key",
                (lambda r=rr(): (G.reveal_swell(r), 0.0)), -9, lpf=9000, send=0.25, group="reveal"))

    # ------------------------------------------------ gate from within (shot 11): one ghost creak on the line
    add(Cue(59.3, "gate_echo", "a faint echo of that gate creak - someone chooses to open it from within",
            lambda: (G.creak(0.9, rng(546), 26, 44, G.TIMBER, [(0, 0), (0.4, 1), (1, 0)], 0.15, 0.03) * 0.5, 0.0), -12, p=-0.2, lpf=4500, send=0.4))

    # ------------------------------------------------ camera-move / transition whooshes
    for f, desc in [(269, "cut to the build site"), (341, "cut closer on the hammer beats"), (427, "cut to the finished horse"),
                    (499, "cut to the sea and the sails"), (574, "cut to the swarm"), (746, "push to the cautious man's face"),
                    (873, "cut to the drag"), (985, "cut inside for the celebration"), (1034, "cut to the dusk flank"),
                    (1106, "cut wide as the gate opens"), (1178, "cut to the army pouring in"), (1247, "second pour framing"),
                    (1370, "cut to the trophy street"), (1495, "cut to the key bearer"), (1571, "loving push-in on the key"),
                    (1670, "cut inside the gate"), (1821, "cut to the dig site"), (1897, "closer over the trenches"),
                    (1986, "cut to the low-angle ruins"), (2056, "crane out, ending")]:
        add(Cue(T.fr(f), "whoosh_cam", f"camera {desc}", (lambda r=rr(): (G.whoosh(0.6, r, 0.09, 330, 2000, 0.8, 0.18, 0.15), 0.09)), -11, send=0.12))
    for f, desc in [(119, "crossfade to the aerial plain"), (427, "crossfade to the finished horse"),
                    (574, "crossfade to the swarm"), (1034, "crossfade to golden dusk"), (1370, "crossfade to the citizens"),
                    (1821, "crossfade to the dig site, millennia later")]:
        add(Cue(T.fr(f), "whoosh_xfade", desc, (lambda r=rr(): (G.whoosh(0.8, r, 0.32, 300, 1600, 0.9, 0.22, 0.1), 0.32)), -12, send=0.15))

    # ------------------------------------------------ the dig site (shots 12-13): brushes + trowels
    for tm in np.arange(61.3, 65.7, 0.55):
        add(Cue(float(tm), "brush_sweep", "an archaeologist's brush sweeping soil",
                (lambda r=rr(): (shelf(G.brush_sweep(r, r.uniform(0.3, 0.9)), 1800, 3.0, "high"), 0.0)), -10,
                p=float(R.uniform(-0.6, 0.6)), lpf=9000, send=0.25, group="dig"))
    for tm in (62.4, 64.2):
        add(Cue(tm, "trowel", "a trowel scraping soil", (lambda r=rr(): (G.trowel_scrape(r), 0.0)), -12, p=float(R.uniform(-0.5, 0.5)),
                lpf=8000, send=0.3, group="dig"))
    add(Cue(66.9, "dig_bird", "one distant bird over the ruins", (lambda r=rr(): (pan(G.bird_chirps(1.8, r, 0.3, "blackbird") * 0.1, 0.4), 0.0)), -16,
            lpf=6000, send=0.4))
    return C


# ================================================================ helpers for composite cues
def _cut(gen, dur, fin, fout):
    def g():
        x, a = gen()
        return fades(x, fin, fout), a
    return g


def _golden(dur, r):
    n = ns(dur)
    x = G.breeze(dur, r, 0.7, 0.1, 650)
    x += st(lp(bp(colored(n, r, 0.8), 150, 1400, 1), 1200) * 0.35)
    x += pan(G.bird_chirps(dur, r, 0.3, "blackbird") * 0.06, -0.5)
    x += widen(G.crickets(dur, r, 3) * 0.008, r, 9, 1.0)
    return x


def _dig(dur, r):
    n = ns(dur)
    x = G.breeze(dur, r, 0.75, 0.2, 550)
    x += widen(G.crickets(dur, r, 4) * 0.012, r, 9, 1.0)
    x += pan(G.bird_chirps(dur, r, 0.2, "blackbird") * 0.05, 0.5)
    return fades(x, 0.6, 1.2)


def _drag_rumble(dur, r):
    n = ns(dur)
    t = np.arange(n) / SR
    grain = bp(colored(n, r, 1.4), 60, 900, 2) * (0.55 + 0.45 * smooth_noise(n, r, 2.2))
    lurch = np.exp(-((t % 0.55) - 0.06) ** 2 / 0.002) * np.sin(2 * np.pi * 34 * (t % 0.55)) * 0.8
    grnt = lp(colored(n, r, 2.0), 120, 2) * (0.4 + 0.3 * smooth_noise(n, r, 0.7))
    return fades(grain * 0.7 + lurch + grnt * 0.6, 0.3, 0.4)


def _flash(r):
    dur = 0.75
    y = G.whoosh(dur, r, 0.33, 500, 4200, 0.9, 0.09, 0.4)
    t = tt(dur)
    boom = np.where(t > 0.33, np.exp(-(t - 0.33) / 0.12) * np.sin(2 * np.pi * 62 * (t - 0.33)), 0) * 0.8
    return widen(y + boom, r, 12, 0.9), 0.33


def _murmur(dur, r, voices, early=False):
    n = ns(dur)
    out = np.zeros((2, n))
    for v in range(voices):
        kind = r.uniform()
        base, scale = ((r.uniform(95, 140), r.uniform(0.95, 1.05)) if kind < 0.45 else
                       (r.uniform(175, 235), r.uniform(1.12, 1.2)) if kind < 0.85 else (r.uniform(260, 330), r.uniform(1.25, 1.35)))
        y = G.babble(dur, r, base, scale, r.uniform(3.6, 4.8), r.uniform(0.55, 0.8), fmax=3400)
        y = lp(y, r.uniform(2200, 3600), 1) * r.uniform(0.3, 1.0)
        out += pan(y, r.uniform(-0.85, 0.85))
    if early:
        for k in range(3):
            h = G.hurrah(r, r.uniform(110, 230), r.uniform(1.0, 1.18))
            place(out, pan(lp(h, 3000, 1) * 0.5, r.uniform(-0.8, 0.8)), r.uniform(0.2, 1.6))
    return fades(out, 0.25, 0.8)


def _cheer(dur, r, war=False):
    n = ns(dur)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for v in range(26):
        base = r.uniform(105, 160) if v % 2 else r.uniform(180, 250)
        scale = 1.0 if v % 2 else 1.15
        for rep in range(1 + int(r.uniform() < 0.4)):
            h = G.hurrah(r, base * r.uniform(0.97, 1.05), scale)
            tm = r.uniform(0.25, 1.1) + rep * r.uniform(0.75, 1.0)
            place(out, pan(lp(h, 4000, 1) * r.uniform(0.35, 1.0), r.uniform(-0.9, 0.9)), tm)
    env = np.interp(t, [0, 0.4, 1.0, dur * 0.6, dur], [0.0, 0.5, 1.0, 0.75, 0.0])
    out += G.applause(dur, r, 40, env) * (0.5 if war else 0.9)
    if war:
        low = lp(colored(n, r, 1.0), 300, 2) * env * 0.35
        out += widen(low, r, 13, 0.6)
    return fades(out, 0.05, 0.5)


def _climber(r):
    d = 0.3
    y = G.stroll_step(r, r.uniform(0.7, 1.1))[: ns(d)]
    thud = np.exp(-tt(d) / 0.06) * np.sin(2 * np.pi * r.uniform(70, 95) * tt(d)) * 0.7
    return widen(y + thud, r, 9, 0.5)


def _whoas(r):
    out = np.zeros((2, ns(0.75)))
    for v in range(9):
        w = G.whoa(r, dur=r.uniform(0.35, 0.5))
        place(out, pan(w * r.uniform(0.4, 1.0), r.uniform(-0.8, 0.8)), r.uniform(0.0, 0.18))
    return out


def _groans(r, parts):
    out = np.zeros((2, ns(0.9)))
    for tm, kd, g in parts:
        o = G.oof(r, kd, base=r.uniform(90, 125), scale=r.uniform(0.95, 1.05))
        place(out, pan(o * g, r.uniform(-0.6, 0.6)), tm)
    return out


# ================================================================ render
def render(v_ref, on_event=None):
    """v_ref = integrated loudness of the voice stem (stereo). Returns (stereo stem, cue list with measured levels).
    on_event(cue, x, t0) is called with every placed (dry) event, for analysis."""
    C = cues()
    out = np.zeros((2, N))
    send = np.zeros(N)
    for c in C:
        x, anchor = c.gen()
        x = np.asarray(x, float)
        x = pan(x, c.p) if x.ndim == 1 else x
        if c.cut is not None:
            k = ns(c.cut - (c.t - anchor))
            if 0 < k < x.shape[1]:
                x = fades(x[:, :k], 0.0, 0.02)
        tgt = v_ref + c.applied
        cur = momentary_max(x) if c.kind == "event" else integrated(x)
        if np.isfinite(cur):
            x = x * dbg(tgt - cur)
        if c.lpf:
            x = lp(x, c.lpf, 1)
        c.measured = momentary_max(x) - v_ref if c.kind == "event" else integrated(x) - v_ref
        t0 = c.t - anchor
        place(out, x, t0)
        if on_event:
            on_event(c, x, t0)
        if c.send > 0:
            G._place_mono(send, c.send * x.mean(0), t0)
    valley = make_ir(1.1, 77, pre=0.01, hf=1.6, early=[(0.09, 0.45, -0.5), (0.14, 0.3, 0.6), (0.23, 0.2, -0.2)])
    out += 0.55 * convolve_st(send, valley)
    out = hp(out, 25, 2)
    end = ns(T.DUR - 0.12)
    out[:, end:] *= np.linspace(1, 0, N - end)[None, :] ** 2
    return out, C
