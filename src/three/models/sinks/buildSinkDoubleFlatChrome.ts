import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
import {
  createHollowBasin,
  createRoundedRectOutline,
  createSinkDeckMesh,
  createSinkFaucet,
} from '../../sinkHelpers';

/**
 * 1. Double-bowl deep brushed stainless steel sink with flat right drainboard,
 * square drains, black acoustic undercoat, and tall arched chrome faucet (image_64ccb85d.png).
 */
export function buildSinkDoubleFlatChrome(
  mats: HoodMaterialLibrary,
): THREE.Group {
  const root = new THREE.Group();

  const deckShape = createRoundedRectOutline(0, 0, 1.32, 0.56, 0.02, false) as THREE.Shape;
  // Two basin cutouts (shapeY = -worldZ)
  deckShape.holes.push(createRoundedRectOutline(-0.42, 0.015, 0.37, 0.42, 0.014, true));
  deckShape.holes.push(createRoundedRectOutline(0.02, 0.015, 0.37, 0.42, 0.014, true));

  const deck = createSinkDeckMesh(deckShape, 0.014, mats.brushedSteel, 0.003);
  root.add(deck);

  // Subtle recessed flat drainboard pad on the right
  const drainPadGeo = new THREE.BoxGeometry(0.41, 0.004, 0.44);
  const drainPad = new THREE.Mesh(drainPadGeo, mats.silverSteel);
  drainPad.position.set(0.435, 0.014, -0.015);
  root.add(drainPad);

  // Perimeter raised lip around drainboard
  const borderGeo = new THREE.BoxGeometry(0.425, 0.006, 0.008);
  const topBorder = new THREE.Mesh(borderGeo, mats.brushedSteel);
  topBorder.position.set(0.435, 0.016, -0.235);
  const botBorder = new THREE.Mesh(borderGeo, mats.brushedSteel);
  botBorder.position.set(0.435, 0.016, 0.205);
  root.add(topBorder, botBorder);

  // 2 deep hollow basins with dark soundproof outer coating
  const leftBowl = createHollowBasin({
    cx: -0.42,
    cz: -0.015,
    width: 0.37,
    depth: 0.42,
    bowlDepth: 0.23,
    cornerRadius: 0.014,
    innerMat: mats.brushedSteel,
    outerMat: mats.undercoatBlack,
    chromeMat: mats.chromeTrim,
    recessMat: mats.recessBlack,
    drainStyle: 'square',
    drainOffset: [0.02, 0.01],
    overflowWall: 'none',
  });

  const rightBowl = createHollowBasin({
    cx: 0.02,
    cz: -0.015,
    width: 0.37,
    depth: 0.42,
    bowlDepth: 0.23,
    cornerRadius: 0.014,
    innerMat: mats.brushedSteel,
    outerMat: mats.undercoatBlack,
    chromeMat: mats.chromeTrim,
    recessMat: mats.recessBlack,
    drainStyle: 'square',
    drainOffset: [-0.02, 0.01],
    overflowWall: 'none',
  });
  root.add(leftBowl, rightBowl);

  // Tall arched brushed stainless steel mixer faucet on center divider
  const faucet = createSinkFaucet(mats, 'arched-steel');
  faucet.position.set(-0.2, 0.016, -0.19);
  root.add(faucet);

  return root;
}
