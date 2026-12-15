// Destinos del árbol de partículas (puro, sin Three.js). Base en y=0, eje del tronco en x=z=0.
import { rng, clamp } from './helpers.js';

const DEPTH = 4;
export const TREE_SEED = 20240611; // la misma semilla en valley.js y en los tests
export const ORBIT = .3; // radio de órbita de las luciérnagas (mundo); los tests lo restan de la separación

export function makeTree(n, nFlowers, seed) {
  const r = rng(seed);
  const g = () => r() + r() + r() - 1.5; // casi gaussiana: denso al centro, ralo al borde
  const segs = [], tips = [];

  // Tronco corto y algo curvo; se ensancha en la base.
  const bend = (r() - 0.5) * 0.8;
  const trunk = [[0, 0, 0], [0.25 * bend, 3, 0], [0.6 * bend, 6, 0.1], [bend, 8.5, 0]];
  for (let i = 0; i < 3; i++) segs.push({ a: trunk[i], b: trunk[i + 1], r0: [2.2, 1.0, 0.85][i], r1: [1.0, 0.85, 0.75][i] });

  function grow(p, dir, len, rad, depth) {
    const b = [p[0] + dir[0] * len, p[1] + dir[1] * len, p[2] + dir[2] * len];
    const s = { a: p, b, r0: rad, r1: rad * 0.7, k: [], d: depth };
    segs.push(s);
    if (depth === DEPTH) { tips.push(b); return s; }
    const kids = 2 + (r() < 0.5);
    for (let k = 0; k < kids; k++) {
      const az = r() * Math.PI * 2, spread = 0.55 + r() * 0.35;
      // se abre hacia fuera y se aplana: copa de seta, más ancha que alta
      const d = [dir[0] + Math.cos(az) * spread + dir[0] * 0.3, dir[1] * 0.75, dir[2] + Math.sin(az) * spread + dir[2] * 0.3];
      const m = Math.hypot(...d);
      s.k.push(grow(b, d.map(v => v / m), len * (0.7 + r() * 0.15), rad * 0.65, depth + 1));
    }
    return s;
  }

  // Ramas principales: derecha (+x), izquierda (-x) y dos hacia arriba/atrás/delante.
  const top = trunk[3];
  const main = [[0.75, 0.62, 0.1], [-0.75, 0.62, -0.1], [0.1, 0.9, -0.45], [-0.1, 0.9, 0.45]].map(d => {
    const v = [d[0] + (r() - 0.5) * 0.15, d[1], d[2] + (r() - 0.5) * 0.15], m = Math.hypot(...v);
    return grow(top, v.map(x => x / m), 5.5, 0.7, 1);
  });

  // 5 raíces principales sobre el agua que serpentean, se adelgazan y se ramifican (hasta 2 niveles de hijas).
  // RNG propio: no consume números del r() del árbol, así que el resto no cambia.
  // Cada tramo lleva root:true, rd (nivel: 0 principal), ri (raíz principal de la que sale) y first (arranque de la principal).
  const rr = rng(seed ^ 0x5eed);
  const alturaRaiz = s => 0.1 + 1.1 * Math.exp(-3.2 * s); // arrancan altas junto al tronco y bajan hasta rozar el agua
  function root(x, y, z, az, s, paso, rad, rd, ri) {
    let r = rad;
    const n = [8, 5, 3][rd];
    for (let i = 0; i < n; i++) {
      az += (rr() - 0.5) * 0.45; // serpentea
      s += paso / 9;
      const b = [x + Math.cos(az) * paso, clamp(alturaRaiz(s) + (rr() - 0.5) * 0.15, 0.03, 1.5), z + Math.sin(az) * paso];
      segs.push({ a: [x, y, z], b, r0: r, r1: r * 0.78, root: true, rd, ri, ...(rd === 0 && i === 0 && { first: true }) });
      if (rd < 2 && i >= 2 && i < n - 1 && rr() < 0.6) root(b[0], b[1], b[2], az + (rr() < 0.5 ? -1 : 1) * (0.5 + rr() * 0.4), s, paso * 0.8, r * 0.5, rd + 1, ri);
      [x, y, z] = b; r *= 0.78;
    }
  }
  for (let i = 0; i < 5; i++) {
    const az = (i * 72 + (rr() - 0.5) * 30) * Math.PI / 180;
    root(Math.cos(az) * 1.2, alturaRaiz(0), Math.sin(az) * 1.2, az, 0, 0.85 + rr() * 0.25, 0.75, 0, i);
  }

  // Peso de cada segmento ∝ largo × grosor: el tronco y las ramas internas quedan más densos.
  const cum = []; let tot = 0;
  for (const s of segs) cum.push(tot += Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]) * (s.r0 + s.r1));

  const crown = segs.filter(s => s.d >= 3), inner = segs.filter(s => s.d >= 2); // ramas exteriores / medias: donde va el follaje
  const pt = (s, t) => [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t, s.a[2] + (s.b[2] - s.a[2]) * t];
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let x, y, z;
    if (i < nFlowers) { // flores: nube aplanada en las puntas (40 %) y a lo largo de las ramas exteriores, que llena la copa
      const c = r() < .4 ? tips[(r() * tips.length) | 0] : pt(crown[(r() * crown.length) | 0], r());
      x = c[0] + g() * 3; y = c[1] + g() * 1.5; z = c[2] + g() * 3;
    } else if (r() < .45) { // 45 % de las hojas: follaje de la copa, la mitad junto a las ramas medias y exteriores y la otra mitad como nube que rellena el centro
      const cl = r() < .5, c = cl ? [bend, 16.5, 0] : pt(inner[(r() * inner.length) | 0], .3 + r() * .7);
      x = c[0] + g() * (cl ? 9.36 : 3.6); y = c[1] + g() * (cl ? 3.24 : 1.8); z = c[2] + g() * (cl ? 6.48 : 3.6);
    } else { // resto de hojas: madera de tronco y ramas
      const u = r() * tot; let lo = 0, hi = cum.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < u) lo = mid + 1; else hi = mid; }
      const s = segs[lo], t = r(), rad = s.r0 + (s.r1 - s.r0) * t;
      x = s.a[0] + (s.b[0] - s.a[0]) * t + g() * rad;
      // abs: las hojas que caerían bajo el agua se reflejan por encima; nada queda en y < 0
      y = Math.abs(s.a[1] + (s.b[1] - s.a[1]) * t + g() * rad * 0.5);
      z = s.a[2] + (s.b[2] - s.a[2]) * t + g() * rad;
    }
    pos[i * 3] = clamp(x, -20, 20); pos[i * 3 + 1] = clamp(y, 0, 28); pos[i * 3 + 2] = clamp(z, -20, 20);
  }

  // punto al 75 % de una rama, un poco delante de ella (hacia la cámara, +z)
  const on = s => [s.a[0] + (s.b[0] - s.a[0]) * 0.75, s.a[1] + (s.b[1] - s.a[1]) * 0.75, s.a[2] + (s.b[2] - s.a[2]) * 0.75 + s.r0];
  const out = (s, sx) => s.k.reduce((m, c) => c.b[0] * sx > m.b[0] * sx ? c : m); // hijo más hacia fuera (sx = ±1)
  const ty = tips.reduce((m, c) => Math.max(m, c[1]), 0);
  // perfil en la horquilla del tronco, base ancha, ramas en su hijo más exterior, contacto adelantado sobre el agua:
  // ≥ 44 px entre luces (≥ 56 px en la base) restando la órbita, en móviles de 360 px con la cámara de valley.js
  const anchors = {
    perfil: [bend, 9.8, 1],
    daw: [-5, 0.6, 1.5],
    dam: [5, 0.8, 1.5],
    bachillerato: [0, 4.6, 1.5],
    conservatorio: on(out(main[0], 1)),
    ecomputer: on(out(main[1], -1)),
    habilidades: [0, ty - 2, 1.5],
    contacto: [0, 0, 10],
  };
  return { pos, anchors, segs };
}
