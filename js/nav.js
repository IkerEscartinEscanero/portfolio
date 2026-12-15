import { STOPS } from './tour.js';

// Menú hamburguesa: al elegir una sección, el panel se cierra con su animación y un momento después la cámara viaja hasta ella
// (si aún se está en la portada, primero se entra al árbol). Es siempre un viaje suave: nunca un salto.
const CIERRE_MS = 280;

export function createNav(valley, entrarAlArbol) {
  const menu = document.getElementById('nav-menu'), burger = document.getElementById('burger');
  menu.addEventListener('toggle', e => burger.setAttribute('aria-label', e.newState === 'open' ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'));
  // la rueda y el dedo sobre el panel no deben mover el recorrido que hay detrás
  for (const ev of ['wheel', 'touchstart', 'touchmove']) menu.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  const viajar = q => {
    if (!document.body.classList.contains('tree')) entrarAlArbol();
    let n = 0;
    const t = setInterval(() => { if (valley.treeP > .95) { clearInterval(t); valley.tourGo(q); } else if (++n > 60) clearInterval(t); }, 100);
  };
  for (const b of menu.querySelectorAll('button[data-parada]')) b.addEventListener('click', () => {
    menu.hidePopover();
    setTimeout(() => viajar(STOPS[b.dataset.parada]), CIERRE_MS);
  });
  for (const a of menu.querySelectorAll('a')) a.addEventListener('click', () => menu.hidePopover());
}
