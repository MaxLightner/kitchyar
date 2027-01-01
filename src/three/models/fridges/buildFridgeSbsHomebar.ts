import * as THREE from 'three';
import type { HoodMaterialLibrary } from '../../materials';
export function buildFridgeSbsHomebar(mats: HoodMaterialLibrary): THREE.Group {
    const root = new THREE.Group();
    const cabinetGeo = new THREE.BoxGeometry(0.92, 1.72, 0.62);
    const cabinet = new THREE.Mesh(cabinetGeo, mats.darkTitaniumSteel);
    cabinet.position.set(0, 0.02, -0.04);
    cabinet.castShadow = true;
    root.add(cabinet);
    const hingeGeo = new THREE.BoxGeometry(0.11, 0.032, 0.14);
    for (const hx of [-0.39, 0.39]) {
        const hinge = new THREE.Mesh(hingeGeo, mats.darkChassis);
        hinge.position.set(hx, 0.89, 0.2);
        root.add(hinge);
    }
    const footGeo = new THREE.CylinderGeometry(0.024, 0.028, 0.045, 16);
    for (const fx of [-0.41, 0.41]) {
        for (const fz of [-0.28, 0.25]) {
            const foot = new THREE.Mesh(footGeo, mats.recessBlack);
            foot.position.set(fx, -0.86, fz);
            root.add(foot);
        }
    }
    const leftDoorGeo = new THREE.BoxGeometry(0.41, 1.7, 0.068);
    const leftDoor = new THREE.Mesh(leftDoorGeo, mats.darkTitaniumSteel);
    leftDoor.position.set(-0.255, 0.02, 0.305);
    leftDoor.castShadow = true;
    root.add(leftDoor);
    const rightDoorGeo = new THREE.BoxGeometry(0.49, 1.7, 0.068);
    const rightDoor = new THREE.Mesh(rightDoorGeo, mats.darkTitaniumSteel);
    rightDoor.position.set(0.215, 0.02, 0.305);
    rightDoor.castShadow = true;
    root.add(rightDoor);
    const seamGeo = new THREE.BoxGeometry(0.02, 1.7, 0.05);
    const seam = new THREE.Mesh(seamGeo, mats.recessBlack);
    seam.position.set(-0.04, 0.02, 0.292);
    root.add(seam);
    const dispFrameGeo = new THREE.BoxGeometry(0.21, 0.38, 0.016);
    const dispFrame = new THREE.Mesh(dispFrameGeo, mats.darkChassis);
    dispFrame.position.set(-0.275, 0.14, 0.342);
    root.add(dispFrame);
    const dispRecessGeo = new THREE.BoxGeometry(0.18, 0.25, 0.018);
    const dispRecess = new THREE.Mesh(dispRecessGeo, mats.recessBlack);
    dispRecess.position.set(-0.275, 0.09, 0.344);
    root.add(dispRecess);
    const dispLcdGeo = new THREE.PlaneGeometry(0.175, 0.085);
    const dispLcd = new THREE.Mesh(dispLcdGeo, mats.fridgeDisplayHorizontal);
    dispLcd.position.set(-0.275, 0.275, 0.352);
    root.add(dispLcd);
    const paddleGeo = new THREE.BoxGeometry(0.068, 0.08, 0.02);
    const paddle = new THREE.Mesh(paddleGeo, mats.chromeTrim);
    paddle.position.set(-0.275, 0.14, 0.354);
    root.add(paddle);
    const homebarTrimGeo = new THREE.BoxGeometry(0.32, 0.36, 0.012);
    const homebarTrim = new THREE.Mesh(homebarTrimGeo, mats.recessBlack);
    homebarTrim.position.set(0.225, 0.13, 0.338);
    root.add(homebarTrim);
    const homebarDoorGeo = new THREE.BoxGeometry(0.3, 0.34, 0.016);
    const homebarDoor = new THREE.Mesh(homebarDoorGeo, mats.darkTitaniumSteel);
    homebarDoor.position.set(0.225, 0.13, 0.341);
    root.add(homebarDoor);
    const badgeGeo = new THREE.BoxGeometry(0.075, 0.016, 0.004);
    const badge = new THREE.Mesh(badgeGeo, mats.chromeTrim);
    badge.position.set(0.37, 0.78, 0.341);
    root.add(badge);
    const buildBowedHandle = (xPos: number) => {
        const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(xPos, -0.45, 0.365), new THREE.Vector3(xPos, 0.1, 0.405), new THREE.Vector3(xPos, 0.64, 0.365));
        const tubeGeo = new THREE.TubeGeometry(curve, 20, 0.014, 12, false);
        const handle = new THREE.Mesh(tubeGeo, mats.silverSteel);
        root.add(handle);
        const standoffGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.032, 12);
        standoffGeo.rotateX(Math.PI / 2);
        for (const sy of [-0.45, 0.64]) {
            const mount = new THREE.Mesh(standoffGeo, mats.chromeTrim);
            mount.position.set(xPos, sy, 0.352);
            root.add(mount);
        }
    };
    buildBowedHandle(-0.095);
    buildBowedHandle(0.015);
    return root;
}
