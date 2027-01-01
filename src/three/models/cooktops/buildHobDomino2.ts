import * as THREE from 'three';
import { createGasBurnerAssembly, createSpiderTrivet, createStoveKnob, type LitApplianceResult, } from '../../cooktopHelpers';
import type { HoodMaterialLibrary } from '../../materials';
export function buildHobDomino2(mats: HoodMaterialLibrary): LitApplianceResult {
    const root = new THREE.Group();
    const flameGroups: THREE.Group[] = [];
    const knobs: THREE.Group[] = [];
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.055, 0.78), mats.darkChassis);
    chassis.position.set(0, -0.028, 0);
    root.add(chassis);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.024, 0.86), mats.blackGlass);
    deck.position.set(0, 0.008, 0);
    deck.castShadow = true;
    root.add(deck);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.003, 0.016), mats.chromeTrim);
    badge.position.set(0, 0.021, 0.395);
    root.add(badge);
    const burners: Array<[
        number,
        number
    ]> = [
        [-0.17, 0.082],
        [0.14, 0.068],
    ];
    for (const [bz, r] of burners) {
        const { burnerGroup, flameGroup } = createGasBurnerAssembly(r, false, mats);
        burnerGroup.position.set(0, 0.021, bz);
        root.add(burnerGroup);
        flameGroups.push(flameGroup);
        const trivet = createSpiderTrivet(r * 1.62, mats);
        trivet.position.set(0, 0.021, bz);
        root.add(trivet);
    }
    for (const kx of [-0.1, 0.1]) {
        const knob = createStoveKnob(mats, 'black-chrome');
        knob.position.set(kx, 0.021, 0.35);
        root.add(knob);
        knobs.push(knob);
    }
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
