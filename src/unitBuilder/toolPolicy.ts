import type { ToolId, UnitCategory, UnitAssembly, SelectionTarget, GeometryBox3D } from './types';
import { findPieceWithRegion, findRegionByDividerId } from './engine';

const REGION_TOOLS: ToolId[] = ['split_v','split_h','shelf','thick_panel','door','drawer','rod','light','arch_niche'];
export const isRegionTool = (tool: ToolId) => REGION_TOOLS.includes(tool);

export function toolAllowed(category: UnitCategory, tool: ToolId): boolean {
  if(category==='panel'&&isRegionTool(tool))return false;
  if (tool === 'rod') return category === 'wardrobe';
  if (tool === 'drawer'||tool==='door') return true;
  if (tool === 'arch_niche') return category === 'shelf' || category === 'tv_unit' || category === 'vitrine';
  return true;
}

/** The model identity, not the mesh role, determines the selection. A horizontal
 * divider may render as a shelf or multiple skins; extra panels can do the same. */
export function logicalSelection(unit: UnitAssembly, id: string, fallback?: SelectionTarget): SelectionTarget {
  const module=unit.modules?.find(m=>m.id===id||id.startsWith(m.id+'::'));if(module)return {kind:'module',id:module.id};
  const host = findRegionByDividerId(unit.rootRegion, id);
  if (host) return {kind:'divider', id, regionId:host.id};
  const entry = findPieceWithRegion(unit.rootRegion, id);
  if (entry) return {kind:'piece', id, regionId:entry.region.id};
  if (unit.structure.extraPanels.some(p=>p.id===id)) return {kind:'extra',id};
  return fallback ?? null;
}
export function geometrySelection(unit: UnitAssembly, g: GeometryBox3D): SelectionTarget {
  if(g.moduleId)return {kind:'module',id:g.moduleId};
  return logicalSelection(unit, g.logicalId, {kind:'panel', id:g.logicalId});
}
