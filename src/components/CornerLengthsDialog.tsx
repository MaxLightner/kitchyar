import { useState } from 'react';

export type CornerLeg = { name: string; length: number; min: number; max: number };

export function CornerLengthsDialog({ legs, editing, onApply, onClose }: {
  legs: [CornerLeg, CornerLeg];
  editing: boolean;
  onApply: (lengthA: number, lengthB: number) => string | undefined;
  onClose: () => void;
}) {
  const [lengthA, setLengthA] = useState(String(legs[0].length));
  const [lengthB, setLengthB] = useState(String(legs[1].length));
  const [error, setError] = useState('');
  const lengths = [lengthA, lengthB];
  const setLengths = [setLengthA, setLengthB];
  return <div className="fixed inset-0 z-[140] grid place-items-center bg-black/45 p-4" dir="rtl">
    <form role="dialog" aria-modal="true" aria-labelledby="corner-lengths-title"
      className="grid w-full max-w-sm gap-3 rounded-xl bg-white p-5 shadow-xl"
      onSubmit={event => {
        event.preventDefault();
        setError(onApply(Number(lengthA), Number(lengthB)) ?? '');
      }}>
      <h2 id="corner-lengths-title" className="font-extrabold">{editing ? 'اندازه‌های کنج L' : 'درج کنج L'}</h2>
      {legs.map((leg, i) => <label key={i} className="grid gap-1 text-sm font-bold">
        {i === 0 ? 'طول ضلع اول' : 'طول ضلع دوم'} (cm)
        <span className="font-normal text-slate-600">{leg.name} · {leg.min} تا {leg.max}</span>
        <input type="number" required inputMode="decimal" step="0.01" min={leg.min} max={leg.max}
          aria-label={i === 0 ? 'طول ضلع اول' : 'طول ضلع دوم'}
          data-testid={i === 0 ? 'corner-length-a' : 'corner-length-b'}
          value={lengths[i]} onChange={e => setLengths[i](e.target.value)}
          className="h-11 rounded-lg border px-3 text-left" dir="ltr"/>
      </label>)}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="h-11 flex-1 rounded-lg bg-indigo-700 px-3 font-bold text-white">اعمال اندازه‌ها</button>
        <button type="button" onClick={onClose} className="h-11 rounded-lg border px-4 font-bold">انصراف</button>
      </div>
    </form>
  </div>;
}
