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
