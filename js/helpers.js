/* ---------- helpers ---------- */
export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// NDC -> px CSS (y invertida); visible solo si cae dentro del frustum. `out` opcional evita alocar por frame.
export function ndcToScreen(x, y, z, w, h, out = {}) {
  out.x = (x + 1) * .5 * w; out.y = (1 - y) * .5 * h;
  out.visible = z >= -1 && z <= 1 && x >= -1 && x <= 1 && y >= -1 && y <= 1;
  return out;
}
// Pétalo en el ciclo n con vida l (0 = copa, 1 = toca el agua). La MISMA fórmula está en el vertex shader de petals.js: cámbialas a la vez.
export function petalAt(x0, y0, z0, s, n, l, out = {}) {
  out.x = x0 + 2.5 * Math.sin(n * 2.3 + s * 9) + 1.3 * Math.sin(l * (6 + s * 4) + s * 40) + 2 * l;
  out.y = y0 * (1 - l);
  out.z = z0 + 1.8 * Math.cos(n * 1.9 + s * 7) + Math.cos(l * (5 + s * 3) + s * 25);
  return out;
}
