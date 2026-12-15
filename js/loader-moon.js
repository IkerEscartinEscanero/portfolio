// Luna del cargador: la misma de assets/luna/disco.webp (ver CREDITS.txt) con sus fases en bucle. Se dibuja en un Worker (OffscreenCanvas): el hilo principal está ocupado
// montando la escena 3D justo mientras se ve el cargador, y una animación en ese hilo se congelaría y saltaría.
export const CYCLE = 16000; // ms que tarda en recorrer todas las fases
export const START = 3000;  // arranca en creciente (no en luna nueva) para que se vea desde el primer instante

// Fase p (0 = nueva, .5 = llena, 1 = nueva): lado iluminado y semieje `a` del terminador, en fracciones del radio.
// a > 0 recorta una elipse oscura (creciente/menguante); a < 0 suma una elipse iluminada (gibosa). Iluminación = (1 − a) / 2.
export const phase = p => ({ side: p % 1 < .5 ? 'right' : 'left', a: Math.cos(2 * Math.PI * p) });

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = async ({ data: { canvas, src, reduce } }) => {
    const S = canvas.width, R = S / 2, ctx = canvas.getContext('2d'), TAU = 2 * Math.PI;
    const img = await createImageBitmap(await (await fetch(src)).blob()).catch(() => null);
    if (!img) return; // sin la imagen no hay luna: el cargador sigue sin ella
    const base = new OffscreenCanvas(S, S), lit = new OffscreenCanvas(S, S), b = base.getContext('2d'), l = lit.getContext('2d');
    // capa fija, una sola vez: disco oscuro + luz cenicienta (la cara no iluminada deja ver la textura, muy tenue)
    b.fillStyle = '#0a1432'; b.beginPath(); b.arc(R, R, R - .5, 0, TAU); b.fill();
    b.globalAlpha = .1; b.drawImage(img, 0, 0, S, S);
    const ellipse = ax => { if (ax < .5) return; l.beginPath(); l.ellipse(R, R, ax, R, 0, 0, TAU); l.fill(); };
    const draw = p => {
      const { side, a } = phase(p), right = side === 'right';
      l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, S, S); l.fillStyle = '#fff';
      l.beginPath(); l.arc(R, R, R, right ? -Math.PI / 2 : Math.PI / 2, right ? Math.PI / 2 : 3 * Math.PI / 2); l.fill(); // semidisco iluminado
      if (a < 0) ellipse(-a * R); else { l.globalCompositeOperation = 'destination-out'; ellipse(a * R); } // terminador
      l.globalCompositeOperation = 'source-in'; l.drawImage(img, 0, 0, S, S); // la luna real, solo donde hay luz
      ctx.clearRect(0, 0, S, S); ctx.drawImage(base, 0, 0); ctx.drawImage(lit, 0, 0);
      ctx.strokeStyle = 'rgba(245,239,226,.3)'; ctx.beginPath(); ctx.arc(R, R, R - .5, 0, TAU); ctx.stroke();
    };
    if (reduce) return draw(.25); // «reducir movimiento»: un cuarto creciente quieto
    const t0 = performance.now(), raf = f => self.requestAnimationFrame ? self.requestAnimationFrame(f) : setTimeout(f, 16);
    const tick = () => { draw((START + performance.now() - t0) / CYCLE % 1); raf(tick); };
    tick();
  };
}
