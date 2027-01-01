import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
import {
  createHolePathFromXZ,
  createHollowBasin,
  createPolygonHollowBasin,
  createRoundedRectOutline,
  createSinkDeckMesh,
  createSinkFaucet,
} from '../../sinkHelpers';

/**
 * 11. Dark espresso brown granite L-wing corner 2-bowl sink with flat left drainboard,
 * chamfered center basin, brown L-faucet, and soap dispenser (image_63388a61.png).
 */
export function buildSinkCornerGraniteBrown(
  mats: HoodMaterialLibrary,
): THREE.Group {
  const root = new THREE.Group();

  // CCW outer boundary in (x, shapeY = -z)
  const outerXZ: Array<[number, number]> = [
    [-0.64, 0.16],
    [-0.24, 0.52],
    [0.02, 0.2],
    [0.54, 0.36],
    [0.64, -0.06],
    [0.08, -0.36],
    [-0.26, -0.36],
  ];
  const deckShape = new THREE.Shape();
  outerXZ.forEach(([x, z], idx) => {
    if (idx === 0) deckShape.moveTo(x, -z);
    else deckShape.lineTo(x, -z);
  });
  deckShape.closePath();

  // Hole 1: 5-sided chamfered center-corner basin (guaranteed CW in shape space)
  const chamferBowlPtsXZ: Array<[number, number]> = [
    [-0.36, 0.02],
    [-0.14, 0.16],
    [0.02, -0.04],
    [0.06, -0.22],
    [-0.18, -0.28],
    [-0.34, -0.14],
  ];
  deckShape.holes.push(createHolePathFromXZ(chamferBowlPtsXZ));

  // Hole 2: Right-side rectangular basin (rotated slightly with right wing)
  const rightHole = createRoundedRectOutline(0.32, -0.05, 0.38, 0.36, 0.018, true);
  deckShape.holes.push(rightHole);

  const deck = createSinkDeckMesh(deckShape, 0.018, mats.graniteBrown, 0.004);
  root.add(deck);

  // Left-wing flat recessed drainboard pad + drainage divider groove
  const drainPad = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.004, 0.32),
    mats.graniteBrown,
  );
  drainPad.position.set(-0.32, 0.017, 0.22);
  drainPad.rotation.y = Math.PI / 4;
  root.add(drainPad);

  const groove = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.005, 0.006),
    mats.recessBlack,
  );
  groove.position.set(-0.31, 0.0185, 0.21);
  groove.rotation.y = Math.PI / 4;
  root.add(groove);

  // Hollow chamfered center basin
  const chamferBasin = createPolygonHollowBasin(
    chamferBowlPtsXZ,
    0.014,
    0.2,
    mats.graniteBrown,
    mats.chromeTrim,
    mats.recessBlack,
    [-0.14, -0.08],
  );
  root.add(chamferBasin);

  // Hollow right rectangular basin
  const rightBasin = createHollowBasin({
    cx: 0.32,
    cz: 0.05,
    width: 0.38,
    depth: 0.36,
    bowlDepth: 0.22,
    cornerRadius: 0.018,
    innerMat: mats.graniteBrown,
    outerMat: mats.graniteBrown,
    chromeMat: mats.chromeTrim,
    recessMat: mats.recessBlack,
    drainStyle: 'round',
    overflowWall: 'left',
  });
  root.add(rightBasin);

  // Espresso brown L-faucet on rear divider between the two bowls
  const faucet = createSinkFaucet(mats, 'L-brown');
  faucet.position.set(0.08, 0.02, -0.23);
  faucet.rotation.y = 0.25;
  root.add(faucet);

  // Chrome soap dispenser button on rear-left corner ledge
  const dispenserBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.024, 0.024, 18),
    mats.chromeTrim,
  );
  dispenserBase.position.set(-0.08, 0.03, -0.28);
  root.add(dispenserBase);

  return root;
}
