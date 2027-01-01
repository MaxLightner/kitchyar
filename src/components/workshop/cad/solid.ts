import * as THREE from 'three';
import type {GeometryBox3D} from './types';

const m = (mm: number) => mm/1000;

/** The assembly workspace and the installed room object use the same solids. */
export function workshopSolid(g: GeometryBox3D): THREE.BufferGeometry {
  const x=Math.max(.002,m(g.sx)), y=Math.max(.002,m(g.sy)), z=Math.max(.002,m(g.sz));
  if(g.role==='hanging_rod'){
    const rod=new THREE.CylinderGeometry(.011,.011,x,16);
    return rod.rotateZ(Math.PI/2);
  }
  if(g.isArch){
    const w=x,h=y,r=Math.min(w*.42,h*.36),frame=Math.max(.045,w*.09),inner=w/2-frame;
    if(inner<=0)return new THREE.BoxGeometry(x,y,z);
    const shape=new THREE.Shape();
    shape.moveTo(-w/2,-h/2);shape.lineTo(w/2,-h/2);shape.lineTo(w/2,h/2);shape.lineTo(-w/2,h/2);shape.closePath();
    const hole=new THREE.Path(),center=h/2-frame-r;
    hole.moveTo(-inner,-h/2);hole.lineTo(inner,-h/2);hole.lineTo(inner,center);
    hole.absarc(0,center,inner,0,Math.PI,false);hole.lineTo(-inner,-h/2);shape.holes.push(hole);
    return new THREE.ExtrudeGeometry(shape,{depth:z,bevelEnabled:false,curveSegments:24}).translate(0,0,-z/2);
  }
  if((g.slopeLeftDeltaMm??0)>.5||(g.slopeRightDeltaMm??0)>.5){
    const left=m(g.slopeLeftDeltaMm??0),right=m(g.slopeRightDeltaMm??0),mid=(left+right)/2;
    const l=mid-left,r=mid-right,shape=new THREE.Shape(),top=g.role==='top';
    shape.moveTo(-x/2,(top?l:0)-y/2);shape.lineTo(x/2,(top?r:0)-y/2);
    shape.lineTo(x/2,y/2+r);shape.lineTo(-x/2,y/2+l);shape.closePath();
    return new THREE.ExtrudeGeometry(shape,{depth:z,bevelEnabled:false}).translate(0,0,-z/2);
  }
  return new THREE.BoxGeometry(x,y,z);
}
