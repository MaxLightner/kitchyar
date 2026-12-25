import { useEffect, useState } from 'react';
import { APPLIANCE_CATALOG } from '../hoods/catalog';
import { SINK_MODELS, SINK_MODEL_ORDER } from '../cad/constants';
import type { CooktopModel, SinkModel } from '../cad/types';
import { subscribeCooktopPreviews } from './CooktopModelPreviews3D';
import { subscribeSinkPreviews } from './SinkModelPreviews3D';

const COOKTOP_CHOICES = APPLIANCE_CATALOG
  .filter((item) => item.category === 'cooktop')
  .map((item) => ({ id: item.id as CooktopModel, label: item.titleFa }));

interface ApplianceModelBarProps {
  kind: 'gas' | 'sink';
  currentId?: string;
  onPickGas: (model: CooktopModel) => void;
  onPickSink: (model: SinkModel) => void;
}

export function ApplianceModelBar({
  kind,
  currentId,
  onPickGas,
  onPickSink,
}: ApplianceModelBarProps) {
  const [cooktopThumbs, setCooktopThumbs] = useState<Record<string, string>>({});
  const [sinkThumbs, setSinkThumbs] = useState<Record<string, string>>({});

  useEffect(() => {
    if (kind === 'gas') {
      return subscribeCooktopPreviews((id, jpeg) =>
        setCooktopThumbs((prev) => (prev[id] === jpeg ? prev : { ...prev, [id]: jpeg }))
      );
    }
    return subscribeSinkPreviews((model, jpeg) =>
      setSinkThumbs((prev) => (prev[model] === jpeg ? prev : { ...prev, [model]: jpeg }))
    );
  }, [kind]);

  const items =
    kind === 'gas'
      ? COOKTOP_CHOICES.map((c) => ({ id: c.id, label: c.label, thumb: cooktopThumbs[c.id] }))
      : SINK_MODEL_ORDER.map((id) => ({ id, label: SINK_MODELS[id].shortLabel, thumb: sinkThumbs[id] }));

  return (
    <div
      data-testid="appliance-model-bar"
      dir="rtl"
      className="absolute bottom-full mb-16 inset-x-2 z-50 flex justify-center pointer-events-none"
    >
      <div className="pointer-events-auto flex max-w-full flex-nowrap items-stretch gap-1.5 overflow-x-auto rounded-xl border bg-white/95 p-1.5 shadow-xl">
        {items.map((item) => {
          const active = item.id === currentId;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`appliance-model-${item.id}`}
              aria-pressed={active}
              onClick={() =>
                kind === 'gas'
                  ? onPickGas(item.id as CooktopModel)
                  : onPickSink(item.id as SinkModel)
              }
              className={`flex w-20 shrink-0 flex-col items-center gap-1 rounded-lg border p-1 text-[10px] font-bold transition ${
                active
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.thumb ? (
                <img
                  src={item.thumb}
                  alt=""
                  className="h-11 w-full rounded object-contain bg-slate-50"
                />
              ) : (
                <div className="flex h-11 w-full items-center justify-center rounded bg-slate-100 text-[10px] text-slate-400">
                  {kind === 'gas' ? 'گاز' : 'سینک'}
                </div>
              )}
              <span className="line-clamp-2 w-full text-center leading-tight">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
