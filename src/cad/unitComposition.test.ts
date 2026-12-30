import test from 'node:test';
import assert from 'node:assert/strict';
import {createEmptyBox,createWall} from './doorRules';
import {applyUnitDesign} from './wardrobeDesign';
import {initializeProjectUnits,synchronizeLiveUnitLayouts} from './liveUnitLayout';
import {compositionEditor,invalidUnitCompositionChange} from './unitCompositionDesign';
import {buildUnitCarcasses} from './unitManufacturing';
import {collectCutMasterParts} from './cutMasterIds';
import {planSmartDetails} from './smartDetailPlanning';
import {resolveUnitComposition,splitUnitCell,unitPanelArray} from './unitComposition';
import type {ProjectState} from './types';

function room() {
  const wall=createWall('دیوار',0,0,620,0,1,300);
  const walls=[wall,createWall('شرق',620,0,620,620,1,300),
    createWall('جنوب',620,620,0,620,1,300),createWall('غرب',0,620,0,0,1,300)];
  return {walls,cornerOwners:{},activeWallId:wall.id,activeBoxId:null,selectedDoorId:null,doorsLocked:false} as ProjectState;
}

test('nested compartments resolve real blanks and fixed and relative positions use the same host faces',()=>{
  const bounds={left:0,right:100,bottom:0,top:90,back:0,front:50};
  const root=splitUnitCell('shelf','horizontal',.4,'boxed',{},splitUnitCell('divider','vertical',.65,'doubled'));
  root.split!.offsetCm=34;
  const fit=resolveUnitComposition(root,bounds);
  assert.ok(fit.ok);
  assert.equal(fit.cells.length,3);
  assert.equal(fit.parts.length,6);
  assert.equal(fit.panels[0].position,34);
  const resized=resolveUnitComposition(root,{...bounds,right:120,top:100});
  assert.ok(resized.ok);
  assert.deepEqual(resized.panels.map(p=>p.position),[34,78]);
  const array=resolveUnitComposition(unitPanelArray(bounds,'horizontal',3,'board',i=>String(i)),bounds);
  assert.ok(array.ok);
  const spacings=array.cells.map(c=>c.bounds.top-c.bounds.bottom);
  assert.ok(spacings.every(n=>Math.abs(n-spacings[0])<.01));
  assert.equal(resolveUnitComposition(root,{...bounds,top:35}).ok,false);
});

test('the project keeps an editable composition with one set of physical blanks and rejects incompatible resize',()=>{
  const p=room(), wall=p.walls[0], box=createEmptyBox('base',50,60);
  wall.boxes=[box];
  initializeProjectUnits(p);
  const add=applyUnitDesign(p,{kind:'composition',wallId:wall.id,boxId:box.id,startCm:0,endCm:60,
    edit:{kind:'split',cell:'root',axis:'horizontal',ratio:.52,build:'boxed'}});
  assert.ok(add.ok,add.message);
  assert.equal(box.unitCompositions,undefined);
  synchronizeLiveUnitLayouts(p,add.next,p);
  assert.equal(invalidUnitCompositionChange(p,add.next),undefined);
  const restored=initializeProjectUnits(JSON.parse(JSON.stringify(add.next)));
  const w=restored.walls[0], b=w.boxes[0];
  const materials=buildUnitCarcasses(b,w).flatMap(c=>c.parts).filter(p=>p.id.startsWith('assembly:'));
  const cut=collectCutMasterParts(restored).filter(p=>p.sourceItemId?.startsWith('assembly:'));
  assert.equal(materials.length,4);
  assert.equal(cut.length,4);
  assert.deepEqual(new Set(cut.map(p=>p.sourceItemId)),new Set(materials.map(p=>p.id)));
  const panel=compositionEditor(restored,w,b,30)?.resolved.panels[0];
  assert.ok(panel);
  const moved=applyUnitDesign(restored,{kind:'composition',wallId:w.id,boxId:b.id,startCm:0,endCm:60,
    edit:{kind:'move',panelId:panel.panel.id,ratio:.6,offsetCm:42}});
  assert.ok(moved.ok,moved.message);
  const reduced=structuredClone(moved.next);
  reduced.walls[0].boxes[0].height=29;
  assert.ok(invalidUnitCompositionChange(moved.next,reduced));
});

test('wardrobe uses the same panel placement and an existing shelf retains its identity when moved',()=>{
  const p=room(), wall=p.walls[0];
  const result=applyUnitDesign(p,{kind:'create-workshop-box',wallId:wall.id,boxType:'closet',startCm:70,widthCm:100});
  assert.ok(result.ok,result.message);
  const w=result.next.walls[0], b=w.boxes[0];
  const lay=applyUnitDesign(result.next,{kind:'layout',wallId:w.id,boxId:b.id,startCm:0,endCm:b.width,
    settings:{modes:['shelves'],drawerCount:0,shelfCount:2,split:'single'}});
  assert.ok(lay.ok,lay.message);
  const configured=lay.next.walls[0].boxes[0],shelf=configured.shelves[0];
  assert.ok(shelf?.id);
  const changed=applyUnitDesign(lay.next,{kind:'composition',wallId:w.id,boxId:b.id,startCm:shelf.startCm,endCm:shelf.endCm,
    edit:{kind:'wardrobe-shelf',shelfId:shelf.id,heightCm:45}});
  assert.ok(changed.ok,changed.message);
  assert.notEqual(changed.next.walls[0].boxes[0].shelves.find(s=>s.id===shelf.id)?.yRatio,shelf.yRatio);
});

test('smart detail generates an editable open composition for decor, island and peninsula without changing the source',()=>{
  for(const category of ['display','island','peninsula'] as const){
    const p=room(),wall=p.walls[0];
    const kind=category==='display'?'tall':'base';
    const box=createEmptyBox(kind,90,category==='display'?60:150);
    box.smartGenerated=true;
    wall.boxes=[box];
    initializeProjectUnits(p);
    const r=planSmartDetails(p,{mode:category==='display'?'none':category,decor:true,cornerMode:'none',
      island:{x:320,y:310,length:180,vertical:false},peninsula:{wallId:wall.id,side:'right',length:150}},undefined);
    const composition=r.next.walls.flatMap(w=>w.boxes.map(b=>({b,w}))).find(({w,b})=>
      b.unitCompositions?.some(c=>c.layout.split) && (category==='display'?!w.island:!!w.island?.edgeModule));
    assert.ok(composition, category+': '+r.warnings.join(' '));
    assert.ok(buildUnitCarcasses(composition.b,composition.w).flatMap(c=>c.parts).some(part=>part.id.startsWith('assembly:')));
    assert.equal(p.walls[0].boxes.length,1);
    assert.equal(p.walls[0].boxes[0].unitCompositions,undefined);
  }
});
