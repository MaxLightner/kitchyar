import { CABINET_BOARD_CM, CABINET_BACK_CM } from './constants';
import type { BoxKind, CabinetFinishId } from './types';
/** All coordinates are cm, X width, Y height, Z back->front. Rectangular
 * blanks remain independent; the machining cut is represented by disjoint solids. */
export type StockCuboid=[number,number,number,number,number,number];
export interface CarcassPart {
  id:string;
  kind:'side-left'|'side-right'|'floor'|'roof'|'fiber'|'brace'|'trim-front'|'trim-return'|'plinth'|'shelf'|'oven-shelf'|'corner-door';
  /** Exact plan polygon of a mitered vertical strip. */
  miterPolygonXZ?: [number,number][];
  miterEdge?: 'left'|'right';
  frameId?:string;
  finish?: CabinetFinishId;
  /** CNC blank contour on the width/depth plane, in stock coordinates. */
  planPolygonXZ?: [number,number][];
  /** Vertical strip installed along this segment in the owner plan. */
  panelSegmentXZ?: [[number,number],[number,number]];
  stock:StockCuboid;
  grooves:StockCuboid[];
  solids:StockCuboid[];
}
const B=(x:number,y:number,z:number,X:number,Y:number,Z:number):StockCuboid=>[x,y,z,X,Y,Z];
const valid=(b:StockCuboid)=>b[3]>b[0]+1e-6&&b[4]>b[1]+1e-6&&b[5]>b[2]+1e-6;
export function subtractStock(a:StockCuboid,b:StockCuboid):StockCuboid[]{
  const [x,y,z,X,Y,Z]=a;
  const p=B(Math.max(x,b[0]),Math.max(y,b[1]),Math.max(z,b[2]),Math.min(X,b[3]),Math.min(Y,b[4]),Math.min(Z,b[5]));
  if(!valid(p))return[a];
  const [l,f,k,r,g,h]=p;
  return [B(x,y,z,l,Y,Z),B(r,y,z,X,Y,Z),B(l,y,z,r,f,Z),B(l,g,z,r,Y,Z),B(l,f,z,r,g,k),B(l,f,h,r,g,Z)].filter(valid);
}
export function buildCarcassParts(kind:BoxKind,width:number,height:number,depth:number,opts:{
  boardCm?:number;fiberCm?:number;grooveWidthCm?:number;grooveDepthCm?:number;braceBreadthCm?:number
}={}):CarcassPart[]{
  const t=opts.boardCm??CABINET_BOARD_CM,f=opts.fiberCm??CABINET_BACK_CM,g=opts.grooveWidthCm??.3,gd=opts.grooveDepthCm??.3;
  if(kind==='fridge'||width<=2*t||height<=2*t||depth<=t+g||f>g||gd>=t)return[];
  const wall=kind==='wall'||kind==='wall-deep',base=kind==='base',p:CarcassPart[]=[];
  const rear=t, front=rear+g, fiberStart=front-f;
  function add(id:string,kind:CarcassPart['kind'],stock:StockCuboid,grooves:StockCuboid[]=[]){
    if(!valid(stock))return;
    p.push({id,kind,stock,grooves,solids:grooves.reduce((solids,c)=>solids.flatMap(s=>subtractStock(s,c)),[stock])});
  }
  add('left','side-left',B(0,0,0,t,height,depth),[B(t-gd,0,rear,t,height,front)]);
  add('right','side-right',B(width-t,0,0,width,height,depth),[B(width-t,0,rear,width-t+gd,height,front)]);
  if(wall)add('floor','floor',B(t,0,front,width-t,t,depth));
  else add('floor','floor',B(t,0,0,width-t,t,depth),[B(t,t-gd,rear,width-t,t,front)]);
  if(!base)add('roof','roof',B(t,height-t,0,width-t,height,depth),[B(t,height-t,rear,width-t,height-t+gd,front)]);
  // 0.5mm play on every edge so the 3mm back slides into its grooves.
  const play=.05;
  add('fiber','fiber',B(t-gd+play,wall?0:t-gd+play,fiberStart,width-t+gd-play,base?height:height-t+gd-play,front));
  // Wall-fixing rail behind the back panel keeps wall and tall units from tipping.
  if(!base)add('hang-rail','brace',B(t,height-t-Math.min(8,(height-2*t)/2),0,width-t,height-t,t));
  if(base){
    // Four braces inside the side panels; top rear horizontal is in front of
    // the sliding fiber slot, vertical rear braces flush with back behind fiber.
    const c=Math.min(opts.braceBreadthCm??8,(depth-front)/2,(height-t)/2);
    add('top-front','brace',B(t,height-t,depth-c,width-t,height,depth));
    add('top-rear','brace',B(t,height-t,front,width-t,height,front+c));
    add('back-lower','brace',B(t,t,0,width-t,t+c,t));
    add('back-upper','brace',B(t,height-c,0,width-t,height,t));
  }
  return p;
}

/** Drawer box: 16mm sides, front/back between sides, 6mm bottom seated
 * in four 6x4mm grooves. Hardware clearance is resolved at mounting faces. */
export function buildDrawerParts(width:number,height:number,depth:number,
  t=1.6,bottom=.6,gd=.4,offset=1):CarcassPart[]{
  if(width<=2*t||depth<=2*t||height<=offset+bottom||gd>=t)return[];
  const p:CarcassPart[]=[],z=offset,Z=offset+bottom;
  const add=(id:string,kind:CarcassPart['kind'],stock:StockCuboid,grooves:StockCuboid[]=[])=>{
    p.push({id,kind,stock,grooves,solids:grooves.reduce((solids,c)=>solids.flatMap(s=>subtractStock(s,c)),[stock])});
  };
  add('drawer-left','side-left',B(0,0,0,t,height,depth),[B(t-gd,z,0,t,Z,depth)]);
  add('drawer-right','side-right',B(width-t,0,0,width,height,depth),[B(width-t,z,0,width-t+gd,Z,depth)]);
  add('drawer-back','brace',B(t,0,0,width-t,height,t),[B(t,z,t-gd,width-t,Z,t)]);
  add('drawer-front','brace',B(t,0,depth-t,width-t,height,depth),[B(t,z,depth-t,width-t,Z,depth-t+gd)]);
  add('drawer-bottom','floor',B(t-gd,z,t-gd,width-t+gd,Z,depth-t+gd));
  return p;
}
