import test from 'node:test';
import assert from 'node:assert/strict';
import { fridgeFrontCm, fridgeDepthCm, alignAboveFridge } from './fridgePlacement';
import type { CabinetBox, Wall } from './types';

const fridge = (model: CabinetBox['fridgeModel'] = 'fridge-sbs-homebar', framed = true): CabinetBox => ({
  id: 'f1', name: 'یخچال', type: 'fridge', fridgeModel: model,
  hasFridgeFrame: framed, offsetX: 0, elevY: 0, width: 107,
  height: framed ? 190 : 185, depth: 60, plinth: 0, countertopCm: 0,
  doors: [], shelves: [], handles: [], unitDividers: [],
});
const upper = (start: number): CabinetBox => ({
  id: 'top', name: 'بالای یخچال', type: 'wall-deep',
  linkedToBoxId: 'f1', offsetX: 0, elevY: start, width: 107,
  height: 265 - start, depth: 60, plinth: 0, countertopCm: 0,
  doors: [{ id: 'd1', startCm: 0, widthCm: 107, kind: 'lift', drawerRatios: [] }],
  shelves: [], handles: [], unitDividers: [],
});
const wall = (boxes: CabinetBox[]): Wall => ({
  id: 'w', name: 'W', length: 400, height: 265,
  start: { x: 0, y: 0 }, end: { x: 400, y: 0 },
  boxes, appliances: [], openings: [],
}) as unknown as Wall;

test('fridge body uses physical model depth and stands ahead of 60cm cabinet frame', () => {
  assert.equal(fridgeDepthCm('fridge-sbs-homebar'), 70);
  assert.equal(fridgeDepthCm('fridge-instaview-black'), 74);
  assert.equal(fridgeFrontCm('fridge-sbs-homebar', 60), 78);
  assert.equal(fridgeFrontCm('fridge-instaview-black', 60), 78);
  assert.equal(fridgeFrontCm('fridge-topfreezer-steel', 80), 98);
});

test('linked upper above standard framed fridge has exactly 10cm gap, preserving top', () => {
  const f = fridge();
  const over = upper(228);
  const scene = wall([f, over]);
  alignAboveFridge(scene, f);
  assert.equal(over.elevY, 195);
  assert.equal(over.height, 70);
  assert.equal(over.elevY - 185, 10);
});
test('short refrigerator model lifts upper clearance to exactly 10cm', () => {
  const f = fridge('fridge-topfreezer-steel', true);
  const over = upper(230);
  alignAboveFridge(wall([f, over]), f);
  assert.equal(over.elevY, 180);
  assert.equal(over.elevY - 170, 10);
});
test('unframed fridge and independent upper cabinets stay distinct', () => {
  const f = fridge('fridge-combi-white', false);
  const linked = upper(215);
  const unrelated = upper(230);
  unrelated.id = 'independent';
  unrelated.linkedToBoxId = undefined;
  const w = wall([f, linked, unrelated]);
  alignAboveFridge(w, f);
  assert.equal(linked.elevY - 185, 10);
  assert.equal(unrelated.elevY, 230);
});

test('all three refrigerator models have 10cm clearance despite old cabinet positions',()=>{for(const model of ['fridge-sbs-homebar','fridge-twin-steel','fridge-combi-white'] as const){const f=fridge(model),over=upper(238);alignAboveFridge(wall([f,over]),f);assert.equal(over.elevY,195);assert.equal(f.height,195);}});

test('physical fridge fitting matches catalog envelope even when original model aspect ratio differs',async()=>{
 const THREE=await import('three');
 const {fitAppliance}=await import('./applianceModels');
 for(const sign of [1,-1]){
  const model=new THREE.Group();
  const box=new THREE.Mesh(new THREE.BoxGeometry(1.4,2,1));
  box.position.y=1;model.add(box);
  const fitted=fitAppliance(model,{w:.95,h:1.85,d:.70},sign,'floor','physical');
  const bounds=new THREE.Box3().setFromObject(fitted);
  assert.ok(Math.abs(bounds.max.y-1.85)<1e-6);
  assert.ok(Math.abs(bounds.min.y)<1e-6);
  assert.ok(Math.abs(1.95-bounds.max.y-.10)<1e-6);
 }
});
