import type {CabinetBox} from './types';
type P=[number,number];
export function decorPolygon(box:CabinetBox):P[]{
 const o=box.decor!,w=box.width,d=box.depth,r=Math.min(w,d);
 const arc:P[]=o.shape==='square'?[[w,d]]:o.shape==='chamfer'?[[w,d-r/2],[w-r/2,d]]:
 Array.from({length:17},(_,i)=>{const t=i*Math.PI/32;return[w-r+r*Math.cos(t),d-r+r*Math.sin(t)];});
 const p:P[]=[[0,0],[w,0],...arc,[0,d]];
 return o.side==='left'?p.map(([x,z]):P=>[w-x,z]).reverse():p;
}
