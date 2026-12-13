import type { SelectionMode } from '../cad/types';
export function SelectionModeSwitch({selectionMode,onChange}:{selectionMode:SelectionMode;onChange:(mode:SelectionMode)=>void}){return (
<div
        role="group"
        aria-label="سوئیچ حالت انتخاب"
        data-testid="selection-mode-switch"
        className="w-9 rounded-xl bg-slate-900 border-2 border-slate-700 p-0.5 flex flex-col gap-0.5 shadow-inner shrink-0"
      >
        <button
          type="button"
          onClick={() => onChange('add')}
          aria-pressed={selectionMode === 'add'}
          aria-label="افزودن به انتخاب (جمع +)"
          title="بالا: افزودن به انتخاب (+)"
          data-testid="sel-mode-add"
          className={`h-6 w-full rounded-t-lg text-[13px] font-black flex items-center justify-center transition ${
            selectionMode === 'add'
              ? 'bg-emerald-500 text-white shadow-sm ring-1 ring-emerald-300'
              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
          }`}
        >
          +
        </button>
        <button
          type="button"
          onClick={() => onChange('single')}
          aria-pressed={selectionMode === 'single'}
          aria-label="انتخاب تکی (وسط ●)"
          title="وسط: انتخاب تکی"
          data-testid="sel-mode-single"
          className={`h-5 w-full text-[13px] font-black flex items-center justify-center transition ${
            selectionMode === 'single'
              ? 'bg-slate-200 text-slate-950 shadow-sm'
              : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
          }`}
        >
          ●
        </button>
        <button
          type="button"
          onClick={() => onChange('subtract')}
          aria-pressed={selectionMode === 'subtract'}
          aria-label="کم کردن از انتخاب (منها −)"
          title="پایین: کم کردن از انتخاب (−)"
          data-testid="sel-mode-subtract"
          className={`h-6 w-full rounded-b-lg text-[13px] font-black flex items-center justify-center transition ${
            selectionMode === 'subtract'
              ? 'bg-rose-500 text-white shadow-sm ring-1 ring-rose-300'
              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
          }`}
        >
          −
        </button>
      </div>

);}
