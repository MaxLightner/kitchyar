import * as THREE from 'three';
import { createFilterCassette, createSpotLightPod } from '../geometryHelpers';
import type { HoodMaterialLibrary } from '../materials';
export function buildAngledDualBlackHood(mats: HoodMaterialLibrary): THREE.Group {
    const root = new THREE.Group();
    const chimneyGeo = new THREE.BoxGeometry(0.42, 0.5, 0.28);
    const chimney = new THREE.Mesh(chimneyGeo, mats.matteBlackSteel);
    chimney.position.set(0, 0.44, -0.15);
    chimney.castShadow = true;
    root.add(chimney);
    const louverGeo = new THREE.BoxGeometry(0.008, 0.012, 0.024);
    for (const side of [-1, 1]) {
        for (let row = 0; row < 3; row += 1) {
            for (let col = 0; col < 4; col += 1) {
                const slot = new THREE.Mesh(louverGeo, mats.recessBlack);
                slot.position.set(side * 0.211, 0.54 + row * 0.036, -0.19 + col * 0.032);
                slot.rotation.x = 0.45;
                root.add(slot);
            }
        }
    }
    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(-0.35, -0.16);
    wedgeShape.lineTo(-0.04, -0.16);
    wedgeShape.lineTo(0.16, 0.21);
    wedgeShape.lineTo(-0.35, 0.21);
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
    const filterLeft = createFilterCassette(0.34, 0.19, mats.chromeTrim, mats.aluminumFilter, mats.darkChassis);
    filterLeft.position.set(-0.19, -0.142, -0.2);
    root.add(filterLeft);
    const filterRight = createFilterCassette(0.34, 0.19, mats.chromeTrim, mats.aluminumFilter, mats.darkChassis);
    filterRight.position.set(0.19, -0.142, -0.2);
    root.add(filterRight);
    const spotLeft = createSpotLightPod(0.026, mats.chromeTrim, mats.ledLens);
    spotLeft.position.set(-0.32, -0.142, -0.09);
    root.add(spotLeft);
    const spotRight = createSpotLightPod(0.026, mats.chromeTrim, mats.ledLens);
    spotRight.position.set(0.32, -0.142, -0.09);
    root.add(spotRight);
    const glassPivot = new THREE.Group();
    glassPivot.position.set(0, 0.05, 0.12);
    glassPivot.rotation.x = 0.58;
    root.add(glassPivot);
    const backGlassShape = new THREE.Shape();
    backGlassShape.moveTo(-0.69, -0.28);
    backGlassShape.lineTo(0.69, -0.28);
    backGlassShape.lineTo(0.58, 0.27);
    backGlassShape.lineTo(-0.58, 0.27);
    backGlassShape.closePath();
    const backGlassGeo = new THREE.ExtrudeGeometry(backGlassShape, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
    });
    backGlassGeo.translate(0, 0, -0.012);
    const backGlass = new THREE.Mesh(backGlassGeo, mats.blackGlass);
    backGlass.castShadow = true;
    glassPivot.add(backGlass);
    const topStripShape = new THREE.Shape();
    topStripShape.moveTo(-0.6, 0.115);
    topStripShape.lineTo(0.6, 0.115);
    topStripShape.lineTo(0.58, 0.27);
    topStripShape.lineTo(-0.58, 0.27);
    topStripShape.closePath();
    const topStripGeo = new THREE.ExtrudeGeometry(topStripShape, {
        depth: 0.014,
        bevelEnabled: true,
        bevelThickness: 0.003,
        bevelSize: 0.003,
        bevelSegments: 2,
    });
    topStripGeo.translate(0, 0, 0.004);
    const topStrip = new THREE.Mesh(topStripGeo, mats.blackGlass);
    glassPivot.add(topStrip);
    const touchGeo = new THREE.PlaneGeometry(0.46, 0.052);
    const touchPanel = new THREE.Mesh(touchGeo, mats.touchPanelDark);
    touchPanel.position.set(0, 0.19, 0.022);
    glassPivot.add(touchPanel);
    const topLabelGeo = new THREE.PlaneGeometry(0.095, 0.085);
    const topLabel = new THREE.Mesh(topLabelGeo, mats.energySticker);
    topLabel.position.set(-0.48, 0.2, 0.022);
    glassPivot.add(topLabel);
    const gapGeo = new THREE.BoxGeometry(1.16, 0.022, 0.014);
    const gap = new THREE.Mesh(gapGeo, mats.recessBlack);
    gap.position.set(0, 0.102, 0.004);
    glassPivot.add(gap);
    const lowerDoorShape = new THREE.Shape();
    lowerDoorShape.moveTo(-0.63, -0.235);
    lowerDoorShape.lineTo(0.63, -0.235);
    lowerDoorShape.lineTo(0.57, 0.088);
    lowerDoorShape.lineTo(-0.57, 0.088);
    lowerDoorShape.closePath();
    const lowerDoorGeo = new THREE.ExtrudeGeometry(lowerDoorShape, {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
    });
    lowerDoorGeo.translate(0, 0, 0.008);
    const lowerDoor = new THREE.Mesh(lowerDoorGeo, mats.blackGlass);
    lowerDoor.castShadow = true;
    glassPivot.add(lowerDoor);
    const emblemGeo = new THREE.BoxGeometry(0.06, 0.014, 0.004);
    const emblem = new THREE.Mesh(emblemGeo, mats.chromeTrim);
    emblem.position.set(0, 0.052, 0.031);
    glassPivot.add(emblem);
    const doorLabelGeo = new THREE.PlaneGeometry(0.085, 0.13);
    const doorLabel = new THREE.Mesh(doorLabelGeo, mats.energySticker);
    doorLabel.position.set(0.51, -0.14, 0.031);
    glassPivot.add(doorLabel);
    return root;
}
