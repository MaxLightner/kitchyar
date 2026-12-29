import * as THREE from 'three';
import type {ProjectState} from './types';
import {ceilingElevation,ceilingVisualLayout} from './ceiling';
/** Decorative emissive geometry only. No extra lights, shadow maps, or ray tracing. */
export function buildCeiling3D(project:ProjectState,material:THREE.Material){
 const group=new THREE.Group();group.name='kitchen-ceiling';const c=project.ceiling;
 if(!c||c.hidden)return {group,hits:[] as THREE.Object3D[]};
 const {poly,spots,lines}=ceilingVisualLayout(project);if(poly.length<3)return{group,hits:[] as THREE.Object3D[]};
 const y=ceilingElevation(project)*.01;
 const shape=new THREE.Shape();poly.forEach((p,i)=>i?shape.lineTo(p.x*.01,p.y*.01):shape.moveTo(p.x*.01,p.y*.01));shape.closePath();
 const geo=new THREE.ShapeGeometry(shape);geo.rotateX(Math.PI/2);
 const a=geo.getAttribute('position'),uv=geo.getAttribute('uv');for(let i=0;i<a.count;i++)uv.setXY(i,a.getX(i),a.getZ(i));uv.needsUpdate=true;
 const mat=material.clone();mat.side=THREE.FrontSide;
 const surface=new THREE.Mesh(geo,mat);surface.position.y=y;surface.userData={kind:'ceiling',wallId:''};group.add(surface);
 const luminous=new THREE.MeshBasicMaterial({color:0xffefd0,side:THREE.FrontSide});
 const trim=new THREE.MeshBasicMaterial({color:0x6a6a66,side:THREE.FrontSide});
 const disk=(radius:number,mat:THREE.Material,x:number,z:number,dy:number)=>{
  const g=new THREE.CircleGeometry(radius,12);g.rotateX(Math.PI/2);
  const m=new THREE.Mesh(g,mat);m.position.set(x*.01,y-dy,z*.01);group.add(m);
 };
 if(c.spots)for(const p of spots.slice(0,48)){disk(.045,trim,p.x,p.y,.003);disk(.033,luminous,p.x,p.y,.005);}
 const strip=(a:{x:number;y:number},b:{x:number;y:number},width:number,dy:number,mat:THREE.Material)=>{
  const dx=(b.x-a.x)*.01,dz=(b.y-a.y)*.01,len=Math.hypot(dx,dz);if(len<.01)return;
  const geo=new THREE.PlaneGeometry(len,width);geo.rotateX(Math.PI/2);
  const m=new THREE.Mesh(geo,mat);m.rotation.y=-Math.atan2(dz,dx);m.position.set((a.x+b.x)*.005,y-dy,(a.y+b.y)*.005);group.add(m);
 };
 if(c.linear)for(const line of lines.slice(0,24)){strip(line.a,line.b,.035,.003,trim);strip(line.a,line.b,.022,.005,luminous);}
 if(c.cove){
  const center={x:poly.reduce((s,p)=>s+p.x,0)/poly.length,y:poly.reduce((s,p)=>s+p.y,0)/poly.length};
  const inset=poly.map(p=>{const dx=center.x-p.x,dz=center.y-p.y,l=Math.hypot(dx,dz)||1;return{x:p.x+dx/l*12,y:p.y+dz/l*12};});
  const glow=new THREE.MeshBasicMaterial({color:0xffe2ab,transparent:true,opacity:.22,depthWrite:false,side:THREE.FrontSide});
  for(let i=0;i<inset.length;i++){const a=inset[i],b=inset[(i+1)%inset.length];strip(a,b,.10,.004,glow);strip(a,b,.025,.006,luminous);}
 }
 return{group,hits:[surface]};
}
