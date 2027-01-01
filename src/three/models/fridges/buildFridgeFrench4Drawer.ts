import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
export function buildFridgeFrench4Drawer(mats: HoodMaterialLibrary): THREE.Group {
    const root = new THREE.Group();
    const cabGeo = new THREE.BoxGeometry(0.92, 1.72, 0.62);
    const cab = new THREE.Mesh(cabGeo, mats.silverSteel);
    cab.position.set(0, 0.01, -0.04);
    cab.castShadow = true;
    root.add(cab);
    const upperDoorGeo = new THREE.BoxGeometry(0.45, 0.92, 0.062);
    const leftDoor = new THREE.Mesh(upperDoorGeo, mats.silverSteel);
    leftDoor.position.set(-0.23, 0.41, 0.298);
    leftDoor.castShadow = true;
    const rightDoor = new THREE.Mesh(upperDoorGeo, mats.silverSteel);
    rightDoor.position.set(0.23, 0.41, 0.298);
    rightDoor.castShadow = true;
    const midDrawerGeo = new THREE.BoxGeometry(0.915, 0.22, 0.062);
    const midDrawer = new THREE.Mesh(midDrawerGeo, mats.silverSteel);
    midDrawer.position.set(0, -0.18, 0.298);
    midDrawer.castShadow = true;
    const botDrawerGeo = new THREE.BoxGeometry(0.915, 0.52, 0.062);
    const botDrawer = new THREE.Mesh(botDrawerGeo, mats.silverSteel);
    botDrawer.position.set(0, -0.57, 0.298);
    botDrawer.castShadow = true;
    root.add(leftDoor, rightDoor, midDrawer, botDrawer);
    const vSeam = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.92, 0.05), mats.recessBlack);
    vSeam.position.set(0, 0.41, 0.286);
    const hSeam1 = new THREE.Mesh(new THREE.BoxGeometry(0.91, 0.018, 0.05), mats.recessBlack);
    hSeam1.position.set(0, -0.06, 0.286);
    const hSeam2 = new THREE.Mesh(new THREE.BoxGeometry(0.91, 0.018, 0.05), mats.recessBlack);
    hSeam2.position.set(0, -0.3, 0.286);
    root.add(vSeam, hSeam1, hSeam2);
    const dispBox = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.34, 0.016), mats.darkChassis);
    dispBox.position.set(-0.26, 0.34, 0.326);
    const dispAlcove = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.28, 0.018), mats.recessBlack);
    dispAlcove.position.set(-0.26, 0.32, 0.328);
    const chute = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.024), mats.chromeTrim);
    chute.position.set(-0.26, 0.41, 0.338);
    root.add(dispBox, dispAlcove, chute);
    const vHandleGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.72, 14);
    const standoffGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.044, 12);
    standoffGeo.rotateX(Math.PI / 2);
    for (const hx of [-0.045, 0.045]) {
        const h = new THREE.Mesh(vHandleGeo, mats.chromeTrim);
        h.position.set(hx, 0.41, 0.372);
        root.add(h);
        for (const sy of [0.1, 0.72]) {
            const m = new THREE.Mesh(standoffGeo, mats.silverSteel);
            m.position.set(hx, sy, 0.348);
            root.add(m);
        }
    }
    const hHandleGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.76, 14);
    hHandleGeo.rotateZ(Math.PI / 2);
    for (const hy of [-0.155, -0.44]) {
        const h = new THREE.Mesh(hHandleGeo, mats.chromeTrim);
        h.position.set(0, hy, 0.372);
        root.add(h);
        for (const sx of [-0.34, 0.34]) {
            const m = new THREE.Mesh(standoffGeo, mats.silverSteel);
            m.position.set(sx, hy, 0.348);
            root.add(m);
        }
    }
    const collarGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.032, 16);
    collarGeo.rotateZ(Math.PI / 2);
    const copperCollar = new THREE.Mesh(collarGeo, mats.copperAccent);
    copperCollar.position.set(0.32, -0.155, 0.372);
    root.add(copperCollar);
    const footGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.026, 14);
    for (const fx of [-0.41, 0.41]) {
        for (const fz of [-0.28, 0.25]) {
            const foot = new THREE.Mesh(footGeo, mats.recessBlack);
            foot.position.set(fx, -0.86, fz);
            root.add(foot);
        }
    }
    return root;
}
