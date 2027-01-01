import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
import {
  addRotatedRoundedHole,
  createHollowBasin,
  createSinkDeckMesh,
  createSinkFaucet,
} from '../../sinkHelpers';

/**
 * 9. Symmetric V-shaped corner 2-bowl stainless steel sink with fanned central rear
 * chevron drainboard ribs (image_948ca537.png).
 */
export function buildSinkCornerVSteel(
  mats: HoodMaterialLibrary,
): THREE.Group {
  const root = new THREE.Group();

  // CCW outer boundary in (x, shapeY = -z)
  const outerXZ: Array<[number, number]> = [
    [-0.58, 0.04],
    [-0.29, 0.42],
    [0.0, 0.14],
    [0.29, 0.42],
    [0.58, 0.04],
    [0.24, -0.44],
    [-0.24, -0.44],
  ];
  const deckShape = new THREE.Shape();
  outerXZ.forEach(([x, z], idx) => {
    if (idx === 0) deckShape.moveTo(x, -z);
    else deckShape.lineTo(x, -z);
  });
  deckShape.closePath();

  const bowlW = 0.34;
  const bowlD = 0.33;
  const rotL = -Math.PI / 4;
  const rotR = Math.PI / 4;

  addRotatedRoundedHole(deckShape, -0.27, 0.05, bowlW, bowlD, 0.075, rotL);
  addRotatedRoundedHole(deckShape, 0.27, 0.05, bowlW, bowlD, 0.075, rotR);

  const deck = createSinkDeckMesh(deckShape, 0.014, mats.silverSteel, 0.004);
  root.add(deck);

  // Rear chevron V-ribs across central triangular drainboard
  for (let i = 0; i < 6; i += 1) {
    const zPos = -0.39 + i * 0.036;
    const span = 0.17 + i * 0.018;
    const leftRib = new THREE.Mesh(
      new THREE.BoxGeometry(span, 0.005, 0.013),
      mats.brushedSteel,
    );
    leftRib.position.set(-span * 0.45, 0.017, zPos + span * 0.25);
    leftRib.rotation.y = Math.PI / 4;

    const rightRib = new THREE.Mesh(
      new THREE.BoxGeometry(span, 0.005, 0.013),
      mats.brushedSteel,
    );
    rightRib.position.set(span * 0.45, 0.017, zPos + span * 0.25);
    rightRib.rotation.y = -Math.PI / 4;
    root.add(leftRib, rightRib);
  }

  // Center brushed stainless steel arched mixer faucet
  const faucet = createSinkFaucet(mats, 'arched-steel');
  faucet.position.set(0, 0.017, -0.09);
  root.add(faucet);

  // Two rotated hollow bowls
  const leftBowl = createHollowBasin({
    cx: 0,
    cz: 0,
    width: bowlW,
    depth: bowlD,
    bowlDepth: 0.2,
    cornerRadius: 0.075,
    innerMat: mats.silverSteel,
    outerMat: mats.brushedSteel,
    chromeMat: mats.chromeTrim,
    recessMat: mats.recessBlack,
    drainStyle: 'round',
    overflowWall: 'none',
  });
  leftBowl.position.set(-0.27, 0, 0.05);
  leftBowl.rotation.y = rotL;

  const rightBowl = createHollowBasin({
    cx: 0,
    cz: 0,
    width: bowlW,
    depth: bowlD,
    bowlDepth: 0.2,
    cornerRadius: 0.075,
    innerMat: mats.silverSteel,
    outerMat: mats.brushedSteel,
    chromeMat: mats.chromeTrim,
    recessMat: mats.recessBlack,
    drainStyle: 'round',
    overflowWall: 'none',
  });
  rightBowl.position.set(0.27, 0, 0.05);
  rightBowl.rotation.y = rotR;

  root.add(leftBowl, rightBowl);

  return root;
}
