import {createKitchenCeiling} from './ceiling';
import { catalogMdfMaterial } from './catalogMdf';
import type { LibraryHandleFinishId } from './assetLibrary';
import { RESEARCH_STYLE_PRESETS } from './researchStyleRecipes';
import { synchronizeLiveUnitLayouts } from './liveUnitLayout';
import { normalizeKitchenHandles } from './frontLeafModel';
import { CABINET_FINISHES, DEFAULT_PROJECT_SETTINGS } from './constants';
import { applyHandlesToBoxDoors, clearHoodUnitForGas, createEmptyBox, syncHoodUnitAboveGas, requiresIntegratedHood, uid } from './doorRules';
import {
  BacksplashFinishId,
  CabinetFinishId,
  CountertopFinishId,
  DesignStyle,
  DoorStyle,
  HandleStyle,
  ProjectState,
  Wall,
} from './types';

export interface KitchenStylePreset {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  designStyle: DesignStyle;
  cabinetFinish: CabinetFinishId;
  upperCabinetFinish?: CabinetFinishId;
  tallCabinetFinish?: CabinetFinishId;
  referenceId?: string;
  approximation?: string;
  floorFinish?: BacksplashFinishId | CountertopFinishId;
  upperDoorStyle?: DoorStyle;
  displayGlassStyle?: 'glass'|'glass-grid';
  tallDoorStyle?: DoorStyle;
  upperHandleStyle?: HandleStyle;
  handleFinish?: LibraryHandleFinishId;
  useCatalogRoughness?: boolean;
  wallDeepCabinetFinish?: CabinetFinishId;
  backsplashFinish: BacksplashFinishId;
  countertopFinish: CountertopFinishId;
  doorStyle: DoorStyle;
  handleStyle: HandleStyle;
  defaultHoodKind: 'chimney' | 'hidden';
  roughness?: { cabinet: number; countertop: number; backsplash: number };
  reflection?: { cabinet: number; countertop: number; backsplash: number };
  twoTierWallCabinets?: boolean;
  smartLayout?: 'compact'|'balanced'|'integrated';
}

export const LEGACY_STYLE_PRESETS: KitchenStylePreset[] = [
  {
    id: 'reference-cream',
    smartLayout: 'balanced',
    title: 'کرم مینیمال دو‌رنگ',
    subtitle: 'کابینت سفید گرم و بلوط طبیعی، صفحه چوب، مرمر سفید و هود مخفی',
    image: './assets/styles/reference-cream.webp',
    designStyle: 'modern',
    cabinetFinish: 'warm-white',
    upperCabinetFinish: 'natural-oak',
    wallDeepCabinetFinish: 'warm-white',
    twoTierWallCabinets: true,
    backsplashFinish: 'calacatta-marble',
    countertopFinish: 'oak-butcher',
    doorStyle: 'flat',
    handleStyle: 'f-profile',
    roughness: { cabinet: 0.36, countertop: 0.42, backsplash: 0.23 },
    defaultHoodKind: 'hidden',
  },
  {
    id: 'reference-classic',
    title: 'نئوکلاسیک گریژ',
    subtitle: 'درب ابزارخورده CNC گریژ، دستگیره خطی، مرمر کلکته و هود اکسپوز',
    image: './assets/styles/reference-classic.webp',
    designStyle: 'neoclassic',
    cabinetFinish: 'greige',
    backsplashFinish: 'calacatta-marble',
    countertopFinish: 'calacatta-top',
    doorStyle: 'cnc',
    handleStyle: 'simple',
    roughness: { cabinet: 0.47, countertop: 0.22, backsplash: 0.23 },
    defaultHoodKind: 'chimney',
  },
  {
    id: 'reference-green',
    smartLayout: 'balanced',
    title: 'سبز مریم‌گلی نئوکلاسیک',
    subtitle: 'نئوکلاسیک سبز ملایم بدون دستگیره، صفحه چوب بلوط و تراورتن گرم',
    image: './assets/styles/reference-green.webp',
    designStyle: 'neoclassic',
    cabinetFinish: 'sage-green',
    backsplashFinish: 'warm-travertine',
    countertopFinish: 'oak-butcher',
    doorStyle: 'cnc',
    handleStyle: 'f-profile',
    roughness: { cabinet: 0.52, countertop: 0.42, backsplash: 0.55 },
    defaultHoodKind: 'chimney',
  },
  {
    id: 'walnut-sage',
    smartLayout: 'compact',
    title: 'گردویی و کاشی سبز',
    subtitle: 'چوب گردویی یکدست مدرن، بین‌کابینتی شش‌ضلعی سبز و صفحه سفید رگه‌دار',
    image: './assets/styles/walnut-sage.webp',
    designStyle: 'modern',
    cabinetFinish: 'walnut',
    backsplashFinish: 'hex-sage',
    countertopFinish: 'calacatta-top',
    doorStyle: 'flat',
    handleStyle: 'simple',
    roughness: { cabinet: 0.52, countertop: 0.24, backsplash: 0.42 },
    defaultHoodKind: 'chimney',
  },
  {
    id: 'modern-oak',
    smartLayout: 'compact',
    title: 'بلوط طبیعی مدرن',
    subtitle: 'نما چوب بلوط طبیعی، دستگیره مخفی، کاشی تراورتن و صفحه مرمر سفید',
    image: './assets/styles/modern-oak.webp',
    designStyle: 'modern',
    cabinetFinish: 'natural-oak',
    backsplashFinish: 'warm-travertine',
    countertopFinish: 'calacatta-top',
    doorStyle: 'flat',
    handleStyle: 'f-profile',
    roughness: { cabinet: 0.56, countertop: 0.26, backsplash: 0.53 },
    defaultHoodKind: 'hidden',
  },
  {
    id: 'graphite',
    smartLayout: 'integrated',
    title: 'گرافیت آنتراسیت',
    subtitle: 'ذغالی مات یکدست، صفحه بتنی طوسی، کاشی ترازو و هود مخفی',
    image: './assets/styles/graphite.webp',
    designStyle: 'modern',
    cabinetFinish: 'charcoal',
    backsplashFinish: 'terrazzo-grey',
    countertopFinish: 'concrete-grey',
    doorStyle: 'flat',
    handleStyle: 'handleless',
    roughness: { cabinet: 0.57, countertop: 0.53, backsplash: 0.47 },
    defaultHoodKind: 'hidden',
  },
  {
    id: 'soft-cream',
    smartLayout: 'balanced',
    title: 'کرم قاب‌دار آرام',
    subtitle: 'درب CNC کشمیر، دستگیره خطی ظریف و مرمر سفید کلاسیک',
    image: './assets/styles/soft-cream.webp',
    designStyle: 'neoclassic',
    cabinetFinish: 'cashmere',
    backsplashFinish: 'calacatta-marble',
    countertopFinish: 'calacatta-top',
    doorStyle: 'cnc',
    handleStyle: 'simple',
    roughness: { cabinet: 0.25, countertop: 0.2, backsplash: 0.19 },
    defaultHoodKind: 'chimney',
  },
  {
    id: 'reference-grey',
    smartLayout: 'balanced',
    title: 'گریژ، چوب و سنگ تیره',
    subtitle: 'گریژ مات با هوایی بلوطی، کوارتز مشکی، کاشی جناغی تیره و هود مخفی',
    image: './assets/styles/reference-grey.webp',
    designStyle: 'modern',
    cabinetFinish: 'greige',
    upperCabinetFinish: 'natural-oak',
    wallDeepCabinetFinish: 'greige',
    twoTierWallCabinets: true,
    backsplashFinish: 'herringbone-charcoal',
    countertopFinish: 'dark-quartz',
    doorStyle: 'flat',
    handleStyle: 'f-profile',
    roughness: { cabinet: 0.42, countertop: 0.31, backsplash: 0.28 },
    defaultHoodKind: 'hidden',
  },
  {
    id: 'reference-white',
    smartLayout: 'balanced',
    title: 'سفید نئوکلاسیک روشن',
    subtitle: 'درب قاب‌دار سفید، دستگیره قارچی، کاشی تراورتن گرم و صفحه مرمر',
    image: './assets/styles/reference-white.webp',
    designStyle: 'neoclassic',
    cabinetFinish: 'warm-white',
    backsplashFinish: 'warm-travertine',
    countertopFinish: 'calacatta-top',
    doorStyle: 'cnc',
    handleStyle: 'knob',
    roughness: { cabinet: 0.48, countertop: 0.28, backsplash: 0.51 },
    defaultHoodKind: 'chimney',
  },
];

export const KITCHEN_STYLE_PRESETS = [...LEGACY_STYLE_PRESETS, ...RESEARCH_STYLE_PRESETS];

function applyTwoTierWallCabinets(wall: Wall, selectedId?: string) {
  const lowers = wall.boxes.filter(box => box.type === 'wall' && !box.linkedToBoxId && (!selectedId || box.id === selectedId));
  const uppers = wall.boxes.filter(box => box.type === 'wall-deep');
  for (const lower of lowers) {
    if (wall.appliances.some(a=>a.boxId===lower.id) || lower.decor || lower.cornerAssembly || lower.cornerAssemblyOwnerId) continue;
    const overlapsWidth = (x: number, width: number) =>
      x < lower.offsetX + lower.width - 0.1 && x + width > lower.offsetX + 0.1;
    const matching = uppers.filter(box => overlapsWidth(box.offsetX, box.width) &&
      Math.abs(box.elevY - lower.elevY - lower.height) < 0.1);
    if (matching.length) {
      if (matching.some(box => box.decor || box.linkedToBoxId || wall.appliances.some(a=>a.boxId===box.id) || box.cornerAssembly || box.cornerAssemblyOwnerId || box.offsetX < lower.offsetX - 0.1 ||
          box.offsetX + box.width > lower.offsetX + lower.width + 0.1)) continue;
      const total = Math.min(...matching.map(box => lower.height + box.height));
      if (total < 70) continue;
      const height = Math.min(40, Math.floor(total / 3));
      const delta = lower.height - height;
      if(!delta)continue;
      lower.tierGroupId=lower.id;
      lower.tierBeforeStyle ??= {height:lower.height,elevY:lower.elevY};
      lower.height = height;
      for (const upper of matching) {
        upper.tierGroupId=lower.id;
        upper.tierBeforeStyle ??= {height:upper.height,elevY:upper.elevY};
        upper.elevY -= delta;
        upper.height += delta;
      }
      continue;
    }
    const total = lower.height;
    if (total < 70 || !lower.doors.length || uppers.some(box => overlapsWidth(box.offsetX, box.width) &&
        box.elevY < lower.elevY + total && box.elevY + box.height > lower.elevY)) continue;
    const height = Math.min(40, Math.floor(total / 3));
    const upper = createEmptyBox('wall-deep', lower.offsetX, lower.width);
    upper.width = lower.width;
    upper.elevY = lower.elevY + height;
    upper.height = total - height;
    upper.unitDividers = [...lower.unitDividers];
    upper.doors = lower.doors.map(door => ({ ...door, id: uid('door'),
      frontLeafSettings: undefined, unitId: undefined,
      kind: door.kind === 'lift' ? 'door' : door.kind,
      hardwareKind: door.kind === 'lift' ? 'hinged' : door.hardwareKind, drawerRatios: [],
    }));
    upper.handles = lower.handles.flatMap(handle => {
      const source = lower.doors.findIndex(door => door.id === handle.doorId);
      if (source < 0 || (handle.rowIndex ?? 0) > 0) return [];
      return [{ ...handle, id: uid('handle'), doorId: upper.doors[source].id, rowIndex: 0 }];
    });
    lower.tierGroupId = upper.tierGroupId = lower.id;
    lower.tierOriginalDepth = lower.depth;
    lower.height = height;
    wall.boxes.push(upper);
    uppers.push(upper);
  }
}

function restoreSingleTier(wall: Wall, selectedId?: string) {
  // Explicit transition from a genuine smart stepped pair to a single
  // upper tier. Never discard an installed appliance or an unmatched body.
  for(const lower of wall.boxes.filter(b=>b.type==='wall'&&b.steppedGroupId&&!b.tierGroupId)){
    const upper=wall.boxes.find(b=>b.type==='wall-deep'&&b.steppedGroupId===lower.steppedGroupId);
    if(lower.decor||!upper||upper.decor||upper.linkedToBoxId||upper.cornerAssembly||upper.cornerAssemblyOwnerId||upper.unitEditRevision||wall.appliances.some(a=>a.boxId===upper.id||a.boxId===lower.id)||Math.abs(upper.offsetX-lower.offsetX)>.1||Math.abs(upper.width-lower.width)>.1||Math.abs(upper.elevY-lower.elevY-lower.height)>.1)continue;
    lower.height+=upper.height;delete lower.steppedGroupId;wall.boxes=wall.boxes.filter(b=>b.id!==upper.id);
  }
  for (const lower of wall.boxes.filter(b => b.type === 'wall' && b.tierGroupId && (!selectedId || b.id === selectedId || wall.boxes.some(u => u.id === selectedId && u.tierGroupId === b.tierGroupId)))) {
    if(wall.boxes.some(b=>b.tierGroupId===lower.tierGroupId&&(b.decor||b.cornerAssembly||b.cornerAssemblyOwnerId||b.unitEditRevision||wall.appliances.some(a=>a.boxId===b.id))))continue;
    if(lower.tierBeforeStyle){
      for(const member of wall.boxes.filter(b=>b.tierGroupId===lower.id)){
        if(!member.tierBeforeStyle)continue;
        Object.assign(member,member.tierBeforeStyle);
        delete member.tierBeforeStyle;
        delete member.tierGroupId;
      }
      continue;
    }
    const upper = wall.boxes.find(b => b.type === 'wall-deep' && b.tierGroupId === lower.tierGroupId);
    if (!upper || upper.linkedToBoxId || Math.abs(lower.offsetX - upper.offsetX) > .1 || Math.abs(lower.width - upper.width) > .1 || Math.abs(lower.elevY + lower.height - upper.elevY) > .1) continue;
    lower.height += upper.height;
    lower.depth = lower.tierOriginalDepth ?? lower.depth;
    delete lower.tierGroupId;
    delete lower.tierOriginalDepth;
    wall.boxes = wall.boxes.filter(b => b.id !== upper.id);
  }
}

export function applyKitchenStylePreset(
  project: ProjectState,
  presetOrId: string | KitchenStylePreset,
  applyCabinetModel = true,
  _legacySelectedId?: string,
  preserveLayout = false,
): { next: ProjectState; preset: KitchenStylePreset } | null {
  const preset =
    typeof presetOrId === 'string'
      ? KITCHEN_STYLE_PRESETS.find((p) => p.id === presetOrId)
      : presetOrId;
  if (!preset) return null;

  const next: ProjectState = JSON.parse(JSON.stringify(project));
  if(next.ceiling)next.ceiling=createKitchenCeiling(next,preset);
  if (applyCabinetModel) next.designStyle = preset.designStyle;
  next.cabinetFinish = preset.cabinetFinish;
  next.cabinetTexture = preset.cabinetFinish === 'natural-oak' ? 'oak' : preset.cabinetFinish === 'walnut' ? 'walnut' : 'smooth';
  next.backsplashFinish = preset.backsplashFinish;
  next.countertopFinish = preset.countertopFinish;
  next.skipStylePrompt = true;
  next.kitchenStylePresetId=preset.id;
  next.settings = { ...DEFAULT_PROJECT_SETTINGS, ...next.settings };
  if (preset.floorFinish) next.settings.floorFinish=preset.floorFinish;
  if (preset.roughness) {
    next.settings.cabinetRoughness = preset.roughness.cabinet;
    next.settings.countertopRoughness = preset.roughness.countertop;
    next.settings.backsplashRoughness = preset.roughness.backsplash;
    next.settings.cabinetReflection = preset.reflection?.cabinet ?? 1.55 - preset.roughness.cabinet * 1.2;
    next.settings.countertopReflection = preset.reflection?.countertop ?? 1.55 - preset.roughness.countertop * 1.2;
    next.settings.backsplashReflection = preset.reflection?.backsplash ?? 1.55 - preset.roughness.backsplash * 1.2;
  }
  if (applyCabinetModel) {
    next.settings.defaultHoodKind = preset.defaultHoodKind;
  }

  for (const wall of next.walls) {
    // Two-tier reshaping remains explicit; simple visual presets keep countertops and cabinet geometry.
    if (applyCabinetModel&&!preserveLayout) {
      if (preset.twoTierWallCabinets) applyTwoTierWallCabinets(wall);
      else restoreSingleTier(wall);
    }
    // Reconcile hood geometry BEFORE installing the style's handles.
    if(applyCabinetModel)for(const app of wall.appliances){
      if(app.kind==='gas'&&app.hoodKind!==(requiresIntegratedHood(wall,app)?'hidden':preset.defaultHoodKind)){
        clearHoodUnitForGas(wall,app.offsetX,app.offsetX+app.width,app.id);
        app.hoodKind=requiresIntegratedHood(wall,app)?'hidden':preset.defaultHoodKind;syncHoodUnitAboveGas(wall,app);
      }
    }
  }
  // Complete the structural changes before assigning the visual recipe.
  // A subsequent commit must not reflow from the pre-style snapshot.
  const structure=(p:ProjectState)=>JSON.stringify(p.walls.map(w=>[w.boxes.map(b=>[b.id,b.type,b.height,b.elevY,b.depth]),w.appliances.map(a=>[a.id,a.hoodKind])]));
  if (applyCabinetModel && structure(project)!==structure(next)) synchronizeLiveUnitLayouts(project,next,project);
  for (const wall of next.walls) {
    for (const box of wall.boxes) {
      if (box.type === 'fridge') continue;
      if (box.type === 'wall' && preset.upperCabinetFinish) {
        box.finish = preset.upperCabinetFinish;
      } else if (box.type === 'wall-deep') {
        if (preset.wallDeepCabinetFinish) {
          box.finish = preset.wallDeepCabinetFinish;
        } else if (preset.upperCabinetFinish) {
          box.finish = preset.upperCabinetFinish;
        } else {
          delete box.finish;
        }
      } else if (box.type==='tall' && preset.tallCabinetFinish) {
        box.finish=preset.tallCabinetFinish;
      } else {
        delete box.finish;
      }
      const isUpper=box.type==='wall'||box.type==='wall-deep';
      const doorStyle=(isUpper?preset.upperDoorStyle:box.type==='tall'?preset.tallDoorStyle:undefined)??preset.doorStyle;
      const handleStyle=(isUpper?preset.upperHandleStyle:undefined)??preset.handleStyle;

      delete box.color;
      delete box.texture;
      delete box.reflection;
      delete box.roughness;
      if(preset.useCatalogRoughness) box.roughness=catalogMdfMaterial(box.finish??preset.cabinetFinish)?.roughness;
      box.handles=box.handles.filter(h=>box.doors.some(d=>d.id===h.doorId));
      for (const door of box.doors) {
        delete door.finish;
        // Style overrides cover independently editable physical leaves too;
        // keep their opening mechanism, not stale material/handle overrides.
        for(const leaf of Object.values(door.frontLeafSettings??{})){
          delete leaf.finish;
          delete leaf.handle;
          if(leaf.hardwareKind==='push-to-open'&&handleStyle!=='handleless')leaf.hardwareKind='hinged';
          if(leaf.hardwareKind==='hinged'&&handleStyle==='handleless'&&leaf.kind!=='lift')leaf.hardwareKind='push-to-open';
          if(applyCabinetModel&&leaf.doorStyle!=='glass'&&leaf.doorStyle!=='glass-grid')leaf.doorStyle=doorStyle;
        }
        if (!applyCabinetModel) continue;
        if (door.kind === 'door' || door.kind === 'drawer' || door.kind === 'lift') {
          if (door.doorStyle !== 'glass' && door.doorStyle !== 'glass-grid' && door.hardwareKind !== 'pantry-pullout') {
            door.doorStyle = doorStyle;
          }
        }
      }
      box.preferredHandleStyle=handleStyle;
      box.preferredHandleFinish=preset.handleFinish;
      if(applyCabinetModel)box.preferredDoorStyle=doorStyle;
      const profile = handleStyle === 'f-profile' || handleStyle === 'hidden';
      const horizontal = box.doors.filter(door => door.kind === 'drawer' || door.kind === 'lift' ||
        (profile && door.hardwareKind !== 'pantry-pullout' && box.type !== 'tall' && box.type !== 'closet'));
      const horizontalIds = new Set(horizontal.map(door => door.id));
      applyHandlesToBoxDoors(box, [...horizontalIds], handleStyle, 'horizontal');
      applyHandlesToBoxDoors(box, box.doors.filter(door => !horizontalIds.has(door.id)).map(door => door.id),
        handleStyle, 'vertical');
      // Short top leaves receive horizontal pulls in the physical projection.
      normalizeKitchenHandles(box, true);
      if(preset.handleFinish)for(const h of box.handles) h.finish=preset.handleFinish;

    }

  }

  if (!next.cabinetFinish || !CABINET_FINISHES[next.cabinetFinish]) {
    next.cabinetFinish = 'warm-white';
  }

  return { next, preset };
}
