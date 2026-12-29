import * as THREE from 'three';
import type {ProjectState} from './types';
import {ceilingElevation,ceilingVisualLayout} from './ceiling';
/** Decorative emissive geometry only. No extra lights, shadow maps, or ray tracing. */
export function buildCeiling3D(project:ProjectState,material:THREE.Material){
 const group=new THREE.Group();group.name='kitchen-ceiling';const c=project.ceiling;
 if(!c||c.hidden)return {group,hits:[] as THREE.Object3D[]};
 const {poly,spots,lines,coves}=ceilingVisualLayout(project);if(poly.length<3)return{group,hits:[] as THREE.Object3D[]};
 const y=ceilingElevation(project)*.01;
 const shape=new THREE.Shape();poly.forEach((p,i)=>i?shape.lineTo(p.x*.01,p.y*.01):shape.moveTo(p.x*.01,p.y*.01));shape.closePath();
 const geo=new THREE.ShapeGeometry(shape);geo.rotateX(Math.PI/2);
 const a=geo.getAttribute('position'),uv=geo.getAttribute('uv');for(let i=0;i<a.count;i++)uv.setXY(i,a.getX(i),a.getZ(i));uv.needsUpdate=true;
 // Copy only the visible pigment/base-colour texture. The ceiling never inherits
 // metallic, IOR, normal, clear-coat, specular or environmental reflection from MDF.
 const base=material as THREE.MeshStandardMaterial;
 const mat=new THREE.MeshLambertMaterial({color:base.color?.clone()??new THREE.Color(0xf5f3ef),map:base.map??null,side:THREE.FrontSide,envMap:null});
 mat.name='ceiling-matte-diffuse';
 const surface=new THREE.Mesh(geo,mat);surface.position.y=y;surface.userData={kind:'ceiling',wallId:''};group.add(surface);
 const luminous=new THREE.MeshBasicMaterial({color:0xfff4dc,side:THREE.FrontSide,toneMapped:false});
 const trim=new THREE.MeshBasicMaterial({color:0xd9d7d1,side:THREE.FrontSide});
 const recess=new THREE.MeshBasicMaterial({color:0x8b8882,side:THREE.FrontSide});
 const disk=(radius:number,mat:THREE.Material,x:number,z:number,dy:number)=>{
  const g=new THREE.CircleGeometry(radius,12);g.rotateX(Math.PI/2);
  const m=new THREE.Mesh(g,mat);m.position.set(x*.01,y-dy,z*.01);group.add(m);
 };
 if(c.spots)for(const p of spots.slice(0,48)){disk(.042,trim,p.x,p.y,.002);disk(.034,recess,p.x,p.y,.003);disk(.027,luminous,p.x,p.y,.004);}
 const strip=(a:{x:number;y:number},b:{x:number;y:number},width:number,dy:number,mat:THREE.Material)=>{
  const dx=(b.x-a.x)*.01,dz=(b.y-a.y)*.01,len=Math.hypot(dx,dz);if(len<.01)return;
  const geo=new THREE.PlaneGeometry(len,width);geo.rotateX(Math.PI/2);
  const m=new THREE.Mesh(geo,mat);m.rotation.y=-Math.atan2(dz,dx);m.position.set((a.x+b.x)*.005,y-dy,(a.y+b.y)*.005);group.add(m);
 };
 if(c.linear)for(const line of lines.slice(0,24)){strip(line.a,line.b,.035,.002,trim);strip(line.a,line.b,.024,.003,recess);strip(line.a,line.b,.017,.004,luminous);}
 if(c.cove){
  // Single inexpensive alpha-gradient texture gives a subtle falloff on the
  // matte ceiling. No actual point/area lights, shadows or environment map.
  const rgba=new Uint8Array(4*32);
  for(let i=0;i<32;i++){const t=i/31,alpha=Math.pow(Math.sin(Math.PI*t),2)*.20;rgba.set([255,244,221,Math.round(alpha*255)],i*4);}
  const tex=new THREE.DataTexture(rgba,1,32);tex.colorSpace=THREE.SRGBColorSpace;tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearFilter;tex.needsUpdate=true;
  const glow=new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,side:THREE.FrontSide,toneMapped:false});
  for(const {a,b} of coves.slice(0,24)){strip(a,b,.18,.001,glow);strip(a,b,.028,.002,trim);strip(a,b,.012,.003,luminous);}
 }
 return{group,hits:[surface]};
}
