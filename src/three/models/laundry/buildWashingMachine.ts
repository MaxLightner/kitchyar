import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';

export type ApplianceFinish = 'white' | 'silver' | 'black';

export interface FinishApplianceResult {
  group: THREE.Group;
  setFinish: (finish: ApplianceFinish) => void;
}

function getFinishMaterial(
  mats: HoodMaterialLibrary,
  finish: ApplianceFinish,
): THREE.Material {
  switch (finish) {
    case 'white':
      return mats.pearlWhite;
    case 'silver':
      return mats.silverSteel;
    case 'black':
      return mats.charcoalMatte;
  }
}

/**
 * Front-load washing machine with detergent drawer, rotary chrome dial,
 * digital LED display, smoked glass porthole revealing inner perforated drum,
 * side vibration-damping rings, and service flap (matching image_838ab8be.png / image_d16962d5.png).
 */
export function buildWashingMachine(
  mats: HoodMaterialLibrary,
  initialFinish: ApplianceFinish = 'silver',
): FinishApplianceResult {
  const root = new THREE.Group();
  const finishMeshes: THREE.Mesh[] = [];
  const initMat = getFinishMaterial(mats, initialFinish);

  const registerFinish = (mesh: THREE.Mesh): THREE.Mesh => {
    finishMeshes.push(mesh);
    return mesh;
  };

  // 1. Main cabinet shell (0.94W x 1.24H x 0.80D) + top worktop lid
  const body = registerFinish(
    new THREE.Mesh(new THREE.BoxGeometry(0.94, 1.21, 0.78), initMat),
  );
  body.position.set(0, -0.02, -0.02);
  body.castShadow = true;
  body.receiveShadow = true;

  const topLid = registerFinish(
    new THREE.Mesh(new THREE.BoxGeometry(0.946, 0.042, 0.82), initMat),
  );
  topLid.position.set(0, 0.605, -0.01);
  topLid.castShadow = true;
  root.add(body, topLid);

  // Subtle horizontal seam between top lid and front panel
  const topSeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.942, 0.008, 0.02),
    mats.recessBlack,
  );
  topSeam.position.set(0, 0.582, 0.375);
  root.add(topSeam);

  // Side anti-vibration circular wave rings on left & right walls (matching image_838ab8be.png)
  for (const side of [-1, 1]) {
    for (const r of [0.21, 0.31]) {
      const wave = registerFinish(
        new THREE.Mesh(new THREE.TorusGeometry(r, 0.01, 10, 32), initMat),
      );
      wave.rotation.y = Math.PI / 2;
      wave.position.set(side * 0.471, -0.05, -0.02);
      root.add(wave);
    }
  }

  // 2. Front lower plate & upper fascia backdrop
  const frontPanel = registerFinish(
    new THREE.Mesh(new THREE.BoxGeometry(0.938, 1.0, 0.03), initMat),
  );
  frontPanel.position.set(0, -0.125, 0.375);
  frontPanel.castShadow = true;
  root.add(frontPanel);

  // Upper control fascia plate
  const fasciaPlate = registerFinish(
    new THREE.Mesh(new THREE.BoxGeometry(0.938, 0.21, 0.036), initMat),
  );
  fasciaPlate.position.set(0, 0.48, 0.378);
  root.add(fasciaPlate);

  // Fascia divider shadow groove
  const fasciaSeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.94, 0.007, 0.015),
    mats.recessBlack,
  );
  fasciaSeam.position.set(0, 0.374, 0.39);
  root.add(fasciaSeam);

  // 3. Top-left detergent dispenser drawer + recessed grip & chrome badge
  const drawerFace = registerFinish(
    new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.145, 0.016), initMat),
  );
  drawerFace.position.set(-0.295, 0.48, 0.398);

  const drawerRecess = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.036, 0.018),
    mats.recessBlack,
  );
  drawerRecess.position.set(-0.295, 0.452, 0.402);

  const drawerBadge = new THREE.Mesh(
    new THREE.BoxGeometry(0.085, 0.018, 0.005),
    mats.chromeTrim,
  );
  drawerBadge.position.set(-0.295, 0.505, 0.408);
  root.add(drawerFace, drawerRecess, drawerBadge);

  // Vertical seam separating drawer & dial zone
  const drawerSeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.006, 0.2, 0.012),
    mats.recessBlack,
  );
  drawerSeam.position.set(-0.14, 0.48, 0.394);
  root.add(drawerSeam);

  // 4. Center rotary program dial with chrome bevel collar
  const dialRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.072, 0.016, 28),
    mats.chromeTrim,
  );
  dialRing.rotation.x = Math.PI / 2;
  dialRing.position.set(-0.01, 0.48, 0.402);

  const dialKnob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.06, 0.036, 28),
    mats.darkChassis,
  );
  dialKnob.rotation.x = Math.PI / 2;
  dialKnob.position.set(-0.01, 0.48, 0.415);

  const dialFaceChrome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.048, 0.038, 24),
    mats.chromeTrim,
  );
  dialFaceChrome.rotation.x = Math.PI / 2;
  dialFaceChrome.position.set(-0.01, 0.48, 0.416);

  const dialInnerCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.039, 0.039, 0.04, 24),
    mats.matteBlackSteel,
  );
  dialInnerCap.rotation.x = Math.PI / 2;
  dialInnerCap.position.set(-0.01, 0.48, 0.417);
  root.add(dialRing, dialKnob, dialFaceChrome, dialInnerCap);

  // Subtle program ticks around dial
  const tickGeo = new THREE.BoxGeometry(0.012, 0.003, 0.003);
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const tick = new THREE.Mesh(tickGeo, mats.recessBlack);
    tick.position.set(
      -0.01 + Math.cos(a) * 0.088,
      0.48 + Math.sin(a) * 0.088,
      0.398,
    );
    tick.rotation.z = a;
    root.add(tick);
  }

  // 5. Top-right digital LED display panel
  const displayPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.31, 0.13, 0.014),
    mats.washerDisplayPanel,
  );
  displayPanel.position.set(0.27, 0.48, 0.395);
  root.add(displayPanel);

  // 6. Large circular porthole door + visible inner perforated stainless steel drum
  const doorCenterY = -0.055;
  const doorZ = 0.392;

  // Inner drum cylinder recessed inside front plate
  const drumDepth = 0.24;
  const drumCylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.245, 0.245, drumDepth, 28, 1, true),
    mats.washerDrumSteel,
  );
  drumCylinder.rotation.x = Math.PI / 2;
  drumCylinder.position.set(0, doorCenterY, doorZ - drumDepth * 0.5 - 0.005);

  const drumBack = new THREE.Mesh(
    new THREE.CircleGeometry(0.245, 28),
    mats.washerDrumSteel,
  );
  drumBack.position.set(0, doorCenterY, doorZ - drumDepth - 0.004);
  root.add(drumCylinder, drumBack);

  // 3 inner drum agitator paddles
  const paddleGeo = new THREE.BoxGeometry(0.036, 0.048, drumDepth * 0.78);
  for (let i = 0; i < 3; i += 1) {
    const angle = (i * Math.PI * 2) / 3 + 0.4;
    const paddle = new THREE.Mesh(paddleGeo, mats.silverSteel);
    paddle.position.set(
      Math.cos(angle) * 0.215,
      doorCenterY + Math.sin(angle) * 0.215,
      doorZ - drumDepth * 0.52,
    );
    paddle.rotation.z = angle;
    root.add(paddle);
  }

  // Dark rubber door seal gasket ring
  const gasket = new THREE.Mesh(
    new THREE.TorusGeometry(0.252, 0.022, 12, 32),
    mats.recessBlack,
  );
  gasket.position.set(0, doorCenterY, doorZ + 0.002);
  root.add(gasket);

  // Outer glossy black porthole bezel frame (ring via Shape + hole)
  const bezelShape = new THREE.Shape();
  bezelShape.absarc(0, 0, 0.335, 0, Math.PI * 2, false);
  const bezelHole = new THREE.Path();
  bezelHole.absarc(0, 0, 0.235, 0, Math.PI * 2, true);
  bezelShape.holes.push(bezelHole);

  const bezelGeo = new THREE.ExtrudeGeometry(bezelShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 32,
  });
  const outerBezel = new THREE.Mesh(bezelGeo, mats.blackGlass);
  outerBezel.position.set(0, doorCenterY, doorZ);
  outerBezel.castShadow = true;

  // Slim metallic highlight ring on outer porthole rim
  const chromeRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.006, 10, 36),
    mats.chromeTrim,
  );
  chromeRim.position.set(0, doorCenterY, doorZ + 0.014);

  // Door latch / grip recess on right edge of porthole
  const doorHandleTab = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, 0.11, 0.02),
    mats.chromeTrim,
  );
  doorHandleTab.position.set(0.305, doorCenterY, doorZ + 0.036);

  // Transparent convex smoked glass dome
  const glassGeo = new THREE.SphereGeometry(
    0.242,
    28,
    16,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.38,
  );
  glassGeo.rotateX(Math.PI / 2);
  glassGeo.scale(1, 1, 0.42);
  const doorGlass = new THREE.Mesh(glassGeo, mats.washerDrumGlass);
  doorGlass.position.set(0, doorCenterY, doorZ + 0.01);

  root.add(outerBezel, chromeRim, doorHandleTab, doorGlass);

  // 7. Bottom-right round/square service filter flap + recessed border
  const flapOutline = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.006, 24),
    mats.recessBlack,
  );
  flapOutline.rotation.x = Math.PI / 2;
  flapOutline.position.set(0.315, -0.47, 0.391);

  const flapDoor = registerFinish(
    new THREE.Mesh(
      new THREE.CylinderGeometry(0.084, 0.084, 0.01, 24),
      initMat,
    ),
  );
  flapDoor.rotation.x = Math.PI / 2;
  flapDoor.position.set(0.315, -0.47, 0.392);
  root.add(flapOutline, flapDoor);

  // 8. Four dark leveling feet underneath
  const footGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.035, 14);
  for (const fx of [-0.39, 0.39]) {
    for (const fz of [-0.34, 0.31]) {
      const foot = new THREE.Mesh(footGeo, mats.recessBlack);
      foot.position.set(fx, -0.64, fz);
      root.add(foot);
    }
  }

  return {
    group: root,
    setFinish: (finish: ApplianceFinish) => {
      const targetMat = getFinishMaterial(mats, finish);
      for (const mesh of finishMeshes) {
        mesh.material = targetMat;
      }
    },
  };
}
