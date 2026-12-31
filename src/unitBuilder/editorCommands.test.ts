import test from 'node:test';
import assert from 'node:assert/strict';
import { createPresetUnits } from './presets';
import { resolveUnit, findRegionNode, findPieceWithRegion, updateDividerPosition } from './engine';
import { placeRegionTool, arrangeArray, owningArray, unlinkArray, arraySource } from './editorCommands';
import { toolAllowed, geometrySelection } from './toolPolicy';
import { legacyTallBoxToAssembly } from './adapters';
import { createEmptyBox, createWall, getDoorFrontPanels } from '../cad/doorRules';
import { applyUnitDesign } from '../cad/wardrobeDesign';
import type { ProjectState } from '../cad/types';
import type { UnitAssembly } from './types';

const settings={frameWidthMm:70,frameMode:'all' as const,drawerCount:3};
const blank=():UnitAssembly=>{
  const unit=createPresetUnits()[0];
  unit.rootRegion={id:'root',labelFa:'فضای اصلی',pieces:[]};
  return unit;
};
const center=(u:UnitAssembly,id:string)=>{const r=resolveUnit(u).regions.find(r=>r.id===id)!;return {x:(r.x0+r.x1)/2,y:(r.y0+r.y1)/2};};

test('horizontal subdivision is a physical divider with its own host, shelves do not create regions',()=>{
  const u=blank(),v=placeRegionTool(u,'root','split_v',{x:580,y:700},settings);
  assert.equal(u.rootRegion.split,undefined);
  assert(v.unit.rootRegion.split);
  const left=v.unit.rootRegion.split.children[0].id;
  const h=placeRegionTool(v.unit,left,'split_h',{x:300,y:800},settings);
  assert(!h.message,h.message);
  const reg=findRegionNode(h.unit.rootRegion,left)!;
  const id=reg.split!.dividerId;
  const g=resolveUnit(h.unit).geometries.find(g=>g.logicalId===id)!;
  assert.equal(g.role,'divider');assert.equal(geometrySelection(h.unit,g)?.kind,'divider');
  const moved=updateDividerPosition(h.unit,id,500);
  const bounds=resolveUnit(moved).regions.find(r=>r.id===left)!;
  assert.equal(resolveUnit(moved).geometries.find(g=>g.logicalId===id)!.cy,bounds.y0+500);
  const top=reg.split!.children[1].id;
  const shelf=placeRegionTool(h.unit,top,'shelf',center(h.unit,top),settings);
  assert(!shelf.message,shelf.message);assert.equal(resolveUnit(shelf.unit).regions.length,resolveUnit(h.unit).regions.length);
  assert.equal(findRegionNode(shelf.unit.rootRegion,top)!.pieces[0].type,'shelf');
});

test('drawer stack beneath existing door creates independent front zones and matching cut blanks',()=>{
  const u=blank(),d=placeRegionTool(u,'root','door',center(u,'root'),settings);
  const edit=placeRegionTool(d.unit,'root','drawer',center(d.unit,'root'),settings);
  assert(!edit.message,edit.message);
  const r=resolveUnit(edit.unit),drawers=r.geometries.filter(g=>g.role==='drawer_front'),doors=r.geometries.filter(g=>g.role==='door');
  assert.equal(drawers.length,3);assert(doors.length>0);
  assert(Math.max(...drawers.map(g=>g.cy+g.sy/2))<Math.min(...doors.map(g=>g.cy-g.sy/2)));
  assert.equal(r.cutParts.filter(p=>p.role==='drawer_front').reduce((a,p)=>a+p.qty,0),3);
  assert.equal(r.cutParts.filter(p=>p.role==='drawer_box'&&p.id.endsWith('_bottom')).length,3);
  const island={...u,category:'island' as const};
  assert(!toolAllowed('island','rod'));assert(placeRegionTool(island,'root','rod',center(island,'root'),settings).message);
});

test('frame follows real face plus return manufacturing and narrows front without extra 70mm solid shelves',()=>{
  const u=blank(),d=placeRegionTool(u,'root','door',center(u,'root'),settings);
  const before=resolveUnit(d.unit).geometries.filter(g=>g.role==='door').reduce((sum,g)=>sum+g.sx,0);
  const f=placeRegionTool(d.unit,'root','thick_panel',center(d.unit,'root'),settings);
  assert(!f.message,f.message);
  const r=resolveUnit(f.unit),parts=r.cutParts.filter(p=>p.role==='frame');
  assert(parts.length>4);assert(parts.every(p=>p.thicknessMm<=16.1));
  assert(r.geometries.some(g=>g.role==='frame'&&g.miterPolygonXZ?.length===4));
  assert.equal(r.geometries.filter(g=>g.role==='door').reduce((sum,g)=>sum+g.sx,0),before-140);
});

test('two-point arrays use actual endpoints, preserve source identity and remain adjustable',()=>{
  const u=blank(),s=placeRegionTool(u,'root','shelf',{x:600,y:450},settings);
  assert(!s.message,s.message);const id=s.selection!.id;
  const source=arraySource(s.unit,id)!;
  const a=arrangeArray(s.unit,id,{x:source.center.x,y:450},{x:source.center.x,y:1500},4);
  assert(!a.message,a.message);const group=owningArray(a.unit,id)!;
  assert.equal(group.count,4);assert.equal(resolveUnit(a.unit).geometries.filter(g=>g.logicalId===id)[0].cy,450);
  const centers=resolveUnit(a.unit).geometries.filter(g=>group.memberIds.includes(g.logicalId)).map(g=>g.cy).sort((a,b)=>a-b);
  assert.deepEqual(centers,[450,800,1150,1500]);
  const b=arrangeArray(a.unit,group.memberIds[2],group.start,group.end,3);
  assert(!b.message,b.message);assert.equal(owningArray(b.unit,id)?.count,3);
  assert(!owningArray(unlinkArray(b.unit,id),id));
  const split=placeRegionTool(u,'root','split_v',{x:600,y:500},settings);
  const div=split.selection!.id,divArray=arrangeArray(split.unit,div,{x:250,y:1200},{x:950,y:1200},3);
  assert(!divArray.message,divArray.message);assert.equal(resolveUnit(divArray.unit).regions.filter(r=>r.isLeaf).length,4);
  assert.deepEqual(resolveUnit(divArray.unit).geometries.filter(g=>g.role==='divider').map(g=>g.cx).sort((a,b)=>a-b),[250,600,950]);
});

test('real wardrobe solver output becomes editable components, not an empty replacement carcass',()=>{
  const wall=createWall('A',0,0,620,0,1);
  const box=createEmptyBox('closet',24,180);wall.boxes=[box];
  const project:ProjectState={walls:[wall],activeWallId:wall.id,activeBoxId:box.id,cornerOwners:{},selectedDoorId:null,doorsLocked:false};
  const result=applyUnitDesign(project,{kind:'layout',wallId:wall.id,boxId:box.id,startCm:0,endCm:180,settings:{modes:['shelves','long'],shelfCount:3,drawerCount:3,drawerPosition:'left',inside:false}});
  assert(result.ok,result.message);
  const actual=result.next.walls[0].boxes[0],converted=legacyTallBoxToAssembly(actual,result.next.walls[0]);
  const resolved=resolveUnit(converted);
  const expectedDrawers=actual.doors.reduce((n,d)=>n+(d.lowerDrawers?.count??0),0);
  assert(expectedDrawers>0);
  assert.equal(resolved.geometries.filter(g=>g.role==='drawer_front').length,expectedDrawers);
  assert(resolved.geometries.some(g=>g.role==='shelf'));
  assert(resolved.geometries.some(g=>g.role==='hanging_rod'));
  assert.equal(resolved.geometries.filter(g=>g.role==='door').length,actual.doors.flatMap(d=>getDoorFrontPanels(actual,d,result.next.walls[0])).filter(p=>p.door.kind==='door'||p.door.kind==='lift').length);
  const shelf=resolved.geometries.find(g=>g.role==='shelf')!;
  assert(findPieceWithRegion(converted.rootRegion,shelf.logicalId));
});
