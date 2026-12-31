import {modulePlacements,standaloneModule,ROOT_MODULE} from './moduleLayout';
import {createEmptyBox} from '../cad/doorRules';
import type { KitchenMaterialPack } from '../cad/materials3d';
import type { GeometryBox3D } from './types';
import { frameMiterGeometry, panelProfileGeometry } from './geometryFactory';
import * as THREE from 'three';
import type { CabinetBox, Wall } from '../cad/types';
import { getBoxFrameInsets, getDoorFrontPanels } from '../cad/doorRules';
import { wardrobeHeightSeams } from '../cad/wardrobeGeometry';
import type { CutMasterPart, CutPartCategory } from '../cad/cutMasterIds';
import { resolveUnit, roundMm, updateUnitStructure } from './engine';
import { getMaterial, toKitchenFinish } from './materials';
import { CABINET_FINISHES } from '../cad/constants';
import { frontPanelHandles } from '../cad/frontLeafModel';
import type { CabinetFinishId } from '../cad/types';
import type { MaterialId, PartRole, PieceInstance, PieceType, RegionNode, UnitAssembly } from './types';

const ROLE_TO_CATEGORY: Record<PartRole, CutPartCategory> = {
  left_side: 'UNIT_SIDE',
  right_side: 'UNIT_SIDE',
  top: 'UNIT_TOP',
  bottom: 'UNIT_BOTTOM',
  back: 'UNIT_BACK',
  plinth: 'PLINTH',
  divider: 'UNIT_DIVIDER',
  shelf: 'SHELF',
  door: 'DOOR',
  drawer_front: 'DRAWER_FRONT',
  drawer_box: 'DRAWER_BODY',
  thick_skin: 'UNIT_BRACE',
  thick_strip: 'UNIT_BRACE',
  thick_core: 'UNIT_BRACE',
  waterfall: 'UNIT_SIDE',
  hanging_rod: 'UNIT_BRACE',
  led_channel: 'UNIT_BRACE',
  arch_preview: 'FILLER',
  extra_panel: 'SHELF',
  frame: 'FILLER',
};

/** Maps resolveUnit(assembly).cutParts into KitchyAR's CutMasterPart[] format. */
export function assemblyToCutMasterParts(
  assembly: UnitAssembly,
  boxId: string,
  wallId = 'custom',
  fallbackMaterial?: string
): CutMasterPart[] {
  const resolved = resolveUnit(assembly);
  return resolved.cutParts
    .filter((p) => !p.isConceptual && p.role !== 'hanging_rod' && p.role !== 'led_channel' && p.role !== 'arch_preview')
    .flatMap((p) => {
      const qty = Math.max(1, p.qty || 1);
      const list: CutMasterPart[] = [];
      for (let i = 0; i < qty; i++) {
        list.push({
          id: `ub_${boxId}_${p.id}_${i}`,
          category: ROLE_TO_CATEGORY[p.role] ?? 'UNIT_BRACE',
          wallId,
          boxId,
          sourceItemId: p.logicalId,
          unitId: assembly.id,
          materialSig: `ub_${p.materialId}`,
          widthMm: Math.round(p.lengthMm),
          heightMm: Math.round(p.widthMm),
          thicknessMm: Math.round(p.thicknessMm),
          grain: p.grain === 'length' ? 'vertical' : p.grain === 'width' ? 'horizontal' : 'none',
          label: `${assembly.nameFa} / ${p.labelFa}`,
          operations: {
            band: {
              top: p.edgeBanding.top,
              bottom: p.edgeBanding.bottom,
              left: p.edgeBanding.left,
              right: p.edgeBanding.right,
            },
          },
        });
      }
      return list;
    });
}

/** Ordinary legacy cabinets can be imported losslessly as editable regions.
 * A special equipment/corner assembly must stay in its dedicated editor. */
export function legacyImportProblem(box:CabinetBox,wall?:Wall):string|undefined{
  if(box.customAssembly)return undefined;
  if(box.type==='fridge'||box.cornerAssembly||box.cornerAssemblyOwnerId||box.wardrobeCorner||box.decor||box.linkedToBoxId)
    return 'این یونیت ساختار ویژه دارد؛ آن را در ویرایشگر مخصوص خودش تغییر دهید.';
  if(wall?.appliances.some(a=>a.boxId===box.id||(a.offsetX>=box.offsetX-.1&&a.offsetX+a.width<=box.offsetX+box.width+.1&&['builtin-oven','microwave','washing','dishwasher','sink','gas','fridge'].includes(a.kind))))
    return 'این یونیت تجهیز دارد؛ تبدیل آن تا تکمیل مدل تجهیزات در Unit Builder غیرفعال است.';
  if(box.frames?.some(f=>f.side==='seam'))return 'فریم روی درز در این نسخه قابل انتقال نیست.';
  if(box.units?.some(u=>Math.abs(u.depthCm-box.depth)>.2||u.applianceIds?.length||u.corner))
    return 'این یونیت عمق مستقل یا تجهیزات دارد؛ برای حفظ طرح موجود تبدیل انجام نمی‌شود.';
  return undefined;
}

function legacyMaterial(value:string|undefined):MaterialId{
  if(value&&CABINET_FINISHES[value as CabinetFinishId])return value as CabinetFinishId;
  const text=(value??'').toLowerCase();
  if(/walnut|گردو/.test(text))return 'smoked_walnut';
  if(/oak|wood|بلوط/.test(text))return 'natural_oak';
  if(/anthracite|graphite|black|dark/.test(text))return 'anthracite';
  if(/cashmere|beige|cream/.test(text))return 'warm_cashmere';
  return 'white_matte';
}

const mm=(v:number)=>Math.round(v*10);
const leaf=(id:string,labelFa:string,pieces:PieceInstance[]=[]):RegionNode=>({id,labelFa,pieces});
type Bounds={x0:number;x1:number;y0:number;y1:number};
type Cut={at:number;physical:boolean};
function splitTree(id:string,bounds:Bounds,cuts:Cut[],axis:'vertical'|'horizontal',factory:(id:string,b:Bounds)=>RegionNode):RegionNode{
  const lo=axis==='vertical'?bounds.x0:bounds.y0,hi=axis==='vertical'?bounds.x1:bounds.y1;
  const valid=cuts.filter(c=>c.at>lo+60&&c.at<hi-60);
  if(!valid.length)return factory(id,bounds);
  const cut=valid[Math.floor(valid.length/2)],t=cut.physical?16:0;
  const first={...bounds},second={...bounds};
  if(axis==='vertical'){first.x1=cut.at-t/2;second.x0=cut.at+t/2;}else{first.y1=cut.at-t/2;second.y0=cut.at+t/2;}
  return {...leaf(id,'فضای تقسیم‌شده'),split:{
    axis,positionMm:cut.at-lo,ratio:(cut.at-lo)/(hi-lo),mode:'auto',dividerId:id+'_divider',
    dividerThicknessMm:16,dividerConstruction:'single',hasPhysicalPanel:cut.physical,
    children:[splitTree(id+'_a',first,valid.filter(c=>c.at<cut.at),axis,factory),splitTree(id+'_b',second,valid.filter(c=>c.at>cut.at),axis,factory)]
  }};
}

/** Import the solver's actual bays, shelves, rods, door heights and drawer
 * stacks into the same model used for manual editing. No second wardrobe mesh. */
export function legacyTallBoxToAssembly(box: CabinetBox,wall?:Wall): UnitAssembly {
  if (box.customAssembly) return updateUnitStructure({...structuredClone(box.customAssembly),category:box.customAssembly.category,worldXmm:mm(box.offsetX),worldYmm:mm(box.elevY)},{
    widthMm:mm(box.width),heightMm:mm(box.height),depthMm:mm(box.depth)
  });
  const widthMm=mm(Math.max(30,box.width)),heightMm=mm(Math.max(30,box.height)),depthMm=mm(Math.max(18,box.depth));
  const plinthHeightMm=mm(Math.max(0,box.plinth??0));
  const category=wall?.island?'island':box.type==='closet'?'wardrobe':box.type==='tall'?'tall':box.type==='base'?'base':'wall';
  const topT=box.countertopCm>0?mm(box.countertopCm):16;
  const inset=getBoxFrameInsets(box);
  const fullHeight=Math.max(1,box.height-box.plinth-box.countertopCm-inset.top-inset.bottom);
  const frontBase=mm(box.plinth+inset.bottom);
  const xScale=(box.width-inset.left-inset.right)/Math.max(1,box.width);
  const xOf=(cm:number)=>mm(inset.left+cm*xScale);
  const boxBounds:Bounds={x0:16,x1:widthMm-16,y0:plinthHeightMm+16,y1:heightMm-topT};
  const physicalSeams=box.wardrobePlan?.bays.slice(1).map(b=>b.start)??(box.unitDividers??[]);
  const verticalCuts:Cut[]=physicalSeams.map(x=>({at:xOf(x),physical:true}));
  for(const sh of box.shelves??[])if(sh.orient==='vertical'){
    verticalCuts.push({at:xOf(sh.startCm+(sh.endCm-sh.startCm)*(sh.xRatio??.5)),physical:true});
  }
  verticalCuts.sort((a,b)=>a.at-b.at);
  // The auto solver provides paired fronts in one physical bay. Import any
  // other independent front boundaries as virtual zones, not extra MDF.
  const structural=[boxBounds.x0,...verticalCuts.map(c=>c.at),boxBounds.x1].sort((a,b)=>a-b);
  for(let i=1;i<structural.length;i++){
    const a=structural[i-1],b=structural[i];
    const ds=box.doors.filter(d=>xOf(d.startCm)+1<b&&xOf(d.startCm+d.widthCm)-1>a).sort((l,r)=>l.startCm-r.startCm);
    const pair=ds.length===2&&ds.every(d=>d.kind==='door')&&Math.abs(ds[0].widthCm-ds[1].widthCm)<.15;
    if(ds.length>1&&!pair)for(const d of ds.slice(1))verticalCuts.push({at:xOf(d.startCm),physical:false});
  }
  const unique=(list:Cut[])=>list.sort((a,b)=>a.at-b.at).filter((c,i,a)=>!i||c.at-a[i-1].at>2);
  const modelWall=wall??({boxes:[box],appliances:[]} as unknown as Wall);
  const panelSections=box.doors.flatMap(d=>getDoorFrontPanels(box,d,modelWall,true).map(p=>({source:d,...p,low:frontBase+mm(p.trimBottom),high:frontBase+mm(fullHeight-p.trimTop)})));
  const commonPiece=(id:string,type:PieceType,labelFa:string,offsetYmm=0,height=0):PieceInstance=>({
    id,type,labelFa,offsetYmm:roundMm(offsetYmm),offsetMode:'locked',heightMm:roundMm(height),heightMode:'locked',
    frontSetbackMm:type==='shelf'?12:0,depthMode:'auto',thicknessMm:16,construction:'single'
  });
  const root=splitTree('reg_'+box.id,boxBounds,unique(verticalCuts),'vertical',(bayId,bay)=>{
    const covers=(start:number,end:number)=>xOf(start)<bay.x1-1&&xOf(end)>bay.x0+1;
    const sections=panelSections.filter(p=>covers(p.source.startCm,p.source.startCm+p.source.widthCm));
    const cuts:Cut[]=wardrobeHeightSeams(box,wall).map(y=>({at:plinthHeightMm+mm(y),physical:true}));
    for(const p of sections){
      if(p.compartmentKey==='wardrobe-inside')continue;
      if(p.low>bay.y0+60&&p.low<bay.y1-60)cuts.push({at:p.low,physical:true});
      if(p.high>bay.y0+60&&p.high<bay.y1-60)cuts.push({at:p.high,physical:true});
    }
    const boundaries=unique(cuts);
    return splitTree(bayId,bay,boundaries,'horizontal',(id,b)=>{
      const pieces:PieceInstance[]=[];
      const middle=(b.y0+b.y1)/2;
      const localSections=sections.filter(p=>p.low<middle&&p.high>middle);
      const doors=localSections.filter(p=>p.door.kind==='door'||p.door.kind==='lift');
      if(doors.length){
        const glass=doors.every(p=>p.door.doorStyle?.startsWith('glass'));
        const type=glass?'door_glass':doors.length>1?'door_double':'door_single';
        pieces.push({...commonPiece(id+'_door',type,'درب',0,b.y1-b.y0),materialId:glass?'clear_glass':legacyMaterial(doors[0].door.finish??box.finish),fronts:doors.map(p=>({door:structuredClone(p.door),handles:structuredClone(frontPanelHandles(box,p.door))})),hingeSide:doors[0].door.hingeSide,opening:doors[0].door.kind==='lift'?'lift':'hinge'});
      }
      for(const p of sections.filter(p=>p.door.kind==='drawer'&&p.low<b.y1-20&&p.high>b.y0+20)){
        // Inside drawers remain under their full-height door. External drawers
        // occupy the bottom region separated by an actual structural panel.
        if(p.compartmentKey!=='wardrobe-inside'&&!(p.low<middle&&p.high>middle))continue;
        if(p.compartmentKey==='wardrobe-inside'&&p.low<b.y0-20)continue;
        const count=p.door.drawerRatios.length+1;
        const high=Math.min(b.y1,p.high),low=Math.max(b.y0,p.low);
        pieces.push({...commonPiece(id+'_drawer','drawer_bank','کشو',low-b.y0,high-low-6),drawerCount:count,drawerRatios:p.door.drawerRatios,insideDrawer:p.compartmentKey==='wardrobe-inside',fronts:Array.from({length:count},(_,i)=>({door:{...structuredClone(p.door),drawerRatios:[]},handles:frontPanelHandles(box,p.door).filter(h=>h.rowIndex===count-1-i).map(h=>({...h,rowIndex:0}))})),materialId:legacyMaterial(p.door.finish??box.finish)});
      }
      for(const sh of box.shelves??[]){
        if(sh.orient==='vertical'||!covers(sh.startCm,sh.endCm))continue;
        const y=frontBase+mm((1-sh.yRatio)*fullHeight);
        if(y<b.y0+1||y>b.y1-16||boundaries.some(c=>Math.abs(c.at-y)<=16))continue;
        pieces.push(commonPiece(id+'_shelf_'+sh.id,'shelf','طبقه',y-b.y0));
      }
      for(const rod of box.wardrobeRods??[]){
        if(!covers(rod.startCm,rod.endCm))continue;
        const y=frontBase+mm(rod.yRatio*fullHeight);
        if(y<b.y0+13||y>b.y1-13)continue;
        pieces.push(commonPiece(id+'_rod_'+rod.id,'hanging_rod','رخت‌آویز',y-b.y0));
      }
      return leaf(id,'دهانه',pieces);
    });
  });
  for(const frame of box.frames??[]){
    if(frame.side==='seam')continue;
    root.pieces.push({...commonPiece(frame.id,'frame','فریم '+frame.side),frameSide:frame.side,frameWidthMm:mm(frame.widthCm),materialId:legacyMaterial(frame.finish??box.finish)});
  }
  return {
    schemaVersion:2,id:'ub_'+box.id,nameFa:box.name||'یونیت سفارشی',category,
    worldXmm:mm(box.offsetX),worldYmm:mm(box.elevY),worldZmm:0,rotationDeg:0,updatedAt:Date.now(),neighbors:[],
    structure:{
      widthMm,heightMm,depthMm,panelThicknessMm:16,backThicknessMm:3,hasBackPanel:true,
      hasPlinth:plinthHeightMm>0,plinthHeightMm,hasTopPanel:true,topPanelThicknessMm:topT,hasBottomPanel:true,
      hasWaterfallLeft:false,hasWaterfallRight:false,joinery:'between',slopeTopLeftDeltaMm:0,slopeTopRightDeltaMm:0,
      carcassMaterialId:'white_matte',frontMaterialId:legacyMaterial(box.finish),backMaterialId:'back_hdf',continuousGrain:true,extraPanels:[]
    },rootRegion:root
  };
}

/** Returns outer dimensions in cm for Smart Design / kitchen box placement. */
export function assemblyToBoxPatch(assembly: UnitAssembly): Pick<CabinetBox, 'width' | 'height' | 'depth' | 'plinth' | 'name'> {
  return {
    name: assembly.nameFa,
    width: +(assembly.structure.widthMm / 10).toFixed(1),
    height: +(assembly.structure.heightMm / 10).toFixed(1),
    depth: +(assembly.structure.depthMm / 10).toFixed(1),
    plinth: assembly.structure.hasPlinth ? +(assembly.structure.plinthHeightMm / 10).toFixed(1) : 0,
  };
}

/** Builds a Three.js Group (in meters) from resolveUnit(assembly).geometries inside the kitchen 3D scene. */
export function buildAssemblyPreviewGroup(assembly: UnitAssembly, cmToM = 0.01, doorsHidden=false,matPack?:KitchenMaterialPack,frontRenderer?:(g:GeometryBox3D,index:number)=>THREE.Group): THREE.Group {
  const grp = new THREE.Group();
  grp.name = `unitBuilder_${assembly.id}`;
  const resolved = resolveUnit(assembly);
  const mmToM = cmToM * 0.1;
  const wM = assembly.structure.widthMm * mmToM;
  const indexes=new Map<string,number>();
  for (const g of resolved.geometries) {
    if (g.isPreview||doorsHidden&&(g.role==='door'||g.role==='drawer_front')) continue;
    if(frontRenderer&&(g.role==='door'||g.role==='drawer_front')){
      const i=indexes.get(g.logicalId)??0;indexes.set(g.logicalId,i+1);
      const front=frontRenderer(g,i);front.position.set(g.cx*mmToM-wM/2,g.cy*mmToM,g.cz*mmToM);grp.add(front);continue;
    }
    const def = getMaterial(g.materialId);
    const mat = matPack && !g.isGlass && !g.isMetal && !g.isLight ? matPack.getCabinetBodyMaterial(toKitchenFinish(g.materialId)) : new THREE.MeshStandardMaterial({
      color: def.colorHex,
      roughness: def.roughness,
      metalness: def.metalness,
      transparent: def.kind === 'glass' || !!g.isGlass,
      opacity: def.kind === 'glass' || g.isGlass ? 0.45 : 1,
    });
    const mesh = new THREE.Mesh(panelProfileGeometry(g,mmToM)??frameMiterGeometry(g,mmToM)??new THREE.BoxGeometry(g.sx * mmToM, g.sy * mmToM, g.sz * mmToM), mat);
    mesh.position.set(g.cx * mmToM - wM / 2, g.cy * mmToM, g.cz * mmToM);
    mesh.rotation.z=(g.angleDeg??0)*Math.PI/180;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { unitBuilderId: assembly.id, logicalId: g.logicalId, role: g.role };
    grp.add(mesh);
  }
  return grp;
}


/** Persist a connected workshop as independent native cabinet records, never as an enclosing box. */
export function workshopRootBox(box:CabinetBox,wall:Wall){return wall.boxes.find(b=>b.id===box.unitBuilderLink?.rootBoxId)??box;}
export function readWorkshopAssembly(box:CabinetBox,wall:Wall):UnitAssembly{
 const root=workshopRootBox(box,wall),assembly=legacyTallBoxToAssembly(root,wall);
 const children=wall.boxes.filter(b=>b.unitBuilderLink?.rootBoxId===root.id);
 if(!children.length)return assembly;
 assembly.modules=children.map(b=>{
  const l=b.unitBuilderLink!,parent=l.parentId===ROOT_MODULE?root:children.find(c=>c.unitBuilderLink?.moduleId===l.parentId)??root;
  const x=(b.offsetX-parent.offsetX)*10,y=(b.elevY-parent.elevY)*10,side=l.side;
  const gap=side==='left'?-x-b.width*10:side==='right'?x-parent.width*10:side==='bottom'?-y-b.height*10:y-parent.height*10;
  return {id:l.moduleId,boxId:b.id,parentId:parent===root?ROOT_MODULE:l.parentId,side,gapMm:gap,offsetMm:side==='left'||side==='right'?y:x,assembly:standaloneModule(legacyTallBoxToAssembly(b,wall))};
 });return assembly;
}
export function writeWorkshopAssembly(wall:Wall,box:CabinetBox,assembly:UnitAssembly){
 const root=workshopRootBox(box,wall),existing=wall.boxes.filter(b=>b.unitBuilderLink?.rootBoxId===root.id);
 const placements=modulePlacements(assembly),used=new Set<string>([root.id]);
 const ox=assembly.worldXmm/10,oy=(assembly.worldYmm??root.elevY*10)/10;
 for(const p of placements){
  let b=p.id===ROOT_MODULE?root:existing.find(b=>b.id===p.module?.boxId||b.unitBuilderLink?.moduleId===p.id);
  if(!b){const type=p.assembly.category==='wardrobe'?'closet':p.assembly.category==='tall'?'tall':p.assembly.category==='wall'?'wall':'base';b=createEmptyBox(type,ox+p.x/10,p.assembly.structure.widthMm/10);wall.boxes.push(b);}
  used.add(b.id);const oldX=b.offsetX;
  Object.assign(b,assemblyToBoxPatch(p.assembly),{offsetX:ox+p.x/10,elevY:oy+p.y/10,customAssembly:standaloneModule(p.assembly)});
  if(p.module){b.unitBuilderLink={rootBoxId:root.id,moduleId:p.id,parentId:p.module.parentId,side:p.module.side,gapMm:p.module.gapMm,offsetMm:p.module.offsetMm};if(p.assembly.category==='decor'||p.assembly.category==='panel')b.countertopCm=0;}
  else delete b.unitBuilderLink;
  for(const a of wall.appliances.filter(a=>a.boxId===b!.id))a.offsetX+=b.offsetX-oldX;
 }
 const removed=existing.filter(b=>!used.has(b.id));if(removed.some(b=>wall.appliances.some(a=>a.boxId===b.id)))return {ok:false,message:'قبل از حذف یونیت، تجهیزات وابسته را جابجا کنید'};
 wall.boxes=wall.boxes.filter(b=>!removed.some(r=>r.id===b.id));
 const members=wall.boxes.filter(b=>used.has(b.id));const collision=members.some(b=>b.offsetX<0||b.elevY<0||b.offsetX+b.width>wall.length+.05||b.elevY+b.height>wall.height+.05||wall.boxes.some(c=>c!==b&&c.offsetX<b.offsetX+b.width-.05&&c.offsetX+c.width>b.offsetX+.05&&c.elevY<b.elevY+b.height-.05&&c.elevY+c.height>b.elevY+.05));
 return {ok:true,message:collision?'طرح با دیوار یا قطعه دیگر تداخل دارد؛ در صورت عمدی بودن می‌توانید ذخیره کنید.':''};
}
