import * as THREE from 'three';
import { createFilterCassette, createSpotLightPod } from '../geometryHelpers';
import type { HoodMaterialLibrary } from '../materials';
export function buildTBoxSteelHood(mats: HoodMaterialLibrary): THREE.Group {
    const root = new THREE.Group();
    const chimneyGeo = new THREE.BoxGeometry(0.46, 0.5, 0.3);
    const chimney = new THREE.Mesh(chimneyGeo, mats.brushedSteel);
    chimney.position.set(0, 0.3, -0.06);
    chimney.castShadow = true;
    root.add(chimney);
    const badgeGeo = new THREE.BoxGeometry(0.08, 0.035, 0.006);
    const badge = new THREE.Mesh(badgeGeo, mats.darkChassis);
    badge.position.set(0, 0.18, 0.092);
    root.add(badge);
    const deckShape = new THREE.Shape();
    deckShape.moveTo(-0.7, -0.038);
    deckShape.lineTo(0.7, -0.038);
    deckShape.lineTo(0.7, 0.038);
    deckShape.lineTo(-0.7, 0.038);
    deckShape.closePath();
    const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
        depth: 0.72,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.006,
        bevelSegments: 2,
    });
    deckGeo.translate(0, 0, -0.36);
    const deck = new THREE.Mesh(deckGeo, mats.brushedSteel);
    deck.position.set(0, 0.02, 0);
    deck.castShadow = true;
    root.add(deck);
    const blackStripGeo = new THREE.BoxGeometry(1.39, 0.056, 0.016);
    const blackStrip = new THREE.Mesh(blackStripGeo, mats.blackGlass);
    blackStrip.position.set(0, 0.026, 0.364);
    root.add(blackStrip);
    const touchStripGeo = new THREE.PlaneGeometry(0.44, 0.044);
    const touchStrip = new THREE.Mesh(touchStripGeo, mats.tboxTouchStrip);
    touchStrip.position.set(0, 0.026, 0.373);
    root.add(touchStrip);
    const filterPositions = [-0.41, 0, 0.41];
    for (const xPos of filterPositions) {
        const filter = createFilterCassette(0.38, 0.46, mats.chromeTrim, mats.aluminumFilter, mats.darkChassis);
        filter.position.set(xPos, -0.022, -0.02);
        root.add(filter);
    }
    const spotLeft = createSpotLightPod(0.032, mats.chromeTrim, mats.ledLens);
    spotLeft.position.set(-0.38, -0.022, 0.27);
    root.add(spotLeft);
    const spotRight = createSpotLightPod(0.032, mats.chromeTrim, mats.ledLens);
    spotRight.position.set(0.38, -0.022, 0.27);
    root.add(spotRight);
    return root;
}
