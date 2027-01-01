import * as THREE from 'three';
import { createCurvedGlassCanopyGeometry, createFilterCassette, createSpotLightPod, } from '../geometryHelpers';
import type { HoodMaterialLibrary } from '../materials';
export function buildCurvedSteelHood(mats: HoodMaterialLibrary): THREE.Group {
    const root = new THREE.Group();
    const dShape = new THREE.Shape();
    const radius = 0.22;
    dShape.moveTo(-radius, -0.12);
    dShape.lineTo(radius, -0.12);
    dShape.absarc(0, -0.12, radius, 0, Math.PI, false);
    dShape.closePath();
    const chimneyGeo = new THREE.ExtrudeGeometry(dShape, {
        depth: 0.56,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.004,
        bevelSegments: 2,
        curveSegments: 32,
    });
    chimneyGeo.rotateX(-Math.PI / 2);
    const chimney = new THREE.Mesh(chimneyGeo, mats.brushedSteel);
    chimney.position.set(0, 0.09, -0.02);
    chimney.castShadow = true;
    root.add(chimney);
    const plenumGeo = new THREE.BoxGeometry(0.74, 0.11, 0.5);
    const plenum = new THREE.Mesh(plenumGeo, mats.brushedSteel);
    plenum.position.set(0, 0.01, -0.01);
    root.add(plenum);
    const glassGeo = createCurvedGlassCanopyGeometry(1.44, 0.68, 0.15, 0.015);
    const glassCanopy = new THREE.Mesh(glassGeo, mats.tintedClearGlass);
    glassCanopy.position.set(0, 0.115, 0.01);
    glassCanopy.renderOrder = 2;
    root.add(glassCanopy);
    const fasciaGeo = new THREE.BoxGeometry(0.7, 0.074, 0.036);
    const fascia = new THREE.Mesh(fasciaGeo, mats.blackGlass);
    fascia.position.set(0, 0.048, 0.245);
    fascia.rotation.x = -0.16;
    root.add(fascia);
    const blueLcdGeo = new THREE.PlaneGeometry(0.42, 0.054);
    const blueLcd = new THREE.Mesh(blueLcdGeo, mats.blueLcdPanel);
    blueLcd.position.set(0, 0.048, 0.265);
    blueLcd.rotation.x = -0.16;
    root.add(blueLcd);
    const btnLeft = createSpotLightPod(0.017, mats.chromeTrim, mats.ledLens);
    btnLeft.rotation.x = Math.PI / 2 - 0.16;
    btnLeft.position.set(-0.275, 0.048, 0.262);
    root.add(btnLeft);
    const btnRight = createSpotLightPod(0.017, mats.chromeTrim, mats.ledLens);
    btnRight.rotation.x = Math.PI / 2 - 0.16;
    btnRight.position.set(0.275, 0.048, 0.262);
    root.add(btnRight);
    const filterLeft = createFilterCassette(0.29, 0.36, mats.chromeTrim, mats.aluminumFilter, mats.darkChassis);
    filterLeft.position.set(-0.155, -0.047, -0.02);
    root.add(filterLeft);
    const filterRight = createFilterCassette(0.29, 0.36, mats.chromeTrim, mats.aluminumFilter, mats.darkChassis);
    filterRight.position.set(0.155, -0.047, -0.02);
    root.add(filterRight);
    const spotLeft = createSpotLightPod(0.026, mats.chromeTrim, mats.ledLens);
    spotLeft.position.set(-0.28, -0.047, 0.17);
    root.add(spotLeft);
    const spotRight = createSpotLightPod(0.026, mats.chromeTrim, mats.ledLens);
    spotRight.position.set(0.28, -0.047, 0.17);
    root.add(spotRight);
    return root;
}
