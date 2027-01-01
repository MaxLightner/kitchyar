import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AlignHorizontalJustifyCenter,
  BoxSelect,
  Check,
  Columns2,
  Copy,
  DoorClosed,
  Eraser,
  Eye,
  Layers,
  LayoutGrid,
  Lightbulb,
  Lock,
  Magnet,
  MousePointer2,
  Move,
  PenLine,
  Redo2,
  RotateCcw,
  Rows2,
  Ruler,
  Save,
  Shirt,
  TableProperties,
  Undo2,
  Unlock,
  X,
} from 'lucide-react';
import {
  addPieceToRegion,
  applyAlignS,
  applyBoxOrPanelDraw,
  calcMiterAngleDeg,
  createShelfArray,
  deleteDividerAndMerge,
  dragUnitCornerSlope,
  findPieceWithRegion,
  findRegionByDividerId,
  getConstructionLabelFa,
  getJoineryLabelFa,
  moveExtraPanel,
  removePieceById,
  resizeExtraPanelEdge,
  resolveUnit,
  roundMm,
  splitRegion,
  updateDividerPosition,
  updatePiece,
  updateUnitStructure,
} from './cad/engine';
import { getMaterial, SWATCH_MATERIAL_IDS } from './cad/materials';
import { createPresetUnits } from './cad/presets';
import {
  DrawMode,
  GeometryBox3D,
  JoineryMode,
  MaterialId,
  PendingDrawOperation,
  PieceType,
  RulerMeasurement,
  SelectionTarget,
  ThickConstruction,
  ToolId,
  UnitAssembly,
  ViewFace,
} from './cad/types';
import { CutMasterDrawer } from './components/CutMasterDrawer';
import { NumericKeypad } from './components/NumericKeypad';
import { Viewport2D } from './components/Viewport2D';
import { Viewport3D } from './components/Viewport3D';


interface KeypadRequest {
  title: string;
  initialCm: number;
  minCm: number;
  maxCm: number;
  unitLabel: string;
  onApply: (valCm: number) => void;
}

export interface WorkshopAppProps {
  units: UnitAssembly[];
  initialId?: string;
  onSave: (unit: UnitAssembly) => string | void;
  onPlace: (unit: UnitAssembly) => string | UnitAssembly | void;
  canPlace: (unit: UnitAssembly) => boolean;
  onClose: () => void;
}

export default function WorkshopApp({units, initialId, onSave, onPlace, canPlace, onClose}: WorkshopAppProps) {
  const [library, setLibrary] = useState<UnitAssembly[]>(() => units);
  const [activeUnitId, setActiveUnitId] = useState(() => initialId ?? units[0].id);
  const [unit, setUnit] = useState(() => structuredClone(units.find(u => u.id === initialId) ?? units[0]));
  const [notice, setNotice] = useState<string>();
  const [navigation, setNavigation] = useState<{ targetId?: string }>();
  const dirty = JSON.stringify(library.find(u => u.id === activeUnitId)) !== JSON.stringify(unit);
  const [history, setHistory] = useState<UnitAssembly[]>([]);
  const [future, setFuture] = useState<UnitAssembly[]>([]);
  const [savedFlag, setSavedFlag] = useState(false);

  // Synced selection & tool states
  const [selection, setSelection] = useState<SelectionTarget>(null);
  const [activeTool, setActiveTool] = useState<ToolId>('select');
  const [viewFace, setViewFace] = useState<ViewFace>('front');
  const [cameraPreset, setCameraPreset] = useState<ViewFace | 'iso'>('iso');
  const [cameraPresetTrigger, setCameraPresetTrigger] = useState(0);

  const [snapEnabled, setSnapEnabled] = useState(true);
  const [showNeighbors, setShowNeighbors] = useState(true);
  const [exploded, setExploded] = useState(false);

  const [cutMasterOpen, setCutMasterOpen] = useState(false);
  const [keypad, setKeypad] = useState<KeypadRequest | null>(null);
  const [pendingDraw, setPendingDraw] = useState<PendingDrawOperation | null>(null);
  const [drawMode, setDrawMode] = useState<DrawMode>('auto');
  const [drawConstruction, setDrawConstruction] = useState<ThickConstruction>('single');
  const [chainAnchor, setChainAnchor] = useState<{ x: number; y: number } | null>(null);
  const [arrayCount, setArrayCount] = useState(3);
  const [previewGeometries, setPreviewGeometries] = useState<GeometryBox3D[]>([]);
  const [alignSourceId, setAlignSourceId] = useState<string | null>(null);
  const [ruler, setRuler] = useState<RulerMeasurement | null>(null);
  const [rulerFirst, setRulerFirst] = useState<{ x: number; y: number } | null>(null);

  // Split pane state
  const [splitPct, setSplitPct] = useState(48);
  const [maximizedPane, setMaximizedPane] = useState<'none' | '2d' | '3d'>('none');
  const [mobilePane, setMobilePane] = useState<'2d' | '3d'>('3d');
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const draggingSplitRef = useRef(false);

  const resolved = useMemo(() => resolveUnit(unit), [unit]);

  // History-aware commit helper
  const commitUnit = useCallback((next: UnitAssembly) => {
    setUnit((prev) => {
      setHistory((h) => [...h.slice(-39), prev]);
      setFuture([]);
      return next;
    });
    setSavedFlag(false);
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const prev = h[h.length - 1];
      setUnit((cur) => {
        setFuture((f) => [cur, ...f.slice(0, 39)]);
        return prev;
      });
      return h.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setUnit((cur) => {
        setHistory((h) => [...h.slice(-39), cur]);
        return next;
      });
      return f.slice(1);
    });
  }, []);

  const handleConfirmPendingDraw = useCallback(() => {
    if (!pendingDraw) return;
    commitUnit(applyBoxOrPanelDraw(unit, pendingDraw));
    if (drawMode === 'chain' && pendingDraw.kind === 'panel') {
      setChainAnchor({ x: pendingDraw.endXmm, y: pendingDraw.endYmm });
      setPendingDraw(null);
    } else {
      setChainAnchor(null);
      setPendingDraw(null);
    }
  }, [pendingDraw, unit, drawMode, commitUnit]);

  // Keyboard shortcuts (Undo/Redo, Escape, Enter to commit pending draw)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (e.key === 'Enter' && pendingDraw) {
        e.preventDefault();
        handleConfirmPendingDraw();
      } else if (e.key === 'Escape') {
        setPendingDraw(null);
        setChainAnchor(null);
        setAlignSourceId(null);
        setActiveTool('select');
        setRuler(null);
        setRulerFirst(null);
        setKeypad(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo, handleRedo, pendingDraw, handleConfirmPendingDraw]);

  // Switch preset unit
  const handleSelectUnitPreset = (id: string) => {
    const found = library.find((u) => u.id === id);
    if (!found) return;
    setActiveUnitId(id);
    setUnit(structuredClone(found));
    setNotice(undefined);
    setHistory([]);
    setFuture([]);
    setSelection(null);
    setPendingDraw(null);
    setChainAnchor(null);
    setPreviewGeometries([]);
    setRuler(null);
    setRulerFirst(null);
    setAlignSourceId(null);
    setSavedFlag(false);
    setCameraPreset('iso');
    setCameraPresetTrigger((t) => t + 1);
  };

  const handleSave = (place = false) => {
    const value = structuredClone(unit);
    const issue = place ? onPlace(value) : onSave(value);
    if (typeof issue === 'string') {
      setNotice(issue);
      setSavedFlag(false);
      return false;
    }
    if (issue) {
      const placed=issue;
      setLibrary(current => [...current.filter(item => item.id !== placed.id), placed]);
      setActiveUnitId(placed.id);
      setUnit(structuredClone(placed));
      setHistory([]);
      setFuture([]);
      setSelection(null);
      setPendingDraw(null);
      setPreviewGeometries([]);
    } else setLibrary(current => current.map(u => u.id === activeUnitId ? value : u));
    setNotice(undefined);
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 1800);
    return true;
  };

  const navigate = (targetId?: string) => {
    if (dirty || pendingDraw) {
      setNavigation({targetId});
      return;
    }
    if (targetId) handleSelectUnitPreset(targetId);
    else onClose();
  };

  const finishNavigation = (save: boolean) => {
    if (save && !handleSave()) {
      setNavigation(undefined);
      return;
    }
    const id = navigation?.targetId;
    setNavigation(undefined);
    if (id) handleSelectUnitPreset(id);
    else onClose();
  };

  // Reset to clean factory presets
  const handleResetUnit = () => {
    const factory = createPresetUnits().find((u) => u.id === activeUnitId);
    if (!factory) return;
    commitUnit(factory);
    setSelection(null);
    setPendingDraw(null);
    setRuler(null);
  };

  // Live region action from active build tool
  const handleRegionAction = (regionId: string, clickXmm: number, clickYmm: number) => {
    const rb = resolved.regions.find((r) => r.id === regionId);
    if (!rb) return;

    if (activeTool === 'split_v') {
      const ratio = (clickXmm - rb.x0) / Math.max(1, rb.widthMm);
      const res = splitRegion(unit, regionId, 'vertical', ratio, true);
      commitUnit(res.nextUnit);
      if (res.newDividerId) setSelection({ kind: 'divider', id: res.newDividerId, regionId });
      return;
    }
    if (activeTool === 'split_h') {
      const ratio = (clickYmm - rb.y0) / Math.max(1, rb.heightMm);
      const res = splitRegion(unit, regionId, 'horizontal', ratio, true);
      commitUnit(res.nextUnit);
      if (res.newDividerId) setSelection({ kind: 'divider', id: res.newDividerId, regionId });
      return;
    }

    const pieceMap: Partial<Record<ToolId, PieceType>> = {
      shelf: 'shelf',
      thick_panel: 'thick_shelf',
      door: rb.widthMm > 550 ? 'door_double' : 'door_single',
      drawer: 'drawer_bank',
      rod: 'hanging_rod',
      light: 'led_strip',
      arch_niche: 'arch_niche',
    };
    const pType = pieceMap[activeTool];
    if (pType) {
      const relY = pType === 'shelf' || pType === 'thick_shelf' ? roundMm(clickYmm - rb.y0) : undefined;
      const res = addPieceToRegion(unit, regionId, pType, relY);
      commitUnit(res.nextUnit);
      if (res.pieceId) setSelection({ kind: 'piece', id: res.pieceId, regionId });
    }
  };

  const handleQuickAddInRegion = (regionId: string, type: PieceType | 'split_v' | 'split_h') => {
    if (type === 'split_v' || type === 'split_h') {
      const res = splitRegion(unit, regionId, type === 'split_v' ? 'vertical' : 'horizontal', 0.5, true);
      commitUnit(res.nextUnit);
      if (res.newDividerId) setSelection({ kind: 'divider', id: res.newDividerId, regionId });
    } else {
      const res = addPieceToRegion(unit, regionId, type);
      commitUnit(res.nextUnit);
      if (res.pieceId) setSelection({ kind: 'piece', id: res.pieceId, regionId });
    }
  };

  const handleEraseTarget = (target: SelectionTarget) => {
    if (!target) return;
    if (target.kind === 'divider') {
      const res = deleteDividerAndMerge(unit, target.id);
      commitUnit(res.nextUnit);
      setSelection(res.mergedRegionId ? { kind: 'region', id: res.mergedRegionId } : null);
    } else if (target.kind === 'piece' || target.kind === 'extra') {
      commitUnit(removePieceById(unit, target.id));
      setSelection(null);
    }
  };

  const handleSelectWithTool = (target: SelectionTarget) => {
    if (activeTool === 'erase' && target) {
      handleEraseTarget(target);
      return;
    }
    if (activeTool === 'align_s') {
      if (!target) {
        setAlignSourceId(null);
        return;
      }
      if (!alignSourceId && target.kind === 'piece') {
        setAlignSourceId(target.id);
        setSelection(target);
        return;
      }
      if (alignSourceId && (target.kind === 'piece' || target.kind === 'divider')) {
        const g = resolved.geometries.find((x) => x.logicalId === target.id);
        if (g) {
          commitUnit(applyAlignS(unit, alignSourceId, g.cy - g.sy / 2));
        }
        setAlignSourceId(null);
        setActiveTool('select');
        return;
      }
    }
    if (activeTool === 'array' && target?.kind === 'piece') {
      commitUnit(createShelfArray(unit, target.id, arrayCount));
      setSelection(target);
      return;
    }
    setSelection(target);
  };

  const handleRulerPoint = (pt: { x: number; y: number }) => {
    if (!rulerFirst) {
      setRulerFirst(pt);
      setRuler({ a: pt, b: pt });
    } else {
      setRuler({ a: rulerFirst, b: pt });
      setRulerFirst(null);
    }
  };

  // Drag split bar handler
  const onSplitPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    draggingSplitRef.current = true;
    const onMove = (ev: PointerEvent) => {
      if (!draggingSplitRef.current || !splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      // Main split container uses dir="ltr" (2D left, 3D right)
      const pctFromLeft = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 100;
      setSplitPct(Math.max(25, Math.min(75, pctFromLeft)));
    };
    const onUp = () => {
      draggingSplitRef.current = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Derived selection details for Middle Dynamic Context Bar
  const selectedRegion =
    selection?.kind === 'region'
      ? resolved.regions.find((r) => r.id === selection.id) ?? null
      : null;
  const selectedPieceEntry =
    selection?.kind === 'piece' ? findPieceWithRegion(unit.rootRegion, selection.id) : null;
  const selectedDividerHost =
    selection?.kind === 'divider' ? findRegionByDividerId(unit.rootRegion, selection.id) : null;
  const selectedPanelCut =
    selection?.kind === 'panel' || selection?.kind === 'extra'
      ? resolved.cutParts.find((c) => c.logicalId === selection.id) ?? null
      : null;

  const warningCount = resolved.warnings.filter(
    (w) => w.severity === 'warn' || w.severity === 'error',
  ).length;

  const toolbarItems: { id: ToolId; label: string; icon: React.ReactNode; group: number }[] = [
    { id: 'select', label: 'انتخاب', icon: <MousePointer2 className="w-5 h-5" />, group: 1 },
    { id: 'move', label: 'جابجایی', icon: <Move className="w-5 h-5" />, group: 1 },
    { id: 'draw', label: 'رسم', icon: <PenLine className="w-5 h-5" />, group: 2 },
    { id: 'split_v', label: 'تقسیم V', icon: <Columns2 className="w-5 h-5" />, group: 2 },
    { id: 'split_h', label: 'تقسیم H', icon: <Rows2 className="w-5 h-5" />, group: 2 },
    { id: 'shelf', label: 'طبقه', icon: <Layers className="w-5 h-5" />, group: 2 },
    { id: 'thick_panel', label: '۵cm', icon: <BoxSelect className="w-5 h-5" />, group: 2 },
    { id: 'door', label: 'درب', icon: <DoorClosed className="w-5 h-5" />, group: 2 },
    { id: 'drawer', label: 'کشو', icon: <LayoutGrid className="w-5 h-5" />, group: 2 },
    { id: 'rod', label: 'آویز', icon: <Shirt className="w-5 h-5" />, group: 2 },
    { id: 'light', label: 'نور', icon: <Lightbulb className="w-5 h-5" />, group: 2 },
    { id: 'array', label: 'تکثیر', icon: <Copy className="w-5 h-5" />, group: 3 },
    { id: 'align_s', label: 'S', icon: <AlignHorizontalJustifyCenter className="w-5 h-5" />, group: 3 },
    { id: 'ruler', label: 'خط‌کش', icon: <Ruler className="w-5 h-5" />, group: 3 },
    { id: 'erase', label: 'پاک‌کن', icon: <Eraser className="w-5 h-5" />, group: 3 },
  ];

  const renderBreadcrumb = () => {
    const parts: string[] = [unit.nameFa];
    if (selectedRegion) parts.push(selectedRegion.labelFa);
    else if (selectedPieceEntry) parts.push(selectedPieceEntry.piece.labelFa);
    else if (selectedDividerHost?.split) parts.push('جداکننده');
    else if (selectedPanelCut) parts.push(selectedPanelCut.labelFa);
    return parts.join(' ‹ ');
  };

  return (
    <div
      className="absolute inset-0 z-[85] flex flex-col bg-[#F4F5F6] text-[#17202A] overflow-hidden antialiased select-none"
      data-testid="kitchyar-unit-builder"
      data-parts-count={resolved.totalPartsCount}
      data-selected-id={selection?.id ?? ''}
    >
      {/* 1. Compact Top Header Bar */}
      <header className="h-12 px-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        {/* Preset Selector + Brand */}
        <div className="flex items-center gap-2 min-w-0 shrink">
          <button type="button" className="shrink-0 h-9 px-2 rounded-md text-slate-700 hover:bg-slate-100 text-xs font-semibold" onClick={() => navigate()}>بازگشت</button>
          <span className="hidden lg:inline text-xs sm:text-sm font-bold tracking-tight text-[#0F6B6E] whitespace-nowrap shrink-0">
            KitchyAR
          </span>
          <span className="text-slate-300 select-none" aria-hidden="true">|</span>
          <select
            value={activeUnitId}
            onChange={(e) => navigate(e.target.value)}
            aria-label="انتخاب مجموعه"
            className="h-8 px-1.5 sm:px-2 rounded-md bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0F6B6E]/30 max-w-[116px] sm:max-w-[185px] truncate"
          >
            {library.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nameFa}
              </option>
            ))}
          </select>
        </div>

        {/* Center Undo/Redo + Context Toggles (tablet/desktop) */}
        <div className="hidden sm:flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            aria-label="واگرد"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            aria-label="بازانجام"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowNeighbors((v) => !v)}
            aria-label="نمایش همسایه‌های آشپزخانه"
            className={`hidden md:flex h-9 px-2.5 rounded-lg items-center gap-1 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
              showNeighbors ? 'bg-slate-200/80 text-slate-900' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>همسایه</span>
          </button>

          <button
            type="button"
            onClick={() => setExploded((v) => !v)}
            aria-label="نمای انفجاری قطعات"
            className={`hidden md:flex h-9 px-2.5 rounded-lg items-center gap-1 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
              exploded ? 'bg-slate-200/80 text-slate-900' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>انفجاری</span>
          </button>

          <button
            type="button"
            onClick={handleResetUnit}
            aria-label="بازنشانی"
            className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Right Actions: Warning + Cut Master + Save */}
        <div className="flex items-center gap-1.5 shrink-0">
          {canPlace(unit) && <button type="button" title="قرار دادن روی دیوار فعال" aria-label="قرار دادن در طرح"
            className="h-9 px-2 rounded-lg text-teal-900 bg-teal-50 font-semibold text-xs" onClick={() => handleSave(true)}>
            <span className="hidden sm:inline">قرار دادن در طرح</span><BoxSelect className="sm:hidden w-4 h-4"/>
          </button>}
          {warningCount > 0 && (
            <button
              type="button"
              onClick={() => setCutMasterOpen(true)}
              aria-label={`${warningCount} هشدار ساخت`}
              className="h-9 px-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span className="font-mono tabular-nums">{warningCount}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setCutMasterOpen(true)}
            aria-label="برش‌نامه Cut Master"
            className="h-9 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <TableProperties className="w-4 h-4" />
            <span className="hidden sm:inline">برش‌نامه</span>
            <span className="font-mono tabular-nums text-[11px] text-slate-500">{resolved.totalPartsCount}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSave()}
            aria-label="ثبت در پروژه"
            className="h-9 px-3.5 rounded-lg bg-[#0F6B6E] hover:bg-[#0B5759] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
          >
            {savedFlag ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>{savedFlag ? 'ثبت شد' : 'ثبت'}</span>
          </button>
        </div>
      </header>
      {notice && <div role="alert" className="bg-amber-100 text-amber-950 text-xs px-3 py-2 shrink-0">{notice}</div>}
      {navigation && <div role="dialog" aria-modal="true" aria-label="تغییرات کارگاه" className="absolute inset-0 z-[150] grid place-items-center bg-slate-950/40 p-4">
        <div className="bg-white rounded-xl shadow-xl p-4 w-full max-w-sm grid gap-3 text-sm">
          <p>تغییرات این مجموعه را در پروژه ثبت می‌کنید؟</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="bg-teal-700 text-white px-3 py-2 rounded-lg" onClick={()=>finishNavigation(true)}>ثبت و ادامه</button>
            <button type="button" className="bg-slate-100 px-3 py-2 rounded-lg" onClick={()=>finishNavigation(false)}>رد تغییرات</button>
            <button type="button" className="px-3 py-2 rounded-lg" onClick={()=>setNavigation(undefined)}>ادامهٔ ویرایش</button>
          </div>
        </div>
      </div>}

      {/* Mobile View Switcher (< md only) */}
      <div className="md:hidden flex items-center justify-between gap-2 px-2 py-1.5 bg-white border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 flex-1">
          <button
            type="button"
            onClick={() => setMobilePane('2d')}
            className={`flex-1 h-8 rounded-md text-xs font-semibold cursor-pointer ${
              mobilePane === '2d' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            دوبعدی (2D)
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('3d')}
            className={`flex-1 h-8 rounded-md text-xs font-semibold cursor-pointer ${
              mobilePane === '3d' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            سه‌بعدی (3D)
          </button>
        </div>
        <div className="flex sm:hidden items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            aria-label="واگرد"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-600 disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            aria-label="بازانجام"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-600 disabled:opacity-35 cursor-pointer"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. Split Viewport Area (2D Smart Drafting LEFT + 3D Interactive Studio RIGHT) */}
      <main
        ref={splitContainerRef}
        dir="ltr"
        className="flex-1 min-h-0 flex flex-row relative overflow-hidden"
      >
        {/* 2D Pane */}
        <div
          dir="rtl"
          className={`h-full min-w-0 ${
            maximizedPane === '3d'
              ? 'hidden'
              : maximizedPane === '2d'
                ? 'w-full'
                : mobilePane === '2d'
                  ? 'w-full md:w-auto'
                  : 'hidden md:block'
          }`}
          style={
            maximizedPane === 'none'
              ? { flexBasis: `${splitPct}%`, flexShrink: 0 }
              : undefined
          }
        >
          <Viewport2D
            resolved={resolved}
            selection={selection}
            onSelect={handleSelectWithTool}
            activeTool={activeTool}
            drawMode={drawMode}
            drawConstruction={drawConstruction}
            arrayPreviewCount={arrayCount}
            pendingDraw={pendingDraw}
            onPendingDrawChange={setPendingDraw}
            onPreviewGeometriesChange={setPreviewGeometries}
            viewFace={viewFace}
            onChangeFace={(f) => {
              setViewFace(f);
              setCameraPreset(f === 'section' ? 'front' : f);
              setCameraPresetTrigger((t) => t + 1);
            }}
            snapEnabled={snapEnabled}
            onResizeUnit={(patch) => commitUnit(updateUnitStructure(unit, patch))}
            onSlopeCornerDrag={(corner, newTopYmm) =>
              setUnit((u) => dragUnitCornerSlope(u, corner, newTopYmm))
            }
            onMoveDivider={(divId, posMm) => setUnit((u) => updateDividerPosition(u, divId, posMm, 'locked'))}
            onMovePiece={(pieceId, offY) => setUnit((u) => updatePiece(u, pieceId, { offsetYmm: offY, offsetMode: 'locked' }))}
            onMoveExtraPanel={(panelId, cxMm, cyMm) =>
              setUnit((u) => moveExtraPanel(u, panelId, cxMm, cyMm))
            }
            onResizeExtraPanel={(panelId, edge, coordMm) =>
              setUnit((u) => resizeExtraPanelEdge(u, panelId, edge, coordMm))
            }
            onRegionAction={handleRegionAction}
            onAlignSTarget={(targetYmm) => {
              if (alignSourceId) {
                commitUnit(applyAlignS(unit, alignSourceId, targetYmm));
                setAlignSourceId(null);
                setActiveTool('select');
              }
            }}
            alignSourceId={alignSourceId}
            ruler={ruler}
            rulerFirstPoint={rulerFirst}
            onRulerPoint={handleRulerPoint}
            onEraseTarget={handleEraseTarget}
            chainAnchor={chainAnchor}
            isMaximized={maximizedPane === '2d'}
            onToggleMaximize={() => setMaximizedPane((p) => (p === '2d' ? 'none' : '2d'))}
          />
        </div>

        {/* Draggable Split Divider Handle (tablet/desktop only) */}
        {maximizedPane === 'none' && (
          <div
            onPointerDown={onSplitPointerDown}
            role="separator"
            aria-orientation="vertical"
            aria-label="تغییر نسبت نمایش دوبعدی و سه‌بعدی"
            className="hidden md:flex w-2 h-full bg-slate-200 hover:bg-[#0F6B6E]/35 cursor-col-resize items-center justify-center shrink-0 transition-colors z-20"
          >
            <div className="w-0.5 h-8 rounded-full bg-slate-400" />
          </div>
        )}

        {/* 3D Pane */}
        <div
          dir="rtl"
          className={`h-full min-w-0 flex-1 ${
            maximizedPane === '2d'
              ? 'hidden'
              : maximizedPane === '3d'
                ? 'w-full'
                : mobilePane === '3d'
                  ? 'w-full md:w-auto'
                  : 'hidden md:block'
          }`}
        >
          <Viewport3D
            resolved={resolved}
            previewGeometries={previewGeometries}
            selection={selection}
            onSelect={handleSelectWithTool}
            showNeighbors={showNeighbors}
            explodedFactor={exploded ? 1 : 0}
            cameraPreset={cameraPreset}
            cameraPresetTrigger={cameraPresetTrigger}
            isMaximized={maximizedPane === '3d'}
            onToggleMaximize={() => setMaximizedPane((p) => (p === '3d' ? 'none' : '3d'))}
            onRequestPreset={(preset) => {
              setCameraPreset(preset);
              setCameraPresetTrigger((t) => t + 1);
            }}
          />
        </div>
      </main>

      {/* 3. Middle Dynamic Context Bar (Fixed height h-14 — ZERO viewport jump!) */}
      <section
        aria-label="تنظیمات انتخاب فعلی"
        className="h-14 px-3 bg-white border-t border-slate-200 flex items-center justify-between gap-3 overflow-x-auto cad-scroll shrink-0"
      >
        {/* Level-1 Operation Confirm/Cancel when persistent Draw Preview is active */}
        {pendingDraw ? (
          <div className="flex items-center gap-2.5 w-full">
            <span className="text-xs font-semibold text-[#0F6B6E] whitespace-nowrap">
              {pendingDraw.kind === 'box'
                ? 'باکس ۴ صفحه‌ای'
                : pendingDraw.orientation === 'horizontal'
                  ? 'صفحه افقی ۰°'
                  : 'صفحه عمودی ۹۰°'}
            </span>
            <button
              type="button"
              onClick={() => {
                const isHoriz = pendingDraw.orientation !== 'vertical';
                setKeypad({
                  title: pendingDraw.kind === 'box' ? 'عرض باکس (cm)' : 'طول دقیق صفحه (cm)',
                  initialCm:
                    pendingDraw.kind === 'box' || isHoriz
                      ? Math.abs(pendingDraw.endXmm - pendingDraw.startXmm) / 10
                      : Math.abs(pendingDraw.endYmm - pendingDraw.startYmm) / 10,
                  minCm: 4,
                  maxCm: 450,
                  unitLabel: 'cm',
                  onApply: (cm) => {
                    const lenMm = roundMm(cm * 10);
                    if (pendingDraw.kind === 'box' || isHoriz) {
                      const sign = pendingDraw.endXmm >= pendingDraw.startXmm ? 1 : -1;
                      setPendingDraw({ ...pendingDraw, endXmm: pendingDraw.startXmm + sign * lenMm });
                    } else {
                      const sign = pendingDraw.endYmm >= pendingDraw.startYmm ? 1 : -1;
                      setPendingDraw({ ...pendingDraw, endYmm: pendingDraw.startYmm + sign * lenMm });
                    }
                    setKeypad(null);
                  },
                });
              }}
              className="h-9 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-mono tabular-nums font-semibold text-slate-900 cursor-pointer whitespace-nowrap"
              dir="ltr"
            >
              {pendingDraw.kind === 'box'
                ? `${Math.round(Math.abs(pendingDraw.endXmm - pendingDraw.startXmm) / 10)}×${Math.round(Math.abs(pendingDraw.endYmm - pendingDraw.startYmm) / 10)} cm`
                : pendingDraw.orientation === 'horizontal'
                  ? `${Math.round(Math.abs(pendingDraw.endXmm - pendingDraw.startXmm) / 10)} cm`
                  : `${Math.round(Math.abs(pendingDraw.endYmm - pendingDraw.startYmm) / 10)} cm`}
            </button>

            {/* Smart Joinery Switcher (auto-detected + manual override) */}
            <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg shrink-0">
              {(['between', 'on_top', 'miter'] as JoineryMode[]).map((jm) => (
                <button
                  key={jm}
                  type="button"
                  onClick={() =>
                    setPendingDraw({ ...pendingDraw, joinery: jm, joineryAutoDetected: false })
                  }
                  className={`h-8 px-2 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                    pendingDraw.joinery === jm
                      ? 'bg-[#0F6B6E] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {getJoineryLabelFa(jm)}
                </button>
              ))}
            </div>

            {/* Construction toggle */}
            <div className="hidden sm:flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg shrink-0">
              {(['single', 'thick_box_5cm'] as ThickConstruction[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setPendingDraw({ ...pendingDraw, construction: c })}
                  className={`h-8 px-2 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                    pendingDraw.construction === c
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {c === 'single' ? 'ساده' : '۵cm'}
                </button>
              ))}
            </div>

            <div className="mr-auto flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPendingDraw(null);
                  setChainAnchor(null);
                }}
                className="h-9 px-3 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>لغو</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmPendingDraw}
                className="h-9 px-3.5 rounded-lg bg-[#0F6B6E] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>تأیید</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Compact Breadcrumb */}
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                {renderBreadcrumb()}
              </span>
              {activeTool === 'align_s' && (
                <span className="text-xs text-sky-700 font-medium whitespace-nowrap">
                  {alignSourceId ? '· مقصد را بزنید' : '· مبدأ را بزنید'}
                </span>
              )}
              {activeTool === 'ruler' && ruler && (
                <span className="text-xs font-mono tabular-nums text-sky-700 font-semibold whitespace-nowrap" dir="ltr">
                  · {(Math.hypot(ruler.b.x - ruler.a.x, ruler.b.y - ruler.a.y) / 10).toFixed(1)} cm
                </span>
              )}
              {activeTool === 'move' && (
                <span className="text-xs text-amber-700 font-medium whitespace-nowrap">
                  · گوشه سقف برای شیب / لبه قطعه برای تغییر سایز
                </span>
              )}
            </div>

            <span className="h-5 w-px bg-slate-200 shrink-0" />

            {/* Draw tool mode controls when active without pendingDraw */}
            {activeTool === 'draw' && (
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'auto', label: 'خودکار' },
                      { id: 'panel', label: 'صفحه' },
                      { id: 'box', label: 'باکس' },
                      { id: 'chain', label: 'زنجیره' },
                    ] as { id: DrawMode; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setDrawMode(m.id);
                        setChainAnchor(null);
                      }}
                      className={`h-8 px-2.5 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        drawMode === m.id ? 'bg-[#0F6B6E] text-white' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg">
                  {(['single', 'thick_box_5cm'] as ThickConstruction[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setDrawConstruction(c)}
                      className={`h-8 px-2 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                        drawConstruction === c ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {c === 'single' ? 'ساده' : '۵cm'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Array count stepper when array tool is active */}
            {activeTool === 'array' && (
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs text-slate-600">تعداد:</span>
                <button
                  type="button"
                  onClick={() => setArrayCount((c) => Math.max(2, c - 1))}
                  className="h-8 w-8 rounded-lg bg-slate-100 text-slate-800 font-bold cursor-pointer"
                >
                  −
                </button>
                <span className="font-mono tabular-nums text-xs font-bold w-5 text-center">{arrayCount}</span>
                <button
                  type="button"
                  onClick={() => setArrayCount((c) => Math.min(10, c + 1))}
                  className="h-8 w-8 rounded-lg bg-slate-100 text-slate-800 font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
            )}

            {/* Case A: Empty Region Selected -> Smart 1-Tap Placement */}
            {selectedRegion && (
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs font-mono tabular-nums text-slate-500 ml-1" dir="ltr">
                  {Math.round(selectedRegion.widthMm / 10)}×{Math.round(selectedRegion.heightMm / 10)}×{Math.round(selectedRegion.depthMm / 10)} cm
                </span>
                {(
                  [
                    { id: 'shelf', label: '+ طبقه' },
                    { id: 'thick_shelf', label: '+ ۵cm' },
                    { id: 'split_v', label: '+ تقسیم V' },
                    { id: 'split_h', label: '+ تقسیم H' },
                    { id: 'drawer_bank', label: '+ کشو' },
                    { id: 'door_double', label: '+ درب' },
                    { id: 'hanging_rod', label: '+ آویز' },
                    { id: 'led_strip', label: '+ نور' },
                    { id: 'arch_niche', label: '+ قوس' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleQuickAddInRegion(selectedRegion.id, item.id)}
                    className="h-9 px-2.5 rounded-lg bg-slate-100 hover:bg-[#0F6B6E] hover:text-white text-slate-800 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            {/* Case B: Piece Selected (Shelf, Drawer, Door, Rod, Arch) */}
            {selectedPieceEntry && (
              <div className="flex items-center gap-2 shrink-0">
                {(selectedPieceEntry.piece.type === 'shelf' ||
                  selectedPieceEntry.piece.type === 'thick_shelf' ||
                  selectedPieceEntry.piece.type === 'hanging_rod') && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setKeypad({
                          title: 'ارتفاع از کف دهانه',
                          initialCm: selectedPieceEntry.piece.offsetYmm / 10,
                          minCm: 4,
                          maxCm: 280,
                          unitLabel: 'cm',
                          onApply: (cm) => {
                            commitUnit(
                              updatePiece(unit, selectedPieceEntry.piece.id, {
                                offsetYmm: roundMm(cm * 10),
                                offsetMode: 'locked',
                              }),
                            );
                            setKeypad(null);
                          },
                        })
                      }
                      className="h-9 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-mono tabular-nums text-slate-900 cursor-pointer whitespace-nowrap"
                      dir="ltr"
                    >
                      Y: {(selectedPieceEntry.piece.offsetYmm / 10).toFixed(1)} cm
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        commitUnit(
                          updatePiece(unit, selectedPieceEntry.piece.id, {
                            offsetMode: selectedPieceEntry.piece.offsetMode === 'locked' ? 'auto' : 'locked',
                          }),
                        )
                      }
                      aria-label="قفل یا خودکار ارتفاع"
                      className={`h-9 px-2 rounded-lg flex items-center gap-1 text-xs font-medium cursor-pointer ${
                        selectedPieceEntry.piece.offsetMode === 'locked'
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {selectedPieceEntry.piece.offsetMode === 'locked' ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </>
                )}

                {(selectedPieceEntry.piece.type === 'shelf' ||
                  selectedPieceEntry.piece.type === 'thick_shelf') && (
                  <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg">
                    {(['single', 'double', 'thick_box_5cm'] as ThickConstruction[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() =>
                          commitUnit(
                            updatePiece(unit, selectedPieceEntry.piece.id, {
                              construction: c,
                            }),
                          )
                        }
                        className={`h-8 px-2 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                          selectedPieceEntry.piece.construction === c
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {getConstructionLabelFa(c)}
                      </button>
                    ))}
                  </div>
                )}

                {selectedPieceEntry.piece.type === 'drawer_bank' && (
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() =>
                          commitUnit(
                            updatePiece(unit, selectedPieceEntry.piece.id, {
                              drawerCount: cnt,
                            }),
                          )
                        }
                        className={`h-8 w-8 rounded-lg text-xs font-mono font-semibold cursor-pointer ${
                          (selectedPieceEntry.piece.drawerCount ?? 3) === cnt
                            ? 'bg-[#0F6B6E] text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {cnt}
                      </button>
                    ))}
                  </div>
                )}

                {/* Material Swatches */}
                <div className="flex items-center gap-1">
                  {SWATCH_MATERIAL_IDS.map((mid: MaterialId) => {
                    const m = getMaterial(mid);
                    const active = (selectedPieceEntry.piece.materialId ?? unit.structure.carcassMaterialId) === mid;
                    return (
                      <button
                        key={mid}
                        type="button"
                        title={m.nameFa}
                        aria-label={`متریال ${m.nameFa}`}
                        onClick={() =>
                          commitUnit(updatePiece(unit, selectedPieceEntry.piece.id, { materialId: mid }))
                        }
                        className={`w-6 h-6 rounded-full border cursor-pointer transition-transform ${
                          active ? 'border-[#0F6B6E] ring-2 ring-[#0F6B6E]/40 scale-110' : 'border-slate-300'
                        }`}
                        style={{ backgroundColor: m.colorHex }}
                      />
                    );
                  })}
                </div>

                {(selectedPieceEntry.piece.type === 'shelf' ||
                  selectedPieceEntry.piece.type === 'thick_shelf') && (
                  <button
                    type="button"
                    onClick={() => commitUnit(createShelfArray(unit, selectedPieceEntry.piece.id, 4))}
                    className="h-9 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    تکثیر ۴
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleEraseTarget(selection)}
                  aria-label="حذف قطعه"
                  className="h-9 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  حذف
                </button>
              </div>
            )}

            {/* Case C: Divider Selected */}
            {selectedDividerHost?.split && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setKeypad({
                      title: 'موقعیت جداکننده',
                      initialCm: selectedDividerHost.split!.positionMm / 10,
                      minCm: 10,
                      maxCm: 350,
                      unitLabel: 'cm',
                      onApply: (cm) => {
                        commitUnit(
                          updateDividerPosition(
                            unit,
                            selectedDividerHost.split!.dividerId,
                            cm * 10,
                            'locked',
                          ),
                        );
                        setKeypad(null);
                      },
                    })
                  }
                  className="h-9 px-2.5 rounded-lg bg-slate-100 text-xs font-mono tabular-nums text-slate-900 cursor-pointer"
                  dir="ltr"
                >
                  {(selectedDividerHost.split.positionMm / 10).toFixed(1)} cm
                </button>

                <button
                  type="button"
                  onClick={() => handleEraseTarget(selection)}
                  className="h-9 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  حذف و ادغام
                </button>
              </div>
            )}

            {/* Case D: Structural Panel Selected */}
            {selectedPanelCut && (
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-mono tabular-nums text-slate-600" dir="ltr">
                  {selectedPanelCut.lengthMm} × {selectedPanelCut.widthMm} × {selectedPanelCut.thicknessMm} mm
                </span>
                <span className="text-xs text-slate-500">· {selectedPanelCut.joineryNote}</span>
                {selection?.kind === 'extra' && (
                  <button
                    type="button"
                    onClick={() => handleEraseTarget(selection)}
                    className="h-9 px-2.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold cursor-pointer"
                  >
                    حذف
                  </button>
                )}
              </div>
            )}

            {/* Case E: Default Unit Parameters */}
            {!selectedRegion && !selectedPieceEntry && !selectedDividerHost && !selectedPanelCut && activeTool !== 'draw' && activeTool !== 'array' && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setKeypad({
                      title: 'عرض کل (cm)',
                      initialCm: unit.structure.widthMm / 10,
                      minCm: 30,
                      maxCm: 400,
                      unitLabel: 'cm',
                      onApply: (cm) => {
                        commitUnit(updateUnitStructure(unit, { widthMm: cm * 10 }));
                        setKeypad(null);
                      },
                    })
                  }
                  className="h-9 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-800 cursor-pointer whitespace-nowrap flex items-center gap-1"
                >
                  <span>عرض</span>
                  <span className="font-mono tabular-nums font-semibold" dir="ltr">
                    {Math.round(unit.structure.widthMm / 10)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setKeypad({
                      title: 'ارتفاع کل (cm)',
                      initialCm: unit.structure.heightMm / 10,
                      minCm: 30,
                      maxCm: 320,
                      unitLabel: 'cm',
                      onApply: (cm) => {
                        commitUnit(updateUnitStructure(unit, { heightMm: cm * 10 }));
                        setKeypad(null);
                      },
                    })
                  }
                  className="h-9 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-800 cursor-pointer whitespace-nowrap flex items-center gap-1"
                >
                  <span>ارتفاع</span>
                  <span className="font-mono tabular-nums font-semibold" dir="ltr">
                    {Math.round(unit.structure.heightMm / 10)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setKeypad({
                      title: 'عمق کل (cm)',
                      initialCm: unit.structure.depthMm / 10,
                      minCm: 18,
                      maxCm: 140,
                      unitLabel: 'cm',
                      onApply: (cm) => {
                        commitUnit(updateUnitStructure(unit, { depthMm: cm * 10 }));
                        setKeypad(null);
                      },
                    })
                  }
                  className="h-9 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-800 cursor-pointer whitespace-nowrap flex items-center gap-1"
                >
                  <span>عمق</span>
                  <span className="font-mono tabular-nums font-semibold" dir="ltr">
                    {Math.round(unit.structure.depthMm / 10)}
                  </span>
                </button>

                {/* Live Slope readout badge ONLY when slope was actually dragged via corners (NO static default!) */}
                {(unit.structure.slopeTopLeftDeltaMm > 0 || unit.structure.slopeTopRightDeltaMm > 0) && (
                  <button
                    type="button"
                    onClick={() =>
                      commitUnit(
                        updateUnitStructure(unit, {
                          slopeTopLeftDeltaMm: 0,
                          slopeTopRightDeltaMm: 0,
                        }),
                      )
                    }
                    className="h-9 px-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium cursor-pointer whitespace-nowrap flex items-center gap-1"
                    title="حذف شیب"
                  >
                    <span className="font-mono tabular-nums" dir="ltr">
                      {calcMiterAngleDeg(
                        unit.structure.widthMm,
                        Math.abs(unit.structure.slopeTopRightDeltaMm - unit.structure.slopeTopLeftDeltaMm),
                      )}°
                    </span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                {/* Joinery Segmented Control */}
                <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg">
                  {(['between', 'on_top', 'miter'] as JoineryMode[]).map((jm) => (
                    <button
                      key={jm}
                      type="button"
                      onClick={() => commitUnit(updateUnitStructure(unit, { joinery: jm }))}
                      className={`h-8 px-2.5 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                        unit.structure.joinery === jm
                          ? 'bg-[#0F6B6E] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {getJoineryLabelFa(jm)}
                    </button>
                  ))}
                </div>

                {/* Front/Carcass Material Swatches */}
                <div className="flex items-center gap-1 pr-1">
                  {SWATCH_MATERIAL_IDS.map((mid: MaterialId) => {
                    const m = getMaterial(mid);
                    const active = unit.structure.frontMaterialId === mid;
                    return (
                      <button
                        key={mid}
                        type="button"
                        title={`نما: ${m.nameFa}`}
                        aria-label={`رنگ نما ${m.nameFa}`}
                        onClick={() =>
                          commitUnit(
                            updateUnitStructure(unit, {
                              frontMaterialId: mid,
                            }),
                          )
                        }
                        className={`w-6 h-6 rounded-full border cursor-pointer transition-transform ${
                          active ? 'border-[#0F6B6E] ring-2 ring-[#0F6B6E]/40 scale-110' : 'border-slate-300'
                        }`}
                        style={{ backgroundColor: m.colorHex }}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* 4. Bottom Tablet-First Compact Toolbar */}
      <nav
        aria-label="نوار ابزار طراحی"
        className="h-[68px] px-2 bg-white border-t border-slate-200 flex items-center justify-start md:justify-center gap-1 overflow-x-auto cad-scroll shrink-0"
      >
        {toolbarItems.map((item, idx) => {
          const prevGroup = idx > 0 ? toolbarItems[idx - 1].group : item.group;
          const isActive = activeTool === item.id;
          return (
            <React.Fragment key={item.id}>
              {prevGroup !== item.group && (
                <span className="h-8 w-px bg-slate-200 mx-1 shrink-0" aria-hidden="true" />
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveTool(item.id);
                  if (item.id !== 'draw') {
                    setChainAnchor(null);
                    setPendingDraw(null);
                  }
                  if (item.id !== 'align_s') setAlignSourceId(null);
                  if (item.id !== 'ruler') {
                    setRuler(null);
                    setRulerFirst(null);
                  }
                  if (
                    item.id === 'draw' ||
                    item.id === 'move' ||
                    item.id === 'split_v' ||
                    item.id === 'split_h' ||
                    item.id === 'shelf' ||
                    item.id === 'thick_panel' ||
                    item.id === 'rod'
                  ) {
                    if (viewFace === 'front' && unit.rootRegion.split && item.id !== 'move') {
                      setViewFace('section');
                    }
                    setMobilePane('2d');
                  }
                }}
                aria-label={item.label}
                aria-pressed={isActive}
                className={`min-w-[54px] h-[52px] px-2 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#0F6B6E] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span className="text-[10px] font-medium whitespace-nowrap leading-none">
                  {item.label}
                </span>
              </button>
            </React.Fragment>
          );
        })}

        <span className="h-8 w-px bg-slate-200 mx-1 shrink-0" aria-hidden="true" />

        {/* Independent General Snap Toggle (distinct from S align tool!) */}
        <button
          type="button"
          onClick={() => setSnapEnabled((v) => !v)}
          aria-label="اسنپ عمومی"
          aria-pressed={snapEnabled}
          className={`min-w-[54px] h-[52px] px-2 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors shrink-0 cursor-pointer ${
            snapEnabled
              ? 'bg-slate-900 text-white'
              : 'text-slate-500 hover:bg-slate-100'
          }`}
        >
          <Magnet className="w-5 h-5" />
          <span className="text-[10px] font-medium whitespace-nowrap leading-none">Snap</span>
        </button>
      </nav>

      {/* Cut Master Slide-over Drawer */}
      <CutMasterDrawer
        open={cutMasterOpen}
        resolved={resolved}
        selectedLogicalId={selection?.id ?? null}
        onSelectPart={(logicalId) => {
          setSelection({ kind: 'panel', id: logicalId });
          setCutMasterOpen(false);
        }}
        onClose={() => setCutMasterOpen(false)}
      />

      {/* Touch Numeric Keypad Modal */}
      {keypad && (
        <NumericKeypad
          title={keypad.title}
          initialCm={keypad.initialCm}
          minCm={keypad.minCm}
          maxCm={keypad.maxCm}
          unitLabel={keypad.unitLabel}
          onConfirm={keypad.onApply}
          onClose={() => setKeypad(null)}
        />
      )}
    </div>
  );
}
