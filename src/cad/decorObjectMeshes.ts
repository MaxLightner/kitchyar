import * as THREE from 'three';
import type {DecorObject} from './types';
/** Lightweight original procedural display models, in metres. */
export function makeDecorObject(o:DecorObject):THREE.Group{
 const group=new THREE.Group(),mat=new THREE.MeshStandardMaterial({color:o.color,roughness:.64}),dark=new THREE.MeshStandardMaterial({color:0x42362c,roughness:.65}),leaf=new THREE.MeshStandardMaterial({color:0x386b43,roughness:.8}),wood=new THREE.MeshStandardMaterial({color:0xab7952,roughness:.65});
 const mesh=(g:THREE.BufferGeometry,m:THREE.Material,x:number,y:number,z=0)=>{const a=new THREE.Mesh(g,m);a.position.set(x,y,z);a.castShadow=true;a.receiveShadow=true;group.add(a);return a;};
 const cyl=(r:number,R:number,h:number,y:number,m=mat)=>mesh(new THREE.CylinderGeometry(r,R,h,12),m,0,y);
 if(o.kind==='plant'||o.kind==='vase'){
   cyl(.055,.04,.12,.06);if(o.kind==='plant'){cyl(.004,.004,.16,.19,dark);for(let i=0;i<7;i++){const a=i*2.4,r=.04+i*.003;const l=mesh(new THREE.SphereGeometry(.045,8,5),leaf,Math.cos(a)*r,.15+i*.018,Math.sin(a)*r);l.scale.set(.55,1,.22);l.rotation.set(.5,a,.5);}}else cyl(.022,.036,.11,.15);
 }else if(o.kind==='jar'){cyl(.035,.035,.14,.07);cyl(.038,.038,.015,.147,wood);}
 else if(o.kind==='board'){const m=mesh(new THREE.BoxGeometry(.13,.19,.014),wood,0,.095);m.rotation.x=-.14;}
 else if(o.kind==='books'){for(let i=0;i<3;i++)mesh(new THREE.BoxGeometry(.14,.024,.105),i%2?dark:mat,0,.012+i*.024);}
 else if(o.kind==='coffee'){mesh(new THREE.BoxGeometry(.17,.22,.15),dark,0,.11);mesh(new THREE.BoxGeometry(.08,.09,.08),mat,0,.09,.07);}
 else if(o.kind==='stool'){cyl(.155,.155,.047,.66,wood);cyl(.022,.025,.64,.32,dark);cyl(.13,.13,.025,.02,dark);}
 return group;
}
