import * as THREE from 'three';
import {generatedAssetHandles} from './generatedAssetHandles';
import {assetHandle,libraryHandleFinishes,type LibraryHandleId,type LibraryHandleFinishId} from './assetLibrary';
const cache=new Map<string,THREE.BufferGeometry>();
function bytes(s:string){return Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;}
function geometry(id:LibraryHandleId){
  let geo=cache.get(id);
  if(!geo){const d=generatedAssetHandles[id];geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(bytes(d.position)),3));geo.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(bytes(d.normal)),3));
    const b=bytes(d.index.data);geo.setIndex(new THREE.BufferAttribute(d.index.component===5125?new Uint32Array(b):d.index.component===5121?new Uint8Array(b):new Uint16Array(b),1));geo.computeBoundingBox();geo.computeBoundingSphere();cache.set(id,geo);}
  // The scene disposer owns each mesh geometry, not the cached master.
  return geo.clone();
}
export function buildLibraryHandle(id:string,orient:'vertical'|'horizontal',lengthCm:number,w:number,h:number,thick:number,normalSign:number,mat:THREE.Material,x:number,y:number,finish?:LibraryHandleFinishId){
  const asset=assetHandle(id);if(!asset)return null;
  const spec=libraryHandleFinishes.find(f=>f.id===finish);const material=spec?new THREE.MeshStandardMaterial({color:spec.hex,metalness:spec.metalness,roughness:spec.roughness}):mat;
  const grp=new THREE.Group(),mesh=new THREE.Mesh(geometry(id as LibraryHandleId),material);
  const vertical=orient==='vertical';
  const actualLength=asset.mount==='profile'?Math.max(.005,(vertical?h:w)-.005):lengthCm/100;
  mesh.scale.x=asset.scalable?actualLength/(asset.lengthCm/100):1;
  mesh.scale.z=normalSign<0?-1:1;
  mesh.rotation.z=vertical?Math.PI/2:0;
  mesh.position.z=normalSign*thick/2;
  if(asset.mount==='profile'){
    if(vertical){mesh.position.x=(x>=.5?1:-1)*w/2-(x-.5)*w;mesh.position.y=(y-.5)*h;}
    else{mesh.position.y=(y<=.5?1:-1)*h/2-(.5-y)*h;mesh.position.x=(.5-x)*w;}
  }
  grp.add(mesh);return grp;
}
