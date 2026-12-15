// Luna de modo árbol. Texturas: NASA's Scientific Visualization Studio, «CGI Moon Kit» (LROC color + LOLA elevación), ver assets/luna/CREDITS.txt
import * as THREE from 'three';
import { moonWorld } from './tour.js';
import { sstep } from './helpers.js';

const HALO = 2.6; // tamaño del quad respecto al disco lunar
const VS = `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const FS = /* glsl */`
uniform sampler2D uC,uH; uniform float uOp,uDim; uniform vec3 uL; // uL: luz en espacio de cámara (fija en el mundo)
varying vec2 vP;
void main(){
  float r=length(vP)*${HALO.toFixed(1)}; // 1 = borde de la luna
  vec2 q=vP*${HALO.toFixed(1)};
  vec3 L=normalize(uL); // luz casi de lado: fase creciente (~25 % iluminada) desde la cámara de llegada, cara iluminada hacia el árbol
  // halo azulado, más fuerte en el lado iluminado; baja en las paradas con libélulas para no taparlas
  float d=max(r-1.,0.);
  float side=.35+.65*clamp(dot(normalize(q+1e-4),normalize(L.xy))*.5+.5,0.,1.);
  vec3 col=vec3(.45,.65,1.)*(exp(-d*2.2)*.2+exp(-d*.7)*.04)*side*(1.-.5*uDim)*smoothstep(2.55,1.6,r);
  if(r<1.02){
    vec3 n=vec3(q,sqrt(max(1.-dot(q,q),0.)));
    float c=cos(.35), s=sin(.35); vec3 m=vec3(c*n.x-s*n.y,s*n.x+c*n.y,n.z); // ligera inclinación del eje
    vec2 uv=vec2(atan(m.x,m.z)/6.28318+.5, asin(clamp(m.y,-1.,1.))/3.14159+.5);
    vec3 alb=texture2D(uC,uv).rgb*vec3(.78,.9,1.08); // tinte frío
    // relieve: gradiente del mapa de elevación (muestras desplazadas, suave) sobre el plano tangente este/norte
    vec3 e=normalize(vec3(m.z,0.,-m.x)), nr=cross(m,e);
    float dh=1./512., gE=texture2D(uH,uv+vec2(dh,0.)).r-texture2D(uH,uv-vec2(dh,0.)).r, gN=texture2D(uH,uv+vec2(0.,dh)).r-texture2D(uH,uv-vec2(0.,dh)).r;
    vec3 mb=normalize(m-(gE*e+gN*nr)*6.);
    vec3 Lm=vec3(c*L.x-s*L.y,s*L.x+c*L.y,L.z); // la luz, en el mismo marco inclinado
    float lit=smoothstep(-.05,.22,dot(mb,Lm));
    vec3 moon=alb*(lit*1.1+.03); // .03 = luz cenicienta en la cara oscura
    col=mix(col,moon,smoothstep(1.,.97,r));
  }
  gl_FragColor=vec4(col*uOp,1.);
}`;

export function createMoon(valley) {
  const loader = new THREE.TextureLoader(), cam = valley.camera;
  const load = f => loader.loadAsync(f).then(t => { t.anisotropy = 4; return t; });
  // las texturas (~560 KB) no compiten con el arranque: se piden cuando la página ya ha cargado y el cargador se va
  const start = () => Promise.all([load('assets/luna/lroc_color_2k.jpg'), load('assets/luna/ldem_3_8bit.jpg')]).then(([c, h]) => {
    const u = { uC: { value: c }, uH: { value: h }, uOp: { value: 0 }, uDim: { value: 0 }, uL: { value: new THREE.Vector3() } };
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: u, vertexShader: VS, fragmentShader: FS,
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
    }));
    mesh.renderOrder = -7; mesh.frustumCulled = false; mesh.visible = false; // entre la aurora (-8) y los rayos (-5)
    valley.scene.add(mesh); // objeto fijo del mundo, como la aurora: solo se ve cuando la cámara mira hacia allí
    const born = valley.t; // si la textura tarda, la luna entra con un fundido en vez de aparecer de golpe
    let aspect = 0, world;
    valley.addFrameHook((t, treeP) => {
      const op = sstep(.5, 1, treeP) * sstep(0, 1.5, t - born); // entra con el árbol, la aurora y las hojas (que nacen pasado treeP .5)
      mesh.visible = op > 0;
      if (!mesh.visible) return;
      if (aspect !== cam.aspect) { aspect = cam.aspect; world = moonWorld(aspect); mesh.position.set(...world.pos); mesh.scale.setScalar(world.radius * HALO); } // se recoloca al cambiar la pantalla
      mesh.quaternion.copy(cam.quaternion); // el quad mira a la cámara
      u.uL.value.set(...world.light).transformDirection(cam.matrixWorldInverse.copy(cam.matrixWorld).invert());
      u.uOp.value = op; u.uDim.value = valley.fu.uDim.value;
    });
  }).catch(() => console.warn('Sin textura de la luna: no se muestra'));
  const go = () => setTimeout(start, 1200);
  document.readyState === 'complete' ? go() : addEventListener('load', go, { once: true });
}
