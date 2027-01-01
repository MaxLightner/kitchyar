import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
import {
  createHollowBasin,
  createRoundedRectOutline,
  createSinkDeckMesh,
  createSinkFaucet,
} from '../../sinkHelpers';

/**
 * 6. Gunmetal matte grey workstation sink with L-faucet, waterfall slot console,
 * left perforated colander, and right sliding slotted cutting board (image_edd13954.png).
 */
export function buildSinkWorkstationGunmetal(
  mats: HoodMaterialLibrary,
): THREE.Group {
  const root = new THREE.Group();

  const deckShape = createRoundedRectOutline(0, 0, 1.14, 0.56, 0.014, false) as THREE.Shape;
  deckShape.holes.push(createRoundedRectOutline(0, -0.045, 1.04, 0.39, 0.016, true));

  const deck = createSinkDeckMesh(deckShape, 0.016, mats.gunmetalSink, 0.003);
  root.add(deck);

  // Rear waterfall spout slot bar on left + rotary controls
  const waterfallPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.01, 0.052),
    mats.darkTitaniumSteel,
  );
  waterfallPlate.position.set(-0.27, 0.022, -0.215);
  const waterfallSlot = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.012, 0.012),
    mats.recessBlack,
  );
  waterfallSlot.position.set(-0.27, 0.023, -0.215);

  const rightControl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.02, 0.03, 18),
    mats.gunmetalSink,
  );
  rightControl.position.set(0.42, 0.032, -0.215);
  root.add(waterfallPlate, waterfallSlot, rightControl);

  const bowl = createHollowBasin({
    cx: 0,
    cz: 0.045,
    width: 1.04,
    depth: 0.39,
    bowlDepth: 0.23,
    cornerRadius: 0.016,
    innerMat: mats.gunmetalSink,
    outerMat: mats.undercoatBlack,
    chromeMat: mats.darkTitaniumSteel,
    recessMat: mats.recessBlack,
    drainStyle: 'square',
    drainOffset: [0, 0.01],
    overflowWall: 'none',
  });
  root.add(bowl);

  // Left perforated strainer tray
  const trayWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.29, 0.055, 0.37),
    mats.gunmetalSink,
  );
  trayWall.position.set(-0.36, -0.025, 0.045);
  const trayFloor = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.01, 0.34),
    mats.perforatedSteel,
  );
  trayFloor.position.set(-0.36, 0.004, 0.045);
  root.add(trayWall, trayFloor);

  // Right sliding slate cutting board / drainer tray with finger cutout slot
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.016, 0.37),
    mats.cuttingBoardSlate,
  );
  board.position.set(0.2, 0.006, 0.045);
  const handleSlot = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.018, 0.032),
    mats.recessBlack,
  );
  handleSlot.position.set(0.2, 0.007, -0.105);
  root.add(board, handleSlot);

  // Gunmetal L-faucet centered behind bowl
  const faucet = createSinkFaucet(mats, 'L-gunmetal');
  faucet.position.set(0, 0.02, -0.215);
  root.add(faucet);

  return root;
}
