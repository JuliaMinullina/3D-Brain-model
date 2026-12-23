// Интерфейс атласа: режимы, слои, карточки, поиск, теория.
import {createScene, match} from './scene.js';
const A = window.ATLAS, $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const card = Object.fromEntries(A.cards.map(c => [c.id, c])), article = Object.fromEntries(A.theory.map(t => [t.id, t])), mode = Object.fromEntries(A.modes.map(m => [m.id, m]));
const PART = ['#dd3b45', '#f0a429', '#1f9a94', '#5a6fdc'], PLAIN = '#cdd2d8', GREY = '#a9b1ba', SIDE = {L: 'левое полушарие', R: 'правое полушарие', B: 'оба полушария', M: 'по средней линии'};
const DEEP = {'Thalamus-Proper': '#e0a83c', 'Caudate': '#4b9fc4', 'Putamen': '#6f7fd6', 'Pallidum': '#a06cc9', 'Accumbens-area': '#3fb39d', 'Hippocampus': '#e0705a', 'Amygdala': '#d14f8b', 'VentralDC': '#c9823f', 'Midbrain': '#b7a07f', 'Pons': '#c9ad84', 'Medulla': '#a98f70', 'Cerebellum-Cortex': '#cf9a8f', 'CC_Anterior': '#e8d9b0', 'CC_Mid_Anterior': '#ddcb9c', 'CC_Central': '#e8d9b0', 'CC_Mid_Posterior': '#ddcb9c', 'CC_Posterior': '#e8d9b0', 'Lateral-Ventricle': '#6db7d8', 'Inf-Lat-Vent': '#8ac8e2', '3rd-Ventricle': '#4f9cc4', '4th-Ventricle': '#4f9cc4'};
const VIEWS = [['left', 'Слева', [-1, .16, -.12]], ['right', 'Справа', [1, .16, -.12]], ['front', 'Спереди', [0, .12, -1]], ['back', 'Сзади', [0, .15, 1]], ['top', 'Сверху', [0, 1, .02]], ['bottom', 'Снизу', [0, -1, .02]], ['medial', 'Изнутри', [1, .12, .05]]];

const st = {mode: 'anatomy', card: null, place: null, map: 'lobes', op: 1, hemi: 'B', deep: new Set(), tracts: new Set(), cut: '', cutPos: .5, flip: false, auto: false, cx: new Set(), set: null};
let S = null; const trail = [];

// ───── Раскраски коры ─────
const hue = (i, n) => { const h = (i * 137.5) % 360, l = .64 + .1 * (i % 3 - 1), s = .42, f = k => { const a = s * Math.min(l, 1 - l), q = (k + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(q - 3, 9 - q, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
const BA = [...new Set(['4', '6', '8', '9', '46', '10', '44', '45', '47', '11', '12', '32', '24', '23', '31', '29–30', '3', '1–2', '5', '7', '40', '39', '41', '42', '22', '21', '37', '20', '38', '28', '35–36', '19', '18', '17'])];
const GY = Object.keys(A.gyri);
const fromParts = (parts, colors) => [parts.map((p, i) => [p.label, colors[i]]), (g, side) => { const i = parts.findIndex(p => (p.side === 'B' || p.side === side) && (p.sel || []).some(s => match(g, s))); return i < 0 ? null : colors[i]; }];
const blockParts = ['block1', 'block2', 'block3'].map((id, i) => ({label: ['I блок: тонус', 'II блок: информация', 'III блок: программирование'][i], side: 'B', sel: card[id].parts.flatMap(p => p.sel || [])}));
const speechParts = [['Зона Брока', 'broca'], ['Динамическая афазия', 'dynamic'], ['Афферентная моторная', 'afferent'], ['Сенсорная, зона Вернике', 'sensory'], ['Акустико-мнестическая', ['r=middletemporal&b=21', 'r=bankssts']], ['Оптико-мнестическая', ['b=37']], ['Семантическая, поле 39', ['b=39']]].map(([label, x]) => ({label, side: 'L', sel: Array.isArray(x) ? x : card[x].parts.flatMap(p => p.sel)}));
const MAPS = {
  lobes: ['Доли', Object.values(A.lobes).slice(0, 6), g => A.lobes[A.gyri[g.r][2]][1]],
  gyri: ['Извилины', [], g => g.r === 'unknown' ? null : hue(GY.indexOf(g.r), GY.length)],
  ba: ['Поля Бродмана (приблизительно)', [], g => g.b ? hue(BA.indexOf(g.b), BA.length) : null],
  levels: ['Первичные, вторичные, третичные поля', ...fromParts(card.levels.parts, PART)],
  blocks: ['Три блока мозга', ...fromParts(blockParts, ['#dd3b45', '#f0a429', '#5a6fdc'])],
  speech: ['Речевые зоны (слева)', ...fromParts(speechParts, ['#dd3b45', '#b06fd0', '#1f9a94', '#f0a429', '#7fb24a', '#4b8fd6', '#e0709c'])],
  plain: ['Без раскраски', [], () => null]
};

// ───── Отображение ─────
const ALLDEEP = Object.keys(A.deepInfo), ALLTR = Object.keys(A.tracts);
// Слои панели «Слои»: группа -> [вид, id]
const GROUPS = {}, LOBES = Object.keys(A.lobes).filter(l => l !== 'none');
for (const r of GY) if (r !== 'unknown') (GROUPS[A.lobes[A.gyri[r][2]][0]] ||= []).push(['c', r]);
for (const n of ALLDEEP) (GROUPS[A.deepInfo[n][1]] ||= []).push(['d', n]); GROUPS['Проводящие пути'] = ALLTR.map(t => ['t', t]);
const MEDIAL = ['precuneus', 'cuneus', 'lingual', 'pericalcarine', 'paracentral', 'entorhinal', 'parahippocampal', 'rostralanteriorcingulate', 'caudalanteriorcingulate', 'posteriorcingulate', 'isthmuscingulate', 'medialorbitofrontal'], HIDDEN = [...MEDIAL, 'insula', 'transversetemporal'];   // не видны снаружи
const layerSet = k => k === 'c' ? st.cx : k === 'd' ? st.deep : st.tracts, isOn = ([k, id]) => layerSet(k).has(id);
const info = ([k, id]) => k === 'c' ? {t: A.gyri[id][0], s: A.gyri[id][3], col: gyCol(id), at: `data-gy="${id}"`} : k === 'd' ? {t: A.deepInfo[id][0], s: A.deepInfo[id][2], col: DEEP[id], at: `data-deep-pick="${id}"`} : {t: A.tracts[id].t, s: card['tr-' + id].sub, col: A.tracts[id].c, at: `data-tract="${id}"`};
const gyCol = r => hue(GY.indexOf(r), GY.length), chosen = () => Object.values(GROUPS).flat().filter(isOn);

// ───── Подборки ─────
// Элемент подборки: {t, s, col, at, sel: [[условия, сторона]], deep, tr, id}. Элементы получают цвет, их список идёт в легенду и на правую панель.
const COLS = ['#dd3b45', '#f0a429', '#1f9a94', '#5a6fdc', '#b06fd0', '#7fb24a', '#e0709c', '#4bb0d6', '#a9714b', '#3f7d4f'];
A.sets.symptoms = A.symptoms.map(([t, list]) => ({t, list, ids: [...new Set(list.flatMap(x => x[2]))]}));
for (const list of Object.values(A.sets)) for (const s of list) {
  if (s.lobe) s.r = GY.filter(r => A.gyri[r][2] === s.lobe);
  if (!s.ids) { s.layers = [...(s.r || []).map(r => ['c', r]), ...(s.deep || []).map(n => ['d', n]), ...(s.tr || []).map(t => ['t', t])]; s.names = s.layers.map(e => info(e).t); continue; }
  let i = 0; const col = () => COLS[i++ % COLS.length];
  s.els = s.ids.flatMap(id => { const c = card[id], at = `data-card="${id}"`, parts = c.parts || [];
    if (c.tr) return [{id, at, t: c.t, s: c.sub, col: A.tracts[c.tr[0]].c, sel: [], deep: [], tr: c.tr}];
    const one = (t, s, ps) => ({id, at, t, s, col: ps.length ? col() : '', sel: ps.filter(p => p.sel).map(p => [p.sel, p.side]), deep: ps.flatMap(p => p.deep || []), tr: []});
    return s.split && parts.length > 1 ? parts.map(p => one(p.label, c.t, [p])) : [one(c.t, c.sub, parts)]; });
  s.names = s.list ? s.list.map(x => x[0]) : s.els.map(e => e.t);
}
const theSet = () => st.set === null ? null : A.sets[st.mode][st.set];
const hits = (e, g, side) => e.sel.some(([sel, sd]) => (sd === 'B' || sd === side) && sel.some(x => match(g, x)));
// Если зоны перекрываются, участок получает цвет самой узкой из них: иначе она скрылась бы под широкой
function owners(s) {
  if (s.own) return s.own; const size = new Map(s.els.map(e => [e, S.groups.reduce((n, g) => n + hits(e, g, 'L') + hits(e, g, 'R'), 0)])), pickEl = l => l.sort((a, b) => size.get(a) - size.get(b))[0];
  s.over = S.groups.some(g => ['L', 'R'].some(sd => s.els.filter(e => hits(e, g, sd)).length > 1));
  for (const e of s.els) e.outer = S.groups.some(g => !HIDDEN.includes(g.r) && g.r !== 'unknown' && (hits(e, g, 'L') || hits(e, g, 'R')));   // видна снаружи: при глубинных структурах полупрозрачна
  s.own = {L: S.groups.map(g => pickEl(s.els.filter(e => hits(e, g, 'L')))), R: S.groups.map(g => pickEl(s.els.filter(e => hits(e, g, 'R')))), deep: {}};
  for (const n of ALLDEEP) s.own.deep[n] = s.els.filter(e => e.deep.includes(n)).sort((a, b) => a.deep.length - b.deep.length)[0];
  const seen = new Set([...s.own.L, ...s.own.R, ...Object.values(s.own.deep), ...s.els.filter(e => e.tr.length)]);
  for (const e of s.els) {                                         // зона целиком совпала с другой: берём её цвет и говорим об этом
    if (seen.has(e) || !e.col) continue;
    const by = [...new Set(['L', 'R'].flatMap(sd => S.groups.map((g, i) => hits(e, g, sd) ? s.own[sd][i] : null)).concat(e.deep.map(n => s.own.deep[n])).filter(Boolean))]; e.same = by; e.col = '';
  }
  return s.own;
}
function openSet(i, fresh) {
  const s = A.sets[st.mode][i]; if (!s || !S) return; if (!fresh) trail.push(here());
  if (st.set === i && !st.card && !st.place && !fresh && !ONEPANE.matches) { trail.length = 0; openMode(st.mode, true); return S.look(vec(VIEWS[0][2])); }
  st.card = st.place = null; baseLayers(mode[st.mode]); st.set = i; st.map = 'plain'; st.deep = new Set(); st.tracts = new Set();
  if (s.layers) for (const [k, id] of s.layers) layerSet(k).add(id); else { owners(s); for (const e of s.els) { e.deep.forEach(n => st.deep.add(n)); e.tr.forEach(t => st.tracts.add(t)); } }
  st.op = s.ids && !s.els.some(e => e.col) ? 1 : .12;
  drawModes(); drawPane(); render(); showLayers(); setHash(st.mode);
  const sel = s.layers ? (s.r || []).map(r => 'r=' + r) : s.els.flatMap(e => e.sel.filter(x => x[1] !== 'R').flatMap(x => x[0]));
  if (s.lobe) aim({id: '', parts: [{side: 'L', sel}]}); else S.look(vec(st.deep.size || st.tracts.size ? [-1, .22, -.45] : VIEWS[0][2]));
}
const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * k + parseInt(b.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, '0')).join('');
const faded = () => st.op < .4;                                   // кора прозрачна: она серая, главное внутри
function partOf(g, side) { const c = st.card && card[st.card]; return c && c.parts ? c.parts.find(p => (p.side === 'B' || p.side === side) && (p.sel || []).some(s => match(g, s))) : null; }
// Выбранный участок: вся извилина, а на карте Бродмана всё поле
const inPlace = (g, side, p = st.place) => !!p && p.group !== undefined && p.side === side && (p.field ? g.b === S.groups[p.group].b : g.r === S.groups[p.group].r);
const ownColor = g => st.cx.has(g.r) ? gyCol(g.r) : MAPS[st.map][2](g, st.place ? st.place.side : 'L') || A.lobes[A.gyri[g.r][2]][1];
function render() {
  if (!S) return;
  S.cut(st.cut, st.cutPos, st.flip);
  const c = st.card && card[st.card], pl = st.place, picked = c || pl, set = !picked && theSet(), own = set && set.els ? owners(set) : null, inner = st.deep.size || st.tracts.size;
  S.paint((g, side) => {
    if (inPlace(g, side)) return [pl.field ? ownColor(g) : ownColor(S.groups[pl.group]), 1];
    const p = partOf(g, side); if (p) return [PART[p.c], 1];
    const o = own && own[side][S.groups.indexOf(g)]; if (o) return [o.col, inner && o.outer ? .5 : 1];
    if (!picked && st.cx.has(g.r)) return [gyCol(g.r), 1];
    const grey = g.r === 'unknown' ? '#b9bfc6' : PLAIN, m = !pl && MAPS[st.map][2](g, side);
    return [m ? mix(m, grey, Math.max(0, Math.min(1, (st.op - .15) / .45))) : grey, st.op];
  }, st.hemi);
  S.showDeep((n, side) => {
    const p = c && c.parts && c.parts.find(p => (p.deep || []).includes(n) && (p.side === 'B' || side === 'M' || p.side === side));
    if (p) return PART[p.c]; if (pl && pl.deep === n) return DEEP[n];
    if (!st.deep.has(n)) return null; return picked ? GREY : own && own.deep[n] ? own.deep[n].col : DEEP[n];
  }, st.hemi);
  S.showTracts(t => !st.tracts.has(t) ? null : picked && !(c && c.tr && c.tr.includes(t)) ? '#c0c7cf' : A.tracts[t].c, st.hemi);
  S.relief(st.op < .99 ? .3 : 1);
  const free = st.op < .99, labs = [];
  if (c) {
    for (const p of c.parts || []) {
      const spots = [];
      if (p.sel && p.sel[0] !== '*') for (const side of p.side === 'B' ? ['L', 'R'] : [p.side]) S.groups.forEach((g, i) => { if (p.sel.some(s => match(g, s))) { const q = S.groupSpot(i, side, free); if (q) spots.push(q); } });
      for (const d of p.deep || []) spots.push(...S.deepSpots(d));
      labs.push({text: p.label.split(':')[0], color: PART[p.c], spots});
    }
    for (const t of c.tr || []) labs.push({text: A.tracts[t].t, color: A.tracts[t].c, spots: S.tractSpots(t)});
  } else if (pl) {
    if (pl.deep) labs.push({text: A.deepInfo[pl.deep][0], color: DEEP[pl.deep], spots: S.deepSpots(pl.deep)});
    else { const g0 = S.groups[pl.group], spots = []; S.groups.forEach((g, i) => { if (inPlace(g, pl.side)) { const q = S.groupSpot(i, pl.side, free); if (q) spots.push(q); } }); labs.push({text: pl.field ? 'Поле ' + g0.b : A.gyri[g0.r][0], color: ownColor(g0), spots}); }
  } else if (st.map === 'ba' && !faded()) {
    const by = {}; S.groups.forEach((g, i) => { if (g.b) for (const s of ['L', 'R']) { const q = S.groupSpot(i, s, false); if (q) (by[g.b] ||= []).push(q); } });
    for (const b in by) labs.push({text: b, num: true, spots: by[b]});
  }
  S.setLabels(labs.slice(0, 40));
  const leg = [];                                                 // легенда того, что сейчас в цвете
  if (!picked) {
    if (own) for (const e of set.els) { if (e.col && !e.same) leg.push([e.t, e.col, e.at]); }
    else if (!faded() && !st.cx.size) for (const [t, col] of MAPS[st.map][1]) leg.push([t, col, '']);
    else for (const e of chosen()) { const kind = e[0] === 'd' && A.deepInfo[e[1]][1], i = info(e); if (kind !== 'Мозолистое тело' && kind !== 'Желудочки') leg.push([i.t, i.col, i.at]); else if (!leg.some(x => x[0] === kind)) leg.push([kind, i.col, i.at]); }
  }
  $('legend').innerHTML = leg.map(([t, col, d]) => d ? `<button ${d}><i class="dot" style="background:${col}"></i>${esc(t)}</button>` : `<span><i class="dot" style="background:${col}"></i>${esc(t)}</span>`).join('');
  S.setInset(leg.length && leg[0][2] ? $('legend').offsetWidth + 8 : 0);
  $('where').textContent = st.tracts.size ? 'Пути показаны схематично' : st.map === 'ba' || c || own ? 'Границы зон приблизительные' : '';
  $('op').value = Math.round((1 - Math.pow(st.op, 1 / 1.7)) * 100);
  press('hemi', st.hemi); press('cut', st.cut); $('cutPos').hidden = $('cutFlip').hidden = !st.cut; $('cutPos').value = st.cutPos * 100;
}
const press = (id, v) => { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v); };
function view(id) {
  const v = VIEWS.find(x => x[0] === id); let d = v[2];
  if (id === 'medial') { if (st.hemi === 'B') st.hemi = 'L'; if (st.hemi === 'R') d = [-d[0], d[1], d[2]]; render(); }
  else if (st.hemi !== 'B' && (id === 'left' || id === 'right')) { st.hemi = id === 'left' ? 'L' : 'R'; render(); }
  S.look({clone: () => vec(d)});
}
const vec = d => { const v = S.camera.position.clone(); return v.set(...d); };

// Ракурс, с которого зона видна лучше всего
function aim(c) {
  if (!S) return; const sides = new Set((c.parts || []).map(p => p.side)), right = sides.has('R') && !sides.has('L') && !sides.has('B');
  if (c.id === 'f-hemi') return S.look(vec([0, 1, .35]));
  if (['callosum', 'f-inter', 'tr-cc'].includes(c.id)) return S.look(vec([-.75, .75, -.55]));
  const k = right ? 1 : -1, pts = [];
  for (const p of (c.parts || []).slice(0, 2)) S.groups.forEach((g, i) => { if ((p.sel || []).some(s => match(g, s))) { const q = S.groupSpot(i, right ? 'R' : 'L'); if (q) pts.push(q.p); } });
  if (!pts.length || c.parts.some(p => p.deep)) return S.look(vec([k, .22, -.45]));
  const sel = c.parts.flatMap(p => p.sel || []), low = sel.filter(s => /fusiform|lingual|orbitofrontal/.test(s));
  if (low.length * 2 >= sel.length || c.id === 'mediobasal-frontal') return S.look(vec([k * .55, -1, c.id === 'mediobasal-frontal' ? -.45 : .3]));
  const m = pts.reduce((a, p) => a.add(p), vec([0, 0, 0])).multiplyScalar(1 / pts.length);
  S.look(vec([k * 1.0, Math.max(-.75, Math.min(.75, (m.y + 2) / 45)), Math.max(-.7, Math.min(.7, (m.z - 14) / 85))]));
}

// ───── Переходы ─────
const homeOf = id => { const here = mode[st.mode]; if (A.sets[st.mode].some(s => s.ids && s.ids.includes(id)) || here.groups.some(g => g[1].includes(id)) || st.mode === 'symptoms') return st.mode; return (A.modes.find(m => m.groups.some(g => g[1].includes(id))) || here).id; };
function baseLayers(m) { st.map = m.map; st.op = m.op; st.deep = new Set(m.deep || []); st.tracts = new Set(); st.hemi = 'B'; st.cut = ''; st.flip = false; st.auto = false; st.cx = new Set(); st.set = null; if (m.tracts) st.tracts = new Set(ALLTR); }
function openMode(id, quiet) {
  const m = mode[id]; st.mode = id; st.card = st.place = null; baseLayers(m); drawModes(); drawPane();
  if (!quiet && ['factors', 'gnosis', 'symptoms', 'memory', 'tracts'].includes(id) && S) return openSet(0, true);
  render(); overview(); if (S && !quiet) S.look(vec(VIEWS[0][2])); setHash(id);
}
function openCard(id, fresh) {
  const c = card[id]; if (!c) return article[id] ? openArticle(id) : null;
  if (!fresh) trail.push(here());
  const was = st.mode, keep = st.set; st.mode = homeOf(id); baseLayers(mode[st.mode]); st.card = id;
  { const l = A.sets[st.mode], has = i => l[i] && l[i].ids && l[i].ids.includes(id); st.set = st.mode === was && keep !== null && has(keep) ? keep : l.findIndex((s, i) => has(i)); if (st.set < 0) st.set = null; }
  st.place = null;
  const inner = (c.parts || []).some(p => p.deep) || c.tr;
  const paths = c.tr && st.tracts;
  st.map = 'plain'; st.op = inner ? .15 : 1; st.tracts = new Set(c.tr ? [...paths, ...c.tr] : []); if (c.tr) st.deep = new Set();
  if ((c.parts || []).some(p => p.sel && p.sel.every(s => /cingulate|entorhinal|parahippocampal|orbitofrontal/.test(s)))) st.op = Math.min(st.op, .22);
  if (!['block2', 'levels'].includes(id) && (c.parts || []).some(p => (p.sel || []).includes('b=41'))) st.op = .3;   // поле 41 скрыто в борозде
  if (!inner) st.deep = new Set();
  drawModes(); drawPane(); render(); aim(c); showCard(c); setHash(id);
}
function openPlace(p, fresh) {                                   // клик по участку модели
  if (p.inside) return;
  if (!fresh) trail.push(here());
  if (p.tract) { const L = layers(); openCard('tr-' + p.tract, true); Object.assign(st, L, {card: 'tr-' + p.tract}); st.op = Math.min(st.op, .15); drawPane(); return render(); }
  st.card = null; st.place = p.group !== undefined && p.field === undefined ? {...p, field: st.map === 'ba' && !!S.groups[p.group].b} : p; drawPane(); render(); showPlace(st.place);
}
function pickModel(p) {                                           // в подборке зон клик открывает карточку зоны, а не отдельной извилины
  const s = !st.card && !st.place && theSet(), e = s && s.els && !p.inside && (p.group !== undefined ? owners(s)[p.side][p.group] : p.deep ? owners(s).deep[p.deep] : null);
  e ? openCard(e.id) : openPlace(p);
}
function openArticle(id) { trail.push(here()); st.view = id; showArticle(article[id]); setHash(id); }
const layers = () => ({map: st.map, op: st.op, hemi: st.hemi, deep: new Set(st.deep), tracts: new Set(st.tracts), cut: st.cut, cutPos: st.cutPos, flip: st.flip, auto: st.auto, cx: new Set(st.cx), set: st.set});
const here = () => ({card: st.card, place: st.place, view: st.view, mode: st.mode, L: layers()});
function back() {
  const h = trail.pop(); if (!h) return openMode(st.mode, true); const rest = trail.slice();
  st.view = h.view; if (h.view === 'theory') theory(); else if (h.view && h.view !== 'layers') showArticle(article[h.view]); else if (h.card) openCard(h.card, true); else if (h.place) openPlace(h.place, true); else openMode(h.mode, true);
  trail.splice(0, trail.length, ...rest); Object.assign(st, h.L); if (h.view === 'layers') { st.card = st.place = null; showLayers(); } drawPane(); render();
}
let own = ''; function setHash(id) { own = id; try { if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id); } catch { /* рамка просмотра может запретить */ } }
function route() { const id = location.hash.slice(1); if (!id || id === own) return; if (mode[id]) openMode(id); else if (card[id]) { openCard(id); side(true); } else if (article[id]) { openArticle(id); side(true); } }

// Планшет горизонтально: слева одна панель, описание открывается в ней третьей вкладкой. Условие то же, что в стилях
const ONEPANE = matchMedia('(min-width:700px) and (max-width:1180px) and (min-height:500px) and (orientation:landscape)'), TOUCH = matchMedia('(hover:none)').matches;
function side(info) {
  document.body.dataset.side = info ? 'info' : 'nav'; const on = info && ONEPANE.matches, l = !$('layerPane').hidden;
  $('tabMode').setAttribute('aria-pressed', !on && !l); $('tabLayers').setAttribute('aria-pressed', !on && l); $('tabInfo').setAttribute('aria-pressed', on);
}
ONEPANE.addEventListener('change', () => side(document.body.dataset.side === 'info'));

// ───── Левая панель ─────
function drawModes() { $('modes').innerHTML = A.modes.map(m => `<button data-mode="${m.id}" aria-pressed="${m.id === st.mode}">${m.t}</button>`).join(''); const on = $('modes').querySelector('[aria-pressed=true]'); if (on) $('modes').scrollLeft = on.offsetLeft - 60; }
const item = (id, t, s) => `<button class="item" data-card="${id}" aria-current="${st.card === id}">${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}</button>`;
function drawPane() {
  const m = mode[st.mode], sets = A.sets[m.id];
  const h = `<p>${m.id === 'patho' ? m.d : 'Нажмите на подборку, и на модели останутся только её структуры. Остальной мозг станет серым и прозрачным.'}</p>` + sets.map((s, i) => {
    const on = st.set === i, n = s.names.length, low = t => /^[А-ЯЁ][а-яё]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t, names = s.names.slice(0, 3).map((t, k) => k ? low(t) : t);
    return `<button class="set" data-set="${i}" aria-pressed="${on}"><b>${esc(s.t)}</b><small>${esc(names.join(', '))}${n > 3 ? ` и ещё ${n - 3}` : ''}</small></button>`;
  }).join('');
  const keep = $('left').scrollTop, same = $('modePane').dataset.m === m.id; $('modePane').innerHTML = h; $('modePane').dataset.m = m.id; $('left').scrollTop = same ? keep : 0; if (!same) $('modePane').scrollTop = 0;
  drawLayers();
}
// Состав подборки или набора слоёв: цвет, название, переход к описанию
const row = (at, t, s, col, on) => `<button class="item pick" ${at} aria-current="${!!on}">${col ? `<i class="dot" style="background:${col}"></i>` : ''}<span>${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}</span></button>`;
const onPlace = ([k, id]) => k === 't' ? st.card === 'tr-' + id : !!st.place && (k === 'd' ? st.place.deep === id : !!S && !st.place.field && S.groups[st.place.group]?.r === id);
const layerRows = list => list.map(e => { const i = info(e); return row(i.at, i.t, i.s, i.col, onPlace(e)); }).join('');
function setItems(s) {
  if (s.layers) return layerRows(s.layers);
  owners(s); const colOf = id => (s.els.find(e => e.id === id) || {}).col;
  if (s.list) return s.list.map(([t, why, ids]) => `<div>${row(`data-card="${ids[0]}"`, t, why, colOf(ids[0]))}${ids.length > 1 ? `<div class="links">${ids.slice(1).map(x => `<button data-card="${x}">${esc(card[x].t)}</button>`).join('')}</div>` : ''}</div>`).join('');
  return s.els.map(e => row(e.at, e.t, e.same ? 'Её зона уже занята цветами: ' + e.same.map(x => x.t).join(', ') : e.s, e.col)).join('');
}
const unfolded = new Set();
function drawLayers() {
  const group = g => { const l = GROUPS[g], n = l.filter(isOn).length, open = unfolded.has(g);
    return `<div class="row"><label class="check"><input type="checkbox" data-g="${g}" ${n === l.length ? 'checked' : ''}>${g}</label><button class="fold" data-fold="${g}" aria-expanded="${open}" aria-label="${open ? 'Свернуть' : 'Раскрыть'}: ${g}">${n ? n + ' из ' : ''}${l.length}<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></div>`
      + (open ? `<div class="in">${l.map(e => { const i = info(e); return `<label class="check"><input type="checkbox" data-k="${e[0]}" data-id="${e[1]}" ${isOn(e) ? 'checked' : ''}><i class="dot" style="background:${i.col}"></i>${i.t}</label>`; }).join('')}</div>` : ''); };
  const names = Object.keys(GROUPS), lobes = names.slice(0, LOBES.length), top = $('left').scrollTop;
  $('layerPane').innerHTML = '<p>Отметьте структуры, которые хотите видеть. В цвете останутся только они.</p><h3>Кора</h3>' + lobes.map(group).join('') + '<h3>Под корой</h3>' + names.slice(LOBES.length).map(group).join('')
    + '<h3>Раскрасить всю кору</h3>' + Object.entries(MAPS).map(([k, m]) => `<label class="check"><input type="radio" name="map" value="${k}" ${st.map === k ? 'checked' : ''}>${m[0]}</label>`).join('');
  for (const i of $('layerPane').querySelectorAll('[data-g]')) i.indeterminate = !i.checked && GROUPS[i.dataset.g].some(isOn);
  if (!$('layerPane').hidden) $('left').scrollTop = top;
}
function showLayers() {                                           // правая панель: что сейчас включено
  used = new Set(); st.view = 'layers'; const s = theSet(), list = chosen();
  if (s) return put(`<p class="kind">Подборка</p><h2>${esc(s.t)}</h2><p class="sub">Нажмите на строку, на легенду или на саму модель, чтобы прочитать теорию.</p>${setItems(s)}${s.over ? '<p class="sub">Зоны частично перекрываются. Общий участок окрашен в цвет более узкой зоны. Откройте строку, чтобы увидеть зону целиком.</p>' : ''}${s.els && !s.els.some(e => e.col) ? '<p class="sub">Эти нарушения не привязаны к участку мозга, поэтому на модели ничего не выделено.</p>' : ''}`);
  if (!list.length) return overview();
  put(`<h2>Выбранные слои</h2><p class="sub">Нажмите на строку, на легенду или на саму модель, чтобы прочитать теорию.</p>${layerRows(list)}`);
}

// ───── Правая панель ─────
const TERMS = A.glossary.map(([t, r, d]) => ({t, d, re: new RegExp('(?<![а-яё-])(?:' + r + ')(?![а-яё])', 'i')}));
let used = new Set();
function rich(s) {                                               // текст с подсказками по терминам, каждый термин один раз на карточку
  const out = []; let hits = [];
  TERMS.forEach((g, i) => { if (used.has(i)) return; const m = g.re.exec(s); if (m) hits.push([m.index, m[0].length, i]); });
  hits.sort((a, b) => a[0] - b[0] || b[1] - a[1]); let pos = 0;
  for (const [a, n, i] of hits) if (a >= pos) { out.push(esc(s.slice(pos, a)), `<button class="term" data-term="${i}">${esc(s.slice(a, a + n))}</button>`); used.add(i); pos = a + n; }
  return out.join('') + esc(s.slice(pos));
}
const list = a => a.length > 1 ? `<ul>${a.map(x => `<li>${rich(x)}</li>`).join('')}</ul>` : `<p>${rich(a[0])}</p>`;
const sec = (t, a) => a && a.length ? `<h3>${t}</h3>${list(a)}` : '';
const srcs = c => (c.src || []).length ? `<div class="src"><h3>Источник</h3>${c.src.map(s => { const [k, pp] = s.split(':'); return `<p>${A.sources[k]}, с. ${pp}</p>`; }).join('')}</div>` : '';
const refs = r => (r || []).map(k => `<a href="${A.refs[k][1]}" target="_blank" rel="noopener">${A.refs[k][0]}</a>`).join(', ');
const go = (t, ids) => ids && ids.length ? `<h3>${t}</h3><div class="go">${ids.map(i => `<button data-card="${i}">${esc((card[i] || article[i]).t)}</button>`).join('')}</div>` : '';
function put(html) { hideTip(); $('right').innerHTML = (trail.length ? '<button id="back">Назад</button>' : '') + html; $('right').scrollTop = 0; }
function showCard(c) {
  used = new Set(); st.view = null;
  put(`<p class="kind">${c.k}</p><h2>${c.t}</h2><p class="sub">${esc(c.sub || '')}</p>`
    + (c.parts || []).map(p => `<div class="part"><i class="dot" style="background:${PART[p.c]}"></i><span>${esc(p.label)}${p.side !== 'B' && !/слева|справа|Левое|Правое/.test(p.label) ? ', ' + SIDE[p.side] : ''}</span></div>`).join('')
    + sec('Где находится', [c.where]) + (c.block ? sec('Место в системе', [c.block]) : '') + (c.factor && c.factor !== c.id ? go('Фактор', [c.factor]) : '')
    + sec('Первичный дефект', c.prim ? [c.prim] : 0) + sec('За что отвечает', c.norm) + sec(c.k === 'Патопсихология' ? 'Как проявляется' : 'Что бывает при нарушении', c.dam)
    + (c.lr ? `<h3>Левое и правое полушарие</h3><div class="lr"><div><b>Слева</b>${rich(c.lr.L)}</div><div><b>Справа</b>${rich(c.lr.R)}</div></div>` : '')
    + sec('Как проверить', c.tests)
    + (c.now ? `<div class="now"><h3>Современные данные</h3>${rich(c.now)} ${refs(c.nowr)}</div>` : c.nowr ? `<div class="src"><h3>Современный источник</h3><p>${refs(c.nowr)}</p></div>` : '')
    + go('Связанные темы', c.see) + srcs(c));
}
function showPlace(p) {
  used = new Set(); st.view = null;
  if (p.deep) { const d = A.deepInfo[p.deep]; return put(`<p class="kind">${d[1]}</p><h2>${d[0]}</h2><p class="sub">${SIDE[p.side || 'B']}</p>${sec('Где находится', [d[2]])}${go('Теория', d[3] ? [d[3], ...A.cards.filter(c => c.id !== d[3] && (c.parts || []).some(q => (q.deep || []).includes(p.deep))).map(c => c.id)] : [])}`); }
  const g = S.groups[p.group], y = A.gyri[g.r], by = {}, set = S.groups.filter(x => inPlace(x, p.side, p)), uniq = a => [...new Set(a)];
  for (const c of A.cards) if ((c.parts || []).some(q => (q.side === 'B' || q.side === p.side) && (q.sel || []).some(s => s !== '*' && set.some(x => match(x, s))))) (by[c.k] ||= []).push(c.id);
  const names = {'Блок мозга': 'Блок мозга', 'Фактор': 'Факторы', 'Зона': 'Входит в зоны целиком или частично', 'Афазия': 'Афазии при поражении', 'Агнозия': 'Агнозии при поражении', 'Апраксия': 'Апраксии при поражении', 'Глубинные отделы': 'Уровни неспецифической системы', 'Патопсихология': 'Патопсихология'};
  const side = SIDE[p.side][0].toUpperCase() + SIDE[p.side].slice(1), fields = uniq(set.map(x => x.b).filter(Boolean));
  put((p.field ? `<p class="kind">Поле Бродмана</p><h2>Поле ${g.b}</h2><p class="sub">${side}. Граница приблизительная</p>${sec('На каких извилинах', uniq(set.map(x => A.gyri[x.r][0])))}`
    : `<p class="kind">${A.lobes[y[2]][0]}</p><h2>${y[0]}</h2><p class="sub">${y[1]}. ${side}</p>${sec('Где находится', [y[3]])}${fields.length ? sec('Поля Бродмана', [fields.join(', ') + ' (границы приблизительные)']) : ''}`)
    + Object.entries(names).map(([k, t]) => go(t, by[k])).join('') + (Object.keys(by).length ? '' : '<h3>Теория</h3><p>В использованных учебниках для этого участка отдельного синдрома не найдено.</p>'));
}
function overview() {
  used = new Set(); st.view = null; trail.length = 0; const m = mode[st.mode];
  const tips = {anatomy: [TOUCH ? 'Вращайте модель пальцем, приближайте двумя.' : 'Наведите курсор на модель: появится название.', 'Нажмите на участок: откроется описание и список синдромов.', 'Прозрачность коры и срез открывают глубинные структуры.', 'Подборки слева включают готовые наборы структур. На вкладке «Слои» вы собираете набор сами.', 'Нажмите мимо модели, чтобы снять выделение. «Сбросить всё» вернёт исходный вид.'], speech: ['Нажмите на цветную зону или выберите подборку слева.'], blocks: ['Выберите подборку слева, чтобы увидеть состав блока.'], patho: ['Выберите подборку слева.']}[m.id] || [];
  put(`<h2>${m.t}</h2><p class="sub">${TOUCH ? m.d.replace('Наведите курсор на модель, чтобы увидеть название. Нажмите, чтобы открыть описание.', 'Нажмите на модель, чтобы открыть описание.') : m.d}</p>${tips.length ? list(tips) : faded() && chosen().length ? layerRows(chosen()) : ''}${go('С чего начать', {anatomy: ['tpo', 'f-kinetic', 'broca', 't-model'], blocks: ['t-blocks', 't-laws'], speech: ['t-aphasia', 'broca', 'wernicke'], symptoms: ['t-syndrome', 't-primary', 't-double'], patho: ['t-zeig']}[m.id])}`);
}
function theory() {
  used = new Set(); st.view = 'theory';
  put(`<h2>Теория и термины</h2><p class="sub">Основные понятия, на которых построен атлас.</p>${A.theory.map(t => `<button class="item" data-card="${t.id}">${t.t}</button>`).join('')}<h3>Словарь</h3><dl>${A.glossary.slice().sort((a, b) => a[0].localeCompare(b[0], 'ru')).map(g => `<dt>${g[0]}</dt><dd>${esc(g[2])}</dd>`).join('')}</dl>`);
}
function showArticle(t) { used = new Set(); st.view = t.id; put(`<p class="kind">Теория</p><h2>${t.t}</h2><div class="art">${t.p.map(x => `<p>${rich(x)}</p>`).join('')}</div>${t.id === 't-model' ? '<div class="src"><h3>Модель</h3><p>Brain for Blender, Anderson Winkler (brainder.org), <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC BY-SA 3.0</a>. Поверхность упрощена, участки размечены заново. Изменённая модель распространяется на тех же условиях.</p></div>' : ''}${go('Посмотреть на модели', t.see)}${srcs(t)}`); }

// ───── Подсказка ─────
function tip(html, x, y) { const t = $('tip'); t.innerHTML = html; t.hidden = false; const w = t.offsetWidth, h = t.offsetHeight; t.style.left = Math.max(6, Math.min(innerWidth - w - 6, x + 14)) + 'px'; t.style.top = (y + 18 + h > innerHeight ? y - h - 12 : y + 18) + 'px'; }
function hideTip() { $('tip').hidden = true; }
function nameOf(p) {
  if (p.inside) return 'Внутри полушария<small>кора и белое вещество на срезе не разделены</small>';
  if (p.tract) return `${A.tracts[p.tract].t}<small>схема пути</small>`;
  if (p.deep) return `${A.deepInfo[p.deep][0]}<small>${SIDE[p.side]}</small>`;
  const g = S.groups[p.group], q = partOf(g, p.side), z = !q && MAPS[st.map][1].find(e => e[1] === MAPS[st.map][2](g, p.side));
  const s = !st.card && !st.place && theSet(), o = s && s.els && owners(s)[p.side][p.group]; if (o) return `${esc(o.t)}<small>${A.gyri[g.r][0]}, ${SIDE[p.side]}</small>`;
  return `${A.gyri[g.r][0]}<small>${g.b ? `поле ${g.b}, ` : ''}${SIDE[p.side]}</small>${q ? `<small>${esc(q.label)}</small>` : z ? `<small>${esc(z[0])}</small>` : ''}`;
}

// ───── Поиск ─────
const norm = s => s.toLowerCase().replace(/ё/g, 'е');
const INDEX = [
  ...A.cards.map(c => ({t: c.t, s: c.k + '. ' + (c.sub || ''), x: [c.where, c.factor && card[c.factor].t, ...(c.dam || []), ...(c.tests || [])].join(' '), go: () => openCard(c.id)})),
  ...A.symptoms.flatMap(g => g[1].map(([t, w, ids]) => ({t, s: 'Симптом. ' + w, x: '', go: () => openCard(ids[0])}))),
  ...Object.entries(A.gyri).filter(g => g[0] !== 'unknown').map(([r, g]) => ({t: g[0], s: g[1], x: '', go: () => gyrus(r)})),
  ...Object.entries(A.deepInfo).map(([n, d]) => ({t: d[0], s: d[1], x: d[2], go: () => deepPlace(n)})),
  ...BA.map(b => ({t: 'Поле ' + b, s: 'Поле Бродмана', x: '', go: () => field(b)})),
  ...A.theory.map(t => ({t: t.t, s: 'Теория', x: t.p.join(' '), go: () => openArticle(t.id)})),
  ...A.glossary.map((g, i) => ({t: g[0], s: 'Термин. ' + g[2], x: '', go: () => { trail.push(here()); theory(); const d = [...$('right').querySelectorAll('dt')].find(e => e.textContent === g[0]); d && d.scrollIntoView({block: 'center'}); }}))
].map(e => ({...e, nt: norm(e.t), nx: norm(e.t + ' ' + e.s + ' ' + e.x)}));
let found = [], cur = -1;
function search() {
  const q = norm($('q').value.trim()); if (q.length < 2) { $('hits').hidden = true; found = []; return; }
  const words = q.split(/\s+/).map(w => w.length > 5 ? w.slice(0, -1) : w);
  found = INDEX.filter(e => words.every(w => e.nx.includes(w))).map(e => [e.nt === q ? 0 : e.nt.startsWith(q) ? 1 : words.every(w => e.nt.includes(w)) ? 2 : 3, e]).sort((a, b) => a[0] - b[0]).slice(0, 12).map(x => x[1]); cur = -1;
  $('hits').innerHTML = found.length ? found.map((e, i) => `<button data-hit="${i}">${esc(e.t)}<small>${esc(e.s)}</small></button>`).join('') : '<p>Ничего не найдено. Попробуйте другое слово или номер поля.</p>'; $('hits').hidden = false;
}
function choose(i) { const e = found[i]; if (!e || !S) return; $('hits').hidden = true; $('q').value = ''; e.go(); }
function anatomy() { trail.push(here()); st.mode = 'anatomy'; st.card = null; baseLayers(mode.anatomy); drawModes(); }
function gyrus(r) { anatomy(); const i = S.groups.findIndex(g => g.r === r); placeAt({group: i, side: 'L', field: false}, r); }
function placeAt(p, r) {
  const y = A.gyri[r][0]; if (/Гешля|Островковая/.test(y)) st.op = .25;
  const med = MEDIAL.includes(r);
  if (med) st.hemi = 'L'; st.place = p; drawPane(); render(); if (med) S.look(vec([1, ['entorhinal', 'parahippocampal', 'lingual', 'medialorbitofrontal'].includes(r) ? -.35 : .12, .05])); else aim({id: '', parts: [{side: 'L', sel: ['r=' + r]}]}); showPlace(p);
}
function deepPlace(n) { anatomy(); st.op = .15; st.deep.add(n); st.place = {deep: n, side: S.deepSpots(n).length > 1 ? 'B' : 'M'}; drawPane(); render(); S.look(vec([-1, .22, -.45])); showPlace(st.place); }
function field(b) { anatomy(); st.map = 'ba'; const i = S.groups.findIndex(g => g.b === b); placeAt({group: i, side: 'L', field: true}, S.groups[i].r); }

// ───── События ─────
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!e.target.closest('#find')) $('hits').hidden = true; if (!b) return; const d = b.dataset;
  if (b.id === 'back') back();
  else if (d.term) { const g = TERMS[d.term], r = b.getBoundingClientRect(); tip(`<b>${g.t}</b><br>${esc(g.d)}`, r.left - 14, r.bottom - 10); }
  else if (!S) return;
  else if (d.mode) { trail.length = 0; $('tabMode').click(); openMode(d.mode); }
  else if (d.card) openCard(d.card);
  else if (d.gyrus) gyrus(d.gyrus);
  else if (d.deep) deepPlace(d.deep);
  else if (d.deepPick) openPlace({deep: d.deepPick, side: S.deepSpots(d.deepPick).length > 1 ? 'B' : 'M'});
  else if (d.tract) openPlace({tract: d.tract});
  else if (d.set) openSet(+d.set);
  else if (d.gy) openPlace({group: S.groups.findIndex(g => g.r === d.gy), side: st.hemi === 'R' ? 'R' : 'L', field: false});
  else if (d.fold) { unfolded.has(d.fold) ? unfolded.delete(d.fold) : unfolded.add(d.fold); drawLayers(); }
  else if (d.hit) choose(+d.hit);
  if (d.set || d.card || d.gy || d.gyrus || d.deep || d.deepPick || d.tract || d.hit) side(true);
});
$('right').addEventListener('pointerover', e => { const b = e.target.closest('.term'); if (b && e.pointerType === 'mouse') { const g = TERMS[b.dataset.term]; tip(`<b>${g.t}</b><br>${esc(g.d)}`, e.clientX, e.clientY); } });
$('right').addEventListener('pointerout', e => { if (e.target.closest('.term')) hideTip(); });
$('right').addEventListener('focusin', e => { const b = e.target.closest('.term'); if (b && b.matches(':focus-visible')) { const g = TERMS[b.dataset.term], r = b.getBoundingClientRect(); tip(`<b>${g.t}</b><br>${esc(g.d)}`, r.left, r.bottom - 10); } });
document.addEventListener('pointerdown', e => { if (!e.target.closest('.term')) hideTip(); });
$('right').addEventListener('focusout', hideTip); $('right').addEventListener('scroll', hideTip);
// Полный сброс: режим «Анатомия», исходные слои, ракурс, поиск и вкладка
function reset() { trail.length = 0; st.view = null; $('q').value = ''; $('hits').hidden = true; $('tabMode').click(); st.cutPos = .5; openMode('anatomy'); $('left').scrollTop = 0; $('modes').scrollLeft = 0; }
$('reset').onclick = () => { if (S) reset(); };
$('toTheory').onclick = () => { if (st.view === 'theory') return side(true); trail.push(here()); theory(); side(true); };
$('tabMode').onclick = $('tabLayers').onclick = e => { const l = e.currentTarget.id === 'tabLayers'; $('modePane').hidden = l; $('layerPane').hidden = !l; $('left').scrollTop = 0; side(false); };
$('tabInfo').onclick = () => side(true);
$('layerPane').addEventListener('change', e => {
  const t = e.target, d = t.dataset, was = st.card || st.place; st.card = st.place = null; st.set = null;
  if (t.name === 'map') { const v = st.view; st.map = t.value; st.op = 1; st.cx.clear(); st.tracts.clear(); if (!st.cut) st.deep.clear(); st.auto = false; if (was || v) overview(); }
  else {
    if (st.auto) st.deep.clear(); st.auto = false; if (st.map !== 'plain') st.map = 'plain';
    for (const [k, id] of d.g ? GROUPS[d.g] : [[d.k, d.id]]) layerSet(k)[t.checked ? 'add' : 'delete'](id);
    if (!chosen().length) { st.op = 1; st.map = 'lobes'; } else if (!st.cut) st.op = Math.min(st.op, .12);
    showLayers();
  }
  drawPane(); render();
});
$('q').addEventListener('input', search);
$('q').addEventListener('keydown', e => { if (e.key === 'Escape') $('hits').hidden = true; if (e.key === 'Enter' && found.length) { choose(Math.max(0, cur)); side(true); } if (/Arrow(Up|Down)/.test(e.key) && found.length) { e.preventDefault(); cur = (cur + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length; [...$('hits').children].forEach((b, i) => { b.classList.toggle('on', i === cur); if (i === cur) b.scrollIntoView({block: 'nearest'}); }); } });
const seg = (id, items, fn) => { $(id).innerHTML = items.map(([v, t]) => `<button data-v="${v}">${t}</button>`).join(''); $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b && S) fn(b.dataset.v); }); };
seg('views', VIEWS, view);
seg('hemi', [['L', 'Левое'], ['B', 'Оба'], ['R', 'Правое']], v => { st.hemi = v; render(); });
seg('cut', [['', 'Нет'], ['x', 'Сагиттальный'], ['y', 'Фронтальный'], ['z', 'Горизонтальный']], v => {
  st.cut = v; st.cutPos = v === 'x' ? .485 : v === 'y' ? .52 : .55; st.flip = v === 'x' || v === '' ? v === 'x' : false;
  if (v && !st.deep.size) Object.keys(A.deepInfo).forEach(n => st.deep.add(n)); if (v) st.op = 1; drawLayers(); render();
  if (v) S.look(vec({x: [-1, .15, -.1], y: [-.35, .2, -1], z: [-.25, 1, .3]}[v]));
});
$('op').oninput = e => {                                         // прозрачная кора сразу открывает глубинные структуры
  st.op = Math.pow(1 - e.target.value / 100, 1.7);
  if (st.op < .99 && !chosen().length && !theSet()) { ALLDEEP.forEach(n => st.deep.add(n)); st.auto = true; drawLayers(); }
  else if (st.op >= .99 && st.auto) { st.deep.clear(); st.auto = false; drawLayers(); }
  render();
};
$('cutPos').oninput = e => { st.cutPos = e.target.value / 100; render(); };
$('cutFlip').onclick = () => { st.flip = !st.flip; render(); const d = {x: [st.flip ? -1 : 1, .15, -.1], y: [-.35, .2, st.flip ? 1 : -1], z: [-.25, st.flip ? -1 : 1, .3]}[st.cut]; S.look(vec(d)); };
{
  const c = $('c'); let down = null, last = null, queued = false; const fingers = new Set();
  c.addEventListener('pointerdown', e => { fingers.add(e.pointerId); down = fingers.size > 1 ? null : [e.clientX, e.clientY]; hideTip(); });
  c.addEventListener('pointercancel', e => { fingers.delete(e.pointerId); down = null; });
  c.addEventListener('pointerup', e => { fingers.delete(e.pointerId); if (S && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < (e.pointerType === 'mouse' ? 5 : 12)) { const p = S.pick(e); if (p) { pickModel(p); if (!p.inside) side(true); } else if (st.card || st.place) { if (st.set !== null) openSet(st.set, true); else if (st.cx.size) { st.card = st.place = null; drawPane(); render(); showLayers(); } else openMode(st.mode, true); } } down = null; });
  c.addEventListener('pointermove', e => { if (!S || down || e.pointerType !== 'mouse') return; last = e; if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (!last) return; const p = S.pick(last); S.hover(p); p ? tip(nameOf(p), last.clientX, last.clientY) : hideTip(); c.style.cursor = p ? 'pointer' : ''; }); });
  c.addEventListener('pointerleave', () => { last = null; if (S) S.hover(null); hideTip(); });
  c.addEventListener('keydown', e => { const k = {ArrowLeft: [.12, 0], ArrowRight: [-.12, 0], ArrowUp: [0, .12], ArrowDown: [0, -.12]}[e.key]; if (k && S) { e.preventDefault(); S.rotate(...k); } });
}
addEventListener('hashchange', route);
drawModes(); drawPane(); overview();
try {
  S = await createScene($('c'), $('labels'), $('lines'), v => { $('prog').value = v; });
  $('load').hidden = true; window.__atlas = {S, st, openCard, openMode}; own = '';
  if (location.hash.length > 1) route(); if (!st.card && !st.view && st.mode === 'anatomy') openMode('anatomy');
} catch (err) {
  console.error(err); $('prog').hidden = true; $('loadText').textContent = 'Модель не загрузилась. Обновите страницу. Если не поможет, включите в браузере аппаратное ускорение (WebGL).';
}
