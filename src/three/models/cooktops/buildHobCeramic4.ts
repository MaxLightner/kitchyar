import * as THREE from 'three';
import { createRadiantZoneGlow, type LitApplianceResult, } from '../../cooktopHelpers';
import type { HoodMaterialLibrary } from '../../materials';
export function buildHobCeramic4(mats: HoodMaterialLibrary): LitApplianceResult {
    const root = new THREE.Group();
    const radiantZones: THREE.Mesh[] = [];
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.045, 0.64), mats.darkChassis);
    chassis.position.set(0, -0.024, 0);
    root.add(chassis);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.02, 0.72), mats.blackGlass);
    deck.position.set(0, 0.008, 0);
    deck.castShadow = true;
    root.add(deck);
    const topFaceGeo = new THREE.PlaneGeometry(1.13, 0.71);
    topFaceGeo.rotateX(-Math.PI / 2);
    const topFace = new THREE.Mesh(topFaceGeo, mats.ceramicHob4Deck);
    topFace.position.set(0, 0.019, 0);
    root.add(topFace);
    const zones: Array<[
        number,
        number,
        number
    ]> = [
        [-0.33, -0.11, 0.125],
        [-0.21, 0.15, 0.088],
        [0.0, -0.05, 0.148],
        [0.31, -0.15, 0.105],
        [0.31, 0.08, 0.105],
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
