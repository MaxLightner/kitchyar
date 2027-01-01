import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
import type {
  ApplianceFinish,
  FinishApplianceResult,
} from './buildWashingMachine';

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
 * Freestanding 60cm Dishwasher with recessed pocket handle, wide black digital
 * touch display strip, toe-kick plinth, and dynamic 3-color finish switcher
 * (matching image_838ab8be.png / image_6b261a99.png).
 */
export function buildDishwasher(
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

  // 1. Main cabinet shell + top worktop lid
  const body = registerFinish(
    new THREE.Mesh(new THREE.BoxGeometry(0.94, 1.18, 0.78), initMat),
  );
  body.position.set(0, -0.02, -0.02);
  body.castShadow = true;
  body.receiveShadow = true;

  const topLid = registerFinish(
    new THREE.Mesh(new THREE.BoxGeometry(0.946, 0.044, 0.82), initMat),
  );
  topLid.position.set(0, 0.592, -0.01);
  topLid.castShadow = true;
  root.add(body, topLid);

  // Subtle horizontal seam between top counter lid and upper fascia
  const topSeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.942, 0.008, 0.02),
    mats.recessBlack,
  );
  topSeam.position.set(0, 0.568, 0.375);
  root.add(topSeam);

  // 2. Upper control fascia panel (around pocket handle)
  const fascia = registerFinish(
    new THREE.Mesh(new THREE.BoxGeometry(0.938, 0.21, 0.036), initMat),
  );
  fascia.position.set(0, 0.46, 0.378);
  root.add(fascia);

  // Horizontal black digital touch display strip centered above pocket handle
  const display = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.095, 0.012),
    mats.dishwasherDisplayPanel,
  );
  display.position.set(0, 0.49, 0.394);
  root.add(display);

  // Recessed pocket handle below display (matching image_838ab8be.png)
  const pocketBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.068, 0.022),
    mats.recessBlack,
  );
  pocketBack.position.set(0, 0.405, 0.388);

  const pocketLip = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.014, 0.016),
    mats.chromeTrim,
  );
  pocketLip.position.set(0, 0.438, 0.396);
  root.add(pocketBack, pocketLip);

  // Clean horizontal shadow reveal separating fascia & lower door
  const midSeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.942, 0.008, 0.018),
    mats.recessBlack,
  );
  midSeam.position.set(0, 0.355, 0.39);
  root.add(midSeam);

  // 3. Large lower front door panel
  const door = registerFinish(
    new THREE.Mesh(new THREE.BoxGeometry(0.938, 0.87, 0.038), initMat),
  );
  door.position.set(0, -0.085, 0.378);
  door.castShadow = true;
  door.receiveShadow = true;
  root.add(door);

  // Subtle side door bevel trim strips for crisp silhouette readability in all 3 finishes
  const sideTrimGeo = new THREE.BoxGeometry(0.008, 1.09, 0.01);
  for (const side of [-1, 1]) {
    const trim = new THREE.Mesh(sideTrimGeo, mats.recessBlack);
    trim.position.set(side * 0.469, 0.02, 0.394);
    root.add(trim);
  }

  // Small metallic brand/energy badge at top-right of lower door (matching image_6b261a99.png)
  const badge = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.016, 0.005),
    mats.chromeTrim,
  );
  badge.position.set(0.38, 0.305, 0.399);
  root.add(badge);

  // 4. Bottom recessed toe-kick plinth & leveling feet
  const kickSeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.94, 0.014, 0.026),
    mats.recessBlack,
  );
  kickSeam.position.set(0, -0.525, 0.382);

  const kickPlate = registerFinish(
    new THREE.Mesh(new THREE.BoxGeometry(0.932, 0.1, 0.034), initMat),
  );
  kickPlate.position.set(0, -0.58, 0.368);
  root.add(kickSeam, kickPlate);

  const footGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.03, 14);
  for (const fx of [-0.39, 0.39]) {
    for (const fz of [-0.34, 0.31]) {
      const foot = new THREE.Mesh(footGeo, mats.recessBlack);
      foot.position.set(fx, -0.635, fz);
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
