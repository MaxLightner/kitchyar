import assert from 'node:assert/strict';
import test from 'node:test';
import { applyHandlesToBoxDoors, canDoorOpenIn3D, createEmptyBox, createWall } from './doorRules';
import { applyFrontCut, findFrontCut, applyHorizontalPencil, applyVerticalPencil, removeVerticalFrontSeam, removeHorizontalFrontSeam, horizontalFrontSeams, resizeHorizontalFrontSeam } from './frontCut';
import { fitHandleLengthCm } from './handleGeometry';
import { applyKitchenStylePreset } from './stylePresets';
import type { ProjectState } from './types';

function cabinet() {
  const wall = createWall('wall', 0, 0, 400, 0, 1);
  const box = createEmptyBox('tall', 20, 90);
  box.width = 90;
  box.height = 220;
  box.plinth = 0;
  box.countertopCm = 0;
  box.doors = [{ id: 'initial', kind: 'door', startCm: 0, widthCm: 90, drawerRatios: [] }];
  wall.boxes.push(box);
  return { wall, box };
}

test('the division pencil snaps to thirds and installs a full-height vertical seam', () => {
  const { wall, box } = cabinet();
  const cut = findFrontCut(wall, box, 'vertical', 52, 106);
  assert.ok(cut && cut.snapped);
  assert.equal(cut.at, 50);
  assert.deepEqual([cut.y1, cut.y2], [0, 220]);
  applyFrontCut(box, cut);
  assert.deepEqual(box.doors.map(door => [door.startCm, door.widthCm]), [[0, 30], [30, 60]]);
  assert.deepEqual(box.unitDividers, [30]);
});

test('horizontal cuts align to base height and the bottom of upper cabinets', () => {
  const { wall, box } = cabinet();
  const base = createEmptyBox('base', 110, 60);
  base.height = 90;
  const upper = createEmptyBox('wall', 110, 60);
  upper.elevY = 145;
  wall.boxes.push(base, upper);
  applyHandlesToBoxDoors(box, null, 'long-bar', 'vertical');
  const cut = findFrontCut(wall, box, 'horizontal', 70, 92);
  assert.ok(cut && cut.snapped);
  assert.deepEqual([cut.x1, cut.x2, cut.at], [20, 110, 90]);
  applyFrontCut(box, cut);
  const topCut = findFrontCut(wall, box, 'horizontal', 70, 143);
  assert.ok(topCut && topCut.snapped);
  assert.equal(topCut.at, 145);
  applyFrontCut(box, topCut);
  assert.equal(box.doors[0].drawerRatios.length, 2);
  assert.ok(box.doors[0].frontCutHinges);
  assert.equal(box.handles.length, 3);
});

test('the 40 cm option fits a tall pantry and the handleless finish still opens', () => {
  const { box } = cabinet();
  const door = box.doors[0];
  door.hardwareKind = 'pantry-pullout';
  applyHandlesToBoxDoors(box, null, 'long-bar', 'vertical');
  const handle = box.handles[0];
  assert.equal(handle.lengthCm, 40);
  assert.equal(fitHandleLengthCm(handle.style, handle.orient, handle.lengthCm, 24, 210, handle.xRatio, handle.yRatio), 40);
  applyHandlesToBoxDoors(box, null, 'handleless', 'vertical');
  assert.equal(door.hardwareKind, 'pantry-pullout');
  assert.equal(box.handles[0].lengthCm, 0);
  assert.equal(canDoorOpenIn3D(box, door), true);
});

test('the style gallery applies sheen and handles with cabinet model transfer off', () => {
  const { wall, box } = cabinet();
  box.doors[0].doorStyle = 'cnc';
  const project: ProjectState = { walls: [wall], cornerOwners: {}, activeWallId: wall.id,
    activeBoxId: box.id, selectedDoorId: null, doorsLocked: false };
  const result = applyKitchenStylePreset(project, 'modern-oak', false);
  assert.ok(result);
  assert.equal(result.next.walls[0].boxes[0].doors[0].doorStyle, 'cnc');
  assert.equal(result.next.walls[0].boxes[0].handles[0].style, 'f-profile');
  assert.equal(result.next.settings?.cabinetRoughness, 0.56);
  assert.equal(result.next.settings?.countertopRoughness, 0.26);
  assert.equal(result.next.settings?.backsplashRoughness, 0.53);
});

test('manual tall divisions retain automatic seams and can be resized without changing carcass height',()=>{
  const {wall,box}=cabinet();box.height=260;box.doors[0].widthCm=50;
  const base=createEmptyBox('base',110,60);base.height=90;
  const upper=createEmptyBox('wall',110,60);upper.elevY=145;upper.height=75;
  wall.boxes.push(base,upper);
  const existing=horizontalFrontSeams(wall,box).map(s=>s.y);
  assert.ok(existing.length>0);
  assert.ok(applyHorizontalPencil(wall,box,42,42,145,'free')>0);
  const seams=horizontalFrontSeams(wall,box);
  const manual=seams.find(s=>Math.abs(s.y-145)<.1);assert.ok(manual);
  for(const y of existing)assert.ok(seams.some(s=>Math.abs(s.y-y)<.1));
  assert.ok(resizeHorizontalFrontSeam(wall,box,manual.doorId,manual.y,150));
  assert.ok(horizontalFrontSeams(wall,box).some(s=>Math.abs(s.y-150)<.1));
  assert.equal(box.height,260);
});

test('bifold joins the two existing horizontal fronts, without splitting a leaf again',async()=>{
 const { updateFrontSettings }=await import('./frontLeafModel');
 const { getDoorFrontPanels }=await import('./doorRules');
 const wall=createWall('wall',0,0,300,0,1),box=createEmptyBox('wall',0,80);
 wall.boxes.push(box);box.doors=[{id:'rack',kind:'lift',startCm:0,widthCm:80,drawerRatios:[.45]}];
 const parent=box.doors[0],leaf=getDoorFrontPanels(box,parent,wall)[0].door;
 assert.ok(updateFrontSettings(box,parent,leaf,{hardware:'lift-bifold'}));
 assert.equal(parent.hardwareKind,'lift-bifold');assert.deepEqual(parent.drawerRatios,[.45]);
 assert.equal(getDoorFrontPanels(box,parent,wall).length,1);
});
test('ruler measures a physical pencil seam and changes it rather than the cabinet height',async()=>{
 const {rulerPoint,rulerEditable,applyRulerDistance}=await import('./ruler');
 const {wall,box}=cabinet();box.height=200;box.doors[0].widthCm=50;
 assert.ok(applyHorizontalPencil(wall,box,40,40,100,'free'));
 const {getDoorFrontPanels}=await import('./doorRules');const physical=getDoorFrontPanels(box,box.doors[0],wall)[0].door;
 const a=rulerPoint(wall,{x:40,y:box.elevY+box.height,z:0,wallId:wall.id,boxId:box.id,doorId:physical.id},'vertical');
 const b=rulerPoint(wall,{x:40,y:100,z:0,wallId:wall.id,boxId:box.id,doorId:physical.id},'vertical');
 assert.ok(b.heightSeam);assert.ok(rulerEditable(a,b));
 const project={walls:[wall],cornerOwners:{},activeWallId:wall.id,activeBoxId:box.id,selectedDoorId:null,doorsLocked:false};
 const next=applyRulerDistance(project,a,b,90);
 assert.ok(next);assert.equal(next.walls[0].boxes[0].height,200);
 assert.ok(horizontalFrontSeams(next.walls[0],next.walls[0].boxes[0]).some(s=>Math.abs(s.y-(a.y-90))<.1));
});

test('style applies across walls even when a legacy caller passes the selected box',()=>{
  const {wall,box}=cabinet();
  const otherWall=createWall('B',0,300,250,300),upper=createEmptyBox('wall',0,100);
  upper.doors=[{id:'left',kind:'door',startCm:0,widthCm:50,hingeSide:'left',drawerRatios:[]},{id:'right',kind:'door',startCm:50,widthCm:50,hingeSide:'right',drawerRatios:[]}];
  upper.finish='charcoal';otherWall.boxes=[upper];
  const p={walls:[wall,otherWall],cornerOwners:{},activeBoxId:box.id,activeWallId:wall.id,selectedDoorId:null,doorsLocked:false} as ProjectState;
  const r=applyKitchenStylePreset(p,'reference-classic',true,box.id)!;
  assert.equal(r.next.cabinetFinish,'greige');
  const b=r.next.walls[1].boxes[0];
  assert.equal(b.finish,undefined);
  assert.equal(b.handles.length,2);
  assert.ok(b.handles.find(h=>h.doorId==='left')!.xRatio>.5);
  assert.ok(b.handles.find(h=>h.doorId==='right')!.xRatio<.5);
  assert.ok(b.handles.every(h=>h.yRatio>.65));
});
test('tall cabinet physical doors respect 190 cm and short upper door opens upward',async()=>{
  const {getDoorFrontPanels}=await import('./doorRules');
  const {frontPanelHandles}=await import('./frontLeafModel');
  const {wall,box}=cabinet();box.height=210;box.doors[0].widthCm=50;
  box.doors[0].hingeSide='right';
  applyHandlesToBoxDoors(box,null,'simple','vertical');
  const fronts=getDoorFrontPanels(box,box.doors[0],wall);
  assert.equal(fronts.length,2);
  assert.ok(fronts.every(p=>p.door.frontLeafHeightCm!<=190));
  const top=fronts.find(p=>p.trimTop===0)!;
  const main=fronts.find(p=>p.trimBottom===0)!;
  assert.equal(top.door.kind,'lift');
  assert.equal(frontPanelHandles(box,top.door)[0].orient,'horizontal');
  const h=frontPanelHandles(box,main.door)[0];
  assert.equal(h.lengthCm,40);assert.ok(h.xRatio<.5);
});
test('both hinges, upper lift and stale handles normalize to physical opening edges',async()=>{
  const {normalizeKitchenHandles}=await import('./frontLeafModel');
  const box=createEmptyBox('wall',0,90);
  box.doors=[{id:'a',kind:'door',startCm:0,widthCm:45,hingeSide:'left',drawerRatios:[]},{id:'b',kind:'door',startCm:45,widthCm:45,hingeSide:'right',drawerRatios:[]}];
  applyHandlesToBoxDoors(box,null,'simple','vertical');
  box.handles[0].xRatio=.1;box.handles[1].xRatio=.9;box.handles.forEach(h=>h.yRatio=.5);
  normalizeKitchenHandles(box);
  assert.ok(box.handles[0].xRatio>.5&&box.handles[1].xRatio<.5);
  assert.ok(box.handles.every(h=>h.yRatio>.65));
});

test('a tall cabinet can use a bottom drawer and a single upper door under 190cm',async()=>{
 const {getDoorFrontPanels}=await import('./doorRules');
 const {wall,box}=cabinet();box.height=210;box.doors[0].widthCm=50;
 box.doors[0].lowerDrawers={count:1,heightCm:25,layout:'equal'};
 const fronts=getDoorFrontPanels(box,box.doors[0],wall);
 assert.equal(fronts.length,2);
 assert.equal(fronts[0].door.kind,'drawer');assert.equal(fronts[1].door.kind,'door');
 assert.ok(fronts[1].door.frontLeafHeightCm!<=190);
});

test('style reflow preserves one chosen handle per physical front row',async()=>{
 const {initializeProjectUnits,synchronizeLiveUnitLayouts}=await import('./liveUnitLayout');
 const {wall,box}=cabinet();box.type='wall';box.height=70;box.liveUnitLayout=true;
 box.doors=[{id:'lift',kind:'lift',startCm:0,widthCm:90,drawerRatios:[.5]}];
 const source=initializeProjectUnits({walls:[wall],cornerOwners:{}} as ProjectState);
 applyHandlesToBoxDoors(box,null,'simple','horizontal');
 const styled=applyKitchenStylePreset(source,'graphite',true)!;
 synchronizeLiveUnitLayouts(source,styled.next);
 const b=styled.next.walls[0].boxes.find(b=>b.id===box.id)!;
 assert.ok(b.handles.length>0);assert.ok(b.handles.every(h=>h.style==='handleless'));
 assert.equal(new Set(b.handles.map(h=>h.doorId+':'+h.rowIndex)).size,b.handles.length);
});

test('pencil aligns adjacent tall columns with the existing physical seam above the countertop',()=>{
 const {wall,box}=cabinet();box.width=160;box.height=240;
 box.doors=[{id:'a',kind:'door',startCm:0,widthCm:80,drawerRatios:[]},{id:'b',kind:'door',startCm:80,widthCm:80,drawerRatios:[]}];
 const base=createEmptyBox('base',180,80);base.height=90;base.countertopCm=5;wall.boxes.push(base);
 assert.ok(applyHorizontalPencil(wall,box,40,40,89,'free'));
 assert.ok(applyHorizontalPencil(wall,box,120,120,87,'free'));
 const seams=horizontalFrontSeams(wall,box);
 assert.ok(seams.some(s=>s.doorId==='a'&&Math.abs(s.y-90)<.1),JSON.stringify(seams));
 assert.ok(seams.some(s=>s.doorId==='b'&&Math.abs(s.y-90)<.1),JSON.stringify(seams));
});

import {eraseOptions,applyEraseAction} from './eraser';
test('eraser selects an individual seam without erasing the door or neighboring front',()=>{
 const {wall,box}=cabinet();box.height=180;box.doors=[{id:'left',kind:'door',startCm:0,widthCm:45,drawerRatios:[]},{id:'right',kind:'door',startCm:45,widthCm:45,drawerRatios:[]}];
 assert.ok(applyHorizontalPencil(wall,box,40,40,70,'free'));assert.ok(applyHorizontalPencil(wall,box,40,40,115,'free'));
 const seam=horizontalFrontSeams(wall,box).find(s=>s.doorId==='left')!;
 const before=box.doors.length,n=box.doors[0].drawerRatios.length;
 const actions=eraseOptions(wall,{boxId:box.id,doorId:'left',x:40,y:seam.y});
 const action=actions.find(a=>a.kind==='seam')!;assert.ok(action);
 assert.ok(applyEraseAction(wall,action,[wall],{}).ok);assert.equal(box.doors.length,before);
 assert.equal(box.doors.find(d=>d.id==='left')!.drawerRatios.length,n-1);assert.equal(box.doors.find(d=>d.id==='right')!.drawerRatios.length,0);
});

test('ruler follows the dragged endpoint between two height seams and preserves tall carcass',async()=>{
 const {rulerPoint,rulerMovingIndex,rulerCanReverse,applyRulerDistance}=await import('./ruler');
 const {wall,box}=cabinet();box.height=180;box.doors[0].widthCm=50;
 assert.ok(applyHorizontalPencil(wall,box,40,40,60,'free'));assert.ok(applyHorizontalPencil(wall,box,40,40,120,'free'));
 const seams=horizontalFrontSeams(wall,box).sort((a,b)=>a.y-b.y);
 const a=rulerPoint(wall,{x:40, y:seams[0].y,z:0,wallId:wall.id,boxId:box.id,doorId:box.doors[0].id},'vertical');
 const b=rulerPoint(wall,{x:40, y:seams[1].y,z:0,wallId:wall.id,boxId:box.id,doorId:box.doors[0].id},'vertical');
 assert.ok(a.heightSeam&&b.heightSeam);assert.equal(rulerMovingIndex(a,b,0),0);assert.equal(rulerMovingIndex(a,b,1),1);assert.ok(rulerCanReverse(a,b,0));
 const p={walls:[wall],cornerOwners:{},activeWallId:wall.id,activeBoxId:box.id,selectedDoorId:null,doorsLocked:false} as ProjectState;
 const first=applyRulerDistance(p,a,b,45,0)!;assert.ok(first);const one=horizontalFrontSeams(first.walls[0],first.walls[0].boxes[0]);
 assert.ok(one.some(s=>Math.abs(s.y-(b.y-45))<.1));assert.ok(one.some(s=>Math.abs(s.y-b.y)<.1));
 const second=applyRulerDistance(p,a,b,45,1)!;assert.ok(second);const two=horizontalFrontSeams(second.walls[0],second.walls[0].boxes[0]);assert.ok(two.some(s=>Math.abs(s.y-(a.y+45))<.1));assert.ok(two.some(s=>Math.abs(s.y-a.y)<.1));
 assert.equal(first.walls[0].boxes[0].height,180);assert.equal(second.walls[0].boxes[0].height,180);
});
test('top door uses its movable bottom seam irrespective of the order of measuring',async()=>{
 const {rulerPoint,rulerMovingIndex,rulerCanReverse,applyRulerDistance}=await import('./ruler');
 const {wall,box}=cabinet();box.height=220;box.doors[0].widthCm=50;
 const seam=horizontalFrontSeams(wall,box).at(-1)!;assert.ok(seam);
 const a=rulerPoint(wall,{x:40,y:seam.y,z:0,wallId:wall.id,boxId:box.id,doorId:box.doors[0].id},'vertical');
 const b=rulerPoint(wall,{x:40,y:220,z:0,wallId:wall.id,boxId:box.id,doorId:box.doors[0].id},'vertical');
 assert.ok(a.heightSeam);assert.ok(!b.heightSeam);assert.equal(rulerMovingIndex(a,b,1),0);assert.ok(!rulerCanReverse(a,b,1));
 const p={walls:[wall],cornerOwners:{},activeWallId:wall.id,activeBoxId:box.id,selectedDoorId:null,doorsLocked:false} as ProjectState;
 const height=b.y-a.y-5,next=applyRulerDistance(p,a,b,height,1)!;assert.ok(next);
 assert.equal(next.walls[0].boxes[0].height,220);
 assert.ok(horizontalFrontSeams(next.walls[0],next.walls[0].boxes[0]).some(s=>Math.abs(s.y-(a.y+5))<.1));
});

test('upper lift converts to two hinged leaves without a carcass divider; eraser merges into a 120cm door',async()=>{
 const {initializeProjectUnits,synchronizeLiveUnitLayouts}=await import('./liveUnitLayout');
 const w=createWall('upper',0,0,400,0),b=createEmptyBox('wall',0,120);b.doors=[{id:'lift',kind:'lift',startCm:0,widthCm:120,drawerRatios:[.5]}];w.boxes=[b];
 const p=initializeProjectUnits({walls:[w],cornerOwners:{}} as ProjectState),box=p.walls[0].boxes[0],wall=p.walls[0];const beforeSeams=box.unitDividers.slice();
 assert.equal(applyVerticalPencil(wall,box,60,box.elevY+30),1);assert.deepEqual(box.doors.map(d=>d.widthCm),[60,60]);assert.deepEqual(box.unitDividers,beforeSeams);assert.ok(box.doors.every(d=>d.kind==='door'));
 assert.ok(removeVerticalFrontSeam(wall,box,box.doors[0].id,60).ok);assert.equal(box.doors.length,1);assert.equal(box.doors[0].widthCm,120);assert.equal(box.doors[0].manualFrontSize,true);
 const next=structuredClone(p);synchronizeLiveUnitLayouts(p,next);assert.equal(next.walls[0].boxes[0].doors[0].widthCm,120);assert.deepEqual(next.walls[0].boxes[0].unitDividers,beforeSeams);
});
test('manual tall seam removal intentionally permits one full-height door',async()=>{
 const {getDoorFrontPanels}=await import('./doorRules');
 const {wall,box}=cabinet();box.width=60;box.doors[0].widthCm=60;
 const seams=horizontalFrontSeams(wall,box);assert.ok(seams.length);assert.ok(removeHorizontalFrontSeam(wall,box,box.doors[0].id,seams[0].y).ok);
 assert.equal(getDoorFrontPanels(box,box.doors[0],wall).length,1);assert.equal(box.doors[0].manualFrontSize,true);
});
test('small upper unit may carry two horizontal leaves without increasing unit width',()=>{
 const w=createWall('upper',0,0,300,0),b=createEmptyBox('wall',0,40);b.doors=[{id:'single',kind:'door',startCm:0,widthCm:40,drawerRatios:[]}];w.boxes=[b];
 assert.equal(applyHorizontalPencil(w,b,20,20,b.elevY+b.height/2,'free'),1);assert.equal(b.width,40);assert.equal(b.doors[0].widthCm,40);assert.equal(b.doors[0].drawerRatios.length,1);
});
