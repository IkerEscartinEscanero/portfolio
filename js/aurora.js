import * as THREE from 'three';
import { sstep } from './helpers.js';

// Cortina cilíndrica alrededor de la escena: se ve desde cualquier punto de la hélice. La coordenada horizontal es el ángulo `a`
// y solo entra en senos de frecuencia entera, así no hay costura donde el ángulo salta de +π a −π.
const VS = `varying vec2 vXZ; varying float vY; void main(){ vXZ=position.xz; vY=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const FS = /* glsl */`
uniform float uT,uOp,uDim;
varying vec2 vXZ; varying float vY;
void main(){
  float a=atan(vXZ.y,vXZ.x); // por píxel: calculado en los vértices, el salto de +π a −π se interpolaría mal en un segmento
  vec3 col=vec3(0.);
  for(int k=0;k<3;k++){
    float f=float(k);
    float b=32.+f*14.+7.*sin(a*3.+uT*.05+f*2.)+4.*sin(a*8.-uT*.07+f*5.); // borde inferior ondulado de la cortina
    float h=vY-b;
    float v=smoothstep(-3.,1.5,h)*exp(-max(h,0.)/(30.+f*12.)); // sube y se disuelve
    float st=(.5+.5*sin(a*56.+3.*sin(a*5.+uT*.06+f)+uT*.15))*(.6+.4*sin(a*22.-2.*sin(a*7.-uT*.05)+f*4.)); // estrías verticales
    float rays=.65+.35*sin(a*140.+sin(a*9.+uT*.08)*4.+f*2.);                                                // rayos finos
    float br=.3+.7*smoothstep(-.3,1.,sin(a*2.+uT*.03+f*3.)+.5*sin(a*5.-uT*.04+f));                                // zonas más vivas
    float g=clamp(h/50.+f*.25,0.,1.);
    vec3 c=g<.5 ? mix(vec3(.12,.85,.5),vec3(.1,.75,.95),g*2.) : mix(vec3(.1,.75,.95),vec3(.6,.3,1.),g*2.-1.); // verde → cian → violeta
    col+=c*v*st*rays*br*.8;
  }
  gl_FragColor=vec4(col,.9*uOp*(1.-.5*uDim)); // más tenue en las paradas con libélulas
}`;

export function createAurora(valley) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const u = {uT: {value: 0}, uOp: {value: 0}, uDim: {value: 0}};
  // cilindro de radio 170 centrado en el árbol, visto desde dentro; la cámara nunca pasa de ~30 del eje
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(170, 170, 120, 128, 1, true).translate(0, 90, 0),
    new THREE.ShaderMaterial({uniforms: u, vertexShader: VS, fragmentShader: FS, side: THREE.BackSide,
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending}));
  mesh.renderOrder = -8; mesh.frustumCulled = false; mesh.visible = false; // entre el cielo (-10) y los rayos (-5)
  valley.scene.add(mesh);
  valley.addFrameHook((t, treeP) => {
    const op = sstep(.5, 1, treeP); // entra con el árbol, la luna y las hojas (que nacen pasado treeP .5)
    mesh.visible = op > 0; u.uOp.value = op; u.uDim.value = valley.fu.uDim.value;
    if (!reduced) u.uT.value = t;
  });
}
