import { useState } from 'react';
import { MATERIAL_LIST } from './materials';
import type { JoineryMode, MaterialId, UnitAssembly, UnitCategory } from './types';

export interface UnitBuilderV2Props {
  initialUnit?: UnitAssembly;
  boxTitle?: string;
  library?: UnitAssembly[];
  onSaveUnit?: (unit: UnitAssembly) => void;
  onSaveToBox?: (unit: UnitAssembly) => void;
  onPlaceInKitchen?: (unit: UnitAssembly) => void;
  onClose?: () => void;
}

function makeDefaultUnit(): UnitAssembly {
  return {
    schemaVersion: 1,
    id: `ub_${Date.now()}`,
    nameFa: 'کمد سفارشی ۱۲۰×۲۲۰',
    category: 'wardrobe',
    worldXmm: 0,
    worldZmm: 0,
    rotationDeg: 0,
    updatedAt: Date.now(),
    neighbors: [],
    structure: {
      widthMm: 1200,
      heightMm: 2200,
      depthMm: 600,
      panelThicknessMm: 16,
      backThicknessMm: 3,
      hasBackPanel: true,
      hasPlinth: true,
      plinthHeightMm: 100,
      hasTopPanel: true,
      hasBottomPanel: true,
      hasWaterfallLeft: false,
      hasWaterfallRight: false,
      joinery: 'between',
      slopeTopLeftDeltaMm: 0,
      slopeTopRightDeltaMm: 0,
      carcassMaterialId: 'white_matte',
      frontMaterialId: 'natural_oak',
      backMaterialId: 'back_hdf',
      continuousGrain: true,
      extraPanels: [],
    },
    rootRegion: {
      id: 'reg_root',
      labelFa: 'فضای اصلی',
      pieces: [],
    },
  };
}

export function UnitBuilderV2({
  initialUnit,
  boxTitle,
  library = [],
  onSaveUnit,
  onSaveToBox,
  onPlaceInKitchen,
  onClose,
}: UnitBuilderV2Props) {
  const [unit, setUnit] = useState<UnitAssembly>(() => (initialUnit ? structuredClone(initialUnit) : makeDefaultUnit()));
  const s = unit.structure;

  const patchStruct = (patch: Partial<UnitAssembly['structure']>) =>
    setUnit((prev) => ({ ...prev, updatedAt: Date.now(), structure: { ...prev.structure, ...patch } }));

  const addShelf = () => {
    setUnit((prev) => {
      const nextCount = prev.rootRegion.pieces.filter((p) => p.type === 'shelf').length + 1;
      const offsetYmm = Math.round((prev.structure.heightMm - (prev.structure.hasPlinth ? prev.structure.plinthHeightMm : 0)) * (nextCount / (nextCount + 1)));
      return {
        ...prev,
        updatedAt: Date.now(),
        rootRegion: {
          ...prev.rootRegion,
          pieces: [
            ...prev.rootRegion.pieces,
            {
              id: `shelf_${Date.now()}`,
              type: 'shelf',
              labelFa: `طبقه ${nextCount}`,
              offsetYmm,
              offsetMode: 'auto',
              heightMm: prev.structure.panelThicknessMm,
              heightMode: 'locked',
              frontSetbackMm: 10,
              depthMode: 'auto',
              thicknessMm: prev.structure.panelThicknessMm,
              construction: 'single',
            },
          ],
        },
      };
    });
  };

  const addRod = () => {
    setUnit((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      rootRegion: {
        ...prev.rootRegion,
        pieces: [
          ...prev.rootRegion.pieces,
          {
            id: `rod_${Date.now()}`,
            type: 'hanging_rod',
            labelFa: 'رگال لباس',
            offsetYmm: Math.round((prev.structure.heightMm - (prev.structure.hasPlinth ? prev.structure.plinthHeightMm : 0)) * 0.78),
            offsetMode: 'auto',
            heightMm: 24,
            heightMode: 'locked',
            frontSetbackMm: 0,
            depthMode: 'auto',
            thicknessMm: 24,
            construction: 'single',
          },
        ],
      },
    }));
  };

  const removePiece = (id: string) =>
    setUnit((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      rootRegion: { ...prev.rootRegion, pieces: prev.rootRegion.pieces.filter((p) => p.id !== id) },
    }));

  return (
    <div data-testid="unit-builder" dir="rtl" className="fixed inset-0 z-[120] flex flex-col bg-slate-50 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b bg-white px-4 py-3 shadow-sm">
        <div>
          <strong className="text-base">کارگاه یونیت سفارشی V2</strong>
          {boxTitle && <span className="mr-2 text-xs text-slate-500">({boxTitle})</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          {onSaveUnit && (
            <button type="button" onClick={() => onSaveUnit(unit)} className="rounded-lg border px-3 py-1.5 text-xs font-bold hover:bg-slate-100">
              ذخیره در کتابخانه
            </button>
          )}
          {onSaveToBox && (
            <button type="button" onClick={() => onSaveToBox(unit)} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700">
              ذخیره روی یونیت
            </button>
          )}
          {onPlaceInKitchen && (
            <button type="button" onClick={() => onPlaceInKitchen(unit)} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700">
              قرار دادن در آشپزخانه
            </button>
          )}
          {onClose && (
            <button type="button" onClick={onClose} className="rounded-lg border px-3 py-1.5 text-xs font-bold hover:bg-slate-100">
              بازگشت
            </button>
          )}
        </div>
      </header>

      <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 md:grid-cols-3">
        <section className="space-y-3 rounded-xl border bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold">مشخصات و ابعاد (میلی‌متر)</h3>
          <label className="block text-xs">
            نام یونیت
            <input value={unit.nameFa} onChange={(e) => setUnit((p) => ({ ...p, nameFa: e.target.value }))} className="mt-1 w-full rounded border px-2 py-1.5 text-sm" />
          </label>
          <label className="block text-xs">
            دسته
            <select value={unit.category} onChange={(e) => setUnit((p) => ({ ...p, category: e.target.value as UnitCategory }))} className="mt-1 w-full rounded border px-2 py-1.5 text-sm">
              <option value="wardrobe">کمد</option>
              <option value="island">جزیره</option>
              <option value="shelf">شلف / قدی</option>
              <option value="tv_unit">تی‌وی وال</option>
              <option value="vitrine">ویترین</option>
            </select>
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className="text-xs">عرض (mm)<input type="number" min={300} max={4000} value={s.widthMm} onChange={(e) => patchStruct({ widthMm: +e.target.value || 600 })} className="mt-1 w-full rounded border px-2 py-1" /></label>
            <label className="text-xs">ارتفاع (mm)<input type="number" min={400} max={3200} value={s.heightMm} onChange={(e) => patchStruct({ heightMm: +e.target.value || 2200 })} className="mt-1 w-full rounded border px-2 py-1" /></label>
            <label className="text-xs">عمق (mm)<input type="number" min={200} max={1200} value={s.depthMm} onChange={(e) => patchStruct({ depthMm: +e.target.value || 600 })} className="mt-1 w-full rounded border px-2 py-1" /></label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs">پاخور (mm)<input type="number" min={0} max={250} value={s.plinthHeightMm} onChange={(e) => patchStruct({ plinthHeightMm: +e.target.value || 0, hasPlinth: (+e.target.value || 0) > 0 })} className="mt-1 w-full rounded border px-2 py-1" /></label>
            <label className="text-xs">اتصال
              <select value={s.joinery} onChange={(e) => patchStruct({ joinery: e.target.value as JoineryMode })} className="mt-1 w-full rounded border px-2 py-1">
                <option value="between">بین دو پهلو</option>
                <option value="on_top">روی پهلو</option>
                <option value="miter">فارسی‌بر</option>
              </select>
            </label>
          </div>
          <label className="block text-xs">
            متریال بدنه
            <select value={s.carcassMaterialId} onChange={(e) => patchStruct({ carcassMaterialId: e.target.value as MaterialId })} className="mt-1 w-full rounded border px-2 py-1">
              {MATERIAL_LIST.map((m) => <option key={m.id} value={m.id}>{m.nameFa}</option>)}
            </select>
          </label>
          <label className="block text-xs">
            متریال نما
            <select value={s.frontMaterialId} onChange={(e) => patchStruct({ frontMaterialId: e.target.value as MaterialId })} className="mt-1 w-full rounded border px-2 py-1">
              {MATERIAL_LIST.map((m) => <option key={m.id} value={m.id}>{m.nameFa}</option>)}
            </select>
          </label>
        </section>

        <section className="space-y-3 rounded-xl border bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">اجزای داخلی ({unit.rootRegion.pieces.length})</h3>
            <div className="flex gap-1">
              <button type="button" onClick={addShelf} className="rounded border px-2 py-1 text-xs font-bold hover:bg-slate-100">+ طبقه</button>
              <button type="button" onClick={addRod} className="rounded border px-2 py-1 text-xs font-bold hover:bg-slate-100">+ رگال</button>
            </div>
          </div>
          <ul className="space-y-1.5 text-xs">
            {unit.rootRegion.pieces.length === 0 && <li className="text-slate-400">هنوز جزء داخلی اضافه نشده است.</li>}
            {unit.rootRegion.pieces.map((p) => (
              <li key={p.id} className="flex items-center justify-between rounded border px-2 py-1.5">
                <span>{p.labelFa} — ارتفاع {p.offsetYmm}mm</span>
                <button type="button" onClick={() => removePiece(p.id)} className="text-rose-600 font-bold">حذف</button>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-3 rounded-xl border bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold">پیش‌نمایش ابعاد و کتابخانه</h3>
          <div className="rounded-lg border border-dashed bg-slate-50 p-4 text-center text-xs text-slate-600">
            <p className="font-bold text-slate-800">{unit.nameFa}</p>
            <p className="mt-1">{(s.widthMm / 10).toFixed(0)} × {(s.heightMm / 10).toFixed(0)} × {(s.depthMm / 10).toFixed(0)} cm</p>
            <p className="mt-2 text-[11px] text-slate-500">خروجی کات‌مستر و نمای سه‌بعدی آشپزخانه به‌صورت خودکار از همین مدل تولید می‌شود.</p>
          </div>
          {library.length > 0 && (
            <div className="space-y-1.5">
              <strong className="block text-xs text-slate-600">یونیت‌های ذخیره‌شده</strong>
              {library.map((item) => (
                <button key={item.id} type="button" onClick={() => setUnit(structuredClone(item))} className="w-full rounded border px-2.5 py-1.5 text-right text-xs hover:bg-indigo-50">
                  {item.nameFa} ({Math.round(item.structure.widthMm / 10)}cm)
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
