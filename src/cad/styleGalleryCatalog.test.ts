import { test } from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {
  STYLE_FAMILIES, STYLE_TONES, STYLE_RESEARCH_REFERENCES, PRESET_GALLERY_METADATA,
  getPresetGalleryMetadata, getStyleResearchReferences,
} from './styleGalleryCatalog.ts';

test('seven style families with a single light and dark group', () => {
  assert.equal(STYLE_FAMILIES.length, 7);
  assert.deepEqual(STYLE_TONES.map(tone => tone.id), ['light', 'dark']);
  assert.equal(new Set(STYLE_FAMILIES.map(family => family.id)).size, 7);
  for (const family of STYLE_FAMILIES) {
    for (const tone of STYLE_TONES) {
      assert.ok(getStyleResearchReferences(family.id, tone.id).length >= 2);
    }
  }
});

test('research metadata only contains linked, non-executable observations', () => {
  assert.equal(STYLE_RESEARCH_REFERENCES.length, 51);
  assert.equal(new Set(STYLE_RESEARCH_REFERENCES.map(reference => reference.id)).size, 51);
  for (const reference of STYLE_RESEARCH_REFERENCES) {
    assert.equal(reference.referenceOnly, true);
    assert.ok(reference.sourceUrl.startsWith('https://'));
    assert.ok(reference.imageUrl.startsWith('https://'));assert.ok(existsSync('public/assets/style-research/'+reference.id+'.webp'),reference.id);
    assert.ok(reference.materialInterpretation);
    assert.equal(getPresetGalleryMetadata(reference.id), undefined);
  }
});

test('legacy presets retain stable IDs and are explicitly classified', () => {
  assert.equal(Object.keys(PRESET_GALLERY_METADATA).length, 9);
  assert.equal(Object.values(PRESET_GALLERY_METADATA).filter(metadata => !metadata.referenceOnly).length, 8);
  assert.equal(getPresetGalleryMetadata('reference-cream')?.family, 'stepped');
  assert.equal(getPresetGalleryMetadata('reference-grey')?.family, 'stepped');
  assert.equal(getPresetGalleryMetadata('reference-classic')?.referenceOnly, true);
  assert.equal(getPresetGalleryMetadata('unknown'), undefined);
});

import { KITCHEN_STYLE_PRESETS,applyKitchenStylePreset } from './stylePresets';
import { getResearchStylePreset } from './researchStyleRecipes';
import { catalogMdfMaterial } from './catalogMdf';
import { assetMaterial } from './assetLibrary';
import { createEmptyBox,createWall } from './doorRules';
import { initializeProjectUnits } from './liveUnitLayout';
import { applySmartKitchenDesign } from './smartKitchenSolver';
import { buildPresetProject } from './presets';
import type { ProjectState } from './types';

test('all 51 photos resolve uniquely to executable, catalog-backed recipes',()=>{
  assert.equal(KITCHEN_STYLE_PRESETS.length,60);
  const signatures=new Set<string>();
  for(const ref of STYLE_RESEARCH_REFERENCES){
    const p=getResearchStylePreset(ref.id)!;
    assert.ok(p,ref.id);
    assert.equal(getPresetGalleryMetadata(p.id)?.family,ref.family);
    assert.equal(getPresetGalleryMetadata(p.id)?.tone,ref.tone);
    assert.equal(p.image,'./assets/style-research/'+ref.id+'.webp');
    assert.ok(existsSync('public/'+p.image.slice(2)));
    for(const id of [p.cabinetFinish,p.upperCabinetFinish,p.wallDeepCabinetFinish,p.tallCabinetFinish]){
      const m=id&&catalogMdfMaterial(id);assert.ok(m,ref.id+'/'+id);
      assert.ok(existsSync('public/assets/kitchyar-library/'+m.files.albedo),ref.id+'/'+id);
      assert.ok(existsSync('public/assets/kitchyar-library/'+m.files.thumbnail),ref.id+'/'+id);
    }
    for(const id of [p.countertopFinish,p.backsplashFinish,p.floorFinish]){
      const m=id&&assetMaterial(id);assert.ok(m,ref.id+'/'+id);
      assert.ok(existsSync('public/assets/kitchyar-library/'+m.files.albedo),ref.id+'/'+id);
    }
    assert.ok(p.approximation);
    const {id,title,image,subtitle,referenceId,approximation,...recipe}=p;
    const signature=JSON.stringify(recipe);assert.ok(!signatures.has(signature),ref.id+' duplicates another recipe');signatures.add(signature);
  }
});
const equipmentPosition=(p:ProjectState)=>p.walls.flatMap(w=>w.appliances.map(a=>[w.id,a.id,a.kind,a.offsetX,a.width,a.elevY]).sort());
const styledAppearance=(p:ProjectState,id:string)=>{
  const preset=KITCHEN_STYLE_PRESETS.find(s=>s.id===id)!;
  assert.equal(p.kitchenStylePresetId,id);
  assert.equal(p.cabinetFinish,preset.cabinetFinish);
  assert.equal(p.countertopFinish,preset.countertopFinish);
  assert.equal(p.backsplashFinish,preset.backsplashFinish);
  assert.equal(p.settings?.floorFinish,preset.floorFinish);
  for(const w of p.walls)for(const b of w.boxes){
    if(b.type==='fridge')continue;
    const upper=b.type==='wall'||b.type==='wall-deep';
    assert.equal(b.finish??p.cabinetFinish,b.type==='wall'?preset.upperCabinetFinish:b.type==='wall-deep'?preset.wallDeepCabinetFinish:b.type==='tall'?preset.tallCabinetFinish:preset.cabinetFinish);
    for(const d of b.doors){
      if(['door','drawer','lift'].includes(d.kind)&&!['glass','glass-grid'].includes(d.doorStyle??'')&&d.hardwareKind!=='pantry-pullout')
        assert.equal(d.doorStyle,(upper?preset.upperDoorStyle:b.type==='tall'?preset.tallDoorStyle:undefined)??preset.doorStyle,id+'/'+b.type);
    }
    assert.equal(b.handles.length,new Set(b.handles.map(h=>h.doorId+':'+h.rowIndex)).size);
    for(const h of b.handles){assert.ok(b.doors.some(d=>d.id===h.doorId),id+' orphan handle');assert.equal(h.finish,preset.handleFinish);}
  }
};
for(const ref of STYLE_RESEARCH_REFERENCES){
  test('photo '+ref.id+' applies to an existing L kitchen without appliance moves',()=>{
    const source=initializeProjectUnits(buildPresetProject('L'));
    const original=JSON.stringify(source),appliances=equipmentPosition(source);
    const result=applyKitchenStylePreset(source,'research-'+ref.id)!;
    assert.equal(JSON.stringify(source),original);
    assert.deepEqual(equipmentPosition(result.next),appliances);
    styledAppearance(result.next,result.preset.id);
    for(const w of result.next.walls)for(const a of w.appliances)if(a.boxId)assert.ok(w.boxes.some(b=>b.id===a.boxId),ref.id+' orphan appliance');
  });
  test('photo '+ref.id+' is available to the smart wizard',()=>{
    const source={walls:[createWall('test',0,0,620,0,1,280)],cornerOwners:{},doorsLocked:false} as ProjectState;
    const preset=getResearchStylePreset(ref.id)!;
    const res=applySmartKitchenDesign(source,{equipment:['sink','gas','fridge','builtin-oven'],stylePreset:preset,compactFallback:true});
    assert.ok(res.changed,ref.id);styledAppearance(res.next,preset.id);
  });
}
test('style-generated stepped tier with later-installed microwave survives a simple style',()=>{
  const w=createWall('test',0,0,300,0);
  const b=createEmptyBox('wall',0,180);b.height=90;b.doors=[{id:'door',kind:'door',startCm:0,widthCm:60,drawerRatios:[]}];w.boxes=[b];
  const p=initializeProjectUnits({walls:[w],cornerOwners:{},doorsLocked:false} as ProjectState);
  const stepped=applyKitchenStylePreset(p,'research-Fara')!.next;
  const wall=stepped.walls[0], upper=wall.boxes.find(x=>x.type==='wall-deep')!;
  assert.ok(upper);
  wall.appliances.push({id:'microwave',kind:'microwave',boxId:upper.id,offsetX:60,width:60,elevY:upper.elevY});
  const linear=applyKitchenStylePreset(stepped,'research-CM16')!.next;
  assert.ok(linear.walls[0].boxes.some(x=>x.id===upper.id));
  assert.equal(linear.walls[0].appliances.find(a=>a.id==='microwave')?.boxId,upper.id);
});

test('switching through the entire gallery repeatedly does not accumulate handles or move equipment',()=>{
  let current=initializeProjectUnits(buildPresetProject('L'));
  const equipment=equipmentPosition(current), startWalls=current.walls.map(w=>w.id);
  for(const ref of [...STYLE_RESEARCH_REFERENCES,...STYLE_RESEARCH_REFERENCES.slice().reverse()]){
    const result=applyKitchenStylePreset(current,'research-'+ref.id)!;
    current=result.next;styledAppearance(current,result.preset.id);
    assert.deepEqual(equipmentPosition(current),equipment);
    assert.deepEqual(current.walls.map(w=>w.id),startWalls);
  }
});
