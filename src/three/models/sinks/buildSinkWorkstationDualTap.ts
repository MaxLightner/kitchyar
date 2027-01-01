import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
import {
  createHollowBasin,
  createRoundedRectOutline,
  createSinkDeckMesh,
  createSinkFaucet,
} from '../../sinkHelpers';

/**
 * 5. Smart workstation stainless/titanium sink with dual taps (pull-out spray + purifier),
 * glass rinser, perforated strainer basket, and wire grid rack (image_fb2cb964.png).
 */
export function buildSinkWorkstationDualTap(
  mats: HoodMaterialLibrary,
): THREE.Group {
  const root = new THREE.Group();

  const deckShape = createRoundedRectOutline(0, 0, 1.14, 0.56, 0.016, false) as THREE.Shape;
  deckShape.holes.push(createRoundedRectOutline(0, -0.04, 1.04, 0.39, 0.018, true));

  const deck = createSinkDeckMesh(deckShape, 0.016, mats.darkTitaniumSteel, 0.003);
  root.add(deck);

  // Rear elevated control console bar
  const rearBarGeo = new THREE.BoxGeometry(1.08, 0.026, 0.11);
  const rearBar = new THREE.Mesh(rearBarGeo, mats.gunmetalSink);
  rearBar.position.set(0, 0.025, -0.21);
  root.add(rearBar);

  // Main wide deep hollow basin
  const bowl = createHollowBasin({
    cx: 0,
    cz: 0.04,
    width: 1.04,
    depth: 0.39,
    bowlDepth: 0.23,
    cornerRadius: 0.018,
    innerMat: mats.darkTitaniumSteel,
    outerMat: mats.undercoatBlack,
    chromeMat: mats.chromeTrim,
    recessMat: mats.recessBlack,
    drainStyle: 'round',
    drainOffset: [0.22, 0.03],
    overflowWall: 'back',
  });
  root.add(bowl);

  // Left-side perforated draining basket hanging on inner workstation ledge
  const basketGroup = new THREE.Group();
  basketGroup.position.set(-0.24, -0.045, 0.04);
  const basketRim = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.014, 0.36),
    mats.darkTitaniumSteel,
  );
  const basketBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.43, 0.06, 0.33),
    mats.perforatedSteel,
  );
  basketBase.position.y = -0.032;
  basketGroup.add(basketRim, basketBase);
  root.add(basketGroup);

  // Right-side slatted stainless drying wire rack
  const rackGroup = new THREE.Group();
  rackGroup.position.set(0.26, -0.018, 0.04);
  const barGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.35, 8);
  barGeo.rotateX(Math.PI / 2);
  for (let i = -7; i <= 7; i += 1) {
    const wire = new THREE.Mesh(barGeo, mats.chromeTrim);
    wire.position.set(i * 0.028, 0, 0);
    rackGroup.add(wire);
  }
  const railGeo = new THREE.BoxGeometry(0.44, 0.008, 0.014);
  const frontRail = new THREE.Mesh(railGeo, mats.recessBlack);
  frontRail.position.set(0, 0, 0.17);
  const backRail = new THREE.Mesh(railGeo, mats.recessBlack);
  backRail.position.set(0, 0, -0.17);
  rackGroup.add(frontRail, backRail);
  root.add(rackGroup);

  // Glass rinser pad + soap dispenser on far-left rear ledge
  const rinserPad = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.008, 0.09),
    mats.perforatedSteel,
  );
  rinserPad.position.set(-0.44, 0.04, -0.2);

  const soapPump = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.017, 0.055, 16),
    mats.chromeTrim,
  );
  soapPump.position.set(-0.31, 0.065, -0.2);
  root.add(rinserPad, soapPump);

  // Dual workstation taps (pull-out spray + slim purifier tap)
  const dualTap = createSinkFaucet(mats, 'workstation-dual');
  dualTap.position.set(0.02, 0.038, -0.21);
  root.add(dualTap);

  return root;
}
