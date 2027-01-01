import * as THREE from 'three';
import { createContinuousGrate, createGasBurnerAssembly, createStoveKnob, type LitApplianceResult, } from '../../cooktopHelpers';
import type { HoodMaterialLibrary } from '../../materials';
export function buildHobSteel3(mats: HoodMaterialLibrary): LitApplianceResult {
    const root = new THREE.Group();
    const flameGroups: THREE.Group[] = [];
    const knobs: THREE.Group[] = [];
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.055, 0.64), mats.darkChassis);
    chassis.position.set(0, -0.028, 0);
    root.add(chassis);
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.022, 0.72), mats.brushedSteel);
    tray.position.set(0, 0.008, 0);
    tray.castShadow = true;
    root.add(tray);
    const rimH = 0.012;
    const sideRimGeo = new THREE.BoxGeometry(0.026, rimH, 0.72);
    const tbRimGeo = new THREE.BoxGeometry(0.86, rimH, 0.026);
    const lRim = new THREE.Mesh(sideRimGeo, mats.silverSteel);
    lRim.position.set(-0.417, 0.022, 0);
    const rRim = new THREE.Mesh(sideRimGeo, mats.silverSteel);
    rRim.position.set(0.417, 0.022, 0);
    const tRim = new THREE.Mesh(tbRimGeo, mats.silverSteel);
    tRim.position.set(0, 0.022, -0.347);
    const bRim = new THREE.Mesh(tbRimGeo, mats.silverSteel);
    bRim.position.set(0, 0.022, 0.347);
    root.add(lRim, rRim, tRim, bRim);
    const consoleBezel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.024, 0.095), mats.silverSteel);
    consoleBezel.position.set(0.18, 0.024, 0.285);
    consoleBezel.rotation.x = 0.14;
    root.add(consoleBezel);
    for (let i = 0; i < 3; i += 1) {
        const knob = createStoveKnob(mats, 'steel');
        knob.position.set(0.08 + i * 0.095, 0.036, 0.285);
        knob.rotation.x = 0.14;
        root.add(knob);
        knobs.push(knob);
    }
    const burners: Array<[
        number,
        number,
        number,
        boolean
    ]> = [
        [-0.19, -0.14, 0.068, false],
        [-0.19, 0.13, 0.052, false],
        [0.19, -0.02, 0.09, true],
    ];
    for (const [bx, bz, r, isWok] of burners) {
        const { burnerGroup, flameGroup } = createGasBurnerAssembly(r, isWok, mats);
        burnerGroup.position.set(bx, 0.02, bz);
        root.add(burnerGroup);
        flameGroups.push(flameGroup);
    }
    const leftGrate = createContinuousGrate(0.36, 0.6, [-0.14, 0.13], 0.105, mats);
    leftGrate.position.set(-0.19, 0.019, 0);
    const rightGrate = createContinuousGrate(0.36, 0.44, [0], 0.132, mats);
    rightGrate.position.set(0.19, 0.019, -0.02);
    root.add(leftGrate, rightGrate);
    return {
        group: root,
        setLit: (lit: boolean) => {
            for (const fg of flameGroups)
                fg.visible = lit;
            for (const k of knobs)
                k.rotation.y = lit ? -Math.PI * 0.5 : 0;
        },
    };
}
