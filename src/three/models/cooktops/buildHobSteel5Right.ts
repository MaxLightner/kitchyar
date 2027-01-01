import * as THREE from 'three';
import { createContinuousGrate, createGasBurnerAssembly, createStoveKnob, type LitApplianceResult, } from '../../cooktopHelpers';
import type { HoodMaterialLibrary } from '../../materials';
export function buildHobSteel5Right(mats: HoodMaterialLibrary): LitApplianceResult {
    const root = new THREE.Group();
    const flameGroups: THREE.Group[] = [];
    const knobs: THREE.Group[] = [];
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.055, 0.64), mats.darkChassis);
    chassis.position.set(0, -0.028, 0);
    root.add(chassis);
    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.02, 0.72), mats.brushedSteel);
    tray.position.set(0, 0.008, 0);
    tray.castShadow = true;
    root.add(tray);
    const rimH = 0.012;
    const sideRimGeo = new THREE.BoxGeometry(0.028, rimH, 0.72);
    const tbRimGeo = new THREE.BoxGeometry(1.22, rimH, 0.028);
    const lRim = new THREE.Mesh(sideRimGeo, mats.silverSteel);
    lRim.position.set(-0.596, 0.022, 0);
    const rRim = new THREE.Mesh(sideRimGeo, mats.silverSteel);
    rRim.position.set(0.596, 0.022, 0);
    const tRim = new THREE.Mesh(tbRimGeo, mats.silverSteel);
    tRim.position.set(0, 0.022, -0.346);
    const bRim = new THREE.Mesh(tbRimGeo, mats.silverSteel);
    bRim.position.set(0, 0.022, 0.346);
    root.add(lRim, rRim, tRim, bRim);
    const consoleGeo = new THREE.BoxGeometry(0.49, 0.024, 0.095);
    const consoleBezel = new THREE.Mesh(consoleGeo, mats.silverSteel);
    consoleBezel.position.set(0.28, 0.024, 0.285);
    consoleBezel.rotation.x = 0.14;
    root.add(consoleBezel);
    for (let i = 0; i < 5; i += 1) {
        const knob = createStoveKnob(mats, 'steel');
        knob.position.set(0.1 + i * 0.09, 0.036, 0.285);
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
        [-0.39, -0.14, 0.064, false],
        [-0.39, 0.14, 0.072, false],
        [-0.02, -0.14, 0.068, false],
        [-0.02, 0.11, 0.052, false],
        [0.37, -0.02, 0.092, true],
    ];
    for (const [bx, bz, r, isWok] of burners) {
        const { burnerGroup, flameGroup } = createGasBurnerAssembly(r, isWok, mats);
        burnerGroup.position.set(bx, 0.019, bz);
        root.add(burnerGroup);
        flameGroups.push(flameGroup);
    }
    const leftGrate = createContinuousGrate(0.35, 0.6, [-0.14, 0.14], 0.105, mats);
    leftGrate.position.set(-0.39, 0.018, 0);
    const midGrate = createContinuousGrate(0.34, 0.52, [-0.14, 0.11], 0.095, mats);
    midGrate.position.set(-0.02, 0.018, -0.02);
    const rightGrate = createContinuousGrate(0.36, 0.44, [0], 0.132, mats);
    rightGrate.position.set(0.37, 0.018, -0.02);
    root.add(leftGrate, midGrate, rightGrate);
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
