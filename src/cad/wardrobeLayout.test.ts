import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyBox, createWall, getDoorFrontPanels, getUnitsInBox } from './doorRules';
import { applyUnitDesign } from './wardrobeDesign';
import type { LayoutEdit } from './wardrobeLayout';
import type { ProjectState } from './types';
import { SurfaceCursor } from '../utils/surfaceCursor';

function sample(width=180,kind:'tall'|'closet'='tall'){
  const wall=createWall('A',0,0,620,0,1);
  const b=createEmptyBox(kind,24,width);
  wall.boxes=[b,createEmptyBox('base',380,150),createEmptyBox('wall',380,150)];
  const other=createWall('B',0,500,500,500,1);
  other.boxes=[createEmptyBox('base',0,300)];
  let p:ProjectState={walls:[wall,other],activeWallId:wall.id,activeBoxId:b.id,
    cornerOwners:{},selectedDoorId:null,doorsLocked:false};
  const edit=(action:LayoutEdit,ok=true)=>{
    const r=applyUnitDesign(p,{...action,wallId:wall.id,boxId:b.id,startCm:0,endCm:45});
    assert.equal(r.ok,ok,r.message);
    if(!ok)assert.equal(r.next,p);
    p=r.next;
    assert.equal(p.walls[0].boxes.length,3);
    assert.deepEqual(p.walls[0].boxes.slice(1),wall.boxes.slice(1));
    assert.deepEqual(p.walls[1],other);
    assert.equal(p.walls[0].boxes[0].id,b.id);
    return p.walls[0].boxes[0];
  };
  return {edit,wall:()=>p.walls[0]};
}

test('an edit from one bay designs the complete box without fragmentation',()=>{
  const {edit}=sample(245,'closet');
  const first=edit({kind:'layout',settings:{drawerCount:0}});
  assert.equal(first.doors.length,5);
  assert(getUnitsInBox(first,[]).every(u=>u.hingedCount<=2));
  const b=edit({kind:'bay',index:0,patch:{shelves:7}});
  const edge=b.wardrobePlan!.bays[0].end;
  assert.equal(b.shelves.filter(s=>s.endCm<=edge).length,7);
  assert.deepEqual(b.shelves.filter(s=>s.startCm>=edge),first.shelves.filter(s=>s.startCm>=edge));
  assert.deepEqual(b.wardrobeRods?.filter(s=>s.startCm>=edge),first.wardrobeRods?.filter(s=>s.startCm>=edge));
  const next=edit({kind:'layout',settings:{drawerLayout:'equal'}});
  assert.equal(next.wardrobeVariant,0);
  assert.deepEqual(next.wardrobePlan,b.wardrobePlan&&{...b.wardrobePlan,settings:{...b.wardrobePlan.settings,drawerLayout:'equal'}});
  const alt=edit({kind:'layout',settings:{},alternative:true});
  assert.notDeepEqual(alt.wardrobePlan?.bays,next.wardrobePlan?.bays);
  assert.equal(alt.wardrobeVariant,1);
  assert.equal(edit({kind:'layout',settings:{shelfCount:4}}).wardrobeVariant,1);
});

for(const first of ['microwave','builtin-oven'] as const){
  test('stack equipment in either order starting with '+first,()=>{
    const {edit,wall}=sample();
    edit({kind:'layout',settings:{split:'single'}});
    edit({kind:'appliance',appliance:first});
    const b=edit({kind:'appliance',appliance:first==='microwave'?'builtin-oven':'microwave'});
    assert.equal(wall().appliances.length,2);
    assert.equal(b.wardrobePlan?.bays.filter(c=>c.equipment).length,1);
    const app=wall().appliances.find(a=>a.kind==='microwave')!;
    const oven=wall().appliances.find(a=>a.kind==='builtin-oven')!;
    assert.equal(app.offsetX,oven.offsetX);
    assert(app.elevY!>=oven.elevY!+63.6);
    const panels=getDoorFrontPanels(b,b.doors[0],wall());
    assert.equal(panels.length,3);
    assert(!b.shelves.some(sh=>sh.startCm<60));
    const moved=edit({kind:'appliance',appliance:'microwave',position:'right',elevY:150});
    assert(wall().appliances.every(a=>a.offsetX===moved.offsetX+120));
    assert.equal(moved.wardrobePlan?.bays.at(-1)?.equipment,true);
    const apps=structuredClone(wall().appliances);
    edit({kind:'layout',settings:{},alternative:true});
    assert.deepEqual(wall().appliances,apps);
    edit({kind:'appliance',appliance:'microwave',elevY:100},false);
    assert.deepEqual(wall().appliances,apps);
    edit({kind:'appliance',appliance:'microwave',remove:true});
    assert.equal(wall().appliances.length,1);
    assert.equal(wall().appliances[0].id,oven.id);
  });
}

test('a narrow or shallow box cannot silently accept a built-in appliance',()=>{
  sample(55).edit({kind:'appliance',appliance:'microwave'},false);
  const {edit,wall}=sample(60);
  edit({kind:'size',field:'depth',value:50});
  edit({kind:'appliance',appliance:'microwave'},false);
  assert.equal(wall().appliances.length,0);
  edit({kind:'size',field:'depth',value:60});
  edit({kind:'appliance',appliance:'microwave'});
  assert.equal(wall().appliances.length,1);
});

test('drawers behind a full door are only added to the internal view',()=>{
  const {edit,wall}=sample(180,'closet');
  const b=edit({kind:'layout',settings:{drawerCount:4,drawerPosition:'right',inside:true}});
  const d=b.doors.at(-1)!;
  assert.equal(d.lowerDrawers?.count,4);
  assert(getDoorFrontPanels(b,d,wall()).every(p=>p.door.kind==='door'));
  assert(getDoorFrontPanels(b,d,wall()).every(p=>p.compartmentKey!=='wardrobe-inside'));
  assert.equal(getDoorFrontPanels(b,d,wall(),true)[0].compartmentKey,'wardrobe-inside');
  const left=edit({kind:'layout',settings:{drawerPosition:'left',inside:false}});
  assert.equal(left.doors[0].lowerDrawers?.count,4);
  assert(getDoorFrontPanels(left,left.doors[0],wall()).some(p=>p.door.kind==='drawer'));
  assert(getDoorFrontPanels(left,left.doors[0],wall()).some(p=>p.door.kind==='door'));
});

test('box dimensions update all columns in place and reject overlap',()=>{
  const {edit}=sample();
  edit({kind:'layout',settings:{}});
  const b=edit({kind:'size',field:'width',value:222.7});
  assert.equal(b.wardrobePlan?.bays.at(-1)?.end,222.7);
  edit({kind:'size',field:'width',value:360},false);
  const h=edit({kind:'size',field:'height',value:236});
  assert.equal(h.height,236);
  assert.equal(h.width,222.7);
});

test('empty touch can rotate before pinning, excluding drag and multitouch',()=>{
  const c=new SurfaceCursor();
  c.begin(1,100,100);assert(c.isTap(1,100,102));
  c.moving(1,140,100);assert(!c.isTap(1,100,100));
  c.end(1);c.begin(1,1,1);c.begin(2,1,1);
  assert(!c.isTap(1,1,1));
});
