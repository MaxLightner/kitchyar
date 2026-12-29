import * as THREE from 'three';
import type {ProjectState,CabinetBox} from './types';
import {getAssets,library,hosts,invalid,type Asset} from './fixtureDetails';
import {getWallVectors} from './cornerLogic';
import {ceilingElevation} from './ceiling';

const templates=new Map<string,Promise<THREE.Group>>();
export function template(a:Asset){
  const url=library+a.file+'?v='+a.sha256.slice(0,12);
  if(!templates.has(url))templates.set(url,import("three/addons/loaders/GLTFLoader.js").then(({GLTFLoader})=>new GLTFLoader().loadAsync(url)).then(g=>g.scene).catch(e=>{templates.delete(url);throw e}));
  return templates.get(url)!;
}
export function addFixtures(root:THREE.Group,p:ProjectState,body:(b:CabinetBox)=>THREE.Material,ready?:()=>void){
  if(!p.fixtures?.length)return;
  const holder=new THREE.Group();
  holder.userData.decorAnchor=true;
  root.add(holder);
  getAssets().then(async assets=>{
    for(const f of p.fixtures??[]){
      if(holder.userData.decorDisposed)return;
      const a=assets.find(i=>i.id===f.asset);
      if(!a||invalid(p,f,assets,[]))continue;
      try{
        const model=await template(a);
        if(holder.userData.decorDisposed)return;
        const g=model.clone(true),host=hosts(p).find(o=>o.b.id===f.boxId);
        g.name='fixture:'+a.id;
        const center=a.boundsM.min.map((n,i)=>(n+a.boundsM.max[i])/2);
        if(host){
          const {w,b}=host,v=getWallVectors(w);
          const x=b.offsetX+f.x,z=b.depth+.12;
          g.rotation.y=Math.atan2(v.nx,v.ny);
          g.position.set((w.x1Cm+x*v.tx+z*v.nx)/100,(b.elevY+f.y)/100,(w.y1Cm+x*v.ty+z*v.ny)/100);
          g.translateX(-center[0]);g.translateY(-center[1]);g.translateZ(-a.boundsM.min[2]);
        }else{
          g.position.set(f.x/100,ceilingElevation(p)/100,f.y/100);
          g.rotation.y=f.turn*Math.PI/2;
        }
        const clones=new Map<THREE.Material,THREE.Material>();
        const finish=(m:THREE.Material)=>{
          const prev=clones.get(m);if(prev)return prev;
          const slot=a.materialMapping[m.name]??m.name.split('__')[0];
          const mat=(slot==='cabinet_body'&&host?body(host.b):m).clone() as THREE.MeshStandardMaterial;
          if(f.color&&['metal','cabinet_body','finish_baked'].includes(slot))mat.color?.set(f.color);
          if(slot==='emissive'&&mat.emissive){mat.emissive.set(0xffe5b5);mat.emissiveIntensity=.65;}
          clones.set(m,mat);return mat;
        };
        g.traverse(o=>{
          if(!(o instanceof THREE.Mesh))return;
          o.userData.fixtureInstance=true;
          o.castShadow=false;o.receiveShadow=false;
          o.material=Array.isArray(o.material)?o.material.map(finish):finish(o.material);
        });
        holder.add(g);g.updateWorldMatrix(true,true);ready?.();
      }catch(e){console.warn('Fixture unavailable',a.id,e)}
    }
  }).catch(e=>console.warn('Fixture catalog unavailable',e));
}
