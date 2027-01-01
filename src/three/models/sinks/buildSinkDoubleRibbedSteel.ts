import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
import {
  createHollowBasin,
  createRoundedRectOutline,
  createSinkDeckMesh,
  createSinkFaucet,
} from '../../sinkHelpers';

/**
 * 3. Double-bowl stainless steel sink with horizontal ribbed left drainboard,
 * square drains, and rear faucet hole (image_aa0c1c40.png).
 */
export function buildSinkDoubleRibbedSteel(
  mats: HoodMaterialLibrary,
): THREE.Group {
  const root = new THREE.Group();

  const deckShape = createRoundedRectOutline(0, 0, 1.34, 0.56, 0.024, false) as THREE.Shape;
  // Two rounded bowls on center and right
  deckShape.holes.push(createRoundedRectOutline(0.03, 0.0, 0.37, 0.41, 0.055, true));
  deckShape.holes.push(createRoundedRectOutline(0.45, 0.0, 0.37, 0.41, 0.055, true));

  const deck = createSinkDeckMesh(deckShape, 0.014, mats.silverSteel, 0.004);
  root.add(deck);

  // Recessed left drainboard tray + 6 crisp horizontal ribs
  const trayGeo = new THREE.BoxGeometry(0.41, 0.004, 0.44);
  const tray = new THREE.Mesh(trayGeo, mats.brushedSteel);
  tray.position.set(-0.41, 0.015, 0);
  root.add(tray);

  const ribGeo = new THREE.BoxGeometry(0.37, 0.006, 0.026);
  for (let i = 0; i < 6; i += 1) {
    const rib = new THREE.Mesh(ribGeo, mats.silverSteel);
    rib.position.set(-0.41, 0.018, -0.175 + i * 0.07);
    root.add(rib);
  }

  // Brushed stainless steel arched mixer faucet between the two bowls at rear
  const faucet = createSinkFaucet(mats, 'arched-steel');
  faucet.position.set(0.24, 0.016, -0.22);
  root.add(faucet);

  // Two hollow rounded-corner bowls with square drains
  const centerBowl = createHollowBasin({
    cx: 0.03,
    cz: 0,
    width: 0.37,
    depth: 0.41,
    bowlDepth: 0.21,
    cornerRadius: 0.055,
    innerMat: mats.brushedSteel,
    outerMat: mats.silverSteel,
    chromeMat: mats.chromeTrim,
    recessMat: mats.recessBlack,
    drainStyle: 'square',
    overflowWall: 'none',
  });

  const rightBowl = createHollowBasin({
    cx: 0.45,
    cz: 0,
    width: 0.37,
    depth: 0.41,
    bowlDepth: 0.21,
    cornerRadius: 0.055,
    innerMat: mats.brushedSteel,
    outerMat: mats.silverSteel,
    chromeMat: mats.chromeTrim,
    recessMat: mats.recessBlack,
    drainStyle: 'square',
    overflowWall: 'none',
  });

  root.add(centerBowl, rightBowl);

  return root;
}
