// The whole place as one three.js scene: sky, plain, sea, the city of Troy (wall, Scaean gate, houses), the Greek
// camp, the beached + sailing ships, the dry dig site, and the hero wooden horse (plank boxes + prisms, a hollow
// flank trapdoor that opens, scaffold while half-built, pull ropes) posed every frame from the story timeline.
// update(id, f, camera) is a pure function of id + f.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, Strand, boxGeo, V, lam, buildTroy, Kit, Ray, kitClone } from "./build";
import { beam, ctex, planksHD, beamHD, stoneHD, waterNear, waterFar, cloudHD, horseFaceHD, horseDoorHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, LFB, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import { FPS, D0, SHOTS, WALL_H, HORSE_IN, camAt, gateState, doorState, horsePos, front, marchPhase, V3, FOREGROUND, ShotDef } from "./story";

// ---------------- assets ----------------
const KENNEY: string[] = []; // this project ships no GLBs; everything is painted boxes + prisms
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};

/** sun disc (solid, soft rim) and the flat golden halo (lighting.md 6 / depth.md 6.4) */
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});
/** per-shot sun override (lighting.md 9.1 notes: front-light the city wide) */
const SUN_SHOT: Record<number, { az?: number; el?: number }> = { 2: { az: 120 }, 7: { az: -40, el: 9 }, 8: { az: -40, el: 9 }, 10: { az: 45, el: 16 } };

/** every lens position of the film looking at its subject (houses there are left out) */
const sightLines = (): Ray[] => {
  const out: Ray[] = [];
  for (const s of SHOTS) for (let f = s.a - 8; f < s.b + 8; f += 2) {
    const c = camAt(s.id, Math.max(0, f)), o = V(...c.pos), look = V(...c.look);
    const fw = look.clone().sub(o), len = fw.length();
    fw.normalize();
    const rt = fw.clone().cross(V(0, 1, 0)).normalize(), up = rt.clone().cross(fw);
    const ty = Math.tan((c.fov * Math.PI) / 360), tx = ty * (9 / 16);
    for (const [sx, sy] of [[0, 0], [-0.6, 0], [0.6, 0], [0, 0.6], [0, -0.4]])
      out.push({ o, d: fw.clone().addScaledVector(rt, sx * tx).addScaledVector(up, sy * ty), len, core: sx === 0 && sy === 0 });
  }
  return out;
};

type Mats = Record<string, THREE.Material>;

// ---- hero horse dimensions (group origin on the ground at the horse's centre, facing -z) ----
const H_LEG = 1.0, H_BODY_Y0 = 1.0, H_BODY_Y1 = 5.0, H_BODY_W = 3.4, H_BODY_L = 9.0;
const DOOR_LOCAL: V3 = [-1.75, 3.5, -0.4]; // trapdoor panel centre on the -x flank
const headAt = (hz: number): V3 => [0, 7.8, hz - 7.2];

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private WU: Record<string, THREE.IUniform>;
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private horse = new THREE.Group();       // the hero (whole group moves when dragged)
  private horseUpper = new THREE.Group();  // neck + head + tail + door: hidden while half-built
  private doorPanel: THREE.Group;          // hinged trapdoor on the flank
  private bodyMesh: THREE.Mesh;            // scaled down to half height while under construction
  private scaffold = new THREE.Group();    // build scaffolding, shot 3 only
  private gateL = new THREE.Group(); private gateR = new THREE.Group(); // the gate leaves
  private ships: THREE.Group[] = [];       // sailing ships on the horizon
  private ropes: Strand[] = [];            // drag ropes (shot 6)
  private key = new THREE.Group();         // the ornamental key trophy (shot 10)
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root, M: Mats = {};
    // ---- sky + light ----
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          float dth = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5; // dither: no gradient banding
          c += dth * 0.006;
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK);
      this.clouds.push(m); R.add(m);
    }

    // ---- static Troy (batched) ----
    const b = new Batch();
    M.tower = lam("towerHD", () => ({ map: stoneHD("towerHD") }));
    M.wood = lam("wood", () => ({ map: beam() }));
    buildTroy(R, kit, sightLines());

    // water: the sea beyond the beach (same painterly shader as the old river)
    const wNear = waterNear(), wFar = waterFar();
    for (const t of [wNear, wFar]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; t.needsUpdate = true; }
    this.WU = {
      wNearC: { value: new THREE.Color() }, wMidC: { value: new THREE.Color() }, wFarC: { value: new THREE.Color() },
      wCrest: { value: new THREE.Color() }, wTrough: { value: new THREE.Color() }, wGlint: { value: new THREE.Color() },
      wShade: { value: new THREE.Vector3(0.5, 0.56, 0.72) }, wNearTex: { value: wNear }, wFarTex: { value: wFar }, wTime: { value: 0 },
    };
    const waterM = new THREE.MeshLambertMaterial({ color: 0xffffff });
    waterM.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.WU);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", WATER_DECL)
        .replace("#include <map_fragment>", WATER_COL)
        .replace("#include <lights_fragment_begin>", "float sunVis = 1.0;\n" + LFB)
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n  reflectedLight.directDiffuse = diffuseColor.rgb * mix(wShade, vec3(1.0), sunVis);\n  reflectedLight.indirectDiffuse = vec3(0.0);");
    };
    waterM.customProgramCacheKey = () => "sea1";
    const wm = new THREE.Mesh(quadUp(-1400, 1400, -1100, -262, 8, 8, -0.15), waterM); // sea below the beach (no z-fight)
    wm.receiveShadow = true;
    R.add(wm);

    // ---- the hero wooden horse (boxes + prisms, painted planks) ----
    const plankM = lam("horsePlanks", () => ({ map: planksHD() }));
    const trimM = lam("horseTrim", () => ({ color: "#7a4a2c" }));
    const legG = new THREE.BoxGeometry(0.7, H_LEG + 0.2, 0.9); legG.translate(0, (H_LEG + 0.2) / 2, 0);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const leg = new THREE.Mesh(legG, plankM); leg.position.set(sx * 1.05, 0, sz * 3.3); leg.castShadow = true; this.horse.add(leg);
    }
    const bodyG = boxGeo(V(-H_BODY_W / 2, H_BODY_Y0, -H_BODY_L / 2), V(H_BODY_W / 2, H_BODY_Y1, H_BODY_L / 2), 2, true);
    this.bodyMesh = new THREE.Mesh(bodyG, plankM); this.bodyMesh.castShadow = true; this.bodyMesh.receiveShadow = true; this.horse.add(this.bodyMesh);
    // the hollow trapdoor on the -x flank, hinged at its top edge
    this.doorPanel = new THREE.Group();
    this.doorPanel.position.set(-1.75, 4.45, -0.4);
    const leafG = boxGeo(V(-0.09, -1.85, -0.95), V(0.09, 0.02, 0.95), 0);
    const leaf = new THREE.Mesh(leafG, lam("horseDoor", () => ({ map: horseDoorHD() })));
    leaf.castShadow = true;
    this.doorPanel.add(leaf);
    this.horseUpper.add(this.doorPanel);
    // neck (beam) + head + ears + mane + tail, all in the "upper" group (hidden while half-built)
    const collar = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.7, 2.4), plankM); // collar: blends neck into the body
    collar.position.set(0, 6.0, -4.6); collar.rotation.x = -0.35; collar.castShadow = true; this.horseUpper.add(collar);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.8, 1.9), plankM);
    neck.position.set(0, 6.55, -5.55); neck.rotation.x = -0.45; neck.castShadow = true;
    this.horseUpper.add(neck);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.0, 3.0), plankM);
    head.position.set(0, 7.8, -7.2); head.castShadow = true;
    this.horseUpper.add(head);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.82, 1.92), lam("horseFace", () => ({ map: horseFaceHD() })));
    face.position.set(0, 7.8, -7.2 - 1.51); face.rotation.y = Math.PI; face.castShadow = false;
    this.horseUpper.add(face);
    for (const sx of [-0.55, 0.55]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.65, 0.36), trimM);
      ear.position.set(sx, 9.0, -6.8); this.horseUpper.add(ear);
    }
    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 2.7), trimM); // one mane wedge along the neck top
    mane.position.set(0, 8.15, -5.6); mane.rotation.x = -0.45; this.horseUpper.add(mane);
    for (let i = 0; i < 3; i++) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.3 - i * 0.06, 1.6 - i * 0.3, 0.24), trimM);
      t.position.set(0, 4.9 - i * 0.45, 4.6 + i * 0.1); t.rotation.x = 0.22 * i; this.horseUpper.add(t); // tail
    }
    this.horse.add(this.horseUpper);
    this.horse.traverse((o) => { o.receiveShadow = true; });
    R.add(this.horse);

    // ---- build scaffolding + plank pile (shot 3 only) ----
    const scM = M.wood;
    for (const [px, pz] of [[-3.4, -13.2], [3.4, -13.2], [-3.4, -4.8], [3.4, -4.8]] as const)
      for (const [yy, th] of [[0, 4.4], [2.2, 2.4]] as const) {
        const pole = new THREE.Mesh(new THREE.BoxGeometry(0.14, th, 0.14), scM);
        pole.position.set(px, yy + th / 2, pz); pole.castShadow = true; this.scaffold.add(pole);
      }
    for (const py of [1.2, 2.4, 3.6]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.16, 0.16), scM);
      rail.position.set(0, py, -13.2); this.scaffold.add(rail);
    }
    for (let i = 0; i < 7; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.34), scM);
      p.position.set(-2.5 + (i % 3) * 2.4, 0.1 + i * 0.13, -5.6 + (i % 2) * 0.9); p.rotation.y = i * 0.35; p.castShadow = true;
      this.scaffold.add(p);
    }
    this.scaffold.visible = false;
    R.add(this.scaffold);

    // ---- the Scaean gate leaves (closed until the Greeks open them in shot 7) ----
    const gateM = lam("gatePlanks", () => ({ map: beamHD() }));
    for (const s of [-1, 1]) {
      const g = s < 0 ? this.gateL : this.gateR;
      g.position.set(s * 4.9, 0, 0);
      const leafG2 = new THREE.Mesh(boxGeo(V(0, 0.2, -0.18), V(s * 4.75, 9.0, 0.18), 0), gateM);
      leafG2.castShadow = true; leafG2.receiveShadow = true; g.add(leafG2);
      const band = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.3, 0.5), trimM);
      band.position.set(s * 2.4, 7.6, 0); g.add(band);
      const band2 = band.clone(); band2.position.y = 2.2; g.add(band2);
      R.add(g);
    }

    // ---- sailing ships on the horizon (static hulls are batched; these three move in shot 4) ----
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.6, 11), lam("shipHull", () => ({ map: planksHD() })));
      hull.position.y = 0.8; hull.castShadow = true; g.add(hull);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 8.5, 8), lam("mast", () => ({ color: "#7a5a3a" })));
      mast.position.set(0, 5.2, 0.6); g.add(mast);
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 3.6), lam("sailUp", () => ({ color: "#e6dcc0", side: THREE.DoubleSide })));
      sail.position.set(0, 6.4, 0.85); g.add(sail);
      R.add(g); this.ships.push(g);
    }

    // ---- the ornamental key trophy (shot 10): bow, stem, teeth, gold with a plinth ----
    const goldM = lam("keyGold", () => ({ color: "#d9a83c" }));
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.26, 10, 22), goldM);
    bow.position.set(0, 3.3, 0); bow.castShadow = true; this.key.add(bow);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.6, 0.42), goldM);
    stem.position.set(0, 1.5, 0); stem.castShadow = true; this.key.add(stem);
    for (const [ty, tw] of [[0.45, 0.9], [0.95, 0.6]] as const) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.3, 0.4), goldM);
      tooth.position.set(0.3 + tw / 2 - 0.2, ty, 0); tooth.castShadow = true; this.key.add(tooth);
    }
    const plinth = new THREE.Mesh(boxGeo(V(-1.1, 0, -1.1), V(1.1, 0.3, 1.1), 0), lam("keyPlinth", () => ({ map: stoneHD("copeHD") })));
    plinth.receiveShadow = true; this.key.add(plinth);
    this.key.position.set(5.3, 0, 18.6); this.key.rotation.y = 0.5; this.key.visible = false;
    R.add(this.key);

    // ---- drag ropes (shot 6): strands rebuilt every frame from the horse's tail to the pullers' hands ----
    for (let i = 0; i < 2; i++) {
      const s = new Strand(4, 0.055, 0.055, lam("rope", () => ({ color: "#b08a4a" })), 1);
      this.ropes.push(s); R.add(s.mesh);
    }

    // the CAM agent's near framing objects (none in this short, kept for the contract)
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }
  }

  /** camera-relative sun, frozen per shot */
  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const ss = s as ShotDef & { sunAz?: number; sunEl?: number };
    const az = THREE.MathUtils.degToRad(ss.sunAz ?? SUN_SHOT[id]?.az ?? L.az), el = THREE.MathUtils.degToRad(ss.sunEl ?? SUN_SHOT[id]?.el ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], tau = s.tau(t), L = LIGHTS[s.light];
    // ---- camera ----
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    // ---- light rig: camera-relative sun frozen per shot, two-tone uniforms, shadow fit ----
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...LOOK[s.light].bounce); TONE.uSat.value = LOOK[s.light].sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    // ---- sky, fog, sun disc + halo, clouds ----
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const showSun = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
    }
    // ---- sea colours ----
    const W = this.WU, wc = K.water;
    untone(wc.near, W.wNearC.value); untone(wc.mid, W.wMidC.value); untone(wc.far, W.wFarC.value);
    untone(wc.crest, W.wCrest.value); untone(wc.trough, W.wTrough.value); untone(wc.glint, W.wGlint.value);
    W.wShade.value.set(...wc.shade); W.wTime.value = t;
    // ---- foreground framing objects ----
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;
    // ---- hero horse: build state, drag, trapdoor ----
    const hp = horsePos(f);
    this.horse.position.set(hp[0], 0, hp[2]);
    const building = id === 3;
    this.horseUpper.visible = !building;
    this.bodyMesh.scale.y = building ? 0.45 : 1;
    this.scaffold.visible = building;
    this.doorPanel.rotation.z = -1.5 * doorState(id, t) * (1 + 0.04 * Math.sin(t * 2)); // swings out and down
    // ---- gate leaves ----
    const gu = gateState(id, t);
    this.gateL.rotation.y = -gu * 1.85; this.gateR.rotation.y = gu * 1.85;
    // ---- sailing ships (drift out to sea during shot 4) ----
    for (let i = 0; i < this.ships.length; i++) {
      const g = this.ships[i];
      const away = id >= 4 ? Math.max(0, tau - 14.75) * 14 : 0;
      g.position.set(-70 + i * 55, 0, -300 - away - i * 18);
      g.rotation.y = 0.15 * Math.sin(t * 0.5 + i);
      g.visible = id >= 2;
    }
    // ---- the key trophy ----
    this.key.visible = id === 10;
    // ---- drag ropes: from the horse's tail to the pullers' hand line behind it ----
    const pulling = s.crowd === "pull" && f < 940;
    for (let i = 0; i < 2; i++) {
      const sx = i ? 1 : -1;
      if (pulling) {
        this.ropes[i].mesh.visible = true;
        this.ropes[i].set([V(sx * 1.0, 4.4, hp[2] + 4.4), V(sx * 1.4, 3.6, hp[2] + 6.4), V(sx * 1.8, 1.25, hp[2] + 8.6)]);
      } else this.ropes[i].mesh.visible = false;
    }
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { gate: gu, door: doorState(id, t) }, { pos: cam.position, right });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const tint = s.light === "golden" ? "#ffcf9e" : "#ffffff";
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      if (a.mat.emissiveMap) a.mat.emissive.set(tint);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e2 = this.fx(fi++);
      e2.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e2.use(!!p.soft);
      e2.mesh.visible = true;
      e2.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e2.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e2.mesh.quaternion.copy(cam.quaternion); e2.mesh.rotateZ(p.rot ?? 0); }
      e2.mesh.scale.set(p.w, p.h, 1);
      fused.push(e2);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e2 of fused) e2.bind();
    return focus;
  }
}

const WATER_DECL = `#include <common>
varying vec3 vWP;
uniform vec3 wNearC, wMidC, wFarC, wCrest, wTrough, wGlint, wShade;
uniform sampler2D wNearTex, wFarTex;
uniform float wTime;`;
const WATER_COL = `
  vec3 wV = vWP - cameraPosition;
  float wd = length(wV);
  float wDep = asin(clamp(-wV.y / wd, 0.0, 1.0));
  float wf = 1.0 - smoothstep(0.0, 0.42, wDep);
  vec3 wc = mix(mix(wNearC, wMidC, smoothstep(0.0, 0.55, wf)), wFarC, smoothstep(0.55, 1.0, wf));
  vec2 wp = vWP.xz + vec2(0.35 * wTime, 0.0);
  vec4 mk = mix(texture2D(wNearTex, wp / 8.0), texture2D(wFarTex, wp / 40.0 + 0.37), smoothstep(25.0, 90.0, wd));
  wc = mix(wc, wTrough, mk.g * 0.6);
  wc = mix(wc, wCrest, mk.r * 0.7);
  wc = mix(wc, wGlint, mk.b * (0.3 + 0.5 * wf));
  diffuseColor.rgb = wc;`;

/** horizontal quad facing up at height D0 + dy covering x0..x1, z0..z1 (z0 < z1) */
function quadUp(x0: number, x1: number, z0: number, z1: number, u: number, v: number, dy = 0) {
  const y = D0 + dy, g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}
