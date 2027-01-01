import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
export function buildFridgeCombiWhite(mats: HoodMaterialLibrary): THREE.Group {
    const root = new THREE.Group();
    const cabinetGeo = new THREE.BoxGeometry(0.68, 1.76, 0.62);
    const cabinet = new THREE.Mesh(cabinetGeo, mats.pearlWhite);
    cabinet.position.set(0, 0.01, -0.04);
    cabinet.castShadow = true;
    root.add(cabinet);
    const upperDoorGeo = new THREE.BoxGeometry(0.675, 1.03, 0.058);
    const upperDoor = new THREE.Mesh(upperDoorGeo, mats.pearlWhite);
    upperDoor.position.set(0, 0.365, 0.295);
    upperDoor.castShadow = true;
    const lowerDoorGeo = new THREE.BoxGeometry(0.675, 0.67, 0.058);
    const lowerDoor = new THREE.Mesh(lowerDoorGeo, mats.pearlWhite);
    lowerDoor.position.set(0, -0.515, 0.295);
    lowerDoor.castShadow = true;
    root.add(upperDoor, lowerDoor);
    const gasketGeo = new THREE.BoxGeometry(0.66, 0.024, 0.05);
    const gasket = new THREE.Mesh(gasketGeo, mats.recessBlack);
    gasket.position.set(0, -0.165, 0.285);
    root.add(gasket);
    const upperHandleGeo = new THREE.BoxGeometry(0.036, 0.72, 0.032);
    const upperHandle = new THREE.Mesh(upperHandleGeo, mats.silverSteel);
    upperHandle.position.set(-0.275, 0.26, 0.335);
    const lowerHandleGeo = new THREE.BoxGeometry(0.036, 0.42, 0.032);
    const lowerHandle = new THREE.Mesh(lowerHandleGeo, mats.silverSteel);
    lowerHandle.position.set(-0.275, -0.44, 0.335);
    root.add(upperHandle, lowerHandle);
    const dispGeo = new THREE.PlaneGeometry(0.042, 0.19);
    const disp = new THREE.Mesh(dispGeo, mats.fridgeDisplayVertical);
    disp.position.set(0.04, 0.63, 0.326);
    root.add(disp);
    const brandGeo = new THREE.BoxGeometry(0.085, 0.016, 0.004);
    const brand = new THREE.Mesh(brandGeo, mats.chromeTrim);
    brand.position.set(0.04, 0.79, 0.326);
    root.add(brand);
    const dispCapGeo = new THREE.BoxGeometry(0.14, 0.048, 0.014);
    const dispCap = new THREE.Mesh(dispCapGeo, mats.recessBlack);
    dispCap.position.set(0.04, 0.145, 0.326);
    root.add(dispCap);
    const dispBackGeo = new THREE.BoxGeometry(0.14, 0.16, 0.01);
    const dispBack = new THREE.Mesh(dispBackGeo, mats.silverSteel);
    dispBack.position.set(0.04, 0.045, 0.324);
    root.add(dispBack);
    const stickerGeo = new THREE.PlaneGeometry(0.068, 0.18);
    const sticker = new THREE.Mesh(stickerGeo, mats.energySticker);
    sticker.position.set(0.285, 0.69, 0.326);
    root.add(sticker);
    const footGeo = new THREE.CylinderGeometry(0.022, 0.025, 0.03, 14);
    for (const fx of [-0.29, 0.29]) {
        for (const fz of [-0.28, 0.24]) {
            const foot = new THREE.Mesh(footGeo, mats.recessBlack);
            foot.position.set(fx, -0.875, fz);
            root.add(foot);
        }
    }
    return root;
}
