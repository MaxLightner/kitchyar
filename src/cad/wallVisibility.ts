import * as THREE from 'three';

export interface WallRect { x1:number; x2:number; y1:number; y2:number }

/** Exact complement of openings and transparent backsplash zones. The cut
 * volume is absent from the wall's color, depth, shadow and ray geometry. */
export function visibleWallRects(width:number,height:number,cuts:WallRect[]):WallRect[] {
  const holes=cuts.map(c=>({x1:Math.max(0,c.x1),x2:Math.min(width,c.x2),y1:Math.max(0,c.y1),y2:Math.min(height,c.y2)}))
    .filter(c=>c.x2-c.x1>1e-6&&c.y2-c.y1>1e-6);
  const xs=[...new Set([0,width,...holes.flatMap(c=>[c.x1,c.x2])])].sort((a,b)=>a-b);
  const ys=[...new Set([0,height,...holes.flatMap(c=>[c.y1,c.y2])])].sort((a,b)=>a-b);
  const result:WallRect[]=[];
  for(let j=0;j+1<ys.length;j++){
    const y1=ys[j],y2=ys[j+1],y=(y1+y2)/2;
    let start:number|null=null;
    for(let i=0;i+1<xs.length;i++){
      const x=(xs[i]+xs[i+1])/2;
      const hidden=holes.some(c=>x>c.x1&&x<c.x2&&y>c.y1&&y<c.y2);
      if(!hidden&&start===null)start=xs[i];
      if(hidden&&start!==null){result.push({x1:start,x2:xs[i],y1,y2});start=null;}
    }
    if(start!==null)result.push({x1:start,x2:width,y1,y2});
  }
  return result;
}
export function createWallVisibilityGeometry(width:number,height:number,depth:number,cuts:WallRect[]):THREE.BufferGeometry {
  const shapes=visibleWallRects(width,height,cuts).map(r=>{
    const shape=new THREE.Shape();
    shape.moveTo(r.x1,r.y1);shape.lineTo(r.x2,r.y1);
    shape.lineTo(r.x2,r.y2);shape.lineTo(r.x1,r.y2);shape.closePath();
    return shape;
  });
  return shapes.length?new THREE.ExtrudeGeometry(shapes,{depth,bevelEnabled:false}):new THREE.BufferGeometry();
}
