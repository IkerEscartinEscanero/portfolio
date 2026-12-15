import * as THREE from 'three';
import {rng, clamp, petalAt} from './helpers.js';

// N pétalos; los NR primeros dejan onda al tocar el agua, como mucho una cada GAP s (los 4 huecos de onda se comparten con los clics)
// NG pétalos más solo existen en la ráfaga de viento al volver al valle: GUST_S s cruzando la pantalla entera de derecha a izquierda
const N = 160, NR = 12, GAP = 1.6, NG = 240, GUST_S = 2.6;
const VS = /* glsl */`
uniform float uTime,uProj,uOp,uW,uG; // uW: avance de la ráfaga (0..1), uG: su intensidad
attribute vec3 aB; // periodo (s), fase, aleatorio
varying float vA,vRot,vFl;
varying vec3 vC;
void main(){
  float s=aB.z, l=.5, a;
  vec3 p;
  vec4 mv;
  if(aB.x<0.){ // pétalo de la ráfaga: position son 3 azares 0..1. Se coloca respecto a la cámara (pantalla × profundidad) para llenar toda la vista, cerca y lejos
    float d=6.+34.*pow(position.z,1.3);
    float nx=(1.1+3.*position.x)-uW*(5.2+8./d);                       // entra por la derecha fuera de pantalla y sale por la izquierda; los cercanos van más deprisa
    float ny=(position.y*2.-1.)*1.15-uW*.5+.08*sin(uW*14.+aB.y*40.);
    mv=vec4(nx*d/projectionMatrix[0][0], ny*d/projectionMatrix[1][1], -d, 1.);
    a=uG*.9;
  } else {
    float c=uTime/aB.x+aB.y, n=floor(c); l=c-n;
    // misma fórmula que petalAt() en helpers.js
    p=vec3(position.x+2.5*sin(n*2.3+s*9.)+1.3*sin(l*(6.+s*4.)+s*40.)+2.*l, position.y*(1.-l),
           position.z+1.8*cos(n*1.9+s*7.)+cos(l*(5.+s*3.)+s*25.));
    p.x-=uW*uW*30.*(.4+s); // el viento los empuja a la izquierda
    mv=modelViewMatrix*vec4(p,1.);
    a=max(uOp,uG*.7)*smoothstep(0.,.08,l)*smoothstep(1.,.985,l);
  }
  float depth=-mv.z;
  gl_Position=projectionMatrix*mv;
  gl_PointSize=depth<.5?0.:min((.5+.35*s)*uProj/depth,64.);
  vA=a;
  vRot=s*6.28+uTime*(.4+s*.6)*(s>.5?1.:-1.);
  vFl=.3+.7*abs(cos(uTime*(1.+s)+s*20.)); // aleteo: el ancho se estrecha como si girara en 3D
  float h=fract(s*7.);
  vC=h<.45?vec3(.62,.45,1.):h<.8?vec3(.42,.62,1.):vec3(.86,.9,1.); // violeta, azul, blanco frío (nunca ámbar)
}`;
const FS = /* glsl */`
varying float vA,vRot,vFl;
varying vec3 vC;
void main(){
  vec2 u=gl_PointCoord*2.-1.;
  float c=cos(vRot),s=sin(vRot);
  u=mat2(c,-s,s,c)*u; u.x/=vFl;
  float w=max(.42*(1.-u.y*u.y),1e-3);
  float leaf=(1.-smoothstep(w*.3,w,abs(u.x)))*step(abs(u.y),1.);
  float a=(leaf*.6+.2*exp(-dot(u,u)*3.))*vA;
  if(a<.004) discard;
  gl_FragColor=vec4(vC*(1.+.4*leaf*(1.-abs(u.x)/w)),a);
}`;

export function createPetals(valley, water) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; // solo decoración
  const r = rng(77), g = () => r() + r() + r() - 1.5;
  const pos = new Float32Array((N + NG) * 3), dat = new Float32Array((N + NG) * 3);
  for (let i = 0; i < N; i++) {
    // volumen de la copa; los que dejan onda salen de los bordes y por delante, para que la onda no se pierda en el brillo del tronco
    pos.set(i < NR ? [(i % 2 ? 1 : -1) * (7 + r() * 7), 15 + r() * 10, r() * 7] : [clamp(g() * 18, -14, 14), 15 + r() * 10, clamp(g() * 7, -8, 8)], i * 3);
    dat.set([9 + r() * 7, r(), r()], i * 3);
  }
  // los de la ráfaga: tres azares 0..1 (posición en pantalla y profundidad, que resuelve el shader); periodo -1 = «soy de la ráfaga»
  for (let i = N; i < N + NG; i++) { pos.set([r(), r(), r()], i * 3); dat.set([-1, r(), r()], i * 3); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aB', new THREE.BufferAttribute(dat, 3));
  const u = {uTime: valley.fu.uTime, uProj: valley.fu.uProj, uOp: {value: 0}, uW: {value: 0}, uG: {value: 0}};
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({uniforms: u, vertexShader: VS, fragmentShader: FS,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending}));
  pts.frustumCulled = false; pts.visible = false;
  pts.renderOrder = -.5; // antes que las luciérnagas: su velo oscuro queda encima
  valley.scene.add(pts);

  const cyc = new Float64Array(NR).fill(Infinity), o = {};
  let last = -1e3, t0 = -1, lastT = 0, prev = 0, w = 0; // w: avance de la ráfaga, de 0 a 1 en GUST_S s desde que se pide el valle
  valley.addFrameHook((t, treeP) => {
    const dt = t - lastT; lastT = t;
    if (valley.treeTarget === 0 && prev === 1) t0 = t; else if (valley.treeTarget === 1) t0 = -1;
    prev = valley.treeTarget;
    w = t0 < 0 ? Math.max(0, w - 1.5 * dt) : clamp((t - t0) / GUST_S, 0, 1); // si se vuelve a entrar a medias, se recoge en vez de saltar
    u.uW.value = w; u.uG.value = t0 < 0 || w >= 1 ? 0 : Math.sin(Math.PI * w) ** .8; // solo sopla yendo al valle: al entrar, o ya terminada, 0 exacto
    valley.gust = u.uG.value; // valley.js gira un poco la vista con el viento
    pts.visible = treeP > .01 || u.uG.value > 0; u.uOp.value = treeP;
    for (let i = 0; i < NR; i++) {
      // pos/dat son Float32: los mismos valores que recibe el shader
      const n = Math.floor(t / dat[i * 3] + dat[i * 3 + 1]);
      if (n > cyc[i] && treeP > .5 && w < .1 && t - last > GAP) {
        petalAt(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], dat[i * 3 + 2], n - 1, 1, o);
        water.ripple(o.x, o.z); last = t;
      }
      cyc[i] = n;
    }
  });
}
