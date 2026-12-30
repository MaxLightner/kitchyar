import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyBox, createWall, placeApplianceWithCabinetRules, placeFridgeOnWall } from './doorRules';
import { liveBayFronts, planLiveUnitBays, synchronizeLiveUnitLayouts } from './liveUnitLayout';
import { applySmartKitchenDesign } from './smartKitchenSolver';
import type { ProjectState } from './types';

const make = (width=250):ProjectState => {
  const wall=createWall('wall',0,0,500,0,1);
  wall.boxes.push(createEmptyBox('base',0,width));
  return {walls:[wall],cornerOwners:{},activeWallId:wall.id,activeBoxId:wall.boxes[0].id,
    selectedDoorId:null,doorsLocked:false,designStyle:'modern',cabinetFinish:'warm-white',
    countertopFinish:'dark-quartz',backsplashFinish:'calacatta-marble'};
};
const clone=(p:ProjectState):ProjectState=>JSON.parse(JSON.stringify(p));
const activate=(p:ProjectState)=>{
  const before=clone(p);before.walls[0].boxes=[];
  synchronizeLiveUnitLayouts(before,p);
};
test('run grows and recalculates real bare carcasses, not extra boxes',()=>{
  const p=make(50);activate(p);
  const next=clone(p),b=next.walls[0].boxes[0];
  b.width=250;synchronizeLiveUnitLayouts(p,next);
  assert.equal(next.walls[0].boxes.length,1);
  assert.equal(b.id,p.walls[0].boxes[0].id);
  assert.deepEqual(b.unitDividers,[100,150]);
  assert.equal(b.doors.length,0);
  const designed=applySmartKitchenDesign(next).next.walls[0].boxes[0];
  assert.equal(designed.doors.filter(d=>d.kind==='drawer').length,1);
  assert.equal(designed.doors.find(d=>d.kind==='drawer')?.widthCm,50);
});
test('sink bay grows to absorb narrow space adjacent to washing machine',()=>{
  const p=make(155);activate(p);const w=p.walls[0],b=w.boxes[0];
  w.appliances.push({id:'sink',kind:'sink',boxId:b.id,offsetX:0,width:90,sinkModel:'steel-2'},
    {id:'washer',kind:'washing',boxId:b.id,offsetX:95,width:60});
  const bays=planLiveUnitBays(b,w);
  assert.deepEqual(bays.map(x=>[x.start,x.end,x.kind]),[[0,95,'sink'],[95,155,'machine']]);
});
test('meaningful narrow space becomes a pull-out, not a dead gap',()=>{
  const p=make(170);activate(p);const w=p.walls[0],b=w.boxes[0];
  w.appliances.push({id:'sink',kind:'sink',boxId:b.id,offsetX:0,width:90,sinkModel:'steel-2'},
    {id:'washer',kind:'washing',boxId:b.id,offsetX:110,width:60});
  assert.deepEqual(planLiveUnitBays(b,w).map(x=>x.kind),['sink','pantry','machine']);
});
test('machine can use physical bowl clearance rather than obsolete oversized sink unit',()=>{
  const p=make(160);activate(p);const w=p.walls[0],b=w.boxes[0];
  w.appliances.push({id:'sink',kind:'sink',boxId:b.id,offsetX:0,width:90,sinkModel:'steel-2'});
  b.unitDividers=[120];
  const old=clone(p);
  const placed=placeApplianceWithCabinetRules(w,p.walls,'washing',b,100,p.cornerOwners);
  assert.ok(placed.ok,placed.message);
  synchronizeLiveUnitLayouts(old,p);
  assert.ok(b.unitDividers.every((v,i,a)=>i===0||v-a[i-1]>=15));
  assert.equal(w.appliances.length,2);
  assert.equal(planLiveUnitBays(b,w).at(-1)?.end,160);
});
test('fridge cut reflows both surviving live runs without losing equipment elsewhere',()=>{
  const p=make(400);activate(p);const w=p.walls[0],b=w.boxes[0];
  w.appliances.push({id:'sink',kind:'sink',boxId:b.id,offsetX:300,width:90,sinkModel:'steel-2'});
  const old=clone(p);
  const res=placeFridgeOnWall(w,p.walls,'fridge-sbs-homebar',100,p.cornerOwners);
  assert.ok(res.ok,res.message);
  synchronizeLiveUnitLayouts(old,p);
  const runs=w.boxes.filter(b=>b.type==='base');
  assert.equal(runs.length,2);
  assert.equal(w.appliances.length,1);
  const sinkOwner=runs.find(b=>b.id===w.appliances[0].boxId);
  assert.ok(sinkOwner && sinkOwner.offsetX>100);
});

test('moving a washer creates a finished pantry and preserves the neighbouring unit and shelf; expansion absorbs pantry',async()=>{
  const {moveApplianceHierarchically,resizeUnitDividerWithDoorsSync}=await import('./doorRules');
  const p=make(260);activate(p);const w=p.walls[0],b=w.boxes[0];
  let before=clone(p);
  w.appliances=[{id:'sink',kind:'sink',boxId:b.id,offsetX:0,width:90,sinkModel:'steel-2'},{id:'washer',kind:'washing',boxId:b.id,offsetX:95,width:60}];
  synchronizeLiveUnitLayouts(before,p);
  const designed=applySmartKitchenDesign(p).next;
  const wall=designed.walls[0],box=wall.boxes[0];
  const right=box.units!.find(u=>u.startCm===155)!;
  assert.ok(right);const shelf=box.shelves.find(s=>s.unitId===right.id);assert.ok(shelf);
  before=clone(designed);
  wall.appliances.find(a=>a.id==='washer')!.offsetX=110;
  synchronizeLiveUnitLayouts(before,designed);
  const pantry=box.units!.find(u=>u.kind==='pantry')!;
  assert.ok(pantry);assert.ok(box.doors.some(d=>d.unitId===pantry.id));
  assert.ok(box.units?.some(u=>u.id===right.id&&u.startCm===170));
  assert.ok(box.shelves.some(s=>s.unitId===right.id));
  before=clone(designed);
  assert.ok(resizeUnitDividerWithDoorsSync(box,90,110)?.ok);
  synchronizeLiveUnitLayouts(before,designed);
  assert.ok(!box.units!.some(u=>u.kind==='pantry'));
  assert.ok(!box.doors.some(d=>d.unitId===pantry.id));
  assert.equal(box.units!.find(u=>u.kind==='sink')?.endCm,110);
  assert.equal(box.units!.find(u=>u.kind==='machine')?.widthCm,60);
});

test('explicit corner and freestanding units produce actual independent carcasses',async()=>{
  const {createFreestandingRun}=await import('./cabinetPlacement');
  const {initializeProjectUnits}=await import('./liveUnitLayout');
  const {buildUnitCarcasses}=await import('./unitManufacturing');
  const {deriveFloorPolygon}=await import('./floorPolygon');
  const p=make(200),floor=deriveFloorPolygon(p.walls);
  const axis=createFreestandingRun(p,'base',{x:100,y:100},{x:240,y:100},'left')!;
  assert.ok(axis.cabinetAxis);p.walls.push(axis);
  initializeProjectUnits(p);
  assert.deepEqual(deriveFloorPolygon(p.walls),floor);
  const c=axis.boxes[0].units!.find(u=>u.kind==='corner');
  assert.ok(c?.corner);assert.ok(buildUnitCarcasses(axis.boxes[0],axis).some(c=>c.parts.some(p=>p.id==='corner-blind-front')));
  const designed=applySmartKitchenDesign(p).next;
  assert.ok(designed.walls[1].boxes[0].doors.some(d=>d.unitId===c!.id));
  assert.ok(createFreestandingRun(p,'tall',{x:200,y:200},{x:200,y:300})?.cabinetAxis);
  assert.equal(createFreestandingRun(p,'wall',{x:200,y:200},{x:200,y:300}),null);
});

test('repeated gas drag previews and release derive from the same checkpoint, never from stale seams',async()=>{
  const {moveApplianceHierarchically,resizeUnitDividerWithDoorsSync}=await import('./doorRules');
  const {buildUnitCarcasses}=await import('./unitManufacturing');
  let p=make(400);activate(p);
  let w=p.walls[0],b=w.boxes[0];const before=clone(p);
  w.appliances.push({id:'gas',kind:'gas',offsetX:150,width:90,boxId:b.id,hoodKind:'hidden'});
  synchronizeLiveUnitLayouts(before,p);p=applySmartKitchenDesign(p).next;
  w=p.walls[0];b=w.boxes[0];const resizeBase=clone(p);
  assert.ok(resizeUnitDividerWithDoorsSync(b,240,245)?.ok);
  synchronizeLiveUnitLayouts(resizeBase,p);
  const resized=b.units!.find(u=>u.kind==='gas')!;
  assert.equal(resized.startCm,145);assert.equal(resized.endCm,245);
  const verify=(q:ProjectState)=>{
    const wall=q.walls[0],box=wall.boxes[0],units=box.units!,a=wall.appliances[0];
    assert.equal(units[0].startCm,0);assert.equal(units.at(-1)!.endCm,box.width);
    units.forEach((u,i)=>{if(i)assert.equal(u.startCm,units[i-1].endCm);assert.ok(u.widthCm>0);assert.ok(u.kind!=='filler');});
    const gas=units.find(u=>u.kind==='gas')!;
    assert.equal(gas.startCm+gas.endCm,2*a.offsetX+a.width);
    for(const u of units)if(u.kind!=='machine'){
      const fronts=box.doors.filter(d=>d.unitId===u.id).sort((a,b)=>a.startCm-b.startCm);
      assert.ok(fronts.length,'missing front '+u.kind+' '+u.startCm);
      assert.ok(fronts.every((d,i)=>d.startCm>=u.startCm-.05&&d.startCm+d.widthCm<=u.endCm+.05&&(!i||d.startCm>=fronts[i-1].startCm+fronts[i-1].widthCm-.05)));
    }
    assert.equal(new Set(box.doors.map(d=>d.id)).size,box.doors.length);
    assert.equal(buildUnitCarcasses(box,wall).length,units.length);
    assert.ok(units.filter(u=>u.kind==='pantry').length<=2);
    return units.map(u=>[u.kind,u.startCm,u.endCm]);
  };
  verify(p);
  for(const offsets of [[150,120,105,95],[170,185,200,210],[230,205,145,100],[150,135,90,150],[20,15,10,0,25],[290,285,280,275,310]]){
    const checkpoint=clone(p);
    for(const target of [...offsets,offsets.at(-1)!]){
      const draft=clone(checkpoint),wall=draft.walls[0];
      assert.ok(moveApplianceHierarchically(wall,draft.walls,'gas',target,draft.cornerOwners,{refitAdjacentDoors:true}));
      synchronizeLiveUnitLayouts(p,draft,checkpoint);
      verify(draft);p=draft;
    }
    // Even a stale checkpoint accidentally submitted to a generic state change
    // must not reinterpret the old automatic dividers as deliberate user edits.
    const duplicate=clone(checkpoint),dw=duplicate.walls[0];
    moveApplianceHierarchically(dw,duplicate.walls,'gas',offsets.at(-1)!,duplicate.cornerOwners);
    synchronizeLiveUnitLayouts(p,duplicate);
    assert.deepEqual(verify(duplicate),verify(p));
    p=duplicate;
  }
});

test('migration replaces stale auto pantry seams with anchor-derived units',async()=>{
  const {initializeProjectUnits,installLiveSeams,liveBayFronts,attachUnitContents}=await import('./liveUnitLayout');
  const p=make(300),w=p.walls[0],b=w.boxes[0];
  w.appliances.push({id:'gas',kind:'gas',boxId:b.id,offsetX:120,width:90});
  const stale=planLiveUnitBays(b,w,[],[20,40,60,80,100,230,250,270]);
  installLiveSeams(b,stale);b.doors=stale.flatMap(x=>liveBayFronts(x));attachUnitContents(b,true);
  assert.ok(b.units!.filter(u=>u.kind==='pantry').length>2);
  initializeProjectUnits(p);
  assert.ok(b.units!.filter(u=>u.kind==='pantry').length<=2);
  assert.equal(b.units!.find(u=>u.kind==='gas')?.startCm,120);
  assert.ok(b.units!.every(u=>u.frontIds.length>0));
});

test('a moving cooktop does not decorate neighboring bare carcasses from its old drawer coordinates',async()=>{
  const {moveApplianceHierarchically}=await import('./doorRules');
  let p=make(400);activate(p);
  const w=p.walls[0],b=w.boxes[0];const before=clone(p);
  w.appliances.push({id:'gas',kind:'gas',boxId:b.id,offsetX:150,width:90});
  synchronizeLiveUnitLayouts(before,p);
  for(const target of [200,80,155,210,100,150]){
    const checkpoint=clone(p),next=clone(p);
    moveApplianceHierarchically(next.walls[0],next.walls,'gas',target,next.cornerOwners);
    synchronizeLiveUnitLayouts(p,next,checkpoint);p=next;
    const box=p.walls[0].boxes[0],gas=box.units!.find(u=>u.kind==='gas')!;
    assert.ok(box.doors.some(d=>d.unitId===gas.id));
    assert.ok(box.doors.every(d=>['gas','pantry'].includes(box.units!.find(u=>u.id===d.unitId)!.kind)));
  }
});

test('installed washing and dishwasher reduce the sink footprint only under the tray',async()=>{
  const {moveApplianceHierarchically,placeApplianceWithCabinetRules}=await import('./doorRules');
  const {applianceSupport}=await import('./sinkGeometry');
  for(const kind of ['washing','dishwasher'] as const){
    const p=make(250);activate(p);let w=p.walls[0],b=w.boxes[0];
    const sink={id:'tray-sink',kind:'sink' as const,boxId:b.id,offsetX:0,width:106,sinkModel:'steel-tray-right' as const};
    const before=clone(p);w.appliances.push(sink);
    const bowl=applianceSupport(sink,w);
    w.appliances.push({id:'machine',kind,boxId:b.id,offsetX:bowl.end+25,width:60});
    synchronizeLiveUnitLayouts(before,p);
    let designed=applySmartKitchenDesign(p).next;w=designed.walls[0];b=w.boxes[0];
    const initial=b.units!.find(u=>u.kind==='sink')!;
    assert.ok(initial.endCm>=Math.min(sink.width,bowl.end+25)-.05);
    const previous=clone(designed),target=+(bowl.end+1).toFixed(1);
    const result=moveApplianceHierarchically(w,designed.walls,'machine',target,designed.cornerOwners,{exact:true,refitAdjacentDoors:true});
    assert.ok(result);assert.ok(Math.abs(result.offsetX-target)<.11);
    synchronizeLiveUnitLayouts(previous,designed);
    const machine=b.units!.find(u=>u.kind==='machine')!;
    assert.equal(machine.widthCm,60);
    assert.ok(machine.startCm<sink.width);
    assert.ok(!b.doors.some(d=>d.startCm<machine.endCm-.05&&d.startCm+d.widthCm>machine.startCm+.05));
    assert.equal(b.units!.find(u=>u.kind==='sink')?.endCm,machine.startCm);
    assert.ok(w.appliances.some(a=>a.id===sink.id));
  }
});
test('manual washing placement and drag keep a sink deck clear whenever a separate slot fits',async()=>{
  const {moveApplianceHierarchically,placeApplianceWithCabinetRules}=await import('./doorRules');
  const {overlapsSinkDeck,sinkMachineConflict}=await import('./sinkGeometry');
  for(const runWidth of [230,160]){
    const p=make(runWidth);activate(p);
    const wall=p.walls[0],box=wall.boxes[0];
    const sink={id:'sink',kind:'sink' as const,boxId:box.id,offsetX:0,width:110,sinkModel:'sink-double-flat-chrome' as const};
    wall.appliances=[sink];
    synchronizeLiveUnitLayouts(make(runWidth),p);
    const separate=runWidth===230;
    const placed=placeApplianceWithCabinetRules(wall,p.walls,'washing',box,80,p.cornerOwners);
    assert.ok(placed.ok&&placed.appliance,placed.message);
    const machine=placed.appliance;
    assert.equal(machine.width,60);
    assert.equal(overlapsSinkDeck(machine,sink),!separate);
    assert.equal(sinkMachineConflict(machine,sink,wall),false);
    assert.ok(moveApplianceHierarchically(wall,p.walls,machine.id,80,p.cornerOwners));
    assert.equal(overlapsSinkDeck(machine,sink),!separate);
    assert.equal(sinkMachineConflict(machine,sink,wall),false);
    assert.equal(sink.width,110);
    if(separate){
      const bays=planLiveUnitBays(box,wall);
      const sinkBay=bays.find(bay=>bay.kind==='sink')!;
      assert.deepEqual([sinkBay.start,sinkBay.end],[0,110]);
      assert.ok(bays.some(bay=>bay.kind==='filler'&&bay.start===110&&bay.end===111));
    }
  }
});

test('a sink drag keeps distant units, widths and fronts in the same run',async()=>{
  const {moveApplianceHierarchically}=await import('./doorRules');
  const p=make(465),wall=p.walls[0],box=wall.boxes[0];
  wall.appliances=[{id:'sink',kind:'sink',boxId:box.id,offsetX:100,width:110,sinkModel:'sink-double-flat-chrome'}];
  activate(p);
  const before=applySmartKitchenDesign(p).next;
  const next=clone(before),run=next.walls[0].boxes[0];
  const far=run.units!.filter(u=>u.startCm>=310);
  assert.ok(far.length>=2);
  assert.ok(moveApplianceHierarchically(next.walls[0],next.walls,'sink',75,next.cornerOwners));
  synchronizeLiveUnitLayouts(before,next);
  const saved=clone(next).walls[0].boxes[0];
  assert.ok(saved.doors.every(d=>d.kind!=='door'||d.widthCm<=60.05));
  for(const unit of far){
    assert.deepEqual(saved.units!.find(u=>u.id===unit.id),unit);
    for(const id of unit.frontIds){
      assert.deepEqual(saved.doors.find(d=>d.id===id),before.walls[0].boxes[0].doors.find(d=>d.id===id));
    }
  }
});

test('upper live bays never generate a pantry pullout',()=>{
  const w=createWall('wall',0,0,250,0,1),b=createEmptyBox('wall',0,30);
  w.boxes.push(b);const bays=planLiveUnitBays(b,w);
  assert.ok(bays.every(x=>x.kind!=='pantry'));
});

test('sink movement cannot clip the bowl through a machine, even when the tray may overlap',async()=>{
 const {sinkMachineConflict,applianceSupport}=await import('./sinkGeometry');
 const {moveApplianceHierarchically}=await import('./doorRules');
 const wall=createWall('A',0,0,260,0),box=createEmptyBox('base',0,260);box.liveUnitLayout=true;wall.boxes=[box];
 const sink={id:'sink',kind:'sink' as const,boxId:box.id,offsetX:20,width:106,sinkModel:'steel-tray-right' as const};
 const machine={id:'machine',kind:'washing' as const,boxId:box.id,offsetX:135,width:60};
 wall.appliances=[sink,machine];
 assert.equal(sinkMachineConflict(machine,sink,wall),false);
 const attempted={...sink,offsetX:machine.offsetX-(applianceSupport(sink,wall).start-sink.offsetX)};
 assert.ok(sinkMachineConflict(machine,attempted,wall));
 const moved=moveApplianceHierarchically(wall,[wall],sink.id,attempted.offsetX,{}, {exact:true});
 assert.equal(sinkMachineConflict(machine,sink,wall),false);
 if(moved)assert.notEqual(moved.offsetX,attempted.offsetX);
});

test('110cm tray sink gets two 55cm doors, full coverage, and an 80cm rack',async()=>{
  const {computeDoorBrushPreview,applyDoorBrushPreview,resizeDoorSafely}=await import('./doorRules');
  const {initializeProjectUnits,frontsCoverSpan}=await import('./liveUnitLayout');
  const {applianceSupport}=await import('./sinkGeometry');
  const p=make(330),w=p.walls[0],b=w.boxes[0],upper=createEmptyBox('wall',0,330);
  upper.elevY=150;w.boxes.push(upper);
  const sink={id:'sink110',kind:'sink' as const,boxId:b.id,offsetX:100,width:110,sinkModel:'sink-double-flat-chrome' as const};
  w.appliances.push(sink);initializeProjectUnits(p);
  assert.ok(applianceSupport(sink,w).end-applianceSupport(sink,w).start<110);
  const u=b.units!.find(u=>u.kind==='sink')!;
  assert.deepEqual([u.startCm,u.endCm],[100,210]);
  assert.equal(upper.units!.find(u=>u.kind==='dish-rack')?.widthCm,80);
  const preview=computeDoorBrushPreview(b,160,'vertical',1,0,0,[],35);
  assert.ok(preview.ok,preview.reason);assert.deepEqual(preview.items.map(d=>d.widthCm),[55,55]);
  assert.deepEqual(preview.items.map(d=>d.hingeSide),['left','right']);
  const before=clone(p);assert.ok(applyDoorBrushPreview(b,160,preview).ok);
  synchronizeLiveUnitLayouts(before,p);
  let doors=b.doors.filter(d=>d.unitId===u.id);
  assert.ok(frontsCoverSpan(doors,100,210));assert.equal(doors.length,2);
  assert.equal(computeDoorBrushPreview(b,160,'horizontal',1,0,0,[]).ok,false);
  resizeDoorSafely(b,doors[0].id,50,[]);
  assert.ok(frontsCoverSpan(doors,100,210));
  resizeDoorSafely(b,doors[1].id,40,[]);
  assert.ok(frontsCoverSpan(doors,100,210));
  const designed=applySmartKitchenDesign(p).next;
  const db=designed.walls[0].boxes[0],du=db.units!.find(u=>u.kind==='sink')!;
  assert.ok(frontsCoverSpan(db.doors.filter(d=>d.unitId===du.id),100,210));
});
test('both tray orientations reserve the whole sink deck until a machine actually occupies it',async()=>{
  const {applianceSupport,sinkMachineConflict}=await import('./sinkGeometry');
  for(const model of ['steel-tray-left','steel-tray-right'] as const){
    const p=make(330),w=p.walls[0],b=w.boxes[0],sink={id:'sink',kind:'sink' as const,boxId:b.id,offsetX:100,width:110,sinkModel:model};
    w.appliances=[sink];const full=planLiveUnitBays(b,w).find(u=>u.kind==='sink')!;
    assert.deepEqual([full.start,full.end],[100,210]);
    const bowl=applianceSupport(sink,w);
    const machine={id:'wm',kind:'washing' as const,boxId:b.id,offsetX:model==='steel-tray-left'?bowl.start-61:bowl.end+1,width:60};
    assert.equal(sinkMachineConflict(machine,sink,w),false);w.appliances.push(machine);
    const bays=planLiveUnitBays(b,w),reduced=bays.find(u=>u.kind==='sink')!,m=bays.find(u=>u.kind==='machine')!;
    assert.ok(reduced.end-reduced.start<110);
    assert.ok(reduced.start<=bowl.start+.05&&reduced.end>=bowl.end-.05);
    assert.ok(m.end<=reduced.start+.05||m.start>=reduced.end-.05);
    w.appliances=[sink];assert.equal(planLiveUnitBays(b,w).find(u=>u.kind==='sink')!.end,210);
  }
});
test('reload repairs a legacy sink with two stranded 35cm doors',async()=>{
  const {initializeProjectUnits,frontsCoverSpan}=await import('./liveUnitLayout');
  const p=make(330),w=p.walls[0],b=w.boxes[0];
  w.appliances=[{id:'sink',kind:'sink',boxId:b.id,offsetX:100,width:110,sinkModel:'sink-double-flat-chrome'}];
  initializeProjectUnits(p);
  const u=b.units!.find(u=>u.kind==='sink')!;
  b.unitLayoutVersion=2;
  b.doors=[{id:'bad1',kind:'door',unitId:u.id,startCm:110,widthCm:35,drawerRatios:[]},{id:'bad2',kind:'door',unitId:u.id,startCm:145,widthCm:35,drawerRatios:[]}];
  initializeProjectUnits(p);
  const restored=b.units!.find(u=>u.kind==='sink')!;
  const doors=b.doors.filter(d=>d.unitId===restored.id);
  assert.deepEqual(doors.map(d=>d.widthCm),[55,55]);assert.ok(frontsCoverSpan(doors,100,210));
  assert.equal(w.appliances[0].offsetX,100);
});
test('ordinary live brush covers the complete body rather than the requested partial leaf width',async()=>{
  const {computeDoorBrushPreview,applyDoorBrushPreview}=await import('./doorRules');
  const {frontsCoverSpan}=await import('./liveUnitLayout');
  const p=make(110);activate(p);const b=p.walls[0].boxes[0];
  const preview=computeDoorBrushPreview(b,90,'vertical',1,0,0,[],35);
  assert.ok(preview.ok,preview.reason);assert.ok(applyDoorBrushPreview(b,90,preview).ok);
  assert.deepEqual(b.doors.map(d=>d.widthCm),[55,55]);assert.ok(frontsCoverSpan(b.doors,0,110));
});

test('146cm ordinary bay never generates two oversized 73cm hinged fronts',()=>{
 const ds=liveBayFronts({start:0,end:146,kind:'cabinet'});assert.equal(ds.length,3);assert.ok(ds.every(d=>d.widthCm>=40&&d.widthCm<=60));assert.ok(Math.abs(ds.reduce((n,d)=>n+d.widthCm,0)-146)<.01);
});
