import React from 'react';
import {
  AppWindow,
  BrickWall,
  DoorClosed,
  Droplets,
  Lightbulb,
  Eye,
  EyeOff,
  Flame,
  Frame,
  GripVertical,
  LayoutGrid,
  Paintbrush,
  Palette,
  RectangleHorizontal,
  Refrigerator,
  WashingMachine,
  Utensils,
  Tv,
  PencilLine,
  Wrench,
} from 'lucide-react';
import { DiningSeats, FloorFurnitureKind, ToolId } from '../cad/types';

interface BottomDockProps {
  activeTool: ToolId;
  revisionControl?: React.ReactNode;
  revisionMenu?: React.ReactNode;
  doorControl?: React.ReactNode;
  unitPicker?: React.ReactNode;
  diningSeats: DiningSeats;
  diningShape: 'round' | 'rect';
  onDiningShape: (shape: 'round' | 'rect') => void;
  diningRotation: number;
  furnitureKind: FloorFurnitureKind;
  onChooseFurniture: (kind: FloorFurnitureKind) => void;
  onDiningSeats: (seats: DiningSeats) => void;
  onRotateDining: () => void;
  hasAnySelection?: boolean;
  doorsHidden?: boolean;
  onSelectTool: (tool: ToolId) => void;
  onToggleDoorsHidden?: () => void;
  onDeleteSelection?: () => void;
  canToggleUnderLight: boolean;
  lightsOn: boolean;
  onToggleUnderLight: () => void;
}

export const BottomDock: React.FC<BottomDockProps> = ({
  activeTool, revisionControl, revisionMenu, doorControl, unitPicker,
  diningSeats, diningRotation, furnitureKind, diningShape, onDiningShape, onChooseFurniture, onDiningSeats, onRotateDining,
  doorsHidden = false,
  onSelectTool,
  onToggleDoorsHidden,
  canToggleUnderLight, lightsOn, onToggleUnderLight,
}) => {
  const btnCls = (active: boolean) =>
    `h-11 px-2 sm:px-2.5 rounded-lg border text-[13px] sm:text-[13px] font-bold inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 transition active:scale-95 ${
      active
        ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
        : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
    }`;

  const compactIconCls = (active: boolean, tone: 'default' | 'danger' | 'purple' | 'amber' = 'default') =>
    `h-11 w-11 rounded-lg border inline-flex items-center justify-center shrink-0 transition active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed ${
      active
        ? tone === 'danger'
          ? 'bg-red-600 border-red-600 text-white shadow-sm'
          : tone === 'purple'
          ? 'bg-purple-600 border-purple-600 text-white shadow-sm'
          : tone === 'amber'
          ? 'bg-amber-50 border-amber-400 text-amber-700 shadow-xs'
          : 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
        : tone === 'danger'
        ? 'bg-red-50 border-red-200 text-red-600 hover:bg-red-100'
        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
    }`;

  const items=(entries:{id:ToolId;label:string;Icon:React.ComponentType<{className?:string}>}[])=>entries.map(({id,label,Icon})=><button key={id} type="button" data-testid={'dock-tool-'+id} onClick={()=>onSelectTool(id)} aria-pressed={activeTool===id} className={btnCls(activeTool===id)}><Icon className="w-3.5 h-3.5"/><span>{label}</span></button>);
  const rowCls="h-12 flex items-center justify-start lg:justify-center px-2 sm:px-2.5 gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar";
  return <div data-testid="bottom-dock" className="relative shrink-0 z-30 bg-white border-t border-slate-200">
    <nav aria-label="ابزارهای طراحی" dir="rtl" className="flex flex-col divide-y divide-slate-100">
      <div className={rowCls}>
        {items([{id:'wall',label:'دیوار',Icon:BrickWall},{id:'opening',label:'بازشو / ستون',Icon:AppWindow},{id:'cab-draw',label:'یونیت‌گذاری',Icon:RectangleHorizontal},{id:'front-cut',label:'مداد تقسیم',Icon:PencilLine},{id:'finish',label:'رنگ',Icon:Palette},{id:'frame',label:'فریم',Icon:Frame}])}
        {onToggleDoorsHidden&&<button type="button" onClick={onToggleDoorsHidden} aria-pressed={doorsHidden} aria-label={doorsHidden?'نمایش درها':'مخفی کردن درها'} title={doorsHidden?'نمایش درها':'مخفی کردن درها'} className={compactIconCls(doorsHidden,'purple')}>{doorsHidden?<EyeOff className="w-4 h-4"/>:<Eye className="w-4 h-4"/>}</button>}
        {doorControl}
        <div className="ms-auto shrink-0">{revisionControl}</div>
      </div>
      <div className={rowCls+' bg-slate-50/70'}>
        {items([{id:'fridge',label:'یخچال',Icon:Refrigerator},{id:'sink',label:'سینک',Icon:Droplets},{id:'gas',label:'گاز',Icon:Flame},{id:'appliance',label:'تجهیزات',Icon:WashingMachine}])}
        <button type="button" data-testid="dock-tool-dining" onClick={()=>onChooseFurniture('dining')} aria-pressed={activeTool==='dining'&&furnitureKind==='dining'} className={btnCls(activeTool==='dining'&&furnitureKind==='dining')}><Utensils className="w-3.5 h-3.5"/>میز ناهارخوری</button>
        <button type="button" data-testid="dock-tool-tv" onClick={()=>onChooseFurniture('tv')} aria-pressed={activeTool==='dining'&&furnitureKind==='tv'} className={btnCls(activeTool==='dining'&&furnitureKind==='tv')}><Tv className="w-3.5 h-3.5"/>ست تلویزیون</button>
        <button type="button" onClick={onToggleUnderLight} disabled={!canToggleUnderLight} aria-pressed={lightsOn} aria-label="نور زیر کابینت" title="نور زیر کابینت" className={compactIconCls(lightsOn,'amber')}><Lightbulb className="w-4 h-4"/></button>
      </div>
    </nav>
    {unitPicker}
    {revisionMenu}
  </div>;
};
