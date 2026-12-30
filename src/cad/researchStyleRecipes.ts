// Each row is visually matched to one reviewed photo. Product IDs refer to
// our curated manufacturer's catalog, NOT a claim about the original kitchen.
// No new/unverified door profile, construction method or appliance is inferred.
import type { CabinetFinishId, BacksplashFinishId, CountertopFinishId, HandleStyle } from './types';
import type { LibraryHandleFinishId } from './assetLibrary';
import { assetMaterial } from './assetLibrary';
import { catalogMdfMaterial } from './catalogMdf';
import { STYLE_RESEARCH_REFERENCES } from './styleGalleryCatalog';
import type { KitchenStylePreset } from './stylePresets';

type Recipe = [
  base:CabinetFinishId, upper:CabinetFinishId, deep:CabinetFinishId, tall:CabinetFinishId,
  top:CountertopFinishId, splash:BacksplashFinishId, floor:NonNullable<KitchenStylePreset['floorFinish']>,
  handle:HandleStyle, metal:LibraryHandleFinishId, layout:NonNullable<KitchenStylePreset['smartLayout']>,
  upperHandle?:HandleStyle, hood?:'hidden'|'chimney'
];
const W='warm-white', C='cashmere', G='greige', O='natural-oak', A='mdf_oak_01', N='walnut', D='charcoal', S='mdf_supermat_01', P='mdf_gloss_01', Q='mdf_gloss_02', K='mdf_gloss_04';
const black='matte_black', brass='brass', steel='brushed_steel', gold='matte_gold';
const rows:Record<string,Recipe> = {
  CM16: [W,W,W,O,'ct_quartz_01','bs_marble_03','bs_rect_02','simple',black,'compact'],
  CM17: [C,C,C,C,'ct_stone_03','bs_marble_02','bs_rect_02','tab',black,'balanced'],
  CM21: [G,O,O,G,'ct_quartz_01','bs_rect_03','bs_rect_02','simple',steel,'compact'],
  CM22: [W,W,W,W,'ct_quartz_01','bs_marble_03','bs_rect_02','f-profile',black,'compact'],
  CM26: [P,P,P,P,'ct_solid_01','bs_marble_03','bs_rect_02','f-profile',steel,'balanced'],
  DarkSS: [N,N,N,N,'ct_concrete_02','bs_modern_02','ct_wood_02','tab',black,'balanced'],
  Dblack: ['mdf_oak_03','mdf_oak_03','mdf_oak_03','mdf_oak_03','ct_stone_01','bs_stone_01','ct_wood_02','long-bar',steel,'integrated'],
  Dgray: [S,W,W,S,'ct_stone_03','bs_stone_02','ct_concrete_01','simple',black,'compact'],
  Fara: [P,A,P,P,'ct_quartz_02','bs_marble_03','ct_concrete_02','f-profile',steel,'balanced'],
  CM20: [W,O,D,D,'ct_quartz_01','bs_marble_03','ct_concrete_01','f-profile',gold,'integrated'],
  CM24: [W,O,W,W,'ct_quartz_01','bs_marble_03','ct_concrete_01','f-profile',steel,'balanced'],
  CM25: [G,O,S,G,'ct_wood_01','bs_modern_02','ct_concrete_01','f-profile',black,'balanced'],
  SSstep: [W,'mdf_oak_04',W,W,'ct_solid_01','bs_marble_03','bs_rect_02','f-profile',black,'balanced'],
  KVanak: [Q,O,Q,Q,'ct_stone_01','bs_marble_02','bs_rect_02','f-profile',black,'balanced'],
  ArioFlat: [C,A,C,C,'ct_quartz_03','bs_stone_01','bs_rect_01','tab',brass,'balanced'],
  Dgraywood2: [G,K,S,S,'ct_quartz_01','ct_wood_02','bs_marble_03','f-profile',black,'balanced'],
  Dgreywood: [D,A,D,D,'ct_marble_03','bs_marble_02','ct_wood_01','f-profile',black,'integrated'],
  CM19: [W,W,W,W,'ct_solid_01','bs_marble_03','bs_marble_03','f-profile',steel,'integrated'],
  SS8: [P,P,P,P,'ct_quartz_01','bs_modern_02','bs_marble_03','f-profile',steel,'integrated'],
  Arch1: [D,D,D,W,'ct_stone_03','bs_marble_02','ct_concrete_01','f-profile',black,'integrated'],
  Arch2: [D,D,D,D,'ct_marble_03','bs_marble_02','ct_concrete_01','handleless',black,'integrated'],
  Arch3: [P,P,P,P,'ct_stone_01','bs_marble_02','bs_rect_02','f-profile',black,'integrated'],
  Arch6: [A,D,D,D,'ct_quartz_01','bs_marble_03','ct_concrete_01','f-profile',black,'integrated'],
  KVelen: [C,C,C,C,'ct_wood_01','bs_modern_01','ct_wood_01','handleless',black,'integrated'],
  Dgraygloss: [D,O,D,D,'ct_stone_03','ct_wood_01','ct_concrete_01','f-profile',black,'integrated'],
  Zarin: [G,W,W,W,'ct_quartz_01','bs_modern_02','ct_wood_01','simple',steel,'balanced','f-profile'],
  CN25: [W,O,O,W,'ct_quartz_01','bs_modern_02','ct_wood_01','simple',black,'balanced','f-profile'],
  CN16: [G,'sage-green','sage-green',S,'ct_stone_01','bs_marble_02','bs_rect_02','simple',brass,'balanced','tab'],
  Postmodern: [W,P,P,P,'ct_solid_01','bs_modern_02','ct_concrete_01','simple',steel,'balanced','f-profile'],
  Mix103: [W,D,D,D,'ct_marble_03','bs_marble_02','bs_marble_03','tab',black,'balanced','f-profile'],
  CN15: ['sage-green','sage-green','sage-green','sage-green','ct_wood_02','ct_wood_02','bs_rect_02','simple',black,'balanced'],
  CN18: [C,C,C,C,'ct_quartz_01','bs_marble_03','ct_wood_02','simple',brass,'integrated'],
  CN19: ['mdf_solid_01','mdf_solid_01','mdf_solid_01','mdf_solid_01','ct_quartz_01','bs_rect_03','ct_concrete_01','knob',brass,'balanced'],
  CN20: [W,W,W,W,'ct_quartz_02','bs_marble_03','bs_rect_02','simple',black,'balanced'],
  CN22: [W,W,W,W,'ct_marble_01','bs_modern_02','bs_rect_01','knob',black,'balanced'],
  CN26: [W,W,W,W,'ct_stone_01','bs_square_01','bs_rect_02','simple',black,'balanced','knob'],
  ChikaNeo2: ['navy-matte',W,W,W,'ct_stone_01','bs_subway_01','ct_wood_01','simple',brass,'compact','knob','chimney'],
  EnzoSS: [P,P,P,P,'ct_stone_01','bs_marble_02','ct_wood_01','simple',black,'integrated'],
  EnzoSS2: [Q,Q,Q,Q,'ct_stone_01','bs_marble_02','ct_wood_01','simple',black,'balanced'],
  EnzoHome: [W,W,W,W,'ct_quartz_03','bs_marble_02','bs_marble_03','simple',steel,'integrated'],
  CN17: [W,W,W,W,'ct_quartz_01','bs_marble_03','bs_marble_03','simple',gold,'integrated','knob'],
  CN23: [W,W,W,W,'ct_marble_03','bs_marble_02','bs_rect_02','simple',black,'balanced'],
  BlackEnzo1: [K,G,G,G,'ct_marble_03','bs_marble_02','ct_concrete_01','simple',gold,'integrated','knob'],
  BlackEnzo3: [K,K,K,K,'ct_marble_03','bs_marble_02','bs_rect_02','simple',gold,'balanced'],
  BrownEnzo: ['mdf_oak_04','mdf_oak_04','mdf_oak_04','mdf_oak_04','ct_marble_01','bs_stone_01','ct_wood_02','simple',gold,'integrated','knob'],
  SS2: [C,C,C,C,'ct_marble_01','bs_stone_01','bs_marble_03','arch',brass,'balanced','knob'],
  ClassicSS: [Q,Q,Q,Q,'ct_stone_01','bs_marble_02','bs_rect_02','arch',brass,'balanced'],
  ClassicBrown: [O,O,O,O,'ct_quartz_01','bs_stone_02','ct_concrete_01','arch',brass,'balanced'],
  ClassicArtmiz: ['mdf_oak_03','mdf_oak_03','mdf_oak_03','mdf_oak_03','ct_marble_01','bs_marble_02','bs_rect_01','arch',brass,'integrated'],
  Walnut3: ['mdf_oak_04','mdf_oak_04','mdf_oak_04','mdf_oak_04','ct_marble_01','bs_stone_01','bs_rect_01','arch',brass,'integrated','knob'],
  ClassicGold: [W,W,W,W,'ct_marble_03','bs_marble_02','bs_rect_02','arch',gold,'balanced','knob'],
};

export const RESEARCH_STYLE_PRESETS:KitchenStylePreset[]=STYLE_RESEARCH_REFERENCES.map(r=>{
  const row=rows[r.id];
  if(!row)throw new Error('Missing style recipe: '+r.id);
  const [base,upper,deep,tall,top,splash,floor,handle,metal,layout,upperHandle,hood='hidden']=row;
  const framed=['mixed','shaker','luxury-frame','classic'].includes(r.family);
  const mixed=r.family==='mixed';
  return {
    id:'research-'+r.id, referenceId:r.id, title:r.title, image:'./assets/style-research/'+r.id+'.webp',
    subtitle:r.frontAppearance, designStyle:framed?'neoclassic':'modern',
    cabinetFinish:base, upperCabinetFinish:upper, wallDeepCabinetFinish:deep, tallCabinetFinish:tall,
    countertopFinish:top, backsplashFinish:splash, floorFinish:floor, doorStyle:r.family==='shaker'?'shaker':framed?'cnc':'flat',
    upperDoorStyle:mixed?'flat':undefined, tallDoorStyle:mixed?'flat':undefined,
    displayGlassStyle:/شیشه\s*(شبکه|مشبک)|مشبک/.test(r.frontAppearance)?'glass-grid':/ویترین.*شیشه|شیشه.*ویترین/.test(r.frontAppearance)?'glass':undefined,
    handleStyle:handle, upperHandleStyle:upperHandle, handleFinish:metal,
    defaultHoodKind:hood, twoTierWallCabinets:r.family==='stepped',
    smartLayout:layout, useCatalogRoughness:true,
    roughness:{cabinet:catalogMdfMaterial(base)!.roughness,countertop:assetMaterial(top)?.roughness??.35,backsplash:assetMaterial(splash)?.roughness??.4},
    approximation: (r.family==='classic'||r.family==='luxury-frame' ?
      'فقط نمای CNC فعلی جایگزین قاب عمیق، منبت، تاج، پتینه و کاور تزئینی می‌شود؛ قیمت و روش ساخت انزو/ممبران از عکس تعیین نمی‌شود. ' :
      r.family==='mixed'?'نمای تخت هوایی و CNC زمینی؛ شیار، ویترین و نیش سفارشی ساخته نمی‌شود. ' :
      'متریال نزدیک از کتابخانه؛ جزئیات معماری، شلف، ویترین و جزیره فقط در حد قابلیت فعلی. ')+r.readiness,
  };
});
export function getResearchStylePreset(id:string){return RESEARCH_STYLE_PRESETS.find(p=>p.referenceId===id);}
