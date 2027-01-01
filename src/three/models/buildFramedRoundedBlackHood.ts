import * as THREE from 'three';
import {
  createFilterCassette,
  createRoundedRectShape,
  createSpotLightPod,
} from '../geometryHelpers';
import type { HoodMaterialLibrary } from '../materials';

export function buildFramedRoundedBlackHood(
  mats: HoodMaterialLibrary,
): THREE.Group {
  const root = new THREE.Group();

  // 1. Matte black rectangular chimney column
  const chimneyGeo = new THREE.BoxGeometry(0.46, 0.42, 0.28);
  const chimney = new THREE.Mesh(chimneyGeo, mats.matteBlackSteel);
  chimney.position.set(0, 0.41, -0.12);
  chimney.castShadow = true;
  root.add(chimney);

  // 2. Rear angled black metal motor cabinet strictly behind the forward-overhanging frame
  const wedgeShape = new THREE.Shape();
  wedgeShape.moveTo(-0.34, -0.15);
  wedgeShape.lineTo(-0.06, -0.15);
  wedgeShape.lineTo(0.15, 0.22);
  wedgeShape.lineTo(-0.34, 0.22);
  wedgeShape.closePath();

  const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, {
    depth: 1.02,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  wedgeGeo.rotateY(-Math.PI / 2);
  wedgeGeo.translate(0.51, 0, 0);
  const rearHousing = new THREE.Mesh(wedgeGeo, mats.matteBlackSteel);
  rearHousing.position.set(0, 0.02, 0);
  root.add(rearHousing);

  // 3. Underside twin aluminum filters & LED spots
  const filterLeft = createFilterCassette(
    0.34,
    0.19,
    mats.chromeTrim,
    mats.aluminumFilter,
    mats.darkChassis,
  );
  filterLeft.position.set(-0.19, -0.132, -0.2);
  root.add(filterLeft);

  const filterRight = createFilterCassette(
    0.34,
    0.19,
    mats.chromeTrim,
    mats.aluminumFilter,
    mats.darkChassis,
  );
  filterRight.position.set(0.19, -0.132, -0.2);
  root.add(filterRight);

  const spotLeft = createSpotLightPod(0.026, mats.chromeTrim, mats.ledLens);
  spotLeft.position.set(-0.32, -0.132, -0.1);
  root.add(spotLeft);

  const spotRight = createSpotLightPod(0.026, mats.chromeTrim, mats.ledLens);
  spotRight.position.set(0.32, -0.132, -0.1);
  root.add(spotRight);

  // 4. Slanted Outer Rounded-Corner Bezel Frame + Floating Inner Rounded Door (top forward, bottom back)
  const frontPivot = new THREE.Group();
  frontPivot.position.set(0, 0.04, 0.12);
  frontPivot.rotation.x = 0.46;
  root.add(frontPivot);

  // Outer rounded bezel with centered rounded inner cavity cutout
  const outerShape = createRoundedRectShape(1.34, 0.68, 0.11);
  const cavityHole = createRoundedRectShape(1.02, 0.45, 0.065, 0.025);
  outerShape.holes.push(cavityHole);

  const outerFrameGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 3,
    curveSegments: 24,
  });
  outerFrameGeo.translate(0, 0, -0.016);
  const outerFrame = new THREE.Mesh(outerFrameGeo, mats.matteBlackSteel);
  outerFrame.castShadow = true;
  frontPivot.add(outerFrame);

  // Deep dark shadow recess plate behind the floating inner door
  const recessGeo = new THREE.BoxGeometry(1.08, 0.5, 0.016);
  const recessPlate = new THREE.Mesh(recessGeo, mats.recessBlack);
  recessPlate.position.set(0, 0.02, -0.022);
  frontPivot.add(recessPlate);

  // Floating inner rounded-corner door panel with perimeter suction gap at top & sides
  const innerDoorShape = createRoundedRectShape(0.94, 0.39, 0.06);
  const innerDoorGeo = new THREE.ExtrudeGeometry(innerDoorShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 3,
    curveSegments: 24,
  });
  innerDoorGeo.translate(0, 0, -0.011);
  const innerDoor = new THREE.Mesh(innerDoorGeo, mats.matteBlackSteel);
  innerDoor.position.set(0, -0.005, 0.014);
  innerDoor.castShadow = true;
  frontPivot.add(innerDoor);

  // 4 subtle glowing capacitive indicator dots centered along bottom bezel lip
  const dotGeo = new THREE.CircleGeometry(0.009, 16);
  for (let i = 0; i < 4; i += 1) {
    const dot = new THREE.Mesh(dotGeo, mats.chromeTrim);
    dot.position.set(-0.048 + i * 0.032, -0.285, 0.026);
    frontPivot.add(dot);
  }

  return root;
}
