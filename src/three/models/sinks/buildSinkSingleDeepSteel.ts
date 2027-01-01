import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
import {
  createHollowBasin,
  createRoundedRectOutline,
  createSinkDeckMesh,
  createSinkFaucet,
} from '../../sinkHelpers';

/**
 * 4. Single-bowl deep brushed stainless steel sink with side rectangular overflow
 * and tall arched chrome faucet (image_5d07ca43.png).
 */
export function buildSinkSingleDeepSteel(
  mats: HoodMaterialLibrary,
): THREE.Group {
  const root = new THREE.Group();

  const deckShape = createRoundedRectOutline(0, 0, 0.86, 0.56, 0.018, false) as THREE.Shape;
  deckShape.holes.push(createRoundedRectOutline(0, -0.025, 0.74, 0.42, 0.018, true));

  const deck = createSinkDeckMesh(deckShape, 0.015, mats.brushedSteel, 0.003);
  root.add(deck);

  const bowl = createHollowBasin({
    cx: 0,
    cz: 0.025,
    width: 0.74,
    depth: 0.42,
    bowlDepth: 0.25,
    cornerRadius: 0.018,
    innerMat: mats.brushedSteel,
    outerMat: mats.undercoatBlack,
    chromeMat: mats.chromeTrim,
    recessMat: mats.recessBlack,
    drainStyle: 'round',
    drainOffset: [0.14, 0],
    overflowWall: 'right',
  });
  root.add(bowl);

  const faucet = createSinkFaucet(mats, 'arched-steel');
  faucet.position.set(0, 0.018, -0.225);
  root.add(faucet);

  return root;
}
