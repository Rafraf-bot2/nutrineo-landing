// NutriNeo · variante 3D de la landing.
// Un téléphone Three.js dont l'écran est du vrai HTML (CSS3DRenderer), piloté par le scroll :
// photo côté client, rotation, liste des clients, swipe à droite, swipe à gauche + retour,
// rotation, fil côté client. Le temps de l'histoire T = n° du chapitre + avancée dans le chapitre.
import * as THREE from 'three';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const range = (t, a, b) => clamp((t - a) / (b - a));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeIn = (t) => t * t * t;
const smoothstep = (a, b, v) => { const t = range(v, a, b); return t * t * (3 - 2 * t); };
// rises a→b, holds, falls c→d
const bump = (t, a, b, c, d) => range(t, a, b) * (1 - range(t, c, d));
const DEG = Math.PI / 180;

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── Device, in CSS px: 1 world unit = 1 point of the app's 393×852 screen ──
const SW = 393, SH = 852, BEZEL = 14;
const W = SW + BEZEL * 2, H = SH + BEZEL * 2, R = 66, D = 46, BEV = 7;
const FOV = 26, TAN = Math.tan((FOV / 2) * DEG);

// Spin midpoints: the screen faces away, the content switches side
const SPIN1 = [1.63, 1.95], SPIN2 = [4.70, 4.97];
const MID1 = (SPIN1[0] + SPIN1[1]) / 2, MID2 = (SPIN2[0] + SPIN2[1]) / 2;

const stage = document.querySelector('.stage');
const story = $('story');
const dev = $('dev');
const chapters = [...document.querySelectorAll('.chapter')];
const copies = chapters.map((c) => c.querySelector('.step-text'));
const bar = $('chapters');
const barButtons = [...bar.querySelectorAll('button')];

// ── Renderers ─────────────────────────────────────────────────────────────
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 40000);
const cssRenderer = new CSS3DRenderer({ element: $('css3d') });

let gl = null;
try {
  gl = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, alpha: true, powerPreference: 'high-performance' });
  gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.05;
} catch (err) {
  gl = null; // no WebGL: the screen keeps a CSS frame and still moves in 3D
  $('gl').remove();
}

const phone = new THREE.Group();
scene.add(phone);

// The HTML screen, placed on the glass. Without WebGL it gets a CSS bezel.
let screenEl = dev;
if (!gl) {
  const frame = document.createElement('div');
  frame.className = 'dev-frame';
  dev.parentNode.insertBefore(frame, dev);
  frame.appendChild(dev);
  screenEl = frame;
}
const screenObj = new CSS3DObject(screenEl);
screenObj.position.z = D / 2 + 0.6;
screenEl.style.pointerEvents = 'none';
phone.add(screenObj);

// ── The phone body ────────────────────────────────────────────────────────
function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

function logoTexture() {
  // NutriNeo symbol (assets/favicon.svg), drawn in cream for the back glass
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.scale(2, 2);
  g.fillStyle = '#FCFBF9';
  g.fill(new Path2D('M51.6 236.5Q44.8 238.3 42.1 235.7Q39.5 233.1 40.9 226.3L48.1 192.8Q50 184 45.3 176.3C26.8 138.2 36.6 92.5 69.1 65.3C101.6 38.2 148.4 36.8 182.5 61.9C216.6 87 229.2 132.1 213 171.2C196.8 210.3 156 233.3 114.2 227Q100 224 91.3 226.3ZM83.8 181H108.8V139.4Q108.9 130.7 111.3 123.7Q113.7 116.6 118.4 112.2Q123.1 107.9 130.1 107.9Q138.4 107.9 142.7 114.7Q147 121.4 147 135.9V181H172.2V133.2Q172.2 109.4 163.9 98.2Q155.6 87 139.7 87Q131.1 87 124.7 90.2Q118.3 93.5 114.1 100.2Q109.9 106.9 107.6 116.8H104.3L104.4 89.4H83.8Z'), 'evenodd');
  g.globalAlpha = 0.72;
  g.fill(new Path2D('M128 32C128 6 158 -2 186 4C186 30 156 40 128 32Z'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function buildBody() {
  const pmrem = new THREE.PMREMGenerator(gl);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight(0xfff4ea, 1.3);
  key.position.set(-900, 1400, 1800);
  scene.add(key);

  const frameMat = new THREE.MeshPhysicalMaterial({ color: 0x4a3f36, metalness: 1, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.25 });
  const backMat = new THREE.MeshPhysicalMaterial({ color: 0x9a3816, metalness: 0, roughness: 0.5, clearcoat: 0.7, clearcoatRoughness: 0.4 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x050403, metalness: 0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04 });
  const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x07080c, metalness: 0.2, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 });
  const plateauMat = new THREE.MeshPhysicalMaterial({ color: 0xa8421c, metalness: 0, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 });

  // Slab with rounded sides: caps (group 0) = back glass, sides (group 1) = metal
  const bodyGeo = new THREE.ExtrudeGeometry(roundedRect(W - 2 * BEV, H - 2 * BEV, R - BEV), {
    depth: D - 2 * BEV, bevelEnabled: true, bevelThickness: BEV, bevelSize: BEV, bevelSegments: 10, curveSegments: 48,
  });
  bodyGeo.center();
  phone.add(new THREE.Mesh(bodyGeo, [backMat, frameMat]));

  // Black front glass: what's left of it around the HTML screen is the bezel
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(roundedRect(W - 2 * BEV, H - 2 * BEV, R - BEV), 48), glassMat);
  glass.position.z = D / 2 + 0.25;
  phone.add(glass);

  // Back: logo + camera plateau with three lenses and a flash
  const back = new THREE.Group();
  back.rotation.y = Math.PI; // its +x is the left side when seen from behind
  back.position.z = -D / 2;
  phone.add(back);

  const logo = new THREE.Mesh(new THREE.PlaneGeometry(118, 118), new THREE.MeshPhysicalMaterial({ map: logoTexture(), transparent: true, roughness: 0.25, clearcoat: 1 }));
  logo.position.set(0, -20, 0.4);
  back.add(logo);

  const P = 170, px = -W / 2 + 18 + P / 2, py = H / 2 - 18 - P / 2;
  const plateauGeo = new THREE.ExtrudeGeometry(roundedRect(P - 6, P - 6, 44), { depth: 2, bevelEnabled: true, bevelThickness: 3, bevelSize: 3, bevelSegments: 4, curveSegments: 24 });
  const plateau = new THREE.Mesh(plateauGeo, plateauMat);
  plateau.position.set(px, py, 0.5);
  back.add(plateau);

  const z0 = 5.5; // plateau surface
  const ringGeo = new THREE.CylinderGeometry(31, 32, 7, 56);
  const lensGeo = new THREE.CylinderGeometry(24, 24, 8, 56);
  const innerGeo = new THREE.CircleGeometry(11, 32);
  const innerMat = new THREE.MeshPhysicalMaterial({ color: 0x1a2236, metalness: 0.3, roughness: 0.1, clearcoat: 1 });
  for (const [lx, ly] of [[-38, 38], [-38, -38], [38, 0]]) {
    const ring = new THREE.Mesh(ringGeo, frameMat);
    ring.rotation.x = Math.PI / 2; ring.position.set(px + lx, py + ly, z0 + 3.5);
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.rotation.x = Math.PI / 2; lens.position.set(px + lx, py + ly, z0 + 4);
    const inner = new THREE.Mesh(innerGeo, innerMat);
    inner.position.set(px + lx, py + ly, z0 + 8.1);
    back.add(ring, lens, inner);
  }
  const flash = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshPhysicalMaterial({ color: 0xf2ece2, roughness: 0.35 }));
  flash.position.set(px + 40, py + 48, z0 + 0.3);
  back.add(flash);

  // Side buttons
  const btn = (x, y, len) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(3.4, len, 6, 14), frameMat);
    m.position.set(x, y, 0);
    phone.add(m);
  };
  btn(-W / 2 - 0.6, 268, 22); // action
  btn(-W / 2 - 0.6, 190, 48); // volume +
  btn(-W / 2 - 0.6, 122, 48); // volume -
  btn(W / 2 + 0.6, 170, 78);  // side
}
if (gl) buildBody();

// ── Layout: where the phone sits, per breakpoint ─────────────────────────
let vw = 0, vh = 0, visH = 0, viewH = 0, copyH = 0, Dc = 2000, L = null, tops = [], heights = [];

function layout() {
  const resized = vw !== stage.clientWidth || vh !== stage.clientHeight;
  vw = stage.clientWidth;
  vh = stage.clientHeight;
  // Mobile toolbars open and close while scrolling: viewH eases to the new height (see frame)
  if (resized || reduced) viewH = window.innerHeight;
  visH = Math.min(vh, vw < 880 ? viewH : window.innerHeight);
  const mobile = vw < 880;
  if (!mobile) {
    const cw = Math.min(vw - 48, 1120), cl = (vw - cw) / 2;
    const h = clamp(visH * 0.76, 430, 780);
    L = {
      mobile,
      hero: { cx: cl + cw * 0.78, cy: visH * 0.56, h: clamp(visH * 0.8, 460, 820), rx: -12, ry: -26, rz: 8 },
      story: { cx: cl + cw * 0.73, cy: visH * 0.52, h, rx: -3, ry: -13, rz: 0 },
    };
  } else {
    // The phone takes the room left between the nav and the longest step text
    const top = 80, gap = 26;
    const textH = Math.max(...copies.map((c) => (c ? c.offsetHeight : 0)));
    const room = Math.max(200, visH - top - gap - textH - 24);
    const h = Math.min(room / 1.04, vw * 1.3);
    story.style.setProperty('--copy-top', `${Math.round(top + h * 1.04 + gap)}px`);
    L = {
      mobile,
      hero: { cx: vw * 0.5, cy: visH + h * 0.12, h: h * 1.05, rx: -24, ry: -14, rz: 7 },
      story: { cx: vw * 0.5, cy: top + h * 0.52, h, rx: -3, ry: -9, rz: 0 },
    };
  }
  const title = document.createRange();
  title.selectNodeContents(document.querySelector('.ch-hero h1'));
  L.copyR = Math.max(0, ...[...title.getClientRects()].map(r => r.right)); // right edge of the headline text
  if (reduced) { L.hero.rx = L.story.rx; L.hero.ry = L.story.ry; L.hero.rz = 0; }
  // Camera distance chosen so the story size is drawn at z = 0
  Dc = (H * vh) / (2 * TAN * L.story.h);
  camera.aspect = vw / vh;
  camera.position.set(0, 0, Dc);
  camera.updateProjectionMatrix();
  if (resized) {
    if (gl) gl.setSize(vw, vh, false);
    cssRenderer.setSize(vw, vh);
  }

  const y0 = window.scrollY;
  tops = chapters.map((c) => c.getBoundingClientRect().top + y0);
  heights = chapters.map((c) => c.offsetHeight);
  copyH = document.querySelector('.step-copy').offsetHeight;
  L.heroEnd = document.querySelector('.hero-note').getBoundingClientRect().bottom + y0;
  dirty = true;
}

function storyTime() {
  const y = window.scrollY;
  for (let i = chapters.length - 1; i >= 0; i--) {
    if (y >= tops[i]) return Math.min(i + (y - tops[i]) / heights[i], chapters.length);
  }
  return 0;
}

// ── Phone pose over the story ─────────────────────────────────────────────
function poseAt(T, time, idle) {
  const a = L.hero, b = L.story;
  const k = easeInOut(range(T, 0.04, 0.92));
  const p = {};
  for (const key of ['cx', 'cy', 'h', 'rx', 'ry', 'rz']) p[key] = lerp(a[key], b[key], k);
  // on mobile the phone never climbs over the hero text
  if (L.mobile) p.cy = Math.max(p.cy, L.heroEnd - window.scrollY + 24 + p.h * 0.54);
  if (reduced) return p;

  // shutter: the phone dips a touch
  const sh = bump(T, 1.10, 1.13, 1.14, 1.24);
  p.h *= 1 - 0.02 * sh; p.rx += 2.5 * sh;

  // the two half-turns that switch side (client ↔ coach)
  const s1 = easeInOut(range(T, SPIN1[0], SPIN1[1]));
  const s2 = easeInOut(range(T, SPIN2[0], SPIN2[1]));
  const lift = Math.sin(Math.PI * s1) + Math.sin(Math.PI * s2);
  p.ry += 360 * s1 - 360 * s2;
  p.cy -= lift * p.h * 0.05;
  p.rx -= lift * 8;
  p.h *= 1 - 0.07 * lift;

  // clients list: lean back so the rows can rise out of the glass
  const lean = smoothstep(0, 1, bump(T, 2.0, 2.14, 2.34, 2.48));
  p.rx -= 20 * lean; p.ry -= 16 * lean; p.rz += 3 * lean;

  // the phone follows the thumb: right, then left
  const r3 = smoothstep(0, 1, bump(T, 3.08, 3.36, 3.40, 3.54));
  p.ry += 10 * r3; p.rz -= 2.5 * r3;
  const r4 = smoothstep(0, 1, bump(T, 4.08, 4.30, 4.31, 4.42));
  p.ry -= 10 * r4; p.rz += 2.5 * r4;

  // feedback: a closer look at tags and note
  const fb = smoothstep(0, 1, bump(T, 4.33, 4.42, 4.60, 4.68));
  p.ry += 9 * fb; p.h *= 1 + 0.04 * fb;

  // last chapter: softer three-quarter view
  const c5 = easeInOut(range(T, 4.97, 5.4));
  p.ry -= 9 * c5; p.rx -= 3 * c5;

  // a slow float while idle
  p.rx += idle * 1.4 * Math.sin(time * 0.8);
  p.ry += idle * 2.2 * Math.sin(time * 0.55);
  p.cy += idle * 7 * Math.sin(time * 1.1);
  return p;
}

const fwd = new THREE.Vector3(), toCam = new THREE.Vector3();
function placePhone(p) {
  const d = (H * vh) / (2 * TAN * p.h); // distance giving that on-screen height
  const k = (2 * d * TAN) / vh;          // world units per screen px at that depth
  phone.position.set((p.cx - vw / 2) * k, -(p.cy - vh / 2) * k, Dc - d);
  phone.rotation.set(p.rx * DEG, p.ry * DEG, p.rz * DEG, 'YXZ');
  phone.updateMatrixWorld(true);
  // hide the HTML screen when the glass looks away (the back is WebGL)
  fwd.set(0, 0, 1).applyQuaternion(phone.quaternion);
  toCam.copy(camera.position).sub(phone.position).normalize();
  screenObj.visible = fwd.dot(toCam) > 0.03;
  return d;
}

const proj = new THREE.Vector3();
function project(x, y, z) {
  proj.set(x, y, z).applyMatrix4(phone.matrixWorld).project(camera);
  return { x: (proj.x * 0.5 + 0.5) * vw, y: (-proj.y * 0.5 + 0.5) * vh };
}

// ── DOM writes, cached ───────────────────────────────────────────────────
const memo = new Map();
function css(el, prop, val) {
  let m = memo.get(el);
  if (!m) memo.set(el, (m = {}));
  if (m[prop] !== val) { m[prop] = val; el.style[prop] = val; }
}
function text(el, val) { if (el._t !== val) { el._t = val; el.textContent = val; } }
function flag(el, name, on) { const k = '_' + name; if (el[k] !== on) { el[k] = on; el.classList.toggle(name, on); } }
const show = (el, on) => css(el, 'visibility', on ? 'visible' : 'hidden');
const f = (n) => n.toFixed(2);

// Screen elements
const v = { cam: $('vCam'), preview: $('vPreview'), clients: $('vClients'), queue: $('vQueue'), feedback: $('vFeedback'), thread: $('vThread') };
const el = {
  camFeed: $('camFeed'), shutterIn: $('shutterIn'), flash: $('flash'), sb: $('sb'), sbTime: $('sbTime'), home: $('home'), glare: $('glare'),
  pvSheet: $('pvSheet'), pvLunch: $('pvLunch'), pvPh: $('pvPh'), pvNote: $('pvNote'), pvCaret: $('pvCaret'), pvSend: $('pvSend'),
  tabQueue: $('tabQueue'), qCount: $('qCount'), cardA: $('cardA'), cardB: $('cardB'), cardC: $('cardC'), likeA: $('likeA'), nopeB: $('nopeB'),
  fbTag1: $('fbTag1'), fbTag2: $('fbTag2'), fbPh: $('fbPh'), fbMsg: $('fbMsg'), fbCaret: $('fbCaret'), fbCount: $('fbCount'), fbSend: $('fbSend'),
  thScroll: $('thScroll'), thCoach: $('thCoach'), thWait: $('thWait'), thRedo: $('thRedo'),
  toastSent: $('toastSent'), toastOk: $('toastOk'), floatTag1: $('floatTag1'), floatTag2: $('floatTag2'), touch: $('touch'), pop: $('pop'),
  hChips: [$('hChip1'), $('hChip2'), $('hChip3')], side: $('sideChip'), sideLabel: $('sideLabel'), sideIcon: $('sideIcon'), sideDot: $('sideDot'),
};
const NOTE = 'Bœuf sauté et salade, après ma séance';
const MSG = 'Bonne base ! Ajoute une portion de légumes et un grand verre d’eau, surtout après ta séance.';

// Positions inside the 393×852 screen, measured once the fonts are in
let M = null;
function box(node) {
  let x = 0, y = 0, n = node;
  while (n && n !== dev) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
  return { x, y, w: node.offsetWidth, h: node.offsetHeight, cx: x + node.offsetWidth / 2, cy: y + node.offsetHeight / 2 };
}
const lifted = [];
function measure() {
  M = {
    shutter: box($('shutter')), lunch: box(el.pvLunch), send: box(el.pvSend), tab: box(el.tabQueue),
    card: box(el.cardA), tag1: box(el.fbTag1), tag2: box(el.fbTag2), fbSend: box(el.fbSend),
    toastSent: box(el.toastSent), toastOk: box(el.toastOk), ft1: box(el.floatTag1), ft2: box(el.floatTag2),
  };
  // the three clients waiting for a reply get a twin in the pop layer
  if (!lifted.length) {
    for (const row of document.querySelectorAll('#clList [data-lift]')) {
      const twin = document.createElement('div');
      twin.className = 'lift-row';
      twin.appendChild(row.cloneNode(true));
      el.pop.insertBefore(twin, el.touch);
      lifted.push({ row, twin });
    }
  }
  for (const l of lifted) { const b = box(l.row); l.y = b.y; l.h = b.h; css(l.twin, 'top', b.y + 'px'); css(l.twin, 'height', b.h + 'px'); }
  // thread: the coach's bubble pushes the meal up when it arrives
  M.coachH = el.thCoach.offsetHeight;
  dirty = true;
}

// ── The screen at story time T ───────────────────────────────────────────
function renderScreen(T, time, idle) {
  // which app screen is up
  const coachSide = T >= MID1 && T < MID2;
  show(v.cam, T < 1.15);
  show(v.preview, T >= 1.15 && T < MID1);
  const toQueue = range(T, 2.5, 2.53);
  show(v.clients, T >= MID1 && T < 2.53);
  show(v.queue, T >= 2.5 && T < MID2);
  css(v.queue, 'opacity', f(T < 2.53 ? toQueue : 1));
  show(v.thread, T >= MID2);

  // status bar
  const fbUp = easeOut(range(T, 4.30, 4.37)) * (1 - easeIn(range(T, 4.63, 4.69)));
  const light = T < 1.15 || (coachSide && fbUp > 0.5);
  flag(el.sb, 'is-light', light);
  flag(el.home, 'is-light', T < 1.15);
  text(el.sbTime, T < MID1 ? '13:05' : coachSide ? '13:38' : '13:41');

  // 1 · camera: handheld drift, shutter, flash
  css(el.camFeed, 'transform', `translate(${f(idle * 3 * Math.sin(time * 0.9))}px, ${f(idle * 2.5 * Math.cos(time * 0.7))}px) scale(${f(1 + 0.02 * range(T, 0, 1))})`);
  css(el.shutterIn, 'transform', `scale(${f(1 - 0.16 * bump(T, 1.10, 1.12, 1.13, 1.15))})`);
  css(el.flash, 'opacity', f(bump(T, 1.13, 1.15, 1.16, 1.22)));

  // 1b · preview: sheet rises, meal time, note typed, send
  const sheet = easeOut(range(T, 1.17, 1.27));
  css(el.pvSheet, 'transform', `translateY(${f((1 - sheet) * 40)}px)`);
  css(el.pvSheet, 'opacity', f(sheet));
  flag(el.pvLunch, 'on', T >= 1.335);
  const n1 = Math.round(NOTE.length * range(T, 1.37, 1.49));
  text(el.pvNote, NOTE.slice(0, n1));
  css(el.pvPh, 'display', n1 ? 'none' : '');
  css(el.pvCaret, 'opacity', T > 1.36 && T < 1.51 ? '1' : '0');
  const press1 = bump(T, 1.535, 1.545, 1.555, 1.565);
  css(el.pvSend, 'transform', `scale(${f(1 - 0.03 * press1)})`);
  css(el.pvSend, 'opacity', f(1 - 0.12 * press1));
  const sent = easeOut(range(T, 1.56, 1.60)) * (1 - range(T, 1.62, 1.65));
  css(el.toastSent, 'opacity', f(sent));
  css(el.toastSent, 'transform', `translate3d(${f(196.5 - M.toastSent.w / 2)}px, ${f(236 - 14 * sent)}px, ${f(56 * sent)}px)`);

  // 2 · clients: the three waiting rows rise out of the screen
  lifted.forEach((l, i) => {
    const up = easeOut(range(T, 2.06 + i * 0.05, 2.17 + i * 0.05)) * (1 - easeInOut(range(T, 2.33 + i * 0.02, 2.43 + i * 0.02)));
    css(l.twin, 'opacity', up > 0.001 ? '1' : '0');
    css(l.twin, 'transform', `translate3d(0, 0, ${f(up * (70 - i * 10))}px) scale(${f(1 + 0.035 * up)})`);
    css(l.twin, 'borderRadius', f(18 * up) + 'px');
    css(l.twin, 'boxShadow', `0 ${f(28 * up)}px ${f(44 * up)}px -12px rgba(21,15,9,${f(0.5 * up)}), 0 0 0 1px rgba(36,28,21,${f(0.06 * up)})`);
    css(l.row, 'opacity', f(1 - 0.85 * Math.min(1, up * 3)));
  });
  flag(el.tabQueue, 'on', T >= 2.5);

  // 3 · swipe right on Camille
  const dragA = easeInOut(range(T, 3.08, 3.36));
  const flyA = easeIn(range(T, 3.37, 3.43));
  const ax = 168 * dragA + 460 * flyA;
  css(el.cardA, 'transform', `translate(${f(ax)}px, ${f(-6 * dragA)}px) rotate(${f((ax / SW) * 12)}deg)`);
  css(el.cardA, 'opacity', T >= 3.43 ? '0' : '1');
  const likeP = clamp((168 * dragA) / 120);
  css(el.likeA, 'opacity', f(likeP));
  css(el.likeA, 'transform', `scale(${f(0.6 + 0.4 * likeP)})`);
  // the deck moves up a place, twice
  const up1 = easeOut(range(T, 3.40, 3.48));
  const leaveB = easeIn(range(T, 4.63, 4.68));
  const up2 = easeOut(range(T, 4.66, 4.74));
  const depthB = 1 - up1;
  const depthC = 2 - up1 - up2;
  const dragB = easeInOut(range(T, 4.08, 4.29)) * (1 - easeOut(range(T, 4.30, 4.36)));
  const bx = -168 * dragB;
  css(el.cardB, 'transform', `translate(${f(bx)}px, ${f(8 * depthB - 6 * dragB)}px) rotate(${f((bx / SW) * 12)}deg) scale(${f((1 - 0.04 * depthB) * (1 - 0.06 * leaveB))})`);
  css(el.cardB, 'opacity', f(1 - leaveB));
  css(el.cardC, 'transform', `translateY(${f(8 * depthC)}px) scale(${f(1 - 0.04 * depthC)})`);
  const nopeP = clamp((168 * easeInOut(range(T, 4.08, 4.29))) / 120) * (1 - range(T, 4.30, 4.34));
  css(el.nopeB, 'opacity', f(nopeP));
  css(el.nopeB, 'transform', `scale(${f(0.6 + 0.4 * nopeP)})`);
  text(el.qCount, T < 3.41 ? '3' : T < 4.66 ? '2' : '1');
  const ok = easeOut(range(T, 3.42, 3.47)) * (1 - range(T, 3.58, 3.64));
  css(el.toastOk, 'opacity', f(ok));
  css(el.toastOk, 'transform', `translate3d(${f(196.5 - M.toastOk.w / 2)}px, ${f(598 - 12 * ok)}px, ${f(48 * ok)}px)`);

  // 4 · feedback sheet: tags, note, send
  show(v.feedback, fbUp > 0.001);
  css(v.feedback, 'transform', `translateY(${f((1 - fbUp) * SH)}px)`);
  flag(el.fbTag1, 'on', T >= 4.405);
  flag(el.fbTag2, 'on', T >= 4.445);
  const n2 = Math.round(MSG.length * range(T, 4.47, 4.585));
  text(el.fbMsg, MSG.slice(0, n2));
  text(el.fbCount, `${n2}/200`);
  css(el.fbPh, 'display', n2 ? 'none' : '');
  css(el.fbCaret, 'opacity', T > 4.46 && T < 4.6 ? '1' : '0');
  const press2 = bump(T, 4.615, 4.622, 4.63, 4.637);
  css(el.fbSend, 'transform', `scale(${f(1 - 0.03 * press2)})`);
  css(el.fbSend, 'opacity', f(1 - 0.12 * press2));
  [[el.floatTag1, M.tag1, M.ft1, 4.405, 58, 34], [el.floatTag2, M.tag2, M.ft2, 4.445, 40, 70]].forEach(([node, from, size, t0, dz, dx]) => {
    const out = easeOut(range(T, t0, t0 + 0.05)) * (1 - range(T, 4.6, 4.635));
    const s = 1 + 0.16 * out;
    css(node, 'opacity', out > 0.001 ? '1' : '0');
    css(node, 'transform', `translate3d(${f(from.x + (from.w - size.w) / 2 + dx * out)}px, ${f(from.y + (from.h - size.h) / 2 - 10 * out)}px, ${f(dz * out)}px) scale(${f(s)})`);
  });

  // 5 · client thread: the reply lands under the photo
  const arrive = easeOut(range(T, 5.03, 5.15));
  css(el.thScroll, 'transform', `translateY(${f((1 - arrive) * M.coachH)}px)`);
  css(el.thCoach, 'opacity', f(arrive));
  const redo = T >= 5.08;
  el.thWait.hidden = redo;
  el.thRedo.hidden = !redo;

  // the simulated thumb
  const touch = touchAt(T, ax, bx);
  css(el.touch, 'opacity', f(touch ? touch.a : 0));
  if (touch) css(el.touch, 'transform', `translate3d(${f(touch.x)}px, ${f(touch.y)}px, 16px) scale(${f(touch.s)})`);
}

// One thumb, many gestures: [appear, press start, press end, gone, target]
function tap(T, t0, t1, t2, t3, b) {
  if (T < t0 || T > t3) return null;
  return { x: b.cx, y: b.cy, a: range(T, t0, t0 + (t1 - t0) * 0.6) * (1 - range(T, t2 + (t3 - t2) * 0.3, t3)), s: 1 - 0.16 * bump(T, t1, t1 + (t2 - t1) * 0.4, t2 - (t2 - t1) * 0.3, t2) };
}
function touchAt(T, ax, bx) {
  return (
    tap(T, 1.03, 1.10, 1.15, 1.18, M.shutter) ||
    tap(T, 1.29, 1.325, 1.345, 1.37, M.lunch) ||
    tap(T, 1.50, 1.535, 1.565, 1.59, M.send) ||
    tap(T, 2.43, 2.48, 2.51, 2.54, M.tab) ||
    (T >= 3.02 && T <= 3.42 ? { x: M.card.cx + ax, y: M.card.cy + 120, a: range(T, 3.02, 3.07) * (1 - range(T, 3.35, 3.40)), s: 1 - 0.12 * range(T, 3.06, 3.09) } : null) ||
    (T >= 4.02 && T <= 4.31 ? { x: M.card.cx + bx, y: M.card.cy + 120, a: range(T, 4.02, 4.07) * (1 - range(T, 4.27, 4.31)), s: 1 - 0.12 * range(T, 4.06, 4.09) } : null) ||
    tap(T, 4.375, 4.395, 4.41, 4.425, M.tag1) ||
    tap(T, 4.425, 4.435, 4.45, 4.465, M.tag2) ||
    tap(T, 4.595, 4.615, 4.637, 4.65, M.fbSend)
  );
}

// ── Page chrome around the phone ─────────────────────────────────────────
function renderHud(T, p) {
  // glare slides across the glass as the phone turns
  css(el.glare, 'transform', `translateX(${f(((p.ry % 360) + 13) * 9)}px)`);

  // hero notifications, Flighty-style, only before the story starts
  const c = project(0, 0, D / 2), top = project(0, H / 2, D / 2), right = project(W / 2, 0, D / 2);
  const ph = Math.abs(c.y - top.y) * 2, pw = Math.abs(right.x - c.x) * 2;
  const heroA = 1 - smoothstep(0.06, 0.3, T);
  [[-0.62, -0.3, 0.9], [0.58, 0.02, 1.3], [-0.5, 0.33, 1.1]].forEach(([ox, oy, depth], i) => {
    const node = el.hChips[i];
    if (!node._w) { node._w = node.offsetWidth; node._h = node.offsetHeight; }
    const x = clamp(c.x + ox * pw - node._w / 2, L.copyR + 12, vw - node._w - 10); // never over the title
    const a = L.mobile ? 0 : heroA * smoothstep(0.15 + i * 0.12, 0.6 + i * 0.12, bootT);
    css(node, 'opacity', f(a));
    if (a > 0) css(node, 'transform', `translate3d(${f(x)}px, ${f(c.y + oy * ph - node._h / 2 - T * 260 * depth)}px, 0)`);
  });

  // client or coach side, pinned near the phone's top corner
  const spin = Math.max(Math.sin(Math.PI * range(T, SPIN1[0], SPIN1[1])), Math.sin(Math.PI * range(T, SPIN2[0], SPIN2[1])));
  const coachSide = T >= MID1 && T < MID2;
  const label = coachSide ? 'Côté coach' : 'Côté client';
  if (el.sideLabel._t !== label) { text(el.sideLabel, label); el.side._w = el.side.offsetWidth; } // measured on change only
  const icon = coachSide ? '#i-people-outline' : '#i-camera-outline';
  if (el.sideIcon._h !== icon) { el.sideIcon._h = icon; el.sideIcon.setAttribute('href', icon); }
  flag(el.sideDot, 'coach', coachSide);
  const sideA = smoothstep(0.5, 0.85, T) * (1 - smoothstep(5.45, 5.6, T)) * (1 - smoothstep(0.05, 0.4, spin));
  css(el.side, 'opacity', f(sideA));
  if (sideA > 0) {
    const anchor = L.mobile ? project(-W / 2, H / 2 - 40, D / 2) : project(-W / 2, H / 2 - 30, D / 2);
    const sx = Math.max(10, anchor.x - el.side._w - (L.mobile ? -14 : 18));
    css(el.side, 'transform', `translate3d(${f(sx)}px, ${f(anchor.y - (L.mobile ? 8 : 20))}px, 0)`);
  }

  // step copy fades with its distance to its resting place
  chapters.forEach((ch, i) => {
    const node = copies[i];
    if (!node) return;
    const y = window.scrollY;
    const rest = Math.min(Math.max(tops[i] - y, 0), tops[i] + heights[i] - copyH - y) / copyH; // 0 when settled
    let a = rest >= 0 ? 1 - smoothstep(0.14, 0.34, rest) : 1 - smoothstep(L.mobile ? 0 : 0.1, L.mobile ? 0.045 : 0.3, -rest);
    if (L.mobile && i === 1) a *= smoothstep(0.8, 0.94, T); // wait for the phone to be in place
    css(node, 'opacity', f(a));
  });

  // chapter bar
  const on = T > 0.75 && T < 5.55;
  flag(bar, 'is-on', on);
  const active = clamp(Math.floor(T + 0.45), 1, 5);
  barButtons.forEach((b, i) => {
    const cur = i + 1 === active;
    if (b._cur !== cur) { b._cur = cur; cur ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); }
  });
}

// ── Loop ─────────────────────────────────────────────────────────────────
let curT = 0, last = performance.now(), idleUntil = last + 5000, idleAmp = reduced ? 0 : 1;
let dirty = true, running = false, visible = true, bootT = 0, booted = false;

function frame(now) {
  running = false;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const easing = L.mobile && Math.abs(window.innerHeight - viewH) > 0.5;
  if (easing) {
    viewH = lerp(viewH, window.innerHeight, 1 - Math.exp(-dt * 10));
    if (Math.abs(window.innerHeight - viewH) <= 0.5) viewH = window.innerHeight;
    layout();
  }
  const target = storyTime();
  if (reduced) curT = target;
  else {
    curT += (target - curT) * (1 - Math.exp(-dt * 8));
    if (Math.abs(target - curT) < 0.0004) curT = target;
  }
  const idleTarget = !reduced && now < idleUntil ? 1 : 0;
  idleAmp += (idleTarget - idleAmp) * (1 - Math.exp(-dt * 1.5));
  if (booted && bootT < 1) bootT = Math.min(1, bootT + dt / 1.4);

  const moving = easing || curT !== target || idleAmp > 0.002 || (booted && bootT < 1);
  if (moving || dirty) {
    const time = now / 1000;
    const p = poseAt(curT, time, idleAmp);
    placePhone(p);
    renderScreen(curT, time, idleAmp);
    renderHud(curT, p);
    if (gl) gl.render(scene, camera);
    cssRenderer.render(scene, camera);
    dirty = false;
  }
  if (visible && (moving || dirty)) kick();
}
function kick() {
  if (!booted) return; // layout and measurements come first
  if (!running && visible) { running = true; requestAnimationFrame(frame); }
}

function start() {
  layout();
  measure();
  booted = true;
  stage.classList.remove('is-booting');
  kick();
}

addEventListener('scroll', () => { idleUntil = performance.now() + 5000; dirty = true; kick(); }, { passive: true });
new ResizeObserver(() => { layout(); measure(); kick(); }).observe(stage);
addEventListener('resize', () => { layout(); kick(); });
new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { dirty = true; kick(); } }, { rootMargin: '100px' }).observe(story);

barButtons.forEach((b) => b.addEventListener('click', () => {
  const i = +b.dataset.go;
  window.scrollTo({ top: tops[i] + 2, behavior: reduced ? 'auto' : 'smooth' });
}));

// Start once fonts and the screen's photos are ready, so measurements are right
const imgs = [...dev.querySelectorAll('img')].map((img) => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()));
Promise.all([document.fonts ? document.fonts.ready : Promise.resolve(), ...imgs]).then(start);
