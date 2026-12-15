import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {rng, clamp, sstep} from './helpers.js';
import {makeTree, TREE_SEED} from './treegen.js';
import {scrollToRoute, stopWeights, poseAt, skyLift} from './tour.js';
import {FLOWER_VS, FLOWER_FS, DUST_VS, DUST_FS, SKY_VS, SKY_FS, RAY_VS, RAY_FS, POST_FS} from './shaders.js';

const COVER_DIM = .45; // cuánto se atenúan las flores en la portada (0 = brillo original); sube si aún cuesta leer el texto
const TREE_LOOK = new THREE.Vector3(0, 9, 0); // tree-view camera sits at (0, 4, rt) looking here
const POSE_P = new THREE.Vector3(), POSE_T = new THREE.Vector3(); // temporales de la pose de la ruta

/* ---------- the Valley ---------- */
export class Valley {
  constructor(container, onLoaded, onIntroDone) {
    this.onLoaded = onLoaded; this.onIntroDone = onIntroDone;
    this.mount = container.querySelector('.js-canvas-container') || container;
    const W = innerWidth, H = innerHeight;
    this.renderer = new THREE.WebGLRenderer({antialias: false, powerPreference: 'high-performance'});
    this.pr = Math.min(devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pr);
    this.renderer.setSize(W, H);
    this.mount.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, W / H, .1, 600);
    this.scene.add(this.camera);

    this.buildPath();
    this.buildSky();
    this.buildFlowers();
    this.buildDust();
    this.buildRays();
    this.buildPost(W, H);

    // state
    this.s = 0; this.scrollT = 0; this.scrollC = 0;
    this.timeScale = 1; this.disperse = 0; this.hoverTarget = 0;
    this.speed = 0; this.mouse = new THREE.Vector2(9, 9); this.mouseT = new THREE.Vector2(0, 0);
    this.mouseSeen = false; this.tilt = new THREE.Vector2();
    this.treeP = 0; this.treeTarget = 0; this.gust = 0; this.frameHooks = [];
    // recorrido del árbol con scroll: tourT = objetivo (0..1), tourC = suavizado; stopW = peso de cada parada (para las luces)
    this.route = null; this.tourT = 0; this.tourC = 0; this.stopW = {raices: 0, tronco: 0, copa: 0, cielo: 0, proyectos: 0, final: 0};
    this.treeRate = matchMedia('(prefers-reduced-motion: reduce)').matches ? 12 : 1.1;
    this.t = 0; this.intro = 0; this.introHold = true; this.frames = 0; this.introDone = false; // introHold: main.js la suelta al irse el cargador
    this.clock = new THREE.Clock();

    this.bindInput();
    addEventListener('resize', () => this.resize());
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /* camera path: closed loop winding through the valley */
  buildPath() {
    const pts = [], N = 16;
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2;
      const R = 72 + 16 * Math.sin(3 * a + .6);
      pts.push(new THREE.Vector3(Math.cos(a) * R * 1.15, 4 + 2.4 * Math.sin(2 * a + 1) + 1.3 * Math.sin(5 * a), Math.sin(a) * R));
    }
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', .5);
    this.L = this.curve.getLength();
  }

  buildSky() {
    const m = new THREE.ShaderMaterial({vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false});
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), m);
    this.sky.renderOrder = -10; this.scene.add(this.sky);
  }

  /* thousands of point-sprite flowers + leaves scattered over a terrain map */
  buildFlowers() {
    const rand = rng(20240611), NF = 38000, NL = 30000, N = NF + NL;
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), dat = new Float32Array(N * 4), dir = new Float32Array(N * 3);
    const PAL = ['#ff4fa3', '#5ad7ff', '#ffb347', '#a98bff', '#d9c9a6', '#7dffb0'].map(c => new THREE.Color(c));
    const LEAF = ['#1d8f86', '#2fbf9a', '#3f9d6a', '#186b78'].map(c => new THREE.Color(c));
    const up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Color();
    const ground = (x, z, py, d) => py - 2.1 + .012 * d * d + .9 * Math.sin(x * .11 + 1.3) * Math.cos(z * .09) + .35 * Math.sin(x * .37 + z * .29);
    let i = 0;
    const place = (isLeaf) => {
      for (let tries = 0; tries < 40; tries++) {
        const u = rand(), s = u * this.L;
        const c = this.curve.getPointAt(u), T = this.curve.getTangentAt(u);
        const Nn = new THREE.Vector3().crossVectors(up, T).setY(0).normalize();
        const sigma = isLeaf ? 21 : 15;
        let d = (rand() + rand() + rand() - 1.5) * 2 * sigma;
        d = Math.sign(d || 1) * (.9 + Math.abs(d)); d = clamp(d, -48, 48);
        const x = c.x + Nn.x * d, z = c.z + Nn.z * d;
        const n = Math.sin(s * .07 + d * .13) + Math.sin(s * .031 - d * .09 + 2.);
        if (!isLeaf && rand() > .2 + .8 * sstep(-1.1, 1.1, n)) continue;
        const gy = ground(x, z, c.y, d);
        const k = i * 3, kk = i * 4;
        if (isLeaf) {
          pos.set([x, gy + rand() * .35, z], k);
          tmp.copy(LEAF[(rand() * LEAF.length) | 0]).multiplyScalar(.45 + rand() * .55);
          dat.set([.4 + rand() * .55, rand(), 1, rand()], kk);
        } else {
          pos.set([x, gy + .12 + Math.pow(rand(), 1.6) * 1.35, z], k);
          const idx = rand() < .72 ? ((n + 2) / 4 * 6 + (s * .013 % 3)) | 0 : (rand() * 6) | 0;
          tmp.copy(PAL[((idx % 6) + 6) % 6]).multiplyScalar(.85 + rand() * .55);
          dat.set([.3 + rand() * .45, rand(), 0, rand()], kk);
        }
        col.set([tmp.r, tmp.g, tmp.b], k);
        const dx = rand() * 2 - 1, dz = rand() * 2 - 1, dd = Math.hypot(dx, dz) || 1;
        dir.set([dx / dd * (.5 + rand()), (rand() - .3) * .8, dz / dd * (.5 + rand())], k);
        i++; return;
      }
      // fallback so the count stays exact
      pos.set([0, -999, 0], i * 3); dat.set([0, 0, isLeaf ? 1 : 0, 0], i * 4); i++;
    };
    for (let k = 0; k < NF; k++) place(false);
    for (let k = 0; k < NL; k++) place(true);

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aData', new THREE.BufferAttribute(dat, 4));
    g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
    const tree = makeTree(N, NF, TREE_SEED);
    g.setAttribute('aTree', new THREE.BufferAttribute(tree.pos, 3));
    this.anchors = Object.fromEntries(Object.entries(tree.anchors).map(([k, v]) => [k, new THREE.Vector3(...v)]));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.fu = {
      uTime: {value: 0}, uProj: {value: 1}, uDisperse: {value: 0}, uAspect: {value: 1}, uIntro: {value: 0},
      uTree: {value: 0}, uMirror: {value: 0}, uDim: {value: 0}, uCover: {value: 0}, // uDim: 0 = brillo original, 1 = atenuado (cámara en una parada con luces)
      uMouse: {value: new THREE.Vector2(9, 9)}, uCam: {value: new THREE.Vector3()}
    };
    const m = new THREE.ShaderMaterial({
      uniforms: this.fu, vertexShader: FLOWER_VS, fragmentShader: FLOWER_FS,
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
    });
    this.flowers = new THREE.Points(g, m); this.flowers.frustumCulled = false;
    this.scene.add(this.flowers);
  }

  buildDust() {
    const r = rng(7), N = 700, p = new Float32Array(N * 3), s = new Float32Array(N);
    for (let i = 0; i < N; i++) { p.set([r() * 60, r() * 26, r() * 60], i * 3); s[i] = r(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    this.du = {uCam: {value: new THREE.Vector3()}, uBox: {value: new THREE.Vector3(60, 26, 60)}, uTime: {value: 0}, uProj: {value: 1}};
    this.dust = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.du, vertexShader: DUST_VS, fragmentShader: DUST_FS,
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending
    }));
    this.dust.frustumCulled = false; this.scene.add(this.dust);
  }

  /* light-ray sprites, children of the camera so they hang in the sky ahead */
  buildRays() {
    this.rayU = [];
    const r = rng(33);
    for (let i = 0; i < 7; i++) {
      const u = {uOp: {value: .07 + r() * .06}, uTime: {value: 0}, uSeed: {value: r()}};
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3 + r() * 5, 70), new THREE.ShaderMaterial({
        uniforms: u, vertexShader: RAY_VS, fragmentShader: RAY_FS,
        transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
      }));
      m.position.set((i - 3) * 9 + (r() - .5) * 6, 18 + r() * 8, -38 - r() * 20);
      m.rotation.z = -.35 + (r() - .5) * .2;
      m.renderOrder = -5;
      this.camera.add(m); this.rayU.push(u);
    }
  }

  buildPost(W, H) {
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(this.pr);
    this.composer.setSize(W, H);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(W, H), .7, .7, .3);
    this.composer.addPass(this.bloom);
    this.pu = {uTime: {value: 0}, uVig: {value: 0}, uSplit: {value: 0}, uRes: {value: new THREE.Vector2(W, H)}, tDiffuse: {value: null}};
    this.post = new ShaderPass({uniforms: this.pu, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: POST_FS});
    this.composer.addPass(this.post);
  }

  bindInput() {
    addEventListener('wheel', e => { if (this.treeTarget) return this.tourMove(clamp(e.deltaY, -300, 300) * .0006); if (this.hoverTarget) return; this.scrollT += clamp(e.deltaY, -300, 300) * .03; this.scrollT = clamp(this.scrollT, this.scrollC - 60, this.scrollC + 60); }, {passive: true});
    let ty = null;
    addEventListener('touchstart', e => { ty = e.touches[0].clientY; }, {passive: true});
    addEventListener('touchmove', e => {
      const y = e.touches[0].clientY;
      if (ty !== null && this.treeTarget) this.tourMove((ty - y) * .0012);
      else if (ty !== null && !this.hoverTarget) this.scrollT += (ty - y) * .0015 * 20;
      ty = y;
      this.scrollT = clamp(this.scrollT, this.scrollC - 60, this.scrollC + 60);
    }, {passive: true});
    addEventListener('touchend', () => { ty = null; });
    // teclado: flechas y AvPág/RePág suben y bajan; Inicio/Fin van al principio y al final (Espacio e Intro se quedan para los botones)
    addEventListener('keydown', e => {
      if (!this.treeTarget || e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
      const step = {ArrowDown: .08, PageDown: .08, ArrowUp: -.08, PageUp: -.08}[e.key];
      const moved = step !== undefined ? this.tourMove(step) : e.key === 'Home' ? this.tourMove(-1) : e.key === 'End' ? this.tourMove(1) : false;
      if (moved) e.preventDefault();
    });
    addEventListener('pointermove', e => {
      this.mouseT.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight * 2 - 1));
      if (!this.mouseSeen) { this.mouse.copy(this.mouseT); this.mouseSeen = true; }
    });
    document.addEventListener('pointerleave', () => { this.mouseSeen = false; this.mouse.set(9, 9); });
  }

  resize() {
    const W = innerWidth, H = innerHeight;
    this.renderer.setSize(W, H); this.composer.setSize(W, H);
    this.camera.aspect = W / H; this.camera.updateProjectionMatrix();
    this.pu.uRes.value.set(W, H);
  }

  startHoverTransition() { if (this.treeTarget) return; this.hoverTarget = 1; }
  stopHoverTransition() { this.hoverTarget = 0; }
  // the tree owns the dispersal (uDisperse = max(hover, treeP)), so hover state is simply cleared
  setTree(on) { this.treeTarget = on ? 1 : 0; this.hoverTarget = 0; if (on) this.tourT = this.tourC = 0; } // al entrar se empieza arriba del todo; al salir la cámara se queda y se funde con la pose del valle
  setRoute(json) { this.route = json?.samples?.length > 1 && json.stops ? json : null; }
  // mueve el progreso del recorrido; solo con el árbol completo, ruta cargada y sin tarjeta abierta. Devuelve si lo movió.
  tourMove(dq) {
    if (!this.route || this.treeP < .95 || document.querySelector('dialog[open]')) return false;
    this.tourT = clamp(this.tourT + dq, 0, 1);
    return true;
  }
  tourGo(q) { return this.tourMove(q - this.tourT); } // salta a una posición del recorrido (la cámara viaja suavizada); mismas protecciones que tourMove
  addFrameHook(fn) { this.frameHooks.push(fn); }

  frame() {
    const dt = Math.min(this.clock.getDelta(), .05);
    this.t += dt;
    const k = (r) => 1 - Math.exp(-dt * r);

    this.timeScale += ((this.hoverTarget || this.treeTarget ? 0 : 1) - this.timeScale) * k(2.4);
    this.disperse += (this.hoverTarget - this.disperse) * k(1.5);
    this.treeP += (this.treeTarget - this.treeP) * k(this.treeRate);
    if (Math.abs(this.treeTarget - this.treeP) < 1e-4) this.treeP = this.treeTarget; // snap: exact 0/1 for gates like treeP > .01
    const prevC = this.scrollC;
    this.scrollC += (this.scrollT - this.scrollC) * k(3.5);
    const ds = (1.7 * dt + (this.scrollC - prevC)) * this.timeScale;
    this.s += ds;
    this.speed += (Math.abs(ds) / Math.max(dt, 1e-4) - this.speed) * k(3);

    this.mouse.x += (this.mouseT.x - this.mouse.x) * (this.mouseSeen ? k(10) : 1);
    this.mouse.y += (this.mouseT.y - this.mouse.y) * (this.mouseSeen ? k(10) : 1);
    this.tilt.x += ((this.mouseSeen ? this.mouseT.x : 0) - this.tilt.x) * k(2);
    this.tilt.y += ((this.mouseSeen ? this.mouseT.y : 0) - this.tilt.y) * k(2);

    // camera along the baked path
    const u = (((this.s / this.L) % 1) + 1) % 1;
    const p = this.curve.getPointAt(u), ahead = this.curve.getPointAt((u + 8 / this.L) % 1);
    p.y += Math.sin(this.t * .7) * .06;
    // blend to the tree pose around the trunk axis (cylindrical, so the camera never cuts through the tree)
    const ec = sstep(0, 1, this.treeP);
    if (ec > 0) {
      // pull back in portrait so the whole crown + the water in front fit (fov 62)
      const rt = Math.max(29, 29.5 * innerHeight / innerWidth);
      const a0 = Math.atan2(p.z, p.x), r0 = Math.hypot(p.x, p.z);
      let da = Math.PI / 2 - a0; da -= Math.PI * 2 * Math.round(da / (Math.PI * 2));
      const a = a0 + da * ec, r = r0 + (rt - r0) * ec;
      p.set(Math.cos(a) * r, p.y + (4 - p.y) * ec, Math.sin(a) * r);
      ahead.lerp(TREE_LOOK, sstep(0, .35, this.treeP)); // the gaze turns to the tree before the camera arrives, so the swirl stays in frame
    }
    this.tourC += (this.tourT - this.tourC) * k(this.treeRate > 5 ? 12 : 3);
    if (this.route) {
      this.stopW = stopWeights(this.tourC);
      const wr = sstep(.6, 1, this.treeP); // la ruta toma el mando al llegar el árbol y lo suelta al volver al valle
      if (wr > 0) {
        const f = Math.max(29, 29.5 * innerHeight / innerWidth) / 29; // en vertical la ruta se aleja, como la cámara del árbol
        const pose = poseAt(this.route, scrollToRoute(this.tourC, this.route), f);
        p.lerp(POSE_P.set(...pose.p), wr); ahead.lerp(POSE_T.set(...pose.t), wr);
        ahead.y += skyLift(this.tourC) * wr; // en la parada del cielo la mirada sube hacia las constelaciones
      }
    }
    this.camera.position.copy(p);
    this.camera.lookAt(ahead);
    const tl = 1 - ec * .6; // softer tilt in the tree view so the crown stays framed (exactly 1 in the valley)
    this.camera.rotateY(-this.tilt.x * .11 * tl + this.gust * .05); // la ráfaga de pétalos (petals.js) arrastra la vista un poco a la izquierda
    this.camera.rotateX(this.tilt.y * .07 * tl);
    this.camera.updateMatrixWorld();
    this.sky.position.copy(this.camera.position);

    // intro
    if (!this.introHold) this.intro = Math.min(1, this.intro + dt / 3.2);
    const intro = sstep(0, 1, this.intro);
    const proj = this.camera.projectionMatrix.elements[5] * .5 * innerHeight * this.pr;
    const f = this.fu;
    f.uTime.value = this.t; f.uProj.value = proj; f.uDisperse.value = sstep(0, 1, Math.max(this.disperse, this.treeP));
    f.uTree.value = this.treeP;
    f.uCover.value = COVER_DIM * (1 - this.treeP);
    f.uDim.value = this.route ? Math.max(this.stopW.raices, this.stopW.tronco, this.stopW.copa, this.stopW.cielo, this.stopW.proyectos) : 1; // sin ruta todas las luces están a la vez: atenuado fijo
    f.uAspect.value = innerWidth / innerHeight; f.uIntro.value = intro;
    f.uMouse.value.copy(this.mouse); f.uCam.value.copy(this.camera.position);
    this.du.uCam.value.copy(this.camera.position); this.du.uTime.value = this.t; this.du.uProj.value = proj;
    this.rayU.forEach(r => r.uTime.value = this.t);
    this.pu.uTime.value = this.t;
    this.pu.uVig.value = clamp(this.speed / 10, 0, 1);
    this.pu.uSplit.value = clamp(this.speed / 10, 0, 1);

    // hooks run here, not after render(), so they can still update the scene in this same frame
    for (const fn of this.frameHooks) fn(this.t, this.treeP);
    this.composer.render();

    if (++this.frames === 3) this.onLoaded && this.onLoaded();
    if (this.intro > 1.4 / 3.2) this.onIntroDone && this.onIntroDone(); // called every frame after the intro
  }
}
