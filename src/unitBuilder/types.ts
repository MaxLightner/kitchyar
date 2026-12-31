/**
 * KitchyAR Unit Builder — Single Source of Truth Parametric CAD Types
 * All internal dimensions are stored in millimeters (mm) for manufacturing accuracy.
 */

export type UnitCategory = 'wardrobe' | 'island' | 'shelf' | 'tv_unit' | 'vitrine' | 'tall' | 'base' | 'wall' | 'decor' | 'panel';

export type JoineryMode = 'on_top' | 'between' | 'miter';

export type ThickConstruction = 'single' | 'double' | 'thick_box_5cm';

export type GrainDirection = 'length' | 'width' | 'none';

export type ParamMode = 'auto' | 'linked' | 'locked';

export type ViewFace = 'front' | 'back' | 'top' | 'right' | 'left' | 'section';

export type ToolId =
  | 'select'
  | 'draw'
  | 'split_v'
  | 'split_h'
  | 'shelf'
  | 'door'
  | 'drawer'
  | 'rod'
  | 'light'
  | 'thick_panel'
  | 'arch_niche'
  | 'move'
  | 'array'
  | 'align_s'
  | 'ruler'
  | 'erase'
  | 'fillet' | 'chamfer';

export type MaterialId =
  | import("../cad/types").CabinetFinishId
  | 'white_matte'
  | 'natural_oak'
  | 'smoked_walnut'
  | 'warm_cashmere'
  | 'anthracite'
  | 'fluted_oak'
  | 'clear_glass'
  | 'brushed_alu'
  | 'back_hdf';

export interface MaterialDef {
  id: MaterialId;
  nameFa: string;
  colorHex: string;
  grainHex: string;
  roughness: number;
  metalness: number;
  /** Physical tile repeat dimensions in mm so UV never stretches on resize */
  tileWidthMm: number;
  tileHeightMm: number;
  kind: 'solid' | 'wood' | 'fluted' | 'glass' | 'metal' | 'hdf';
  defaultThicknessMm: number;
  sheetWidthMm: number;
  sheetHeightMm: number;
}

export interface EdgeBanding {
  top: boolean; // L1
  bottom: boolean; // L2
  left: boolean; // W1
  right: boolean; // W2
}

export type PieceType =
  | 'shelf'
  | 'drawer_bank'
  | 'hanging_rod'
  | 'door_single'
  | 'door_double'
  | 'door_glass'
  | 'led_strip'
  | 'thick_shelf'
  | 'arch_niche'
  | 'frame';

export type FrameEdge = 'left' | 'right' | 'top' | 'bottom';
export interface PieceInstance {
  id: string;
  type: PieceType;
  labelFa: string;
  /** Offset from bottom of host region (mm) for shelves/rods/lights */
  offsetYmm: number;
  offsetMode: ParamMode;
  /** Height consumed inside host region (mm), e.g., drawer stack or arch */
  heightMm: number;
  heightMode: ParamMode;
  /** Setback from front face (mm) */
  frontSetbackMm: number;
  depthMode: ParamMode;
  thicknessMm: number;
  construction: ThickConstruction;
  materialId?: MaterialId;
  continuousGrain?: boolean;
  drawerCount?: number;
  drawerRatios?: number[];
  insideDrawer?: boolean;
  hingeSide?: 'left'|'right';
  opening?: 'hinge'|'lift';
  /** Canonical KitchyAR front and handle data, indexed by physical leaf/row. */
  fronts?: {door: import("../cad/types").DoorUnit; handles: import("../cad/types").HandleItem[]}[];
  /** Actual face/return trim. Width is the fascia width, not board thickness. */
  frameSide?: FrameEdge;
  frameWidthMm?: number;
  /** Linked array metadata if created by Array/Offset */
  arrayGroupId?: string;
  arrayCount?: number;
  /** Optional custom depth override (locked) */
  customDepthMm?: number;
  /** Optional local dimensions/offsets set by the common ruler. Defaults follow the opening. */
  customWidthMm?:number;
  offsetXmm?:number;
  frontBounds?:{x:number;y:number;width:number;height:number};
}

export interface RegionSplit {
  /** Split direction: 'vertical' creates left/right sub-regions; 'horizontal' creates bottom/top */
  axis: 'vertical' | 'horizontal';
  /** Position from region start (left for vertical, bottom for horizontal) in mm (center of divider) */
  positionMm: number;
  /** Ratio 0..1 when mode is 'auto' so resizing host updates child proportionally */
  ratio: number;
  mode: ParamMode;
  dividerId: string;
  dividerThicknessMm: number;
  dividerMaterialId?: MaterialId;
  dividerConstruction: ThickConstruction;
  /** Whether the divider physically exists as an MDF board (false = virtual zone split for doors/open niche) */
  hasPhysicalPanel: boolean;
  children: [RegionNode, RegionNode];
}

export interface RegionNode {
  id: string;
  labelFa: string;
  split?: RegionSplit;
  pieces: PieceInstance[];
}

export type DrawMode = 'auto' | 'panel' | 'box' | 'chain';

export interface BoxStructure {
  widthMm: number;
  heightMm: number;
  depthMm: number;
  panelThicknessMm: number;
  backThicknessMm: number;
  hasBackPanel: boolean;
  hasPlinth: boolean;
  plinthHeightMm: number;
  hasTopPanel: boolean;
  topPanelThicknessMm?: number;
  hasBottomPanel: boolean;
  hasWaterfallLeft: boolean;
  hasWaterfallRight: boolean;
  joinery: JoineryMode;
  slopeTopLeftDeltaMm: number; // Corner-drag left slope (mm drop from top)
  slopeTopRightDeltaMm: number; // Corner-drag right slope (mm drop from top)
  carcassMaterialId: MaterialId;
  frontMaterialId: MaterialId;
  backMaterialId: MaterialId;
  continuousGrain: boolean;
  /** Optional free-drawn custom internal boxes/extra panels created by Draw tool */
  extraPanels: ExtraPanel[];
  /** Decorative/free modules can consist solely of individual plates. */
  carcassEnabled?: boolean;
  profiles?: PanelProfile[];
  removedPanels?: string[];
}

export interface ProfilePoint {x:number;y:number}
export interface PanelProfile {
  id:string; nodes:ProfilePoint[];
  depthMm:number; zMm:number; thicknessMm:number; materialId:MaterialId;
  edgeIds:string[]; disabledEdges?:string[];
  corners?:Record<number,{kind:'fillet'|'chamfer';sizeMm:number;outward?:boolean}>;
  carcass?:boolean;
}
export interface ExtraPanel {
  id: string;
  labelFa: string;
  xMm: number; // center X relative to unit origin (0..width)
  yMm: number; // center Y from floor (0..height)
  zMm: number; // center Z from back (0..depth)
  widthMm: number;
  heightMm: number;
  depthMm: number;
  materialId: MaterialId;
  construction: ThickConstruction;
  joinery?: JoineryMode;
  orientation?: 'horizontal' | 'vertical';
  angleDeg?:number;
  attachment?: 'front'|'back'|'left'|'right'|'top';
  arrayGroupId?: string;
}

export interface NeighborBox {
  id: string;
  labelFa: string;
  xMm: number;
  yMm: number;
  zMm: number;
  widthMm: number;
  heightMm: number;
  depthMm: number;
}

export interface UnitArrayGroup {
  id: string;
  sourceId: string;
  memberIds: string[];
  start: {x:number;y:number};
  end: {x:number;y:number};
  count: number;
  axis: 'vertical' | 'horizontal' | 'free';
  hostRegionId?: string;
}

export interface UnitAssembly {
  schemaVersion?: number;
  id: string;
  nameFa: string;
  category: UnitCategory;
  worldXmm: number;
  worldZmm: number;
  worldYmm?:number;
  rotationDeg: number;
  structure: BoxStructure;
  rootRegion: RegionNode;
  neighbors: NeighborBox[];
  arrayGroups?: UnitArrayGroup[];
  /** Separate physical units and decorations joined by face-to-face connections, not a new enclosing cabinet. */
  modules?: UnitModule[];
  updatedAt: number;
}

export type ModuleSide='left'|'right'|'top'|'bottom';
export interface UnitModule {
  id:string;
  assembly:UnitAssembly;
  parentId:string; // 'root' or another module ID
  side:ModuleSide;
  gapMm:number;
  offsetMm:number; // along the joining edge
  boxId?:string;
}
export interface ModulePlacement {id:string;assembly:UnitAssembly;x:number;y:number;z:number;module?:UnitModule}
export interface ResolvedRegionBounds {
  id: string;
  labelFa: string;
  /** Clear interior bounds in unit-local mm: X from left outer edge, Y from floor, Z from back outer edge */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  widthMm: number;
  heightMm: number;
  depthMm: number;
  isLeaf: boolean;
  path: string[];
  parentRegionId?: string;
}

export type PartRole =
  | 'left_side'
  | 'right_side'
  | 'top'
  | 'bottom'
  | 'back'
  | 'plinth'
  | 'divider'
  | 'shelf'
  | 'door'
  | 'drawer_front'
  | 'drawer_box'
  | 'thick_skin'
  | 'thick_strip'
  | 'thick_core'
  | 'waterfall'
  | 'hanging_rod'
  | 'led_channel'
  | 'arch_preview'
  | 'extra_panel'
  | 'frame';

export interface GeometryBox3D {
  /** For a connected module, stable source identity independent of aggregate display ID. */
  moduleId?:string;
  sourceLogicalId?:string;
  /** Unique mesh ID */
  meshId: string;
  /** Logical parent ID shared across 2D & 3D selection */
  logicalId: string;
  /** Human-readable breadcrumb path */
  breadcrumb: string[];
  role: PartRole;
  labelFa: string;
  /** Center position in unit-local mm (X: 0..W, Y: 0..H, Z: 0..D where Z=0 is back, Z=D is front) */
  cx: number;
  cy: number;
  cz: number;
  sx: number;
  sy: number;
  sz: number;
  materialId: MaterialId;
  grainAxis: 'x' | 'y' | 'z' | 'none';
  continuousGrainGroup?: string;
  /** Optional slope delta for left/right side of top panel (mm) */
  slopeLeftDeltaMm?: number;
  slopeRightDeltaMm?: number;
  /** Exact frame miter polygon in unit-local X/Z millimeters. */
  miterPolygonXZ?: [number,number][];
  profileXY?: [number,number][];
  angleDeg?:number;
  /** True if decorative/pending spec (e.g. unconfirmed bending radius arch) */
  isConceptual?: boolean;
  isArch?: boolean;
  isLight?: boolean;
  isMetal?: boolean;
  isGlass?: boolean;
  isPreview?: boolean;
}

export interface CarcassPart {
  id: string;
  logicalId: string;
  labelFa: string;
  role: PartRole;
  /** Cut length (mm) along grain direction */
  lengthMm: number;
  /** Cut width (mm) */
  widthMm: number;
  thicknessMm: number;
  qty: number;
  materialId: MaterialId;
  materialNameFa: string;
  edgeBanding: EdgeBanding;
  grooveNote?: string;
  grain: GrainDirection;
  joineryNote: string;
  isConceptual?: boolean;
}

export interface HardwareItem {
  id: string;
  nameFa: string;
  qty: number;
  unitFa: string;
}

export interface ManufacturingWarning {
  id: string;
  severity: 'warn' | 'info' | 'error';
  targetId: string;
  shortFa: string;
  solutionFa: string;
}

export interface ResolvedUnit {
  unit: UnitAssembly;
  regions: ResolvedRegionBounds[];
  geometries: GeometryBox3D[];
  cutParts: CarcassPart[];
  hardware: HardwareItem[];
  warnings: ManufacturingWarning[];
  sheetEstimates: { materialId: MaterialId; nameFa: string; areaSqm: number; sheets: number }[];
  totalPartsCount: number;
  totalAreaSqm: number;
}

export type SelectionTarget =
  | { kind: 'module'; id:string }
  | { kind: 'unit'; id: string }
  | { kind: 'region'; id: string }
  | { kind: 'panel'; id: string }
  | { kind: 'piece'; id: string; regionId: string }
  | { kind: 'divider'; id: string; regionId: string }
  | { kind: 'extra'; id: string }
  | null;

export interface SnapGuide {
  axis: 'x' | 'y';
  posMm: number;
  label?: string;
}

export interface PendingDrawOperation {
  kind: 'panel' | 'box';
  orientation?: 'horizontal' | 'vertical';
  startXmm: number;
  startYmm: number;
  endXmm: number;
  endYmm: number;
  joinery: JoineryMode;
  joineryAutoDetected: boolean;
  construction: ThickConstruction;
  /** Exact smart-detected snap guides for visual overlay */
  guides?: SnapGuide[];
}

export interface UnitRulerPoint {x:number;y:number;label?:string;target?:{kind:'unit'|'module'|'piece'|'divider'|'extra'|'profile';id:string;edge:'min'|'max';axis:'x'|'y'|'z'}}
export interface RulerMeasurement {
  a:UnitRulerPoint;
  b:UnitRulerPoint;
  axis?:'horizontal'|'vertical';
  face?:ViewFace;
  moving?:0|1;
}

