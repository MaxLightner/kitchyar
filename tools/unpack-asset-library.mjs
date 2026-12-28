import {readdirSync,readFileSync,writeFileSync,mkdirSync,existsSync,rmSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {inflateRawSync} from 'node:zlib';
const root=resolve(import.meta.dirname,'..'), archive=join(root,'asset-library/archive'), out=join(root,'public/assets/kitchyar-library');
// The legacy ZIP still provides handles and non-cabinet surfaces, but its
// synthetic MDF bitmaps must not survive in the deployed material gallery.
for (const retired of ['textures/mdf','thumbnails/mdf']) rmSync(join(out,retired),{recursive:true,force:true});
const bytes=Buffer.concat(readdirSync(archive).filter(n=>n.endsWith('.part')).sort().map(n=>readFileSync(join(archive,n))));
let end=bytes.length-22;while(end>=0&&bytes.readUInt32LE(end)!==0x06054b50)end--;if(end<0)throw Error('Invalid asset ZIP');
let offset=bytes.readUInt32LE(end+16);const count=bytes.readUInt16LE(end+10);
for(let i=0;i<count;i++){
  if(bytes.readUInt32LE(offset)!==0x02014b50)throw Error('Invalid central directory');
  const method=bytes.readUInt16LE(offset+10),length=bytes.readUInt32LE(offset+20),size=bytes.readUInt32LE(offset+24);
  const nameLen=bytes.readUInt16LE(offset+28),extraLen=bytes.readUInt16LE(offset+30),commentLen=bytes.readUInt16LE(offset+32),local=bytes.readUInt32LE(offset+42);
  const name=bytes.toString('utf8',offset+46,offset+46+nameLen);offset+=46+nameLen+extraLen+commentLen;
  if(!/^(textures|handles|thumbnails)\/[a-z0-9_./-]+\.(webp|glb)$/.test(name)&&!['catalog.json','sources.json','README.md'].includes(name))continue;
  if(name.includes('..'))throw Error('Unsafe archive path');
  if(name.startsWith('textures/mdf/') || name.startsWith('thumbnails/mdf/'))continue;
  const start=local+30+bytes.readUInt16LE(local+26)+bytes.readUInt16LE(local+28),data=bytes.subarray(start,start+length);
  const plain=method===0?data:method===8?inflateRawSync(data):null;
  if(!plain||plain.length!==size)throw Error('Invalid asset '+name);
  const target=join(out,name);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,plain);
}
const catalog=JSON.parse(readFileSync(join(out,'catalog.json'),'utf8'));
const data={};
for(const h of catalog.assets.handles){
  if(!h.files.glb)continue;
  const b=readFileSync(join(out,h.files.glb));
  if(b.toString('ascii',0,4)!=='glTF')throw Error('Invalid GLB '+h.id);
  const jsonLength=b.readUInt32LE(12),g=JSON.parse(b.toString('utf8',20,20+jsonLength)),bin=28+jsonLength;
  if(g.nodes.length!==1||g.nodes[0].translation||g.nodes[0].rotation||g.nodes[0].scale||g.nodes[0].matrix||g.meshes.length!==1||g.meshes[0].primitives.length!==1)throw Error('Unsupported handle hierarchy '+h.id);
  const primitive=g.meshes[0].primitives[0];
  function accessor(id){
    const a=g.accessors[id],v=g.bufferViews[a.bufferView],components={SCALAR:1,VEC3:3}[a.type],unit={5126:4,5123:2,5125:4,5121:1}[a.componentType];
    if(!components||!unit||v.byteStride||a.sparse)throw Error('Unsupported handle accessor '+h.id);
    const start=bin+(v.byteOffset||0)+(a.byteOffset||0);
    return {data:b.subarray(start,start+a.count*components*unit).toString('base64'),component:a.componentType};
  }
  {
    const floats=id=>{const x=accessor(id);return new Float32Array(new Uint8Array(Buffer.from(x.data,'base64')).buffer)};
    const p=floats(primitive.attributes.POSITION),ix=accessor(primitive.indices),raw=new Uint8Array(Buffer.from(ix.data,'base64')).buffer;
    const index=ix.component===5125?new Uint32Array(raw):ix.component===5121?new Uint8Array(raw):new Uint16Array(raw);
    const ca=Math.cos(.45),sa=Math.sin(.45),cb=Math.cos(-.45),sb=Math.sin(-.45);
    const v=[];for(let k=0;k<p.length;k+=3){const x=cb*p[k]+sb*p[k+2],z=cb*p[k+2]-sb*p[k];v.push([x,-(ca*p[k+1]-sa*z),sa*p[k+1]+ca*z])}
    const xs=v.map(q=>q[0]),ys=v.map(q=>q[1]),mx=(Math.min(...xs)+Math.max(...xs))/2,my=(Math.min(...ys)+Math.max(...ys))/2;
    const k=90/Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
    const tris=[];for(let t=0;t<index.length;t+=3){const [a,b2,c]=[v[index[t]],v[index[t+1]],v[index[t+2]]];
      const e=[0,1,2].map(j=>b2[j]-a[j]),f=[0,1,2].map(j=>c[j]-a[j]),n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];
      const g=Math.round(55+120*Math.abs(n[2])/(Math.hypot(...n)||1));
      tris.push([a[2]+b2[2]+c[2],`<path fill="rgb(${g},${g},${g+10})" stroke="rgb(${g},${g},${g+10})" stroke-width=".4" d="M${[a,b2,c].map(q=>((q[0]-mx)*k+50).toFixed(1)+' '+((q[1]-my)*k+50).toFixed(1)).join('L')}Z"/>`])}
    mkdirSync(join(out,'thumbnails/handles'),{recursive:true});
    writeFileSync(join(out,'thumbnails/handles',h.id+'.svg'),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${tris.sort((x,y)=>x[0]-y[0]).map(x=>x[1]).join('')}</svg>`);
  }
  data[h.id]={position:accessor(primitive.attributes.POSITION).data,normal:accessor(primitive.attributes.NORMAL).data,index:accessor(primitive.indices)};
}
if(Object.keys(data).length!==26)throw Error('Missing handle meshes');
writeFileSync(join(root,'src/cad/generatedAssetHandles.ts'),'// Auto-generated from supplied GLB models.\nexport const generatedAssetHandles = '+JSON.stringify(data)+';\n');
console.log('Imported asset library: '+Object.keys(data).length+' handle models');
