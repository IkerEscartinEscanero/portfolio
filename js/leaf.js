import { CONTACT } from './cv.js';
import { ICONS } from './icons.js';
import { leafP } from './tour.js';
import { ndcToScreen, clamp, sstep } from './helpers.js';

// La hoja de contacto: al final del recorrido cae de la copa y se posa en el centro, según el scroll (leafP), no por tiempo.
export const REST_ROT = -12; // grados con la hoja posada
const CROWN =[0, 19, 0]; // punto de la copa del que «se desprende»

// Pura: posición, giro, tamaño y opacidad de la hoja para el progreso p (0 arriba, 1 posada). ui = el contenido solo aparece al final.
// calm (movimiento reducido): no cae ni gira, solo se funde.
export function leafAt(p, from, to, calm = false) {
  const ui = sstep(.85, 1, p);
  if (calm) return { x: to.x, y: to.y, rot: REST_ROT, scale: 1, alpha: sstep(.5, 1, p), ui };
  const e = sstep(0, 1, p), sway = Math.sin(p * Math.PI * 3) * 46 * (1 - p); // el balanceo se apaga al posarse
  return {
    x: from.x + (to.x - from.x) * e + sway, y: from.y + (to.y - from.y) * e,
    rot: REST_ROT + Math.sin(p * Math.PI * 3.5) * 34 * (1 - p), scale: .15 + .85 * e, alpha: sstep(0, .12, p), ui,
  };
}

export function createLeaf(valley) {
  const root = document.getElementById('leaf');
  const cam = valley.camera, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mail = root.querySelector('a'), box = root.querySelector('.leaf-body'), done = root.querySelector('[aria-live]');
  root.querySelector('h2').textContent = CONTACT.title; mail.textContent = CONTACT.email; mail.href = `mailto:${CONTACT.email}`;
  const copy = root.querySelector('.leaf-copy');
  for (const [id, href, label] of [['gmail', `https://mail.google.com/mail/?view=cm&to=${CONTACT.email}`, 'Escribirme desde Gmail'], ['linkedin', CONTACT.linkedin, 'Ver mi LinkedIn']]) { // accesos directos a cada lado de «Copiar»
    const a = document.createElement('a');
    a.className = 'leaf-copy leaf-ico'; a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.setAttribute('aria-label', `${label} (se abre en otra pestaña)`);
    a.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[id].path}"/></svg>`;
    id === 'gmail' ? copy.before(a) : copy.after(a); // Gmail · Copiar · LinkedIn
  }
  let t;
  if (navigator.clipboard) {
    copy.addEventListener('click', () => navigator.clipboard.writeText(CONTACT.email).then(() => {
      copy.dataset.ok = ''; done.textContent = 'Copiado'; clearTimeout(t); // el aviso visual va dentro del botón; el texto oculto lo lee el lector de pantalla
      t = setTimeout(() => { delete copy.dataset.ok; done.textContent = ''; }, 2200);
    }, () => {}));
  } else copy.remove(); // sin portapapeles no hay botón que falle

  const v = cam.position.clone(), s = {}, from = { x: 0, y: 0 }, to = { x: 0, y: 0 };
  let shown = false, live = false;
  valley.addFrameHook((t, treeP) => {
    const p = valley.route ? leafP(valley.tourC) : 0;
    const on = treeP > .95 && p > .01;
    if (on !== shown) { shown = on; root.hidden = !on; document.body.classList.toggle('leaf-on', on); if (!on) { root.inert = true; live = false; } }
    if (!on) return;
    const w = innerWidth, h = innerHeight;
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    v.set(...CROWN).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
    ndcToScreen(v.x, v.y, v.z, w, h, s);
    from.x = clamp(s.x, 0, w); from.y = clamp(s.y, 0, h); to.x = w / 2; to.y = h / 2;
    const l = leafAt(p, from, to, reduced), now = l.ui > .5;
    if (now !== live) { live = now; root.inert = !now; }
    root.style.transform = `translate(${l.x.toFixed(1)}px,${l.y.toFixed(1)}px) translate(-50%,-50%) rotate(${l.rot.toFixed(2)}deg) scale(${l.scale.toFixed(3)})`;
    root.style.opacity = l.alpha;
    box.style.opacity = l.ui;
  });
}
