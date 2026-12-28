export const SINK_SOURCE_LAYOUTS: Record<string, {
  w: number; d: number; sourceCenterZ?:number; holes: Array<{x:number;z:number;w:number;d:number;
    rot?:number; outline?:Array<[number,number]>}>;
}> = {
  'sink-double-flat-chrome': { w:1.32,d:.56,holes:[{x:-.42,z:-.015,w:.37,d:.42},{x:.02,z:-.015,w:.37,d:.42}] },
  'sink-single-granite-black': { w:.88,d:.56,holes:[{x:0,z:.035,w:.76,d:.41}] },
  'sink-double-ribbed-steel': { w:1.34,d:.56,holes:[{x:.03,z:0,w:.37,d:.41},{x:.45,z:0,w:.37,d:.41}] },
  'sink-single-deep-steel': { w:.86,d:.56,holes:[{x:0,z:.025,w:.74,d:.42}] },
  'sink-workstation-dual-tap': { w:1.14,d:.56,holes:[{x:0,z:.04,w:1.04,d:.39}] },
  'sink-workstation-gunmetal': { w:1.14,d:.56,holes:[{x:0,z:.045,w:1.04,d:.39}] },
  'sink-single-fan-steel': { w:1.06,d:.58,holes:[{x:-.21,z:0,w:.45,d:.42}] },
  'sink-double-grid-steel': { w:1.34,d:.56,holes:[{x:-.44,z:0,w:.37,d:.41},{x:-.02,z:0,w:.37,d:.41}] },
  'sink-corner-v-steel': { w:1.16,d:.86,sourceCenterZ:-.01,holes:[
    {x:-.27,z:.05,w:.34,d:.33,rot:-Math.PI/4},
    {x:.27,z:.05,w:.34,d:.33,rot:Math.PI/4},
  ] },
  'sink-corner-l-steel': { w:1.22,d:.90,sourceCenterZ:.03,holes:[
    {x:-.32,z:.08,w:.32,d:.32,rot:-Math.PI/4},
    {x:-.02,z:-.15,w:.32,d:.32,rot:-Math.PI/4},
  ] },
  'sink-corner-granite-brown': { w:1.28,d:.88,sourceCenterZ:.08,holes:[
    {x:-.15,z:-.06,w:.42,d:.44,outline:[
      [-.36,.02],[-.14,.16],[.02,-.04],[.06,-.22],[-.18,-.28],[-.34,-.14]
    ]},
    {x:.32,z:.05,w:.38,d:.36},
  ] },
};

import type { ApplianceItem, CabinetBox, Wall } from './types';
export function sinkSourceModel(model?: string) {
  if(model==='steel-tray-left'||model==='steel-tray-right')return 'sink-single-fan-steel';
  if(model==='steel-1')return 'sink-single-deep-steel';
  return model||'sink-double-flat-chrome';
}
export function sinkMirrored(model?:string){return model==='steel-tray-left';}
export function sinkLayout(model?:string){return SINK_SOURCE_LAYOUTS[sinkSourceModel(model)]||SINK_SOURCE_LAYOUTS['sink-double-flat-chrome'];}
export function sinkScale(width:number,depth:number,model?:string){const l=sinkLayout(model);return Math.min((width/100-.025)/l.w,Math.max(.1,depth/100-.05)/l.d);}
const trayModels=new Set(['steel-tray-left','steel-tray-right','sink-double-flat-chrome','sink-double-ribbed-steel','sink-single-fan-steel','sink-double-grid-steel']);
export function sinkSupport(width:number,depth:number,model?:string){
  if(!model||!trayModels.has(model))return {start:0,end:width,hasTray:false};
  const l=sinkLayout(model),scale=sinkScale(width,depth,model)*100,sign=sinkMirrored(model)?-1:1;
  const lo=Math.min(...l.holes.map(h=>(h.x*sign-h.w/2)*scale+width/2));
  const hi=Math.max(...l.holes.map(h=>(h.x*sign+h.w/2)*scale+width/2));
  const start=Math.max(0,Math.floor((lo-2.4)*10)/10),end=Math.min(width,Math.ceil((hi+2.4)*10)/10);
  return {start,end,hasTray:end-start<width-5};
}
export function applianceSupport(app:ApplianceItem,wall:Wall){
  const parent=wall.boxes.find(b=>b.id===app.boxId);
  const span=app.kind==='sink'?sinkSupport(app.width,parent?.depth||60,app.sinkModel):{start:0,end:app.width,hasTray:false};
  return {start:app.offsetX+span.start,end:app.offsetX+span.end,hasTray:span.hasTray};
}
export function trayDeckSupported(wall:Wall,box:CabinetBox,start:number,width:number){
  if(start<-.05||start+width>wall.length+.05)return false;
  const top=box.elevY+box.height;
  const candidates=wall.boxes.filter(b=>b.type==='base'&&Math.abs(b.elevY+b.height-top)<.5&&b.depth>=box.depth-1).sort((a,b)=>a.offsetX-b.offsetX);
  let covered=start;
  for(const b of candidates){if(b.offsetX>covered+.5)break;if(b.offsetX+b.width>covered)covered=b.offsetX+b.width;if(covered>=start+width-.05)return true;}
  return false;
}

/** A machine may overlap a countertop-only tray but never a bowl support. */
export const isLaundryMachine=(a:Pick<ApplianceItem,'kind'>)=>a.kind==='washing'||a.kind==='dishwasher';
export function overlapsSinkDeck(machine:Pick<ApplianceItem,'offsetX'|'width'>,sink:Pick<ApplianceItem,'offsetX'|'width'>):boolean{
  return machine.offsetX<sink.offsetX+sink.width-.005&&machine.offsetX+machine.width>sink.offsetX+.005;
}
export function sinkMachineConflict(machine:Pick<ApplianceItem,'offsetX'|'width'>,sink:ApplianceItem,wall:Wall,clearance=1):boolean{
  const bowl=applianceSupport(sink,wall);
  return machine.offsetX<bowl.end+clearance-.005&&machine.offsetX+machine.width>bowl.start-clearance+.005;
}

/** The worktop deck determines the preferred carcass; bowl support remains a
 * separate physical collision constraint. Only installed laundry equipment
 * occupying a tray may reduce the sink's cabinet footprint. */
export function sinkCabinetSpan(sink:ApplianceItem,wall:Wall,box:CabinetBox){
  const bowl=applianceSupport(sink,wall);
  let start=Math.max(sink.offsetX,box.offsetX),end=Math.min(sink.offsetX+sink.width,box.offsetX+box.width);
  for(const a of wall.appliances){
    if(!isLaundryMachine(a)||a.boxId!==box.id||!overlapsSinkDeck(a,sink)||sinkMachineConflict(a,sink,wall))continue;
    if(a.offsetX+a.width<=bowl.start)start=Math.max(start,a.offsetX+a.width);
    if(a.offsetX>=bowl.end)end=Math.min(end,a.offsetX);
  }
  return {start,end,hasTray:bowl.hasTray};
}

/** A dish rack is a separate upper cabinet, ideally 80cm, above the bowl.
 * Choose the lowest usable tier and do not cross another appliance opening. */
export function sinkRackSpan(sink:ApplianceItem,wall:Wall){
  const bowl=applianceSupport(sink,wall),center=(bowl.start+bowl.end)/2;
  const uppers=wall.boxes.filter(b=>['wall','wall-deep'].includes(b.type)&&!b.linkedToBoxId&&Math.min(b.offsetX+b.width,bowl.end)-Math.max(b.offsetX,bowl.start)>=Math.min(40,bowl.end-bowl.start)-.05).sort((a,b)=>a.elevY-b.elevY);
  for(const box of uppers){
    let free=[{start:box.offsetX,end:box.offsetX+box.width}];
    for(const a of wall.appliances.filter(a=>a.kind==='gas'||a.kind==='microwave'&&a.boxId===box.id)){
      free=free.flatMap(f=>a.offsetX>=f.end||a.offsetX+a.width<=f.start?[f]:[{start:f.start,end:Math.min(f.end,a.offsetX)},{start:Math.max(f.start,a.offsetX+a.width),end:f.end}].filter(q=>q.end-q.start>=50));
    }
    const choices=free.filter(f=>f.end-f.start>=50&&Math.min(f.end,bowl.end)-Math.max(f.start,bowl.start)>=Math.min(40,bowl.end-bowl.start)-.05).flatMap(f=>{
      const width=Math.min(80,f.end-f.start),desired=Math.min(f.end-width,Math.max(f.start,center-width/2));
      return [desired,f.start,f.end-width].map(start=>({boxId:box.id,start,end:start+width,hasTray:false,score:Math.abs(start+width/2-center)+[start-f.start,f.end-start-width].reduce((n,g)=>n+(g>.05&&g<35?50:0),0)+(80-width)*2}));
    }).sort((a,b)=>a.score-b.score);
    if(choices.length)return choices[0];
  }
  return undefined;
}
