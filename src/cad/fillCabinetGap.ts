import { MAX_DOOR_CM, MIN_DOOR_CM } from './constants';
import { getBoxTier } from './cornerLogic';
import { findParentBoxForAppliance, uid } from './doorRules';
import { applianceSupport } from './sinkGeometry';
import type { BlockedZone, CabinetBox, DoorUnit, Wall } from './types';

const EPS = 0.05;
const round = (n: number) => +n.toFixed(2);
const endOf = (box: CabinetBox) => box.offsetX + box.width;
const simpleDoor = (door: DoorUnit) => door.kind === 'door' && !door.drawerBand &&
  !door.drawerRatios.length && (!door.hardwareKind || door.hardwareKind === 'hinged');

export function fillCabinetGap(wall: Wall, x: number, y: number, blocked: BlockedZone[]) {
  if (x < 0 || x > wall.length) return null;
  const atHeight = wall.boxes.filter(b => y >= b.elevY && y <= b.elevY+b.height);
  const inside = atHeight.find(b => x>=b.offsetX && x<=endOf(b));
  const canFill = (b: CabinetBox) => b.type !== 'fridge' && !b.linkedToBoxId && !b.tierGroupId;
  const box = inside ?? atHeight.filter(canFill)
    .sort((a,b) => Math.min(Math.abs(x-a.offsetX),Math.abs(x-endOf(a))) -
      Math.min(Math.abs(x-b.offsetX),Math.abs(x-endOf(b))))[0];
  if (!box || !canFill(box)) return null;
  const overlappingHeight = (item: {elevY:number;height:number}) =>
    item.elevY < box.elevY+box.height-EPS && item.elevY+item.height > box.elevY+EPS;
  const stops = wall.boxes.filter(b => b!==box && overlappingHeight(b))
    .map(b => ({start:b.offsetX,end:endOf(b)}));
  for (const opening of wall.openings ?? []) {
    if (overlappingHeight(opening)) stops.push({start:opening.offsetX,end:opening.offsetX+opening.width});
  }
  for (const zone of blocked) {
    if (zone.tier === getBoxTier(box)) stops.push({start:zone.startCm,end:zone.endCm});
  }
  for (const app of wall.appliances) {
    const parent=findParentBoxForAppliance(wall,app);
    if (parent && overlappingHeight(parent)) stops.push(applianceSupport(app,wall));
  }
  if (stops.some(span => x>span.start+EPS && x<span.end-EPS)) return null;

  let start = box.offsetX, end = endOf(box);
  if (inside) {
    const edges = box.unitDividers.map(seam => box.offsetX+seam);
    start = Math.max(start,...edges.filter(edge=>edge<x));
    end = Math.min(end,...edges.filter(edge=>edge>x));
    for (const span of [...stops,...box.doors.map(d=>({
      start:box.offsetX+d.startCm,end:box.offsetX+d.startCm+d.widthCm,
    }))]) {
      if (x>span.start+EPS && x<span.end-EPS) return null;
      if (span.end<=x+EPS) start=Math.max(start,span.end);
      if (span.start>=x-EPS) end=Math.min(end,span.start);
    }
  } else if (x<box.offsetX) {
    end=box.offsetX;
    start=Math.max(...stops.filter(span=>span.end<=x).map(span=>span.end),-Infinity);
  } else {
    start=endOf(box);
    end=Math.min(...stops.filter(span=>span.start>=x).map(span=>span.start),Infinity);
  }
  const gap=round(end-start);
  if (!Number.isFinite(gap) || gap<EPS || x<start-EPS || x>end+EPS ||
      stops.some(span=>span.start<end-EPS && span.end>start+EPS)) return null;
  const adjacent=box.doors.filter(simpleDoor).find(d=> {
    const left=box.offsetX+d.startCm, right=left+d.widthCm;
    return [left,right].some(edge=>!box.unitDividers.some(s=>Math.abs(box.offsetX+s-edge)<EPS) &&
      (edge===left ? Math.abs(left-end)<EPS : Math.abs(right-start)<EPS));
  });
  if (gap<MIN_DOOR_CM && !adjacent) return null;

  if (!inside) {
    const shift=round(box.offsetX-start);
    if (shift>EPS) {
      box.offsetX=round(start);
      box.width=round(box.width+shift);
      box.doors.forEach(d=>{ d.startCm=round(d.startCm+shift); });
      box.shelves.forEach(s=>{s.startCm=round(s.startCm+shift);s.endCm=round(s.endCm+shift);});
      box.unitDividers=box.unitDividers.map(s=>round(s+shift));
      box.frames?.forEach(f=>{if(f.seamCm!==undefined)f.seamCm=round(f.seamCm+shift);});
    } else {
      box.width=round(end-box.offsetX);
    }
  }
  if (gap<MIN_DOOR_CM && adjacent) {
    const left=round(Math.min(adjacent.startCm,start-box.offsetX));
    const combined=round(adjacent.widthCm+gap);
    adjacent.startCm=left;
    adjacent.widthCm=combined;
    if(combined>MAX_DOOR_CM){
      const leftWidth=round(combined/2);
      adjacent.widthCm=leftWidth;
      box.doors.push({...adjacent,id:uid('door'),startCm:round(left+leftWidth),
        widthCm:round(combined-leftWidth),hingeSide:'right'});
      adjacent.hingeSide='left';
    }
  } else {
    const count=Math.ceil(gap/MAX_DOOR_CM);
    const template=adjacent ?? box.doors.find(simpleDoor);
    for(let i=0;i<count;i++){
      const left=round(start-box.offsetX+i*gap/count);
      const right=round(start-box.offsetX+(i+1)*gap/count);
      box.doors.push({id:uid('door'),kind:'door',startCm:left,widthCm:round(right-left),
        drawerRatios:[],doorStyle:template?.doorStyle,finish:template?.finish,
        hingeSide:i%2===0?'left':'right'});
    }
  }
  box.doors.sort((a,b)=>a.startCm-b.startCm);
  return {boxId:box.id, width:gap};
}
