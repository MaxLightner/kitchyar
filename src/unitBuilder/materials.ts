import { CABINET_FINISHES, CABINET_FINISH_ORDER } from '../cad/constants';
import type { CabinetFinishId } from '../cad/types';
import { MaterialDef, MaterialId } from './types';

/**
 * Physical material catalog with real-world repeat scale (mm)
 * so UV coordinates stay constant across resize operations.
 */
export const MATERIALS: Partial<Record<MaterialId, MaterialDef>> = {
  natural_oak: {
    id: 'natural_oak',
    nameFa: 'بلوط طبیعی',
    colorHex: '#C8A476',
    grainHex: '#9E7748',
    roughness: 0.68,
    metalness: 0.02,
    tileWidthMm: 620,
    tileHeightMm: 1200,
    kind: 'wood',
    defaultThicknessMm: 16,
    sheetWidthMm: 1830,
    sheetHeightMm: 3660,
  },
  white_matte: {
    id: 'white_matte',
    nameFa: 'سفید مات',
    colorHex: '#F2F1ED',
    grainHex: '#E5E3DC',
    roughness: 0.56,
    metalness: 0.02,
    tileWidthMm: 800,
    tileHeightMm: 800,
    kind: 'solid',
    defaultThicknessMm: 16,
    sheetWidthMm: 1830,
    sheetHeightMm: 3660,
  },
  warm_cashmere: {
    id: 'warm_cashmere',
    nameFa: 'کشمیر گرم',
    colorHex: '#CFC6B9',
    grainHex: '#BEB4A5',
    roughness: 0.54,
    metalness: 0.02,
    tileWidthMm: 800,
    tileHeightMm: 800,
    kind: 'solid',
    defaultThicknessMm: 16,
    sheetWidthMm: 1830,
    sheetHeightMm: 3660,
  },
  smoked_walnut: {
    id: 'smoked_walnut',
    nameFa: 'گردویی دودی',
    colorHex: '#6F503C',
    grainHex: '#4B3426',
    roughness: 0.62,
    metalness: 0.03,
    tileWidthMm: 580,
    tileHeightMm: 1250,
    kind: 'wood',
    defaultThicknessMm: 16,
    sheetWidthMm: 1830,
    sheetHeightMm: 3660,
  },
  anthracite: {
    id: 'anthracite',
    nameFa: 'آنتراسیت',
    colorHex: '#3B4148',
    grainHex: '#2D3238',
    roughness: 0.5,
    metalness: 0.08,
    tileWidthMm: 800,
    tileHeightMm: 800,
    kind: 'solid',
    defaultThicknessMm: 16,
    sheetWidthMm: 1830,
    sheetHeightMm: 3660,
  },
  fluted_oak: {
    id: 'fluted_oak',
    nameFa: 'شیاردار بلوط',
    colorHex: '#BC9564',
    grainHex: '#846238',
    roughness: 0.72,
    metalness: 0.02,
    tileWidthMm: 320,
    tileHeightMm: 1200,
    kind: 'fluted',
    defaultThicknessMm: 18,
    sheetWidthMm: 1220,
    sheetHeightMm: 2800,
  },
  clear_glass: {
    id: 'clear_glass',
    nameFa: 'شیشه دودی',
    colorHex: '#D8E3E8',
    grainHex: '#B6CBD3',
    roughness: 0.08,
    metalness: 0.05,
    tileWidthMm: 1000,
    tileHeightMm: 1000,
    kind: 'glass',
    defaultThicknessMm: 4,
    sheetWidthMm: 2000,
    sheetHeightMm: 3000,
  },
  brushed_alu: {
    id: 'brushed_alu',
    nameFa: 'آلومینیوم',
    colorHex: '#B8C0C7',
    grainHex: '#949FA8',
    roughness: 0.24,
    metalness: 0.9,
    tileWidthMm: 400,
    tileHeightMm: 400,
    kind: 'metal',
    defaultThicknessMm: 16,
    sheetWidthMm: 1200,
    sheetHeightMm: 2400,
  },
  back_hdf: {
    id: 'back_hdf',
    nameFa: 'HDF پشتی',
    colorHex: '#E8E4DC',
    grainHex: '#D8D2C8',
    roughness: 0.78,
    metalness: 0.0,
    tileWidthMm: 800,
    tileHeightMm: 800,
    kind: 'hdf',
    defaultThicknessMm: 3,
    sheetWidthMm: 1830,
    sheetHeightMm: 2440,
  },
};

export const SWATCH_MATERIAL_IDS: MaterialId[] = [
  'white_matte',
  'natural_oak',
  'warm_cashmere',
  'smoked_walnut',
  'anthracite',
  'fluted_oak',
];

export function getMaterial(id?: MaterialId): MaterialDef {
  const finish=toKitchenFinish(id);
  const cfg=CABINET_FINISHES[finish];
  if(id && CABINET_FINISHES[id as CabinetFinishId])return {...MATERIALS.white_matte!,id,nameFa:cfg.label,colorHex:cfg.hex,kind:cfg.woodGrain?'wood':'solid'};
  return (id && MATERIALS[id]) || MATERIALS.white_matte!;
}


const legacy:Partial<Record<MaterialId,CabinetFinishId>>={white_matte:'warm-white',natural_oak:'natural-oak',smoked_walnut:'walnut',warm_cashmere:'cashmere',anthracite:'charcoal',fluted_oak:'natural-oak'};
export function toKitchenFinish(id?:MaterialId):CabinetFinishId {
  return id && CABINET_FINISHES[id as CabinetFinishId] ? id as CabinetFinishId : (id&&legacy[id])||'warm-white';
}
