import * as THREE from 'three';

function glow() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d'); const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#fff3bb'); g.addColorStop(.15, '#ffc05cbb'); g.addColorStop(1, '#ff751000');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function buildCandles(kind, mount) {
  const root = new THREE.Group(); const flames = new THREE.Group();
  const bronze = new THREE.MeshStandardMaterial({ color: 0x9d7436, metalness: .72, roughness: .35 });
  const wax = new THREE.MeshStandardMaterial({ color: 0xe9d9a8, roughness: .8 });
  if (mount === 'wall') {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.045, .045, .65), bronze); arm.position.set(0, .02, .3); root.add(arm);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(.14, .35, .04), bronze); plate.position.set(0, -.05, .6); root.add(plate);
  }
  const cylinder = (r, h, material, x, y) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12), material); m.position.set(x, y, 0); root.add(m); return m;
  };
  const multiple = kind === 'candelabrum';
  cylinder(multiple ? .17 : .1, .035, bronze, 0, .018);
  cylinder(.025, multiple ? .35 : .08, bronze, 0, multiple ? .19 : .06);
  const glowMap = glow();
  const tipY = multiple ? .88 : .52;
  for (const x of multiple ? [-.27, 0, .27] : [0]) {
    if (multiple && x) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(.3, .035, .035), bronze); arm.position.set(x / 2, .29, 0); root.add(arm);
      cylinder(.02, .12, bronze, x, .34);
    }
    cylinder(.07, .025, bronze, x, multiple ? .41 : .11);
    cylinder(.038, multiple ? .37 : .29, wax, x, multiple ? .61 : .27);
    cylinder(.005, .04, new THREE.MeshStandardMaterial({ color: 0x221b15 }), x, tipY - .07);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd989 }));
    flame.scale.set(.65, 2, .65); flame.position.set(x, tipY, 0); flames.add(flame);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.set(.45, .6, 1); halo.position.copy(flame.position); flames.add(halo);
  }
  const light = new THREE.PointLight(0xffbb69, multiple ? 7 : 3.5, multiple ? 5.5 : 4, 2); light.position.set(0, tipY, 0); flames.add(light);
  root.add(flames); root.userData.flames = flames; root.userData.candleLight = light; root.userData.candlePower = light.intensity;
  return root;
}

export function updateCandles(root, state) {
  if (!root.userData.flames) return;
  const intensity = state.flameIntensity ?? (state.lit === false ? 0 : 1);
  root.userData.flames.visible = intensity > 0;
  root.userData.flames.scale.y = .98 + .02 * intensity;
  root.userData.candleLight.intensity = root.userData.candlePower * intensity;
}
