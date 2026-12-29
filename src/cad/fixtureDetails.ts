import type {ProjectState,Wall,CabinetBox} from './types';
import {ceilingOutline,ceilingElevation} from './ceiling';
import {inside,overlap} from './islandLayout';
import {getWallVectors} from './cornerLogic';

export type Fixture={id:string;asset:string;x:number;y:number;turn:number;boxId?:string;color?:string};
export type Asset={id:string;nameFa:string;category:string;file:string;thumbnail:string;sha256:string;
  boundsCm:{widthCm:number;heightCm:number;depthCm:number};boundsM:{min:number[];max:number[]};materialMapping:Record<string,string>};
export const library=(import.meta.env?.BASE_URL??'/')+'assets/fixtureDetails/';
let catalog:Promise<Asset[]>|undefined;
export function getAssets(){
  return catalog??=fetch(library+'manifest.json').then(async r=>{
    if(!r.ok)throw Error('manifest');
    return (await r.json()).assets as Asset[];
  }).catch(e=>{catalog=undefined;throw e});
}
export const group=(a:Asset)=>a.category.startsWith('cabinet_')?'نما':a.category==='island_hood'?'هود':'چراغ';
export function hosts(p:ProjectState){
  return p.walls.flatMap(w=>w.boxes.filter(b=>b.type!=='fridge'&&!b.cornerAssembly&&!b.cornerAssemblyOwnerId&&!b.decor).map(b=>({w,b})));
}
export type P={x:number;y:number};
export function rect(x:number,y:number,w:number,h:number):P[]{
  return [{x:x-w/2,y:y-h/2},{x:x+w/2,y:y-h/2},{x:x+w/2,y:y+h/2},{x:x-w/2,y:y+h/2}];
}
export function footprint(w:Wall,b:CabinetBox){
  const v=getWallVectors(w);
  return rect(b.offsetX+b.width/2,b.depth/2,b.width,b.depth).map(p=>({
    x:w.x1Cm+p.x*v.tx+p.y*v.nx,y:w.y1Cm+p.x*v.ty+p.y*v.ny
  }));
}
export function shape(f:Fixture,a:Asset){
  const {widthCm:w,heightCm:h,depthCm:d}=a.boundsCm;
  return f.boxId?rect(f.x,f.y,w,h):rect(f.x,f.y,f.turn%2?d:w,f.turn%2?w:d);
}
export function invalid(p:ProjectState,f:Fixture,assets:Asset[],others:Fixture[]){
  const a=assets.find(i=>i.id===f.asset);
  if(!a||![f.x,f.y].every(Number.isFinite))return 'محل نصب را انتخاب کنید';
  const poly=shape(f,a);
  if(f.boxId){
    const host=hosts(p).find(o=>o.b.id===f.boxId);
    if(!host)return 'ابتدا کابینت را انتخاب کنید';
    const {w,b}=host;
    if(poly.some(q=>q.x<0||q.x>b.width||q.y<0||q.y>b.height))return 'قطعه از نمای کابینت بیرون می‌زند';
    if(w.appliances.some(app=>app.boxId===b.id&&app.offsetX<b.offsetX+poly[1].x&&app.offsetX+app.width>b.offsetX+poly[0].x))return 'این قسمت برای تجهیز رزرو شده است';
  }else{
    if(group(a)==='نما')return 'ابتدا کابینت را انتخاب کنید';
    const floor=ceilingOutline(p);
    if(poly.some((q,i)=>{const r=poly[(i+1)%4];for(let j=0;j<=20;j++)if(!inside({x:q.x+(r.x-q.x)*j/20,y:q.y+(r.y-q.y)*j/20},floor))return true;return false}))return 'مدل باید داخل محدوده سقف باشد';
    const low=ceilingElevation(p)-a.boundsCm.heightCm;
    if(p.walls.some(w=>w.boxes.some(b=>b.elevY+b.height>low&&overlap(poly,footprint(w,b))))||
      p.columns?.some(c=>overlap(poly,rect(c.xCm,c.yCm,c.widthCm,c.depthCm))))return 'برخورد با کابینت یا ستون';
    if(group(a)==='هود'&&!p.walls.some(w=>w.island&&!w.island.sideDecor&&w.boxes.some(b=>inside(f,footprint(w,b)))))return 'مرکز هود را بالای جزیره یا اپن قرار دهید';
  }
  if(others.some(o=>{const model=assets.find(i=>i.id===o.asset);return model&&o.boxId===f.boxId&&o.id!==f.id&&overlap(poly,shape(o,model))}))return 'این محل اشغال شده است';
}
