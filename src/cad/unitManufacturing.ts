import { sharedWardrobeSeam, wardrobeHeightSeams, wardrobeSeamClear } from './wardrobeGeometry';
import { APPLIANCE_CONFIGS } from './constants';
import { buildCarcassParts, subtractStock, type CarcassPart, type StockCuboid } from './carcassParts';
import { CABINET_BOARD_CM, FRIDGE_FRAME_CM, CORNER_FILLER_CM } from './constants';
import { getBoxFrameInsets } from './doorRules';
import { isVoidUnit, resolveCabinetUnits } from './liveUnitLayout';
import type { BlockedZone, CabinetBox, CabinetUnit, Wall } from './types';

export interface UnitCarcass { unit: CabinetUnit; x0:number; x1:number; parts:CarcassPart[] }

function surroundUnit(box:CabinetBox,height:number,depth:number):CabinetUnit{
  return {id:box.id+'_surround',kind:'cabinet',startCm:0,endCm:box.width,widthCm:box.width,heightCm:height,depthCm:depth,applianceIds:[],frontIds:[],shelfIds:[]};
}
export function buildFridgeSurround(box:CabinetBox,wall:Wall):UnitCarcass[]{
  if(!(box.hasFridgeFrame??true))return [];
  const upper=wall.boxes.find(b=>b.linkedToBoxId===box.id);
  const h=Math.max(box.height,upper?upper.elevY+upper.height-box.elevY:0);
  const d=box.fridgeConcealed?box.depth:box.fridgeFrameDepthCm??60;
  const w=box.width,t=CABINET_BOARD_CM,f=FRIDGE_FRAME_CM;
  if(w<=2*f||d<=f||h<=0)return [];
  const parts:CarcassPart[]=[];
  const add=(id:string,kind:CarcassPart['kind'],stock:StockCuboid,polygon?:[number,number][],edge?:'left'|'right')=>{
    parts.push({id,kind,stock,solids:polygon?[]:[stock],grooves:[],miterPolygonXZ:polygon,miterEdge:edge});
  };
  add('surround-left','side-left',[0,0,0,t,h,d-t]);
  add('surround-right','side-right',[w-t,0,0,w,h,d-t]);
  const face:[number,number][]=[[0,d-t],[f-t,d-t],[f,d],[0,d]];
  const ret:[number,number][]=[[f-t,d-f],[f,d-f],[f,d],[f-t,d-t]];
  const mirror=(p:[number,number][]):[number,number][]=>p.map(([x,z]):[number,number]=>[w-x,z]).reverse();
  add('face-left','trim-front',[0,0,d-t,f,h,d],face,'right');
  add('face-right','trim-front',[w-f,0,d-t,w,h,d],mirror(face),'left');
  add('return-left','trim-return',[f-t,0,d-f,f,h,d],ret,'right');
  add('return-right','trim-return',[w-f,0,d-f,w-f+t,h,d],mirror(ret),'right');
  return [{unit:surroundUnit(box,h,d),x0:0,x1:w,parts}];
}

/** This is the sole physical blank generator for a rectangular unit.
 * Coordinates are cm, relative to the run. A machine opening has no blanks. */
export function buildUnitCarcasses(box:CabinetBox,wall:Wall,zones:BlockedZone[]=[]):UnitCarcass[]{
  if(box.type==='fridge')return buildFridgeSurround(box,wall);
  const frame=getBoxFrameInsets(box);
  const fridge=wall.boxes.find(b=>b.id===box.linkedToBoxId&&b.type==='fridge');
  if(fridge&&(fridge.hasFridgeFrame??true)){
    const f=FRIDGE_FRAME_CM,t=CABINET_BOARD_CM,h=box.height,d=Math.max(12,box.depth-2),w=box.width-2*f;
    if(w<=0||h<=2*t)return [];
    const parts:CarcassPart[]=[['floor',[0,0,0,w,t,d]],['roof',[0,h-t,0,w,h,d]]].map(([kind,b])=>{
      const stock=b as StockCuboid;
      return {id:kind as string,kind:kind as 'floor'|'roof',stock,solids:[stock],grooves:[]};
    });
    return [{unit:resolveCabinetUnits(box,wall,zones)[0]??surroundUnit(box,h,d),x0:f,x1:box.width-f,parts}];
  }
  const scale=Math.max(.2,(box.width-frame.left-frame.right)/Math.max(1,box.width));
  const units=resolveCabinetUnits(box,wall,zones);
  // Appliance boundaries are real dimensions, not coordinates to rescale when
  // a decorative outer frame changes. Apply frame allowance only to free ends.
  return units.filter(u=>!isVoidUnit(u)).map(unit=>{
    let x0=unit.startCm<=.05?0:units.some(u=>u.kind==='machine'||u.kind==='hood')?unit.startCm:frame.left+unit.startCm*scale;
    let x1=unit.endCm>=box.width-.05?box.width:units.some(u=>u.kind==='machine'||u.kind==='hood')?unit.endCm:frame.left+unit.endCm*scale;
    const layout={...box,units};
    const sharedLeft=sharedWardrobeSeam(layout,unit.startCm),sharedRight=sharedWardrobeSeam(layout,unit.endCm);
    const t=CABINET_BOARD_CM, h=Math.max(14,box.height-box.plinth-box.countertopCm), d=Math.max(12,box.depth-2);
    const plinthStart=x0,plinthEnd=x1;
    if(sharedLeft)x0-=t/2;if(sharedRight)x1+=t/2;
    const parts=buildCarcassParts(box.type,x1-x0,Math.max(14,box.height-box.plinth-box.countertopCm),Math.max(12,box.depth-2))
      // Keep the sink's plumbing opening local. Concealed hood has its
      // aperture at the bottom, with independent sides and roof.
      .filter(p=>!(unit.kind==='sink'&&p.kind==='fiber')&&!(unit.kind==='hood-hidden'&&p.kind==='floor'));
    const w=x1-x0;
    if(sharedLeft){const i=parts.findIndex(p=>p.kind==='side-left');if(i>=0)parts.splice(i,1);}
    if(sharedRight){
      const side=parts.find(p=>p.kind==='side-right');
      if(side&&side.grooves.length){
        const g=side.grooves[0],gd=g[3]-g[0];
        side.grooves.push([w-gd,g[1],g[2],w,g[4],g[5]]);
        side.solids=side.grooves.reduce((all,g)=>all.flatMap(s=>subtractStock(s,g)),[side.stock]);
      }
    }
    const add=(id:string,kind:CarcassPart['kind'],stock:StockCuboid)=>{
      if(stock[3]>stock[0]&&stock[4]>stock[1]&&stock[5]>stock[2])parts.push({id,kind,stock,solids:[stock],grooves:[]});
    };
    for(const [i,y] of wardrobeHeightSeams(box).entries()){
      if(wardrobeSeamClear(box,wall,unit.startCm,unit.endCm,y))add('wardrobe-upper-divider-'+i,'shelf',[t,y-t/2,1.9,w-t,y+t/2,d-2]);
    }
    if(unit.kind==='oven'){
      for(const a of wall.appliances.filter(a=>unit.applianceIds.includes(a.id)&&['builtin-oven','microwave'].includes(a.kind))){
        const rawH=APPLIANCE_CONFIGS[a.kind].heightCm??60;
        const appH=box.type==='base'?Math.min(rawH,Math.max(36,h-4)):rawH;
        const low=box.type==='base'?Math.max(2,(h-appH)*.72):(a.elevY??(a.kind==='microwave'?146:82))-box.elevY-box.plinth;
        const high=low+appH;
        // A support rests on the actual internal mounting faces, and does not
        // pass through side panels or duplicate the cabinet bottom/roof.
        if(low>t+1.8)add('oven-'+a.id+'-bottom','oven-shelf',[t,low-1.8,0,w-t,low,d-4]);
        if(high+1.8<h-t)add('oven-'+a.id+'-top','oven-shelf',[t,high,0,w-t,high+1.8,d-4]);
      }
    }
    if(box.plinth>.05&&['base','tall','closet'].includes(box.type)){
      add('plinth','plinth',[plinthStart-x0,-box.plinth,Math.max(0,d-2-t),plinthEnd-x0,0,Math.max(t,d-2)]);
    }
    if(unit.kind==='corner'&&unit.corner){
      const c=unit.corner,t=CABINET_BOARD_CM,h=Math.max(14,box.height-box.plinth-box.countertopCm),d=Math.max(12,box.depth-2);
      const w=x1-x0,blind=Math.min(w,Math.max(0,c.blindCm+(c.key?CORNER_FILLER_CM:0)));
      const x=c.blindSide==='left'?0:w-blind;
      if(blind>0){const stock:StockCuboid=[x,0,d,x+blind,h,d+t];parts.push({id:'corner-blind-front',kind:'trim-front',stock,solids:[stock],grooves:[]});}
    }
    return {unit,x0,x1,parts};
  });
}
