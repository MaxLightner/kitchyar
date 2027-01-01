import React, { useState } from 'react';
import { Check, Delete, X } from 'lucide-react';

interface NumericKeypadProps {
  title: string;
  initialCm: number;
  unitLabel?: string;
  minCm?: number;
  maxCm?: number;
  onConfirm: (valueCm: number) => void;
  onClose: () => void;
}

export const NumericKeypad: React.FC<NumericKeypadProps> = ({
  title,
  initialCm,
  unitLabel = 'cm',
  minCm = 1,
  maxCm = 400,
  onConfirm,
  onClose,
}) => {
  const [buf, setBuf] = useState(String(Math.round(initialCm * 10) / 10));
  const [dirty, setDirty] = useState(false);

  const press = (k: string) => {
    if (k === 'clear') {
      setBuf('');
      setDirty(true);
      return;
    }
    if (k === 'back') {
      setBuf((prev) => (prev.length > 0 ? prev.slice(0, -1) : ''));
      setDirty(true);
      return;
    }
    if (k === '.' && buf.includes('.')) return;
    setBuf((prev) => (!dirty ? k : prev + k));
    setDirty(true);
  };

  const num = Number(buf);
  const valid = buf !== '' && Number.isFinite(num) && num >= minCm && num <= maxCm;

  const confirm = () => {
    if (valid) onConfirm(num);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 p-4"
      onClick={onClose}
      role="dialog"
      aria-label={title}
    >
      <div
        className="w-72 rounded-2xl bg-white border border-slate-200 shadow-xl p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold text-slate-900">{title}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="h-9 w-9 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          dir="ltr"
          className={`flex items-baseline justify-between px-3 py-2.5 rounded-xl border mb-3 font-mono tabular-nums ${
            valid ? 'border-slate-300 bg-slate-50 text-slate-900' : 'border-amber-500 bg-amber-50 text-amber-800'
          }`}
        >
          <span className="text-2xl font-semibold">{buf || '0'}</span>
          <span className="text-xs text-slate-500">{unitLabel}</span>
        </div>

        <div className="grid grid-cols-3 gap-2 mb-3" dir="ltr">
          {['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', 'back'].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => press(k)}
              aria-label={k === 'back' ? 'حذف رقم' : k}
              className="h-12 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-900 font-mono text-lg font-medium flex items-center justify-center cursor-pointer transition-colors"
            >
              {k === 'back' ? <Delete className="w-5 h-5" /> : k}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => press('clear')}
            className="h-11 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium cursor-pointer"
          >
            پاک
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={!valid}
            className="flex-1 h-11 rounded-xl bg-[#0F6B6E] disabled:opacity-40 text-white text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>تأیید</span>
          </button>
        </div>
      </div>
    </div>
  );
};
