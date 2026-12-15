import * as THREE from 'three';
import {FLOWER_VS, FLOWER_FS} from './shaders.js';
import {moonWorld} from './tour.js';
import {sstep} from './helpers.js';

const N = 4, LIFE = 3.5;
const WATER_VS = /* glsl */`
varying vec2 vP;
void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const WATER_FS = /* glsl */`
uniform float uOp,uT,uMove,uMoonOp;
uniform vec3 uCam,uMoon; // cámara y luna (mundo): el camino de la luna es artístico, no un reflejo físico
uniform vec3 uRip[${N}]; // x, z, age in seconds (<0 or >LIFE = free)
varying vec2 vP;
void main(){
  float r=length(vP);
  float rw=r+.7*sin(vP.x*.23+uT*.2)+.5*sin(vP.y*.31-uT*.15); // slightly irregular rings
  float ring=pow(max(.5+.5*sin(rw*1.25-uT*.9),0.),5.);
  float fade=exp(-r*.055)*smoothstep(1.,4.,r);
  float glow=exp(-r*r*.012)*.5; // soft pool under the trunk
  float I=ring*fade*.9+glow+ring*.1*exp(-r*.02);
  for(int i=0;i<${N};i++){
    float a=uRip[i].z;
    if(a<0.||a>${LIFE.toFixed(1)}) continue;
    float d=length(vP-uRip[i].xy);
    float rad=mix(2.5,2.5+a*7.,uMove);
    float w=mix(2.2,.8,uMove);
    float k=1.-a/${LIFE.toFixed(1)};
    float q=(d-rad)/w;
    I+=exp(-q*q)*k*k*1.4;
  }
  // camino de la luna: columna de destellos en el acimut de la luna visto desde la cámara; chispea con la distancia y la onda
  vec2 c=vP-uCam.xz, m=uMoon.xz-uCam.xz;
  float d=length(c), ang=acos(clamp(dot(normalize(c+1e-4),normalize(m)),-1.,1.));
  float spark=pow(.5+.5*sin(d*1.1-uT*1.2+sin(vP.x*.7)*2.),3.);
  float lat=d*sin(ang), sig=1.+.03*d; // ancho en el agua: se abre hacia el espectador
  float path=exp(-lat*lat/(sig*sig))*step(0.,dot(c,m))*smoothstep(3.,16.,d)*exp(-d*.005)*(1.-smoothstep(120.,190.,r))*(.08+.92*spark);
  gl_FragColor=vec4(vec3(.12,.45,1.)*1.3*I*uOp+vec3(.6,.75,1.)*path*1.1*uMoonOp,1.);
}`;

export function createWater(valley) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rip = Array.from({length: N}, () => new THREE.Vector3(0, 0, -1)), start = new Array(N).fill(-1e3);
  const u = {uOp: {value: 0}, uT: {value: 0}, uMove: {value: reduced ? 0 : 1}, uRip: {value: rip},
    uMoonOp: {value: 0}, uCam: {value: valley.camera.position}, uMoon: {value: new THREE.Vector3()}};
  let aspect = 0;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({uniforms: u, vertexShader: WATER_VS, fragmentShader: WATER_FS,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending}));
  plane.renderOrder = -1; plane.frustumCulled = false; plane.visible = false;

  // same uniform value objects as the flowers, so every update propagates
  const mirror = new THREE.Points(valley.flowers.geometry, new THREE.ShaderMaterial({
    uniforms: {...valley.fu, uMirror: {value: 1}}, vertexShader: FLOWER_VS, fragmentShader: FLOWER_FS,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending}));
  mirror.frustumCulled = false; mirror.visible = false;
  valley.scene.add(plane, mirror);

  valley.addFrameHook((t, treeP) => {
    plane.visible = mirror.visible = treeP > .01;
    u.uOp.value = treeP * (1 - .5 * valley.fu.uDim.value); // en las paradas con luces el agua baja a la mitad: a pleno brillo tapaba las raíces
    u.uT.value = reduced ? 0 : t;
    if (aspect !== valley.camera.aspect) { aspect = valley.camera.aspect; u.uMoon.value.set(...moonWorld(aspect).pos); } // la luna se recoloca si cambia la pantalla
    u.uMoonOp.value = sstep(.5, 1, treeP) * (1 - .5 * valley.fu.uDim.value);
    for (let i = 0; i < N; i++) rip[i].z = t - start[i];
  });

  return {
    ripple(x, z) {
      let k = 0; // oldest (or free) slot
      for (let i = 1; i < N; i++) if (start[i] < start[k]) k = i;
      start[k] = valley.t; rip[k].set(x, z, 0);
    }
  };
}
