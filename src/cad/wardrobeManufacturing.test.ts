import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyBox, createWall, resizeUnitDividerWithDoorsSync } from './doorRules';
import { applyUnitDesign } from './wardrobeDesign';
import { initializeProjectUnits, synchronizeLiveUnitLayouts } from './liveUnitLayout';
import { collectCutMasterParts } from './cutMasterIds';
import { buildUnitCarcasses } from './unitManufacturing';
import { detectCornerJunctions } from './cornerLogic';
import type { ProjectState } from './types';

function sample(width=250,type:'closet'|'tall'='closet'){
 const w=createWall('A',0,0,500,0,1,320),b=createEmptyBox(type,0,width); b.height=260;w.boxes=[b];
 let p=initializeProjectUnits({walls:[w],cornerOwners:{},activeWallId:w.id,activeBoxId:b.id,selectedDoorId:null,doorsLocked:false} as ProjectState);
 const edit=(action:any)=>{const r=applyUnitDesign(p,{...action,wallId:w.id,boxId:b.id,startCm:0,endCm:width});assert(r.ok,r.message);synchronizeLiveUnitLayouts(p,r.next);p=r.next;return p.walls[0].boxes[0];};
 return {edit,get:()=>p};
}
test('wardrobe design remains canonical; shared partitions are cut once with both groove faces',()=>{
 const s=sample(),b=s.edit({kind:'layout',settings:{modes:['shelves'],drawerCount:0,split:'single'}});
 const cuts=collectCutMasterParts(s.get());
 assert.equal(b.units?.length,5);assert.equal(b.shelves.length,25);
 assert.equal(cuts.filter(c=>c.category==='UNIT_SIDE').length,6);
 assert.equal(cuts.filter(c=>c.category==='UNIT_SIDE'&&c.grooves?.length===2).length,4);
 assert(cuts.filter(c=>c.category==='UNIT_SIDE'&&c.grooves?.length===2).every(c=>new Set(c.grooves?.map(g=>g.face)).size===2));
 assert.equal(cuts.filter(c=>c.category==='DOOR').length,10);
 assert(cuts.filter(c=>c.category==='DOOR').every(c=>c.heightMm<=2100));
 assert.equal(cuts.filter(c=>c.category==='SHELF'&&c.sourceItemId?.startsWith('wardrobe-upper-divider')).length,5);
 s.edit({kind:'construction',mode:'independent'});
 assert.equal(collectCutMasterParts(s.get()).filter(c=>c.category==='UNIT_SIDE').length,10);
});
test('tall equipment column retains its front and support shelf inside mounting faces',()=>{
 const s=sample(250,'tall');
 s.edit({kind:'layout',settings:{modes:['shelves'],drawerCount:0,split:'single'}});
 const b=s.edit({kind:'appliance',appliance:'builtin-oven'});
 assert.equal(b.units?.length,5);assert.equal(b.shelves.length,20);
 assert.equal(b.units?.find(u=>u.kind==='oven')?.frontIds.length,1);
 const cuts=collectCutMasterParts(s.get());
 assert.deepEqual(cuts.filter(c=>c.category==='OVEN_SHELF').map(c=>c.widthMm),[568,568]);
});
test('nonstandard width uses actual pullout rather than undersized hinged leaves',()=>{
 for(const width of [65]){
 const s=sample(width),b=s.edit({kind:'layout',settings:{modes:['shelves'],drawerCount:0}});
 assert(b.doors.some(d=>d.hardwareKind==='pantry-pullout'));
 assert(b.doors.every(d=>d.hardwareKind==='pantry-pullout'||d.widthCm>=35&&d.widthCm<=60));
 assert(collectCutMasterParts(s.get()).filter(p=>p.category==='DOOR').every(p=>p.heightMm<=2100));
 assert.equal(b.units?.at(-1)?.endCm,width);
 }
});
test('width and height edits retain the authored bay model and manual seam moves resize shelves and rods',()=>{
 const s=sample();
 let b=s.edit({kind:'layout',settings:{modes:['long','shelves'],drawerCount:0,split:'single'}});
 const old=s.get(),next=structuredClone(old);b=next.walls[0].boxes[0];
 assert(resizeUnitDividerWithDoorsSync(b,50,55)?.ok);
 synchronizeLiveUnitLayouts(old,next);
 assert.equal(b.wardrobePlan?.bays[0].end,55);
 assert(b.wardrobeRods?.every(r=>b.units?.some(u=>r.startCm>=u.startCm-.05&&r.endCm<=u.endCm+.05)));
 const resized=s.edit({kind:'size',field:'width',value:280});
 assert.equal(resized.wardrobePlan?.bays.at(-1)?.end,280);
 assert.equal(resized.units?.at(-1)?.endCm,280);
});
test('blind corner has a separate unit, real front and four owned shelves',()=>{
 const a=createWall('A',0,0,300,0,1,320),b=createWall('B',300,0,300,300,1,320);
 const p={walls:[a,b],cornerOwners:{},activeWallId:a.id,selectedDoorId:null,doorsLocked:false} as ProjectState;
 const j=detectCornerJunctions(p.walls,p.cornerOwners)[0];
 const r=applyUnitDesign(p,{kind:'corner-wardrobe',cornerKey:j.key,lengthA:250,lengthB:250,depthA:60,depthB:45,height:260,shelfCount:4});
 assert(r.ok,r.message);synchronizeLiveUnitLayouts(p,r.next);
 const w=r.next.walls[0],box=w.boxes[0],u=box.units?.find(u=>u.kind==='corner');
 assert(u?.corner);assert.equal(u.shelfIds.length,4);assert.equal(u.frontIds.length,1);
 assert(buildUnitCarcasses(box,w).some(c=>c.unit.id===u.id&&c.parts.some(p=>p.id==='corner-blind-front')));
});


test('a custom 300cm tall kitchen body never manufactures a door above 210cm',()=>{
 const w=createWall('A',0,0,450,0,1,340),b=createEmptyBox('tall',0,100),base=createEmptyBox('base',100,200);
 b.height=300;b.maxHingedDoorCm=220;b.doors=[{id:'d1',kind:'door',startCm:0,widthCm:50,drawerRatios:[]},{id:'d2',kind:'door',startCm:50,widthCm:50,drawerRatios:[]}];w.boxes=[b,base];
 const p=initializeProjectUnits({walls:[w],cornerOwners:{}} as ProjectState);
 const doors=collectCutMasterParts(p).filter(c=>c.category==='DOOR'&&c.boxId===b.id);
 assert(doors.length>=4);assert(doors.every(c=>c.heightMm<=2100));
});
