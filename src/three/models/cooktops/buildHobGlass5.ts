import * as THREE from 'three';
import { createGasBurnerAssembly, createSpiderTrivet, createStoveKnob, type LitApplianceResult, } from '../../cooktopHelpers';
import type { HoodMaterialLibrary } from '../../materials';
export function buildHobGlass5(mats: HoodMaterialLibrary): LitApplianceResult {
    const root = new THREE.Group();
    const flameGroups: THREE.Group[] = [];
    const knobs: THREE.Group[] = [];
    const chassisGeo = new THREE.BoxGeometry(1.08, 0.055, 0.64);
    const chassis = new THREE.Mesh(chassisGeo, mats.darkChassis);
    chassis.position.set(0, -0.028, 0);
    root.add(chassis);
    const deckGeo = new THREE.BoxGeometry(1.18, 0.024, 0.72);
    const deck = new THREE.Mesh(deckGeo, mats.blackGlass);
    deck.position.set(0, 0.008, 0);
    deck.castShadow = true;
    root.add(deck);
    const topFaceGeo = new THREE.PlaneGeometry(1.16, 0.7);
    topFaceGeo.rotateX(-Math.PI / 2);
    const topFace = new THREE.Mesh(topFaceGeo, mats.glassHob5Deck);
    topFace.position.set(0, 0.021, 0);
    root.add(topFace);
    const burners: Array<[
        number,
        number,
        number,
        boolean
    ]> = [
        [0, -0.02, 0.088, true],
        [-0.36, -0.14, 0.068, false],
        [-0.36, 0.14, 0.052, false],
        [0.36, -0.14, 0.072, false],
        [0.36, 0.14, 0.064, false],
    ];
    for (const [bx, bz, r, isWok] of burners) {
        const { burnerGroup, flameGroup } = createGasBurnerAssembly(r, isWok, mats);
        burnerGroup.position.set(bx, 0.022, bz);
        root.add(burnerGroup);
        flameGroups.push(flameGroup);
        const trivet = createSpiderTrivet(r * 1.48, mats);
        trivet.position.set(bx, 0.021, bz);
        root.add(trivet);
    }
    for (let i = 0; i < 5; i += 1) {
        const knob = createStoveKnob(mats, 'black-chrome');
        knob.position.set(-0.2 + i * 0.1, 0.021, 0.285);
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
