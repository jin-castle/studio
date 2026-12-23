// Interactive exploded view of a generic camera module (not a specific product; sizes are stylised).
// Drag to rotate, click a part to select it, slider to explode, "단면" for a quarter cutaway,
// "빛 경로" for the rays. Renders only while on screen.
// Capture hook: __demo.set(explode 0..1, part index or -1, azimuth rad or null, cut bool)
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

const wrap = document.getElementById('demo3d');
const canvas = wrap.querySelector('canvas');
const labelsEl = wrap.querySelector('.labels');
const leadersEl = wrap.querySelector('.leaders');
const slider = document.getElementById('explode');
const listEl = document.getElementById('partlist');
const card = document.getElementById('partcard');
const btnCut = document.getElementById('btn-cut');
const btnRay = document.getElementById('btn-ray');
const btnReset = document.getElementById('btn-reset');
const STILL = /[?&]still/.test(location.search);
const EN = document.documentElement.lang === 'en';
const tr = (ko, en) => (EN ? en : ko);          // the page has a Korean and an English edition
const NOBLOOM = /[?&]nobloom/.test(location.search);

// ---------- renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
let pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(pixelRatio);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.42;
scene.background = (() => {                    // ice-theme backdrop: #0e3a72 -> #071d40 -> #020813
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'), gr = g.createRadialGradient(290, 240, 0, 290, 240, 400);
  gr.addColorStop(0, '#0e3a72'); gr.addColorStop(0.46, '#071d40'); gr.addColorStop(1, '#020813');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
const HOME = new THREE.Vector3(4.9, 2.7, 5.8);            // azimuth ~40 deg: looks into the cut quadrant
camera.position.copy(HOME);
const controls = new OrbitControls(camera, canvas);
controls.enableZoom = false;
controls.enablePan = false;
controls.enableDamping = true;
controls.minPolarAngle = 0.5;
controls.maxPolarAngle = 1.72;
controls.target.set(0, 0.3, 0);
canvas.style.touchAction = 'pan-y';                        // vertical swipes keep scrolling the page
let touched = false;                                       // idle sway stops once the user drags
controls.addEventListener('start', () => { touched = true; });

scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x04161f, 0.8));
const key = new THREE.DirectionalLight(0xffffff, 1.9); key.position.set(4, 7, 5); scene.add(key);
const rim = new THREE.DirectionalLight(0xa9d8ff, 1.8); rim.position.set(-6, 2.5, -4); scene.add(rim);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.5, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());
let useBloom = !NOBLOOM;

// ---------- helpers ----------
const ACC = new THREE.Color(0xa9d8ff);
const DS = THREE.DoubleSide;
const std = o => new THREE.MeshStandardMaterial(o);
const phys = o => new THREE.MeshPhysicalMaterial(o);
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); return b; };

// Lathe normals are smoothed along the profile, which rounds off every machined edge.
// Keep each profile segment flat and smooth only around the axis.
function crisp(geo) {
  const g = geo.toNonIndexed(); g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const cl = Math.hypot(cx, cz) || 1, ny = n.getY(i);
    const nr = (n.getX(i) * cx + n.getZ(i) * cz) / cl;       // signed radial part of the face normal
    for (let k = 0; k < 3; k++) {
      const x = p.getX(i + k), z = p.getZ(i + k), l = Math.hypot(x, z);
      n.setXYZ(i + k, nr * (l > 1e-6 ? x / l : cx / cl), ny, nr * (l > 1e-6 ? z / l : cz / cl));
    }
  }
  return g;
}

// Solid of revolution from a closed [r, y] profile. cut = remove the +x/+z quadrant and cap the faces.
function lathe(profile, mat, capMat, cut, sharp = true) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y)); pts.push(pts[0].clone());
  const g = new THREE.Group(), fix = sharp ? crisp : (x => x);
  if (!cut) { g.add(new THREE.Mesh(fix(new THREE.LatheGeometry(pts, 96)), mat)); return g; }
  g.add(new THREE.Mesh(fix(new THREE.LatheGeometry(pts, 72, Math.PI / 2, Math.PI * 1.5)), mat));
  const sg = new THREE.ShapeGeometry(new THREE.Shape(pts));
  [Math.PI / 2, 0].forEach(phi => { const c = new THREE.Mesh(sg, capMat); c.rotation.y = phi - Math.PI / 2; g.add(c); });
  return g;
}
const ring = (r0, r1, y0, y1) => [[r0, y0], [r1, y0], [r1, y1], [r0, y1]];

// lens half-section: te = edge thickness, s1/s2 = sag of top/bottom surface (negative = concave)
function lensProfile(R, te, s1, s2) {
  const pts = [], N = 14;
  for (let i = 0; i <= N; i++) { const r = R * i / N; pts.push([r, te / 2 + s1 * (1 - (r / R) ** 2)]); }
  for (let i = N; i >= 0; i--) { const r = R * i / N; pts.push([r, -te / 2 - s2 * (1 - (r / R) ** 2)]); }
  return pts;
}

// square frame from four bars; cut = leave the +x/+z quadrant open
function sqFrame(outer, t, h, mat, cut, y = 0) {
  const g = new THREE.Group(), o = outer, a = (o - t) / 2, inner = o - 2 * t;
  g.add(box(o, h, t, mat, 0, y, -a));
  g.add(box(t, h, inner, mat, -a, y, 0));
  if (cut) { g.add(box(o / 2, h, t, mat, -o / 4, y, a)); g.add(box(t, h, inner / 2, mat, a, y, -inner / 4)); }
  else { g.add(box(o, h, t, mat, 0, y, a)); g.add(box(t, h, inner, mat, a, y, 0)); }
  return g;
}

function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const pixelTex = () => canvasTex(512, (g, s) => {
  g.fillStyle = '#06182c'; g.fillRect(0, 0, s, s);
  const n = 48, d = s / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    g.fillStyle = ['#2f7fb8', '#1d5a8c', '#1d5a8c', '#3b93cf'][(x % 2) + 2 * (y % 2)];
    g.fillRect(x * d + 1.5, y * d + 1.5, d - 3, d - 3);
  }
});
const traceTex = () => canvasTex(1024, (g, s) => {
  g.fillStyle = '#051a30'; g.fillRect(0, 0, s, s);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.lineWidth = 3; g.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    let x = Math.round(rnd() * 32) * 32, y = Math.round(rnd() * 32) * 32;
    g.strokeStyle = `rgba(169,216,255,${0.16 + rnd() * 0.22})`;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 3; k++) { if (rnd() > 0.5) x += (Math.round(rnd() * 8) - 4) * 32; else y += (Math.round(rnd() * 8) - 4) * 32; g.lineTo(x, y); }
    g.stroke();
    g.fillStyle = 'rgba(228,244,255,.55)'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
  }
});
const coilTex = () => { const t = canvasTex(64, (g, s) => { for (let y = 0; y < s; y += 4) { g.fillStyle = y % 8 ? '#bcd9ee' : '#6d94b3'; g.fillRect(0, y, s, 4); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 6); return t; };
const glowTex = () => canvasTex(128, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(228,244,255,1)'); gr.addColorStop(0.25, 'rgba(169,216,255,.55)'); gr.addColorStop(1, 'rgba(169,216,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
});

// ---------- parts ----------
// rest / out: group y when assembled / exploded.  hw: half width used for the label leader.
// make(m, cut) builds the part from its own materials m; only parts that enclose others have a cut form.
const LENS_Y = [0.72, 0.42, 0.1];
const PARTS = [
  { name: tr('커버 글라스', 'Cover glass'), desc: tr('긁힘과 먼지를 막는 창', 'Window that keeps out scratches and dust'),
    more: tr('긁힘과 먼지를 막는 창입니다. 가장 바깥 면이라 단단하고 반사가 적은 유리를 씁니다.', 'A window that keeps out scratches and dust. As the outermost surface, it uses hard, low-reflection glass.'),
    rest: 1.06, out: 3.3, hw: 1.2,
    mats: () => ({ glass: phys({ color: 0xcfe9ff, roughness: 0.03, transparent: true, opacity: 0.2, side: DS, depthWrite: false }),
                   bezel: std({ color: 0xc3d3df, roughness: 0.28, metalness: 0.95 }) }),
    make: (m) => { const g = new THREE.Group(); g.add(box(2.24, 0.06, 2.24, m.glass)); g.add(sqFrame(2.4, 0.08, 0.1, m.bezel, false)); return g; } },

  { name: tr('렌즈 배럴', 'Lens barrel'), desc: tr('렌즈 사이 간격을 잡아 주는 통', 'Tube that sets the spacing between lenses'),
    more: tr('렌즈를 담는 통입니다. 렌즈가 기울거나 어긋나지 않게 안쪽 턱에 차례로 앉힙니다.', 'The tube that holds the lenses. Each lens sits on a step inside, so none can tilt or shift.'),
    rest: 0, out: 2.0, hw: 0.86, cuttable: true,
    mats: () => ({ metal: std({ color: 0xb9c9d6, roughness: 0.3, metalness: 0.95, side: DS }),
                   cap: std({ color: 0xe4f4ff, emissive: 0xa9d8ff, emissiveIntensity: 0.16, roughness: 0.7, metalness: 0.1, side: DS }) }),
    make: (m, cut) => {
      const p = [[0.82, -0.04], [0.82, 0.03], [0.76, 0.03]];
      for (let y = 0.09; y < 0.5; y += 0.075) p.push([0.76, y], [0.79, y + 0.02], [0.79, y + 0.04], [0.76, y + 0.06]);   // thread
      p.push([0.76, 0.62], [0.7, 0.72], [0.7, 0.9], [0.62, 0.95], [0.4, 0.95], [0.44, 0.88], [0.62, 0.84],
             [0.62, 0.6], [0.66, 0.58], [0.66, 0.28], [0.7, 0.26], [0.7, -0.04]);
      return lathe(p, m.metal, m.cap, cut);
    } },

  { name: tr('렌즈 3매', 'Three lenses'), desc: tr('빛을 모아 센서에 상을 맺음', 'Focus light into an image on the sensor'),
    more: tr('빛을 모아 센서에 상을 맺습니다. 볼록 렌즈와 오목 렌즈를 섞어 색 번짐과 가장자리 흐림을 줄입니다.', 'They focus light into an image on the sensor. Mixing convex and concave lenses reduces colour fringing and soft edges.'),
    rest: 0, out: 0.25, hw: 0.7, cuttable: true, spread: 1.0,
    mats: () => ({ lens: phys({ color: 0xdff2ff, roughness: 0.02, transparent: true, opacity: 0.4, clearcoat: 1, side: DS, depthWrite: false }),
                   cap: phys({ color: 0xe4f4ff, emissive: 0xa9d8ff, emissiveIntensity: 0.3, roughness: 0.4, transparent: true, opacity: 0.72, side: DS, depthWrite: false }),
                   spacer: std({ color: 0x0b1c2e, roughness: 0.6, metalness: 0.3, side: DS }),
                   scap: std({ color: 0x5d8fab, roughness: 0.7, side: DS }) }),
    make: (m, cut) => {
      const g = new THREE.Group();
      [lensProfile(0.6, 0.05, 0.13, 0.05), lensProfile(0.64, 0.13, -0.05, -0.04), lensProfile(0.68, 0.05, 0.11, -0.02)].forEach((pr, i) => {
        const l = lathe(pr, m.lens, m.cap, cut, false); l.position.y = l.userData.y0 = LENS_Y[i]; g.add(l);
      });
      [[0.57, 0.6, 0.62], [0.26, 0.62, 0.66]].forEach(([y, r0, r1]) => {
        const s = lathe(ring(r0, r1, -0.02, 0.02), m.spacer, m.scap, cut); s.position.y = s.userData.y0 = y; g.add(s);
      });
      return g;
    } },

  { name: tr('액추에이터', 'Actuator'), desc: tr('렌즈를 움직여 초점을 맞춤', 'Moves the lens to focus'),
    more: tr('렌즈를 움직여 초점을 맞춥니다. 코일에 전류가 흐르면 자석과의 힘으로 배럴이 위아래로 움직입니다.', 'It moves the lens to focus. Current in the coil pushes against the magnets and shifts the barrel up or down.'),
    rest: 0.25, out: -0.55, hw: 1.16, cuttable: true,
    mats: () => ({ body: std({ color: 0x5d8fab, roughness: 0.4, metalness: 0.45 }),
                   magnet: std({ color: 0x0b1c2e, roughness: 0.5, metalness: 0.6 }),
                   coil: std({ color: 0xe4f4ff, map: coilTex(), emissive: 0xa9d8ff, emissiveIntensity: 0.22, roughness: 0.45, metalness: 0.3, side: DS }),
                   ccap: std({ color: 0xe4f4ff, emissive: 0xa9d8ff, emissiveIntensity: 0.5, side: DS }),
                   spring: std({ color: 0xc3d3df, roughness: 0.3, metalness: 0.95, side: DS }) }),
    make: (m, cut) => {
      const g = new THREE.Group();
      g.add(sqFrame(2.3, 0.12, 0.9, m.body, cut));
      const d = 0.96;                                        // magnets sit just inside the walls
      g.add(box(1.1, 0.5, 0.1, m.magnet, 0, -0.08, -d)); g.add(box(0.1, 0.5, 1.1, m.magnet, -d, -0.08, 0));
      if (cut) { g.add(box(0.55, 0.5, 0.1, m.magnet, -0.275, -0.08, d)); g.add(box(0.1, 0.5, 0.55, m.magnet, d, -0.08, -0.275)); }
      else { g.add(box(1.1, 0.5, 0.1, m.magnet, 0, -0.08, d)); g.add(box(0.1, 0.5, 1.1, m.magnet, d, -0.08, 0)); }
      const coil = lathe(ring(0.82, 0.88, -0.3, 0.14), m.coil, m.ccap, cut); g.add(coil);
      const sp = lathe(ring(0.8, 1.04, 0.43, 0.45), m.spring, m.spring, cut); g.add(sp);
      return g;
    } },

  { name: tr('적외선 차단 필터', 'IR-cut filter'), desc: tr('눈에 안 보이는 빛을 걸러 색을 바로잡음', 'Blocks invisible light so colours come out right'),
    more: tr('눈에 보이지 않는 적외선을 걸러 냅니다. 센서는 적외선에도 반응해서, 거르지 않으면 사진이 붉게 나옵니다.', 'It blocks infrared light, which the eye cannot see. The sensor responds to infrared too, so without the filter photos come out reddish.'),
    rest: -0.12, out: -1.3, hw: 0.86,
    mats: () => ({ glass: phys({ color: 0x7fb8ff, roughness: 0.04, transparent: true, opacity: 0.34, side: DS, depthWrite: false }),
                   holder: std({ color: 0x0b1c2e, roughness: 0.55, metalness: 0.4 }) }),
    make: (m) => { const g = new THREE.Group(); g.add(box(1.52, 0.04, 1.52, m.glass)); g.add(sqFrame(1.68, 0.08, 0.07, m.holder, false)); return g; } },

  { name: tr('이미지 센서', 'Image sensor'), desc: tr('빛을 전기 신호로 바꿈', 'Turns light into electrical signals'),
    more: tr('빛을 전기 신호로 바꿉니다. 화소마다 받은 빛의 양을 숫자로 내보냅니다.', 'It turns light into electrical signals. Each pixel reports how much light it received as a number.'),
    rest: -0.315, out: -1.9, hw: 0.84,
    mats: () => ({ pkg: std({ color: 0x0b1c2e, roughness: 0.55, metalness: 0.35 }),
                   die: std({ color: 0xffffff, map: pixelTex(), emissive: 0x2a6fa3, emissiveIntensity: 0.4, roughness: 0.25, metalness: 0.5 }),
                   bond: std({ color: 0xe4f4ff, roughness: 0.3, metalness: 0.9 }) }),
    make: (m) => {
      const g = new THREE.Group();
      g.add(box(1.66, 0.12, 1.66, m.pkg));
      g.add(box(1.3, 0.03, 1.3, m.pkg, 0, 0.075, 0));
      const top = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 1.24), m.die); top.rotation.x = -Math.PI / 2; top.position.y = 0.092; g.add(top);
      for (let i = 0; i < 16; i++) [-1, 1].forEach(s => g.add(box(0.11, 0.012, 0.012, m.bond, s * 0.72, 0.08, -0.56 + i * 0.075)));
      return g;
    } },

  { name: tr('기판', 'Circuit board'), desc: tr('신호를 밖으로 내보냄', 'Carries the signal out'),
    more: tr('센서 신호를 커넥터까지 전달하고 전원을 공급합니다.', 'It carries the sensor signal to the connector and supplies power.'),
    rest: -0.42, out: -2.5, hw: 1.42,
    mats: () => ({ board: std({ color: 0x06203a, roughness: 0.6, metalness: 0.2 }),
                   top: std({ color: 0xffffff, map: traceTex(), emissive: 0x1d5a8c, emissiveIntensity: 0.25, roughness: 0.55, metalness: 0.3 }),
                   part: std({ color: 0xc3d3df, roughness: 0.35, metalness: 0.9 }),
                   chip: std({ color: 0x0b1c2e, roughness: 0.5, metalness: 0.4 }) }),
    make: (m) => {
      const g = new THREE.Group();
      g.add(box(2.8, 0.09, 2.8, m.board));
      const top = new THREE.Mesh(new THREE.PlaneGeometry(2.76, 2.76), m.top); top.rotation.x = -Math.PI / 2; top.position.y = 0.047; g.add(top);
      g.add(box(1.05, 0.04, 1.0, m.board, -1.9, -0.02, 0.35));                       // flex tail
      g.add(box(0.26, 0.11, 0.8, m.chip, -2.25, 0.055, 0.35));                        // connector
      for (let i = 0; i < 7; i++) [-1.24, 1.24].forEach(x => g.add(box(0.14, 0.035, 0.09, m.part, x, 0.065, -0.9 + i * 0.3)));
      [[-1.05, -1.18], [1.0, 1.2], [0.2, -1.2]].forEach(([x, z]) => g.add(box(0.3, 0.07, 0.2, m.chip, x, 0.08, z)));
      return g;
    } },
];

const root = new THREE.Group();
scene.add(root);
PARTS.forEach((p, i) => {
  p.group = new THREE.Group();
  p.m = p.mats();
  p.full = p.make(p.m, false); p.group.add(p.full);
  if (p.cuttable) { p.cut = p.make(p.m, true); p.cut.visible = false; p.group.add(p.cut); }
  p.group.position.y = p.rest;
  p.group.traverse(o => { if (o.isMesh) o.userData.part = i; });
  p.list = Object.values(p.m);
  p.list.forEach(m => { m.userData.c0 = m.color.clone(); m.userData.e0 = m.emissive.clone(); m.userData.ei0 = m.emissiveIntensity; });
  root.add(p.group);
});
const [COVER, , LENS, , , SENSOR, PCB] = PARTS;

// soft glow under the board so the module does not float in a void
const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8),
  new THREE.MeshBasicMaterial({ map: glowTex(), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
floor.rotation.x = -Math.PI / 2; scene.add(floor);

// ---------- light path: a ring of rays converging through the lenses onto the sensor ----------
const RAYN = 8, R0 = 0.3, SHRINK = [1, 1, 0.8, 0.58, 0];
const rayMat = new LineMaterial({ color: 0xd4ecff, linewidth: 1.6, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
const rayGroup = new THREE.Group(); scene.add(rayGroup);
const rays = [];
for (let i = 0; i < RAYN; i++) {
  const a = (i + 0.5) / RAYN * Math.PI * 2, geo = new LineGeometry();
  geo.setPositions(new Float32Array(15));
  const line = new Line2(geo, rayMat); line.frustumCulled = false; rayGroup.add(line);
  rays.push({ sx: Math.sin(a), sz: Math.cos(a), geo, y: new Float32Array(5) });
}
const pulses = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 10, 8),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }), RAYN * 2);
pulses.frustumCulled = false; rayGroup.add(pulses);
const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
rayGroup.add(flare);
const tmp = new THREE.Object3D();

function updateRays(t) {
  const ys = [COVER.group.position.y + 1.0,
    ...LENS_Y.map(y0 => LENS.group.position.y + y0 * (1 + LENS.spread * e)),
    SENSOR.group.position.y + 0.1];
  rays.forEach((r, i) => {
    const arr = r.geo.attributes.instanceStart.data.array;
    for (let s = 0; s < 4; s++) {
      arr[s * 6] = r.sx * R0 * SHRINK[s]; arr[s * 6 + 1] = ys[s]; arr[s * 6 + 2] = r.sz * R0 * SHRINK[s];
      arr[s * 6 + 3] = r.sx * R0 * SHRINK[s + 1]; arr[s * 6 + 4] = ys[s + 1]; arr[s * 6 + 5] = r.sz * R0 * SHRINK[s + 1];
    }
    r.geo.attributes.instanceStart.data.needsUpdate = true;
    for (let k = 0; k < 2; k++) {                            // two pulses per ray, travelling down in y
      const u = (t * 0.22 + k * 0.5 + i * 0.137) % 1, y = ys[0] + (ys[4] - ys[0]) * u;
      let s = 0; while (s < 3 && y < ys[s + 1]) s++;
      const f = (y - ys[s]) / (ys[s + 1] - ys[s]), k0 = SHRINK[s] + (SHRINK[s + 1] - SHRINK[s]) * f;
      tmp.position.set(r.sx * R0 * k0, y, r.sz * R0 * k0); tmp.updateMatrix();
      pulses.setMatrixAt(i * 2 + k, tmp.matrix);
    }
  });
  pulses.instanceMatrix.needsUpdate = true;
  flare.position.set(0, ys[4], 0);
  flare.scale.setScalar(0.5 + 0.05 * Math.sin(t * 3));
}

// ---------- labels, part list, card ----------
const NS = 'http://www.w3.org/2000/svg';
PARTS.forEach((p, i) => {
  p.lab = document.createElement('div'); p.lab.className = 'lab'; p.lab.textContent = p.name; labelsEl.appendChild(p.lab);
  p.line = document.createElementNS(NS, 'line'); p.dot = document.createElementNS(NS, 'circle'); p.dot.setAttribute('r', 2.5);
  leadersEl.appendChild(p.line); leadersEl.appendChild(p.dot);
  const li = document.createElement('li'), b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = '<strong></strong><span></span>';
  b.firstChild.textContent = p.name; b.lastChild.textContent = p.desc;
  b.addEventListener('click', () => { if (target < 0.6) setExplode(1); select(active === i ? -1 : i); });
  li.appendChild(b); listEl.appendChild(li); p.btn = b;
});

let active = -1, hover = -1;
function select(i) {
  active = i; touched = true;
  PARTS.forEach((p, k) => {
    const sel = k === i, dim = i >= 0 && !sel;
    p.btn.classList.toggle('on', sel);
    p.lab.classList.toggle('on', sel);
    p.lab.classList.toggle('dim', dim);
    p.list.forEach(m => {
      m.color.copy(m.userData.c0).multiplyScalar(dim ? 0.3 : 1);
      if (sel) { m.emissive.copy(m.userData.e0).lerp(ACC, 0.45); m.emissiveIntensity = Math.max(m.userData.ei0, 0.42); }
      else { m.emissive.copy(m.userData.e0); m.emissiveIntensity = m.userData.ei0 * (dim ? 0.3 : 1); }
    });
  });
  card.hidden = i < 0;
  if (i >= 0) { card.querySelector('strong').textContent = PARTS[i].name; card.querySelector('p').textContent = PARTS[i].more; }
}

let e = 0, target = 0, played = false, cutOn = false;
function setExplode(x) { target = x; slider.value = x; played = true; }
slider.addEventListener('input', () => { target = +slider.value; played = true; });
function setCut(on) {
  cutOn = on; btnCut.setAttribute('aria-pressed', on);
  PARTS.forEach(p => { if (p.cut) { p.cut.visible = on; p.full.visible = !on; } });
}
btnCut.addEventListener('click', () => { setCut(!cutOn); played = true; });
btnRay.addEventListener('click', () => { rayGroup.visible = !rayGroup.visible; btnRay.setAttribute('aria-pressed', rayGroup.visible); });
btnReset.addEventListener('click', () => { select(-1); setCut(false); setExplode(0); camera.position.copy(HOME).setLength(dist); touched = false; t0 = performance.now(); swayPrev = 0; });

// picking: a click (not a drag) on a part selects it
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(ev) {
  const r = canvas.getBoundingClientRect();
  ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera);
  for (const h of ray.intersectObject(root, true)) {
    let o = h.object, shown = true;
    while (o && o !== root) { if (!o.visible) { shown = false; break; } o = o.parent; }
    if (shown) return h.object.userData.part;
  }
  return -1;
}
let down = null;
canvas.addEventListener('pointerdown', ev => { down = [ev.clientX, ev.clientY]; });
canvas.addEventListener('pointerup', ev => {
  if (!down || Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 5) return;
  const i = pick(ev); select(i === active ? -1 : i);
});
canvas.addEventListener('pointermove', ev => {
  if (ev.pointerType !== 'mouse' || ev.buttons) return;
  const i = pick(ev);
  if (i === hover) return;
  if (hover >= 0) PARTS[hover].lab.classList.remove('hov');
  hover = i; canvas.style.cursor = i >= 0 ? 'pointer' : '';
  if (i >= 0) PARTS[i].lab.classList.add('hov');
});

// ---------- frame ----------
const camDist = (x, sel) => (8.4 + 7.4 * x) * (sel ? 0.78 : 1) * (camera.aspect < 0.9 ? 0.96 : 1);
const camY = x => 0.3 + 0.2 * x;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const v = new THREE.Vector3(), right = new THREE.Vector3(), off = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
let W = 1, H = 1, dist = HOME.length(), t0 = performance.now(), swayPrev = 0;
function resize() {
  W = wrap.clientWidth; H = wrap.clientHeight;
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(W, H, false);
  composer.setPixelRatio(pixelRatio); composer.setSize(W, H);
  bloom.resolution.set(W / 2, H / 2);
  rayMat.resolution.set(W, H);
  camera.aspect = W / H;
  camera.fov = W / H < 0.9 ? 42 : 30;                      // tall phone frame needs a wider view
  camera.updateProjectionMatrix();
  leadersEl.setAttribute('viewBox', `0 0 ${W} ${H}`);
}
new ResizeObserver(resize).observe(wrap);
resize();

function frame(now = performance.now()) {
  const t = (now - t0) / 1000, k = STILL ? 1 : 0.085;
  e += (target - e) * k;
  PARTS.forEach(p => {
    p.group.position.y = p.rest + (p.out - p.rest) * e;
    if (p.spread) [p.full, p.cut].forEach(g => g.children.forEach(c => { c.position.y = c.userData.y0 * (1 + p.spread * e); }));
  });
  floor.position.y = PCB.group.position.y - 0.25;
  if (rayGroup.visible) updateRays(t);

  // camera: dolly out as the stack opens, move in on a selected part, sway gently until touched
  const sel = active >= 0 ? PARTS[active] : null;
  const goalY = sel ? sel.group.position.y : camY(e);
  const goalD = camDist(e, sel);
  controls.target.y += (goalY - controls.target.y) * k;
  off.copy(camera.position).sub(controls.target);
  dist += (goalD - dist) * k;
  const sway = touched || STILL ? swayPrev : 0.3 * Math.sin(t * 0.45);
  off.applyAxisAngle(UP, sway - swayPrev); swayPrev = sway;
  camera.position.copy(controls.target).add(off.setLength(dist));
  controls.update();

  if (useBloom) composer.render(); else renderer.render(scene, camera);

  // leaders: from the part's edge on the camera's right to a fixed label column
  const show = smooth(0.3, 0.7, e);
  right.setFromMatrixColumn(camera.matrixWorld, 0);
  const colX = W * 0.74;
  PARTS.forEach(p => {
    v.set(0, p.group.position.y + (p === PARTS[1] ? 0.4 : p === LENS ? LENS_Y[1] * (1 + e) : 0), 0).addScaledVector(right, p.hw).project(camera);
    const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
    const lx = Math.max(colX, x + 24);
    p.lab.style.opacity = show;
    p.lab.style.transform = `translate(${lx}px, ${y - 11}px)`;
    p.line.setAttribute('x1', x); p.line.setAttribute('y1', y); p.line.setAttribute('x2', lx); p.line.setAttribute('y2', y);
    p.line.style.opacity = show; p.dot.style.opacity = show;
    p.dot.setAttribute('cx', x); p.dot.setAttribute('cy', y);
  });
}

// run only while the stage is on screen; first appearance plays the explode once.
// If the first 90 frames average under ~30 fps, drop bloom and render at 1x.
let visible = false, raf = 0, nFrames = 0, tStart = 0;
function loop(now) {
  if (!visible) return;
  frame(now);
  if (useBloom && !STILL && ++nFrames === 90) {
    if ((now - tStart) / 90 > 34) { useBloom = false; pixelRatio = 1; resize(); }
  }
  raf = requestAnimationFrame(loop);
}
new IntersectionObserver(es => {
  visible = es[0].isIntersecting;
  cancelAnimationFrame(raf);
  if (visible) {
    if (!played) { played = true; setTimeout(() => { if (+slider.value === 0) setExplode(1); }, 900); }
    nFrames = 0; tStart = performance.now();
    raf = requestAnimationFrame(loop);
  }
}, { threshold: 0.25 }).observe(wrap);

window.__demo = {
  set(x, part = -1, az = null, cut = false) {
    target = e = x; slider.value = x; played = true; setCut(cut); select(part);
    if (az !== null) { const r = Math.hypot(HOME.x, HOME.z); camera.position.set(r * Math.sin(az), HOME.y, r * Math.cos(az)); }
    dist = camDist(x, part >= 0);
    controls.target.y = part >= 0 ? PARTS[part].rest + (PARTS[part].out - PARTS[part].rest) * x : camY(x);
    frame(); frame();
  },
};
