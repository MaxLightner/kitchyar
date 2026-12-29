import React from 'react';

type OptionValue = string | number;

/** Explicit, touch-sized options above the existing dock, without changing project state. */
export function ToolOptionBar<T extends OptionValue>({label,testId,value,options,onPick}:{
  label:string;
  testId:string;
  value:T;
  options:readonly {value:T;label:string}[];
  onPick:(value:T)=>void;
}){
  return <div dir="rtl" data-testid={testId} className="absolute bottom-full mb-16 inset-x-2 z-50 flex justify-center pointer-events-none">
    <div role="group" aria-label={label} className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border bg-white p-1.5 shadow-xl">
      {options.map(option=><button key={option.value} type="button" data-testid={testId+'-'+option.value}
        aria-pressed={value===option.value} onClick={()=>onPick(option.value)}
        className={'h-10 min-w-10 shrink-0 rounded-lg border px-2 text-sm font-bold whitespace-nowrap '+(value===option.value?'bg-indigo-600 text-white border-indigo-600':'bg-white text-slate-800 border-slate-300')}>
        {option.label}
      </button>)}
    </div>
  </div>;
}
