import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
export function buildFridgeTwinSteel(mats: HoodMaterialLibrary): THREE.Group {
    const root = new THREE.Group();
    const cabGeo = new THREE.BoxGeometry(0.52, 1.72, 0.6);
    const leftCab = new THREE.Mesh(cabGeo, mats.silverSteel);
    leftCab.position.set(-0.272, 0.01, -0.03);
    leftCab.castShadow = true;
    const rightCab = new THREE.Mesh(cabGeo, mats.silverSteel);
    rightCab.position.set(0.272, 0.01, -0.03);
    rightCab.castShadow = true;
    root.add(leftCab, rightCab);
    const gapGeo = new THREE.BoxGeometry(0.03, 1.7, 0.58);
    const gap = new THREE.Mesh(gapGeo, mats.recessBlack);
    gap.position.set(0, 0.01, -0.03);
    root.add(gap);
    const doorGeo = new THREE.BoxGeometry(0.515, 1.71, 0.062);
    const leftDoor = new THREE.Mesh(doorGeo, mats.silverSteel);
    leftDoor.position.set(-0.272, 0.01, 0.3);
    leftDoor.castShadow = true;
    const rightDoor = new THREE.Mesh(doorGeo, mats.silverSteel);
    rightDoor.position.set(0.272, 0.01, 0.3);
    rightDoor.castShadow = true;
    root.add(leftDoor, rightDoor);
    const dispFrameGeo = new THREE.BoxGeometry(0.052, 0.21, 0.008);
    const dispFaceGeo = new THREE.PlaneGeometry(0.044, 0.196);
    for (const dx of [-0.272, 0.272]) {
        const frame = new THREE.Mesh(dispFrameGeo, mats.recessBlack);
        frame.position.set(dx, 0.56, 0.332);
        const face = new THREE.Mesh(dispFaceGeo, mats.fridgeDisplayVertical);
        face.position.set(dx, 0.56, 0.337);
        root.add(frame, face);
    }
    const badgeGeo = new THREE.BoxGeometry(0.08, 0.012, 0.004);
    for (const bx of [-0.41, 0.41]) {
        const badge = new THREE.Mesh(badgeGeo, mats.chromeTrim);
        badge.position.set(bx, 0.79, 0.333);
        root.add(badge);
    }
    const barGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.56, 16);
    const standoffGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.046, 12);
    standoffGeo.rotateX(Math.PI / 2);
    for (const hx of [-0.052, 0.052]) {
        const bar = new THREE.Mesh(barGeo, mats.chromeTrim);
        bar.position.set(hx, 0.16, 0.372);
        root.add(bar);
        for (const sy of [-0.08, 0.4]) {
            const standoff = new THREE.Mesh(standoffGeo, mats.silverSteel);
            standoff.position.set(hx, sy, 0.348);
            root.add(standoff);
        }
    }
    const dispBoxGeo = new THREE.BoxGeometry(0.15, 0.22, 0.014);
    const dispBox = new THREE.Mesh(dispBoxGeo, mats.darkChassis);
    dispBox.position.set(0.272, 0.06, 0.332);
    root.add(dispBox);
    const dispRecessGeo = new THREE.BoxGeometry(0.125, 0.19, 0.016);
    const dispRecess = new THREE.Mesh(dispRecessGeo, mats.recessBlack);
    dispRecess.position.set(0.272, 0.055, 0.334);
    root.add(dispRecess);
    const leverGeo = new THREE.BoxGeometry(0.058, 0.05, 0.036);
    const lever = new THREE.Mesh(leverGeo, mats.chromeTrim);
    lever.position.set(0.272, 0.12, 0.344);
    root.add(lever);
    const spoutGeo = new THREE.CylinderGeometry(0.012, 0.01, 0.045, 14);
    const spout = new THREE.Mesh(spoutGeo, mats.silverSteel);
    spout.position.set(0.272, 0.085, 0.346);
    root.add(spout);
    const footGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.025, 14);
    for (const fx of [-0.48, -0.06, 0.06, 0.48]) {
        for (const fz of [-0.26, 0.26]) {
            const foot = new THREE.Mesh(footGeo, mats.recessBlack);
            foot.position.set(fx, -0.86, fz);
            root.add(foot);
        }
    }
    return root;
}
