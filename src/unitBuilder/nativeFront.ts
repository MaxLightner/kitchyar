import {findFrontCut,applyFrontCut} from '../cad/frontCut';
import {createWall} from '../cad/doorRules';
import {createEmptyBox} from '../cad/doorRules';
import {normalizeFrontHandle,updateFrontSettings,type DoorSettingsPatch} from '../cad/frontLeafModel';
import type {CabinetBox,DoorUnit,HandleItem} from '../cad/types';
import type {GeometryBox3D,UnitAssembly} from './types';
import {findPieceWithRegion,resolveUnit,updatePiece} from './engine';
import {toKitchenFinish} from './materials';

export function frontGeometry(unit:UnitAssembly,id:string){
 return resolveUnit(unit).geometries.filter(g=>g.logicalId===id&&(g.role==='door'||g.role==='drawer_front'));
}
export function nativeFront(unit:UnitAssembly,g:GeometryBox3D,index:number):{box:CabinetBox;door:DoorUnit}{
 const owner=g.moduleId?unit.modules?.find(m=>m.id===g.moduleId)?.assembly:unit;
 if(owner)unit=owner;
 const piece=findPieceWithRegion(unit.rootRegion,g.sourceLogicalId??g.logicalId)?.piece;
 const saved=piece?.fronts?.[index];
 const type=unit.category==='wardrobe'?'closet':unit.category==='tall'?'tall':unit.category==='wall'?'wall':'base';
 const box=createEmptyBox(type,0,(g.sx+6)/10);
 const id=unit.id+':'+g.meshId;
 Object.assign(box,{id:'ub:'+unit.id, height:(g.sy+(g.role==='drawer_front'?9:6))/10,depth:unit.structure.depthMm/10,plinth:0,countertopCm:0,elevY:(g.cy-g.sy/2)/10,finish:toKitchenFinish(g.materialId),unitDividers:[],units:undefined});
 const hinge=piece?.type==='door_double'?(index===0?'left':'right'):piece?.hingeSide??'left';
 const door:DoorUnit={id,startCm:0,widthCm:box.width,kind:g.role==='drawer_front'?'drawer':piece?.opening==='lift'?'lift':'door',drawerRatios:[],hingeSide:hinge,doorStyle:g.isGlass?'glass':'flat',finish:box.finish,...saved?.door};
 Object.assign(door,{id,startCm:0,widthCm:box.width,frontLeafParentId:undefined,frontLeafHandle:undefined,frontLeafHeightCm:box.height,frontLeafBottomCm:box.elevY,lowerDrawers:undefined,drawerBand:undefined,tallDoorSplit:false,frontLeafIds:undefined,frontLeafSettings:undefined});
 if(g.role==='drawer_front'){door.kind='drawer';door.drawerRatios=[];}
 const defaults:HandleItem={id:id+':handle',doorId:id,rowIndex:0,style:'simple',orient:g.role==='drawer_front'?'horizontal':'vertical',xRatio:g.role==='drawer_front'?.5:hinge==='left'?.86:.14,yRatio:g.role==='drawer_front'?.5:.18,lengthCm:16};
 box.handles=(saved?saved.handles:[defaults]).map((h,i)=>normalizeFrontHandle(box,door,{...h,id:id+':handle:'+i,doorId:id}));
 box.doors=[door];box.shelves=[];box.frames=[];
 return {box,door};
}
export function patchNativeFront(unit:UnitAssembly,id:string,index:number,patch:DoorSettingsPatch,all=false){
 const gs=frontGeometry(unit,id);
 const fronts=gs.map((g,i)=>{const {box,door}=nativeFront(unit,g,i);if(all||index===i)updateFrontSettings(box,door,door,patch);return {door,handles:box.handles};});
 return updatePiece(unit,id,{fronts});
}

export function splitNativeFront(unit:UnitAssembly,id:string,index:number,ratio:number){
 const gs=frontGeometry(unit,id);const g=gs[index];if(!g||g.role!=='door')return unit;
 let changed=false;
 const fronts=gs.map((geom,i)=>{const {box,door}=nativeFront(unit,geom,i);
 if(i===index){const wall=createWall('یونیت',0,0,box.width,0);wall.boxes=[box];
 const cut=findFrontCut(wall,box,'horizontal',box.width/2,box.elevY+box.height*ratio);
 if(cut){applyFrontCut(box,cut);changed=true;}}
 return {door:box.doors[0],handles:box.handles};});
 return changed?updatePiece(unit,id,{fronts}):unit;
}
