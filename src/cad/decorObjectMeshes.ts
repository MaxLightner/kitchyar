import * as THREE from 'three';
import type {DecorObject} from './types';
import {resolveDecorModel,type DecorModel} from './decorCatalog';
import {fetchDecorBytes} from './decorAssetCache';

let gltfLoader:Promise<import("three/addons/loaders/GLTFLoader.js").GLTFLoader>|undefined;
function getLoader(){return gltfLoader??=import("three/addons/loaders/GLTFLoader.js").then(m=>new m.GLTFLoader());}
const loaded=new Map<string,THREE.Group>();
const pending=new Map<string,Promise<THREE.Group>>();
function loadDecor(spec:DecorModel):Promise<THREE.Group>{
 const key=spec.id;const current=loaded.get(key);if(current)return Promise.resolve(current);
 const previous=pending.get(key);if(previous)return previous;
 const file=spec.file;
 const url=new URL(import.meta.env.BASE_URL+'assets/decor/'+file,globalThis.location.href).href;
 const task=Promise.all([fetchDecorBytes(url),getLoader()]).then(([buffer,loader])=>loader.parseAsync(buffer,'')).then(({scene})=>{
   // The model is imported exactly as supplied; uniform scaling preserves its
   // proportions. Normalize the pivot to bottom-center, fit the allowed footprint.
   const model=new THREE.Group();
   scene.rotation.y=spec.yaw*Math.PI/180;
   model.add(scene);model.updateMatrixWorld(true);
   const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
   const scale=Math.min(spec.w*.01/Math.max(1e-6,size.x),spec.h*.01/Math.max(1e-6,size.y),spec.d*.01/Math.max(1e-6,size.z));
   scene.position.sub(new THREE.Vector3(center.x,bounds.min.y,center.z));
   model.scale.setScalar(scale);
   model.traverse(object=>{
     if(object instanceof THREE.Mesh){object.castShadow=true;object.receiveShadow=true;object.userData.sharedDecorTemplate=true;}
   });
   loaded.set(key,model);return model;
 }).finally(()=>pending.delete(key));
 pending.set(key,task);return task;
}
/** Models share immutable GLTF geometry/materials across copies and rebuilt
 * scenes. A disposed anchor cannot be populated by an obsolete async request. */
export async function prepareDecorAssets(objects:DecorObject[]){ await Promise.all(objects.map(o=>{const spec=resolveDecorModel(o.kind,o.assetId);if(!spec)throw Error('مدل دکور پیدا نشد: '+o.kind);return loadDecor(spec);})); }
export function makeDecorObject(o:DecorObject,onReady?:()=>void,onInstalled?:(anchor:THREE.Group)=>void):THREE.Group{
 const anchor=new THREE.Group();anchor.userData.decorAnchor=true;
 const spec=resolveDecorModel(o.kind,o.assetId);if(!spec)return anchor;
 const install=(model:THREE.Group)=>{
   if(anchor.userData.decorDisposed)return;
   anchor.add(model.clone(true));onInstalled?.(anchor);onReady?.();
 };
 const model=loaded.get(spec.id);
 if(model)install(model);
 else void loadDecor(spec).then(install).catch(error=>console.warn('KitchyAR decor asset unavailable',o.kind,error));
 return anchor;
}
