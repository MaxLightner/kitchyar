export type UnitCategory = 'wardrobe' | 'island' | 'shelf' | 'tv_unit' | 'vitrine';
export type JoineryMode = 'on_top' | 'between' | 'miter';
export type ThickConstruction = 'single' | 'double' | 'thick_box_5cm';
export type GrainDirection = 'length' | 'width' | 'none';
export type ParamMode = 'auto' | 'linked' | 'locked';
export type MaterialId =
  | 'white_matte' | 'natural_oak' | 'smoked_walnut' | 'warm_cashmere'
  | 'anthracite' | 'fluted_oak' | 'clear_glass' | 'brushed_alu' | 'back_hdf';

export interface MaterialDef {
  id: MaterialId; nameFa: string; colorHex: string; grainHex: string;
  roughness: number; metalness: number; tileWidthMm: number; tileHeightMm: number;
  kind: 'solid' | 'wood' | 'fluted' | 'glass' | 'metal' | 'hdf';
  defaultThicknessMm: number; sheetWidthMm: number; sheetHeightMm: number;
}
export interface EdgeBanding { top: boolean; bottom: boolean; left: boolean; right: boolean; }
export type PieceType = 'shelf' | 'drawer_bank' | 'hanging_rod' | 'door_single' | 'door_double' | 'door_glass' | 'led_strip' | 'thick_shelf' | 'arch_niche';

export interface PieceInstance {
  id: string; type: PieceType; labelFa: string; offsetYmm: number; offsetMode: ParamMode;
  heightMm: number; heightMode: ParamMode; frontSetbackMm: number; depthMode: ParamMode;
  thicknessMm: number; construction: ThickConstruction; materialId?: MaterialId;
  continuousGrain?: boolean; drawerCount?: number; arrayGroupId?: string; arrayCount?: number;
  customDepthMm?: number;
}
export interface RegionSplit {
  axis: 'vertical' | 'horizontal'; positionMm: number; ratio: number; mode: ParamMode;
  dividerId: string; dividerThicknessMm: number; dividerMaterialId?: MaterialId;
  dividerConstruction: ThickConstruction; hasPhysicalPanel: boolean; children: [RegionNode, RegionNode];
}
export interface RegionNode { id: string; labelFa: string; split?: RegionSplit; pieces: PieceInstance[]; }
export interface ExtraPanel {
  id: string; labelFa: string; xMm: number; yMm: number; zMm: number;
  widthMm: number; heightMm: number; depthMm: number; materialId: MaterialId;
  construction: ThickConstruction; joinery?: JoineryMode; orientation?: 'horizontal' | 'vertical';
}
export interface BoxStructure {
  widthMm: number; heightMm: number; depthMm: number; panelThicknessMm: number; backThicknessMm: number;
  hasBackPanel: boolean; hasPlinth: boolean; plinthHeightMm: number; hasTopPanel: boolean;
  hasBottomPanel: boolean; hasWaterfallLeft: boolean; hasWaterfallRight: boolean; joinery: JoineryMode;
  slopeTopLeftDeltaMm: number; slopeTopRightDeltaMm: number;
  carcassMaterialId: MaterialId; frontMaterialId: MaterialId; backMaterialId: MaterialId;
  continuousGrain: boolean; extraPanels: ExtraPanel[];
}
export interface NeighborBox { id: string; labelFa: string; xMm: number; yMm: number; zMm: number; widthMm: number; heightMm: number; depthMm: number; }
export interface UnitAssembly {
  schemaVersion?: number; id: string; nameFa: string; category: UnitCategory;
  worldXmm: number; worldZmm: number; rotationDeg: number;
  structure: BoxStructure; rootRegion: RegionNode; neighbors: NeighborBox[]; updatedAt: number;
}
export type PartRole =
  | 'left_side' | 'right_side' | 'top' | 'bottom' | 'back' | 'plinth' | 'divider'
  | 'shelf' | 'door' | 'drawer_front' | 'drawer_box' | 'thick_skin' | 'thick_strip'
  | 'thick_core' | 'waterfall' | 'hanging_rod' | 'led_channel' | 'arch_preview' | 'extra_panel';
export interface GeometryBox3D {
  meshId: string; logicalId: string; breadcrumb: string[]; role: PartRole; labelFa: string;
  cx: number; cy: number; cz: number; sx: number; sy: number; sz: number;
  materialId: MaterialId; grainAxis: 'x' | 'y' | 'z' | 'none';
  isConceptual?: boolean; isArch?: boolean; isLight?: boolean; isMetal?: boolean; isGlass?: boolean; isPreview?: boolean;
}
export interface AssemblyCutPart {
  id: string; logicalId: string; labelFa: string; role: PartRole;
  lengthMm: number; widthMm: number; thicknessMm: number; qty: number;
  materialId: MaterialId; materialNameFa: string; edgeBanding: EdgeBanding;
  grooveNote?: string; grain: GrainDirection; joineryNote: string;
}
