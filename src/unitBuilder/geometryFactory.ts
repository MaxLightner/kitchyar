import * as THREE from 'three';
import type { GeometryBox3D } from './types';

/** Shared exact miter mesh, also used by the regular kitchen renderer adapter. */
export function frameMiterGeometry(g: GeometryBox3D, mmToM: number): THREE.BufferGeometry | null {
  if(!g.miterPolygonXZ?.length)return null;
  const shape=new THREE.Shape();
  g.miterPolygonXZ.forEach(([x,z],i)=>{
    const px=(x-g.cx)*mmToM,pz=(z-g.cz)*mmToM;
    if(i===0)shape.moveTo(px,pz);else shape.lineTo(px,pz);
  });
  shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:g.sy*mmToM,bevelEnabled:false});
  geometry.rotateX(Math.PI/2);
  geometry.translate(0,g.sy*mmToM/2,0);
  return geometry;
}

/** Physical elevation profile extruded through the board depth; shared by both renderers. */
export function panelProfileGeometry(g:GeometryBox3D,mmToM:number):THREE.BufferGeometry|null{
 let polygon=g.profileXY;
 if(!polygon&&((g.slopeLeftDeltaMm??0)>.5||(g.slopeRightDeltaMm??0)>.5)){
  const l=g.slopeLeftDeltaMm??0,r=g.slopeRightDeltaMm??0,mid=(l+r)/2;
  const x0=g.cx-g.sx/2,x1=g.cx+g.sx/2,y0=g.cy-g.sy/2,y1=g.cy+g.sy/2;
  polygon=[[x0,y0+(g.role==='top'?mid-l:0)],[x1,y0+(g.role==='top'?mid-r:0)],[x1,y1+mid-r],[x0,y1+mid-l]];
 }
 if(!polygon?.length)return null;
 const shape=new THREE.Shape();polygon.forEach(([x,y],i)=>i?shape.lineTo((x-g.cx)*mmToM,(y-g.cy)*mmToM):shape.moveTo((x-g.cx)*mmToM,(y-g.cy)*mmToM));shape.closePath();
 const geo=new THREE.ExtrudeGeometry(shape,{depth:g.sz*mmToM,bevelEnabled:false});geo.translate(0,0,-g.sz*mmToM/2);return geo;
}
