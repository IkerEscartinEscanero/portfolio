import { STOPS, stopWeights } from './tour.js';

// Menú de secciones: cada botón con data-parada lleva la cámara a esa parada.
// La sección activa (la que muestra su nombre fijo) es la de la parada en la que está el recorrido; entre paradas no hay ninguna.
// Se mira tourT (destino) y no tourC (cámara): al pulsar, el nombre aparece al instante y no parpadean las paradas que se cruzan por el camino.
export function createMenu(valley) {
  const btns = [...document.querySelectorAll('#menu button')];
  for (const b of btns) b.addEventListener('click', () => { if (b.dataset.parada) valley.tourGo(STOPS[b.dataset.parada]); });
  let active = null;
  valley.addFrameHook((t, treeP) => {
    const w = treeP > .95 ? stopWeights(valley.tourT) : null;
    const now = w && btns.find(b => w[b.dataset.parada] > .5) || null;
    if (now === active) return;
    active?.removeAttribute('aria-current'); now?.setAttribute('aria-current', 'true'); active = now;
  });
}
