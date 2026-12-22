import test from 'node:test';
import assert from 'node:assert/strict';
import {createEmptyBox,createWall,computeDoorBrushPreview} from './doorRules';
import {initializeProjectUnits,synchronizeLiveUnitLayouts} from './liveUnitLayout';
import {buildUnitCarcasses} from './unitManufacturing';
import {collectCutMasterParts} from './cutMasterIds';
import {applySmartKitchenDesign} from './smartKitchenSolver';
import type {ProjectState} from './types';
const make=(width=250):ProjectState=>{
  const w=createWall('A',0,0,500,0,1);w.boxes=[createEmptyBox('base',0,width)];
  return {walls:[w],cornerOwners:{},activeWallId:w.id,activeBoxId:w.boxes[0].id,
    selectedDoorId:null,doorsLocked:false,designStyle:'modern',cabinetFinish:'warm-white',
    countertopFinish:'dark-quartz',backsplashFinish:'calacatta-marble'};
};
test('250cm: independent physical sides, floors, fibers, braces, and no base roof',()=>{
  const p=initializeProjectUnits(make());const w=p.walls[0],b=w.boxes[0];
  assert.deepEqual(b.units?.map(u=>u.widthCm),[100,50,100]);
  const parts=collectCutMasterParts(p);
  for(const [kind,n] of [['UNIT_SIDE',6],['UNIT_BOTTOM',3],['UNIT_BACK',3],['UNIT_BRACE',12],['UNIT_TOP',0]] as const)assert.equal(parts.filter(p=>p.category===kind).length,n);
  assert.equal(new Set(parts.map(p=>p.id)).size,parts.length);
  assert.ok(parts.every(p=>p.unitId));
});
test('central three-drawer unit exports all fifteen drawer body blanks and fronts',()=>{
  const p=initializeProjectUnits(make());
  const designed=applySmartKitchenDesign(p).next;
  const parts=collectCutMasterParts(designed);
  const drawers=parts.filter(p=>p.category==='DRAWER_BODY');
  assert.equal(drawers.length,15);
  assert.equal(drawers.filter(p=>p.thicknessMm===6).length,3);
  assert.equal(parts.filter(p=>p.category==='DRAWER_FRONT').length,3);
  assert.equal(new Set(drawers.map(p=>p.unitId)).size,1);
});
test('washer is a void from floor through carcass; both adjoining units have sides',()=>{
  const p=initializeProjectUnits(make());const prior=structuredClone(p),w=p.walls[0],b=w.boxes[0];
  w.appliances=[{id:'wash',kind:'washing',boxId:b.id,offsetX:100,width:60}];
  synchronizeLiveUnitLayouts(prior,p);
  assert.equal(b.units?.find(u=>u.kind==='machine')?.widthCm,60);
  const carcasses=buildUnitCarcasses(b,w);
  assert.ok(carcasses.every(c=>c.x1<=100.05||c.x0>=159.95));
  assert.ok(carcasses.some(c=>c.x1===100&&c.parts.some(p=>p.kind==='side-right')));
  assert.ok(carcasses.some(c=>c.x0===160&&c.parts.some(p=>p.kind==='side-left')));
  assert.equal(computeDoorBrushPreview(b,130,'vertical',1,0,0,[]).ok,false);
  const after=applySmartKitchenDesign(p).next;
  assert.ok(after.walls[0].boxes[0].doors.every(d=>d.startCm+d.widthCm<=100.05||d.startCm>=159.95));
  const cut=collectCutMasterParts(after);assert.ok(!cut.some(x=>x.unitId===b.units?.find(u=>u.kind==='machine')?.id));
});
test('wall sink unit owns bowl footprint only; no double rack on stepped upper',()=>{
  const p=make(300),w=p.walls[0],b=w.boxes[0];
  const lower=createEmptyBox('wall',0,300),upper=createEmptyBox('wall-deep',0,300);
  lower.elevY=145;upper.elevY=205;w.boxes.push(lower,upper);
  w.appliances=[{id:'sink',kind:'sink',offsetX:70,width:132,boxId:b.id,sinkModel:'steel-tray-right'}];
  initializeProjectUnits(p);
  assert.equal(lower.units?.filter(u=>u.kind==='dish-rack').length,1);
  assert.equal(upper.units?.filter(u=>u.kind==='dish-rack').length,0);
  const designed=applySmartKitchenDesign(p).next;
  for(const box of designed.walls[0].boxes)for(const d of box.doors)assert.ok(box.units?.some(u=>d.startCm>=u.startCm-.05&&d.startCm+d.widthCm<=u.endCm+.05));
});
test('hidden hood belongs to a single upper unit and has an opening for its bottom',()=>{
  const p=make(300),w=p.walls[0],b=w.boxes[0];
  const lower=createEmptyBox('wall',0,300),upper=createEmptyBox('wall-deep',0,300);
  lower.elevY=150;upper.elevY=220;w.boxes.push(lower,upper);
  w.appliances=[{id:'gas',kind:'gas',offsetX:100,width:90,boxId:b.id,hoodKind:'hidden'}];
  initializeProjectUnits(p);
  const hood=buildUnitCarcasses(lower,w).find(c=>c.unit.kind==='hood-hidden');
  assert.ok(hood);
  assert.ok(hood.parts.some(p=>p.kind==='side-left'));
  assert.ok(!hood.parts.some(p=>p.kind==='floor'));
  assert.ok(!upper.units?.some(u=>u.kind==='hood-hidden'));
});
