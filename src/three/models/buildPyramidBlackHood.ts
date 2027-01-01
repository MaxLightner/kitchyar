import * as THREE from 'three';
import { createFilterCassette, createPyramidFrustumGeometry, createSpotLightPod, } from '../geometryHelpers';
import type { HoodMaterialLibrary } from '../materials';
export function buildPyramidBlackHood(mats: HoodMaterialLibrary): THREE.Group {
    const root = new THREE.Group();
    const chimneyGeo = new THREE.BoxGeometry(0.34, 0.44, 0.28);
    const chimney = new THREE.Mesh(chimneyGeo, mats.matteBlackSteel);
    chimney.position.set(0, 0.5, -0.02);
    chimney.castShadow = true;
    root.add(chimney);
    const pyramidGeo = createPyramidFrustumGeometry(0.36, 0.3, 1.38, 0.68, 0.3);
    const pyramid = new THREE.Mesh(pyramidGeo, mats.matteBlackSteel);
    pyramid.position.set(0, 0.0, 0);
    pyramid.castShadow = true;
    root.add(pyramid);
    const skirtGeo = new THREE.BoxGeometry(1.4, 0.072, 0.7);
    const skirt = new THREE.Mesh(skirtGeo, mats.matteBlackSteel);
    skirt.position.set(0, -0.036, 0);
    skirt.castShadow = true;
    root.add(skirt);
    const btnGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 16);
    btnGeo.rotateX(Math.PI / 2);
    for (let i = -2; i <= 2; i += 1) {
        const btn = new THREE.Mesh(btnGeo, mats.chromeTrim);
        btn.position.set(i * 0.032, -0.036, 0.352);
        root.add(btn);
    }
    const filterOffsets = [-0.4, 0, 0.4];
    for (const xPos of filterOffsets) {
        const filter = createFilterCassette(0.36, 0.46, mats.chromeTrim, mats.aluminumFilter, mats.darkChassis);
        filter.position.set(xPos, -0.073, -0.02);
        root.add(filter);
    }
    const spotLeft = createSpotLightPod(0.032, mats.chromeTrim, mats.ledLens);
    spotLeft.position.set(-0.36, -0.073, 0.26);
    root.add(spotLeft);
    const spotRight = createSpotLightPod(0.032, mats.chromeTrim, mats.ledLens);
    spotRight.position.set(0.36, -0.073, 0.26);
    root.add(spotRight);
    return root;
}
