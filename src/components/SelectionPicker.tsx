import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AppWindow, Box, CookingPot, DoorClosed, Droplets, Flame, GripVertical, Layers, PanelTop, Refrigerator, Utensils, WashingMachine } from 'lucide-react';

const icons = {
  box: Box, fridge: Refrigerator, door: DoorClosed, handle: GripVertical,
  sink: Droplets, gas: Flame, hood: PanelTop, washing: WashingMachine, dishwasher: WashingMachine,
  'builtin-oven': CookingPot, microwave: CookingPot, opening: AppWindow, dining: Utensils,
  surface: Layers, detail: PanelTop, unit: Layers,
};

export interface PickCandidate {
  id: string;
  label: string;
  icon: keyof typeof icons;
  select: () => void;
}

export type OfferSelection = (x: number, y: number, candidates: PickCandidate[], forceMenu?:boolean) => boolean;
export type SurfaceSelection = 'countertop' | 'backsplash';

export function svgPickTargets(svg: SVGSVGElement, x: number, y: number, selector: string) {
  const targets = document.elementsFromPoint(x, y)
    .map(element => element.closest(selector))
    .filter((element): element is Element => element !== null && svg.contains(element));
  return [...new Set(targets)];
}

export function SelectionPicker({ x, y, candidates, onChoose, onClose }: {
  x: number; y: number; candidates: PickCandidate[];
  onChoose: (candidate: PickCandidate) => void; onClose: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const dismissOutside = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node)) onClose();
    };
    const dismissWithEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        onClose();
      }
    };
    panel.current?.querySelector('button')?.focus({ preventScroll: true });
    window.addEventListener('pointerdown', dismissOutside, true);
    window.addEventListener('keydown', dismissWithEscape, true);
    window.addEventListener('resize', onClose);
    window.addEventListener('blur', onClose);
    return () => {
      window.removeEventListener('pointerdown', dismissOutside, true);
      window.removeEventListener('keydown', dismissWithEscape, true);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('blur', onClose);
    };
  }, [onClose]);

  const buttonSize = 48;
  const rings = Math.ceil(candidates.length / 5);
  const radius = 84 * rings;
  const padding = buttonSize / 2 + 6;
  const maxRadius = Math.min(radius, Math.min(window.innerWidth, window.innerHeight) / 2 - padding);
  const margin = maxRadius + padding;
  const cx = Math.max(margin, Math.min(window.innerWidth - margin, x));
  const cy = Math.max(margin, Math.min(window.innerHeight - margin, y));

  if(candidates.length>5 || window.innerWidth<320 || window.innerHeight<320) return createPortal(
    <div ref={panel} role="group" aria-label="انتخاب از بین آبجکت‌های روی هم" dir="rtl" className="fixed z-[90] bg-white rounded-xl border shadow-xl p-3 w-[min(340px,92vw)] max-h-[65vh] overflow-y-auto grid grid-cols-2 gap-3"
      style={{left:Math.max(8,Math.min(window.innerWidth-Math.min(340,window.innerWidth*.92)-8,x-150)),top:Math.max(8,Math.min(window.innerHeight*.35,y-50))}}>
      {candidates.map((candidate,index)=>{const Icon=icons[candidate.icon],matches=candidates.filter(c=>c.label===candidate.label),label=matches.length>1?candidate.label+' '+(matches.indexOf(candidate)+1):candidate.label;
        return <button key={candidate.id} data-testid="overlap-pick-option" className="flex flex-col items-center justify-center min-h-[74px] gap-2 rounded-lg border p-2 text-indigo-800 text-sm font-bold hover:bg-indigo-50" onClick={()=>onChoose(candidate)}><Icon className="size-5"/>{label}</button>})}
    </div>,document.fullscreenElement??document.body);
  return createPortal(
    <div ref={panel} role="group" aria-label="انتخاب از بین آبجکت‌های روی هم"
      className="pointer-events-none fixed inset-0 z-[90]">
      {candidates.map((candidate, index) => {
        const ring = Math.floor(index / 5);
        const count = Math.min(5, candidates.length - ring * 5);
        const angle = -Math.PI / 2 + 2 * Math.PI * (index % 5) / count;
        const distance = maxRadius * (ring + 1) / rings;
        const Icon = icons[candidate.icon];
        const matches = candidates.filter(item => item.label === candidate.label);
        const label = matches.length === 1 ? candidate.label : `${candidate.label} ${matches.indexOf(candidate) + 1}`;
        return (
          <button key={candidate.id} type="button" title={label} aria-label={label}
            data-testid="overlap-pick-option"
            onClick={() => onChoose(candidate)}
            className="group pointer-events-auto absolute grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-indigo-300 bg-white text-indigo-800 shadow-md hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-indigo-600"
            style={{ left: cx + distance * Math.cos(angle), top: cy + distance * Math.sin(angle) }}>
            <Icon className="size-5" />
            {matches.length > 1 &&
              <span aria-hidden className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-indigo-700 text-[10px] text-white">{matches.indexOf(candidate) + 1}</span>}
            <span aria-hidden className="pointer-events-none absolute top-full mt-1 whitespace-nowrap rounded bg-slate-900 px-2 py-1 text-xs text-white">{label}</span>
          </button>
        );
      })}
    </div>, document.fullscreenElement ?? document.body,
  );
}
