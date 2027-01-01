import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
import {
  createHollowBasin,
  createRoundedRectOutline,
  createSinkDeckMesh,
  createSinkFaucet,
} from '../../sinkHelpers';

/**
 * 8. Double-bowl stainless steel sink with 6-panel grid-embossed right drainboard (image_bc6489c4.png).
 */
export function buildSinkDoubleGridSteel(
  mats: HoodMaterialLibrary,
): THREE.Group {
  const root = new THREE.Group();

  const deckShape = createRoundedRectOutline(0, 0, 1.34, 0.56, 0.022, false) as THREE.Shape;
  deckShape.holes.push(createRoundedRectOutline(-0.44, 0.0, 0.37, 0.41, 0.06, true));
  deckShape.holes.push(createRoundedRectOutline(-0.02, 0.0, 0.37, 0.41, 0.06, true));

  const deck = createSinkDeckMesh(deckShape, 0.014, mats.silverSteel, 0.004);
  root.add(deck);

  // Recessed drainboard bed on right
  const bed = new THREE.Mesh(
    new THREE.BoxGeometry(0.43, 0.003, 0.45),
    mats.brushedSteel,
  );
  bed.position.set(0.42, 0.014, 0);
  root.add(bed);

  // 2x3 embossed rounded grid pads matching image_bc6489c4.png
  const padGeo = new THREE.ExtrudeGeometry(
    createRoundedRectOutline(0, 0, 0.18, 0.12, 0.014, false) as THREE.Shape,
    { depth: 0.005, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 },
  );
  padGeo.rotateX(-Math.PI / 2);

  for (let col = 0; col < 2; col += 1) {
    for (let row = 0; row < 3; row += 1) {
      const pad = new THREE.Mesh(padGeo, mats.silverSteel);
      pad.position.set(0.32 + col * 0.2, 0.015, -0.145 + row * 0.145);
      root.add(pad);
    }
  }

  // Brushed stainless steel L-faucet centered at rear between the two bowls
  const faucet = createSinkFaucet(mats, 'L-steel');
  faucet.position.set(-0.23, 0.016, -0.225);
  root.add(faucet);

  const leftBowl = createHollowBasin({
    cx: -0.44,
    cz: 0,
    width: 0.37,
    depth: 0.41,
    bowlDepth: 0.21,
    cornerRadius: 0.06,
    innerMat: mats.silverSteel,
    outerMat: mats.brushedSteel,
    chromeMat: mats.chromeTrim,
    recessMat: mats.recessBlack,
    drainStyle: 'round',
    overflowWall: 'none',
  });

  const centerBowl = createHollowBasin({
    cx: -0.02,
    cz: 0,
    width: 0.37,
    depth: 0.41,
    bowlDepth: 0.21,
    cornerRadius: 0.06,
    innerMat: mats.silverSteel,
    outerMat: mats.brushedSteel,
    chromeMat: mats.chromeTrim,
    recessMat: mats.recessBlack,
    drainStyle: 'round',
    overflowWall: 'none',
  });

  root.add(leftBowl, centerBowl);

  return root;
}
