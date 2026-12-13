import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEmptyBox,getBoxCarpentryElements,getUnitsInBox} from './doorRules';
import {drawerMountingBounds,drawerSupportSeams,DRAWER_SIDE_CLEARANCE_CM} from './drawerMounting';
import type {DoorUnit} from './types';
const door=(id:string,startCm:number,widthCm:number,kind:DoorUnit['kind']='door'):DoorUnit=>({id,startCm,widthCm,kind,drawerRatios:[]});
test('paired hinged unit has top stretcher only; no side stiles',()=>{
 const b=createEmptyBox('base',0,90);b.doors=[door('a',0,45),door('b',45,45)];b.unitDividers=[];
 const cp=getBoxCarpentryElements(b);
 assert.deepEqual(cp.map(p=>p.kind),['top-rail']);
 assert.equal(cp[0].startCm,1.6);
 assert.ok(Math.abs(cp[0].widthCm-86.8)<.01);
});
test('drawer fits real side faces with 12.5 mm per-side clearance',()=>{
 const b=createEmptyBox('base',0,60);const drawer=door('d',0,60,'drawer');b.doors=[drawer];b.unitDividers=[];
 const p=drawerMountingBounds(b,drawer,{left:0,right:0},1);
 assert.equal(p.left,1.6);assert.equal(p.right,58.4);
 assert.equal(p.clearance,DRAWER_SIDE_CLEARANCE_CM);
 assert.ok(Math.abs(p.right-p.left-p.clearance*2-54.3)<.001);
 assert.equal(getBoxCarpentryElements(b).length,0);
});
test('legacy drawer creates a shared structural divider and recognized bay',()=>{
 const b=createEmptyBox('base',0,120);const drawer=door('d',60,60,'drawer');b.doors=[door('a',0,60),drawer];b.unitDividers=[];
 assert.deepEqual(drawerSupportSeams(b),[60]);
 const units=getUnitsInBox(b,[]);assert.equal(units.length,2);assert.equal(units[1].hasDrawer,true);
 const p=drawerMountingBounds(b,drawer,{left:0,right:0},1);
 assert.equal(p.left,61.6);assert.equal(p.right,118.4);
 b.unitDividers=[60];assert.deepEqual(drawerSupportSeams(b),[60]);
});
