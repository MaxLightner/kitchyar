import { sharedWardrobeSeam } from './wardrobeGeometry';
import {CABINET_BOARD_CM} from './constants';
import type {CabinetBox,DoorUnit} from './types';

/** Side-mount slide allowance per side (cm); 12.5 mm is a configurable future standard, not a drilling spec. */
export const DRAWER_SIDE_CLEARANCE_CM=1.25;
export const INSIDE_DRAWER_SPACER_CM=3;
/** Structural partitions at drawer boundaries, even in a legacy shared box. */
export function drawerSupportSeams(box:CabinetBox):number[]{
 const seams=[...box.unitDividers];
 for(const d of box.doors){
  if(d.kind!=='drawer'&&!d.lowerDrawers)continue;
  for(const x of [d.startCm,d.startCm+d.widthCm]){
   if(x>2&&x<box.width-2&&!seams.some(s=>Math.abs(s-x)<.1))seams.push(x);
  }
 }
 return seams.sort((a,b)=>a-b);
}
/** Inside faces of physical carcass and shared double dividers, in box-local cm. */
export function drawerMountingBounds(box:CabinetBox,door:DoorUnit,insets:{left:number;right:number},scaleX:number,inside=false){
 const s=door.startCm,e=s+door.widthCm;
 const seams=drawerSupportSeams(box);
 const sl=seams.find(v=>Math.abs(v-s)<.1),sr=seams.find(v=>Math.abs(v-e)<.1);
 const left=s<=.1?CABINET_BOARD_CM:insets.left+(sl??s)*scaleX+(sharedWardrobeSeam(box,s)?CABINET_BOARD_CM/2:CABINET_BOARD_CM);
 const right=e>=box.width-.1?box.width-CABINET_BOARD_CM:insets.left+(sr??e)*scaleX-(sharedWardrobeSeam(box,e)?CABINET_BOARD_CM/2:CABINET_BOARD_CM);
 // Corner trims belong to facade, not to the structural mounting faces.
 const spacer=inside?INSIDE_DRAWER_SPACER_CM:0;
 return {left:left+spacer,right:right-spacer,clearance:Math.max(1,Math.min(2,box.drawerRailClearanceCm??DRAWER_SIDE_CLEARANCE_CM)),leftSeam:sl,rightSeam:sr,spacer};
}
