import {useState,type ReactNode} from 'react';
import {FinishChoices} from './SideInspector';
import {assetMaterial,assetThumbnail,backsplashIds,countertopIds} from '../cad/assetLibrary';
import type {BacksplashFinishId,CabinetFinishId,CountertopFinishId,EquipmentFinish} from '../cad/types';

type Tab='cabinet'|'countertop'|'backsplash'|'floor'|'equipment';
const TABS:[Tab,string][]=[['cabinet','نمای کابینت'],['countertop','صفحه'],['backsplash','بین کابینتی'],['floor','کف'],['equipment','تجهیزات']];
const EQUIPMENT:[EquipmentFinish,string,string][]=[['silver','سیلور','#c4c7cc'],['white','سفید','#f5f5f4'],['black','مشکی','#1c1d20']];

export function ColorBar(p:{
  cabinet:CabinetFinishId;used:CabinetFinishId[];onCabinet:(id:CabinetFinishId)=>void;
  countertop:string;onCountertop:(id:CountertopFinishId)=>void;
  backsplash:string;onBacksplash:(id:BacksplashFinishId)=>void;
  floor?:string;onFloor:(id?:BacksplashFinishId|CountertopFinishId)=>void;
  equipment:EquipmentFinish;onEquipment:(id:EquipmentFinish)=>void;
}){
  const [tab,setTab]=useState<Tab|null>(null);
  const close=()=>setTab(null);
  const card=(key:string,label:string,active:boolean,pick:()=>void,preview:ReactNode)=>
    <button key={key} type="button" onClick={()=>{pick();close();}} className={'rounded border p-2 flex flex-col items-center gap-1 text-xs font-bold '+(active?'border-indigo-600 bg-indigo-50':'')}>{preview}{label}</button>;
  const library=(ids:readonly string[],current:string|undefined,pick:(id:string)=>void)=>
    ids.map(id=>card(id,assetMaterial(id)?.name??id,id===current,()=>pick(id),<img src={assetThumbnail(id)} alt="" loading="lazy" className="w-full h-16 object-cover rounded"/>));
  return <>
    <div dir="rtl" className="absolute bottom-full mb-16 inset-x-2 z-50 flex justify-center pointer-events-none">
      <div className="pointer-events-auto flex gap-1 overflow-x-auto rounded-2xl border bg-white p-1 shadow-lg">
        {TABS.map(([id,label])=><button key={id} type="button" onClick={()=>setTab(id)} className="shrink-0 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100">{label}</button>)}
      </div>
    </div>
    {tab&&<div dir="rtl" role="dialog" className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/30" onClick={close}>
      <div className="w-full max-w-lg max-h-[65vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white p-3 text-slate-800" onClick={e=>e.stopPropagation()}>
        <div className="flex items-center justify-between pb-2"><strong>{TABS.find(t=>t[0]===tab)![1]}</strong><button type="button" onClick={close} className="px-3 py-1">✕</button></div>
        <div className="grid grid-cols-3 gap-2">
          {tab==='cabinet'&&<FinishChoices current={p.cabinet} used={p.used} onPick={id=>{p.onCabinet(id);close();}}/>}
          {tab==='countertop'&&library(countertopIds,p.countertop,id=>p.onCountertop(id as CountertopFinishId))}
          {tab==='backsplash'&&library([...backsplashIds,'ct_wood_01','ct_wood_02'],p.backsplash,id=>p.onBacksplash(id as BacksplashFinishId))}
          {tab==='floor'&&<>{card('default','پیش‌فرض',!p.floor,()=>p.onFloor(undefined),null)}{library([...backsplashIds,...countertopIds],p.floor,id=>p.onFloor(id as BacksplashFinishId|CountertopFinishId))}</>}
          {tab==='equipment'&&EQUIPMENT.map(([id,label,hex])=>card(id,label,id===p.equipment,()=>p.onEquipment(id),<span className="w-full h-12 rounded border" style={{background:hex}}/>))}
        </div>
      </div>
    </div>}
  </>;
}
