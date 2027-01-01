import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
import {
  createHollowBasin,
  createRoundedRectOutline,
  createSinkDeckMesh,
  createSinkFaucet,
} from '../../sinkHelpers';

/**
 * 2. Single-bowl matte black granite sink with L-shaped matte black faucet
 * and round chrome overflow/drain (image_b02523f5.png).
 */
export function buildSinkSingleGraniteBlack(
  mats: HoodMaterialLibrary,
): THREE.Group {
  const root = new THREE.Group();

  const deckShape = createRoundedRectOutline(0, 0, 0.88, 0.56, 0.022, false) as THREE.Shape;
  // Bowl shifted slightly forward so rear ledge holds the L-faucet cleanly
  deckShape.holes.push(createRoundedRectOutline(0, -0.035, 0.76, 0.41, 0.022, true));

  const deck = createSinkDeckMesh(deckShape, 0.018, mats.graniteBlack, 0.004);
  root.add(deck);

  const bowl = createHollowBasin({
    cx: 0,
    cz: 0.035,
    width: 0.76,
    depth: 0.41,
    bowlDepth: 0.24,
    cornerRadius: 0.022,
    innerMat: mats.graniteBlack,
    outerMat: mats.graniteBlack,
    chromeMat: mats.chromeTrim,
    recessMat: mats.recessBlack,
    drainStyle: 'round',
    drainOffset: [0, 0.01],
    overflowWall: 'none',
  });
  root.add(bowl);

  // Signature round chrome overflow ring on upper-right inner wall (matching image_b02523f5.png)
  const ovRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.006, 20),
    mats.chromeTrim,
  );
  ovRing.rotation.x = Math.PI / 2;
  ovRing.position.set(0.24, -0.055, -0.168);
  const ovCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.01, 0.007, 16),
    mats.recessBlack,
  );
  ovCore.rotation.x = Math.PI / 2;
  ovCore.position.set(0.24, -0.055, -0.167);
  root.add(ovRing, ovCore);

  // Matte black L-shaped faucet on rear-right deck ledge
  const faucet = createSinkFaucet(mats, 'L-black');
  faucet.position.set(0.24, 0.02, -0.22);
  faucet.rotation.y = -0.35;
  root.add(faucet);

  return root;
}
