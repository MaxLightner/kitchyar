import { buildCarcassParts, type CarcassPart } from './carcassParts';
import { getBoxFrameInsets } from './doorRules';
import { isVoidUnit, resolveCabinetUnits } from './liveUnitLayout';
import type { BlockedZone, CabinetBox, CabinetUnit, Wall } from './types';

export interface UnitCarcass { unit: CabinetUnit; x0:number; x1:number; parts:CarcassPart[] }

/** This is the sole physical blank generator for a rectangular unit.
 * Coordinates are cm, relative to the run. A machine opening has no blanks. */
export function buildUnitCarcasses(box:CabinetBox,wall:Wall,zones:BlockedZone[]=[]):UnitCarcass[]{
  const frame=getBoxFrameInsets(box);
  const scale=Math.max(.2,(box.width-frame.left-frame.right)/Math.max(1,box.width));
  const units=resolveCabinetUnits(box,wall,zones);
  // Appliance boundaries are real dimensions, not coordinates to rescale when
  // a decorative outer frame changes. Apply frame allowance only to free ends.
  return units.filter(u=>!isVoidUnit(u)).map(unit=>{
    const x0=unit.startCm<=.05?0:units.some(u=>u.kind==='machine'||u.kind==='hood')?unit.startCm:frame.left+unit.startCm*scale;
    const x1=unit.endCm>=box.width-.05?box.width:units.some(u=>u.kind==='machine'||u.kind==='hood')?unit.endCm:frame.left+unit.endCm*scale;
    const parts=buildCarcassParts(box.type,x1-x0,Math.max(14,box.height-box.plinth-box.countertopCm),Math.max(12,box.depth-2))
      // Keep the sink's plumbing opening local. Concealed hood has its
      // aperture at the bottom, with independent sides and roof.
      .filter(p=>!(unit.kind==='sink'&&p.kind==='fiber')&&!(unit.kind==='hood-hidden'&&p.kind==='floor'));
    return {unit,x0,x1,parts};
  });
}
