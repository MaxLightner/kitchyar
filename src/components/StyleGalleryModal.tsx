import { catalogMdfMaterial } from '../cad/catalogMdf';
import { assetUrl, assetThumbnail, assetMaterial, libraryHandleFinishes } from '../cad/assetLibrary';
import { HANDLE_STYLES } from '../cad/handleGeometry';
import React, { useState } from 'react';
import { Check, ExternalLink, ImageOff, Sparkles, X } from 'lucide-react';
import { DOOR_STYLE_META } from '../cad/constants';
import { KITCHEN_STYLE_PRESETS, LEGACY_STYLE_PRESETS, KitchenStylePreset } from '../cad/stylePresets';
import { getResearchStylePreset } from '../cad/researchStyleRecipes';
import {
  STYLE_FAMILIES, STYLE_TONES, getPresetGalleryMetadata, getStyleResearchReferences,
  type StyleFamilyId, type StyleResearchReference,
} from '../cad/styleGalleryCatalog';

interface StyleGalleryModalProps {
  onApplyStyle: (preset: KitchenStylePreset, applyCabinetModel: boolean) => void;
  onClose: () => void;
  /** Home-screen research browsing does not enter or modify a CAD project. */
  browseOnly?: boolean;
  /** Choose a recipe for the wizard without applying it to this scene. */
  smartDesign?: boolean;
}

/** A photo and its separate, executable CAD approximation. */
function ResearchCard({ reference, selected, browseOnly, onSelect }: {reference: StyleResearchReference;selected:boolean;browseOnly:boolean;onSelect:(id:string)=>void}) {
  const preset=getResearchStylePreset(reference.id)!;
  const [imageFailed, setImageFailed] = useState(false);
  const [preview,setPreview]=useState(false);
  const photo=import.meta.env.BASE_URL+'assets/style-research/'+reference.id+'.webp';
  const attributes = [
    ['نما', reference.frontAppearance], ['دستگیره', reference.handles],
    ['کابینت قدی', reference.tallUnits], ['هود', reference.hood],
    ['صفحه', reference.countertop], ['بین‌کابینتی', reference.backsplash],
    ['کف', reference.floor], ['چیدمان', reference.layoutAndDisplay],
  ];
  return (
    <article data-testid={'style-research-' + reference.id}
      className={"rounded-xl border bg-white overflow-hidden min-w-0 flex flex-col "+(selected?"border-indigo-600 ring-2 ring-indigo-500/40":"border-slate-200")}>
      <button type="button" onClick={()=>browseOnly?setPreview(true):onSelect(preset.id)} disabled={browseOnly&&imageFailed}
        data-testid={'style-card-'+preset.id} aria-pressed={!browseOnly&&selected}
        aria-label={(browseOnly?'پیش‌نمایش: ':'انتخاب استایل: ')+reference.title}
        className="aspect-[16/10] bg-slate-100 relative flex items-center justify-center overflow-hidden">
        {!imageFailed?<img src={photo} alt={reference.title} loading="lazy" decoding="async" onError={()=>setImageFailed(true)} className="w-full h-full object-cover"/>:
          <span className="flex flex-col items-center gap-2 text-slate-500 p-3 text-[13px]"><ImageOff className="w-6 h-6"/>تصویر در دسترس نیست</span>}
        <span className="absolute top-2 right-2 px-2 py-1 rounded-md bg-slate-900/85 text-white text-xs font-bold">قابل اعمال (تقریب)</span>
        {selected&&<span className="absolute top-2 left-2 rounded-full bg-indigo-600 p-1 text-white"><Check className="w-4 h-4"/></span>}
      </button>
      {preview&&<div className="fixed inset-0 z-[150] bg-black/80 flex items-center justify-center p-5" role="dialog" aria-label="تصویر مرجع" onClick={()=>setPreview(false)}>
        <div className="max-w-3xl w-full bg-white rounded-xl p-3" onClick={e=>e.stopPropagation()}>
          <div className="flex items-center justify-between p-2"><strong>{reference.title}</strong><button type="button" aria-label="بستن تصویر" onClick={()=>setPreview(false)}><X className="w-6 h-6"/></button></div>
          <img src={photo} alt={reference.title} className="max-h-[70vh] w-full object-contain"/>
          <p className="text-sm p-2">{reference.sourceTitle}</p>
        </div>
      </div>}
      <div className="p-3 space-y-2 flex-1">
        <h4 className="text-sm font-black text-slate-900">{reference.title}</h4>
        <p className="text-[13px] leading-5 text-slate-600">{reference.frontAppearance}</p>
        <button type="button" disabled={imageFailed} className="text-sm text-indigo-700 font-bold" onClick={()=>setPreview(true)}>نمایش کامل عکس</button>
        <div className="flex flex-wrap gap-2" aria-label="متریال انتخاب‌شده از کتابخانه">
          {([['زمینی',preset.cabinetFinish],['هوایی',preset.upperCabinetFinish],['هوایی عمیق',preset.twoTierWallCabinets?preset.wallDeepCabinetFinish:undefined],['قدی',preset.tallCabinetFinish]] as const).map(([label,id])=>{
            const m=id&&catalogMdfMaterial(id);
            return m?<span key={label} title={m.name} className="inline-flex items-center gap-1 text-xs text-slate-700"><img loading="lazy" src={assetUrl(m.files.thumbnail)} alt="" className="w-9 h-9 object-cover rounded border"/><span>{label}: {m.brand} {m.code}</span></span>:null;
          })}
          {([['صفحه',preset.countertopFinish],['بین‌کابینتی',preset.backsplashFinish],['کف',preset.floorFinish]] as const).map(([label,id])=>id?<span key={label} className="inline-flex items-center gap-1 text-xs text-slate-700"><img loading="lazy" src={assetThumbnail(id)} alt="" className="w-9 h-9 object-cover rounded border"/><span>{label}: {assetMaterial(id)?.name??id}</span></span>:null)}
        </div>
        <div className="text-xs leading-5 text-slate-700">
          درب زمینی: {DOOR_STYLE_META[preset.doorStyle].shortLabel} · هوایی: {DOOR_STYLE_META[preset.upperDoorStyle??preset.doorStyle].shortLabel}<br/>
          دستگیره: {HANDLE_STYLES.find(s=>s.id===preset.handleStyle)?.label} {libraryHandleFinishes.find(f=>f.id===preset.handleFinish)?.name} · هود {preset.defaultHoodKind==='hidden'?'مخفی':'اکسپوز'}
        </div>
        
        <a href={reference.sourceUrl} target="_blank" rel="noopener noreferrer"
          className="text-[13px] font-bold text-indigo-700 hover:underline break-words inline-flex items-center gap-1">
          <ExternalLink className="w-3.5 h-3.5 shrink-0" /> {reference.sourceTitle}
        </a>
        <details className="text-[13px] text-slate-600">
          <summary className="cursor-pointer font-bold text-slate-700 py-1">مشخصات مرجع</summary>
          <dl className="space-y-1.5 pt-1">
            {attributes.map(([label, value]) => (
              <div key={label} className="leading-5">
                <dt className="inline font-bold text-slate-800">{label}: </dt>
                <dd className="inline">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 leading-5 text-slate-500">{reference.readiness}</p>
          <p className="mt-1 leading-5 text-slate-500">{reference.materialInterpretation}</p>
          <p className="mt-1 leading-5 text-slate-500">{reference.sourceStatus}</p>
        </details>
      </div>
    </article>
  );
}

export const StyleGalleryModal: React.FC<StyleGalleryModalProps> = ({
  onApplyStyle,
  onClose,
  browseOnly = false,
  smartDesign = false,
}) => {
  const [activeFamily, setActiveFamily] = useState<StyleFamilyId>('linear');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const applying=false;
  const [applyCabinetModel, setApplyCabinetModel] = useState(true);

  const family = STYLE_FAMILIES.find(item => item.id === activeFamily)!;
  const selectedPreset = KITCHEN_STYLE_PRESETS.find(preset => {
    const metadata = getPresetGalleryMetadata(preset.id);
    return preset.id === selectedId && metadata?.family === activeFamily && !metadata.referenceOnly;
  }) || null;

  const selectCategory = (category: StyleFamilyId) => {
    if (applying || category === activeFamily) return;
    setActiveFamily(category);
    setSelectedId(null);
  };

  // Both legacy and reviewed photo recipes use the same local apply path.
  const handleConfirmApply = () => {
    if(browseOnly||!selectedPreset||applying)return;
    // The same vetted local recipe is used in both the CAD and wizard;
    // obsolete network JSON must not override handle types or material IDs.
    onApplyStyle(selectedPreset,smartDesign||applyCabinetModel);
    onClose();
  };

  return (
    <div dir="rtl" data-testid="style-gallery-modal"
      className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-6"
      role="dialog" aria-modal="true" aria-label="انتخاب استایل آشپزخانه از روی عکس">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden">
        <header className="flex items-center justify-between px-4 py-3 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-500 shrink-0" />
            <div>
              <h2 className="text-base font-black text-slate-900">{smartDesign?'استایل طراحی هوشمند':'استایل آشپزخانه'}</h2>
              <p className="text-[13px] text-slate-500">یک سبک انتخاب کنید و نمونه‌های روشن و تیره را ببینید.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="بستن گالری استایل"
            className="h-9 w-9 rounded-lg hover:bg-slate-100 text-slate-500 inline-flex items-center justify-center shrink-0">
            <X className="w-5 h-5" />
          </button>
        </header>

        <div role="tablist" aria-label="سبک آشپزخانه" className="shrink-0 border-b border-slate-200 px-3 py-2 sm:px-4">
          <div className="grid grid-flow-col auto-cols-fr gap-0.5 rounded-lg bg-slate-100 p-0.5">
            {STYLE_FAMILIES.map(tab => (
              <button key={tab.id} id={'style-tab-' + tab.id} data-testid={'style-category-' + tab.id}
                type="button" role="tab" aria-label={tab.title} aria-selected={activeFamily === tab.id}
                aria-controls="style-category-panel" disabled={applying}
                onClick={() => selectCategory(tab.id)}
                className={'min-w-0 whitespace-nowrap rounded-md px-0.5 py-2 text-[10px] sm:text-xs font-bold transition ' +
                  (activeFamily === tab.id ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-700 hover:bg-white')}>
                {({linear:"خطی",stepped:"پلکانی",integrated:"مینیمال",mixed:"ترکیبی",shaker:"شیکر","luxury-frame":"انزو",classic:"کلاسیک"} as Record<string,string>)[tab.id]??tab.label}
              </button>
            ))}
          </div>
        </div>

        <div key={activeFamily} id="style-category-panel" role="tabpanel"
          aria-labelledby={'style-tab-' + activeFamily}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4">
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-black text-slate-900">{family.title}</h3>
              <p className="text-[13px] leading-5 mt-1 text-slate-600">{family.definition}</p>
              <p className="mt-1 text-[13px] leading-5 text-slate-500">نمونه‌ها بر اساس متریال موجود و امکانات فعلی قابل اعمال‌اند؛ تفاوت با عکس کنار هر نمونه مشخص شده است.</p>
            </div>

          </div>
          {STYLE_TONES.map((tone, index) => {
            const presets = LEGACY_STYLE_PRESETS.filter(preset => {
              const meta = getPresetGalleryMetadata(preset.id);
              // The older ornate image is superseded by the research references,
              // but its preset ID remains in the CAD catalog for compatibility.
              return meta?.family === activeFamily && meta.tone === tone.id && !meta.referenceOnly;
            });
            const references = getStyleResearchReferences(activeFamily, tone.id);
            return (
              <section key={tone.id} data-testid={'style-tone-' + tone.id} aria-label={tone.label}
                className={index === 0 ? 'pb-5' : 'border-t border-slate-200 pt-4 pb-2'}>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-sm font-black text-slate-800">{tone.label}</h3>
                  <span className="text-[13px] text-slate-500">{presets.length + references.length} نمونه</span>
                </div>
                {!presets.length && !references.length ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
                    هنوز نمونه‌ای برای این تم آماده نشده است.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-start">
                    {presets.map(preset => {
                      const isSelected = preset.id === selectedId;
                      return (
                        <button key={preset.id} type="button" data-testid={'style-card-' + preset.id}
                          aria-pressed={isSelected} disabled={applying || browseOnly}
                          onClick={() => setSelectedId(preset.id)}
                          className={'text-right rounded-xl border bg-white overflow-hidden flex flex-col justify-between transition ' +
                            (browseOnly ? 'border-slate-200 cursor-default' : isSelected ? 'border-indigo-600 ring-2 ring-indigo-500/40 shadow-lg bg-indigo-50/20' : 'border-slate-200 hover:border-indigo-400 hover:shadow-md')}>
                          <div className="w-full">
                            <div className="aspect-[16/10] bg-slate-100 overflow-hidden relative">
                              <img src={import.meta.env.BASE_URL+preset.image.replace(/^\.\//,'')} alt={preset.title} loading="lazy" className="w-full h-full object-cover" />
                              <span className="absolute top-2 right-2 px-2 py-1 rounded-md bg-emerald-800/90 text-white text-xs font-bold">
                                قابل اعمال
                              </span>
                              {isSelected && (
                                <span className="absolute top-2 left-2 w-6 h-6 rounded-full bg-indigo-600 text-white inline-flex items-center justify-center shadow">
                                  <Check className="w-3.5 h-3.5" />
                                </span>
                              )}
                            </div>
                            <div className="p-3 space-y-1.5">
                              <h4 className="text-sm font-black text-slate-900">{preset.title}</h4>
                              <p className="text-[13px] text-slate-500 leading-5">{preset.subtitle}</p>
                              <div className="flex flex-wrap gap-2" aria-label="متریال واقعی قابل اعمال">
                                {[...new Set([preset.cabinetFinish,preset.upperCabinetFinish,preset.wallDeepCabinetFinish])].map(id => {
                                  const material = id && catalogMdfMaterial(id);
                                  return material ? <span key={id} title={material.name} className="inline-flex items-center gap-1 text-[12px] leading-4 text-slate-700">
                                    <img src={assetUrl(material.files.thumbnail)} alt="" loading="lazy" className="w-8 h-8 object-cover rounded border border-slate-200" />
                                    <span>{material.brand} {material.code}</span>
                                  </span> : null;
                                })}
                              </div>
                              <div className="flex flex-wrap gap-1 pt-0.5 text-[13px] font-bold text-slate-600">
                                <span className="px-1.5 py-0.5 rounded bg-slate-100">درب: {DOOR_STYLE_META[preset.doorStyle].shortLabel}</span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100">دستگیره: {HANDLE_STYLES.find(style => style.id === preset.handleStyle)?.label}</span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100">هود: {preset.defaultHoodKind === 'chimney' ? 'اکسپوز' : 'مخفی'}</span>
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                    {references.map(reference => <ResearchCard key={reference.id} reference={reference} selected={selectedId==='research-'+reference.id} browseOnly={browseOnly} onSelect={setSelectedId}/>)}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        {browseOnly ? (
          <footer className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
            <p className="text-[13px] text-slate-600">مرور گالری بدون باز کردن پروژه؛ اعمال استایل از محیط طراحی انجام می‌شود.</p>
            <button type="button" onClick={onClose} className="h-9 px-5 rounded-lg bg-indigo-600 text-white text-sm font-bold shrink-0">بستن</button>
          </footer>
        ) : (
        <footer className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-[13px] font-bold text-slate-600 truncate">
            {selectedPreset ? `انتخاب‌شده: ${selectedPreset.title}` : 'برای اعمال، یک استایل فعلی انتخاب کنید'}
          </div>
          {!smartDesign&&<label className="inline-flex items-center gap-2 text-sm font-bold text-slate-700">
            <input type="checkbox" checked={applyCabinetModel} disabled={applying}
              onChange={event => setApplyCabinetModel(event.target.checked)} />
            فرم در و مدل کابینت هم اعمال شود
          </label>}
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onClose}
              className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[13px] font-bold transition">
              انصراف
            </button>
            <button type="button" data-testid="apply-selected-style-btn" disabled={!selectedPreset || applying} onClick={handleConfirmApply}
              className="h-9 px-5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:text-slate-500 text-white text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 transition active:scale-95">
              <Check className="w-3.5 h-3.5" />
              <span>{smartDesign?'انتخاب برای طراحی':'اعمال استایل'}</span>
            </button>
          </div>
        </footer>
        )}
      </div>
    </div>
  );
};
