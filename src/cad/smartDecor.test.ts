import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DECOR_MODELS,resolveDecorModel} from './decorCatalog';
import {fetchDecorBytes} from './decorAssetCache';
import {decorateKitchen,moveDecorToWorld} from './decorObjects';
import {createEmptyBox,createWall} from './doorRules';
import {initializeProjectUnits} from './liveUnitLayout';
import {cooktopPhysicalWidth,cooktopForWidth} from './cooktopDimensions';
import {applyDecorDetail} from './detailUnits';
import type {ProjectState} from './types';

test('all 41 assets are local self-contained GLBs matching the catalog byte counts',()=>{
 assert.equal(DECOR_MODELS.length,41);assert.equal(new Set(DECOR_MODELS.map(m=>m.id)).size,41);
 for(const m of DECOR_MODELS){
  assert.match(m.file,/^[a-z_0-9-]+\.glb$/);const b=readFileSync('public/assets/decor/'+m.file);
  assert.equal(b.length,m.bytes);assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(8),b.length);
  const j=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  assert.ok(j.meshes.length>0);assert.ok(![...j.buffers,...(j.images??[])].some((x:{uri?:string})=>x.uri));
  assert.ok(m.bytes<=1_100_000);
 }
});
test('GLB cache survives separate loads: only the initial request is made, then offline bytes match',async()=>{
 const url='https://example.test/kitchyar/assets/decor/coffee_machine-v1.glb';
 const contents=readFileSync('public/assets/decor/coffee_machine-v1.glb');
 const map=new Map<string,Response>();let requests=0;
 const cache={match:async(k:string)=>map.get(k)?.clone(),put:async(k:string,v:Response)=>{map.set(k,v.clone());},delete:async(k:string)=>map.delete(k)};
 const storage={open:async()=>cache} as unknown as CacheStorage;
 const initial=async()=>{requests++;return new Response(contents);};
 const a=await fetchDecorBytes(url,storage,initial);
 const b=await fetchDecorBytes(url,storage,async()=>{throw Error('offline network must not be called')});
 assert.equal(requests,1);assert.deepEqual(Buffer.from(b),Buffer.from(a));assert.equal(map.size,1);
});
function fixture():ProjectState{
 const w=createWall('w',0,0,620,0,1,300),b=createEmptyBox('base',0,620);w.boxes=[b];
 w.appliances=[{id:'sink',kind:'sink',boxId:b.id,offsetX:140,width:100},{id:'gas',kind:'gas',boxId:b.id,offsetX:370,width:90}];
 const p={walls:[w],cornerOwners:{},activeWallId:w.id,activeBoxId:b.id,selectedDoorId:null,doorsLocked:false,designStyle:'modern',cabinetFinish:'warm-white',countertopFinish:'dark-quartz',backsplashFinish:'calacatta-marble'} as ProjectState;initializeProjectUnits(p);return p;
}
test('smart decor is sourced, physically contained, out of gas and sink buffers and does not change appliance layout',()=>{
 const p=fixture(),r=decorateKitchen(p),objects=r.next.decorObjects!;assert.ok(objects.length>0);
 assert.deepEqual(r.next.walls,p.walls);
 for(const o of objects){const m=resolveDecorModel(o.kind,o.assetId)!;assert.ok(m&&o.assetId&&m.auto);assert.ok(o.xCm-m.w/2>=0);assert.ok(o.xCm+m.w/2<=620);
  for(const a of p.walls[0].appliances){const gap=a.kind==='gas'?38:25;assert.ok(o.xCm+m.w/2<=a.offsetX-gap+.01||o.xCm-m.w/2>=a.offsetX+a.width+gap-.01);}
 }
 assert.equal(decorateKitchen(r.next,true).next.decorObjects?.length,0);
});
test('book decor is placed on real shelf only, with a local asset',()=>{
 const p=fixture(),b=createEmptyBox('tall',0,80);p.walls[0].boxes=[b];p.walls[0].appliances=[];p.activeBoxId=b.id;p.selectedUnit={boxId:b.id,startCm:0,endCm:80};initializeProjectUnits(p);
 const c=applyDecorDetail(p,'square');assert.ok(c.ok,c.message);const r=decorateKitchen(c.next);assert.ok(r.next.decorObjects?.some(o=>o.kind==='books'&&o.surface==='shelf'&&!!o.assetId));
});
test('cooktops retain their actual nominal sizes, no stretching a 2-burner to 90 cm',()=>{
 assert.equal(cooktopPhysicalWidth('hob-domino-2',90),30);assert.equal(cooktopPhysicalWidth('hob-glass-5',30),90);assert.equal(cooktopForWidth(30),'hob-domino-2');assert.equal(cooktopForWidth(90),'hob-glass-5');
});

import {planSmartDetails} from './smartDetailPlanning';
import {diningLayout,diningFootprint} from './diningLayout';
import {diningClearance,placeSmartDining} from './smartDining';
import {createIsland} from './islandLayout';
test('smart detail phase uses an actual physical corner on two generated cabinet runs',()=>{
 const p=fixture(),w=p.walls[0],v=createWall('b',620,0,620,620,1,300);
 w.appliances=[];w.boxes=[createEmptyBox('base',0,620)];v.boxes=[createEmptyBox('base',0,620)];p.walls.push(v);
 for(const wall of p.walls)for(const b of wall.boxes)b.smartGenerated=true;
 initializeProjectUnits(p);
 const r=planSmartDetails(p,{mode:'none',decor:false,cornerMode:'L'},undefined);
 assert.ok(r.next.walls.flatMap(w=>w.boxes).some(b=>b.cornerAssembly?.shape==='L'));
 assert.equal(p.walls.flatMap(w=>w.boxes).some(b=>b.cornerAssembly),false);
 const manual=structuredClone(p);manual.walls[1].boxes[0].smartGenerated=false;
 assert.ok(!planSmartDetails(manual,{mode:'none',decor:false,cornerMode:'L'},undefined).next.walls.flatMap(w=>w.boxes).some(b=>b.cornerAssembly));
});
test('round four-person dining set uses exact wizard location and checks island and room bounds',()=>{
 const p=fixture();const w=p.walls[0];w.appliances=[];w.boxes=[createEmptyBox('base',0,620)];
 p.walls.push(createWall('b',620,0,620,620,1,300),createWall('c',620,620,0,620,1,300),createWall('d',0,620,0,0,1,300));
 const plan={x:310,y:345,seats:4 as const,shape:'round' as const,rotation:0};
 const r=planSmartDetails(p,{mode:'none',decor:false,cornerMode:'none',diningEnabled:true,dining:plan},undefined);
 assert.equal(r.next.diningSets?.length,1);const item=r.next.diningSets![0];assert.notEqual(item.kind,'tv');assert.equal(item.xCm,310);assert.equal(item.yCm,345);
 assert.equal(diningLayout(4,'round').chairs.length,4);assert.equal(diningLayout(4,'round').width,112);
 assert.ok(!diningClearance(p,{...plan,x:10}).ok);assert.ok(!placeSmartDining(p,{...plan,y:40}).ok);
 assert.equal(createIsland(r.next,{x:240,y:345},{x:390,y:345}).ok,false);
});

test('countertop drag preserves model and identity and rejects sink/hob footprints',()=>{
 const p=fixture(),b=p.walls[0].boxes[0],m=DECOR_MODELS.find(q=>q.kind==='mug')!;
 p.decorObjects=[{id:'mug',boxId:b.id,assetId:m.id,kind:m.kind,xCm:50,zCm:25,yCm:0,surface:'countertop',color:'#ffffff'}];
 const moved=moveDecorToWorld(p,'mug',70,30);assert.ok(moved.ok);assert.equal(moved.next.decorObjects![0].id,'mug');assert.equal(moved.next.decorObjects![0].xCm,70);
 assert.equal(moveDecorToWorld(p,'mug',190,30).ok,false);assert.equal(moveDecorToWorld(p,'mug',400,30).ok,false);assert.equal(p.decorObjects[0].xCm,50);
});
