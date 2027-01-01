import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Layers, GitBranch, MoreHorizontal, Plus, Upload } from 'lucide-react';
import type { PresetMode } from '../cad/presets';
import type { SavedProjectRecord } from '../cad/projectStorage';
import { getPlanPolygonForBox } from '../cad/cornerLogic';
import { CustomerPhoneLink } from './CustomerPhoneLink';

interface ProjectsScreenProps {
  arAvailable?: boolean;
  projects: SavedProjectRecord[];
  activeProjectId: string | null;
  onBackToWelcome: () => void;
  onOpenPriceList:()=>void;
  onOpenProject: (id: string, mode: '2d' | '3d' | 'ar') => void;
  onCreateProject: (mode: '2d' | '3d' | 'ar', preset?: PresetMode) => void;
  onCreateRevision: (id: string) => void;
  onSettingsProject: (id:string)=>void;
  onRenameProject: (id: string, name: string) => void;
  onDeleteProject: (id: string, entireGroup: boolean) => void;
  onExportProjectRecord: (record: SavedProjectRecord) => void;
  onImportProjectFile: (jsonText: string) => void;
}

const revisionNumber = (record: SavedProjectRecord) => record.revision || 1;
const revisionLabel = (record: SavedProjectRecord) => 'R' + revisionNumber(record);
const dateLabel = (record: SavedProjectRecord) => new Date(record.updatedAt).toLocaleDateString('fa-IR', {
  year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
});

function PlanThumbnail({ record }: { record: SavedProjectRecord }) {
  const geometry = useMemo(() => {
    const walls = record.state.walls || [];
    const columns = record.state.columns || [];
    const boxes = walls.flatMap(w => (w.boxes || []).map(b => ({
      id: w.id + ':' + b.id,
      upper: b.type === 'wall' || b.type === 'wall-deep',
      fridge: b.type === 'fridge',
      points: getPlanPolygonForBox(b, w, walls, record.state.cornerOwners || {}),
    })).filter(b => b.points.length >= 3));
    const points = [
      ...walls.flatMap(w => [{x:w.x1Cm,y:w.y1Cm},{x:w.x2Cm,y:w.y2Cm}]),
      ...boxes.flatMap(b => b.points),
      ...columns.flatMap(c => [{x:c.xCm-c.widthCm/2,y:c.yCm-c.depthCm/2},{x:c.xCm+c.widthCm/2,y:c.yCm+c.depthCm/2}]),
    ].filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (!points.length) return null;
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const width = Math.max(60, maxX-minX), height = Math.max(60,maxY-minY);
    const pad = Math.max(15, Math.max(width,height)*0.09);
    return { walls, columns, boxes, viewBox: [ (minX+maxX-width)/2-pad, (minY+maxY-height)/2-pad, width+2*pad, height+2*pad ].join(' ') };
  }, [record.state]);
  if (!geometry) return <div className="h-full min-h-[44px] flex items-center justify-center text-slate-500 text-[13px]">پلان خالی</div>;
  return (
    <svg role="img" aria-label={'پلان دوبعدی ' + record.name + ' ' + revisionLabel(record)}
      viewBox={geometry.viewBox} preserveAspectRatio="xMidYMid meet" className="block w-full h-full">
      {[...geometry.boxes].sort((a,b)=>Number(a.upper)-Number(b.upper)).map(b =>
        <polygon key={b.id} points={b.points.map(p=>p.x+','+p.y).join(' ')}
          fill={b.upper?'#bae6fd':b.fridge?'#cbd5e1':'#ddd6fe'} fillOpacity={b.upper?0.45:0.85}
          stroke={b.upper?'#0284c7':'#64748b'} strokeDasharray={b.upper?'4 3':undefined}
          vectorEffect="non-scaling-stroke" strokeWidth={0.8} />
      )}
      {geometry.walls.map(w => <g key={w.id}>
        <line x1={w.x1Cm} y1={w.y1Cm} x2={w.x2Cm} y2={w.y2Cm}
          stroke="#334155" strokeWidth={3} strokeLinecap="square" vectorEffect="non-scaling-stroke" />
        {(w.openings || []).filter(o=>o.kind !== 'column').map(o => {
          const a = w.angle*Math.PI/180;
          return <line key={o.id} x1={w.x1Cm+Math.cos(a)*o.offsetX} y1={w.y1Cm+Math.sin(a)*o.offsetX}
            x2={w.x1Cm+Math.cos(a)*(o.offsetX+o.width)} y2={w.y1Cm+Math.sin(a)*(o.offsetX+o.width)}
            stroke={o.kind==='window'?'#38bdf8':'#f8fafc'} strokeWidth={3} vectorEffect="non-scaling-stroke" />;
        })}
      </g>)}
      {geometry.columns.map(c=><rect key={c.id} x={c.xCm-c.widthCm/2} y={c.yCm-c.depthCm/2}
        width={c.widthCm} height={c.depthCm} fill="#94a3b8" stroke="#334155" vectorEffect="non-scaling-stroke" strokeWidth={1}/>)}
    </svg>
  );
}

export const ProjectsScreen: React.FC<ProjectsScreenProps> = ({
  projects, activeProjectId, onBackToWelcome, onOpenPriceList, onOpenProject, onCreateProject,
  onCreateRevision, onSettingsProject, onRenameProject, onDeleteProject, onExportProjectRecord, onImportProjectFile,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ record: SavedProjectRecord; entireGroup: boolean; count: number } | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);
  const groups = useMemo(() => {
    const byGroup = new Map<string, SavedProjectRecord[]>();
    for (const rec of projects) {
      const key = rec.projectGroupId || rec.id;
      const list = byGroup.get(key) || [];
      list.push(rec);
      byGroup.set(key, list);
    }
    return Array.from(byGroup, ([id, records]) => ({
      id, records: records.slice().sort((a,b)=>revisionNumber(a)-revisionNumber(b) || a.updatedAt-b.updatedAt),
      updatedAt: Math.max(...records.map(r=>r.updatedAt)),
    })).sort((a,b)=>b.updatedAt-a.updatedAt);
  }, [projects]);

  const commitRename = (id: string) => {
    if (draftName.trim()) onRenameProject(id, draftName.trim());
    setEditingId(null);
  };
  const actions = (rec: SavedProjectRecord, entireGroup = false, count = 1) => (
    <details className="relative shrink-0">
      <summary aria-label={'گزینه‌های ' + rec.name + ' ' + revisionLabel(rec)}
        className="list-none cursor-pointer w-9 h-9 rounded-lg border border-slate-200 bg-white flex items-center justify-center [&::-webkit-details-marker]:hidden">
        <MoreHorizontal className="w-5 h-5" />
      </summary>
      <div className="absolute left-0 top-full mt-1 z-20 min-w-[140px] rounded-lg border bg-white p-1 shadow-lg text-sm">
        <button type="button" className="block w-full text-right p-2 hover:bg-slate-50 rounded" onClick={e=>{
          e.currentTarget.closest('details')?.removeAttribute('open');
          setDraftName(rec.name); setEditingId(rec.id);
        }}>تغییر نام</button>
        <button type="button" className="block w-full text-right p-2 hover:bg-slate-50 rounded" onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');onSettingsProject(rec.id);}}>تنظیمات پروژه</button>
        <button type="button" className="block w-full text-right p-2 hover:bg-slate-50 rounded" onClick={e=>{
          e.currentTarget.closest('details')?.removeAttribute('open');
          onExportProjectRecord(rec);
        }}>خروجی JSON</button>
        {<button type="button" className="block w-full text-right p-2 text-red-600 hover:bg-red-50 rounded"
          onClick={e=>{
            e.currentTarget.closest('details')?.removeAttribute('open');
            setDeleteTarget({record:rec, entireGroup, count});
          }}>{entireGroup?'حذف پروژه':'حذف این ریویژن'}</button>}
      </div>
    </details>
  );
  const renameField = (rec: SavedProjectRecord) => editingId === rec.id && (
    <form className="flex gap-1 min-w-0" onSubmit={e=>{e.preventDefault();commitRename(rec.id);}}>
      <input autoFocus aria-label="نام پروژه" className="min-w-0 flex-1 rounded border border-indigo-400 p-2 text-sm" value={draftName}
        onChange={e=>setDraftName(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setEditingId(null);}} />
      <button type="submit" aria-label="ثبت نام پروژه" className="rounded bg-indigo-600 px-2 text-white"><Check className="w-4 h-4"/></button>
    </form>
  );

  return (
    <div dir="rtl" className="kichiyar-safe-root min-h-screen w-full bg-slate-50 text-slate-900 flex flex-col">
      <header className="px-4 sm:px-8 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBackToWelcome} aria-label="بازگشت به صفحه خوش‌آمدگویی"
            className="h-10 px-3 rounded-lg border border-slate-300 text-sm font-bold inline-flex items-center gap-2">
            <ArrowRight className="w-4 h-4" /> صفحه اصلی
          </button>
          <h1 className="text-base font-black">پروژه‌های من</h1><button type="button" data-testid="open-price-list" onClick={onOpenPriceList} className="h-11 px-5 rounded-lg bg-indigo-600 text-white text-base font-black">لیست قیمت</button>
        </div>
        <div className="flex items-center gap-2">
          <input ref={importRef} type="file" accept=".json" className="hidden" onChange={e=>{
            const file=e.target.files?.[0]; if(!file)return;
            const reader=new FileReader(); reader.onload=evt=>{
              const value=evt.target?.result; if(typeof value==='string')onImportProjectFile(value);
            }; reader.readAsText(file); e.target.value='';
          }}/>
          <button type="button" onClick={()=>importRef.current?.click()}
            className="h-10 px-3 rounded-lg border border-slate-300 text-sm font-bold inline-flex items-center gap-2">
            <Upload className="w-4 h-4"/> بارگذاری JSON
          </button>
          <button type="button" data-testid="new-project-card" onClick={()=>onCreateProject('2d')}
            aria-label="ایجاد پروژه جدید خالی" className="h-10 px-3 rounded-lg bg-indigo-600 text-white text-sm font-bold inline-flex items-center gap-2">
            <Plus className="w-5 h-5"/> پروژه جدید
          </button>
        </div>
      </header>
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
          {groups.map(group=>{
            const [base,...revisions]=group.records;
            const owner=base.customer?.trim() || base.name;
            const isActive=group.records.some(r=>r.id===activeProjectId);
            return <article key={group.id} className={'min-w-0 rounded-xl border bg-white p-4 space-y-3 shadow-xs '+(isActive?'border-indigo-500 ring-2 ring-indigo-500/15':'border-slate-200')}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-[28px] leading-tight font-black break-words">{owner}</h2>
                  {base.name!==owner && <p className="text-sm text-slate-600 break-words">{base.name}</p>}
                  {base.address && <p className="text-sm text-slate-500 break-words mt-1">{base.address}</p>}
                  <CustomerPhoneLink phone={base.customerPhone}/>
                </div>
                {actions(base,true,group.records.length)}
              </div>
              {renameField(base)}
              <button type="button" onClick={()=>onOpenProject(base.id,'2d')} aria-label={'باز کردن پلان '+owner+' '+revisionLabel(base)}
                className="w-full block rounded-lg border border-slate-200 bg-slate-50 hover:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-500">
                <div className="h-40 p-2"><PlanThumbnail record={base}/></div>
              </button>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-slate-500">
                <span className="font-bold text-slate-700">{revisionNumber(base)===1?'نسخه اول':'نسخه موجود'} · <bdi>{revisionLabel(base)}</bdi></span>
                <span>{base.wallCount} دیوار · {base.boxCount} باکس</span>
                <span>{dateLabel(base)}</span>
              </div>
              <button type="button" onClick={()=>onOpenProject(base.id,'2d')}
                className="w-full h-10 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center justify-center gap-2">
                <Layers className="w-4 h-4"/> 2D
              </button>
              <button type="button" onClick={()=>onCreateRevision(base.id)} aria-label={'ایجاد ریویژن جدید برای '+base.name}
                className="w-full h-10 rounded-lg border border-indigo-300 text-indigo-700 font-bold text-sm flex items-center justify-center gap-2">
                <GitBranch className="w-5 h-5"/> ریویژن جدید
              </button>
              {revisions.length>0 && <section className="border-t border-slate-200 pt-3 space-y-2">
                <h3 className="text-sm font-bold text-slate-800">ریویژن‌ها ({revisions.length.toLocaleString('fa-IR')})</h3>
                {revisions.map(rec=><div key={rec.id}>
                  <div className={'flex items-center gap-2 rounded-lg border p-2 '+(rec.id===activeProjectId?'border-indigo-400 bg-indigo-50':'border-slate-200')}>
                    <button type="button" onClick={()=>onOpenProject(rec.id,'2d')} aria-label={'باز کردن '+revisionLabel(rec)+' در نمای دوبعدی'}
                      className="min-w-0 flex-1 flex items-center gap-2 text-right">
                      <div className="w-20 h-14 shrink-0 bg-slate-50 border rounded p-1"><PlanThumbnail record={rec}/></div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-sm"><bdi>{revisionLabel(rec)}</bdi> · {rec.id===activeProjectId?'فعال':'ریویژن'}</div>
                        {rec.name!==base.name && <div className="truncate text-[13px]">{rec.name}</div>}
                        <div className="text-[13px] text-slate-500">{dateLabel(rec)}</div>
                      </div>
                      <span className="text-sm font-bold text-indigo-700">2D</span>
                    </button>
                    {actions(rec)}
                  </div>
                  {renameField(rec)}
                </div>)}
              </section>}
            </article>;
          })}
        </div>
        {!groups.length && <p className="text-center text-slate-500 py-10">هنوز پروژه‌ای ثبت نشده است.</p>}
      </main>
      {deleteTarget && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
        <section role="alertdialog" aria-modal="true" aria-labelledby="delete-project-title" className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl space-y-4">
          <h2 id="delete-project-title" className="text-xl font-black text-red-700">{deleteTarget.entireGroup?'حذف پروژه':'حذف ریویژن'}</h2>
          <p className="text-base">«{deleteTarget.record.name}» {deleteTarget.entireGroup ? ('به همراه '+deleteTarget.count+' نسخه (شامل نسخه اصلی)') : revisionLabel(deleteTarget.record)} حذف شود؟ این عملیات قابل بازگشت نیست.</p>
          <div className="flex gap-2">
            <button type="button" autoFocus onClick={()=>setDeleteTarget(null)} className="flex-1 rounded-lg border p-3 font-bold">انصراف</button>
            <button type="button" onClick={()=>{onDeleteProject(deleteTarget.record.id,deleteTarget.entireGroup);setDeleteTarget(null);}} className="flex-1 rounded-lg bg-red-600 p-3 font-bold text-white">تأیید حذف</button>
          </div>
        </section>
      </div>}
    </div>
  );
};
