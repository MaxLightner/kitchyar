import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDoorBrushPreview, computeDoorBrushPreview, createWall, createEmptyBox, getDoorFrontPanels, placeApplianceWithCabinetRules,
  getFreeSpansInBox, getUnitsInBox, eraseDoorWithRule, refitCrossingHingedDoors,
  equalizeDoorsAndFillGaps, deleteApplianceHierarchically,
} from './doorRules';
import { collectCutMasterParts } from './cutMasterIds';
import type { DoorUnit, ProjectState } from './types';

function hinged(id: string, startCm: number, widthCm: number): DoorUnit {
  return { id, kind: 'door', startCm, widthCm, drawerRatios: [] };
}

test('brush and equalization stay inside the two physical units', () => {
  const box = createEmptyBox('base', 0, 100);
  box.unitDividers = [40];
  assert.deepEqual(getFreeSpansInBox(box, []), [{startCm: 0, endCm: 40}, {startCm: 40, endCm: 100}]);
  assert.ok(equalizeDoorsAndFillGaps(box, []).ok);
  assert.deepEqual(box.unitDividers, [40]);
  assert.ok(getUnitsInBox(box, []).every(u => u.doors.length && u.doors.every(d =>
    d.startCm >= u.startCm && d.startCm + d.widthCm <= u.endCm)));
});

test('legacy 50/50 fronts refit to a 40/60 carcass and keep their identities', () => {
  const box = createEmptyBox('base', 0, 100);
  box.unitDividers = [40];
  box.doors = [hinged('a', 0, 50), hinged('b', 50, 50)];
  refitCrossingHingedDoors(box);
  refitCrossingHingedDoors(box);
  assert.deepEqual(box.doors, [hinged('a', 0, 40), hinged('b', 40, 60)]);
});

test('erasing a leaf merges 30+30 inside one bay and respects a separating divider', () => {
  for (const divided of [true, false]) {
    const box = createEmptyBox('base', 0, 60);
    box.unitDividers = divided ? [30] : [];
    box.doors = [hinged('a', 0, 30), hinged('b', 30, 30)];
    eraseDoorWithRule(box, 'b');
    assert.deepEqual(box.doors, [hinged('a', 0, divided ? 30 : 60)]);
  }
});

test('a tall oven reserves its opening at its installed elevation in either placement order', () => {
  for (const ovenFirst of [true, false]) {
    const wall = createWall('wall', 0, 0, 240, 0);
    const tall = createEmptyBox('tall', 0, 60);
    wall.boxes.push(tall);
    const door = hinged('face', 0, 60);
    if (!ovenFirst) tall.doors.push(door);
    const result = placeApplianceWithCabinetRules(wall, [wall], 'builtin-oven', tall, 0, {}, 'hidden', {desiredElevY: 85});
    assert.ok(result.ok);
    if (ovenFirst) tall.doors.push(door);
    assert.deepEqual(tall.doors, [door]);
    const fronts = () => getDoorFrontPanels(tall, door, wall);
    assert.deepEqual(fronts().map(p => [tall.elevY + tall.plinth + p.trimBottom, tall.elevY + tall.height - p.trimTop]), [[tall.plinth, 85], [145, tall.height]]);
    const parts = collectCutMasterParts({ walls: [wall] } as ProjectState).filter(p => p.sourceItemId === door.id);
    assert.equal(new Set(parts.map(p => p.id)).size, 2);
    assert.deepEqual(parts.map(p => p.heightMm), [(85 - tall.plinth)*10 - 4, (tall.height - 145)*10 - 4]);
    result.appliance!.elevY = 95;
    assert.equal(fronts()[0].trimTop, tall.height - 95);
    deleteApplianceHierarchically(wall, result.appliance!.id);
    assert.deepEqual(fronts(), [{ door, trimBottom: 0, trimTop: 0 }]);
  }
});

test('stacked appliances leave their free sections, while an adjacent box keeps its front', () => {
  const wall = createWall('wall', 0, 0, 240, 0);
  const tall = createEmptyBox('tall', 0, 60);
  const upper = createEmptyBox('wall', 0, 60);
  wall.boxes.push(tall, upper);
  wall.appliances.push(
    { id: 'oven', kind: 'builtin-oven', boxId: tall.id, offsetX: 0, width: 60, elevY: 75 },
    { id: 'micro', kind: 'microwave', boxId: tall.id, offsetX: 0, width: 60, elevY: 135 }
  );
  const door = hinged('d', 0, 60);
  assert.deepEqual(getDoorFrontPanels(tall, door, wall).map(p => [p.trimTop, p.trimBottom]),
    [[tall.height - 75, 0], [0, 173 - tall.plinth]]);
  assert.deepEqual(getDoorFrontPanels(upper, door, wall), [{door, trimBottom: 0, trimTop: 0}]);
});

test('the existing door brush edits only the chosen compartment and rejects the oven face', () => {
  const wall = createWall('wall', 0, 0, 240, 0);
  const box = createEmptyBox('tall', 0, 60);
  wall.boxes.push(box);
  wall.appliances.push({id: 'oven', kind: 'builtin-oven', offsetX: 0, width: 60, elevY: 85, boxId: box.id});
  const preview = (elevation: number) => computeDoorBrushPreview(box, 30, 'horizontal', 1, 0, 0, [], 60, {wall, elevation});
  assert.equal(preview(100).ok, false);
  assert.ok(applyDoorBrushPreview(box, 30, preview(45)).ok);
  const saved = JSON.parse(JSON.stringify(box));
  assert.deepEqual(getDoorFrontPanels(saved, saved.doors[0], wall).map(p => p.door.kind), ['drawer', 'door']);
  wall.appliances[0].elevY = 95;
  assert.deepEqual(getDoorFrontPanels(saved, saved.doors[0], wall).map(p => p.door.kind), ['drawer', 'door']);
});
