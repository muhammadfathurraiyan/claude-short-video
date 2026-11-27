// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so crowds share canvases. Characters are yaw-only billboards shaded
// by cardShade(); standing ones get a soft multiply contact blob. Cards and effects live on the NOINK layer.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, soldier, townsfolk, KID, SKINS, fxCloud, fxShadow, fxContact, // townsfolk recoloured by TROJAN()
  Outfit, Expr, FrontOpts, SideOpts,
} from "./toon";
import {
  FPS, D0, HORSE_IN, SHOTS, V3, front, marchPhase, horsePos, smooth, clamp01,
} from "./story";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
/** world roots that hold actors (to find the scene's sun) */
const ROOTS = new Set<THREE.Object3D>();

/** lit flat character: cardShade() material, receives shadows, casts its silhouette in golden light */
export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false;
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
/** unlit effect card: hard cut-out (ink drawings), soft see-through (dust, mist) or a multiply ground blob */
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false;
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}

// ---------------- placements ----------------
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
// ancient wardrobe: no shakos, no top hats. Greeks: olive / bronze short tunics, leather kilt tone, felt pillbox
// caps or bare heads; Trojans: terracotta / cream tunics, bare heads (women keep the veil-like bonnet).
const GREEK = (v = 0): Outfit => soldier(v, {
  jacket: ["#6b7a3a", "#7a6a34", "#5d6e46", "#8a6a3a"][v % 4], pants: "#7a5a3a", boots: "#8a6a4a",
  hat: v % 3 === 2 ? "cap" : null, cap: "#8a7a5a", belt: "#a08050", rifle: false,
});
const TROJAN = (v = 0): Outfit => {
  const base: Outfit = { jacket: ["#b5653f", "#d8c9a8", "#a8552f", "#c8a060", "#9a6a3a", "#d8b890"][v % 6], pants: "#8a6a4a", boots: "#7a5a3a", hat: null, belt: "#a08050", skin: SKINS[v % 4] };
  return v % 2 ? { ...base, hat: v % 3 === 1 ? "bonnet" : null, dress: ["#d9a441", "#c25a7a", "#5a8fc2"][v % 3] } : base;
};
const SOLDIER = [0, 1, 2, 3].map((v) => GREEK(v));
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => TROJAN(v));
const CAUTIOUS: Outfit = { jacket: "#8c3b4a", pants: "#6a4a34", boots: "#7a5a3a", hat: "hair", hair: "#4a3426", skin: "#ecd0b6", moustache: "#4a3020", build: "stout", sash: "#a08050" }; // the cloak-like sash
const vOf = (i: number) => (i * 7 + (i >> 2)) % 4;
const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" = "day";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};
const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};

// ---------------- life: blinks ----------------
const LEAD = 2 / FPS;
const LID = [0.5, 1, 1, 0.5];
const lidAt = (t: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * FPS);
  for (const ts of swaps) { const k = f - Math.round((ts - LEAD) * FPS) + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13));
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

type Who = { i: number; o: Outfit; okey: string };
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => (view.side ? bodySide(p, who.o, s2) : bodyFront(p, who.o, f2)),
    size: [w, h, k],
  };
};

const CONTACT: Record<"day" | "golden", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h;
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c,
      w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- crowd by shot ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };
export type StoryState = { gate: number; door: number };

/** hammer strike 0 (raised) .. 1 (struck) on the ~0.5 s build grid; worker i hammers on its own phase */
const HAMMER0 = 9.4;
const hammerK = (t: number, i: number) => {
  const per = 0.5, ph = ((t - HAMMER0 - (i % 3) * 0.17) % per + per) % per;
  if (t < HAMMER0 + (i % 3) * 0.17) return 1;
  if (ph < 0.12) return 1 - ph / 0.12;      // 4 f wind-up... inverted: quick down-stroke at the start of each cycle
  if (ph < 0.55) return 0;                  // struck, held
  return 1;                                  // back up
};

/** Greeks building the horse (shot 3): hammer-beat crowd work around the half-built planks (kicks land via story.ts) */
const builders = (cam: CamInfo, t: number, out: Stage) => {
  const spots: [number, number, number][] = [[-2.6, 0, -12.6], [2.6, 0, -12.4], [-4.2, 0, -9.6], [4.4, 0, -9.2],
    [-2.4, 0, -5.8], [2.8, 0, -5.6], [0.2, 0, -14.2], [-5.6, 0, -12.8]];
  spots.forEach(([x, y, z], i) => {
    const v = vOf(i), who: Who = { i, o: SOLDIER[v], okey: `s${v}` };
    const hammering = i < 4 && t > HAMMER0 - 1;
    const expr: Expr = i % 3 === 2 ? "pained" : i % 3 === 1 ? "dazed" : "stern";
    const fo: FrontOpts = hammering
      ? { mode: "stand", expr, prop: ["hammer", q(hammerK(t, i), 40)], blink: lidAt(t, i), facing: (i % 2 ? 1 : -1) as 1 | -1 }
      : { mode: "stand", expr, blink: lidAt(t, i) };
    out.places.push(person(cam, who, x, y, z, { side: false, mirror: false }, fo, {}));
    blob(out, x, y, z);
  });
};

/** Trojans milling around the discovered horse (shot 5) + the cautious man's CU (voice lands 22.87 s) */
const swarm = (cam: CamInfo, t: number, out: Stage) => {
  const spots: [number, number, number][] = [[-4.6, 0, -13.4], [-6.2, 0, -10.2], [4.8, 0, -12.0], [6.0, 0, -8.6],
    [-2.8, 0, -4.6], [3.2, 0, -4.8], [0.4, 0, -15.6], [-7.4, 0, -7.0], [7.2, 0, -14.4], [1.6, 0, -3.2]];
  spots.forEach(([x, y, z], i) => {
    const kid = i % 5 === 2, o = kid ? KID : FOLK[i % 6];
    const who: Who = { i: i + 200, o, okey: kid ? "kid" : `f${i % 6}` };
    const awe = t > 18.2, expr: Expr = awe ? (i % 3 === 0 ? "shock" : i % 3 === 1 ? "relief" : "smile_closed") : (["neutral", "smile", "relief_open", "neutral"] as Expr[])[i % 4];
    const fo: FrontOpts = { mode: "stand", expr, blink: lidAt(t, i + 40), wave: i % 4 === 1 && awe ? undefined : undefined };
    out.places.push(person(cam, who, x, D0, z, { side: false, mirror: false }, fo, {}, kid ? 0.72 : 1));
    blob(out, x, D0, z, kid ? 0.72 : 1);
  });
  // the cautious man, alone a step forward: stern, then warning (the CU framing starts at f640)
  const warn = t > 26.6 - LEAD;
  const fo: FrontOpts = { mode: "stand", expr: warn ? "stern" : "nervous", blink: lidAt(t, 99, [22.87]), facing: 1 };
  out.places.push(person(cam, { i: 99, o: CAUTIOUS, okey: "caut" }, 3.05, D0, -13.0, { side: false, mirror: false }, fo, {}));
  blob(out, 3.05, D0, -13.0, 1.05);
};

/** Trojans dragging the horse through the gate (shot 6): leaning pullers on the ropes, then celebration inside */
const pullers = (cam: CamInfo, t: number, f: number, out: Stage) => {
  const hp = horsePos(f), inside = hp[2] > 1;
  for (let i = 0; i < 8; i++) {
    const sx = i < 4 ? -1 : 1, k = i % 4;
    const x = sx * (1.2 + k * 1.5) + (hh(i) - 0.5) * 0.5, z = hp[2] + 8.2 + k * 1.1 + (hh(i, 2) - 0.5) * 0.6;
    const who: Who = { i, o: FOLK[i % 6], okey: `f${i % 6}` };
    const celebrating = inside && f > 1015;
    const expr: Expr = celebrating ? (["laugh", "grin", "laugh", "relief_open"] as Expr[])[i % 4] : "stern";
    const fo: FrontOpts = celebrating
      ? { mode: "stand", expr, blink: lidAt(t, i), wave: q(Math.sin(t * 8 + i * 1.3), 30) }
      : { mode: "stand", expr, tilt: 14, blink: lidAt(t, i) }; // leaning into the ropes
    const hop = celebrating ? Math.max(0, Math.sin(t * 7 + i * 2.1)) * 0.12 : 0;
    out.places.push(person(cam, who, x, D0 + hop, z, { side: false, mirror: false }, fo, {}));
    blob(out, x, D0, z, 1, hop > 0 ? 0.6 : 1);
  }
};

/** Greek soldiers climbing out of the hollow flank (shot 7), then running for the open gate */
const climbers = (cam: CamInfo, t: number, out: Stage) => {
  const T0 = [35.1, 35.9, 37.1], x0 = -1.9, z0 = HORSE_IN[2] - 0.4;
  T0.forEach((t0, i) => {
    const u = clamp01((t - t0) / 1.1);
    if (u <= 0) return;
    const out2 = clamp01((t - t0 - 1.1) / 5.0); // walking to the gate after landing (slowly, so the flank stays peopled)
    // emerge onto the open trapdoor (~4.4 m), then climb down to the ground within the first 0.6 of the exit
    const drop = u < 0.15 ? 0 : u < 0.55 ? smooth((u - 0.15) / 0.4) : 1;
    const x = x0 - 2.4 * smooth(Math.min(1, u / 0.55)) - 8.5 * out2, y2 = 4.4 * (1 - drop);
    const who: Who = { i: i + 400, o: SOLDIER[vOf(i + 4)], okey: `s${vOf(i + 4)}` };
    const fo: FrontOpts = { mode: u < 1 ? "stand" : "march", phase: u < 1 ? 0 : marchPhase(t), expr: u < 1 ? "nervous" : "grin", blink: lidAt(t, i + 400), tilt: u < 1 ? -8 : 0 };
    out.places.push(person(cam, who, x, y2, z0 + 0.6 * i, { side: false, mirror: false }, fo, {}));
    if (u >= 1) blob(out, x, D0, z0 + 0.6 * i);
  });
};

/** the returning army pouring in through the open gate (shot 8) */
const pourIn = (cam: CamInfo, t: number, tau: number, out: Stage) => {
  for (let i = 0; i < 36; i++) {
    const lane = [-3.4, -1.7, 0, 1.7, 3.4][i % 5] + (hh(i) - 0.5) * 0.5;
    const z = front(tau) + (i >> 2) * 1.3 + (hh(i, 2) - 0.5) * 0.4;
    if (z < -24 || z > 40) continue;
    const who: Who = { i, o: SOLDIER[vOf(i)], okey: `s${vOf(i)}` };
    const view = viewOf(cam, lane, z, 0, 1);
    const fo: FrontOpts = { mode: "march", phase: marchPhase(tau), expr: i % 4 === 0 ? "grin" : "stern", blink: lidAt(t, i), lift: 60 };
    const so: SideOpts = { mode: "march", phase: marchPhase(tau), expr: i % 4 === 0 ? "grin" : "stern", stomp: 1, stride: view.fs };
    out.places.push(person(cam, who, lane, D0, z, view, fo, so));
    blob(out, lane, D0, z);
  }
};

/** citizens idling around the trophy horse inside the city (shot 9) */
const citizens = (cam: CamInfo, t: number, out: Stage) => {
  const spots: [number, number, number][] = [[-5.2, 0, 18.6], [5.6, 0, 19.4], [-3.4, 0, 22.6], [3.8, 0, 11.2],
    [-7.0, 0, 12.6], [7.4, 0, 14.8], [-1.2, 0, 24.4], [1.8, 0, 9.0]];
  spots.forEach(([x, y, z], i) => {
    const kid = i % 5 === 2, o = kid ? KID : FOLK[i % 6];
    const who: Who = { i: i + 200, o, okey: kid ? "kid" : `f${i % 6}` };
    const expr: Expr = (["smile", "grin", "laugh", "smile_closed"] as Expr[])[i % 4];
    const fo: FrontOpts = { mode: "stand", expr, wave: i % 3 === 2 ? q(Math.sin(t * 7 + i), 30) : undefined, blink: lidAt(t, i + 40) };
    out.places.push(person(cam, who, x, D0, z, { side: false, mirror: false }, fo, {}, kid ? 0.72 : 1));
    blob(out, x, D0, z, kid ? 0.72 : 1);
  });
};

/** the key bearer, lovingly carrying the giant ornamental key (shot 10; the key itself is world geometry) */
const keyBearer = (cam: CamInfo, t: number, out: Stage) => {
  const fo: FrontOpts = { mode: "stand", expr: "smile", blink: lidAt(t, 77), facing: 1 };
  out.places.push(person(cam, { i: 77, o: FOLK[1], okey: "f1" }, 4.3, D0, 17.0, { side: false, mirror: false }, fo, {}));
  blob(out, 4.3, D0, 17.0, 1.05);
  // one onlooker in the background
  const fo2: FrontOpts = { mode: "stand", expr: "smile_closed", blink: lidAt(t, 78) };
  out.places.push(person(cam, { i: 78, o: FOLK[4], okey: "f4" }, 8.4, D0, 20.6, { side: false, mirror: false }, fo2, {}));
  blob(out, 8.4, D0, 20.6, 0.95);
};

/** figures at the dry dig site (shots 12-13): brushing, roping, surveying */
const diggers = (cam: CamInfo, t: number, out: Stage) => {
  const spots: [number, number, number][] = [[193.5, -0.35, 111.5], [199.5, -0.35, 112.5], [210.5, -0.3, 95.5],
    [186.5, -0.3, 89.5], [204.5, 0, 104.5], [216.5, 0, 100.5], [224.0, 0, 90.5]];
  spots.forEach(([x, y, z], i) => {
    const kneel = y < 0, o = i % 3 === 2 ? SOLDIER[vOf(i)] : FOLK[i % 6];
    const who: Who = { i: i + 300, o, okey: `${i % 3 === 2 ? "s" : "f"}${vOf(i)}` };
    const expr: Expr = i % 3 === 0 ? "neutral" : "stern";
    const fo: FrontOpts = kneel
      ? { mode: "sit", expr, blink: lidAt(t, i + 300), tilt: 0 }
      : { mode: "stand", expr, blink: lidAt(t, i + 300), tilt: i % 2 ? 8 : -6 };
    out.places.push(person(cam, who, x, D0 + y, z, { side: false, mirror: false }, fo, {}));
    blob(out, x, D0 + y, z, 1, 0.85);
  });
  // little dust puffs where they brush
  for (let i = 0; i < 3; i++) {
    const u = (t * 0.8 + i * 0.37) % 1;
    const [x, z] = [[194.5, 112.0], [211.5, 96.0], [187.5, 90.0]][i];
    out.fx.push({ key: `dust${q(u, 30)}`, cw: 300, ch: 200, draw: (p) => fxCloud(p, i), x, y: 0.3 + u * 0.5, z, w: 0.7, h: 0.45, soft: true });
  }
};

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, st: StoryState, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  LNAME = s.light;
  findSun(cam, SUN);
  const tau = t;
  if (s.crowd === "build") builders(cam, t, out);
  if (s.crowd === "swarm") swarm(cam, t, out);
  if (s.crowd === "pull") pullers(cam, t, fOf(id, t), out);
  if (id === 7) climbers(cam, t, out);
  if (s.crowd === "pour") pourIn(cam, t, tau, out);
  if (s.crowd === "citizens") citizens(cam, t, out);
  if (s.crowd === "key") keyBearer(cam, t, out);
  if (s.crowd === "dig") diggers(cam, t, out);
  return out;
};
/** frame for the current shot (pullers need it for the drag position) */
const fOf = (_id: number, t: number) => Math.round(t * FPS);

// ---------------- one-off effects (kept for the contract) ----------------
export { FPS };
