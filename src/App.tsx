import {moveDecorToWorld,transformDecor} from './cad/decorObjects';
import {FridgeModelChooser} from './components/FridgeModelChooser';
import {SinkModelChooser} from './components/SinkModelChooser';
import {CooktopModelChooser} from './components/CooktopModelChooser';
import {APPLIANCE_CATALOG} from './hoods/catalog';
import {FixturePicker} from "./components/FixturePicker";
import {alignSelectedUnits,type AlignResult} from './cad/alignUnits';
import {createKitchenCeiling,type KitchenCeiling} from './cad/ceiling';
import {defaultKitchenRegion} from './cad/kitchenRegion';
import {SmartLayoutPlan} from './components/SmartLayoutPlan';
import {referenceDetails,type SmartPins,type SmartDetails} from './cad/smartDetailPlanning';
import {UnitPlacementPicker,type PlacementCategory,type ClosetPreset,type DetailPlacement} from './components/UnitPlacementPicker';
import { CornerLengthsDialog, type CornerLeg } from './components/CornerLengthsDialog';
import {DetailControls,type DetailTab} from './components/DetailControls';
import {createIsland,createPeninsula,islandPrimary,transformIsland,editIslandEdge} from './cad/islandLayout';
import type {IslandEdge} from './cad/types';
import {applyCornerDetail,applyDecorDetail} from './cad/detailUnits';
import {pickUnitAt} from './cad/unitDepth';
import {cooktopForWidth,cooktopPhysicalWidth,COOKTOP_WIDTH_CM} from './cad/cooktopDimensions';
import {requestDecorPersistence} from './cad/decorAssetCache';
import type {DetailResult} from './cad/detailUnits';
import { changeSelectedUnitDepth } from './cad/unitDepth';
import {ColorBar} from './components/ColorBar';
import { updateFrontSettings, type DoorSettingsPatch } from './cad/frontLeafModel';
import {createFreestandingRun,type FreeRunPoint} from './cad/cabinetPlacement';
import { fillCabinetGap } from './cad/fillCabinetGap';
import { resizeHorizontalFrontSeam } from './cad/frontCut';
import {measureDistance,rulerEditable,rulerMovingIndex,rulerCanReverse,applyRulerDistance,alignRulerPoint,rulerPoint,type MeasurePoint,type RulerAxis,type MeasureRuler,type RulerGesture} from './cad/ruler';
import { getCabinetLighting, getKitchenCabinetLightMode } from './cad/cabinetLighting';
import type { CabinetLighting } from './cad/types';
import { SelectionPicker, type OfferSelection, type PickCandidate, type SurfaceSelection } from './components/SelectionPicker';
import { applyFrontCut, findFrontCut, applyHorizontalPencil, applyVerticalPencil, HORIZONTAL_PENCIL_MODES, type HorizontalPencilMode, type FrontCut } from './cad/frontCut';
import { hasWallSegment } from './cad/wallSnap';
import { NumberPadDialog } from './components/NumberPadDialog';
import { CustomerPhoneLink } from './components/CustomerPhoneLink';
import { ApplianceModelBar } from './components/ApplianceModelBar';
import { ToolOptionBar } from './components/ToolOptionBar';
import type { CabinetTextureId, DiningSeats, FloorFurniture, FloorFurnitureKind } from './cad/types';
import { snapDiningPosition } from './cad/diningLayout';
import { useProjectHistory } from './hooks/useProjectHistory';
import { initialSimpleClosetFronts, isLiveRun, planLiveUnitBays, liveBayFronts, attachUnitContents, installLiveSeams } from './cad/liveUnitLayout';
import { applianceSupport } from './cad/sinkGeometry';
import { getStorageFailure, STORAGE_STATUS_EVENT } from './cad/projectStorage';
import { logDiagnostic, setDiagnosticContext } from './utils/diagnostics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APPLIANCE_CONFIGS,
  BACKSPLASH_FINISHES,
  BACKSPLASH_FINISH_ORDER,
  BOX_PRESETS,
  CABINET_FINISHES,
  COUNTERTOP_FINISHES,
  COUNTERTOP_THICKNESS_OPTIONS,
  DEFAULT_PROJECT_SETTINGS,
  DOOR_STYLE_META,
  FRIDGE_FRAME_CM,
  FRAME_WIDTH_OPTIONS,
  FRIDGE_TOP_GAP_CM,
  FRIDGE_MODELS,
  HARDWARE_KIND_META,
  OPENING_DEFAULTS,
  SINK_MODELS,
} from './cad/constants';
import {
  addShelvesWithMinGap,
  alignApplianceOnBoxFront,
  alignWallAndBaseDoorSeams,
  applyDoorStyleToDoors,
  applyFullBoxFrame,
  applyHandlesToBoxDoors,
  applyHardwareKindToDoors,
  autoUnitizeBoxForHandles,
  carveBoxesForPlacedBox,
  clearHoodUnitForGas,
  clampBoxInternalsAfterResize,
  clampShelfRatioWithMinGap,
  getBoxFrameInsets,
  compactDisconnectedDoorsInBox,
  createEmptyBox,
  getWallTopAlignmentCm,
  createSteppedUpperBoxes,
  resizeSteppedUpper,
  steppedPair,
  createWall,
  deleteApplianceHierarchically,
  deleteBoxHierarchically,
  equalizeDoorsAndFillGaps,
  equalizeHorizontalInBox,
  equalizeVerticalDoorsInBox,
  eraseDoorWithRule,
  findParentBoxForAppliance,
  getBoxSideExposure,
  getFreeMoveRangeForBox,
  getUnitsInBox,
  moveApplianceHierarchically,
  moveBoxHierarchically,
  editTallRunSpan,
  moveUnitInBoxWithDoorsSync,
  optimizeBoxUnitsSmart,
  optimizeBoxWithAppliances,
  updateFridgeBoxModelAndSize,
  placeApplianceWithCabinetRules,
  placeFridgeOnWall,
  removeUnitDividerWithSync,
  refitCrossingHingedDoors,
  resizeDrawerUnitWidthCm,
  resizeGasApplianceWidth,
  isCabinetCrown,
  setCabinetCrownHeight,
  stripInvalidColumnAndCornerDividers,
  syncHoodUnitAboveGas,
  requiresIntegratedHood,
  effectiveHoodKind,
  BIFOLD_SPLIT,
  uid,
  getDoorFrontPanels,
  findPhysicalFront,
} from './cad/doorRules';
import {
  autoOrientWallsOnAdd,
  detectCornerJunctions,
  getCornerBlockedZonesForWall,
  getWallVectors,
  moveConnectedWall,
  moveSmartWallNode,
  SweepSegment,
  toggleCornerOwner,
  WallNodeRef,
} from './cad/cornerLogic';
import { resolveCabinetPlacement } from './cad/cabinetPlacement';
import { autoPlaceHandlesForUnit } from './cad/handleSpots';
import {
  createRoomColumn,
  createWallOpening,
  findCollidingOpening,
  OPENING_LABELS,
  updateOpeningGeometry,
  updateRoomColumn,
} from './cad/openingRules';
import { buildPresetProject, PresetMode } from './cad/presets';
import {
  createProjectRecord,
  createRevisionRecord,
  getActiveProjectId,
  loadProjectsList,
  normalizeCustomerPhone,
  SavedProjectRecord,
  saveProjectsList,
  setActiveProjectId as persistActiveProjectId,
  upsertProjectRecord,
} from './cad/projectStorage';
import { applyKitchenStylePreset, KITCHEN_STYLE_PRESETS, KitchenStylePreset } from './cad/stylePresets';
import { applySmartKitchenDesign } from './cad/smartKitchenSolver';
import { recommendedSmartEquipment, type SmartEquipment } from './cad/smartKitchenShell';
import { Maximize2, Minimize2, Undo2, Redo2, ZoomIn, Grid3X3, BrickWall, DoorClosed } from 'lucide-react';
import {
  ApplianceKind,
  BacksplashFinishId,
  BoxKind,
  CabinetBox,
  CabinetFinishId,
  CountertopEdgeProfile,
  CountertopFinishId,
  DoorKind,
  DoorStyle,
  DoorSwing,
  EquipmentFinish,
  FridgeModel,
  HoodModel,
  CooktopModel,
  HandleStyle,
  HardwareKind,
  MultiSelection,
  OpeningKind,
  Orientation,
  ProjectSettings,
  ProjectState,
  RoomColumn,
  SelectionMode,
  SinkModel,
  ToolId,
  Wall,
} from './cad/types';
import { isHandheldARDevice, requestChidoSession } from './ar/chidoSession';
import { alignAboveFridge, fridgeFrontCm } from './cad/fridgePlacement';
import { fridgeModelFinish, finishLabel, syncEquipmentFinishes, cooktopForFinish, hoodForFinish } from './cad/equipmentFinishSync';
import { alignSelectedDoorsInBox, equalizeSelectedVerticalWidths, equalizeSelectedDrawerHeights } from './cad/selectionAlign';
import { copySelection } from './cad/copySelection';
import { BottomDock } from './components/BottomDock';
import { FrontCanvas } from './components/FrontCanvas';
import { PlanCanvas } from './components/PlanCanvas';
import { ProjectsScreen } from './components/ProjectsScreen';
import { Scene3DCanvas } from './components/Scene3DCanvas';
import { SettingsModal } from './components/SettingsModal';
import type { SurfaceFinishPatch } from './components/SurfaceFinishControls';
import { SideInspector } from './components/SideInspector';
import { StyleGalleryModal } from './components/StyleGalleryModal';
import { ToolGuideHost } from './components/CursorToolPreview';
import { TopBar, ViewMode } from './components/TopBar';
import { UnitBuilder } from './components/UnitBuilder';
import { UnitBuilderV2 } from './unitBuilder/UnitBuilderV2';
import { assemblyToBoxPatch, legacyTallBoxToAssembly, legacyImportProblem } from './unitBuilder/adapters';
import { applyUnitDesign, type UnitDesignAction } from './cad/wardrobeDesign';
import { CutMaster } from './components/CutMaster';
import { resizeUnitDividerWithDoorsSync } from './cad/doorRules';
import { WelcomeScreen } from './components/WelcomeScreen';

type CornerLengthsDraft = {
  action: Extract<UnitDesignAction,{kind:'corner-wardrobe'}>;
  legs: [CornerLeg, CornerLeg];
};

const STORAGE_KEY = 'cabinet_cad_project_v2';

function cloneProject(p: ProjectState): ProjectState {
  return JSON.parse(JSON.stringify(p));
}

function keepStackedHoodsIntegrated(wall: Wall) {
  for (const gas of wall.appliances) {
    if (gas.kind !== 'gas' || !requiresIntegratedHood(wall, gas)) continue;
    const missingFront = wall.boxes.some(box => (box.type === 'wall' || box.type === 'wall-deep') && !box.linkedToBoxId &&
      box.offsetX < gas.offsetX + gas.width - 5 && box.offsetX + box.width > gas.offsetX + 5 &&
      !box.doors.some(door => door.kind !== 'open' && door.startCm + box.offsetX < gas.offsetX + gas.width - 2 &&
        door.startCm + door.widthCm + box.offsetX > gas.offsetX + 2));
    if (gas.hoodKind !== 'hidden' || missingFront) syncHoodUnitAboveGas(wall, gas);
  }
}

function normalizeProject(raw: ProjectState): ProjectState {
  const columns: RoomColumn[] = (raw.columns || []).map((c) => ({ ...c }));
  const rawWalls: Wall[] = raw.walls || [];

  const walls: Wall[] = rawWalls.map((w) => {
    const boxes = (w.boxes || []).map((b) => ({
      ...b,
      doors: (b.doors || []).map((d) => {
        const legacyStyle = d.doorStyle as string | undefined;
        const migratedStyle: DoorStyle | undefined =
          legacyStyle === 'pantry' ? 'flat' : (d.doorStyle as DoorStyle | undefined);
        const migratedHardware: HardwareKind | undefined =
          d.hardwareKind ?? (legacyStyle === 'pantry' ? 'pantry-pullout' : undefined);
        return {
          ...d,
          kind: ((d.kind as string) === 'oven' ? 'door' : d.kind) as DoorKind,
          doorStyle: migratedStyle,
          hardwareKind: migratedHardware,
          drawerRatios: migratedHardware === 'lift-bifold' ? [BIFOLD_SPLIT] : d.drawerRatios ?? [],
        };
      }),
      unitDividers: b.unitDividers || [],
      shelves: b.shelves || [],
      handles: b.handles || [],
      frames: b.frames || [],
    }));

    // Backfill linkedToBoxId for wall-deep boxes sitting directly above a fridge
    for (const b of boxes) {
      if (b.type === 'wall-deep' && !b.linkedToBoxId && !b.steppedGroupId) {
        const fridge = boxes.find(
          (f) =>
            f.type === 'fridge' &&
            Math.abs(f.offsetX - b.offsetX) <= 2 &&
            Math.abs(f.width - b.width) <= 2
        );
        if (fridge) b.linkedToBoxId = fridge.id;
      }
    }

    const tempWall: Wall = {
      ...w,
      boxes,
      appliances: [],
      openings: w.openings || [],
    };
    // Repair legacy linked upper cabinets that float too high above the
    // actual refrigerator without changing independent upper cabinet rows.
    for (const fridge of boxes) {
      if (fridge.type === 'fridge') alignAboveFridge(tempWall, fridge);
    }

    const appliances = (w.appliances || []).map((a) => {
      const parent = findParentBoxForAppliance(tempWall, a);
      return {
        ...a,
        boxId: a.boxId || parent?.id,
        sinkModel: a.kind === 'sink' ? a.sinkModel || 'steel-2' : a.sinkModel,
        cooktopModel:a.kind==='gas'?(a.cooktopModel??cooktopForWidth(a.width)):a.cooktopModel,
      };
    });

    const normalizedWall: Wall = {
      ...tempWall,
      appliances,
    };

    const blockedZones = getCornerBlockedZonesForWall(
      normalizedWall,
      rawWalls,
      raw.cornerOwners || {}
    );
    for (const b of normalizedWall.boxes) {
      if(b.units?.length)continue;
      stripInvalidColumnAndCornerDividers(normalizedWall, b, blockedZones, columns);
    }

    for(const a of normalizedWall.appliances.filter(a=>a.kind==='gas')){
      const physical=cooktopPhysicalWidth(a.cooktopModel,a.width);
      if(Math.abs(physical-a.width)>.05){
        const r=resizeGasApplianceWidth(normalizedWall,rawWalls.map(w=>w.id===normalizedWall.id?normalizedWall:w),raw.cornerOwners??{},a.id,physical);
        if(!r.ok)a.cooktopModel=cooktopForWidth(a.width);
      }
    }
    normalizedWall.boxes.filter(b=>b.type==='fridge').forEach(refitCrossingHingedDoors);
    keepStackedHoodsIntegrated(normalizedWall);
    return normalizedWall;
  });

  return {
    ...raw,
    columns,
    diningSets: (Array.isArray(raw.diningSets) ? raw.diningSets : []).filter(item => item && (item.kind === 'tv' || [2, 4, 6, 8].includes(item.seats)) &&
      Number.isFinite(item.xCm) && Number.isFinite(item.yCm)).map(item => ({ ...item, rotation: Number.isFinite(item.rotation) ? item.rotation : 0 })),
    selectedDiningId: raw.selectedDiningId ?? null,
    selectedOpeningId: raw.selectedOpeningId ?? null,
    selectedColumnId: raw.selectedColumnId ?? null,
    selectedApplianceId: raw.selectedApplianceId ?? null,
    selectedShelfId: raw.selectedShelfId ?? null,
    selectedHandleId: raw.selectedHandleId ?? null,
    selectedFrameId: raw.selectedFrameId ?? null,
    selectedUnitDivider: raw.selectedUnitDivider ?? null,
    selectedUnit: raw.selectedUnit ?? null,
    doorsLocked: false,
    doorsHidden: raw.doorsHidden ?? false,
    designStyle: raw.designStyle ?? 'modern',
    cabinetFinish: raw.cabinetFinish ?? 'warm-white',
    backsplashFinish: raw.backsplashFinish ?? 'calacatta-marble',
    countertopFinish: raw.countertopFinish ?? 'dark-quartz',
    skipStylePrompt: raw.skipStylePrompt ?? false,
    settings: {
      ...DEFAULT_PROJECT_SETTINGS,
      ...(raw.settings || {}),
    },
    walls,
  };
}

function loadInitialProject(): ProjectState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectState;
      if (parsed && Array.isArray(parsed.walls)) {
        return normalizeProject(parsed);
      }
    }
  } catch {
    // fallback to preset
  }
  return buildPresetProject('L');
}

export default function App() {
  const [projects, setProjects] = useState<SavedProjectRecord[]>(() => loadProjectsList());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => {
    const list = loadProjectsList();
    const savedId = getActiveProjectId();
    const found = list.find((p) => p.id === savedId) || list[0];
    return found?.id ?? '';
  });

  const [initialProject] = useState<ProjectState>(() => {
    const list = loadProjectsList();
    const savedId = getActiveProjectId();
    const found = list.find((p) => p.id === savedId) || list[0];
    return found ? normalizeProject(found.state) : loadInitialProject();
  });

  const [screen, setScreen] = useState<'welcome' | 'projects' | 'editor'>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('autostart') === '1' || sessionStorage.getItem('kitchyar-resume-cut') === '1') return 'editor';
    }
    return 'welcome';
  });
  const [styleGalleryOpen, setStyleGalleryOpen] = useState(false);
  const [applyAll, setApplyAll] = useState(false);
  const [cornerTier,setCornerTier]=useState<'base'|'wall'|'tall'>('base');
  const [workshop, setWorkshop] = useState<'units' | 'corner' | 'cut' | null>(()=>sessionStorage.getItem('kitchyar-resume-cut') === '1'?'cut':null);
  const [cornerLengths, setCornerLengths] = useState<CornerLengthsDraft | null>(null);
  useEffect(()=>{sessionStorage.removeItem('kitchyar-resume-cut');},[]);
  const { project, committedProject, hasDraft, hasPendingDraft, canUndo, canRedo, confirmDraft, cancelDraft, commitCalibration, getCommittedProject, setProject, commitState, resetHistory, travelHistory, getProject, completeWallDraft } = useProjectHistory(initialProject);
  const rulers=project.measureRulers??[];
  const rulersRef = useRef<MeasureRuler[]>(rulers);
  rulersRef.current=rulers;
  const [activeRulerId, setActiveRulerId] = useState<string|null>(null);
  const [draftRuler, setDraftRuler] = useState<MeasureRuler|null>(null);
  const rulerDrag = useRef<{id:string; axis:RulerAxis; fixed:MeasurePoint; node:0|1; original?:MeasureRuler; candidate:MeasurePoint|null} | null>(null);
  const rulerSerial = useRef(0);
  const forceNewRuler = useRef(false);
  const publishRulers = useCallback((next:MeasureRuler[])=>{rulersRef.current=next;commitState(prev=>({...prev,measureRulers:next}),true);confirmDraft();},[commitState,confirmDraft]);
  const cancelRulerDrag = useCallback(()=>{rulerDrag.current=null;setDraftRuler(null);},[]);
  const clearRulers = useCallback(()=>{forceNewRuler.current=false;cancelRulerDrag();publishRulers([]);setActiveRulerId(null);},[cancelRulerDrag,publishRulers]);
  const [rulerAxis,setRulerAxis]=useState<RulerAxis>('horizontal');

  const [newProjectDraft, setNewProjectDraft] = useState<{mode: ViewMode; preset?: PresetMode; name: string; customer: string; customerPhone: string; address: string} | null>(null);
  const [revisionMenuOpen, setRevisionMenuOpen] = useState(false);
  const [revisionDraft,setRevisionDraft]=useState<{id:string;walls:boolean;equipment:boolean}|null>(null);
  const [transformOpen,setTransformOpen]=useState(false);
  const [managedSettingsId,setManagedSettingsId]=useState<string|null>(null);
  const [smartEquipment,setSmartEquipment]=useState<SmartEquipment[]|null>(null);
  const [smartModels,setSmartModels]=useState<{fridge?:FridgeModel;sink?:SinkModel;gas?:CooktopModel}>({});
  const [smartModelPicker,setSmartModelPicker]=useState<'fridge'|'sink'|'gas'|null>(null);
  const [smartModelConflict,setSmartModelConflict]=useState('');
  const [smartStyle,setSmartStyle]=useState<KitchenStylePreset|null>(null);
  const [smartStylePicker,setSmartStylePicker]=useState(false);
  const [smartPins,setSmartPins]=useState<SmartPins>({});
  const [smartDetails,setSmartDetails]=useState<SmartDetails>({mode:'reference',decor:false});
  const [smartUpperMode,setSmartUpperMode]=useState<'style'|'70'|'90'|'ceiling'>('style');
  const [smartReport,setSmartReport]=useState<string[]|null>(null);
  const [doorToolbarHost,setDoorToolbarHost]=useState<HTMLDivElement|null>(null);
  const [hideFloor,setHideFloor]=useState(false);
  const [ceilingSelected,setCeilingSelected]=useState(false);
  const [alignDialog,setAlignDialog]=useState<{source:ProjectState;ids:string[];result:AlignResult;move:boolean}|null>(null);

  const [hideBacksplash,setHideBacksplash]=useState(false);
  const [measurementError, setMeasurementError] = useState('');
  const [cameraToolbarHost, setCameraToolbarHost] = useState<HTMLDivElement | null>(null);
  const [toolGuideHost, setToolGuideHost] = useState<HTMLDivElement | null>(null);
  const [measurement, setMeasurement] = useState<{
    label: string; initial: number; min: number; max: number; allowRow?: boolean;
    other?: { label: string; initial: number; min: number; max: number };
    base: ProjectState; resolve: (value: number, row: boolean, secondary?: number) => ProjectState | null;
    onApplied?: (next: ProjectState) => void;
  } | null>(null);

  const activeRuler = rulers.find(r=>r.id===activeRulerId);
  const visibleRulers = draftRuler ? [...rulers.filter(r=>r.id!==draftRuler.id),draftRuler] : rulers;
  const captureMeasure: RulerGesture = useCallback((raw,phase,hit)=>{
    if(phase==='cancel'){cancelRulerDrag();return;}
    if(phase==='start'){
      cancelRulerDrag();
      if(hit && !forceNewRuler.current){
        const original=rulersRef.current.find(r=>r.id===hit.id);
        if(!original)return;
        setActiveRulerId(original.id);setRulerAxis(original.axis);
        if(hit.node===undefined)return;
        const node=hit.node;
        rulerDrag.current={id:original.id,axis:original.axis,fixed:original.points[node===0?1:0],node,original,candidate:original.points[node]};
        return;
      }
      if(!raw)return;
      const wall=getProject().walls.find(w=>w.id===raw.wallId);
      const p=rulerPoint(wall,raw,rulerAxis);
      if(!p.edge)return;
      forceNewRuler.current=false;
      const id='ruler-'+Date.now()+'-'+(++rulerSerial.current);
      rulerDrag.current={id,axis:rulerAxis,fixed:p,node:1,candidate:null};
      setActiveRulerId(id);setDraftRuler({id,axis:rulerAxis,points:[p,p],moving:1});
      return;
    }
    const drag=rulerDrag.current;if(!drag)return;
    if(raw){
      const wall=getProject().walls.find(w=>w.id===drag.fixed.wallId);
      const input=drag.fixed.plan&&!raw.plan?{...raw,y:0,plan:true}:raw;
      const p=rulerPoint(getProject().walls.find(w=>w.id===input.wallId),input,drag.axis);
      if(wall && p.edge && p.wallId===drag.fixed.wallId && !!p.plan===!!drag.fixed.plan){
        drag.candidate=alignRulerPoint(wall,drag.fixed,p,drag.axis);
      }else{
        // Show an orthogonal preview in the gap, but commit only a snapped edge.
        drag.candidate=null;
        if(wall && phase==='move'){
          const angle=wall.angle*Math.PI/180;
          const localX=(raw.x-wall.x1Cm)*Math.cos(angle)+(raw.z-wall.y1Cm)*Math.sin(angle);
          const loose=alignRulerPoint(wall,drag.fixed,{...raw,localX},drag.axis);
          setDraftRuler({id:drag.id,axis:drag.axis,points:drag.node===0?[loose,drag.fixed]:[drag.fixed,loose],moving:drag.node});
        }
      }
    }else if(phase==='end'){drag.candidate=null;}
    const candidate=drag.candidate;
    if(candidate){
      const points:[MeasurePoint,MeasurePoint]=drag.node===0?[candidate,drag.fixed]:[drag.fixed,candidate];
      const next={id:drag.id,axis:drag.axis,points,moving:rulerMovingIndex(...points,drag.node)};
      if(phase==='move')setDraftRuler(next);
      if(phase==='end' && measureDistance(...points)>.05){
        publishRulers([...rulersRef.current.filter(r=>r.id!==drag.id),next]);
        setActiveRulerId(next.id);
      }
    }
    if(phase==='end'){
      if(!drag.original && (!candidate || measureDistance(drag.fixed,candidate)<=.05))setActiveRulerId(null);
      cancelRulerDrag();
    }
  },[getProject,rulerAxis,cancelRulerDrag,publishRulers]);
  const [storageFailure, setStorageFailure] = useState(getStorageFailure);
  useEffect(() => {
    const update = () => setStorageFailure(getStorageFailure());
    window.addEventListener(STORAGE_STATUS_EVENT, update);
    update();
    return () => window.removeEventListener(STORAGE_STATUS_EVENT, update);
  }, []);

  const [viewMode, setViewMode] = useState<ViewMode>('2d');
  const [fixturesOpen,setFixturesOpen]=useState(false);
  const [tool, setTool] = useState<ToolId>('select');
  const [pendingTransition,setPendingTransition]=useState<(()=>void)|null>(null);
  const [placementResetSeq,setPlacementResetSeq]=useState(0);
  const finishEdit=useCallback((accept:boolean)=>{
    if(tool==='wall'){
      completeWallDraft(accept);setTool('select');
    }else if(accept){
      confirmDraft();
      const saved=getCommittedProject();
      if(activeProjectId)setProjects(previous=>{const rec=previous.find(p=>p.id===activeProjectId);return rec?upsertProjectRecord(previous,rec.id,rec.name,saved,viewMode):previous;});
    }else cancelDraft();
    setPlacementResetSeq(n=>n+1);
  },[confirmDraft,cancelDraft,completeWallDraft,tool,getCommittedProject,activeProjectId,viewMode]);
  const requestTransition=useCallback((action:()=>void)=>{
    if(hasPendingDraft())setPendingTransition(()=>action);else action();
  },[hasPendingDraft]);
  const [selectionWheelEnabled, setSelectionWheelEnabled] = useState(true);
  const [overlap, setOverlap] = useState<{ x: number; y: number; candidates: PickCandidate[] } | null>(null);
  const [selectedSurface, setSelectedSurface] = useState<SurfaceSelection | null>(null);
  const [selectedAppliancePart, setSelectedAppliancePart] = useState<'gas' | 'hood' | null>(null);
  const closeOverlap = useCallback(() => setOverlap(null), []);
  const chooseOverlap = useCallback((candidate: PickCandidate) => {
    closeOverlap();
    setCeilingSelected(false);
    setSelectedSurface(null);
    setSelectedAppliancePart(null);
    setProject(p => (p.selectedDiningId || p.multiSelection)
      ? { ...p, selectedDiningId: null, multiSelection: undefined } : p);
    candidate.select();
  }, [closeOverlap, setProject]);
  const offerSelection: OfferSelection = useCallback((x, y, hits, forceMenu=false) => {
    const candidates = [...new Map(hits.map(hit => [hit.id, hit])).values()];
    if(forceMenu&&candidates.length){setOverlap({x,y,candidates});}
    else if (candidates.length && !selectionWheelEnabled) {
      // Direct selection never opens a radial overlay; successive pointer
      // taps reach the same canvas and double-tap door/oven controls work.
      const direct = candidates.find(candidate => candidate.icon === 'door')
        ?? candidates.find(candidate => candidate.icon === 'handle')
        ?? candidates[0];
      chooseOverlap(direct);
    } else if (candidates.length > 1) setOverlap({ x, y, candidates });
    else if (candidates.length === 1) chooseOverlap(candidates[0]);
    else {
      closeOverlap();
      setSelectedSurface(null);
      setSelectedAppliancePart(null);
    }
    return candidates.length > 0;
  }, [chooseOverlap, closeOverlap, selectionWheelEnabled]);
  useEffect(() => {
    closeOverlap();
    setSelectedSurface(null);
  }, [activeProjectId, screen, tool, viewMode, closeOverlap]);

  const [floorScanActive, setFloorScanActive] = useState(false);
  const [trackedFloorConfirmed, setTrackedFloorConfirmed] = useState(false);
  // Eligibility controls the entry button; only requestSession in the tap can
  // determine actual AR availability. A false/hanging preflight must not lock it.
  const [arAvailable] = useState(() => isHandheldARDevice());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sharedWideMode, setSharedWideMode] = useState<'normal' | 'wide' | 'ultra'>('normal');
  const [initialXrSession, setInitialXrSession] = useState<Promise<XRSession> | null>(null);
  const [arSessionKillSignal, setArSessionKillSignal] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [previewHdrRotation, setPreviewHdrRotation] = useState<number | null>(null);
  const savedHdrRotation = project.settings?.hdrRotationDegrees;
  const hdrRotationDegrees = previewHdrRotation ?? (Number.isFinite(savedHdrRotation) ? savedHdrRotation! : 0);

  // Tool options live cleanly in state and are controlled from SideInspector
  const [drawBoxKind, setDrawBoxKind] = useState<BoxKind>('base');
  const [drawCornerSide,setDrawCornerSide]=useState<'left'|'right'|undefined>();
  const [drawIsland,setDrawIsland]=useState(false);
  const [islandEdge,setIslandEdge]=useState<IslandEdge>('back');
  const [detailTab,setDetailTab]=useState<DetailTab|null>(null);
  const [placementCategory,setPlacementCategory]=useState<PlacementCategory>('cabinet');
  const [drawBoth,setDrawBoth]=useState(false);
  const [closetPreset,setClosetPreset]=useState<ClosetPreset>('simple');
  const [detailPlacement,setDetailPlacement]=useState<DetailPlacement|null>(null);
  const [decorShape,setDecorShape]=useState<'square'|'chamfer'|'round'>('square');
  const peninsulaStart=useRef<{wallId:string;boxId:string;side:'left'|'right'}|null>(null);

  const [doorOrient, setDoorOrient] = useState<Orientation>('vertical');
  const [frontCutOrient,setFrontCutOrient]=useState<Orientation>('horizontal');
  const [pencilMode,setPencilMode]=useState<HorizontalPencilMode>('free');
  const frontCutDraftRef = useRef<{wallId:string;boxId:string;cut:FrontCut}|null>(null);
  const [frontCutPending,setFrontCutPending] = useState(false);
  const [stagedFrontCut,setStagedFrontCut]=useState<{wallId:string;boxId:string;cut:FrontCut}|null>(null);
  const cancelFrontCut = useCallback(()=>{frontCutDraftRef.current=null;setFrontCutPending(false);setStagedFrontCut(null);},[]);
  const [doorTargetWidth, setDoorTargetWidth] = useState<number>(60);
  const [doorVertCount, setDoorVertCount] = useState<number>(1);
  const [drawerPatIdx, setDrawerPatIdx] = useState<number>(1);
  const [liftPatIdx, setLiftPatIdx] = useState<number>(0);
  const [doorBandPos, setDoorBandPos] = useState<'top' | 'bottom'>('top');
  const [doorBandRatio, setDoorBandRatio] = useState<number>(0.26);
  const [doorStyleBrush, setDoorStyleBrush] = useState<DoorStyle>('flat');
  const [hardwareBrush, setHardwareBrush] = useState<HardwareKind>('hinged');
  const [shelfOrient, setShelfOrient] = useState<Orientation>('horizontal');
  const [zoomSelectedSeq, setZoomSelectedSeq] = useState<number>(0);
  const [autoUnitHighlightBoxId, setAutoUnitHighlightBoxId] = useState<string | null>(null);
  const [stylePromptModal, setStylePromptModal] = useState<{
    open: boolean;
    targetBoxId: string | null;
    targetDoorIds: string[] | null;
    requestedStyle: DoorStyle;
    remember: boolean;
  } | null>(null);
  const [hiddenHandleWarnModal, setHiddenHandleWarnModal] = useState<{
    onConfirm: () => void;
  } | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);
  const [shelfCount, setShelfCount] = useState<number>(1);
  const [frameWidthCm, setFrameWidthCm] = useState<number>(5);
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('single');
  const [cabinetFinishBrush, setCabinetFinishBrush] = useState<CabinetFinishId>('cashmere');
  const [backsplashBrush, setBacksplashBrush] = useState<BacksplashFinishId>('calacatta-marble');
  const [countertopBrush, setCountertopBrush] = useState<CountertopFinishId>('dark-quartz');
  const [handleStyle, setHandleStyle] = useState<HandleStyle>('simple');
  const [handleOrient, setHandleOrient] = useState<Orientation>('vertical');
  const [fridgeModel, setFridgeModel] = useState<FridgeModel>('fridge-sbs-homebar');
  const [fridgeHasFrame, setFridgeHasFrame] = useState<boolean>(true);
  const [sinkModel, setSinkModel] = useState<SinkModel>('sink-double-flat-chrome');
  const [gasWidth, setGasWidth] = useState<number>(90);
  const [placementCooktop, setPlacementCooktop] = useState<CooktopModel>();
  const [placementHood, setPlacementHood] = useState<HoodModel>('curved-black');
  const placementCooktopModel = placementCooktop && cooktopPhysicalWidth(placementCooktop, gasWidth) === gasWidth
    ? placementCooktop : cooktopForWidth(gasWidth);
  const [diningSeats, setDiningSeats] = useState<DiningSeats>(4);
  const [diningShape, setDiningShape] = useState<'round' | 'rect'>('rect');
  const [furnitureKind, setFurnitureKind] = useState<FloorFurnitureKind>('dining');
  const [diningRotation, setDiningRotation] = useState(0);
  const [applianceKind, setApplianceKind] = useState<ApplianceKind>('dishwasher');
  const [hoodKind, setHoodKind] = useState<'hidden' | 'chimney'>(
    () => initialProject.settings?.defaultHoodKind || 'chimney'
  );
  const [openingKind, setOpeningKind] = useState<OpeningKind>('window');
  const [openingSwing, setOpeningSwing] = useState<DoorSwing>('left-in');

  const [pxPerCm, setPxPerCm] = useState(2.1);
  const [frontPan, setFrontPan] = useState({ x: 0, y: 0 });
  const [topHeightPct, setTopHeightPct] = useState(50);
  const [toast, setToast] = useState<string | null>(null);
  const [finishSyncPrompt, setFinishSyncPrompt] = useState<{ finish: EquipmentFinish } | null>(null);

  const toastTimer = useRef<number | null>(null);
  const autoUnitTimerRef = useRef<number | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const editorOverlayRef = useRef<HTMLDivElement | null>(null);
  const splitDrag = useRef<{ pointerId: number; startY: number; startPercent: number; height: number } | null>(null);
  const dragBaseRef = useRef<{ id: string; project: ProjectState } | null>(null);

  const activeProjectRecord = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(()=>{const warn=(e:Event)=>queueMicrotask(()=>showToast((e as CustomEvent<string>).detail));window.addEventListener('kitchyar-island-invalid',warn);return()=>window.removeEventListener('kitchyar-island-invalid',warn);},[showToast]);

  // Preserve transparent WebXR DOM overlay all the way to the page root.
  useEffect(() => {
    document.documentElement.classList.toggle('kitchiyar-xr-passthrough', floorScanActive && viewMode === '3d');
    return () => document.documentElement.classList.remove('kitchiyar-xr-passthrough');
  }, [floorScanActive, viewMode]);

  // The visible page height changes with Android Chrome's address/navigation
  // bars, orientation, split-screen and fullscreen transitions. 100vh is the
  // *layout* viewport and can clip the two rows of tools at the bottom.
  useEffect(() => {
    if (screen !== 'editor') return;
    const shell = editorOverlayRef.current;
    if (!shell) return;
    const updateViewport = () => {
      const height = window.visualViewport?.height || window.innerHeight;
      if (height > 0) shell.style.setProperty('--kitchiyar-visual-height', `${Math.round(height)}px`);
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
    };
  }, [screen]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    onChange();
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => showToast('خروج از تمام‌صفحه انجام نشد'));
      return;
    }
    const root = editorOverlayRef.current;
    if (!root?.requestFullscreen) {
      showToast('تمام‌صفحه در این مرورگر در دسترس نیست؛ ابزارها در حالت معمولی هم باید دیده شوند');
      return;
    }
    void root.requestFullscreen().catch(() => showToast('مرورگر اجازه تمام‌صفحه را نداد'));
  }, [showToast]);

  const triggerAutoUnitHighlight = useCallback((boxId: string) => {
    setAutoUnitHighlightBoxId(boxId);
    if (autoUnitTimerRef.current) window.clearTimeout(autoUnitTimerRef.current);
    autoUnitTimerRef.current = window.setTimeout(() => {
      setAutoUnitHighlightBoxId(null);
    }, 950);
  }, []);

  useEffect(() => {
    setDiagnosticContext({ projectId: activeProjectId, viewMode, tool, walls: project.walls.length, boxes: project.walls.reduce((n,w)=>n+w.boxes.length,0) });
    logDiagnostic('editor-context');
  }, [project, activeProjectId, viewMode, tool]);

  useEffect(() => {
    if (screen !== 'editor' || !activeProjectId || getCommittedProject() !== committedProject) return;
    setProjects(previous => {
      const record = previous.find(p => p.id === activeProjectId);
      if (!record || (record.state === committedProject && record.preferredMode === viewMode)) return previous;
      return upsertProjectRecord(previous, record.id, record.name, committedProject, viewMode);
    });
    persistActiveProjectId(activeProjectId);
  }, [screen, committedProject, activeProjectId, viewMode, getCommittedProject]);

  const handleUndo = useCallback(() => {
    if (!travelHistory(-1, normalizeProject)) return;
    dragBaseRef.current = null;
    showToast('آخرین عملیات لغو شد');
  }, [travelHistory, showToast]);

  const handleRedo = useCallback(() => {
    if (!travelHistory(1, normalizeProject)) return;
    dragBaseRef.current = null;
    showToast('عملیات تکرار شد');
  }, [travelHistory, showToast]);

  const dragCheckpointRef = useRef<ProjectState | null>(null);
  const handleBeginDrag = useCallback(() => {
    dragCheckpointRef.current = cloneProject(getProject());
  }, [getProject]);
  const handleFinishDrag = useCallback(() => {
    dragCheckpointRef.current = null;
    dragBaseRef.current = null;
  }, []);
  const handleCancelDrag = useCallback(() => {
    if (dragCheckpointRef.current) commitState(dragCheckpointRef.current,false,dragCheckpointRef.current);
    dragCheckpointRef.current = null;
    dragBaseRef.current = null;
    logDiagnostic('drag-cancelled');
  }, [commitState]);

  const activeWall = useMemo(
    () => project.walls.find((w) => w.id === project.activeWallId) || project.walls[0] || null,
    [project.walls, project.activeWallId]
  );

  const activeBox = useMemo(() => {
    if (!activeWall || !activeWall.boxes.length || !project.activeBoxId) return null;
    return activeWall.boxes.find((b) => b.id === project.activeBoxId) || null;
  }, [activeWall, project.activeBoxId]);

  const selectedDoor = useMemo(() => {
    if (!activeBox || !activeBox.doors.length || !project.selectedDoorId) return null;
    return (activeWall?findPhysicalFront(activeBox,activeWall,project.selectedDoorId)?.panel.door:undefined)??activeBox.doors.find(d=>d.id===project.selectedDoorId)??null;
  }, [activeBox, activeWall, project.selectedDoorId]);

  const selectedOpening = useMemo(() => {
    if (!activeWall || !project.selectedOpeningId) return null;
    return (activeWall.openings || []).find((o) => o.id === project.selectedOpeningId) || null;
  }, [activeWall, project.selectedOpeningId]);

  const selectedColumn = useMemo(() => {
    if (!project.selectedColumnId || !project.columns?.length) return null;
    return project.columns.find((c) => c.id === project.selectedColumnId) || null;
  }, [project.columns, project.selectedColumnId]);

  const selectedAppliance = useMemo(() => {
    if (!activeWall || !project.selectedApplianceId) return null;
    return activeWall.appliances.find((a) => a.id === project.selectedApplianceId) || null;
  }, [activeWall, project.selectedApplianceId]);

  const selectedFrame = useMemo(() => {
    if (!activeWall || !project.selectedFrameId) return null;
    for (const b of activeWall.boxes) {
      const f = (b.frames || []).find((x) => x.id === project.selectedFrameId);
      if (f) return f;
    }
    return null;
  }, [activeWall, project.selectedFrameId]);

  const fitWallToView = useCallback(
    (w: Wall | null) => {
      if (!w) return;
      const ws = workspaceRef.current;
      const pw = ws?.clientWidth || 900;
      const ph = (ws?.clientHeight || 600) * ((100 - topHeightPct) / 100);
      const start = Math.min(0, ...w.boxes.map(box => box.offsetX));
      const end = Math.max(w.length, ...w.boxes.map(box => box.offsetX + box.width));
      const sx = (pw * 0.78) / Math.max(end - start, 100);
      const sy = (ph * 0.74) / Math.max(w.height, 100);
      const scale = +Math.max(0.75, Math.min(3.5, sx, sy)).toFixed(2);
      setPxPerCm(scale);
      setFrontPan({ x: (w.length - end - start) * scale / 2, y: 0 });
    },
    [topHeightPct]
  );

  useEffect(() => {
    fitWallToView(activeWall);
    // Initial fit on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectTool = useCallback(
    (nextTool: ToolId) => {
      if(nextTool==='doors')nextTool='front-cut';
      if(['hardware','door-style','handle','pencil','skeleton','fill-gap'].includes(nextTool))nextTool='select';
      if(nextTool===tool)return;
      requestTransition(()=>{
      if (nextTool !== 'front-cut') cancelFrontCut();
      if (nextTool !== 'measure') { forceNewRuler.current=false; cancelRulerDrag(); }
      if (nextTool === 'move') setSelectionMode('single');
      if(nextTool!=='cab-draw'){setDetailPlacement(null);setDrawIsland(false);setDrawBoth(false);peninsulaStart.current=null;setDetailTab(null);} else {setPlacementCategory('cabinet');setDrawBoxKind('base');setDetailPlacement(null);}
      setTool(nextTool);
      });
    },
    [tool,requestTransition,cancelFrontCut, cancelRulerDrag]
  );

  const fillGap = (wallId: string,x: number,y: number) => {
    const next=cloneProject(getProject());
    const wall=next.walls.find(w=>w.id===wallId);
    if(!wall)return;
    const zones=getCornerBlockedZonesForWall(wall,next.walls,next.cornerOwners);
    const result=fillCabinetGap(wall,x,y,zones);
    if(!result){showToast('این فاصله با یونیت مجاور یا عرض مجاز در قابل پرکردن نیست');return;}
    next.activeWallId=wallId;
    next.activeBoxId=result.boxId;
    next.selectedDoorId=null;
    next.selectedApplianceId=null;
    commitState(next,true);
    showToast(`فاصلهٔ ${result.width} سانتی‌متری پر شد`);
  };

  const cutFrontRange = (wallId:string,x0:number,x1:number,y:number) => {
    const source=getProject(),next=cloneProject(source),wall=next.walls.find(w=>w.id===wallId);
    if(!wall)return;
    const zones=getCornerBlockedZonesForWall(wall,next.walls,next.cornerOwners);
    let count=0;
    for(const box of wall.boxes){
      if(Math.max(x0,x1)<box.offsetX||Math.min(x0,x1)>box.offsetX+box.width)continue;
      count+=frontCutOrient==='vertical'?applyVerticalPencil(wall,box,x0,y,zones):applyHorizontalPencil(wall,box,x0,x1,y,pencilMode,zones);
    }
    if(!count){showToast('محل مناسب برای این تقسیم انتخاب نشده');return;}
    next.activeWallId=wallId;next.selectedDoorId=null;next.selectedUnit=null;next.doorsHidden=false;
    commitState(next,true,source);cancelFrontCut();
  };
  const cutFront = (wallId:string,_boxId:string,x:number,y:number)=>cutFrontRange(wallId,x,x,y);
  const updateFrontCutPreview = useCallback((wallId:string,boxId:string,cut:FrontCut) => {
    const draft=frontCutDraftRef.current;
    if (!draft) return true;
    if (draft.wallId!==wallId || draft.boxId!==boxId || draft.cut.doorId!==cut.doorId || draft.cut.row!==cut.row || draft.cut.logicalStart!==cut.logicalStart || draft.cut.logicalEnd!==cut.logicalEnd) return false;
    if(draft.cut.at!==cut.at || draft.cut.orientation!==cut.orientation){draft.cut=cut;setStagedFrontCut({...draft});}
    return true;
  },[]);
  const confirmFrontCut = () => {
    const draft=frontCutDraftRef.current;
    if(!draft)return;
    const {wallId,boxId,cut}=draft;
    const next=cloneProject(getProject());
    const box=next.walls.find(w=>w.id===wallId)?.boxes.find(b=>b.id===boxId);
    if(!box || (cut.doorId && !box.doors.some(d=>d.id===cut.doorId))){cancelFrontCut();return;}
    next.selectedDoorId = applyFrontCut(box, cut);
    next.activeWallId = wallId;
    next.activeBoxId = boxId;
    next.selectedHandleId = null;
    next.selectedUnit = null;
    next.doorsHidden = false;
    commitState(next, true);
    cancelFrontCut();
  };

  const handleExitToSelect = useCallback(() => {
    handleSelectTool('select');
  }, [handleSelectTool]);

  const handleToggleDoorsHidden = useCallback(() => {
    const next = cloneProject(project);
    next.doorsHidden = !next.doorsHidden;
    if (next.doorsHidden) {
      next.selectedDoorId = null;
      next.selectedHandleId = null;
    } else {
      next.selectedUnit = null;
    }
    commitState(next, true);
    showToast(
      next.doorsHidden
        ? 'درب‌ها مخفی شدند: روی یونیت کلیک کنید یا جداکننده آن را بکشید'
        : 'درب‌ها نمایش داده شدند'
    );
  }, [project, commitState, showToast]);

  const mutateWallById = useCallback(
    (wallId: string, mutator: (wall: Wall) => void, commitHistory = true, toastMsg?: string) => {
      commitState((prev) => {
        const next = cloneProject(prev);
        const w = next.walls.find((x) => x.id === wallId);
        if (!w) return prev;
        if (!w.openings) w.openings = [];
        mutator(w);
        return next;
      }, commitHistory);
      if (toastMsg) showToast(toastMsg);
    },
    [commitState, showToast]
  );

  const mutateActiveWall = useCallback(
    (mutator: (wall: Wall) => void, commitHistory = true, toastMsg?: string) => {
      commitState((prev) => {
        const next = cloneProject(prev);
        const w = next.walls.find((x) => x.id === next.activeWallId) || next.walls[0];
        if (!w) return prev;
        if (!w.openings) w.openings = [];
        mutator(w);
        return next;
      }, commitHistory);
      if (toastMsg) showToast(toastMsg);
    },
    [commitState, showToast]
  );

  const editCabinetDimension = useCallback((
    wallId: string, boxId: string, field: 'width' | 'height' | 'elevY', requested: number,
    commit: boolean, keepTop = false, keepRight = false
  ) => {
    const current = getProject();
    const base = dragCheckpointRef.current || current;
    const wall = base.walls.find(w => w.id === wallId);
    const box = wall?.boxes.find(b => b.id === boxId);
    if (!wall || !box || box.type === 'fridge'||box.cornerAssembly||box.cornerAssemblyOwnerId) return;
    const upper = box.type === 'wall' || box.type === 'wall-deep';
    const pair=steppedPair(wall,box);
    const min = field === 'elevY' ? Math.min(95, box.elevY) : field === 'width' ? Math.min(40, box.width) : pair && box.type==='wall' ? 20 : 25;
    const max = field === 'width'
      ? 10000
      : field === 'elevY' ? (keepTop ? box.elevY + box.height - 25 : wall.height - box.height)
      : wall.height - box.elevY;
    if (max < min) return;
    const resolve = (value: number, row: boolean): ProjectState | null => {
      const next = cloneProject(base);
      const w = next.walls.find(w => w.id === wallId)!;
      const selected = w.boxes.find(b => b.id === boxId)!;
      if (selected.steppedGroupId) {
        if(!resizeSteppedUpper(w,selected,field,value,keepTop,keepRight))return null;
        if(applyAll&&field!=='width')for(const otherWall of next.walls)for(const other of otherWall.boxes){
          if(other.id===selected.id||other.type!==selected.type||!other.steppedGroupId)continue;
          if(!resizeSteppedUpper(otherWall,other,field,value,keepTop,keepRight))return null;
        }
        return next;
      }
      if (applyAll && field === 'height' && isCabinetCrown(w, selected) && next.walls.some(wall => wall.boxes.some(box => box.type === 'wall' || box.type === 'wall-deep'))) {
        return setCabinetCrownHeight(next.walls, selected.elevY + Math.round(value * 10) / 10) ? next : null;
      }
      const peers = [selected];
      if (applyAll && field !== 'width' && (upper || selected.type === 'tall')) {
        for (const otherWall of next.walls) for (const b of otherWall.boxes) if (b !== selected && b.type === selected.type && !b.linkedToBoxId) peers.push(b);
      } else if (row && upper && field !== 'width') {
        for (let i = 0; i < peers.length; i++) {
          const a = peers[i];
          for (const b of w.boxes) {
            if (b.type !== selected.type || peers.includes(b)) continue;
            const gap = Math.max(a.offsetX, b.offsetX) - Math.min(a.offsetX + a.width, b.offsetX + b.width);
            if (gap <= 1 && Math.abs(a.elevY - b.elevY) <= 1) peers.push(b);
          }
        }
      }
      for (const b of peers) {
        const owner = next.walls.find(item => item.boxes.includes(b)) || w;
        const before = { offsetX: b.offsetX, width: b.width, elevY: b.elevY, height: b.height };
        if(b.steppedGroupId){if(!resizeSteppedUpper(owner,b,field,value,keepTop,keepRight))return null;continue;}
        if(b.type==='tall'&&field==='width'){
          const width=Math.round(value*10)/10;
          if(!editTallRunSpan(owner,next.walls,b,keepRight?b.offsetX+b.width-width:b.offsetX,width,next.cornerOwners,false,next.columns))return null;
          continue;
        }
        b[field] = Math.round(value * 10) / 10;
        if (field === 'width' && keepRight) b.offsetX = before.offsetX + before.width - b.width;
        if (field === 'width' && isLiveRun(b)) {
          b.liveUnitLayout=true;
          // Equipment retains its physical dimensions; do not truncate it when
          // a dragged endpoint reaches the installed appliance.
          if (owner.appliances.some(a=>a.boxId===b.id && (()=>{const s=applianceSupport(a,owner);
            return s.start<b.offsetX-.05 || s.end>b.offsetX+b.width+.05;})())) return null;
        }
        if (field === 'elevY' && keepTop) b.height = before.elevY + before.height - b.elevY;
        if (b.height < 25 || b.elevY + b.height > owner.height) return null;
        if (owner.openings?.some(op => b.offsetX < op.offsetX + op.width - 0.1 &&
          b.offsetX + b.width > op.offsetX + 0.1 && b.elevY < op.elevY + op.height - 0.1 &&
          b.elevY + b.height > op.elevY + 0.1)) return null;
        const overlaps = (v: typeof before, other: typeof b) =>
          v.offsetX < other.offsetX + other.width - 0.1 && v.offsetX + v.width > other.offsetX + 0.1 &&
          v.elevY < other.elevY + other.height - 0.1 && v.elevY + v.height > other.elevY + 0.1;
        if (owner.boxes.some(other => !peers.includes(other) && overlaps(b, other) && !overlaps(before, other))) return null;
        clampBoxInternalsAfterResize(b);
      }
      return next;
    };
    if ((upper || box.type === 'tall') && field !== 'width') {
      const edges = base.walls.flatMap(w => w.boxes).filter(b => b.id !== boxId && (b.type === 'wall' || b.type === 'wall-deep' || b.type === 'tall')).flatMap(b => [b.elevY, b.elevY + b.height]);
      const edge = field === 'height' ? box.elevY + requested : requested;
      const nearest = edges.sort((a,b) => Math.abs(a-edge)-Math.abs(b-edge))[0];
      if (nearest !== undefined && Math.abs(nearest-edge) <= 2) requested += nearest-edge;
    }
    const draft = Math.max(min, Math.min(max, requested));
    const next = resolve(draft, false);
    if (!commit) {
      if (next) commitState(next, false, base);
      return;
    }
    const shown = current.walls.find(w => w.id === wallId)?.boxes.find(b => b.id === boxId)?.[field] ?? box[field];
    if (dragCheckpointRef.current && (Math.abs(shown - box[field]) > 0.05 || Math.abs(draft - box[field]) > 0.05)) {
      setMeasurement({
        label: field === 'height' ? 'ارتفاع کابینت' : field === 'width' ? 'عرض کابینت' : 'ارتفاع پایین کابینت از کف',
        initial: next ? draft : shown, min, max, allowRow: false, base, resolve,
      });
      return;
    }
    if (next && Math.abs(draft - box[field]) > 0.05) commitState(next, true, base);
  }, [commitState, getProject, applyAll]);

  const handleResizeWallCabinetsSynced = useCallback((
    wallId: string, boxId: string, elev: number, height: number, commit: boolean
  ) => {
    const box = (dragCheckpointRef.current || getProject()).walls.find(w => w.id === wallId)?.boxes.find(b => b.id === boxId);
    if (!box) return;
    if (Math.abs(elev - box.elevY) > 0.05) editCabinetDimension(wallId, boxId, 'elevY', elev, commit, true);
    else editCabinetDimension(wallId, boxId, 'height', height, commit);
  }, [editCabinetDimension, getProject]);

  const resizeFrontSeamFromHandle=useCallback((wallId:string,boxId:string,doorId:string,fromY:number,toY:number,commit:boolean)=>{
    const base=dragCheckpointRef.current||getProject();
    const resolve=(y:number)=>{
      const next=cloneProject(base),w=next.walls.find(w=>w.id===wallId),b=w?.boxes.find(b=>b.id===boxId);
      return w&&b&&resizeHorizontalFrontSeam(w,b,doorId,fromY,y)?next:null;
    };
    const w=base.walls.find(w=>w.id===wallId),box=w?.boxes.find(b=>b.id===boxId);if(!box)return;
    const value=+toY.toFixed(1),next=resolve(value);
    if(!commit){if(next)commitState(next,false,base);return;}
    if(Math.abs(value-fromY)<.1){commitState(base,false,base);return;}
    setMeasurement({label:'ارتفاع خط تقسیم از کف',initial:next?value:fromY,min:0,max:w!.height,base,resolve});
  },[getProject,commitState]);

  const resizeCabinetFromHandle = useCallback((
    wallId: string, boxId: string, side: 'left' | 'right' | 'top' | 'bottom',
    dx: number, dy: number, commit: boolean
  ) => {
    const box = (dragCheckpointRef.current || getProject()).walls.find(w => w.id === wallId)?.boxes.find(b => b.id === boxId);
    if (!box) return;
    if (side === 'left' || side === 'right') editCabinetDimension(wallId, boxId, 'width', box.width + (side === 'left' ? -dx : dx), commit, false, side === 'left');
    else if (side === 'bottom') editCabinetDimension(wallId, boxId, 'elevY', box.elevY + dy, commit, true);
    else editCabinetDimension(wallId, boxId, 'height', box.height + dy, commit);
  }, [editCabinetDimension, getProject]);

  const moveShelfPrecisely = useCallback((
    wallId: string, boxId: string, shelfId: string, dx: number, dy: number, commit: boolean
  ) => {
    const base = dragCheckpointRef.current || getProject();
    const box = base.walls.find(w => w.id === wallId)?.boxes.find(b => b.id === boxId);
    const shelf = box?.shelves.find(sh => sh.id === shelfId);
    if (!box || !shelf) return;
    const horizontal = shelf.orient !== 'vertical';
    const inset = getBoxFrameInsets(box);
    const span = horizontal ? Math.max(1, box.height - box.countertopCm - box.plinth - inset.top - inset.bottom)
      : Math.max(1, shelf.endCm - shelf.startCm);
    const before = horizontal ? (1 - shelf.yRatio) * span : (shelf.xRatio ?? 0.5) * span;
    const min = span * (horizontal ? 0.08 : 0.15);
    const max = span - min;
    const requested = Math.max(min, Math.min(max, before + (horizontal ? dy : dx)));
    const resolve = (n: number) => {
      const next = cloneProject(base);
      const b = next.walls.find(w => w.id === wallId)!.boxes.find(b => b.id === boxId)!;
      const sh = b.shelves.find(sh => sh.id === shelfId)!;
      if (horizontal) sh.yRatio = clampShelfRatioWithMinGap(b, 1 - n / span, sh.startCm, sh.endCm, sh.id).ratio;
      else sh.xRatio = n / span;
      return next;
    };
    commitState(resolve(requested), commit, base);
  }, [commitState, getProject]);

  const handleMoveUnit = useCallback(
    (dir: 'left' | 'right') => {
      if (tool !== 'move' || !activeWall || !project.selectedUnit) return;
      const next = cloneProject(project);
      const w = next.walls.find((x) => x.id === activeWall.id);
      const b = w?.boxes.find((x) => x.id === project.selectedUnit!.boxId);
      if (!w || !b) return;
      const blocked = getCornerBlockedZonesForWall(w, next.walls, next.cornerOwners);
      const res = moveUnitInBoxWithDoorsSync(
        w,
        b,
        project.selectedUnit.startCm,
        project.selectedUnit.endCm,
        dir,
        blocked
      );
      if (!res.ok) {
        showToast(res.message);
        return;
      }
      if (res.movedUnit) {
        next.selectedUnit = {
          boxId: b.id,
          startCm: res.movedUnit.startCm,
          endCm: res.movedUnit.endCm,
        };
      }
      commitState(next, true);
      showToast(res.message);
    },
    [activeWall, project, commitState, showToast, tool]
  );

  const applyDetailAction=(fn:(p:ProjectState)=>DetailResult)=>{const source=getProject(),r=fn(source);if(r.ok)commitState(r.next,true,source);showToast(r.message);};
  const resetPlacement=()=>{peninsulaStart.current=null;setPlacementResetSeq(n=>n+1);};
  const startIsland=()=>{resetPlacement();setPlacementCategory('special');setDetailTab(null);setDetailPlacement(null);setDrawBoth(false);setDrawCornerSide(undefined);setDrawBoxKind('base');setDrawIsland(true);setTool('cab-draw');showToast('ابتدا و انتهای محور جزیره را در پلان یا سه‌بعدی مشخص کنید');};
  const chooseDetail=(kind:DetailPlacement)=>{resetPlacement();setDrawIsland(false);setDrawBoth(false);setDetailPlacement(kind);setDrawCornerSide(undefined);setTool('cab-draw');};
  const choosePlacementCategory=(category:PlacementCategory)=>{
    resetPlacement();setPlacementCategory(category);setDrawBoth(false);setDrawIsland(false);setDetailTab(null);setDrawCornerSide(undefined);
    if(category==='cabinet'){setDetailPlacement(null);setDrawBoxKind('base');}
    if(category==='closet'){setDetailPlacement(null);setDrawBoxKind('tall');}
    if(category==='corner')setDetailPlacement('L');
    if(category==='special'){setDetailPlacement(null);setDrawIsland(true);setDrawBoxKind('base');}
  };
  const toggleCabinet=(kind:'base'|'wall')=>{resetPlacement();setDetailPlacement(null);setDrawIsland(false);
    if(drawBoxKind==='wall-deep'){setDrawBoth(false);setDrawBoxKind(kind);return;}
    if(drawBoth){setDrawBoth(false);setDrawBoxKind(kind==='base'?'wall':'base');}
    else if(drawBoxKind!==kind){setDrawBoth(true);setDrawBoxKind('base');}
  };
  const openCornerLengths = (cornerKey: string, owner?: CabinetBox) => {
    const source=getProject();
    const junction=detectCornerJunctions(source.walls,source.cornerOwners).find(j=>j.key===cornerKey);
    const a=source.walls.find(w=>w.id===junction?.wallAId);
    const b=source.walls.find(w=>w.id===junction?.wallBId);
    if(!a||!b)return showToast('دو دیوار متصل برای کنج انتخاب کنید');
    const depthA=owner?.depth??BOX_PRESETS.base.depth;
    const depthB=owner?.cornerAssembly?.returnDepthCm??BOX_PRESETS.base.depth;
    const lengthA=owner?.width??Math.min(a.length,depthB+40);
    const lengthB=owner?.cornerAssembly?.returnLengthCm??Math.min(b.length,depthA+40);
    const leg=(wall:Wall,depth:number,length:number):CornerLeg=>({
      name:wall.name,length,min:depth+35,max:Math.min(wall.length,depth+60)
    });
    const legs:[CornerLeg,CornerLeg]=[leg(a,depthB,lengthA),leg(b,depthA,lengthB)];
    if(legs.some(side=>side.min>side.max))return showToast('طول یکی از دیوارها برای قرارگیری کنج L کافی نیست');
    const tier=owner?.type;
    setCornerLengths({legs,action:{
      kind:'corner-wardrobe',cornerKey,lengthA,lengthB,depthA,depthB,shape:'L',
      tier:tier==='wall'||tier==='tall'||tier==='closet'?tier:'base',
      height:owner?.height??source.settings?.baseHeightCm??BOX_PRESETS.base.height,
      shelfCount:owner?.cornerAssembly?.shelfCount??1,
      ownerBoxId:owner?.id
    }});
  };

  const editCornerLengths = (boxId:string) => {
    const source=getProject();
    const wall=source.walls.find(w=>w.boxes.some(b=>b.id===boxId));
    const owner=wall?.boxes.find(b=>b.id===boxId);
    const corner=owner?.cornerAssembly;
    if(corner?.shape!=='L'||!owner||!wall)return;
    const other=source.walls.find(w=>w.boxes.some(b=>b.id===corner.returnBoxId&&b.cornerAssemblyOwnerId===boxId));
    const junction=detectCornerJunctions(source.walls,source.cornerOwners)
      .find(j=>j.wallAId===wall.id&&j.wallBId===other?.id);
    if(junction)openCornerLengths(junction.key,owner);
    else showToast('اتصال دو ضلع کنج پیدا نشد');
  };

  const captureDetail:RulerGesture=(hit,phase)=>{
    if(phase!=='end'||!hit||tool!=='cab-draw'||!detailPlacement)return;
    const source=getProject();
    if(detailPlacement==='peninsula'&&peninsulaStart.current){
      const anchor=peninsulaStart.current,host=source.walls.find(w=>w.id===anchor.wallId),box=host?.boxes.find(b=>b.id===anchor.boxId);
      if(!host||!box){peninsulaStart.current=null;return;}
      const v=getWallVectors(host),length=Math.round((hit.x-host.x1Cm)*v.nx+(hit.z-host.y1Cm)*v.ny-box.depth);
      if(length<60){showToast('انتهای اپن را حداقل ۶۰ سانت جلوتر از کابینت مشخص کنید');return;}
      const r=createPeninsula({...source,activeWallId:host.id,activeBoxId:box.id},anchor.side,length);
      if(r.ok){peninsulaStart.current=null;commitState(r.next,true,source);}showToast(r.message);return;
    }
    const wall=source.walls.find(w=>w.id===hit.wallId),v=wall&&getWallVectors(wall);
    const pickEmptyCorner=()=>{
      if(detailPlacement==='L'&&hit.cornerKey)openCornerLengths(hit.cornerKey);
      else showToast(detailPlacement==='L'?'نشانگر کنج داخلی را در پلان لمس کنید':'روی یونیت موردنظر بزنید');
    };
    if(!wall||!v){pickEmptyCorner();return;}
    const x=(hit.x-wall.x1Cm)*v.tx+(hit.z-wall.y1Cm)*v.ty;
    // In plan view an upper cabinet can cover the floor run under the pointer.
    const floorHost=hit.plan&&detailPlacement==='peninsula';
    const box=wall.boxes.find(b=>b.id===hit.boxId&&(!floorHost||b.type==='base'||b.type==='tall'))??wall.boxes.find(b=>x>=b.offsetX-.1&&x<=b.offsetX+b.width+.1&&(hit.plan?(b.type==='base'||b.type==='tall'):hit.y>=b.elevY&&hit.y<=b.elevY+b.height));
    if(!box){pickEmptyCorner();return;}
    const unit=pickUnitAt(box,wall,x-box.offsetX);
    const selected={...source,activeWallId:wall.id,activeBoxId:box.id,selectedUnit:unit,selectedDoorId:hit.doorId??null,selectedApplianceId:null};
    if(detailPlacement==='peninsula'){
      if(!['base','tall'].includes(box.type)||box.cornerAssembly||box.cornerAssemblyOwnerId){showToast('لبه یونیت زمینی یا قدی را انتخاب کنید');return;}
      const side=x-box.offsetX<box.width/2?'left':'right';
      peninsulaStart.current={wallId:wall.id,boxId:box.id,side};showToast('حالا انتهای اپن را در پلان یا کف سه‌بعدی مشخص کنید');return;
    }
    const r=detailPlacement==='decor'?applyDecorDetail(selected,decorShape):applyCornerDetail(selected,detailPlacement==='tall'?'L':detailPlacement,detailPlacement==='tall');
    if(r.ok)commitState(r.next,true,source);showToast(r.message);
  };
  const placingDetail=tool==='cab-draw'&&detailPlacement!==null;
  const canvasTool=placingDetail?'measure':tool;
  const handlePlaceFreestandingRun=(kind:BoxKind,start:FreeRunPoint,end:FreeRunPoint):boolean=>{
    if(drawIsland){const source=getProject(),r=createIsland(source,start,end);if(!r.ok){showToast(r.message);return false;}for(const w of r.next.walls.filter(w=>!source.walls.some(q=>q.id===w.id)))for(const b of w.boxes){const bays=planLiveUnitBays(b,w,[]);installLiveSeams(b,bays);b.doors=bays.flatMap(bay=>liveBayFronts(bay,'flat',b));attachUnitContents(b,true);}commitState(r.next,true,source);showToast(r.message);return true;}
    const next=cloneProject(getProject());
    const axis=createFreestandingRun(next,kind,start,end,drawCornerSide);
    if(!axis)return false;
    next.walls.push(axis);next.activeWallId=axis.id;next.activeBoxId=axis.boxes[0].id;
    for(const b of axis.boxes){const bays=planLiveUnitBays(b,axis,[]);installLiveSeams(b,bays);b.doors=kind==='tall'&&placementCategory==='closet'&&closetPreset==='simple'?initialSimpleClosetFronts(b,axis,[]):bays.flatMap(bay=>liveBayFronts(bay,b.preferredDoorStyle??'flat',b));attachUnitContents(b,true);}
    next.selectedDoorId=null;next.selectedApplianceId=null;next.selectedShelfId=null;next.selectedUnit=null;next.selectedUnitDivider=null;
    commitState(next,true);return true;
  };
  const handleCreateBoxesFromSweep = (
    segments: SweepSegment[],
    kind: BoxKind,
    suggestedOwners?: Record<string, string>,
    flipOverrides?: Record<string, 1 | -1>
  ): boolean => {
    const current = getProject();
    const next = cloneProject(current);
    const kinds:BoxKind[]=drawBoth&&placementCategory==='cabinet'?['base','wall']:[kind];
    let firstWallId:string|null=null,firstBoxId:string|null=null,total=0;
    const simpleClosets: {box:CabinetBox;wall:Wall}[]=[];
    const freshRuns: {box:CabinetBox;wall:Wall}[]=[];
    for(const kind of kinds){
    const placement = resolveCabinetPlacement(next, segments, kind, suggestedOwners, flipOverrides);
    if (!placement.segments.length) {
      showToast(placement.blockedByOpening
        ? 'این قسمت با بازشوی دیوار تداخل دارد'
        : 'برای این کابینت دست‌کم ۳۰ سانتی‌متر فضای آزاد لازم است');
      if(kinds.length===1)return false;
      continue;
    }
    total+=placement.segments.length;firstWallId??=placement.segments[0].wallId;
    next.cornerOwners = placement.owners;
    for (const wall of next.walls) {
      if (flipOverrides?.[wall.id]) wall.flipSide = flipOverrides[wall.id];
    }
    if(drawCornerSide&&placement.segments.some(seg=>seg.widthCm<(kind==='wall'?32:kind==='wall-deep'?58:60)+45)){showToast('عرض یونیت کنج باید حداقل به اندازه عمق آن به‌علاوه فضای دسترسی باشد');return false;}
    for (const segment of placement.segments) {
      const wall = next.walls.find(w => w.id === segment.wallId)!;
      if(kind==='wall-deep'){
        const [lower,upper]=createSteppedUpperBoxes(segment.startCm,segment.widthCm,next.settings);
        lower.liveUnitLayout=upper.liveUnitLayout=true;
        lower.manualCornerSide=upper.manualCornerSide=drawCornerSide;
        wall.boxes.push(lower,upper);freshRuns.push({box:lower,wall},{box:upper,wall});firstBoxId??=lower.id;continue;
      }
      const box = createEmptyBox(kind, segment.startCm, segment.widthCm, { settings: next.settings });
      if(isLiveRun(box))box.liveUnitLayout=true;
      box.manualCornerSide=drawCornerSide;
      if (kind==='tall') box.height=getWallTopAlignmentCm(wall,next.walls,next.settings);
      if (kind==='wall') {
        const suitable=(b:CabinetBox)=>b.type==='wall'&&!b.linkedToBoxId;
        const local=wall.boxes.filter(suitable).sort((a,b)=>Math.abs(a.offsetX-box.offsetX)-Math.abs(b.offsetX-box.offsetX));
        const ref=local[0]||next.walls.flatMap(w=>w.boxes).find(suitable);
        if(ref&&ref.elevY+ref.height<=wall.height){box.elevY=ref.elevY;box.height=ref.height;}
      }
      wall.boxes.push(box);
      if(isLiveRun(box))freshRuns.push({box,wall});
      if (kind === 'tall') {
        carveBoxesForPlacedBox(wall, box);
        if(placementCategory==='closet'&&closetPreset==='simple')simpleClosets.push({box,wall});
      }
      firstBoxId ??= box.id;
    }
    for (const wallId of new Set(placement.segments.map(segment => segment.wallId))) {
      const wall = next.walls.find(w => w.id === wallId);
      if (wall) keepStackedHoodsIntegrated(wall);
    }
    }
    if(!total||!firstWallId)return false;
    for(const {box,wall} of freshRuns){
      const zones=getCornerBlockedZonesForWall(wall,next.walls,next.cornerOwners);
      const bays=planLiveUnitBays(box,wall,zones);
      installLiveSeams(box,bays);
      box.doors=bays.flatMap(b=>liveBayFronts(b,box.preferredDoorStyle??(next.designStyle==='neoclassic'?'shaker':'flat'),box));
      attachUnitContents(box,true);
    }
    for(const {box,wall} of simpleClosets){
      box.doors=initialSimpleClosetFronts(box,wall,getCornerBlockedZonesForWall(wall,next.walls,next.cornerOwners));
    }
    next.activeWallId = firstWallId;
    next.activeBoxId = firstBoxId;
    next.selectedDoorId = null;
    next.selectedOpeningId = null;
    next.selectedApplianceId = null;
    next.selectedShelfId = null;
    next.selectedHandleId = null;
    commitState(next, true);
    if (viewMode === '2d') fitWallToView(next.walls.find(w => w.id === next.activeWallId) || null);
    showToast(simpleClosets.some(({box})=>!box.doors.length)
      ? 'کمد اضافه شد؛ برای در لولایی حداقل ۴۰ سانتی‌متر عرض آزاد لازم است'
      : total > 1 ? 'کابینت‌ها اضافه شدند' : 'باکس جدید اضافه شد');
    return true;
  };

  const handleToggleCornerOwner = (cornerKey: string) => {
    const next = cloneProject(project);
    next.cornerOwners = toggleCornerOwner(next.walls, next.cornerOwners, cornerKey);
    commitState(next, true);
    showToast('جهت و اولویت کنج دیوارها جابجا شد');
  };

  const handlePlaceAppliance = (
    wallId: string,
    boxId: string,
    desiredOffsetX: number,
    kindOverride?: ApplianceKind,
    desiredElevY?: number
  ) => {
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === wallId);
    const box = w?.boxes.find((b) => b.id === boxId);
    if (!w || !box) return;

    const kind = kindOverride ?? applianceKind;
    if (isLiveRun(box)) box.liveUnitLayout=true;
    const res = placeApplianceWithCabinetRules(
      w,
      next.walls,
      kind,
      box,
      desiredOffsetX,
      next.cornerOwners,
      hoodKind,
      {
        desiredElevY,
        sinkModel: kind === 'sink' ? sinkModel : undefined,
        customWidth: kind === 'gas' ? gasWidth : undefined,
        hoodModel: kind === 'gas' ? placementHood : undefined,
      }
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    if (kind === 'gas' && res.appliance &&
      cooktopPhysicalWidth(placementCooktopModel, res.appliance.width) === res.appliance.width) {
      res.appliance.cooktopModel = placementCooktopModel;
    }
    if(kind==='gas'&&res.appliance&&!w.cabinetAxis&&!w.boxes.some(b=>['wall','wall-deep'].includes(b.type)&&b.offsetX<res.appliance!.offsetX+res.appliance!.width-.1&&b.offsetX+b.width>res.appliance!.offsetX+.1)){
      const app=res.appliance, st=next.settings??DEFAULT_PROJECT_SETTINGS;
      const placement=resolveCabinetPlacement(next,[{wallId:w.id,startCm:app.offsetX,widthCm:app.width}],'wall');
      if(placement.segments.some(seg=>seg.wallId===w.id&&Math.abs(seg.startCm-app.offsetX)<.1&&Math.abs(seg.widthCm-app.width)<.1)){
        next.cornerOwners=placement.owners;const hood=createEmptyBox('wall',app.offsetX,app.width,{settings:st});hood.liveUnitLayout=true;
        w.boxes.push(hood);const bays=planLiveUnitBays(hood,w,getCornerBlockedZonesForWall(w,next.walls,next.cornerOwners));installLiveSeams(hood,bays);hood.doors=bays.flatMap(b=>liveBayFronts(b,'flat',hood));attachUnitContents(hood,true);
      }
    }
    const wallChanged = next.activeWallId !== w.id;
    next.activeWallId = w.id;
    next.activeBoxId = box.id;
    next.selectedDoorId = null;
    next.selectedOpeningId = null;
    next.selectedApplianceId = res.appliance?.id ?? null;
    next.selectedShelfId = null;
    next.selectedHandleId = null;
    commitState(next, true);
    if (wallChanged) fitWallToView(w);
    // Keep the editing tool active until the transaction is confirmed.
    showToast(res.message);
  };

  const handlePlaceFridge = (wallId: string, desiredOffsetX: number) => {
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === wallId);
    if (!w) return;

    const res = placeFridgeOnWall(
      w,
      next.walls,
      fridgeModel,
      desiredOffsetX,
      next.cornerOwners,
      fridgeHasFrame,
      next.settings || DEFAULT_PROJECT_SETTINGS
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }

    const wallChanged = next.activeWallId !== w.id;
    next.activeWallId = w.id;
    next.activeBoxId = res.fridgeId ?? null;
    next.selectedDoorId = null;
    next.selectedOpeningId = null;
    next.selectedApplianceId = null;
    next.selectedShelfId = null;
    next.selectedHandleId = null;
    commitState(next, true);
    if (wallChanged) fitWallToView(w);
    // Keep the editing tool active until the transaction is confirmed.
    showToast(res.message);
  };

  const handlePlaceOpening = (wallId: string, desiredOffsetX: number, desiredElevY?: number) => {
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === wallId);
    if (!w) return;
    if (!w.openings) w.openings = [];

    const op = createWallOpening(openingKind, desiredOffsetX, w, {
      elevY: desiredElevY ?? OPENING_DEFAULTS[openingKind].elevY,
      swingDir: openingSwing,
    });

    const overlap = findCollidingOpening(
      w,
      op.offsetX,
      op.offsetX + op.width,
      op.elevY,
      op.height,
      next.columns || []
    );
    if (overlap) {
      showToast('در این محدوده قبلاً پنجره، درب یا ستون قرار گرفته است');
      return;
    }

    w.openings.push(op);
    const wallChanged = next.activeWallId !== w.id;
    next.activeWallId = w.id;
    next.selectedOpeningId = op.id;
    next.selectedColumnId = null;
    next.activeBoxId = null;
    next.selectedDoorId = null;
    next.selectedApplianceId = null;
    next.selectedShelfId = null;
    next.selectedHandleId = null;
    commitState(next, true);
    if (wallChanged) fitWallToView(w);
    showToast(`${OPENING_LABELS[openingKind]} ثبت شد؛ لبه‌ها را بکشید تا اندازه دقیق شود`);
  };

  const handleMoveOpening = (wallId: string, openingId: string, offsetX: number, commit: boolean) => {
    const current = getProject();
    const base = dragCheckpointRef.current || current;
    const before = base.walls.find(w => w.id === wallId)?.openings?.find(o => o.id === openingId);
    const live = current.walls.find(w => w.id === wallId)?.openings?.find(o => o.id === openingId);
    if (!before || !live) return;
    const resolve = (value: number) => {
      const next = cloneProject(current);
      const wall = next.walls.find(w => w.id === wallId)!;
      updateOpeningGeometry(wall.openings!.find(o => o.id === openingId)!, wall, { offsetX: value });
      return next;
    };
    const value = offsetX < 0 ? live.offsetX : offsetX;
    commitState(resolve(value), commit);
  };

  const handleUpdateOpeningNumeric = (
    field: 'offsetX' | 'width' | 'elevY' | 'height' | 'depthCm',
    val: number
  ) => {
    if (!selectedOpening || Number.isNaN(val)) return;
    mutateActiveWall((w) => {
      const op = w.openings?.find((o) => o.id === selectedOpening.id);
      if (op) updateOpeningGeometry(op, w, { [field]: val });
    }, true);
  };

  const selectCeiling=()=>{
    closeOverlap();setSelectedSurface(null);setSelectedAppliancePart(null);
    setProject(p=>({...p,activeWallId:null,activeBoxId:null,selectedDiningId:null,selectedDoorId:null,selectedOpeningId:null,selectedColumnId:null,selectedApplianceId:null,selectedShelfId:null,selectedHandleId:null,selectedFrameId:null,selectedUnit:null,selectedUnitDivider:null,multiSelection:undefined}));
    setCeilingSelected(true);
  };
  const updateCeiling=(patch:Partial<KitchenCeiling>)=>commitState(p=>({...p,ceiling:{...(p.ceiling??createKitchenCeiling(p,undefined,p.kitchenRegion)),...patch}}),true);
  const deleteCeiling=()=>commitState(p=>({...p,ceiling:undefined}),true);
  useEffect(()=>{if(project.activeWallId||project.activeBoxId||project.selectedColumnId||project.selectedDiningId||project.selectedOpeningId||project.selectedApplianceId||project.selectedDoorId||project.multiSelection)setCeilingSelected(false);},[project.activeWallId,project.activeBoxId,project.selectedColumnId,project.selectedDiningId,project.selectedOpeningId,project.selectedApplianceId,project.selectedDoorId,project.multiSelection]);
  useEffect(()=>{setCeilingSelected(false);},[activeProjectId,screen,viewMode]);
  useEffect(()=>{if(tool!=='select'&&tool!=='move')setCeilingSelected(false);},[tool]);

  const selectSurface = (surface: SurfaceSelection | null) => {
    if(surface)setCeilingSelected(false);
    setSelectedSurface(surface);
    if (!surface) return;
    setProject(p => ({
      ...p, activeBoxId: null, selectedDiningId: null, selectedDoorId: null,
      selectedOpeningId: null, selectedColumnId: null, selectedApplianceId: null,
      selectedShelfId: null, selectedHandleId: null, selectedFrameId: null,
      selectedUnit: null, selectedUnitDivider: null, multiSelection: undefined,
    }));
  };

  const selectDecor=(id:string|null)=>setProject(p=>p.selectedDecorId===id?p:{...p,selectedDecorId:id,...(id?{activeBoxId:null,selectedDiningId:null,selectedDoorId:null,selectedApplianceId:null,selectedUnit:null,selectedColumnId:null,selectedOpeningId:null}: {})});
  const moveDecor=(id:string,x:number,y:number,commit:boolean)=>{const base=dragCheckpointRef.current??getProject(),r=moveDecorToWorld(base,id,x,y);if(r.ok)commitState(r.next,commit,base);else if(commit)commitState(getProject(),true,base);};
  const deleteDecor=(id:string)=>commitState(p=>({...p,selectedDecorId:null,decorObjects:p.decorObjects?.filter(o=>o.id!==id)}),true);
  const selectDining = useCallback((id: string | null) => {
    if(id)setCeilingSelected(false);
    setProject(prev => {
      if (id === prev.selectedDiningId || (!id && !prev.selectedDiningId)) return prev;
      if (!id) return { ...prev, selectedDiningId: null };
      return { ...prev, selectedDiningId: id, selectedDecorId:null, activeBoxId: null, selectedDoorId: null,
        selectedOpeningId: null, selectedColumnId: null, selectedApplianceId: null,
        selectedShelfId: null, selectedHandleId: null, selectedFrameId: null,
        selectedUnitDivider: null, selectedUnit: null, multiSelection: undefined };
    });
  }, [setProject]);

  const placeDining = useCallback((x: number, y: number) => {
    const position = { id: uid(furnitureKind), ...snapDiningPosition(x, y), rotation: diningRotation };
    const item: FloorFurniture = furnitureKind === 'tv' ? { ...position, kind: 'tv' } : { ...position, seats: diningSeats, ...(diningSeats === 4 ? { shape: diningShape } : {}) };
    commitState(prev => ({ ...prev, selectedDiningId: null, diningSets: [...(prev.diningSets ?? []), item] }), true);
    showToast(furnitureKind === 'tv' ? 'ست تلویزیون درج شد' : `میز ناهارخوری ${diningSeats.toLocaleString('fa-IR')} نفره درج شد`);
  }, [commitState, diningSeats, diningShape, diningRotation, furnitureKind, showToast]);

  const moveDining = useCallback((id: string, x: number, y: number, commit: boolean, angle?: number) => {
    const current = getProject();
    const item = current.diningSets?.find(d => d.id === id);
    if (!item) return;
    const { xCm, yCm } = snapDiningPosition(x, y);
    const rotation = angle === undefined ? item.rotation : (Math.round(angle) % 360 + 360) % 360;
    if (!commit && xCm === item.xCm && yCm === item.yCm && rotation === item.rotation) return;
    const before = dragCheckpointRef.current?.diningSets?.find(d => d.id === id);
    if (commit && before && xCm === before.xCm && yCm === before.yCm && rotation === before.rotation) return;
    commitState({
      ...current,
      diningSets: current.diningSets?.map(d => d.id === id ? { ...d, xCm, yCm, rotation } : d),
    }, commit);
  }, [commitState, getProject]);

  const deleteDining = useCallback((id: string) => {
    commitState(prev => ({ ...prev, selectedDiningId: null, diningSets: prev.diningSets?.filter(d => d.id !== id) }), true);
  }, [commitState]);

  const rotateDining = useCallback(() => {
    if (tool === 'dining') {
      setDiningRotation(value => (value + 90) % 360);
      return;
    }
    const id = project.selectedDiningId;
    if (id) commitState(prev => ({
      ...prev, diningSets: prev.diningSets?.map(d => d.id === id ? { ...d, rotation: (d.rotation + 90) % 360 } : d),
    }), true);
  }, [tool, project.selectedDiningId, commitState]);

  const handleAddRoomColumn = useCallback(
    (xCm: number, yCm: number) => {
      const next = cloneProject(project);
      if (!next.columns) next.columns = [];
      const col = createRoomColumn(xCm, yCm, next.settings?.wallHeightCm || 300);
      next.columns.push(col);
      next.selectedColumnId = col.id;
      next.selectedOpeningId = null;
      next.activeBoxId = null;
      next.selectedDoorId = null;
      next.selectedApplianceId = null;
      next.selectedShelfId = null;
      next.selectedHandleId = null;
      next.selectedFrameId = null;
      next.selectedUnitDivider = null;
      next.selectedUnit = null;
      commitState(next, true);
      showToast(`ستون آزاد ${col.widthCm}×${col.depthCm}cm ثبت شد`);
    },
    [project, commitState, showToast]
  );

  const handleUpdateRoomColumn = useCallback((
    id: string, patch: Partial<Pick<RoomColumn, 'xCm' | 'yCm' | 'widthCm' | 'depthCm' | 'heightCm'>>,
    commit = true, _sessionId?: string
  ) => {
    const current = getProject();
    const next = cloneProject(current);
    const col = next.columns?.find(c => c.id === id);
    if (!col) return;
    updateRoomColumn(col, patch);
    const base = dragCheckpointRef.current;
    const before = base?.columns?.find(c => c.id === id);
    if (commit && base && before && (before.xCm !== col.xCm || before.yCm !== col.yCm)) {
      setMeasurement({ label: 'مختصات X ستون', initial: col.xCm, min: -10000, max: 10000,
        other: { label: 'مختصات Y ستون', initial: col.yCm, min: -10000, max: 10000 }, base,
        resolve: (x, _row, y) => {
          const final = cloneProject(next);
          updateRoomColumn(final.columns!.find(c => c.id === id)!, { xCm: x, yCm: y });
          return final;
        } });
      return;
    }
    commitState(next, commit);
  }, [commitState, getProject]);

  const handleDeleteSelectedColumn = useCallback(() => {
    if (!project.selectedColumnId) return;
    const targetId = project.selectedColumnId;
    const next = cloneProject(project);
    next.columns = (next.columns || []).filter((c) => c.id !== targetId);
    next.selectedColumnId = null;
    commitState(next, true);
    showToast('ستون آزاد حذف شد');
  }, [project, commitState, showToast]);

  const handleChangeOpeningSwing = (swing: DoorSwing) => {
    if (!selectedOpening) return;
    mutateActiveWall(
      (w) => {
        const op = w.openings?.find((o) => o.id === selectedOpening.id);
        if (op) updateOpeningGeometry(op, w, { swingDir: swing });
      },
      true,
      'جهت بازشوی درب تغییر یافت'
    );
  };

  const handleDeleteOpening = useCallback(
    (wallId: string, openingId: string) => {
      const next = cloneProject(project);
      const w = next.walls.find((x) => x.id === wallId);
      if (!w) return;
      w.openings = (w.openings || []).filter((o) => o.id !== openingId);
      if (next.selectedOpeningId === openingId) next.selectedOpeningId = null;
      commitState(next, true);
      showToast('پنجره / درب / ستون حذف شد');
    },
    [project, commitState, showToast]
  );

  const handleDeleteBoxFromPlan = (wallId: string, boxId: string) => {
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === wallId);
    if (!w) return;
    deleteBoxHierarchically(w, boxId);
    if (next.activeBoxId === boxId || !w.boxes.some((b) => b.id === next.activeBoxId)) {
      next.activeBoxId = null;
      next.selectedDoorId = null;
      next.selectedShelfId = null;
      next.selectedHandleId = null;
    }
    if (
      next.selectedApplianceId &&
      !w.appliances.some((a) => a.id === next.selectedApplianceId)
    ) {
      next.selectedApplianceId = null;
    }
    commitState(next, true);
    showToast('باکس و زیرمجموعه‌های متصل حذف شدند');
  };

  const handleDeleteApplianceFromPlan = (wallId: string, appId: string) => {
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === wallId);
    if (!w) return;
    deleteApplianceHierarchically(w, appId);
    if (next.selectedApplianceId === appId) {
      next.selectedApplianceId = null;
    }
    commitState(next, true);
    showToast('تجهیز حذف شد');
  };

  const handleDeleteSelectedAppliance = useCallback(() => {
    if (!activeWall || !selectedAppliance) return;
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === activeWall.id);
    if (!w) return;
    deleteApplianceHierarchically(w, selectedAppliance.id);
    next.selectedApplianceId = null;
    commitState(next, true);
    showToast('تجهیز حذف شد');
  }, [activeWall, selectedAppliance, project, commitState, showToast]);

  const handleChangeSelectedApplianceSinkModel = (nextModel: SinkModel) => {
    if (!activeWall || !selectedAppliance || selectedAppliance.kind !== 'sink') return;
    const parentBox = findParentBoxForAppliance(activeWall, selectedAppliance);
    if (!parentBox) {
      mutateActiveWall(
        (w) => {
          const a = w.appliances.find((x) => x.id === selectedAppliance.id);
          if (a) {
            a.sinkModel = nextModel;
            a.width = SINK_MODELS[nextModel].width;
          }
        },
        true,
        `مدل سینک به ${SINK_MODELS[nextModel].shortLabel} تغییر یافت`
      );
      return;
    }
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === activeWall.id);
    const b = w?.boxes.find((x) => x.id === parentBox.id);
    if (!w || !b) return;
    const res = placeApplianceWithCabinetRules(
      w,
      next.walls,
      'sink',
      b,
      selectedAppliance.offsetX,
      next.cornerOwners,
      hoodKind,
      { sinkModel: nextModel }
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    next.selectedApplianceId = res.appliance?.id ?? null;
    commitState(next, true);
    showToast(`مدل سینک به ${SINK_MODELS[nextModel].shortLabel} تغییر یافت`);
  };

  const handleSelectedApplianceFinish = (finish: EquipmentFinish) => {
    if (!selectedAppliance) return;
    mutateActiveWall(w => {
      const item = w.appliances.find(a => a.id === selectedAppliance.id);
      if (!item) return;
      if (item.kind === 'sink') item.sinkFinish = finish;
      else if (item.kind === 'gas' && selectedAppliancePart === 'hood') {
        item.hoodFinish = finish;
        item.hoodModel = hoodForFinish(item.hoodModel, finish);
      } else {
        item.finish = finish;
        if (item.kind === 'gas') item.cooktopModel = cooktopForFinish(item.cooktopModel, finish);
      }
    }, true);
  };
  const handleEquipmentFinish = (equipmentFinish: EquipmentFinish) => {
    commitState(prev => ({ ...prev, settings: { ...(prev.settings ?? DEFAULT_PROJECT_SETTINGS), equipmentFinish } }), true);
  };

  const handleUpdateCountertopSettings = (patch: {
    countertopCm?: number;
    countertopTopEdge?: CountertopEdgeProfile;
    countertopBottomEdge?: CountertopEdgeProfile;
  }) => {
    const next = cloneProject(project);
    const curSettings = next.settings ?? { ...DEFAULT_PROJECT_SETTINGS };
    next.settings = { ...curSettings, ...patch };
    if (typeof patch.countertopCm === 'number') {
      const clampedCm = COUNTERTOP_THICKNESS_OPTIONS.reduce<number>((closest, option) =>
        Math.abs(option - patch.countertopCm!) < Math.abs(closest - patch.countertopCm!) ? option : closest,
        COUNTERTOP_THICKNESS_OPTIONS[0]);
      const delta=clampedCm-curSettings.countertopCm;
      next.settings.countertopCm = clampedCm;
      next.settings.baseHeightCm=curSettings.baseHeightCm+delta;
      next.settings.wallCabElevCm=curSettings.wallCabElevCm+delta;
      next.walls.forEach((w) => {
        w.boxes.forEach((b) => {
          if (b.type === 'base') {
            b.height+=clampedCm-b.countertopCm;
            b.countertopCm = clampedCm;
          }
        });
      });
    }
    commitState(next, true);
  };

  const handleToggleSelectedFridgeFrame = (hasFrame: boolean) => {
    if (!activeWall || !activeBox || activeBox.type !== 'fridge') return;
    mutateActiveWall(
      (w) => {
        const b = w.boxes.find((x) => x.id === activeBox.id && x.type === 'fridge');
        if (!b) return;
        const cfg = FRIDGE_MODELS[b.fridgeModel || 'side-by-side'];
        b.hasFridgeFrame = hasFrame;
        if (!hasFrame) b.frames = (b.frames ?? []).filter(frame => !['left','right','top'].includes(frame.side));
        else if (!(b.frames ?? []).some(frame => frame.side === 'left'))
          b.frames = [...(b.frames ?? []), ...(['left','right','top'] as const).map(side => ({
            id: uid('fr'), side, widthCm: FRIDGE_FRAME_CM,
          }))];
        b.height = cfg.height + FRIDGE_TOP_GAP_CM;

        const targetW = cfg.width + (hasFrame ? FRIDGE_FRAME_CM * 2 + 2 : 0);
        // Frame toggle must resize the surround unconditionally. A neighbor
        // is not allowed to silently prevent the chosen frame from fitting.
        const preferredOffset = b.offsetX + (b.width - targetW) / 2;
        b.offsetX = Math.max(0, Math.round(
          Math.min(Math.max(0, w.length - targetW), preferredOffset)
        ));
        b.width = targetW;
        if (b.doors.length) {
          b.doors[0].startCm = 0;
          b.doors[0].widthCm = targetW;
        }

        const over = w.boxes.find((other) => other.linkedToBoxId === b.id);
        if (over) {
          const prevTop = over.elevY + over.height;
          over.elevY = b.height;
          over.height = Math.max(30, prevTop - b.height);
          over.offsetX = b.offsetX;
          over.width = b.width;
          if (over.doors.length === 1) {
            over.doors[0].startCm = 0;
            over.doors[0].widthCm = over.width;
          }
          alignAboveFridge(w, b);
        }
      },
      true,
      hasFrame ? 'فریم ۵cm دور یخچال فعال شد' : 'فریم دور یخچال غیرفعال شد'
    );
  };

  const handleResizeUpperDepth = (wallId: string, boxId: string, depthCm: number, commit: boolean) => {
    if (!Number.isFinite(depthCm)) return;
    const rounded = Math.max(25, Math.min(90, Math.round(depthCm / 5) * 5));
    commitState(prev => {
      const next = cloneProject(prev);
      const wall = next.walls.find(w => w.id === wallId);
      const box = wall?.boxes.find(b => b.id === boxId);
      if (!box || (box.type !== 'wall' && box.type !== 'wall-deep')) return prev;
      box.depth = rounded;
      if (box.linkedToBoxId) {
        const fridge = wall?.boxes.find(b => b.id === box.linkedToBoxId);
        if (fridge) fridge.overFridgeDepthMode = rounded === fridge.depth ? 'flush' : '60';
      }
      return next;
    }, commit);
  };

  const fridgeFrontDepth = (fridge: CabinetBox) =>
    fridge.fridgeConcealed ? fridge.depth
      : fridgeFrontCm(fridge.fridgeModel, fridge.fridgeFrameDepthCm === 80 ? 80 : 60);

  const handleSetFridgeConcealed = (enabled: boolean) => {
    if (!activeWall || !activeBox || activeBox.type !== 'fridge') return;
    mutateActiveWall(w => {
      const fridge = w.boxes.find(box => box.id === activeBox.id && box.type === 'fridge');
      if (fridge) {
        const sideBySide = ['fridge-sbs-homebar', 'fridge-instaview-black',
          'fridge-french-4drawer', 'side-by-side'].includes(fridge.fridgeModel ?? '');
        // Only side-by-side models may use the MDF concealed surround.
        fridge.fridgeConcealed = enabled && sideBySide;
        if (fridge.overFridgeDepthMode === 'flush') {
          const linked = w.boxes.find(b => b.linkedToBoxId === fridge.id);
          if (linked) linked.depth = fridgeFrontDepth(fridge);
        }
      }
    }, true);
  };

  const handleSetFridgeFrameDepth = (cm: 60 | 80) => {
    if (!activeBox || activeBox.type !== 'fridge') return;
    mutateActiveWall(w => {
      const fridge = w.boxes.find(b => b.id === activeBox.id && b.type === 'fridge');
      if (fridge) {
        fridge.fridgeFrameDepthCm = cm;
        if (fridge.overFridgeDepthMode === 'flush') {
          const linked = w.boxes.find(b => b.linkedToBoxId === fridge.id);
          if (linked) linked.depth = fridgeFrontDepth(fridge);
        }
      }
    }, true);
  };
  const handleSetFridgeOverDepth = (mode: '60' | 'flush') => {
    if (!activeWall || !activeBox || activeBox.type !== 'fridge') return;
    mutateActiveWall(w => {
      const fridge = w.boxes.find(box => box.id === activeBox.id && box.type === 'fridge');
      if (!fridge) return;
      fridge.overFridgeDepthMode = mode;
      const above = w.boxes.find(box => box.linkedToBoxId === fridge.id);
      if (above) above.depth = mode === '60' ? 60 : fridgeFrontDepth(fridge);
    }, true);
  };

  const handleSetFridgeOverCabinet = (enabled: boolean) => {
    if (!activeWall || !activeBox || activeBox.type !== 'fridge') return;
    mutateActiveWall(w => {
      const fridge = w.boxes.find(box => box.id === activeBox.id && box.type === 'fridge');
      if (!fridge) return;
      const existing = w.boxes.find(box => box.linkedToBoxId === fridge.id);
      if (!enabled) { w.boxes = w.boxes.filter(box => box.linkedToBoxId !== fridge.id); return; }
      if (existing) { alignAboveFridge(w, fridge); return; }
      const top=getWallTopAlignmentCm(w,project.walls,project.settings);
      if(top-fridge.height<20-.05){showToast('زیر خط بالای کابینت هوایی فضای کافی برای کابینت بالای یخچال نیست');return;}
      const over = createEmptyBox('wall-deep', fridge.offsetX, fridge.width, { settings: project.settings });
      over.name = 'بالای یخچال';
      over.elevY = fridge.height;
      over.height = top - fridge.height;
      over.depth = fridge.overFridgeDepthMode === 'flush' ? fridgeFrontDepth(fridge) : 60;
      over.linkedToBoxId = fridge.id;
      over.doors = [{ id: uid('door'), startCm: 0, widthCm: over.width, kind: 'lift', drawerRatios: [] }];
      w.boxes.push(over);
      alignAboveFridge(w, fridge);
    }, true);
  };

  const handleAddUpperCrownAndUnderboard = () => {
    const next = cloneProject(project);
    let added = 0;
    for (const wall of next.walls) {
      const uppers = wall.boxes.filter(box => box.type === 'wall' || box.type === 'wall-deep');
      for (const box of uppers) {
        const adjacent = (other: typeof box) => other.id !== box.id &&
          other.offsetX < box.offsetX + box.width - 1 && other.offsetX + other.width > box.offsetX + 1;
        const above = uppers.some(other => adjacent(other) && Math.abs(other.elevY - box.elevY - box.height) <= 2);
        const below = uppers.some(other => adjacent(other) && Math.abs(other.elevY + other.height - box.elevY) <= 2);
        const frames = box.frames ?? (box.frames = []);
        for (const side of [!above ? 'top' : null, !below ? 'bottom' : null] as const) {
          if (!side || frames.some(frame => frame.side === side)) continue;
          frames.push({ id: uid('fr'), side, widthCm: 2 }); added++;
        }
      }
    }
    if (added) commitState(next, true);
    showToast(added ? `${added} قطعه تاج و تخته زیر بدون تکرار افزوده شد` : 'تمام تاج‌ها و تخته‌های زیر موجودند');
  };

  const handleSetSelectedFridgeModel = (model: FridgeModel) => {
    if (!activeWall || !activeBox || activeBox.type !== 'fridge') return;
    const next = cloneProject(project);
    const w = next.walls.find(wall => wall.id === activeWall.id);
    if (!w) return;
    const change = updateFridgeBoxModelAndSize(w, next.walls, next.cornerOwners ?? {},
      activeBox.id, model);
    if (!change.ok) return showToast(change.message);
    const updated = w.boxes.find(box => box.id === activeBox.id && box.type === 'fridge');
    if (updated && !['fridge-sbs-homebar','fridge-instaview-black',
        'fridge-french-4drawer','side-by-side'].includes(model)) {
      updated.fridgeConcealed = false;
    }
    if (updated?.overFridgeDepthMode === 'flush') {
      const linked = w.boxes.find(box => box.linkedToBoxId === updated.id);
      if (linked) linked.depth = fridgeFrontDepth(updated);
    }
    if (updated) alignAboveFridge(w, updated);
    const beforeFinish = fridgeModelFinish(activeBox.fridgeModel);
    const afterFinish = fridgeModelFinish(model);
    commitState(next, true);
    setFinishSyncPrompt(beforeFinish !== afterFinish ? { finish: afterFinish } : null);
    showToast('مدل یخچال انتخاب‌شده تغییر کرد');
  };
  const handleSetSelectedCooktopModel = (model: CooktopModel) => {
    if (!selectedAppliance || selectedAppliance.kind !== 'gas') return;
    const source=getProject(),next=cloneProject(source);
    const wall=next.walls.find(w=>w.appliances.some(a=>a.id===selectedAppliance.id));
    const app=wall?.appliances.find(a=>a.id===selectedAppliance.id&&a.kind==='gas');
    if(!wall||!app)return;
    const width=COOKTOP_WIDTH_CM[model];
    if(Math.abs(app.width-width)>.05){
      const r=resizeGasApplianceWidth(wall,next.walls,next.cornerOwners,app.id,width);
      if(!r.ok){showToast(r.message);return;}
    }
    app.cooktopModel=model;commitState(next,true,source);
    showToast('مدل گاز و عرض یونیت به '+width+' سانت تغییر کرد');
  };
  const handleSetSelectedHoodModel = (model: HoodModel) => {
    if (!selectedAppliance || selectedAppliance.kind !== 'gas') return;
    mutateActiveWall(w => {
      const app = w.appliances.find(a => a.id === selectedAppliance.id && a.kind === 'gas');
      if (app) app.hoodModel = model;
    }, true);
  };
  const handleSetSelectedFlame = (enabled: boolean) => {
    if (!selectedAppliance || selectedAppliance.kind !== 'gas') return;
    mutateActiveWall(w => {
      const app = w.appliances.find(a => a.id === selectedAppliance.id && a.kind === 'gas');
      if (app) app.flameOn = enabled;
    }, true);
  };

  const handleChangeSelectedApplianceHood = (nextHood: 'hidden' | 'chimney') => {
    if (!activeWall || !selectedAppliance || selectedAppliance.kind !== 'gas') return;
    if (nextHood === 'chimney' && requiresIntegratedHood(activeWall, selectedAppliance)) {
      showToast('در کابینت هوایی دوطبقه، هود به‌صورت مخفی نصب می‌شود');
      return;
    }
    mutateActiveWall(
      (w) => {
        const a = w.appliances.find((x) => x.id === selectedAppliance.id);
        if (!a) return;
        clearHoodUnitForGas(w, a.offsetX, a.offsetX + a.width, a.id);
        a.hoodKind = nextHood;
        syncHoodUnitAboveGas(w, a);
      },
      true,
      `نوع هود به ${nextHood === 'hidden' ? 'مخفی' : 'شومینه‌ای'} تغییر یافت و یونیت هود به‌روزرسانی شد`
    );
  };

  const handleDeleteSelectedShelf = useCallback(() => {
    if (!activeWall || !project.selectedShelfId) return;
    const shelfId = project.selectedShelfId;
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === activeWall.id);
    if (!w) return;
    let deleted = false;
    for (const b of w.boxes) {
      const before = b.shelves.length;
      b.shelves = b.shelves.filter((sh) => sh.id !== shelfId);
      if (b.shelves.length !== before) deleted = true;
    }
    if (deleted) {
      next.selectedShelfId = null;
      commitState(next, true);
      showToast('طبقه حذف شد');
    }
  }, [activeWall, project, commitState, showToast]);

  const resolveActiveUnitSpanForShelves = useCallback(
    (w: (typeof project.walls)[number], b: (typeof w.boxes)[number]): { startCm: number; endCm: number } | null => {
      if (project.selectedUnit && project.selectedUnit.boxId === b.id) {
        return { startCm: project.selectedUnit.startCm, endCm: project.selectedUnit.endCm };
      }
      const blocked = getCornerBlockedZonesForWall(w, project.walls, project.cornerOwners);
      const units = getUnitsInBox(b, blocked);
      if (selectedDoor && b.doors.some((d) => d.id === selectedDoor.id)) {
        const mid = selectedDoor.startCm + selectedDoor.widthCm / 2;
        const found = units.find((u) => mid >= u.startCm - 1 && mid <= u.endCm + 1);
        if (found) return { startCm: found.startCm, endCm: found.endCm };
      }
      if (units.length === 1) {
        return { startCm: units[0].startCm, endCm: units[0].endCm };
      }
      return null;
    },
    [project.selectedUnit, project.walls, project.cornerOwners, selectedDoor]
  );

  const handleQuickAddMiddleShelfForUnit = useCallback(() => {
    if (!activeWall || !activeBox || activeBox.type === 'fridge') return;
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === activeWall.id);
    const b = w?.boxes.find((x) => x.id === activeBox.id);
    if (!w || !b) return;
    const span = resolveActiveUnitSpanForShelves(w, b);
    const sCm = span ? span.startCm : 0;
    const eCm = span ? span.endCm : b.width;
    const res = addShelvesWithMinGap(b, sCm, eCm, 1, 0.5);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    commitState(next, true);
    showToast('طبقه وسط به یونیت اضافه شد');
  }, [activeWall, activeBox, project, resolveActiveUnitSpanForShelves, commitState, showToast]);

  const handleClearUnitShelves = useCallback(() => {
    if (!activeWall || !activeBox) return;
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === activeWall.id);
    const b = w?.boxes.find((x) => x.id === activeBox.id);
    if (!w || !b) return;
    const span = resolveActiveUnitSpanForShelves(w, b);
    if (!span) return;
    const before = b.shelves.length;
    b.shelves = b.shelves.filter(
      (sh) => sh.endCm <= span.startCm + 2 || sh.startCm >= span.endCm - 2
    );
    if (b.shelves.length === before) {
      showToast('طبقه‌ای در این یونیت وجود ندارد');
      return;
    }
    next.selectedShelfId = null;
    commitState(next, true);
    showToast('طبقات یونیت حذف شد');
  }, [activeWall, activeBox, project, resolveActiveUnitSpanForShelves, commitState, showToast]);

  const handleClearBoxShelves = useCallback(() => {
    if (!activeWall || !activeBox) return;
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === activeWall.id);
    const b = w?.boxes.find((x) => x.id === activeBox.id);
    if (!w || !b || b.shelves.length === 0) return;
    b.shelves = [];
    next.selectedShelfId = null;
    commitState(next, true);
    showToast('همه طبقات باکس حذف شد');
  }, [activeWall, activeBox, project, commitState, showToast]);

  const handleDeleteSelectedHandle = useCallback(() => {
    if (!activeWall || !project.selectedHandleId) return;
    const handleId = project.selectedHandleId;
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === activeWall.id);
    if (!w) return;
    let deleted = false;
    for (const b of w.boxes) {
      const before = b.handles.length;
      b.handles = b.handles.filter((h) => h.id !== handleId);
      if (b.handles.length !== before) deleted = true;
    }
    if (deleted) {
      next.selectedHandleId = null;
      commitState(next, true);
      showToast('دستگیره حذف شد');
    }
  }, [activeWall, project, commitState, showToast]);

  const handleDeleteSelectedFrame = useCallback(() => {
    if (!activeWall || !project.selectedFrameId) return;
    const frameId = project.selectedFrameId;
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === activeWall.id);
    if (!w) return;
    let deleted = false;
    for (const b of w.boxes) {
      if (!b.frames?.length) continue;
      const before = b.frames.length;
      b.frames = b.frames.filter((f) => f.id !== frameId);
      if (b.frames.length !== before) deleted = true;
    }
    if (deleted) {
      next.selectedFrameId = null;
      commitState(next, true);
      showToast('فریم حذف شد');
    }
  }, [activeWall, project, commitState, showToast]);

  const handleDeleteSelectedUnitDivider = useCallback(() => {
    if (!activeWall || !project.selectedUnitDivider) return;
    const { boxId, seamCm } = project.selectedUnitDivider;
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === activeWall.id);
    const b = w?.boxes.find((x) => x.id === boxId);
    if (!w || !b) return;
    const blocked = getCornerBlockedZonesForWall(w, next.walls, next.cornerOwners);
    const res = removeUnitDividerWithSync(b, seamCm, blocked);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    next.selectedUnitDivider = null;
    commitState(next, true);
    showToast(res.message);
  }, [activeWall, project, commitState, showToast]);

  const handleSetDoorOrientWithClamp = useCallback(
    (nextOrient: Orientation) => {
      setDoorOrient(nextOrient);
      const isWall = activeBox?.type === 'wall' || activeBox?.type === 'wall-deep';
      if (nextOrient === 'horizontal' && isWall) {
        if (doorTargetWidth < 50) setDoorTargetWidth(80);
      } else if (nextOrient === 'vertical' && doorTargetWidth > 60) {
        setDoorTargetWidth(60);
      }
    },
    [activeBox, doorTargetWidth]
  );

  const handleDoorSettings=(patch:DoorSettingsPatch,multi:boolean)=>{
    const source=getProject(),next=cloneProject(source);
    const ids=multi&&source.multiSelection?.doorIds.length?source.multiSelection.doorIds:source.selectedDoorId?[source.selectedDoorId]:[];
    if(!ids.length)return;
    let changed=0;
    for(const wall of next.walls)for(const box of wall.boxes){
      const targets=box.doors.flatMap(parent=>getDoorFrontPanels(box,parent,wall).filter(p=>ids.includes(p.door.id)).map(p=>({parent,door:p.door})));
      for(const {parent,door} of targets)if(updateFrontSettings(box,parent,door,patch))changed++;
    }
    if(changed)commitState(next,true,source);else showToast('این یراق برای در انتخاب‌شده قابل استفاده نیست');
  };

  const handleSetDoorKind = (
    kind: DoorKind,
    drawerRatios: number[] = [],
    drawerBand?: { position: 'top' | 'bottom'; ratio: number } | null
  ) => {
    if (!selectedDoor || !activeBox || !activeWall) return;
    mutateActiveWall((w) => {
      const b = w.boxes.find((x) => x.id === activeBox.id);
      const d = b?.doors.find((x) => x.id === selectedDoor.id);
      if (!d || !b) return;
      d.kind = kind;
      d.drawerRatios = [...drawerRatios];
      if (drawerBand) {
        d.drawerBand = { ...drawerBand };
      } else {
        delete d.drawerBand;
      }
      b.handles = b.handles.filter((h) => h.doorId !== d.id);
      d.hingeSide = undefined;
    }, true);
  };

  const executeDoorStyle = useCallback(
    (
      boxId: string | null,
      doorIds: string[] | null,
      style: DoorStyle,
      scope: 'target' | 'all-neoclassic',
      persistSkip?: boolean
    ) => {
      if (!activeWall) return;
      const next = cloneProject(project);
      if (persistSkip) next.skipStylePrompt = true;

      let applied = 0;
      if (scope === 'all-neoclassic' || applyAll) {
        if (scope === 'all-neoclassic') next.designStyle = 'neoclassic';
        for (const w of next.walls) {
          for (const b of w.boxes) {
            applied += applyDoorStyleToDoors(b, null, style);
          }
        }
      } else {
        if (boxId) {
          for (const w of next.walls) {
            const b = w.boxes.find((x) => x.id === boxId);
            if (b) {
              applied += applyDoorStyleToDoors(b, doorIds, style);
              next.activeWallId = w.id;
              break;
            }
          }
        } else if (doorIds && doorIds.length > 0) {
          for (const w of next.walls) {
            for (const b of w.boxes) {
              applied += applyDoorStyleToDoors(b, doorIds, style);
            }
          }
        }
      }

      if (applied === 0 && scope !== 'all-neoclassic') {
        showToast('دربی برای تغییر مدل یافت نشد');
        return;
      }

      commitState(next, true);
      const metaLabel = DOOR_STYLE_META[style].label;
      showToast(
        scope === 'all-neoclassic'
          ? `تمام درب‌های پروژه به سبک نئوکلاسیک (${metaLabel}) تغییر یافت`
          : `${applied} درب به مدل ${metaLabel} تغییر یافت`
      );
    },
    [activeWall, project, commitState, showToast, applyAll]
  );

  const handleApplyDoorStyle = useCallback(
    (boxId: string | null, doorIds: string[] | null, style: DoorStyle) => {
      if (
        style === 'cnc' &&
        (project.designStyle || 'modern') === 'modern' &&
        !project.skipStylePrompt
      ) {
        setStylePromptModal({
          open: true,
          targetBoxId: boxId,
          targetDoorIds: doorIds,
          requestedStyle: style,
          remember: false,
        });
        return;
      }
      executeDoorStyle(boxId, doorIds, style, 'target');
    },
    [project.designStyle, project.skipStylePrompt, executeDoorStyle]
  );

  const handleApplyDoorStyleToSelected = () => {
    const ids =
      project.multiSelection?.doorIds.length
        ? project.multiSelection.doorIds
        : project.selectedDoorId
        ? [project.selectedDoorId]
        : [];
    if (!ids.length) {
      showToast('ابتدا یک یا چند درب را انتخاب کنید');
      return;
    }
    handleApplyDoorStyle(null, ids, doorStyleBrush);
  };

  const handleApplyDoorStyleToBox = () => {
    if (!activeBox) {
      showToast('ابتدا یک باکس را انتخاب کنید');
      return;
    }
    handleApplyDoorStyle(activeBox.id, null, doorStyleBrush);
  };

  const handleApplyHardwareKind = useCallback(
    (boxId: string | null, doorIds: string[] | null, hardware: HardwareKind) => {
      const next = cloneProject(project);
      let applied = 0;
      if (boxId) {
        for (const w of next.walls) {
          const b = w.boxes.find((x) => x.id === boxId);
          if (b) {
            applied += applyHardwareKindToDoors(b, doorIds, hardware);
            next.activeWallId = w.id;
            break;
          }
        }
      } else if (doorIds && doorIds.length > 0) {
        for (const w of next.walls) {
          for (const b of w.boxes) {
            applied += applyHardwareKindToDoors(b, doorIds, hardware);
          }
        }
      }
      if (applied === 0) {
        showToast('دربی برای تغییر نوع یراق یافت نشد');
        return;
      }
      commitState(next, true);
      showToast(`${applied} درب به یراق «${HARDWARE_KIND_META[hardware].label}» تغییر یافت`);
    },
    [project, commitState, showToast]
  );

  const handleApplyHardwareToSelected = () => {
    const ids =
      project.multiSelection?.doorIds.length
        ? project.multiSelection.doorIds
        : project.selectedDoorId
        ? [project.selectedDoorId]
        : [];
    if (!ids.length) {
      showToast('ابتدا یک یا چند درب را انتخاب کنید');
      return;
    }
    handleApplyHardwareKind(null, ids, hardwareBrush);
  };

  const handleApplyHardwareToBox = () => {
    if (!activeBox) {
      showToast('ابتدا یک باکس را انتخاب کنید');
      return;
    }
    handleApplyHardwareKind(activeBox.id, null, hardwareBrush);
  };

  const handleResizeSelectedDrawerDoor = useCallback(
    (desiredWidthCm: number, edge: 'left' | 'right' = 'right', commit = true) => {
      if (!activeWall || !activeBox || !selectedDoor || selectedDoor.kind !== 'drawer') return;
      const next = cloneProject(project);
      const w = next.walls.find((x) => x.id === activeWall.id);
      const b = w?.boxes.find((x) => x.id === activeBox.id);
      if (!w || !b) return;
      const blocked = getCornerBlockedZonesForWall(w, next.walls, next.cornerOwners);
      const res = resizeDrawerUnitWidthCm(b, selectedDoor.id, edge, desiredWidthCm, blocked);
      if (!res.ok) return;
      commitState(next, commit);
    },
    [activeWall, activeBox, selectedDoor, project, commitState]
  );

  const handleAutoPlaceHandlesForUnit = useCallback(() => {
    if (!activeWall || !activeBox) {
      showToast('ابتدا یک باکس یا یونیت را انتخاب کنید');
      return;
    }
    const run = () => {
      const next = cloneProject(project);
      const w = next.walls.find((x) => x.id === activeWall.id);
      const b = w?.boxes.find((x) => x.id === activeBox.id);
      if (!w || !b) return;
      const blocked = getCornerBlockedZonesForWall(w, next.walls, next.cornerOwners);
      const startCm = project.selectedUnit ? project.selectedUnit.startCm : 0;
      const endCm = project.selectedUnit ? project.selectedUnit.endCm : b.width;
      const placed = autoPlaceHandlesForUnit(b, startCm, endCm, handleStyle, handleOrient, blocked);
      if (!placed) {
        showToast('دربی در این محدوده برای نصب خودکار دستگیره یافت نشد');
        return;
      }
      commitState(next, true);
      showToast(`${placed} دستگیره مطابق جهت لولا به‌صورت خودکار نصب شد`);
    };
    if (handleStyle === 'hidden' && project.designStyle === 'neoclassic') {
      setHiddenHandleWarnModal({ onConfirm: run });
      return;
    }
    run();
  }, [activeWall, activeBox, project, handleStyle, handleOrient, commitState, showToast]);

  const handleEqualizeSelected = (axis: 'vertical' | 'horizontal') => {
    const ids = project.multiSelection?.doorIds.length
      ? project.multiSelection.doorIds
      : project.selectedDoorId ? [project.selectedDoorId] : [];
    if (ids.length < 2) {
      showToast(axis === 'vertical' ? 'حداقل دو درب عمودی انتخاب کنید' : 'حداقل دو مجموعه کشو انتخاب کنید');
      return;
    }
    const next = cloneProject(project);
    let changed = 0;
    let error = '';
    for (const wall of next.walls) for (const box of wall.boxes) {
      const selectedInBox = ids.filter(id => box.doors.some(d => d.id === id));
      if (selectedInBox.length < 2) continue;
      const res = axis === 'vertical'
        ? equalizeSelectedVerticalWidths(box, selectedInBox)
        : equalizeSelectedDrawerHeights(box, selectedInBox);
      if (res.ok) changed++;
      else error = res.message;
    }
    if (!changed) {
      showToast(error || 'حداقل دو آیتم هم‌نوع از یک باکس را انتخاب کنید');
      return;
    }
    commitState(next, true);
    showToast(axis === 'vertical' ? 'فقط عرض درب‌های انتخاب‌شده برابر شد'
      : 'فقط ارتفاع کشوهای انتخاب‌شده برابر شد');
  };
  const handleEqualizeVertical = () => handleEqualizeSelected('vertical');
  const handleEqualizeHorizontal = () => handleEqualizeSelected('horizontal');

  const handleEqualizeAndFill = () => {
    if (!activeWall || !activeBox) return;
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === activeWall.id);
    const b = w?.boxes.find((x) => x.id === activeBox.id);
    if (!w || !b) return;
    const blocked = getCornerBlockedZonesForWall(w, next.walls, next.cornerOwners);
    const res = equalizeDoorsAndFillGaps(
      b,
      blocked,
      w,
      next.walls,
      next.cornerOwners,
      next.selectedDoorId
    );
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    commitState(next, true);
    showToast(res.message);
  };

  const handleCompactDoorsAndAppliances = () => {
    if (!activeWall || !activeBox) return;
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === activeWall.id);
    const b = w?.boxes.find((x) => x.id === activeBox.id);
    if (!w || !b) return;
    const blocked = getCornerBlockedZonesForWall(w, next.walls, next.cornerOwners);
    const res = compactDisconnectedDoorsInBox(b, blocked, w, next.walls, next.cornerOwners);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    commitState(next, true);
    showToast(res.message);
  };

  const handleAlignWallAndBaseDoors = () => {
    if (!activeWall) return;
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === activeWall.id);
    if (!w) return;
    const res = alignWallAndBaseDoorSeams(w, next.walls, next.cornerOwners);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    commitState(next, true);
    showToast(res.message);
  };

  const handleApplyFullBoxFrame = () => {
    if (!activeWall || !activeBox) {
      showToast('ابتدا یک باکس را انتخاب کنید');
      return;
    }
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === activeWall.id);
    const b = w?.boxes.find((x) => x.id === activeBox.id);
    if (!w || !b) return;
    const blocked = getCornerBlockedZonesForWall(w, next.walls, next.cornerOwners);
    const exposure = getBoxSideExposure(b, w, next.walls, next.cornerOwners, blocked);
    const res = applyFullBoxFrame(b, frameWidthCm, exposure);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    commitState(next, true);
    showToast(res.message);
  };

  const handleSelectAllBoxDoors = () => {
    if (!activeBox) {
      showToast('ابتدا یک باکس را انتخاب کنید');
      return;
    }
    const ids = activeBox.doors
      .filter((d) => d.kind !== 'fridge' && d.kind !== 'open')
      .map((d) => d.id);
    if (!ids.length) {
      showToast('دربی در باکس فعال وجود ندارد');
      return;
    }
    handleSetMultiSelection({
      boxIds: [],
      doorIds: ids,
      openingIds: [],
      applianceIds: [],
    });
    showToast(`${ids.length} درب باکس فعال انتخاب شدند`);
  };

  const handleApplyHandlesToDoors = (mode: 'selected' | 'box') => {
    if (!activeWall) return;
    const targetIds =
      mode === 'selected'
        ? project.multiSelection?.doorIds.length
          ? project.multiSelection.doorIds
          : project.selectedDoorId
          ? [project.selectedDoorId]
          : []
        : null;

    if (mode === 'selected' && (!targetIds || !targetIds.length)) {
      showToast('ابتدا یک یا چند درب را انتخاب کنید');
      return;
    }
    if (mode === 'box' && !activeBox) {
      showToast('ابتدا یک باکس را انتخاب کنید');
      return;
    }

    const targetBoxes =
      mode === 'box' && activeBox
        ? [activeBox]
        : project.walls.flatMap((w) =>
            w.boxes.filter((b) => b.doors.some((d) => targetIds?.includes(d.id)))
          );
    const hasCncTarget = targetBoxes.some((b) =>
      b.doors.some(
        (d) => (!targetIds || targetIds.includes(d.id)) && d.doorStyle === 'cnc'
      )
    );

    const run = () => {
      const next = cloneProject(project);
      let applied = 0;
      let highlighted = false;

      if (applyAll) {
        for (const w of next.walls) for (const b of w.boxes) {
          if (b.type === 'fridge') continue;
          const blocked = getCornerBlockedZonesForWall(w, next.walls, next.cornerOwners);
          applied += applyHandlesToBoxDoors(b, null, handleStyle, handleOrient, undefined, blocked);
        }
      } else if (mode === 'selected' && targetIds) {
        for (const w of next.walls) {
          const blocked = getCornerBlockedZonesForWall(w, next.walls, next.cornerOwners);
          for (const b of w.boxes) {
            if (!b.doors.some((d) => targetIds.includes(d.id))) continue;
            const autoRes = autoUnitizeBoxForHandles(b, blocked);
            if (autoRes.addedDividers.length > 0 && !highlighted) {
              triggerAutoUnitHighlight(b.id);
              highlighted = true;
            }
            applied += applyHandlesToBoxDoors(b, targetIds, handleStyle, handleOrient, undefined, blocked);
          }
        }
      } else {
        const w = next.walls.find((x) => x.id === activeWall.id);
        const b = w?.boxes.find((x) => x.id === activeBox?.id);
        if (!w || !b) return;
        const blocked = getCornerBlockedZonesForWall(w, next.walls, next.cornerOwners);
        const autoRes = autoUnitizeBoxForHandles(b, blocked);
        if (autoRes.addedDividers.length > 0) {
          triggerAutoUnitHighlight(b.id);
        }
        applied = applyHandlesToBoxDoors(b, null, handleStyle, handleOrient, undefined, blocked);
      }

      if (applied === 0) {
        showToast('درب فعالی برای نصب دستگیره یافت نشد');
        return;
      }
      commitState(next, true);
      showToast(`${applied} دستگیره روی درب‌ها نصب شد`);
    };

    if (handleStyle === 'hidden' && (project.designStyle === 'neoclassic' || hasCncTarget)) {
      setHiddenHandleWarnModal({ onConfirm: run });
      return;
    }
    run();
  };

  const canMirrorFront = Boolean(
    project.selectedHandleId || project.selectedDoorId || project.multiSelection?.doorIds.length ||
    project.multiSelection?.boxIds.length || (!project.selectedApplianceId && activeBox?.doors.length)
  );

  const handleMirrorBox = () => {
    const current = getProject();
    const next = cloneProject(current);
    const selected = current.multiSelection;
    const doorIds = new Set(selected?.doorIds ?? []);
    const boxIds = new Set(selected?.boxIds ?? []);
    if (current.selectedDoorId) doorIds.add(current.selectedDoorId);
    if (!doorIds.size && !boxIds.size && !current.selectedHandleId && current.activeBoxId) {
      boxIds.add(current.activeBoxId);
    }
    let changed = false;
    for (const wall of next.walls) for (const box of wall.boxes) {
      const selectedHandle = box.handles.find(handle => handle.id === current.selectedHandleId);
      for (const door of box.doors) {
        if (!doorIds.has(door.id) && !boxIds.has(box.id) && selectedHandle?.doorId !== door.id) continue;
        const handles = box.handles.filter(handle => handle.doorId === door.id);
        if (door.kind === 'door' && door.hardwareKind !== 'pantry-pullout') {
          const fallback = handles[0] && handles[0].xRatio <= 0.35 ? 'right' : 'left';
          door.hingeSide = (door.hingeSide ?? fallback) === 'left' ? 'right' : 'left';
          changed = true;
        }
        for (const handle of handles) {
          handle.xRatio = +(1 - handle.xRatio).toFixed(4);
          changed = true;
        }
      }
    }
    if (!changed) return;
    commitState(next, true);
    showToast('سمت لولا و دستگیره قرینه شد');
  };

  const handleAlignBox = (pos: 'left' | 'center' | 'right') => {
    const next = cloneProject(project);
    const ids = project.multiSelection?.doorIds.length
      ? project.multiSelection.doorIds
      : project.selectedDoorId ? [project.selectedDoorId] : [];
    // Door selection comes first: do NOT move the whole box when a door
    // within it is selected. Unselected doors remain in their original place.
    if (ids.length > 0) {
      let changed = 0;
      let message = '';
      for (const wall of next.walls) for (const box of wall.boxes) {
        const inBox = ids.filter(id => box.doors.some(door => door.id === id));
        if (!inBox.length) continue;
        const result = alignSelectedDoorsInBox(box, inBox, pos);
        if (result.ok) changed++;
        message = result.message;
      }
      if (changed) commitState(next, true);
      showToast(message || 'درب انتخاب‌شده پیدا نشد');
      return;
    }

    // Keep existing gas/sink/hood/corner solver: position of the selection
    // is measured against its parent cabinet front, not the wall midpoint.
    const appIds = project.multiSelection?.applianceIds.length
      ? project.multiSelection.applianceIds
      : project.selectedApplianceId ? [project.selectedApplianceId] : [];
    if (appIds.length) {
      let count = 0;
      let message = '';
      for (const appId of appIds) {
        const wall = next.walls.find(w => w.appliances.some(a => a.id === appId));
        if (!wall) continue;
        const result = alignApplianceOnBoxFront(wall, next.walls, appId, pos, next.cornerOwners);
        if (result.ok) count++;
        message = result.message;
      }
      if (count) commitState(next, true);
      showToast(message || 'تجهیز انتخاب‌شده پیدا نشد');
      return;
    }

    // Structural unit boundaries are not a free-moving door/appliance.
    // Do not accidentally move the entire parent cabinet when a unit is
    // selected. This protects the cabinetry/dividers until a safe unit
    // translation rule is explicitly requested.
    if (project.selectedUnit && !project.multiSelection?.boxIds.length) {
      showToast('یونیت ساختاری انتخاب شده است؛ برای تراز، درب، کشو، تجهیز یا باکس را انتخاب کنید');
      return;
    }
    const boxes = project.multiSelection?.boxIds.length
      ? project.multiSelection.boxIds
      : project.activeBoxId ? [project.activeBoxId] : [];
    let count = 0;
    for (const id of boxes) {
      const wall = next.walls.find(w => w.boxes.some(b => b.id === id));
      const box = wall?.boxes.find(b => b.id === id);
      if (!wall || !box) continue;
      const range = getFreeMoveRangeForBox(wall, next.walls, box, next.cornerOwners);
      const clamp = (x: number) => Math.max(range.minX, Math.min(range.maxX, x));
      const left = clamp(Number.isFinite(range.minX) ? range.minX : 0);
      const right = clamp(Number.isFinite(range.maxX) ? range.maxX : wall.length - box.width);
      const target = pos === 'left' ? left : pos === 'right' ? right : (left + right) / 2;
      if (Math.abs(box.offsetX - target) < .1) continue;
      moveBoxHierarchically(wall, next.walls, box.id, target, next.cornerOwners);
      count++;
    }
    if (count) commitState(next, true);
    showToast(count ? 'آیتم‌های انتخابی تا محدوده آزاد جابه‌جا شدند'
      : 'آیتمی انتخاب نشده یا فضای آزاد دیگری وجود ندارد');
  };

  const handleDeleteSelectedBox = useCallback(() => {
    if (!activeBox) return;
    const deletedId = activeBox.id;
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === next.activeWallId) || next.walls[0];
    if (!w) return;
    deleteBoxHierarchically(w, deletedId);
    if (next.activeBoxId === deletedId || !w.boxes.some((b) => b.id === next.activeBoxId)) {
      next.activeBoxId = null;
      next.selectedDoorId = null;
      next.selectedShelfId = null;
      next.selectedHandleId = null;
    }
    if (
      next.selectedApplianceId &&
      !w.appliances.some((a) => a.id === next.selectedApplianceId)
    ) {
      next.selectedApplianceId = null;
    }
    commitState(next, true);
    showToast('باکس و زیرمجموعه‌های متصل حذف شدند');
  }, [activeBox, project, commitState, showToast]);

  const handleMoveWallNode = (refs: WallNodeRef[], x: number, y: number, commit: boolean) => {
    const base = dragCheckpointRef.current || getProject();
    const resolvePoint = (px: number, _row: boolean, py = y) => {
      const next = cloneProject(base);
      return moveSmartWallNode(next.walls, refs, px, py, true) ? next : null;
    };
    const next = resolvePoint(x, false);
    if (!next) {
      if (commit) { commitState(base,false,base); showToast('این اندازه برای دیوار یا متعلقاتش جا نمی‌گذارد'); }
      return;
    }
    commitState(next, commit, base);
  };

  const handleMoveWall = useCallback((
    wallId: string, dx: number, dy: number, component: boolean, commit: boolean, _sessionId?: string
  ) => {
    const base = dragCheckpointRef.current || getProject();
    if(base.walls.find(w=>w.id===wallId)?.island){if(commit)showToast('برای حرکت جزیره از کنترل‌های گروه جزیره استفاده کنید');return;}
    const resolveWall = (x: number, _row: boolean, y = dy) => {
      const next = cloneProject(base);
      return moveConnectedWall(next.walls, wallId, x, y, component, true) ? next : null;
    };
    const next = resolveWall(dx, false);
    if (!next) {
      if (commit) { commitState(base,false,base); showToast('جابه‌جایی برای دیوار متصل یا متعلقاتش جا نمی‌گذارد'); }
      return;
    }
    commitState(next, commit, base);
  }, [commitState, getProject, showToast]);

  const handleMoveBox = useCallback((
    wallId: string, boxId: string, desiredOffsetX: number, commit: boolean, _sessionId?: string
  ) => {
    const base=dragCheckpointRef.current || getProject();
    const next = cloneProject(base);
    const wall = next.walls.find(w => w.id === wallId);
    if (wall && moveBoxHierarchically(wall, next.walls, boxId, desiredOffsetX, next.cornerOwners,{columns:next.columns})) commitState(next, commit, base);
  }, [getProject, commitState]);

  const handleMoveAppliance = useCallback((
    wallId: string, appId: string, desiredOffsetX: number, commit: boolean, _sessionId?: string
  ) => {
    const base=dragCheckpointRef.current || getProject();
    const next = cloneProject(base);
    const wall = next.walls.find(w => w.id === wallId);
    if (wall && moveApplianceHierarchically(wall, next.walls, appId, desiredOffsetX, next.cornerOwners, { refitAdjacentDoors: true })) {
      const current=getProject();
      const live=current.walls.find(w=>w.id===wallId)?.appliances.find(a=>a.id===appId);
      const moved=wall.appliances.find(a=>a.id===appId);
      if(live&&moved&&live.offsetX===moved.offsetX&&live.boxId===moved.boxId){if(commit)commitState(current,true);return;}
      commitState(next, commit, base);
    }
  }, [getProject, commitState]);

  const executeDeleteWall = useCallback(
    (wallId: string) => {
      const next = cloneProject(project);
      next.walls = next.walls.filter((w) => w.id !== wallId);
      if (next.activeWallId === wallId) {
        next.activeWallId = next.walls[0]?.id ?? null;
        next.activeBoxId = next.walls[0]?.boxes[0]?.id ?? null;
        next.selectedDoorId = null;
        next.selectedOpeningId = null;
        next.selectedApplianceId = null;
        next.selectedShelfId = null;
        next.selectedHandleId = null;
        next.selectedFrameId = null;
        next.selectedUnitDivider = null;
        next.selectedUnit = null;
      }
      commitState(next, true);
      showToast('دیوار حذف شد');
    },
    [project, commitState, showToast]
  );

  const handleDeleteWall = useCallback(
    (wallId: string) => {
      const w = project.walls.find((x) => x.id === wallId);
      if (!w) return;
      const hasContent =
        w.boxes.length > 0 || w.appliances.length > 0 || (w.openings?.length || 0) > 0;
      if (hasContent) {
        setConfirmModal({
          title: `حذف دیوار «${w.name}»؟`,
          message: `این دیوار دارای ${w.boxes.length} باکس${
            w.appliances.length ? ` و ${w.appliances.length} تجهیز` : ''
          } است. برای جلوگیری از پاک‌شدن ناخواسته، حذف دیوار را تأیید کنید.`,
          confirmLabel: 'بله، دیوار و باکس‌ها حذف شوند',
          danger: true,
          onConfirm: () => executeDeleteWall(wallId),
        });
        return;
      }
      executeDeleteWall(wallId);
    },
    [project.walls, executeDeleteWall]
  );

  const handleOptimizeAppliances = () => {
    if (!activeWall || !activeBox) return;
    const next = cloneProject(project);
    const w = next.walls.find((x) => x.id === activeWall.id);
    const b = w?.boxes.find((x) => x.id === activeBox.id);
    if (!w || !b) return;
    const res = optimizeBoxWithAppliances(w, next.walls, b, next.cornerOwners);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    commitState(next, true);
    showToast(res.message);
  };

  const handleSetMultiSelection = useCallback((m?: MultiSelection) => {
    setProject((p) => ({ ...p, multiSelection: m }));
  }, []);

  const handleSetSelectionMode = useCallback(
    (mode: SelectionMode) => {
      const apply=()=>{
      setSelectionMode(mode);
      if (mode === 'add') {
        if (tool !== 'select' && tool !== 'handle' && tool !== 'door-style') {
          setTool('select');
        }
        setProject((prev) => {
          const existing = prev.multiSelection;
          const hasMulti =
            existing &&
            existing.boxIds.length +
              existing.doorIds.length +
              existing.openingIds.length +
              existing.applianceIds.length >
              0;
          if (hasMulti) return prev;
          const seed: MultiSelection = {
            boxIds: !prev.selectedDoorId && prev.activeBoxId ? [prev.activeBoxId] : [],
            doorIds: prev.selectedDoorId ? [prev.selectedDoorId] : [],
            openingIds: prev.selectedOpeningId ? [prev.selectedOpeningId] : [],
            applianceIds: prev.selectedApplianceId ? [prev.selectedApplianceId] : [],
          };
          const total =
            seed.boxIds.length + seed.doorIds.length + seed.openingIds.length + seed.applianceIds.length;
          return total > 0 ? { ...prev, multiSelection: seed } : prev;
        });
        showToast('حالت انتخاب جمعی (+): با کلیک به انتخاب‌ها اضافه می‌شود');
      } else if (mode === 'subtract') {
        if (tool !== 'select' && tool !== 'handle' && tool !== 'door-style') {
          setTool('select');
        }
        showToast('حالت کم کردن (−): با کلیک از انتخاب‌ها کم می‌شود');
      } else {
        showToast('حالت انتخاب تکی (●)');
      }
      }; if(mode!=='single'&&tool!=='select')requestTransition(apply);else apply();
    },
    [tool, showToast,requestTransition]
  );

  const handleApplyFinish = useCallback(
    (
      target: 'box' | 'all-cabinets' | 'backsplash' | 'countertop',
      wallId?: string,
      boxId?: string,
      overrideId?: string,
      doorId?: string,
    ) => {
      const next = cloneProject(getProject());
      if (target === 'backsplash') {
        const bsId = (overrideId as BacksplashFinishId) || backsplashBrush;
        next.backsplashFinish = bsId;
        commitState(next, true);
        showToast(`کاشی بین‌کابینتی: ${BACKSPLASH_FINISHES[bsId].label}`);
        return;
      }
      if (target === 'countertop') {
        const ctId = (overrideId as CountertopFinishId) || countertopBrush;
        next.countertopFinish = ctId;
        commitState(next, true);
        showToast(`صفحه کابینت: ${COUNTERTOP_FINISHES[ctId].label}`);
        return;
      }
      const cabId = (overrideId as CabinetFinishId) || cabinetFinishBrush;
      if (target === 'all-cabinets' || applyAll) {
        next.cabinetFinish = cabId;
        for (const w of next.walls) {
          for (const b of w.boxes) {
            delete b.finish;
            for (const door of b.doors) {delete door.finish;for(const leaf of Object.values(door.frontLeafSettings??{}))delete leaf.finish;}
          }
        }
        commitState(next, true);
        showToast(`رنگ کل کابینت‌ها به ${CABINET_FINISHES[cabId].label} تغییر یافت`);
        return;
      }
      const targetWall =
        (wallId ? next.walls.find((w) => w.id === wallId) : undefined) ||
        next.walls.find((w) => w.id === next.activeWallId) ||
        next.walls[0];
      const targetBoxId = boxId || next.activeBoxId;
      if (!targetWall || !targetBoxId) {
        next.cabinetFinish = cabId;
        commitState(next, true);
        showToast(`رنگ پیش‌فرض کابینت‌ها: ${CABINET_FINISHES[cabId].label}`);
        return;
      }
      const box = targetWall.boxes.find((b) => b.id === targetBoxId);
      if (!box || box.type === 'fridge') return;
      if (doorId) {
        const hit=findPhysicalFront(box,targetWall,doorId);
        if(!hit||hit.panel.door.kind==='fridge'||hit.panel.door.finish===cabId)return;
        updateFrontSettings(box,hit.parent,hit.panel.door,{finish:cabId});
      } else {
        box.finish = cabId;
        delete box.color;
        delete box.texture;
        for (const door of box.doors) {delete door.finish;for(const leaf of Object.values(door.frontLeafSettings??{}))delete leaf.finish;}
      }
      next.activeWallId = targetWall.id;
      commitState(next, true);
      showToast(`رنگ باکس «${box.name}»: ${CABINET_FINISHES[cabId].label}`);
    },
    [getProject, cabinetFinishBrush, backsplashBrush, countertopBrush, commitState, showToast, applyAll]
  );

  const handleBulkDelete = useCallback(() => {
    const ms = project.multiSelection;
    if (!ms) return;
    const total = ms.boxIds.length + ms.doorIds.length + ms.openingIds.length + ms.applianceIds.length;
    if (total === 0) return;

    const next = cloneProject(project);
    const boxSet = new Set(ms.boxIds);
    const doorSet = new Set(ms.doorIds);
    const opSet = new Set(ms.openingIds);
    const appSet = new Set(ms.applianceIds);

    for (const w of next.walls) {
      for (const bid of ms.boxIds) {
        if (w.boxes.some((b) => b.id === bid)) deleteBoxHierarchically(w, bid);
      }
      for (const b of w.boxes) {
        for (const dId of ms.doorIds) {
          if (b.doors.some((d) => d.id === dId)) {
            eraseDoorWithRule(b, dId);
          }
        }
        b.doors = b.doors.filter((d) => !doorSet.has(d.id));
      }
      w.openings = (w.openings || []).filter((o) => !opSet.has(o.id));
      for (const aId of ms.applianceIds) {
        if (w.appliances.some((a) => a.id === aId)) deleteApplianceHierarchically(w, aId);
      }
    }

    if (next.activeBoxId && boxSet.has(next.activeBoxId)) {
      next.activeBoxId = null;
      next.selectedDoorId = null;
      next.selectedShelfId = null;
      next.selectedHandleId = null;
      next.selectedFrameId = null;
    }
    if (next.selectedOpeningId && opSet.has(next.selectedOpeningId)) {
      next.selectedOpeningId = null;
    }
    if (next.selectedApplianceId && appSet.has(next.selectedApplianceId)) {
      next.selectedApplianceId = null;
    }
    next.multiSelection = undefined;
    commitState(next, true);
    showToast('موارد انتخاب‌شده با هم حذف شدند');
  }, [project, commitState, showToast]);

  const handleBulkSetDoorKind = (kind: DoorKind, ratios: number[] = []) => {
    const ms = project.multiSelection;
    if (!ms || !ms.doorIds.length) return;
    const doorSet = new Set(ms.doorIds);
    const next = cloneProject(project);
    for (const w of next.walls) {
      for (const b of w.boxes) {
        for (const d of b.doors) {
          if (doorSet.has(d.id) && d.kind !== 'fridge') {
            d.kind = kind;
            d.drawerRatios = [...ratios];
            b.handles = b.handles.filter((h) => h.doorId !== d.id);
          }
        }
      }
    }
    commitState(next, true);
    showToast('نوع درب‌های انتخاب‌شده به‌صورت گروهی تغییر یافت');
  };

  const handleBulkEqualizeDoors = () => {
    const ms = project.multiSelection;
    if (!ms) return;
    const next = cloneProject(project);
    const doorSet = new Set(ms.doorIds);
    const boxSet = new Set(ms.boxIds);
    let count = 0;
    for (const w of next.walls) {
      const blocked = getCornerBlockedZonesForWall(w, next.walls, next.cornerOwners);
      for (const b of w.boxes) {
        if (boxSet.has(b.id) || b.doors.some((d) => doorSet.has(d.id))) {
          const res = equalizeVerticalDoorsInBox(b, blocked, w, next.walls, next.cornerOwners);
          if (res.ok) count++;
        }
      }
    }
    if (count > 0) {
      commitState(next, true);
      showToast('درب‌های باکس‌های انتخاب‌شده مساوی‌سازی شدند');
    }
  };

  const canEqualizeVertical = useMemo(() => {
    const ids = project.multiSelection?.doorIds || [];
    return project.walls.some(w => w.boxes.some(b =>
      b.doors.filter(d => ids.includes(d.id) && d.kind === 'door').length >= 2
    ));
  }, [project.multiSelection, project.walls]);
  const canEqualizeHorizontal = useMemo(() => {
    const ids = project.multiSelection?.doorIds || [];
    return project.walls.some(w => w.boxes.some(b =>
      b.doors.filter(d => ids.includes(d.id) && d.kind === 'drawer').length >= 2
    ));
  }, [project.multiSelection, project.walls]);

  const selectedDiningItem = project.diningSets?.find(item => item.id === project.selectedDiningId);
  const selectedDiningSeats = selectedDiningItem && selectedDiningItem.kind !== 'tv' ? selectedDiningItem.seats : undefined;
  const upperLightBoxes = project.walls.flatMap(w => w.boxes).filter(b => b.type === 'wall' || b.type === 'wall-deep');
  const selectedUppers = upperLightBoxes.filter(b => b.id === project.activeBoxId || project.multiSelection?.boxIds.includes(b.id));
  const selectedLightBoxes = selectedUppers;
  const lightsOn = getKitchenCabinetLightMode(project) !== 'off';
  const toggleLightBoxes = (boxIds: string[]) => {
    const ids = new Set(boxIds);
    if (!ids.size) return;
    const mode = getKitchenCabinetLightMode(project) === 'off' ? 'linear' : 'off';
    commitState(prev => ({ ...prev,
      settings: { ...(prev.settings ?? DEFAULT_PROJECT_SETTINGS), underCabinetLightMode: mode },
      walls: prev.walls.map(wall => ({ ...wall, boxes: wall.boxes.map(box =>
        (box.type === 'wall' || box.type === 'wall-deep')
          ? { ...box, lighting: { ...getCabinetLighting(box), mode }, underCabinetLight: mode === 'linear' } : box) })),
    }), true);
  };
  const toggleUnderCabinetLight = () => toggleLightBoxes(upperLightBoxes.map(box => box.id));

  const hasAnySelection = Boolean(
    project.selectedDiningId ||
    (project.multiSelection &&
      project.multiSelection.boxIds.length +
        project.multiSelection.doorIds.length +
        project.multiSelection.openingIds.length +
        project.multiSelection.applianceIds.length >
        0) ||
      project.selectedUnitDivider ||
      project.selectedFrameId ||
      project.selectedShelfId ||
      project.selectedHandleId ||
      selectedColumn ||
      selectedAppliance ||
      selectedOpening ||
      selectedDoor ||
      activeBox ||
      activeWall
  );

  const handleZoomToSelected = useCallback(() => {
    if (!hasAnySelection) {
      showToast('ابتدا یک باکس، درب، تجهیز یا ستون را انتخاب کنید');
      return;
    }
    if (viewMode === '2d') {
      fitWallToView(activeWall);
      return;
    }
    setZoomSelectedSeq((n) => n + 1);
  }, [hasAnySelection, viewMode, fitWallToView, activeWall, showToast]);

  const handleCopySelection = useCallback(() => {
    const dining = project.diningSets?.find(d => d.id === project.selectedDiningId);
    if (dining) {
      const copy = { ...dining, id: uid('dining'), xCm: dining.xCm + 25, yCm: dining.yCm + 25 };
      commitState(prev => ({ ...prev, diningSets: [...(prev.diningSets ?? []), copy], selectedDiningId: copy.id }), true);
      return;
    }
    const result=copySelection(project);
    if(result.next)commitState(result.next,true);
    showToast(result.message);
  },[project,commitState,showToast]);

  const handleDeleteCurrentSelection = useCallback(() => {
    if (project.selectedDiningId) {
      deleteDining(project.selectedDiningId);
      return true;
    }
    const ms = project.multiSelection;
    const hasMulti =
      ms &&
      ms.boxIds.length + ms.doorIds.length + ms.openingIds.length + ms.applianceIds.length > 0;

    if (hasMulti) {
      handleBulkDelete();
      return true;
    }
    if (selectedColumn) {
      handleDeleteSelectedColumn();
      return true;
    }
    if (project.selectedUnitDivider) {
      handleDeleteSelectedUnitDivider();
      return true;
    }
    if (project.selectedFrameId) {
      handleDeleteSelectedFrame();
      return true;
    }
    if (project.selectedShelfId) {
      handleDeleteSelectedShelf();
      return true;
    }
    if (project.selectedHandleId) {
      handleDeleteSelectedHandle();
      return true;
    }
    if (activeWall && selectedAppliance) {
      handleDeleteSelectedAppliance();
      return true;
    }
    if (activeWall && project.selectedOpeningId) {
      handleDeleteOpening(activeWall.id, project.selectedOpeningId);
      return true;
    }
    if (activeWall && activeBox && selectedDoor) {
      const next = cloneProject(project);
      const w = next.walls.find((x) => x.id === activeWall.id);
      const b = w?.boxes.find((x) => x.id === activeBox.id);
      if (w && b) {
        const msg = eraseDoorWithRule(b, selectedDoor.id);
        next.selectedDoorId = null;
        commitState(next, true);
        showToast(msg || 'درب حذف شد');
        return true;
      }
    }
    if (activeBox) {
      handleDeleteSelectedBox();
      return true;
    }
    if (activeWall) {
      handleDeleteWall(activeWall.id);
      return true;
    }
    return false;
  }, [
    project,
    selectedColumn,
    activeWall,
    activeBox,
    selectedDoor,
    selectedAppliance,
    handleBulkDelete,
    handleDeleteSelectedColumn,
    handleDeleteSelectedUnitDivider,
    handleDeleteSelectedFrame,
    handleDeleteSelectedShelf,
    handleDeleteSelectedHandle,
    handleDeleteSelectedAppliance,
    handleDeleteOpening,
    handleDeleteSelectedBox,
    handleDeleteWall,
    deleteDining,
    commitState,
    showToast,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (workshop) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleCopySelection();
      } else if (e.key.toLowerCase() === 'z' && !e.ctrlKey && !e.metaKey && viewMode === '3d') {
        e.preventDefault();
        handleZoomToSelected();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (handleDeleteCurrentSelection()) {
          e.preventDefault();
        }
      } else if (tool === 'move' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && activeWall && selectedAppliance) {
        e.preventDefault();
        const step = e.key === 'ArrowRight' ? 5 : -5;
        handleMoveAppliance(activeWall.id, selectedAppliance.id, selectedAppliance.offsetX + step, true);
      } else if (e.key === 'Escape' && tool !== 'select') {
        e.preventDefault();
        handleExitToSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    workshop,
    handleDeleteCurrentSelection,
    handleCopySelection,
    handleZoomToSelected,
    handleExitToSelect,
    handleMoveAppliance,
    activeWall,
    selectedAppliance,
    tool,
    viewMode,
  ]);

  const closeSceneSettings = () => {
    setPreviewHdrRotation(null);
    setSettingsOpen(false);
  };

  const applySettings = (source:ProjectState,nextSettings: ProjectSettings, applyToExisting: boolean, lights: Record<string, CabinetLighting>, ovens: Record<string, boolean>) => {
    const next = cloneProject(source);
    next.settings = nextSettings;
    next.walls.forEach(wall => wall.appliances.forEach(app => {
      if (ovens[app.id] !== undefined) app.ovenLightOn = ovens[app.id];
    }));
    next.walls.forEach(wall => wall.boxes.forEach(box => {
      if (lights[box.id]) {
        box.lighting = { ...lights[box.id] };
        box.underCabinetLight = box.lighting.mode === 'linear';
      }
    }));
    const previous = source.settings ?? DEFAULT_PROJECT_SETTINGS;
    const resizeWalls = applyToExisting && nextSettings.wallHeightCm !== previous.wallHeightCm;
    if (resizeWalls) {
      next.walls.forEach(wall => {
        const cabinetTop = wall.boxes.reduce((top, box) => Math.max(top, box.elevY + box.height), 0);
        wall.height = Math.max(cabinetTop, nextSettings.wallHeightCm);
        (wall.openings || []).forEach(opening => {
          if (opening.kind === 'column') opening.height = wall.height;
          else updateOpeningGeometry(opening, wall, {});
        });
      });
    }
    return next;
  };
  const handleSaveSettings = (nextSettings:ProjectSettings,applyToExisting:boolean,lights:Record<string,CabinetLighting>,ovens:Record<string,boolean>)=>{
    commitState(applySettings(project,nextSettings,applyToExisting,lights,ovens),true);
    closeSceneSettings();
  };

  const hintText = useMemo(() => {
    const map: Record<ToolId, string> = {
      select: 'برای انتخاب روی قطعه کلیک کنید',
      'fill-gap': 'فیل: روی فاصلهٔ خالی در نمای روبه‌رو یا سه‌بعدی کلیک کنید',
      measure: 'خط‌کش: دو لبه را انتخاب کنید. کلیک روی فضای خالی جهت را عوض می‌کند',
      move: 'قطعه یا دستگیرهٔ تغییر اندازه را بکشید. Shift هنگام کشیدن دیوار، کل مجموعهٔ متصل را حرکت می‌دهد.',
      wall: 'رسم دیوار: کلیک و ادامه دهید (راست‌کلیک = لغو و بازگشت به انتخاب)',
      'cab-draw': 'کشیدن کابینت: نوع باکس را انتخاب کرده و روی دیوار بکشید (راست‌کلیک = انتخاب)',
      fridge: 'درج یخچال (+ فریم ۵cm): اسکرول روی دیوار = تغییر مدل | کلیک روی کابینت = برش خودکار فضا',
      sink: `درج ${SINK_MODELS[sinkModel].shortLabel}: اسکرول روی باکس زمینی = تغییر مدل سینک`,
      gas: `درج گاز ${gasWidth}cm (متصل به هود و کشو): اسکرول = تغییر عرض گاز`,
      appliance: `درج ${APPLIANCE_CONFIGS[applianceKind].shortLabel}: نوع تجهیز را از منوی ابزار انتخاب کنید`,
      dining: furnitureKind === 'tv' ? 'ست تلویزیون: محل قرارگیری روی کف را انتخاب کنید'
        : 'میز ناهارخوری: ظرفیت را انتخاب کنید و میز را روی کف قرار دهید',
      opening: `درج ${OPENING_LABELS[openingKind]}: اسکرول روی دیوار = تغییر نوع | کلیک = ثبت`,
      'front-cut': frontCutOrient==='vertical'?'تبدیل پیشانی افقی هوایی به دو در عمودی':'مداد تقسیم افقی: کلیک یا درگ روی نما',
      doors: `درب‌گذاری (${doorTargetWidth}cm): اسکرول روی باکس = الگو / تعداد | کلیک بیرون = چرخش`,
      hardware: `نوع یراق (${HARDWARE_KIND_META[hardwareBrush].label}): اسکرول = تغییر یراق | کلیک روی درب = اعمال`,
      'door-style': `مدل درب (${DOOR_STYLE_META[doorStyleBrush].label}): اسکرول = تغییر مدل | کلیک روی درب = اعمال`,
      finish: `رنگ و متریال (${CABINET_FINISHES[cabinetFinishBrush].shortLabel}): اسکرول روی کابینت/کاشی/صفحه = تغییر | کلیک = اعمال`,
      pencil: `یونیت و طبقه (${shelfOrient === 'vertical' ? 'جداکننده عمودی (اسنپ مرکز ۵۰٪)' : 'طبقه افقی'}): درز دو درب = دیواره یونیت | فضای خالی = طبقه`,
      skeleton: 'یونیت‌بندی و طبقه: اسکرول روی باکس = تعداد طبقه | مرز دو درب = دیواره یونیت',
      frame: `فریم (${frameWidthCm}cm): عرض را از منوی ابزار انتخاب کنید و روی لبهٔ موردنظر رسم کنید`,
      handle: 'دستگیره: کلیک بیرون باکس = چرخش ۹۰° | انتخاب چند درب = نصب گروهی دستگیره',
      eraser: 'پاک‌کن: روی آبجکت یا خط تقسیم بزنید و نوع حذف را از منو انتخاب کنید',
    };
    return map[tool];
  }, [tool, sinkModel, gasWidth, applianceKind, openingKind, doorTargetWidth, frameWidthCm, doorStyleBrush, hardwareBrush, shelfOrient, furnitureKind, frontCutOrient]);

  const handleExportProject = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(activeProjectRecord ? {...activeProjectRecord,state:committedProject} : committedProject, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", "cabinet_design_project.json");
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast('فایل پروژه با موفقیت خروجی گرفته شد');
  };

  const handleImportProject = (jsonText: string) => {
    try {
      const imported = JSON.parse(jsonText) as (SavedProjectRecord & ProjectState) | null;
      const parsed = imported?.state ?? imported;
      if (parsed && Array.isArray(parsed.walls)) {
        const normalized = normalizeProject(parsed);
        dragBaseRef.current = null;
        resetHistory(normalized);
        fitWallToView(normalized.walls[0] || null);
        showToast('پروژه با موفقیت بارگذاری شد');
      } else {
        showToast('فرمت فایل پروژه نامعتبر است');
      }
    } catch {
      showToast('خطا در خواندن فایل پروژه');
    }
  };

  /** Start immersive AR in the SAME user click, before React rerenders the 3D editor.
   * WebXR requires transient user activation: requesting it from an effect or after
   * opening an intermediate page would be rejected by tablet browsers. */
  const beginTrackedFloorScan = useCallback(() => {
    if (!arAvailable) {
      showToast('AR فقط روی گوشی یا تبلت با مرورگر سازگار فعال است؛ نمای سه‌بعدی در دسترس است.');
      return;
    }
    if (floorScanActive) {
      setViewMode('3d');
      setSharedWideMode('normal');
      return;
    }
    setTrackedFloorConfirmed(false);
    setSharedWideMode('normal');
    // Chido's scan UI must appear IMMEDIATELY, including when WebXR cannot
    // start. It is the scan screen itself that reports the actual XR failure.
    // A failed permission request must never silently replace scanning with
    // the ordinary 3D editor (regression from the earlier implementation).
    setViewMode('3d');
    setTool('select');
    setFloorScanActive(true);
    setInitialXrSession(null);
    const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
    if (!xr || typeof xr.requestSession !== 'function') {
      showToast('اسکن کف باز شد؛ این مرورگر WebXR ندارد. برای دوربین واقعی از Chrome اندروید با ARCore استفاده کنید.');
      return;
    }
    try {
      // Call requestSession synchronously within the Welcome/Projects tap:
      // waiting for a React mount loses the user activation needed by WebXR.
      const requested = requestChidoSession(xr, document.body);
      void requested.catch(() => {}); // The scanner displays the actual error.
      setInitialXrSession(requested);
    } catch (error) {
      console.warn('[Kitchyar XR] synchronous session request failed:', error);
      showToast('اسکن کف باز شد، ولی شروع دوربین رد شد. دلیل دقیق داخل پنل اسکن نمایش داده می‌شود.');
    }
  }, [showToast, arAvailable, floorScanActive]);

  const handleSwitchViewMode = useCallback(
    (nextMode: ViewMode) => {
      if (nextMode === 'ar') {
        beginTrackedFloorScan();
        return;
      }
      if (nextMode === '3d' && floorScanActive) {
        setViewMode('3d');
        if (trackedFloorConfirmed) setSharedWideMode('wide');
        return;
      }
      if (nextMode === '2d') {
        const w = project.walls.find((x) => x.id === project.activeWallId) || project.walls[0] || null;
        window.setTimeout(() => fitWallToView(w), 60);
      }
      setViewMode(nextMode);
    },
    [project.walls, project.activeWallId, fitWallToView, beginTrackedFloorScan, floorScanActive, trackedFloorConfirmed]
  );

  const handleLoadRecordIntoEditor = useCallback(
    (rec: SavedProjectRecord, mode: ViewMode, preserveView = false) => {
      const normalized = normalizeProject(rec.state);
      if (preserveView && floorScanActive) normalized.arCalibration = getProject().arCalibration ?? normalized.arCalibration;
      dragBaseRef.current = null;
      setRevisionMenuOpen(false);
      cancelRulerDrag();setActiveRulerId(null);
      setMeasurement(null);
      setActiveProjectId(rec.id);
      persistActiveProjectId(rec.id);
      resetHistory(normalized);
      setHoodKind(normalized.settings?.defaultHoodKind || 'chimney');
      if (!preserveView) {
        if (mode === 'ar') beginTrackedFloorScan();
        else { setFloorScanActive(false); setInitialXrSession(null); }
        setViewMode(mode === 'ar' ? '3d' : mode);
      }
      setScreen('editor');
      setTool('select');
      window.setTimeout(() => fitWallToView(normalized.walls[0] || null), 80);
    },
    [fitWallToView, beginTrackedFloorScan, floorScanActive, getProject, clearRulers]
  );

  const handleCreateAndOpenProject = useCallback(
    (mode: ViewMode, preset?: PresetMode) => {
      setNewProjectDraft({mode, preset, name: '', customer: '', customerPhone: '', address: ''});
    }, []
  );
  const confirmNewProject = () => {
      if (!newProjectDraft) return;
      const {mode,preset,name,customer,customerPhone,address} = newProjectDraft;
      const phone = normalizeCustomerPhone(customerPhone);
      if (!name.trim() || !customer.trim() || (customerPhone.trim() && !phone)) return;
      const rec = createProjectRecord(name.trim(), mode, preset);
      rec.customer = customer.trim();
      rec.customerPhone = phone;
      rec.address = address.trim();
      rec.projectGroupId = rec.id;
      rec.revision = 1;
      setNewProjectDraft(null);
      const updated = [rec, ...projects];
      setProjects(updated);
      saveProjectsList(updated);
      handleLoadRecordIntoEditor(rec, mode);
  };
  const createProjectRevision = (id: string) => {
    setRevisionMenuOpen(false);setRevisionDraft({id,walls:true,equipment:true});
  };
  const confirmRevision = () => {
    if(!revisionDraft)return;
    const {id,walls,equipment}=revisionDraft;
    const source = projects.find(p => p.id === id);
    if (!source) return;
    const liveSource = screen === 'editor' && id === activeProjectId ? {...source, state: getProject()} : source;
    const stayInView = screen === 'editor';
    const mode = stayInView ? viewMode : '2d';
    const rec = createRevisionRecord(liveSource, projects, mode,{walls,equipment});
    setRevisionDraft(null);
    const updated = [rec, ...projects.map(p => p.id === id ? liveSource : p)];
    setProjects(updated);
    saveProjectsList(updated);
    handleLoadRecordIntoEditor(rec, mode, stayInView);
  };
  const revisionModal=revisionDraft&&<div role='dialog' aria-modal='true' aria-label='ریویژن جدید' dir='rtl' className='fixed inset-0 z-[150] bg-black/50 grid place-items-center p-4'><section className='w-full max-w-sm rounded-xl bg-white p-4 space-y-3 shadow-xl'><h2 className='font-bold'>ریویژن جدید</h2><label className='flex gap-2 items-center'><input type='checkbox' checked={revisionDraft.walls} onChange={e=>setRevisionDraft({...revisionDraft,walls:e.target.checked})}/> حفظ دیوارها و طراحی فعلی</label><label className='flex gap-2 items-center'><input type='checkbox' disabled={!revisionDraft.walls} checked={revisionDraft.walls&&revisionDraft.equipment} onChange={e=>setRevisionDraft({...revisionDraft,equipment:e.target.checked})}/> حفظ تجهیزات</label><div className='flex gap-2'><button className='flex-1 border rounded p-2' onClick={()=>setRevisionDraft(null)}>لغو</button><button className='flex-1 bg-indigo-600 text-white rounded p-2 font-bold' onClick={confirmRevision}>ایجاد ریویژن</button></div></section></div>;
  const hasInvalidPhone = Boolean(newProjectDraft &&
    newProjectDraft.customerPhone.trim() && !normalizeCustomerPhone(newProjectDraft.customerPhone));
  const newProjectModal = newProjectDraft && (
    <div dir="rtl" className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
      <form className="max-h-full w-full max-w-sm space-y-3 overflow-auto rounded-xl bg-white p-5 shadow-xl"
        onSubmit={event => { event.preventDefault(); confirmNewProject(); }}>
        <h2 className="font-black">پروژه جدید</h2>
        <label className="block text-sm">
          نام پروژه
          <input required className="block w-full rounded border p-2" value={newProjectDraft.name}
            onChange={event => setNewProjectDraft({...newProjectDraft, name:event.target.value})} />
        </label>
            <label className="block text-sm">
              نام مالک / مشتری
              <input required className="block w-full rounded border p-2" value={newProjectDraft.customer}
                onChange={event => setNewProjectDraft({ ...newProjectDraft, customer: event.target.value })} />
            </label>
            <label className="block text-sm">
              شماره تماس مشتری (اختیاری)
              <input type="tel" inputMode="tel" autoComplete="tel" dir="ltr"
                aria-invalid={hasInvalidPhone}
                aria-describedby={hasInvalidPhone ? 'new-project-phone-error' : undefined}
                className="block w-full rounded border p-2" value={newProjectDraft.customerPhone}
                onChange={event => setNewProjectDraft({ ...newProjectDraft, customerPhone: event.target.value })} />
            </label>
            {hasInvalidPhone && <p id="new-project-phone-error" className="text-sm text-red-700">شماره تماس معتبر وارد کنید.</p>}
            <label className="block text-sm">
              آدرس
              <textarea className="block w-full rounded border p-2" value={newProjectDraft.address}
                onChange={event => setNewProjectDraft({ ...newProjectDraft, address: event.target.value })} />
            </label>
        <div className="flex gap-2">
          <button type="submit" disabled={hasInvalidPhone}
            className="flex-1 rounded bg-indigo-600 p-2 text-white disabled:opacity-50">ایجاد</button>
          <button type="button" className="flex-1 rounded border p-2" onClick={() => setNewProjectDraft(null)}>لغو</button>
        </div>
      </form>
    </div>
  );

  const handleApplyStylePreset = useCallback(
    (preset: KitchenStylePreset, applyCabinetModel: boolean) => {
      // A kitchen style is a whole-room recipe, independent of the color brush scope.
      const applied = applyKitchenStylePreset(project, preset, applyCabinetModel);
      if (!applied) return;
      commitState(applied.next, true, applied.next);
      if (applyCabinetModel) setHoodKind(preset.defaultHoodKind);
      setStyleGalleryOpen(false);
      showToast(`استایل «${preset.title}» روی پروژه اعمال شد`);
    },
    [project, commitState, showToast]
  );

  const smartEquipmentLabels: Record<SmartEquipment,string>={fridge:'یخچال',sink:'سینک',gas:'گاز',washing:'ماشین لباسشویی',dishwasher:'ماشین ظرفشویی','builtin-oven':'فر توکار',microwave:'مایکروفر توکار'};
  const existingEquipment=(kind:SmartEquipment)=>kind==='fridge'?project.walls.some(w=>w.boxes.some(b=>b.type==='fridge')):project.walls.some(w=>w.appliances.some(e=>e.kind===kind));
  const openSmartDesign=()=>requestTransition(()=>{
    if(!project.walls.length){showToast('ابتدا حداقل یک دیوار یا کابینت رسم کنید');return;}
    const hasEquipment=Object.keys(smartEquipmentLabels).some(k=>existingEquipment(k as SmartEquipment));
    setSmartModels({});setSmartModelPicker(null);setSmartModelConflict('');
    setSmartEquipment(hasEquipment?[]:recommendedSmartEquipment(project));
    setSmartStyle(KITCHEN_STYLE_PRESETS.find(s=>s.id===project.kitchenStylePresetId)??null);
    setSmartStylePicker(false);setSmartUpperMode('style');setSmartPins({});setSmartDetails({mode:'reference',region:project.kitchenRegion??defaultKitchenRegion(project),decor:referenceDetails(KITCHEN_STYLE_PRESETS.find(s=>s.id===project.kitchenStylePresetId)).decor});
  });
  const smartUpperOptions={upperToCeiling:smartUpperMode==='ceiling',upperHeightCm:smartUpperMode==='70'?70:smartUpperMode==='90'?90:undefined};
  const smartApplianceOptions={
    fridgeModel:smartModels.fridge??fridgeModel,fridgeHasFrame,
    sinkModel:smartModels.sink??sinkModel,requireSinkModel:!!smartModels.sink,
    cooktopModel:smartModels.gas,gasWidth:smartModels.gas?COOKTOP_WIDTH_CM[smartModels.gas]:gasWidth,
  };
  const pickSmartModel=<K extends 'fridge'|'sink'|'gas',>(kind:K,model:NonNullable<typeof smartModels[K]>)=>{
    setSmartModels(prev=>({...prev,[kind]:model}));
    setSmartEquipment(prev=>prev&&!prev.includes(kind)?[...prev,kind]:prev);
    setSmartModelPicker(null);setSmartModelConflict('');
  };
  const handleSmartDesign=(equipment:SmartEquipment[])=>{
    const source=getProject();
    const res=applySmartKitchenDesign(source,{equipment,compactFallback:true,...smartApplianceOptions,
      stylePreset:smartStyle??undefined,pins:smartPins,details:smartDetails,...smartUpperOptions});
    const appliances=res.next.walls.flatMap(w=>w.appliances);
    const missingExplicit=(['fridge','sink','gas'] as const).filter(kind=>{
      if(!smartModels[kind]||!equipment.includes(kind))return false;
      if(kind==='fridge')return !res.next.walls.some(w=>w.boxes.some(b=>b.type==='fridge'&&b.fridgeModel===smartModels.fridge));
      if(kind==='sink')return !appliances.some(a=>a.kind==='sink'&&a.sinkModel===smartModels.sink);
      return !appliances.some(a=>a.kind==='gas'&&a.cooktopModel===smartModels.gas);
    });
    if(missingExplicit.length){
      setSmartModelConflict('برای مدل انتخابی '+missingExplicit.map(kind=>smartEquipmentLabels[kind]).join('، ')+' فضای معتبر پیدا نشد. مدل یا موقعیت را تغییر دهید، یا پیشنهاد خودکار را انتخاب کنید.');
      return;
    }
    setSmartEquipment(null);
    if(smartStyle)setHoodKind(smartStyle.defaultHoodKind);
    if(res.changed){
      if(res.firstWallId)res.next.activeWallId=res.firstWallId;
      if(res.firstBoxId)res.next.activeBoxId=res.firstBoxId;
      commitState(res.next,true,smartStyle?res.next:source);
      // The explicit smart-design confirmation is a separate completed action.
      confirmDraft();
    }
    const messages:string[]=[];
    const apps=res.next.walls.flatMap(w=>w.appliances);
    for(const old of source.walls.flatMap(w=>w.appliances).filter(a=>a.smartGenerated&&(a.kind==='washing'||a.kind==='dishwasher'))){if(!apps.some(a=>a.id===old.id))messages.push('برای '+smartEquipmentLabels[old.kind]+' فضای امن کنار سینک پیدا نشد؛ تجهیز خودکار حذف شد.');}
    for(const k of equipment){
      const placed=k==='fridge'?res.next.walls.some(w=>w.boxes.some(b=>b.type==='fridge')):apps.some(a=>a.kind===k);
      if(!placed)messages.push('فضای مناسب برای '+smartEquipmentLabels[k]+' پیدا نشد.');
    }
    const gas=apps.find(a=>a.kind==='gas'&&a.smartGenerated),sink=apps.find(a=>a.kind==='sink'&&a.smartGenerated);
    if(equipment.includes('gas')&&gas&&gas.width<smartApplianceOptions.gasWidth-.1)messages.push('گاز کوچک‌تر '+gas.width+' سانتی‌متری در طرح قرار گرفت.');
    if(equipment.includes('sink')&&sink&&sink.sinkModel==='steel-1'&&smartApplianceOptions.sinkModel!=='steel-1')messages.push('سینک تک‌لگن ۶۰ سانتی‌متری در طرح قرار گرفت.');
    if(res.summary.includes(' — '))messages.push(res.summary.split(' — ').slice(1).join(' — '));
    if(messages.length)setSmartReport([...new Set(messages)]);
    showToast(res.summary);
  };

  const handleSmartUnitize = useCallback(
    (scope: 'box' | 'all' = activeBox ? 'box' : 'all') => {
      if (project.walls.length === 0) {
        showToast('ابتدا حداقل یک دیوار یا کابینت رسم کنید');
        return;
      }
      const next = cloneProject(project);
      let totalDivs = 0;
      let totalPantries = 0;
      let totalPairs = 0;
      let touchedBoxes = 0;
      let firstHighlightBoxId: string | null = null;

      for (const w of next.walls) {
        const blocked = getCornerBlockedZonesForWall(w, next.walls, next.cornerOwners);
        for (const b of w.boxes) {
          if (scope === 'box' && activeBox && b.id !== activeBox.id) continue;
          if (b.type === 'fridge' || b.doors.length === 0) continue;
          const res = optimizeBoxUnitsSmart(b, w, next.walls, blocked);
          touchedBoxes++;
          totalDivs += res.addedDividers;
          totalPantries += res.pantryCount;
          totalPairs += res.pairedUnits;
          if (!firstHighlightBoxId) firstHighlightBoxId = b.id;
        }
      }

      if (touchedBoxes === 0) {
        showToast('باکس دارای درب برای یونیت‌بندی یافت نشد');
        return;
      }
      commitState(next, true);
      if (firstHighlightBoxId) triggerAutoUnitHighlight(firstHighlightBoxId);
      const parts: string[] = [];
      if (totalPairs > 0) parts.push(`${totalPairs} یونیت جفت`);
      if (totalPantries > 0) parts.push(`${totalPantries} سوپری کشویی`);
      if (totalDivs > 0) parts.push(`${totalDivs} جداکننده`);
      showToast(
        parts.length > 0
          ? `یونیت‌بندی هوشمند انجام شد: ${parts.join(' · ')}`
          : 'یونیت‌بندی و جهت لولای درب‌ها به‌روزرسانی شد'
      );
    },
    [project, activeBox, commitState, showToast, triggerAutoUnitHighlight]
  );

  const handleExitEditorTo = useCallback((target: 'welcome' | 'projects') => requestTransition(()=>{
    setArSessionKillSignal((n) => n + 1);
    setFloorScanActive(false);
    setInitialXrSession(null);
    // Leaving the editor must also release fullscreen and its viewport insets.
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    setScreen(target);
  }), [requestTransition]);

  if (screen === 'welcome') {
    return (
      <>
        {newProjectModal}{revisionModal}
        <WelcomeScreen
          onNewProject={() => handleCreateAndOpenProject('2d')}
          arAvailable={arAvailable}
          projectsCount={projects.length}
          latestProject={activeProjectRecord}
          onStartMode={(mode, preset) => handleCreateAndOpenProject(mode, preset)}
          onContinueLatest={(mode) => {
            if (activeProjectRecord) handleLoadRecordIntoEditor(activeProjectRecord, mode);
            else handleCreateAndOpenProject(mode, 'L');
          }}
          onOpenProjects={() => setScreen('projects')}
          onOpenStyles={() => setStyleGalleryOpen(true)}
        />
        {styleGalleryOpen && (
          <StyleGalleryModal
            browseOnly
            onApplyStyle={handleApplyStylePreset}
            onClose={() => setStyleGalleryOpen(false)}
          />
        )}
      </>
    );
  }

  if (screen === 'projects') {
    const managed=projects.find(p=>p.id===managedSettingsId);
    return (
      <>{newProjectModal}{revisionModal}<ProjectsScreen
        arAvailable={arAvailable}
        projects={projects}
        activeProjectId={activeProjectId}
        onBackToWelcome={() => setScreen('welcome')}
        onOpenProject={(id, mode) => {
          const found = projects.find((p) => p.id === id);
          if (found) handleLoadRecordIntoEditor(found, mode);
        }}
        onCreateProject={(mode, preset) => handleCreateAndOpenProject(mode, preset)}
        onCreateRevision={createProjectRevision}
        onSettingsProject={setManagedSettingsId}
        onRenameProject={(id, name) => {
          const next = projects.map((p) => (p.id === id ? { ...p, name, updatedAt: Date.now() } : p));
          setProjects(next);
          saveProjectsList(next);
        }}
        onDeleteProject={(id, entireGroup) => {
          const target = projects.find(p => p.id === id);
          if (!target) return;
          const groupId = target.projectGroupId || target.id;
          const next = projects.filter(p => entireGroup ? (p.projectGroupId || p.id) !== groupId : p.id !== id);
          if (!saveProjectsList(next)) { showToast('حذف پروژه ذخیره نشد'); return; }
          setProjects(next);
          if (!next.some(p => p.id === activeProjectId)) {
            const fallback = next[0];
            dragBaseRef.current = null;
            setActiveProjectId(fallback?.id || '');
            persistActiveProjectId(fallback?.id || '');
            if (fallback) resetHistory(normalizeProject(fallback.state));
          }
        }}
        onExportProjectRecord={(rec) => {
          const dataStr =
            'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(rec, null, 2));
          const a = document.createElement('a');
          a.setAttribute('href', dataStr);
          a.setAttribute('download', `${rec.name || 'kichiyar_project'}.json`);
          document.body.appendChild(a);
          a.click();
          a.remove();
        }}
        onImportProjectFile={(jsonText) => {
          try {
            const imported = JSON.parse(jsonText) as SavedProjectRecord & ProjectState;
            const parsed = imported?.state ?? imported;
            if (!parsed || !Array.isArray(parsed.walls)) {
              showToast('فرمت فایل JSON معتبر نیست');
              return;
            }
            const rec = createProjectRecord(`پروژه واردشده #${projects.length + 1}`, '2d');
            if (imported.state) {
              if (typeof imported.name === 'string') rec.name = imported.name;
              if (typeof imported.customer === 'string') rec.customer = imported.customer;
              rec.customerPhone = normalizeCustomerPhone(imported.customerPhone);
              if (typeof imported.address === 'string') rec.address = imported.address;
              if (typeof imported.projectGroupId === 'string') rec.projectGroupId = imported.projectGroupId;
              if (Number.isInteger(imported.revision) && imported.revision! > 0) rec.revision = imported.revision;
            }
            rec.state = normalizeProject(parsed);
            rec.wallCount = rec.state.walls.length;
            rec.boxCount = rec.state.walls.reduce((s, w) => s + w.boxes.length, 0);
            const next = [rec, ...projects];
            setProjects(next);
            saveProjectsList(next);
            handleLoadRecordIntoEditor(rec, '2d');
          } catch {
            showToast('خطا در خواندن فایل JSON');
          }
        }}
      />
      {managed&&<SettingsModal key={managed.id} settings={managed.state.settings??DEFAULT_PROJECT_SETTINGS}
        cabinetLights={managed.state.walls.flatMap(w=>w.boxes).filter(b=>b.type==='wall'||b.type==='wall-deep')}
        kitchenLightMode={getKitchenCabinetLightMode(managed.state)}
        ovens={managed.state.walls.flatMap(w=>w.appliances).filter(e=>e.kind==='builtin-oven'||e.kind==='microwave')}
        onPreviewHdrRotation={()=>{}} onClose={()=>setManagedSettingsId(null)}
        onSave={(settings,apply,lights,ovens)=>{
          const state=normalizeProject(applySettings(managed.state,settings,apply,lights,ovens));
          const next=projects.map(p=>p.id===managed.id?{...p,state,updatedAt:Date.now()}:p);
          if(!saveProjectsList(next)){showToast('ذخیره تنظیمات انجام نشد');return;}
          setProjects(next);
          if(managed.id===activeProjectId)resetHistory(state);
          setManagedSettingsId(null);
        }}/>}
      </>
    );
  }

  const dialogOpen = Boolean(cornerLengths || fixturesOpen || revisionDraft || newProjectDraft || measurement || confirmModal || hiddenHandleWarnModal || stylePromptModal?.open || settingsOpen || styleGalleryOpen || smartEquipment!==null || smartReport!==null || pendingTransition!==null);
  const setBoxAppearance = (patch: { color?: string; texture?: CabinetTextureId } & SurfaceFinishPatch) => {
    if (!activeBox || activeBox.type === 'fridge') return;
    commitState(prev => ({...prev, walls: prev.walls.map(w => ({...w, boxes: w.boxes.map(b => b.type !== 'fridge' && (applyAll || b.id === activeBox.id) ? {...b,...patch} : b)}))}), true);
  };
  const setSelectedCabinetDimension = (field: 'height' | 'elevY' | 'plinth', value: number) => {
    if (!activeWall || !activeBox || !Number.isFinite(value)) return;
    if (field !== 'plinth') {
      editCabinetDimension(activeWall.id, activeBox.id, field, value, true);
      return;
    }
    if (activeBox.type !== 'base') return;
    mutateActiveWall(wall => {
      const box = wall.boxes.find(item => item.id === activeBox.id);
      if (!box) return;
      box.plinth = Math.max(0, Math.min(20, box.height - box.countertopCm - 25, value));
      clampBoxInternalsAfterResize(box);
    }, true);
  };
  const setSelectedSurfaceFinish = (surface: 'countertop' | 'backsplash', patch: SurfaceFinishPatch) => {
    commitState(prev => {
      const settings = { ...(prev.settings ?? DEFAULT_PROJECT_SETTINGS) };
      const reflectionKey = surface === 'countertop' ? 'countertopReflection' : 'backsplashReflection';
      const roughnessKey = surface === 'countertop' ? 'countertopRoughness' : 'backsplashRoughness';
      if (patch.reflection !== undefined) settings[reflectionKey] = patch.reflection;
      if (patch.roughness !== undefined) settings[roughnessKey] = patch.roughness;
      return { ...prev, settings };
    }, true);
  };
  const setCabinetLighting = (patch: Partial<CabinetLighting>) => {
    if (!activeBox || (activeBox.type !== 'wall' && activeBox.type !== 'wall-deep')) return;
    commitState(prev => ({
      ...prev,
      walls: prev.walls.map(wall => ({ ...wall, boxes: wall.boxes.map(box => {
        if (box.id !== activeBox.id) return box;
        const lighting = { ...getCabinetLighting(box), ...patch };
        return { ...box, lighting, underCabinetLight: lighting.mode === 'linear' };
      }) })),
    }), true);
  };
  const setBoxFacadeLight = (enabled: boolean) => {
    if (!activeBox || (activeBox.type !== 'wall' && activeBox.type !== 'wall-deep')) return;
    mutateActiveWall(w => {
      const box = w.boxes.find(box => box.id === activeBox.id);
      if (box) box.facadeLightEnabled = enabled;
    }, true);
  };
  const setFrameColor = (color?: string) => {
    if (!selectedFrame || !activeBox) return;
    mutateActiveWall(w => {
      const frame = w.boxes.find(b => b.id === activeBox.id)?.frames?.find(f => f.id === selectedFrame.id);
      if (frame) frame.color = color;
    }, true);
  };

  return (
    <ToolGuideHost.Provider value={toolGuideHost}>
    <div
      ref={editorOverlayRef}
      data-testid="editor-shell"
        data-active-tool={canvasTool}
      className={`kichiyar-safe-root kitchiyar-editor-shell w-full flex flex-col overflow-hidden relative text-slate-900 ${
        floorScanActive || viewMode === 'ar' ? 'bg-transparent' : 'bg-slate-50'
      }`}
    >
      {newProjectModal}{revisionModal}
      <div className="flex shrink-0 flex-col z-30" inert={dialogOpen}>
      <TopBar
        onOpenUnitBuilder={() => requestTransition(()=>{ setApplyAll(false); setWorkshop('units'); })}
        onOpenCutMaster={() => requestTransition(()=>setWorkshop('cut'))}
        canUndo={canUndo}
        canRedo={canRedo}
        viewMode={viewMode}
        designStyle={project.designStyle}
        hasActiveBox={Boolean(activeBox)}
        hasSelectedUnit={Boolean(project.selectedUnit)}
        hasSelectedAppliance={Boolean(selectedAppliance)}
        hasBaseAndWallBoxes={Boolean(
          activeWall &&
            activeWall.boxes.some((b) => b.type === 'base') &&
            activeWall.boxes.some((b) => b.type === 'wall' || b.type === 'wall-deep')
        )}
        selectedApplianceName={
          selectedAppliance
            ? selectedAppliance.kind === 'gas'
              ? 'گاز و هود'
              : selectedAppliance.kind === 'sink'
              ? 'سینک'
              : APPLIANCE_CONFIGS[selectedAppliance.kind].shortLabel
            : undefined
        }
        canEqualizeVertical={canEqualizeVertical}
        canEqualizeHorizontal={canEqualizeHorizontal}
        activeBoxName={activeBox?.name}
        projectName={activeProjectRecord?.name}
        onOpenProjects={() => handleExitEditorTo('projects')}
        onOpenWelcome={() => handleExitEditorTo('welcome')}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onOpenStyles={() => setStyleGalleryOpen(true)}
        onSmartDesign={openSmartDesign}
        onNewProject={() => requestTransition(()=>handleCreateAndOpenProject('2d'))}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onSelectViewMode={mode=>mode==='ar'?requestTransition(()=>handleSwitchViewMode(mode)):handleSwitchViewMode(mode)}
        arAvailable={arAvailable}
        floorScanActive={floorScanActive}
        arViewActive={floorScanActive && viewMode === '3d' && sharedWideMode === 'normal'}
        onToggleFloorScan={() => {
          requestTransition(()=>beginTrackedFloorScan());
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onEqualizeVertical={handleEqualizeVertical}
        onEqualizeHorizontal={handleEqualizeHorizontal}
        onEqualizeDoorsAndFill={handleEqualizeAndFill}
        onCompactDoorsAndAppliances={handleCompactDoorsAndAppliances}
        onAlignWallAndBaseDoors={handleAlignWallAndBaseDoors}
        onMirrorBox={handleMirrorBox}
        canMirrorFront={canMirrorFront}
        onAlignBox={handleAlignBox}
        onMoveUnit={handleMoveUnit}
      />
      </div>

      <div hidden={dialogOpen || ((tool === 'select' || tool === 'move') && !toast)} className="absolute top-14 inset-x-0 z-[45] pointer-events-none">
        <div className="flex items-center justify-center gap-2 px-2">
          <div ref={setToolGuideHost} className="kitchyar-tool-guides flex min-w-0 items-center rounded-lg bg-white/90 shadow" />
          {toast && <div role="status" title={toast} className="min-w-0 truncate rounded-lg bg-slate-900 px-3 py-1 text-[13px] font-bold text-white">{toast}</div>}
        </div>
      </div>

      <div inert={dialogOpen} className="kitchiyar-editor-main flex flex-1 min-h-0 min-w-0 overflow-hidden relative">
        {viewMode !== 'ar' && (
          <div className={`flex-1 min-h-0 min-w-0 flex overflow-hidden relative z-20 ${floorScanActive ? 'bg-transparent' : 'bg-slate-50'}`}>
            <SideInspector
              activeTool={tool}
              onOpenFixtures={project.walls.length?()=>requestTransition(()=>setFixturesOpen(true)):undefined}
              onTransform={project.selectedDecorId||selectedDiningItem||activeWall?.island&&!activeWall.island.attached&&!activeWall.island.sideDecor?()=>setTransformOpen(true):undefined}
              onOpenSmartDecor={project.walls.length?()=>requestTransition(()=>{setTool('select');setDetailTab('accessories');}):undefined}
              onOpenDetails={project.walls.length ? (accessories) => requestTransition(() => {
                const saved = getProject();
                const wall = saved.walls.find(w => w.id === saved.activeWallId);
                setTool('select');
                setDetailTab(accessories ? 'accessories'
                  : wall?.island && !wall.island.sideDecor ? 'island'
                  : saved.activeBoxId ? 'decor' : 'accessories');
              }) : undefined}
              ceilingSelected={ceilingSelected} ceiling={project.ceiling} onUpdateCeiling={updateCeiling} onDeleteCeiling={deleteCeiling}
              diningSelected={Boolean(project.selectedDiningId)}
              selectedDiningSeats={selectedDiningSeats}
              selectedDiningShape={selectedDiningItem?.kind === 'tv' ? undefined : selectedDiningItem?.shape}
              onSetSelectedDiningShape={shape => commitState(prev => ({
                ...prev, diningSets: prev.diningSets?.map(item =>
                  item.id === prev.selectedDiningId && item.kind !== 'tv' ? { ...item, shape } : item),
              }), true)}
              onSetDiningSeats={seats => commitState(prev => ({
                ...prev, diningSets: prev.diningSets?.map(item =>
                  item.id === prev.selectedDiningId && item.kind !== 'tv' ? { ...item, seats } : item),
              }), true)}
              onRotateDining={rotateDining}
              onSelectTool={handleSelectTool}
              applyAll={applyAll}
              onToggleApplyAll={()=>setApplyAll(v=>!v)}
              selectionWheelEnabled={selectionWheelEnabled}
              onToggleSelectionWheel={() => {
                setSelectionWheelEnabled(v => !v);
                closeOverlap();
                handleSelectTool('select');
              }}
              activeWall={activeWall}
              activeBox={activeBox}
              selectedDoor={selectedDoor}
              selectedOpening={selectedOpening}
              selectedColumn={selectedColumn}
              selectedAppliance={selectedAppliance}
              selectedAppliancePart={selectedAppliancePart}
              selectedSurface={selectedSurface}
              selectedShelfId={project.selectedShelfId}
              selectedHandleId={project.selectedHandleId}
              selectedFrame={selectedFrame}
              onSetBoxAppearance={setBoxAppearance}
              onSetCabinetLighting={setCabinetLighting}
              onSetBoxFacadeLight={setBoxFacadeLight}
              kitchenLightMode={getKitchenCabinetLightMode(project)}
              onSetOvenLight={enabled => {
                if (!activeWall || !selectedAppliance) return;
                mutateActiveWall(wall => {
                  const app = wall.appliances.find(app => app.id === selectedAppliance.id);
                  if (app) app.ovenLightOn = enabled;
                }, true);
              }}
              onSetCabinetDimension={setSelectedCabinetDimension}
              surfaceSettings={project.settings}
              onSetSelectedSurfaceFinish={setSelectedSurfaceFinish}
              onSetFrameColor={setFrameColor}
              selectedUnitDivider={project.selectedUnitDivider}
              selectedUnit={project.selectedUnit ?? null}
              multiSelection={project.multiSelection}
              selectionMode={selectionMode}
              onSetSelectionMode={handleSetSelectionMode}
              onAlignUnits={()=>{const source=getProject(),ids=source.multiSelection?.doorIds.length?source.multiSelection.doorIds:source.selectedDoorId?[source.selectedDoorId]:[];if(!ids.length){showToast('حداقل دو در را انتخاب کنید');return;}setAlignDialog({source,ids,result:alignSelectedUnits(source,ids),move:false});}}
              onSelectAllBoxDoors={handleSelectAllBoxDoors}
              designStyle={project.designStyle}
              usedFinishes={[...new Set([project.cabinetFinish??'warm-white',...project.walls.flatMap(w=>w.boxes.flatMap(b=>[b.finish,...b.doors.map(d=>d.finish)]))].filter(f=>!!f))] as CabinetFinishId[]}
              cabinetFinishBrush={cabinetFinishBrush}
              onSetCabinetFinishBrush={setCabinetFinishBrush}
              backsplashBrush={backsplashBrush}
              onSetBacksplashBrush={setBacksplashBrush}
              countertopBrush={countertopBrush}
              onSetCountertopBrush={setCountertopBrush}
              projectCabinetFinish={project.cabinetFinish || 'warm-white'}
              projectBacksplashFinish={project.backsplashFinish || 'calacatta-marble'}
              projectCountertopFinish={project.countertopFinish || 'dark-quartz'}
              onApplyFinish={handleApplyFinish}
              doorOrient={doorOrient}
              onSetDoorOrient={handleSetDoorOrientWithClamp}
              doorTargetWidth={doorTargetWidth}
              onSetDoorTargetWidth={setDoorTargetWidth}
              doorVertCount={doorVertCount}
              onSetDoorVertCount={setDoorVertCount}
              drawerPatIdx={drawerPatIdx}
              onSetDrawerPatIdx={setDrawerPatIdx}
              liftPatIdx={liftPatIdx}
              onSetLiftPatIdx={setLiftPatIdx}
              doorStyleBrush={doorStyleBrush}
              onSetDoorStyleBrush={setDoorStyleBrush}
              onApplyDoorStyleToSelected={handleApplyDoorStyleToSelected}
              onApplyDoorStyleToBox={handleApplyDoorStyleToBox}
              hardwareBrush={hardwareBrush}
              onSetHardwareBrush={setHardwareBrush}
              onApplyHardwareToSelected={handleApplyHardwareToSelected}
              onApplyHardwareToBox={handleApplyHardwareToBox}
              onResizeSelectedDrawerDoor={handleResizeSelectedDrawerDoor}
              shelfOrient={shelfOrient}
              onSetShelfOrient={setShelfOrient}
              shelfCount={shelfCount}
              onSetShelfCount={setShelfCount}
              frameWidthCm={frameWidthCm}
              onApplyFullBoxFrame={handleApplyFullBoxFrame}
              handleStyle={handleStyle}
              onSetHandleStyle={(s) => {
                setHandleStyle(s);
                showToast(`نوع دستگیره: ${s === 'simple' ? 'ساده' : s === 'knob' ? 'قارچی' : 'مخفی'}`);
              }}
              handleOrient={handleOrient}
              onSetHandleOrient={setHandleOrient}
              onApplyHandlesToSelected={() => handleApplyHandlesToDoors('selected')}
              onApplyHandlesToBox={() => handleApplyHandlesToDoors('box')}
              onAutoPlaceHandlesForUnit={handleAutoPlaceHandlesForUnit}
              fridgeModel={fridgeModel}
              onSetFridgeModel={setFridgeModel}
              fridgeHasFrame={fridgeHasFrame}
              onSetFridgeHasFrame={setFridgeHasFrame}
              sinkModel={sinkModel}
              onSetSinkModel={setSinkModel}
              gasWidth={gasWidth}
              onSetGasWidth={setGasWidth}
              placementCooktopModel={placementCooktopModel}
              onSetPlacementCooktop={model => {setPlacementCooktop(model);setGasWidth(COOKTOP_WIDTH_CM[model]);}}
              placementHoodModel={placementHood}
              onSetPlacementHood={setPlacementHood}
              applianceKind={applianceKind}
              hoodKind={hoodKind}
              onSetHoodKind={setHoodKind}
              openingKind={openingKind}
              onSetOpeningKind={setOpeningKind}
              openingSwing={openingSwing}
              onSetOpeningSwing={setOpeningSwing}
              onSetDoorKind={handleSetDoorKind}
              onSetDoorSettings={handleDoorSettings}
              onDeleteSelectedBox={handleDeleteSelectedBox}
              onUpdateOpeningNumeric={handleUpdateOpeningNumeric}
              onUpdateRoomColumn={(patch) => {
                if (selectedColumn) handleUpdateRoomColumn(selectedColumn.id, patch, true);
              }}
              onDeleteSelectedColumn={handleDeleteSelectedColumn}
              onChangeOpeningSwing={handleChangeOpeningSwing}
              onDeleteSelectedOpening={() => {
                if (activeWall && selectedOpening) {
                  handleDeleteOpening(activeWall.id, selectedOpening.id);
                }
              }}
              onChangeSelectedApplianceSinkModel={handleChangeSelectedApplianceSinkModel}
              onChangeSelectedApplianceHood={handleChangeSelectedApplianceHood}
              onSetSelectedCooktopModel={handleSetSelectedCooktopModel}
              onSetSelectedHoodModel={handleSetSelectedHoodModel}
              onSetSelectedFlame={handleSetSelectedFlame}
              onChangeSelectedFridgeModel={handleSetSelectedFridgeModel}
              canSelectedGasUseChimney={
                !(activeWall && selectedAppliance?.kind === 'gas' && requiresIntegratedHood(activeWall, selectedAppliance))
              }
              onDeleteSelectedAppliance={handleDeleteSelectedAppliance}
              equipmentFinish={project.settings?.equipmentFinish ?? 'silver'}
              onSetEquipmentFinish={handleEquipmentFinish}
              onSetSelectedApplianceFinish={handleSelectedApplianceFinish}
              onToggleSelectedFridgeFrame={handleToggleSelectedFridgeFrame}
              fridgeHasOverCabinet={Boolean(activeBox?.type === 'fridge' && activeWall?.boxes.some(box => box.linkedToBoxId === activeBox.id))}
              onSetFridgeOverCabinet={handleSetFridgeOverCabinet}
              onSetFridgeOverDepth={handleSetFridgeOverDepth}
              onSetFridgeFrameDepth={handleSetFridgeFrameDepth}
              onSetFridgeConcealed={handleSetFridgeConcealed}
              onAddUpperCrownAndUnderboard={handleAddUpperCrownAndUnderboard}
              countertopCm={project.settings?.countertopCm ?? 5}
              countertopTopEdge={project.settings?.countertopTopEdge ?? 'square'}
              countertopBottomEdge={project.settings?.countertopBottomEdge ?? 'square'}
              onUpdateCountertopSettings={handleUpdateCountertopSettings}
              onDeleteSelectedShelf={handleDeleteSelectedShelf}
              onQuickAddMiddleShelfForUnit={handleQuickAddMiddleShelfForUnit}
              onClearUnitShelves={handleClearUnitShelves}
              onClearBoxShelves={handleClearBoxShelves}
              onDeleteSelectedHandle={handleDeleteSelectedHandle}
              onDeleteSelectedFrame={handleDeleteSelectedFrame}
              onDeleteSelectedUnitDivider={handleDeleteSelectedUnitDivider}
              onSetUnitDepth={cm=>{
                const next=cloneProject(getProject());
                if(!changeSelectedUnitDepth(next,cm)){showToast('تغییر عمق این یونیت با تجهیزات یا ساختار متصل امکان‌پذیر نیست.');return;}
                commitState(next,true);
              }}
              onMoveUnit={handleMoveUnit}
              onOptimizeAppliances={handleOptimizeAppliances}
              onBulkDelete={handleBulkDelete}
              onBulkSetDoorKind={handleBulkSetDoorKind}
              onBulkEqualizeDoors={handleBulkEqualizeDoors}
              onMergeDoors={()=>{const ids=project.multiSelection?.doorIds||[];if(ids.length!==2){showToast('دو در مجاور را انتخاب کنید');return;}const next=cloneProject(getProject());for(const wall of next.walls)for(const b of wall.boxes){const ds=b.doors.filter(d=>ids.includes(d.id)).sort((a,b)=>a.startCm-b.startCm);if(ds.length!==2)continue;const [a,c]=ds;if(a.kind!=='door'||c.kind!=='door'||a.drawerRatios.length||c.drawerRatios.length||Math.abs(a.startCm+a.widthCm-c.startCm)>.5){showToast('فقط دو در ساده و متصل قابل ادغام هستند');return;}const width=c.startCm+c.widthCm-a.startCm;if(width>60.01||a.drawerBand||c.drawerBand||[a,c].some(d=>d.hardwareKind&&d.hardwareKind!=='hinged'&&d.hardwareKind!=='push-to-open')||b.unitDividers.some(seam=>seam>a.startCm+.1&&seam<a.startCm+width-.1)){showToast('ادغام فقط در یک یونیت و تا عرض ۶۰ سانتی‌متر ممکن است');return;}a.widthCm=+width.toFixed(2);b.doors=b.doors.filter(d=>d.id!==c.id);b.handles=b.handles.filter(h=>h.doorId!==c.id);next.multiSelection=undefined;next.selectedDoorId=a.id;next.activeBoxId=b.id;next.activeWallId=wall.id;commitState(next,true);return;}showToast('درها باید در یک باکس باشند');}}
              onClearMultiSelection={() => handleSetMultiSelection(undefined)}
              onDeleteCurrentSelection={handleDeleteCurrentSelection}
              onCopySelection={handleCopySelection}
              hasAnySelection={hasAnySelection}
            />

            <main
              ref={workspaceRef}
              className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden relative"
            >
              <div className="absolute top-2 left-2 z-40 flex gap-1 items-center">
                <button data-testid="toggle-fullscreen" type="button" aria-label={isFullscreen?'خروج از تمام‌صفحه':'تمام‌صفحه'} title="تمام‌صفحه" onClick={handleToggleFullscreen} className="h-10 w-10 rounded-lg border bg-white/95 shadow flex items-center justify-center">{isFullscreen?<Minimize2 size={20}/>:<Maximize2 size={20}/>}</button>
                {viewMode==='3d'&&<div ref={setCameraToolbarHost} className="rounded-lg bg-white/95 shadow"/>}
              </div>
              {!workshop && (hasDraft || (tool!=='select'&&tool!=='move'&&tool!=='measure')) && <div data-testid="edit-transaction" dir="rtl" className="absolute bottom-2 left-1/2 -translate-x-1/2 z-[70] flex gap-2 rounded-xl bg-white/95 border shadow-lg p-1.5">
                <button data-testid="edit-confirm" type="button" disabled={!hasDraft&&tool!=='wall'} className="h-11 px-5 rounded-lg bg-emerald-700 text-white font-bold disabled:opacity-40" onClick={()=>finishEdit(true)}>{tool==='wall'?'پایان ترسیم':'تأیید'}</button>
                <button data-testid="edit-cancel" type="button" className="h-11 px-5 rounded-lg border font-bold" onClick={()=>finishEdit(false)}>{tool==='wall'?'برگشت':'لغو'}</button>
              </div>}
              <div className="absolute bottom-2 left-2 z-40 flex items-center gap-1">
                <button type="button" aria-label="بازگشت" title="بازگشت" disabled={!canUndo} onClick={handleUndo} className="h-11 w-11 rounded-lg border bg-white/95 shadow flex items-center justify-center disabled:opacity-40"><Undo2 size={23}/></button>
                <button type="button" aria-label="تکرار" title="تکرار" disabled={!canRedo} onClick={handleRedo} className="h-11 w-11 rounded-lg border bg-white/95 shadow flex items-center justify-center disabled:opacity-40"><Redo2 size={23}/></button>
                <button data-testid="rail-zoom-selected" type="button" aria-label="زوم روی انتخاب" title="زوم روی انتخاب" disabled={!hasAnySelection} onClick={handleZoomToSelected} className="h-9 w-9 rounded-lg border bg-white/95 shadow flex items-center justify-center disabled:opacity-40"><ZoomIn size={18}/></button>
              </div>
              {viewMode==='3d'&&<div className="absolute bottom-2 right-2 z-40 flex gap-1">
                <button type="button" data-testid="ceiling-settings" title="انتخاب یا افزودن سقف" aria-label="انتخاب یا افزودن سقف" aria-pressed={ceilingSelected} onClick={()=>{if(tool==='select'||tool==='move')selectCeiling();else requestTransition(()=>{setTool('select');selectCeiling();});}} className={'h-11 px-2 rounded-lg border shadow text-sm font-bold '+(ceilingSelected?'bg-indigo-600 text-white':'bg-white/95')}>سقف</button>
                <button type="button" data-testid="toggle-floor-visible" title="نمایش یا مخفی کردن کف" aria-label="مخفی کردن کف" aria-pressed={hideFloor} onClick={()=>setHideFloor(v=>!v)} className={'h-11 w-11 rounded-lg border shadow flex items-center justify-center '+(hideFloor?'bg-indigo-600 text-white':'bg-white/95')}><Grid3X3 size={22}/></button>
                <button type="button" data-testid="toggle-backsplash-visible" title="نمایش یا مخفی کردن کاشی بین کابینتی" aria-label="مخفی کردن کاشی بین کابینتی" aria-pressed={hideBacksplash} onClick={()=>setHideBacksplash(v=>!v)} className={'h-11 w-11 rounded-lg border shadow flex items-center justify-center '+(hideBacksplash?'bg-indigo-600 text-white':'bg-white/95')}><BrickWall size={22}/></button>
              </div>}
              {(viewMode === '3d' || floorScanActive) && (
                <div data-testid="tracked-viewport" style={{ display: viewMode === '3d' ? undefined : 'none' }} className="relative flex-1 min-h-0 w-full overflow-hidden">
                <Scene3DCanvas
                    placementResetSeq={placementResetSeq}
                    onSetDiningSeats={setDiningSeats}
              diningShape={diningShape}
                 hdrRotationDegrees={hdrRotationDegrees}
              offerSelection={offerSelection}
              onSelectSurface={selectSurface}
                onToggleLightBoxes={toggleLightBoxes}
                frontCutOrient={frontCutOrient}
                onFrontCutOrient={setFrontCutOrient}
                onFrontCut={cutFront} onFrontCutRange={cutFrontRange}
              onRulerGesture={placingDetail?captureDetail:captureMeasure} rulers={placingDetail?[]:visibleRulers} activeRulerId={activeRulerId} rulerAxis={rulerAxis}
              onFillGap={fillGap} onFrontCutPreview={updateFrontCutPreview} stagedFrontCut={stagedFrontCut}
              cameraToolbarHost={viewMode === '3d' ? cameraToolbarHost : null}
              doorToolbarHost={viewMode==='3d'?doorToolbarHost:null}
              hideFloor={hideFloor} hideBacksplash={hideBacksplash} onSelectCeiling={selectCeiling} onDeleteCeiling={deleteCeiling}
              diningSeats={diningSeats} diningRotation={diningRotation} furnitureKind={furnitureKind}
              onPlaceDining={placeDining} onMoveDining={moveDining}
              onSelectDining={selectDining} onDeleteDining={deleteDining}
              onResizeCabinet={resizeCabinetFromHandle}
               onResizeFrontSeam={resizeFrontSeamFromHandle}
              onMoveShelf={moveShelfPrecisely}
              onBeginDrag={handleBeginDrag}
              onCancelDrag={handleCancelDrag}
              onFinishDrag={handleFinishDrag}
              arEnabled={floorScanActive}
              viewportActive={viewMode === '3d'}
              initialSession={initialXrSession}
              sessionKillSignal={arSessionKillSignal}
              dialogOpen={dialogOpen}
              onSessionEnded={() => {setFloorScanActive(false);setTrackedFloorConfirmed(false);setInitialXrSession(null);setSharedWideMode('normal');}}
              onFloorConfirmed={() => {setTrackedFloorConfirmed(true);setTool('select');setSharedWideMode('normal');}}
              onARCalibration={(a,b,realDistanceCm)=>commitCalibration({a,b,realDistanceCm})}
              wideViewModeExternal={sharedWideMode}
              onWideViewModeChange={setSharedWideMode}
              zoomSelectedSeq={zoomSelectedSeq}
              onTriggerZoomSelected={handleZoomToSelected}
              hasAnySelection={hasAnySelection}
              project={project}
              tool={canvasTool}
              selectionMode={selectionMode}
              drawBoxKind={drawBoxKind}
              onSelectDrawBoxKind={kind=>{setDrawBoxKind(kind);setDrawIsland(false);}}
              onFinalizeArWalls={(walls) => {
                const base = getProject();
                setMeasurement({label:'ارتفاع دیوار',initial:base.settings?.wallHeightCm||300,min:1,max:1000,base,resolve:height=>{const next=cloneProject(base);for(const wall of walls) if(!hasWallSegment(next.walls,wall)) next.walls.push({...wall,height});next.activeWallId=next.walls[next.walls.length-1]?.id||null;return next;}});
                setTool('select');
              }}
              onAddWall={(wall) => {
                const next = cloneProject(project);
                const st = next.settings || DEFAULT_PROJECT_SETTINGS;
                wall.height = st.wallHeightCm;
                const oriented = autoOrientWallsOnAdd(next.walls, wall);
                next.walls.push(oriented);
                next.activeWallId = oriented.id;
                commitState(next, true);
                fitWallToView(oriented);
              }}
              doorOrient={doorOrient}
              doorTargetWidth={doorTargetWidth}
              doorVertCount={doorVertCount}
              drawerPatIdx={drawerPatIdx}
              liftPatIdx={liftPatIdx}
              doorStyleBrush={doorStyleBrush}
              hardwareBrush={hardwareBrush}
              cabinetFinishBrush={cabinetFinishBrush}
              backsplashBrush={backsplashBrush}
              countertopBrush={countertopBrush}
              shelfOrient={shelfOrient}
              shelfCount={shelfCount}
              frameWidthCm={frameWidthCm}
              handleStyle={handleStyle}
              handleOrient={handleOrient}
              fridgeModel={fridgeModel}
              sinkModel={sinkModel}
              gasWidth={gasWidth}
              applianceKind={applianceKind}
              hoodKind={hoodKind}
              openingKind={openingKind}
              onSetDoorVertCount={setDoorVertCount}
              onSetDrawerPatIdx={setDrawerPatIdx}
              onSetLiftPatIdx={setLiftPatIdx}
              onSetDoorStyleBrush={setDoorStyleBrush}
              onSetHardwareBrush={setHardwareBrush}
              onSetCabinetFinishBrush={setCabinetFinishBrush}
              onSetBacksplashBrush={setBacksplashBrush}
              onSetCountertopBrush={setCountertopBrush}
              onSetShelfOrient={setShelfOrient}
              onSetShelfCount={setShelfCount}
              onSetFrameWidthCm={setFrameWidthCm}
              onSetFridgeModel={setFridgeModel}
              onSetSinkModel={setSinkModel}
              onSetGasWidth={setGasWidth}
              onSetApplianceKind={setApplianceKind}
              onSetOpeningKind={setOpeningKind}
              onSetDoorOrient={handleSetDoorOrientWithClamp}
              onSetHandleOrient={setHandleOrient}
              onSelectWallAndBox={(wallId, boxId, doorId = null, preserveMulti = false) =>
                setProject((p) => ({
                  ...p,
                  activeWallId: wallId,
                  activeBoxId: boxId,
                  selectedDecorId:null,
                  selectedDoorId: doorId,
                  selectedOpeningId: null,
                  selectedColumnId: null,
                  selectedApplianceId: null,
                  selectedShelfId: null,
                  selectedHandleId: null,
                  selectedFrameId: null,
                  selectedUnitDivider: null,
                  selectedUnit: null,
                  multiSelection: preserveMulti ? p.multiSelection : undefined,
                }))
              }
              onSetMultiSelection={handleSetMultiSelection}
              onSelectUnit={(wallId, unit) =>
                setProject((p) => ({
                  ...p,
                  activeWallId: wallId,
                  activeBoxId: unit?.boxId ?? p.activeBoxId,
                  selectedUnit: unit,
                  selectedDoorId: null,
                  selectedOpeningId: null,
                  selectedColumnId: null,
                  selectedApplianceId: null,
                  selectedShelfId: null,
                  selectedHandleId: null,
                  selectedFrameId: null,
                  selectedUnitDivider: null,
                }))
              }
              onSelectAppliance={(wallId, appId, subPart) => {
                setSelectedAppliancePart(subPart ?? null);
                const w = project.walls.find((x) => x.id === wallId);
                const app = w?.appliances.find((a) => a.id === appId);
                const parent = w && app ? findParentBoxForAppliance(w, app) : null;
                setProject((p) => ({
                  ...p,
                  activeWallId: wallId,
                  activeBoxId: parent?.id ?? p.activeBoxId,
                  selectedApplianceId: appId,
                  selectedDoorId: null,
                  selectedOpeningId: null,
                  selectedColumnId: null,
                  selectedShelfId: null,
                  selectedHandleId: null,
                  selectedFrameId: null,
                  selectedUnitDivider: null,
                  selectedUnit: null,
                }));
              }}
              onSelectOpening={(wallId, openingId) =>
                setProject((p) => ({
                  ...p,
                  activeWallId: wallId,
                  activeBoxId: openingId ? null : p.activeBoxId,
                  selectedOpeningId: openingId,
                  selectedColumnId: null,
                  selectedDoorId: null,
                  selectedApplianceId: null,
                  selectedShelfId: null,
                  selectedHandleId: null,
                  selectedFrameId: null,
                  selectedUnitDivider: null,
                  selectedUnit: null,
                }))
              }
              onSelectColumn={(columnId) =>
                setProject((p) => ({
                  ...p,
                  selectedColumnId: columnId,
                  activeBoxId: columnId ? null : p.activeBoxId,
                  selectedOpeningId: null,
                  selectedDoorId: null,
                  selectedApplianceId: null,
                  selectedShelfId: null,
                  selectedHandleId: null,
                  selectedFrameId: null,
                  selectedUnitDivider: null,
                  selectedUnit: null,
                }))
              }
              onAddRoomColumn={handleAddRoomColumn}
              onUpdateRoomColumn={handleUpdateRoomColumn}
              onDeleteRoomColumn={colId=>{commitState(p=>({...p,columns:(p.columns??[]).filter(c=>c.id!==colId),selectedColumnId:p.selectedColumnId===colId?null:p.selectedColumnId}),true);showToast('ستون آزاد حذف شد');}} onDeleteWall={handleDeleteWall}
              onSelectShelf={(wallId, boxId, shelfId) =>
                setProject((p) => ({
                  ...p,
                  activeWallId: wallId,
                  activeBoxId: boxId,
                  selectedShelfId: shelfId,
                  selectedDoorId: null,
                  selectedOpeningId: null,
                  selectedColumnId: null,
                  selectedApplianceId: null,
                  selectedHandleId: null,
                  selectedFrameId: null,
                  selectedUnitDivider: null,
                  selectedUnit: null,
                }))
              }
              onSelectHandle={(wallId, boxId, handleId) =>
                setProject((p) => ({
                  ...p,
                  activeWallId: wallId,
                  activeBoxId: boxId,
                  selectedHandleId: null,
                  selectedDoorId: p.walls.find(w=>w.id===wallId)?.boxes.find(b=>b.id===boxId)?.handles.find(h=>h.id===handleId)?.doorId??null,
                  selectedOpeningId: null,
                  selectedColumnId: null,
                  selectedApplianceId: null,
                  selectedShelfId: null,
                  selectedFrameId: null,
                  selectedUnitDivider: null,
                  selectedUnit: null,
                }))
              }
              onSelectFrame={(wallId, boxId, frameId) =>
                setProject((p) => ({
                  ...p,
                  activeWallId: wallId,
                  activeBoxId: boxId,
                  selectedFrameId: frameId,
                  selectedDoorId: null,
                  selectedOpeningId: null,
                  selectedColumnId: null,
                  selectedApplianceId: null,
                  selectedShelfId: null,
                  selectedHandleId: null,
                  selectedUnitDivider: null,
                  selectedUnit: null,
                }))
              }
              onSelectUnitDivider={(wallId, div) =>
                setProject((p) => ({
                  ...p,
                  activeWallId: wallId,
                  activeBoxId: div?.boxId ?? p.activeBoxId,
                  selectedUnitDivider: div,
                  selectedDoorId: null,
                  selectedOpeningId: null,
                  selectedColumnId: null,
                  selectedApplianceId: null,
                  selectedShelfId: null,
                  selectedHandleId: null,
                  selectedFrameId: null,
                  selectedUnit: null,
                }))
              }
              onMoveBox={handleMoveBox}
              onMoveAppliance={handleMoveAppliance}
              onResizeWallBoxesSynced={handleResizeWallCabinetsSynced}
              onMutateWallById={mutateWallById}
              onApplyDoorStyle={handleApplyDoorStyle}
              onApplyHardwareKind={handleApplyHardwareKind}
              onApplyFinish={handleApplyFinish}
              onPlaceAppliance={handlePlaceAppliance}
              onPlaceFridge={handlePlaceFridge}
              onPlaceOpening={handlePlaceOpening}
              onMoveOpening={handleMoveOpening}
              onDeleteOpening={handleDeleteOpening}
              onCreateBoxesFromSweep={handleCreateBoxesFromSweep}
                  onPlaceFreestandingRun={handlePlaceFreestandingRun} drawCornerSide={drawCornerSide} forceFreeRun={drawIsland}
              onConfirmHiddenHandle={(action) => setHiddenHandleWarnModal({ onConfirm: action })}
              onExitToSelect={handleExitToSelect}
              onToast={showToast}
            />

                </div>
              )}
              {viewMode !== '3d' && (
            <>
              <div style={{ height: `${topHeightPct}%` }} className="min-h-[110px] shrink-0">
                <PlanCanvas
                   onIslandEdgeSelect={(wallId,edge)=>{const w=getProject().walls.find(w=>w.id===wallId);if(!w)return;setProject(p=>({...p,activeWallId:wallId,activeBoxId:w.boxes[0]?.id??null,selectedDoorId:null}));setIslandEdge(edge);setDetailTab('island');}}
                   placementResetSeq={placementResetSeq}
                  onRulerGesture={placingDetail?captureDetail:captureMeasure} rulers={placingDetail?[]:visibleRulers} activeRulerId={activeRulerId} rulerAxis={rulerAxis}
                  arCalibration={project.arCalibration}
                  onSetARReference={commitCalibration}
                  onDiningSeatsChange={setDiningSeats}
                  diningShape={diningShape}
                  offerSelection={offerSelection}
                  diningSets={project.diningSets ?? []} selectedDiningId={project.selectedDiningId}
                  diningSeats={diningSeats} diningRotation={diningRotation} furnitureKind={furnitureKind}
                  onPlaceDining={placeDining} onMoveDining={moveDining}
                  onSelectDining={selectDining} onDeleteDining={deleteDining}
                  onResizeCabinet={resizeCabinetFromHandle}
                  onResizeUpperDepth={handleResizeUpperDepth}
                  settings={project.settings}
                  onFinishDrag={handleFinishDrag}
                  onBeginDrag={handleBeginDrag}
                  onCancelDrag={handleCancelDrag}
                  walls={project.walls}
                  columns={project.columns || []}
                  cornerOwners={project.cornerOwners}
                  activeWallId={activeWall?.id ?? null}
                  activeBoxId={activeBox?.id ?? null}
                  selectedOpeningId={project.selectedOpeningId ?? null}
                  selectedColumnId={project.selectedColumnId ?? null}
                  selectedApplianceId={project.selectedApplianceId ?? null}
                  tool={canvasTool}
                  drawBoxKind={drawBoxKind}
                  onDrawBoxKindChange={k=>{if(placementCategory==='cabinet'&&!drawBoth&&!detailPlacement)setDrawBoxKind(k==='wall-deep'?'wall':k==='tall'?'base':k);}}
                  fridgeModel={fridgeModel}
                  onFridgeModelChange={setFridgeModel}
                  sinkModel={sinkModel}
                  onSinkModelChange={setSinkModel}
                  gasWidth={gasWidth}
                  onGasWidthChange={setGasWidth}
                  applianceKind={applianceKind}
                  onApplianceKindChange={setApplianceKind}
                  openingKind={openingKind}
                  onOpeningKindChange={setOpeningKind}
                  openingSwing={openingSwing}
                  hintText={hintText}
                  onSelectUnit={(wallId,unit)=>setProject(p=>({...p,activeWallId:wallId,activeBoxId:unit.boxId,selectedUnit:unit,selectedDoorId:null,selectedOpeningId:null,selectedColumnId:null,selectedApplianceId:null,selectedShelfId:null,selectedHandleId:null,selectedFrameId:null,selectedUnitDivider:null,multiSelection:undefined}))}
                  onSelectWall={(wallId, boxId) => {
                    const w = project.walls.find((x) => x.id === wallId) || null;
                    setProject((p) => ({
                      ...p,
                      activeWallId: wallId,
                      activeBoxId: boxId ?? null,
                      selectedDoorId: null,
                      selectedOpeningId: null,
                      selectedColumnId: null,
                      selectedApplianceId: null,
                      selectedShelfId: null,
                      selectedHandleId: null,
                      selectedFrameId: null,
                      selectedUnitDivider: null,
                      selectedUnit: null,
                      multiSelection: undefined,
                    }));
                    if (!w || w.id !== activeWall?.id) fitWallToView(w);
                  }}
                  onSelectOpening={(wallId, openingId) => {
                    const w = project.walls.find((x) => x.id === wallId) || null;
                    setProject((p) => ({
                      ...p,
                      activeWallId: wallId,
                      activeBoxId: null,
                      selectedDoorId: null,
                      selectedOpeningId: openingId,
                      selectedColumnId: null,
                      selectedApplianceId: null,
                      selectedShelfId: null,
                      selectedHandleId: null,
                      selectedFrameId: null,
                      selectedUnitDivider: null,
                      selectedUnit: null,
                      multiSelection: undefined,
                    }));
                    if (w && w.id !== activeWall?.id) fitWallToView(w);
                  }}
                  onSelectColumn={(columnId) =>
                    setProject((p) => ({
                      ...p,
                      selectedColumnId: columnId,
                      activeBoxId: columnId ? null : p.activeBoxId,
                      selectedDoorId: null,
                      selectedOpeningId: null,
                      selectedApplianceId: null,
                      selectedShelfId: null,
                      selectedHandleId: null,
                      selectedFrameId: null,
                      selectedUnitDivider: null,
                      selectedUnit: null,
                      multiSelection: undefined,
                    }))
                  }
                  onSelectAppliance={(wallId, appId, subPart) => {
                    setSelectedAppliancePart(subPart ?? null);
                    const w = project.walls.find((x) => x.id === wallId) || null;
                    const app = w?.appliances.find((a) => a.id === appId);
                    const parent = w && app ? findParentBoxForAppliance(w, app) : null;
                    setProject((p) => ({
                      ...p,
                      activeWallId: wallId,
                      activeBoxId: parent?.id ?? null,
                      selectedDoorId: null,
                      selectedOpeningId: null,
                      selectedColumnId: null,
                      selectedApplianceId: appId,
                      selectedShelfId: null,
                      selectedHandleId: null,
                      selectedFrameId: null,
                      selectedUnitDivider: null,
                      selectedUnit: null,
                      multiSelection: undefined,
                    }));
                    if (w && w.id !== activeWall?.id) fitWallToView(w);
                  }}
                  onExitToSelect={handleExitToSelect}
                  onFlipActiveWallSide={() =>
                    mutateActiveWall((w) => {
                      w.flipSide = w.flipSide === 1 ? -1 : 1;
                    }, true)
                  }
                  onToggleCornerOwner={handleToggleCornerOwner}
                  onAddWall={(wall, onPlaced) => {
                    const base = getProject();
                    const dx = wall.x2Cm - wall.x1Cm, dy = wall.y2Cm - wall.y1Cm;
                    const drawn = Math.hypot(dx, dy);
                    setMeasurement({ label: 'طول دیوار', initial: Math.round(drawn * 100) / 100,
                      min: 0.01, max: Math.max(10000, Math.ceil(drawn)), base,
                      resolve: length => {
                        const next = cloneProject(base);
                        const ratio = length === Math.round(drawn * 100) / 100 ? 1 : length / drawn;
                        const placed = createWall(wall.name.replace(/\(\d+\)$/, "(" + length + ")"),
                          wall.x1Cm, wall.y1Cm, wall.x1Cm + dx * ratio,
                          wall.y1Cm + dy * ratio, wall.flipSide,
                          (next.settings || DEFAULT_PROJECT_SETTINGS).wallHeightCm);
                        if (hasWallSegment(next.walls, placed)) return null;
                        const oriented = autoOrientWallsOnAdd(next.walls, placed);
                        next.walls.push(oriented);
                        next.activeWallId = oriented.id;
                        return next;
                      },
                      onApplied: next => {
                        const placed = next.walls[next.walls.length - 1];
                        onPlaced(placed);
                        fitWallToView(placed);
                      },
                    });
                  }}
                  onMoveWallNode={handleMoveWallNode}
                  onMoveWall={handleMoveWall}
                  onResizeUnitFromPlan={(wallId,boxId,oldSeam,target)=>{
                    const w=project.walls.find(w=>w.id===wallId),box=w?.boxes.find(b=>b.id===boxId);
                    if(!w||!box)return;
                    const blocked=getCornerBlockedZonesForWall(w,project.walls,project.cornerOwners);
                    const result=resizeUnitDividerWithDoorsSync(structuredClone(box),oldSeam,target,blocked);
                    if(!result?.ok)return;
                    mutateWallById(wallId,wall=>{
                      const b=wall.boxes.find(b=>b.id===boxId);
                      if(b)resizeUnitDividerWithDoorsSync(b,oldSeam,result.seamCm,blocked);
                    },false);
                    return result.seamCm;
                  }}
                  onMoveBoxFromPlan={handleMoveBox}
                  onMoveApplianceFromPlan={handleMoveAppliance}
                  onDeleteWall={handleDeleteWall}
                  onDeleteBox={handleDeleteBoxFromPlan}
                  onDeleteAppliance={handleDeleteApplianceFromPlan}
                  onDeleteOpening={handleDeleteOpening}
                  onMoveOpening={handleMoveOpening}
                  onAddRoomColumn={handleAddRoomColumn}
                  onUpdateRoomColumn={handleUpdateRoomColumn}
                  onDeleteRoomColumn={(colId) => {
                    const next = cloneProject(project);
                    next.columns = (next.columns || []).filter((c) => c.id !== colId);
                    if (next.selectedColumnId === colId) next.selectedColumnId = null;
                    commitState(next, true);
                    showToast('ستون آزاد حذف شد');
                  }}
                  onCreateBoxesFromSweep={handleCreateBoxesFromSweep}
                  onPlaceFreestandingRun={handlePlaceFreestandingRun} drawCornerSide={drawCornerSide} forceFreeRun={drawIsland}
                  onPlaceApplianceFromPlan={handlePlaceAppliance}
                  onPlaceFridgeFromPlan={handlePlaceFridge}
                  onPlaceOpeningFromPlan={(wallId, offsetX) => handlePlaceOpening(wallId, offsetX)}
                  onToast={showToast}
                />
              </div>

              <div
                role="separator"
                aria-label="تغییر ارتفاع پلان و روبرو"
                aria-orientation="horizontal" aria-valuemin={32} aria-valuemax={68}
                aria-valuenow={Math.round(topHeightPct)} tabIndex={0}
                onPointerDown={(e) => {
                  const height = workspaceRef.current?.clientHeight ?? 0;
                  if (e.button !== 0 || !height || splitDrag.current) return;
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  splitDrag.current = { pointerId: e.pointerId, startY: e.clientY, startPercent: topHeightPct, height };
                }}
                onPointerMove={(e) => {
                  const drag = splitDrag.current;
                  if (!drag || drag.pointerId !== e.pointerId) return;
                  const percent = drag.startPercent + ((e.clientY - drag.startY) / drag.height) * 100;
                  setTopHeightPct(Math.max(32, Math.min(68, percent)));
                }}
                onLostPointerCapture={() => { splitDrag.current = null; }}
                onDoubleClick={() => setTopHeightPct(50)}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown' && e.key !== 'Home') return;
                  e.preventDefault();
                  e.stopPropagation();
                  setTopHeightPct(percent => e.key === 'Home' ? 50 : Math.max(32, Math.min(68, percent + (e.key === 'ArrowUp' ? -4 : 4))));
                }}
                className="h-4 touch-none bg-slate-100 border-y border-slate-300 cursor-row-resize flex items-center justify-center shrink-0 z-20 hover:bg-slate-200 focus-visible:outline-indigo-500"
              >
                <div className="w-11 h-1 rounded-full bg-slate-400" />
              </div>

              <FrontCanvas
                 placementResetSeq={placementResetSeq}
                offerSelection={offerSelection}
                onSelectSurface={selectSurface}
                frontCutOrient={frontCutOrient}
                onFrontCutOrient={setFrontCutOrient}
                onFrontCut={cutFront} onFrontCutRange={cutFrontRange}
              onRulerGesture={placingDetail?captureDetail:captureMeasure} rulers={placingDetail?[]:visibleRulers} activeRulerId={activeRulerId} rulerAxis={rulerAxis}
              onFillGap={fillGap} onFrontCutPreview={updateFrontCutPreview} stagedFrontCut={stagedFrontCut}
                onConfirmOpeningMove={openingId => activeWall && handleMoveOpening(activeWall.id, openingId, -1, true)}
                onResizeCabinet={(boxId, side, dx, dy, commit) => activeWall && resizeCabinetFromHandle(activeWall.id, boxId, side, dx, dy, commit)}
                 onResizeFrontSeam={resizeFrontSeamFromHandle}
                onMoveShelf={(boxId, shelfId, dx, dy, commit) => activeWall && moveShelfPrecisely(activeWall.id, boxId, shelfId, dx, dy, commit)}
                onBeginDrag={handleBeginDrag}
                onCancelDrag={handleCancelDrag}
                onFinishDrag={handleFinishDrag}
                wall={activeWall}
                allWalls={project.walls}
                columns={project.columns || []}
                cornerOwners={project.cornerOwners}
                activeBoxId={activeBox?.id ?? null}
                selectedDoorId={project.selectedDoorId}
                selectedOpeningId={project.selectedOpeningId ?? null}
                selectedApplianceId={project.selectedApplianceId ?? null}
                selectedShelfId={project.selectedShelfId ?? null}
                selectedHandleId={project.selectedHandleId ?? null}
                selectedFrameId={project.selectedFrameId ?? null}
                selectedUnitDivider={project.selectedUnitDivider ?? null}
                selectedUnit={project.selectedUnit ?? null}
                autoUnitHighlightBoxId={autoUnitHighlightBoxId}
                designStyle={project.designStyle}
                multiSelection={project.multiSelection}
                selectionMode={selectionMode}
                tool={canvasTool}
                drawBoxKind={drawBoxKind}
                onDrawBoxKindChange={k=>{if(placementCategory==='cabinet'&&!drawBoth&&!detailPlacement)setDrawBoxKind(k==='wall-deep'?'wall':k==='tall'?'base':k);}}
                 onDrawCabinet={(wallId,startCm,widthCm)=>handleCreateBoxesFromSweep([{wallId,startCm,widthCm}],drawBoxKind)}
                doorsHidden={Boolean(project.doorsHidden)}
                doorOrient={doorOrient}
                onDoorOrientChange={handleSetDoorOrientWithClamp}
                doorTargetWidth={doorTargetWidth}
                doorVertCount={doorVertCount}
                onDoorVertCountChange={setDoorVertCount}
                drawerPatIdx={drawerPatIdx}
                onDrawerPatIdxChange={setDrawerPatIdx}
                liftPatIdx={liftPatIdx}
                onLiftPatIdxChange={setLiftPatIdx}
                doorStyleBrush={doorStyleBrush}
                onDoorStyleBrushChange={setDoorStyleBrush}
                onApplyDoorStyle={handleApplyDoorStyle}
                hardwareBrush={hardwareBrush}
                onHardwareBrushChange={setHardwareBrush}
                onApplyHardwareKind={handleApplyHardwareKind}
                cabinetFinishBrush={cabinetFinishBrush}
                onCabinetFinishBrushChange={setCabinetFinishBrush}
                backsplashBrush={backsplashBrush}
                onBacksplashBrushChange={setBacksplashBrush}
                countertopBrush={countertopBrush}
                onCountertopBrushChange={setCountertopBrush}
                projectCabinetFinish={project.cabinetFinish || 'warm-white'}
                projectBacksplashFinish={project.backsplashFinish || 'calacatta-marble'}
                projectCountertopFinish={project.countertopFinish || 'dark-quartz'}
                countertopTopEdge={project.settings?.countertopTopEdge ?? 'square'}
                countertopBottomEdge={project.settings?.countertopBottomEdge ?? 'square'}
                onApplyFinish={handleApplyFinish}
                hoodKind={hoodKind}
                onTriggerAutoUnitHighlight={triggerAutoUnitHighlight}
                onConfirmHiddenHandle={(action) => setHiddenHandleWarnModal({ onConfirm: action })}
                shelfOrient={shelfOrient}
                onShelfOrientChange={setShelfOrient}
                shelfCount={shelfCount}
                onShelfCountChange={setShelfCount}
                frameWidthCm={frameWidthCm}
                onFrameWidthCmChange={setFrameWidthCm}
                handleStyle={handleStyle}
                onHandleStyleChange={setHandleStyle}
                handleOrient={handleOrient}
                onHandleOrientChange={setHandleOrient}
                fridgeModel={fridgeModel}
                onFridgeModelChange={setFridgeModel}
                sinkModel={sinkModel}
                onSinkModelChange={setSinkModel}
                gasWidth={gasWidth}
                onGasWidthChange={setGasWidth}
                applianceKind={applianceKind}
                onApplianceKindChange={setApplianceKind}
                openingKind={openingKind}
                onOpeningKindChange={setOpeningKind}
                pxPerCm={pxPerCm}
                pan={frontPan}
                onZoomAndPanChange={(nextS, nextPan) => {
                  setPxPerCm(nextS);
                  setFrontPan(nextPan);
                }}
                onPanChange={setFrontPan}
                onSelectBoxAndDoor={(boxId, doorId) =>
                  setProject((p) => ({
                    ...p,
                    activeBoxId: boxId,
                    selectedDoorId: doorId,
                    selectedOpeningId: null,
                    selectedColumnId: null,
                    selectedApplianceId: null,
                    selectedShelfId: null,
                    selectedHandleId: null,
                    selectedFrameId: null,
                    selectedUnitDivider: null,
                    selectedUnit: null,
                  }))
                }
                onSelectOpening={(openingId) =>
                  setProject((p) => ({
                    ...p,
                    activeBoxId: openingId ? null : p.activeBoxId,
                    selectedDoorId: openingId ? null : p.selectedDoorId,
                    selectedOpeningId: openingId,
                    selectedColumnId: null,
                    selectedApplianceId: null,
                    selectedShelfId: null,
                    selectedHandleId: null,
                    selectedFrameId: null,
                    selectedUnitDivider: null,
                    selectedUnit: null,
                  }))
                }
                onSelectAppliance={(appId, subPart) => {
                  setSelectedAppliancePart(subPart ?? null);
                  const app = activeWall?.appliances.find((a) => a.id === appId);
                  const parent = activeWall && app ? findParentBoxForAppliance(activeWall, app) : null;
                  setProject((p) => ({
                    ...p,
                    activeBoxId: parent?.id ?? p.activeBoxId,
                    selectedDoorId: null,
                    selectedOpeningId: null,
                    selectedColumnId: null,
                    selectedApplianceId: appId,
                    selectedShelfId: null,
                    selectedHandleId: null,
                    selectedFrameId: null,
                    selectedUnitDivider: null,
                    selectedUnit: null,
                  }))
                }}
                onSelectShelf={(boxId, shelfId) =>
                  setProject((p) => ({
                    ...p,
                    activeBoxId: boxId,
                    selectedDoorId: null,
                    selectedOpeningId: null,
                    selectedColumnId: null,
                    selectedApplianceId: null,
                    selectedShelfId: shelfId,
                    selectedHandleId: null,
                    selectedFrameId: null,
                    selectedUnitDivider: null,
                    selectedUnit: null,
                  }))
                }
                onSelectHandle={(boxId, handleId) =>
                  setProject((p) => ({
                    ...p,
                    activeBoxId: boxId,
                    selectedDoorId: p.walls.find(w=>w.id===p.activeWallId)?.boxes.find(b=>b.id===boxId)?.handles.find(h=>h.id===handleId)?.doorId??null,
                    selectedOpeningId: null,
                    selectedColumnId: null,
                    selectedApplianceId: null,
                    selectedShelfId: null,
                    selectedHandleId: null,
                    selectedFrameId: null,
                    selectedUnitDivider: null,
                    selectedUnit: null,
                  }))
                }
                onSelectFrame={(boxId, frameId) =>
                  setProject((p) => ({
                    ...p,
                    activeBoxId: boxId,
                    selectedDoorId: null,
                    selectedOpeningId: null,
                    selectedColumnId: null,
                    selectedApplianceId: null,
                    selectedShelfId: null,
                    selectedHandleId: null,
                    selectedFrameId: frameId,
                    selectedUnitDivider: null,
                    selectedUnit: null,
                  }))
                }
                onSelectUnitDivider={(div) =>
                  setProject((p) => ({
                    ...p,
                    activeBoxId: div?.boxId ?? p.activeBoxId,
                    selectedDoorId: null,
                    selectedOpeningId: null,
                    selectedColumnId: null,
                    selectedApplianceId: null,
                    selectedShelfId: null,
                    selectedHandleId: null,
                    selectedFrameId: null,
                    selectedUnitDivider: div,
                    selectedUnit: null,
                  }))
                }
                onSelectUnit={(unit) =>
                  setProject((p) => ({
                    ...p,
                    activeBoxId: unit?.boxId ?? p.activeBoxId,
                    selectedDoorId: null,
                    selectedOpeningId: null,
                    selectedColumnId: null,
                    selectedApplianceId: null,
                    selectedShelfId: null,
                    selectedHandleId: null,
                    selectedFrameId: null,
                    selectedUnitDivider: null,
                    selectedUnit: unit,
                  }))
                }
                onResizeWallBoxesSynced={(boxId, nextElevY, nextHeight, commit) => {
                  if (activeWall) {
                    handleResizeWallCabinetsSynced(activeWall.id, boxId, nextElevY, nextHeight, commit);
                  }
                }}
                onExitToSelect={handleExitToSelect}
                onMoveBox={(boxId, offsetX, commit, sessionId) => {
                  if (activeWall) handleMoveBox(activeWall.id, boxId, offsetX, commit, sessionId);
                }}
                onMoveAppliance={(appId, offsetX, commit, sessionId) => {
                  if (activeWall) handleMoveAppliance(activeWall.id, appId, offsetX, commit, sessionId);
                }}
                onSetMultiSelection={handleSetMultiSelection}
                onBulkDelete={handleBulkDelete}
                onMutateWall={mutateActiveWall}
                onPlaceAppliance={(boxId, desiredOffsetX, kindOverride, desiredElevY) => {
                  if (activeWall) handlePlaceAppliance(activeWall.id, boxId, desiredOffsetX, kindOverride, desiredElevY);
                }}
                onPlaceFridge={(desiredOffsetX) => {
                  if (activeWall) handlePlaceFridge(activeWall.id, desiredOffsetX);
                }}
                onPlaceOpening={(desiredOffsetX, desiredElevY) => {
                  if (activeWall) handlePlaceOpening(activeWall.id, desiredOffsetX, desiredElevY);
                }}
                onToast={showToast}
              />
            </>
          )}
            </main>
          </div>
        )}
      </div>

      {viewMode !== 'ar' && !dialogOpen && (
        <BottomDock
        revisionControl={activeProjectRecord && <button type="button" data-testid="revision-menu-button" aria-label="ریویژن‌های پروژه" title="ریویژن‌های پروژه" aria-expanded={revisionMenuOpen} className="h-8 shrink-0 rounded-lg border border-indigo-300 bg-white px-2 text-sm font-black text-indigo-700" onClick={()=>setRevisionMenuOpen(v=>!v)}>R{activeProjectRecord.revision||1} ▾</button>}
        revisionMenu={activeProjectRecord && revisionMenuOpen && <div dir="rtl" className="absolute left-2 bottom-full mb-1 z-[90] w-56 max-h-[60dvh] overflow-y-auto rounded-lg border bg-white p-2 shadow-xl">
          <div className="px-2 py-1 text-sm font-bold break-words">{activeProjectRecord.name}</div>
          <CustomerPhoneLink phone={activeProjectRecord.customerPhone}/>
          {projects.filter(p=>(p.projectGroupId||p.id)===(activeProjectRecord.projectGroupId||activeProjectRecord.id)).sort((a,b)=>(a.revision||1)-(b.revision||1)).map(p=>
            <button type="button" key={p.id} className={'block w-full rounded p-2 text-right '+(p.id===activeProjectId?'bg-indigo-100 font-bold':'hover:bg-slate-100')} onClick={()=>p.id===activeProjectId?setRevisionMenuOpen(false):requestTransition(()=>handleLoadRecordIntoEditor(p,viewMode,true))}>R{p.revision||1} {p.id===activeProjectId?' (فعال)':''}</button>)}
          <button type="button" className="block w-full rounded bg-indigo-600 p-2 text-white font-bold" onClick={()=>requestTransition(()=>createProjectRevision(activeProjectId))}>⑂ ریویژن جدید</button>
        </div>}
          doorControl={viewMode==='3d'?<div ref={setDoorToolbarHost} className="shrink-0"/>:<button type="button" disabled title="باز و بسته کردن درها در نمای سه‌بعدی" className="h-11 w-11 rounded-lg border bg-white opacity-40 flex items-center justify-center shrink-0"><DoorClosed size={20}/></button>}
          unitPicker={detailTab&&tool==='select'?<DetailControls project={project} tab={detailTab} onTab={setDetailTab} onClose={()=>setDetailTab(null)} onApply={fn=>{if(detailTab==='accessories')requestDecorPersistence();applyDetailAction(fn);}} onDrawIsland={startIsland} selectedEdge={islandEdge} onEdge={setIslandEdge}/>:tool==='finish'?<ColorBar cabinet={cabinetFinishBrush} used={[...new Set([project.cabinetFinish??'warm-white',...project.walls.flatMap(w=>w.boxes.flatMap(b=>[b.finish,...b.doors.map(d=>d.finish)]))].filter(f=>!!f))] as CabinetFinishId[]} onCabinet={setCabinetFinishBrush} countertop={project.countertopFinish??countertopBrush} onCountertop={id=>{setCountertopBrush(id);handleApplyFinish('countertop',undefined,undefined,id);}} backsplash={project.backsplashFinish??backsplashBrush} onBacksplash={id=>{setBacksplashBrush(id);handleApplyFinish('backsplash',undefined,undefined,id);}} floor={project.settings?.floorFinish} onFloor={floorFinish=>commitState(prev=>({...prev,settings:{...(prev.settings??DEFAULT_PROJECT_SETTINGS),floorFinish}}),true)} equipment={project.settings?.equipmentFinish??'silver'} onEquipment={handleEquipmentFinish} />:tool==='gas'||tool==='sink'?<ApplianceModelBar kind={tool} currentId={tool==='gas'?placementCooktopModel:sinkModel} onPickGas={model=>{setPlacementCooktop(model);setGasWidth(COOKTOP_WIDTH_CM[model]);}} onPickSink={setSinkModel}/>:tool==='fridge'?<ToolOptionBar label='مدل یخچال' testId='fridge-options' value={fridgeModel} options={(Object.keys(FRIDGE_MODELS) as FridgeModel[]).map(value=>({value,label:FRIDGE_MODELS[value].shortLabel}))} onPick={setFridgeModel}/>:tool==='dining'?<ToolOptionBar label='مدل ناهارخوری یا تلویزیون' testId='furniture-options' value={furnitureKind==='tv'?'tv':String(diningSeats)+'-'+(diningSeats===4?diningShape:'round')} options={[{value:'2-round',label:'۲ نفره'},{value:'4-round',label:'۴ گرد'},{value:'4-rect',label:'۴ مستطیل'},{value:'6-round',label:'۶ نفره'},{value:'8-round',label:'۸ نفره'},{value:'tv',label:'ست تلویزیون'}]} onPick={value=>{if(value==='tv')setFurnitureKind('tv');else{setFurnitureKind('dining');const [n,shape]=value.split('-');setDiningSeats(Number(n) as DiningSeats);setDiningShape(shape as 'round'|'rect');}}}/>:tool==='appliance'?<ToolOptionBar label="نوع تجهیزات" testId="appliance-options" value={applianceKind} options={(['dishwasher','washing','builtin-oven','microwave'] as const).map(value=>({value,label:APPLIANCE_CONFIGS[value].shortLabel}))} onPick={setApplianceKind}/>:tool==='frame'?<ToolOptionBar label="عرض فریم (cm)" testId="frame-options" value={frameWidthCm} options={FRAME_WIDTH_OPTIONS.map(value=>({value,label:String(value)}))} onPick={setFrameWidthCm}/>:tool==='cab-draw'?<UnitPlacementPicker onCustom={()=>requestTransition(()=>setWorkshop('units'))} category={placementCategory} onCategory={choosePlacementCategory} base={drawBoth||drawBoxKind==='base'} upper={drawBoth||drawBoxKind==='wall'} stepped={drawBoxKind==='wall-deep'} onStepped={()=>{resetPlacement();setDetailPlacement(null);setDrawBoth(false);setDrawBoxKind('wall-deep');}} onToggle={toggleCabinet} closet={closetPreset} onCloset={v=>{resetPlacement();setClosetPreset(v);setDrawBoxKind('tall');}} detail={detailPlacement} onDetail={chooseDetail} island={drawIsland} onIsland={startIsland} shape={decorShape} onShape={setDecorShape} hint={detailPlacement==='peninsula'?'لبه یونیت زمینی یا قدی را بزنید، سپس انتهای اپن روی کف':detailPlacement==='decor'?'روی یونیت موردنظر بزنید':detailPlacement?'روی کنج موردنظر بزنید':drawIsland?'ابتدا و انتهای محور جزیره را روی کف مشخص کنید':'ابتدا و انتهای ردیف را رسم کنید'}/>:((selectedAppliance?.kind==='gas'&&selectedAppliancePart!=='hood')||selectedAppliance?.kind==='sink')?<ApplianceModelBar kind={selectedAppliance.kind} currentId={selectedAppliance.kind==='gas'?selectedAppliance.cooktopModel:selectedAppliance.sinkModel} onPickGas={handleSetSelectedCooktopModel} onPickSink={handleChangeSelectedApplianceSinkModel}/>:false}
          activeTool={tool}
          diningSeats={diningSeats} diningRotation={diningRotation} furnitureKind={furnitureKind}
          onDiningSeats={setDiningSeats} onRotateDining={rotateDining}
          diningShape={diningShape} onDiningShape={setDiningShape}
          onChooseFurniture={kind => {
            requestTransition(()=>{if (tool === 'dining' && furnitureKind === kind) setTool('select');
            else { setFurnitureKind(kind); setTool('dining'); }});
          }}
          hasAnySelection={hasAnySelection}
          doorsHidden={Boolean(project.doorsHidden)}
          onSelectTool={handleSelectTool}
          onToggleDoorsHidden={handleToggleDoorsHidden}
          onDeleteSelection={handleDeleteCurrentSelection}
          canToggleUnderLight={upperLightBoxes.length > 0}
          lightsOn={lightsOn}
          onToggleUnderLight={toggleUnderCabinetLight}
        />
      )}

      {transformOpen&&<div role='dialog' aria-modal='true' aria-label='چرخش و آینه' dir='rtl' className='fixed inset-0 z-[150] bg-black/40 grid place-items-center p-4'><section className='bg-white rounded-xl p-4 w-full max-w-xs space-y-3'><h2 className='font-bold'>چرخش و آینه</h2><div className='grid grid-cols-2 gap-2'>{(['rotate','mirror'] as const).map(action=><button key={action} className='border rounded p-3 font-bold' onClick={()=>{if(project.selectedDecorId)applyDetailAction(p=>transformDecor(p,project.selectedDecorId!,action));else if(project.selectedDiningId){if(action==='rotate')rotateDining();else commitState(prev=>({...prev,diningSets:prev.diningSets?.map(d=>d.id===prev.selectedDiningId?{...d,mirrored:!d.mirrored}:d)}),true);}else applyDetailAction(p=>transformIsland(p,action));setTransformOpen(false);}}>{action==='rotate'?'چرخش ۹۰°':'آینه'}</button>)}</div><button className='w-full border rounded p-2' onClick={()=>setTransformOpen(false)}>بستن</button></section></div>}
      {pendingTransition&&<div data-testid="edit-tool-transition" role="dialog" aria-modal="true" dir="rtl" className="fixed inset-0 z-[250] flex items-center justify-center bg-black/50 p-4"><section className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl space-y-4"><h2 className="font-bold text-lg">تغییرات این مرحله ثبت نشده‌اند</h2><div className="flex gap-2"><button data-testid="edit-transition-confirm" type="button" className="flex-1 rounded-lg bg-emerald-700 text-white font-bold p-3" onClick={()=>{finishEdit(true);setPendingTransition(null);pendingTransition();}}>تأیید و ادامه</button><button data-testid="edit-transition-cancel" type="button" className="flex-1 rounded-lg border font-bold p-3" onClick={()=>{finishEdit(false);setPendingTransition(null);pendingTransition();}}>لغو تغییرات</button></div></section></div>}
      {alignDialog&&<div role="dialog" aria-modal="true" aria-label="هم‌عرض‌سازی یونیت‌ها" dir="rtl" className="fixed inset-0 z-[120] bg-black/40 flex items-center justify-center p-4"><section className="w-full max-w-sm bg-white rounded-xl p-4 space-y-3"><h2 className="font-bold text-lg">هم‌عرض‌سازی یونیت‌ها</h2><p className="text-sm">{alignDialog.result.message}</p>{alignDialog.result.ok&&<div className="flex gap-1">{Array.from({length:Math.min(12,alignDialog.result.doors??0)},(_,i)=><div key={i} className="flex-1 h-14 bg-amber-100 border border-amber-400 text-xs grid place-items-center">{alignDialog.result.width}</div>)}</div>}<label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={alignDialog.move} onChange={e=>{const move=e.target.checked;setAlignDialog({...alignDialog,move,result:alignSelectedUnits(alignDialog.source,alignDialog.ids,move)});}}/>اجازه جابه‌جایی محدود تجهیزات</label><div className="flex gap-2"><button className="flex-1 border rounded p-2" onClick={()=>setAlignDialog(null)}>لغو</button><button disabled={!alignDialog.result.ok} className="flex-1 rounded bg-indigo-600 text-white p-2 disabled:opacity-40" onClick={()=>{commitState(alignDialog.result.next,true,alignDialog.result.next);confirmDraft();setAlignDialog(null);}}>تأیید</button></div></section></div>}
      {smartReport&&<div role="dialog" aria-modal="true" aria-label="گزارش تکمیل طرح" dir="rtl" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4"><section className="w-full max-w-sm rounded-xl bg-white p-4 shadow-xl space-y-3"><h2 className="font-extrabold">نتیجه تکمیل طرح</h2>{smartReport.map(m=><p key={m} className="text-sm">{m}</p>)}<button type="button" className="w-full h-10 rounded-lg bg-indigo-600 text-white font-bold" onClick={()=>setSmartReport(null)}>بستن</button></section></div>}
      {smartEquipment!==null&&!smartStylePicker&&<div role="dialog" aria-modal="true" aria-label="تکمیل هوشمند آشپزخانه" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-3" dir="rtl">
        <section className="flex w-full max-w-3xl max-h-[90dvh] flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
          <h2 className="px-4 pt-3 pb-2 text-lg font-extrabold">طراحی هوشمند</h2>
          <div className="min-h-0 overflow-auto px-4 pb-3 space-y-3">
          <button type="button" data-testid="smart-style-picker" onClick={()=>setSmartStylePicker(true)} className="w-full rounded-lg border p-2 flex items-center gap-3 text-right">
            {smartStyle&&<img src={import.meta.env.BASE_URL+smartStyle.image.replace(/^\.\//,'')} alt="" className="w-20 h-14 rounded object-cover"/>}
            <span className="flex-1 text-sm font-bold">{smartStyle?smartStyle.title:'انتخاب استایل از گالری'}<span className="block text-xs text-slate-500">{smartStyle?'تغییر استایل':'بدون انتخاب: طراحی با تنظیمات فعلی'}</span></span><span>❯</span>
          </button>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {(Object.keys(smartEquipmentLabels) as SmartEquipment[]).map(kind=>{
              const existing=existingEquipment(kind);
              const modelKind=kind==='fridge'||kind==='sink'||kind==='gas'?kind:null;
              const label=kind==='fridge'?FRIDGE_MODELS[smartApplianceOptions.fridgeModel].shortLabel:
                kind==='sink'?SINK_MODELS[smartApplianceOptions.sinkModel].label:
                APPLIANCE_CATALOG.find(item=>item.id===(smartModels.gas??cooktopForWidth(gasWidth)))?.titleFa;
              return <div key={kind} className="min-w-0 rounded-lg border px-2 py-1">
                <label className="flex min-h-8 items-center gap-1.5 text-xs font-bold">
                  <input type="checkbox" checked={existing||smartEquipment.includes(kind)} disabled={existing}
                    onChange={e=>{const checked=e.target.checked;setSmartModelConflict('');
                      setSmartEquipment(prev=>prev?(checked?[...prev,kind]:prev.filter(k=>k!==kind)):null);}}/>
                  {smartEquipmentLabels[kind]}{existing&&<span className="text-slate-500">موجود</span>}
                </label>
                {modelKind&&!existing&&<button type="button" data-testid={'smart-model-'+kind}
                  className="min-h-9 w-full rounded border border-indigo-100 bg-indigo-50 px-2 text-right text-xs text-indigo-900"
                  onClick={()=>setSmartModelPicker(modelKind)}>{label} <span className="text-indigo-700">▾</span></button>}
              </div>;
            })}
          </div>
          <SmartLayoutPlan {...smartUpperOptions} {...smartApplianceOptions} project={project} equipment={smartEquipment} preset={smartStyle}
            pins={smartPins} onPins={pins=>{setSmartPins(pins);setSmartModelConflict('');}}
            details={smartDetails} onDetails={details=>{setSmartDetails(details);setSmartModelConflict('');}}/>
          <details className="rounded-lg border p-2">
            <summary className="min-h-8 cursor-pointer text-sm font-semibold">ارتفاع هوایی</summary>
            <select aria-label="ارتفاع هوایی" className="w-full mt-1 border rounded-lg p-2" value={smartUpperMode}
              onChange={e=>{setSmartUpperMode(e.target.value as typeof smartUpperMode);setSmartModelConflict('');}}>
              <option value="style">پیشنهاد استایل</option><option value="70">۷۰ سانت</option><option value="90">۹۰ سانت</option><option value="ceiling">تا سقف واقعی</option>
            </select>
          </details>
          </div>
          {smartModelConflict&&<p role="alert" className="border-t bg-amber-50 px-4 py-2 text-sm text-amber-900">{smartModelConflict}</p>}
          <div className="flex shrink-0 gap-2 border-t px-4 py-2"><button type="button" className="flex-1 h-11 rounded-lg border font-bold" onClick={()=>setSmartEquipment(null)}>انصراف</button><button type="button" data-testid="smart-design-confirm" className="flex-1 h-11 rounded-lg bg-indigo-600 text-white font-bold" onClick={()=>handleSmartDesign(smartEquipment)}>تکمیل طرح</button></div>
        </section>
      </div>}
      {smartEquipment!==null&&smartModelPicker&&<div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/35 p-4" dir="rtl">
        <section role="dialog" aria-modal="true" aria-label={'مدل '+smartEquipmentLabels[smartModelPicker]}
          className="flex max-h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
          <div className="flex min-h-12 items-center gap-2 border-b px-4">
            <h3 className="flex-1 font-bold">مدل {smartEquipmentLabels[smartModelPicker]}</h3>
            <button type="button" className="min-h-10 rounded border px-2 text-sm" onClick={()=>{
              setSmartModels(prev=>({...prev,[smartModelPicker]:undefined}));setSmartModelPicker(null);setSmartModelConflict('');
            }}>پیشنهاد خودکار</button>
            <button type="button" className="min-h-10 rounded border px-2 text-sm" onClick={()=>setSmartModelPicker(null)}>بستن</button>
          </div>
          <div className="min-h-0 overflow-auto p-3">
            {smartModelPicker==='fridge'&&<FridgeModelChooser value={smartApplianceOptions.fridgeModel} onChange={fridge=>pickSmartModel('fridge',fridge)}/>}
            {smartModelPicker==='sink'&&<SinkModelChooser value={smartApplianceOptions.sinkModel} onChange={sink=>pickSmartModel('sink',sink)}/>}
            {smartModelPicker==='gas'&&<CooktopModelChooser value={smartModels.gas??cooktopForWidth(gasWidth)} onChange={gas=>pickSmartModel('gas',gas)}/>}
          </div>
        </section>
      </div>}
      {smartEquipment!==null&&smartStylePicker&&<StyleGalleryModal smartDesign onApplyStyle={preset=>{setSmartStyle(preset);setSmartModelConflict('');setSmartDetails(d=>({...d,decor:referenceDetails(preset).decor}));setSmartStylePicker(false);}} onClose={()=>setSmartStylePicker(false)}/>}
      {cornerLengths&&<CornerLengthsDialog legs={cornerLengths.legs} editing={!!cornerLengths.action.ownerBoxId}
        onClose={()=>setCornerLengths(null)} onApply={(lengthA,lengthB)=>{
          const source=getProject();
          const result=applyUnitDesign(source,{...cornerLengths.action,lengthA,lengthB});
          if(!result.ok)return result.message;
          commitState(result.next,true,source);
          setCornerLengths(null);
          showToast(result.message);
        }}/>}
      {fixturesOpen&&<FixturePicker project={project} close={()=>setFixturesOpen(false)} save={fixtures=>{
        const source=getProject();commitState({...cloneProject(source),fixtures},true,source);confirmDraft();setFixturesOpen(false);showToast("جزئیات ثبت شد");
      }}/> }
      {overlap && (tool === 'select' || tool === 'eraser') && !dialogOpen && (
        <SelectionPicker {...overlap} onChoose={chooseOverlap} onClose={closeOverlap} />
      )}
      {tool==='measure' && <div dir="rtl" className="absolute bottom-24 left-1/2 -translate-x-1/2 z-[80] flex max-w-[90vw] flex-wrap items-center justify-center gap-2 bg-white rounded-xl border px-3 py-2 shadow-lg">
        <span className="text-sm font-bold">{activeRuler?measureDistance(...activeRuler.points).toFixed(1)+' cm':'از لبه ثابت به لبه متحرک بکشید'}</span>
        <button type="button" className="border rounded px-2 py-1 font-bold" onClick={()=>{cancelRulerDrag();setActiveRulerId(null);setRulerAxis(a=>a==='horizontal'?'vertical':'horizontal');}}>{rulerAxis==='horizontal'?'افقی':'عمودی'}</button>
        <button type="button" className="rounded bg-indigo-600 text-white px-3 py-1" onClick={()=>{cancelRulerDrag();forceNewRuler.current=true;setActiveRulerId(null);}}>خط‌کش جدید</button>
        <button type="button" disabled={!activeRuler||!rulerEditable(...activeRuler.points,activeRuler.moving)} className="rounded bg-emerald-700 text-white px-3 py-1 disabled:opacity-40" onClick={()=>{
          if(!activeRuler)return;
          const base=getProject(),[a,b]=activeRuler.points,id=activeRuler.id,old=measureDistance(a,b);
          let applied=old;
          setMeasurementError('');setMeasurement({label:'فاصله',initial:old,min:0,max:10000,base,resolve:v=>{applied=v;return applyRulerDistance(base,a,b,v,activeRuler.moving);},onApplied:()=>{
            const ratio=old>0?applied/old:1;
            const moving=rulerMovingIndex(a,b,activeRuler.moving)===0?a:b,fixed=moving===a?b:a;
            const y=fixed.y+(moving.y-fixed.y)*ratio;
            const point={...moving,x:fixed.x+(moving.x-fixed.x)*ratio,y,z:fixed.z+(moving.z-fixed.z)*ratio,localX:fixed.localX!==undefined&&moving.localX!==undefined?fixed.localX+(moving.localX-fixed.localX)*ratio:moving.localX,heightSeam:moving.heightSeam?{...moving.heightSeam,y}:undefined};
            publishRulers(rulersRef.current.map(r=>r.id===id?{...r,points:moving===a?[point,b]:[a,point]}:r));
            showToast('اندازه اعمال شد');
          }});
        }}>تغییر</button>
        <button type="button" disabled={!activeRuler||!rulerCanReverse(...activeRuler.points,activeRuler.moving)} className="border rounded px-2 py-1 disabled:opacity-40" onClick={()=>{if(activeRuler)publishRulers(rulersRef.current.map(r=>r.id===activeRuler.id?{...r,moving:rulerMovingIndex(...r.points,r.moving)===0?1:0}:r));}}>معکوس جهت</button>
        <button type="button" disabled={!activeRuler} className="border rounded px-2 py-1 disabled:opacity-40" onClick={()=>{cancelRulerDrag();publishRulers(rulersRef.current.filter(r=>r.id!==activeRulerId));setActiveRulerId(null);}}>حذف خط‌کش</button>
        <button type="button" className="border border-red-300 text-red-700 rounded px-2 py-1" onClick={clearRulers}>پاک کردن همه</button>
        <button type="button" className="border rounded px-2 py-1" onClick={()=>{forceNewRuler.current=false;cancelRulerDrag();setTool('select');}}>لغو</button>
      </div>}
      {tool==='front-cut' && !dialogOpen && <div dir="rtl" className="absolute bottom-28 left-1/2 -translate-x-1/2 z-[80] max-w-[88vw] flex gap-1 rounded-xl border bg-white/95 p-1.5 shadow-lg overflow-x-auto" aria-label="الگوی مداد تقسیم"><button type='button' data-testid='vertical-pencil' aria-pressed={frontCutOrient==='vertical'} onClick={()=>{setFrontCutOrient('vertical');cancelFrontCut();}} className={'shrink-0 flex flex-col items-center gap-1 rounded-md px-2 py-1 text-xs font-bold '+(frontCutOrient==='vertical'?'bg-indigo-100 ring-1 ring-indigo-600':'hover:bg-slate-100')}><span className='relative w-7 h-9 rounded border border-slate-500 bg-amber-50'><span className='absolute top-0 bottom-0 left-1/2 border-l border-slate-600'/></span>عمودی</button>{HORIZONTAL_PENCIL_MODES.map(mode=><button key={mode.id} type="button" onClick={()=>{setPencilMode(mode.id);setFrontCutOrient('horizontal');cancelFrontCut();}} aria-pressed={frontCutOrient==='horizontal'&&pencilMode===mode.id} className={'shrink-0 flex flex-col items-center gap-1 rounded-md px-2 py-1 text-xs font-bold '+(frontCutOrient==='horizontal'&&mode.id===pencilMode?'bg-indigo-100 ring-1 ring-indigo-600':'hover:bg-slate-100')}><span className="relative w-7 h-9 rounded border border-slate-500 bg-amber-50">{mode.lines.map(p=><span key={p} className="absolute left-0 right-0 border-t border-slate-600" style={{top:p+'%'}}/>)}</span>{mode.label}</button>)}</div>}
      {measurement && (
        <NumberPadDialog label={measurement.label} initial={measurement.initial} min={measurement.min}
          max={measurement.max} allowRow={measurement.allowRow} other={measurement.other} error={measurementError}
          onClose={() => { commitState(measurement.base,false,measurement.base); setMeasurement(null); setMeasurementError(''); }}
          onApply={(value, row, secondary) => {
            const next = measurement.resolve(value, row, secondary);
            if (!next) { setMeasurementError('این اندازه قابل اعمال نیست؛ فضای موجود یا محدودیت هندسی را بررسی کنید.'); return; }
            setMeasurementError('');
            commitState(next, true, measurement.base);
            measurement.onApplied?.(next);
            setMeasurement(null);
          }} />
      )}
      {styleGalleryOpen && !measurement && !confirmModal && !hiddenHandleWarnModal && !stylePromptModal?.open && !settingsOpen && (
        <StyleGalleryModal
          onApplyStyle={handleApplyStylePreset}
          onClose={() => setStyleGalleryOpen(false)}
        />
      )}

      {settingsOpen && !measurement && !confirmModal && !hiddenHandleWarnModal && !stylePromptModal?.open && (
        <SettingsModal
          settings={project.settings || DEFAULT_PROJECT_SETTINGS}
          cabinetLights={upperLightBoxes}
          kitchenLightMode={getKitchenCabinetLightMode(project)}
          ovens={project.walls.flatMap(wall => wall.appliances).filter(app => app.kind === 'builtin-oven' || app.kind === 'microwave')}
          onSave={handleSaveSettings}
          onPreviewHdrRotation={setPreviewHdrRotation}
           onClose={closeSceneSettings}
        />
      )}

      {stylePromptModal?.open && !measurement && !confirmModal && !hiddenHandleWarnModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="یکپارچگی سبک درب‌های آشپزخانه"
          className="fixed inset-0 bg-slate-900/45 flex items-center justify-center p-4 z-50"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-sm font-extrabold text-slate-900">
                تغییر سبک آشپزخانه به نئوکلاسیک (CNC)؟
              </h2>
              <p className="text-[13px] leading-6 text-slate-600">
                طرح سی‌ان‌سی مخصوص سبک نئوکلاسیک است و ترکیب آن با درب‌های مدرن ساده در کنار هم
                توصیه نمی‌شود. روی تمام درب‌های پروژه اعمال شود یا فقط همین درب انتخاب‌شده؟
              </p>
            </div>

            <label className="flex items-center gap-2 text-[13px] text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={stylePromptModal.remember}
                onChange={(e) =>
                  setStylePromptModal((prev) =>
                    prev ? { ...prev, remember: e.target.checked } : null
                  )
                }
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>دیگر نپرس (همین تصمیم برای ادامه طراحی ثابت بماند)</span>
            </label>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStylePromptModal(null)}
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[13px] font-bold text-slate-700"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  const m = stylePromptModal;
                  setStylePromptModal(null);
                  executeDoorStyle(m.targetBoxId, m.targetDoorIds, m.requestedStyle, 'target', m.remember);
                }}
                className="h-9 px-3 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-[13px] font-bold text-indigo-800"
              >
                فقط همین درب
              </button>
              <button
                type="button"
                onClick={() => {
                  const m = stylePromptModal;
                  setStylePromptModal(null);
                  executeDoorStyle(
                    m.targetBoxId,
                    m.targetDoorIds,
                    m.requestedStyle,
                    'all-neoclassic',
                    m.remember
                  );
                }}
                className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-[13px] font-bold text-white shadow-sm"
              >
                اعمال روی همه درب‌ها
              </button>
            </div>
          </div>
        </div>
      )}

      {hiddenHandleWarnModal && !measurement && !confirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="هشدار دستگیره مخفی در سبک نئوکلاسیک"
          className="fixed inset-0 bg-slate-900/45 flex items-center justify-center p-4 z-50"
        >
          <div className="bg-white rounded-xl border border-amber-300 shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-sm font-extrabold text-amber-900">
                هشدار سبک: دستگیره مخفی روی درب کلاسیک / CNC
              </h2>
              <p className="text-[13px] leading-6 text-slate-700">
                در سبک نئوکلاسیک یا درب‌های سی‌ان‌سی معمولاً از دستگیره روکار (ساده یا قارچی) استفاده
                می‌شود و پروفیل دستگیره مخفی مرسوم نیست. آیا مطمئن هستید که دستگیره مخفی نصب شود؟
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setHiddenHandleWarnModal(null)}
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[13px] font-bold text-slate-700"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  const confirmAction = hiddenHandleWarnModal.onConfirm;
                  setHiddenHandleWarnModal(null);
                  confirmAction();
                }}
                className="h-9 px-3.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-[13px] font-bold text-white shadow-sm"
              >
                بله، دستگیره مخفی بزن
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmModal && !measurement && (
        <div
          data-testid="confirm-modal"
          role="dialog"
          aria-modal="true"
          aria-label={confirmModal.title}
          className="fixed inset-0 bg-slate-900/45 flex items-center justify-center p-4 z-[90]"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-sm font-extrabold text-slate-900">
                {confirmModal.title}
              </h2>
              <p className="text-[13px] leading-6 text-slate-700">
                {confirmModal.message}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                data-testid="confirm-modal-cancel"
                onClick={() => setConfirmModal(null)}
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[13px] font-bold text-slate-700"
              >
                انصراف
              </button>
              <button
                type="button"
                data-testid="confirm-modal-ok"
                onClick={() => {
                  const action = confirmModal.onConfirm;
                  setConfirmModal(null);
                  action();
                }}
                className={`h-9 px-3.5 rounded-lg text-[13px] font-bold text-white shadow-sm ${
                  confirmModal.danger
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {confirmModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {finishSyncPrompt && screen === 'editor' && (
        <div data-testid="equipment-sync-prompt" role="status" dir="rtl"
          className="fixed bottom-20 left-3 z-[85] w-[min(340px,calc(100vw-24px))] rounded-xl border border-slate-200 bg-white p-3 shadow-2xl">
          <p className="text-[13px] font-extrabold text-slate-900">
            یخچال {finishLabel(finishSyncPrompt.finish)} شد
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-600">
            رنگ بقیه تجهیزات هم هماهنگ شود؟ بعداً می‌توانی هر تجهیز را جدا تغییر بدهی.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <button type="button" data-testid="equipment-sync-accept"
              onClick={() => {
                const choice = finishSyncPrompt.finish;
                setFinishSyncPrompt(null);
                commitState(prev => syncEquipmentFinishes(prev, choice), true);
              }}
              className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white">هماهنگ کن</button>
            <button type="button" data-testid="equipment-sync-decline"
              onClick={() => setFinishSyncPrompt(null)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700">نه، جدا بمانند</button>
          </div>
        </div>
      )}
      {workshop === 'units' && <UnitBuilderV2
        project={project}
        key={activeBox?.id??'library'}
        initialUnit={activeBox&&!legacyImportProblem(activeBox,activeWall??undefined)?legacyTallBoxToAssembly(activeBox,activeWall??undefined):undefined}
        boxTitle={activeBox?.name}
        notice={activeBox?legacyImportProblem(activeBox,activeWall??undefined):undefined}
        onGenerateWardrobe={activeBox&&activeWall&&!legacyImportProblem(activeBox,activeWall)&&(activeBox.type==='tall'||activeBox.type==='closet')?(assembly,settings)=>{
          const source=cloneProject(getProject());
          const wall=source.walls.find(w=>w.id===activeWall.id),box=wall?.boxes.find(b=>b.id===activeBox.id);
          if(!wall||!box)return {message:'باکس پیدا نشد'};
          Object.assign(box,assemblyToBoxPatch(assembly),{customAssembly:undefined,wardrobePlan:undefined});
          const result=applyUnitDesign(source,{kind:'wardrobe',wallId:wall.id,boxId:box.id,startCm:0,endCm:box.width,...settings,drawerLayout:'equal'});
          const nextWall=result.next.walls.find(w=>w.id===wall.id);
          const designed=nextWall?.boxes.find(b=>b.id===box.id);
          return result.ok&&designed?{unit:legacyTallBoxToAssembly(designed,nextWall),message:result.message}:{message:result.message};
        }:undefined}
        onSaveToBox={activeBox&&!legacyImportProblem(activeBox,activeWall??undefined)?(assembly,edges)=>{
          const source=getProject();
          const wall=source.walls.find(w=>w.boxes.some(b=>b.id===activeBox.id));
          const box=wall?.boxes.find(b=>b.id===activeBox.id);
          if(!wall||!box)return;
          const patch=assemblyToBoxPatch(assembly);
          const grew=patch.width>box.width+.05||patch.height>box.height+.05;
          if(box.offsetX+patch.width>wall.length+.05||box.elevY+patch.height>wall.height+.05||
            (grew&&wall.boxes.some(other=>other.id!==box.id&&other.offsetX<box.offsetX+patch.width-.05&&other.offsetX+other.width>box.offsetX+.05&&other.elevY<box.elevY+patch.height-.05&&other.elevY+other.height>box.elevY+.05))){
            showToast('ابعاد جدید با دیوار یا یونیت دیگر تداخل دارد');return;
          }
          let prepared=cloneProject(source);
          for(const edit of edges??[]){
            prepared.activeWallId=wall.id;prepared.activeBoxId=box.id;
            const result=editIslandEdge(prepared,edit.edge,edit.kind,edit.extensionCm);
            if(!result.ok){showToast(result.message);return;}
            prepared=result.next;
          }
          commitState(prev=>{
            const next=edges?.length?prepared:cloneProject(prev),target=next.walls.find(w=>w.id===wall.id)?.boxes.find(b=>b.id===box.id);
            if(target)Object.assign(target,patch,{customAssembly:structuredClone(assembly)});
            next.selectedDoorId=null;next.selectedShelfId=null;next.selectedUnit=null;next.selectedUnitDivider=null;next.selectedFrameId=null;next.selectedHandleId=null;
            return next;
          },true);
          setWorkshop(null);
        }:undefined}
        onClose={()=>requestTransition(()=>setWorkshop(null))}
      />} {(workshop === 'corner') && <UnitBuilder initialCorner={workshop==='corner'} initialCornerTier={cornerTier} project={project} onClose={() => requestTransition(()=>setWorkshop(null))} canUndo={canUndo} canRedo={canRedo}
        onEditCorner={editCornerLengths} historyStep={dir=>travelHistory(dir,normalizeProject)}
        onCustomize={(action,base)=>{
          const source=base??getProject();
          const r=applyUnitDesign(source,action);
          if(r.ok)commitState(r.next,true,source);
          return {ok:r.ok,message:r.message};
        }} onEdit={(wallId,boxId,field,cm,oldSeam) => {
        if (!Number.isFinite(cm)) return;
        if (field === 'width' || field === 'height' || field === 'elevY') { editCabinetDimension(wallId,boxId,field,cm,true); return; }
        commitState(prev => {
          const next = cloneProject(prev); const wall = next.walls.find(w=>w.id===wallId); const box=wall?.boxes.find(b=>b.id===boxId);
          if(!wall||!box||box.type==='fridge')return prev;
          if(field==='seam'&&oldSeam!==undefined){const blocked=getCornerBlockedZonesForWall(wall,next.walls,next.cornerOwners);const result=resizeUnitDividerWithDoorsSync(box,oldSeam,cm,blocked);if(!result?.ok)return prev;}
          else if(field==='depth'){box.depth=Math.max(15,Math.min(120,Math.round(cm*10)/10));if(box.linkedToBoxId){const fridge=wall.boxes.find(b=>b.id===box.linkedToBoxId);if(fridge)fridge.overFridgeDepthMode=box.depth===fridge.depth?'flush':'60';}}
          else if(field==='plinth'&&box.type==='base'){box.plinth=Math.max(0,Math.min(20,box.height-box.countertopCm-25,cm));clampBoxInternalsAfterResize(box);}
          else return prev;
          return next;
        },true);
      }}/>}
      {workshop === 'cut' && <CutMaster key={activeProjectId} projectId={activeProjectId||'local'} project={committedProject} onClose={()=>setWorkshop(null)} onProductionAdjustment={next=>{commitState(next,true,getProject());confirmDraft();}}/>}
      {storageFailure && (
        <div role="alert" className="fixed bottom-24 left-3 right-3 z-[100] mx-auto max-w-xl rounded-xl border border-red-400 bg-red-950 p-3 text-sm text-white shadow-lg" dir="rtl">
          <p>{storageFailure}</p>
          <button type="button" onClick={handleExportProject} className="mt-2 rounded-lg bg-white px-3 py-2 font-bold text-red-950">دریافت فایل پروژه</button>
        </div>
      )}
    </div>
    </ToolGuideHost.Provider>
  );
}


