import { CABINET_BOARD_CM as T } from './constants';
import type { CabinetBox } from './types';
import type { CarcassPart, StockCuboid } from './carcassParts';

/** Face/return trim is distinct from the full-height outer carcass side. */
export function buildFrameParts(box:Pick<CabinetBox,'width'|'height'|'plinth'|'countertopCm'|'depth'|'frames'>,origin=0,voids:{start:number;end:number}[]=[]):CarcassPart[]{
  const p:CarcassPart[]=[],w=box.width,h=box.height-box.plinth-box.countertopCm,d=Math.max(12,box.depth-2);
  const left=box.frames?.find(f=>f.side==='left')?.widthCm??0,right=box.frames?.find(f=>f.side==='right')?.widthCm??0;
  const top=box.frames?.find(f=>f.side==='top')?.widthCm??0,bottom=box.frames?.find(f=>f.side==='bottom')?.widthCm??0;
  for(const f of box.frames??[]){
    const add=(name:string,kind:CarcassPart['kind'],stock:StockCuboid,poly?:[number,number][],miterEdge?:'left'|'right')=>{
      stock=[stock[0]-origin,stock[1],stock[2],stock[3]-origin,stock[4],stock[5]];
      if(stock[3]<=stock[0]||stock[4]<=stock[1]||stock[5]<=stock[2])return;
      p.push({id:'frame-'+f.id+'-'+name,frameId:f.id,kind,stock,solids:poly?[]:[stock],grooves:[],miterPolygonXZ:poly?.map(([x,z])=>[x-origin,z]),miterEdge});
    };
    const fw=f.widthCm;
    if(f.side==='left'||f.side==='right'){
      const mirror=(x:number)=>f.side==='left'?x:w-x;
      const poly=(pts:[number,number][]):[number,number][]=>pts.map(([x,z])=>[mirror(x),z]);
      const x0=Math.min(mirror(0),mirror(fw)),x1=Math.max(mirror(0),mirror(fw));
      const a=Math.min(mirror(fw-T),mirror(fw)),b=Math.max(mirror(fw-T),mirror(fw));
      add('face','trim-front',[x0,0,d,x1,h,d+T],poly([[0,d],[fw-T,d],[fw,d+T],[0,d+T]]),f.side==='left'?'right':'left');
      add('return','trim-return',[a,0,d-fw+T,b,h,d+T],poly([[fw-T,d-fw+T],[fw,d-fw+T],[fw,d+T],[fw-T,d]]),'right');
    }else if(f.side==='top'||f.side==='bottom'){
      const y=f.side==='top'?h-fw:0,z=d+(f.side==='top'?3:0);
      // Side strips are full height; the horizontal strip fits between them.
      let spans=[{start:left,end:w-right}];
      if(f.side==='bottom')for(const v of voids)spans=spans.flatMap(s=>v.start>=s.end||v.end<=s.start?[s]:[{start:s.start,end:v.start},{start:v.end,end:s.end}].filter(a=>a.end-a.start>.05));
      for(const [i,s] of spans.entries()){
        const n=Math.ceil((s.end-s.start)/360);
        for(let j=0;j<n;j++){
          const l=s.start+(s.end-s.start)*j/n,r=s.start+(s.end-s.start)*(j+1)/n;
          add('face-'+i+'-'+j,'trim-front',[l,y,z,r,y+fw,z+T]);
          if(f.side==='top')add('return-'+i+'-'+j,'shelf',[l,y+fw-T,d,r,y+fw,z]);
        }
        if(f.side==='bottom'){
          if(s.start>left+.05)add('hood-return-left-'+i,'trim-return',[s.start,y,0,s.start+T,y+fw,d]);
          if(s.end<w-right-.05)add('hood-return-right-'+i,'trim-return',[s.end-T,y,0,s.end,y+fw,d]);
        }
      }
    }else if(f.seamCm!==undefined){
      const x=left+f.seamCm*(w-left-right)/w;
      add('face','trim-front',[x-fw/2,bottom,d,x+fw/2,h-top,d+T]);
    }
  }
  return p;
}

