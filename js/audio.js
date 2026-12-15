/* ---------- sonido solo en las transiciones valle ⇄ árbol; el resto del tiempo, silencio ---------- */
export const audio = (() => {
  const LEAD = .5; // lo justo para que el viento ya se oiga cuando caen las hojas; más espera hace dudar al usuario de si el clic ha funcionado
  let ctx, mix, nbuf, last, on = true; // activado de serie; el navegador solo deja crear el audio tras un gesto, así que se crea en la primera transición
  const PENT = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99];
  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = ctx.createGain(); master.gain.value = .6; master.connect(ctx.destination);
    mix = ctx.createGain(); mix.connect(master);
    // reverb: ruido que se apaga, para que las notas y el viento tengan aire
    const ir = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate), verb = ctx.createConvolver(), wet = ctx.createGain();
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; }
    verb.buffer = ir; wet.gain.value = .55; mix.connect(verb); verb.connect(wet); wet.connect(master);
    nbuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const sweep = (p, a, b, t, d) => { p.setValueAtTime(a, t); p.exponentialRampToValueAtTime(b, t + d); };
  const swell = (g, t, d, peak) => { g.gain.setValueAtTime(peak * .01, t); g.gain.exponentialRampToValueAtTime(peak, t + d * .3); g.gain.exponentialRampToValueAtTime(.0001, t + d); }; // nace al 1 %: desde .0001 la rampa exponencial pasa más de 1 s en silencio
  function tone(bus, f, t, dur, peak, att = .01) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + .05);
  }
  // entrar al árbol: campanillas de cristal que bajan, frenándose
  function chimes(bus, t) {
    const seq = [...PENT].reverse();
    seq.forEach((f, i) => {
      const x = i / (seq.length - 1), at = t + 2.3 * x ** 1.7, k = 1 - .55 * x;
      tone(bus, f, at, 2.2, .11 * k); tone(bus, f * 2, at, 1.3, .03 * k);
    });
  }
  // volver al valle: viento con cuerpo (rumor grave + rachas) y tres notas suaves al final
  function wind(bus, t) {
    const d = 3.6, band = (type, from, to, q, peak, gust) => {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = nbuf; s.loop = true;
      f.type = type; f.Q.value = q; sweep(f.frequency, from, to, t, d); swell(g, t, d, peak);
      s.connect(f); f.connect(g); g.connect(bus);
      if (gust) { // rachas: un volumen que ondula, aparte de la envolvente
        const r = ctx.createGain(); r.gain.value = .75; f.disconnect(); f.connect(r); r.connect(g);
        [[.8, .2], [2.1, .1]].forEach(([hz, a]) => { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = hz; lg.gain.value = a; l.connect(lg); lg.connect(r.gain); l.start(t); l.stop(t + d + .1); });
      }
      s.start(t, Math.random() * 1.5); s.stop(t + d + .1);
    };
    band('lowpass', 120, 500, .7, .6);
    band('bandpass', 250, 1800, .9, .9, true);
    [523.25, 659.25, 783.99].forEach((f, i) => tone(bus, f, t + .4 + i * .5, 3.2, .03, 1));
  }
  return {
    toggleMute() { // devuelve true si ahora está silenciado; hace falta un gesto del usuario para crear el audio
      if (!ctx) build();
      if (ctx.state === 'suspended') ctx.resume();
      on = !on;
      if (!on && last) last.gain.setTargetAtTime(0, ctx.currentTime, .05);
      return !on;
    },
    // devuelve los segundos que conviene esperar para animar: al volver al valle el viento debe oírse antes de que caigan las hojas
    transition(toTree) {
      if (!on) return 0;
      if (!ctx) build();
      if (ctx.state === 'suspended') ctx.resume();
      if (last) last.gain.setTargetAtTime(0, ctx.currentTime, .05); // si se encadenan, el anterior se apaga
      const bus = last = ctx.createGain(); bus.connect(mix);
      (toTree ? chimes : wind)(bus, ctx.currentTime + .05);
      return toTree ? 0 : LEAD;
    }
  };
})();
