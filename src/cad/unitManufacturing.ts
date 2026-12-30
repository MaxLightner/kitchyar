import {buildDecorParts} from './detailUnits';
import {resolveUnitComposition, unitPartPrefix, type UnitOpening} from './unitComposition';
import { sharedWardrobeSeam, wardrobeHeightSeams, wardrobeSeamClear } from './wardrobeGeometry';
import { builtinInstallation, isBuiltIn } from './builtinInstallation';
import { FRIDGE_MODELS } from './constants';
import { buildCornerAssemblyParts } from './cornerAssembly';
import { buildFrameParts } from './frameManufacturing';
import { APPLIANCE_CONFIGS } from './constants';
import { buildCarcassParts, subtractStock, type CarcassPart, type StockCuboid } from './carcassParts';
import { CABINET_BOARD_CM, FRIDGE_FRAME_CM, CORNER_FILLER_CM } from './constants';
import { getBoxFrameInsets, getDoorFrontPanels, pantryFronts, effectiveInteriorShelves } from './doorRules';
import { isVoidUnit, resolveCabinetUnits } from './liveUnitLayout';
import type { BlockedZone, CabinetBox, CabinetUnit, Wall } from './types';

export interface UnitCarcass { unit: CabinetUnit; x0:number; x1:number; parts:CarcassPart[] }

/** This opening uses mounting faces, not the nominal width of the unit. */
export function compositionOpening(box: CabinetBox, carcass: UnitCarcass): UnitOpening | undefined {
  const {unit, x0, x1, parts} = carcass;
  if (box.cornerAssembly || box.cornerAssemblyOwnerId || box.linkedToBoxId ||
      !['cabinet','drawers','lift'].includes(unit.kind) || unit.applianceIds.length || box.decor && box.decor.shape !== 'square') return;
  const t = CABINET_BOARD_CM;
  const leftPanel = parts.find(p => p.id === 'left');
  const rightPanel = parts.find(p => p.id === 'right');
  const h = box.height - box.plinth - box.countertopCm;
  const frame = getBoxFrameInsets(box);
  return {
    left: box.decor ? t : Math.max(frame.left - x0, leftPanel?.stock[3] ?? t / 2),
    right: box.decor ? x1 - x0 - t : Math.min(box.width - frame.right - x0, rightPanel?.stock[0] ?? x1 - x0 - t),
    bottom: Math.max(t, frame.bottom),
    top: h - Math.max(t, frame.top),
    back: box.decor ? t : 2,
    front: box.depth - (box.decor ? t : 4),
  };
}

function rangesOverlap(a: number, b: number, c: number, d: number) {
  return Math.min(b, d) - Math.max(a, c) > .05;
}

export function fittedComposition(box: CabinetBox, wall: Wall, carcass: UnitCarcass) {
  const layout = box.unitCompositions?.find(c => c.unitId === carcass.unit.id)?.layout;
  const opening = compositionOpening(box, carcass);
  if (!layout || !opening) return;
  const result = resolveUnitComposition(layout, opening);
  if (!result.ok) return;
  const {unit} = carcass;
  const overlapsUnit = (start: number, end: number) => rangesOverlap(start, end, unit.startCm, unit.endCm);
  if (box.doors.some(d => overlapsUnit(d.startCm, d.startCm + d.widthCm) &&
      (d.kind === 'drawer' || d.lowerDrawers || d.hardwareKind === 'pantry-pullout'))) return;
  const h = box.height - box.plinth - box.countertopCm;
  const frame = getBoxFrameInsets(box);
  const interiorHeight = h - frame.bottom - frame.top;
  const overlapsBoard = (y: number, radius: number, board: StockCuboid) =>
    rangesOverlap(board[1], board[4], y - radius, y + radius);
  const collides = result.parts.some(({stock: board}) =>
    carcass.parts.some(p => !p.id.startsWith(unitPartPrefix) && (p.kind === 'shelf' || p.kind === 'oven-shelf') &&
      rangesOverlap(p.stock[0], p.stock[3], board[0], board[3]) &&
      rangesOverlap(p.stock[1], p.stock[4], board[1], board[4])) ||
    effectiveInteriorShelves(box, wall).some(s => overlapsUnit(s.startCm, s.endCm) &&
      (s.orient === 'vertical' || overlapsBoard(frame.bottom + interiorHeight * (1 - s.yRatio), CABINET_BOARD_CM / 2, board))) ||
    box.wardrobeRods?.some(r => overlapsUnit(r.startCm, r.endCm) &&
      overlapsBoard(frame.bottom + interiorHeight * r.yRatio, 1.4, board)));
  return collides ? undefined : result;
}

function appendComposition(box: CabinetBox, wall: Wall, carcass: UnitCarcass) {
  const fit = fittedComposition(box, wall, carcass);
  if (fit) carcass.parts.push(...fit.parts);
  return carcass;
}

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
  // The opening above the nominal appliance is a real ventilation fascia,
  // not an undefined empty strip. Leave the rear open for ventilation.
  if(upper){
    const y=FRIDGE_MODELS[box.fridgeModel??'side-by-side'].height;
    const gap=upper.elevY-box.elevY-y;
    if(gap>0.05)add('vent-fascia','trim-front',[f,y,d-t,w-f,y+gap,d]);
  }
  return [{unit:surroundUnit(box,h,d),x0:0,x1:w,parts}];
}


/** Straight base corner is part of the two wall runs, not a new plinth identity. */
function straightCornerPlinth(b:CabinetBox,w:Wall,all:Wall[]){
 if(b.type!=='base')return null;
 const owner=b.cornerAssembly?b:all.flatMap(w=>w.boxes).find(q=>q.id===b.cornerAssemblyOwnerId);
 const c=owner?.cornerAssembly;if(!c||c.shape==='45'||owner!.type!=='base')return null;
 const isOwner=owner!.id===b.id,cut=(isOwner?c.returnDepthCm:owner!.depth)-4-(isOwner?0:CABINET_BOARD_CM);
 const atStart=b.offsetX<.1;
 return {start:atStart?Math.max(0,cut):0,end:atStart?b.width:b.width-Math.max(0,cut)};
}
function appendContinuousPlinth(box:CabinetBox,wall:Wall,zones:BlockedZone[],result:UnitCarcass[],all:Wall[]){
 if(box.plinth<=.05||!['base','tall','closet'].includes(box.type))return;
 const physical=wall.boxes.filter(b=>['base','tall','closet'].includes(b.type)&&Math.abs(b.plinth-box.plinth)<.05&&Math.abs(b.depth-box.depth)<.05&&Math.abs(b.elevY-box.elevY)<.05)
 .flatMap(b=>{
  const c=straightCornerPlinth(b,wall,all);
  if(c)return[{start:b.offsetX+c.start,end:b.offsetX+c.end,box:b,unit:surroundUnit(b,b.height-b.plinth-b.countertopCm,b.depth)}];
  if(b.cornerAssembly||b.cornerAssemblyOwnerId)return [];
  return resolveCabinetUnits(b,wall,zones).filter(u=>!isVoidUnit(u)).map(u=>({start:b.offsetX+u.startCm,end:b.offsetX+u.endCm,box:b,unit:u}));
 }).sort((a,b)=>a.start-b.start);
 const spans:{start:number;end:number;ownerBox:CabinetBox;ownerUnitId:string;seams:number[];limit:number}[]=[];
 for(const c of physical){
  const last=spans.at(-1),limit=Math.max(30,Math.min(360,c.box.plinthStockLimitCm??360));
  if(last&&Math.abs(c.start-last.end)<.06){last.seams.push(c.start);last.end=c.end;last.limit=Math.min(last.limit,limit);}
  else spans.push({start:c.start,end:c.end,ownerBox:c.box,ownerUnitId:c.unit.id,seams:[],limit});
 }
 const d=Math.max(12,box.depth-2),t=CABINET_BOARD_CM;
 for(const span of spans.filter(s=>s.ownerBox.id===box.id)){
  const owner=result.find(c=>c.unit.id===span.ownerUnitId);if(!owner)continue;
  const count=Math.ceil((span.end-span.start)/span.limit);let start=span.start;
  for(let i=0;i<count;i++){
   const remaining=count-i-1,ideal=start+(span.end-start)/(remaining+1);
   const legal=span.seams.filter(s=>s>start+20&&s<=start+span.limit+.001&&span.end-s<=remaining*span.limit+.001&&span.end-s>=remaining*20).sort((a,b)=>Math.abs(a-ideal)-Math.abs(b-ideal));
   const end=remaining===0?span.end:legal[0]??ideal;
   const stock:StockCuboid=[start-box.offsetX-owner.x0,-box.plinth,d-2-t,end-box.offsetX-owner.x0,0,d-2];
   owner.parts.push({id:'plinth-'+i,kind:'plinth',stock,solids:[stock],grooves:[]});start=end;
  }
 }
}
/** This is the sole physical blank generator for a rectangular unit.
 * Coordinates are cm, relative to the run. A machine opening has no blanks. */
export function buildUnitCarcasses(box:CabinetBox,wall:Wall,zones:BlockedZone[]=[],allWalls:Wall[]=[wall]):UnitCarcass[]{
  if(box.cornerAssemblyOwnerId){
    if(!straightCornerPlinth(box,wall,allWalls))return [];
    const r=[{unit:surroundUnit(box,box.height-box.plinth-box.countertopCm,box.depth),x0:0,x1:box.width,parts:[] as CarcassPart[]}];
    appendContinuousPlinth(box,wall,zones,r,allWalls);return r;
  }
  if(box.decor){
    const carcass = {unit:resolveCabinetUnits(box,wall,zones)[0],x0:0,x1:box.width,parts:buildDecorParts(box)};
    return [appendComposition(box,wall,carcass)];
  }
  if(box.cornerAssembly){
    const shared=!!straightCornerPlinth(box,wall,allWalls);
    const r:UnitCarcass[]=[{unit:{...surroundUnit(box,box.height-box.plinth-box.countertopCm,box.depth),kind:'corner'},x0:0,x1:box.width,parts:buildCornerAssemblyParts(box).filter(p=>!shared||p.kind!=='plinth')}];
    if(shared)appendContinuousPlinth(box,wall,zones,r,allWalls);return r;
  }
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
  const result=units.filter(u=>!isVoidUnit(u)).map(unit=>{
    let x0=unit.startCm<=.05?0:units.some(u=>u.kind==='machine'||u.kind==='hood')?unit.startCm:frame.left+unit.startCm*scale;
    let x1=unit.endCm>=box.width-.05?box.width:units.some(u=>u.kind==='machine'||u.kind==='hood')?unit.endCm:frame.left+unit.endCm*scale;
    const layout={...box,units};
    const sharedLeft=sharedWardrobeSeam(layout,unit.startCm),sharedRight=sharedWardrobeSeam(layout,unit.endCm);
    const t=CABINET_BOARD_CM, h=Math.max(14,box.height-box.plinth-box.countertopCm), d=Math.max(12,box.depth-2);
    if(sharedLeft)x0-=t/2;if(sharedRight)x1+=t/2;
    const parts=buildCarcassParts(box.type,x1-x0,Math.max(14,box.height-box.plinth-box.countertopCm),Math.max(12,box.depth-2),{braceBreadthCm:Math.max(7,Math.min(10,box.braceBreadthCm??8))})
      // Keep the sink's plumbing opening local. Concealed hood has its
      // aperture at the bottom, with independent sides and roof.
      .filter(p=>!(unit.kind==='sink'&&p.kind==='fiber')&&!(unit.kind==='hood-hidden'&&p.kind==='floor')&&!(unit.kind==='oven'&&(p.kind==='fiber'||box.type==='base'&&p.id==='top-front')));
    const w=x1-x0;
    // An exposed outer tall end is a continuous board down to the floor, not a floating carcass.
    if((box.type==='tall'||box.type==='closet')&&box.plinth>0&&box.elevY<.05){
      for(const side of ['left','right'] as const){
        const edge=box.offsetX+(side==='left'?unit.startCm:unit.endCm);
        if(side==='left'?unit.startCm>.05:unit.endCm<box.width-.05)continue;
        const adjacent=wall.boxes.some(q=>q.id!==box.id&&q.elevY<box.plinth+.1&&q.elevY+q.height>box.plinth&&Math.abs((side==='left'?q.offsetX+q.width:q.offsetX)-edge)<1.5);
        const part=parts.find(p=>p.kind==='side-'+side);
        if(adjacent||!part)continue;
        const stock=part.stock;const extension:StockCuboid=[stock[0],-box.plinth,stock[2],stock[3],0,stock[5]];
        part.stock=[stock[0],-box.plinth,stock[2],stock[3],stock[4],stock[5]];part.solids.push(extension);
      }
    }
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
    // Physical front seams own real horizontal compartment partitions.
    // A pull-out only consumes its own vertical envelope, with local mounting
    // sides where its leaf is narrower than the physical carcass.
    const panels=box.doors.filter(v=>v.startCm>=unit.startCm-.05&&v.startCm+v.widthCm<=unit.endCm+.05).flatMap(v=>getDoorFrontPanels(box,v,wall));
    const frontH=h-frame.top-frame.bottom;
    const pantries=panels.filter(p=>p.door.hardwareKind==='pantry-pullout');
    const local=(x:number)=>frame.left+x*scale-x0;
    const seams=wardrobeHeightSeams(box,wall).filter(y=>wardrobeSeamClear(box,wall,unit.startCm,unit.endCm,y));
    const physicalSeams=[...seams,...panels.filter(p=>p.compartmentKey?.startsWith('pencil-leaf:')).flatMap(p=>[p.trimBottom+frame.bottom,frontH-p.trimTop+frame.bottom])]
      .filter(y=>y>2*t&&y<h-2*t).sort((a,b)=>a-b).filter((y,i,arr)=>i===0||Math.abs(y-arr[i-1])>.2);
    const shelfList=effectiveInteriorShelves(box,wall);
    for(const [i,y] of physicalSeams.entries()){
      let spans=[{l:t,r:w-t}];
      for(const p of pantries){
        if(y<=p.trimBottom+frame.bottom+.8||y>=frontH-p.trimTop+frame.bottom-.8)continue;
        const l=local(p.door.startCm),r=local(p.door.startCm+p.door.widthCm);
        spans=spans.flatMap(v=>r<=v.l||l>=v.r?[v]:[{l:v.l,r:Math.min(v.r,l)},{l:Math.max(v.l,r),r:v.r}].filter(v=>v.r-v.l>5));
      }
      for(const [j,v] of spans.entries()){
        const existing=shelfList.some(sh=>sh.orient!=='vertical'&&Math.abs(frame.bottom+frontH*(1-sh.yRatio)-y)<.8&&local(sh.startCm)<=v.l+.8&&local(sh.endCm)>=v.r-.8);
        if(!existing)add(seams.some(v=>Math.abs(v-y)<.2)?'wardrobe-upper-divider-'+seams.findIndex(v=>Math.abs(v-y)<.2)+(j?'-'+j:''):'front-compartment-divider-'+i+'-'+j,'shelf',[v.l,y-t/2,1.9,v.r,y+t/2,d-2]);
      }
    }
    const finishedSides=new Set<string>();
    for(const p of pantries){
      const lo=Math.max(t,p.trimBottom+frame.bottom+t/2),hi=Math.min(h-t,frontH-p.trimTop+frame.bottom-t/2);
      for(const x of [p.door.startCm,p.door.startCm+p.door.widthCm]){
        if(x<=unit.startCm+.1||x>=unit.endCm-.1)continue;
        const px=local(x),key=px.toFixed(2)+':'+lo.toFixed(2)+':'+hi.toFixed(2);
        if(finishedSides.has(key))continue;finishedSides.add(key);
        add('pantry-side-'+p.door.id+'-'+x,'side-left',[px-t/2,lo,1.9,px+t/2,hi,d-2]);
      }
    }
    if(unit.kind==='oven'){
      for(const a of wall.appliances.filter(a=>unit.applianceIds.includes(a.id)&&isBuiltIn(a.kind))){
        const installation=builtinInstallation(box,a);
        const {low,high}=installation;
        const l=Math.max(t,a.offsetX-box.offsetX-x0+t),r=Math.min(w-t,a.offsetX+a.width-box.offsetX-x0-t);
        if(r<=l||low<0||high>h+.05)continue;
        // A support rests on the actual internal mounting faces, and does not
        // pass through side panels or duplicate the cabinet bottom/roof.
        if(low>t+1.8)add('oven-'+a.id+'-bottom','oven-shelf',[l,low-t,0,r,low,d-4]);
        if(box.type!=='base'&&high+1.8<h-t)add('oven-'+a.id+'-top','oven-shelf',[l,high,0,r,high+t,d-4]);
        // Wider hobs require real mounting cheeks around the 60cm oven.
        if(box.type==='base'){
          if(l>2*t+.05)add('oven-'+a.id+'-left-jamb','side-left',[l-t,t,0,l,high,d-2]);
          if(r<w-2*t-.05)add('oven-'+a.id+'-right-jamb','side-right',[r,t,0,r+t,high,d-2]);
          const left=a.offsetX-box.offsetX-x0,right=left+a.width;
          if(left>.05)add('oven-'+a.id+'-left-face','trim-front',[0,0,d,left,high,d+t]);
          if(right<w-.05)add('oven-'+a.id+'-right-face','trim-front',[right,0,d,w,high,d+t]);
          // Removable fascia between hob and oven; no horizontal shelf through
          // the hob service/ventilation space.
          if(h-high>.05)add('oven-'+a.id+'-hob-fascia','trim-front',[0,high,d,w,h,d+t]);
        }
      }
    }
    if(unit.kind==='corner'&&unit.corner){
      const c=unit.corner,t=CABINET_BOARD_CM,h=Math.max(14,box.height-box.plinth-box.countertopCm),d=Math.max(12,box.depth-2);
      const w=x1-x0,blind=Math.min(w,Math.max(0,c.blindCm+(c.key?CORNER_FILLER_CM:0)));
      const x=c.blindSide==='left'?0:w-blind;
      if(blind>0){const stock:StockCuboid=[x,0,d,x+blind,h,d+t];parts.push({id:'corner-blind-front',kind:'trim-front',stock,solids:[stock],grooves:[]});}
    }
    return appendComposition(box,wall,{unit,x0,x1,parts});
  });
  // A chimney hood is an open service bay, but owns a real overhead closing panel.
  for(const unit of units.filter(u=>u.kind==='hood')){
    const h=box.height-box.plinth-box.countertopCm,t=CABINET_BOARD_CM;
    if(h<2*t)continue;
    const stock:StockCuboid=[0,h-t,0,unit.widthCm,h,Math.max(12,box.depth-2)];
    result.push({unit,x0:unit.startCm,x1:unit.endCm,parts:[{id:'hood-roof',kind:'roof',stock,solids:[stock],grooves:[]}]});
  }
  appendContinuousPlinth(box,wall,zones,result,allWalls);
  if(result.length)result[0].parts.push(...buildFrameParts(box,result[0].x0,units.filter(u=>u.kind==='hood'||u.kind==='machine').map(u=>({start:u.startCm,end:u.endCm}))));
  return result;
}
