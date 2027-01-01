import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
import {
  createHollowBasin,
  createRoundedRectOutline,
  createSinkDeckMesh,
  createSinkFaucet,
} from '../../sinkHelpers';

/**
 * 7. Classic Iranian rounded oval-corner single-bowl stainless steel sink
 * with radial fan-ribbed right drainboard (image_b4483ad1.png).
 */
export function buildSinkSingleFanSteel(
  mats: HoodMaterialLibrary,
): THREE.Group {
  const root = new THREE.Group();

  const deckShape = createRoundedRectOutline(0, 0, 1.06, 0.58, 0.14, false) as THREE.Shape;
  deckShape.holes.push(createRoundedRectOutline(-0.21, 0.0, 0.45, 0.42, 0.095, true));

  const deck = createSinkDeckMesh(deckShape, 0.014, mats.silverSteel, 0.004);
  root.add(deck);

  // Outer perimeter bevel channel ridge on the right drainboard
  const drainerPadShape = createRoundedRectOutline(0.25, 0, 0.41, 0.44, 0.11, false) as THREE.Shape;
  const drainerPadGeo = new THREE.ExtrudeGeometry(drainerPadShape, {
    depth: 0.003,
    bevelEnabled: false,
    curveSegments: 14,
  });
  drainerPadGeo.rotateX(-Math.PI / 2);
  drainerPadGeo.translate(0, 0.014, 0);
  root.add(new THREE.Mesh(drainerPadGeo, mats.brushedSteel));

  // 7 radial fan ribs fanning out across the right drainboard
  const ribAngles = [-0.46, -0.31, -0.15, 0, 0.15, 0.31, 0.46];
  for (const ang of ribAngles) {
    const len = 0.28 - Math.abs(ang) * 0.12;
    const ribGeo = new THREE.BoxGeometry(len, 0.005, 0.016);
    const rib = new THREE.Mesh(ribGeo, mats.silverSteel);
    rib.position.set(0.27, 0.018, Math.sin(ang) * 0.24);
    rib.rotation.y = -ang;
    root.add(rib);
  }

  // Brushed stainless steel mixer faucet mounted on rear bridge
  const faucet = createSinkFaucet(mats, 'arched-steel');
  faucet.position.set(0.04, 0.016, -0.22);
  faucet.rotation.y = -0.35;
  root.add(faucet);

  const bowl = createHollowBasin({
    cx: -0.21,
    cz: 0,
    width: 0.45,
    depth: 0.42,
    bowlDepth: 0.2,
    cornerRadius: 0.095,
    innerMat: mats.silverSteel,
    outerMat: mats.brushedSteel,
    chromeMat: mats.chromeTrim,
    recessMat: mats.recessBlack,
    drainStyle: 'round',
    overflowWall: 'none',
  });
  root.add(bowl);

  return root;
}
