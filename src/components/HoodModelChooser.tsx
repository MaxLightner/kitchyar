import { HOOD_MODELS, HOOD_MODEL_ORDER } from '../cad/constants';
import { resolveHoodModel } from '../cad/applianceModels';
import type { HoodModel } from '../cad/types';

function HoodThumbnail({ model }: { model: HoodModel }) {
  const steel = model === 'curved-steel' || model === 'tbox-steel';
  const curved = model === 'curved-steel' || model === 'curved-black';
  const framed = model === 'framed-rounded-black';
  const angled = model === 'angled-dual-black' || framed;
  const metal = steel ? '#aab7c3' : '#475569';
  return (
    <svg viewBox="0 0 100 70" className="w-full bg-slate-100" aria-hidden="true">
      <path d="M39 8h22v33H39z" fill={metal} stroke="#64748b"/>
      {curved ? <path d="M8 53Q19 36 50 37Q81 36 92 53L92 58Q50 45 8 58Z" fill={steel ? '#bfcbd5' : '#1e293b'} stroke="#64748b"/> :
        angled ? <>
          <path d="M15 30H85Q90 30 90 36L83 56Q82 61 77 61H23Q18 61 17 56L10 36Q10 30 15 30Z"
            fill="#1e293b" stroke={framed ? '#cbd5e1' : '#475569'} strokeWidth={framed ? 3 : 1}/>
          {!framed && <path d="M13 44H87" stroke="#94a3b8" strokeWidth="2"/>}
        </> : model === 'pyramid-black' ?
          <path d="M39 34h22l31 20v7H8v-7z" fill={metal} stroke="#334155"/> :
          <path d="M9 46h82v14H9z" fill={metal} stroke="#64748b"/>}
      <path d="M42 56h16" stroke={steel ? '#475569' : '#cbd5e1'} strokeLinecap="round" strokeWidth="2"/>
    </svg>
  );
}

export function HoodModelChooser({ value, onChange }: {
  value: HoodModel;
  onChange: (model: HoodModel) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-1.5" data-testid="hood-model-chooser">
      {HOOD_MODEL_ORDER.map(model => <button key={model} type="button"
        aria-label={HOOD_MODELS[model].label} aria-pressed={resolveHoodModel(value) === model} onClick={() => onChange(model)}
        className="min-w-0 overflow-hidden rounded-lg border-2 border-slate-200 bg-white aria-pressed:border-indigo-600">
        <HoodThumbnail model={model}/>
        <span className="block min-h-8 px-1 py-1 text-[10px] font-bold leading-3">{HOOD_MODELS[model].shortLabel}</span>
      </button>)}
    </div>
  );
}
