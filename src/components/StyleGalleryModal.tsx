import { HANDLE_STYLES } from '../cad/handleGeometry';
import React, { useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { DOOR_STYLE_META } from '../cad/constants';
import { KITCHEN_STYLE_PRESETS, KitchenStylePreset } from '../cad/stylePresets';

// Gallery navigation is deliberately independent of DesignStyle, which is used by
// cabinet generation. A gallery category never adds a manufacturing mode.
type GalleryCategory = 'classic' | 'neoclassic' | 'modern' | 'minimalist' | 'fantasy';
type GalleryTone = 'light' | 'dark';

const STYLE_TABS: ReadonlyArray<{ id: GalleryCategory; label: string }> = [
  { id: 'classic', label: 'کلاسیک' },
  { id: 'neoclassic', label: 'نئوکلاسیک' },
  { id: 'modern', label: 'مدرن' },
  { id: 'minimalist', label: 'مدرن مینیمال' },
  { id: 'fantasy', label: 'فانتزی' },
];

const TONES: ReadonlyArray<{ id: GalleryTone; label: string }> = [
  { id: 'light', label: 'تم روشن' },
  { id: 'dark', label: 'تم تیره' },
];

type GalleryMetadata = { category: GalleryCategory; tone: GalleryTone; referenceOnly?: boolean };
// Explicit classification by design language and dominant cabinet tone.
// The ornate classic photo is not a valid classic preset: the current engine
// only produces the neoclassic CNC front, not the pictured carving and moldings.
const GALLERY_METADATA: Record<string, GalleryMetadata> = {
  'reference-classic': { category: 'classic', tone: 'light', referenceOnly: true },
  'reference-white': { category: 'neoclassic', tone: 'light' },
  'soft-cream': { category: 'neoclassic', tone: 'light' },
  'reference-green': { category: 'neoclassic', tone: 'dark' },
  'modern-oak': { category: 'modern', tone: 'light' },
  'walnut-sage': { category: 'modern', tone: 'dark' },
  'reference-grey': { category: 'modern', tone: 'dark' },
  'reference-cream': { category: 'minimalist', tone: 'light' },
  'graphite': { category: 'minimalist', tone: 'dark' },
};

function galleryMetadata(preset: KitchenStylePreset): GalleryMetadata {
  return GALLERY_METADATA[preset.id] ?? {
    category: preset.designStyle === 'neoclassic' ? 'neoclassic' : 'modern',
    tone: ['charcoal', 'walnut', 'navy-matte'].includes(preset.cabinetFinish) ? 'dark' : 'light',
  };
}

interface StyleGalleryModalProps {
  onApplyStyle: (preset: KitchenStylePreset, applyCabinetModel: boolean) => void;
  onClose: () => void;
}

export const StyleGalleryModal: React.FC<StyleGalleryModalProps> = ({
  onApplyStyle,
  onClose,
}) => {
  const [activeCategory, setActiveCategory] = useState<GalleryCategory>('modern');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [applyCabinetModel, setApplyCabinetModel] = useState(true);

  const selectedPreset =
    KITCHEN_STYLE_PRESETS.find((p) => p.id === selectedId &&
      galleryMetadata(p).category === activeCategory &&
      !galleryMetadata(p).referenceOnly) || null;

  const selectCategory = (category: GalleryCategory) => {
    if (applying || category === activeCategory) return;
    setActiveCategory(category);
    setSelectedId(null);
  };

  const handleConfirmApply = async () => {
    if (!selectedPreset || applying) return;
    setApplying(true);
    let resolved: KitchenStylePreset = selectedPreset;
    try {
      const resp = await fetch(`./assets/styles/${selectedPreset.id}.json`, {
        cache: 'no-store',
      });
      if (resp.ok) {
        const parsed = (await resp.json()) as Partial<KitchenStylePreset>;
        if (parsed && parsed.cabinetFinish && parsed.doorStyle) {
          resolved = { ...selectedPreset, ...parsed };
        }
      }
    } catch {
      // Fallback safely to embedded preset metadata
    } finally {
      setApplying(false);
    }
    onApplyStyle(resolved, applyCabinetModel);
    onClose();
  };

  return (
    <div
      dir="rtl"
      data-testid="style-gallery-modal"
      className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="انتخاب استایل آشپزخانه از روی عکس"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <div>
              <h2 className="text-sm font-black text-slate-900">استایل آشپزخانه</h2>
              <p className="text-[13px] text-slate-500">
                سبک و تم را انتخاب کنید؛ سپس نمونه قابل‌اعمال را تأیید کنید.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن گالری استایل"
            className="h-8 w-8 rounded-lg hover:bg-slate-100 text-slate-500 inline-flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div role="tablist" aria-label="سبک آشپزخانه" className="shrink-0 border-b border-slate-200 px-3 py-2 sm:px-4">
          <div className="flex gap-1.5 overflow-x-auto rounded-xl bg-slate-100 p-1">
            {STYLE_TABS.map(tab => (
              <button
                key={tab.id}
                id={'style-tab-' + tab.id}
                data-testid={'style-category-' + tab.id}
                type="button"
                role="tab"
                aria-selected={activeCategory === tab.id}
                aria-controls="style-category-panel"
                disabled={applying}
                onClick={() => selectCategory(tab.id)}
                className={'shrink-0 flex-1 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-bold transition ' +
                  (activeCategory === tab.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-700 hover:bg-white')}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div
          key={activeCategory}
          id="style-category-panel"
          role="tabpanel"
          aria-labelledby={'style-tab-' + activeCategory}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-3"
        >
          {TONES.map((tone, index) => {
            const presets = KITCHEN_STYLE_PRESETS.filter(preset => {
              const meta = galleryMetadata(preset);
              return meta.category === activeCategory && meta.tone === tone.id;
            });
            return (
              <section
                key={tone.id}
                data-testid={'style-tone-' + tone.id}
                aria-label={tone.label}
                className={index === 0 ? 'pb-4' : 'border-t border-slate-200 pt-4 pb-2'}
              >
                <h3 className="mb-3 text-sm font-black text-slate-800">{tone.label}</h3>
                {presets.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
                    هنوز نمونه قابل‌اعمال برای این تم آماده نشده است.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {presets.map(preset => {
                      const referenceOnly = !!galleryMetadata(preset).referenceOnly;
                      const isSelected = preset.id === selectedId;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          data-testid={'style-card-' + preset.id}
                          aria-pressed={isSelected}
                          disabled={applying || referenceOnly}
                          onClick={() => setSelectedId(preset.id)}
                          className={'text-right rounded-xl border bg-white overflow-hidden flex flex-col justify-between transition ' +
                            (referenceOnly
                              ? 'border-slate-200 cursor-default'
                              : isSelected
                                ? 'border-indigo-600 ring-2 ring-indigo-500/40 shadow-lg bg-indigo-50/20'
                                : 'border-slate-200 hover:border-indigo-400 hover:shadow-md')}
                        >
                          <div className="w-full">
                            <div className="aspect-[16/10] bg-slate-100 overflow-hidden relative">
                              <img
                                src={preset.image}
                                alt={referenceOnly ? 'مرجع کلاسیک روشن' : preset.title}
                                loading="lazy"
                                className="w-full h-full object-cover"
                              />
                              {referenceOnly && (
                                <span className="absolute top-2 right-2 px-2 py-1 rounded-md bg-slate-900/85 text-white text-xs font-bold">
                                  فقط مرجع طراحی
                                </span>
                              )}
                              {isSelected && (
                                <span className="absolute top-2 left-2 w-6 h-6 rounded-full bg-indigo-600 text-white inline-flex items-center justify-center shadow">
                                  <Check className="w-3.5 h-3.5" />
                                </span>
                              )}
                            </div>
                            <div className="p-3 space-y-1.5">
                              <div className="text-sm font-black text-slate-900">
                                {referenceOnly ? 'کلاسیک روشن ابزارخورده' : preset.title}
                              </div>
                              {referenceOnly ? (
                                <p className="text-[13px] text-slate-500 leading-5">
                                  برای اعمال این طرح باید مدل درب برجسته، تاج و تزئینات کلاسیک آماده شوند.
                                </p>
                              ) : (
                                <>
                                  <p className="text-[13px] text-slate-500 leading-5">{preset.subtitle}</p>
                                  <div className="flex flex-wrap gap-1 pt-0.5 text-[13px] font-bold text-slate-600">
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100">
                                      درب: {DOOR_STYLE_META[preset.doorStyle].shortLabel}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100">
                                      دستگیره: {HANDLE_STYLES.find(style => style.id === preset.handleStyle)?.label}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100">
                                      هود: {preset.defaultHoodKind === 'chimney' ? 'اکسپوز' : 'مخفی'}
                                    </span>
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-[13px] font-bold text-slate-600 truncate">
            {selectedPreset
              ? `انتخاب‌شده: ${selectedPreset.title}`
              : 'یک نمونه قابل‌اعمال انتخاب کنید'}
          </div>
          <label className="inline-flex items-center gap-2 text-sm font-bold text-slate-700">
            <input type="checkbox" checked={applyCabinetModel} disabled={applying}
              onChange={event => setApplyCabinetModel(event.target.checked)} />
            مدل کابینت هم اعمال شود
          </label>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[13px] font-bold transition"
            >
              انصراف
            </button>
            <button
              type="button"
              data-testid="apply-selected-style-btn"
              disabled={!selectedPreset || applying}
              onClick={handleConfirmApply}
              className="h-9 px-5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:text-slate-500 text-white text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 transition active:scale-95"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{applying ? 'در حال اعمال...' : 'اعمال استایل'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
