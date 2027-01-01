import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
export function buildFridgeInstaviewBlack(mats: HoodMaterialLibrary): THREE.Group {
    const root = new THREE.Group();
    const cabGeo = new THREE.BoxGeometry(0.96, 1.74, 0.64);
    const cab = new THREE.Mesh(cabGeo, mats.charcoalMatte);
    cab.position.set(0, 0.01, -0.04);
    cab.castShadow = true;
    root.add(cab);
    const ulDoorGeo = new THREE.BoxGeometry(0.465, 0.88, 0.062);
    const ulDoor = new THREE.Mesh(ulDoorGeo, mats.charcoalMatte);
    ulDoor.position.set(-0.242, 0.44, 0.305);
    ulDoor.castShadow = true;
    root.add(ulDoor);
    const lowerDoorGeo = new THREE.BoxGeometry(0.465, 0.8, 0.062);
    const llDoor = new THREE.Mesh(lowerDoorGeo, mats.charcoalMatte);
    llDoor.position.set(-0.242, -0.45, 0.305);
    llDoor.castShadow = true;
    const lrDoor = new THREE.Mesh(lowerDoorGeo, mats.charcoalMatte);
    lrDoor.position.set(0.242, -0.45, 0.305);
    lrDoor.castShadow = true;
    root.add(llDoor, lrDoor);
    const hSeamGeo = new THREE.BoxGeometry(0.95, 0.03, 0.05);
    const hSeam = new THREE.Mesh(hSeamGeo, mats.recessBlack);
    hSeam.position.set(0, -0.025, 0.295);
    const vSeamGeo = new THREE.BoxGeometry(0.02, 1.72, 0.05);
    const vSeam = new THREE.Mesh(vSeamGeo, mats.recessBlack);
    vSeam.position.set(0, 0.01, 0.295);
    root.add(hSeam, vSeam);
    const dispBoxGeo = new THREE.BoxGeometry(0.22, 0.3, 0.018);
    const dispBox = new THREE.Mesh(dispBoxGeo, mats.recessBlack);
    dispBox.position.set(-0.242, 0.38, 0.332);
    root.add(dispBox);
    const spoutGeo = new THREE.CylinderGeometry(0.018, 0.015, 0.05, 14);
    const spout = new THREE.Mesh(spoutGeo, mats.chromeTrim);
    spout.position.set(-0.242, 0.45, 0.342);
    root.add(spout);
    const badgeGeo = new THREE.BoxGeometry(0.05, 0.018, 0.004);
    const badge = new THREE.Mesh(badgeGeo, mats.chromeTrim);
    badge.position.set(-0.4, 0.81, 0.338);
    root.add(badge);
    const urCenterX = 0.242;
    const urCenterY = 0.44;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.465, 0.1, 0.062), mats.charcoalMatte);
    topBar.position.set(urCenterX, 0.83, 0.305);
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(0.465, 0.1, 0.062), mats.charcoalMatte);
    botBar.position.set(urCenterX, 0.05, 0.305);
    const leftSideBar = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.68, 0.062), mats.charcoalMatte);
    leftSideBar.position.set(0.052, urCenterY, 0.305);
    const rightSideBar = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.68, 0.062), mats.charcoalMatte);
    rightSideBar.position.set(0.432, urCenterY, 0.305);
    root.add(topBar, botBar, leftSideBar, rightSideBar);
    const chamberBackGeo = new THREE.PlaneGeometry(0.32, 0.68);
    const chamberBack = new THREE.Mesh(chamberBackGeo, mats.fridgeInteriorGlow);
    chamberBack.position.set(urCenterX, urCenterY, 0.28);
    root.add(chamberBack);
    const shelfGeo = new THREE.BoxGeometry(0.31, 0.012, 0.055);
    const bottleBodyGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.13, 14);
    const bottleNeckGeo = new THREE.CylinderGeometry(0.009, 0.018, 0.04, 14);
    const shelfYs = [0.55, 0.34, 0.13];
    const shelfColors = [
        [mats.bottleCream, mats.bottleGreen, mats.bottleCream, mats.bottleGreen],
        [mats.bottleOrange, mats.bottleOrange, mats.bottleCream, mats.bottleOrange],
        [mats.bottleGreen, mats.bottleGreen, mats.bottleOrange, mats.bottleGreen],
    ];
    shelfYs.forEach((sy, sIdx) => {
        const shelf = new THREE.Mesh(shelfGeo, mats.tintedClearGlass);
        shelf.position.set(urCenterX, sy, 0.3);
        root.add(shelf);
        shelfColors[sIdx].forEach((bMat, bIdx) => {
            const bx = urCenterX - 0.105 + bIdx * 0.07;
            const body = new THREE.Mesh(bottleBodyGeo, bMat);
            body.position.set(bx, sy + 0.071, 0.302);
            const neck = new THREE.Mesh(bottleNeckGeo, bMat);
            neck.position.set(bx, sy + 0.152, 0.302);
            root.add(body, neck);
        });
    });
    const windowGlassGeo = new THREE.PlaneGeometry(0.305, 0.68);
    const windowGlass = new THREE.Mesh(windowGlassGeo, mats.instaViewGlass);
    windowGlass.position.set(urCenterX, urCenterY, 0.336);
    windowGlass.renderOrder = 2;
    root.add(windowGlass);
    const footGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.028, 14);
    for (const fx of [-0.42, 0.42]) {
        for (const fz of [-0.28, 0.25]) {
            const foot = new THREE.Mesh(footGeo, mats.recessBlack);
            foot.position.set(fx, -0.87, fz);
            root.add(foot);
        }
    }
    return root;
}
