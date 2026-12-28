import {existsSync} from 'node:fs';
import {catalogMdfMaterial,catalogMdfOrder,effectiveCatalogMdfMaterial} from './catalogMdf';
import {KITCHEN_STYLE_PRESETS} from './stylePresets';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {assetMaterial,assetHandles,mdfIds,backsplashIds,countertopIds,libraryHandleFinishes} from './assetLibrary';
import {CABINET_FINISHES,CABINET_FINISH_ORDER,BACKSPLASH_FINISH_ORDER,COUNTERTOP_FINISH_ORDER} from './constants';
import {HANDLE_STYLES,defaultHandleLengthCm,fitHandleLengthCm} from './handleGeometry';
import {buildLibraryHandle} from './libraryHandleMeshes';
import {buildMaterialSignature} from './cutMasterIds';
import type {CabinetBox,ProjectState} from './types';
test('curated material and handle identities preserve legacy project IDs',()=>{
  assert.equal(mdfIds.length,40);assert.equal(backsplashIds.length,25);assert.equal(countertopIds.length,15);
  assert.equal(Object.keys(assetHandles).length,26);assert.equal(libraryHandleFinishes.length,7);
  assert.ok(CABINET_FINISH_ORDER.includes('warm-white'));assert.ok(BACKSPLASH_FINISH_ORDER.includes('transparent'));assert.ok(COUNTERTOP_FINISH_ORDER.includes('dark-quartz'));
  assert.equal(CABINET_FINISH_ORDER.length,25);assert.deepEqual(CABINET_FINISH_ORDER,catalogMdfOrder);
  assert.ok(mdfIds.every(id=>!!catalogMdfMaterial(id)));assert.ok(Object.keys(assetHandles).every(id=>HANDLE_STYLES.some(h=>h.id===id)));
});
test('MDF grain and material key match catalog; old texture override cannot contaminate a new material',()=>{
  for(const id of mdfIds) assert.equal(CABINET_FINISHES[id].woodGrain,catalogMdfMaterial(id)?.directional);
  const project={cabinetTexture:'oak'} as ProjectState;
  const a={finish:mdfIds[0],texture:'walnut',color:'#123456'} as CabinetBox;
  const b={finish:mdfIds[1]} as CabinetBox;
  assert.equal(buildMaterialSignature(project,a),'mdf_'+mdfIds[0]+'_smooth');
  assert.notEqual(buildMaterialSignature(project,a),buildMaterialSignature(project,b));
});
test('legacy wood brush resolves to a real wood sample without overriding product-specific finishes',()=>{
  assert.equal(effectiveCatalogMdfMaterial('warm-white','oak')?.id,'natural-oak');
  assert.equal(effectiveCatalogMdfMaterial('greige','walnut')?.id,'walnut');
  assert.equal(effectiveCatalogMdfMaterial('mdf_gloss_01','oak')?.id,'mdf_gloss_01');
});
test('every selectable style finish is backed by the curated catalog and included in the picker',()=>{
  for(const preset of KITCHEN_STYLE_PRESETS) for(const finish of [preset.cabinetFinish,preset.upperCabinetFinish,preset.wallDeepCabinetFinish]){
    if(!finish)continue;
    assert.ok(CABINET_FINISH_ORDER.includes(finish),finish);
    assert.ok(catalogMdfMaterial(finish),finish);
  }
  const names=new Set();
  for(const id of CABINET_FINISH_ORDER){
    const m=catalogMdfMaterial(id)!;
    assert.ok(!names.has(m.files.albedo));names.add(m.files.albedo);
    assert.ok(existsSync('public/assets/kitchyar-library/'+m.files.albedo),m.files.albedo);
    assert.notEqual(m.files.thumbnail,m.files.albedo);
    assert.ok(existsSync('public/assets/kitchyar-library/'+m.files.thumbnail),m.files.thumbnail);
    assert.ok(m.files.thumbnail.startsWith('catalog-mdf/thumbs/'));
    assert.ok(m.productUrl.startsWith('https://mdfsearch.ir/'));
    assert.equal(CABINET_FINISHES[id].hex,m.hex);
    assert.equal(CABINET_FINISHES[id].roughness,m.roughness);
  }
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
