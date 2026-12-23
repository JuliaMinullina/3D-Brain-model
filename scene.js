// Трёхмерная сцена: загрузка модели, раскраска участков, прозрачность, срезы, выбор мышью, подписи.
import * as THREE from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';

const A = window.ATLAS, TOTAL_BYTES = 4300000;
export const base = n => n.replace(/^(Left|Right)-/, '');
export const match = (g, s) => s === '*' ? g.r !== 'unknown' : s.split('&').every(q => { const [k, v] = q.split('='); return g[k] === v; });
const V = (x, y, z) => new THREE.Vector3(x, z, -y);          // мм модели (x вправо, y вперёд, z вверх) в оси three.js
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

// Один шейдер для коры, глубинных структур и путей.
// uPass: 0 непрозрачные участки, 1 глубина прозрачной коры, 2 цвет прозрачной коры.
const vert = `
attribute float aG, aD; varying float vG, vD; varying vec3 vN, vP, vW;
void main(){ vG=aG; vD=aD; vN=normalMatrix*normal; vW=position; vec4 p=modelViewMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*p; }`;
const frag = `
uniform sampler2D uTex; uniform vec4 uBase, uClip; uniform float uUseTex, uPass, uHover, uCortex, uRelief;
varying float vG, vD; varying vec3 vN, vP, vW;
void main(){
  if(dot(vW,uClip.xyz)>uClip.w) discard;
  if(uPass>2.5){ gl_FragColor=vec4(0.); return; }
  vec4 c = uUseTex>.5 ? texture2D(uTex, vec2((floor(vG+.5)+.5)/128.,.5)) : uBase;
  bool solid = c.a>.985;
  if(uPass<.5 ? !solid : solid) discard;
  if(c.a<.01) discard;
  if(uPass>.5 && uPass<1.5){ gl_FragColor=vec4(0.); return; }
  vec3 n=normalize(vN), e=normalize(-vP);
  if(!gl_FrontFacing){
    vec3 inner = c.rgb*.82;
    gl_FragColor=vec4(inner*(.74+.2*abs(n.z)), solid?1.:c.a*.5); return;
  }
  float key=max(dot(n,normalize(vec3(-.45,.65,.62))),0.), fill=.5+.5*n.y, rim=pow(1.-max(dot(n,e),0.),3.);
  vec3 col=c.rgb*(.46+.2*fill+.46*key);
  if(uCortex>.5) col*=mix(1.,.42,uRelief*smoothstep(2.5,13.,vD));
  col+=pow(max(dot(reflect(-normalize(vec3(-.45,.65,.62)),n),e),0.),26.)*.1;
  if(uHover>=0. && abs(vG-uHover)<.5) col=mix(col,vec3(1.),.28);
  float a = solid ? 1. : clamp(c.a*(.75+.25*key)+rim*(.25+.3*c.a),0.,.97);
  gl_FragColor=vec4(col,a);
}`;

const clip = {value: new THREE.Vector4(0, 0, 0, 1e6)}, relief = {value: 1}, clipCortex = {value: new THREE.Vector4(0, 0, 0, 1e6)};
function material(pass, tex, cortex) {
  const m = new THREE.ShaderMaterial({vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide, transparent: pass > 0,
    uniforms: {uTex: {value: tex}, uBase: {value: new THREE.Vector4(1, 1, 1, 1)}, uRelief: relief, uClip: cortex ? clipCortex : clip, uUseTex: {value: tex ? 1 : 0}, uPass: {value: pass}, uHover: {value: -1}, uCortex: {value: cortex ? 1 : 0}}});
  if (pass === 1) m.colorWrite = false;
  if (pass === 2) m.depthWrite = false;
  return m;
}
const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };

export async function createScene(canvas, labelBox, lineBox, onProgress) {
  const res = await fetch('brain.json');
  if (!res.ok) throw new Error('brain.json ' + res.status);
  const chunks = [], reader = res.body.getReader(); let got = 0;
  for (;;) { const {done, value} = await reader.read(); if (done) break; chunks.push(value); got += value.length; onProgress(Math.min(99, got / TOTAL_BYTES * 100)); }
  const [meta, ...parts] = JSON.parse(await new Blob(chunks).text());
  const groups = meta.groups, tmp0 = new THREE.Vector3(), unitZ = new THREE.Vector3(0, 0, 1);

  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true, stencil: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 10, 2000);
  const controls = new OrbitControls(camera, canvas);
  const center = V(0, -14, -3);
  controls.target.copy(center); controls.enablePan = true; controls.minDistance = 90; controls.maxDistance = 900; controls.enableDamping = false;

  const cortex = {}, deep = {}, tracts = {};
  function geometry(p) {
    const q = new Uint16Array(bytes(p.p)), n = new Int8Array(bytes(p.n)), idx = p.i4 ? new Uint32Array(bytes(p.i)) : new Uint16Array(bytes(p.i));
    const pos = new Float32Array(p.nv * 3), nor = new Float32Array(p.nv * 3), aG = new Float32Array(p.nv), aD = new Float32Array(p.nv);
    for (let i = 0; i < p.nv; i++) {
      const x = q[i * 4] * p.sc + p.lo[0], y = q[i * 4 + 1] * p.sc + p.lo[1], z = q[i * 4 + 2] * p.sc + p.lo[2];
      pos.set([x, z, -y], i * 3); nor.set([n[i * 4] / 127, n[i * 4 + 2] / 127, -n[i * 4 + 1] / 127], i * 3);
      aG[i] = q[i * 4 + 3] & 255; aD[i] = (q[i * 4 + 3] >> 8) / 8;
    }
    return finish(pos, nor, aG, aD, idx);
  }
  function finish(pos, nor, aG, aD, idx) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('aG', new THREE.BufferAttribute(aG, 1)); g.setAttribute('aD', new THREE.BufferAttribute(aD, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
  for (const p of parts) {
    const g = geometry(p);
    if (p.kind === 'cortex') {
      const tex = new THREE.DataTexture(new Uint8Array(128 * 4).fill(255), 128, 1);
      tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
      const passes = [0, 1, 2].map(k => { const m = new THREE.Mesh(g, material(k, tex, true)); m.renderOrder = k * 10; scene.add(m); return m; });
      cortex[p.name === 'lh' ? 'L' : 'R'] = {passes, tex, side: p.name === 'lh' ? 'L' : 'R'};
    } else {
      const m = new THREE.Mesh(g, material(0, null, false));
      const side = /^Left-/.test(p.name) ? 'L' : /^Right-/.test(p.name) ? 'R' : 'M';
      m.userData = {deep: base(p.name), side}; m.visible = false; scene.add(m); (deep[base(p.name)] ||= []).push(m);
    }
  }

  // Плоские торцы на срезе: счёт граней в трафарете, затем заливка плоскостью
  const caps = [], quad = new THREE.PlaneGeometry(400, 400), CUT = '#eadbd2';
  function addCap(mesh, cortexSide, order) {
    const mk = (side, op) => { const m = material(3, null, !!cortexSide); m.transparent = false; m.side = side; m.colorWrite = m.depthWrite = m.depthTest = false; m.stencilWrite = true; m.stencilFunc = THREE.AlwaysStencilFunc; m.stencilFail = m.stencilZFail = m.stencilZPass = op; const o = new THREE.Mesh(mesh.geometry, m); o.renderOrder = order; scene.add(o); return o; };
    const mat = new THREE.MeshBasicMaterial({side: THREE.DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ZeroStencilOp, stencilZFail: THREE.ZeroStencilOp, stencilZPass: THREE.ZeroStencilOp});
    const plane = new THREE.Mesh(quad, mat); plane.renderOrder = order + .5; scene.add(plane);
    plane.onAfterRender = r => r.clearStencil();
    caps.push({mesh, cortexSide, plane, set: [mk(THREE.BackSide, THREE.IncrementWrapStencilOp), mk(THREE.FrontSide, THREE.DecrementWrapStencilOp)]});
  }
  addCap(cortex.L.passes[0], 'L', 1); addCap(cortex.R.passes[0], 'R', 2);
  Object.values(deep).flat().forEach((m, i) => addCap(m, null, 3 + i));
  let axisNow = '', solidCortex = true;
  function refreshCaps() {
    const n = tmp0.set(clip.value.x, clip.value.y, clip.value.z), on = !!axisNow;
    for (const c of caps) {
      const w = c.cortexSide ? clipCortex.value.w : clip.value.w, show = on && c.mesh.visible && (!c.cortexSide || (solidCortex && !(axisNow === 'x' && w !== clip.value.w)));
      c.plane.visible = show; for (const o of c.set) o.visible = show; if (!show) continue;
      c.plane.position.copy(n).multiplyScalar(w); c.plane.quaternion.setFromUnitVectors(unitZ, n);
      if (c.cortexSide) c.plane.material.color.set(CUT); else { const b = c.mesh.material.uniforms.uBase.value; c.plane.material.color.setRGB(b.x, b.y, b.z, THREE.SRGBColorSpace); }
    }
  }

  // Пути: пучок тонких трубок вокруг опорной кривой, к концам пучок расходится
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function bundle(sets, w, n) {
    const P = [], N = [], I = [];
    for (const pts of sets) for (let s = 0; s < n; s++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * w * .5, L = pts.length - 1;
      const c = new THREE.CatmullRomCurve3(pts.map((p, i) => { const f = .55 + .9 * Math.pow(Math.abs(2 * i / L - 1), 2); return p.clone().add(new THREE.Vector3(Math.cos(a) * r * f, Math.sin(a) * r * f, Math.cos(a + 1) * r * f)); }));
      const t = new THREE.TubeGeometry(c, 40, .42, 5), o = P.length / 3;
      P.push(...t.attributes.position.array); N.push(...t.attributes.normal.array); for (const i of t.index.array) I.push(i + o);
    }
    return finish(new Float32Array(P), new Float32Array(N), new Float32Array(P.length / 3), new Float32Array(P.length / 3), new Uint32Array(I));
  }
  for (const [id, t] of Object.entries(A.tracts)) {
    const build = (sets, side) => {
      const m = new THREE.Mesh(bundle(sets, t.w, t.sets ? 9 : 16), material(0, null, false));
      m.material.uniforms.uBase.value.set(...rgb(t.c).map(v => v / 255), 1); m.visible = false; m.userData = {tract: id, side};
      const mid = sets[Math.floor(sets.length / 2)]; m.userData.anchor = mid[Math.floor(mid.length / 2)].clone();
      scene.add(m); (tracts[id] ||= []).push(m);
    };
    if (t.sets) build(t.sets.map(s => s.map(p => V(...p)).concat(s.slice(0, -1).reverse().map(p => V(-p[0], p[1], p[2])))), 'M');
    else for (const k of [1, -1]) build([t.p.map(p => V(p[0] * k, p[1], p[2]))], k > 0 ? 'L' : 'R');
  }

  // ── Рисование по требованию ──
  let dirty = true, still = 0, paused = false; const need = () => { dirty = true; };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let fly = null;
  function resize() { const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return; renderer.setSize(r.width, r.height, false); frameTo(r.width, r.height); need(); still = 0; }
  // Слева лежит легенда шириной inset: модель сдвигается вправо и чуть уменьшается, чтобы не прятаться под ней
  let inset = 0;
  function frameTo(w, h) {
    const px = w > 520 ? inset : 0; camera.zoom = px ? Math.min(1, (w - px - 16) / (Math.min(h, w / 1.2) * .97)) : 1;
    if (px) camera.setViewOffset(w, h, -px / 2, 0, w, h); else { camera.clearViewOffset(); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  controls.addEventListener('change', () => { need(); still = 0; });
  const distance = () => 365 * Math.max(1, 1.2 / camera.aspect);
  function look(dir, instant) {                                 // плавный облёт к направлению
    const d = dir.clone().normalize(), cur = camera.position.clone().sub(center);
    const to = new THREE.Spherical().setFromVector3(d), from = new THREE.Spherical().setFromVector3(cur.lengthSq() ? cur : d);
    to.makeSafe(); let dt = to.theta - from.theta; if (dt > Math.PI) dt -= 2 * Math.PI; if (dt < -Math.PI) dt += 2 * Math.PI;
    const R = distance(), r0 = cur.length() || R, t0 = controls.target.clone();
    const step = k => { controls.target.lerpVectors(t0, center, k); camera.position.setFromSpherical(new THREE.Spherical(r0 + (R - r0) * k, from.phi + (to.phi - from.phi) * k, from.theta + dt * k)).add(controls.target); controls.update(); need(); still = 0; };
    if (instant || calm.matches) { fly = null; step(1); } else fly = {t: performance.now(), step};
  }
  function frame(now) {
    if (paused) return;
    if (fly) { const k = Math.min(1, (now - fly.t) / 650); fly.step(k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2); if (k >= 1) fly = null; }
    if (dirty) { dirty = false; draw(); }
    else if (still < 6 && ++still === 6) { settle(); place(); }
    requestAnimationFrame(frame);
  }
  function draw() { renderer.render(scene, camera); place(); }

  // ── Подписи на модели ──
  let labels = [];
  const ray = new THREE.Raycaster(), tmp = new THREE.Vector3();
  function setLabels(list) {                                     // [{text,color,num,spots:[{p,group,side,free}]}]
    labelBox.textContent = '';
    labels = list.map(l => { const el = document.createElement('div'); el.className = 'lab' + (l.num ? ' num' : ''); el.textContent = l.text; if (!l.num) el.style.borderColor = l.color; el.hidden = true; labelBox.append(el); return {...l, el, spot: null}; });
    still = 0; need();
  }
  function visible(s) {
    if (s.side !== 'M' && cortex[s.side] && !cortex[s.side].passes[0].visible) return false;
    if (s.p.dot(tmp.set(clip.value.x, clip.value.y, clip.value.z)) > clip.value.w) return false;
    if (s.free) return true;
    const d = s.p.clone().sub(camera.position), len = d.length(); ray.set(camera.position, d.normalize()); ray.far = len - 4;
    const hit = solidHits().length > 0; ray.far = Infinity; return !hit;
  }
  function settle() {                                             // самый крупный видимый участок, ближний к зрителю
    const mid = controls.target.distanceTo(camera.position);
    for (const l of labels) {
      const score = s => (s.w || 1) * (s.p.distanceTo(camera.position) < mid + 12 ? 1 : .05);
      l.spot = l.spots.slice().sort((a, b) => score(b) - score(a)).find(visible) || null;
    }
  }
  function place() {                                              // подпись стоит в стороне от зоны, к точке ведёт линия
    const w = canvas.clientWidth, h = canvas.clientHeight, done = [];
    tmp.copy(controls.target).project(camera); const cx = (tmp.x + 1) / 2 * w, cy = (1 - tmp.y) / 2 * h;
    let lines = '';
    for (const l of labels) {
      l.el.hidden = !l.spot; if (!l.spot) continue;
      tmp.copy(l.spot.p).project(camera);
      const px = (tmp.x + 1) / 2 * w, py = (1 - tmp.y) / 2 * h, ew = l.w ||= l.el.offsetWidth, eh = l.h ||= l.el.offsetHeight;
      let x = px - ew / 2, y = py - eh / 2;
      if (!l.num) {
        const right = px >= cx, reach = Math.min(w * .36, 250);
        x = right ? Math.max(px + 40, cx + reach) : Math.min(px - 40, cx - reach) - ew; y = py + (py - cy) * .45 - eh / 2;
      }
      x = Math.max(6, Math.min(w - ew - 6, x)); y = Math.max(6, Math.min(h - eh - (l.num ? 6 : 34), y));
      if (!l.num) {
        for (let k = 0; k < 9; k++) { const o = done.find(o => x < o.x + o.w + 4 && x + ew + 4 > o.x && y < o.y + o.h + 4 && y + eh + 4 > o.y); if (!o) break; y = y + eh / 2 >= o.y + o.h / 2 && o.y + o.h + eh + 10 < h ? o.y + o.h + 5 : o.y - eh - 5; }
        done.push({x, y, w: ew, h: eh}); const ex = px < x ? x : px > x + ew ? x + ew : x + ew / 2;
        lines += `<path d="M${px} ${py}L${ex} ${y + eh / 2}"/><circle cx="${px}" cy="${py}" r="4"/>`;
      }
      l.el.style.transform = `translate(${x}px,${y}px)`;
    }
    lineBox.innerHTML = lines;
  }

  // ── Выбор мышью ──
  const inClip = h => { const v = h.object.material.uniforms.uClip.value; return h.point.x * v.x + h.point.y * v.y + h.point.z * v.z <= v.w; };
  const groupAt = h => h.object.geometry.attributes.aG.getX(h.face.a);
  const alphaAt = (c, g) => c.tex.image.data[g * 4 + 3];
  const sides = () => Object.values(cortex).filter(c => c.passes[0].visible);
  function hitsOf(objs) { return ray.intersectObjects(objs, false).filter(h => inClip(h)); }
  function solidHits() { return sides().flatMap(c => hitsOf([c.passes[0]]).filter(h => alphaAt(c, groupAt(h)) >= 252)); }
  function pick(ev) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((ev.clientX - r.left) / r.width * 2 - 1, 1 - (ev.clientY - r.top) / r.height * 2), camera);
    const list = hitsOf([...Object.values(deep), ...Object.values(tracts)].flat().filter(m => m.visible)).map(h => ({d: h.distance, ...h.object.userData}));
    for (const c of sides()) for (const h of hitsOf([c.passes[0]])) { const g = groupAt(h), a = alphaAt(c, g); if (a > 2) list.push({d: h.distance + (a >= 252 ? 0 : 1e4), group: g, side: c.side}); }
    list.sort((a, b) => a.d - b.d);
    if (axisNow) {                                                // попали в плоский торец среза?
      const n = tmp0.set(clip.value.x, clip.value.y, clip.value.z), den = ray.ray.direction.dot(n), dp = (clip.value.w - ray.ray.origin.dot(n)) / den;
      if (dp > 0 && !(list[0] && list[0].d < dp)) for (const c of caps.slice().reverse()) {
        if (c.plane.visible && ray.intersectObject(c.mesh, false).filter(h => h.distance > dp).length % 2) return c.cortexSide ? {inside: true, side: c.cortexSide} : {...c.mesh.userData};
      }
    }
    return list[0] || null;
  }
  function hover(p) {
    let ch = false;
    for (const c of Object.values(cortex)) for (const m of c.passes) { const v = p && p.group !== undefined && p.side === c.side ? p.group : -1; if (m.material.uniforms.uHover.value !== v) { m.material.uniforms.uHover.value = v; ch = true; } }
    for (const m of [...Object.values(deep), ...Object.values(tracts)].flat()) { const v = p && ((p.deep && p.deep === m.userData.deep) || (p.tract && p.tract === m.userData.tract)) && p.side === m.userData.side ? 0 : -1; if (m.material.uniforms.uHover.value !== v) { m.material.uniforms.uHover.value = v; ch = true; } }
    if (ch) need();
  }

  let midHide = '';
  const api = {
    relief(v) { relief.value = v; }, groups, V, look, need, setLabels, pick, hover, resize, camera, controls,
    // colorOf(group, side) -> [hex, alpha]
    paint(colorOf, hemi) {
      for (const c of Object.values(cortex)) {
        groups.forEach((g, i) => { const [h, a] = colorOf(g, c.side, i); c.tex.image.data.set([...rgb(h), Math.round(a * 255)], i * 4); });
        c.tex.needsUpdate = true; for (const m of c.passes) m.visible = (hemi === 'B' || hemi === c.side) && c.side !== midHide;
      }
      solidCortex = colorOf(groups[0], 'L', 0)[1] > .98 || groups.every((g, i) => cortex.L.tex.image.data[i * 4 + 3] > 251);
      refreshCaps();
      still = 0; need();
    },
    showDeep(fn, hemi) {                                         // fn(name, side) -> hex | null
      for (const [n, list] of Object.entries(deep)) for (const m of list) { const s = m.userData.side, h = fn(n, s); m.visible = !!h && (hemi === 'B' || s === 'M' || s === hemi); if (h) m.material.uniforms.uBase.value.set(...rgb(h).map(v => v / 255), 1); }
      refreshCaps(); still = 0; need();
    },
    setInset(px) { if (px !== inset) { inset = px; resize(); } },
    showTracts(fn, hemi) {                                        // fn(id) -> hex | null
      for (const [n, list] of Object.entries(tracts)) for (const m of list) { const h = fn(n); m.visible = !!h && (hemi === 'B' || m.userData.side === 'M' || m.userData.side === hemi); if (h) m.material.uniforms.uBase.value.set(...rgb(h).map(v => v / 255), 1); }
      still = 0; need();
    },
    cut(axis, pos, flip) {                                       // axis: '', 'x', 'y', 'z'; pos 0..1
      axisNow = axis; const was = midHide; midHide = '';
      if (!axis) { clip.value.set(0, 0, 0, 1e6); clipCortex.value.copy(clip.value); }
      else {
        const [n, lo, hi] = {x: [V(1, 0, 0), -68, 68], y: [V(0, 1, 0), -98, 69], z: [V(0, 0, 1), -62, 59]}[axis], k = flip ? -1 : 1, d = lo + (hi - lo) * pos;
        clip.value.set(n.x * k, n.y * k, n.z * k, d * k); clipCortex.value.copy(clip.value);
        // Посередине полушария не режем: прячем ближнее и показываем внутреннюю поверхность другого
        if (axis === 'x' && Math.abs(d) < 3) { clipCortex.value.w = 1e5; midHide = flip ? 'L' : 'R'; }
      }
      for (const c of Object.values(cortex)) if (c.side === midHide) for (const m of c.passes) m.visible = false; else if (was === c.side) for (const m of c.passes) m.visible = true;
      refreshCaps(); still = 0; need();
    },
    groupSpot(i, side, free) { const c = groups[i].c[side === 'L' ? 'lh' : 'rh']; return c && {p: V(c[0], c[1], c[2]), w: c[3], side, free}; },
    deepSpots(n) { return deep[n].map(m => ({p: m.geometry.boundingBox.getCenter(new THREE.Vector3()), w: 1, side: m.userData.side, free: true})); },
    tractSpots(n) { return tracts[n].map(m => ({p: m.userData.anchor, side: m.userData.side, free: true})); },
    rotate(a, b) { const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)); s.theta += a; s.phi += b; s.makeSafe(); camera.position.setFromSpherical(s).add(controls.target); controls.update(); },
    pause(v) { paused = v; if (!v) requestAnimationFrame(frame); },
    renderNow() { if (fly) { fly.step(1); fly = null; } settle(); draw(); }
  };
  resize(); look(new THREE.Vector3(-1, .16, -.12), true); requestAnimationFrame(frame);
  return api;
}
