import {resolveUnit} from '../components/workshop/cad/engine';
import {workshopFinish} from './workshopBridge';
import {islandBoardParts} from './islandLayout';
import { assemblyToCutMasterParts } from '../unitBuilder/adapters';
import {effectiveCatalogMdfMaterial} from './catalogMdf';
import {assetMaterial} from './assetLibrary';
import { isSharedWardrobe, wardrobeOpeningBounds } from './wardrobeGeometry';
import { buildUnitCarcasses } from './unitManufacturing';
import { getCornerBlockedZonesForWall } from './cornerLogic';
import { APRON_SINK_DEPTH_CM, CABINET_BACK_CM, CABINET_BOARD_CM, CORNER_FILLER_CM, CABINET_FINISHES } from './constants';
import { drawerMountingBounds } from './drawerMounting';
import type { CutEdge, CutGroove, EdgeOperations } from './cutMaster';
import { buildDrawerParts, type CarcassPart } from './carcassParts';
import { findParentBoxForAppliance, getBoxFrameInsets, getDoorFrontPanels, effectiveInteriorShelves } from './doorRules';
import type {
  CabinetBox,
  DoorUnit,
  ProjectState,
  Wall,
} from './types';

export type CutPartCategory =
  | 'UNIT_SIDE'
  | 'UNIT_TOP'
  | 'UNIT_BOTTOM'
  | 'UNIT_DIVIDER'
  | 'UNIT_BRACE'
  | 'UNIT_BACK'
  | 'DOOR'
  | 'DRAWER_FRONT'
  | 'DRAWER_BODY'
  | 'SHELF'
  | 'OVEN_SHELF'
  | 'FILLER'
  | 'PLINTH';

export interface CutMasterPart {
  /** Globally unique deterministic part ID for CutMaster & BOM tracking */
  id: string;
  category: CutPartCategory;
  wallId: string;
  boxId: string;
  sourceItemId?: string;
  unitId?:string;
  /** Material + color + texture key so CutMaster groups sheets accurately */
  materialSig: string;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  grain: 'vertical' | 'horizontal' | 'none';
  label: string;
  operations?: EdgeOperations;
  grooves?: CutGroove[];
  miterAngle?:number;
  profileMm?:[number,number][];
}

function sanitizeToken(raw?: string | null): string {
  if (!raw) return 'default';
  return raw
    .trim()
    .toLowerCase()
    .replace(/^#/, 'hex-')
    .replace(/[^a-z0-9_-]+/g, '-');
}

/**
 * Builds a deterministic material signature including finish, texture, and custom hex color.
 * Changing finish, texture, or color automatically produces a distinct signature for CutMaster.
 */
export function buildMaterialSignature(
  project: ProjectState,
  box: CabinetBox,
  door?: DoorUnit,
  isBackPanel = false,
): string {
  if (isBackPanel) {
    return `back-hdf-${CABINET_BACK_CM*10}mm_white`;
  }
  const finish = sanitizeToken(door?.finish ?? box.finish ?? project.cabinetFinish ?? 'warm-white');
  const library=assetMaterial(finish);
  const texture = sanitizeToken(library||door?.finish?'smooth':box.texture ?? project.cabinetTexture ?? 'smooth');
  const color = !library && !door?.finish && box.color ? `_${sanitizeToken(box.color)}` : '';
  return `mdf_${finish}_${texture}${color}`;
}

const neutral='mdf-carcass-neutral';
function grainFor(project:ProjectState,box:CabinetBox,door?:DoorUnit):boolean{
  const finish=door?.finish??box.finish??project.cabinetFinish??'warm-white';
  const legacyTexture=door?.finish?undefined:box.texture??(finish===(project.cabinetFinish??'warm-white')?project.cabinetTexture:undefined);
  const catalog=effectiveCatalogMdfMaterial(finish,legacyTexture);if(catalog)return catalog.directional;
  const library=assetMaterial(finish);if(library)return library.directional;
  const texture=door?.finish?'smooth':box.texture??project.cabinetTexture??'smooth';
  return !!CABINET_FINISHES[finish]?.woodGrain||texture==='oak'||texture==='walnut';
}
function machining(p:CarcassPart,axisW:number,axisH:number,axisT:number,band?:CutEdge):Pick<CutMasterPart,'operations'|'grooves'|'miterAngle'>{
  const mm=(n:number)=>Math.round(n*100)/10;
  const grooves:CutGroove[]=p.grooves.map(g=>{
    const span=(axis:number)=>g[axis+3]-g[axis];
    const horizontal=span(axisW)>=span(axisH),axis=horizontal?axisH:axisW;
    const near=g[axis]-p.stock[axis],far=p.stock[axis+3]-g[axis+3];
    const edge:CutEdge=horizontal?(near<=far?'top':'bottom'):(near<=far?'left':'right');
    return {edge,offsetMm:mm(Math.min(near,far)),widthMm:mm(span(axis)),depthMm:mm(span(axisT)),lengthMm:mm(span(horizontal?axisW:axisH)),face:(g[axisT]-p.stock[axisT])<=(p.stock[axisT+3]-g[axisT+3])?'near':'far'};
  });
  return {grooves,operations:{band:band?{[band]:true}:{},miter:p.miterEdge?{[p.miterEdge]:true}:{},groove:Object.fromEntries(grooves.map(g=>[g.edge,true]))},miterAngle:p.miterEdge?45:undefined};
}
/**
 * Generates a distinct, structured part ID separating doors, unit carcasses, back panels,
 * shelves, dividers, and fillers, while encoding the active material/color/texture signature.
 */
export function makeCutPartId(params: {
  category: CutPartCategory;
  wallId: string;
  boxId: string;
  subId: string | number;
  materialSig: string;
}): string {
  const w = sanitizeToken(params.wallId);
  const b = sanitizeToken(params.boxId);
  const s = sanitizeToken(String(params.subId));
  return `${params.category}__${w}__${b}__${s}__${params.materialSig}`;
}

/**
 * Extracts a complete, CutMaster-ready list of physical panels from the project.
 * Doors, carcass sides/tops/bottoms, back panels (skipping sink plumbing cutout),
 * dividers, interior shelves, and full-depth oven/microwave support shelves each get unique IDs.
 */
export function collectCutMasterParts(project: ProjectState): CutMasterPart[] {
  const parts: CutMasterPart[] = [];
  const boardMm = 16;

  for (const wall of project.walls) {
    for (const box of wall.boxes) {
      if(box.workshopAssembly){
        const roleToCategory:Partial<Record<import('../components/workshop/cad/types').PartRole,CutPartCategory>>={
          left_side:'UNIT_SIDE',right_side:'UNIT_SIDE',top:'UNIT_TOP',bottom:'UNIT_BOTTOM',back:'UNIT_BACK',
          plinth:'PLINTH',divider:'UNIT_DIVIDER',shelf:'SHELF',door:'DOOR',drawer_front:'DRAWER_FRONT',drawer_box:'DRAWER_BODY',
        };
        const assembly=resolveUnit(box.workshopAssembly);
        for(const part of assembly.cutParts){
          if(part.isConceptual||part.lengthMm<=0||part.widthMm<=0||part.thicknessMm<=0)continue;
          const finish=workshopFinish(part.materialId);
          const materialSig=part.materialId==='back_hdf'?`back-hdf-${part.thicknessMm}mm_white`:
            finish?buildMaterialSignature(project,{...box,finish,texture:'smooth',color:undefined}):'workshop_'+part.materialId;
          const category=roleToCategory[part.role]??'UNIT_BRACE';
          const mitre=part.joineryNote.match(/فارسی\s+(\d+(?:\.\d+)?)°/);
          for(let index=0;index<part.qty;index++){
            parts.push({
              id:makeCutPartId({category,wallId:wall.id,boxId:box.id,subId:part.id+'_'+index,materialSig}),
              category,wallId:wall.id,boxId:box.id,sourceItemId:part.logicalId,unitId:box.workshopAssembly.id,
              widthMm:part.lengthMm,heightMm:part.widthMm,thicknessMm:part.thicknessMm,materialSig,
              grain:part.grain==='none'?'none':part.grain==='length'?'horizontal':'vertical',
              operations:{band:part.edgeBanding},miterAngle:mitre?Number(mitre[1]):undefined,label:part.labelFa,
            });
          }
        }
        continue;
      }
      const boxMat = buildMaterialSignature(project, box);
      if (box.customAssembly) {
        parts.push(...assemblyToCutMasterParts(box.customAssembly, box.id, wall.id, boxMat));
        continue;
      }
      const backMat = buildMaterialSignature(project, box, undefined, true);
      const bodyHeightCm = Math.max(14, box.height - (box.plinth ?? 0) - (box.countertopCm ?? 0));
      const bodyH = bodyHeightCm * 10;
      
      const bodyD = Math.round(Math.max(12,box.depth-2)*10);

      const zones=getCornerBlockedZonesForWall(wall,project.walls,project.cornerOwners||{});
      for(const [index,{unit,parts:stock}] of buildUnitCarcasses(box,wall,zones,project.walls).entries()){
        const blanks=index===0?[...stock,...islandBoardParts(box,wall,project.walls)]:stock;
        for(const p of blanks){
          const [x,y,z,X,Y,Z]=p.stock,dx=Math.round((X-x)*10),dy=Math.round((Y-y)*10),dz=Math.round((Z-z)*10);
          const isSide=p.kind==='side-left'||p.kind==='side-right'||p.kind==='trim-return',isBack=p.kind==='fiber',trimFace=p.kind==='trim-front',plinth=p.kind==='plinth',verticalFace=trimFace||plinth;
          const category:CutPartCategory=p.kind==='corner-door'?'DOOR':plinth?'PLINTH':p.kind==='shelf'?'SHELF':p.kind==='oven-shelf'?'OVEN_SHELF':trimFace||p.kind==='trim-return'?'FILLER':isSide?'UNIT_SIDE':isBack?'UNIT_BACK':p.kind==='floor'?'UNIT_BOTTOM':p.kind==='roof'?'UNIT_TOP':'UNIT_BRACE';
          const dims=[dx,dy,dz].sort((a,b)=>a-b);
          const decorative=!!box.decor||p.kind==='corner-door'||trimFace||p.kind==='trim-return'||isSide&&(box.type==='fridge'||p.kind==='side-left'&&unit.startCm<.05||p.kind==='side-right'&&unit.endCm>box.width-.05);
          const frame=p.frameId?box.frames?.find(f=>f.id===p.frameId):undefined;const frameColor=frame?.color;
          const materialBox=(p.finish??frame?.finish)?{...box,finish:p.finish??frame?.finish,texture:'smooth' as const,color:undefined}:box;
          const materialSig=p.finish?buildMaterialSignature(project,materialBox):isBack?backMat:plinth?'mdf-plinth-dark':frameColor?boxMat+'_'+sanitizeToken(frameColor):frame?.finish?buildMaterialSignature(project,{...box,finish:frame.finish,texture:'smooth',color:undefined}):decorative||p.frameId?boxMat:neutral;
          const widthMm=isSide?dz:isBack?dx:p.kind==='brace'?dims[2]:dx;
          const heightMm=isSide||isBack||verticalFace||p.kind==='corner-door'?dy:p.kind==='brace'?dims[1]:dz;
          parts.push({id:makeCutPartId({category,wallId:wall.id,boxId:box.id,subId:unit.id+'_'+p.id,materialSig}),category,wallId:wall.id,boxId:box.id,
            sourceItemId:p.id,unitId:unit.id,materialSig,widthMm,heightMm,thicknessMm:isSide?dx:isBack||verticalFace||p.kind==='corner-door'?dz:p.kind==='brace'?dims[0]:dy,
            profileMm:p.planPolygonXZ?.map(([px,pz])=>[Math.round((px-x)*10),Math.round((pz-z)*10)]),
            grain:(decorative||!!p.finish)&&grainFor(project,materialBox)?isSide||trimFace||p.kind==='corner-door'?'vertical':'horizontal':'none',...machining(p,isSide?2:0,isSide||verticalFace||isBack||p.kind==='corner-door'?1:2,isSide?0:verticalFace||isBack||p.kind==='corner-door'?2:1,isBack||p.miterEdge||p.planPolygonXZ?undefined:p.id==='corner-blind-front'?(unit.corner?.blindSide==='left'?'right':'left'):isSide?'right':p.kind==='floor'||p.kind==='roof'||p.kind==='shelf'||p.kind==='oven-shelf'||plinth?'bottom':undefined),...(p.kind==='corner-door'?{operations:{band:{left:true,right:true,top:true,bottom:true}}}:{}),label:box.name+' / '+unit.kind+' '+unit.startCm+'-'+unit.endCm+' / '+p.id});
        }
      }
      const frame = getBoxFrameInsets(box);
      const widthScale = Math.max(0.2,(box.width-frame.left-frame.right)/Math.max(1,box.width));
      // 5. Interior Shelves
      effectiveInteriorShelves(box,wall).forEach((sh) => {
        const bounds=wardrobeOpeningBounds(box,sh.startCm,sh.endCm,frame,widthScale);
        const spanMm = Math.max(60,Math.round(isSharedWardrobe(box)?(bounds.right-bounds.left)*10:(sh.endCm-sh.startCm)*widthScale*10-2*boardMm));
        const isVert = sh.orient === 'vertical';
        parts.push({
          id: makeCutPartId({ category: 'SHELF', wallId: wall.id, boxId: box.id, subId: sh.id, materialSig: neutral }),
          category: 'SHELF',
          wallId: wall.id,
          boxId: box.id,
          sourceItemId: sh.id, unitId:sh.unitId,
          materialSig: neutral,
          widthMm: isVert ? Math.max(80, bodyD - 40) : spanMm,
          heightMm: isVert ? Math.max(80, Math.round(bodyH-(frame.top+frame.bottom)*10-20)) : Math.max(80, bodyD - 40),
          thicknessMm: boardMm,
          grain: 'none', operations:{band:isVert?{right:true}:{bottom:true}},
          label: `${box.name} - Shelf ${sh.id}`,
        });
      });

      // 7. Facade blanks and the actual drawer bodies. Use the same mounting
      // faces, gaps, corner trims, and stock generator as the 3D builder.
      for(const source of (box.decor?[]:box.doors)){
        if(['open','rail','fridge'].includes(source.kind))continue;
        const panels=getDoorFrontPanels(box,source,wall,true);
        panels.forEach(({door,trimTop,trimBottom,compartmentKey},section)=>{
          const inside=compartmentKey==='wardrobe-inside';
          const partId=panels.length===1?door.id:door.id+'_section_'+section;
          const materialSig=buildMaterialSignature(project,box,door);
          let cornerTrim=0;
          const tier=box.type==='wall'?'wall-lower':box.type==='wall-deep'?'wall-upper':'lower';
          for(const z of zones){
            if(z.tier!==tier||(z.boxId&&z.boxId!==box.id))continue;
            const ls=+(z.startCm-box.offsetX).toFixed(1),le=+(z.endCm-box.offsetX).toFixed(1);
            if(door.widthCm>=34&&Math.abs(door.startCm-le)<=.8)cornerTrim+=CORNER_FILLER_CM;
            if(door.widthCm>=34&&Math.abs(door.startCm+door.widthCm-ls)<=.8)cornerTrim+=CORNER_FILLER_CM;
          }
          const apron=box.type==='base'&&wall.appliances.some(a=>a.kind==='sink'&&a.sinkModel==='ceramic-apron'&&door.startCm+door.widthCm/2>=a.offsetX-box.offsetX-1&&door.startCm+door.widthCm/2<=a.offsetX+a.width-box.offsetX+1)?APRON_SINK_DEPTH_CM:0;
          const height=Math.max(.1,bodyH-(frame.top+frame.bottom+trimTop+trimBottom+apron)*10-6);
          const widthMm=Math.round((door.widthCm-cornerTrim)*widthScale*10-6-(inside?60:0));
          const band=door.drawerBand;
          const cuts=door.kind==='drawer'||door.kind==='lift'?door.drawerRatios:[];
          const edges=[0,...cuts,1];
          const rows=band?(()=>{
            const bandH=Math.max(80,height*band.ratio-2),leafH=Math.max(100,height-bandH-4);
            return band.position==='top'?[bandH,leafH]:[leafH,bandH];
          })():edges.slice(1).map((end,i)=>door.kind==='drawer'||door.kind==='lift'&&cuts.length?Math.max(50,(end-edges[i])*height-3):height);
          rows.forEach((rowSize,row)=>{
            const heightMm=Math.round(rowSize);
            if(widthMm<=0||heightMm<=0)return;
            const drawerBand=band&&!door.tallDoorSplit&&(band.position==='top'?row===0:row===1);
            const category:CutPartCategory=door.kind==='drawer'||drawerBand?'DRAWER_FRONT':'DOOR';
            const subId=rows.length>1?partId+'_r'+row:partId;
            parts.push({id:makeCutPartId({category,wallId:wall.id,boxId:box.id,subId,materialSig}),
              category,wallId:wall.id,boxId:box.id,sourceItemId:source.id,unitId:source.unitId,materialSig,
              widthMm,heightMm,thicknessMm:CABINET_BOARD_CM*10,grain:grainFor(project,box,door)?category==='DRAWER_FRONT'?'horizontal':'vertical':'none',operations:{band:{top:true,right:true,bottom:true,left:true}},label:box.name+' - '+subId});
            if(door.kind!=='drawer')return;
            const mount=drawerMountingBounds(box,door,frame,widthScale,inside);
            const bodyW=Math.max(2,mount.right-mount.left-2*mount.clearance);
            const bodyD=Math.max(8,(inside?Math.max(10,box.depth-2-5.5):Math.max(12,box.depth-2))-CABINET_BACK_CM-4);
            const sideH=Math.max(3,Math.min(16,rowSize/10*.58));
            if(inside){
              for(const side of ['left','right'])for(const end of ['front','back']){
                parts.push({id:makeCutPartId({category:'DRAWER_BODY',wallId:wall.id,boxId:box.id,subId:subId+'_spacer_'+side+'_'+end,materialSig:neutral}),
                  category:'DRAWER_BODY',wallId:wall.id,boxId:box.id,unitId:source.unitId,sourceItemId:source.id,materialSig:neutral,
                  widthMm:100,heightMm:Math.round(sideH*10),thicknessMm:mount.spacer*10,grain:'none',label:box.name+' / '+subId+' / inner drawer rail spacer '+side+' '+end});
              }
            }
            for(const part of buildDrawerParts(bodyW,sideH,bodyD)){
              const [x,y,z,X,Y,Z]=part.stock,dx=Math.round((X-x)*10),dy=Math.round((Y-y)*10),dz=Math.round((Z-z)*10);
              const bottom=part.kind==='floor',side=part.kind==='side-left'||part.kind==='side-right';
              const thicknessMm=bottom?dy:side?dx:dz;
              const materialSig=bottom?'drawer-bottom-'+thicknessMm+'mm':neutral;
              const category:CutPartCategory='DRAWER_BODY';
              parts.push({id:makeCutPartId({category,wallId:wall.id,boxId:box.id,subId:subId+'_'+part.id,materialSig}),category,wallId:wall.id,boxId:box.id,unitId:source.unitId,sourceItemId:source.id,materialSig,
                widthMm:side?dz:dx,heightMm:bottom?dz:dy,thicknessMm,grain:'none',...machining(part,side?2:0,bottom?2:1,bottom?1:side?0:2,bottom?undefined:'bottom'),label:box.name+' / '+subId+' / '+part.id});
            }
          });
        });
      }
    }
  }

  return parts;
}
