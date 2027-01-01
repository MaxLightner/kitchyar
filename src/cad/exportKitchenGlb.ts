import * as THREE from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {buildKitchen3DScene,disposeObject3D} from './scene3dBuilder';
import {prepareDecorAssets} from './decorObjectMeshes';
import {getAssets,invalid} from './fixtureDetails';
import {template} from './fixtureScene';
import type {ProjectState} from './types';
const sleep=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));
const maps=['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','alphaMap','bumpMap'] as const;
function pendingTextures(root:THREE.Object3D){
 const missing=new Set<THREE.Texture>();root.traverse(o=>{if(!(o instanceof THREE.Mesh))return;for(const m of Array.isArray(o.material)?o.material:[o.material])for(const key of maps){const t=(m as THREE.MeshStandardMaterial)[key];if(t instanceof THREE.Texture){const image=t.image as {width?:number;height?:number}|undefined; if(!image||!((image.width??0)>0&&(image.height??0)>0))missing.add(t);}}});return missing.size;
}
async function waitUntil(predicate:()=>boolean,message:string){const until=Date.now()+30000;while(!predicate()){if(Date.now()>until)throw Error(message);await sleep(75);}}
function cleanScene(root:THREE.Group,includeRoom:boolean){
 const discard:THREE.Object3D[]=[];
 root.traverse(o=>{
   const d=o.userData,kind=d.kind;
   if(o instanceof THREE.Light||o instanceof THREE.Line||o instanceof THREE.Sprite||o instanceof THREE.Camera||!o.visible||
      (!includeRoom&&['floor','wall','opening','column','ceiling'].includes(kind))||
      o instanceof THREE.Mesh&&(Array.isArray(o.material)?o.material.every(m=>!m.visible):!o.material.visible)){discard.push(o);return;}
   if(!o.name&&kind)o.name=[kind,d.boxId??d.decorId??d.appId??d.wallId??d.diningId??''].filter(Boolean).join(':');
   // Export only JSON-compatible identity metadata, not editor callbacks or GPU references.
   if(Object.keys(d).length)o.userData=Object.fromEntries(Object.entries(d).filter(([,v])=>typeof v==='string'||typeof v==='number'||typeof v==='boolean'));
 });
 // Objects removed for export are returned for disposal with the original scene afterward.
 for(const o of discard)o.removeFromParent();
 return discard;
}
export async function buildKitchenGlb(project:ProjectState,includeRoom=true):Promise<ArrayBuffer>{
 const p=structuredClone(project);
 p.activeBoxId=null;p.activeWallId=null;p.selectedUnit=null;p.selectedDecorId=null;p.selectedDiningId=null;p.selectedDoorId=null;p.selectedApplianceId=null;p.selectedOpeningId=null;p.selectedColumnId=null;p.selectedHandleId=null;p.selectedFrameId=null;p.selectedShelfId=null;p.multiSelection=undefined;p.doorsHidden=false;
 if(!includeRoom){p.ceiling=undefined;p.columns=[];}
 // Explicitly await the scene's actual GLB assets; a placeholder is not a successful export.
 p.decorObjects=(p.decorObjects??[]).filter(d=>p.walls.some(w=>w.boxes.some(b=>b.id===d.boxId)));
 await prepareDecorAssets(p.decorObjects);
 if(p.fixtures?.length){const assets=await getAssets();for(const f of p.fixtures){const a=assets.find(i=>i.id===f.asset);if(!a||invalid(p,f,assets,[]))throw Error('تجهیز صحنه قابل خروجی نیست: '+f.asset);await template(a);}}
 const scene=buildKitchen3DScene(p,{hideFloor:!includeRoom,deferEquipment:false,deferOcclusion:true,doorOpenProgress:0});
 const removed:THREE.Object3D[]=[];
 try{
   await waitUntil(()=>{let fixtures=0;scene.root.traverse(o=>{if(o.name.startsWith('fixture:'))fixtures++;});return fixtures===(p.fixtures?.length??0);},'همه تجهیزات صحنه بارگذاری نشدند.');
   removed.push(...cleanScene(scene.root,includeRoom));
   await waitUntil(()=>pendingTextures(scene.root)===0,'یک یا چند تکسچر بارگذاری نشدند؛ خروجی ناقص ایجاد نشد.');
   scene.root.name='KitchyAR Kitchen';scene.root.updateMatrixWorld(true);
   const result=await new GLTFExporter().parseAsync(scene.root,{binary:true,onlyVisible:true,trs:false,maxTextureSize:4096});
   if(!(result instanceof ArrayBuffer)||result.byteLength<20||new DataView(result).getUint32(0,true)!==0x46546c67)throw Error('فایل GLB معتبر تولید نشد.');
   return result;
 }finally{for(const o of removed)scene.root.add(o);disposeObject3D(scene.root);}
}
export async function exportKitchenGlb(project:ProjectState,name:string,includeRoom=true){
 const result=await buildKitchenGlb(project,includeRoom),url=URL.createObjectURL(new Blob([result],{type:'model/gltf-binary'}));
 const a=document.createElement('a');a.href=url;a.download=(name.replace(/[<>:"/\\|?*]/g,'_')||'kitchyar')+'.glb';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
}

