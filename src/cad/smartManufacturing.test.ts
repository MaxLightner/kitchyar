import assert from 'node:assert/strict';
import test from 'node:test';
import {planFrontModules,setFacadeMount} from './unitPlanner';
import {buildCarcassParts,buildDrawerParts,type StockCuboid} from './carcassParts';
import {applySmartKitchenDesign} from './smartKitchenSolver';
import {createEmptyBox,createWall,getUnitsInBox,getBoxFrameInsets,getDoorFrontPanels} from './doorRules';
import {applyUnitDesign} from './wardrobeDesign';
import {detectCornerJunctions,analyzeCornerJunction} from './cornerLogic';
import type {ProjectState,Wall} from './types';
const mk=(walls:Wall[]):ProjectState=>({walls,cornerOwners:{},activeWallId:null,activeBoxId:null,selectedDoorId:null,doorsLocked:false,designStyle:'modern',cabinetFinish:'warm-white',countertopFinish:'dark-quartz',backsplashFinish:'calacatta-marble'});
test('five leaves become pair + drawers + pair and conserve size',()=>{
 const plan=planFrontModules(0,225,{allowDrawers:true});
 assert.deepEqual(plan.map(p=>[p.kind,p.endCm-p.startCm]),[['double',90],['drawers',45],['double',90]]);
 for(let w=30;w<1200;w+=3.7){const p=planFrontModules(0,w,{allowDrawers:true});assert.ok(p.every(u=>u.leaves.length<=2));if(p.length)assert.ok(Math.abs(p.at(-1)!.endCm-w)<.02);}
});
const overlap=(a:StockCuboid,b:StockCuboid)=>[0,1,2].every(i=>Math.min(a[i+3],b[i+3])-Math.max(a[i],b[i])>1e-6);
test('real 3mm grooves, inner braces, no material overlaps',()=>{
 for(const kind of ['base','wall','tall','closet'] as const){
  const p=buildCarcassParts(kind,90,72,58);
  assert.equal(p.filter(x=>x.kind==='brace').length,kind==='base'?4:1);
  assert.ok(Math.abs(p.find(x=>x.kind==='fiber')!.stock[5]-p.find(x=>x.kind==='fiber')!.stock[2]-.3)<1e-9);
  const floor=p.find(x=>x.kind==='floor')!;
  assert.ok(Math.abs(floor.stock[3]-floor.stock[0]-86.8)<1e-9);
  assert.ok(Math.abs(floor.stock[2]-(kind==='wall'?1.9:0))<1e-9);
  const solids=p.flatMap(x=>x.solids);
  for(let i=0;i<solids.length;i++)for(let j=i+1;j<solids.length;j++)assert(!overlap(solids[i],solids[j]));
 }
 const drawer=buildDrawerParts(45,15,50);const solids=drawer.flatMap(x=>x.solids);
 for(let i=0;i<solids.length;i++)for(let j=i+1;j<solids.length;j++)assert(!overlap(solids[i],solids[j]));
});
test('three facade presets retain existing manual frame',()=>{
 const b=createEmptyBox('closet',0,90);
 assert(setFacadeMount(b,'body-inset'));assert.equal(getBoxFrameInsets(b).left,1.6);
 assert(setFacadeMount(b,'framed-inset'));assert.equal(getBoxFrameInsets(b).left,5);
 assert(setFacadeMount(b,'overlay'));assert.equal(getBoxFrameInsets(b).left,0);
});
test('empty wall planner respects openings and uses catalog equipment',()=>{
 const w=createWall('Wall',0,0,620,0,1);w.openings=[{id:'d',kind:'door',offsetX:0,width:85,elevY:0,height:210},{id:'wnd',kind:'window',offsetX:260,width:100,elevY:105,height:100}];
 const out=applySmartKitchenDesign(mk([w]));assert(out.changed);
 assert(out.next.walls[0].boxes.some(b=>b.type==='fridge'));
 for(const b of out.next.walls[0].boxes){for(const o of w.openings)assert(!(b.offsetX<o.offsetX+o.width-.1&&b.offsetX+b.width>o.offsetX+.1&&b.elevY<o.elevY+o.height-.1&&b.elevY+b.height>o.elevY+.1));assert(getUnitsInBox(b,[]).every(u=>u.hingedCount<=2));}
 assert(out.next.walls[0].appliances.some(a=>a.kind==='sink'));assert(out.next.walls[0].appliances.some(a=>a.kind==='gas'));
 const other=applySmartKitchenDesign(out.next,{regenerate:true});assert(other.changed);assert.equal(other.next.smartLayoutVariant,1);
});
test('wardrobe bay depth independent, drawer and shelf construction parametric',()=>{
 const w=createWall('Wall',0,0,400,0,1);
 const b=createEmptyBox('closet',0,180);b.doors=planFrontModules(0,180).flatMap(p=>p.leaves.map(l=>({id:String(l.startCm),...l,kind:'door' as const,drawerRatios:[]})));b.unitDividers=[90];w.boxes=[b];
 const p=mk([w]),target={wallId:w.id,boxId:b.id,startCm:0,endCm:90};
 const d=applyUnitDesign(p,{...target,kind:'depth',value:42});assert(d.ok,d.message);assert.equal(d.next.walls[0].boxes.length,2);assert.equal(d.next.walls[0].boxes[0].depth,42);assert.equal(d.next.walls[0].boxes[1].depth,b.depth);
 const r=applyUnitDesign(d.next,{...target,kind:'wardrobe',mode:'shelves',shelfCount:4,drawerCount:3,drawerHeightCm:60,drawerLayout:'stepped'});assert(r.ok,r.message);
 const designed=r.next.walls[0].boxes[0],door=designed.doors.find(d=>d.lowerDrawers)!;assert(door);assert(getDoorFrontPanels(designed,door,r.next.walls[0]).some(p=>p.door.kind==="drawer"));assert(getDoorFrontPanels(designed,door,r.next.walls[0]).some(p=>p.door.kind==="door"));assert(designed.shelves.length>=4);
});
test('L wardrobe has unequal setbacks determined by actual owner depth',()=>{
 const a=createWall('A',0,0,300,0,1),b=createWall('B',300,0,300,300,1),p=mk([a,b]);
 const j=detectCornerJunctions(p.walls,p.cornerOwners)[0];assert(j);
 assert.equal(analyzeCornerJunction(a,j.wallAId===a.id?j.wallAEnd:j.wallBEnd,b,j.wallBId===b.id?j.wallBEnd:j.wallAEnd).kind,'inside-90');
 const r=applyUnitDesign(p,{kind:'corner-wardrobe',cornerKey:j.key,lengthA:180,lengthB:200,depthA:48,depthB:62,height:220,shelfCount:4});
 assert(r.ok,r.message);const x=r.next.walls.find(w=>w.id===j.wallAId)!.boxes[0],y=r.next.walls.find(w=>w.id===j.wallBId)!.boxes[0];assert.equal(x.depth,48);assert.equal(y.depth,62);assert.equal(y.width,152);
});


test('explicit equipment selection fills existing manual runs without creating unchecked appliances',()=>{
 const w=createWall('Wall',0,0,360,0,1),b=createEmptyBox('base',0,360);
 w.boxes=[b];const p=mk([w]);
 const r=applySmartKitchenDesign(p,{equipment:['sink','gas']});
 assert(r.changed);assert(r.next.walls[0].boxes.some(x=>x.id===b.id&&x.width===360));
 assert(r.next.walls[0].appliances.some(a=>a.kind==='sink'));
 assert(r.next.walls[0].appliances.some(a=>a.kind==='gas'));
 assert(r.next.walls[0].appliances.every(a=>a.kind==='sink'||a.kind==='gas'));
 assert.equal(w.appliances.length,0);
 const before=r.next.walls[0].appliances.map(a=>[a.id,a.offsetX,a.width]);
 const second=applySmartKitchenDesign(r.next,{equipment:[]});
 assert.deepEqual(second.next.walls[0].appliances.map(a=>[a.id,a.offsetX,a.width]),before);
});
test('wall-only checklist does not add a fridge or machines unless selected',()=>{
 const w=createWall('Wall',0,0,400,0,1);
 const r=applySmartKitchenDesign(mk([w]),{equipment:['sink','gas']});
 assert(r.changed);assert(!r.next.walls[0].boxes.some(b=>b.type==='fridge'));
 assert(r.next.walls[0].appliances.every(a=>a.kind==='sink'||a.kind==='gas'));
 assert.equal(r.next.walls[0].appliances.length,2);
});
