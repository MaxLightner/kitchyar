import {Color,Matrix4,WebGLRenderer,type Camera,type Scene,type Material,type Mesh,type LineSegments} from 'three';

// The designer must also work on devices where WebGL2 is disabled. Use the same
// scene, animated meshes, camera and picking. Only the shading differs.
export function createUnitRenderer(options:{antialias?:boolean;alpha?:boolean}={}){
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('webgl2',options) as WebGL2RenderingContext|null;
  if(context)return new WebGLRenderer({...options,canvas,context});
  return new DraftRenderer();
}

export class DraftRenderer {
  readonly domElement=document.createElement('canvas');
  private ctx=this.domElement.getContext('2d',{alpha:false})!;
  private bg=new Color(0xeef2f6);
  private image?:ImageData;
  private depth=new Float32Array(0);
  private owners=new Uint32Array(0);
  private points=new Float32Array(0);
  private pixelRatio=1;
  private matrix=new Matrix4();
  private vp=new Matrix4();
  private mv=new Matrix4();
  constructor(){
    this.domElement.setAttribute('aria-label','پیش‌نمایش سه‌بعدی سبک');
    this.domElement.dataset.renderer='draft';
  }
  setPixelRatio(value:number){this.pixelRatio=Math.min(1.5,value);}
  setClearColor(hex:number){this.bg.setHex(hex);}
  setSize(width:number,height:number,style=true){
    const ratio=Math.min(this.pixelRatio,Math.sqrt(1250000/Math.max(1,width*height)));
    const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
    if(style){this.domElement.style.width=width+'px';this.domElement.style.height=height+'px';}
    if(this.image?.width===w&&this.image.height===h)return;
    this.domElement.width=w;this.domElement.height=h;
    this.image=this.ctx.createImageData(w,h);
    this.depth=new Float32Array(w*h);
    this.owners=new Uint32Array(w*h);
  }
  dispose(){this.image=undefined;this.depth=new Float32Array(0);this.owners=new Uint32Array(0);this.points=new Float32Array(0);}

  render(scene:Scene,camera:Camera){
    if(!this.image)return;
    const {width:w,height:h,data}=this.image;
    const background=this.bg.getHex();
    for(let n=0;n<data.length;n+=4){
      data[n]=background>>16;data[n+1]=(background>>8)&255;data[n+2]=background&255;data[n+3]=255;
    }
    const depth=this.depth,owner=this.owners;
    depth.fill(Infinity);owner.fill(0);
    scene.updateMatrixWorld();camera.updateMatrixWorld();
    this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const lines:LineSegments[]=[];
    const colors=new Map<Material,number>();
    const color=(m:Material)=>{
      const cached=colors.get(m);
      if(cached!==undefined)return cached;
      const hex=(m as Material&{color?:Color}).color?.getHex()??0xccd4de;
      colors.set(m,hex);return hex;
    };
    scene.traverseVisible(node=>{
      const mesh=node as Mesh;
      if((node as LineSegments).isLineSegments&&node.renderOrder===999){lines.push(node as LineSegments);return;}
      if(!mesh.isMesh||'isInstancedMesh' in node||mesh.userData.kind==='unit')return;
      const g=mesh.geometry,attr=g.attributes.position;
      if(!attr)return;
      const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];
      if(!mats[0]||!mats[0].visible||mats[0].opacity<.18)return;
      const m=this.matrix.multiplyMatrices(this.vp,mesh.matrixWorld).elements;
      const v=this.mv.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld).elements;
      if(this.points.length<attr.count*3)this.points=new Float32Array(attr.count*3);
      const pts=this.points;
      for(let i=0;i<attr.count;i++){
        const x=attr.getX(i),y=attr.getY(i),z=attr.getZ(i);
        const d=m[3]*x+m[7]*y+m[11]*z+m[15],k=i*3;
        pts[k]=((m[0]*x+m[4]*y+m[8]*z+m[12])/d+1)*w*.5;
        pts[k+1]=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/d)*h*.5;
        pts[k+2]=d>0?(m[2]*x+m[6]*y+m[10]*z+m[14])/d:2;
      }
      const idx=g.index?.array,normal=g.attributes.normal;
      const count=idx?.length??attr.count;
      let group=0;
      for(let j=0;j<count;j+=3){
        const ia=idx?idx[j]:j;
        const a=ia*3,b=(idx?idx[j+1]:j+1)*3,c=(idx?idx[j+2]:j+2)*3;
        const az=pts[a+2],bz=pts[b+2],cz=pts[c+2];
        if(az>1||bz>1||cz>1||az< -1||bz< -1||cz< -1)continue;
        const ax=pts[a],ay=pts[a+1],bx=pts[b],by=pts[b+1],cx=pts[c],cy=pts[c+1];
        const det=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
        if(Math.abs(det)<.01)continue;
        const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),x1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)-.5));
        const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(h-1,Math.floor(Math.max(ay,by,cy)-.5));
        if(x0>x1||y0>y1)continue;
        while(group+1<g.groups.length&&g.groups[group+1].start<=j)group++;
        const mat=mats[g.groups[group]?.materialIndex??0]??mats[0];
        if(mat.opacity<.18||!mat.visible)continue;
        let intensity=.92;
        if(normal){
          const x=normal.getX(ia),y=normal.getY(ia),z=normal.getZ(ia);
          const nx=v[0]*x+v[4]*y+v[8]*z,ny=v[1]*x+v[5]*y+v[9]*z,nz=v[2]*x+v[6]*y+v[10]*z;
          intensity=.73+.31*Math.max(0,(-nx*.32+ny*.56+nz*.76)/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1));
        }
        const hex=color(mat),r=(hex>>16)*intensity,green=((hex>>8)&255)*intensity,blue=(hex&255)*intensity;
        const dx1=(cy-ay)/det,dy1=(ax-cx)/det,dx2=(ay-by)/det,dy2=(bx-ax)/det;
        for(let y=y0;y<=y1;y++){
          let u=(x0+.5-ax)*dx1+(y+.5-ay)*dy1,l=(x0+.5-ax)*dx2+(y+.5-ay)*dy2;
          for(let x=x0;x<=x1;x++,u+=dx1,l+=dx2){
            if(u< -1e-6||l< -1e-6||u+l>1.000001)continue;
            const p=y*w+x,z=az+(bz-az)*u+(cz-az)*l;
            if(z>=depth[p])continue;
            depth[p]=z;owner[p]=mesh.id+1;
            data[p*4]=r;data[p*4+1]=green;data[p*4+2]=blue;
          }
        }
      }
    });
    // Fine outlines keep adjacent white doors and shelves distinguishable.
    for(let i=w+1;i<owner.length;i++){
      if(owner[i]===owner[i-1]&&owner[i]===owner[i-w])continue;
      const p=4*i;
      data[p]*=.76;data[p+1]*=.78;data[p+2]*=.82;
    }
    this.ctx.putImageData(this.image,0,0);
    this.ctx.strokeStyle='#4f46e5';this.ctx.lineWidth=this.pixelRatio;
    for(const line of lines){
      const pos=line.geometry.attributes.position;
      const m=this.matrix.multiplyMatrices(this.vp,line.matrixWorld).elements;
      this.ctx.beginPath();
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
        const d=m[3]*x+m[7]*y+m[11]*z+m[15];
        const X=((m[0]*x+m[4]*y+m[8]*z+m[12])/d+1)*w*.5,Y=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/d)*h*.5;
        if(i%2)this.ctx.lineTo(X,Y);else this.ctx.moveTo(X,Y);
      }
      this.ctx.stroke();
    }
  }
}
