import {makeBoxProfile,profileParts,profileOutline,innerProfileOutline,profileLineLimits} from './panelProfiles';
import {modulePlacements} from './moduleLayout';
import { buildDrawerParts } from '../cad/carcassParts';
import { getMaterial } from './materials';
import { buildFrameParts } from '../cad/frameManufacturing';
import { FRAME_WIDTH_OPTIONS } from '../cad/constants';
import {
  BoxStructure,
  CarcassPart,
  DrawMode,
  EdgeBanding,
  ExtraPanel,
  FrameEdge,
  GeometryBox3D,
  HardwareItem,
  JoineryMode,
  ManufacturingWarning,
  MaterialId,
  ParamMode,
  PendingDrawOperation,
  PieceInstance,
  PieceType,
  RegionNode,
  ResolvedRegionBounds,
  ResolvedUnit,
  SnapGuide,
  ThickConstruction,
  ToolId,
  UnitAssembly,
} from './types';

let idCounter = 1;
export function nextId(prefix = 'p'): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

export function roundMm(n: number): number {
  return Math.round(n * 10) / 10;
}

export function cloneUnit(unit: UnitAssembly): UnitAssembly {
  return JSON.parse(JSON.stringify(unit)) as UnitAssembly;
}

export function calcMiterAngleDeg(runMm: number, riseMm: number): number {
  if (runMm <= 0 || Math.abs(riseMm) < 0.1) return 45;
  const slopeDeg = (Math.atan2(Math.abs(riseMm), runMm) * 180) / Math.PI;
  return roundMm((90 - slopeDeg) / 2);
}

export function getJoineryLabelFa(joinery: JoineryMode): string {
  switch (joinery) {
    case 'on_top':
      return 'روی بدنه';
    case 'between':
      return 'بین بدنه';
    case 'miter':
      return 'فارسی‌بر';
  }
}

export function getConstructionLabelFa(c: ThickConstruction): string {
  switch (c) {
    case 'single':
      return 'ساده';
    case 'double':
      return 'دوبل';
    case 'thick_box_5cm':
      return '۵cm مرکب';
  }
}

const DEFAULT_EDGE_ALL: EdgeBanding = { top: true, bottom: true, left: true, right: true };
const EDGE_FRONT_ONLY: EdgeBanding = { top: true, bottom: false, left: false, right: false };
const EDGE_NONE: EdgeBanding = { top: false, bottom: false, left: false, right: false };

interface RecipeContext {
  unit: UnitAssembly;
  regions: ResolvedRegionBounds[];
  geometries: GeometryBox3D[];
  cutParts: CarcassPart[];
  hardwareMap: Map<string, HardwareItem>;
  warnings: ManufacturingWarning[];
}

function addHardware(ctx: RecipeContext, id: string, nameFa: string, qty: number, unitFa: string) {
  const existing = ctx.hardwareMap.get(id);
  if (existing) {
    existing.qty += qty;
  } else {
    ctx.hardwareMap.set(id, { id, nameFa, qty, unitFa });
  }
}

/**
 * Generates real physical GeometryBox3D AND CarcassPart entries for a horizontal panel
 * using single, double, or real multi-part 5cm thick-front box recipe (NEVER a fake solid 5cm sheet).
 */
function emitHorizontalPanelRecipe(
  ctx: RecipeContext,
  opts: {
    logicalId: string;
    breadcrumb: string[];
    labelFa: string;
    role: 'shelf' | 'top' | 'bottom' | 'divider';
    x0: number;
    x1: number;
    yBottom: number;
    z0: number;
    z1: number;
    thicknessMm: number;
    construction: ThickConstruction;
    materialId: MaterialId;
    joineryNote: string;
    edgeFrontOnly?: boolean;
  },
) {
  const widthMm = roundMm(opts.x1 - opts.x0);
  const depthMm = roundMm(opts.z1 - opts.z0);
  const cx = (opts.x0 + opts.x1) / 2;
  const cz = (opts.z0 + opts.z1) / 2;
  const mat = getMaterial(opts.materialId);
  const edge = opts.edgeFrontOnly ? EDGE_FRONT_ONLY : DEFAULT_EDGE_ALL;

  if (widthMm <= 20 || depthMm <= 20) {
    ctx.warnings.push({
      id: `tiny_${opts.logicalId}`,
      severity: 'error',
      targetId: opts.logicalId,
      shortFa: `ابعاد نامعتبر ${opts.labelFa}`,
      solutionFa: 'فضای میزبان را بزرگ‌تر کنید',
    });
    return;
  }

  if (opts.construction === 'thick_box_5cm') {
    const faceHeight = 50;
    const skinT = 16;
    const coreH = faceHeight - skinT * 2; // 18mm internal batten core
    const battenDepth = 40;
    const battenCount = Math.max(2, Math.floor(widthMm / 450) + 1);

    // Top skin
    ctx.geometries.push({
      meshId: `${opts.logicalId}_top`,
      logicalId: opts.logicalId,
      breadcrumb: opts.breadcrumb,
      role: 'thick_skin',
      labelFa: `${opts.labelFa} (رویه)`,
      cx,
      cy: opts.yBottom + skinT + coreH + skinT / 2,
      cz,
      sx: widthMm,
      sy: skinT,
      sz: depthMm,
      materialId: opts.materialId,
      grainAxis: 'x',
    });
    // Bottom skin
    ctx.geometries.push({
      meshId: `${opts.logicalId}_bot`,
      logicalId: opts.logicalId,
      breadcrumb: opts.breadcrumb,
      role: 'thick_skin',
      labelFa: `${opts.labelFa} (زیره)`,
      cx,
      cy: opts.yBottom + skinT / 2,
      cz,
      sx: widthMm,
      sy: skinT,
      sz: depthMm,
      materialId: opts.materialId,
      grainAxis: 'x',
    });
    // Front 50mm fascia strip (mitered)
    ctx.geometries.push({
      meshId: `${opts.logicalId}_front`,
      logicalId: opts.logicalId,
      breadcrumb: opts.breadcrumb,
      role: 'thick_strip',
      labelFa: `${opts.labelFa} (تسمه جلو)`,
      cx,
      cy: opts.yBottom + faceHeight / 2,
      cz: opts.z1 - skinT / 2,
      sx: widthMm,
      sy: faceHeight,
      sz: skinT,
      materialId: opts.materialId,
      grainAxis: 'x',
    });
    // Internal core battens (visualized in exploded view)
    for (let i = 0; i < battenCount; i++) {
      const frac = battenCount === 1 ? 0.5 : i / (battenCount - 1);
      const bx = opts.x0 + 30 + frac * Math.max(0, widthMm - 60);
      ctx.geometries.push({
        meshId: `${opts.logicalId}_core_${i}`,
        logicalId: opts.logicalId,
        breadcrumb: opts.breadcrumb,
        role: 'thick_core',
        labelFa: `${opts.labelFa} (کلاف داخلی)`,
        cx: bx,
        cy: opts.yBottom + skinT + coreH / 2,
        cz: opts.z0 + (depthMm - skinT) / 2,
        sx: battenDepth,
        sy: coreH,
        sz: Math.max(40, depthMm - skinT - 8),
        materialId: 'white_matte',
        grainAxis: 'z',
      });
    }

    // Real multi-part BOM (NEVER a fake 50mm solid sheet)
    ctx.cutParts.push(
      {
        id: `${opts.logicalId}_cut_skins`,
        logicalId: opts.logicalId,
        labelFa: `${opts.labelFa} — رویه و زیره`,
        role: 'thick_skin',
        lengthMm: widthMm,
        widthMm: roundMm(depthMm - skinT),
        thicknessMm: skinT,
        qty: 2,
        materialId: opts.materialId,
        materialNameFa: mat.nameFa,
        edgeBanding: { top: true, bottom: false, left: true, right: true },
        grain: 'length',
        joineryNote: 'فارسی ۴۵° لبه جلو + چسب و کلاف',
      },
      {
        id: `${opts.logicalId}_cut_fascia`,
        logicalId: opts.logicalId,
        labelFa: `${opts.labelFa} — تسمه نما ۵cm`,
        role: 'thick_strip',
        lengthMm: widthMm,
        widthMm: faceHeight,
        thicknessMm: skinT,
        qty: 1,
        materialId: opts.materialId,
        materialNameFa: mat.nameFa,
        edgeBanding: DEFAULT_EDGE_ALL,
        grain: 'length',
        joineryNote: 'فارسی ۴۵° دو سر',
      },
      {
        id: `${opts.logicalId}_cut_core`,
        logicalId: opts.logicalId,
        labelFa: `${opts.labelFa} — کلاف داخلی ۱۸mm`,
        role: 'thick_core',
        lengthMm: roundMm(Math.max(40, depthMm - skinT - 8)),
        widthMm: battenDepth,
        thicknessMm: coreH,
        qty: battenCount,
        materialId: 'white_matte',
        materialNameFa: 'لایی/کلاف داخلی',
        edgeBanding: EDGE_NONE,
        grain: 'none',
        joineryNote: 'اسکلت داخلی مرکب',
      },
    );

    if (depthMm < 120) {
      ctx.warnings.push({
        id: `thick_depth_${opts.logicalId}`,
        severity: 'warn',
        targetId: opts.logicalId,
        shortFa: `عمق کم نمای ۵cm`,
        solutionFa: 'حداقل عمق ۱۲cm برای کلاف داخلی',
      });
    }
    return;
  }

  if (opts.construction === 'double') {
    const layerT = opts.thicknessMm;
    ctx.geometries.push(
      {
        meshId: `${opts.logicalId}_d1`,
        logicalId: opts.logicalId,
        breadcrumb: opts.breadcrumb,
        role: opts.role,
        labelFa: `${opts.labelFa} (لایه بالا)`,
        cx,
        cy: opts.yBottom + layerT + layerT / 2,
        cz,
        sx: widthMm,
        sy: layerT,
        sz: depthMm,
        materialId: opts.materialId,
        grainAxis: 'x',
      },
      {
        meshId: `${opts.logicalId}_d2`,
        logicalId: opts.logicalId,
        breadcrumb: opts.breadcrumb,
        role: opts.role,
        labelFa: `${opts.labelFa} (لایه زیر)`,
        cx,
        cy: opts.yBottom + layerT / 2,
        cz,
        sx: widthMm,
        sy: layerT,
        sz: depthMm,
        materialId: opts.materialId,
        grainAxis: 'x',
      },
    );
    ctx.cutParts.push({
      id: `${opts.logicalId}_cut_dbl`,
      logicalId: opts.logicalId,
      labelFa: `${opts.labelFa} (دوبل ${layerT * 2}mm)`,
      role: opts.role,
      lengthMm: widthMm,
      widthMm: depthMm,
      thicknessMm: layerT,
      qty: 2,
      materialId: opts.materialId,
      materialNameFa: mat.nameFa,
      edgeBanding: edge,
      grain: 'length',
      joineryNote: `${opts.joineryNote} · دوبل پرسی`,
    });
    return;
  }

  // Standard single MDF board
  ctx.geometries.push({
    meshId: opts.logicalId,
    logicalId: opts.logicalId,
    breadcrumb: opts.breadcrumb,
    role: opts.role,
    labelFa: opts.labelFa,
    cx,
    cy: opts.yBottom + opts.thicknessMm / 2,
    cz,
    sx: widthMm,
    sy: opts.thicknessMm,
    sz: depthMm,
    materialId: opts.materialId,
    grainAxis: 'x',
  });
  ctx.cutParts.push({
    id: `${opts.logicalId}_cut`,
    logicalId: opts.logicalId,
    labelFa: opts.labelFa,
    role: opts.role,
    lengthMm: widthMm,
    widthMm: depthMm,
    thicknessMm: opts.thicknessMm,
    qty: 1,
    materialId: opts.materialId,
    materialNameFa: mat.nameFa,
    edgeBanding: edge,
    grain: 'length',
    joineryNote: opts.joineryNote,
  });

  if (opts.role === 'shelf' && widthMm > 900 && opts.thicknessMm <= 16) {
    ctx.warnings.push({
      id: `sag_${opts.logicalId}`,
      severity: 'warn',
      targetId: opts.logicalId,
      shortFa: `دهانه بلند ${Math.round(widthMm / 10)}cm`,
      solutionFa: 'تبدیل به دوبل، ۵cm یا افزودن جداکننده',
    });
  }
}

export function getEffectivePieceThickness(p: PieceInstance): number {
  if (p.construction === 'thick_box_5cm'||(p.type==='thick_shelf'&&p.construction==='single')) return 50;
  if (p.construction === 'double') return p.thicknessMm * 2;
  return p.thicknessMm;
}

/** Trim shares the production frame recipe with the main kitchen editor.
 * Clear front aperture is distinct from structural interior bounds. */
export function frameInsets(node: RegionNode) {
  const width = (side: FrameEdge) => node.pieces.find(p=>p.type==='frame' && p.frameSide===side)?.frameWidthMm ?? 0;
  return {left:width('left'),right:width('right'),top:width('top'),bottom:width('bottom')};
}

function emitRegionFrames(ctx: RecipeContext, node: RegionNode, bounds: {x0:number;x1:number;y0:number;y1:number;z0:number;z1:number}, path:string[]) {
  const frames=node.pieces.filter(p=>p.type==='frame'&&p.frameSide&&p.frameWidthMm);
  if(!frames.length)return;
  const {x0,x1,y0,y1,z1}=bounds;
  const stock=buildFrameParts({
    width:(x1-x0)/10,height:(y1-y0)/10,depth:(z1-bounds.z0)/10+2,plinth:0,countertopCm:0,
    frames:frames.map(p=>({id:p.id,side:p.frameSide!,widthCm:p.frameWidthMm!/10}))
  });
  for(const part of stock){
    const piece=frames.find(p=>p.id===part.frameId);
    if(!piece)continue;
    const materialId=piece.materialId??ctx.unit.structure.frontMaterialId;
    const mat=getMaterial(materialId);
    const [a,b,c,A,B,C]=part.stock.map(v=>v*10);
    const sx=A-a,sy=B-b,sz=C-c;
    const dimensions=[sx,sy,sz].sort((a,b)=>b-a);
    const zOrigin=bounds.z0;
    ctx.geometries.push({
      meshId:part.id,logicalId:piece.id,breadcrumb:[...path,piece.labelFa],role:'frame',labelFa:piece.labelFa,
      cx:x0+(a+A)/2,cy:y0+(b+B)/2,cz:zOrigin+(c+C)/2,sx,sy,sz,materialId,
      grainAxis:piece.frameSide==='left'||piece.frameSide==='right'?'y':'x',
      miterPolygonXZ:part.miterPolygonXZ?.map(([x,z])=>[x0+x*10,zOrigin+z*10])
    });
    ctx.cutParts.push({
      id:part.id+'_cut',logicalId:piece.id,labelFa:piece.labelFa+' — '+(part.kind==='trim-front'?'نما':'برگشت'),
      role:'frame',lengthMm:roundMm(dimensions[0]),widthMm:roundMm(dimensions[1]),thicknessMm:roundMm(dimensions[2]),qty:1,
      materialId,materialNameFa:mat.nameFa,edgeBanding:EDGE_FRONT_ONLY,grain:'length',
      joineryNote:part.miterPolygonXZ?'فارسی‌بر ۴۵° مطابق فریم اصلی':'فریم نما / برگشت'
    });
  }
}

function resolveRegionRecursive(
  ctx: RecipeContext,
  node: RegionNode,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  path: string[],
  parentRegionId?: string,
  roofBottomAtX?: (xMm: number) => number,
  inheritedFront?: {x0:number;x1:number;y0:number;y1:number},
) {
  const s = ctx.unit.structure;
  // When the unit has a sloped roof, keep interior regions & front pieces safely below the lowest roof edge spanning [x0, x1]
  const effY1 = roofBottomAtX
    ? Math.max(y0 + 1, Math.min(y1, roofBottomAtX(x0), roofBottomAtX(x1)))
    : y1;
  const widthMm = roundMm(x1 - x0);
  const heightMm = roundMm(effY1 - y0);
  const depthMm = roundMm(z1 - z0);
  const myPath = [...path, node.labelFa];

  ctx.regions.push({
    id: node.id,
    labelFa: node.labelFa,
    x0: roundMm(x0),
    x1: roundMm(x1),
    y0: roundMm(y0),
    y1: roundMm(effY1),
    z0: roundMm(z0),
    z1: roundMm(z1),
    widthMm,
    heightMm,
    depthMm,
    isLeaf: !node.split,
    path: myPath,
    parentRegionId,
  });

  if (widthMm < 40 || heightMm < 40) {
    ctx.warnings.push({
      id: `region_small_${node.id}`,
      severity: 'error',
      targetId: node.id,
      shortFa: `دهانه خیلی کوچک`,
      solutionFa: 'تقسیم را جابه‌جا یا حذف کنید',
    });
  }

  const inset=frameInsets(node);
  const openingX0=Math.max(x0+inset.left,inheritedFront?.x0??x0),openingX1=Math.min(x1-inset.right,inheritedFront?.x1??x1);
  const openingY0=Math.max(y0+inset.bottom,inheritedFront?.y0??y0),openingY1=Math.min(effY1-inset.top,inheritedFront?.y1??effY1);
  const frontClip={x0:openingX0,x1:openingX1,y0:openingY0,y1:openingY1};
  emitRegionFrames(ctx,node,{x0,x1,y0,y1:effY1,z0,z1},myPath);

  // Emit pieces attached to this region
  for (const piece of node.pieces) {
    const custom=piece.frontBounds;
    const frontX0=custom?x0+custom.x:openingX0,frontX1=custom?frontX0+custom.width:openingX1;
    const frontY0=custom?y0+custom.y:openingY0,frontY1=custom?frontY0+custom.height:openingY1;
    const frontW=frontX1-frontX0,frontH=frontY1-frontY0;
    if(custom&&(frontX0<openingX0-.1||frontX1>openingX1+.1||frontY0<openingY0-.1||frontY1>openingY1+.1))ctx.warnings.push({id:'front_bounds_'+piece.id,severity:'warn',targetId:piece.id,shortFa:'نما خارج از دهانه معمول است',solutionFa:'اندازه دستی حفظ شده است'});
    const pieceMatId = piece.materialId ?? s.carcassMaterialId;
    const mat = getMaterial(pieceMatId);
    const frontMatId = piece.materialId ?? s.frontMaterialId;
    const frontMat = getMaterial(frontMatId);
    const setback = piece.frontSetbackMm ?? 0;
    const effectiveDepth =
      piece.depthMode === 'locked' && piece.customDepthMm
        ? Math.max(1,piece.customDepthMm)
        : Math.max(0, depthMm - setback);
    const pz0 = z1 - setback - effectiveDepth;
    const pz1 = z1 - setback;
    const piecePath = [...myPath, piece.labelFa];

    if (piece.type === 'frame') continue;
    if (piece.type === 'shelf' || piece.type === 'thick_shelf') {
      const thickness=getEffectivePieceThickness(piece);
      const clampedY = piece.offsetMode==='auto'?Math.max(y0,Math.min(effY1-thickness,y0+piece.offsetYmm)):y0+piece.offsetYmm;
      if(clampedY<y0||clampedY+thickness>effY1)ctx.warnings.push({id:'outside_'+piece.id,severity:'warn',targetId:piece.id,shortFa:'طبقه بیرون از دهانه است',solutionFa:'موقعیت انتخابی حفظ شده است'});
      const constr: ThickConstruction =
        piece.type === 'thick_shelf' && piece.construction === 'single'
          ? 'thick_box_5cm'
          : piece.construction;
      emitHorizontalPanelRecipe(ctx, {
        logicalId: piece.id,
        breadcrumb: piecePath,
        labelFa: piece.labelFa,
        role: 'shelf',
        x0:x0+(piece.offsetXmm??0),
        x1:x0+(piece.offsetXmm??0)+(piece.customWidthMm??widthMm),
        yBottom: clampedY,
        z0: pz0,
        z1: pz1,
        thicknessMm: piece.thicknessMm,
        construction: constr,
        materialId: pieceMatId,
        joineryNote: 'پیچ فیکس / پین طبقه',
        edgeFrontOnly: true,
      });
      addHardware(ctx, 'shelf_pin', 'پین طبقه', 4, 'عدد');
    } else if (piece.type === 'hanging_rod') {
      const clampedY = piece.offsetMode==='auto'?Math.max(y0+13,Math.min(effY1-13,y0+piece.offsetYmm)):y0+piece.offsetYmm;
      const rodZ = z0 + depthMm * 0.56;
      ctx.geometries.push({
        meshId: piece.id,
        logicalId: piece.id,
        breadcrumb: piecePath,
        role: 'hanging_rod',
        labelFa: piece.labelFa,
        cx: (x0 + x1) / 2,
        cy: clampedY,
        cz: rodZ,
        sx: Math.max(40, widthMm - 6),
        sy: 26,
        sz: 16,
        materialId: 'brushed_alu',
        grainAxis: 'none',
        isMetal: true,
      });
      addHardware(ctx, 'oval_rod', 'لوله رخت‌آویز', roundMm((widthMm - 6) / 1000), 'متر');
      addHardware(ctx, 'rod_flange', 'فلنج رخت‌آویز', 2, 'عدد');
    } else if (piece.type === 'drawer_bank') {
      const count = Math.max(1, Math.min(12,Math.round(piece.drawerCount ?? 3)));
      const totalH = custom?frontH-6:piece.heightMode==='locked'?piece.heightMm:Math.min(frontH-6,Math.max(0,piece.heightMm||540));
      if(frontW<400||totalH<count*80+3*(count-1)||depthMm<180)ctx.warnings.push({id:'drawer_fit_'+piece.id,severity:'warn',targetId:piece.id,shortFa:'اندازه کشو خارج از محدوده معمول',solutionFa:'محدودیت ریل و ساخت را بررسی کنید'});
      if(frontW<=6||totalH<=3*(count-1))continue;
      const gap = 3;
      const ratios=piece.drawerRatios?.length===count-1&&piece.drawerRatios.every((v,i,a)=>v>0&&v<1&&(!i||v>a[i-1]))?[0,...piece.drawerRatios,1]:Array.from({length:count+1},(_,i)=>i/count);
      const heights=ratios.slice(1).map((v,i)=>roundMm((v-ratios[i])*totalH-gap*((i===0||i===count-1)?0.5:1)));
      // A single drawer has no inter-front gap.
      if(count===1)heights[0]=totalH;
      if(heights.some(v=>v<=0)){ctx.warnings.push({id:'drawer_height_'+piece.id,severity:'error',targetId:piece.id,shortFa:'ارتفاع نمای کشو کافی نیست',solutionFa:'تعداد یا نسبت ارتفاع کشو را اصلاح کنید'});continue;}
      const baseY = custom?frontY0+3:piece.offsetMode==='auto'?Math.max(frontY0+3,Math.min(frontY1-3-totalH,y0+piece.offsetYmm)):y0+piece.offsetYmm;
      const boxDepth = Math.min(550, Math.floor((depthMm - (piece.insideDrawer?48:18)) / 50) * 50);
      const innerClearW=frontW-26;
      let dy0=baseY;
      for(let i=0;i<count;i++){
        const faceH=heights[i],boxSideH=Math.max(40,faceH-32);
        const frontZ=piece.insideDrawer?z1-18:z1+9;
        ctx.geometries.push({
          meshId:piece.id+'_f_'+i,logicalId:piece.id,breadcrumb:piecePath,role:'drawer_front',labelFa:piece.labelFa+' ('+(i+1)+')',
          cx:(frontX0+frontX1)/2,cy:dy0+faceH/2,cz:frontZ,sx:frontW-6,sy:faceH,sz:16,materialId:piece.fronts?.[i]?.door.finish??frontMatId,grainAxis:'x',
          continuousGrainGroup:piece.continuousGrain??s.continuousGrain?piece.id:undefined
        });
        const drawerStock=innerClearW>64&&boxDepth>50&&faceH>32?buildDrawerParts(innerClearW/10,boxSideH/10,boxDepth/10):[];
        const baseX=(frontX0+frontX1)/2-innerClearW/2,baseZ=z1-boxDepth-(piece.insideDrawer?30:4);
        for(const part of drawerStock)for(const [j,solid] of part.solids.entries()){
          const [x,y,z,X,Y,Z]=solid.map(v=>v*10);
          ctx.geometries.push({meshId:piece.id+'_b_'+i+'_'+part.id+'_'+j,logicalId:piece.id,breadcrumb:piecePath,role:'drawer_box',labelFa:part.id,cx:baseX+(x+X)/2,cy:dy0+12+(y+Y)/2,cz:baseZ+(z+Z)/2,sx:X-x,sy:Y-y,sz:Z-z,materialId:part.id==='drawer-bottom'?'back_hdf':'white_matte',grainAxis:'none'});
        }
        const cut=(suffix:string,role:CarcassPart['role'],labelFa:string,lengthMm:number,widthMm:number,thicknessMm:number,qty:number,materialId:MaterialId,edgeBanding:EdgeBanding,grain:CarcassPart['grain'],joineryNote:string)=>{
          ctx.cutParts.push({id:piece.id+'_cut_'+i+'_'+suffix,logicalId:piece.id,labelFa,role,lengthMm:roundMm(lengthMm),widthMm:roundMm(widthMm),thicknessMm,qty,materialId,materialNameFa:getMaterial(materialId).nameFa,edgeBanding,grain,joineryNote});
        };
        cut('front','drawer_front','نمای کشو '+(i+1),frontW-6,faceH,16,1,piece.fronts?.[i]?.door.finish??frontMatId,DEFAULT_EDGE_ALL,'length','نمای کشو');
        for(const part of drawerStock){
          const [x,y,z,X,Y,Z]=part.stock.map(v=>v*10);
          const dims=[X-x,Y-y,Z-z].sort((a,b)=>b-a);
          cut(part.id.replace('drawer-',''),'drawer_box',part.id,dims[0],dims[1],dims[2],1,part.id==='drawer-bottom'?'back_hdf':'white_matte',part.id==='drawer-bottom'?EDGE_NONE:EDGE_FRONT_ONLY,'none',part.id==='drawer-bottom'?'کف در شیار':'مونتاژ کشو');
        }
        dy0+=faceH+gap;
      }
      if(boxDepth>50&&innerClearW>64)addHardware(ctx, 'drawer_rail', `ریل ساچمه‌ای ${boxDepth / 10}cm`, count, 'جفت');
      addHardware(ctx, 'handle_bar', 'دستگیره کشو', count, 'عدد');
    } else if (
      piece.type === 'door_single' ||
      piece.type === 'door_double' ||
      piece.type === 'door_glass'
    ) {
      const gap = 3;
      const isDouble = piece.type === 'door_double' || (piece.type === 'door_glass' && frontW >= 806);
      const isGlass = piece.type === 'door_glass';
      const doorMatId: MaterialId = isGlass ? 'clear_glass' : frontMatId;
      const doorMat = getMaterial(doorMatId);
      const doorH = roundMm(frontH - gap * 2);
      const leafCount = isDouble ? 2 : 1;
      const leafW = roundMm((frontW - gap * (leafCount + 1)) / leafCount);

      if (leafW < 100 || doorH < 100){ctx.warnings.push({id:'door_min_'+piece.id,severity:'error',targetId:piece.id,shortFa:'لنگه درب کوچکتر از ۱۰ سانت است',solutionFa:'ابعاد دهانه یا تعداد لنگه را اصلاح کنید'});continue;}
      if (leafW < 400 || leafW > 600) {
        ctx.warnings.push({
          id: `door_wide_${piece.id}`,
          severity: 'warn',
          targetId: piece.id,
          shortFa: `عرض نامناسب درب ${Math.round(leafW / 10)}cm`,
          solutionFa: 'عرض دهانه یا تعداد لنگه‌ها را اصلاح کنید',
        });
      }

      for (let i = 0; i < leafCount; i++) {
        const lx = frontX0 + gap + i * (leafW + gap) + leafW / 2;
        ctx.geometries.push({
          meshId: `${piece.id}_leaf_${i}`,
          logicalId: piece.id,
          breadcrumb: piecePath,
          role: 'door',
          labelFa: isDouble ? `${piece.labelFa} (${i === 0 ? 'چپ' : 'راست'})` : piece.labelFa,
          cx: lx,
          cy: frontY0 + frontH / 2,
          cz: z1 + 10,
          sx: leafW,
          sy: doorH,
          sz: isGlass ? 20 : 16,
          materialId: piece.fronts?.[i]?.door.finish??doorMatId,
          grainAxis: 'y',
          isGlass:piece.fronts?.[i]?.door.doorStyle?piece.fronts[i].door.doorStyle!.startsWith('glass'):isGlass,
          continuousGrainGroup: piece.continuousGrain ?? s.continuousGrain ? piece.id : undefined,
        });
      }

      for(let i=0;i<leafCount;i++){
        const native=piece.fronts?.[i]?.door,finish=native?.finish??doorMatId;
        const glass=native?.doorStyle?native.doorStyle.startsWith('glass'):isGlass;
        const ratios=[0,...(native?.drawerRatios??[]),1];
        for(let row=0;row<ratios.length-1;row++){
          const h=ratios.length===2?doorH:roundMm(doorH*(ratios[row+1]-ratios[row])-3);
          if(h<=0)continue;
          ctx.cutParts.push({id:`${piece.id}_cut_door_${i}_${row}`,logicalId:piece.id,labelFa:piece.labelFa,role:'door',lengthMm:h,widthMm:leafW,thicknessMm:glass?8:16,qty:1,materialId:glass?'clear_glass':finish,materialNameFa:getMaterial(glass?'clear_glass':finish).nameFa,edgeBanding:glass?EDGE_NONE:DEFAULT_EDGE_ALL,grain:glass?'none':'length',joineryNote:native?.doorStyle==='glass-grid'?'شیشه قابدار - قطعات قاب نیازمند تکمیل نقشه ساخت':native?.doorStyle==='cnc'||native?.doorStyle==='shaker'?'ماشین‌کاری CNC / شیکر':glass?'شیشه':'لولا آرام‌بند'});
        }
      }
      const hingePerLeaf = doorH > 1600 ? 4 : doorH > 1000 ? 3 : 2;
      addHardware(ctx, 'hinge_soft', 'لولا آرام‌بند', hingePerLeaf * leafCount, 'عدد');
    } else if (piece.type === 'led_strip') {
      const stripY = Math.max(y0 + 4, Math.min(effY1 - 4, y0 + piece.offsetYmm));
      ctx.geometries.push({
        meshId: piece.id,
        logicalId: piece.id,
        breadcrumb: piecePath,
        role: 'led_channel',
        labelFa: piece.labelFa,
        cx: (x0 + x1) / 2,
        cy: stripY,
        cz: z1 - 55,
        sx: Math.max(60, widthMm - 20),
        sy: 8,
        sz: 14,
        materialId: 'brushed_alu',
        grainAxis: 'none',
        isLight: true,
      });
      addHardware(ctx, 'led_profile', 'پروفیل LED دفنی', roundMm((widthMm - 20) / 1000), 'متر');
      ctx.warnings.push({
        id: `led_info_${piece.id}`,
        severity: 'info',
        targetId: piece.id,
        shortFa: 'مسیر سیم و جای ترانس',
        solutionFa: 'شیار ۱۰×۸mm در سقف/پشتی',
      });
    } else if (piece.type === 'arch_niche') {
      // Spec §7.3: Unconfirmed bending radius must be marked conceptual, NEVER emit fake BOM
      ctx.geometries.push({
        meshId: piece.id,
        logicalId: piece.id,
        breadcrumb: piecePath,
        role: 'arch_preview',
        labelFa: piece.labelFa,
        cx: (x0 + x1) / 2,
        cy: y0 + heightMm / 2,
        cz: z1 - 24,
        sx: widthMm,
        sy: heightMm,
        sz: 24,
        materialId: piece.materialId ?? s.frontMaterialId,
        grainAxis: 'y',
        isConceptual: true,
        isArch: true,
      });
      ctx.cutParts.push({
        id: `${piece.id}_cut_concept`,
        logicalId: piece.id,
        labelFa: `${piece.labelFa} (طرح مفهومی قوس)`,
        role: 'arch_preview',
        lengthMm: heightMm,
        widthMm: widthMm,
        thicknessMm: 16,
        qty: 1,
        materialId: pieceMatId,
        materialNameFa: mat.nameFa,
        edgeBanding: EDGE_NONE,
        grain: 'none',
        joineryNote: 'نیازمند تعیین روش خم و حداقل شعاع کارگاه',
        isConceptual: true,
      });
      ctx.warnings.push({
        id: `arch_spec_${piece.id}`,
        severity: 'warn',
        targetId: piece.id,
        shortFa: 'قوس نیازمند روش ساخت',
        solutionFa: 'حداقل شعاع/چاک‌زنی را مشخص کنید',
      });
    }
  }

  // Recurse into split children
  if (node.split) {
    const sp = node.split;
    const divT = sp.hasPhysicalPanel ? sp.dividerThicknessMm : 0;
    const divMatId = sp.dividerMaterialId ?? s.carcassMaterialId;
    const divMat = getMaterial(divMatId);
    const totalSpan = sp.axis === 'vertical' ? widthMm : heightMm;

    let posMm = sp.mode === 'auto' ? sp.ratio * totalSpan : sp.positionMm;
    const minMargin = Math.min(totalSpan/2, 1+divT/2);
    posMm = Math.max(minMargin, Math.min(totalSpan - minMargin, posMm));

    if (sp.axis === 'vertical') {
      const divLeft = x0 + posMm - divT / 2;
      const divRight = x0 + posMm + divT / 2;
      if (sp.hasPhysicalPanel) {
        const divX = x0 + posMm;
        const topLeft=roofBottomAtX?Math.min(y1,roofBottomAtX(divLeft)):y1,topRight=roofBottomAtX?Math.min(y1,roofBottomAtX(divRight)):y1;
        const divTopY=(topLeft+topRight)/2;
        const divH = Math.max(1, roundMm(divTopY - y0));
        const divSlopeL = roofBottomAtX
          ? Math.max(0, roundMm(divTopY - Math.min(y1, roofBottomAtX(divLeft))))
          : 0;
        const divSlopeR = roofBottomAtX
          ? Math.max(0, roundMm(divTopY - Math.min(y1, roofBottomAtX(divRight))))
          : 0;
        const divPath = [...myPath, 'جداکننده عمودی'];
        ctx.geometries.push({
          meshId: sp.dividerId,
          logicalId: sp.dividerId,
          breadcrumb: divPath,
          role: 'divider',
          labelFa: 'جداکننده عمودی',
          cx: divX,
          cy: y0 + divH / 2,
          cz: (z0 + z1) / 2,
          sx: divT,
          sy: divH,
          sz: depthMm,
          materialId: divMatId,
          grainAxis: 'y',
          profileXY:roofBottomAtX?[[divLeft,y0],[divRight,y0],[divRight,Math.max(y0+1,topRight)],[divLeft,Math.max(y0+1,topLeft)]]:undefined,
        });
        ctx.cutParts.push({
          id: `${sp.dividerId}_cut`,
          logicalId: sp.dividerId,
          labelFa: 'جداکننده عمودی',
          role: 'divider',
          lengthMm: Math.max(1,topLeft-y0,topRight-y0),
          widthMm: depthMm,
          thicknessMm: divT,
          qty: 1,
          materialId: divMatId,
          materialNameFa: divMat.nameFa,
          edgeBanding: EDGE_FRONT_ONLY,
          grain: 'length',
          joineryNote: roofBottomAtX ? 'برش اریب زیر سقف' : 'پیچ فیکس از بالا/کف',
        });
      }
      resolveRegionRecursive(ctx, sp.children[0], x0, divLeft, y0, y1, z0, z1, myPath, node.id, roofBottomAtX,frontClip);
      resolveRegionRecursive(ctx, sp.children[1], divRight, x1, y0, y1, z0, z1, myPath, node.id, roofBottomAtX,frontClip);
    } else {
      const divBottom = y0 + posMm - divT / 2;
      const divTop = y0 + posMm + divT / 2;
      if (sp.hasPhysicalPanel) {
        emitHorizontalPanelRecipe(ctx, {
          logicalId: sp.dividerId,
          breadcrumb: [...myPath, 'جداکننده افقی'],
          labelFa: 'جداکننده افقی',
          role: 'divider',
          x0,
          x1,
          yBottom: divBottom,
          z0,
          z1,
          thicknessMm: divT,
          construction: sp.dividerConstruction,
          materialId: divMatId,
          joineryNote: 'تقسیم افقی سازه‌ای',
          edgeFrontOnly: true,
        });
      }
      resolveRegionRecursive(ctx, sp.children[0], x0, x1, y0, divBottom, z0, z1, myPath, node.id, roofBottomAtX,frontClip);
      resolveRegionRecursive(ctx, sp.children[1], x0, x1, divTop, y1, z0, z1, myPath, node.id, roofBottomAtX,frontClip);
    }
  }
}

/**
 * Single Source of Truth Resolver:
 * Converts UnitAssembly -> Regions + 3D/2D Geometries + Cut Master BOM + Hardware + Warnings
 */
function resolveSingleUnit(unit: UnitAssembly): ResolvedUnit {
  const s = unit.structure;
  const t = s.panelThicknessMm;
  const backT = s.hasBackPanel ? s.backThicknessMm : 0;
  const plinthH = s.hasPlinth ? s.plinthHeightMm : 0;
  const wfLeftT = s.hasWaterfallLeft ? 50 : 0;
  const wfRightT = s.hasWaterfallRight ? 50 : 0;

  const ctx: RecipeContext = {
    unit,
    regions: [],
    geometries: [],
    cutParts: [],
    hardwareMap: new Map(),
    warnings: [],
  };

  const carcassMat = getMaterial(s.carcassMaterialId);
  const frontMat = getMaterial(s.frontMaterialId);
  const backMat = getMaterial(s.backMaterialId);

  const boxX0 = wfLeftT;
  const boxX1 = s.widthMm - wfRightT;
  const boxW = Math.max(1, boxX1 - boxX0);
  const boxY0 = plinthH;
  const boxY1 = s.heightMm;
  const boxH = Math.max(1, boxY1 - boxY0);

  const topT = s.hasTopPanel ? (s.topPanelThicknessMm??(unit.category === 'island' ? 50 : t)) : 0;
  const botT = s.hasBottomPanel ? t : 0;
  const slopeLeftDelta = Math.max(0, Math.min(Math.max(0,boxH-topT-botT-1), s.slopeTopLeftDeltaMm || 0));
  const slopeRightDelta = Math.max(0, Math.min(Math.max(0,boxH-topT-botT-1), s.slopeTopRightDeltaMm || 0));
  const slopeRiseAbs = Math.abs(slopeRightDelta - slopeLeftDelta);
  const hasSlope = slopeLeftDelta > 0.5 || slopeRightDelta > 0.5;
  const slopeDelta = Math.max(slopeLeftDelta, slopeRightDelta);

  // Side panel & top/bottom dimensions depend directly on JoineryMode!
  const isOnTop = s.joinery === 'on_top';
  const isMiter = s.joinery === 'miter';
  const sideBottomY = isOnTop ? boxY0 + botT : boxY0;
  const sideTopYLeft = (isOnTop ? boxY1 - topT : boxY1) - slopeLeftDelta;
  const sideTopYRight = (isOnTop ? boxY1 - topT : boxY1) - slopeRightDelta;
  const leftSideH = roundMm(sideTopYLeft - sideBottomY);
  const rightSideH = roundMm(sideTopYRight - sideBottomY);

  const horizX0 = isOnTop ? boxX0 : boxX0 + t;
  const horizX1 = isOnTop ? boxX1 : boxX1 - t;
  const horizW = roundMm(horizX1 - horizX0);

  const joineryNoteBase = isMiter
    ? `فارسی ${calcMiterAngleDeg(boxW, slopeRiseAbs)}°`
    : isOnTop
      ? 'سقف/کف روی بدنه'
      : 'سقف/کف بین بدنه';

  if(s.carcassEnabled!==false){
  // Left Structural Side Panel
  ctx.geometries.push({
    meshId: 'panel_left_side',
    logicalId: 'panel_left_side',
    breadcrumb: [unit.nameFa, 'بدنه چپ'],
    role: 'left_side',
    labelFa: 'بدنه چپ',
    cx: boxX0 + t / 2,
    cy: sideBottomY + leftSideH / 2,
    cz: s.depthMm / 2,
    sx: t,
    sy: leftSideH,
    sz: s.depthMm,
    materialId: s.carcassMaterialId,
    grainAxis: 'y',
  });
  ctx.cutParts.push({
    id: 'cut_left_side',
    logicalId: 'panel_left_side',
    labelFa: 'بدنه چپ',
    role: 'left_side',
    lengthMm: leftSideH,
    widthMm: s.depthMm,
    thicknessMm: t,
    qty: 1,
    materialId: s.carcassMaterialId,
    materialNameFa: carcassMat.nameFa,
    edgeBanding: { top: false, bottom: false, left: true, right: false },
    grooveNote: s.hasBackPanel ? `شیار پشتی ${backT}mm` : undefined,
    grain: 'length',
    joineryNote: slopeLeftDelta > 0.5 ? `برش اریب ${calcMiterAngleDeg(boxW, slopeRiseAbs)}°` : joineryNoteBase,
  });

  // Right Structural Side Panel
  ctx.geometries.push({
    meshId: 'panel_right_side',
    logicalId: 'panel_right_side',
    breadcrumb: [unit.nameFa, 'بدنه راست'],
    role: 'right_side',
    labelFa: 'بدنه راست',
    cx: boxX1 - t / 2,
    cy: sideBottomY + rightSideH / 2,
    cz: s.depthMm / 2,
    sx: t,
    sy: rightSideH,
    sz: s.depthMm,
    materialId: s.carcassMaterialId,
    grainAxis: 'y',
  });
  ctx.cutParts.push({
    id: 'cut_right_side',
    logicalId: 'panel_right_side',
    labelFa: 'بدنه راست',
    role: 'right_side',
    lengthMm: rightSideH,
    widthMm: s.depthMm,
    thicknessMm: t,
    qty: 1,
    materialId: s.carcassMaterialId,
    materialNameFa: carcassMat.nameFa,
    edgeBanding: { top: false, bottom: false, left: true, right: false },
    grooveNote: s.hasBackPanel ? `شیار پشتی ${backT}mm` : undefined,
    grain: 'length',
    joineryNote: slopeRightDelta > 0.5 ? `برش اریب ${calcMiterAngleDeg(boxW, slopeRiseAbs)}°` : joineryNoteBase,
  });

  // Bottom Structural Panel
  if (s.hasBottomPanel) {
    emitHorizontalPanelRecipe(ctx, {
      logicalId: 'panel_bottom',
      breadcrumb: [unit.nameFa, 'کف'],
      labelFa: 'کف',
      role: 'bottom',
      x0: horizX0,
      x1: horizX1,
      yBottom: boxY0,
      z0: 0,
      z1: s.depthMm,
      thicknessMm: t,
      construction: 'single',
      materialId: s.carcassMaterialId,
      joineryNote: joineryNoteBase,
      edgeFrontOnly: true,
    });
  }

  // Top Structural Panel (or sloped top / island 5cm thick countertop)
  if (s.hasTopPanel) {
    const topConstr: ThickConstruction =
      unit.category === 'island' && s.topPanelThicknessMm===undefined ? 'thick_box_5cm' : 'single';
    if (hasSlope) {
      const slopeLen = roundMm(Math.hypot(horizW, slopeRiseAbs));
      const midDrop = (slopeLeftDelta + slopeRightDelta) / 2;
      const miterDeg = calcMiterAngleDeg(boxW, slopeRiseAbs);
      ctx.geometries.push({
        meshId: 'panel_top',
        logicalId: 'panel_top',
        breadcrumb: [unit.nameFa, 'سقف شیب‌دار'],
        role: 'top',
        labelFa: 'سقف شیب‌دار',
        cx: (horizX0 + horizX1) / 2,
        cy: boxY1 - topT / 2 - midDrop,
        cz: s.depthMm / 2,
        sx: horizW,
        sy: topT,
        sz: s.depthMm,
        materialId: s.carcassMaterialId,
        grainAxis: 'x',
        slopeLeftDeltaMm: slopeLeftDelta,
        slopeRightDeltaMm: slopeRightDelta,
      });
      ctx.cutParts.push({
        id: 'cut_top_sloped',
        logicalId: 'panel_top',
        labelFa: 'سقف شیب‌دار',
        role: 'top',
        lengthMm: slopeLen,
        widthMm: s.depthMm,
        thicknessMm: t,
        qty: 1,
        materialId: s.carcassMaterialId,
        materialNameFa: carcassMat.nameFa,
        edgeBanding: DEFAULT_EDGE_ALL,
        grain: 'length',
        joineryNote: `فارسی زاویه واقعی ${miterDeg}°`,
      });
      ctx.warnings.push({
        id: 'slope_angle_info',
        severity: 'info',
        targetId: 'panel_top',
        shortFa: `شیب سقف (${miterDeg}° فارسی)`,
        solutionFa: 'برش فارسی غیر۴۵° در دو سر',
      });
    } else {
      emitHorizontalPanelRecipe(ctx, {
        logicalId: 'panel_top',
        breadcrumb: [unit.nameFa, unit.category === 'island' ? 'رویه جزیره ۵cm' : 'سقف'],
        labelFa: unit.category === 'island' ? 'رویه جزیره ۵cm' : 'سقف',
        role: 'top',
        x0: horizX0,
        x1: horizX1,
        yBottom: boxY1 - topT,
        z0: 0,
        z1: s.depthMm,
        thicknessMm: topT,
        construction: topConstr,
        materialId: unit.category === 'island' ? s.frontMaterialId : s.carcassMaterialId,
        joineryNote: joineryNoteBase,
        edgeFrontOnly: unit.category !== 'island',
      });
    }
  }

  // Waterfall legs for island / open counter
  if (s.hasWaterfallLeft) {
    ctx.geometries.push({
      meshId: 'panel_waterfall_left',
      logicalId: 'panel_waterfall_left',
      breadcrumb: [unit.nameFa, 'آبشاری چپ'],
      role: 'waterfall',
      labelFa: 'آبشاری چپ ۵cm',
      cx: 25,
      cy: s.heightMm / 2,
      cz: s.depthMm / 2,
      sx: 50,
      sy: s.heightMm,
      sz: s.depthMm,
      materialId: s.frontMaterialId,
      grainAxis: 'y',
    });
    ctx.cutParts.push({
      id: 'cut_wf_left',
      logicalId: 'panel_waterfall_left',
      labelFa: 'آبشاری چپ — پوسته ۵cm',
      role: 'waterfall',
      lengthMm: s.heightMm,
      widthMm: s.depthMm,
      thicknessMm: 16,
      qty: 2,
      materialId: s.frontMaterialId,
      materialNameFa: frontMat.nameFa,
      edgeBanding: DEFAULT_EDGE_ALL,
      grain: 'length',
      joineryNote: 'فارسی ۴۵° با رویه + کلاف داخلی',
    });
  }
  if (s.hasWaterfallRight) {
    ctx.geometries.push({
      meshId: 'panel_waterfall_right',
      logicalId: 'panel_waterfall_right',
      breadcrumb: [unit.nameFa, 'آبشاری راست'],
      role: 'waterfall',
      labelFa: 'آبشاری راست ۵cm',
      cx: s.widthMm - 25,
      cy: s.heightMm / 2,
      cz: s.depthMm / 2,
      sx: 50,
      sy: s.heightMm,
      sz: s.depthMm,
      materialId: s.frontMaterialId,
      grainAxis: 'y',
    });
    ctx.cutParts.push({
      id: 'cut_wf_right',
      logicalId: 'panel_waterfall_right',
      labelFa: 'آبشاری راست — پوسته ۵cm',
      role: 'waterfall',
      lengthMm: s.heightMm,
      widthMm: s.depthMm,
      thicknessMm: 16,
      qty: 2,
      materialId: s.frontMaterialId,
      materialNameFa: frontMat.nameFa,
      edgeBanding: DEFAULT_EDGE_ALL,
      grain: 'length',
      joineryNote: 'فارسی ۴۵° با رویه + کلاف داخلی',
    });
  }

  // Back Panel (HDF 3mm in groove — trapezoid tracking sloped roof accurately)
  if (s.hasBackPanel) {
    const backW = roundMm(boxW - t * 2 + 12);
    const backH = hasSlope
      ? roundMm(Math.max(40, boxH - topT - botT + 12 - (slopeLeftDelta + slopeRightDelta) / 2))
      : roundMm(boxH - topT - botT + 12);
    const backCy = boxY0 + botT + (boxH - topT - botT) / 2 - (hasSlope ? (slopeLeftDelta + slopeRightDelta) / 4 : 0);
    ctx.geometries.push({
      meshId: 'panel_back',
      logicalId: 'panel_back',
      breadcrumb: [unit.nameFa, 'پشتی'],
      role: 'back',
      labelFa: 'پشتی HDF',
      cx: (boxX0 + boxX1) / 2,
      cy: backCy,
      cz: 14,
      sx: Math.max(40, backW),
      sy: Math.max(40, backH),
      sz: backT,
      materialId: s.backMaterialId,
      grainAxis: 'none',
      slopeLeftDeltaMm: hasSlope ? slopeLeftDelta : undefined,
      slopeRightDeltaMm: hasSlope ? slopeRightDelta : undefined,
    });
    ctx.cutParts.push({
      id: 'cut_back',
      logicalId: 'panel_back',
      labelFa: 'پشتی (داخل شیار)',
      role: 'back',
      lengthMm: Math.max(40, backH),
      widthMm: Math.max(40, backW),
      thicknessMm: backT,
      qty: 1,
      materialId: s.backMaterialId,
      materialNameFa: backMat.nameFa,
      edgeBanding: EDGE_NONE,
      grain: 'none',
      joineryNote: 'جاگذاری در شیار ۶mm',
    });
  }

  // Plinth / Kickboard
  if (s.hasPlinth && plinthH > 0) {
    ctx.geometries.push({
      meshId: 'panel_plinth',
      logicalId: 'panel_plinth',
      breadcrumb: [unit.nameFa, 'پاخور'],
      role: 'plinth',
      labelFa: 'پاخور',
      cx: (boxX0 + boxX1) / 2,
      cy: plinthH / 2,
      cz: s.depthMm - 55,
      sx: boxW,
      sy: plinthH,
      sz: t,
      materialId: s.frontMaterialId,
      grainAxis: 'x',
    });
    ctx.cutParts.push({
      id: 'cut_plinth',
      logicalId: 'panel_plinth',
      labelFa: 'پاخور',
      role: 'plinth',
      lengthMm: boxW,
      widthMm: plinthH,
      thicknessMm: t,
      qty: 1,
      materialId: s.frontMaterialId,
      materialNameFa: frontMat.nameFa,
      edgeBanding: { top: true, bottom: true, left: false, right: false },
      grain: 'length',
      joineryNote: 'پایه کابینتی / کلیپس پاخور',
    });
    addHardware(ctx, 'plinth_leg', 'پایه قابل تنظیم', Math.max(4, Math.ceil(boxW / 600) * 2), 'عدد');
  }

  }
  // Free-drawn custom extra panels (from Draw tool)
  for (const ep of s.extraPanels) {
    const eMat = getMaterial(ep.materialId);
    const joinNote = ep.joinery ? getJoineryLabelFa(ep.joinery) : 'ترسیم مستقیم';
    const isHoriz = ep.orientation ? ep.orientation === 'horizontal' : ep.widthMm >= ep.heightMm;

    if (ep.construction === 'thick_box_5cm' && isHoriz && !ep.angleDeg) {
      emitHorizontalPanelRecipe(ctx, {
        logicalId: ep.id,
        breadcrumb: [unit.nameFa, ep.labelFa],
        labelFa: ep.labelFa,
        role: 'shelf',
        x0: ep.xMm - ep.widthMm / 2,
        x1: ep.xMm + ep.widthMm / 2,
        yBottom: ep.yMm - 25,
        z0: ep.zMm - ep.depthMm / 2,
        z1: ep.zMm + ep.depthMm / 2,
        thicknessMm: s.panelThicknessMm,
        construction: 'thick_box_5cm',
        materialId: ep.materialId,
        joineryNote: joinNote,
        edgeFrontOnly: false,
      });
      continue;
    }

    ctx.geometries.push({
      meshId: ep.id,
      logicalId: ep.id,
      breadcrumb: [unit.nameFa, ep.labelFa],
      role: 'extra_panel',
      labelFa: ep.labelFa,
      cx: ep.xMm,
      cy: ep.yMm,
      cz: ep.zMm,
      sx: ep.widthMm,
      sy: ep.heightMm,
      sz: ep.depthMm,
      materialId: ep.materialId,
      grainAxis: isHoriz ? 'x' : 'y',
      angleDeg:ep.angleDeg,
    });
    ctx.cutParts.push({
      id: `${ep.id}_cut`,
      logicalId: ep.id,
      labelFa: ep.labelFa,
      role: 'extra_panel',
      lengthMm: roundMm(Math.max(ep.widthMm, ep.heightMm,ep.depthMm)),
      widthMm: roundMm([ep.widthMm,ep.heightMm,ep.depthMm].sort((a,b)=>b-a)[1]),
      thicknessMm: roundMm(Math.min(ep.widthMm, ep.heightMm,ep.depthMm)),
      qty: 1,
      materialId: ep.materialId,
      materialNameFa: eMat.nameFa,
      edgeBanding: DEFAULT_EDGE_ALL,
      grain: 'length',
      joineryNote: joinNote,
    });
  }

  // Interior clear bounds for recursive Region tree
  const innerX0 = boxX0 + t;
  const innerX1 = boxX1 - t;
  const innerY0 = boxY0 + botT;
  const innerY1 = boxY1 - topT;
  const innerZ0 = s.hasBackPanel ? 14 + backT : 0;
  const innerZ1 = s.depthMm;

  const customProfile=s.profiles?.find(p=>p.carcass);
  const customInner=customProfile?innerProfileOutline(unit,customProfile):undefined;
  const roofBottomAtX = customInner?(x:number)=>profileLineLimits(customInner,'x',x)?.[1]??innerY1:hasSlope
    ? (xMm: number) => {
        const u = Math.max(0, Math.min(1, (xMm - horizX0) / Math.max(1, horizW)));
        const dropAtX = slopeLeftDelta + u * (slopeRightDelta - slopeLeftDelta);
        return boxY1 - topT - dropAtX;
      }
    : undefined;

  if(s.carcassEnabled!==false)resolveRegionRecursive(
    ctx,
    unit.rootRegion,
    innerX0,
    innerX1,
    innerY0,
    innerY1,
    innerZ0,
    innerZ1,
    [unit.nameFa],
    undefined,
    roofBottomAtX,
  );

  if(s.carcassEnabled!==false&&(s.widthMm<300||s.heightMm<300||s.depthMm<180||s.widthMm>4000||s.heightMm>3200||s.depthMm>1400))
    ctx.warnings.push({id:'nonstandard_size',severity:'warn',targetId:unit.id,shortFa:'اندازه یونیت خارج از محدوده معمول است',solutionFa:'استحکام و امکان ساخت را بررسی کنید'});
  // Intentional intersections can be designed; show warnings without moving
  // a part or destroying its requested position.
  const physical=ctx.geometries.filter(g=>['shelf','divider','extra_panel','drawer_front','door','hanging_rod','drawer_box','thick_skin','thick_strip'].includes(g.role));
  const seen=new Set<string>();
  for(let i=0;i<physical.length;i++)for(let j=i+1;j<physical.length;j++){
    const a=physical[i],b=physical[j];if(a.logicalId===b.logicalId)continue;
    // Internal drawer stock and its own outer door may coexist.
    if((a.role==='drawer_box'&&b.role==='door')||(b.role==='drawer_box'&&a.role==='door'))continue;
    const overlap=Math.abs(a.cx-b.cx)<(a.sx+b.sx)/2-.5&&Math.abs(a.cy-b.cy)<(a.sy+b.sy)/2-.5&&Math.abs(a.cz-b.cz)<(a.sz+b.sz)/2-.5;
    if(!overlap)continue;
    const key=[a.logicalId,b.logicalId].sort().join(':');if(seen.has(key))continue;seen.add(key);
    if(seen.size>50)break;
    ctx.warnings.push({id:'overlap_'+key,severity:'warn',targetId:a.logicalId,shortFa:'تداخل '+a.labelFa+' و '+b.labelFa,solutionFa:'در صورت عمدی بودن اتصال، طرح قابل نگهداری است؛ قبل از برش اتصال را بررسی کنید'});
  }

  for(const profile of s.profiles??[]){
    const parts=profileParts(unit,profile);
    const replaced=new Set(profile.edgeIds);
    ctx.geometries=ctx.geometries.filter(g=>!replaced.has(g.logicalId));
    ctx.cutParts=ctx.cutParts.filter(c=>!replaced.has(c.logicalId));
    for(const part of parts){const g=part.geometry;ctx.geometries.push(g);
      ctx.cutParts.push({id:g.logicalId+'_cut',logicalId:g.logicalId,labelFa:g.labelFa,role:g.role,lengthMm:roundMm(part.length),widthMm:profile.depthMm,thicknessMm:part.thickness,qty:1,materialId:g.materialId,materialNameFa:getMaterial(g.materialId).nameFa,edgeBanding:DEFAULT_EDGE_ALL,grain:'length',joineryNote:part.curved?'خم‌کاری: نیازمند تأیید روش ساخت':'برش زاویه‌دار در گره مشترک',isConceptual:part.curved});
      if(part.curved)ctx.warnings.push({id:'bend_'+g.logicalId,severity:'warn',targetId:g.logicalId,shortFa:'قوس نیازمند روش ساخت خم‌کاری است',solutionFa:'شعاع و جنس ورق را پیش از تولید تأیید کنید'});
    }
    if(profile.carcass){
      const back=ctx.geometries.find(g=>g.logicalId==='panel_back');
      if(back){const points=innerProfileOutline(unit,profile);const xs=points.map(v=>v.x),ys=points.map(v=>v.y);const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
        Object.assign(back,{cx:(x1+x0)/2,cy:(y1+y0)/2,sx:x1-x0,sy:y1-y0,profileXY:points.map(v=>[v.x,v.y]),slopeLeftDeltaMm:undefined,slopeRightDeltaMm:undefined});
        const cut=ctx.cutParts.find(c=>c.logicalId==='panel_back');if(cut){cut.lengthMm=y1-y0;cut.widthMm=x1-x0;cut.joineryNote='برش محیط پشتی مطابق پروفیل؛ شیار را در نقشه ساخت کنترل کنید';}
      }
      const contour=innerProfileOutline(unit,profile);
      for(const g of ctx.geometries.filter(g=>g.role==='divider'||g.role==='shelf'||g.role==='door'||g.role==='drawer_front')){
        const xmin=g.cx-g.sx/2,xmax=g.cx+g.sx/2,ymin=g.cy-g.sy/2,ymax=g.cy+g.sy/2;
        const lower=profileLineLimits(contour,'y',ymin+.1),upper=profileLineLimits(contour,'y',ymax-.1);
        if(!lower||!upper||xmin<Math.min(lower[0],upper[0])-1||xmax>Math.max(lower[1],upper[1])+1)
         ctx.warnings.push({id:'contour_'+g.meshId,severity:'warn',targetId:g.logicalId,shortFa:'قطعه با مرز آزاد تداخل دارد: '+g.labelFa,solutionFa:'اندازه دستی حفظ شده؛ لبه یا جای قطعه را اصلاح کنید'});
      }
    }
  }
  if(s.removedPanels?.length){const ids=new Set(s.removedPanels);ctx.geometries=ctx.geometries.filter(g=>!ids.has(g.logicalId));ctx.cutParts=ctx.cutParts.filter(c=>!ids.has(c.logicalId));}
  // Compute sheet estimates per material (10% cutting waste factor)
  const areaByMat = new Map<MaterialId, number>();
  let totalAreaSqm = 0;
  let totalPartsCount = 0;
  for (const part of ctx.cutParts) {
    if (part.isConceptual) continue;
    const partSqm = (part.lengthMm * part.widthMm * part.qty) / 1_000_000;
    totalAreaSqm += partSqm;
    totalPartsCount += part.qty;
    areaByMat.set(part.materialId, (areaByMat.get(part.materialId) ?? 0) + partSqm);
  }

  const sheetEstimates = Array.from(areaByMat.entries()).map(([materialId, area]) => {
    const m = getMaterial(materialId);
    const sheetArea = (m.sheetWidthMm * m.sheetHeightMm) / 1_000_000;
    return {
      materialId,
      nameFa: m.nameFa,
      areaSqm: roundMm(area * 100) / 100,
      sheets: Math.max(1, Math.ceil((area * 1.12) / sheetArea)),
    };
  });

  return {
    unit,
    regions: ctx.regions,
    geometries: ctx.geometries,
    cutParts: ctx.cutParts,
    hardware: Array.from(ctx.hardwareMap.values()),
    warnings: ctx.warnings,
    sheetEstimates,
    totalPartsCount,
    totalAreaSqm: roundMm(totalAreaSqm * 100) / 100,
  };
}

/** Composite display/BOM is just the sum of independent manufacturing modules. */
export function resolveUnit(unit:UnitAssembly):ResolvedUnit{
  const root=resolveSingleUnit(unit),placements=modulePlacements(unit);
  if(!unit.modules?.length)return root;
  const hardware=new Map(root.hardware.map(h=>[h.id,{...h}]));
  for(const p of placements.slice(1)){
    const child=resolveSingleUnit(p.assembly),prefix=p.id+'::';
    root.geometries.push(...child.geometries.map(g=>({...g,moduleId:p.id,sourceLogicalId:g.logicalId,logicalId:prefix+g.logicalId,meshId:prefix+g.meshId,cx:g.cx+p.x,cy:g.cy+p.y,cz:g.cz+p.z,
      continuousGrainGroup:g.continuousGrainGroup?prefix+g.continuousGrainGroup:undefined,
      miterPolygonXZ:g.miterPolygonXZ?.map(([x,z])=>[x+p.x,z+p.z] as [number,number]),profileXY:g.profileXY?.map(([x,y])=>[x+p.x,y+p.y] as [number,number])})));
    root.cutParts.push(...child.cutParts.map(c=>({...c,id:prefix+c.id,logicalId:prefix+c.logicalId,labelFa:p.assembly.nameFa+' / '+c.labelFa})));
    root.warnings.push(...child.warnings.map(w=>({...w,id:prefix+w.id,targetId:prefix+w.targetId,shortFa:p.assembly.nameFa+' / '+w.shortFa})));
    for(const h of child.hardware){const old=hardware.get(h.id);if(old)old.qty+=h.qty;else hardware.set(h.id,{...h});}
  }
  if(placements.length!==(unit.modules?.length??0)+1)root.warnings.push({id:'broken_connections',targetId:unit.id,severity:'error',shortFa:'اتصال نامعتبر بین یونیت‌ها',solutionFa:'اتصال چرخه‌ای یا میزبان حذف‌شده را اصلاح کنید'});
  for(let i=0;i<placements.length;i++)for(let j=i+1;j<placements.length;j++){
    const a=placements[i],b=placements[j],A=a.assembly.structure,B=b.assembly.structure;
    if(a.x<b.x+B.widthMm-.5&&b.x<a.x+A.widthMm-.5&&a.y<b.y+B.heightMm-.5&&b.y<a.y+A.heightMm-.5&&a.z<b.z+B.depthMm-.5&&b.z<a.z+A.depthMm-.5)
      root.warnings.push({id:'module_overlap_'+a.id+'_'+b.id,targetId:b.id,severity:'warn',shortFa:'تداخل '+a.assembly.nameFa+' و '+b.assembly.nameFa,solutionFa:'فاصله یا موقعیت اتصال را بررسی کنید'});
  }
  root.hardware=[...hardware.values()];root.totalPartsCount=0;root.totalAreaSqm=0;
  const area=new Map<MaterialId,number>();
  for(const c of root.cutParts){if(c.isConceptual)continue;const a=c.lengthMm*c.widthMm*c.qty/1e6;root.totalAreaSqm+=a;root.totalPartsCount+=c.qty;area.set(c.materialId,(area.get(c.materialId)??0)+a);}
  root.sheetEstimates=[...area.entries()].map(([materialId,a])=>{const m=getMaterial(materialId);return {materialId,nameFa:m.nameFa,areaSqm:roundMm(a*100)/100,sheets:Math.max(1,Math.ceil(a*1.12/(m.sheetWidthMm*m.sheetHeightMm/1e6)))};});
  root.totalAreaSqm=roundMm(root.totalAreaSqm*100)/100;
  return root;
}

// ---------- Tree helpers & Pure Immutable Mutators ----------

export function findRegionNode(root: RegionNode, id: string): RegionNode | null {
  if (root.id === id) return root;
  if (root.split) {
    return (
      findRegionNode(root.split.children[0], id) ||
      findRegionNode(root.split.children[1], id)
    );
  }
  return null;
}

export function findPieceWithRegion(
  root: RegionNode,
  pieceId: string,
): { piece: PieceInstance; region: RegionNode } | null {
  const found = root.pieces.find((p) => p.id === pieceId);
  if (found) return { piece: found, region: root };
  if (root.split) {
    return (
      findPieceWithRegion(root.split.children[0], pieceId) ||
      findPieceWithRegion(root.split.children[1], pieceId)
    );
  }
  return null;
}

export function findRegionByDividerId(root: RegionNode, dividerId: string): RegionNode | null {
  if (root.split?.dividerId === dividerId) return root;
  if (root.split) {
    return (
      findRegionByDividerId(root.split.children[0], dividerId) ||
      findRegionByDividerId(root.split.children[1], dividerId)
    );
  }
  return null;
}

export function splitRegion(
  unit: UnitAssembly,
  regionId: string,
  axis: 'vertical' | 'horizontal',
  ratio = 0.5,
  hasPhysicalPanel = true,
): { nextUnit: UnitAssembly; newDividerId?: string } {
  const next = cloneUnit(unit);
  const resolved = resolveUnit(unit);
  const rb = resolved.regions.find((r) => r.id === regionId);
  const node = findRegionNode(next.rootRegion, regionId);
  if (!node || !rb || node.split) return { nextUnit: unit };

  const span = axis === 'vertical' ? rb.widthMm : rb.heightMm;
  const t=hasPhysicalPanel?next.structure.panelThicknessMm:0;
  const minimum=1+t/2;
  if(!Number.isFinite(ratio)||span<minimum*2)return {nextUnit:unit};
  const position=Math.max(minimum,Math.min(span-minimum,roundMm(span*ratio)));
  const clampedRatio=position/span;
  const dividerId=nextId('div');
  const firstChild:RegionNode={id:nextId('reg'),labelFa:axis==='vertical'?'بخش چپ':'بخش پایین',pieces:[]};
  const secondChild:RegionNode={id:nextId('reg'),labelFa:axis==='vertical'?'بخش راست':'بخش بالا',pieces:[]};
  const isDoor=(p:PieceInstance)=>p.type==='door_single'||p.type==='door_double'||p.type==='door_glass';
  const adjustDoor=(p:PieceInstance,w:number)=>({...p,type:p.type==='door_glass'?'door_glass' as const:w>=806?'door_double' as const:'door_single' as const});
  const retained:PieceInstance[]=[];
  for(const p of node.pieces){
    if(p.type==='frame'||p.arrayGroupId||p.frontBounds){retained.push(p);continue;}
    if(isDoor(p)){
      if(axis==='vertical'&&Math.min(position-t/2,span-position-t/2)<106){retained.push(p);continue;}
      firstChild.pieces.push(adjustDoor(p,axis==='vertical'?position-t/2:rb.widthMm));
      secondChild.pieces.push(adjustDoor({...p,id:nextId('door')},axis==='vertical'?span-position-t/2:rb.widthMm));
    }else if(axis==='vertical'){
      if(p.type==='drawer_bank'||p.type==='arch_niche'){retained.push(p);continue;}
      firstChild.pieces.push(p);
      secondChild.pieces.push({...p,id:nextId(p.type)});
    }else{
      const thickness=p.type==='drawer_bank'?p.heightMm:p.type==='hanging_rod'?26:p.type==='led_strip'?8:getEffectivePieceThickness(p);
      const start=p.offsetYmm-(p.type==='hanging_rod'?13:p.type==='led_strip'?4:0);
      const end=start+thickness;
      if(p.type==='arch_niche'||(start<position+t/2&&end>position-t/2)){retained.push(p);continue;}
      if(end<=position-t/2)firstChild.pieces.push(p);
      else secondChild.pieces.push({...p,offsetYmm:roundMm(p.offsetYmm-position-t/2)});
    }
  }

  node.pieces = retained;
  node.split = {
    axis,
    positionMm: position,
    ratio: clampedRatio,
    mode: 'auto',
    dividerId,
    dividerThicknessMm: next.structure.panelThicknessMm,
    dividerConstruction: 'single',
    hasPhysicalPanel,
    children: [firstChild, secondChild],
  };
  next.updatedAt = Date.now();
  return { nextUnit: next, newDividerId: dividerId };
}

export function addPieceToRegion(
  unit: UnitAssembly,
  regionId: string,
  type: PieceType,
  offsetYOverride?: number,
): { nextUnit: UnitAssembly; pieceId?: string } {
  const next = cloneUnit(unit);
  const resolved = resolveUnit(unit);
  const rb = resolved.regions.find((r) => r.id === regionId);
  const node = findRegionNode(next.rootRegion, regionId);
  if (!node || !rb || node.split || type==='frame') return { nextUnit: unit };
  if(rb.widthMm<=0||rb.heightMm<=0||rb.depthMm<=0)return {nextUnit:unit};
  if(type.startsWith('door_')&&(rb.widthMm<((type==='door_double'?2:1)*100+9)||rb.heightMm<106))return {nextUnit:unit};
  if(type==='drawer_bank'&&(rb.widthMm<=6||rb.heightMm<=20))return {nextUnit:unit};

  const pieceId = nextId(type);
  const existingShelves = node.pieces.filter((p) => p.type === 'shelf' || p.type === 'thick_shelf');

  let defaultOffset = roundMm(rb.heightMm / (existingShelves.length + 2));
  if (existingShelves.length > 0 && offsetYOverride === undefined) {
    // Space evenly with smart defaults
    defaultOffset = roundMm(
      Math.min(rb.heightMm - 80, (existingShelves[existingShelves.length - 1].offsetYmm || 300) + 320),
    );
  }

  const labelMap: Record<PieceType, string> = {
    shelf: 'طبقه',
    thick_shelf: 'طبقه ۵cm',
    hanging_rod: 'رخت‌آویز',
    drawer_bank: 'کشو',
    door_single: 'درب',
    door_double: 'درب دولنگه',
    door_glass: 'درب شیشه‌ای',
    led_strip: 'نور LED',
    arch_niche: 'نیچ قوسی',
    frame: 'فریم',
  };

  const piece: PieceInstance = {
    id: pieceId,
    type,
    labelFa: labelMap[type],
    offsetYmm:
      type === 'drawer_bank' || type === 'door_single' || type === 'door_double' || type === 'door_glass' || type === 'arch_niche'
        ? 0
        : offsetYOverride ??
          (type === 'hanging_rod'
            ? roundMm(Math.max(200, rb.heightMm - 100))
            : type === 'led_strip'
              ? roundMm(rb.heightMm - 12)
              : defaultOffset),
    offsetMode: offsetYOverride===undefined?'auto':'locked',
    heightMm: type === 'drawer_bank' ? Math.min(rb.heightMm - 20, 540) : rb.heightMm,
    heightMode: 'auto',
    frontSetbackMm: type === 'shelf' || type === 'thick_shelf' ? 12 : 0,
    depthMode: 'auto',
    thicknessMm: next.structure.panelThicknessMm,
    construction: type === 'thick_shelf' ? 'thick_box_5cm' : 'single',
    drawerCount: type === 'drawer_bank' ? Math.max(1,Math.min(3,Math.floor((Math.min(rb.heightMm-20,540)+3)/83))) : undefined,
    continuousGrain: next.structure.continuousGrain,
  };

  node.pieces.push(piece);
  next.updatedAt = Date.now();
  return { nextUnit: next, pieceId };
}

export function setRegionFrame(unit:UnitAssembly,regionId:string,sides:FrameEdge[],widthMm:number):{nextUnit:UnitAssembly;pieceId?:string}{
  if(!FRAME_WIDTH_OPTIONS.some(cm=>cm*10===widthMm))return {nextUnit:unit};
  const next=cloneUnit(unit),node=findRegionNode(next.rootRegion,regionId);
  const rb=resolveUnit(unit).regions.find(r=>r.id===regionId);
  if(!node||!rb||rb.depthMm<=0||unit.structure.slopeTopLeftDeltaMm||unit.structure.slopeTopRightDeltaMm)return {nextUnit:unit};
  const proposed=frameInsets(node);
  for(const side of sides)proposed[side]=widthMm;
  if(rb.widthMm-proposed.left-proposed.right<1||rb.heightMm-proposed.top-proposed.bottom<1)return {nextUnit:unit};
  let pieceId:string|undefined;
  for(const side of sides){
    let piece=node.pieces.find(p=>p.type==='frame'&&p.frameSide===side);
    if(!piece){
      piece={id:nextId('frame'),type:'frame',labelFa:'فریم '+({left:'چپ',right:'راست',top:'بالا',bottom:'پایین'}[side]),offsetYmm:0,offsetMode:'locked',heightMm:0,heightMode:'auto',frontSetbackMm:0,depthMode:'auto',thicknessMm:16,construction:'single',frameSide:side};
      node.pieces.push(piece);
    }
    piece.frameWidthMm=widthMm;
    pieceId=piece.id;
  }
  next.updatedAt=Date.now();
  return {nextUnit:next,pieceId};
}

export function deleteDividerAndMerge(
  unit: UnitAssembly,
  dividerId: string,
): { nextUnit: UnitAssembly; mergedRegionId?: string } {
  const next = cloneUnit(unit);
  const host = findRegionByDividerId(next.rootRegion, dividerId);
  if (!host || !host.split) return { nextUnit: unit };

  const [c0,c1]=host.split.children;
  if(c0.split||c1.split||[...c0.pieces,...c1.pieces].some(p=>p.arrayGroupId||p.type==='frame'))return {nextUnit:unit};
  const bounds=resolveUnit(unit).regions;
  const parent=bounds.find(r=>r.id===host.id), second=bounds.find(r=>r.id===c1.id);
  if(!parent||!second)return {nextUnit:unit};
  if(host.split.axis==='vertical'&&(c0.pieces.length||c1.pieces.length))return {nextUnit:unit};
  const moved=c1.pieces.map(p=>({...p,offsetYmm:roundMm(p.offsetYmm+second.y0-parent.y0)}));
  const all=[...c0.pieces,...moved];
  const fronts=all.filter(p=>p.type==='drawer_bank'||p.type.startsWith('door_'));
  if(fronts.length>1)return {nextUnit:unit};
  host.pieces=all;
  host.split = undefined;
  next.updatedAt = Date.now();
  return { nextUnit: next, mergedRegionId: host.id };
}

export function removePieceById(unit: UnitAssembly, pieceId: string): UnitAssembly {
  const next = cloneUnit(unit);
  const found = findPieceWithRegion(next.rootRegion, pieceId);
  if (!found) {
    // Try extra panels
    const idx = next.structure.extraPanels.findIndex((e) => e.id === pieceId);
    if (idx >= 0) {
      next.structure.extraPanels.splice(idx, 1);
      next.updatedAt = Date.now();
    }
    return idx>=0?next:unit;
  }
  found.region.pieces = found.region.pieces.filter((p) => p.id !== pieceId);
  next.updatedAt = Date.now();
  return next;
}

export function updateUnitStructure(
  unit: UnitAssembly,
  patch: Partial<BoxStructure>,
): UnitAssembly {
  const next = cloneUnit(unit);
  const minWidth=next.structure.carcassEnabled===false?1:2*(patch.panelThicknessMm??next.structure.panelThicknessMm)+1;
  const minHeight=next.structure.carcassEnabled===false?1:(next.structure.hasPlinth?next.structure.plinthHeightMm:0)+(next.structure.hasTopPanel?(next.structure.topPanelThicknessMm??(unit.category==='island'?50:next.structure.panelThicknessMm)):0)+(next.structure.hasBottomPanel?next.structure.panelThicknessMm:0)+1;
  const maxSlope = Math.max(0,(patch.heightMm??next.structure.heightMm)-minHeight);
  next.structure = {
    ...next.structure,
    ...patch,
    widthMm: Math.max(minWidth, Math.min(100000, patch.widthMm ?? next.structure.widthMm)),
    heightMm: Math.max(minHeight, Math.min(100000, patch.heightMm ?? next.structure.heightMm)),
    depthMm: Math.max(next.structure.hasBackPanel?next.structure.backThicknessMm+15:1, Math.min(100000, patch.depthMm ?? next.structure.depthMm)),
    slopeTopLeftDeltaMm: Math.max(
      0,
      Math.min(maxSlope, patch.slopeTopLeftDeltaMm ?? next.structure.slopeTopLeftDeltaMm ?? 0),
    ),
    slopeTopRightDeltaMm: Math.max(
      0,
      Math.min(maxSlope, patch.slopeTopRightDeltaMm ?? next.structure.slopeTopRightDeltaMm ?? 0),
    ),
  };
  const old=unit.structure,now=next.structure;
  for(const p of now.profiles??[]){if(p.carcass){p.nodes=p.nodes.map(v=>({x:v.x*now.widthMm/old.widthMm,y:v.y*now.heightMm/old.heightMm}));p.depthMm=now.depthMm;p.zMm=now.depthMm/2;}}
  for(const p of now.extraPanels){
    if(p.attachment==='front')p.zMm+=now.depthMm-old.depthMm;
    if(p.attachment==='right')p.xMm+=now.widthMm-old.widthMm;
    if(p.attachment==='top')p.yMm+=now.heightMm-old.heightMm;
  }
  next.updatedAt = Date.now();
  return next;
}

export function updateDividerPosition(
  unit: UnitAssembly,
  dividerId: string,
  newPositionMm: number,
  mode: ParamMode = 'locked',
): UnitAssembly {
  const next = cloneUnit(unit);
  const resolved = resolveUnit(unit);
  const host = findRegionByDividerId(next.rootRegion, dividerId);
  if (!host || !host.split) return unit;
  const rb = resolved.regions.find((r) => r.id === host.id);
  if (!rb) return unit;
  const span = host.split.axis === 'vertical' ? rb.widthMm : rb.heightMm;
  const margin=Math.min(span/2,1+(host.split.hasPhysicalPanel?host.split.dividerThicknessMm/2:0));
  const clamped = Math.max(margin, Math.min(span - margin, roundMm(newPositionMm)));
  host.split.positionMm = clamped;
  host.split.ratio = clamped / span;
  host.split.mode = mode;
  next.updatedAt = Date.now();
  return next;
}

export function updatePiece(
  unit: UnitAssembly,
  pieceId: string,
  patch: Partial<PieceInstance>,
): UnitAssembly {
  const next = cloneUnit(unit);
  const found = findPieceWithRegion(next.rootRegion, pieceId);
  if (!found) return unit;
  Object.assign(found.piece, patch);
  next.updatedAt = Date.now();
  return next;
}

/**
 * Array / Offset tool: distributes `totalCount` copies evenly inside the host region
 * keeping linked arrayGroupId for traceability.
 */
export function createShelfArray(
  unit: UnitAssembly,
  pieceId: string,
  totalCount: number,
): UnitAssembly {
  const next = cloneUnit(unit);
  const resolved = resolveUnit(unit);
  const found = findPieceWithRegion(next.rootRegion, pieceId);
  if (!found) return unit;
  const rb = resolved.regions.find((r) => r.id === found.region.id);
  if (!rb) return unit;

  const count = Math.max(2, Math.min(10, Math.round(totalCount)));
  const groupId = found.piece.arrayGroupId ?? nextId('arr');
  const template = { ...found.piece };

  // Replace existing items in the same array group
  found.region.pieces = found.region.pieces.filter(
    (p) => p.id !== pieceId && p.arrayGroupId !== groupId,
  );

  for (let i = 0; i < count; i++) {
    const offsetY = roundMm(((i + 1) / (count + 1)) * rb.heightMm);
    found.region.pieces.push({
      ...template,
      id: i === 0 ? pieceId : nextId('shelf'),
      offsetYmm: offsetY,
      offsetMode: 'linked',
      arrayGroupId: groupId,
      arrayCount: count,
    });
  }
  next.updatedAt = Date.now();
  return next;
}

/**
 * Independent S Tool: Aligns a source piece Y offset directly to a target piece or divider Y.
 */
export function applyAlignS(
  unit: UnitAssembly,
  sourcePieceId: string,
  targetYmm: number,
): UnitAssembly {
  const next = cloneUnit(unit);
  const resolved = resolveUnit(unit);
  const found = findPieceWithRegion(next.rootRegion, sourcePieceId);
  if (!found) return unit;
  const rb = resolved.regions.find((r) => r.id === found.region.id);
  if (!rb) return unit;
  const relY = Math.max(40, Math.min(rb.heightMm - 40, roundMm(targetYmm - rb.y0)));
  found.piece.offsetYmm = relY;
  found.piece.offsetMode = 'linked';
  next.updatedAt = Date.now();
  return next;
}

/**
 * Smart Draw Classifier (~10° tolerance):
 * Horizontal/Vertical drag -> strictly orthographic single MDF panel;
 * Diagonal drag -> 4-panel structural box!
 */
export function classifyDrawGesture(
  dxMm: number,
  dyMm: number,
  thresholdDeg = 10,
): 'panel' | 'box' {
  const adx = Math.abs(dxMm);
  const ady = Math.abs(dyMm);
  if (Math.max(adx, ady) < 30) return 'panel';
  const angleFromHoriz = (Math.atan2(ady, adx) * 180) / Math.PI;
  if (angleFromHoriz <= thresholdDeg || angleFromHoriz >= 90 - thresholdDeg) {
    return 'panel';
  }
  return 'box';
}

export interface SnapCandidate {
  axis: 'x' | 'y';
  posMm: number;
  kind: 'outer' | 'inner' | 'center' | 'third' | 'extra';
  label: string;
}

/**
 * Collects smart X/Y snap candidates from structural outer edges, inner cavity faces,
 * dividers, centerlines, thirds, and free-drawn extra panels.
 */
export function collectSnapCandidates(resolved: ResolvedUnit): SnapCandidate[] {
  const s = resolved.unit.structure;
  const plinthH = s.hasPlinth ? s.plinthHeightMm : 0;
  const cands: SnapCandidate[] = [
    { axis: 'x', posMm: 0, kind: 'outer', label: 'لبه چپ' },
    { axis: 'x', posMm: s.widthMm, kind: 'outer', label: 'لبه راست' },
    { axis: 'x', posMm: roundMm(s.widthMm / 2), kind: 'center', label: 'مرکز عرض' },
    { axis: 'x', posMm: roundMm(s.widthMm / 3), kind: 'third', label: '۱/۳' },
    { axis: 'x', posMm: roundMm((s.widthMm * 2) / 3), kind: 'third', label: '۲/۳' },
    { axis: 'y', posMm: 0, kind: 'outer', label: 'کف زمین' },
    { axis: 'y', posMm: plinthH, kind: 'outer', label: 'بالای پاخور' },
    { axis: 'y', posMm: s.heightMm, kind: 'outer', label: 'بالای یونیت' },
    { axis: 'y', posMm: roundMm((plinthH + s.heightMm) / 2), kind: 'center', label: 'مرکز ارتفاع' },
  ];

  // Regions: inner clear boundaries & region centerlines
  for (const r of resolved.regions) {
    cands.push(
      { axis: 'x', posMm: r.x0, kind: 'inner', label: 'داخل چپ' },
      { axis: 'x', posMm: r.x1, kind: 'inner', label: 'داخل راست' },
      { axis: 'y', posMm: r.y0, kind: 'inner', label: 'روی کف' },
      { axis: 'y', posMm: r.y1, kind: 'inner', label: 'زیر سقف' },
    );
    if (r.isLeaf) {
      cands.push(
        { axis: 'x', posMm: roundMm((r.x0 + r.x1) / 2), kind: 'center', label: 'مرکز دهانه' },
        { axis: 'y', posMm: roundMm((r.y0 + r.y1) / 2), kind: 'center', label: 'وسط دهانه' },
      );
    }
  }

  // Structural / extra panel outer faces
  for (const g of resolved.geometries) {
    if (g.isConceptual || g.isPreview || g.role === 'hanging_rod' || g.role === 'led_channel' || g.role === 'back') continue;
    if (g.role === 'divider' || g.role === 'extra_panel' || g.role === 'shelf' || g.role === 'thick_skin') {
      const kind = g.role === 'extra_panel' ? 'extra' : 'outer';
      cands.push(
        { axis: 'x', posMm: roundMm(g.cx - g.sx / 2), kind, label: 'لبه' },
        { axis: 'x', posMm: roundMm(g.cx + g.sx / 2), kind, label: 'لبه' },
        { axis: 'y', posMm: roundMm(g.cy - g.sy / 2), kind, label: 'لبه' },
        { axis: 'y', posMm: roundMm(g.cy + g.sy / 2), kind, label: 'لبه' },
      );
    }
  }

  return cands;
}

function snapCoord(
  val: number,
  cands: SnapCandidate[],
  axis: 'x' | 'y',
  tolMm = 28,
): { snapped: number; hit: SnapCandidate | null } {
  let best: SnapCandidate | null = null;
  let bestDist = tolMm;
  for (const c of cands) {
    if (c.axis !== axis) continue;
    const d = Math.abs(val - c.posMm);
    // Prefer inner/outer structural edges slightly over thirds on ties
    const weight = c.kind === 'outer' || c.kind === 'inner' ? 0 : 4;
    if (d <= tolMm && d + weight < bestDist + 4 && (best === null || d < bestDist)) {
      best = c;
      bestDist = d;
    }
  }
  return best ? { snapped: best.posMm, hit: best } : { snapped: roundMm(val), hit: null };
}

/**
 * Smart orthographic draw & joinery solver:
 * - Single panels are ALWAYS strictly 0° horizontal or 90° vertical (never sloped!)
 * - Exact drawn span start->end is preserved with NO shrinking and NO clamping to 0..W/H
 * - Automatically detects joinery ('between' / 'on_top' / 'miter') from adjacent edges
 */
export function detectSmartJoineryAndSnap(
  resolved: ResolvedUnit,
  rawStartX: number,
  rawStartY: number,
  rawEndX: number,
  rawEndY: number,
  drawMode: DrawMode,
  construction: ThickConstruction = 'single',
): PendingDrawOperation {
  const s = resolved.unit.structure;
  const plinthH = s.hasPlinth ? s.plinthHeightMm : 0;
  const cands = collectSnapCandidates(resolved);

  const sxHit = snapCoord(rawStartX, cands, 'x');
  const syHit = snapCoord(rawStartY, cands, 'y');
  const exHit = snapCoord(rawEndX, cands, 'x');
  const eyHit = snapCoord(rawEndY, cands, 'y');

  const rawDx = exHit.snapped - sxHit.snapped;
  const rawDy = eyHit.snapped - syHit.snapped;

  const kind: 'panel' | 'box' =
    drawMode === 'panel' || drawMode === 'chain'
      ? 'panel'
      : drawMode === 'box'
        ? 'box'
        : classifyDrawGesture(rawDx, rawDy, 10);

  const guides: SnapGuide[] = [];
  const pushGuide = (hit: SnapCandidate | null) => {
    if (!hit) return;
    if (!guides.some((g) => g.axis === hit.axis && Math.abs(g.posMm - hit.posMm) < 1)) {
      guides.push({ axis: hit.axis, posMm: hit.posMm, label: hit.label });
    }
  };

  if (kind === 'panel') {
    const isHoriz = Math.abs(rawDx) >= Math.abs(rawDy);
    const orientation: 'horizontal' | 'vertical' = isHoriz ? 'horizontal' : 'vertical';

    const startXmm = sxHit.snapped;
    const startYmm = syHit.snapped;
    // STRICT ORTHOGRAPHIC LOCK — panels NEVER tilt or slope!
    const endXmm = isHoriz ? exHit.snapped : sxHit.snapped;
    const endYmm = isHoriz ? syHit.snapped : eyHit.snapped;

    pushGuide(sxHit.hit);
    pushGuide(syHit.hit);
    pushGuide(isHoriz ? exHit.hit : eyHit.hit);

    let joinery: JoineryMode = 'between';
    if (isHoriz) {
      const minX = Math.min(startXmm, endXmm);
      const maxX = Math.max(startXmm, endXmm);
      const y = startYmm;
      const onOuterX = Math.abs(minX) <= 24 || Math.abs(maxX - s.widthMm) <= 24;
      const nearCornerY = Math.abs(y - s.heightMm) <= 28 || Math.abs(y - plinthH) <= 28;
      const touchesBothOuterX = Math.abs(minX) <= 24 && Math.abs(maxX - s.widthMm) <= 24;
      const touchesInnerFaces =
        (sxHit.hit?.kind === 'inner' || exHit.hit?.kind === 'inner') && !touchesBothOuterX;

      if (nearCornerY && onOuterX) {
        joinery = 'miter';
      } else if (touchesBothOuterX || (sxHit.hit?.kind === 'outer' && exHit.hit?.kind === 'outer')) {
        joinery = 'on_top';
      } else if (touchesInnerFaces) {
        joinery = 'between';
      } else if (minX < -2 || maxX > s.widthMm + 2) {
        joinery = 'on_top';
      }
    } else {
      const minY = Math.min(startYmm, endYmm);
      const maxY = Math.max(startYmm, endYmm);
      const x = startXmm;
      const nearOuterX = Math.abs(x) <= 24 || Math.abs(x - s.widthMm) <= 24;
      const touchesOuterY = Math.abs(minY - plinthH) <= 28 && Math.abs(maxY - s.heightMm) <= 28;
      const nearCorner = nearOuterX && (Math.abs(maxY - s.heightMm) <= 28 || Math.abs(minY - plinthH) <= 28);
      if (nearCorner) {
        joinery = 'miter';
      } else if (touchesOuterY) {
        joinery = 'on_top';
      } else {
        joinery = 'between';
      }
    }

    return {
      kind: 'panel',
      orientation,
      startXmm,
      startYmm,
      endXmm,
      endYmm,
      joinery,
      joineryAutoDetected: true,
      construction,
      guides,
    };
  }

  // Box draw
  pushGuide(sxHit.hit);
  pushGuide(syHit.hit);
  pushGuide(exHit.hit);
  pushGuide(eyHit.hit);

  const minX = Math.min(sxHit.snapped, exHit.snapped);
  const maxX = Math.max(sxHit.snapped, exHit.snapped);
  const minY = Math.min(syHit.snapped, eyHit.snapped);
  const maxY = Math.max(syHit.snapped, eyHit.snapped);
  let joinery: JoineryMode = 'between';
  const spansOuterWidth = Math.abs(minX) <= 24 && Math.abs(maxX - s.widthMm) <= 24;
  if (spansOuterWidth && Math.abs(maxY - s.heightMm) <= 28) {
    joinery = 'miter';
  } else if (spansOuterWidth || (sxHit.hit?.kind === 'outer' && exHit.hit?.kind === 'outer')) {
    joinery = 'on_top';
  }

  return {
    kind: 'box',
    startXmm: sxHit.snapped,
    startYmm: syHit.snapped,
    endXmm: exHit.snapped,
    endYmm: eyHit.snapped,
    joinery,
    joineryAutoDetected: true,
    construction,
    guides,
  };
}

/**
 * Generates exact preview panel specs shared between applyBoxOrPanelDraw AND live 2D/3D ghost preview.
 * NEVER shrinks drawn dimensions or clamps them to 0..unit.widthMm / 0..unit.heightMm.
 */
function buildExtraPanelsFromOp(
  unit: UnitAssembly,
  op: PendingDrawOperation,
  baseId: string,
): ExtraPanel[] {
  const s = unit.structure;
  const t = s.panelThicknessMm;
  const thickH = op.construction === 'thick_box_5cm' ? 50 : op.construction === 'double' ? t * 2 : t;
  const panelDepth = roundMm(Math.max(120, s.depthMm - 10));

  if (op.kind === 'panel') {
    const orientation =
      op.orientation ?? (Math.abs(op.endXmm - op.startXmm) >= Math.abs(op.endYmm - op.startYmm) ? 'horizontal' : 'vertical');

    if (orientation === 'horizontal') {
      const minX = Math.min(op.startXmm, op.endXmm);
      const maxX = Math.max(op.startXmm, op.endXmm);
      const widthMm = roundMm(Math.max(20, maxX - minX));
      const yCenter = roundMm(op.startYmm);
      return [
        {
          id: `${baseId}_p`,
          labelFa: op.construction === 'thick_box_5cm' ? 'صفحه افقی ۵cm' : 'صفحه افقی',
          xMm: roundMm(minX + widthMm / 2),
          yMm: yCenter,
          zMm: roundMm(s.depthMm / 2),
          widthMm,
          heightMm: thickH,
          depthMm: panelDepth,
          materialId: s.carcassMaterialId,
          construction: op.construction,
          joinery: op.joinery,
          orientation: 'horizontal',
        },
      ];
    }

    const minY = Math.min(op.startYmm, op.endYmm);
    const maxY = Math.max(op.startYmm, op.endYmm);
    const heightMm = roundMm(Math.max(20, maxY - minY));
    const xCenter = roundMm(op.startXmm);
    return [
      {
        id: `${baseId}_p`,
        labelFa: op.construction === 'thick_box_5cm' ? 'صفحه عمودی ۵cm' : 'صفحه عمودی',
        xMm: xCenter,
        yMm: roundMm(minY + heightMm / 2),
        zMm: roundMm(s.depthMm / 2),
        widthMm: thickH,
        heightMm,
        depthMm: panelDepth,
        materialId: s.carcassMaterialId,
        construction: op.construction,
        joinery: op.joinery,
        orientation: 'vertical',
      },
    ];
  }

  // 4 independent structural MDF panels honoring exact start->end bounds and selected joinery!
  const minX = Math.min(op.startXmm, op.endXmm);
  const maxX = Math.max(op.startXmm, op.endXmm);
  const minY = Math.min(op.startYmm, op.endYmm);
  const maxY = Math.max(op.startYmm, op.endYmm);
  const bw = roundMm(Math.max(t * 2 + 20, maxX - minX));
  const bh = roundMm(Math.max(t * 2 + 20, maxY - minY));
  const bd = roundMm(Math.min(Math.max(240, s.depthMm - 10), s.depthMm));
  const cz = roundMm(s.depthMm - bd / 2);

  const isOnTop = op.joinery === 'on_top';
  const sideH = isOnTop ? roundMm(Math.max(20, bh - t * 2)) : bh;
  const sideCy = roundMm(minY + bh / 2);
  const horizW = isOnTop ? bw : roundMm(Math.max(20, bw - t * 2));

  return [
    {
      id: `${baseId}_l`,
      labelFa: 'باکس — بدنه چپ',
      xMm: roundMm(minX + t / 2),
      yMm: sideCy,
      zMm: cz,
      widthMm: t,
      heightMm: sideH,
      depthMm: bd,
      materialId: s.frontMaterialId,
      construction: 'single',
      joinery: op.joinery,
      orientation: 'vertical',
    },
    {
      id: `${baseId}_r`,
      labelFa: 'باکس — بدنه راست',
      xMm: roundMm(minX + bw - t / 2),
      yMm: sideCy,
      zMm: cz,
      widthMm: t,
      heightMm: sideH,
      depthMm: bd,
      materialId: s.frontMaterialId,
      construction: 'single',
      joinery: op.joinery,
      orientation: 'vertical',
    },
    {
      id: `${baseId}_t`,
      labelFa: 'باکس — سقف',
      xMm: roundMm(minX + bw / 2),
      yMm: roundMm(minY + bh - t / 2),
      zMm: cz,
      widthMm: horizW,
      heightMm: t,
      depthMm: bd,
      materialId: s.frontMaterialId,
      construction: op.construction === 'thick_box_5cm' ? 'thick_box_5cm' : 'single',
      joinery: op.joinery,
      orientation: 'horizontal',
    },
    {
      id: `${baseId}_b`,
      labelFa: 'باکس — کف',
      xMm: roundMm(minX + bw / 2),
      yMm: roundMm(minY + t / 2),
      zMm: cz,
      widthMm: horizW,
      heightMm: t,
      depthMm: bd,
      materialId: s.frontMaterialId,
      construction: 'single',
      joinery: op.joinery,
      orientation: 'horizontal',
    },
  ];
}

export function buildPendingDrawGeometries(
  unit: UnitAssembly,
  op: PendingDrawOperation,
): GeometryBox3D[] {
  if(op.kind==='box')return profileParts(unit,makeBoxProfile(unit,'preview_draw',op.startXmm,op.startYmm,op.endXmm,op.endYmm)).map(p=>({...p.geometry,isPreview:true}));
  const panels = buildExtraPanelsFromOp(unit, op, 'preview_draw');
  return panels.map((ep) => ({
    meshId: ep.id,
    logicalId: ep.id,
    breadcrumb: [unit.nameFa, 'پیشنمایش'],
    role: 'extra_panel',
    labelFa: ep.labelFa,
    cx: ep.xMm,
    cy: ep.yMm,
    cz: ep.zMm,
    sx: ep.widthMm,
    sy: ep.heightMm,
    sz: ep.depthMm,
    materialId: ep.materialId,
    grainAxis: ep.orientation === 'vertical' ? 'y' : 'x',
    isPreview: true,
  }));
}

/**
 * Generates live 3D ghost geometries for hover previews of split, shelf, door, drawer, rod, light, arch, and array tools.
 */
export function buildHoverPiecePreviewGeometries(
  resolved: ResolvedUnit,
  regionId: string,
  toolId: ToolId,
  pointerXmm: number,
  pointerYmm: number,
  arrayCount = 3,
): GeometryBox3D[] {
  const r = resolved.regions.find((x) => x.id === regionId && x.isLeaf);
  if (!r) return [];
  const t = resolved.unit.structure.panelThicknessMm;
  const cx = (r.x0 + r.x1) / 2;
  const cy = (r.y0 + r.y1) / 2;
  const cz = (r.z0 + r.z1) / 2;

  const base = (
    id: string,
    role: GeometryBox3D['role'],
    px: number,
    py: number,
    pz: number,
    sx: number,
    sy: number,
    sz: number,
    extra: Partial<GeometryBox3D> = {},
  ): GeometryBox3D => ({
    meshId: `prev_${id}`,
    logicalId: `prev_${id}`,
    breadcrumb: [],
    role,
    labelFa: 'پیشنمایش',
    cx: px,
    cy: py,
    cz: pz,
    sx,
    sy,
    sz,
    materialId: resolved.unit.structure.frontMaterialId,
    grainAxis: 'x',
    isPreview: true,
    ...extra,
  });

  switch (toolId) {
    case 'split_v': {
      const ratio = Math.max(0.2, Math.min(0.8, (pointerXmm - r.x0) / Math.max(1, r.widthMm)));
      return [base('split_v', 'divider', r.x0 + r.widthMm * ratio, cy, cz, t, r.heightMm, r.depthMm)];
    }
    case 'split_h': {
      const ratio = Math.max(0.2, Math.min(0.8, (pointerYmm - r.y0) / Math.max(1, r.heightMm)));
      return [base('split_h', 'shelf', cx, r.y0 + r.heightMm * ratio, cz, r.widthMm, t, r.depthMm)];
    }
    case 'shelf': {
      const py = Math.max(r.y0 + 30, Math.min(r.y1 - 30, pointerYmm));
      return [base('shelf', 'shelf', cx, py, cz - 6, r.widthMm, t, Math.max(80, r.depthMm - 12))];
    }
    case 'thick_panel': {
      const py = Math.max(r.y0 + 40, Math.min(r.y1 - 40, pointerYmm));
      return [base('thick', 'shelf', cx, py, cz - 6, r.widthMm, 50, Math.max(80, r.depthMm - 12))];
    }
    case 'rod': {
      const py = Math.max(r.y0 + 80, Math.min(r.y1 - 40, pointerYmm));
      return [base('rod', 'hanging_rod', cx, py, r.z0 + r.depthMm * 0.56, r.widthMm - 8, 26, 18, { isMetal: true })];
    }
    case 'light':
      return [base('led', 'led_channel', cx, r.y1 - 12, r.z1 - 55, Math.max(60, r.widthMm - 20), 10, 14, { isLight: true })];
    case 'door':
      return [base('door', 'door', cx, cy, r.z1 + 10, Math.max(60, r.widthMm - 6), Math.max(80, r.heightMm - 6), 16)];
    case 'drawer': {
      const h = Math.min(r.heightMm - 20, 540);
      return [base('drawer', 'drawer_front', cx, r.y0 + h / 2, r.z1 + 9, Math.max(60, r.widthMm - 4), h, 16)];
    }
    case 'arch_niche':
      return [base('arch', 'arch_preview', cx, cy, r.z1 - 24, r.widthMm, r.heightMm, 24, { isArch: true })];
    case 'array': {
      const count = Math.max(2, Math.min(10, Math.round(arrayCount)));
      const out: GeometryBox3D[] = [];
      for (let i = 0; i < count; i++) {
        const py = r.y0 + ((i + 1) / (count + 1)) * r.heightMm;
        out.push(base(`arr_${i}`, 'shelf', cx, py, cz - 6, r.widthMm, t, Math.max(80, r.depthMm - 12)));
      }
      return out;
    }
    default:
      return [];
  }
}

export function applyBoxOrPanelDraw(
  unit: UnitAssembly,
  startOrOp: number | PendingDrawOperation,
  startY = 0,
  endX = 0,
  endY = 0,
  forcedKind?: 'panel' | 'box',
): UnitAssembly {
  const next = cloneUnit(unit);
  let op: PendingDrawOperation;

  if (typeof startOrOp === 'object') {
    op = startOrOp;
  } else {
    const kind = forcedKind ?? classifyDrawGesture(endX - startOrOp, endY - startY);
    const isHoriz = Math.abs(endX - startOrOp) >= Math.abs(endY - startY);
    op = {
      kind,
      orientation: isHoriz ? 'horizontal' : 'vertical',
      startXmm: roundMm(startOrOp),
      startYmm: roundMm(startY),
      endXmm: kind === 'panel' ? (isHoriz ? roundMm(endX) : roundMm(startOrOp)) : roundMm(endX),
      endYmm: kind === 'panel' ? (isHoriz ? roundMm(startY) : roundMm(endY)) : roundMm(endY),
      joinery: 'between',
      joineryAutoDetected: false,
      construction: 'single',
    };
  }

  const baseId = nextId(op.kind === 'box' ? 'bx' : 'ep');
  if(op.kind==='box'){const p=makeBoxProfile(next,baseId,op.startXmm,op.startYmm,op.endXmm,op.endYmm);if(p.nodes[1].x-p.nodes[0].x>2*p.thicknessMm&&p.nodes[3].y-p.nodes[0].y>2*p.thicknessMm)next.structure.profiles=[...(next.structure.profiles??[]),p];}
  else next.structure.extraPanels.push(...buildExtraPanelsFromOp(next, op, baseId));
  next.updatedAt = Date.now();
  return next;
}

/**
 * Corner-drag slope manipulator: drags top-left or top-right structural corner down/up
 * with NO static default angle.
 */
export function dragUnitCornerSlope(
  unit: UnitAssembly,
  corner: 'top_left' | 'top_right',
  newTopYmm: number,
): UnitAssembly {
  const next = cloneUnit(unit);
  const s = next.structure;
  const plinthH = s.hasPlinth ? s.plinthHeightMm : 0;
  const boxH = Math.max(120, s.heightMm - plinthH);
  const maxDrop = Math.max(0,boxH-2*s.panelThicknessMm-1);
  const drop = Math.max(0, Math.min(maxDrop, roundMm(s.heightMm - newTopYmm)));
  if (corner === 'top_left') {
    s.slopeTopLeftDeltaMm = drop;
  } else {
    s.slopeTopRightDeltaMm = drop;
  }
  next.updatedAt = Date.now();
  return next;
}

/**
 * Moves a free-drawn extra panel by center coordinates without shrinking or clamping inside unit.
 */
export function moveExtraPanel(
  unit: UnitAssembly,
  panelId: string,
  newCxMm: number,
  newCyMm: number,
): UnitAssembly {
  const next = cloneUnit(unit);
  const ep = next.structure.extraPanels.find((p) => p.id === panelId);
  if (!ep) return unit;
  ep.xMm = roundMm(newCxMm);
  ep.yMm = roundMm(newCyMm);
  next.updatedAt = Date.now();
  return next;
}

/**
 * Resizes one edge of a free-drawn extra panel keeping the opposite edge anchored.
 */
export function resizeExtraPanelEdge(
  unit: UnitAssembly,
  panelId: string,
  edge: 'left' | 'right' | 'top' | 'bottom',
  newCoordMm: number,
): UnitAssembly {
  const next = cloneUnit(unit);
  const ep = next.structure.extraPanels.find((p) => p.id === panelId);
  if (!ep) return unit;
  const minSize = 20;

  let left = ep.xMm - ep.widthMm / 2;
  let right = ep.xMm + ep.widthMm / 2;
  let bottom = ep.yMm - ep.heightMm / 2;
  let top = ep.yMm + ep.heightMm / 2;

  if (edge === 'left') left = Math.min(right - minSize, newCoordMm);
  else if (edge === 'right') right = Math.max(left + minSize, newCoordMm);
  else if (edge === 'bottom') bottom = Math.min(top - minSize, newCoordMm);
  else if (edge === 'top') top = Math.max(bottom + minSize, newCoordMm);

  ep.widthMm = roundMm(right - left);
  ep.heightMm = roundMm(top - bottom);
  ep.xMm = roundMm((left + right) / 2);
  ep.yMm = roundMm((bottom + top) / 2);
  next.updatedAt = Date.now();
  return next;
}


/** Rotate the physical panel around its opposite endpoint; retain cross-section. */
export function dragExtraPanelEnd(unit:UnitAssembly,id:string,end:'start'|'end',x:number,y:number):UnitAssembly{
 const next=cloneUnit(unit),p=next.structure.extraPanels.find(p=>p.id===id);if(!p||p.attachment||p.construction!=='single')return unit;
 const horizontal=p.orientation!=='vertical',len=horizontal?p.widthMm:p.heightMm;
 const a=(p.angleDeg??0)*Math.PI/180+(horizontal?0:Math.PI/2);
 const sign=end==='end'?1:-1,ax=p.xMm-sign*Math.cos(a)*len/2,ay=p.yMm-sign*Math.sin(a)*len/2;
 const dx=(x-ax)*sign,dy=(y-ay)*sign,L=Math.hypot(dx,dy);
 if(L<30)return unit;
 p.xMm=(x+ax)/2;p.yMm=(y+ay)/2;
 if(horizontal)p.widthMm=L;else p.heightMm=L;
 p.angleDeg=Math.atan2(dy,dx)*180/Math.PI-(horizontal?0:90);
 next.updatedAt=Date.now();return next;
}
export function addSurfacePanel(unit:UnitAssembly,face:NonNullable<ExtraPanel['attachment']>,thickness=16):UnitAssembly{
 const next=cloneUnit(unit),s=next.structure;
 const p:ExtraPanel={id:'panel_'+crypto.randomUUID(),labelFa:'پنل نما',xMm:s.widthMm/2,yMm:s.heightMm/2,zMm:s.depthMm/2,widthMm:s.widthMm,heightMm:s.heightMm,depthMm:thickness,materialId:s.frontMaterialId,construction:'single',attachment:face};
 if(face==='front'||face==='back')p.zMm=face==='front'?s.depthMm+thickness/2:-thickness/2;
 if(face==='left'||face==='right'){p.xMm=face==='left'?-thickness/2:s.widthMm+thickness/2;p.widthMm=thickness;p.depthMm=s.depthMm;}
 if(face==='top'){p.yMm=s.heightMm+thickness/2;p.heightMm=thickness;p.depthMm=s.depthMm;}
 s.extraPanels.push(p);return next;
}
