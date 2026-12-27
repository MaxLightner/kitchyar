import {assetHandle,type LibraryHandleFinishId} from './assetLibrary';
import type { CabinetBox, CabinetFinishId, DoorStyle, DoorUnit, FrontLeafSettings, HandleItem, HandleStyle, HardwareKind, Orientation } from './types';
import { MIN_PANTRY_CM, MAX_LIFT_DOOR_CM, MAX_LIFT_LEAF_HEIGHT_CM } from './constants';
import { defaultHandleLengthCm } from './handleGeometry';

export type DoorSettingsPatch = { hardware?:HardwareKind; style?:HandleStyle; orientation?:Orientation; x?:number; y?:number; length?:number; finish?:CabinetFinishId; doorStyle?:DoorStyle; handleFinish?:LibraryHandleFinishId };
const upper=(b:CabinetBox)=>b.type==='wall'||b.type==='wall-deep';
export const frontHeight=(box:CabinetBox,door:DoorUnit)=>door.frontLeafHeightCm??box.height-box.plinth-box.countertopCm;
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
  const kind=settings?.kind??shape.kind;
  const hardware=settings?.hardwareKind??shape.hardwareKind;
  const old=box.handles.find(h=>h.doorId===parent.id&&h.rowIndex===row)??box.handles.find(h=>h.doorId===parent.id);
  const handle=settings?.handle??old;
  return {...shape,...settings,id,kind:hardware==='pantry-pullout'?'door':kind,hardwareKind:hardware,frontLeafParentId:parent.id,frontLeafRow:row,frontLeafHeightCm:height,frontLeafBottomCm:bottom,
    frontLeafHandle:handle?{...handle,id:id+':handle',doorId:id,rowIndex:0}:undefined,
    // A mechanical bifold is a linked two-panel mechanism, not a free pencil split.
    drawerRatios:hardware==='lift-bifold'?[.5]:[],frontCutHinges:false,tallDoorSplit:false,lowerDrawers:undefined,drawerBand:undefined};
}
export function frontPanelHandles(box:CabinetBox,door:DoorUnit):HandleItem[]{
  if(!door.frontLeafParentId)return box.handles.filter(h=>h.doorId===door.id);
  if(!door.frontLeafHandle)return [];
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
  const next:FrontLeafSettings={hardwareKind:front.hardwareKind,kind:front.kind==='lift'?'lift':'door',hingeSide:front.hingeSide,finish:front.finish,doorStyle:front.doorStyle};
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
  if(old||handleEdited)next.handle={id:old?.id??front.id+':handle',doorId:front.id,rowIndex:0,style,orient,xRatio:x,yRatio:y,lengthCm:length,finish:patch.handleFinish??old?.finish};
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
