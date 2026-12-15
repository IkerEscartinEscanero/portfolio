import * as THREE from 'three';
import { sstep, rng } from './helpers.js';

// Siluetas de montañas lejanas, casi negras, alrededor de toda la escena. Dos anillos (el de atrás, un poco más claro: perspectiva
// atmosférica). La cresta solo usa senos de frecuencia entera del ángulo, así que no hay costura donde el ángulo salta de +π a −π.
// La cresta se calcula aquí, en JS, y la comparten la cinta, la nieve, los pinos y la cabaña: así se apoyan exactamente sobre ella.
const N = 256, BOTTOM = -60, TAU = Math.PI * 2;
const A0 = -Math.PI / 2; // la cámara de llegada mira a −z: la derecha es +x, a ≈ A0 + d
// Cabañas: d = ángulo desde A0, l = capa (0 lejos, 1 cerca), s = tamaño, i = intensidad de su luz. Sitios de cresta baja y plana, sin nieve.
const CABINS = [
  { d: .2, l: 1, s: 1, i: 1 }, { d: -.2, l: 1, s: .9, i: .8 }, { d: .4, l: 1, s: 1.1, i: .7 }, { d: -.55, l: 1, s: .9, i: .9 },
  { d: .3, l: 0, s: .8, i: .8 }, { d: -.75, l: 0, s: .9, i: .7 }
];
const crestY = (a, seed, h) => {
  const m = .5 + .5 * (.5 * Math.sin(3 * a + seed) + .3 * Math.sin(5 * a + seed * 2.1 + 1) + .2 * Math.sin(9 * a + seed * 3.3 + 2))
    + .06 * Math.sin(23 * a + seed * 4.7) + .04 * Math.sin(41 * a + seed * 5.9);
  return Math.pow(Math.min(1, Math.max(0, m)), 1.9) * h + 2;
};
const VS = `void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const FS = `uniform vec3 uCol; uniform float uOp; void main(){ gl_FragColor=vec4(uCol,uOp); }`;
const WIN_FS = `
uniform float uOp,uT,uI,uPh; varying vec2 vUv;
void main(){
  float d=length(vUv-.5)*2.;
  float g=.8*exp(-d*d*60.)+.28*exp(-d*d*10.);             // ventana pequeña y halo suave, tenues
  gl_FragColor=vec4(vec3(.82,.92,1.)*g*uOp*uI*(.92+.08*sin(uT*1.7+uPh)),1.); // luz fría y blanquecina, nunca cálida: no se confunde con las libélulas
}`;
const geo = (pos, idx) => { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return idx ? g.setIndex(idx) : g; };
const at = (r, a, u, y) => [Math.cos(a) * r - Math.sin(a) * u, y, Math.sin(a) * r + Math.cos(a) * u]; // u: desplazamiento lateral en el plano tangente

// Cinta de cresta (top = cresta, bottom = cuelga bajo el horizonte para tapar el cielo de abajo) y casquete de nieve sobre `thr`.
function strip(steps, top, bottom) {
  const P = [], idx = [];
  for (let i = 0; i <= steps; i++) { const a = i / steps * TAU; P.push(...top(a), ...bottom(a)); if (i < steps) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  return geo(P, idx);
}
const ribbon = (r, seed, h) => strip(N, a => at(r, a, 0, crestY(a, seed, h)), a => at(r, a, 0, BOTTOM));
// Borde inferior irregular (senos enteros, sin costura): la nieve llega más o menos abajo según el ángulo.
const snow = (r, seed, h, thr) => strip(768, a => at(r, a, 0, crestY(a, seed, h)), a => {
  const c = crestY(a, seed, h), f = Math.min(1, Math.max(.25, .55 + .25 * Math.sin(53 * a + seed * 2) + .15 * Math.sin(97 * a + seed) + .1 * Math.sin(151 * a)));
  return at(r, a, 0, c - Math.max(0, c - thr) * f);
});

// Pinos (3 pisos de copa) sobre la cresta, entre los ángulos a0 y a1. No se ponen sobre la nieve ni en el hueco de una cabaña (`gaps`).
function forest(P, r, seed, h, n, [pmin, pmax], [a0, a1], thr, gaps, rnd) {
  for (let k = 0; k < n; k++) {
    const a = a0 + (a1 - a0) * rnd(), ph = pmin + (pmax - pmin) * rnd(), c = crestY(a, seed, h);
    if (c > thr || gaps.some(g => Math.cos(a - g) > Math.cos(.028))) continue;
    const w = ph * .3, b = c - 1, tri = (u0, y0, u1, y1, ux, y2) => P.push(...at(r, a, u0, y0), ...at(r, a, u1, y1), ...at(r, a, ux, y2));
    [[0, .55, 1], [.3, .8, .78], [.58, 1, .55]].forEach(([y0, y1, k2]) => tri(-w * k2, b + ph * y0, w * k2, b + ph * y0, 0, b + ph * y1));
  }
}
// Cabaña (paredes, tejado, chimenea) de tamaño s sobre la cresta, en el ángulo a; devuelve dónde va la ventana.
function cabin(P, r, seed, h, a, s) {
  const b = crestY(a, seed, h), tri = (...q) => q.forEach(([u, y]) => P.push(...at(r, a, u * s, b + y * s)));
  const quad = (u0, y0, u1, y1) => tri([u0, y0], [u1, y0], [u1, y1], [u0, y0], [u1, y1], [u0, y1]);
  quad(-6, -5 / s, 6, 5); tri([-7.6, 5], [7.6, 5], [0, 9]); quad(7.6, 5, 9.2, 11); // las paredes bajan 5 unidades reales bajo la cresta: no flotan
  return at(r, a, 1.8 * s, b + 2.3 * s);
}

export function createMountains(valley) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, uOp = { value: 0 }, meshes = [], rnd = rng(7);
  const add = (g, col, order) => {
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Vector3(...col) }, uOp }, vertexShader: VS, fragmentShader: FS,
      side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false }));
    m.renderOrder = order; m.frustumCulled = false; m.visible = false; valley.scene.add(m); meshes.push(m);
  };
  const uT = { value: 0 };
  const light = (pos, size, i, ph) => { // luz de ventana: un quad con brillo radial
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { uOp, uT, uI: { value: i }, uPh: { value: ph } }, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: WIN_FS }));
    win.scale.setScalar(size); win.position.set(...pos); win.lookAt(0, pos[1], 0); // mira al centro: de cara a la cámara
    win.renderOrder = -9; win.frustumCulled = false; win.visible = false; valley.scene.add(win); meshes.push(win);
  };
  [ // lejos (más claro) y cerca; la nieve es azul pálido, apagada: la ilumina la luna, no brilla sola
    { r: 345, h: 42, seed: 1.3, col: [.022, .036, .066], snow: [.16, .22, .36], thr: 24, order: -9.2, pines: [8, 14], n: 240 },
    { r: 320, h: 30, seed: 4.1, col: [.006, .01, .02], snow: [.11, .16, .27], thr: 17, order: -9.1, pines: [9, 16], n: 260 }
  ].forEach((L, l) => {
    const P = [], mine = CABINS.filter(c => c.l === l), gaps = mine.map(c => A0 + c.d);
    forest(P, L.r, L.seed, L.h, L.n, L.pines, [0, TAU], L.thr, gaps, rnd);
    for (const c of mine) { // pinar algo más denso alrededor de cada cabaña
      const a = A0 + c.d, w = cabin(P, L.r, L.seed, L.h, a, c.s);
      forest(P, L.r, L.seed, L.h, 14, [L.pines[0] + 1, L.pines[1] + 1], [a - .07, a + .07], L.thr, gaps, rnd);
      light(w, 22 * c.s, c.i, c.d * 7);
    }
    add(ribbon(L.r, L.seed, L.h), L.col, L.order);
    add(snow(L.r, L.seed, L.h, L.thr), L.snow, L.order + .03);
    add(geo(P), L.col, L.order + .05); // mismo color que la cresta: los pinos son parte de ella
  });

  valley.addFrameHook((t, treeP) => {
    uOp.value = sstep(.5, 1, treeP); // entra con el árbol, la aurora, la luna y las hojas
    for (const m of meshes) m.visible = uOp.value > 0;
    uT.value = reduced ? 0 : t;
  });
}
