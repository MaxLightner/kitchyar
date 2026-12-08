import { snapWallEndpoint } from '../cad/wallSnap';
import { autoOrientWallsOnAdd, getWallVectors } from '../cad/cornerLogic';
import { createWall } from '../cad/doorRules';
import { Wall, type ArCalibrationState } from '../cad/types';

export interface XZPoint {
  x: number;
  z: number;
}

export interface CalibrationFitResult {
  b: XZPoint;
  yaw: number;
  x: number;
  z: number;
}

/**
 * Re-anchors the A/B reference without distorting the project's metric scale.
 * Three.js Y rotation maps local (x,z) to (x*cos + z*sin, -x*sin + z*cos).
 */
export function fitCalibrationDragB(
  a: XZPoint,
  b: XZPoint,
  anchorA: XZPoint,
  targetB: XZPoint,
  scale = 1
): CalibrationFitResult | null {
  const values = [a?.x, a?.z, b?.x, b?.z, anchorA?.x, anchorA?.z, targetB?.x, targetB?.z, scale];
  if (!values.every(Number.isFinite) || scale <= 0) return null;

  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const wx = targetB.x - anchorA.x;
  const wz = targetB.z - anchorA.z;
  const oldLength = Math.hypot(dx, dz);
  const physicalLength = Math.hypot(wx, wz);

  if (oldLength < 0.1 || physicalLength < Math.max(0.1, 0.1 * scale)) return null;

  const lengthFactor = physicalLength / (scale * oldLength);
  const yaw = Math.atan2(dz, dx) - Math.atan2(wz, wx);
  const cosine = Math.cos(yaw);
  const sine = Math.sin(yaw);

  return {
    b: { x: a.x + dx * lengthFactor, z: a.z + dz * lengthFactor },
    yaw,
    x: anchorA.x - scale * (a.x * cosine + a.z * sine),
    z: anchorA.z - scale * (-a.x * sine + a.z * cosine),
  };
}

export interface CalibrationScaledFitResult {
  scale: number;
  yaw: number;
  x: number;
  z: number;
}

/**
 * Anchors reference point A at `anchorA` in physical AR space and rotates + uniformly scales
 * the entire kitchen mount so reference point B lands on `targetB`.
 */
export function fitCalibrationDragABWithScale(
  a: XZPoint,
  b: XZPoint,
  anchorA: XZPoint,
  targetB: XZPoint
): CalibrationScaledFitResult | null {
  const values = [a?.x, a?.z, b?.x, b?.z, anchorA?.x, anchorA?.z, targetB?.x, targetB?.z];
  if (!values.every(Number.isFinite)) return null;

  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const wx = targetB.x - anchorA.x;
  const wz = targetB.z - anchorA.z;
  const modelLength = Math.hypot(dx, dz);
  const physicalLength = Math.hypot(wx, wz);

  if (modelLength < 0.08 || physicalLength < 0.1) return null;

  const scale = Math.min(10, physicalLength) / modelLength;
  const yaw = Math.atan2(dz, dx) - Math.atan2(wz, wx);
  const cosine = Math.cos(yaw);
  const sine = Math.sin(yaw);

  return {
    scale,
    yaw,
    x: anchorA.x - scale * (a.x * cosine + a.z * sine),
    z: anchorA.z - scale * (-a.x * sine + a.z * cosine),
  };
}

/** The persistent datum uses CAD metres, not ephemeral tracking coordinates. */
export function validProjectAB(reference?: ArCalibrationState): reference is ArCalibrationState {
  if (!reference?.a || !reference?.b) return false;
  const {a,b}=reference;
  return [a.x,a.z,b.x,b.z].every(Number.isFinite) && Math.hypot(b.x-a.x,b.z-a.z)>=.10;
}

/** The measured AB length is authoritative. Fit XR tracking units per real
 * metre; retain the CAD datum A and its direction, without resizing geometry. */
export function fitMeasuredAB(a:XZPoint,b:XZPoint,trackedA:XZPoint,trackedB:XZPoint,realCm:number):
  (CalibrationScaledFitResult & {b:XZPoint}) | null {
  const dx=b.x-a.x,dz=b.z-a.z,tx=trackedB.x-trackedA.x,tz=trackedB.z-trackedA.z;
  const designLength=Math.hypot(dx,dz),trackedLength=Math.hypot(tx,tz);
  if(![a.x,a.z,b.x,b.z,trackedA.x,trackedA.z,trackedB.x,trackedB.z,realCm].every(Number.isFinite)||
    realCm<10||realCm>1000||designLength<.08||trackedLength<.08)return null;
  const realM=realCm/100,scale=trackedLength/realM;
  const yaw=Math.atan2(dz,dx)-Math.atan2(tz,tx);
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return {scale,yaw,x:trackedA.x-scale*(a.x*c+a.z*s),z:trackedA.z-scale*(-a.x*s+a.z*c),
    b:{x:a.x+dx/designLength*realM,z:a.z+dz/designLength*realM}};
}

/**
 * Computes global uniform AR scale factor when user enters the real tape-measured distance
 * between calibration point A and calibration point B.
 */
export function computeScaleFromRealDistanceCm(
  a: XZPoint,
  b: XZPoint,
  realDistanceCm: number
): number | null {
  if (!Number.isFinite(realDistanceCm) || realDistanceCm < 20) return null;
  const modelDistM = Math.hypot(b.x - a.x, b.z - a.z);
  if (modelDistM < 0.1) return null;
  const realM = realDistanceCm / 100;
  return +(realM / modelDistM).toFixed(4);
}

/**
 * Transforms a floor point from aligned AR local space (meters) into CAD plan coordinates (cm),
 * snapping endpoints cleanly to existing wall corners (<=20cm) and 45°/90° orthogonal axes.
 */
export function snapArWallEndpointsCm(
  startM: XZPoint,
  endM: XZPoint,
  existingWalls: Wall[],
  snapAngleDeg = 45
): { x1Cm: number; y1Cm: number; x2Cm: number; y2Cm: number; lengthCm: number } {
  const rawX1 = Math.round((startM.x * 100) / 5) * 5;
  const rawY1 = Math.round((startM.z * 100) / 5) * 5;
  const snapEndpoint = (x: number, y: number) => snapWallEndpoint({ x, y }, existingWalls);

  const p1 = snapEndpoint(startM.x * 100, startM.z * 100);
  if (!p1.corner) { p1.x = rawX1; p1.y = rawY1; }
  const target = snapEndpoint(endM.x * 100, endM.z * 100);
  let x2 = Math.round((endM.x * 100) / 5) * 5;
  let y2 = Math.round((endM.z * 100) / 5) * 5;

  const dx = x2 - p1.x;
  const dy = y2 - p1.y;
  const len = Math.hypot(dx, dy);
  if (len >= 40 && !target.corner) {
    const rawDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    const nearest = Math.round(rawDeg / snapAngleDeg) * snapAngleDeg;
    if (Math.abs(rawDeg - nearest) <= 9) {
      const rad = (nearest * Math.PI) / 180;
      const snappedLen = Math.max(40, Math.round(len / 5) * 5);
      x2 = Math.round(p1.x + Math.cos(rad) * snappedLen);
      y2 = Math.round(p1.y + Math.sin(rad) * snappedLen);
    }
  }

  const p2 = target.corner ? target : snapEndpoint(x2, y2);
  const finalLen = Math.max(40, Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y)));
  return { x1Cm: p1.x, y1Cm: p1.y, x2Cm: p2.x, y2Cm: p2.y, lengthCm: finalLen };
}

/**
 * Adds a wall scanned on the AR floor using kichiyar2's exact inward-orientation CAD engine.
 */
export function buildArScannedWall(
  existingWalls: Wall[],
  startM: XZPoint,
  endM: XZPoint,
  wallHeightCm: number
): Wall {
  const snapped = snapArWallEndpointsCm(startM, endM, existingWalls);
  const rawWall = createWall(
    `دیوار ${existingWalls.length + 1} (${snapped.lengthCm})`,
    snapped.x1Cm,
    snapped.y1Cm,
    snapped.x2Cm,
    snapped.y2Cm,
    1,
    wallHeightCm
  );
  return autoOrientWallsOnAdd(existingWalls, rawWall);
}

/**
 * Projects a floor click/hit-test point (meters, aligned to CAD floor) onto the closest wall line
 * and returns its exact `offsetX` (cm) along the wall if within 65cm from the wall face.
 */
export function projectArPointOntoWalls(
  pointM: XZPoint,
  walls: Wall[],
  extend = false,
): { wall: Wall; offsetCm: number; signedDistCm: number } | null {
  const px = pointM.x * 100;
  const py = pointM.z * 100;
  let best: { wall: Wall; offsetCm: number; signedDistCm: number; score: number } | null = null;

  for (const w of walls) {
    const v = getWallVectors(w);
    const relX = px - w.x1Cm;
    const relY = py - w.y1Cm;
    const along = relX * v.tx + relY * v.ty;
    const perp = relX * v.nx + relY * v.ny;
    if (!extend && (along < -20 || along > w.length + 20)) continue;
    const absPerp = Math.abs(perp);
    if (absPerp > 85) continue;
    const rounded = Math.round(along / 5) * 5;
    const offsetCm = extend ? rounded : Math.max(0, Math.min(w.length, rounded));
    const score = absPerp + (extend ? Math.max(0, -along, along - w.length) * 1.4 : 0);
    if (!best || score < best.score) best = { wall: w, offsetCm, signedDistCm: perp, score };
  }

  return best ? { wall: best.wall, offsetCm: best.offsetCm, signedDistCm: best.signedDistCm } : null;
}
