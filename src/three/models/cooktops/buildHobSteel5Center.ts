import * as THREE from 'three';
import { createContinuousGrate, createGasBurnerAssembly, createStoveKnob, type LitApplianceResult, } from '../../cooktopHelpers';
import type { HoodMaterialLibrary } from '../../materials';
export function buildHobSteel5Center(mats: HoodMaterialLibrary): LitApplianceResult {
    const root = new THREE.Group();
    const flameGroups: THREE.Group[] = [];
    const knobs: THREE.Group[] = [];
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.055, 0.64), mats.darkChassis);
    chassis.position.set(0, -0.028, 0);
    root.add(chassis);
    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.022, 0.72), mats.brushedSteel);
    tray.position.set(0, 0.008, 0);
    tray.castShadow = true;
    root.add(tray);
    const consoleBezel = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.022, 0.09), mats.silverSteel);
    consoleBezel.position.set(0.26, 0.024, 0.29);
    consoleBezel.rotation.x = 0.12;
    root.add(consoleBezel);
    for (let i = 0; i < 5; i += 1) {
        const knob = createStoveKnob(mats, 'black-chrome');
        knob.position.set(0.06 + i * 0.095, 0.036, 0.29);
        knob.rotation.x = 0.12;
        root.add(knob);
        knobs.push(knob);
    }
    const burners: Array<[
        number,
        number,
        number,
        boolean
    ]> = [
        [-0.38, -0.14, 0.068, false],
        [-0.38, 0.13, 0.052, false],
        [0.0, -0.02, 0.092, true],
        [0.38, -0.14, 0.072, false],
        [0.38, 0.11, 0.062, false],
    ];
    for (const [bx, bz, r, isWok] of burners) {
        const { burnerGroup, flameGroup } = createGasBurnerAssembly(r, isWok, mats);
        burnerGroup.position.set(bx, 0.02, bz);
        root.add(burnerGroup);
        flameGroups.push(flameGroup);
    }
    const leftGrate = createContinuousGrate(0.35, 0.58, [-0.14, 0.13], 0.105, mats);
    leftGrate.position.set(-0.38, 0.019, 0);
    const centerGrate = createContinuousGrate(0.38, 0.5, [0], 0.134, mats);
    centerGrate.position.set(0.0, 0.019, -0.02);
    const rightGrate = createContinuousGrate(0.35, 0.48, [-0.12, 0.13], 0.102, mats);
    rightGrate.position.set(0.38, 0.019, -0.02);
    root.add(leftGrate, centerGrate, rightGrate);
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
