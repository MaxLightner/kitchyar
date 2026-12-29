import {assetHandle,type LibraryHandleFinishId} from './assetLibrary';
import type { CabinetBox, CabinetFinishId, DoorStyle, DoorUnit, FrontLeafSettings, HandleItem, HandleStyle, HardwareKind, Orientation } from './types';
import { MIN_PANTRY_CM, MAX_LIFT_DOOR_CM, MAX_LIFT_LEAF_HEIGHT_CM } from './constants';
import { allowedHandleOrient, defaultHandleLengthCm } from './handleGeometry';

export type DoorSettingsPatch = { hardware?:HardwareKind; style?:HandleStyle; orientation?:Orientation; x?:number; y?:number; length?:number; finish?:CabinetFinishId; doorStyle?:DoorStyle; handleFinish?:LibraryHandleFinishId };
const upper=(b:CabinetBox)=>b.type==='wall'||b.type==='wall-deep';
export const frontHeight=(box:CabinetBox,door:DoorUnit)=>door.frontLeafHeightCm??box.height-box.plinth-box.countertopCm;

// Ratios are measured from the top/left of the actual leaf, not the entire box.
// The hinge determines the opening edge; a physical handle can never sit on
// the hinge side. Preserve deliberate handle type and manual lengths.
export function normalizeFrontHandle(box:CabinetBox,door:DoorUnit,h:HandleItem,smart=false):HandleItem {
  if(h.style==='handleless')return {...h,lengthCm:0};
  const next={...h};
  const pantry=door.hardwareKind==='pantry-pullout';
  const isUpper=upper(box), tall=box.type==='tall'||box.type==='closet';
  const height=Math.max(1,frontHeight(box,door)),width=Math.max(1,door.widthCm);
  if(door.kind==='lift'&&!pantry){
    next.orient=allowedHandleOrient(next.style,'horizontal');
    next.xRatio=.5;next.yRatio=.82;
    if(next.style==='long-bar'&&smart&&tall){next.style='simple';next.lengthCm=18;}
    return next;
  }
  if(door.kind==='drawer')return next;
  if(door.kind!=='door')return next;
  if(pantry){next.xRatio=.5;next.yRatio=.5;return next;}
  const hinge=door.hingeSide??(h.xRatio<.35?'right':'left');
  if(smart&&tall&&height>100&&next.style==='simple'){
    next.style='long-bar';next.orient='vertical';next.lengthCm=40;
  }
  const profile=next.style==='f-profile'||assetHandle(next.style)?.mount==='profile';
  if(profile&&next.orient==='horizontal'){
    next.xRatio=.5;next.yRatio=isUpper ? .90 : tall ? .5 : .10;
    return next;
  }
  const margin=next.orient==='horizontal'?Math.min(.5,(Math.max(0,next.lengthCm)/2+.8)/width):.12;
  const edge=smart ? .12 : Math.min(.32,Math.max(.07,Math.min(next.xRatio,1-next.xRatio)));
  next.xRatio=hinge==='left'?Math.min(1-edge,1-margin):Math.max(edge,margin);
  if(isUpper)next.yRatio=.84;
  else if(smart&&tall&&height>100)next.yRatio=.55;
  else if(smart&&!tall)next.yRatio=.16;
  // Keep vertical handles within the leaf, including short overhead doors.
  if(next.orient==='vertical'){
    const limit=Math.min(.5,(Math.max(0,next.lengthCm)/2+.6)/height);
    next.yRatio=Math.max(limit,Math.min(1-limit,next.yRatio));
  }
  return next;
}
export function normalizeKitchenHandles(box:CabinetBox,smart=false):number {
  let changed=0;
  const unique=new Map<string,HandleItem>();
  for(const h of box.handles)unique.set(h.doorId+':'+(h.rowIndex??0),h);
  changed+=box.handles.length-unique.size;
  box.handles=[...unique.values()].map(h=>{
    const d=box.doors.find(d=>d.id===h.doorId);
    if(!d)return h;
    const v=normalizeFrontHandle(box,d,h,smart);
    if(JSON.stringify(v)!==JSON.stringify(h))changed++;
    return v;
  });
  return changed;
}

export function hardwareAllowed(box:CabinetBox,door:DoorUnit,hardware:HardwareKind):boolean{
  if(['fridge','drawer','open','rail'].includes(door.kind))return false;
  if(hardware==='hinged'||hardware==='push-to-open')return true;
  if(hardware==='corner')return !!(box.cornerAssembly||box.wardrobeCorner||box.manualCornerSide||box.units?.some(u=>u.kind==='corner'&&door.startCm>=u.startCm-.1&&door.startCm+door.widthCm<=u.endCm+.1));
  if(hardware==='lift-bifold')return (upper(box)||(box.type==='tall'||box.type==='closet')&&(door.frontLeafBottomCm??box.elevY)>=120)&&frontHeight(box,door)<=2*MAX_LIFT_LEAF_HEIGHT_CM&&door.widthCm<=MAX_LIFT_DOOR_CM;
  if(hardware==='pantry-pullout')return !upper(box)&&door.widthCm>=MIN_PANTRY_CM&&door.widthCm<=60&&frontHeight(box,door)>=25&&
    !box.units?.some(u=>u.applianceIds.length&&door.startCm<u.endCm-.1&&door.startCm+door.widthCm>u.startCm+.1);
  return false;
}
export function projectedLeaf(box:CabinetBox,parent:DoorUnit,shape:DoorUnit,id:string,row:number,height:number,bottom:number):DoorUnit{
  const settings=parent.frontLeafSettings?.[id];
  const pattern=settings?.pencilPattern;
  const kind=pattern?(pattern.drawerBand?'door':'drawer'):settings?.kind??shape.kind;
  const hardware=settings?.hardwareKind??shape.hardwareKind;
  const old=box.handles.find(h=>h.doorId===parent.id&&h.rowIndex===row)??box.handles.find(h=>h.doorId===parent.id);
  const handle=settings?.handle??old;
  const projected={...shape,...settings,kind,hardwareKind:hardware,frontLeafHeightCm:height,frontLeafBottomCm:bottom};
  // An automatically projected short upper section is its own top-hinged
  // door, with a short horizontal pull, even if the parent tall door uses 40cm.
  const autoHandle=handle?normalizeFrontHandle(box,projected,handle,!settings?.handle):undefined;
  return {...shape,...settings,id,kind:hardware==='pantry-pullout'?'door':kind,hardwareKind:hardware,frontLeafParentId:parent.id,frontLeafRow:row,frontLeafHeightCm:height,frontLeafBottomCm:bottom,
    frontLeafHandle:autoHandle?{...autoHandle,id:id+':handle',doorId:id,rowIndex:0}:undefined,
    // A mechanical bifold is a linked two-panel mechanism, not a free pencil split.
    drawerRatios:hardware==='lift-bifold'?[.5]:pattern?.drawerRatios??[],frontCutHinges:false,tallDoorSplit:false,lowerDrawers:undefined,drawerBand:pattern?.drawerBand};
}
export function frontPanelHandles(box:CabinetBox,door:DoorUnit):HandleItem[]{
  if(!door.frontLeafParentId){
    const rows=new Map<number,HandleItem>();
    for(const h of box.handles)if(h.doorId===door.id)rows.set(h.rowIndex??0,h);
    return [...rows.values()].map(h=>normalizeFrontHandle(box,door,h));
  }
  if(!door.frontLeafHandle)return [];
  if(door.kind==='drawer'||door.drawerBand){
    return Array.from({length:door.drawerBand?2:door.drawerRatios.length+1},(_,rowIndex)=>({
      ...door.frontLeafHandle!,id:door.id+':handle:'+rowIndex,rowIndex,orient:'horizontal',xRatio:.5,yRatio:.5
    }));
  }
  return door.hardwareKind==='lift-bifold'?[door.frontLeafHandle,{...door.frontLeafHandle,id:door.id+':handle:1',rowIndex:1}]:[door.frontLeafHandle];
}
export function updateFrontSettings(box:CabinetBox,parent:DoorUnit,front:DoorUnit,patch:DoorSettingsPatch):boolean{
  if(['fridge','open','rail'].includes(front.kind))return false;
  if(patch.hardware==='lift-bifold'&&front.frontLeafParentId){
    // Join the two already-authored horizontal leaves; never divide one of
    // those leaves again. A larger stack has no unambiguous two-leaf group.
    if(!upper(box)||parent.kind!=='lift'||parent.drawerRatios.length!==1||!hardwareAllowed(box,parent,'lift-bifold'))return false;
    parent.hardwareKind='lift-bifold';parent.frontCutHinges=false;parent.hingeSide=undefined;
    parent.frontLeafSettings=undefined;parent.frontLeafIds=undefined;
    return true;
  }
  if(patch.hardware&&!hardwareAllowed(box,front,patch.hardware))return false;
  const leaf=!!front.frontLeafParentId;
  const old=frontPanelHandles(box,front)[0];
  const next:FrontLeafSettings={...parent.frontLeafSettings?.[front.id],hardwareKind:front.hardwareKind,kind:front.kind==='lift'?'lift':'door',hingeSide:front.hingeSide,finish:front.finish,doorStyle:front.doorStyle};
  if(patch.finish!==undefined)next.finish=patch.finish;
  if(patch.doorStyle!==undefined)next.doorStyle=patch.doorStyle;
  const handleEdited=patch.style!==undefined||patch.orientation!==undefined||patch.x!==undefined||patch.y!==undefined||patch.length!==undefined||patch.handleFinish!==undefined;
  const style=patch.style??old?.style??'simple';const asset=assetHandle(style);let orient=patch.orientation??old?.orient??'vertical';if(asset&&!asset.vertical)orient='horizontal';
  let x=Math.max(.05,Math.min(.95,patch.x??old?.xRatio??.86)),y=Math.max(.05,Math.min(.95,patch.y??old?.yRatio??.18));
  const maxLength=Math.max(0,Math.min(120,(orient==='horizontal'?front.widthCm:frontHeight(box,front))-2));
  let length=style==='handleless'?0:Math.max(0,Math.min(patch.length??(patch.style?defaultHandleLengthCm(style):old?.lengthCm??defaultHandleLengthCm(style)),maxLength));
  if(asset){
    const span=orient==='horizontal'?front.widthCm:frontHeight(box,front);
    if(asset.mount==='profile')length=Math.max(.5,span-.5);
    else if(!asset.scalable){if(asset.lengthCm>span-1)return false;length=asset.lengthCm;}
    if(asset.mount!=='profile'){const margin=Math.min(.5,(length/2+.5)/Math.max(1,span));if(orient==='horizontal')x=Math.max(margin,Math.min(1-margin,x));else y=Math.max(margin,Math.min(1-margin,y));}
  }
  if(patch.hardware)next.hardwareKind=patch.hardware;
  if(front.kind!=='drawer'){
    const special=next.hardwareKind==='pantry-pullout'||next.hardwareKind==='lift-bifold'||next.hardwareKind==='corner';
    if(!special&&(handleEdited||patch.hardware==='hinged'||patch.hardware==='push-to-open')){
      next.hardwareKind=style==='handleless'?'push-to-open':'hinged';
      // The handle is the opening edge; infer vertical vs upper horizontal hinge.
      const canLift=(upper(box)||(box.type==='tall'||box.type==='closet')&&(front.frontLeafBottomCm??box.elevY)>=120)&&frontHeight(box,front)<=MAX_LIFT_LEAF_HEIGHT_CM&&front.widthCm<=MAX_LIFT_DOOR_CM;
      if(handleEdited&&(patch.x!==undefined||patch.y!==undefined||patch.orientation!==undefined)||patch.hardware==='hinged'){
        next.kind=canLift&&x>=.35&&x<=.65&&y>=.65?'lift':'door';
        next.hingeSide=next.kind==='lift'?undefined:x<.5?'right':'left';
      }
    }
    // Mechanism takes precedence over cosmetic handle orientation.
    if(next.hardwareKind==='pantry-pullout'||next.hardwareKind==='corner'){next.kind='door';if(next.hardwareKind==='pantry-pullout')next.hingeSide=undefined;}
    if(next.hardwareKind==='lift-bifold'){next.kind='lift';next.hingeSide=undefined;}
  }
  if(old||handleEdited)next.handle=normalizeFrontHandle(box,{...front,...next,kind:front.kind==='drawer'?'drawer':next.kind??front.kind},{id:old?.id??front.id+':handle',doorId:front.id,rowIndex:0,style,orient,xRatio:x,yRatio:y,lengthCm:length,finish:patch.handleFinish??old?.finish});
  if(leaf){
    parent.frontLeafSettings={...parent.frontLeafSettings,[front.id]:next};
  }else{
    parent.finish=next.finish;parent.doorStyle=next.doorStyle;parent.hardwareKind=next.hardwareKind;parent.hingeSide=next.hingeSide;
    if(parent.kind!=='drawer'&&(patch.hardware||handleEdited)){
      parent.kind=next.kind??'door';
      if(parent.hardwareKind==='pantry-pullout'){parent.drawerRatios=[];parent.drawerBand=undefined;parent.lowerDrawers=undefined;parent.frontCutHinges=false;}
      else if(parent.hardwareKind==='lift-bifold')parent.drawerRatios=[.5];
      else if(parent.kind==='door'||parent.kind==='lift')parent.drawerRatios=[];
    }
    if(handleEdited&&next.handle){
      const oldRows=box.handles.filter(h=>h.doorId===parent.id);
      box.handles=box.handles.filter(h=>h.doorId!==parent.id);
      const count=parent.kind==='drawer'||parent.hardwareKind==='lift-bifold'?parent.drawerRatios.length+1:1;
      for(let i=0;i<count;i++)box.handles.push({...next.handle,id:oldRows[i]?.id??parent.id+':handle:'+i,doorId:parent.id,rowIndex:i});
    }
  }
  return true;
}
