import * as THREE from 'three';
import { SKILLS } from './cv.js';
import { starsLayout } from './sky.js';
import { cieloPose, skyWorld } from './tour.js';
import { ndcToScreen, clamp, sstep } from './helpers.js';

// Constelaciones de habilidades: fijas en el cielo (como la luna), visibles en la parada «cielo». Cada estrella destacada es además un botón HTML
// proyectado cada frame (como las luces de fireflies.js) que abre una tarjeta con su habilidad. Sin ruta no hace nada.
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const PVS = /* glsl */`
uniform float uProj,uTime,uTw;
attribute float aSize,aBr,aHot,aPh;
varying float vBr;
void main(){
  vec4 mv=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*mv;
  float tw=1.-uTw*.28*(.5+.5*sin(uTime*(1.1+aPh*1.6)+aPh*40.)); // parpadeo suave
  vBr=aBr*(1.+aHot*.8)*tw;
  gl_PointSize=min(aSize*(1.+aHot*.45)*uProj/-mv.z,96.);
}`;
const PFS = /* glsl */`
uniform float uOp;
varying float vBr;
void main(){
  vec2 u=gl_PointCoord*2.-1.; float r2=dot(u,u), ax=abs(u.x), ay=abs(u.y);
  float cr=exp(-ax*22.)*exp(-ay*2.4)+exp(-ay*22.)*exp(-ax*2.4); // destello en cruz
  float l=(exp(-r2*70.)+.3*exp(-r2*9.)+.55*cr)*vBr*uOp;
  if(l<.004) discard;
  gl_FragColor=vec4(.8,.9,1.,min(l,1.)); // blanco azulado, nunca ámbar (las luciérnagas del CV son doradas)
}`;
const LVS = /* glsl */`
attribute float aS; attribute vec2 aWin; // aS: 0 al inicio del tramo y 1 al final; aWin: ventana (inicio, largo) del dibujo de este tramo
varying float vS; varying vec2 vWin;
void main(){ vS=aS; vWin=aWin; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const LFS = /* glsl */`
uniform float uOp,uDraw;
varying float vS; varying vec2 vWin;
void main(){
  if(vS>clamp((uDraw-vWin.x)/vWin.y,0.,1.)) discard; // la línea crece de estrella a estrella según el scroll
  gl_FragColor=vec4(.55,.72,1.,.55*uOp);
}`;

export function createConstellations(valley) {
  const cam = valley.camera, root = document.getElementById('sky'), hint = root.querySelector('.sky-hint');
  const skills = SKILLS.flatMap(c => c.skills.map(k => ({ ...k, group: c.name }))), off = [];
  SKILLS.reduce((n, c) => (off.push(n), n + c.skills.length), 0);

  const names = SKILLS.map(c => { const e = document.createElement('span'); e.className = 'sky-name'; e.setAttribute('aria-hidden', 'true'); e.textContent = c.name; root.append(e); return e; });
  const btns = skills.map(k => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'star'; b.dataset.id = k.id; b.hidden = true;
    b.setAttribute('aria-label', `${k.label}, constelación ${k.group}`); b.setAttribute('aria-expanded', 'false');
    root.append(b);
    return b;
  });
  const card = document.createElement('div'), cT = document.createElement('strong'), cX = document.createElement('span');
  card.id = 'star-card'; card.hidden = true; card.setAttribute('aria-live', 'polite'); card.append(cT, cX); root.append(card);

  // ---- estado ----
  let open = -1, hover = -1;
  const close = focus => { const i = open; open = -1; card.hidden = true; btns.forEach(b => b.setAttribute('aria-expanded', 'false')); if (focus && i >= 0) btns[i].focus(); };
  btns.forEach((b, i) => {
    b.addEventListener('pointerenter', () => { hover = i; }); b.addEventListener('focus', () => { hover = i; });
    b.addEventListener('pointerleave', () => { if (hover === i) hover = -1; }); b.addEventListener('blur', () => { if (hover === i) hover = -1; });
    b.addEventListener('click', () => {
      if (open === i) return close(false);
      open = i; cT.textContent = skills[i].label; cX.textContent = skills[i].text; card.style.visibility = 'hidden'; card.hidden = false; // se muestra al colocarla, en el siguiente frame
      btns.forEach((x, k) => x.setAttribute('aria-expanded', String(k === i)));
    });
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && open >= 0) close(true); });
  document.addEventListener('pointerdown', e => { if (open >= 0 && !e.target.closest('.star,#star-card')) close(false); });

  // ---- dibujo (se reconstruye si cambia la proporción de la pantalla) ----
  const uni = { uOp: { value: 0 }, uDraw: { value: 0 } };
  const pts = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    uniforms: { ...uni, uProj: valley.fu.uProj, uTime: valley.fu.uTime, uTw: { value: reduced ? 0 : 1 } }, vertexShader: PVS, fragmentShader: PFS,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    uniforms: uni, vertexShader: LVS, fragmentShader: LFS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
  const g = new THREE.Group();
  g.add(lines, pts); g.visible = false; g.renderOrder = -9;
  for (const o of [pts, lines]) { o.frustumCulled = false; o.renderOrder = -9; }
  valley.scene.add(g);

  let built = '', hot = new Float32Array(0), vtx = [], relB = [], relN = [];
  const flt = (a, n) => new THREE.BufferAttribute(Float32Array.from(a), n);
  function build(aspect) {
    const pose = cieloPose(valley.route, aspect), L = starsLayout(aspect);
    const pos = [], size = [], br = [], ph = [], lp = [], ls = [], lw = [];
    vtx = []; relB = []; relN = [];
    L.forEach((c, ci) => {
      const rel = c.stars.map(s => new THREE.Vector3(...skyWorld(s.x, s.y, aspect, pose).map((v, i) => v - pose.p[i])));
      c.stars.forEach((s, j) => {
        const bright = s.skill !== null;
        if (bright) { vtx[off[ci] + s.skill] = pos.length / 3; relB[off[ci] + s.skill] = rel[j]; }
        pos.push(rel[j].x, rel[j].y, rel[j].z); size.push(bright ? 18 : 8); br.push(bright ? 1 : .5); ph.push(((ci * 7 + j) * .37) % 1);
      });
      relN[ci] = rel[c.stars.reduce((m, s, j) => s.y < c.stars[m].y ? j : m, 0)]; // bajo la estrella más baja va el nombre
      c.lines.forEach(([a, b], k) => {
        lp.push(rel[a].x, rel[a].y, rel[a].z, rel[b].x, rel[b].y, rel[b].z); ls.push(0, 1); lw.push(k / c.lines.length, 1 / c.lines.length, k / c.lines.length, 1 / c.lines.length);
      });
    });
    hot = new Float32Array(pos.length / 3);
    const pg = new THREE.BufferGeometry(), lg = new THREE.BufferGeometry();
    pg.setAttribute('position', flt(pos, 3)); pg.setAttribute('aSize', flt(size, 1)); pg.setAttribute('aBr', flt(br, 1)); pg.setAttribute('aPh', flt(ph, 1));
    pg.setAttribute('aHot', new THREE.BufferAttribute(hot, 1));
    lg.setAttribute('position', flt(lp, 3)); lg.setAttribute('aS', flt(ls, 1)); lg.setAttribute('aWin', flt(lw, 2));
    pts.geometry.dispose(); lines.geometry.dispose(); pts.geometry = pg; lines.geometry = lg;
  }

  const v = new THREE.Vector3(), s = {}, gone = new Array(skills.length).fill(true), lx = new Array(skills.length).fill(-1e9), ly = new Array(skills.length).fill(-1e9);
  const project = (rel, w, h) => { v.copy(rel).add(cam.position).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix); return ndcToScreen(v.x, v.y, v.z, w, h, s); };
  let inert = true;
  valley.addFrameHook((t, treeP) => {
    const wc = valley.route ? valley.stopW.cielo : 0, op = treeP * wc, live = treeP > .95 && wc > .5;
    if (valley.route) {
      const key = String(innerWidth / innerHeight);
      if (key !== built) { built = key; build(innerWidth / innerHeight); }
    } else built = '';
    g.visible = op > .01 && built !== '';
    if (live === inert) root.inert = inert = !live;
    if (!live && open >= 0) close(false);
    if (!g.visible) { btns.forEach((b, i) => { if (!gone[i]) b.hidden = gone[i] = true; }); names.forEach(n => { n.style.opacity = 0; }); hint.style.opacity = 0; return; }
    uni.uOp.value = op; uni.uDraw.value = sstep(.15, .85, wc);
    g.position.copy(cam.position); // las constelaciones están «infinitamente» lejos, como el cielo de fondo: no hay paralaje
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    const w = innerWidth, h = innerHeight, target = open >= 0 ? open : hover;
    for (let i = 0; i < skills.length; i++) {
      hot[vtx[i]] += ((i === target ? 1 : 0) - hot[vtx[i]]) * .12;
      project(relB[i], w, h);
      const hide = !live || !s.visible;
      if (hide !== gone[i]) btns[i].hidden = gone[i] = hide;
      if (hide) continue;
      const x = Math.round(s.x), y = Math.round(s.y);
      if (x !== lx[i] || y !== ly[i]) { lx[i] = x; ly[i] = y; btns[i].style.transform = `translate(${x}px,${y}px)`; }
      if (i === open) {
        const cw = card.offsetWidth, ch = card.offsetHeight;
        card.style.transform = `translate(${clamp(x - cw / 2, 8, w - cw - 8)}px,${y - ch - 30 < 70 ? y + 30 : y - ch - 30}px)`; card.style.visibility = 'visible';
      }
    }
    hint.style.opacity = op; pts.geometry.attributes.aHot.needsUpdate = true;
    names.forEach((n, ci) => { project(relN[ci], w, h); n.style.transform = `translate(calc(${Math.round(s.x)}px - 50%),${Math.round(s.y) + 26}px)`; n.style.opacity = op * .7; });
  });
}
