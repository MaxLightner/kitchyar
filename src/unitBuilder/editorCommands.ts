import {modulePlacements,ROOT_MODULE} from './moduleLayout';
import {
  addPieceToRegion, cloneUnit, findPieceWithRegion, findRegionNode, findRegionByDividerId, getEffectivePieceThickness,
  nextId, resolveUnit, roundMm, setRegionFrame, splitRegion, updatePiece,
} from './engine';
import { isRegionTool, toolAllowed } from './toolPolicy';
import type { FrameEdge, GeometryBox3D, PieceInstance, PieceType, ResolvedUnit, SelectionTarget, ToolId, UnitArrayGroup, UnitAssembly } from './types';

export type Point = {x:number;y:number};
export type FrameMode = FrameEdge | 'all' | 'edge';
export interface EditResult {
  unit:UnitAssembly;
  selection:SelectionTarget;
  preview:GeometryBox3D[];
  message?:string;
}
const fail=(unit:UnitAssembly,message:string):EditResult=>({unit,selection:null,preview:[],message});
const result=(unit:UnitAssembly,selection:SelectionTarget,ids:string[]):EditResult=>({
  unit,selection,preview:resolveUnit(unit).geometries.filter(g=>(ids.includes(g.logicalId)||!!g.moduleId&&ids.includes(g.moduleId))).map(g=>({...g,meshId:'preview_'+g.meshId,isPreview:true}))
});
const door=(p:PieceInstance)=>p.type.startsWith('door_');
const front=(p:PieceInstance)=>door(p)||p.type==='drawer_bank';
export function regionAt(resolved:ResolvedUnit,pt:Point){
  return resolved.regions.find(r=>r.isLeaf&&pt.x>=r.x0&&pt.x<=r.x1&&pt.y>=r.y0&&pt.y<=r.y1);
}

/** All placement calls (quick action, mouse, touch, preview) execute the same
 * model command, never infer the target from an occluding mesh. */
export function placeRegionTool(unit:UnitAssembly,regionId:string,tool:ToolId,pt:Point,options:{frameWidthMm:number;frameMode:FrameMode;drawerCount:number}):EditResult{
  if(!isRegionTool(tool)||!toolAllowed(unit.category,tool))return fail(unit,'این ابزار برای این یونیت فعال نیست');
  const r=resolveUnit(unit).regions.find(v=>v.id===regionId&&v.isLeaf);
  const node=findRegionNode(unit.rootRegion,regionId);
  if(!r||!node)return fail(unit,'یک دهانه داخلی را انتخاب کنید');
  if(tool==='split_v'||tool==='split_h'){
    const axis=tool==='split_v'?'vertical':'horizontal';
    const ratio=axis==='vertical'?(pt.x-r.x0)/r.widthMm:(pt.y-r.y0)/r.heightMm;
    const res=splitRegion(unit,r.id,axis,ratio);
    if(!res.newDividerId)return fail(unit,'تقسیم از قطعه یا فضای نامعتبر عبور می‌کند؛ ابتدا قطعه را جابه‌جا یا حذف کنید');
    return result(res.nextUnit,{kind:'divider',id:res.newDividerId,regionId},[res.newDividerId]);
  }
  if(tool==='thick_panel'){
    const edges:FrameEdge[]=['left','right','top','bottom'];
    const distances=[Math.abs(pt.x-r.x0),Math.abs(r.x1-pt.x),Math.abs(r.y1-pt.y),Math.abs(pt.y-r.y0)];
    const side=edges[distances.indexOf(Math.min(...distances))];
    const targets=options.frameMode==='all'?edges:[options.frameMode==='edge'?side:options.frameMode];
    const res=setRegionFrame(unit,r.id,targets,options.frameWidthMm);
    if(!res.pieceId)return fail(unit,'فریم در این ابعاد یا شیب جا نمی‌شود');
    const updated=findRegionNode(res.nextUnit.rootRegion,r.id)!;
    return result(res.nextUnit,{kind:'piece',id:res.pieceId,regionId},updated.pieces.filter(p=>p.type==='frame'&&targets.includes(p.frameSide!)).map(p=>p.id));
  }
  const type:PieceType|undefined=({
    shelf:'shelf',door:r.widthMm>=806?'door_double':'door_single',drawer:'drawer_bank',
    rod:'hanging_rod',light:'led_strip',arch_niche:'arch_niche'
  } as Partial<Record<ToolId,PieceType>>)[tool];
  if(!type)return fail(unit,'ابزار نامعتبر');
  let work=unit,hostId=r.id;
  const existing=node.pieces.find(front);
  if(type==='drawer_bank'){
    const count=options.drawerCount;
    const minH=count*20+(count-1)*3+6;
    const stack=Math.min(r.heightMm-20,Math.max(minH,count*180));
    if(r.widthMm<=6||r.heightMm<minH||r.depthMm<=0)return fail(unit,'عرض، ارتفاع یا عمق برای تعداد کشو انتخاب‌شده کافی نیست');
    if(existing?.type==='drawer_bank'){
      const changed=updatePiece(unit,existing.id,{drawerCount:count,heightMm:stack});
      return result(changed,{kind:'piece',id:existing.id,regionId},[existing.id]);
    }
    // Make a real lower drawer compartment when the host still has usable space.
    // A pre-existing door is recreated in the upper compartment, not over the drawers.
    if(r.heightMm-stack-unit.structure.panelThicknessMm>=180 && !node.pieces.some(p=>p.type==='frame')){
      const noDoor=cloneUnit(unit);
      const target=findRegionNode(noDoor.rootRegion,r.id)!;
      target.pieces=target.pieces.filter(p=>!door(p));
      const split=splitRegion(noDoor,r.id,'horizontal',(stack+unit.structure.panelThicknessMm/2)/r.heightMm);
      const host=findRegionNode(split.nextUnit.rootRegion,r.id);
      if(split.newDividerId&&host?.split){work=split.nextUnit;hostId=host.split.children[0].id;if(existing)host.split.children[1].pieces.push({...existing,offsetYmm:0});}
    }
    const drawerHost=findRegionNode(work.rootRegion,hostId);

    const drawer=addPieceToRegion(work,hostId,type);
    if(!drawer.pieceId)return fail(unit,'کشو در دهانه انتخابی جا نمی‌شود');
    const host=resolveUnit(drawer.nextUnit).regions.find(x=>x.id===hostId)!;
    const next=updatePiece(drawer.nextUnit,drawer.pieceId,{drawerCount:count,heightMm:Math.min(stack,host.heightMm-6)});
    const createdDiv=findRegionNode(next.rootRegion,regionId)?.split?.dividerId;
    return result(next,{kind:'piece',id:drawer.pieceId,regionId:hostId},[drawer.pieceId,...(createdDiv?[createdDiv]:[])]);
  }
  if(type.startsWith('door_')&&existing){
    if(door(existing))return fail(unit,'این دهانه در دارد؛ برای تغییر آن از تنظیمات قطعه استفاده کنید');
  }
  let offset:number|undefined;
  if(type==='shelf')offset=Math.max(0,Math.min(r.heightMm-unit.structure.panelThicknessMm,pt.y-r.y0-unit.structure.panelThicknessMm/2));
  if(type==='hanging_rod')offset=Math.max(13,Math.min(r.heightMm-13,pt.y-r.y0));
  if(type==='led_strip')offset=Math.max(4,Math.min(r.heightMm-4,pt.y-r.y0));
  const added=addPieceToRegion(work,hostId,type,offset===undefined?undefined:roundMm(offset));
  if(!added.pieceId)return fail(unit,'ابعاد دهانه برای این قطعه کافی نیست');
  return result(added.nextUnit,{kind:'piece',id:added.pieceId,regionId:hostId},[added.pieceId]);
}

export function owningArray(unit:UnitAssembly,id:string|undefined):UnitArrayGroup|undefined{
  if(!id)return undefined;
  const group=unit.arrayGroups?.find(g=>g.memberIds.includes(id));
  if(group)return group;
  const entry=findPieceWithRegion(unit.rootRegion,id),oldGroup=entry?.piece.arrayGroupId;
  if(!entry||!oldGroup)return undefined;
  const members=entry.region.pieces.filter(p=>p.arrayGroupId===oldGroup).sort((a,b)=>a.offsetYmm-b.offsetYmm);
  if(members.length<2)return undefined;
  const resolved=resolveUnit(unit),points=members.map(p=>resolved.geometries.find(g=>g.logicalId===p.id)).filter((g):g is GeometryBox3D=>!!g);
  if(points.length!==members.length)return undefined;
  return {id:oldGroup,sourceId:members[0].id,memberIds:members.map(p=>p.id),start:{x:points[0].cx,y:points[0].cy},end:{x:points.at(-1)!.cx,y:points.at(-1)!.cy},count:members.length,axis:'vertical'};
}

function onlyArrayDividers(node:import('./types').RegionNode,ids:string[]):boolean{
  return !node.pieces.length&&(!node.split||ids.includes(node.split.dividerId)&&node.split.children.every(child=>onlyArrayDividers(child,ids)));
}

/** Array endpoints refer to the center of the selected object's complete visual
 * envelope. Hosted pieces only move vertically; free panels support both axes.
 * The original object is the first instance. The operation is atomic. */
export function arraySource(unit:UnitAssembly,id:string|undefined){
  if(!id)return null;
  const group=owningArray(unit,id);
  const sourceId=group?.sourceId??id;
  const entry=findPieceWithRegion(unit.rootRegion,sourceId);
  const extra=unit.structure.extraPanels.find(p=>p.id===sourceId);
  const module=unit.modules?.find(m=>m.id===sourceId);
  const divider=group?.hostRegionId?findRegionNode(unit.rootRegion,group.hostRegionId):findRegionByDividerId(unit.rootRegion,sourceId);
  if(!extra&&!divider&&!module&&(!entry||!['shelf','thick_shelf','hanging_rod','led_strip','drawer_bank','door_single','door_double','door_glass'].includes(entry.piece.type)))return null;
  const resolved=resolveUnit(unit);
  const geoms=resolved.geometries.filter(g=>g.logicalId===sourceId||g.moduleId===sourceId);
  if(!geoms.length)return null;
  const x0=Math.min(...geoms.map(g=>g.cx-g.sx/2)),x1=Math.max(...geoms.map(g=>g.cx+g.sx/2));
  const y0=Math.min(...geoms.map(g=>g.cy-g.sy/2)),y1=Math.max(...geoms.map(g=>g.cy+g.sy/2));
  return {sourceId,group,entry,extra,divider,module,center:{x:(x0+x1)/2,y:(y0+y1)/2},width:x1-x0,height:y1-y0,axis:extra||module||entry&&door(entry.piece)?'free' as const:divider?.split?.axis==='vertical'?'horizontal' as const:'vertical' as const};
}

export function arrangeArray(unit:UnitAssembly,id:string,start:Point,end:Point,totalCount:number):EditResult{
  const source=arraySource(unit,id);
  if(!source)return fail(unit,'طبقه، کشو، آویز، نور، جداکننده یا صفحه آزاد انتخاب کنید؛ در باید در دهانه مستقل ایجاد شود');
  const count=Math.max(2,Math.min(30,Math.round(totalCount)));
  if(![start.x,start.y,end.x,end.y,count].every(Number.isFinite))return fail(unit,'مختصات Array نامعتبر است');
  if(source.axis==='vertical'){start={x:source.center.x,y:start.y};end={x:source.center.x,y:end.y};}
  if(source.axis==='horizontal'){start={x:start.x,y:source.center.y};end={x:end.x,y:source.center.y};}
  if(source.module){
    const next=cloneUnit(unit),m=source.module,oldIds=source.group?.memberIds??[source.sourceId],p=modulePlacements(unit).find(p=>p.id===m.id)!;
    const ids:string[]=[];next.modules=next.modules!.filter(m=>!oldIds.includes(m.id));
    for(let i=0;i<count;i++){const id=oldIds[i]??nextId('module'),x=p.x+start.x+(end.x-start.x)*i/(count-1)-source.center.x,y=p.y+start.y+(end.y-start.y)*i/(count-1)-source.center.y;
    next.modules.push({...structuredClone(m),id,assembly:{...structuredClone(m.assembly),id},boxId:unit.modules?.find(a=>a.id===id)?.boxId,parentId:ROOT_MODULE,side:'right',gapMm:x-unit.structure.widthMm,offsetMm:y});ids.push(id);}
    // A dependent module cannot be orphaned when reducing the array.
    for(const child of next.modules.filter(m=>oldIds.includes(m.parentId)&&!ids.includes(m.parentId))){const pos=modulePlacements(unit).find(p=>p.id===child.id);if(pos){child.parentId=ROOT_MODULE;child.side='right';child.gapMm=pos.x-unit.structure.widthMm;child.offsetMm=pos.y;}}
    const group:UnitArrayGroup={id:source.group?.id??nextId('array'),sourceId:source.sourceId,memberIds:ids,start,end,count,axis:'free'};
    next.arrayGroups=[...(next.arrayGroups??[]).filter(g=>g.id!==group.id),group];next.updatedAt=Date.now();return result(next,{kind:'module',id:source.sourceId},ids);
  }
  if(source.divider?.split){
    const oldIds=source.group?.memberIds??[source.sourceId];
    if(!onlyArrayDividers(source.divider,oldIds))return fail(unit,'تکثیر جداکننده در دهانه دارای قطعات یا تقسیم‌های مستقل مجاز نیست؛ ابتدا آنها را آزاد یا حذف کنید');
    const axis=source.divider.split.axis,thickness=source.divider.split.dividerThicknessMm;
    const rb=resolveUnit(unit).regions.find(r=>r.id===source.divider!.id);
    if(!rb)return fail(unit,'دهانه میزبان جداکننده پیدا نشد');
    const lo=axis==='vertical'?rb.x0:rb.y0,hi=axis==='vertical'?rb.x1:rb.y1;
    const a=axis==='vertical'?start.x:start.y,b=axis==='vertical'?end.x:end.y;
    const positions=Array.from({length:count},(_,i)=>({at:roundMm(a+(b-a)*i/(count-1)),id:oldIds[i]??nextId('array_divider')})).sort((x,y)=>x.at-y.at);
    if(positions[0].at-lo<1+thickness/2||hi-positions.at(-1)!.at<1+thickness/2||positions.some((p,i)=>i>0&&p.at-positions[i-1].at<1+thickness))
      return fail(unit,'بین جداکننده‌ها و لبه‌ها باید حداقل فضای قابل ساخت باقی بماند');
    const next=cloneUnit(unit),host=findRegionNode(next.rootRegion,source.divider.id)!;
    const template=source.divider.split;
    const build=(node:import('./types').RegionNode,l:number,h:number,items:typeof positions)=>{
      node.pieces=[];
      if(!items.length){delete node.split;return;}
      const i=Math.floor(items.length/2),current=items[i];
      const children:[import('./types').RegionNode,import('./types').RegionNode]=[
        {id:nextId('reg'),labelFa:axis==='vertical'?'بخش چپ':'بخش پایین',pieces:[]},
        {id:nextId('reg'),labelFa:axis==='vertical'?'بخش راست':'بخش بالا',pieces:[]}
      ];
      node.split={...template,positionMm:roundMm(current.at-l),ratio:(current.at-l)/(h-l),mode:'auto',dividerId:current.id,children};
      build(children[0],l,current.at-thickness/2,items.slice(0,i));build(children[1],current.at+thickness/2,h,items.slice(i+1));
    };
    build(host,lo,hi,positions);
    const memberIds=positions.map(p=>p.id);
    const group:UnitArrayGroup={id:source.group?.id??nextId('array'),sourceId:source.sourceId,memberIds:[source.sourceId,...memberIds.filter(id=>id!==source.sourceId)],start,end,count,axis:source.axis,hostRegionId:host.id};
    next.arrayGroups=[...(next.arrayGroups??[]).filter(g=>g.id!==group.id),group];next.updatedAt=Date.now();
    return result(next,{kind:'divider',id:source.sourceId,regionId:findRegionByDividerId(next.rootRegion,source.sourceId)!.id},memberIds);
  }
  const dx=(end.x-start.x)/(count-1),dy=(end.y-start.y)/(count-1);

  const next=cloneUnit(unit);
  const groupId=source.group?.id??nextId('array');
  const oldIds=source.group?.memberIds??[source.sourceId];
  const ids:string[]=[];
  const rb=source.entry?resolveUnit(unit).regions.find(r=>r.id===source.entry!.region.id):undefined;
  if(source.entry&&!rb)return fail(unit,'دهانه میزبان یافت نشد');
  const oldEntry=source.entry;
  const host=oldEntry?findRegionNode(next.rootRegion,oldEntry.region.id):null;
  if(host)host.pieces=host.pieces.filter(p=>!oldIds.includes(p.id));
  next.structure.extraPanels=next.structure.extraPanels.filter(p=>!oldIds.includes(p.id));
  const obstacles=resolveUnit(next).geometries;
  for(let i=0;i<count;i++){
    const x=roundMm(start.x+i*dx),y=roundMm(start.y+i*dy);
    const deltaX=x-source.center.x,deltaY=y-source.center.y;
    const memberId=i===0?source.sourceId:oldIds[i]??nextId('array_item');
    if(host&&oldEntry){
      const orig=oldEntry.piece;
      const bounds=door(orig)&&rb?{x:source.center.x-source.width/2-rb.x0-3+deltaX,y:source.center.y-source.height/2-rb.y0-3+deltaY,width:source.width+6,height:source.height+6}:orig.frontBounds;
      host.pieces.push({...orig,id:memberId,frontBounds:bounds,offsetYmm:roundMm(orig.offsetYmm+deltaY),offsetMode:'linked',arrayGroupId:groupId,arrayCount:count});
    }else if(source.extra){
      next.structure.extraPanels.push({...source.extra,id:memberId,xMm:roundMm(source.extra.xMm+deltaX),yMm:roundMm(source.extra.yMm+deltaY),arrayGroupId:groupId});
    }
    ids.push(memberId);
  }
  const group:UnitArrayGroup={id:groupId,sourceId:source.sourceId,memberIds:ids,start,end,count,axis:source.axis};
  next.arrayGroups=[...(next.arrayGroups??[]).filter(g=>g.id!==group.id),group];
  next.updatedAt=Date.now();
  const check=resolveUnit(next);
  if(ids.some(memberId=>!check.geometries.some(g=>g.logicalId===memberId)))return fail(unit,'یک نمونه Array در ساختار جا نمی‌شود');
  const selection:SelectionTarget=source.extra?{kind:'extra',id:source.sourceId}:{kind:'piece',id:source.sourceId,regionId:host!.id};
  return result(next,selection,ids);
}

export function unlinkArray(unit:UnitAssembly,id:string):UnitAssembly{
  const group=owningArray(unit,id);
  if(!group)return unit;
  const next=cloneUnit(unit);
  next.arrayGroups=next.arrayGroups?.filter(g=>g.id!==group.id);
  for(const memberId of group.memberIds){
    const entry=findPieceWithRegion(next.rootRegion,memberId);
    if(entry){delete entry.piece.arrayGroupId;delete entry.piece.arrayCount;entry.piece.offsetMode='locked';}
    const ep=next.structure.extraPanels.find(p=>p.id===memberId);
    if(ep)delete ep.arrayGroupId;
  }
  next.updatedAt=Date.now();
  return next;
}
