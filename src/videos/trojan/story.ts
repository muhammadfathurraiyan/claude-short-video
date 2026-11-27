// Timeline of the Trojan horse short: shots timed to the voice words (~/bridge-short voice, LOCKED),
// camera grammar carried over from the bridge short: continuous slow push-ins; symmetric ease-in-out moves;
// big reframes are cuts; impacts are 7-frame kicks that flip sign every frame; every hold creeps (pushK).
export const FPS = 30;
export const TOTAL = 2102;
export const D0 = 0.0; // plain / city ground level (m)
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
const lin = (pts: [number, number][], x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return pts[pts.length - 1][1];
};

// ---------------- story physics (tau = story time in seconds) ----------------
// the city wall stands on z = 0 (city inside, z > 0; the plain and the sea at -z), the Scaean gate at x = 0
export const WALL_H = 11;
export const HORSE: V3 = [0, 0, -9]; // where the Greeks leave the horse (build site = final spot, outside the gate)
export const HORSE_IN: V3 = [0, 0, 15]; // inside the city where it is dragged
/** the hero horse's z: built at HORSE, dragged in f 943-1018, stays inside */
export const horseZ = (f: number) => HORSE[2] + (HORSE_IN[2] - HORSE[2]) * smooth((f - 943) / 75);
export const horsePos = (f: number): V3 => [HORSE[0], 0, horseZ(f)];
/** trapdoor on the flank: 0 shut .. 1 open (soldiers climb out from tau 31.9) */
export const doorU = (tau: number) => smooth((tau - 34.8) / 0.65);
/** the gate leaves: 0 shut .. 1 open (the Greeks inside open them near the end of shot 7) */
export const GATE_T = 37.8;
export const gateU = (tau: number) => smooth((tau - GATE_T) / 0.7);
/** the Greek army: front row z, pouring in through the gate during shot 8 */
export const front = (tau: number) => lin([[0, -14], [39.3, -14], [41.5, 10], [46, 26]], tau);
export const marchPhase = (tau: number) => ((tau % 1) + 1) % 1; // 2 steps/s

// ---------------- shots ----------------
export type Light = "day" | "golden";
export type Crowd = "build" | "swarm" | "pull" | "pour" | "citizens" | "key" | "dig" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: Crowd; tau: (t: number) => number };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 119, light: "day", crowd: "none", tau: (t) => t },                 // hook: horse head close-up
  { id: 2, a: 119, b: 269, light: "day", crowd: "none", tau: (t) => t },               // aerial: walls, camp, ships
  { id: 3, a: 269, b: 427, light: "day", crowd: "build", tau: (t) => t },              // Greeks build the horse
  { id: 4, a: 427, b: 574, light: "day", crowd: "none", tau: (t) => t },               // finished horse, ships sail away
  { id: 5, a: 574, b: 873, light: "day", crowd: "swarm", tau: (t) => t },              // Trojans find it; cautious man
  { id: 6, a: 873, b: 1034, light: "day", crowd: "pull", tau: (t) => t },               // they drag it inside, celebrate
  { id: 7, a: 1034, b: 1178, light: "golden", crowd: "none", tau: (t) => t },           // soldiers climb out; gate opens
  { id: 8, a: 1178, b: 1370, light: "golden", crowd: "pour", tau: (t) => t },          // the army pours in
  { id: 9, a: 1370, b: 1495, light: "day", crowd: "citizens", tau: (t) => t },         // the trick is about trust
  { id: 10, a: 1495, b: 1670, light: "golden", crowd: "key", tau: (t) => t },          // the key / trophy analogy
  { id: 11, a: 1670, b: 1821, light: "day", crowd: "none", tau: (t) => t },            // the gate from within
  { id: 12, a: 1821, b: 1986, light: "day", crowd: "dig", tau: (t) => t },             // the catch: the dig site
  { id: 13, a: 1986, b: TOTAL, light: "day", crowd: "dig", tau: (t) => t },            // closer: where the horse should be
];
/** crossfades (frames) at place/time changes; a white 4-frame flash after the hook */
export const XFADE: Record<number, number> = { 2: 8, 4: 8, 5: 8, 7: 8, 9: 8, 12: 8 };
export const FLASH_AT = 132;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
/** layers to draw at frame f: base shot, plus the next shot fading in during a crossfade */
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

export const gateState = (id: number, t: number) => (id >= 7 ? gateU(t) : 0);
export const doorState = (id: number, t: number) => (id >= 7 ? doorU(t) : 0);

// ---------------- camera ----------------
// Grammar carried over: every move is a symmetric smootherstep glide of 18-40 f; a reframe bigger than about half a
// frame width or 40 % zoom is a hard cut on its key frame. Holds push in (pushK). Rolls of 4-8 deg on emphasis beats.
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
/** reference camera ease: symmetric smootherstep */
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const T = (f: number) => f / FPS;
/** push-in factor since f0: the subject grows ~rate per frame; `punch` raises it (with 8 f soft edges) for the first n frames */
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
/** dolly push: camera slides toward the look point by factor k */
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });
/** zoom push (camera stays put, for lenses next to walls): tan(fov/2) shrinks by k */
const zoom = (pos: V3, look: V3, fov: number, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos, look, fov: (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * k), ...rest });
const rolled = (s: (f: number) => Shot, roll: number) => (f: number): Shot => ({ ...s(f), roll });

// hero horse reference points (used by framings and DOF focus; head ~7.5 m up, 6.6 m ahead of the horse centre)
export const HEAD: V3 = [0, 7.7, -16.2]; // horse head centre at the build spot
export const DOOR: V3 = [-1.75, 3.5, -9.4]; // trapdoor panel centre on the flank (horse outside)
export const DOOR_IN: V3 = [-1.75, 3.5, 14.6];

// ---- framings (f -> camera) ----
// shot 1 (hook): low-angle close-up of the horse's head/planks against the walls -> tilt up the neck
const S1a = (f: number) => dolly([2.6, 2.6, -23.5], [0, 6.6, -15.6], pushK(f, 0, 0.0022), { fov: 42 });
const S1b = (f: number) => dolly([1.8, 4.0, -21.0], [0, 7.4, -15.9], pushK(f, 60, 0.0025), { fov: 38, roll: -0.04 });
// shot 2 (aerial establishing): zoom pushes over the plain: walls + gate, camp, beached ships, sea
const S2a = (f: number) => zoom([15, 24, -118], [0, 2, -2], 44, pushK(f, 119, 0.0018));
const S2b = (f: number) => zoom([10, 15, -84], [0, 3, -8], 42, pushK(f, 197, 0.002), { roll: -0.03 });
// shot 3 (build): MS of builders around the half-built horse, camp behind -> closer on the hammer beats
const S3a = (f: number) => dolly([13.0, 2.6, -21.0], [0, 2.4, -9], pushK(f, 269, 0.0018), { fov: 44 });
const S3b = (f: number) => dolly([9.5, 1.8, -16.5], [0.5, 2.2, -9.4], pushK(f, 326, 0.0025), { fov: 40 });
// shot 4 (finished horse, ships away): wide 3/4 with the sea beyond -> pan to the horizon (zoom: walls behind)
const S4a = (f: number) => dolly([24, 4.5, -32], [0, 4.0, -11], pushK(f, 427, 0.0018), { fov: 44 });
const S4b = (f: number) => zoom([9, 5.5, -36], [0, 3.2, -170], 40, pushK(f, 502, 0.0015, 0.005, 30));
// shot 5 (Trojans swarm; the cautious man): wide milling -> his CU (voice "beware of Greeks..." ends f686)
const S5a = (f: number) => dolly([12.0, 3.0, -19.0], [0, 2.8, -9], pushK(f, 574, 0.0018), { fov: 44 });
const S5b = (f: number) => dolly([5.6, 1.9, -10.2], [3.05, 1.65, -13.2], pushK(f, 787, 0.002), { fov: 36 });
// shot 6 (drag inside, two framings): ropes + leaning pullers outside the gate -> inside, celebration
// gentle push only: a stronger dolly dragged the lens through the wall as the horse advanced (f879 pop)
// from behind-left on the plain: the sight line passes through the gate opening, never across a tower
const S6a = (f: number) => { const hz = horseZ(f); return dolly([-6, 3.2, hz - 16], [0, 3.4, hz + 4], pushK(f, 873, 0.0008), { fov: 44 }); };
// starts only once the horse is through (hz >= ~10.6), so the lens never crosses the wall mid-drag (f879 pop)
const S6b = (f: number) => { const hz = horseZ(f); return dolly([-11.5, 2.8, hz - 8], [0, 3.2, hz + 2], pushK(f, 1004, 0.0008), { fov: 42, roll: 0.04 }); };
// shot 7 (torchlit dusk): CU of the open trapdoor + climber -> wide as the gate leaves swing open
const S7a = (f: number) => dolly([-7.5, 1.8, 8.5], [-3.8, 2.4, 14.6], pushK(f, 1034, 0.002, 0.005, 30), { fov: 38 });
const S7b = (f: number) => dolly([-14.0, 4.0, 34], [0, 4.2, 4], pushK(f, 1106, 0.0025), { fov: 40, roll: 0.03 }); // -x side: flank + climbers + gate
// shot 8 (golden): the army pours in through the open gate, seen from inside
const S8a = (f: number) => dolly([8.0, 3.0, 27], [0, 3.0, 2], pushK(f, 1178, 0.0018), { fov: 44 });
const S8b = (f: number) => dolly([-9.0, 3.4, 24], [1, 3.0, 2], pushK(f, 1266, 0.002), { fov: 42, roll: -0.035 });
// shot 9 (day, "about trust"): the horse as a trophy among citizens inside the city
const S9a = (f: number) => dolly([14.5, 3.2, 31], [0.5, 3.6, 16], pushK(f, 1370, 0.0018), { fov: 44 });
// shot 10 (golden, the key): the bearer and the giant ornamental key, loving push-in
const S10a = (f: number) => dolly([11.5, 2.4, 10.0], [4.9, 2.2, 18.4], pushK(f, 1495, 0.0016), { fov: 40 });
const S10b = (f: number) => dolly([9.5, 2.0, 12.4], [4.9, 2.2, 18.4], pushK(f, 1579, 0.002, 0.005, 30), { fov: 36 });
// shot 11 (day): the gate seen from inside, slow push on the leaves
const S11a = (f: number) => zoom([12, 2.6, 40], [0, 4.4, 0], 42, pushK(f, 1670, 0.0012), { roll: -0.03 });
// shot 12 (day, the dig site): wide over the trenches and broken walls -> closer
const S12a = (f: number) => dolly([150, 6.5, 146], [198, 2.5, 102], pushK(f, 1821, 0.0018), { fov: 44 });
const S12b = (f: number) => dolly([170, 4.0, 128], [198, 2.5, 102], pushK(f, 1898, 0.002), { fov: 40 });
// shot 13 (closer): low angle among the broken walls (callback to shot 1's framing), crane out to end
const S13a = (f: number) => dolly([175, 12.0, 72.0], [195, 0.0, 102], pushK(f, 1986, 0.002), { fov: 40 });
const S13b = (f: number) => dolly([177, 11.0, 74.0], [197.5, 1.0, 107], pushK(f, 2030, 0.002, 0.005, 30), { fov: 38, roll: -0.04 });
/** crane out: a curved path over the dig site, ends high and wide on the ruins */
const CRANE: V3[] = [[184, 14, 78], [194, 22, 62], [194, 1.5, 96]];
const S13c = (f: number): Shot => {
  const a = S13b(2057), s = glide((f - 2057) / 45), r = 1 - s, [C, B, L] = CRANE;
  return { pos: [0, 1, 2].map((i) => r * r * a.pos[i] + 2 * s * r * C[i] + s * s * B[i]) as V3,
    look: [0, 1, 2].map((i) => a.look[i] + (L[i] - a.look[i]) * s) as V3, fov: (a.fov ?? 40) + (44 - (a.fov ?? 40)) * s, roll: 0 };
};

const CAMS: Record<number, Key[]> = {
  1: [
    { f: 0, s: S1a },
    { f: 60, dur: 30, s: S1b }, // centred on 70 ("ended a ten year war")
  ],
  2: [
    { f: 119, s: S2a },
    { f: 197, dur: 20, s: S2b },
  ],
  3: [
    { f: 269, s: S3a },
    { f: 326, cut: true, s: S3b }, // cut closer on the hammer beats
  ],
  4: [
    { f: 427, s: S4a },
    { f: 502, cut: true, s: S4b }, // cut to the sea + sailing ships
  ],
  5: [
    { f: 574, s: S5a },
    { f: 787, cut: true, s: S5b }, // cut to the cautious man (voice lands 22.87 s = f686, the boundary)
  ],
  6: [
    { f: 873, s: S6a },
    { f: 1004, cut: true, s: S6b }, // cut inside once the horse is through the gate (mid-drag)
  ],
  7: [
    { f: 1034, s: S7a },
    { f: 1106, cut: true, s: S7b }, // cut wide; the gate swings + kick at ~f1063
  ],
  8: [
    { f: 1178, s: S8a },
    { f: 1266, cut: true, s: S8b },
  ],
  9: [{ f: 1370, s: S9a }],
  10: [
    { f: 1495, s: S10a },
    { f: 1579, dur: 30, s: S10b }, // centred on 1455 ("looks like a trophy")
  ],
  11: [{ f: 1670, s: S11a }],
  12: [
    { f: 1821, s: S12a },
    { f: 2057, cut: true, s: S12b },
  ],
  13: [
    { f: 1986, s: S13a },
    { f: 2030, dur: 24, s: S13b },
    { f: 2057, cut: true, s: S13c }, // crane out to end
  ],
};

// impact kicks: hammer blows in the build shot, the gate swing, the army's arrival at the gate
export const HITS = [9.98, 10.53, 11.09, 12.25]; // hammer beats (s) in shot 3
const KICKS: [number, number][] = [[HITS[1], 0.5], [HITS[3], 0.55], [GATE_T + 0.55, 1.2], [42.3, 0.6]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(T(f));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
/** frame at which the current key's move has finished (for picking billboard views per key, not per frame) */
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};

// ---------------- lens: depth of field + foreground framing ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
const at = (p: V3) => () => p;
export const DOF: Dof[] = [
  { f: 0, cInf: 15, focus: at(HEAD) },                        // hook CU: horse head sharp, walls soft
  { f: 119, cInf: 0 },                                        // aerial establishing
  { f: 269, cInf: 0 },                                        // build wide
  { f: 326, cInf: 10, focus: at([0.5, 2.2, -9.4]) },            // closer on the builders
  { f: 427, cInf: 0 },                                        // finished horse + sea
  { f: 574, cInf: 8, focus: at([0, 2.8, -9]) },               // milling crowd
  { f: 787, cInf: 14, focus: at([3.05, 1.65, -13.2]) },        // cautious man CU
  { f: 873, cInf: 0 },                                        // drag wide
  { f: 1004, cInf: 0 },                                        // inside, celebration
  { f: 1034, cInf: 12, focus: at([-3.8, 2.4, 14.6]) },                   // trapdoor CU (torchlit)
  { f: 1106, cInf: 0 },                                       // gate wide
  { f: 1178, cInf: 0 },                                       // army pours in
  { f: 1370, cInf: 8, focus: at([0.5, 3.6, 16]) },            // trophy among citizens
  { f: 1495, cInf: 10, focus: at([4.9, 2.2, 18.4]) },         // the key bearer
  { f: 1670, cInf: 12, focus: at([0, 4.4, 0]) },              // the gate leaves (from within)
  { f: 1821, cInf: 0 },                                       // dig wide
  { f: 1898, cInf: 8, focus: at([198, 2.5, 102]) },             // closer dig
  { f: 1986, cInf: 10, focus: at([195, 1.5, 102]) },        // low-angle ruins, crane out
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
/** what the lens focuses on (DOF): the DOF table's focus point, else the camera look point */
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};

/** near framing objects: visible while a <= f < b; kit = a GLB name accepted by build.ts prop()
 *  (the kit dir ships no GLBs in this project, so this stays empty; near props are built as geometry instead) */
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
