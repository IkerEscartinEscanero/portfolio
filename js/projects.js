import { PROJECTS } from './cv.js';
import { ICONS } from './icons.js';

// Parada «proyectos»: dos tarjetas de cristal (HTML) que se funden con el scroll, o una tabla con los mismos datos (interruptor). Se construyen a partir de PROJECTS; el enlace al repositorio
// va en un icono de GitHub y su URL nunca se muestra. Sin ruta no hace nada visible.
const svg = (id, extra = '') => `<svg viewBox="0 0 24 24" ${extra}><path d="${ICONS[id].path}"/></svg>`;

const MAX_TOOLS = 5; // herramientas visibles; el resto, tras un botón «+N» que las muestra todas
const tools = (p, icons) => {
  const extra = p.tools.length - MAX_TOOLS;
  return `<ul class="p-tools" tabindex="-1" style="--n:${p.tools.length};--v:${Math.min(p.tools.length, MAX_TOOLS)}">${p.tools.map((t, i) => `<li${i >= MAX_TOOLS ? ' class="extra"' : ''} style="--i:${i}" data-name="${icons[t].name}">${svg(t, `role="img" aria-label="${icons[t].name}"`)}</li>`).join('')}${extra > 0 ? `<li class="more"><button type="button" class="p-more" aria-expanded="false" aria-label="Mostrar ${extra} herramientas más">+${extra}</button></li>` : ''}</ul>`;
};
const repo = p => `<a class="p-repo" href="${p.repo}" target="_blank" rel="noopener noreferrer" aria-label="Ver código de ${p.name} en GitHub (se abre en otra pestaña)">${svg('github', 'aria-hidden="true"')}</a>`;

export const cardsHtml = (projects, icons) => projects.map(p => `
    <article class="project" aria-labelledby="p-${p.id}">
      <img class="p-logo" loading="lazy" src="${p.logo}" alt="" width="72" height="72" decoding="async">
      <div class="p-head"><h3 id="p-${p.id}">${p.name}</h3><span class="p-kind">${p.kind}</span></div>
      ${tools(p, icons)}
      <p class="p-sum">${p.summary}</p>
      ${repo(p)}
    </article>`).join('');

export const tableHtml = (projects, icons) => `
    <table class="p-table"><caption class="p-cap">Proyectos</caption>
      <thead><tr><th scope="col">Proyecto</th><th scope="col">Tipo</th><th scope="col">Resumen</th><th scope="col">Herramientas</th></tr></thead>
      <tbody>${projects.map(p => `
        <tr><th scope="row"><div class="p-name"><img class="p-logo" loading="lazy" src="${p.logo}" alt="" width="48" height="48" decoding="async"><span>${p.name}</span>${repo(p)}</div></th>
          <td>${p.kind}</td><td>${p.summary}</td><td>${tools(p, icons)}</td></tr>`).join('')}
      </tbody></table>`;

export function createProjects(valley) {
  const root = document.getElementById('projects');
  root.innerHTML = `<div class="p-switch" role="group" aria-label="Vista de proyectos"><button type="button" aria-pressed="true">Tarjetas</button><button type="button" aria-pressed="false">Tabla</button></div>
    <div class="p-view p-cards">${cardsHtml(PROJECTS, ICONS)}</div><div class="p-view p-tab" hidden inert>${tableHtml(PROJECTS, ICONS)}</div>`;
  const views = [...root.querySelectorAll('.p-view')], btns = [...root.querySelectorAll('.p-switch button')];
  btns.forEach((b, i) => b.addEventListener('click', () => { // una sola vista a la vez: la otra, oculta y sin foco
    views.forEach((v, k) => { v.hidden = v.inert = k !== i; if (k !== i && v.contains(document.activeElement)) document.activeElement.blur(); });
    btns.forEach((x, k) => x.setAttribute('aria-pressed', String(k === i)));
    plegarTodas();
  }));

  // «+N» solo despliega las herramientas que faltan; se recogen solas al salir el ratón de su celda (en táctil, al tocar fuera; con teclado, al salir el foco o con Esc)
  const zona = ul => ul.closest('td') ?? ul;
  const abrir = ul => { ul.classList.add('abierto'); ul.querySelector('.p-more').setAttribute('aria-expanded', 'true'); ul.focus(); };
  const plegar = ul => {
    if (!ul.classList.contains('abierto')) return;
    ul.classList.remove('abierto'); ul.querySelector('.p-more').setAttribute('aria-expanded', 'false');
    if (ul.contains(document.activeElement)) document.activeElement.blur();
  };
  const plegarTodas = except => root.querySelectorAll('.p-tools.abierto').forEach(ul => { if (!except || !zona(ul).contains(except)) plegar(ul); });
  root.addEventListener('click', e => { const b = e.target.closest('.p-more'); if (b) abrir(b.closest('.p-tools')); });
  for (const ul of root.querySelectorAll('.p-tools')) {
    const z = zona(ul);
    z.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') plegar(ul); });
    z.addEventListener('focusout', e => { if (!z.contains(e.relatedTarget)) plegar(ul); });
    z.addEventListener('keydown', e => { if (e.key === 'Escape') plegar(ul); });
  }
  document.addEventListener('pointerdown', e => plegarTodas(e.target));

  let last = -1, inert = true;
  valley.addFrameHook((t, treeP) => {
    const w = valley.route ? valley.stopW.proyectos : 0, op = treeP * w, live = treeP > .95 && w > .5;
    if (op !== last) {
      last = op;
      root.style.setProperty('--p', op.toFixed(3));
      root.hidden = op < .01;
      document.body.classList.toggle('projects-on', op > .3);
    }
    if (live === inert) { // inert = fuera de la parada: ni foco ni clics
      inert = !live; root.inert = inert;
      if (inert && root.contains(document.activeElement)) document.activeElement.blur();
    }
  });
}
