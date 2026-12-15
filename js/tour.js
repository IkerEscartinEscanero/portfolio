// Recorrido del árbol con scroll (puro, sin Three.js): progreso de scroll -> parámetro de la ruta de blender/ruta.json.
import { clamp, sstep } from './helpers.js';

export const STOPS = { llegada: 0, raices: .12, tronco: .28, copa: .44, cielo: .60, proyectos: .76, final: 1 }; // posición de cada parada en el scroll (0..1); dos contiguas distan > 2·(PLATEAU+FADE/2) = .15 para no estar activas a la vez
export const PLATEAU = .04; // semianchura de la meseta: la cámara casi no se mueve
export const FADE = .07;    // distancia a la que una luz se apaga del todo, pasada la meseta
const NOMBRES = ['llegada', 'raices', 'tronco', 'copa', 'cielo', 'proyectos', 'final'];

// Las paradas del cielo y de proyectos no existen en la ruta de Blender: son puntos de la ruta entre la copa y el final (a 1/2 y a 3/4; en el cielo la cámara solo mira más arriba, ver skyLift).
export const cieloU = route => (route.stops.copa + route.stops.final) / 2;
export const proyectosU = route => route.stops.copa + .75 * (route.stops.final - route.stops.copa);

export function scrollToRoute(q, route) {
  q = clamp(q, 0, 1);
  const us = NOMBRES.map((k, i) => i === 0 ? 0 : k === 'cielo' ? cieloU(route) : k === 'proyectos' ? proyectosU(route) : route.stops[k]), last = NOMBRES.length - 2; // índice del último tramo
  for (let k = 0; k <= last; k++) {
    if (q > STOPS[NOMBRES[k + 1]] && k < last) continue;
    const qa = STOPS[NOMBRES[k]] + (k === 0 ? 0 : PLATEAU), qb = STOPS[NOMBRES[k + 1]] - (k === last ? 0 : PLATEAU);
    return us[k] + (us[k + 1] - us[k]) * sstep(qa, qb, q);
  }
}

export function stopWeights(q) {
  const w = {};
  for (const k of NOMBRES.slice(1)) w[k] = 1 - sstep(PLATEAU, PLATEAU + FADE, Math.abs(q - STOPS[k]));
  return w;
}

export function poseAt(route, u, f = 1) {
  const s = route.samples, x = clamp(u, 0, 1) * (s.length - 1), i = Math.min(Math.floor(x), s.length - 2), t = x - i;
  const mix = (a, b) => a.map((v, k) => v + (b[k] - v) * t);
  const p = mix(s[i].p, s[i + 1].p);
  return { p: [p[0] * f, p[1], p[2] * f], t: mix(s[i].t, s[i + 1].t) };
}

// Luna: objeto fijo del mundo (como la aurora). Se coloca para que, vista desde la cámara de llegada, caiga arriba a la izquierda
// (moonPose); después la cámara solo la ve cuando mira hacia allí: al llegar y al final, y no en raíces ni tronco (más abajo).
// moonPose = centro (x,y) en NDC y radio s en unidades NDC verticales (radio en x = s/aspect). Más alta y pequeña en vertical,
// donde la cámara se aleja y el tronco dejaría ver la luna si estuviera más baja.
const MOON_DIST = 300;
const TAN_H = Math.tan(31 * Math.PI / 180); // fov vertical 62
export function moonPose(aspect) {
  const k = Math.min(1, aspect);
  const s = .12 * (.5 + .5 * k);
  return { x: -Math.min(.7, 1 - s / aspect - .06), y: .7 + .1 * (1 - k) * 2, s };
}

const sub3 = (a, b) => a.map((v, i) => v - b[i]);
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
// Cámara de llegada (KEYS.llegada de blender/route.py: r29 y4 ty9; en vertical se aleja como en valley.js)
// -> posición de la luna en el mundo, su radio y la dirección de su luz (fija en el mundo; la fase se ve igual desde la llegada).
export function moonWorld(aspect) {
  const { x, y, s } = moonPose(aspect), f = Math.max(29, 29.5 / aspect) / 29, p = [0, 4, 29 * f];
  const fw = norm3(sub3([0, 9, 0], p)), r = norm3(cross3(fw, [0, 1, 0])), u = cross3(r, fw);
  const dir = norm3(fw.map((v, i) => v + r[i] * x * TAN_H * aspect + u[i] * y * TAN_H));
  return {
    pos: p.map((v, i) => v + dir[i] * MOON_DIST), radius: s * TAN_H * MOON_DIST,
    light: fw.map((v, i) => .86 * r[i] - .25 * u[i] + .5 * v)
  };
}

// Cielo: entre la meseta de la copa y la del cielo la mirada sube LIFT (unidades del mundo, sumadas a la altura del objetivo) y vuelve a 0
// hasta el final. Las constelaciones están fijas en la esfera del cielo (SKY_R), colocadas por su posición en pantalla desde esa cámara.
export const LIFT = 16, SKY_R = 350;
export const skyLift = q => LIFT * sstep(STOPS.copa + PLATEAU, STOPS.cielo - PLATEAU, q) * (1 - sstep(STOPS.cielo + PLATEAU, STOPS.proyectos - PLATEAU, q));
export function cieloPose(route, aspect) {
  const ps = poseAt(route, scrollToRoute(STOPS.cielo, route), Math.max(29, 29.5 / aspect) / 29);
  return { p: ps.p, t: [ps.t[0], ps.t[1] + skyLift(STOPS.cielo), ps.t[2]] };
}
// Hoja de contacto: progreso de su caída (0 al salir de la parada de proyectos, 1 en el final).
export const leafP = q => sstep(STOPS.proyectos + PLATEAU, STOPS.final, q);

// Barca: orbita a radio BOAT_R del árbol y cruza despacio (±.24 rad, periodo 180 s) el acimut de la luna `alpha` (ángulo desde -z hacia +x).
// dir = hacia dónde avanza (+1 hacia +x), bob = cabeceo sobre el agua.
export const BOAT_R = 55;
export function boatPose(t, alpha) {
  const w = 2 * Math.PI / 180, phi = alpha + .24 * Math.sin(t * w);
  return { x: BOAT_R * Math.sin(phi), z: -BOAT_R * Math.cos(phi), dir: Math.cos(t * w) >= 0 ? 1 : -1, bob: .12 * Math.sin(t * .9) };
}

// Acimut (centro de la deriva) para que, vista desde la cámara de llegada, la barca cruce justo bajo la luna: se corta el rayo
// cámara → luna (en horizontal) con el círculo de radio BOAT_R alrededor del árbol.
export function boatAlpha(aspect) {
  const f = Math.max(29, 29.5 / aspect) / 29, p = [0, 29 * f], m = moonWorld(aspect).pos;
  const d = [m[0] - p[0], m[2] - p[1]], l = Math.hypot(...d), u = [d[0] / l, d[1] / l];
  const b = p[0] * u[0] + p[1] * u[1], s = -b + Math.sqrt(b * b - (p[0] * p[0] + p[1] * p[1] - BOAT_R * BOAT_R));
  return Math.atan2(p[0] + s * u[0], -(p[1] + s * u[1]));
}

// Punto del mundo, a SKY_R de la cámara `pose` ({p, t}), que cae en la posición de pantalla (x, y) en NDC: misma construcción que moonWorld.
export function skyWorld(x, y, aspect, pose) {
  const fw = norm3(sub3(pose.t, pose.p)), r = norm3(cross3(fw, [0, 1, 0])), u = cross3(r, fw);
  const dir = norm3(fw.map((v, i) => v + r[i] * x * TAN_H * aspect + u[i] * y * TAN_H));
  return pose.p.map((v, i) => v + dir[i] * SKY_R);
}
