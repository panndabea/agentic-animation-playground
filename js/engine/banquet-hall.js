import * as THREE from 'three';
import { HALL_PARTS } from '../core/banquet-hall.js';

function masonry() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'); g.fillStyle = '#242732'; g.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) for (let col = -1; col < 5; col++) {
    const n = Math.sin(row * 31 + col * 73) * .5 + .5;
    const tone = Math.round(63 + n * 27);
    g.fillStyle = `rgb(${tone + 8},${tone + 6},${tone + 3})`;
    g.fillRect(col * 128 + (row % 2) * 64 + 2, row * 64 + 2, 124, 60);
    g.strokeStyle = '#ffffff10'; g.strokeRect(col * 128 + (row % 2) * 64 + 4, row * 64 + 4, 120, 55);
  }
  const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(3, 3);
  return texture;
}

export function buildBanquetHall() {
  const root = new THREE.Group(); root.name = 'banquet-hall';
  const stone = new THREE.MeshStandardMaterial({ color: 0xb9b1a4, map: masonry(), roughness: .97 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x241811, roughness: .8 });
  const floor = new THREE.MeshStandardMaterial({ color: 0x76716c, map: stone.map, roughness: .86 });
  for (const part of HALL_PARTS) {
    let mesh;
    if (part.material === 'cutaway') {
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(part.size[0], part.size[1]), stone); mesh.rotation.y = Math.PI;
    } else mesh = new THREE.Mesh(new THREE.BoxGeometry(...part.size), part.material === 'floor' ? floor : part.material === 'wood' ? wood : stone);
    mesh.name = part.id; mesh.position.fromArray(part.position); mesh.castShadow = part.material !== 'floor'; mesh.receiveShadow = true;
    root.add(mesh);
  }
  // Pointed windows, with moonlit panes and raised stone reveals.
  for (const x of [-4.5, -1.5, 1.5, 4.5]) {
    const shape = new THREE.Shape(); shape.moveTo(-.6, 0); shape.lineTo(.6, 0); shape.lineTo(.6, 2.15); shape.lineTo(0, 2.9); shape.lineTo(-.6, 2.15); shape.closePath();
    const pane = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0x466388 }));
    pane.position.set(x, 2.2, -5.77); root.add(pane);
    const arch = new THREE.Line(new THREE.BufferGeometry().setFromPoints(shape.getPoints().map((p) => new THREE.Vector3(p.x, p.y, .025))), new THREE.LineBasicMaterial({ color: 0xb8a991 }));
    pane.add(arch);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(.045, 2.6, .08), stone); mullion.position.set(x, 3.5, -5.7); root.add(mullion);
  }
  // Cloth and rug are dressing; the original play specifies only the state room.
  const cloth = new THREE.MeshStandardMaterial({ color: 0x641d2c, roughness: 1, side: THREE.DoubleSide });
  for (const x of [-6, 0, 6]) {
    const shape = new THREE.Shape(); shape.moveTo(-.5, 0); shape.lineTo(0, -.35); shape.lineTo(.5, 0); shape.lineTo(.5, 2.8); shape.lineTo(-.5, 2.8); shape.closePath();
    const banner = new THREE.Mesh(new THREE.ShapeGeometry(shape), cloth); banner.position.set(x, 1.8, -5.73); root.add(banner);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1.35, 8), wood); rod.rotation.z = Math.PI / 2; rod.position.set(x, 4.65, -5.65); root.add(rod);
  }
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 3.9), cloth); rug.rotation.x = -Math.PI / 2; rug.position.y = .008; rug.receiveShadow = true; root.add(rug);
  // Stone portal, open onto the dark corridor; no decorative collider is hidden here.
  const portal = new THREE.Mesh(new THREE.BoxGeometry(.12, .15, 2.2), stone); portal.position.set(-6.72, 3.18, 3.4); root.add(portal);
  for (const z of [2.4, 4.4]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(.16, 3.2, .15), stone); post.position.set(-6.72, 1.6, z); root.add(post);
  }
  const fire = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.35), new THREE.MeshBasicMaterial({ color: 0x381509 }));
  fire.rotation.y = -Math.PI / 2; fire.position.set(6.7, .85, -1); root.add(fire);
  for (let i = 0; i < 7; i++) {
    const ember = new THREE.Mesh(new THREE.ConeGeometry(.12, .35 + (i % 3) * .13, 5), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffaa37 : 0xea5320 }));
    ember.position.set(6.45, .35, -1.65 + i * .2); root.add(ember);
  }
  const hearthLight = new THREE.PointLight(0xff8a3c, 9, 8, 2); hearthLight.position.set(5.9, 1, -1); root.add(hearthLight);
  root.userData.hall = true;
  return root;
}
