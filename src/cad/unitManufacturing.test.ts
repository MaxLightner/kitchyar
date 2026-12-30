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
test('wall sink rack is 80cm where possible; no double rack on stepped upper',()=>{
  const p=make(300),w=p.walls[0],b=w.boxes[0];
  const lower=createEmptyBox('wall',0,300),upper=createEmptyBox('wall-deep',0,300);
  lower.elevY=145;upper.elevY=205;w.boxes.push(lower,upper);
  w.appliances=[{id:'sink',kind:'sink',offsetX:70,width:132,boxId:b.id,sinkModel:'steel-tray-right'}];
  initializeProjectUnits(p);
  assert.equal(lower.units?.filter(u=>u.kind==='dish-rack').length,1);
  assert.equal(lower.units?.find(u=>u.kind==='dish-rack')?.widthCm,80);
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

test('fridge surround has full-height sides, 5cm miter strips and only two upper boards',()=>{
  const p=make(),wall=p.walls[0];
  const fridge=createEmptyBox('fridge',250,100),upper=createEmptyBox('wall-deep',250,100);
  fridge.hasFridgeFrame=true;fridge.fridgeModel='side-by-side';upper.linkedToBoxId=fridge.id;upper.elevY=195;upper.height=45;
  wall.boxes.push(fridge,upper);initializeProjectUnits(p);
  const surround=buildUnitCarcasses(fridge,wall)[0],cap=buildUnitCarcasses(upper,wall)[0];
  assert.equal(surround.parts.length,7);
  assert.equal(surround.parts.find(p=>p.id==='vent-fascia')?.stock[4]! - surround.parts.find(p=>p.id==='vent-fascia')?.stock[1]!,10);
  assert.equal(surround.parts.filter(p=>p.miterPolygonXZ).length,4);
  assert.equal(surround.unit.heightCm,upper.elevY+upper.height-fridge.elevY);
  assert.equal(cap.x0,5);assert.equal(cap.x1,95);
  assert.deepEqual(cap.parts.map(p=>p.kind),['floor','roof']);
  const cuts=collectCutMasterParts(p).filter(c=>c.boxId===fridge.id);
  assert.equal(cuts.filter(c=>c.miterAngle===45).length,4);
  assert.equal(cuts.filter(c=>c.miterAngle===45&&c.widthMm===50).length,4);
});
test('solid finish uses no grain; patterned faces and drawer grooves retain data',()=>{
  const p=initializeProjectUnits(make());
  const designed=applySmartKitchenDesign(p).next;
  const plain=collectCutMasterParts(designed);
  assert.ok(plain.every(c=>c.grain==='none'));
  assert.ok(plain.some(c=>c.grooves?.some(g=>g.widthMm===3&&g.depthMm===3)));
  assert.ok(plain.some(c=>c.grooves?.some(g=>g.widthMm===6&&g.depthMm===4)));
  designed.walls[0].boxes[0].texture='oak';
  const textured=collectCutMasterParts(designed);
  assert.ok(textured.some(c=>c.category==='DOOR'&&c.grain==='vertical'));
  assert.ok(textured.some(c=>c.category==='DRAWER_FRONT'&&c.grain==='horizontal'));
  assert.ok(textured.filter(c=>c.category==='UNIT_BACK').every(c=>c.grain==='none'));
});
test('mixed-depth upper right corner has one physical owner and no second body',()=>{
  const p=make(),a=p.walls[0],b=createWall('B',500,0,500,300,1);
  a.boxes=[createEmptyBox('wall',300,200)];b.boxes=[createEmptyBox('wall-deep',0,200)];
  a.boxes[0].elevY=160;b.boxes[0].elevY=180;
  a.boxes[0].height=80;b.boxes[0].height=60;
  p.walls.push(b);initializeProjectUnits(p);
  const units=p.walls.flatMap(w=>w.boxes.flatMap(b=>b.units??[]));
  assert.equal(units.filter(u=>u.kind==='corner').length,1);
  assert.equal(units.filter(u=>u.kind==='corner-void').length,1);
  assert.ok(p.walls.every(w=>w.boxes.every(b=>buildUnitCarcasses(b,w).every(c=>c.unit.kind!=='corner-void'))));
});

test('generated grain follows stock and rotates machining coordinates with the blank',async()=>{
  const {alignGrain,stockGrain,rotateCutPiece,canonicalCutPiece}=await import('./cutMaster');
  const p={id:1,sourcePartId:'panel',x:0,y:0,w:500,h:800,grain:'vertical' as const,operations:{groove:{left:true}},grooves:[{edge:'left' as const,offsetMm:16,widthMm:3,depthMm:3,lengthMm:800}]};
  const l={width:2800,height:2070,kerf:3,pieces:[p],hasGrain:false};
  assert.equal(stockGrain(l),'horizontal');
  const oriented=alignGrain(p,stockGrain(l));
  assert.equal(oriented.grain,'horizontal');
  assert.equal(oriented.grooves?.[0].edge,'top');
  assert.equal(canonicalCutPiece(oriented).grooves?.[0].edge,'left');
});
test('only a free adjacent seam can be dragged; machine boundaries cannot move',async()=>{
  const {canResizeLiveUnitSeam,resizeUnitDividerWithDoorsSync}=await import('./doorRules');
  const p=initializeProjectUnits(make()),w=p.walls[0],b=w.boxes[0];
  assert.ok(canResizeLiveUnitSeam(b,100));
  assert.ok(resizeUnitDividerWithDoorsSync(b,100,95)?.ok);
  assert.equal(b.width,250);assert.equal(b.offsetX,0);
  const prior=structuredClone(p);
  w.appliances=[{id:'wash',kind:'washing',boxId:b.id,offsetX:100,width:60}];
  synchronizeLiveUnitLayouts(prior,p);
  assert.equal(canResizeLiveUnitSeam(b,100),false);
  assert.equal(canResizeLiveUnitSeam(b,160),false);
});

test('exposed tall outer carcass ends extend to floor; interior unit sides do not',()=>{
 const p=make(140),w=p.walls[0];const b=createEmptyBox('tall',0,140);w.boxes=[b];const cs=buildUnitCarcasses(b,w);
 assert.ok(cs[0].parts.find(p=>p.kind==='side-left')!.stock[1]===-b.plinth);assert.ok(cs.at(-1)!.parts.find(p=>p.kind==='side-right')!.stock[1]===-b.plinth);
});
test('chimney hood unit retains an upper closing roof',()=>{
 const p=make(250),w=p.walls[0],base=w.boxes[0],upper=createEmptyBox('wall',0,250);w.boxes.push(upper);w.appliances.push({id:'gas',kind:'gas',boxId:base.id,offsetX:80,width:90,hoodKind:'chimney'});
 const hood=buildUnitCarcasses(upper,w).find(c=>c.unit.kind==='hood');assert.ok(hood?.parts.some(p=>p.kind==='roof'));
});
