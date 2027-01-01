import * as THREE from 'three';
import type { HoodMaterialLibrary } from './materials';

/**
 * Creates a rounded rectangle Shape (CCW) or Path (CW) centered at (cx, cy).
 */
export function createRoundedRectOutline(
  cx: number,
  cy: number,
  width: number,
  height: number,
  radius: number,
  clockwise: boolean,
): THREE.Path {
  const path = clockwise ? new THREE.Path() : new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw * 0.9, hh * 0.9);

  if (!clockwise) {
    // CCW outer contour
    path.moveTo(cx - hw + r, cy - hh);
    path.lineTo(cx + hw - r, cy - hh);
    path.quadraticCurveTo(cx + hw, cy - hh, cx + hw, cy - hh + r);
    path.lineTo(cx + hw, cy + hh - r);
    path.quadraticCurveTo(cx + hw, cy + hh, cx + hw - r, cy + hh);
    path.lineTo(cx - hw + r, cy + hh);
    path.quadraticCurveTo(cx - hw, cy + hh, cx - hw, cy + hh - r);
    path.lineTo(cx - hw, cy - hh + r);
    path.quadraticCurveTo(cx - hw, cy - hh, cx - hw + r, cy - hh);
  } else {
    // CW hole contour
    path.moveTo(cx - hw + r, cy - hh);
    path.quadraticCurveTo(cx - hw, cy - hh, cx - hw, cy - hh + r);
    path.lineTo(cx - hw, cy + hh - r);
    path.quadraticCurveTo(cx - hw, cy + hh, cx - hw + r, cy + hh);
    path.lineTo(cx + hw - r, cy + hh);
    path.quadraticCurveTo(cx + hw, cy + hh, cx + hw, cy + hh - r);
    path.lineTo(cx + hw, cy - hh + r);
    path.quadraticCurveTo(cx + hw, cy - hh, cx + hw - r, cy - hh);
    path.lineTo(cx - hw + r, cy - hh);
  }
  return path;
}

/**
 * Builds a CW-wound hole Path in shape coordinates (x, -z) from XZ points.
 */
export function createHolePathFromXZ(ptsXZ: Array<[number, number]>): THREE.Path {
  const vecs = ptsXZ.map(([x, z]) => new THREE.Vector2(x, -z));
  // ExtrudeGeometry requires holes to wind opposite to CCW outer shapes (i.e. CW in shape XY)
  if (!THREE.ShapeUtils.isClockWise(vecs)) {
    vecs.reverse();
  }
  const path = new THREE.Path();
  vecs.forEach((v, idx) => {
    if (idx === 0) path.moveTo(v.x, v.y);
    else path.lineTo(v.x, v.y);
  });
  path.closePath();
  return path;
}

/**
 * Adds a rotated rounded-rectangle hole (guaranteed CW winding in shape space)
 * matching Three.js rotation.y = rotY in world XZ.
 */
export function addRotatedRoundedHole(
  shape: THREE.Shape,
  cx: number,
  cz: number,
  width: number,
  depth: number,
  radius: number,
  rotY: number,
): void {
  const hw = width / 2;
  const hh = depth / 2;
  const r = Math.min(radius, hw * 0.85, hh * 0.85);
  const segs = 4;

  const localPts: Array<[number, number]> = [];
  const corners: Array<[number, number, number]> = [
    [-hw + r, -hh + r, Math.PI],
    [hw - r, -hh + r, -Math.PI * 0.5],
    [hw - r, hh - r, 0],
    [-hw + r, hh - r, Math.PI * 0.5],
  ];
  for (const [kx, kz, startA] of corners) {
    for (let s = 0; s <= segs; s += 1) {
      const a = startA + (s / segs) * (Math.PI / 2);
      localPts.push([kx + Math.cos(a) * r, kz + Math.sin(a) * r]);
    }
  }

  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const worldPtsXZ: Array<[number, number]> = localPts.map(([lx, lz]) => [
    cx + lx * c + lz * s,
    cz - lx * s + lz * c,
  ]);

  shape.holes.push(createHolePathFromXZ(worldPtsXZ));
}

/**
 * Extrudes a horizontal sink top deck lying in X-Z plane (shape Y maps to -Z).
 * Top surface sits at y = thickness, bottom at y = 0.
 */
export function createSinkDeckMesh(
  outerShape: THREE.Shape,
  thickness: number,
  mat: THREE.Material,
  bevelSize = 0.004,
): THREE.Mesh {
  const geo = new THREE.ExtrudeGeometry(outerShape, {
    depth: thickness,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export interface BasinOptions {
  cx: number;
  cz: number;
  width: number;
  depth: number;
  bowlDepth: number;
  cornerRadius?: number;
  innerMat: THREE.Material;
  outerMat?: THREE.Material;
  chromeMat: THREE.Material;
  recessMat: THREE.Material;
  drainStyle?: 'round' | 'square';
  drainOffset?: [number, number];
  overflowWall?: 'back' | 'right' | 'left' | 'none';
  faucetHole?: [number, number];
}

/**
 * Builds a real hollow 3D sink basin with 4 vertical rounded walls, sloped drain floor,
 * outer acoustic shell (if outerMat differs), 3D basket strainer drain, and optional overflow slot.
 */
export function createHollowBasin(opts: BasinOptions): THREE.Group {
  const {
    cx,
    cz,
    width,
    depth,
    bowlDepth,
    cornerRadius = 0.035,
    innerMat,
    outerMat = innerMat,
    chromeMat,
    recessMat,
    drainStyle = 'round',
    drainOffset = [0, 0],
    overflowWall = 'back',
  } = opts;

  const group = new THREE.Group();
  group.position.set(cx, 0, cz);

  const wallT = 0.012;
  // Inner wall shell: outer wall of this sleeve is width + 2*wallT
  const wallOuter = createRoundedRectOutline(
    0,
    0,
    width + wallT * 2,
    depth + wallT * 2,
    cornerRadius + wallT,
    false,
  ) as THREE.Shape;
  const wallHole = createRoundedRectOutline(
    0,
    0,
    width,
    depth,
    cornerRadius,
    true,
  );
  wallOuter.holes.push(wallHole);

  const wallGeo = new THREE.ExtrudeGeometry(wallOuter, {
    depth: bowlDepth,
    bevelEnabled: false,
    curveSegments: 12,
  });
  wallGeo.rotateX(-Math.PI / 2);
  wallGeo.translate(0, -bowlDepth, 0);
  const wallMesh = new THREE.Mesh(wallGeo, innerMat);
  wallMesh.receiveShadow = true;
  group.add(wallMesh);

  // Solid bottom slab (y from -bowlDepth - 0.012 to -bowlDepth)
  const floorShape = createRoundedRectOutline(
    0,
    0,
    width + wallT * 2,
    depth + wallT * 2,
    cornerRadius + wallT,
    false,
  ) as THREE.Shape;
  const floorGeo = new THREE.ExtrudeGeometry(floorShape, {
    depth: 0.012,
    bevelEnabled: false,
    curveSegments: 12,
  });
  floorGeo.rotateX(-Math.PI / 2);
  floorGeo.translate(0, -bowlDepth - 0.012, 0);
  const floorMesh = new THREE.Mesh(floorGeo, innerMat);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Optional dark soundproofing outer sleeve on underside & exterior walls
  if (outerMat !== innerMat) {
    const coatT = 0.007;
    const coatOuter = createRoundedRectOutline(
      0,
      0,
      width + (wallT + coatT) * 2,
      depth + (wallT + coatT) * 2,
      cornerRadius + wallT + coatT,
      false,
    ) as THREE.Shape;
    const coatHole = createRoundedRectOutline(
      0,
      0,
      width + wallT * 1.9,
      depth + wallT * 1.9,
      cornerRadius + wallT * 0.9,
      true,
    );
    coatOuter.holes.push(coatHole);

    const coatGeo = new THREE.ExtrudeGeometry(coatOuter, {
      depth: bowlDepth - 0.01,
      bevelEnabled: false,
      curveSegments: 12,
    });
    coatGeo.rotateX(-Math.PI / 2);
    coatGeo.translate(0, -bowlDepth - 0.008, 0);
    const coatMesh = new THREE.Mesh(coatGeo, outerMat);
    coatMesh.castShadow = true;
    group.add(coatMesh);

    const underFloorGeo = new THREE.ExtrudeGeometry(
      createRoundedRectOutline(
        0,
        0,
        width + (wallT + coatT) * 2,
        depth + (wallT + coatT) * 2,
        cornerRadius + wallT + coatT,
        false,
      ) as THREE.Shape,
      { depth: 0.006, bevelEnabled: false, curveSegments: 12 },
    );
    underFloorGeo.rotateX(-Math.PI / 2);
    underFloorGeo.translate(0, -bowlDepth - 0.018, 0);
    group.add(new THREE.Mesh(underFloorGeo, outerMat));
  }

  // Subtle floor drainage X-creases
  const [dx, dz] = drainOffset;
  const corners: Array<[number, number]> = [
    [-width * 0.44, -depth * 0.44],
    [width * 0.44, -depth * 0.44],
    [width * 0.44, depth * 0.44],
    [-width * 0.44, depth * 0.44],
  ];
  for (const [kx, kz] of corners) {
    const len = Math.hypot(kx - dx, kz - dz);
    if (len < 0.06) continue;
    const creaseGeo = new THREE.BoxGeometry(len * 0.72, 0.0018, 0.003);
    const crease = new THREE.Mesh(creaseGeo, innerMat);
    crease.position.set((kx + dx) * 0.5, -bowlDepth + 0.001, (kz + dz) * 0.5);
    crease.rotation.y = -Math.atan2(kz - dz, kx - dx);
    group.add(crease);
  }

  // 3D Basket Strainer Drain
  const drainGroup = createDrainAssembly(drainStyle, chromeMat, recessMat);
  drainGroup.position.set(dx, -bowlDepth + 0.0015, dz);
  group.add(drainGroup);

  // Optional rectangular or circular overflow slot on inner basin wall
  if (overflowWall !== 'none') {
    const ovFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.014, 0.004),
      chromeMat,
    );
    const ovSlot = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.006, 0.005),
      recessMat,
    );
    if (overflowWall === 'back') {
      ovFrame.position.set(0, -0.055, -depth / 2 + 0.002);
      ovSlot.position.set(0, -0.055, -depth / 2 + 0.0025);
    } else if (overflowWall === 'right') {
      ovFrame.rotation.y = Math.PI / 2;
      ovSlot.rotation.y = Math.PI / 2;
      ovFrame.position.set(width / 2 - 0.002, -0.055, 0);
      ovSlot.position.set(width / 2 - 0.0025, -0.055, 0);
    } else {
      ovFrame.rotation.y = Math.PI / 2;
      ovSlot.rotation.y = Math.PI / 2;
      ovFrame.position.set(-width / 2 + 0.002, -0.055, 0);
      ovSlot.position.set(-width / 2 + 0.0025, -0.055, 0);
    }
    group.add(ovFrame, ovSlot);
  }

  return group;
}

export function createDrainAssembly(
  style: 'round' | 'square',
  rimMat: THREE.Material,
  recessMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();

  if (style === 'square') {
    const outerFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.004, 0.11),
      rimMat,
    );
    const well = new THREE.Mesh(
      new THREE.BoxGeometry(0.078, 0.005, 0.078),
      recessMat,
    );
    well.position.y = 0.0008;
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.056, 0.006, 0.056),
      rimMat,
    );
    cap.position.y = 0.0018;
    const knob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.008, 14),
      rimMat,
    );
    knob.position.y = 0.005;
    g.add(outerFrame, well, cap, knob);
  } else {
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.052, 0.004, 24),
      rimMat,
    );
    const well = new THREE.Mesh(
      new THREE.CylinderGeometry(0.041, 0.041, 0.005, 22),
      recessMat,
    );
    well.position.y = 0.0006;
    const basket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.0055, 20),
      rimMat,
    );
    basket.position.y = 0.0012;
    for (let i = 0; i < 6; i += 1) {
      const slot = new THREE.Mesh(
        new THREE.BoxGeometry(0.006, 0.0065, 0.058),
        recessMat,
      );
      slot.position.y = 0.0016;
      slot.rotation.y = (i * Math.PI) / 6;
      g.add(slot);
    }
    const centerCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.008, 16),
      rimMat,
    );
    centerCap.position.y = 0.0025;
    g.add(ring, well, basket, centerCap);
  }

  return g;
}

/**
 * Builds a custom polygonal hollow basin (e.g. chamfered corner sink basin).
 * Points are in world X-Z relative to basin origin (shapeY = -z).
 */
export function createPolygonHollowBasin(
  innerPtsXZ: Array<[number, number]>,
  wallT: number,
  bowlDepth: number,
  innerMat: THREE.Material,
  chromeMat: THREE.Material,
  recessMat: THREE.Material,
  drainXZ: [number, number],
): THREE.Group {
  const g = new THREE.Group();

  // Compute centroid to expand outerPts cleanly
  let cx = 0;
  let cz = 0;
  for (const [x, z] of innerPtsXZ) {
    cx += x;
    cz += z;
  }
  cx /= innerPtsXZ.length;
  cz /= innerPtsXZ.length;

  const outerPtsXZ = innerPtsXZ.map(([x, z]): [number, number] => {
    const dx = x - cx;
    const dz = z - cz;
    const len = Math.hypot(dx, dz) || 1;
    return [x + (dx / len) * wallT, z + (dz / len) * wallT];
  });

  const outerVecs = outerPtsXZ.map(([x, z]) => new THREE.Vector2(x, -z));
  if (THREE.ShapeUtils.isClockWise(outerVecs)) {
    outerVecs.reverse();
  }
  const wallShape = new THREE.Shape();
  outerVecs.forEach((v, idx) => {
    if (idx === 0) wallShape.moveTo(v.x, v.y);
    else wallShape.lineTo(v.x, v.y);
  });
  wallShape.closePath();
  wallShape.holes.push(createHolePathFromXZ(innerPtsXZ));

  const wallGeo = new THREE.ExtrudeGeometry(wallShape, {
    depth: bowlDepth,
    bevelEnabled: false,
  });
  wallGeo.rotateX(-Math.PI / 2);
  wallGeo.translate(0, -bowlDepth, 0);
  g.add(new THREE.Mesh(wallGeo, innerMat));

  const floorShape = new THREE.Shape();
  outerVecs.forEach((v, idx) => {
    if (idx === 0) floorShape.moveTo(v.x, v.y);
    else floorShape.lineTo(v.x, v.y);
  });
  floorShape.closePath();
  const floorGeo = new THREE.ExtrudeGeometry(floorShape, {
    depth: 0.014,
    bevelEnabled: false,
  });
  floorGeo.rotateX(-Math.PI / 2);
  floorGeo.translate(0, -bowlDepth - 0.014, 0);
  g.add(new THREE.Mesh(floorGeo, innerMat));

  const drain = createDrainAssembly('round', chromeMat, recessMat);
  drain.position.set(drainXZ[0], -bowlDepth + 0.002, drainXZ[1]);
  g.add(drain);

  return g;
}

export function createSinkFaucet(
  mats: HoodMaterialLibrary,
  style:
    | 'arched-chrome'
    | 'arched-steel'
    | 'L-steel'
    | 'L-black'
    | 'L-brown'
    | 'L-gunmetal'
    | 'workstation-dual',
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat =
    style === 'L-black'
      ? mats.matteBlackSteel
      : style === 'L-brown'
        ? mats.graniteBrown
        : style === 'L-gunmetal'
          ? mats.gunmetalSink
          : style === 'arched-steel' || style === 'L-steel'
            ? mats.brushedFaucetSteel
            : mats.chromeTrim;
  const accentMat =
    style === 'L-black' || style === 'L-gunmetal'
      ? mats.darkTitaniumSteel
      : mats.chromeTrim;

  if (style === 'arched-chrome' || style === 'arched-steel') {
    const escutcheon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.032, 0.01, 24),
      accentMat,
    );
    escutcheon.position.y = 0.005;

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.025, 0.038, 22),
      bodyMat,
    );
    base.position.y = 0.024;

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.019, 0.135, 22),
      bodyMat,
    );
    stem.position.y = 0.095;

    const collarRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.019, 0.019, 0.012, 22),
      accentMat,
    );
    collarRing.position.y = 0.155;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.15, 0),
      new THREE.Vector3(0, 0.305, 0.012),
      new THREE.Vector3(0, 0.365, 0.095),
      new THREE.Vector3(0, 0.325, 0.175),
      new THREE.Vector3(0, 0.215, 0.195),
    ]);
    const spoutGeo = new THREE.TubeGeometry(curve, 30, 0.013, 18, false);
    const spout = new THREE.Mesh(spoutGeo, bodyMat);
    spout.castShadow = true;

    const aeratorRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0155, 0.0145, 0.026, 20),
      accentMat,
    );
    aeratorRing.position.set(0, 0.205, 0.195);

    const aeratorTip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.004, 16),
      mats.recessBlack,
    );
    aeratorTip.position.set(0, 0.191, 0.195);

    const leverHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.017, 0.017, 0.044, 20),
      bodyMat,
    );
    leverHub.rotation.z = Math.PI / 2;
    leverHub.position.set(0.024, 0.072, 0);

    const leverCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.008, 18),
      accentMat,
    );
    leverCap.rotation.z = Math.PI / 2;
    leverCap.position.set(0.046, 0.072, 0);

    const leverStick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0042, 0.0055, 0.076, 14),
      bodyMat,
    );
    leverStick.position.set(0.042, 0.11, 0);
    leverStick.rotation.x = -0.15;

    g.add(
      escutcheon,
      base,
      stem,
      collarRing,
      spout,
      aeratorRing,
      aeratorTip,
      leverHub,
      leverCap,
      leverStick,
    );
  } else if (
    style === 'L-black' ||
    style === 'L-brown' ||
    style === 'L-gunmetal' ||
    style === 'L-steel'
  ) {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.029, 0.012, 22),
      accentMat,
    );
    collar.position.y = 0.006;

    const riser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.021, 0.145, 22),
      bodyMat,
    );
    riser.position.y = 0.078;

    const swivelRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.01, 20),
      accentMat,
    );
    swivelRing.position.y = 0.142;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.14, 0),
      new THREE.Vector3(0, 0.295, 0),
      new THREE.Vector3(0, 0.33, 0.028),
      new THREE.Vector3(0, 0.33, 0.19),
    ]);
    const spout = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 28, 0.014, 18, false),
      bodyMat,
    );
    spout.castShadow = true;

    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.015, 0.028, 18),
      accentMat,
    );
    tip.position.set(0, 0.314, 0.188);

    const aeratorTip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.004, 16),
      mats.recessBlack,
    );
    aeratorTip.position.set(0, 0.299, 0.188);

    const mixerBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.021, 0.056, 20),
      bodyMat,
    );
    mixerBody.rotation.z = Math.PI / 2;
    mixerBody.position.set(0.022, 0.068, 0);

    const lever = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0045, 0.0055, 0.088, 12),
      bodyMat,
    );
    lever.position.set(0.042, 0.105, 0.004);
    lever.rotation.x = 0.12;

    g.add(collar, riser, swivelRing, spout, tip, aeratorTip, mixerBody, lever);
  } else {
    // Workstation dual tap: high brushed-steel spray arch + slim chrome purifier tap + rotary mixer knob
    const mainBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.028, 0.028, 20),
      mats.brushedFaucetSteel,
    );
    mainBase.position.set(-0.04, 0.014, 0);

    const mainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.04, 0.02, 0),
      new THREE.Vector3(-0.04, 0.28, 0),
      new THREE.Vector3(-0.04, 0.36, 0.08),
      new THREE.Vector3(-0.04, 0.31, 0.17),
      new THREE.Vector3(-0.04, 0.24, 0.18),
    ]);
    const mainTap = new THREE.Mesh(
      new THREE.TubeGeometry(mainCurve, 30, 0.015, 18, false),
      mats.brushedFaucetSteel,
    );
    const sprayHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.026, 0.068, 20),
      mats.gunmetalSink,
    );
    sprayHead.position.set(-0.04, 0.21, 0.18);

    const dialKnob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.026, 0.036, 20),
      mats.chromeTrim,
    );
    dialKnob.position.set(0.075, 0.018, 0.02);

    const purifierBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.017, 0.024, 16),
      mats.chromeTrim,
    );
    purifierBase.position.set(0.18, 0.012, -0.01);

    const purifierCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.18, 0.02, -0.01),
      new THREE.Vector3(0.18, 0.24, -0.01),
      new THREE.Vector3(0.18, 0.28, 0.055),
      new THREE.Vector3(0.18, 0.24, 0.12),
    ]);
    const purifierTap = new THREE.Mesh(
      new THREE.TubeGeometry(purifierCurve, 24, 0.0075, 14, false),
      mats.chromeTrim,
    );

    g.add(mainBase, mainTap, sprayHead, dialKnob, purifierBase, purifierTap);
  }

  return g;
}
