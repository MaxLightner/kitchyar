import {attachModule,detachModule,updateModule,ROOT_MODULE,sideLabels} from './moduleLayout';
import type {ModuleSide} from './types';
import {pickUnitRuler,applyUnitRuler} from './unitRuler';
import {editProfileCorner,eraseProfileEdge,moveProfileNode,moveProfileEdge} from './panelProfiles';
import {measureDistance} from '../cad/ruler';
import type {IslandEdge,IslandEdgeKind} from '../cad/types';
import {addSurfacePanel,dragExtraPanelEnd} from './engine';
import {DoorSettings,FinishChoices} from '../components/SideInspector';
import {nativeFront,frontGeometry,patchNativeFront,splitNativeFront} from './nativeFront';
import {toKitchenFinish} from './materials';
import type {ProjectState,CabinetFinishId} from '../cad/types';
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
  applyAlignS,
  applyBoxOrPanelDraw,
  calcMiterAngleDeg,
  deleteDividerAndMerge,
  dragUnitCornerSlope,
  findPieceWithRegion,
  findRegionByDividerId,
  getConstructionLabelFa,
  getJoineryLabelFa,
  setRegionFrame,
  moveExtraPanel,
  removePieceById,
  resizeExtraPanelEdge,
  resolveUnit,
  roundMm,
  updateDividerPosition,
  updatePiece,
  updateUnitStructure,
} from './engine';
import { getMaterial, SWATCH_MATERIAL_IDS } from './materials';
import { FRAME_WIDTH_OPTIONS } from '../cad/constants';
import { isRegionTool,logicalSelection,toolAllowed } from './toolPolicy';
import { arrangeArray,arraySource,owningArray,placeRegionTool,unlinkArray,type EditResult,type FrameMode,type Point } from './editorCommands';
import './UnitBuilderV2.css';
import { createPresetUnits } from './presets';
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
} from './types';
import { CutMasterDrawer } from './CutMasterDrawer';
import { NumericKeypad } from './NumericKeypad';
import { Viewport2D } from './Viewport2D';
import { Viewport3D } from './Viewport3D';

const STORAGE_KEY = 'kitchyar_unit_builder_v1';

interface KeypadRequest {
  title: string;
  initialCm: number;
  minCm: number;
  maxCm: number;
  unitLabel: string;
  onApply: (valCm: number) => void;
}

function loadInitialUnits(): UnitAssembly[] {
  const defaults = createPresetUnits();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const saved = JSON.parse(raw) as UnitAssembly[];
    if (Array.isArray(saved) && saved.length > 0 && saved[0]?.structure && saved[0]?.rootRegion) {
      const merged=[...saved,...defaults.filter(d=>!saved.some(u=>u.id===d.id))];
      return merged.map((u) => ({
        ...u,
        structure: {
          ...u.structure,
          slopeTopLeftDeltaMm: u.structure.slopeTopLeftDeltaMm ?? 0,
          slopeTopRightDeltaMm: u.structure.slopeTopRightDeltaMm ?? 0,
        },
      }));
    }
  } catch {
    // Ignore corrupted storage
  }
  return defaults;
}

export interface UnitBuilderV2Props {
  initialUnit?: UnitAssembly;
  embeddedModule?:boolean;
  project?:ProjectState;
  boxTitle?: string;
  notice?: string;
  library?: UnitAssembly[];
  onSaveUnit?: (unit: UnitAssembly) => void;
  onSaveToBox?: (unit: UnitAssembly,edges?:{edge:IslandEdge;kind:IslandEdgeKind;extensionCm?:number}[]) => void;
  onPlaceInKitchen?: (unit: UnitAssembly) => void;
  onClose?: () => void;
  onGenerateWardrobe?: (unit:UnitAssembly,settings:{mode:'mixed'|'shelves'|'long'|'short';shelfCount:number;drawerCount:number;drawerHeightCm:number;alternative:boolean})=>{unit?:UnitAssembly;message:string};
}

export function UnitBuilderV2({
  initialUnit,
  embeddedModule=false,
  project,
  boxTitle,
  notice,
  library: externalLibrary,
  onSaveUnit,
  onSaveToBox,
  onPlaceInKitchen,
  onClose,
  onGenerateWardrobe,
}: UnitBuilderV2Props = {}) {
  const [materialPicker,setMaterialPicker]=useState<null|"piece"|"front"|"body"|"extra">(null);
  const [frontSettingsOpen,setFrontSettingsOpen]=useState(false);
  const [frontIndex,setFrontIndex]=useState(0);
  const [outwardFillet,setOutwardFillet]=useState(false);
  const [editingModule,setEditingModule]=useState<string|null>(null);
  const [modulePicker,setModulePicker]=useState(false);
  const [modulePreset,setModulePreset]=useState('preset_decor');
  const [joinSide,setJoinSide]=useState<ModuleSide>('right');
  const [surfacePicker,setSurfacePicker]=useState(false);
  const [islandEdits,setIslandEdits]=useState<{edge:IslandEdge;kind:IslandEdgeKind;extensionCm?:number}[]>([]);
  const [islandEdge,setIslandEdge]=useState<IslandEdge>('back');
  const [breakfastCm,setBreakfastCm]=useState(30);
  const [library, setLibrary] = useState<UnitAssembly[]>(() => {
    const base = externalLibrary && externalLibrary.length > 0 ? externalLibrary : loadInitialUnits();
    if (initialUnit && !base.some((u) => u.id === initialUnit.id)) {
      return [initialUnit, ...base];
    }
    return base;
  });
  const [activeUnitId, setActiveUnitId] = useState<string>(() => initialUnit?.id ?? (externalLibrary?.[0]?.id ?? loadInitialUnits()[0].id));

  const [unit, setUnit] = useState<UnitAssembly>(() => {
    if (initialUnit) return structuredClone(initialUnit);
    const list = externalLibrary && externalLibrary.length > 0 ? externalLibrary : loadInitialUnits();
    return list[0];
  });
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
  const [arrayCount,setArrayCount]=useState(3);
  const [arraySourceId,setArraySourceId]=useState<string|null>(null);
  const [arrayStart,setArrayStart]=useState<Point|null>(null);
  const [arrayEnd,setArrayEnd]=useState<Point|null>(null);
  const [frameWidth,setFrameWidth]=useState<number>(5);
  const [frameMode,setFrameMode]=useState<FrameMode>('edge');
  const [drawerCount,setDrawerCount]=useState(3);
  const [pendingEdit,setPendingEdit]=useState<EditResult|null>(null);
  const [message,setMessage]=useState('');
  const [autoMode,setAutoMode]=useState<'mixed'|'shelves'|'long'|'short'>('mixed');
  const [autoShelves,setAutoShelves]=useState(5);
  const [autoDrawers,setAutoDrawers]=useState(3);
  const [autoOpen,setAutoOpen]=useState(false);
  const [autoAlternative,setAutoAlternative]=useState(false);
  const [previewGeometries, setPreviewGeometries] = useState<GeometryBox3D[]>([]);
  const [alignSourceId, setAlignSourceId] = useState<string | null>(null);
  const [ruler, setRuler] = useState<RulerMeasurement | null>(null);
  const [rulerFirst, setRulerFirst] = useState<{ x: number; y: number } | null>(null);

  // Split pane state
  const [splitPct, setSplitPct] = useState(48);
  const [maximizedPane, setMaximizedPane] = useState<'none' | '2d' | '3d'>('none');
  const [mobilePane, setMobilePane] = useState<'2d' | '3d'>('2d');
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const draggingSplitRef = useRef(false);

  const resolved = useMemo(() => resolveUnit(unit), [unit]);

  const unitRef=useRef(unit);
  unitRef.current=unit;
  const dragOriginal=useRef<UnitAssembly|null>(null);
  const updateLive=useCallback((fn:(u:UnitAssembly)=>UnitAssembly)=>{
    const next=fn(unitRef.current);
    unitRef.current=next;setUnit(next);setSavedFlag(false);
  },[]);
  const commitUnit=useCallback((next:UnitAssembly)=>{
    const prev=unitRef.current;
    if(next===prev)return;
    setHistory(h=>[...h.slice(-39),prev]);
    setFuture([]);unitRef.current=next;setUnit(next);setSavedFlag(false);
  },[]);
  const beginGesture=useCallback(()=>{dragOriginal.current=unitRef.current;},[]);
  const endGesture=useCallback((cancel:boolean)=>{
    const old=dragOriginal.current;dragOriginal.current=null;
    if(!old)return;
    if(cancel){unitRef.current=old;setUnit(old);return;}
    if(old!==unitRef.current){setHistory(h=>[...h.slice(-39),old]);setFuture([]);}
  },[]);
  const clearOperation=useCallback(()=>{
    setPendingEdit(null);setPendingDraw(null);setChainAnchor(null);
    setArrayStart(null);setArrayEnd(null);setArraySourceId(null);setMessage('');
  },[]);
  const handleUndo=useCallback(()=>{
    clearOperation();
    if(!history.length)return;
    const prev=history[history.length-1],current=unitRef.current;
    setHistory(history.slice(0,-1));setFuture(f=>[current,...f.slice(0,39)]);
    unitRef.current=prev;setUnit(prev);setSelection(null);setSavedFlag(false);
  },[history,clearOperation]);
  const handleRedo=useCallback(()=>{
    clearOperation();
    if(!future.length)return;
    const next=future[0],current=unitRef.current;
    setFuture(future.slice(1));setHistory(h=>[...h.slice(-39),current]);
    unitRef.current=next;setUnit(next);setSelection(null);setSavedFlag(false);
  },[future,clearOperation]);

  const arrayResult=useMemo(()=>activeTool==='array'&&arraySourceId&&arrayStart&&arrayEnd
    ?arrangeArray(unit,arraySourceId,arrayStart,arrayEnd,arrayCount):null,[unit,activeTool,arraySourceId,arrayStart,arrayEnd,arrayCount]);
  const confirmEdit=useCallback(()=>{
    const proposed=pendingEdit??arrayResult;
    if(!proposed||proposed.message)return;
    commitUnit(proposed.unit);setSelection(proposed.selection);
    clearOperation();setActiveTool('select');
  },[pendingEdit,arrayResult,commitUnit,clearOperation]);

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
      if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLTextAreaElement)return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if(e.key==='Enter'&&(pendingEdit||arrayResult)){e.preventDefault();confirmEdit();
      } else if (e.key === 'Enter' && pendingDraw) {
        e.preventDefault();
        handleConfirmPendingDraw();
      } else if (e.key === 'Escape') {
        clearOperation();
        setAlignSourceId(null);
        setActiveTool('select');
        setRuler(null);
        setRulerFirst(null);
        setKeypad(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo, handleRedo, pendingDraw, handleConfirmPendingDraw,pendingEdit,arrayResult,confirmEdit,clearOperation]);

  // Switch preset unit
  const handleSelectUnitPreset = (id: string) => {
    const found = library.find((u) => u.id === id);
    if (!found) return;
    if((pendingDraw||pendingEdit||arrayStart)&&!window.confirm('عملیات تأییدنشده لغو شود؟'))return;
    clearOperation();setActiveTool('select');setAutoOpen(false);
    setActiveUnitId(id);
    const copy=structuredClone(found);if(initialUnit){copy.worldXmm=unit.worldXmm;copy.worldYmm=unit.worldYmm;copy.worldZmm=unit.worldZmm;}unitRef.current=copy;setUnit(copy);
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

  // Persist current unit into localStorage
  const handleSave = () => {
    const nextLib = library.map((u) => (u.id === activeUnitId ? unit : u));
    setLibrary(nextLib);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextLib));
    } catch {
      // Ignore quota issues
    }
    onSaveUnit?.(unit); setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 1800);
  };

  // Reset to clean factory presets
  const handleResetUnit = () => {
    const factory = createPresetUnits().find((u) => u.id === activeUnitId);
    if (!factory) return;
    clearOperation();commitUnit(factory);
    setSelection(null);
    setPendingDraw(null);
    setRuler(null);
  };

  const stage=(edit:EditResult)=>{
    if(edit.message){setMessage(edit.message);return;}
    setMessage('');setPendingEdit(edit);
  };
  const options={frameWidthMm:frameWidth*10,frameMode,drawerCount};
  const handleRegionAction=(regionId:string,x:number,y:number)=>{
    if(pendingEdit||pendingDraw)return;
    stage(placeRegionTool(unit,regionId,activeTool,{x,y},options));
  };
  const handleQuickAddInRegion=(regionId:string,tool:ToolId)=>{
    if(pendingEdit||pendingDraw||arrayStart)return;
    const rb=resolved.regions.find(r=>r.id===regionId);
    if(!rb)return;
    setActiveTool(tool);
    setViewFace('section');setMobilePane('2d');if(maximizedPane==='3d')setMaximizedPane('2d');
    if(tool!=='thick_panel'&&tool!=='drawer')stage(placeRegionTool(unit,regionId,tool,{x:(rb.x0+rb.x1)/2,y:(rb.y0+rb.y1)/2},options));
  };
  const handleEraseTarget=(target:SelectionTarget)=>{
    if(!target||pendingEdit)return;
    const normalized=logicalSelection(unit,target.id,target);
    if(normalized?.kind==='divider'){
      const res=deleteDividerAndMerge(unlinkArray(unit,normalized.id),normalized.id);
      if(!res.mergedRegionId){setMessage('ابتدا اجزا و تقسیمات وابسته را حذف یا آزاد کنید؛ حذف نباید باعث از بین رفتن طرح شود');return;}
      stage({unit:res.nextUnit,selection:{kind:'region',id:res.mergedRegionId},preview:[]});
    }else if(normalized?.kind==='module'){stage({unit:detachModule(unit,normalized.id),selection:null,preview:[]});
    }else if(normalized?.kind==='piece'||normalized?.kind==='extra'){
      const base=unlinkArray(unit,normalized.id);
      stage({unit:removePieceById(base,normalized.id),selection:null,preview:[]});
    }else if(normalized?.kind==='panel'){const next=unit.structure.profiles?.some(p=>p.edgeIds.includes(normalized.id)||normalized.id.startsWith(p.id+'_corner_'))?eraseProfileEdge(unit,normalized.id):unit;if(next!==unit)stage({unit:next,selection:null,preview:[]});else {const n=structuredClone(unit);n.structure.removedPanels=[...new Set([...(n.structure.removedPanels??[]),normalized.id])];stage({unit:n,selection:null,preview:[]});}}else setMessage('قطعه‌ای را برای حذف انتخاب کنید');
  };
  const chooseArraySource=(id:string)=>{
    const source=arraySource(unit,id);
    if(!source){setMessage('قطعه، در، کشو، جداکننده، یونیت یا صفحه آزاد انتخاب کنید');return;}
    setArraySourceId(source.sourceId);setMessage('');
    setArrayStart(source.group?.start??null);setArrayEnd(source.group?.end??null);
    if(source.group)setArrayCount(source.group.count);
    setSelection(logicalSelection(unit,source.sourceId));
  };
  const handleArrayPoint=(pt:Point)=>{
    if(!arraySourceId)return;
    const source=arraySource(unit,arraySourceId);
    if(!source)return;
    const point=source.axis==='vertical'?{x:source.center.x,y:pt.y}:source.axis==='horizontal'?{x:pt.x,y:source.center.y}:pt;
    if(!arrayStart||arrayEnd){setArrayStart(point);setArrayEnd(null);}
    else setArrayEnd(point);
    setMessage('');
  };
  const handleSelectWithTool=(target:SelectionTarget)=>{
    if(pendingEdit||pendingDraw)return;
    target=target?logicalSelection(unit,target.id,target):null;
    if(activeTool==='erase'&&target){handleEraseTarget(target);return;}
    if(activeTool==='align_s'){
      if(!target){setAlignSourceId(null);return;}
      if(!alignSourceId&&target.kind==='piece'){setAlignSourceId(target.id);setSelection(target);return;}
      if(alignSourceId&&(target.kind==='piece'||target.kind==='divider')){
        const g=resolved.geometries.find(x=>x.logicalId===target!.id);
        if(g){const next=applyAlignS(unlinkArray(unit,alignSourceId),alignSourceId,g.cy-g.sy/2);stage({unit:next,selection:logicalSelection(next,alignSourceId),preview:resolveUnit(next).geometries.filter(x=>x.logicalId===alignSourceId)});}
        setAlignSourceId(null);return;
      }
    }
    if(activeTool==='array'&&target&&!arraySourceId){chooseArraySource(target.id);return;}
    if(activeTool==='array'&&arraySourceId){setMessage('نقطه شروع و پایان را در نمای دوبعدی بزنید');return;}
    setSelection(target);
  };

  const handleRulerPoint = (pt: { x: number; y: number }) => {
    if (!rulerFirst) {
      setRulerFirst(pt);
      setRuler({ a: pt, b: pt });
    } else {
      setRuler(pickUnitRuler(unit,viewFace,rulerFirst,pt));
      setRulerFirst(null);
    }
  };

  // Drag split bar handler
  const onSplitPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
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
      window.removeEventListener('pointercancel',onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel',onUp);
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
    { id: 'thick_panel', label: 'فریم', icon: <BoxSelect className="w-5 h-5" />, group: 2 },
    { id: 'door', label: 'درب', icon: <DoorClosed className="w-5 h-5" />, group: 2 },
    { id: 'drawer', label: 'کشو', icon: <LayoutGrid className="w-5 h-5" />, group: 2 },
    { id: 'rod', label: 'آویز', icon: <Shirt className="w-5 h-5" />, group: 2 },
    { id: 'light', label: 'نور', icon: <Lightbulb className="w-5 h-5" />, group: 2 },
    { id: 'array', label: 'Array', icon: <Copy className="w-5 h-5" />, group: 3 },
    { id: 'align_s', label: 'S', icon: <AlignHorizontalJustifyCenter className="w-5 h-5" />, group: 3 },
    { id: 'ruler', label: 'خط‌کش', icon: <Ruler className="w-5 h-5" />, group: 3 },
    {id:'fillet',label:'فیلت',icon:<RotateCcw className="w-5 h-5"/>,group:3},
    {id:'chamfer',label:'چمفر',icon:<PenLine className="w-5 h-5"/>,group:3},
    { id: 'erase', label: 'پاک‌کن', icon: <Eraser className="w-5 h-5" />, group: 3 },
  ].filter(item=>toolAllowed(unit.category,item.id as ToolId)) as {id:ToolId;label:string;icon:React.ReactNode;group:number}[];

  const activateTool=(id:ToolId)=>{
    if(!toolAllowed(unit.category,id))return;
    if(id===activeTool&&!pendingEdit&&!pendingDraw&&!arrayStart)return;
    if(pendingEdit||pendingDraw||arrayResult){
      const valid=pendingDraw||pendingEdit||!arrayResult?.message;
      if(valid&&window.confirm('عملیات جاری تأیید شود؟ (لغو: کنار گذاشتن تغییرات)')){
        if(pendingDraw)handleConfirmPendingDraw();else confirmEdit();
      }
    }
    clearOperation();setActiveTool(id);setAutoOpen(false);
    setAlignSourceId(null);setRuler(null);setRulerFirst(null);
    if(isRegionTool(id)||['draw','array','ruler','move','align_s','fillet','chamfer'].includes(id)){
      setMobilePane('2d');if(maximizedPane==='3d')setMaximizedPane('2d');
      setViewFace(id==='door'||id==='drawer'?'front':'section');
    }
    if(id==='array'&&selection&&arraySource(unit,selection.id))chooseArraySource(selection.id);
  };
  const canCommit=!!(pendingEdit||arrayResult&&!arrayResult.message);
  const hasOperation=!!(pendingEdit||pendingDraw||arrayStart||arraySourceId);
  const editPreview=pendingEdit?.preview??arrayResult?.preview??[];
  const proposedUnit=pendingEdit?.unit??(!arrayResult?.message?arrayResult?.unit:undefined);
  const displayResolved=useMemo(()=>proposedUnit?resolveUnit(proposedUnit):resolved,[proposedUnit,resolved]);
  const activeGroup=owningArray(unit,selection?.id);
  const changePiece=(id:string,patch:Parameters<typeof updatePiece>[2])=>{
    commitUnit(updatePiece(unlinkArray(unit,id),id,patch));
  };

  const renderBreadcrumb = () => {
    const parts: string[] = [unit.nameFa];
    if (selectedRegion) parts.push(selectedRegion.labelFa);
    else if (selectedPieceEntry) parts.push(selectedPieceEntry.piece.labelFa);
    else if (selectedDividerHost?.split) parts.push('جداکننده');
    else if (selectedPanelCut) parts.push(selectedPanelCut.labelFa);
    return parts.join(' ‹ ');
  };

  const child=unit.modules?.find(m=>m.id===editingModule);
  if(child)return <UnitBuilderV2 key={child.id} embeddedModule initialUnit={child.assembly} project={project} boxTitle={child.assembly.nameFa} onClose={()=>setEditingModule(null)} onSaveToBox={assembly=>{commitUnit(updateModule(unit,child.id,{assembly}));setEditingModule(null);}}/>;
  const selectedModule=selection?.kind==='module'?unit.modules?.find(m=>m.id===selection.id):undefined;
  return (
    <div
      dir="rtl"
      className="ub-shell fixed inset-0 z-[120] flex flex-col bg-[#F4F5F6] text-[#17202A] overflow-hidden"
      data-testid="unit-builder"
      data-parts-count={resolved.totalPartsCount}
      data-selected-id={selection?.id ?? ''}
    >
      {/* 1. Compact Top Header Bar */}
      <header className="ub-header bg-white border-b border-slate-200">
        {/* Preset Selector + Brand */}
        <div className="ub-header-group flex items-center gap-2">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              بازگشت
            </button>
          )}
          <span className="text-xs sm:text-sm font-bold tracking-tight text-[#0F6B6E] whitespace-nowrap shrink-0">
            {boxTitle ? `KitchyAR · ${boxTitle}` : 'KitchyAR'}
          </span>
          {onSaveToBox && (
            <button
              type="button"
              disabled={hasOperation}
              onClick={() => onSaveToBox(unit,islandEdits)}
              className="h-8 px-2.5 rounded-lg bg-[#0F6B6E] text-white text-xs font-bold hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              ذخیره روی یونیت
            </button>
          )}
          {onPlaceInKitchen && (
            <button
              type="button"
              disabled={hasOperation}
              onClick={() => onPlaceInKitchen(unit)}
              className="h-8 px-2.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              قرار دادن در آشپزخانه
            </button>
          )}
          <span className="text-slate-300 select-none" aria-hidden="true">|</span>
          {!embeddedModule&&<select
            value={activeUnitId}
            onChange={(e) => handleSelectUnitPreset(e.target.value)}
            aria-label="انتخاب مجموعه"
            className="h-8 px-1.5 sm:px-2 rounded-md bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0F6B6E]/30 max-w-[116px] sm:max-w-[185px] truncate"
          >
            {library.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nameFa}
              </option>
            ))}
          </select>}
        </div>

        {/* Center Undo/Redo + Context Toggles (tablet/desktop) */}
        <div className="ub-header-group flex items-center gap-1">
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
        <div className="ub-header-group flex items-center gap-1.5">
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
            disabled={hasOperation}
            onClick={embeddedModule?()=>onSaveToBox?.(unit,islandEdits):handleSave}
            aria-label="ثبت در پروژه"
            className="h-9 px-3.5 rounded-lg bg-[#0F6B6E] hover:bg-[#0B5759] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
          >
            {savedFlag ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>{savedFlag ? 'ثبت شد' : 'ثبت'}</span>
          </button>
        </div>
      </header>

      {notice&&<div className="px-3 py-2 text-xs text-amber-900 bg-amber-50 border-b border-amber-200 shrink-0" role="alert">{notice}</div>}

      {/* Mobile View Switcher (< md only) */}
      <div className="ub-pane-switch items-center justify-between gap-2 px-2 py-1.5 bg-white border-b border-slate-200 shrink-0">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 flex-1">
          <button
            type="button"
            onClick={() => {setMobilePane('2d');setMaximizedPane('none');}}
            className={`flex-1 h-8 rounded-md text-xs font-semibold cursor-pointer ${
              mobilePane === '2d' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            دوبعدی (2D)
          </button>
          <button
            type="button"
            onClick={() => {setMobilePane('3d');setMaximizedPane('none');}}
            className={`flex-1 h-8 rounded-md text-xs font-semibold cursor-pointer ${
              mobilePane === '3d' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            سه‌بعدی (3D)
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
          className={`ub-pane ub-pane-2d ${maximizedPane==='3d'?'ub-forced-hidden':maximizedPane==='2d'?'ub-maximized':mobilePane==='2d'?'ub-mobile-active':''}`}
          style={{'--ub-split':splitPct+'%'} as React.CSSProperties}
        >
          <Viewport2D
            resolved={displayResolved}
            operationPending={!!pendingEdit}
            selection={selection}
            onSelect={handleSelectWithTool}
            activeTool={activeTool}
            drawMode={drawMode}
            drawConstruction={drawConstruction}
            editPreview={editPreview}
            arrayPicking={!!arraySourceId}
            arrayStart={arrayStart} arrayEnd={arrayEnd} onArrayPoint={handleArrayPoint}
            onGestureStart={beginGesture} onGestureEnd={endGesture}
            pendingDraw={pendingDraw}
            onPendingDrawChange={setPendingDraw}
            onPreviewGeometriesChange={setPreviewGeometries}
            viewFace={viewFace}
            onChangeFace={(f) => {
              if(isRegionTool(activeTool)||activeTool==='array'){if(f!=='front'&&f!=='section'){setMessage('برای این ابزار نمای روبرو یا برش را انتخاب کنید');return;}}
              setViewFace(f);setRuler(null);setRulerFirst(null);
              setCameraPreset(f === 'section' ? 'front' : f);
              setCameraPresetTrigger((t) => t + 1);
            }}
            snapEnabled={snapEnabled}
            onResizeUnit={patch=>updateLive(u=>updateUnitStructure(u,patch))}
            onProfileNode={(id,i,x,y)=>updateLive(u=>moveProfileNode(u,id,i,x,y))}
            onProfileEdge={(id,i,dx,dy)=>updateLive(u=>moveProfileEdge(dragOriginal.current??u,id,i,dx,dy))}
            onProfileCorner={(id,i)=>setKeypad({title:activeTool==='fillet'?(outwardFillet?'اندازه قوس بیرونی (صفر: حذف)':'شعاع قوس (صفر: حذف)'):'اندازه پخ (صفر: حذف)',initialCm:5,minCm:0,maxCm:1000,unitLabel:'cm',onApply:v=>{const n=editProfileCorner(unit,id,i,activeTool==='fillet'?'fillet':'chamfer',v*10,outwardFillet);stage({unit:n,selection:null,preview:[]});setKeypad(null);}})}
            onSlopeCornerDrag={(corner, newTopYmm) =>
              updateLive((u) => dragUnitCornerSlope(u, corner, newTopYmm))
            }
            onMoveDivider={(divId, posMm) => updateLive((u) => updateDividerPosition(unlinkArray(u,divId), divId, posMm, 'locked'))}
            onMovePiece={(pieceId, offY) => updateLive((u) => updatePiece(unlinkArray(u,pieceId), pieceId, { offsetYmm: offY, offsetMode: 'locked' }))}
            onMoveExtraPanel={(panelId, cxMm, cyMm) =>
              updateLive((u) => moveExtraPanel(unlinkArray(u,panelId), panelId, cxMm, cyMm))
            }
            onRotateExtraPanel={(id,end,x,y)=>updateLive(u=>dragExtraPanelEnd(unlinkArray(u,id),id,end,x,y))}
            onResizeExtraPanel={(panelId, edge, coordMm) =>
              updateLive((u) => resizeExtraPanelEdge(unlinkArray(u,panelId), panelId, edge, coordMm))
            }
            onRegionAction={handleRegionAction}
            onAlignSTarget={(targetYmm) => {
              if (alignSourceId) {
                const next=applyAlignS(unlinkArray(unit,alignSourceId),alignSourceId,targetYmm);
                stage({unit:next,selection:logicalSelection(next,alignSourceId),preview:resolveUnit(next).geometries.filter(g=>g.logicalId===alignSourceId)});setAlignSourceId(null);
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
            className="ub-splitter touch-none w-3 h-full bg-slate-200 hover:bg-[#0F6B6E]/35 cursor-col-resize items-center justify-center shrink-0 transition-colors z-20"
          >
            <div className="w-0.5 h-8 rounded-full bg-slate-400" />
          </div>
        )}

        {/* 3D Pane */}
        <div
          dir="rtl"
          className={`ub-pane ub-pane-3d ${maximizedPane==='2d'?'ub-forced-hidden':maximizedPane==='3d'?'ub-maximized':mobilePane==='3d'?'ub-mobile-active':''}`}
        >
          <Viewport3D
            resolved={displayResolved}
            project={project}
            previewGeometries={proposedUnit?[]:previewGeometries}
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
        className="ub-context h-14 px-3 bg-white border-t border-slate-200 flex items-center gap-3 overflow-x-auto cad-scroll shrink-0"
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
              {activeTool === 'ruler' && ruler && !rulerFirst && (<>
                <span className="text-xs font-mono tabular-nums text-sky-700 font-semibold whitespace-nowrap" dir="ltr">{(measureDistance({...ruler.a,z:0},{...ruler.b,z:0})/10).toFixed(1)} cm</span>
                <button className="ub-option" onClick={()=>setRuler({...ruler,moving:ruler.moving===0?1:0})}>معکوس جهت</button>
                <button className="ub-option" disabled={!ruler.a.target||!ruler.b.target} onClick={()=>setKeypad({title:'تغییر فاصله خط‌کش',initialCm:measureDistance({...ruler.a,z:0},{...ruler.b,z:0})/10,minCm:.1,maxCm:10000,unitLabel:'cm',onApply:cm=>{const next=applyUnitRuler(unit,ruler,cm*10);if(!next){setMessage('این جهت یا اندازه هندسی معتبر نیست؛ جهت خط‌کش یا لبه را تغییر دهید');}else stage({unit:next,selection:null,preview:[]});setKeypad(null);}})}>تغییر اندازه</button>
              </>)}
              {activeTool === 'move' && (
                <span className="text-xs text-amber-700 font-medium whitespace-nowrap">
                  · گره نارنجی: جابجایی نقطه مشترک؛ دایره سفید: جابجایی لبه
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

            {activeTool==='thick_panel'&&<div className="flex items-center gap-1 shrink-0">
              <span className="text-xs font-semibold">عرض فریم</span>
              {FRAME_WIDTH_OPTIONS.map(cm=><button key={cm} disabled={!!pendingEdit} type="button" onClick={()=>setFrameWidth(cm)} className={`ub-option ${frameWidth===cm?'ub-option-active':''}`}>{cm} cm</button>)}
              <select aria-label="جهت فریم" value={frameMode} disabled={!!pendingEdit} onChange={e=>setFrameMode(e.target.value as FrameMode)} className="ub-option">
                <option value="edge">نزدیک‌ترین لبه</option><option value="all">دور کامل</option>
                <option value="left">چپ</option><option value="right">راست</option><option value="top">بالا</option><option value="bottom">پایین</option>
              </select>
            </div>}
            {activeTool==='drawer'&&<div className="flex items-center gap-1 shrink-0">
              <span className="text-xs">تعداد کشو</span>
              {[1,2,3,4,5,6].map(cnt=><button type="button" key={cnt} disabled={!!pendingEdit} className={`ub-option ${drawerCount===cnt?'ub-option-active':''}`} onClick={()=>setDrawerCount(cnt)}>{cnt}</button>)}
            </div>}
            {activeTool==='array'&&<div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-semibold text-teal-800 whitespace-nowrap">{!arraySourceId?'۱. آبجکت را انتخاب کنید':!arrayStart?'۲. نقطه شروع را بزنید':!arrayEnd?'۳. نقطه پایان را بزنید':'۴. تعداد را تنظیم کنید و تأیید بزنید'}</span>
              <label className="text-xs">تعداد</label>
              <button type="button" className="ub-option" onClick={()=>setArrayCount(c=>Math.max(2,c-1))}>−</button>
              <input aria-label="تعداد Array" type="number" min={2} max={30} value={arrayCount} onChange={e=>setArrayCount(Math.max(2,Math.min(30,Number(e.target.value)||2)))} className="ub-option w-16 text-center" dir="ltr"/>
              <button type="button" className="ub-option" onClick={()=>setArrayCount(c=>Math.min(30,c+1))}>+</button>
              {arraySourceId&&<button className="ub-option" onClick={()=>{setArrayStart(null);setArrayEnd(null);}}>انتخاب مجدد مسیر</button>}
            </div>}
            {onGenerateWardrobe&&(unit.category==='wardrobe'||unit.category==='tall')&&activeTool==='select'&&!pendingEdit&&<div className="flex items-center gap-1 shrink-0">
              <button type="button" className="ub-option" onClick={()=>setAutoOpen(v=>!v)}>طراحی خودکار</button>
              {autoOpen&&<>
                <select aria-label="نوع طراحی" className="ub-option" value={autoMode} onChange={e=>setAutoMode(e.target.value as typeof autoMode)}><option value="mixed">ترکیبی</option><option value="shelves">طبقات</option>{unit.category==='wardrobe'&&<><option value="long">آویز بلند</option><option value="short">دو آویز</option></>}</select>
                <label className="text-xs whitespace-nowrap">طبقه <input aria-label="تعداد طبقه" className="ub-option w-14" type="number" min={0} max={15} value={autoShelves} onChange={e=>setAutoShelves(Math.max(0,Math.min(15,Number(e.target.value)||0)))}/></label>
                <label className="text-xs whitespace-nowrap">کشو <input aria-label="تعداد کشو" className="ub-option w-14" type="number" min={0} max={20} value={autoDrawers} onChange={e=>setAutoDrawers(Math.max(0,Math.min(20,Number(e.target.value)||0)))}/></label>
                <button className="ub-option ub-option-active" onClick={()=>{const res=onGenerateWardrobe(unit,{mode:unit.category==='tall'?'shelves':autoMode,shelfCount:autoShelves,drawerCount:autoDrawers,drawerHeightCm:Math.max(20,autoDrawers*18),alternative:autoAlternative});if(res.unit){stage({unit:res.unit,selection:null,preview:resolveUnit(res.unit).geometries});setAutoAlternative(v=>!v);}else setMessage(res.message);}}>پیشنهاد طرح</button>
              </>}
            </div>}
            {/* Case A: Empty Region Selected -> Smart 1-Tap Placement */}
            {selectedRegion?.isLeaf && activeTool==='select' && !pendingEdit && (
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs font-mono tabular-nums text-slate-500 ml-1" dir="ltr">
                  {Math.round(selectedRegion.widthMm / 10)}×{Math.round(selectedRegion.heightMm / 10)}×{Math.round(selectedRegion.depthMm / 10)} cm
                </span>
                {(
                  [
                    { id: 'shelf', label: '+ طبقه' },
                    { id: 'thick_panel', label: '+ فریم' },
                    { id: 'split_v', label: '+ تقسیم V' },
                    { id: 'split_h', label: '+ تقسیم H' },
                    { id: 'drawer', label: '+ کشو' },
                    { id: 'door', label: '+ درب' },
                    { id: 'rod', label: '+ آویز' },
                    { id: 'light', label: '+ نور' },
                    { id: 'arch_niche', label: '+ قوس' },
                  ] as const
                ).filter(item=>toolAllowed(unit.category,item.id)).map((item) => (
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
            {selectedPieceEntry && (activeTool==='select'||activeTool==='move') && !pendingEdit && (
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
                              updatePiece(unlinkArray(unit,selectedPieceEntry.piece.id), selectedPieceEntry.piece.id, {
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
                          updatePiece(unlinkArray(unit,selectedPieceEntry.piece.id), selectedPieceEntry.piece.id, {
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
                            updatePiece(unlinkArray(unit,selectedPieceEntry.piece.id), selectedPieceEntry.piece.id, {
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

                {selectedPieceEntry.piece.type==='drawer_bank'&&<div className="flex items-center gap-1">
                  {[1,2,3,4,5,6].map(cnt=><button key={cnt} className={`ub-option ${selectedPieceEntry.piece.drawerCount===cnt?'ub-option-active':''}`} onClick={()=>{
                    const height=selectedPieceEntry.piece.heightMm;
                    if(height<cnt*2+(cnt-1)*3){setMessage('ارتفاع برای این تعداد کشو کافی نیست');return;}
                    changePiece(selectedPieceEntry.piece.id,{drawerCount:cnt});
                  }}>{cnt}</button>)}
                  <button className="ub-option" onClick={()=>setKeypad({title:'ارتفاع مجموع کشوها',initialCm:selectedPieceEntry.piece.heightMm/10,minCm:Math.ceil(((selectedPieceEntry.piece.drawerCount??3)*2+6)/10),maxCm:10000,unitLabel:'cm',onApply:cm=>{changePiece(selectedPieceEntry.piece.id,{heightMm:cm*10,heightMode:'locked'});setKeypad(null);}})}>{(selectedPieceEntry.piece.heightMm/10).toFixed(1)} cm</button>
                </div>}
                {selectedPieceEntry.piece.type.startsWith('door_')&&['door_single','door_double','door_glass'].map((kind,i)=><button key={kind} className={`ub-option ${selectedPieceEntry.piece.type===kind?'ub-option-active':''}`} onClick={()=>changePiece(selectedPieceEntry.piece.id,{type:kind as PieceType})}>{['تک‌لنگه','دولنگه','شیشه‌ای'][i]}</button>)}

                <button className="ub-option" onClick={()=>setMaterialPicker("piece")}>متریال</button>
                {(selectedPieceEntry.piece.type.startsWith('door_')||selectedPieceEntry.piece.type==='drawer_bank')&&<button className="ub-option" onClick={()=>{setFrontIndex(0);setFrontSettingsOpen(true);}}>تنظیمات درب و دستگیره</button>}

                {selectedPieceEntry.piece.type==='frame'&&FRAME_WIDTH_OPTIONS.map(cm=><button key={cm} className={`ub-option ${selectedPieceEntry.piece.frameWidthMm===cm*10?'ub-option-active':''}`} onClick={()=>{const rb=resolved.regions.find(r=>r.id===selectedPieceEntry.region.id);if(!rb)return;const res=setRegionFrame(unit,rb.id,[selectedPieceEntry.piece.frameSide??'left'],cm*10);if(res.pieceId)stage({unit:res.nextUnit,selection:{kind:'piece',id:res.pieceId,regionId:rb.id},preview:resolveUnit(res.nextUnit).geometries.filter(g=>g.logicalId===res.pieceId)});else setMessage('عرض فریم در این دهانه جا نمی‌شود');}}>{cm} cm</button>)}
                {arraySource(unit,selection?.id)&&<button className="ub-option" onClick={()=>activateTool('array')}>{activeGroup?'ویرایش Array':'Array'}</button>}
                {activeGroup&&<button className="ub-option" onClick={()=>commitUnit(unlinkArray(unit,selection!.id))}>آزاد کردن تکثیر</button>}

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
            {selectedDividerHost?.split && activeTool==='select' && !pendingEdit && (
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
                            unlinkArray(unit, selectedDividerHost.split!.dividerId),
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

                {arraySource(unit,selection?.id)&&<button className="ub-option" onClick={()=>activateTool('array')}>{activeGroup?'ویرایش Array':'Array'}</button>}
                {activeGroup&&<button className="ub-option" onClick={()=>commitUnit(unlinkArray(unit,selection!.id))}>آزاد کردن تکثیر</button>}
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
            {selectedPanelCut && activeTool==='select' && !pendingEdit && (
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-mono tabular-nums text-slate-600" dir="ltr">
                  {selectedPanelCut.lengthMm} × {selectedPanelCut.widthMm} × {selectedPanelCut.thicknessMm} mm
                </span>
                <span className="text-xs text-slate-500">· {selectedPanelCut.joineryNote}</span>
                {selection?.kind==='extra'&&arraySource(unit,selection.id)&&<button className="ub-option" onClick={()=>activateTool('array')}>{activeGroup?'ویرایش Array':'Array'}</button>}
                {selection?.kind==='extra'&&<><button className="ub-option" onClick={()=>setMaterialPicker("extra")}>متریال</button>{(['widthMm','heightMm','depthMm'] as const).map((field,i)=>{const p=unit.structure.extraPanels.find(p=>p.id===selection.id);if(!p)return null;return <button key={field} className="ub-option" onClick={()=>setKeypad({title:['عرض پنل','ارتفاع پنل','عمق پنل'][i],initialCm:p[field]/10,minCm:.3,maxCm:400,unitLabel:'cm',onApply:cm=>{const n=unlinkArray(unit,p.id);commitUnit(updateUnitStructure(n,{extraPanels:n.structure.extraPanels.map(q=>q.id===p.id?{...q,[field]:cm*10}:q)}));setKeypad(null);}})}>{['عرض','ارتفاع','عمق'][i]} {p[field]/10}</button>;})}</>}
                {selection?.kind==='extra'&&activeGroup&&<button className="ub-option" onClick={()=>commitUnit(unlinkArray(unit,selection.id))}>آزاد کردن تکثیر</button>}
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
            {!selectedRegion && !selectedPieceEntry && !selectedDividerHost && !selectedPanelCut && activeTool==='select' && !pendingEdit && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setKeypad({
                      title: 'عرض کل (cm)',
                      initialCm: unit.structure.widthMm / 10,
                      minCm: 1,
                      maxCm: 10000,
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
                      minCm: 1,
                      maxCm: 10000,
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
                      minCm: 1,
                      maxCm: 10000,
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

                <button className="ub-option" onClick={()=>setMaterialPicker("front")}>تکسچر نما</button>
                <button className="ub-option" onClick={()=>setMaterialPicker("body")}>تکسچر بدنه</button>

              </div>
            )}
          </>
        )}
      </section>

      {(hasOperation||message||arrayResult?.message)&&<div className="ub-actionbar bg-white border-t border-slate-200 px-3 flex items-center gap-2 shrink-0" role="status">
        <span className="text-xs text-slate-700 flex-1 min-w-0">{message||arrayResult?.message||(pendingEdit?'پیش‌نمایش آماده است':pendingDraw?'ترسیم آماده است':activeTool==='array'?'مسیر و تعداد را مشخص کنید':'')}</span>
        {hasOperation&&<>
          <button type="button" className="ub-option" onClick={()=>{clearOperation();setActiveTool('select');}}>لغو</button>
          <button type="button" disabled={!canCommit&&!pendingDraw} className="ub-option ub-option-active disabled:opacity-40" onClick={pendingDraw?handleConfirmPendingDraw:confirmEdit}>تأیید</button>
        </>}
        {!hasOperation&&<button className="ub-option" onClick={()=>setMessage('')}>بستن</button>}
      </div>}

      {/* 4. Bottom Tablet-First Compact Toolbar */}
      {!embeddedModule&&!!unit.modules?.length&&<div className="flex gap-1 px-2 py-1 overflow-x-auto bg-white border-t shrink-0"><button className="ub-option" onClick={()=>setSelection(null)}>یونیت اصلی</button>{unit.modules.map(m=><button key={m.id} className={'ub-option '+(selection?.id===m.id?'ub-option-active':'')} onClick={()=>setSelection({kind:'module',id:m.id})}>{m.assembly.nameFa}</button>)}</div>}
      {modulePicker&&<div className="flex gap-2 items-center flex-wrap px-2 py-2 bg-white border-t shrink-0"><span className="text-xs">اتصال به {selectedModule?.assembly.nameFa??unit.nameFa}</span><select className="ub-option" value={modulePreset} onChange={e=>setModulePreset(e.target.value)}>{[...createPresetUnits(),...library.filter(u=>!createPresetUnits().some(p=>p.id===u.id))].map(u=><option key={u.id} value={u.id}>{u.nameFa}</option>)}</select><select className="ub-option" value={joinSide} onChange={e=>setJoinSide(e.target.value as ModuleSide)}>{Object.entries(sideLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><button className="ub-option ub-option-active" onClick={()=>{const src=library.find(u=>u.id===modulePreset)??createPresetUnits().find(u=>u.id===modulePreset);if(src){const n=attachModule(unit,src,selectedModule?.id??ROOT_MODULE,joinSide);const id=n.modules?.at(-1)?.id;if(id)stage({unit:n,selection:{kind:'module',id},preview:[]});}setModulePicker(false);}}>اتصال</button><button className="ub-option" onClick={()=>setModulePicker(false)}>لغو</button></div>}
      <nav
        aria-label="نوار ابزار طراحی"
        className="ub-toolbar bg-white border-t border-slate-200 flex items-center gap-1 overflow-x-auto cad-scroll shrink-0"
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
                onClick={()=>activateTool(item.id)}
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

        {unit.category==='island'&&onSaveToBox&&initialUnit?.category==='island'&&<div className="flex gap-1 items-center shrink-0"><select className="ub-option" value={islandEdge} onChange={e=>setIslandEdge(e.target.value as IslandEdge)}><option value="back">پشت جزیره</option><option value="left">چپ</option><option value="right">راست</option></select>
          <input className="ub-option w-16" type="number" min="20" max="100" value={breakfastCm} aria-label="عمق میز صبحانه سانتی متر" onChange={e=>setBreakfastCm(Math.max(20,Math.min(100,Number(e.target.value)||30)))}/>
          {(['breakfast','waterfall','panel','open'] as const).map((kind,i)=><button key={kind} className={'ub-option '+(islandEdits.some(e=>e.edge===islandEdge&&e.kind===kind)?'ub-option-active':'')} onClick={()=>setIslandEdits(v=>[...v.filter(e=>e.edge!==islandEdge),{edge:islandEdge,kind,extensionCm:kind==='breakfast'?breakfastCm:undefined}])}>{['میز صبحانه','آبشاری','نمای پشت','باز'][i]}</button>)}</div>}
        {activeTool==='fillet'&&<button className="ub-option" onClick={()=>setOutwardFillet(v=>!v)}>{outwardFillet?'قوس رو به بیرون':'قوس رو به داخل'}</button>}
        {!embeddedModule&&<button className="ub-option" disabled={hasOperation} onClick={()=>setModulePicker(v=>!v)}>اتصال یونیت / دکور</button>}
        {selectedModule&&<><button className="ub-option" onClick={()=>setEditingModule(selectedModule.id)}>ویرایش قطعه</button>{(['gapMm','offsetMm'] as const).map((f,i)=><label key={f} className="flex shrink-0 items-center gap-1 text-xs">{i?'جابجایی':'فاصله'} cm<input key={selectedModule.id+'_'+f+'_'+selectedModule[f]} type="number" className="ub-option w-20" defaultValue={selectedModule[f]/10} onBlur={e=>{const v=Number(e.target.value)*10;if(Number.isFinite(v)&&v!==selectedModule[f])commitUnit(updateModule(unit,selectedModule.id,{[f]:v}));}}/></label>)}<button className="ub-option" onClick={()=>stage({unit:detachModule(unit,selectedModule.id),selection:null,preview:[]})}>حذف قطعه</button></>}
        <button className="ub-option" disabled={hasOperation} onClick={()=>setSurfacePicker(true)}>پنل روی سطح</button>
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

      {surfacePicker&&<div className="fixed inset-0 z-[180] bg-black/30 flex items-center justify-center" onClick={()=>setSurfacePicker(false)}><div className="bg-white rounded-xl p-4" onClick={e=>e.stopPropagation()}><strong>سطح میزبان پنل</strong><div className="flex flex-wrap gap-2 mt-3">{(['front','back','left','right','top'] as const).map((face,i)=><button key={face} className="ub-option" onClick={()=>{const next=addSurfacePanel(unit,face),id=next.structure.extraPanels.at(-1)!.id;stage({unit:next,selection:{kind:'extra',id},preview:resolveUnit(next).geometries.filter(g=>g.logicalId===id)});setSurfacePicker(false);}}>{['رو','پشت','چپ','راست','بالا'][i]}</button>)}</div></div></div>}
      {materialPicker&&<div className="fixed inset-0 z-[180] flex items-center justify-center bg-black/40" onClick={()=>setMaterialPicker(null)}>
        <div className="w-full max-w-lg max-h-[80dvh] overflow-y-auto bg-white rounded-xl p-3" onClick={e=>e.stopPropagation()}>
          <div className="flex justify-between"><strong>کتابخانه متریال کیچیار</strong><button onClick={()=>setMaterialPicker(null)}>✕</button></div>
          <div className="grid grid-cols-3 gap-2"><FinishChoices current={toKitchenFinish(materialPicker==='piece'?selectedPieceEntry?.piece.materialId:materialPicker==='body'?unit.structure.carcassMaterialId:unit.structure.frontMaterialId)} used={project?.cabinetFinish?[project.cabinetFinish]:[]} onPick={id=>{
            if(materialPicker==='piece'&&selectedPieceEntry){const piece=selectedPieceEntry.piece;let next=updatePiece(unit,piece.id,{materialId:id});if(piece.type.startsWith('door_')||piece.type==='drawer_bank')next=patchNativeFront(next,piece.id,0,{finish:id},true);commitUnit(next);}
            else if(materialPicker==='extra'&&selection?.kind==='extra')commitUnit(updateUnitStructure(unit,{extraPanels:unit.structure.extraPanels.map(p=>p.id===selection.id?{...p,materialId:id}:p)}));
            else if(materialPicker==='body'||materialPicker==='front')commitUnit(updateUnitStructure(unit,materialPicker==='body'?{carcassMaterialId:id}:{frontMaterialId:id}));
            setMaterialPicker(null);
          }}/></div>
        </div>
      </div>}
      {frontSettingsOpen&&selectedPieceEntry&&(()=>{const id=selectedPieceEntry.piece.id,gs=frontGeometry(unit,id);const i=Math.min(frontIndex,gs.length-1);if(i<0)return null;const {box,door}=nativeFront(unit,gs[i],i);return <div className="fixed inset-0 z-[180] flex justify-end bg-black/30" onClick={()=>setFrontSettingsOpen(false)}>
        <div className="bg-white w-full max-w-sm p-3 overflow-y-auto" onClick={e=>e.stopPropagation()}><div className="flex justify-between"><strong>تنظیمات مشترک درب کیچیار</strong><button onClick={()=>setFrontSettingsOpen(false)}>✕</button></div>
          <div className="flex gap-2 flex-wrap">{gs.map((g,j)=><button key={g.meshId} className={'ub-option '+(i===j?'ub-option-active':'')} onClick={()=>setFrontIndex(j)}>{j+1}</button>)}</div>
          {gs[i].role==='door'&&<button className="ub-option" onClick={()=>{const next=splitNativeFront(unit,id,i,.5);if(next===unit){setMessage('تقسیم نما در این اندازه ممکن نیست');return;}commitUnit(next);}}>تقسیم افقی نما با قلم کیچیار</button>}
          <DoorSettings key={door.id} door={door} box={box} projectFinish={project?.cabinetFinish??'warm-white'} usedFinishes={project?.cabinetFinish?[project.cabinetFinish]:[]} multiCount={gs.length} onChange={(patch,all)=>commitUnit(patchNativeFront(unit,id,i,patch,all))}/>
        </div></div>;})()}
      {/* Cut Master Slide-over Drawer */}
      <CutMasterDrawer
        open={cutMasterOpen}
        resolved={resolved}
        selectedLogicalId={selection?.id ?? null}
        onSelectPart={(logicalId) => {
          setSelection(logicalSelection(unit,logicalId,{kind:'panel',id:logicalId}));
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

export default UnitBuilderV2;

