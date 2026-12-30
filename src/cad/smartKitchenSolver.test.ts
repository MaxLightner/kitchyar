import assert from 'node:assert/strict';
import test from 'node:test';
import { createEmptyBox, createWall, getBoxEquipmentFrontSpan, getWallTopAlignmentCm, placeFridgeOnWall, placeApplianceWithCabinetRules } from './doorRules';
import { applySmartKitchenDesign } from './smartKitchenSolver';
import { getCornerBlockedZonesForWall } from './cornerLogic';
import { initializeProjectUnits } from './liveUnitLayout';
import { resolveCabinetPlacement } from './cabinetPlacement';
import { ProjectState } from './types';
import { generateKitchenShell, recommendedSmartEquipment } from './smartKitchenShell';

test('automatic equipment recommendations respect actual length and large kitchens reserve larger tall runs',()=>{
  const compact=makeProject([createWall('short',0,0,280,0)]);
  assert.ok(!recommendedSmartEquipment(compact).includes('microwave'));
  const long=makeProject([createWall('long',0,0,900,0)]);
  const suggested=recommendedSmartEquipment(long);assert.ok(suggested.includes('microwave'));
  generateKitchenShell(long,{equipment:suggested});
  const tall=long.walls[0].boxes.find(b=>b.type==='tall');assert.ok(tall&&tall.width>=120&&tall.height===220);
  assert.ok(long.walls[0].appliances.some(a=>a.kind==='sink'));
  assert.ok(long.walls[0].appliances.some(a=>a.kind==='gas'));
});

function makeProject(walls = [createWall('دیوار ۱', 0, 0, 300, 0, 1)]): ProjectState {
  return {
    walls,
    cornerOwners: {},
    activeWallId: walls[0]?.id || null,
    activeBoxId: null,
    selectedDoorId: null,
    doorsLocked: false,
    designStyle: 'modern',
    cabinetFinish: 'warm-white',
    backsplashFinish: 'calacatta-marble',
    countertopFinish: 'dark-quartz',
  };
}

test('applySmartKitchenDesign fills empty base + wall boxes with balanced doors, sink/gas bays, and handles', () => {
  const w = createWall('دیوار ۱', 0, 0, 300, 0, 1);
  const base = createEmptyBox('base', 0, 300);
  const wallCab = createEmptyBox('wall', 0, 300);
  w.boxes.push(base, wallCab);
  w.appliances.push(
    { id: 'app_sink', kind: 'sink', boxId: base.id, offsetX: 20, width: 90, sinkModel: 'steel-2' },
    { id: 'app_gas', kind: 'gas', boxId: base.id, offsetX: 160, width: 80, hoodKind: 'chimney' }
  );

  const proj = makeProject([w]);
  const res = applySmartKitchenDesign(proj);

  assert.ok(res.placedDoors >= 4, 'Should create sink double doors, gas drawer, and filler doors');
  assert.ok(res.placedHandles >= 4, 'Should install symmetrical handles');

  const outWall = res.next.walls[0];
  const outBase = outWall.boxes.find((b) => b.type === 'base')!;
  const outUpper = outWall.boxes.find((b) => b.type === 'wall')!;

  // Gas span has drawer
  const gasDrawer = outBase.doors.find((d) => d.kind === 'drawer');
  assert.ok(gasDrawer, 'Gas bay must receive multi-tier drawer unit');
  assert.equal(gasDrawer.startCm, 160);

  // Dead <30cm left sliver (0..20cm) is eliminated by nudging sink flush to 0..90cm
  const outSink = outWall.appliances.find((a) => a.id === 'app_sink')!;
  assert.equal(outSink.offsetX, 0, 'Smart solver nudges sink to eliminate <30cm dead sliver');

  // Sink bay on upper cabinet should have dish-rack lift door, gas chimney span stays empty
  const sinkLift = outUpper.doors.find(
    (d) =>
      d.kind === 'lift' &&
      d.startCm <= outSink.offsetX + 5 &&
      d.startCm + d.widthCm >= outSink.offsetX + outSink.width - 5
  );
  assert.ok(sinkLift, 'Wall cabinet above sink should get dish-rack lift door');

  const overlapsGasHood = outUpper.doors.some(
    (d) => d.startCm + d.widthCm > 162 && d.startCm < 238
  );
  assert.equal(overlapsGasHood, false, 'Chimney hood zone above gas must stay clear of doors');

  // Doors never overlap one another
  const sortedBaseDoors = [...outBase.doors].sort((a, b) => a.startCm - b.startCm);
  for (let i = 1; i < sortedBaseDoors.length; i++) {
    assert.ok(
      sortedBaseDoors[i].startCm >= sortedBaseDoors[i - 1].startCm + sortedBaseDoors[i - 1].widthCm - 0.2,
      'Base doors must not overlap'
    );
  }
});

test('applySmartKitchenDesign respects neoclassic style and corner blocked zones', () => {
  const wA = createWall('دیوار ۱', 0, 0, 240, 0, 1);
  const wB = createWall('دیوار ۲', 240, 0, 240, 220, 1);
  wA.boxes.push(createEmptyBox('base', 0, 240));
  wB.boxes.push(createEmptyBox('base', 62, 158));

  const proj = makeProject([wA, wB]);
  proj.designStyle = 'neoclassic';
  proj.cornerOwners = { corner_1: wA.id };

  const res = applySmartKitchenDesign(proj);
  const allDoors = res.next.walls.flatMap((w) => w.boxes.flatMap((b) => b.doors));
  const allHandles = res.next.walls.flatMap((w) => w.boxes.flatMap((b) => b.handles));

  assert.ok(allDoors.length >= 4);
  assert.ok(allDoors.every((d) => d.doorStyle === 'cnc'), 'Neoclassic smart design uses CNC doors');
  assert.ok(allHandles.every((h) => h.style === 'knob'), 'Neoclassic smart design uses knob handles');
});

test('applySmartKitchenDesign gracefully handles empty kitchen', () => {
  const res = applySmartKitchenDesign(makeProject([]));
  assert.equal(res.placedDoors, 0);
  assert.equal(res.placedHandles, 0);
});

test('applySmartKitchenDesign splits 75cm lift doors <=60cm, shelves wall/base units cleanly, and keeps upper doors from shrinking', () => {
  const w = createWall('دیوار ۱', 0, 0, 260, 0, 1);
  const base = createEmptyBox('base', 0, 260);
  base.doors = [
    { id: 'b1', startCm: 0, widthCm: 45, kind: 'door', drawerRatios: [] },
    { id: 'b2', startCm: 45, widthCm: 45, kind: 'door', drawerRatios: [] },
    { id: 'b3', startCm: 90, widthCm: 35, kind: 'door', drawerRatios: [] },
    { id: 'b4', startCm: 125, widthCm: 35, kind: 'door', drawerRatios: [] },
    { id: 'b5', startCm: 160, widthCm: 100, kind: 'drawer', drawerRatios: [0.33, 0.67] },
  ];
  const wallCab = createEmptyBox('wall', 0, 260); wallCab.height=75; // Explicit historical 75cm test fixture
  w.boxes.push(base, wallCab);
  w.appliances.push({ id: 's1', kind: 'sink', boxId: base.id, offsetX: 0, width: 90, sinkModel: 'steel-2' });

  const res = applySmartKitchenDesign(makeProject([w]));
  const outWall = res.next.walls[0];
  const outBase = outWall.boxes.find((b) => b.type === 'base')!;
  const outUpper = outWall.boxes.find((b) => b.type === 'wall')!;

  // Over-sink lift door splits into 2 horizontal leaves (each 37.5cm <= 60cm) + 1 shelf at 0.5
  const sinkLift = outUpper.doors.find((d) => d.kind === 'lift')!;
  assert.ok(sinkLift);
  assert.deepEqual(sinkLift.drawerRatios, [0.5]);
  const liftShelf = outUpper.shelves.find(
    (sh) => sh.startCm <= 2 && sh.endCm >= 88 && Math.abs(sh.yRatio - 0.5) < 0.02
  );
  assert.ok(liftShelf, 'Over-sink lift bay must have a shelf aligned at 0.5 seam');

  // Remaining vertical wall bay [90..260] (170cm) gets 3-4 balanced wide doors (~42.5-56.7cm), NOT chopped to 35cm base seams
  const rightUpperDoors = outUpper.doors.filter((d) => d.startCm >= 89);
  assert.ok(rightUpperDoors.every((d) => d.widthCm >= 40), 'Upper doors must not shrink to 35cm base seams');
  const vertWallShelves = outUpper.shelves.filter((sh) => sh.startCm >= 89);
  assert.equal(vertWallShelves.length, 4, 'Two 75cm vertical wall units should each receive 2 internal shelves');

  // Sink base [0..90] & drawer [160..260] have NO shelves; regular base hinged [90..160] gets 1 middle shelf
  const sinkBaseShelves = outBase.shelves.filter((sh) => sh.startCm < 88);
  assert.equal(sinkBaseShelves.length, 0, 'Under-sink base unit must NOT get internal shelves');
  const drawerShelves = outBase.shelves.filter((sh) => sh.endCm > 162);
  assert.equal(drawerShelves.length, 0, 'Drawer unit must NOT get internal shelves');
  const regBaseShelves = outBase.shelves.filter((sh) => sh.startCm >= 89 && sh.endCm <= 161);
  assert.equal(regBaseShelves.length, 1, 'Regular base hinged unit should get 1 middle shelf');
  assert.ok(Math.abs(regBaseShelves[0].yRatio - 0.5) < 0.02);
});


test('tall and fridge upper follow regular or stepped upper top, not unrelated tall or fridge bodies',()=>{
  const w=createWall('A',0,0,600,0,1,320);
  const upper=createEmptyBox('wall',200,250);upper.height=90;
  const tall=createEmptyBox('tall',450,100);tall.height=300;
  w.boxes=[upper,tall];
  assert.equal(getWallTopAlignmentCm(w,[w]),240);
  assert.equal(placeFridgeOnWall(w,[w],'fridge-sbs-homebar',0,{}).ok,true);
  const f=w.boxes.find(b=>b.type==='fridge')!,over=w.boxes.find(b=>b.linkedToBoxId===f.id)!;
  assert.equal(over.elevY,195);
  assert.equal(over.elevY+over.height,240);
  const normal=createWall('default',0,0,400,0,1,320);
  assert.ok(placeFridgeOnWall(normal,[normal],'fridge-sbs-homebar',0,{}).ok);
  const normalUpper=normal.boxes.find(b=>b.linkedToBoxId)!;
  assert.equal(normalUpper.elevY+normalUpper.height,220);
  assert.equal(normalUpper.height,25);
  const next=makeProject([createWall('long',0,0,900,0)]);
  generateKitchenShell(next,{equipment:['fridge','sink','gas','builtin-oven'],stepped:true});
  const boxes=next.walls[0].boxes;
  assert.equal(boxes.find(b=>b.type==='tall')?.height,250);
  const above=boxes.find(b=>b.linkedToBoxId)!;
  assert.equal(above.elevY+above.height,250);
});

test('smart L kitchen retains a real accessible corner with equipment outside access zone',()=>{
  const a=createWall('A',0,0,400,0,1,320),b=createWall('B',400,0,400,320,1,320);
  const p=makeProject([a,b]);
  const result=applySmartKitchenDesign(p,{equipment:['fridge','sink','gas','washing','dishwasher']}).next;
  const corners=result.walls.flatMap(w=>w.boxes.filter(b=>b.type==='base').flatMap(b=>b.units??[])).filter(u=>u.kind==='corner');
  assert.ok(corners.some(u=>u.corner&&u.frontIds.length>0),'A lower corner needs an accessible manufactured unit');
  assert.ok(result.walls.some(w=>w.boxes.filter(b=>b.type==='base').some(b=>b.units?.some(u=>u.kind==='corner-void'))));
});

test('manual adjacent live rows create a real corner; equipment insertion cannot erase access',()=>{
  const a=createWall('A',0,0,300,0,1,320),b=createWall('B',300,0,300,300,1,320);
  const p=makeProject([a,b]),first=createEmptyBox('base',0,300);
  first.liveUnitLayout=true;a.boxes=[first];
  const placement=resolveCabinetPlacement(p,[{wallId:b.id,startCm:0,widthCm:300}],'base');
  p.cornerOwners=placement.owners;
  const second=createEmptyBox('base',placement.segments[0].startCm,placement.segments[0].widthCm);second.liveUnitLayout=true;b.boxes=[second];
  initializeProjectUnits(p);
  const cornerWall=p.walls.find(w=>w.boxes.some(box=>box.units?.some(u=>u.kind==='corner'&&u.corner)))!;
  assert.ok(cornerWall);
  const cornerBox=cornerWall.boxes[0],zones=getCornerBlockedZonesForWall(cornerWall,p.walls,p.cornerOwners);
  const span=getBoxEquipmentFrontSpan(cornerBox,zones);
  const r=placeApplianceWithCabinetRules(cornerWall,p.walls,'washing',cornerBox,cornerBox.width-60,p.cornerOwners,'chimney');
  assert.ok(r.ok&&r.appliance);
  assert.ok(r.appliance.offsetX>=cornerBox.offsetX+span.startCm-.05);
  assert.ok(r.appliance.offsetX+r.appliance.width<=cornerBox.offsetX+span.endCm+.05);
});

// Regression: prefer untouched sink deck when normal appliance space exists.
test('automatic design reserves full sink deck and never overlaps bowl; compact fallback is tray-only',async()=>{
 const {overlapsSinkDeck,sinkMachineConflict}=await import('./sinkGeometry');
 for(const width of [270,620]){
  const w=createWall('A',0,0,width,0),b=createEmptyBox('base',0,width);b.liveUnitLayout=true;w.boxes=[b];
  w.appliances=[{id:'sink',kind:'sink',boxId:b.id,offsetX:80,width:106,sinkModel:'steel-tray-right'}];
  const p=makeProject([w]);initializeProjectUnits(p);
  const result=applySmartKitchenDesign(p,{equipment:['washing'],compactFallback:true}).next;
  const wall=result.walls[0],sink=wall.appliances.find(a=>a.kind==='sink')!,machine=wall.appliances.find(a=>a.kind==='washing')!;
  assert.ok(machine);assert.equal(sinkMachineConflict(machine,sink,wall),false);
  assert.equal(overlapsSinkDeck(machine,sink),false);
 }
 // No full-deck space on either side: a tray-backed machine is legal.
 const w=createWall('compact',0,0,125,0),b=createEmptyBox('base',0,125);b.liveUnitLayout=true;w.boxes=[b];
 w.appliances=[{id:'sink',kind:'sink',boxId:b.id,offsetX:0,width:106,sinkModel:'steel-tray-right'}];
 const result=applySmartKitchenDesign(makeProject([w]),{equipment:['washing'],compactFallback:true}).next;
 const wall=result.walls[0],sink=wall.appliances.find(a=>a.kind==='sink')!,machine=wall.appliances.find(a=>a.kind==='washing');
 assert.ok(machine,'Compact layout must use the tray when the independent opening cannot fit');assert.equal(sinkMachineConflict(machine,sink,wall),false);assert.ok(overlapsSinkDeck(machine,sink));
});
test('style-aware smart shell varies tall storage, finish, hood and top height before layout',async()=>{
 const {KITCHEN_STYLE_PRESETS}=await import('./stylePresets');
 const preset=(id:string)=>KITCHEN_STYLE_PRESETS.find(x=>x.id===id)!;
 const options={equipment:['fridge','sink','gas','washing'] as const};
 const make=()=>makeProject([createWall('long',0,0,900,0,1,280)]);
 const linear=applySmartKitchenDesign(make(),{...options,stylePreset:preset('modern-oak')}).next;
 const integrated=applySmartKitchenDesign(make(),{...options,stylePreset:preset('graphite'),upperToCeiling:true}).next;
 const tall=(p:ProjectState)=>p.walls.flatMap(w=>w.boxes.filter(b=>b.type==='tall')).reduce((n,b)=>n+b.width,0);
 assert.ok(tall(integrated)>tall(linear));
 assert.equal(integrated.cabinetFinish,'charcoal');
 assert.ok(integrated.walls[0].appliances.filter(a=>a.kind==='gas').every(a=>a.hoodKind==='hidden'));
 assert.ok(integrated.walls[0].boxes.some(b=>b.type==='wall'&&b.elevY+b.height===280));
 assert.ok(integrated.walls[0].boxes.filter(b=>b.type!=='fridge').flatMap(b=>b.handles).every(h=>h.style==='handleless'));
});
test('new construction dimensions separate body, kick, countertop and upper clearance',()=>{
 const w=createWall('default',0,0,500,0),base=createEmptyBox('base',0,300),upper=createEmptyBox('wall',0,300);
 assert.equal(w.height,300);assert.equal(base.height-base.plinth-base.countertopCm,75);
 assert.equal(base.plinth,10);assert.equal(base.countertopCm,5);assert.equal(upper.height,70);assert.equal(upper.elevY-base.height,60);
});

test('smart shell creates an upper hood bay and separates cooktop from fridge',()=>{
 const p=makeProject([createWall('long',0,0,850,0)]);const next=applySmartKitchenDesign(p,{equipment:['fridge','gas','sink']}).next;const w=next.walls[0],gas=w.appliances.find(a=>a.kind==='gas'),fridge=w.boxes.find(b=>b.type==='fridge');assert.ok(gas&&fridge);assert.ok(gas.offsetX>=fridge.offsetX+fridge.width+39.9||gas.offsetX+gas.width<=fridge.offsetX-39.9);assert.ok(w.boxes.some(b=>b.units?.some(u=>['hood','hood-hidden'].includes(u.kind)&&u.applianceIds.includes(gas.id))));
});

test('shaker glass reference assigns grid glass to selected upper display fronts only',async()=>{
 const {getResearchStylePreset}=await import('./researchStyleRecipes');const preset=getResearchStylePreset('ChikaNeo2')!;assert.equal(preset.displayGlassStyle,'glass-grid');const p=makeProject([createWall('long',0,0,850,0)]);const next=applySmartKitchenDesign(p,{equipment:['fridge','sink','gas'],stylePreset:preset}).next;const doors=next.walls.flatMap(w=>w.boxes.flatMap(b=>b.doors));assert.ok(doors.some(d=>d.doorStyle==='glass-grid'));assert.ok(doors.some(d=>d.doorStyle==='shaker'));
});

test('revision duplicates the full kitchen by default and optionally removes equipment without changing source',async()=>{
 const {createProjectRecord,createRevisionRecord}=await import('./projectStorage');const source=createProjectRecord('test','3d');
 source.state=applySmartKitchenDesign(makeProject([createWall('long',0,0,800,0)]),{equipment:['fridge','gas','sink']}).next;
 const rev=createRevisionRecord(source,[source],'3d',{walls:true,equipment:true});
 assert.deepEqual(rev.state.walls,source.state.walls);assert.notEqual(rev.state.walls,source.state.walls);assert.equal(rev.revision,2);
 const noEquip=createRevisionRecord(source,[source],'3d',{walls:true,equipment:false});
 assert.ok(noEquip.state.walls[0].boxes.some(b=>b.type==='base'));assert.equal(noEquip.state.walls[0].appliances.length,0);assert.ok(!noEquip.state.walls[0].boxes.some(b=>b.type==='fridge'));assert.ok(source.state.walls[0].appliances.length>0);
});
