// Real-time 3D hero: a 5 kg cocopeat block that floats and turns, with loose pith,
// coir fibres and gold dust around it. Drag to turn it; it eases back to a slow spin.
// Bundled with esbuild into /assets/hero3d.js (see tools/hero3d/build.sh).
import {
  WebGLRenderer, Scene, PerspectiveCamera, Color, ACESFilmicToneMapping, SRGBColorSpace, PCFSoftShadowMap,
  HemisphereLight, DirectionalLight, Mesh, MeshStandardMaterial, ShadowMaterial, CircleGeometry, CylinderGeometry,
  InstancedMesh, Object3D, Vector3, Quaternion, BufferGeometry, BufferAttribute, Points, PointsMaterial,
  CanvasTexture, RepeatWrapping, AdditiveBlending, Group, MathUtils,
} from 'three';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';

export function start(host) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity 1.2s ease;touch-action:pan-y;cursor:grab';
  host.appendChild(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 1.55, 6.4); camera.lookAt(0, -0.05, 0);

  scene.add(new HemisphereLight('#d7ead9', '#10291d', 0.9));
  const key = new DirectionalLight('#ffe2b8', 2.6); key.position.set(3, 5, 3.5); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 8; key.shadow.bias = -0.0006;
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
  scene.add(key);
  const rim = new DirectionalLight('#e8b04a', 3.4); rim.position.set(-4, 2.2, -3.5); scene.add(rim);
  const rim2 = new DirectionalLight('#f6e3a8', 1.2); rim2.position.set(4, 0.5, -2); scene.add(rim2);

  const floor = new Mesh(new CircleGeometry(3, 48), new ShadowMaterial({ opacity: 0.35 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -1.05; floor.receiveShadow = true; scene.add(floor);

  // seeded random so every visit looks the same
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // washed cocopeat texture: medium brown with fine fibre specks
  const tc = document.createElement('canvas'); tc.width = tc.height = 512;
  const g = tc.getContext('2d');
  g.fillStyle = '#4a2d18'; g.fillRect(0, 0, 512, 512);
  const cols = ['112,72,40', '70,42,22', '132,88,52', '48,28,14', '150,106,66'];
  for (let i = 0; i < 24000; i++) {
    g.fillStyle = `rgba(${cols[(rnd() * 5) | 0]},${0.35 + rnd() * 0.6})`;
    const sz = 0.8 + rnd() * 2.4; g.fillRect(rnd() * 512, rnd() * 512, sz, sz * (0.6 + rnd()));
  }
  for (let i = 0; i < 700; i++) {
    g.strokeStyle = `rgba(176,130,80,${0.15 + rnd() * 0.3})`; g.lineWidth = 0.7;
    const x = rnd() * 512, y = rnd() * 512, a = rnd() * 6.28, L = 4 + rnd() * 14;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
  }
  const tex = new CanvasTexture(tc); tex.colorSpace = SRGBColorSpace; tex.wrapS = tex.wrapT = RepeatWrapping; tex.anisotropy = 4;

  const rig = new Group(); scene.add(rig);
  const block = new Mesh(new RoundedBoxGeometry(1.5, 0.75, 1.5, 5, 0.07),
    new MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 3.5, roughness: 0.96 }));
  block.castShadow = true; rig.add(block);

  // coir fibres drifting around the block
  const NF = 55;
  const fib = new InstancedMesh(new CylinderGeometry(0.0032, 0.0032, 1, 4).translate(0, 0.5, 0),
    new MeshStandardMaterial({ color: '#c99a58', roughness: 0.8 }), NF);
  fib.castShadow = true; scene.add(fib);
  const F = Array.from({ length: NF }, () => ({
    r: 1.35 + rnd() * 0.9, a: rnd() * 6.28, y: -0.6 + rnd() * 1.6, s: 0.08 + rnd() * 0.12,
    len: 0.12 + rnd() * 0.22, tx: rnd() * 6.28, tz: rnd() * 6.28, w: rnd() * 6.28,
  }));
  const fc = [new Color('#b98d52'), new Color('#9c7440'), new Color('#cfa96c')];
  F.forEach((_, i) => fib.setColorAt(i, fc[i % 3]));

  // loose pith particles and gold dust
  const dot = document.createElement('canvas'); dot.width = dot.height = 64;
  const dg = dot.getContext('2d'); const gr = dg.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  dg.fillStyle = gr; dg.fillRect(0, 0, 64, 64);
  const dotTex = new CanvasTexture(dot);
  const mkPoints = (n, spread, size, color, additive) => {
    const geo = new BufferGeometry(); const pos = new Float32Array(n * 3); const meta = [];
    for (let i = 0; i < n; i++) meta.push({ r: spread[0] + rnd() * spread[1], a: rnd() * 6.28, y: -0.9 + rnd() * 2.2, s: 0.05 + rnd() * 0.15, w: rnd() * 6.28 });
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    const mat = new PointsMaterial({ size, map: dotTex, color, transparent: true, depthWrite: false, opacity: additive ? 0.7 : 0.9 });
    if (additive) mat.blending = AdditiveBlending;
    const pts = new Points(geo, mat); scene.add(pts);
    return { pos, meta, geo };
  };
  const pith = mkPoints(1100, [1.15, 1.2], 0.03, '#6e4628', false);
  const dust = mkPoints(160, [0.9, 2.4], 0.03, '#f3c46a', true);

  // interaction: drag to turn, gentle parallax from pointer position
  let spin = 0, vel = 0.25, dragging = false, lastX = 0, tiltX = 0, tiltY = 0, tx = 0, ty = 0;
  canvas.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    tx = ((e.clientY - r.top) / r.height - 0.5) * 0.25; ty = ((e.clientX - r.left) / r.width - 0.5) * 0.35;
    if (dragging) { const dx = e.clientX - lastX; lastX = e.clientX; spin += dx * 0.01; vel = dx * 0.6; }
  });
  const end = () => { dragging = false; canvas.style.cursor = 'grab'; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => { tx = 0; ty = 0; });

  const dummy = new Object3D(), up = new Vector3(0, 1, 0), q = new Quaternion(), dir = new Vector3();
  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.position.z = w / h < 0.9 ? 7.4 : 6.4; camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(host); resize();

  const t0 = performance.now();
  let last = t0, visible = true, raf = 0;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = (now - t0) / 1000;
    const intro = MathUtils.smoothstep(t, 0, 1.6);
    if (!dragging) { vel += (0.25 - vel) * Math.min(1, dt * 1.5); spin += vel * dt; }
    tiltX += (tx - tiltX) * Math.min(1, dt * 4); tiltY += (ty - tiltY) * Math.min(1, dt * 4);
    rig.rotation.set(0.12 + tiltX, spin + tiltY, 0);
    rig.position.y = Math.sin(t * 1.1) * 0.06 + (1 - intro) * -0.25;
    rig.scale.setScalar(0.9 + 0.1 * intro);

    F.forEach((f, i) => {
      const a = f.a + t * f.s * (1.4 - intro * 0.4) * (1 + (1 - intro) * 3);
      const r = f.r * (1 + (1 - intro) * 0.8);
      dummy.position.set(Math.cos(a) * r, f.y + Math.sin(t * 0.7 + f.w) * 0.12, Math.sin(a) * r);
      dir.set(Math.cos(f.tx + t * 0.3), Math.sin(f.tz + t * 0.2), Math.sin(f.tx)).normalize();
      dummy.quaternion.copy(q.setFromUnitVectors(up, dir));
      dummy.scale.set(1, f.len * intro, 1); dummy.updateMatrix(); fib.setMatrixAt(i, dummy.matrix);
    });
    fib.instanceMatrix.needsUpdate = true;
    for (const p of [pith, dust]) {
      p.meta.forEach((m, i) => {
        const a = m.a + t * m.s; const r = m.r * (1 + (1 - intro) * 1.2);
        p.pos[i * 3] = Math.cos(a) * r; p.pos[i * 3 + 1] = m.y + Math.sin(t * 0.8 + m.w) * 0.1; p.pos[i * 3 + 2] = Math.sin(a) * r;
      });
      p.geo.attributes.position.needsUpdate = true;
    }
    renderer.render(scene, camera);
    if (!reduced && visible) raf = requestAnimationFrame(frame);
  };

  const run = () => { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame); };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting && !document.hidden; if (visible && !reduced) run(); }).observe(host);
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; if (visible && !reduced) run(); });
  if (reduced) { frame(t0 + 4000); } else run();
  requestAnimationFrame(() => { canvas.style.opacity = '1'; host.classList.add('hero3d-on'); });
}
