import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {assetMaterial,assetHandles,mdfIds,backsplashIds,countertopIds,libraryHandleFinishes} from './assetLibrary';
import {CABINET_FINISHES,CABINET_FINISH_ORDER,BACKSPLASH_FINISH_ORDER,COUNTERTOP_FINISH_ORDER} from './constants';
import {HANDLE_STYLES,defaultHandleLengthCm,fitHandleLengthCm} from './handleGeometry';
import {buildLibraryHandle} from './libraryHandleMeshes';
import {buildMaterialSignature} from './cutMasterIds';
import type {CabinetBox,ProjectState} from './types';
test('all imported material and handle identities coexist with legacy choices',()=>{
  assert.equal(mdfIds.length,40);assert.equal(backsplashIds.length,25);assert.equal(countertopIds.length,15);
  assert.equal(Object.keys(assetHandles).length,26);assert.equal(libraryHandleFinishes.length,7);
  assert.ok(CABINET_FINISH_ORDER.includes('warm-white'));assert.ok(BACKSPLASH_FINISH_ORDER.includes('transparent'));assert.ok(COUNTERTOP_FINISH_ORDER.includes('dark-quartz'));
  assert.ok(mdfIds.every(id=>CABINET_FINISH_ORDER.includes(id)));assert.ok(Object.keys(assetHandles).every(id=>HANDLE_STYLES.some(h=>h.id===id)));
});
test('MDF grain and material key match catalog; old texture override cannot contaminate a new material',()=>{
  for(const id of mdfIds) assert.equal(CABINET_FINISHES[id].woodGrain,assetMaterial(id)?.directional);
  const project={cabinetTexture:'oak'} as ProjectState;
  const a={finish:mdfIds[0],texture:'walnut',color:'#123456'} as CabinetBox;
  const b={finish:mdfIds[1]} as CabinetBox;
  assert.equal(buildMaterialSignature(project,a),'mdf_'+mdfIds[0]+'_smooth');
  assert.notEqual(buildMaterialSignature(project,a),buildMaterialSignature(project,b));
});
test('all 26 original meshes instantiate; fixed handle size is independent of user length',()=>{
  const mat=new THREE.MeshStandardMaterial();
  for(const id of Object.keys(assetHandles)){
    const mesh=buildLibraryHandle(id,'horizontal',16,1,1,.016,1,mat,.5,.5);
    assert.ok(mesh);const bounds=new THREE.Box3().setFromObject(mesh);assert.ok(!bounds.isEmpty());
    assert.ok(bounds.getSize(new THREE.Vector3()).length()>0);
  }
  assert.equal(defaultHandleLengthCm('hdl_bar_01'),18);
  assert.equal(fitHandleLengthCm('hdl_bar_01','horizontal',30,50,70),18);
  const original=buildLibraryHandle('hdl_bar_01','horizontal',18,1,1,.016,1,mat,.5,.5)!;
  const changed=buildLibraryHandle('hdl_bar_01','horizontal',30,1,1,.016,1,mat,.5,.5)!;
  assert.equal(new THREE.Box3().setFromObject(original).getSize(new THREE.Vector3()).x,new THREE.Box3().setFromObject(changed).getSize(new THREE.Vector3()).x);
});
