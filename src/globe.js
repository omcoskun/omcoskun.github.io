// Ana sayfadaki nokta küre (three.js) ve kartların hafif eğilmesi.
// Derleme: npm run build  →  js/globe.js
import {
  BackSide,
  BufferGeometry,
  CircleGeometry,
  Color,
  ColorManagement,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearSRGBColorSpace,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Quaternion,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { N, LAND, TR } from './dots.js';

const DEG = Math.PI / 180;
const ANKARA = { lat: 39.9334, lon: 32.8597 };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const darkScheme = matchMedia('(prefers-color-scheme: dark)');

// Renkler CSS'teki gibi kalsın (sRGB ↔ doğrusal dönüşüm yok).
ColorManagement.enabled = false;

/* ---------- yardımcılar ---------- */

function latLon(lat, lon, r = 1, out = new Vector3()) {
  const p = lat * DEG;
  const l = lon * DEG;
  return out.set(Math.cos(p) * Math.sin(l) * r, Math.sin(p) * r, Math.cos(p) * Math.cos(l) * r);
}

function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function palette() {
  return {
    dot: new Color(cssVar('--globe-dot', '#6f7f78')),
    hot: new Color(cssVar('--globe-hot', '#d9483b')),
    fill: new Color(cssVar('--globe-fill', '#fbfbf9')),
    rim: new Color(cssVar('--globe-rim', '#cfe3db')),
    line: new Color(cssVar('--globe-line', '#1c1c1a')),
    glow: new Color(cssVar('--globe-glow', '#2f6f5e')),
    glowStrength: parseFloat(cssVar('--globe-glow-strength', '0.3')),
    lineOpacity: parseFloat(cssVar('--globe-line-opacity', '0.08')),
  };
}

const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/* ---------- küre ---------- */

function startGlobe(root) {
  const canvas = root.querySelector('canvas');
  const label = root.querySelector('.globe-label');

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  const globe = new Group();
  scene.add(globe);

  let colors = palette();

  // Dolgu küresi: arka yüzdeki noktaları saklar, kenarda hafif renk.
  const fillMat = new ShaderMaterial({
    uniforms: { uFill: { value: colors.fill }, uRim: { value: colors.rim } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uFill; uniform vec3 uRim;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float f = 1.0 - max(dot(normalize(vN), normalize(vV)), 0.0);
        gl_FragColor = vec4(mix(uFill, uRim, pow(f, 2.2) * 0.85), 1.0);
      }`,
  });
  const fill = new Mesh(new SphereGeometry(1, 96, 64), fillMat);
  fill.renderOrder = 0;
  globe.add(fill);

  // Atmosfer: kürenin çevresinde yumuşak hale.
  const glowMat = new ShaderMaterial({
    uniforms: { uGlow: { value: colors.glow }, uStrength: { value: colors.glowStrength } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uGlow; uniform float uStrength;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float d = -dot(normalize(vN), normalize(vV));
        float i = pow(clamp(d / 0.49, 0.0, 1.0), 2.0);
        gl_FragColor = vec4(uGlow, i * uStrength);
      }`,
    side: BackSide,
    transparent: true,
    depthWrite: false,
  });
  const glow = new Mesh(new SphereGeometry(1.15, 64, 48), glowMat);
  scene.add(glow); // dönmesine gerek yok

  // Enlem-boylam çizgileri (30°).
  const grid = [];
  const a = new Vector3();
  const b = new Vector3();
  const seg = (lat1, lon1, lat2, lon2) => {
    latLon(lat1, lon1, 1.0015, a);
    latLon(lat2, lon2, 1.0015, b);
    grid.push(a.x, a.y, a.z, b.x, b.y, b.z);
  };
  for (let lat = -60; lat <= 60; lat += 30) for (let lon = 0; lon < 360; lon += 2) seg(lat, lon, lat, lon + 2);
  for (let lon = 0; lon < 360; lon += 30) for (let lat = -88; lat < 88; lat += 2) seg(lat, lon, lat + 2, lon);
  const gridGeo = new BufferGeometry();
  gridGeo.setAttribute('position', new Float32BufferAttribute(grid, 3));
  const gridMat = new LineBasicMaterial({ color: colors.line, transparent: true, opacity: colors.lineOpacity, depthWrite: false });
  const gridLines = new LineSegments(gridGeo, gridMat);
  gridLines.renderOrder = 1;
  globe.add(gridLines);

  // Kara noktaları: her biri küre yüzeyine yatırılmış küçük bir daire.
  const bin = atob(LAND);
  const trSet = new Set(TR);
  const centers = [];
  const kinds = [];
  const GA = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    if (!(bin.charCodeAt(i >> 3) & (1 << (i & 7)))) continue;
    const y = 1 - (i + 0.5) * 2 / N;
    const r = Math.sqrt(1 - y * y);
    const t = (i * GA) % (2 * Math.PI);
    centers.push(r * Math.sin(t), y, r * Math.cos(t));
    kinds.push(trSet.has(i) ? 1 : 0);
  }
  const disc = new CircleGeometry(1, 10);
  const dotGeo = new InstancedBufferGeometry();
  dotGeo.index = disc.index;
  dotGeo.setAttribute('position', disc.getAttribute('position'));
  dotGeo.setAttribute('aCenter', new InstancedBufferAttribute(new Float32Array(centers), 3));
  dotGeo.setAttribute('aKind', new InstancedBufferAttribute(new Float32Array(kinds), 1));
  dotGeo.instanceCount = kinds.length;
  const dotMat = new ShaderMaterial({
    uniforms: {
      uSize: { value: 0.0058 },
      uDot: { value: colors.dot },
      uHot: { value: colors.hot },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aCenter; attribute float aKind;
      uniform float uSize;
      varying float vFacing; varying float vKind;
      void main() {
        vec3 n = normalize(aCenter);
        vec3 up = abs(n.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
        vec3 t = normalize(cross(up, n));
        vec3 b = cross(n, t);
        float s = uSize * (aKind > 0.5 ? 1.12 : 1.0);
        vec3 p = n * 1.002 + (t * position.x + b * position.y) * s;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vFacing = dot(normalize(normalMatrix * n), normalize(-mv.xyz));
        vKind = aKind;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uDot; uniform vec3 uHot;
      varying float vFacing; varying float vKind;
      void main() {
        float a = smoothstep(0.0, 0.5, vFacing);
        gl_FragColor = vec4(mix(uDot, uHot, vKind), a);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const dots = new Mesh(dotGeo, dotMat);
  dots.frustumCulled = false;
  dots.renderOrder = 2;
  globe.add(dots);

  // Ankara: nokta ve yayılan halkalar.
  const ankaraN = latLon(ANKARA.lat, ANKARA.lon);
  const faceOut = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), ankaraN);
  const hotMat = new MeshBasicMaterial({ color: colors.hot, transparent: true, depthWrite: false });
  const pin = new Mesh(new CircleGeometry(0.016, 32), hotMat);
  pin.position.copy(ankaraN).multiplyScalar(1.004);
  pin.quaternion.copy(faceOut);
  pin.renderOrder = 3;
  globe.add(pin);
  const rings = [0, 0.5].map(phase => {
    const mat = new MeshBasicMaterial({ color: colors.hot, transparent: true, depthWrite: false });
    const ring = new Mesh(new RingGeometry(0.82, 1, 64), mat);
    ring.position.copy(ankaraN).multiplyScalar(1.005);
    ring.quaternion.copy(faceOut);
    ring.renderOrder = 3;
    ring.userData.phase = phase;
    globe.add(ring);
    return ring;
  });

  /* ----- yön, sürükleme ----- */

  const target = { yaw: -ANKARA.lon * DEG, pitch: 24 * DEG };
  const view = { yaw: target.yaw, pitch: target.pitch };
  const vel = { yaw: 0, pitch: 0 };
  const DRIFT = 0.035; // rad/sn
  let introStart = -1;
  let idleSince = 0;
  let dragging = null;

  if (!reduceMotion.matches) {
    view.yaw = target.yaw - 2.4;
    view.pitch = 6 * DEG;
    introStart = performance.now();
  }

  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    dragging = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
    introStart = -1;
    vel.yaw = vel.pitch = 0;
    canvas.setPointerCapture(e.pointerId);
    root.classList.add('is-dragging');
  });
  canvas.addEventListener('pointermove', e => {
    if (!dragging || e.pointerId !== dragging.id) return;
    const now = performance.now();
    const k = 3.2 / canvas.clientWidth; // tüm genişlik ≈ 180°
    const dx = (e.clientX - dragging.x) * k;
    const dy = (e.clientY - dragging.y) * k;
    view.yaw += dx;
    view.pitch = clamp(view.pitch + dy, -65 * DEG, 65 * DEG);
    const dt = Math.max(1, now - dragging.t) / 1000;
    vel.yaw = dx / dt;
    vel.pitch = dy / dt;
    Object.assign(dragging, { x: e.clientX, y: e.clientY, t: now });
  });
  const endDrag = e => {
    if (!dragging || e.pointerId !== dragging.id) return;
    if (performance.now() - dragging.t > 80) vel.yaw = vel.pitch = 0;
    dragging = null;
    idleSince = performance.now();
    root.classList.remove('is-dragging');
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  // Çift tıklayınca Ankara'ya geri dön.
  canvas.addEventListener('dblclick', () => {
    introFrom = { yaw: view.yaw, pitch: view.pitch };
    const turns = Math.round((view.yaw - target.yaw) / (2 * Math.PI));
    introTo = { yaw: target.yaw + turns * 2 * Math.PI, pitch: target.pitch };
    introStart = performance.now();
    vel.yaw = vel.pitch = 0;
  });
  let introFrom = { yaw: view.yaw, pitch: view.pitch };
  let introTo = { yaw: target.yaw, pitch: target.pitch };

  /* ----- boyut ----- */

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const half = Math.tan((camera.fov / 2) * DEG);
    const fit = 1.17; // atmosferin dış kenarı zaten saydam
    camera.position.set(0, 0, Math.max(fit / half, fit / (half * camera.aspect)));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    render(performance.now(), 0);
  }
  new ResizeObserver(resize).observe(canvas);

  /* ----- tema ----- */

  function applyColors() {
    colors = palette();
    fillMat.uniforms.uFill.value = colors.fill;
    fillMat.uniforms.uRim.value = colors.rim;
    glowMat.uniforms.uGlow.value = colors.glow;
    glowMat.uniforms.uStrength.value = colors.glowStrength;
    gridMat.color = colors.line;
    gridMat.opacity = colors.lineOpacity;
    dotMat.uniforms.uDot.value = colors.dot;
    dotMat.uniforms.uHot.value = colors.hot;
    hotMat.color = colors.hot;
    rings.forEach(r => (r.material.color = colors.hot));
    render(performance.now(), 0);
  }
  darkScheme.addEventListener('change', applyColors);

  /* ----- çizim ----- */

  const tmp = new Vector3();
  const camDir = new Vector3();

  function update(now, dt) {
    if (introStart >= 0) {
      const t = clamp((now - introStart) / 2600, 0, 1);
      const e = easeOutCubic(t);
      view.yaw = introFrom.yaw + (introTo.yaw - introFrom.yaw) * e;
      view.pitch = introFrom.pitch + (introTo.pitch - introFrom.pitch) * e;
      if (t >= 1) {
        introStart = -1;
        idleSince = now;
      }
    } else if (!dragging) {
      // Bırakınca yavaşlayarak dur, sonra kendi kendine dön.
      const decay = Math.exp(-dt * 3.2);
      view.yaw += vel.yaw * dt;
      view.pitch = clamp(view.pitch + vel.pitch * dt, -65 * DEG, 65 * DEG);
      vel.yaw *= decay;
      vel.pitch *= decay;
      if (!reduceMotion.matches && now - idleSince > 2500) {
        const ramp = smooth(2500, 4500, now - idleSince);
        view.yaw += DRIFT * ramp * dt;
      }
    }
    globe.rotation.set(view.pitch, view.yaw, 0, 'XYZ');

    // Halkalar
    const still = reduceMotion.matches;
    rings.forEach(ring => {
      const p = still ? 0.55 : ((now / 2400 + ring.userData.phase) % 1);
      const s = 0.016 + p * 0.075;
      ring.scale.setScalar(s);
      ring.material.opacity = still ? 0.45 : (1 - p) * 0.75;
    });
  }

  function placeLabel() {
    if (!label) return;
    globe.updateMatrixWorld();
    tmp.copy(ankaraN).applyMatrix4(globe.matrixWorld);
    camDir.copy(camera.position).sub(tmp).normalize();
    const facing = tmp.clone().normalize().dot(camDir);
    tmp.project(camera);
    const x = (tmp.x + 1) / 2 * canvas.clientWidth;
    const y = (1 - tmp.y) / 2 * canvas.clientHeight;
    label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    label.style.opacity = smooth(0.15, 0.45, facing).toFixed(3);
  }

  function render(now, dt) {
    update(now, dt);
    renderer.render(scene, camera);
    placeLabel();
  }

  let raf = 0;
  let last = 0;
  let visible = true;
  const loop = now => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    render(now, dt);
    raf = requestAnimationFrame(loop);
  };
  const play = () => {
    if (!raf && visible && !document.hidden) {
      last = 0;
      raf = requestAnimationFrame(loop);
    }
  };
  const pause = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    visible ? play() : pause();
  }).observe(canvas);
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : play()));

  resize();
  play();
  requestAnimationFrame(() => root.classList.add('is-ready'));
}

/* ---------- kartlar ---------- */

function setupCardTilt() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  document.querySelectorAll('[data-tilt]').forEach(card => {
    card.addEventListener('pointermove', e => {
      if (reduceMotion.matches) return;
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty('--rx', `${(-py * 4).toFixed(2)}deg`);
      card.style.setProperty('--ry', `${(px * 5).toFixed(2)}deg`);
      card.style.setProperty('--mx', `${((px + 0.5) * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${((py + 0.5) * 100).toFixed(1)}%`);
    });
    card.addEventListener('pointerleave', () => {
      card.style.removeProperty('--rx');
      card.style.removeProperty('--ry');
    });
  });
}

/* ---------- başlat (yardımcılar tanımlandıktan sonra) ---------- */

setupCardTilt();
const root = document.querySelector('[data-globe]');
if (root) {
  try {
    startGlobe(root);
  } catch (err) {
    console.warn('Küre açılamadı:', err);
    root.classList.add('is-off');
    document.documentElement.classList.add('no-globe');
  }
}
