// A 3D cricket ground that plays each simulator ball: run-up, delivery, bounce, shot,
// with broadcast-style camera cuts. Ball paths come from lib/shots.js and are simulated:
// the simulator decides runs and wickets, never where the ball went.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Play, Pause, RotateCcw, ChevronLeft, ChevronRight, Radio } from 'lucide-react';
import { shotFor, landing } from '../lib/shots.js';

const STUMP_Z = 10.06; // half the 22 yards, in metres
const BOUNDARY = 66;
const CAMERAS = [
  { id: 'tv', label: 'TV' },
  { id: 'bowler', label: 'Bowler' },
  { id: 'batter', label: 'Batter' },
  { id: 'side', label: 'Side-on' },
  { id: 'top', label: 'Top' },
  { id: 'free', label: 'Free' },
];
// Fielders by [angle, distance] from the batter (see lib/shots.js for the angle convention).
const FIELD_PACE = [[140, 17], [88, 27], [52, 29], [18, 28], [-18, 28], [-62, 31], [-98, 29], [-150, 58], [150, 58]];
const FIELD_SPIN = [[100, 12], [-100, 12], [55, 27], [18, 28], [-18, 28], [-55, 30], [-90, 52], [-150, 55], [150, 50]];

// Field coordinates (x off side for a right-hander, y towards the bowler) to world.
// The TV camera sits behind the bowler looking down -z, so a right-hander's off side is screen left.
const toWorld = (x, y) => new THREE.Vector3(-x, 0, -STUMP_Z + y);

function stripes() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
  const g = c.getContext('2d');
  const n = 14;
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#4f8a3d' : '#5a9746'; g.fillRect(0, (i * 1024) / n, 1024, 1024 / n + 1); }
  // faint grain
  for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; g.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function pitchTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#d8c497'; g.fillRect(0, 0, 128, 1024);
  for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(110,80,40,${Math.random() * 0.08})`; g.fillRect(Math.random() * 128, Math.random() * 1024, 2, 2); }
  g.strokeStyle = '#ffffff'; g.lineWidth = 3;
  const y = (m) => 512 + (m / 11) * 512; // metres from centre to px
  for (const s of [-1, 1]) {
    g.beginPath(); g.moveTo(0, y(s * 8.84)); g.lineTo(128, y(s * 8.84)); g.stroke(); // popping crease
    g.beginPath(); g.moveTo(20, y(s * STUMP_Z)); g.lineTo(108, y(s * STUMP_Z)); g.stroke(); // bowling crease
    for (const x of [24, 104]) { g.beginPath(); g.moveTo(x, y(s * 8.84)); g.lineTo(x, y(s * 10.9)); g.stroke(); } // return creases
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function boardTexture() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#111a2c'; g.fillRect(0, 0, 2048, 64);
  g.font = '700 34px "Bricolage Grotesque Variable", sans-serif'; g.textBaseline = 'middle';
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#ffffff' : '#e0531f';
    g.fillText(i % 2 ? 'krikbuzz live' : 'krikbuzz', i * 256 + 30, 34);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(-3, 1); // negative: the boards are seen from inside
  return t;
}
function standTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c9d1dc'; g.fillRect(0, 0, 512, 256);
  for (let r = 0; r < 16; r++) {
    for (let k = 0; k < 64; k++) {
      const shade = ['#aab4c2', '#b8c1cd', '#9aa5b4', '#d4dae2', '#e0531f', '#1f55d6'][Math.floor(Math.random() * (Math.random() < 0.1 ? 6 : 4))];
      g.fillStyle = shade; g.fillRect(k * 8 + 1, r * 16 + 3, 6, 9);
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(10, 1);
  return t;
}

function person(color, { bat = false, scale = 1 } = {}) {
  const grp = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.95, 4, 10), new THREE.MeshLambertMaterial({ color }));
  body.position.y = 0.9;
  const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.55, 4, 8), new THREE.MeshLambertMaterial({ color: '#f2f2f0' }));
  legs.position.y = 0.45;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), new THREE.MeshLambertMaterial({ color: '#b07a55' }));
  head.position.y = 1.72;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color }));
  cap.position.y = 1.76;
  grp.add(legs, body, head, cap);
  if (bat) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.85, 0.05), new THREE.MeshLambertMaterial({ color: '#e8d3a6' }));
    b.position.set(0.25, 0.55, 0); b.rotation.z = 0.35;
    const pivot = new THREE.Group(); pivot.position.y = 1.0; b.position.y -= 1.0; pivot.add(b);
    grp.add(pivot); grp.userData.bat = pivot;
  }
  grp.scale.setScalar(scale);
  return grp;
}
function stumpSet(z) {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: '#f5efe2' });
  const parts = [];
  for (const x of [-0.11, 0, 0.11]) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.71, 8), mat);
    s.position.set(x, 0.355, z); g.add(s); parts.push(s);
  }
  for (const x of [-0.055, 0.055]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.11, 6), mat);
    b.rotation.z = Math.PI / 2; b.position.set(x, 0.72, z); g.add(b); parts.push(b);
  }
  g.userData.parts = parts.map((p) => ({ mesh: p, pos: p.position.clone(), rot: p.rotation.clone() }));
  return g;
}

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const lerp = (a, b, t) => a + (b - a) * t;

/** Timeline for one ball: positions over time, and which camera the director wants. */
function plan(ball, s) {
  const pace = s.type === 'pace';
  const runT = pace ? 1.0 : 0.65;
  const mps = s.speed / 3.6;
  const release = new THREE.Vector3(pace ? -0.6 : -0.4, pace ? 2.25 : 2.0, STUMP_Z - 0.4);
  const bounce = toWorld(s.lineM, s.lengthM).setY(0.04);
  const atBat = toWorld(s.lineM * 0.6, 0.9).setY(s.length === 'short' ? 1.25 : 0.6);
  const slow = 2.2; // real deliveries take half a second: slowed so the eye can follow
  const flightT = (release.distanceTo(bounce) / mps) * slow;
  const afterT = (bounce.distanceTo(atBat) / mps) * slow * 1.2;
  const contact = runT + flightT + afterT;
  const w = ball.isWicket ? ball.wicketKind : null;
  let end; let hitT = 0; let peak = 0;
  if (s.angle !== null) {
    const p = landing(s.angle, s.dist, s.hand);
    end = toWorld(p.x, p.y).setY(s.aerial && w === 'caught' ? 1.4 : 0.05);
    hitT = Math.min(2.4, 0.35 + s.dist / (s.aerial ? 38 : 30));
    peak = s.aerial ? (ball.runs === 6 ? 24 : w === 'caught' ? 12 + s.dist * 0.12 : 7) : 0.25;
  } else if (w === 'bowled' || w === 'lbw') {
    end = new THREE.Vector3(0, w === 'bowled' ? 0.4 : 0.45, -STUMP_Z);
    hitT = 0.25;
  } else {
    end = new THREE.Vector3(-0.2, 0.75, -STUMP_Z - 2.6); // into the keeper's gloves
    hitT = 0.3;
  }
  const total = contact + hitT + 1.3;
  return { runT, release, bounce, atBat, flightT, afterT, contact, end, hitT, peak, total, w, pace };
}

function ballPos(p, t, out) {
  const a = p.runT; const b = a + p.flightT; const c = b + p.afterT;
  if (t < a) return out.copy(p.release).setY(-5); // hidden in the bowler's hand
  if (t < b) { const k = (t - a) / p.flightT; out.lerpVectors(p.release, p.bounce, k); out.y = lerp(p.release.y, p.bounce.y, k) + Math.sin(k * Math.PI) * 0.15; return out; }
  if (t < c) { const k = (t - b) / p.afterT; out.lerpVectors(p.bounce, p.atBat, k); out.y = lerp(p.bounce.y, p.atBat.y, Math.sqrt(k)); return out; }
  const k = Math.min(1, (t - c) / p.hitT);
  const e = p.peak > 1 ? k : 1 - (1 - k) ** 2; // ground shots slow down as they roll
  out.lerpVectors(p.atBat, p.end, e);
  out.y = lerp(p.atBat.y, p.end.y, k) + Math.sin(k * Math.PI) * p.peak;
  if (p.peak <= 1) out.y = Math.max(0.06, out.y);
  return out;
}

const OUTCOME = (b) => (b.isWicket ? 'Wicket' : b.extraType === 'wide' ? 'Wide' : b.extraType === 'noball' ? 'No ball' : b.runs === 6 ? 'Six' : b.runs === 4 ? 'Four' : b.runs ? `${b.runs} run${b.runs > 1 ? 's' : ''}` : 'Dot ball');
const tone = (b) => (b.isWicket ? 'w' : b.runs >= 4 ? 'b' : b.runs ? 'r' : 'd');
const TRAIL = { w: '#d42a3a', b: '#e0531f', r: '#1f55d6', d: '#8a94a6' };

export default function Ground3D({ balls, teams = {}, height = 520 }) {
  const box = useRef(null);
  const world = useRef(null);
  const [cam, setCam] = useState('tv');
  const [idx, setIdx] = useState(null); // null = follow live
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);
  const [trails, setTrails] = useState(true);
  const [failed, setFailed] = useState(false);
  const live = idx === null;
  const cur = balls.length ? balls[live ? balls.length - 1 : Math.min(idx, balls.length - 1)] : null;
  const curIndex = cur ? balls.indexOf(cur) : -1;
  const shot = useMemo(() => (cur ? shotFor(cur) : null), [cur]);
  const overBalls = useMemo(() => (cur ? balls.filter((b) => b.innings === cur.innings && b.over === cur.over && b.seq <= cur.seq) : []), [balls, cur]);
  const [replayTick, setReplayTick] = useState(0);

  // ---------- build the scene once
  useEffect(() => {
    const el = box.current;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch { setFailed(true); return undefined; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#dfe6ee');
    scene.fog = new THREE.Fog('#dfe6ee', 140, 260);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 600);
    scene.add(new THREE.HemisphereLight('#ffffff', '#4a6b3a', 1.6));
    const sun = new THREE.DirectionalLight('#fff6e8', 1.4); sun.position.set(-40, 80, 30); scene.add(sun);

    const textures = [stripes(), pitchTexture(), boardTexture(), standTexture()];
    const field = new THREE.Mesh(new THREE.CircleGeometry(BOUNDARY + 6, 96), new THREE.MeshLambertMaterial({ map: textures[0] }));
    field.rotation.x = -Math.PI / 2; scene.add(field);
    const apron = new THREE.Mesh(new THREE.RingGeometry(BOUNDARY + 6, 96, 96), new THREE.MeshLambertMaterial({ color: '#3f6f31' }));
    apron.rotation.x = -Math.PI / 2; apron.position.y = -0.01; scene.add(apron);
    const rope = new THREE.Mesh(new THREE.TorusGeometry(BOUNDARY, 0.22, 8, 160), new THREE.MeshLambertMaterial({ color: '#f4f1ea' }));
    rope.rotation.x = -Math.PI / 2; rope.position.y = 0.2; scene.add(rope);
    const boards = new THREE.Mesh(new THREE.CylinderGeometry(BOUNDARY + 4, BOUNDARY + 4, 1.1, 120, 1, true), new THREE.MeshBasicMaterial({ map: textures[2], side: THREE.BackSide }));
    boards.position.y = 0.55; scene.add(boards);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(132, 96, 26, 120, 1, true), new THREE.MeshLambertMaterial({ map: textures[3], side: THREE.BackSide }));
    stand.position.y = 13; scene.add(stand);
    const roof = new THREE.Mesh(new THREE.RingGeometry(118, 140, 120), new THREE.MeshLambertMaterial({ color: '#f4f6f9', side: THREE.DoubleSide }));
    roof.rotation.x = -Math.PI / 2; roof.position.y = 30; scene.add(roof);
    const circle = new THREE.Mesh(new THREE.RingGeometry(27.3, 27.55, 120), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }));
    circle.rotation.x = -Math.PI / 2; circle.position.y = 0.02; scene.add(circle);
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(3.05, 22), new THREE.MeshLambertMaterial({ map: textures[1] }));
    pitch.rotation.x = -Math.PI / 2; pitch.position.y = 0.015; scene.add(pitch);
    const batEnd = stumpSet(-STUMP_Z); const bowlEnd = stumpSet(STUMP_Z);
    scene.add(batEnd, bowlEnd);

    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshLambertMaterial({ color: '#fbfaf5', emissive: '#555555' }));
    scene.add(ball);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.25 }));
    shadow.rotation.x = -Math.PI / 2; scene.add(shadow);
    const pathGeo = new THREE.BufferGeometry(); const pathPts = new Float32Array(3 * 240);
    pathGeo.setAttribute('position', new THREE.BufferAttribute(pathPts, 3)); pathGeo.setDrawRange(0, 0);
    const path = new THREE.Line(pathGeo, new THREE.LineBasicMaterial({ color: '#e0531f' }));
    scene.add(path);
    const pitchMark = new THREE.Mesh(new THREE.CircleGeometry(0.18, 20), new THREE.MeshBasicMaterial({ color: '#e0531f', transparent: true, opacity: 0.85 }));
    pitchMark.rotation.x = -Math.PI / 2; pitchMark.position.y = 0.03; scene.add(pitchMark);
    const trailGroup = new THREE.Group(); scene.add(trailGroup);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.maxPolarAngle = Math.PI / 2.1; controls.minDistance = 8; controls.maxDistance = 220;
    controls.target.set(0, 0, -4); controls.enabled = false;

    world.current = {
      renderer, scene, camera, controls, ball, shadow, path, pathPts, pathGeo, pitchMark, trailGroup, batEnd, bowlEnd,
      people: null, plan: null, t: 0, ballRef: null, shot: null, camMode: 'tv', speed: 1, playing: true, textures,
      camPos: new THREE.Vector3(0, 7, 40), camLook: new THREE.Vector3(0, 1, -8), tmp: new THREE.Vector3(), visible: true,
    };

    const resize = () => {
      const w = el.clientWidth; const h = el.clientHeight;
      renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(el);
    const io = new IntersectionObserver(([e]) => { world.current.visible = e.isIntersecting; }); io.observe(el);

    let raf; let last = performance.now();
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const W = world.current;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!W.visible || document.hidden) return;
      if (W.plan && W.playing) W.t = Math.min(W.plan.total, W.t + dt * W.speed * (W.inSlowMo ? 0.45 : 1));
      step(W, dt);
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); controls.dispose();
      scene.traverse((o) => { o.geometry?.dispose?.(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });
      textures.forEach((t) => t.dispose());
      renderer.dispose(); renderer.domElement.remove();
      world.current = null;
    };
  }, []);

  // ---------- people: team colours, field set for pace or spin, mirrored for a left-hander
  useEffect(() => {
    const W = world.current;
    if (!W || !cur || !shot) return;
    const bat = teams[cur.battingTeam]?.color || '#1f55d6';
    const bowl = teams[cur.bowlingTeam]?.color || '#d97706';
    const key = `${bat}|${bowl}|${shot.type}|${shot.hand}`;
    if (W.people?.key === key) return;
    if (W.people) { W.scene.remove(W.people.group); W.people.group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); }
    const group = new THREE.Group();
    const striker = person(bat, { bat: true }); const runner = person(bat, { bat: true });
    const bowler = person(bowl); const keeper = person(bowl); const umpire = person('#f4f1ea'); const umpire2 = person('#f4f1ea');
    const fielders = (shot.type === 'pace' ? FIELD_PACE : FIELD_SPIN).map(([a, d]) => {
      const f = person(bowl); const p = landing(a, d, shot.hand); f.position.copy(toWorld(p.x, p.y)); f.userData.home = f.position.clone(); return f;
    });
    striker.position.set(shot.hand === 'left' ? -0.45 : 0.45, 0, -STUMP_Z + 1.2); striker.rotation.y = shot.hand === 'left' ? -Math.PI / 2 : Math.PI / 2;
    runner.position.set(-1.1, 0, STUMP_Z + 0.9);
    keeper.position.set(0, 0, -STUMP_Z - 3.2); keeper.scale.setScalar(0.92);
    umpire.position.set(0.9, 0, STUMP_Z + 2.4); umpire2.position.set(shot.hand === 'left' ? 24 : -24, 0, -STUMP_Z + 1);
    group.add(striker, runner, bowler, keeper, umpire, umpire2, ...fielders);
    W.scene.add(group);
    W.people = { key, group, striker, runner, bowler, keeper, fielders };
  }, [cur, shot, teams]);

  // ---------- start a ball whenever the ball, a replay or the camera changes
  useEffect(() => {
    const W = world.current;
    if (!W || !cur || !shot) return;
    W.plan = plan(cur, shot); W.ballRef = cur; W.shot = shot;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    W.t = reduce ? W.plan.total : 0;
    W.inSlowMo = false; W.pathGeo.setDrawRange(0, 0); W.pathN = 0;
    W.batEnd.userData.parts.forEach((p) => { p.mesh.position.copy(p.pos); p.mesh.rotation.copy(p.rot); });
    W.pitchMark.position.set(W.plan.bounce.x, 0.03, W.plan.bounce.z); W.pitchMark.visible = false;
    W.cutAt = -1;
  }, [cur, shot, replayTick]);

  useEffect(() => { const W = world.current; if (W) { W.camMode = cam; W.controls.enabled = cam === 'free'; if (cam === 'free') W.controls.target.set(0, 0, -4); } }, [cam]);
  useEffect(() => { const W = world.current; if (W) { W.speed = slow ? 0.4 : 1; W.playing = playing; } }, [slow, playing]);

  // ---------- trails of the over's earlier shots
  useEffect(() => {
    const W = world.current;
    if (!W) return;
    W.trailGroup.clear();
    if (!trails) return;
    for (const b of overBalls) {
      if (b.seq === cur?.seq) continue;
      const s = shotFor(b);
      if (s.angle === null) continue;
      const p = landing(s.angle, s.dist, s.hand);
      const end = toWorld(p.x, p.y);
      const pts = [];
      for (let i = 0; i <= 24; i++) { const k = i / 24; pts.push(new THREE.Vector3(lerp(0, end.x, k), Math.sin(k * Math.PI) * (s.aerial ? (b.runs === 6 ? 24 : 8) : 0.1) + 0.05, lerp(-STUMP_Z + 0.9, end.z, k))); }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      W.trailGroup.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: TRAIL[tone(b)], transparent: true, opacity: 0.6 })));
    }
  }, [overBalls, trails, cur]);

  if (failed) return <div className="g3d g3d--off"><p>3D needs WebGL, which this browser has turned off. The Ground tab shows the same shots in 2D.</p></div>;

  const go = (i) => { setIdx(Math.max(0, Math.min(balls.length - 1, i))); setPlaying(true); setReplayTick((x) => x + 1); };
  const last6 = balls.slice(Math.max(0, curIndex - 5), curIndex + 1);

  return (
    <section className="g3d" aria-label="3D view of the ground">
      <div className="g3d__stage" ref={box} style={{ height }}>
        <span className="g3d__tag">Simulated ball path</span>
        <div className="g3d__cams" role="group" aria-label="Camera">
          {CAMERAS.map((c) => <button key={c.id} type="button" aria-pressed={cam === c.id} onClick={() => setCam(c.id)}>{c.label}</button>)}
        </div>
        {cur && shot && (
          <div className={`g3d__card g3d__card--${tone(cur)}`} aria-live="polite">
            <p className="g3d__over">Over {cur.label}, innings {cur.innings}</p>
            <p className="g3d__what"><b>{OUTCOME(cur)}</b> {cur.bowler} to {cur.batter}</p>
            <p className="g3d__how">
              {shot.lengthName}, {shot.lineName.toLowerCase()}, {shot.speed} km/h {shot.type === 'pace' ? 'pace' : 'spin'}.
              {' '}{cur.isWicket ? `${cur.dismissed} ${cur.wicketKind}.` : shot.angle !== null ? `${shot.shotName} to ${shot.zone.name.toLowerCase()}${shot.aerial ? ', in the air' : ''}.` : `${shot.shotName}.`}
            </p>
          </div>
        )}
      </div>
      <div className="g3d__bar">
        <div className="g3d__btns">
          <button type="button" className="g3d__b" onClick={() => go(curIndex - 1)} disabled={curIndex <= 0} aria-label="Previous ball"><ChevronLeft size={18} /></button>
          <button type="button" className="g3d__b" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
          <button type="button" className="g3d__b" onClick={() => { setPlaying(true); setReplayTick((x) => x + 1); }} aria-label="Replay this ball"><RotateCcw size={18} /></button>
          <button type="button" className="g3d__b" onClick={() => go(curIndex + 1)} disabled={curIndex < 0 || curIndex >= balls.length - 1} aria-label="Next ball"><ChevronRight size={18} /></button>
        </div>
        <input className="g3d__scrub" type="range" min={0} max={Math.max(0, balls.length - 1)} value={Math.max(0, curIndex)} onChange={(e) => go(Number(e.target.value))} aria-label="Ball in this match" />
        <span className="g3d__count num">Ball {curIndex + 1} of {balls.length}</span>
        <label className="g3d__chk"><input type="checkbox" checked={slow} onChange={(e) => setSlow(e.target.checked)} />Slow motion</label>
        <label className="g3d__chk"><input type="checkbox" checked={trails} onChange={(e) => setTrails(e.target.checked)} />Over's shots</label>
        <button type="button" className={`g3d__live ${live ? 'is-on' : ''}`} onClick={() => { setIdx(null); setPlaying(true); }} aria-pressed={live}><Radio size={15} aria-hidden="true" />{live ? 'Following live' : 'Back to live'}</button>
      </div>
      <div className="g3d__last" aria-label="Recent balls">
        {last6.map((b) => (
          <button key={b.seq} type="button" className={`g3d__chip g3d__chip--${tone(b)} ${b.seq === cur?.seq ? 'is-cur' : ''}`} onClick={() => go(balls.indexOf(b))} aria-label={`Replay ${b.label}, ${OUTCOME(b)}`}>
            {b.isWicket ? 'W' : b.extraType === 'wide' ? 'wd' : b.extraType === 'noball' ? 'nb' : b.runs || '•'}
          </button>
        ))}
      </div>
    </section>
  );
}

// ---------- one animation frame: move the ball, the people and the camera
function step(W, dt) {
  const p = W.plan;
  const { camera } = W;
  if (p) {
    const t = W.t;
    const pos = ballPos(p, t, W.tmp);
    W.ball.position.copy(pos); W.ball.visible = t >= p.runT;
    W.shadow.position.set(pos.x, 0.02, pos.z); W.shadow.visible = W.ball.visible && pos.y > 0.1;
    W.pitchMark.visible = t > p.runT + p.flightT;
    // path line
    if (W.ball.visible) {
      const n = W.pathN || 0;
      const lastIdx = (n - 1) * 3;
      if (n < 240 && (n === 0 || Math.hypot(W.pathPts[lastIdx] - pos.x, W.pathPts[lastIdx + 1] - pos.y, W.pathPts[lastIdx + 2] - pos.z) > 0.4)) {
        W.pathPts.set([pos.x, pos.y, pos.z], n * 3); W.pathN = n + 1; W.pathGeo.setDrawRange(0, W.pathN); W.pathGeo.attributes.position.needsUpdate = true;
      }
    }
    const P = W.people;
    if (P) {
      // bowler run-up and follow-through
      const startZ = p.pace ? 30 : 19;
      const k = Math.min(1, t / p.runT);
      P.bowler.position.set(-0.7, 0, lerp(startZ, STUMP_Z + 0.6, ease(k)) - Math.max(0, t - p.runT) * 1.4 * (t < p.runT + 1.2 ? 1 : 0));
      P.bowler.position.y = Math.abs(Math.sin(t * (p.pace ? 14 : 10))) * 0.12 * (k < 1 ? 1 : 0);
      // bat swing at contact
      const bat = P.striker.userData.bat;
      if (bat) {
        const sw = (t - (p.contact - 0.18)) / 0.35;
        bat.rotation.x = sw > 0 && sw < 1 ? -Math.sin(sw * Math.PI) * 1.6 : 0;
      }
      // the nearest fielder chases the ball after the shot
      P.fielders.forEach((f) => f.position.copy(f.userData.home));
      if (t > p.contact && W.shot.angle !== null && W.shot.dist > 10) {
        let near = null; let best = Infinity;
        for (const f of P.fielders) { const d = f.userData.home.distanceTo(p.end); if (d < best) { best = d; near = f; } }
        const k2 = Math.min(1, (t - p.contact) / (p.hitT + 0.2));
        if (near && best < 40) near.position.lerpVectors(near.userData.home, new THREE.Vector3(p.end.x, 0, p.end.z), ease(k2) * (W.ballRef.runs >= 4 ? 0.7 : 1));
      }
      // runners swap ends for 1, 2 or 3
      const runs = W.ballRef.runs;
      if (runs > 0 && runs < 4 && t > p.contact) {
        const k3 = Math.min(1, (t - p.contact) / 1.1);
        const flip = runs % 2 === 1 ? k3 : Math.sin(k3 * Math.PI) * 0.5;
        P.runner.position.z = lerp(STUMP_Z + 0.9, -STUMP_Z + 1.2, flip);
        P.striker.position.z = lerp(-STUMP_Z + 1.2, STUMP_Z + 0.9, flip);
      } else {
        P.runner.position.z = STUMP_Z + 0.9; P.striker.position.z = -STUMP_Z + 1.2;
      }
    }
    // stumps fly on a bowled
    if (p.w === 'bowled' && t > p.contact + p.hitT) {
      const k4 = Math.min(1, (t - p.contact - p.hitT) / 0.8);
      W.batEnd.userData.parts.forEach((s, i) => {
        s.mesh.position.set(s.pos.x + (i - 1.5) * 0.25 * k4, s.pos.y + Math.sin(k4 * Math.PI) * (i > 2 ? 0.8 : 0.15), s.pos.z - k4 * (i > 2 ? 1.6 : 0.5));
        s.mesh.rotation.x = s.rot.x - k4 * (i > 2 ? 4 : 0.9);
      });
    }
    // slow motion for wickets and sixes around the moment that matters
    W.inSlowMo = (p.w || W.ballRef.runs === 6) && t > p.contact - 0.3 && t < p.contact + p.hitT;
  }

  // ---------- camera director
  if (W.camMode === 'free') { W.controls.update(); return; }
  const t = W.t; const b = W.ball.position;
  let pos; let look; let fov = 30;
  switch (W.camMode) {
    case 'bowler': pos = [0.4, 2.1, STUMP_Z + 3.5]; look = [0, 0.7, -STUMP_Z]; fov = 28; break;
    case 'batter': pos = [0, 1.9, -STUMP_Z - 6]; look = [0, 1.2, STUMP_Z]; fov = 34; break;
    case 'side': pos = [-34, 5, 0]; look = [0, 0.8, 0]; fov = 26; break;
    case 'top': pos = [0, 118, 0.1]; look = [0, 0, 0]; fov = 46; break;
    default: {
      // TV: behind the bowler for the delivery, then a wide high shot that follows the ball,
      // and a close side-on cut for bowled and lbw.
      if (!p || t < p.contact + 0.12 || W.shot.angle === null) {
        if (p && (p.w === 'bowled' || p.w === 'lbw') && t > p.contact + 0.05) { pos = [-7, 1.3, -STUMP_Z + 2]; look = [0, 0.45, -STUMP_Z]; fov = 30; }
        else { pos = [0, 6.5, 42]; look = [0, 0.9, -STUMP_Z + 2]; fov = 21; }
      } else {
        const far = W.shot.dist > 20;
        pos = far ? [b.x * 0.35, 30 + b.y * 0.4, b.z * 0.35 + 46] : [0, 9, 30];
        look = [b.x, Math.min(b.y, 10), b.z];
        fov = far ? 42 : 30;
      }
    }
  }
  const tp = W.tmp.set(...pos);
  // cut (jump) between shots like a director, but ease within a shot
  const jump = W.camPos.distanceTo(tp) > 12 || W.lastMode !== W.camMode;
  if (jump) { W.camPos.copy(tp); W.camLook.set(...look); } else { W.camPos.lerp(tp, Math.min(1, dt * 4)); W.camLook.lerp(W.tmp.set(...look), Math.min(1, dt * 6)); }
  W.lastMode = W.camMode;
  camera.position.copy(W.camPos); camera.lookAt(W.camLook);
  if (camera.fov !== fov) { camera.fov = jump ? fov : lerp(camera.fov, fov, Math.min(1, dt * 4)); camera.updateProjectionMatrix(); }
}
