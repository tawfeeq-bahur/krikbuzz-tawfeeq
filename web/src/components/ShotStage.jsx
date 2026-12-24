// The ground as a model you can turn: every scoring shot as an arc, and the stands as the chart.
// Each stand sits behind one fielding area and rises with the runs scored there.
//
// Built to stay light: every shot shares one mesh (one draw call), filters and highlights are
// shader uniforms so nothing is rebuilt, and frames are drawn only while something moves.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ZONES } from '../lib/shots.js';

const ROPE = 66; const STAND = 71; const TIERS = 5; const TIER = 3.4;
const BAT_Z = 9; // the batter stands 9 m from the middle, nearest the opening camera
const MAX_H = 26; const MIN_H = 1.6;
const PLAY = 1.15; // seconds for a replayed shot
export const KINDS = [
  { id: 1, label: '1 run', color: '#FFFFFF' }, { id: 2, label: '2 or 3', color: '#FFD84D' },
  { id: 4, label: 'Four', color: '#5CC8FF' }, { id: 6, label: 'Six', color: '#FF7A2F' }, { id: 9, label: 'Caught', color: '#E5203F' },
];
export const kindOf = (b) => (b.isWicket ? 9 : b.runs === 3 ? 2 : b.runs);
const VIEWS = [
  { id: 'stand', label: 'Stands', pos: [54, 82, 152] },
  { id: 'above', label: 'Above', pos: [0, 196, 6], far: 1.42 },
  { id: 'low', label: 'Low', pos: [-96, 25, 128] },
];
const rad = (d) => (d * Math.PI) / 180;
const ease = (k) => 1 - (1 - k) ** 3;

/** Metres from the batter to a circle of radius r around the middle, along a shot angle. */
function reach(angle, r) {
  const dz = -Math.cos(rad(angle));
  const b = BAT_Z * dz;
  return -b + Math.sqrt(b * b - (BAT_Z * BAT_Z - r * r));
}
const at = (angle, d) => [Math.sin(rad(angle)) * d, BAT_Z - Math.cos(rad(angle)) * d];

/** One stand of unit height: stepped rows between two shot angles. */
function standGeometry(from, to) {
  const pos = []; const idx = []; const steps = Math.max(4, Math.round((to - from) / 5));
  const quad = (a, b, c, d) => { const n = pos.length / 3; pos.push(...a, ...b, ...c, ...d); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  const p = (ang, r, y) => { const [x, z] = at(ang, reach(ang, r)); return [x, y, z]; };
  const a0 = from + 0.9; const a1 = to - 0.9;
  const back = STAND + TIERS * TIER;
  for (let s = 0; s < steps; s += 1) {
    const a = a0 + ((a1 - a0) * s) / steps; const b = a0 + ((a1 - a0) * (s + 1)) / steps;
    for (let t = 0; t < TIERS; t += 1) {
      const r = STAND + t * TIER; const y = (t + 1) / TIERS; const y0 = t / TIERS;
      quad(p(a, r, y0), p(b, r, y0), p(b, r, y), p(a, r, y)); // riser
      quad(p(a, r, y), p(b, r, y), p(b, r + TIER, y), p(a, r + TIER, y)); // tread
    }
    quad(p(b, back, 0), p(a, back, 0), p(a, back, 1), p(b, back, 1));
  }
  for (const a of [a0, a1]) for (let t = 0; t < TIERS; t += 1) {
    const r = STAND + t * TIER; const y = (t + 1) / TIERS;
    quad(p(a, r, 0), p(a, r + TIER, 0), p(a, r + TIER, y), p(a, r, y));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function shotPath(x, heights) {
  const { b, s } = x;
  const kind = kindOf(b);
  let d = Math.min(s.dist, reach(s.angle, ROPE - 3)); let y1 = 0.5; let peak = 0;
  if (kind === 4) { d = reach(s.angle, ROPE - 0.6); peak = s.aerial ? 9 : 0; }
  if (kind === 9) { peak = 8 + s.dist * 0.14; y1 = 1.5; }
  if (kind === 6) {
    const tier = Math.min(TIERS - 1, Math.floor(((s.dist - 72) / 20) * TIERS));
    d = reach(s.angle, STAND + (tier + 0.5) * TIER); y1 = (heights[s.zone.id] * (tier + 1)) / TIERS + 0.8; peak = 24;
  }
  const [ex, ez] = at(s.angle, d);
  const n = peak ? 22 : 1;
  const pts = Array.from({ length: n + 1 }, (_, i) => { const k = i / n; return new THREE.Vector3(ex * k, 0.5 + (y1 - 0.5) * k + 4 * peak * k * (1 - k), BAT_Z + (ez - BAT_Z) * k); });
  return { pts, kind, peak };
}

/** Every shot as thin four-sided tubes plus an end marker, merged into one mesh. */
function shotsGeometry(paths) {
  const pos = []; const col = []; const info = []; const idx = [];
  const c = new THREE.Color(); const dot = new THREE.OctahedronGeometry(1, 1).attributes.position;
  const push = (x, y, z, i) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); info.push(...i); };
  const side = new THREE.Vector3(); const up = new THREE.Vector3(); const dir = new THREE.Vector3();
  paths.forEach(({ pts, kind, peak }, id) => {
    const w = kind === 6 || kind === 9 ? 0.42 : kind === 4 ? 0.34 : 0.22;
    const tube = (flat) => {
      const base = pos.length / 3;
      pts.forEach((p, i) => {
        dir.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
        side.set(-dir.z, 0, dir.x).normalize(); up.crossVectors(side, dir).normalize();
        const k = i / (pts.length - 1);
        for (const [a, b] of flat ? [[w * 1.3, 0], [-w * 1.3, 0]] : [[w, 0], [0, w], [-w, 0], [0, -w]]) {
          push(p.x + side.x * a + up.x * b, flat ? 0.16 : p.y + side.y * a + up.y * b, p.z + side.z * a + up.z * b, [id, kind, k]);
        }
        if (i) {
          const m = flat ? 2 : 4; const q = base + (i - 1) * m;
          for (let j = 0; j < (flat ? 1 : 4); j += 1) { const e = (j + 1) % m; idx.push(q + j, q + e, q + m + j, q + e, q + m + e, q + m + j); }
        }
      });
    };
    if (peak) { c.set('#235A22'); tube(true); }
    c.set(KINDS.find((x) => x.id === kind).color); tube(false);
    const end = pts[pts.length - 1]; const r = kind === 1 || kind === 2 ? 0.75 : 1.25; const n = pos.length / 3;
    for (let i = 0; i < dot.count; i += 1) { push(end.x + dot.getX(i) * r, end.y + dot.getY(i) * r, end.z + dot.getZ(i) * r, [id, kind, 0.99]); idx.push(n + i); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 3));
  g.setIndex(idx);
  return g;
}

function grass() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d');
  for (let i = 0; i < 16; i += 1) { g.fillStyle = i % 2 ? '#3E8B3F' : '#479848'; g.fillRect(0, i * 32, 512, 32); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function softShadow() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  const r = g.createRadialGradient(128, 128, 78, 128, 128, 128); r.addColorStop(0, 'rgba(17,26,44,.2)'); r.addColorStop(1, 'rgba(17,26,44,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c);
}

function createWorld(el, onPick) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const full = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(full); renderer.setClearColor('#ffffff');
  el.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 5, 700);
  scene.add(new THREE.HemisphereLight('#ffffff', '#c3ccd8', 2.1));
  const sun = new THREE.DirectionalLight('#ffffff', 1.7); sun.position.set(-70, 120, 60); scene.add(sun);

  const add = (geo, mat, y = 0, flat = false) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; if (flat) m.rotation.x = -Math.PI / 2; scene.add(m); return m; };
  const tex = [grass(), softShadow()];
  const back = STAND + TIERS * TIER;
  add(new THREE.PlaneGeometry(222, 222), new THREE.MeshBasicMaterial({ map: tex[1], transparent: true, depthWrite: false }), -5.1, true);
  add(new THREE.CylinderGeometry(back + 2, back + 1, 5, 96), new THREE.MeshLambertMaterial({ color: '#EEF1F5' }), -2.55);
  add(new THREE.CircleGeometry(ROPE + 3, 96), new THREE.MeshLambertMaterial({ map: tex[0] }), 0, true);
  const paint = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const lines = mergeGeometries([new THREE.RingGeometry(ROPE - 0.4, ROPE + 0.4, 128), new THREE.RingGeometry(27.2, 27.6, 96)]);
  add(lines, paint, 0.09, true);
  add(new THREE.PlaneGeometry(3.6, 22), new THREE.MeshLambertMaterial({ color: '#DEC896' }), 0.1, true);
  const wood = mergeGeometries([-10, 10].flatMap((z) => [-0.4, 0, 0.4].map((x) => new THREE.BoxGeometry(0.16, 1.7, 0.16).translate(x, 0.85, z))));
  add(wood, new THREE.MeshLambertMaterial({ color: '#111A2C' }));

  const stands = ZONES.map((z) => {
    const m = add(standGeometry(z.from, z.to), new THREE.MeshLambertMaterial({ color: '#E3E8EF', side: THREE.DoubleSide }));
    m.scale.y = MIN_H; m.userData = { id: z.id, from: MIN_H, to: MIN_H, color: new THREE.Color('#E3E8EF') };
    return m;
  });
  const uniforms = { uGrow: { value: 0 }, uKind: { value: 0 }, uSel: { value: -1 }, uPlay: { value: -1 }, uPlayT: { value: 1 } };
  const shotMat = new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 aCol; attribute vec3 aInfo; varying vec3 vCol; varying vec3 vInfo; void main(){ vCol=aCol; vInfo=aInfo; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform float uGrow,uKind,uSel,uPlay,uPlayT; varying vec3 vCol; varying vec3 vInfo;
      void main(){
        bool mine=abs(vInfo.x-uPlay)<0.5;
        if(vInfo.z>(mine?uPlayT:uGrow)) discard;
        if(uKind>0.5&&abs(vInfo.y-uKind)>0.5&&!mine) discard;
        float focus=uSel>-0.5?uSel:uPlay;
        vec3 c=vCol; if(focus>-0.5&&abs(vInfo.x-focus)>0.5) c=mix(c,vec3(0.06,0.25,0.06),0.5);
        gl_FragColor=vec4(c,1.0);
        #include <colorspace_fragment>
      }`,
  });
  let shots = null; let paths = [];
  const ball = add(new THREE.SphereGeometry(1.5, 16, 12), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#777777' })); ball.visible = false;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.12; controls.enableZoom = false; controls.enablePan = false;
  controls.minPolarAngle = 0.03; controls.maxPolarAngle = 1.24; controls.target.set(0, -3, 0);
  renderer.domElement.style.touchAction = 'pan-y'; // a vertical swipe still scrolls the page

  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let raf = 0; let last = 0; let visible = false; let grow = null; let rise = null; let play = null; let fly = null; let slow = 0; let ratio = full; let onDone = null;
  const labels = new Map(); let order = []; const v = new THREE.Vector3(); let W = 1; let H = 1; let dist = 1; let far = 1;

  function placeLabels() {
    const used = [];
    for (const id of order) {
      const L = labels.get(id); const m = stands.find((s) => s.userData.id === id); if (!L || !m) continue;
      const z = ZONES.find((q) => q.id === id); const mid = (z.from + z.to) / 2;
      const [x, zz] = at(mid, reach(mid, back - 2)); v.set(x, m.scale.y + 5, zz).project(camera);
      const px = ((v.x + 1) / 2) * W; const py = ((1 - v.y) / 2) * H;
      const box = [px - L.w / 2 - 4, py - L.h - 2, px + L.w / 2 + 4, py + 2];
      const ok = v.z < 1 && box[0] > 0 && box[2] < W && box[1] > 0 && box[3] < H && !used.some((u) => box[0] < u[2] && box[2] > u[0] && box[1] < u[3] && box[3] > u[1]);
      if (ok) used.push(box);
      L.el.style.opacity = ok ? 1 : 0;
      L.el.style.transform = `translate3d(${Math.round(px - L.w / 2)}px,${Math.round(py - L.h)}px,0)`;
    }
  }
  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    const gap = last ? now - last : 16; last = now;
    const dt = Math.min(0.05, gap / 1000);
    let busy = false;
    if (grow !== null) { grow += dt / 0.9; uniforms.uGrow.value = ease(Math.min(1, grow)); if (grow >= 1) grow = null; busy = true; }
    if (rise !== null) {
      rise = Math.min(1, rise + dt / 0.7); const k = ease(rise);
      stands.forEach((s) => { s.scale.y = s.userData.from + (s.userData.to - s.userData.from) * k; s.material.color.lerp(s.userData.color, k); });
      if (rise >= 1) rise = null; busy = true;
    }
    if (play) {
      play.t = Math.min(1, play.t + dt / PLAY); const k = play.t; uniforms.uPlayT.value = k;
      const pts = paths[play.i].pts; const f = k * (pts.length - 1); const i = Math.min(pts.length - 2, Math.floor(f));
      ball.position.lerpVectors(pts[i], pts[i + 1], f - i); ball.visible = true;
      play.hold -= k >= 1 ? dt : 0;
      if (play.hold <= 0) { play = null; ball.visible = false; uniforms.uPlay.value = -1; const d = onDone; onDone = null; d?.(); }
      busy = true;
    }
    if (fly) { fly.k = Math.min(1, fly.k + dt / 0.6); camera.position.lerpVectors(fly.a, fly.b, ease(fly.k)).setLength(fly.la + (fly.lb - fly.la) * ease(fly.k)); if (fly.k >= 1) fly = null; busy = true; }
    if (controls.update()) busy = true;
    renderer.render(scene, camera); placeLabels();
    if (busy) {
      // A slow machine gets fewer pixels while moving and the sharp picture back at rest.
      if (gap > 26 && gap < 200) slow += 1; else slow = Math.max(0, slow - 0.5);
      if (slow > 6 && ratio > 1) { ratio = 1; renderer.setPixelRatio(1); }
      wake(); // controls.update() may have queued this frame already; never queue two
    } else {
      last = 0; slow = 0;
      if (ratio !== full) { ratio = full; renderer.setPixelRatio(full); renderer.render(scene, camera); }
    }
  }
  const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
  controls.addEventListener('change', wake);
  controls.addEventListener('start', () => { fly = null; wake(); });

  let first = true;
  const ro = new ResizeObserver(() => {
    W = el.clientWidth; H = el.clientHeight; if (!W || !H) return;
    renderer.setSize(W, H); camera.aspect = W / H;
    dist = 208 * Math.max(1, 1.5 / camera.aspect); // step back on narrow screens so the whole ground fits
    if (first) { camera.position.set(...VIEWS[0].pos); first = false; }
    camera.position.setLength(dist * far); camera.updateProjectionMatrix(); labels.forEach((L) => { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; }); wake();
  }); ro.observe(el);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }); io.observe(el);
  const vis = () => wake(); document.addEventListener('visibilitychange', vis);

  // Picking: nearest shot end on screen, then the stand under the pointer.
  const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2(); let down = null;
  const pick = (e) => {
    const r = renderer.domElement.getBoundingClientRect(); const x = e.clientX - r.left; const y = e.clientY - r.top;
    let best = -1; let bd = 16;
    paths.forEach((p, i) => {
      if (uniforms.uKind.value && p.kind !== uniforms.uKind.value) return;
      v.copy(p.pts[p.pts.length - 1]).project(camera); const d = Math.hypot(((v.x + 1) / 2) * W - x, ((1 - v.y) / 2) * H - y); if (d < bd) { bd = d; best = i; }
    });
    if (best >= 0) return { shot: best, x, y };
    mouse.set((x / W) * 2 - 1, 1 - (y / H) * 2); ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(stands, false)[0];
    return hit ? { zone: hit.object.userData.id, x, y } : null;
  };
  const move = (e) => { if (e.buttons || e.pointerType === 'touch') return; onPick(pick(e), false); };
  const pd = (e) => { down = [e.clientX, e.clientY]; onPick(null, false); };
  const pu = (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) onPick(pick(e), true); down = null; };
  const out = () => onPick(null, false);
  const cv = renderer.domElement;
  cv.addEventListener('pointermove', move); cv.addEventListener('pointerdown', pd); cv.addEventListener('pointerup', pu); cv.addEventListener('pointerout', out);

  return {
    renderer,
    setLabel(id, node) { if (node) labels.set(id, { el: node, w: node.offsetWidth, h: node.offsetHeight }); else labels.delete(id); },
    setShots(list, rows, color, animate) {
      const max = Math.max(1, ...rows.map((r) => r.runs)); const heights = {};
      rows.forEach((r) => { heights[r.z.id] = r.runs ? MIN_H + (r.runs / max) * MAX_H : MIN_H; });
      order = rows.map((r) => r.z.id);
      const pale = new THREE.Color('#E3E8EF'); const full2 = new THREE.Color(color);
      stands.forEach((s) => {
        const r = rows.find((q) => q.z.id === s.userData.id);
        s.userData.from = s.scale.y; s.userData.to = heights[s.userData.id]; s.userData.color = pale.clone().lerp(full2, r.runs ? 0.12 + 0.75 * (r.runs / max) : 0);
      });
      rise = reduce ? 0.999 : 0;
      paths = list.map((x) => shotPath(x, heights));
      if (shots) { scene.remove(shots); shots.geometry.dispose(); shots = null; }
      if (paths.length) { shots = new THREE.Mesh(shotsGeometry(paths), shotMat); shots.frustumCulled = false; scene.add(shots); }
      play = null; ball.visible = false; uniforms.uPlay.value = -1; uniforms.uSel.value = -1;
      if (animate && !reduce) { grow = 0; uniforms.uGrow.value = 0; } else if (grow === null) uniforms.uGrow.value = 1;
      requestAnimationFrame(() => { labels.forEach((L) => { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; }); wake(); });
    },
    play(i, done) {
      if (!paths[i]) { done?.(); return; }
      uniforms.uPlay.value = i; onDone = done || null; play = { i, t: reduce ? 1 : 0, hold: 0.7 }; wake();
    },
    stop() { play = null; onDone = null; ball.visible = false; uniforms.uPlay.value = -1; wake(); },
    kind(k) { uniforms.uKind.value = k; wake(); },
    select(i) { if (uniforms.uSel.value !== i) { uniforms.uSel.value = i; wake(); } },
    zone(id) { stands.forEach((s) => { const c = s.userData.id === id ? 0x2a2f38 : 0; if (s.material.emissive.getHex() !== c) { s.material.emissive.setHex(c); wake(); } }); },
    view(p, f = 1) { far = f; fly = { a: camera.position.clone(), b: new THREE.Vector3(...p).setLength(dist * f), la: camera.position.length(), lb: dist * f, k: reduce ? 0.99 : 0 }; wake(); },
    dispose() {
      cancelAnimationFrame(raf); raf = -1; ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', vis); controls.dispose();
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); shotMat.dispose(); tex.forEach((t) => t.dispose()); renderer.dispose(); cv.remove();
    },
  };
}

/** shots: [{ b, s }] in the order they were bowled. rows: runs per area, highest first.
 *  reel: { i, n } plays shot i whenever n changes (i < 0 clears the ball). bare: only the ground. */
export default function ShotStage({ shots, rows, color, zone, onZone, scope, fallback, reel = null, bare = false }) {
  const box = useRef(null); const world = useRef(null);
  const [failed, setFailed] = useState(false);
  const [kind, setKind] = useState(0);
  const [view, setView] = useState('stand');
  const [tip, setTip] = useState(null);
  const [now, setNow] = useState(-1); // the shot being replayed
  const queue = useRef([]); const seen = useRef({ scope: null, seq: null }); const live = useRef({});
  live.current = { shots, onZone };

  const run = (list) => {
    queue.current = list;
    const next = () => { const i = queue.current.shift(); if (i === undefined) { setNow(-1); return; } setNow(i); world.current?.play(i, next); };
    next();
  };
  const runRef = useRef(run); runRef.current = run;

  useEffect(() => {
    try {
      world.current = createWorld(box.current, (hit, click) => {
        const x = hit?.shot >= 0 ? live.current.shots[hit.shot] : null;
        setTip(x ? { ...hit, item: x } : null);
        world.current?.select(x ? hit.shot : -1);
        live.current.onZone(hit?.zone || x?.s.zone.id || null);
        if (click && x) { setTip(null); world.current.select(-1); runRef.current([hit.shot]); }
      });
    } catch { setFailed(true); return undefined; }
    box.current.querySelectorAll('[data-zone]').forEach((n) => world.current.setLabel(n.dataset.zone, n));
    return () => { world.current?.dispose(); world.current = null; seen.current = { scope: null, seq: null }; };
  }, []);

  const sig = `${scope}|${color}|${shots.length}|${shots[shots.length - 1]?.b.seq}`;
  useEffect(() => {
    if (!world.current) return;
    const lastSeq = shots[shots.length - 1]?.b.seq ?? null;
    const fresh = seen.current.scope === scope && lastSeq !== null && lastSeq !== seen.current.seq;
    world.current.setShots(shots, rows, color, seen.current.scope !== scope);
    seen.current = { scope, seq: lastSeq };
    queue.current = []; setNow(-1); setTip(null);
    if (fresh && !reel) runRef.current([shots.length - 1]); // a new shot has just been played
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  useEffect(() => { world.current?.kind(kind); }, [kind]);
  useEffect(() => { world.current?.zone(zone); }, [zone]);

  useEffect(() => {
    if (!reel?.n || !world.current) return;
    queue.current = [];
    if (reel.i >= 0) runRef.current([reel.i]); else { world.current.stop(); setNow(-1); }
  }, [reel?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed) return fallback;
  const cap = shots[now >= 0 ? now : shots.length - 1];
  const lastOver = cap ? shots.map((x, i) => [x, i]).filter(([x]) => x.b.over === shots[shots.length - 1].b.over).map(([, i]) => i) : [];
  const path = (s) => `${s.shotName} ${s.zone.id === 'straight' ? 'straight' : `to ${s.zone.name.toLowerCase()}`}`;
  const what = (b) => (b.isWicket ? 'Caught' : b.runs === 6 ? 'Six' : b.runs === 4 ? 'Four' : `${b.runs} run${b.runs === 1 ? '' : 's'}`);
  return (
    <div className="st3">
      <div className="st3__stage" ref={box}>
        {ZONES.map((z) => { const r = rows.find((q) => q.z.id === z.id); return <span key={z.id} data-zone={z.id} className={`st3__lab num ${zone === z.id ? 'is-on' : ''}`} aria-hidden="true">{z.name} <b>{r.runs}</b></span>; })}
        {tip && <div className="viz__tip st3__tip" style={{ left: Math.min(tip.x + 12, (box.current?.clientWidth || 400) - 190), top: Math.max(4, tip.y - 58) }}><b>{what(tip.item.b)}, {tip.item.b.batter}</b><span>{path(tip.item.s)}</span></div>}
        {!shots.length && <p className="st3__none">No scoring shots yet. The first one draws itself here.</p>}
      </div>
      {!bare && <div className="st3__bar">
        <div className="st3__keys" role="group" aria-label="Show shots">
          {KINDS.map((k) => <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(kind === k.id ? 0 : k.id)}><i style={{ background: k.color }} aria-hidden="true" />{k.label}</button>)}
        </div>
        <div className="gf" role="group" aria-label="Camera">
          {VIEWS.map((x) => <button key={x.id} type="button" aria-pressed={view === x.id} onClick={() => { setView(x.id); world.current?.view(x.pos, x.far); }}>{x.label}</button>)}
        </div>
      </div>}
      {cap && !bare && (
        <div className="st3__cap">
          <p><b className={cap.b.isWicket ? 'is-w' : cap.b.runs >= 4 ? 'is-b' : ''}>{what(cap.b)}</b> {cap.b.batter} off {cap.b.bowler}, over {cap.b.label}. {path(cap.s)}.</p>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => (now >= 0 ? (queue.current = [], world.current?.stop(), setNow(-1)) : run([...lastOver]))}>{now >= 0 ? 'Stop' : 'Replay last over'}</button>
        </div>
      )}
    </div>
  );
}
