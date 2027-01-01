import React from 'react';
import { AlertTriangle, Download, X } from 'lucide-react';
import { ResolvedUnit } from '../cad/types';

interface CutMasterDrawerProps {
  open: boolean;
  resolved: ResolvedUnit;
  selectedLogicalId?: string | null;
  onSelectPart: (logicalId: string) => void;
  onClose: () => void;
}

export const CutMasterDrawer: React.FC<CutMasterDrawerProps> = ({
  open,
  resolved,
  selectedLogicalId,
  onSelectPart,
  onClose,
}) => {
  if (!open) return null;

  const exportCsv = () => {
    const header = ['قطعه', 'طول (mm)', 'عرض (mm)', 'ضخامت (mm)', 'تعداد', 'متریال', 'نوار L1/L2/W1/W2', 'شیار/یادداشت', 'اتصال'];
    const rows = resolved.cutParts.map((p) => {
      const eb = `${p.edgeBanding.top ? '✓' : '-'}/${p.edgeBanding.bottom ? '✓' : '-'}/${p.edgeBanding.left ? '✓' : '-'}/${p.edgeBanding.right ? '✓' : '-'}`;
      return [
        p.labelFa,
        p.lengthMm,
        p.widthMm,
        p.thicknessMm,
        p.qty,
        p.materialNameFa,
        eb,
        p.grooveNote || '',
        p.joineryNote,
      ].join(',');
    });
    const csv = '\uFEFF' + [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${resolved.unit.id}-cutlist.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-start bg-slate-900/20"
      onClick={onClose}
      role="dialog"
      aria-label="برش‌نامه Cut Master"
    >
      <div
        className="w-full max-w-4xl h-full bg-white border-l border-slate-200 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 h-14 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="text-base font-bold text-slate-900 whitespace-nowrap">برش‌نامه</h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap" dir="ltr">
              {resolved.totalPartsCount} pcs · {resolved.totalAreaSqm} m²
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="h-9 px-3 rounded-lg bg-[#0F6B6E] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن برش‌نامه"
              className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sheet Estimate Strip */}
        <div className="flex items-center gap-4 px-4 py-2.5 bg-slate-50 border-b border-slate-200 overflow-x-auto cad-scroll shrink-0">
          {resolved.sheetEstimates.map((se) => (
            <div key={se.materialId} className="flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0">
              <span className="font-semibold text-slate-800">{se.nameFa}</span>
              <span className="text-slate-400">·</span>
              <span className="font-mono tabular-nums text-slate-600" dir="ltr">
                {se.areaSqm} m² ({se.sheets} ورق)
              </span>
            </div>
          ))}
        </div>

        {/* Warnings if any */}
        {resolved.warnings.length > 0 && (
          <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 space-y-1 shrink-0">
            {resolved.warnings.map((w) => (
              <div key={w.id} className="flex items-center gap-2 text-xs text-amber-900">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="font-semibold">{w.shortFa}</span>
                <span className="text-amber-700">— {w.solutionFa}</span>
              </div>
            ))}
          </div>
        )}

        {/* Cut List Table */}
        <div className="flex-1 overflow-auto cad-scroll">
          <table className="w-full text-right border-collapse">
            <thead className="sticky top-0 bg-white border-b border-slate-200 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="py-2.5 px-3">قطعه</th>
                <th className="py-2.5 px-2 text-center" dir="ltr">L × W × T</th>
                <th className="py-2.5 px-2 text-center">تعداد</th>
                <th className="py-2.5 px-2">متریال</th>
                <th className="py-2.5 px-2 text-center">نوار</th>
                <th className="py-2.5 px-3">اتصال</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {resolved.cutParts.map((part) => {
                const isSel = selectedLogicalId === part.logicalId;
                return (
                  <tr
                    key={part.id}
                    onClick={() => onSelectPart(part.logicalId)}
                    className={`cursor-pointer transition-colors ${
                      isSel
                        ? 'bg-[#0F6B6E]/10'
                        : part.isConceptual
                          ? 'bg-amber-50/70 hover:bg-amber-50'
                          : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                      {part.labelFa}
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono tabular-nums text-slate-700 whitespace-nowrap" dir="ltr">
                      {part.isConceptual ? '—' : `${part.lengthMm} × ${part.widthMm} × ${part.thicknessMm}`}
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono tabular-nums font-semibold text-slate-900">
                      {part.qty}
                    </td>
                    <td className="py-2.5 px-2 text-slate-600 whitespace-nowrap">{part.materialNameFa}</td>
                    <td className="py-2.5 px-2 text-center font-mono text-[11px] text-slate-500 whitespace-nowrap" dir="ltr">
                      {[
                        part.edgeBanding.top ? 'L1' : '',
                        part.edgeBanding.bottom ? 'L2' : '',
                        part.edgeBanding.left ? 'W1' : '',
                        part.edgeBanding.right ? 'W2' : '',
                      ]
                        .filter(Boolean)
                        .join(' ') || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                      {part.grooveNote ? `${part.grooveNote} · ` : ''}
                      {part.joineryNote}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Hardware summary below table */}
          {resolved.hardware.length > 0 && (
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70">
              <div className="text-[11px] font-semibold text-slate-500 mb-2">یراق‌آلات</div>
              <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-700">
                {resolved.hardware.map((h) => (
                  <span key={h.id} className="whitespace-nowrap">
                    {h.nameFa}{' '}
                    <span className="font-mono tabular-nums font-semibold text-slate-900" dir="ltr">
                      {h.qty} {h.unitFa}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
