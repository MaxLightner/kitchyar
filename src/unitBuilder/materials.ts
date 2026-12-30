import type { MaterialDef, MaterialId } from './types';

export const MATERIALS: Record<MaterialId, MaterialDef> = {
  natural_oak: { id: 'natural_oak', nameFa: 'بلوط طبیعی', colorHex: '#C8A476', grainHex: '#9E7748', roughness: 0.68, metalness: 0.02, tileWidthMm: 620, tileHeightMm: 1200, kind: 'wood', defaultThicknessMm: 16, sheetWidthMm: 1830, sheetHeightMm: 3660 },
  white_matte: { id: 'white_matte', nameFa: 'سفید مات', colorHex: '#F2F1ED', grainHex: '#E5E3DC', roughness: 0.56, metalness: 0.02, tileWidthMm: 800, tileHeightMm: 800, kind: 'solid', defaultThicknessMm: 16, sheetWidthMm: 1830, sheetHeightMm: 3660 },
  warm_cashmere: { id: 'warm_cashmere', nameFa: 'کشمیر گرم', colorHex: '#CFC6B9', grainHex: '#BEB4A5', roughness: 0.54, metalness: 0.02, tileWidthMm: 800, tileHeightMm: 800, kind: 'solid', defaultThicknessMm: 16, sheetWidthMm: 1830, sheetHeightMm: 3660 },
  smoked_walnut: { id: 'smoked_walnut', nameFa: 'گردویی دودی', colorHex: '#6F503C', grainHex: '#4B3426', roughness: 0.62, metalness: 0.03, tileWidthMm: 580, tileHeightMm: 1250, kind: 'wood', defaultThicknessMm: 16, sheetWidthMm: 1830, sheetHeightMm: 3660 },
  anthracite: { id: 'anthracite', nameFa: 'آنتراسیت', colorHex: '#3B4148', grainHex: '#2D3238', roughness: 0.5, metalness: 0.08, tileWidthMm: 800, tileHeightMm: 800, kind: 'solid', defaultThicknessMm: 16, sheetWidthMm: 1830, sheetHeightMm: 3660 },
  fluted_oak: { id: 'fluted_oak', nameFa: 'شیاردار بلوط', colorHex: '#BC9564', grainHex: '#846238', roughness: 0.72, metalness: 0.02, tileWidthMm: 320, tileHeightMm: 1200, kind: 'fluted', defaultThicknessMm: 18, sheetWidthMm: 1220, sheetHeightMm: 2800 },
  clear_glass: { id: 'clear_glass', nameFa: 'شیشه دودی', colorHex: '#D8E3E8', grainHex: '#B6CBD3', roughness: 0.12, metalness: 0.05, tileWidthMm: 600, tileHeightMm: 600, kind: 'glass', defaultThicknessMm: 6, sheetWidthMm: 1500, sheetHeightMm: 2500 },
  brushed_alu: { id: 'brushed_alu', nameFa: 'آلومینیوم برس‌خورده', colorHex: '#B9BFC4', grainHex: '#949BA1', roughness: 0.35, metalness: 0.85, tileWidthMm: 400, tileHeightMm: 400, kind: 'metal', defaultThicknessMm: 2, sheetWidthMm: 1000, sheetHeightMm: 2000 },
  back_hdf: { id: 'back_hdf', nameFa: 'فیبر پشت ۳ میل', colorHex: '#E8E4DA', grainHex: '#DDD7C8', roughness: 0.82, metalness: 0, tileWidthMm: 900, tileHeightMm: 900, kind: 'hdf', defaultThicknessMm: 3, sheetWidthMm: 1830, sheetHeightMm: 2440 },
};

export const MATERIAL_LIST = Object.values(MATERIALS);
