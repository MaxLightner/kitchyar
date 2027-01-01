import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPieceToRegion,
  applyAlignS,
  applyBoxOrPanelDraw,
  buildPendingDrawGeometries,
  calcMiterAngleDeg,
  classifyDrawGesture,
  createShelfArray,
  deleteDividerAndMerge,
  detectSmartJoineryAndSnap,
  dragUnitCornerSlope,
  moveExtraPanel,
  resizeExtraPanelEdge,
  resolveUnit,
  splitRegion,
  updateUnitStructure,
} from './engine';
import { createPresetUnits } from './presets';

test('wardrobe 120x220 builds real independent structural panels (not hollow box)', () => {
  const wardrobe = createPresetUnits()[0];
  const res = resolveUnit(wardrobe);

  const left = res.cutParts.find((p) => p.logicalId === 'panel_left_side');
  const right = res.cutParts.find((p) => p.logicalId === 'panel_right_side');
  const top = res.cutParts.find((p) => p.logicalId === 'panel_top');
  const bottom = res.cutParts.find((p) => p.logicalId === 'panel_bottom');
  const back = res.cutParts.find((p) => p.logicalId === 'panel_back');

  assert.ok(left && right && top && bottom && back, 'All structural MDF panels must exist in Cut Master');
  assert.equal(top.lengthMm, 1168);
  assert.equal(bottom.lengthMm, 1168);
  assert.equal(left.lengthMm, 2100);
  assert.equal(right.lengthMm, 2100);
});

test('switching joinery between <-> on_top updates dependent cut dimensions accurately', () => {
  const wardrobe = createPresetUnits()[0];
  const onTop = updateUnitStructure(wardrobe, { joinery: 'on_top' });
  const resOnTop = resolveUnit(onTop);

  const top = resOnTop.cutParts.find((p) => p.logicalId === 'panel_top');
  const left = resOnTop.cutParts.find((p) => p.logicalId === 'panel_left_side');

  assert.equal(top?.lengthMm, 1200, 'on_top top panel spans full width 1200mm');
  assert.equal(left?.lengthMm, 2100 - 32, 'on_top side panel subtracts top+bottom thickness (2068mm)');
});

test('resizing unit width updates dependent shelves proportionally while preserving locked split', () => {
  const wardrobe = createPresetUnits()[0];
  const baseRes = resolveUnit(wardrobe);
  const rightBase = baseRes.regions.find((r) => r.id === 'reg_right')!;
  const leftBotBase = baseRes.regions.find((r) => r.id === 'reg_left_bot')!;

  const widened = updateUnitStructure(wardrobe, { widthMm: 1600 });
  const wideRes = resolveUnit(widened);
  const rightWide = wideRes.regions.find((r) => r.id === 'reg_right')!;
  const leftBotWide = wideRes.regions.find((r) => r.id === 'reg_left_bot')!;

  assert.ok(rightWide.widthMm > rightBase.widthMm, 'Auto region expands with unit width');
  assert.equal(leftBotWide.heightMm, leftBotBase.heightMm, 'Locked horizontal split height stays unchanged');

  const shelfCut = wideRes.cutParts.find((p) => p.logicalId === 'pc_sh_1');
  assert.equal(shelfCut?.lengthMm, rightWide.widthMm, 'Shelf cut length strictly matches host region width');
});

test('thick 5cm shelf recipe emits real multi-part skins, fascia strip, and core battens', () => {
  const island = createPresetUnits().find((u) => u.id === 'unit_island_240')!;
  const res = resolveUnit(island);

  const thickParts = res.cutParts.filter((p) => p.logicalId === 'isl_sh_thick');
  assert.ok(thickParts.length >= 3, '5cm thick panel must expand into skins, fascia, and core battens');
  assert.ok(
    thickParts.every((p) => p.thicknessMm <= 18),
    'Must NEVER emit a fake solid 50mm MDF sheet',
  );
  const skins = thickParts.find((p) => p.role === 'thick_skin');
  const fascia = thickParts.find((p) => p.role === 'thick_strip');
  assert.equal(skins?.qty, 2);
  assert.equal(fascia?.widthMm, 50);
});

test('unconfirmed arch niche is marked conceptual with workshop bending warning', () => {
  const vitrine = createPresetUnits().find((u) => u.id === 'unit_vitrine_90')!;
  const res = resolveUnit(vitrine);

  const archCut = res.cutParts.find((p) => p.role === 'arch_preview');
  assert.equal(archCut?.isConceptual, true);
  assert.ok(res.warnings.some((w) => w.shortFa.includes('قوس')));
});

test('nested split, shelf addition, array distribution, align S, and safe divider merge', () => {
  let u = createPresetUnits().find((p) => p.id === 'unit_shelf_160')!;
  const sp = splitRegion(u, 'sh_root', 'vertical', 0.5, true);
  u = sp.nextUnit;
  assert.ok(sp.newDividerId);

  const rAfterSplit = resolveUnit(u);
  const leaves = rAfterSplit.regions.filter((r) => r.isLeaf);
  assert.equal(leaves.length, 2);

  const added = addPieceToRegion(u, leaves[1].id, 'shelf', 400);
  u = added.nextUnit;
  assert.ok(added.pieceId);

  u = createShelfArray(u, added.pieceId!, 3);
  const rArr = resolveUnit(u);
  const arrPieces = rArr.cutParts.filter(
    (p) => p.role === 'shelf' && p.logicalId !== 'sh_p1' && p.logicalId !== 'sh_p2' && p.logicalId !== 'sh_p3',
  );
  assert.equal(arrPieces.length, 3, 'Array should create 3 evenly spaced shelves');

  u = applyAlignS(u, added.pieceId!, 600);
  const alignedGeom = resolveUnit(u).geometries.find((g) => g.logicalId === added.pieceId);
  assert.ok(alignedGeom && Math.abs(alignedGeom.cy - 608) < 2);

  const beforeCount = resolveUnit(u).cutParts.filter((p) => p.role === 'shelf').length;
  const merged = deleteDividerAndMerge(u, sp.newDividerId!);
  const afterRes = resolveUnit(merged.nextUnit);
  const afterCount = afterRes.cutParts.filter((p) => p.role === 'shelf').length;
  assert.equal(afterCount, beforeCount, 'Deleting divider must preserve contained shelves safely');
});

test('smart draw gesture classifier distinguishes panel vs 4-panel box', () => {
  assert.equal(classifyDrawGesture(500, 12, 10), 'panel');
  assert.equal(classifyDrawGesture(15, 600, 10), 'panel');
  assert.equal(classifyDrawGesture(400, 400, 10), 'box');

  const u = createPresetUnits()[0];
  const withBox = applyBoxOrPanelDraw(u, 100, 100, 500, 500, 'box');
  assert.equal(withBox.structure.extraPanels.length, 4, 'Box draw creates 4 independent MDF panels');
});

test('panel draw locks strictly orthographic, never shrinks outside unit, and detects smart joinery', () => {
  const u = createPresetUnits()[0]; // 1200 x 2200
  const res = resolveUnit(u);

  // Slightly diagonal drag forced as panel MUST lock strictly horizontal (endY === startY)
  const op = detectSmartJoineryAndSnap(res, -150, 900, 1450, 980, 'panel', 'single');
  assert.equal(op.kind, 'panel');
  assert.equal(op.orientation, 'horizontal');
  assert.equal(op.endYmm, op.startYmm, 'Drawn panel must NEVER tilt or slope');
  assert.equal(op.startXmm, -150, 'Start X must NOT clamp/shrink to 0');
  assert.equal(op.endXmm, 1450, 'End X must NOT clamp/shrink to widthMm');
  assert.equal(op.joinery, 'on_top', 'Overshooting horizontal panel detects on_top joinery');

  // Preview geometries match committed panel width exactly
  const preview = buildPendingDrawGeometries(u, op);
  assert.equal(preview.length, 1);
  assert.equal(preview[0].sx, 1600);
  assert.equal(preview[0].isPreview, true);

  const committed = applyBoxOrPanelDraw(u, op);
  assert.equal(committed.structure.extraPanels[0].widthMm, 1600);

  // Horizontal panel snapped inside right cavity inner faces detects 'between'
  const rightReg = res.regions.find((r) => r.id === 'reg_right')!;
  const innerOp = detectSmartJoineryAndSnap(res, rightReg.x0 + 8, 1200, rightReg.x1 - 8, 1210, 'panel', 'single');
  assert.equal(innerOp.joinery, 'between', 'Inner cavity span detects between joinery');
});

test('dual corner slope dragging updates real miter angle, sides, and sloped divider heights', () => {
  let u = createPresetUnits()[0];
  u = dragUnitCornerSlope(u, 'top_right', 1980); // 220mm drop
  const resR = resolveUnit(u);
  const topR = resR.cutParts.find((p) => p.logicalId === 'panel_top');
  const rightR = resR.cutParts.find((p) => p.logicalId === 'panel_right_side');
  assert.ok(topR && topR.lengthMm > 1168, 'Sloped top length uses hypotenuse');
  assert.equal(rightR?.lengthMm, 2100 - 220);
  assert.ok(calcMiterAngleDeg(1200, 220) < 45, 'Miter angle updates to real slope angle');

  // Also test top_left corner drag independently
  u = dragUnitCornerSlope(u, 'top_left', 2050); // 150mm drop
  const resLR = resolveUnit(u);
  const leftL = resLR.cutParts.find((p) => p.logicalId === 'panel_left_side');
  const topGeom = resLR.geometries.find((g) => g.logicalId === 'panel_top');
  assert.equal(leftL?.lengthMm, 2100 - 150);
  assert.equal(topGeom?.slopeLeftDeltaMm, 150);
  assert.equal(topGeom?.slopeRightDeltaMm, 220);
});

test('extra panel move and single-edge resize keep opposite edge anchored', () => {
  let u = createPresetUnits()[0];
  u = applyBoxOrPanelDraw(u, 200, 600, 800, 600, 'panel');
  const id = u.structure.extraPanels[0].id;
  u = resizeExtraPanelEdge(u, id, 'right', 1050);
  const ep1 = u.structure.extraPanels[0];
  assert.equal(ep1.widthMm, 850, 'Right edge resize expands width from 600 to 850');
  assert.equal(ep1.xMm - ep1.widthMm / 2, 200, 'Left edge remains anchored at 200');

  u = moveExtraPanel(u, id, 700, 950);
  const ep2 = u.structure.extraPanels[0];
  assert.equal(ep2.xMm, 700);
  assert.equal(ep2.yMm, 950);
  assert.equal(ep2.widthMm, 850, 'Move preserves panel dimensions');
});

test('open shelf 160cm triggers span sag warning for single 16mm shelf', () => {
  const shelf = createPresetUnits().find((u) => u.id === 'unit_shelf_160')!;
  const res = resolveUnit(shelf);
  assert.ok(res.warnings.some((w) => w.id.startsWith('sag_')));
});
