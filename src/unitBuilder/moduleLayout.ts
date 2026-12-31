import type {ModulePlacement,ModuleSide,UnitAssembly,UnitModule} from './types';

export const ROOT_MODULE='root';
export const sideLabels:Record<ModuleSide,string>={left:'چپ',right:'راست',top:'بالا',bottom:'پایین'};
/** Acyclic face connections. Coordinates are local to the root; there is no shared outer carcass. */
export function modulePlacements(root:UnitAssembly):ModulePlacement[]{
 const base:ModulePlacement={id:ROOT_MODULE,assembly:root,x:0,y:0,z:0};
 const placed=new Map<string,ModulePlacement>([[ROOT_MODULE,base]]);
 const modules=root.modules??[];
 const visit=(module:UnitModule,ancestry:Set<string>):ModulePlacement|undefined=>{
   if(placed.has(module.id))return placed.get(module.id);
   if(ancestry.has(module.id)||module.id===ROOT_MODULE)return;
   const parent=modules.find(m=>m.id===module.parentId);
   const p=module.parentId===ROOT_MODULE?base:parent?visit(parent,new Set([...ancestry,module.id])):undefined;
   if(!p)return;
   const child=module.assembly.structure,host=p.assembly.structure;
   const gap=Number.isFinite(module.gapMm)?module.gapMm:0,offset=Number.isFinite(module.offsetMm)?module.offsetMm:0;
   const x=p.x+(module.side==='right'?host.widthMm+gap:module.side==='left'?-child.widthMm-gap:offset);
   const y=p.y+(module.side==='top'?host.heightMm+gap:module.side==='bottom'?-child.heightMm-gap:offset);
   const result={id:module.id,assembly:module.assembly,x,y,z:p.z,module};
   placed.set(module.id,result);return result;
 };
 for(const module of modules)visit(module,new Set());
 return [...placed.values()];
}
export function attachModule(root:UnitAssembly,source:UnitAssembly,parentId:string,side:ModuleSide):UnitAssembly{
 if(!modulePlacements(root).some(p=>p.id===parentId))return root;
 const next=structuredClone(root),assembly=structuredClone(source);
 // Attached items are always independently manufactured and edited. Use a
 // fresh instance identity without copying a preexisting connection graph.
 delete assembly.modules;assembly.neighbors=[];assembly.worldXmm=0;assembly.worldYmm=0;assembly.worldZmm=0;
 const id='module_'+crypto.randomUUID();assembly.id=id;
 next.modules=[...(next.modules??[]),{id,assembly,parentId,side,gapMm:0,offsetMm:0}];
 next.updatedAt=Date.now();return next;
}
export function updateModule(root:UnitAssembly,id:string,patch:Partial<Pick<UnitModule,'assembly'|'gapMm'|'offsetMm'|'side'>>):UnitAssembly{
 const next=structuredClone(root),module=next.modules?.find(m=>m.id===id);
 if(!module)return root;
 if(patch.assembly){patch={...patch,assembly:{...structuredClone(patch.assembly),modules:undefined,neighbors:[],worldXmm:0,worldYmm:0,worldZmm:0}};}
 Object.assign(module,patch);next.updatedAt=Date.now();return next;
}
export function detachModule(root:UnitAssembly,id:string):UnitAssembly{
 if(!root.modules?.some(m=>m.id===id))return root;
 // Preserve dependent components at their existing world location by
 // reconnecting them to the root; never silently delete their geometry.
 const positions=modulePlacements(root),next=structuredClone(root);
 next.modules=next.modules!.filter(m=>m.id!==id);
 for(const m of next.modules.filter(m=>m.parentId===id)){
   const p=positions.find(p=>p.id===m.id);if(!p)continue;
   m.parentId=ROOT_MODULE;m.side='right';m.gapMm=p.x-root.structure.widthMm;m.offsetMm=p.y;
 }
 next.updatedAt=Date.now();return next;
}
export function modulePositionPatch(root:UnitAssembly,id:string,dx:number,dy:number):UnitAssembly{
 const p=root.modules?.find(m=>m.id===id);if(!p)return root;
 const horizontal=p.side==='left'||p.side==='right';
 const sign=p.side==='left'||p.side==='bottom'?-1:1;
 return updateModule(root,id,{gapMm:p.gapMm+sign*(horizontal?dx:dy),offsetMm:p.offsetMm+(horizontal?dy:dx)});
}
export function standaloneModule(unit:UnitAssembly):UnitAssembly{
 return {...structuredClone(unit),modules:undefined,neighbors:[]};
}
