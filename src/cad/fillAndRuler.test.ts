import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyBox, createWall, placeApplianceWithCabinetRules } from './doorRules';
import { fillCabinetGap } from './fillCabinetGap';
import { moveSmartWallNode } from './cornerLogic';
import { alignRulerPoint, applyRulerDistance, measureDistance, rulerPoint } from './ruler';
import type { ProjectState } from './types';
import { editTallRunSpan, moveBoxHierarchically } from './doorRules';
import { initializeProjectUnits, synchronizeLiveUnitLayouts } from './liveUnitLayout';
import { changeSelectedUnitDepth, pickUnitAt } from './unitDepth';

test('tall resize via ruler grows from 60 to 150, refits adjoining rows and recalculates units',()=>{
  const w=createWall('wall',0,0,420,0),tall=createEmptyBox('tall',0,60),base=createEmptyBox('base',60,360),upper=createEmptyBox('wall',60,360);
  w.boxes=[tall,base,upper];
  const p=initializeProjectUnits({walls:[w],cornerOwners:{}} as ProjectState);
  const a=rulerPoint(w,{x:0,y:60,z:0,boxId:tall.id},'horizontal'),b=rulerPoint(w,{x:60,y:60,z:0,boxId:tall.id},'horizontal');
  const next=applyRulerDistance(p,a,b,150);assert.ok(next);
  synchronizeLiveUnitLayouts(p,next);
  const [t,lower,top]=next.walls[0].boxes;
  assert.equal(t.height,220);assert.equal(t.width,150);assert.equal(lower.offsetX,150);assert.equal(lower.width,270);assert.equal(top.offsetX,150);
  assert.equal(t.units?.at(-1)?.endCm,150);assert.equal(lower.units?.at(-1)?.endCm,270);
  assert.equal(w.boxes[0].width,60);
});

test('moving a tall run refits both neighbors, retains oven, rejects collision with installed equipment',()=>{
  const w=createWall('wall',0,0,450,0),left=createEmptyBox('base',0,120),tall=createEmptyBox('tall',120,60),right=createEmptyBox('base',180,270);
  w.boxes=[left,tall,right];w.appliances=[{id:'oven',kind:'builtin-oven',boxId:tall.id,offsetX:120,width:60,elevY:82},{id:'washer',kind:'washing',boxId:right.id,offsetX:330,width:60}];
  assert.ok(moveBoxHierarchically(w,[w],tall.id,210,{}, {exact:true}));
  assert.equal(left.width,210);assert.equal(right.offsetX,270);assert.equal(right.width,180);assert.equal(w.appliances[0].offsetX,210);
  const snapshot=JSON.stringify(w);
  assert.equal(editTallRunSpan(w,[w],tall,210,160,{}),false);
  assert.equal(JSON.stringify(w),snapshot);
});

test('selected independent unit gets real depth without changing neighboring bodies',()=>{
  const w=createWall('wall',0,0,240,0),box=createEmptyBox('base',0,240);w.boxes=[box];
  const p=initializeProjectUnits({walls:[w],cornerOwners:{},activeWallId:w.id,activeBoxId:box.id} as ProjectState);
  const sel=pickUnitAt(box,w,120);assert.ok(sel);p.selectedUnit=sel;
  const before=structuredClone(p);assert.ok(changeSelectedUnitDepth(p,45));synchronizeLiveUnitLayouts(before,p);
  assert.equal(w.boxes.find(b=>b.id===p.activeBoxId)?.depth,45);
  assert.ok(w.boxes.filter(b=>b.id!==p.activeBoxId).every(b=>b.depth===60));
  assert.equal(w.boxes.reduce((sum,b)=>sum+b.width,0),240);
});

test('fill extends the existing unit up to a machine without changing the machine or adding a box',()=>{
  const wall=createWall('wall',0,0,200,0);
  const box=createEmptyBox('base',0,50);
  const machine=createEmptyBox('base',57,60);
  wall.boxes=[box,machine];
  wall.appliances=[{id:'washer',kind:'washing',offsetX:57,width:60,boxId:machine.id}];
  box.doors=[{id:'door',kind:'door',startCm:0,widthCm:50,drawerRatios:[]}];
  assert.equal(fillCabinetGap(wall,53,45,[])?.width,7);
  assert.equal(wall.boxes.length,2);
  assert.equal(box.width,57);
  assert.equal(box.doors[0].widthCm,57);
  assert.equal(wall.appliances[0].offsetX,57);
});

test('fill adds properly sized doors to a wide clear bay and stops at a divider',()=>{
  const wall=createWall('wall',0,0,210,0);
  const box=createEmptyBox('wall',0,150);
  wall.boxes=[box];
  box.unitDividers=[100];
  assert.equal(fillCabinetGap(wall,75,box.elevY+25,[])?.width,100);
  assert.deepEqual(box.doors.map(d=>[d.startCm,d.widthCm]),[[0,50],[50,50]]);
  assert.deepEqual(box.unitDividers,[100]);
});

test('ruler snaps to inner edges, aligns the line, and applies the measured vertical opening',()=>{
  const wall=createWall('wall',0,0,180,0);
  const box=createEmptyBox('base',0,60);
  wall.boxes=[box];
  const a=rulerPoint(wall,{x:10,y:17,z:0,boxId:box.id},'vertical');
  const b=rulerPoint(wall,{x:45,y:65,z:0,boxId:box.id},'vertical');
  const aligned=alignRulerPoint(wall,a,b,'vertical');
  assert.equal(a.edge,'bottom');
  assert.equal(b.edge,'top');
  assert.equal(aligned.x,a.x);
  const result=applyRulerDistance({walls:[wall],cornerOwners:{}} as ProjectState,a,aligned,40);
  assert.equal(result?.walls[0].boxes[0].height,40+box.plinth+box.countertopCm);
  assert.equal(measureDistance(a,{...aligned,y:a.y+40}),40);
});
test('short walls can be edited and failed sink swaps preserve the old sink',()=>{
  const short=createWall('wall',0,0,25,0);
  assert.ok(moveSmartWallNode([short],[{wallId:short.id,end:'end'}],30.25,0));
  assert.equal(short.length,30.25);
  const wall=createWall('wall',0,0,240,0);
  const box=createEmptyBox('base',0,60);
  wall.boxes=[box];
  assert.ok(placeApplianceWithCabinetRules(wall,[wall],'sink',box,0,{},'hidden',{sinkModel:'steel-1',customWidth:50}).ok);
  const existing=wall.appliances[0];
  assert.equal(placeApplianceWithCabinetRules(wall,[wall],'sink',box,0,{},'hidden',{sinkModel:'steel-tray-right',customWidth:100}).ok,false);
  assert.equal(wall.appliances[0],existing);
});
