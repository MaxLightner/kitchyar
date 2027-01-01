import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
import {
  addRotatedRoundedHole,
  createHollowBasin,
  createSinkDeckMesh,
  createSinkFaucet,
} from '../../sinkHelpers';

/**
 * 10. Asymmetric L-wing corner 2-bowl stainless steel sink with angled ribbed
 * drainboard extending down-right (image_9ed86e40.png).
 */
export function buildSinkCornerLSteel(
  mats: HoodMaterialLibrary,
): THREE.Group {
  const root = new THREE.Group();

  // CCW outer boundary in (x, shapeY = -z)
  const outerXZ: Array<[number, number]> = [
    [-0.64, 0.08],
    [-0.36, 0.44],
    [-0.08, 0.14],
    [0.24, 0.48],
    [0.58, 0.12],
    [0.14, -0.42],
    [-0.22, -0.42],
  ];
  const deckShape = new THREE.Shape();
  outerXZ.forEach(([x, z], idx) => {
    if (idx === 0) deckShape.moveTo(x, -z);
    else deckShape.lineTo(x, -z);
  });
  deckShape.closePath();

  const rot = -Math.PI / 4;
  addRotatedRoundedHole(deckShape, -0.32, 0.08, 0.32, 0.32, 0.075, rot);
  addRotatedRoundedHole(deckShape, -0.02, -0.15, 0.32, 0.32, 0.075, rot);

  const deck = createSinkDeckMesh(deckShape, 0.014, mats.silverSteel, 0.004);
  root.add(deck);

  // Diagonal drainboard ribs extending across the right-front wing
  for (let i = 0; i < 7; i += 1) {
    const t = -0.13 + i * 0.044;
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.005, 0.018),
      mats.brushedSteel,
    );
    rib.position.set(0.26 + t * 0.7, 0.017, 0.17 - t * 0.7);
    rib.rotation.y = rot;
    root.add(rib);
  }

  // Brushed stainless steel L-faucet mounted between the two corner bowls
  const faucet = createSinkFaucet(mats, 'L-steel');
  faucet.position.set(-0.22, 0.017, -0.14);
  faucet.rotation.y = 0.65;
  root.add(faucet);

  const leftBowl = createHollowBasin({
    cx: 0,
    cz: 0,
    width: 0.32,
    depth: 0.32,
    bowlDepth: 0.2,
    cornerRadius: 0.075,
    innerMat: mats.silverSteel,
    outerMat: mats.brushedSteel,
    chromeMat: mats.chromeTrim,
    recessMat: mats.recessBlack,
    drainStyle: 'round',
    overflowWall: 'none',
  });
  leftBowl.position.set(-0.32, 0, 0.08);
  leftBowl.rotation.y = rot;

  const topBowl = createHollowBasin({
    cx: 0,
    cz: 0,
    width: 0.32,
    depth: 0.32,
    bowlDepth: 0.2,
    cornerRadius: 0.075,
    innerMat: mats.silverSteel,
    outerMat: mats.brushedSteel,
    chromeMat: mats.chromeTrim,
    recessMat: mats.recessBlack,
    drainStyle: 'round',
    overflowWall: 'none',
  });
  topBowl.position.set(-0.02, 0, -0.15);
  topBowl.rotation.y = rot;

  root.add(leftBowl, topBowl);

  return root;
}
