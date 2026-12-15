import { CARDS } from './cv.js';

const dlg = document.getElementById('card');
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
let pending = null;

// Listeners are attached once, so reopening never stacks them.
dlg.addEventListener('close', () => { const f = pending; pending = null; f?.(); });
// Fallback only where closedby is missing; press and release must both be on the backdrop.
if (!('closedBy' in dlg)) {
  const outside = (e) => {
    const r = dlg.getBoundingClientRect();
    return e.target === dlg && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
  };
  let down = false;
  dlg.addEventListener('pointerdown', (e) => { down = outside(e); });
  dlg.addEventListener('click', (e) => { if (down && outside(e)) dlg.close(); down = false; });
}

export function openCard(id, origin, onClose) {
  const c = CARDS.find((k) => k.id === id);
  if (!c || dlg.open) return;
  pending = onClose;
  let n = 0;
  const lit = (e) => { e.classList.add('lit'); e.style.setProperty('--i', n++); return e; };

  const close = el('button', 'card-x', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Cerrar');
  close.addEventListener('click', () => dlg.close());
  const title = lit(el('h2', '', c.title));
  title.id = 'card-title';
  const body = [title];
  if (c.meta) body.push(lit(el('p', 'meta', c.meta)));
  if (c.lines.length) {
    const ul = el('ul');
    c.lines.forEach((t) => ul.append(lit(el('li', '', t))));
    body.push(ul);
  }
  const inner = el('div', 'card-body'); // el contenido hace scroll aquí dentro; la X queda fuera y siempre a la vista
  inner.append(...body);
  dlg.replaceChildren(close, inner);
  dlg.setAttribute('aria-labelledby', 'card-title');
  dlg.showModal();
  // offset* ignore the running scale animation, unlike getBoundingClientRect
  dlg.style.transformOrigin = `${origin.x - dlg.offsetLeft}px ${origin.y - dlg.offsetTop}px`;
}
