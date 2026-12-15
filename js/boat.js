import * as THREE from 'three';
import { boatPose, boatAlpha } from './tour.js';
import { sstep } from './helpers.js';

// Silueta plana de una barca con una persona que la empuja con una pértiga. Unidades: eslora ≈ 7,4 (proa en +x, línea de flotación en y=0).
function silhouette() {
  const hull = new THREE.Shape();
  hull.moveTo(-3.6, .62);
  hull.quadraticCurveTo(-3.3, .08, -2.5, 0);
  hull.lineTo(2.3, 0);
  hull.quadraticCurveTo(3.3, .12, 3.9, .95);   // proa que sube
  hull.quadraticCurveTo(2., .42, 0, .4);       // borda
  hull.quadraticCurveTo(-1.8, .4, -3.6, .62);
  const body = new THREE.Shape();              // persona de pie a popa, un poco inclinada hacia la pértiga
  body.moveTo(-2.25, .4); body.lineTo(-1.8, .4); body.lineTo(-1.62, 1.6); body.lineTo(-1.85, 1.9); body.lineTo(-2.15, 1.85); body.lineTo(-2.3, 1.2);
  const head = new THREE.Shape(); head.absarc(-1.93, 2.08, .2, 0, Math.PI * 2);
  const hat = new THREE.Shape();               // sombrero cónico
  hat.moveTo(-2.45, 2.2); hat.lineTo(-1.4, 2.2); hat.lineTo(-1.93, 2.72);
  const pole = new THREE.Shape();              // pértiga que baja hasta el agua
  pole.moveTo(-1.72, 1.45); pole.lineTo(-1.62, 1.38); pole.lineTo(1.5, -.62); pole.lineTo(1.4, -.7);
  return new THREE.ShapeGeometry([hull, body, head, hat, pole], 12);
}

export function createBoat(valley) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, cam = valley.camera, K = 2.4;
  const geo = silhouette();
  const mat = (o) => new THREE.MeshBasicMaterial({ color: new THREE.Color(.01, .015, .03), transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const ship = new THREE.Mesh(geo, mat()), refl = new THREE.Mesh(geo, mat());
  refl.scale.y = -1; // reflejo invertido sobre el agua (y=0)
  const g = new THREE.Group(); g.add(ship, refl);
  ship.renderOrder = refl.renderOrder = -.5; // después del agua (-1), antes de las partículas (0). Ojo: el renderOrder de un Group es orden de grupo y la mandaría la primera
  g.visible = false; g.frustumCulled = false; valley.scene.add(g);
  let aspect = 0, alpha = 0;
  valley.addFrameHook((t, treeP) => {
    const op = sstep(.5, 1, treeP); // entra con el árbol, la aurora, la luna y las hojas
    g.visible = op > 0;
    if (!g.visible) return;
    if (aspect !== cam.aspect) { aspect = cam.aspect; alpha = boatAlpha(aspect); } // cruza bajo la luna vista desde la llegada
    const b = boatPose(reduced ? 0 : t, alpha);
    g.position.set(b.x, b.bob, b.z);
    g.rotation.y = Math.atan2(cam.position.x - b.x, cam.position.z - b.z); // siempre de perfil hacia la cámara
    g.scale.set(b.dir * K, K, K);
    ship.material.opacity = op; refl.material.opacity = op * .3;
  });
}
