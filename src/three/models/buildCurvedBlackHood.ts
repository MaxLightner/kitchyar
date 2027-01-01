import * as THREE from 'three';
import { createCurvedGlassCanopyGeometry, createFilterCassette, createSpotLightPod, } from '../geometryHelpers';
import type { HoodMaterialLibrary } from '../materials';
export function buildCurvedBlackHood(mats: HoodMaterialLibrary): THREE.Group {
    const root = new THREE.Group();
    const chimneyGeo = new THREE.BoxGeometry(0.38, 0.56, 0.28);
    const chimney = new THREE.Mesh(chimneyGeo, mats.matteBlackSteel);
    chimney.position.set(0, 0.38, -0.06);
    chimney.castShadow = true;
    root.add(chimney);
    const collarGeo = new THREE.BoxGeometry(0.392, 0.014, 0.292);
    const collar = new THREE.Mesh(collarGeo, mats.darkChassis);
    collar.position.set(0, 0.48, -0.06);
    root.add(collar);
    const glassGeo = createCurvedGlassCanopyGeometry(1.44, 0.72, 0.135, 0.018);
    const glassCanopy = new THREE.Mesh(glassGeo, mats.blackGlass);
    glassCanopy.position.set(0, 0.125, 0.01);
    glassCanopy.castShadow = true;
    root.add(glassCanopy);
    const housingShape = new THREE.Shape();
    housingShape.moveTo(-0.37, 0.068);
    housingShape.lineTo(0.37, 0.068);
    housingShape.lineTo(0.32, -0.085);
    housingShape.lineTo(-0.32, -0.085);
    housingShape.closePath();
    const housingGeo = new THREE.ExtrudeGeometry(housingShape, {
        depth: 0.48,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 2,
    });
    housingGeo.translate(0, 0, -0.24);
    const housing = new THREE.Mesh(housingGeo, mats.matteBlackSteel);
    housing.position.set(0, 0, -0.02);
    root.add(housing);
    const fasciaGeo = new THREE.BoxGeometry(0.68, 0.072, 0.022);
    const fascia = new THREE.Mesh(fasciaGeo, mats.blackGlass);
    fascia.position.set(0, 0.008, 0.235);
    fascia.rotation.x = -0.3;
    root.add(fascia);
    const panelDisplayGeo = new THREE.PlaneGeometry(0.44, 0.05);
    const panelDisplay = new THREE.Mesh(panelDisplayGeo, mats.touchPanelDark);
    panelDisplay.position.set(0, 0.009, 0.248);
    panelDisplay.rotation.x = -0.3;
    root.add(panelDisplay);
    const leftSpot = createSpotLightPod(0.03, mats.chromeTrim, mats.ledLens);
    leftSpot.position.set(-0.24, -0.088, 0.16);
    root.add(leftSpot);
    const rightSpot = createSpotLightPod(0.03, mats.chromeTrim, mats.ledLens);
    rightSpot.position.set(0.24, -0.088, 0.16);
    root.add(rightSpot);
    const filterLeft = createFilterCassette(0.29, 0.34, mats.chromeTrim, mats.aluminumFilter, mats.darkChassis);
    filterLeft.position.set(-0.155, -0.089, -0.04);
    root.add(filterLeft);
    const filterRight = createFilterCassette(0.29, 0.34, mats.chromeTrim, mats.aluminumFilter, mats.darkChassis);
    filterRight.position.set(0.155, -0.089, -0.04);
    root.add(filterRight);
    return root;
}
