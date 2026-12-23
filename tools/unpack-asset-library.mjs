import {readdirSync,readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {inflateRawSync} from 'node:zlib';
const root=resolve(import.meta.dirname,'..'), archive=join(root,'asset-library/archive'), out=join(root,'public/assets/kitchyar-library');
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
  data[h.id]={position:accessor(primitive.attributes.POSITION).data,normal:accessor(primitive.attributes.NORMAL).data,index:accessor(primitive.indices)};
}
if(Object.keys(data).length!==26)throw Error('Missing handle meshes');
writeFileSync(join(root,'src/cad/generatedAssetHandles.ts'),'// Auto-generated from supplied GLB models.\nexport const generatedAssetHandles = '+JSON.stringify(data)+';\n');
console.log('Imported asset library: '+Object.keys(data).length+' handle models');
