import * as THREE from 'three';
import type { HoodMaterialLibrary } from './materials';
export interface LitApplianceResult {
    group: THREE.Group;
    setLit: (lit: boolean) => void;
}
export function createGasBurnerAssembly(radius: number, isWok: boolean, mats: HoodMaterialLibrary): {
    burnerGroup: THREE.Group;
    flameGroup: THREE.Group;
} {
    const burnerGroup = new THREE.Group();
    const collarGeo = new THREE.CylinderGeometry(radius * 1.12, radius * 1.18, 0.006, 28);
    const collar = new THREE.Mesh(collarGeo, mats.recessBlack);
    collar.position.y = 0.002;
    burnerGroup.add(collar);
    const cupGeo = new THREE.CylinderGeometry(radius * 0.92, radius * 0.74, 0.018, 28);
    const cup = new THREE.Mesh(cupGeo, mats.burnerAluminum);
    cup.position.y = 0.011;
    burnerGroup.add(cup);
    const capGeo = new THREE.CylinderGeometry(radius * 0.96, radius * 1.0, 0.008, 28);
    const cap = new THREE.Mesh(capGeo, mats.castIron);
    cap.position.y = 0.023;
    burnerGroup.add(cap);
    if (isWok) {
        const innerCupGeo = new THREE.CylinderGeometry(radius * 0.42, radius * 0.36, 0.024, 24);
        const innerCup = new THREE.Mesh(innerCupGeo, mats.burnerAluminum);
        innerCup.position.y = 0.016;
        burnerGroup.add(innerCup);
        const innerCapGeo = new THREE.CylinderGeometry(radius * 0.45, radius * 0.46, 0.008, 24);
        const innerCap = new THREE.Mesh(innerCapGeo, mats.castIron);
        innerCap.position.y = 0.03;
        burnerGroup.add(innerCap);
    }
    const flameGroup = new THREE.Group();
    flameGroup.visible = false;
    const createCrown = (rBase: number, rTip: number, height: number, yBase: number, rotY = 0) => {
        const crownGeo = new THREE.CylinderGeometry(rTip, rBase, height, 36, 1, true);
        const crown = new THREE.Mesh(crownGeo, mats.gasFlameRing);
        crown.position.y = yBase + height * 0.5;
        crown.rotation.y = rotY;
        crown.renderOrder = 4;
        flameGroup.add(crown);
    };
    createCrown(radius * 0.9, radius * 1.4, 0.044, 0.012, 0);
    createCrown(radius * 0.92, radius * 1.26, 0.052, 0.015, 0.11);
    if (isWok) {
        createCrown(radius * 0.4, radius * 0.64, 0.04, 0.018, 0.08);
    }
    const glowSize = radius * 3.1;
    const glowGeo = new THREE.PlaneGeometry(glowSize, glowSize);
    glowGeo.rotateX(-Math.PI / 2);
    const glowMesh = new THREE.Mesh(glowGeo, mats.gasFlameGlow);
    glowMesh.position.y = 0.007;
    glowMesh.renderOrder = 3;
    flameGroup.add(glowMesh);
    burnerGroup.add(flameGroup);
    return { burnerGroup, flameGroup };
}
export function createSpiderTrivet(outerRadius: number, mats: HoodMaterialLibrary): THREE.Group {
    const trivet = new THREE.Group();
    const ringGeo = new THREE.TorusGeometry(outerRadius * 0.56, 0.008, 8, 28);
    ringGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, mats.castIron);
    ring.position.y = 0.034;
    trivet.add(ring);
    const armLen = outerRadius * 0.95;
    const armGeo = new THREE.BoxGeometry(armLen, 0.014, 0.013);
    const footGeo = new THREE.BoxGeometry(0.022, 0.032, 0.015);
    for (let i = 0; i < 4; i += 1) {
        const angle = Math.PI / 4 + (i * Math.PI) / 2;
        const armWrap = new THREE.Group();
        armWrap.rotation.y = angle;
        const arm = new THREE.Mesh(armGeo, mats.castIron);
        arm.position.set(outerRadius * 0.62, 0.036, 0);
        arm.rotation.z = -0.05;
        armWrap.add(arm);
        const foot = new THREE.Mesh(footGeo, mats.castIron);
        foot.position.set(outerRadius * 1.05, 0.018, 0);
        armWrap.add(foot);
        trivet.add(armWrap);
    }
    return trivet;
}
export function createContinuousGrate(width: number, depth: number, ringCentersZ: readonly number[], ringRadius: number, mats: HoodMaterialLibrary): THREE.Group {
    const grate = new THREE.Group();
    const barThick = 0.014;
    const barH = 0.032;
    const hw = width / 2;
    const hd = depth / 2;
    const sideBarGeo = new THREE.BoxGeometry(barThick, barH, depth);
    const frontBackGeo = new THREE.BoxGeometry(width, barH, barThick);
    const leftBar = new THREE.Mesh(sideBarGeo, mats.castIron);
    leftBar.position.set(-hw + barThick * 0.5, barH * 0.5, 0);
    const rightBar = new THREE.Mesh(sideBarGeo, mats.castIron);
    rightBar.position.set(hw - barThick * 0.5, barH * 0.5, 0);
    const topBar = new THREE.Mesh(frontBackGeo, mats.castIron);
    topBar.position.set(0, barH * 0.5, -hd + barThick * 0.5);
    const botBar = new THREE.Mesh(frontBackGeo, mats.castIron);
    botBar.position.set(0, barH * 0.5, hd - barThick * 0.5);
    grate.add(leftBar, rightBar, topBar, botBar);
    if (ringCentersZ.length === 2) {
        const midBar = new THREE.Mesh(frontBackGeo, mats.castIron);
        midBar.position.set(0, barH * 0.5, 0);
        grate.add(midBar);
    }
    const fingerGeo = new THREE.BoxGeometry(ringRadius * 0.85, 0.014, 0.012);
    for (const cz of ringCentersZ) {
        const ringGeo = new THREE.TorusGeometry(ringRadius, 0.007, 8, 28);
        ringGeo.rotateX(Math.PI / 2);
        const ring = new THREE.Mesh(ringGeo, mats.castIron);
        ring.position.set(0, barH - 0.002, cz);
        grate.add(ring);
        for (let i = 0; i < 4; i += 1) {
            const fWrap = new THREE.Group();
            fWrap.position.set(0, barH - 0.001, cz);
            fWrap.rotation.y = (i * Math.PI) / 2;
            const finger = new THREE.Mesh(fingerGeo, mats.castIron);
            finger.position.set(ringRadius * 0.92, 0, 0);
            fWrap.add(finger);
            grate.add(fWrap);
        }
    }
    return grate;
}
export function createStoveKnob(mats: HoodMaterialLibrary, style: 'steel' | 'black-chrome'): THREE.Group {
    const knob = new THREE.Group();
    const collarGeo = new THREE.CylinderGeometry(0.024, 0.027, 0.008, 24);
    const collar = new THREE.Mesh(collarGeo, style === 'steel' ? mats.brushedSteel : mats.chromeTrim);
    collar.position.y = 0.004;
    knob.add(collar);
    const bodyGeo = new THREE.CylinderGeometry(0.019, 0.022, 0.022, 24);
    const body = new THREE.Mesh(bodyGeo, style === 'steel' ? mats.chromeTrim : mats.darkChassis);
    body.position.y = 0.017;
    knob.add(body);
    const pointerGeo = new THREE.BoxGeometry(0.004, 0.005, 0.014);
    const pointer = new THREE.Mesh(pointerGeo, style === 'steel' ? mats.recessBlack : mats.chromeTrim);
    pointer.position.set(0, 0.028, -0.006);
    knob.add(pointer);
    return knob;
}
export function createRadiantZoneGlow(radius: number, mats: HoodMaterialLibrary): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(radius * 1.9, radius * 1.9);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mats.radiantCoilGlow);
    mesh.visible = false;
    mesh.renderOrder = 3;
    return mesh;
}
