import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyBox, createWall, placeApplianceWithCabinetRules, placeFridgeOnWall } from './doorRules';
import { planLiveUnitBays, synchronizeLiveUnitLayouts } from './liveUnitLayout';
import { applySmartKitchenDesign } from './smartKitchenSolver';
import type { ProjectState } from './types';

const make = (width=250):ProjectState => {
  const wall=createWall('wall',0,0,500,0,1);
  wall.boxes.push(createEmptyBox('base',0,width));
  return {walls:[wall],cornerOwners:{},activeWallId:wall.id,activeBoxId:wall.boxes[0].id,
    selectedDoorId:null,doorsLocked:false,designStyle:'modern',cabinetFinish:'warm-white',
    countertopFinish:'dark-quartz',backsplashFinish:'calacatta-marble'};
};
const clone=(p:ProjectState):ProjectState=>JSON.parse(JSON.stringify(p));
const activate=(p:ProjectState)=>{
  const before=clone(p);before.walls[0].boxes=[];
  synchronizeLiveUnitLayouts(before,p);
};
test('run grows and recalculates real bare carcasses, not extra boxes',()=>{
  const p=make(50);activate(p);
  const next=clone(p),b=next.walls[0].boxes[0];
  b.width=250;synchronizeLiveUnitLayouts(p,next);
  assert.equal(next.walls[0].boxes.length,1);
  assert.equal(b.id,p.walls[0].boxes[0].id);
  assert.deepEqual(b.unitDividers,[100,150]);
  assert.equal(b.doors.length,0);
  const designed=applySmartKitchenDesign(next).next.walls[0].boxes[0];
  assert.equal(designed.doors.filter(d=>d.kind==='drawer').length,1);
  assert.equal(designed.doors.find(d=>d.kind==='drawer')?.widthCm,50);
});
test('sink bay grows to absorb narrow space adjacent to washing machine',()=>{
  const p=make(155);activate(p);const w=p.walls[0],b=w.boxes[0];
  w.appliances.push({id:'sink',kind:'sink',boxId:b.id,offsetX:0,width:90,sinkModel:'steel-2'},
    {id:'washer',kind:'washing',boxId:b.id,offsetX:95,width:60});
  const bays=planLiveUnitBays(b,w);
  assert.deepEqual(bays.map(x=>[x.start,x.end,x.kind]),[[0,95,'sink'],[95,155,'machine']]);
});
test('meaningful narrow space becomes a pull-out, not a dead gap',()=>{
  const p=make(170);activate(p);const w=p.walls[0],b=w.boxes[0];
  w.appliances.push({id:'sink',kind:'sink',boxId:b.id,offsetX:0,width:90,sinkModel:'steel-2'},
    {id:'washer',kind:'washing',boxId:b.id,offsetX:110,width:60});
  assert.deepEqual(planLiveUnitBays(b,w).map(x=>x.kind),['sink','pantry','machine']);
});
test('machine can use physical bowl clearance rather than obsolete oversized sink unit',()=>{
  const p=make(160);activate(p);const w=p.walls[0],b=w.boxes[0];
  w.appliances.push({id:'sink',kind:'sink',boxId:b.id,offsetX:0,width:90,sinkModel:'steel-2'});
  b.unitDividers=[120];
  const old=clone(p);
  const placed=placeApplianceWithCabinetRules(w,p.walls,'washing',b,100,p.cornerOwners);
  assert.ok(placed.ok,placed.message);
  synchronizeLiveUnitLayouts(old,p);
  assert.ok(b.unitDividers.every((v,i,a)=>i===0||v-a[i-1]>=15));
  assert.equal(w.appliances.length,2);
  assert.equal(planLiveUnitBays(b,w).at(-1)?.end,160);
});
test('fridge cut reflows both surviving live runs without losing equipment elsewhere',()=>{
  const p=make(400);activate(p);const w=p.walls[0],b=w.boxes[0];
  w.appliances.push({id:'sink',kind:'sink',boxId:b.id,offsetX:300,width:90,sinkModel:'steel-2'});
  const old=clone(p);
  const res=placeFridgeOnWall(w,p.walls,'fridge-sbs-homebar',100,p.cornerOwners);
  assert.ok(res.ok,res.message);
  synchronizeLiveUnitLayouts(old,p);
  const runs=w.boxes.filter(b=>b.type==='base');
  assert.equal(runs.length,2);
  assert.equal(w.appliances.length,1);
  const sinkOwner=runs.find(b=>b.id===w.appliances[0].boxId);
  assert.ok(sinkOwner && sinkOwner.offsetX>100);
});

test('moving a washer creates a finished pantry and preserves the neighbouring unit and shelf; expansion absorbs pantry',async()=>{
  const {moveApplianceHierarchically,resizeUnitDividerWithDoorsSync}=await import('./doorRules');
  const p=make(260);activate(p);const w=p.walls[0],b=w.boxes[0];
  let before=clone(p);
  w.appliances=[{id:'sink',kind:'sink',boxId:b.id,offsetX:0,width:90,sinkModel:'steel-2'},{id:'washer',kind:'washing',boxId:b.id,offsetX:95,width:60}];
  synchronizeLiveUnitLayouts(before,p);
  const designed=applySmartKitchenDesign(p).next;
  const wall=designed.walls[0],box=wall.boxes[0];
  const right=box.units!.find(u=>u.startCm===155)!;
  assert.ok(right);const shelf=box.shelves.find(s=>s.unitId===right.id);assert.ok(shelf);
  before=clone(designed);
  wall.appliances.find(a=>a.id==='washer')!.offsetX=110;
  synchronizeLiveUnitLayouts(before,designed);
  const pantry=box.units!.find(u=>u.kind==='pantry')!;
  assert.ok(pantry);assert.ok(box.doors.some(d=>d.unitId===pantry.id));
  assert.ok(box.units?.some(u=>u.id===right.id&&u.startCm===170));
  assert.ok(box.shelves.some(s=>s.unitId===right.id));
  before=clone(designed);
  assert.ok(resizeUnitDividerWithDoorsSync(box,90,110)?.ok);
  synchronizeLiveUnitLayouts(before,designed);
  assert.ok(!box.units!.some(u=>u.kind==='pantry'));
  assert.ok(!box.doors.some(d=>d.unitId===pantry.id));
  assert.equal(box.units!.find(u=>u.kind==='sink')?.endCm,110);
  assert.equal(box.units!.find(u=>u.kind==='machine')?.widthCm,60);
});

test('explicit corner and freestanding units produce actual independent carcasses',async()=>{
  const {createFreestandingRun}=await import('./cabinetPlacement');
  const {initializeProjectUnits}=await import('./liveUnitLayout');
  const {buildUnitCarcasses}=await import('./unitManufacturing');
  const {deriveFloorPolygon}=await import('./floorPolygon');
  const p=make(200),floor=deriveFloorPolygon(p.walls);
  const axis=createFreestandingRun(p,'base',{x:100,y:100},{x:240,y:100},'left')!;
  assert.ok(axis.cabinetAxis);p.walls.push(axis);
  initializeProjectUnits(p);
  assert.deepEqual(deriveFloorPolygon(p.walls),floor);
  const c=axis.boxes[0].units!.find(u=>u.kind==='corner');
  assert.ok(c?.corner);assert.ok(buildUnitCarcasses(axis.boxes[0],axis).some(c=>c.parts.some(p=>p.id==='corner-blind-front')));
  const designed=applySmartKitchenDesign(p).next;
  assert.ok(designed.walls[1].boxes[0].doors.some(d=>d.unitId===c!.id));
  assert.ok(createFreestandingRun(p,'tall',{x:200,y:200},{x:200,y:300})?.cabinetAxis);
  assert.equal(createFreestandingRun(p,'wall',{x:200,y:200},{x:200,y:300}),null);
});
