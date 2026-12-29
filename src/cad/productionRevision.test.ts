import { updateFrontSettings, hardwareAllowed, frontPanelHandles } from './frontLeafModel';
import { effectiveInteriorShelves } from './doorRules';
import test from 'node:test';
import {applyHorizontalPencil} from './frontCut';
import assert from 'node:assert/strict';
import {createWall,createEmptyBox,placeApplianceWithCabinetRules,getDoorFrontPanels} from './doorRules';
import {initializeProjectUnits,synchronizeLiveUnitLayouts} from './liveUnitLayout';
import {buildUnitCarcasses} from './unitManufacturing';
import {collectCutMasterParts} from './cutMasterIds';
import {builtinInstallation} from './builtinInstallation';
import {applyUnitDesign} from './wardrobeDesign';
import {detectCornerJunctions} from './cornerLogic';
import {rotateCutPiece} from './cutMaster';
import type {ProjectState} from './types';
function example(width=250){
 const w=createWall('A',0,0,500,0,1,320),b=createEmptyBox('base',0,width);w.boxes=[b];
 const p=initializeProjectUnits({walls:[w],cornerOwners:{},activeWallId:w.id,activeBoxId:b.id,selectedDoorId:null,doorsLocked:false} as ProjectState);
 return {p,w,b};
}
test('oven below 90cm cooktop is centered, uses a full 60cm opening and cut fascia',()=>{
 const {p,w,b}=example(300);
 const previous=structuredClone(p);
 w.appliances=[{id:'gas',kind:'gas',boxId:b.id,offsetX:100,width:90}];
 synchronizeLiveUnitLayouts(previous,p);
 const prior=structuredClone(p);
 const a=placeApplianceWithCabinetRules(w,p.walls,'builtin-oven',b,115,p.cornerOwners);
 assert(a.ok,a.message);assert.equal(a.appliance?.offsetX,115);
 synchronizeLiveUnitLayouts(prior,p);
 const oven=buildUnitCarcasses(b,w).find(c=>c.unit.kind==='oven')!;
 assert(oven);assert.equal(oven.unit.applianceIds.length,2);
 assert.equal(builtinInstallation(b,a.appliance!).height,60);
 assert(oven.parts.some(c=>c.id.endsWith('hob-fascia')));
 assert(oven.parts.some(c=>c.id.endsWith('left-jamb')));
 assert(!oven.parts.some(c=>c.kind==='fiber'||c.id==='top-front'));
 assert(!b.doors.some(d=>d.unitId===oven.unit.id&&d.kind==='drawer'));
 assert(collectCutMasterParts(p).some(c=>c.sourceItemId?.endsWith('hob-fascia')));
});
test('upper built-in microwave has a real aperture and no lower phantom door',()=>{
 const {p,w}=example();const b=createEmptyBox('wall',0,180);b.depth=46;w.boxes.push(b);
 initializeProjectUnits(p);const old=structuredClone(p);
 const a=placeApplianceWithCabinetRules(w,p.walls,'microwave',b,60,p.cornerOwners);assert(a.ok,a.message);
 synchronizeLiveUnitLayouts(old,p);
 const u=b.units?.find(u=>u.kind==='oven');assert(u);
 assert(b.doors.some(d=>d.unitId===u.id));
 const d=b.doors.find(d=>d.unitId===u.id)!;
 const panels=getDoorFrontPanels(b,d,w);assert(panels.every(v=>v.trimBottom>=38));
});
test('continuous toe kick spans multiple solid bays but not washer, and long parts are bounded',()=>{
 const {p,w,b}=example(450);let cuts=collectCutMasterParts(p).filter(c=>c.category==='PLINTH');
 assert(cuts.every(c=>c.widthMm<=3600));assert.equal(cuts.reduce((n,c)=>n+c.widthMm,0),4500);
 const prev=structuredClone(p);w.appliances=[{id:'w',kind:'washing',boxId:b.id,offsetX:200,width:60}];synchronizeLiveUnitLayouts(prev,p);
 cuts=collectCutMasterParts(p).filter(c=>c.category==='PLINTH');
 assert.deepEqual(cuts.map(c=>c.widthMm),[2000,1900]);
});
test('ordinary miter frames are exported and share the rendering stock generator',()=>{
 const {p,b}=example();b.frames=[{id:'f',side:'left',widthCm:5},{id:'t',side:'top',widthCm:5}];
 const cuts=collectCutMasterParts(p);
 assert.equal(cuts.filter(c=>c.sourceItemId?.startsWith('frame-f')&&c.miterAngle===45).length,2);
 assert(cuts.some(c=>c.sourceItemId==='frame-t-face-0-0'));
});
test('L and diagonal corners own one set of stock, with rotated contour coordinates',()=>{
 const a=createWall('A',0,0,500,0,1,320),b=createWall('B',500,0,500,500,1,320);
 const p={walls:[a,b],cornerOwners:{},activeWallId:a.id,activeBoxId:null,selectedDoorId:null,doorsLocked:false} as ProjectState;
 const j=detectCornerJunctions(p.walls,{})[0];assert(j);
 for(const shape of ['L','45'] as const){
   const res=applyUnitDesign(p,{kind:'corner-wardrobe',cornerKey:j.key,lengthA:100,lengthB:100,depthA:60,depthB:60,height:86,shelfCount:1,shape,tier:'base'});
   assert(res.ok,res.message);const cuts=collectCutMasterParts(res.next);
   assert.equal(cuts.filter(c=>c.sourceItemId==='corner-floor').length,1);
   assert.equal(cuts.filter(c=>c.category==='DOOR').length,shape==='L'?2:1);
   const floor=cuts.find(c=>c.sourceItemId==='corner-floor')!;
   assert.equal(floor.profileMm?.length,shape==='L'?6:5);
   const piece={id:1,x:0,y:0,w:floor.widthMm,h:floor.heightMm,profileMm:floor.profileMm};
   const rotated=rotateCutPiece(piece);assert.equal(rotated.profileMm?.length,floor.profileMm?.length);
   assert(rotated.profileMm!.every(([x,y])=>x>=0&&y>=0&&x<=rotated.w&&y<=rotated.h));
 }
});

test('horizontal pencil treats a pair of upper doors as one unit',()=>{
 const {p,w}=example();const b=createEmptyBox('wall',0,100);w.boxes.push(b);initializeProjectUnits(p);
 const old=structuredClone(p);const before=b.units!.length;
 assert.equal(applyHorizontalPencil(w,b,25,25,b.elevY+b.height/2,'free'),1);
 synchronizeLiveUnitLayouts(old,p);
 assert.equal(b.units!.length,before);assert.equal(b.doors.length,1);assert.equal(b.doors[0].kind,'lift');assert.equal(b.doors[0].drawerRatios.length,1);
});
test('drawer pencil range changes multiple columns and tall drawers stay below doors',()=>{
 const {p,w}=example();const b=createEmptyBox('tall',0,100);b.height=260;w.boxes.push(b);initializeProjectUnits(p);
 const old=structuredClone(p);
 assert(applyHorizontalPencil(w,b,10,90,40,'equal3')>0);
 synchronizeLiveUnitLayouts(old,p);
 assert(b.doors.every(d=>d.kind==='door'&&d.lowerDrawers?.heightCm===60&&d.lowerDrawers.count===3));
 const parts=collectCutMasterParts(p).filter(part=>part.boxId===b.id);
 for(const d of b.doors){
   const stack=getDoorFrontPanels(b,d,w).find(panel=>panel.compartmentKey==='wardrobe-bottom');
   assert(stack&&stack.trimBottom===0);
   assert.equal(parts.filter(part=>part.sourceItemId===d.id&&part.category==='DRAWER_FRONT').length,3);
   assert(parts.some(part=>part.sourceItemId===d.id&&part.category==='DOOR'));
 }
});

test('a point pencil applies a drawer pattern to one physical tall leaf',()=>{
 const {p,w}=example();const b=createEmptyBox('tall',0,100);b.height=220;w.boxes.push(b);initializeProjectUnits(p);
 b.doors=[{id:'front-left',startCm:0,widthCm:50,kind:'door',drawerRatios:[],hingeSide:'left'},
   {id:'front-right',startCm:50,widthCm:50,kind:'door',drawerRatios:[],hingeSide:'right'}];
 const [left,right]=b.doors, untouched=structuredClone(right);
 const original=getDoorFrontPanels(b,left,w);
 const lower=original[0], upper=original[1];
 assert(lower&&upper);
 assert.equal(applyHorizontalPencil(w,b,25,25,70,'equal3'),1);
 assert.deepEqual(b.doors[1],untouched);
 assert.equal(left.lowerDrawers,undefined);
 const after=getDoorFrontPanels(b,left,w);
 assert.equal(after[0].door.id,lower.door.id);
 assert.deepEqual(after[0].door.drawerRatios,[1/3,2/3]);
 assert.equal(after[0].trimTop,lower.trimTop);
 assert.deepEqual(after[1].door.id,upper.door.id);
 assert.equal(after[1].trimBottom,upper.trimBottom);
 const parts=collectCutMasterParts(p).filter(part=>part.boxId===b.id&&part.category==='DRAWER_FRONT');
 assert.equal(parts.length,3);
 assert(parts.every(part=>part.sourceItemId===left.id));
});

test('pencil leaves retain separate handles, finishes and physical cut parts',()=>{
 const {p,w}=example();const b=createEmptyBox('tall',0,100);b.height=260;w.boxes.push(b);initializeProjectUnits(p);
 const before=structuredClone(p);assert(applyHorizontalPencil(w,b,25,25,140,'free')>0);synchronizeLiveUnitLayouts(before,p);
 const parent=b.doors[0];const panels=getDoorFrontPanels(b,parent,w);assert.equal(panels.length,3,'automatic tall division plus manual cut must both remain');
 const [a,c]=panels.map(v=>v.door);assert.notEqual(a.id,c.id);
 const old=structuredClone(p);assert(updateFrontSettings(b,parent,a,{x:.15,y:.85,style:'knob',finish:'walnut'})===true);
 synchronizeLiveUnitLayouts(old,p);
 const after=getDoorFrontPanels(b,b.doors[0],w).map(v=>v.door);
 assert.equal(after[0].id,a.id);assert.equal(after[1].id,c.id);assert.equal(after[0].finish,'walnut');assert.notEqual(after[1].finish,'walnut');
 assert.equal(frontPanelHandles(b,after[0])[0].style,'knob');assert.notEqual(frontPanelHandles(b,after[1])[0].style,'knob');
 const cuts=collectCutMasterParts(p).filter(c=>c.boxId===b.id&&c.category==='DOOR');assert(cuts.length>=2);assert(cuts.some(c=>c.materialSig.includes('walnut')));
});
test('pantry override on divided tall leaf wins over lift, clears only its envelope',()=>{
 const {p,w}=example();const b=createEmptyBox('tall',0,100);b.height=260;w.boxes.push(b);initializeProjectUnits(p);
 assert(applyHorizontalPencil(w,b,25,25,140,'free')>0);
 const parent=b.doors[0],panels=getDoorFrontPanels(b,parent,w),a=panels[0].door;
 assert(hardwareAllowed(b,a,'pantry-pullout'));assert(!hardwareAllowed(b,a,'corner'));
 assert(updateFrontSettings(b,parent,a,{hardware:'pantry-pullout'}));
 const after=getDoorFrontPanels(b,parent,w);assert.equal(after[0].door.kind,'door');assert.equal(after[0].door.hardwareKind,'pantry-pullout');assert.notEqual(after[1].door.hardwareKind,'pantry-pullout');
 b.shelves.push({id:'probe',startCm:0,endCm:100,yRatio:.2});
 const shelves=effectiveInteriorShelves(b,w);assert(shelves.some(v=>v.startCm>=after[0].door.startCm+after[0].door.widthCm-.1));assert(!shelves.some(v=>v.startCm<after[0].door.startCm+after[0].door.widthCm-.1&&v.endCm>after[0].door.startCm+.1));
 assert(buildUnitCarcasses(b,w).some(v=>v.parts.some(part=>part.id.startsWith('pantry-side-'))));
 const base=createEmptyBox('base',0,60);assert(!hardwareAllowed(base,a,'lift-bifold'));
});
