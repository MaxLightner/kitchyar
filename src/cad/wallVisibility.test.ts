import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createWallVisibilityGeometry, visibleWallRects } from './wallVisibility';

test('back wall really has no geometry through transparent backsplash, including touching wall boundary',()=>{
  const cuts=[{x1:0,x2:2,y1:.9,y2:1.5},{x1:1.5,x2:2.5,y1:1.2,y2:2}];
  const rects=visibleWallRects(4,2.7,cuts);
  const area=rects.reduce((sum,r)=>sum+(r.x2-r.x1)*(r.y2-r.y1),0);
  assert.ok(Math.abs(area-(4*2.7-(2*.6+1*.8-.5*.3)))<1e-8);
  const g=createWallVisibilityGeometry(4,2.7,.14,cuts);
  const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  m.updateMatrixWorld(true);
  const hits=(x:number,y:number)=>new THREE.Raycaster(new THREE.Vector3(x,y,1),new THREE.Vector3(0,0,-1)).intersectObject(m).length;
  assert.equal(hits(.5,1.2),0);
  assert.equal(hits(1.75,1.35),0);
  assert.equal(hits(2.3,1.8),0);
  assert.ok(hits(.5,.5)>0);
  assert.ok(hits(3,1.3)>0);
  assert.ok(hits(.5,2)>0);
  g.dispose();m.material.dispose();
});
test('wall is absent when the entire surface is removed',()=>{
  assert.deepEqual(visibleWallRects(2,2,[{x1:0,x2:2,y1:0,y2:2}]),[]);
});
