import * as THREE from 'three';
import { CARDS } from './cv.js';
import { ndcToScreen } from './helpers.js';
import { ORBIT } from './treegen.js';

const VS = `
uniform float uProj;
attribute float aHot,aPh,aAl;
varying float vHot,vPh,vAl;
void main(){
  vec4 mv=modelViewMatrix*vec4(position,1.);
  float depth=-mv.z;
  vHot=aHot; vPh=aPh; vAl=aAl;
  gl_Position=projectionMatrix*mv;
  gl_PointSize=depth<.5?0.:min((3.4+aHot*1.4)*uProj/depth,360.);
}`;
const FS = `
uniform float uAlpha,uTime,uPing;
varying float vHot,vPh,vAl;
void main(){
  vec2 u=gl_PointCoord*2.-1.; float r=length(u), al=uAlpha*vAl; // vAl: opacidad de esta luz (árbol × peso de su parada)
  if(r>1.) discard;
  // núcleo ámbar pequeño + aro fino (un aro se lee como «una cosa», no como una partícula más) + eco que se expande despacio
  float k=min(.85+vHot*.5,1.7), pg=fract(uTime*.45+vPh);
  float core=exp(-r*r*70.)+.3*exp(-r*r*12.);
  float ring=.8*exp(-pow((r-.4)/.045,2.));
  float ping=uPing*.55*(1.-pg)*exp(-pow((r-.4-.5*pg)/.04,2.));
  float l=clamp((core+ring+ping)*k,0.,1.)*al;
  // velo oscuro suave dentro del aro: separa la luz del tronco/copa brillante; sobre el cielo apenas se nota
  float d=.6*smoothstep(.7,.25,r)*al, a=1.-(1.-l)*(1.-d);
  if(a<.004) discard;
  vec3 c=mix(vec3(1.,.55,.08),vec3(1.,.9,.6),exp(-r*r*90.));
  gl_FragColor=vec4(c*l/a,a);
}`;

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const R = reduced ? 0 : ORBIT; // órbita (mundo); ORBIT vive en treegen.js porque el test de separación la resta

export function createFireflies(valley, onOpen) {
  const n = CARDS.length, cam = valley.camera;
  const anchors = CARDS.map(c => valley.anchors[c.id]);
  const al = new Float32Array(n), pos = new Float32Array(n * 3), hot = new Float32Array(n), glow = new Float32Array(n), flare = new Float32Array(n).fill(-1e3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aHot', new THREE.BufferAttribute(glow, 1));
  geo.setAttribute('aAl', new THREE.BufferAttribute(al, 1));
  geo.setAttribute('aPh', new THREE.BufferAttribute(Float32Array.from(CARDS, (c, i) => i * .37 % 1), 1)); // desfase del eco por luz
  const u = { uProj: valley.fu.uProj, uTime: valley.fu.uTime, uAlpha: { value: 1 }, uPing: { value: reduced ? 0 : 1 } };
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: u, vertexShader: VS, fragmentShader: FS,
    transparent: true, depthWrite: false, depthTest: false // mezcla normal: el oro tapa el azul del árbol en vez de sumarse a blanco
  }));
  pts.frustumCulled = false;
  valley.scene.add(pts);

  const root = document.getElementById('lights');
  const btns = CARDS.map(c => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'light'; b.dataset.id = c.id; b.setAttribute('aria-label', c.label);
    b.hidden = true;
    const tip = document.createElement('span');
    tip.className = 'tip'; tip.setAttribute('aria-hidden', 'true'); tip.textContent = c.label;
    b.append(tip);
    root.append(b);
    return b;
  });

  let target = -1; // índice de la luz activa
  const setHot = id => { target = id == null ? -1 : CARDS.findIndex(c => c.id === id); };
  const keepTipOnScreen = (b) => {
    const tip = b.firstChild; tip.style.setProperty('--dx', '0px');
    const r = tip.getBoundingClientRect(), m = 8;
    tip.style.setProperty('--dx', (r.left < m ? m - r.left : r.right > innerWidth - m ? innerWidth - m - r.right : 0) + 'px');
  };
  btns.forEach((b, i) => {
    const id = CARDS[i].id, on = () => { setHot(id); keepTipOnScreen(b); };
    b.addEventListener('pointerenter', on); b.addEventListener('focus', on);
    // al salir solo se apaga esta luz si es la activa; si otra luz tiene el foco, vuelve a ser la activa
    b.addEventListener('pointerleave', () => { if (target === i) setHot(root.contains(document.activeElement) ? document.activeElement.dataset.id : null); });
    b.addEventListener('blur', () => { if (target === i && !b.matches(':hover')) setHot(null); });
    b.addEventListener('click', () => {
      flare[i] = valley.t; // la luz estalla
      const r = b.getBoundingClientRect();
      onOpen(id, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    });
  });

  const v = new THREE.Vector3(), s = {}, lx = new Float32Array(n).fill(-1e9), ly = new Float32Array(n).fill(-1e9);
  const gone = new Array(n).fill(true);
  let inert = true;
  valley.addFrameHook((t, treeP) => {
    const live = treeP > .95;
    if (live === inert) root.inert = inert = !live;
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    const w = innerWidth, h = innerHeight;
    for (let i = 0; i < n; i++) {
      // con ruta: anclas de ruta.json y cada luz solo existe en su parada; sin ruta, anclas de treegen y todas visibles
      const ra = valley.route?.anchors?.[CARDS[i].id], a = anchors[i], p = i * 1.7;
      const wp = valley.route ? valley.stopW[CARDS[i].parada] : 1; // peso de su parada
      al[i] = treeP * wp;
      v.set((ra ? ra[0] : a.x) + R * Math.sin(t * .35 + p), (ra ? ra[1] : a.y) + R * .7 * Math.cos(t * .47 + p * 1.9), (ra ? ra[2] : a.z) + R * .5 * Math.sin(t * .29 + p * 2.3));
      pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
      hot[i] += ((i === target ? 1 : 0) - hot[i]) * .12;
      const age = t - flare[i]; // estallido al pulsar (~.6 s); con movimiento reducido, un destello fijo breve y sin pulso
      glow[i] = hot[i] + (reduced ? (age < .3) * 1.2 : 1.6 * Math.exp(-age * 6) + .22 * Math.sin(t * 1.6 + p * 2.1));
      v.applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
      ndcToScreen(v.x, v.y, v.z, w, h, s);
      const hide = treeP < .01 || !s.visible || wp < .5; // oculto = ni se ve, ni se pulsa, ni se enfoca con Tab
      if (hide !== gone[i]) btns[i].hidden = gone[i] = hide;
      if (hide) continue;
      const x = Math.round(s.x), y = Math.round(s.y);
      if (x !== lx[i] || y !== ly[i]) { lx[i] = x; ly[i] = y; btns[i].style.transform = `translate(${x}px,${y}px)`; }
    }
    geo.attributes.position.needsUpdate = geo.attributes.aHot.needsUpdate = geo.attributes.aAl.needsUpdate = true;
  });
  return { setHot };
}
