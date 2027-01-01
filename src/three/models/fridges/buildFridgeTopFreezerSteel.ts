import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
export function buildFridgeTopFreezerSteel(mats: HoodMaterialLibrary): THREE.Group {
    const root = new THREE.Group();
    const cabinetGeo = new THREE.BoxGeometry(0.84, 1.66, 0.64);
    const cabinet = new THREE.Mesh(cabinetGeo, mats.silverSteel);
    cabinet.position.set(0, 0.01, -0.04);
    cabinet.castShadow = true;
    root.add(cabinet);
    const topDoorGeo = new THREE.BoxGeometry(0.835, 0.52, 0.062);
    const topDoor = new THREE.Mesh(topDoorGeo, mats.silverSteel);
    topDoor.position.set(0, 0.58, 0.305);
    topDoor.castShadow = true;
    const botDoorGeo = new THREE.BoxGeometry(0.835, 1.09, 0.062);
    const botDoor = new THREE.Mesh(botDoorGeo, mats.silverSteel);
    botDoor.position.set(0, -0.275, 0.305);
    botDoor.castShadow = true;
    root.add(topDoor, botDoor);
    const gapGeo = new THREE.BoxGeometry(0.82, 0.04, 0.05);
    const gap = new THREE.Mesh(gapGeo, mats.recessBlack);
    gap.position.set(0, 0.295, 0.295);
    root.add(gap);
    const topGroove = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.44, 0.018), mats.darkChassis);
    topGroove.position.set(-0.39, 0.58, 0.332);
    const botGroove = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.96, 0.018), mats.darkChassis);
    botGroove.position.set(-0.39, -0.275, 0.332);
    root.add(topGroove, botGroove);
    const ctrlFrameGeo = new THREE.BoxGeometry(0.76, 0.054, 0.008);
    const ctrlFrame = new THREE.Mesh(ctrlFrameGeo, mats.recessBlack);
    ctrlFrame.position.set(0.01, 0.352, 0.336);
    const ctrlFaceGeo = new THREE.PlaneGeometry(0.72, 0.044);
    const ctrlFace = new THREE.Mesh(ctrlFaceGeo, mats.fridgeDisplayHorizontal);
    ctrlFace.position.set(0.01, 0.352, 0.341);
    root.add(ctrlFrame, ctrlFace);
    const badgeGeo = new THREE.BoxGeometry(0.055, 0.018, 0.004);
    const badge = new THREE.Mesh(badgeGeo, mats.chromeTrim);
    badge.position.set(-0.31, 0.77, 0.338);
    root.add(badge);
    const dispBackGeo = new THREE.BoxGeometry(0.145, 0.19, 0.014);
    const dispBack = new THREE.Mesh(dispBackGeo, mats.darkChassis);
    dispBack.position.set(0.0, 0.04, 0.332);
    const dispCavityGeo = new THREE.BoxGeometry(0.115, 0.145, 0.016);
    const dispCavity = new THREE.Mesh(dispCavityGeo, mats.recessBlack);
    dispCavity.position.set(0.0, 0.03, 0.334);
    const leverGeo = new THREE.BoxGeometry(0.045, 0.04, 0.025);
    const lever = new THREE.Mesh(leverGeo, mats.chromeTrim);
    lever.position.set(0.0, 0.06, 0.342);
    root.add(dispBack, dispCavity, lever);
    const footGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.03, 14);
    for (const fx of [-0.36, 0.36]) {
        for (const fz of [-0.28, 0.24]) {
            const foot = new THREE.Mesh(footGeo, mats.recessBlack);
            foot.position.set(fx, -0.835, fz);
            root.add(foot);
        }
    }
    return root;
}
