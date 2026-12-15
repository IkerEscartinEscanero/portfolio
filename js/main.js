import {Valley} from './valley.js';
import {audio} from './audio.js';
import {createWater} from './water.js';
import {createFireflies} from './fireflies.js';
import {createPetals} from './petals.js';
import {createAurora} from './aurora.js';
import {createMoon} from './moon.js';
import {createMountains} from './mountains.js';
import {createBoat} from './boat.js';
import {createMenu} from './menu.js';
import {createNav} from './nav.js';
import {createConstellations} from './constellations.js';
import {createLeaf} from './leaf.js';
import {createProjects} from './projects.js';
import {openCard} from './cards.js';

const loader = document.getElementById('loader'), ui = document.getElementById('ui');
const MIN_LOADER = 3000; // ms mínimos que se ve el cargador: en un PC rápido, si no, aparecería y se iría de golpe
let introShown = false;
try {
  const valley = new Valley(document.getElementById('valley'),
    // la intro de la escena espera retenida (valley.introHold) y arranca al irse el cargador, para que el usuario la vea
    () => setTimeout(() => { valley.introHold = false; loader.classList.add('gone'); }, Math.max(0, MIN_LOADER - performance.now())),
    () => { if (!introShown) { introShown = true; ui.classList.add('on'); } });
  // la ruta del recorrido llega cuando llegue; sin ella el árbol queda fijo, como antes
  fetch('blender/ruta.json', { cache: 'no-cache' }).then(r => r.json()).then(j => valley.setRoute(j)).catch(() => console.warn('Sin ruta: el árbol queda fijo'));
  const sound = document.getElementById('sound');
  sound.onclick = () => { const muted = audio.toggleMute(); sound.setAttribute('aria-pressed', String(!muted)); };
  const go = document.getElementById('go');
  go.addEventListener('pointerenter', () => valley.startHoverTransition());
  go.addEventListener('pointerleave', () => valley.stopHoverTransition());
  const back = document.getElementById('back'), hint = document.getElementById('hint');
  const HINT = hint.textContent;
  go.addEventListener('click', e => {
    e.preventDefault();
    audio.transition(true); valley.setTree(true); document.body.classList.add('tree'); hint.textContent = 'Desliza'; hint.lang = 'es'; back.focus();
  });
  createNav(valley, () => go.click());
  let leaving = 0; // al volver, el viento suena ya y la animación arranca cuando se oye (sin sonido, sin espera)
  back.addEventListener('click', () => {
    if (leaving) return;
    const lead = audio.transition(false);
    leaving = setTimeout(() => {
      leaving = 0; valley.setTree(false); document.body.classList.remove('tree'); hint.textContent = HINT; hint.lang = 'es'; go.focus();
    }, lead * 1000);
  });
  document.getElementById('sello').addEventListener('click', () => { if (document.body.classList.contains('tree')) back.click(); }); // el logo lleva al inicio; en la portada ya estás
  const water = createWater(valley);
  createFireflies(valley, (id, o) => {
    water.ripple(0, 0); // from the base of the tree
    openCard(id, o, () => document.querySelector(`.light[data-id="${id}"]`)?.focus());
  });
  createMenu(valley);
  createConstellations(valley);
  createProjects(valley);
  createLeaf(valley);
  createMountains(valley); createBoat(valley); createAurora(valley); createMoon(valley); createPetals(valley, water);
  window.valley = valley;
} catch (e) {
  console.error('Valley failed to start:', e);
  loader.classList.add('gone'); ui.classList.add('on');
}
