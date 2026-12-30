import React,{useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {RotateCcw} from 'lucide-react';
import {buildKitchen3DScene,disposeObject3D,applyAnimatedDoorProgress,CM,type Scene3DHitData} from '../cad/scene3dBuilder';
import type {ProjectState,CabinetBox} from '../cad/types';
import {unitPartPrefix} from '../cad/unitComposition';
import {createUnitRenderer} from './unitRenderer';
import type {Entry} from './UnitBuilder';

/** The row remains the untouched original. For the detail view, feed the
 * recognized bay back to the same production geometry engine as a standalone
 * box. This produces complete side panels and lets doors swing outside the
 * bay without being cut off by global clipping planes. Never save this view. */
function standalonePreview(project:ProjectState,entry:Entry):ProjectState{
 const source=entry.box,s=entry.start,e=entry.end;
 if(source.unitCompositions?.length||source.type==='fridge'||(s<.001&&Math.abs(e-source.width)<.001))return project;
 const doors=source.doors.filter(d=>d.startCm>=s-.1&&d.startCm+d.widthCm<=e+.1).map(d=>({...d,startCm:Math.max(0,d.startCm-s)}));
 const doorIds=new Set(doors.map(d=>d.id));
 const frames=(source.frames||[]).flatMap(f=>{
  if(f.side==='left')return s<.1?[{...f}]:[];
  if(f.side==='right')return Math.abs(e-source.width)<.1?[{...f}]:[];
  if(f.side==='seam'){
   if(f.seamCm===undefined||f.seamCm<s-.1||f.seamCm>e+.1)return [];
   if(Math.abs(f.seamCm-s)<.1)return [{...f,side:'left' as const,seamCm:undefined}];
   if(Math.abs(f.seamCm-e)<.1)return [{...f,side:'right' as const,seamCm:undefined}];
   return [{...f,seamCm:f.seamCm-s}];
  }
  return [{...f}];
 });
 const box:CabinetBox={...source,offsetX:source.offsetX+s,width:e-s,doors,frames,unitDividers:source.unitDividers.filter(d=>d>s+.1&&d<e-.1).map(d=>d-s),
 shelves:source.shelves.filter(sh=>sh.endCm>s+.1&&sh.startCm<e-.1).map(sh=>({...sh,startCm:Math.max(0,sh.startCm-s),endCm:Math.min(e-s,sh.endCm-s)})),
 wardrobeRods:source.wardrobeRods?.filter(sh=>sh.endCm>s+.1&&sh.startCm<e-.1).map(sh=>({...sh,startCm:Math.max(0,sh.startCm-s),endCm:Math.min(e-s,sh.endCm-s)})),
 handles:source.handles.filter(h=>doorIds.has(h.doorId))};
 return {...project,walls:project.walls.map(w=>w.id!==entry.wall.id?w:{...w,boxes:w.boxes.map(b=>b.id===source.id?box:b)})};
}
type View={project:ProjectState;entry:Entry;highlight?:{start:number;end:number};only:boolean;doors:boolean;open:boolean;panelId?:string;shelfId?:string};
type Pick=(wallId:string,boxId:string,x:number)=>boolean;
const up=new THREE.Vector3(0,1,0);

function createView(host:HTMLDivElement,pick:Pick,describe:(s:string)=>void,pickPiece:(panelId?:string,shelfId?:string)=>void){
  const renderer=createUnitRenderer({antialias:true});
  const canvas=renderer.domElement;
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.setClearColor(0xeef2f6);
  canvas.style.cssText='display:block;width:100%;height:100%;touch-action:none';
  host.appendChild(canvas);
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(36,1,.005,300);
  const controls=new OrbitControls(camera,canvas);
  controls.screenSpacePanning=true;
  const sun=new THREE.DirectionalLight(0xffffff,2);
  sun.position.set(3,6,4);
  scene.add(new THREE.HemisphereLight(0xffffff,0x818b99,2.3),sun);
  let built:ReturnType<typeof buildKitchen3DScene>|undefined;
  let view:View|undefined, scope='', disposed=false, frame=0, generation=0;
  let visible:THREE.Object3D[]=[];
  const center=new THREE.Vector3(),initial=new THREE.Vector3(),bounds=new THREE.Box3();
  const states=new Map<string,number>();
  let last={key:'',time:0};
  let keepPickedPart=false;
  let fitted=0;
  const render=()=>{if(!disposed&&built)renderer.render(scene,camera);};
  controls.addEventListener('change',render);

  // Fit all eight corners in camera space. Preserve the user's zoom, pan and
  // orbit when editing or moving the horizontal split.
  function fit(direction:THREE.Vector3,zoom=1){
    if(bounds.isEmpty())return;
    const right=new THREE.Vector3().crossVectors(up,direction).normalize();
    const vertical=new THREE.Vector3().crossVectors(direction,right);
    const tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
    let distance=.35;
    for(const x of [bounds.min.x,bounds.max.x])
      for(const y of [bounds.min.y,bounds.max.y])
        for(const z of [bounds.min.z,bounds.max.z]){
          const v=new THREE.Vector3(x,y,z).sub(center);
          const d=Math.max(Math.abs(v.dot(right))/camera.aspect,Math.abs(v.dot(vertical)));
          distance=Math.max(distance,v.dot(direction)+1.13*d/tangent);
        }
    fitted=distance;
    camera.position.copy(controls.target).addScaledVector(direction,distance*zoom);
    controls.update();render();
  }
  const zoomRatio=()=>fitted?camera.position.distanceTo(controls.target)/fitted:1;
  const direction=()=>camera.position.clone().sub(controls.target).normalize();
  const reset=()=>{controls.target.copy(center);fit(initial);};
  const resize=()=>{
    const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
    camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);
    if(built)fit(direction(),zoomRatio());
  };
  const ro=new ResizeObserver(resize);ro.observe(host);resize();

  function clear(){
    cancelAnimationFrame(frame);
    if(built){scene.remove(built.root);disposeObject3D(built.root);built=undefined;}
    visible=[];
  }
  function update(next:View){
    const {project,entry,only,doors,open}=next;
    const key=only?entry.key:entry.wall.id;
    const keep=scope===key&&!!built;
    const pan=controls.target.clone().sub(center),dir=direction(),zoom=zoomRatio();
    if(!keep||view?.open!==open||view?.doors!==doors){states.clear();last={key:'',time:0};}
    const keepPart=keepPickedPart&&view?.project===project&&view.only===only&&view.doors===doors&&view.open===open;
    keepPickedPart=false;
    scope=key;view=next;clear();if(!keepPart)describe('');bounds.makeEmpty();
    const version=++generation;
    const source=only?standalonePreview(project,entry):project;
    // Retain adjacent wall endpoints for corner calculations. Avoid building
    // appliances and furniture belonging to other walls.
    const walls=source.walls.map(w=>w.id!==entry.wall.id?{...w,boxes:[],appliances:[],openings:[]}:
      !only?w:{...w,boxes:w.boxes.filter(b=>b.id===entry.box.id),openings:[],
        appliances:w.appliances.filter(a=>(!a.boxId||a.boxId===entry.box.id)&&
          a.offsetX<entry.box.offsetX+entry.end-.1&&a.offsetX+a.width>entry.box.offsetX+entry.start+.1)});
    built=buildKitchen3DScene({...source,walls,diningSets:[],doorsHidden:!doors,
      activeBoxId:null,activeWallId:null,selectedDoorId:null,multiSelection:undefined,
      selectedUnit:null,selectedApplianceId:null,selectedUnitDivider:null,selectedShelfId:next.shelfId??null},
      {hideFloor:true,deferOcclusion:true,doorOpenProgress:open?1:0,onTextureReady:()=>{if(version===generation)render();}});
    for(const h of built.animatedDoors)if(states.has(h.doorId))applyAnimatedDoorProgress(h,states.get(h.doorId)!);
    const root=built.root;
    if(next.panelId){
      const token=unitPartPrefix+next.panelId;
      const marked:THREE.Mesh[]=[];
      root.traverse(object=>{
        if(!(object instanceof THREE.Mesh)||object.userData.boxId!==entry.box.id)return;
        const id=String(object.userData.stockPartId??'');
        if(id.endsWith(token)||id.includes(token+'/'))marked.push(object);
      });
      for(const mesh of marked){
        const edge=new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry),new THREE.LineBasicMaterial({color:0x4f46e5,depthTest:false}));
        edge.renderOrder=998;
        mesh.add(edge);
      }
    }
    scene.add(root);root.updateMatrixWorld(true);
    for(const group of root.children){
      let showGroup=false;
      for(const ch of group.children){
        const data=(ch.children.find(n=>n.userData.kind==='appliance')??ch).userData as Scene3DHitData;
        ch.visible=data.wallId===entry.wall.id&&(data.kind==='box'||data.kind==='appliance'||(!only&&data.kind==='opening'));
        if(ch.visible){showGroup=true;visible.push(ch);bounds.expandByObject(ch);}
      }
      group.visible=showGroup;
    }
    const t=built.wallTransforms.get(entry.wall.id);
    if(!t||bounds.isEmpty())throw Error('No visible cabinet geometry');
    if(!only&&!entry.gap){
      const {start,end}=next.highlight??entry;
      const geo=new THREE.BoxGeometry((end-start)*CM,entry.box.height*CM,entry.box.depth*CM);
      const marker=new THREE.LineSegments(new THREE.EdgesGeometry(geo),new THREE.LineBasicMaterial({
        color:0x4f46e5,depthTest:false,transparent:true,opacity:.85}));
      geo.dispose();
      marker.position.copy(t.origin).addScaledVector(t.tangent,(entry.box.offsetX+(start+end)/2)*CM)
        .addScaledVector(t.normal,entry.box.depth*CM/2);
      marker.position.y=(entry.box.elevY+entry.box.height/2)*CM;
      marker.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(t.tangent,up,t.rightVec));
      marker.renderOrder=999;root.add(marker);
    }
    bounds.getCenter(center);
    initial.copy(t.normal).addScaledVector(up,only ? .25:.12).addScaledVector(t.tangent,only ? .42:.12).normalize();
    if(keep){controls.target.copy(center).add(pan);fit(dir,zoom);}
    else reset();
  }

  function toggle(h:NonNullable<typeof built>['animatedDoors'][number]){
    cancelAnimationFrame(frame);
    const from=states.get(h.doorId)??(view?.open?1:0),to=from>.5?0:1,start=performance.now();
    const tick=(now:number)=>{
      if(disposed)return;
      const f=Math.min(1,(now-start)/280),v=from+(to-from)*f;
      states.set(h.doorId,v);applyAnimatedDoorProgress(h,v);render();
      if(f<1)frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
  }
  let tap:{id:number;x:number;y:number}|null=null;
  const pointers=new Set<number>();
  function down(e:PointerEvent){
    pointers.add(e.pointerId);
    tap=pointers.size===1&&e.button===0?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;
  }
  function move(e:PointerEvent){
    if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>6)tap=null;
  }
  function cancel(e:PointerEvent){pointers.delete(e.pointerId);tap=null;}
  function release(e:PointerEvent){
    pointers.delete(e.pointerId);move(e);
    if(!built||!view||!tap||e.pointerId!==tap.id)return;
    tap=null;
    const r=canvas.getBoundingClientRect(),ray=new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);
    const hit=ray.intersectObjects(visible,true).find(h=>{
      let o:THREE.Object3D|null=h.object;
      while(o){if(!o.visible)return false;o=o.parent;}return true;
    });
    if(!hit){
      last={key:'',time:0};describe('');
      fit(direction().applyAxisAngle(up,Math.PI/2),zoomRatio());
      return;
    }
    const mesh=hit.object as THREE.Mesh;
    const parents=new Set<THREE.Object3D>();
    for(let n:THREE.Object3D|null=mesh;n;n=n.parent)parents.add(n);
    const anim=built.animatedDoors.find(a=>parents.has(a.group)||a.doorId===mesh.userData.animationId);
    const now=performance.now();
    if(anim&&last.key===anim.doorId&&now-last.time<420){toggle(anim);last={key:'',time:0};return;}
    last={key:anim?.doorId??'',time:now};
    const data=[...parents].find(n=>n.userData.boxId||n.userData.appId)?.userData;
    const id=data?.boxId??view.entry.wall.appliances.find(a=>a.id===data?.appId)?.boxId;
    const stock=mesh.userData.stockSizeMm as number[]|undefined;
    const partId=mesh.userData.stockPartId as string|undefined;
    if(id===view.entry.box.id){
      const offset=partId?.indexOf(unitPartPrefix)??-1;
      pickPiece(offset>=0?partId?.slice(offset+unitPartPrefix.length).split('/')[0]:undefined,mesh.userData.shelfId);
    }
    if(partId&&stock){
      describe(partId+' · '+stock.map(v=>Math.round(v)).join(' × ')+' mm');
    }else if(id){
      mesh.geometry?.computeBoundingBox();
      const size=mesh.geometry?.boundingBox?.getSize(new THREE.Vector3()).multiply(mesh.getWorldScale(new THREE.Vector3()));
      describe(size ? (partId??data?.kind??'')+' · '+size.toArray().map(v=>Math.round(v*1000)).join(' × ')+' mm' : '');
    }else describe('');
    if(id&&!view.only){
      const t=built.wallTransforms.get(view.entry.wall.id);
      if(t)keepPickedPart=pick(view.entry.wall.id,id,hit.point.clone().sub(t.origin).dot(t.tangent)/CM);
    }
  }
  canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);
  canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',cancel);
  return {update,reset,dispose(){
    disposed=true;ro.disconnect();clear();controls.dispose();renderer.dispose();canvas.remove();
    canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);
    canvas.removeEventListener('pointerup',release);canvas.removeEventListener('pointercancel',cancel);
  }};
}

export function UnitPreview({onPick,onPiecePick,...view}:View&{onPick:Pick;onPiecePick?:(panelId?:string,shelfId?:string)=>void}){
  const host=useRef<HTMLDivElement>(null),engine=useRef<ReturnType<typeof createView>|null>(null);
  const pick=useRef(onPick);pick.current=onPick;
  const pickPiece=useRef(onPiecePick);pickPiece.current=onPiecePick;
  const [error,setError]=useState(false),[part,setPart]=useState('');
  useEffect(()=>{
    try{engine.current=createView(host.current!,(...args)=>pick.current(...args),setPart,(...args)=>pickPiece.current?.(...args));}
    catch(err){console.error(err);setError(true);}
    return ()=>{engine.current?.dispose();engine.current=null;};
  },[]);
  useEffect(()=>{
    if(!engine.current)return;
    try{engine.current.update(view);setError(false);}
    catch(err){console.error(err);setError(true);}
  },[view.project,view.entry.key,view.highlight?.start,view.highlight?.end,view.only,view.doors,view.open,view.panelId,view.shelfId]);
  return <div className="relative w-full h-full min-h-0">
    <div data-testid="unit-preview" ref={host} className="absolute inset-0"/>
    <button type="button" title="بازنشانی دوربین" aria-label="بازنشانی دوربین" onClick={()=>engine.current?.reset()}
      className="absolute bottom-2 right-2 w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-600 grid place-items-center shadow-sm"><RotateCcw size={17}/></button>
    {error&&<p role="alert" className="absolute inset-0 grid place-items-center text-red-700">نمای سه‌بعدی در دسترس نیست</p>}
    {part&&<span data-testid="unit-preview-part" className="pointer-events-none absolute bottom-1 left-1 max-w-[80%] rounded bg-white px-2 text-sm" dir="ltr">{part}</span>}
  </div>;
}
