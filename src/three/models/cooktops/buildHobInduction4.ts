import * as THREE from 'three';
import { createRadiantZoneGlow, type LitApplianceResult, } from '../../cooktopHelpers';
import type { HoodMaterialLibrary } from '../../materials';
export function buildHobInduction4(mats: HoodMaterialLibrary): LitApplianceResult {
    const root = new THREE.Group();
    const radiantZones: THREE.Mesh[] = [];
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.045, 0.64), mats.darkChassis);
    chassis.position.set(0, -0.024, 0);
    root.add(chassis);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.02, 0.72), mats.blackGlass);
    deck.position.set(0, 0.008, 0);
    deck.castShadow = true;
    root.add(deck);
    const topFaceGeo = new THREE.PlaneGeometry(1.11, 0.71);
    topFaceGeo.rotateX(-Math.PI / 2);
    const topFace = new THREE.Mesh(topFaceGeo, mats.inductionHob4Deck);
    topFace.position.set(0, 0.019, 0);
    root.add(topFace);
    const zones: Array<[
        number,
        number,
        number
    ]> = [
        [-0.28, -0.14, 0.116],
        [-0.28, 0.13, 0.14],
        [0.28, -0.14, 0.134],
        [0.28, 0.13, 0.106],
    ];
    for (const [zx, zz, r] of zones) {
        const glow = createRadiantZoneGlow(r, mats);
        glow.position.set(zx, 0.021, zz);
        root.add(glow);
        radiantZones.push(glow);
    }
    return {
        group: root,
        setLit: (lit: boolean) => {
            for (const rz of radiantZones)
                rz.visible = lit;
        },
    };
}
