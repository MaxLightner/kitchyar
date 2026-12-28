import test from 'node:test';
import assert from 'node:assert/strict';
import {createWall,createEmptyBox} from './doorRules';
import {initializeProjectUnits,synchronizeLiveUnitLayouts,frontsCoverSpan} from './liveUnitLayout';
import {applyCornerDetail,applyDecorDetail,buildDecorParts} from './detailUnits';
import {createIsland,createPeninsula,editIsland,islandSlab,validateIsland,islandBoardParts} from './islandLayout';
import {decorateKitchen} from './decorObjects';
import {applySmartKitchenDesign} from './smartKitchenSolver';
import {collectCutMasterParts} from './cutMasterIds';
import type {ProjectState} from './types';
function room(w=500):ProjectState{
 const walls=[createWall('a',0,0,w,0,1,300),createWall('b',w,0,w,w,1,300),createWall('c',w,w,0,w,1,300),createWall('d',0,w,0,0,1,300)],box=createEmptyBox('base',0,200);walls[0].boxes=[box];
 const p={walls,cornerOwners:{},activeWallId:walls[0].id,activeBoxId:box.id,selectedDoorId:null,doorsLocked:false,designStyle:'modern',cabinetFinish:'warm-white',countertopFinish:'dark-quartz',backsplashFinish:'calacatta-marble'} as ProjectState;
 initializeProjectUnits(p);return p;
}
test('corner cuts both occupied walls and aligns tall to existing upper crown',()=>{
 const p=room(),[a,b]=p.walls;a.boxes=[createEmptyBox('base',0,500),createEmptyBox('wall',0,500)];b.boxes=[createEmptyBox('base',0,500),createEmptyBox('wall',0,500)];
 for(const w of [a,b]){w.boxes[1].elevY=150;w.boxes[1].height=105;}
 p.activeBoxId=a.boxes[0].id;p.selectedUnit={boxId:a.boxes[0].id,startCm:400,endCm:500};initializeProjectUnits(p);
 for(const shape of ['blind','L','45'] as const){const r=applyCornerDetail(p,shape);assert.ok(r.ok,r.message);synchronizeLiveUnitLayouts(p,r.next);assert.equal(r.next.walls.flatMap(w=>w.boxes.filter(b=>b.cornerAssembly)).length,1);assert.equal(r.next.walls[0].boxes.filter(b=>b.type==='wall').length,1);assert.equal(p.walls[0].boxes.length,2);}
 const tall=applyCornerDetail(p,'L',true);assert.ok(tall.ok,tall.message);const t=tall.next.walls.flatMap(w=>w.boxes).find(b=>b.cornerAssembly)!;assert.equal(t.height,255);
 assert.equal(tall.next.walls.flatMap(w=>w.boxes).filter(b=>b.type==='wall').every(b=>b.width<500),true);
});
test('corner cannot silently remove a fitted sink',()=>{
 const p=room(),[a,b]=p.walls;a.boxes=[createEmptyBox('base',0,500)];b.boxes=[createEmptyBox('base',0,500)];p.activeBoxId=a.boxes[0].id;p.selectedUnit={boxId:a.boxes[0].id,startCm:400,endCm:500};a.appliances.push({id:'sink',kind:'sink',boxId:a.boxes[0].id,offsetX:400,width:100});const before=JSON.stringify(p);const r=applyCornerDetail(p,'L');assert.equal(r.ok,false);assert.equal(JSON.stringify(p),before);
});
test('decor conversion of middle tall bay preserves remaining 160 and open display resists smart doors',()=>{
 const p=room(),w=p.walls[0],b=createEmptyBox('tall',0,240);w.boxes=[b];initializeProjectUnits(p);p.activeBoxId=b.id;p.selectedUnit={boxId:b.id,startCm:80,endCm:160};
 const r=applyDecorDetail(p,'square');assert.ok(r.ok,r.message);synchronizeLiveUnitLayouts(p,r.next);assert.deepEqual(r.next.walls[0].boxes.map(b=>[b.offsetX,b.width]).sort((a,b)=>a[0]-b[0]),[[0,80],[80,80],[160,80]]);
 const designed=applySmartKitchenDesign(r.next).next;const d=designed.walls[0].boxes.find(b=>b.decor)!;assert.equal(d.doors.length,0);assert.equal(d.shelves.length,0);assert.equal(collectCutMasterParts(designed).filter(p=>p.boxId===d.id&&p.category==='DOOR').length,0);
});
test('rounded end and glass shelf frames are manufactureable, never phantom doors',()=>{
 const p=room();const b=p.walls[0].boxes[0];p.selectedUnit={boxId:b.id,startCm:100,endCm:200};
 const r=applyDecorDetail(p,'round');assert.ok(r.ok,r.message);const d=r.next.walls[0].boxes.find(b=>b.decor)!;assert.ok(buildDecorParts(d).filter(p=>p.planPolygonXZ&&p.planPolygonXZ.length>10).length>=3);
 const g=applyDecorDetail(r.next,'square',{glass:true,light:true});assert.ok(g.ok);assert.ok(collectCutMasterParts(g.next).some(p=>p.sourceItemId?.startsWith('decor-glass-frame-')));
});
test('double island shares settings, continuous top; rejects overlap and out-of-room movement',()=>{
 const p=room(),r=createIsland(p,{x:150,y:240},{x:330,y:240});assert.ok(r.ok,r.message);const d=editIsland(r.next,'double');assert.ok(d.ok,d.message);const w=editIsland(d.next,'waterfallLeft');assert.ok(w.ok,w.message);const rows=w.next.walls.filter(x=>x.island);assert.deepEqual(rows.map(x=>x.island?.waterfallLeft),[true,true]);assert.ok(islandSlab(rows[0],w.next.walls));assert.equal(islandBoardParts(rows[0].boxes[0],rows[0],w.next.walls).some(p=>p.id==='island-back'),false);
 const single=collectCutMasterParts(r.next);assert.ok(single.some(x=>x.sourceItemId==='island-back'));
 assert.equal(createIsland(p,{x:50,y:5},{x:230,y:5}).ok,false);let q=w.next;let rejected=false;for(let i=0;i<50;i++){const m=editIsland(q,'right');if(!m.ok){rejected=true;break;}q=m.next;}assert.ok(rejected);
});
test('peninsula is attached to host, refuses independent move, follows host relocation',()=>{
 const p=room();const r=createPeninsula(p,'right');assert.ok(r.ok,r.message);const axis=r.next.walls.find(w=>w.island)!;assert.equal(editIsland(r.next,'right').ok,false);const next=structuredClone(r.next);next.walls[0].boxes[0].offsetX+=10;synchronizeLiveUnitLayouts(r.next,next);assert.equal(next.walls.find(w=>w.id===axis.id)?.x1Cm,axis.x1Cm+10);
});
test('decor objects attach to cabinets, avoid sink, and never add cutlist entries',()=>{
 const p=room(),b=p.walls[0].boxes[0];p.walls[0].appliances=[{kind:'sink',id:'sink',boxId:b.id,offsetX:70,width:80}];
 const before=collectCutMasterParts(p).length,r=decorateKitchen(p);assert.ok(r.ok);assert.ok(r.next.decorObjects?.every(o=>o.xCm<50||o.xCm>170));assert.equal(collectCutMasterParts(r.next).length,before);
 const q=room(),decor=decorateKitchen(q);assert.ok(decor.next.decorObjects!.length>0);assert.ok(decor.next.decorObjects!.every(o=>o.boxId===q.activeBoxId));
});
