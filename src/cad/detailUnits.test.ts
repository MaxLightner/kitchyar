import test from 'node:test';
import assert from 'node:assert/strict';
import {createWall,createEmptyBox} from './doorRules';
import {initializeProjectUnits,synchronizeLiveUnitLayouts,frontsCoverSpan} from './liveUnitLayout';
import {applyCornerDetail,applyDecorDetail,buildDecorParts} from './detailUnits';
import {createIsland,createPeninsula,createTallSideDecor,editIsland,editIslandEdge,edgeOf,islandSlab,validateIsland,islandBoardParts} from './islandLayout';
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

import {cornerCountertopPolygons} from './cornerAssembly';
import {buildUnitCarcasses} from './unitManufacturing';
import {getCornerBlockedZonesForWall,getWallVectors} from './cornerLogic';
import {alignSelectedUnits} from './alignUnits';
import {boxInKitchenRegion,regionWallSpan} from './kitchenRegion';
import {ceilingVisualLayout,createKitchenCeiling} from './ceiling';
import {buildCeiling3D} from './ceiling3d';
import * as THREE from 'three';
test('L corner worktop follows two runs, only 45 owns a dedicated slab; tall has none',()=>{
 const p=room(),[a,b]=p.walls;a.boxes=[createEmptyBox('base',0,500)];b.boxes=[createEmptyBox('base',0,500)];
 p.activeBoxId=a.boxes[0].id;p.selectedUnit={boxId:a.boxes[0].id,startCm:400,endCm:500};initializeProjectUnits(p);
 for(const shape of ['L','blind','45'] as const){
  const q=applyCornerDetail(p,shape);assert.ok(q.ok,q.message);
  const owner=q.next.walls.flatMap(w=>w.boxes).find(b=>b.cornerAssembly)!;
  const slab=cornerCountertopPolygons(owner);
  assert.deepEqual(slab.map(s=>s.run),shape==='45'?['diagonal']:['primary','return']);
  if(shape==='45')assert.equal(slab[0].polygon.length,5);
  else{
   const parts=q.next.walls.flatMap(w=>w.boxes.flatMap(box=>buildUnitCarcasses(box,w,getCornerBlockedZonesForWall(w,q.next.walls,q.next.cornerOwners),q.next.walls).flatMap(c=>c.parts)));
   assert.ok(parts.some(x=>x.kind==='plinth'&&x.stock[3]-x.stock[0]>owner.width));
   assert.ok(!parts.some(x=>x.id.startsWith('corner-plinth-')));
  }
 }
 const t=applyCornerDetail(p,'L',true);assert.ok(t.ok);assert.equal(cornerCountertopPolygons(t.next.walls.flatMap(w=>w.boxes).find(b=>b.cornerAssembly)!).length,0);
});
test('island front faces the closest cabinet run and has a functional waterfall end',()=>{
 const p=room(),r=createIsland(p,{x:150,y:240},{x:330,y:240});assert.ok(r.ok,r.message);
 const w=r.next.walls.find(w=>w.island)!;const v=getWallVectors(w);
 assert.ok(v.ny<0);assert.ok(w.island?.waterfallRight);assert.ok(w.island?.groupId);
});
test('region clips cabinet rows; no new cabinets beyond selected rectangle',()=>{
 const p=room(700);for(const w of p.walls)w.boxes=[];
 const region={x:100,y:0,width:350,height:250};const span=regionWallSpan(p.walls[0],region,62);assert.deepEqual(span,{start:100,end:450});
 const r=applySmartKitchenDesign(p,{equipment:['sink'],pins:{sink:{wallId:p.walls[0].id,centerCm:108}},details:{mode:'none',decor:false,cornerMode:'none',region}});
 assert.ok(r.changed);assert.ok(r.next.walls[0].appliances.some(a=>a.kind==='sink'),'approximate position snaps to a legal unit');
 for(const w of r.next.walls)for(const b of w.boxes)assert.ok(boxInKitchenRegion(w,b,region),JSON.stringify(b));
 assert.deepEqual(r.next.kitchenRegion,region);assert.ok(r.next.ceiling);
});
test('ceiling geometry has no lights or shadows and follows selected region',()=>{
 const p=room();p.ceiling=createKitchenCeiling(p,undefined,{x:0,y:0,width:500,height:500});p.ceiling.linear=true;p.ceiling.cove=true;
 const o=buildCeiling3D(p,new THREE.MeshStandardMaterial());assert.ok(o.group.children.length>3);assert.equal(o.hits.length,1);
 o.group.traverse(n=>{assert.ok(!(n instanceof THREE.Light));assert.equal(n.castShadow,false);});
 assert.ok(ceilingVisualLayout(p).spots.length);
});
test('Align resizes the owning units and equalizes selected leaves without a gap',()=>{
 const p=room(),w=p.walls[0],b=createEmptyBox('base',0,200);w.boxes=[b];
 b.liveUnitLayout=true;b.unitDividers=[90];b.doors=[40,50,55,55].map((width,i)=>({id:'align'+i,startCm:[0,40,90,145][i],widthCm:width,kind:'door' as const,drawerRatios:[],doorStyle:'flat' as const,hingeSide:i%2?'right':'left'}));
 initializeProjectUnits(p);
 const source=JSON.stringify(p);const r=alignSelectedUnits(p,[b.doors[0].id,b.doors.at(-1)!.id]);assert.ok(r.ok,r.message);
 const d=r.next.walls[0].boxes[0];assert.equal(d.width,200);assert.equal(d.doors.length,4);
 assert.ok(d.doors.every(d=>Math.abs(d.widthCm-50)<.1),JSON.stringify(d.doors));assert.deepEqual(d.unitDividers,[100]);assert.equal(JSON.stringify(p),source);
});

import {applySmartFrames} from './smartFrames';
import {KITCHEN_STYLE_PRESETS} from './stylePresets';
test('reference-specific smart frame is an actual trim with separate finish and cutlist entry',()=>{
 const p=room(),w=p.walls[0],b=createEmptyBox('wall',0,100);b.smartGenerated=true;w.boxes=[b];initializeProjectUnits(p);
 const preset=KITCHEN_STYLE_PRESETS.find(s=>s.referenceId==='CM16');assert.ok(preset);
 assert.ok(applySmartFrames(p,preset)>0);
 assert.ok(b.frames?.some(f=>f.side==='top'&&f.finish==='natural-oak'));
 assert.ok(collectCutMasterParts(p).some(c=>c.boxId===b.id&&c.sourceItemId?.includes('frame')));
});
test('Align refuses unrelated fixed-width groups and preserves every original dimension when infeasible',()=>{
 const p=room(),a=createEmptyBox('base',0,45),b=createEmptyBox('base',0,55);
 p.walls[0].boxes=[a];p.walls[1].boxes=[b];for(const box of [a,b]){box.liveUnitLayout=true;box.doors=[{id:'fixed-'+box.id,startCm:0,widthCm:box.width,kind:'door',drawerRatios:[],doorStyle:'flat',hingeSide:'left'}];}initializeProjectUnits(p);
 const before=JSON.stringify(p),r=alignSelectedUnits(p,[a.doors[0].id,b.doors[0].id]);
 assert.equal(r.ok,false);assert.equal(JSON.stringify(p),before);assert.equal(r.next,p);
});

test('smart peninsula reserves its connection before filling adjacent walls',()=>{
 const p=room();for(const w of p.walls)w.boxes=[];
 const r=applySmartKitchenDesign(p,{equipment:[],details:{mode:'peninsula',peninsula:{wallId:p.walls[0].id,side:'right',length:120},decor:false,cornerMode:'none'}});
 const pen=r.next.walls.find(w=>w.island?.attached);assert.ok(pen,r.summary);
 assert.ok(validateIsland(r.next,pen.island!.groupId).ok);
});
test('each island edge is independent, physical and restored when changed',()=>{
 let p=room();const r=createIsland(p,{x:150,y:240},{x:330,y:240});assert.ok(r.ok,r.message);p=r.next;
 for(const [edge,kind] of [['back','panel'],['right','breakfast'],['left','decor'],['front','decor'],['front','panel'],['front','doors']] as const){
  const result=editIslandEdge(p,edge,kind);assert.ok(result.ok,result.message);p=result.next;
 }
 const primary=p.walls.find(w=>w.island&&!w.island.edgeModule)!;
 assert.ok(primary.boxes[0].doors.length);assert.equal(edgeOf(primary,'right').kind,'breakfast');assert.equal(edgeOf(primary,'back').kind,'panel');
 assert.ok(p.walls.some(w=>w.island?.edgeModule?.edge==='left'&&w.boxes[0].decor));
 assert.ok(collectCutMasterParts(p).some(c=>c.sourceItemId==='island-back'));
});
test('peninsula can attach at a closed wall end or exposed tall side',()=>{
 for(const side of ['left','right'] as const){
  const p=room();const w=p.walls[0];w.boxes=[createEmptyBox('base',0,500)];p.activeBoxId=w.boxes[0].id;
  const r=createPeninsula(p,side,120);assert.ok(r.ok,r.message);
  assert.ok(validateIsland(r.next,r.next.walls.find(x=>x.island)!.island!.groupId).ok);
 }
 const p=room(),w=p.walls[0];w.boxes=[createEmptyBox('tall',50,70)];p.activeBoxId=w.boxes[0].id;
 w.appliances=[{id:'oven-test',kind:'builtin-oven',boxId:w.boxes[0].id,offsetX:55,width:60}];
 const r=createPeninsula(p,'right',120);assert.ok(r.ok,r.message);
 assert.equal(r.next.walls[0].appliances[0].id,'oven-test');
});
test('side-facing display above a peninsula preserves tall oven and is actual cutlist',()=>{
 const p=room(),w=p.walls[0];w.boxes=[createEmptyBox('tall',50,70)];p.activeBoxId=w.boxes[0].id;
 w.appliances=[{id:'oven-test',kind:'builtin-oven',boxId:w.boxes[0].id,offsetX:55,width:60}];
 const pen=createPeninsula(p,'right',120);assert.ok(pen.ok,pen.message);
 pen.next.activeBoxId=w.boxes[0].id;pen.next.activeWallId=w.id;
 const r=createTallSideDecor(pen.next,'right');assert.ok(r.ok,r.message);
 const d=r.next.walls.find(w=>w.island?.sideDecor)!;assert.ok(d.boxes[0].elevY>=90);
 assert.ok(collectCutMasterParts(r.next).some(c=>c.boxId===d.boxes[0].id&&c.sourceItemId?.startsWith('decor-shelf-')));
 assert.equal(r.next.walls[0].appliances[0].id,'oven-test');
});

test('ceiling uses matte diffuse pigment even if supplied a reflective cabinet material; rows are continuous',()=>{
 const p=room();const w=p.walls[0];w.boxes=[createEmptyBox('base',0,100),createEmptyBox('base',100,100),createEmptyBox('base',200,100)];
 p.ceiling=createKitchenCeiling(p);p.ceiling.linear=true;p.ceiling.cove=true;
 const layout=ceilingVisualLayout(p);assert.equal(layout.lines.length,1);assert.equal(layout.coves.length,1);
 assert.ok(Math.abs(layout.coves[0].a.y)>30);assert.ok(Math.abs(layout.lines[0].b.x-layout.lines[0].a.x)>180);
 const material=new THREE.MeshPhysicalMaterial({color:0xbcb2a1,metalness:1,roughness:.05,clearcoat:1,envMapIntensity:4});
 const mesh=buildCeiling3D(p,material).hits[0] as THREE.Mesh;
 const matte=mesh.material as THREE.MeshLambertMaterial;
 assert.equal(matte.type,'MeshLambertMaterial');assert.equal(matte.envMap,null);assert.equal(matte.color.getHex(),material.color.getHex());
});
