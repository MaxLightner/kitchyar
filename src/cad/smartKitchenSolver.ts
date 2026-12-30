import {applySmartFrames} from './smartFrames';
import {createKitchenCeiling} from './ceiling';
import {boxInKitchenRegion} from './kitchenRegion';
import {planSmartDetails} from './smartDetailPlanning';
import {edgeOf} from './islandLayout';
import { normalizeKitchenHandles } from './frontLeafModel';
import { applyKitchenStylePreset } from './stylePresets';
import { DEFAULT_PROJECT_SETTINGS } from './constants';
import { isLaundryMachine, overlapsSinkDeck, sinkMachineConflict } from './sinkGeometry';
import { defaultHandleLengthCm } from './handleGeometry';
import { MAX_DOOR_CM, MAX_LIFT_DOOR_CM, MIN_DOOR_CM, MIN_LIFT_DOOR_CM } from './constants';
import { getCornerBlockedZonesForWall } from './cornerLogic';
import {
  autoUnitizeBoxForHandles,
  clearHoodUnitForGas,
  compactDisconnectedDoorsInBox,
  ensureHorizontalDoorsAboveSink,
  findParentBoxForAppliance,
  getBoxUsableFrontSpan,
  getBoxEquipmentFrontSpan,
  getWallHorizontalDrawerRatios,
  moveApplianceHierarchically,
  optimizeBoxWithAppliances,
  populateSmartShelvesForBox,
  stripInvalidColumnAndCornerDividers,
  splitAtUnitDividers,
  syncHoodUnitAboveGas,
  uid,
} from './doorRules';
import { getWallColumnSpans } from './openingRules';
import { planFrontModules, plannedFronts } from './unitPlanner';
import { attachUnitContents, installLiveSeams, liveBayFronts, frontsCoverSpan, isVoidUnit, resolveCabinetUnits, unitToBay, planLiveUnitBays, synchronizeLiveUnitLayouts } from './liveUnitLayout';
import { generateKitchenShell, missingSmartEquipment, type SmartShellOptions } from './smartKitchenShell';
import {
  BlockedZone,
  CabinetBox,
  DoorStyle,
  HandleStyle,
  ProjectState,
  RoomColumn,
  Wall,
} from './types';

export interface SmartDesignResult {
  next: ProjectState;
  changed: boolean;
  firstWallId?: string;
  firstBoxId?: string;
  changedBoxes: number;
  placedDoors: number;
  placedHandles: number;
  syncedAppliances: number;
  summary: string;
}

interface Interval {
  startCm: number;
  endCm: number;
}

function subtractIntervals(baseStart: number, baseEnd: number, subtract: Interval[]): Interval[] {
  let spans: Interval[] = [{ startCm: +baseStart.toFixed(1), endCm: +baseEnd.toFixed(1) }];
  const sorted = [...subtract]
    .filter((i) => i.endCm > i.startCm + 0.5)
    .sort((a, b) => a.startCm - b.startCm);

  for (const sub of sorted) {
    const next: Interval[] = [];
    for (const sp of spans) {
      if (sub.endCm <= sp.startCm + 0.5 || sub.startCm >= sp.endCm - 0.5) {
        next.push(sp);
      } else {
        if (sub.startCm - sp.startCm >= 1) {
          next.push({ startCm: sp.startCm, endCm: +sub.startCm.toFixed(1) });
        }
        if (sp.endCm - sub.endCm >= 1) {
          next.push({ startCm: +sub.endCm.toFixed(1), endCm: sp.endCm });
        }
      }
    }
    spans = next;
  }
  return spans;
}

function addUnitDividerIfInterior(box: CabinetBox, posCm: number): void {
  const rounded = +posCm.toFixed(1);
  if (rounded <= 2 || rounded >= box.width - 2) return;
  if (!box.unitDividers.some((u) => Math.abs(u - rounded) < 1.5)) {
    box.unitDividers.push(rounded);
  }
}

function populateVerticalDoorsInSpan(
  box: CabinetBox, startCm: number, endCm: number, doorStyle: DoorStyle,
  allowDrawers = false, variant = 0
): number {
  const units = planFrontModules(startCm,endCm,{allowDrawers,variant});
  let added = 0;
  for (const unit of units) {
    // Build real carcass boundaries first, then one/two fronts inside.
    addUnitDividerIfInterior(box,unit.startCm);
    addUnitDividerIfInterior(box,unit.endCm);
    const fronts=plannedFronts(unit,doorStyle,variant);
    box.doors.push(...fronts);added+=fronts.length;
  }
  return added;
}

function collectBlockedIntervalsForBox(
  box: CabinetBox,
  wall: Wall,
  blockedZones: BlockedZone[],
  columns: RoomColumn[] = []
): Interval[] {
  const usable = getBoxUsableFrontSpan(box, blockedZones);
  const blocked: Interval[] = [];

  if (usable.startCm > 0.5) blocked.push({ startCm: 0, endCm: usable.startCm });
  if (usable.endCm < box.width - 0.5) blocked.push({ startCm: usable.endCm, endCm: box.width });

  for (const cs of getWallColumnSpans(wall, columns)) {
    const vOverlap = box.elevY < cs.elevY + cs.height - 1 && box.elevY + box.height > cs.elevY + 1;
    if (!vOverlap) continue;
    const ls = Math.max(0, +(cs.startCm - box.offsetX).toFixed(1));
    const le = Math.min(box.width, +(cs.endCm - box.offsetX).toFixed(1));
    if (le - ls > 1) blocked.push({ startCm: ls, endCm: le });
  }

  for (const d of box.doors) {
    blocked.push({ startCm: d.startCm, endCm: +(d.startCm + d.widthCm).toFixed(1) });
  }

  // Reserve base dishwasher / washing spaces and upper chimney hood bays
  if (box.type === 'base') {
    for (const app of wall.appliances) {
      if (!['dishwasher', 'washing', 'builtin-oven', 'microwave'].includes(app.kind) ||
          findParentBoxForAppliance(wall, app)?.id !== box.id) continue;
      const ls = Math.max(0, +(app.offsetX - box.offsetX).toFixed(1));
      const le = Math.min(box.width, +(app.offsetX + app.width - box.offsetX).toFixed(1));
      if (le - ls > 2) blocked.push({ startCm: ls, endCm: le });
    }
  } else if (box.type === 'wall' || box.type === 'wall-deep') {
    for (const app of wall.appliances) {
      if (app.kind !== 'gas' || app.hoodKind === 'hidden') continue;
      const ls = Math.max(0, +(app.offsetX - box.offsetX).toFixed(1));
      const le = Math.min(box.width, +(app.offsetX + app.width - box.offsetX).toFixed(1));
      if (le - ls > 2) blocked.push({ startCm: ls, endCm: le });
    }
  }

  return blocked;
}

function ensureApplianceSpanReady(
  box: CabinetBox,
  wall: Wall,
  blockedZones: BlockedZone[],
  doorStyle: DoorStyle,
  defaultHoodKind: 'hidden' | 'chimney'
): { doorsAdded: number; syncedCount: number } {
  let doorsAdded = 0;
  let syncedCount = 0;

  if (box.type === 'base') {
    const usable = getBoxUsableFrontSpan(box, blockedZones);
    const boxApps = wall.appliances
      .filter((app) => {
        const parent = findParentBoxForAppliance(wall, app);
        return parent?.id === box.id;
      })
      .sort((a, b) => a.offsetX - b.offsetX);

    for (const app of boxApps) {
      if (app.kind !== 'sink' && app.kind !== 'gas') continue;

      // Clamp appliance cleanly inside usable box span outside blocked corners
      const minX = box.offsetX + usable.startCm;
      const maxX = Math.max(minX, box.offsetX + usable.endCm - app.width);
      const clampedX = Math.max(minX, Math.min(maxX, app.offsetX));
      if (Math.abs(clampedX - app.offsetX) > 0.5) {
        if (app.kind === 'gas') {
          clearHoodUnitForGas(wall, app.offsetX, app.offsetX + app.width, app.id);
        }
        app.offsetX = +clampedX.toFixed(1);
        syncedCount++;
      }
      app.boxId = box.id;

      const ls = Math.max(0, +(app.offsetX - box.offsetX).toFixed(1));
      const le = Math.min(box.width, +(ls + app.width).toFixed(1));
      const spanW = +(le - ls).toFixed(1);
      if (spanW < 30) continue;

      // Clear any stale interior dividers inside this appliance's footprint
      box.unitDividers = box.unitDividers.filter((u) => u <= ls + 1.5 || u >= le - 1.5);
      addUnitDividerIfInterior(box, ls);
      addUnitDividerIfInterior(box, le);

      const hasDoorsOverAppliance = box.doors.some(
        (d) => !(d.startCm + d.widthCm <= ls + 2 || d.startCm >= le - 2)
      );

      const hasBuiltInBelow = app.kind === 'gas' && boxApps.some(other =>
        (other.kind === 'builtin-oven' || other.kind === 'microwave') &&
        other.offsetX < app.offsetX + app.width && app.offsetX < other.offsetX + other.width);
      if (!hasDoorsOverAppliance && !hasBuiltInBelow) {
        if (app.kind === 'gas') {
          box.doors.push({
            id: uid('door'),
            startCm: ls,
            widthCm: spanW,
            kind: 'drawer',
            doorStyle,
            drawerRatios: [0.22, 0.54],
          });
          doorsAdded++;
        } else if (app.kind === 'sink') {
          doorsAdded += populateVerticalDoorsInSpan(box, ls, le, doorStyle);
        }
      }

      if (app.kind === 'gas') {
        if (!app.hoodKind) app.hoodKind = defaultHoodKind;
        clearHoodUnitForGas(wall, app.offsetX, app.offsetX + app.width, app.id);
        syncHoodUnitAboveGas(wall, app);
        syncedCount++;
      } else if (app.kind === 'sink') {
        const rackUpdated = ensureHorizontalDoorsAboveSink(wall, app.offsetX, app.width);
        if (rackUpdated > 0) syncedCount += rackUpdated;
      }
    }
  }

  return { doorsAdded, syncedCount };
}

// Score the actual manufacturable fronts rather than only the number of boxes.
export function smartFrontBalanceCost(box:CabinetBox,wall:Wall,zones:BlockedZone[]):number{
  const bays=planLiveUnitBays(box,wall,zones);
  const widths=bays.flatMap(b=>liveBayFronts(b,'flat',box))
    .filter(d=>d.kind==='door'&&d.hardwareKind!=='pantry-pullout').map(d=>d.widthCm);
  const mean=widths.length?widths.reduce((a,b)=>a+b,0)/widths.length:50;
  const variance=widths.length?widths.reduce((a,b)=>a+(b-mean)**2,0)/widths.length:0;
  const small=widths.reduce((n,w)=>n+Math.max(0,40-w)**2,0);
  return bays.reduce((n,bay)=>n+(bay.kind==='corner'&&!bay.corner?100000:bay.kind==='filler'?150+(bay.end-bay.start)*4:bay.kind==='pantry'?30:0),0)+variance*.65+small*.35;
}

function installMissingSmartHandles(
  box: CabinetBox,
  defaultStyle: HandleStyle
): number {
  if (box.type === 'fridge') return 0;
  const isWall = box.type === 'wall' || box.type === 'wall-deep';
  let added = 0;
  defaultStyle=box.preferredHandleStyle??defaultStyle;

  for (const door of box.doors) {
    if (door.kind === 'fridge' || door.kind === 'open' || door.kind === 'rail') continue;

    if (door.kind === 'drawer' || (door.kind === 'lift' && door.drawerRatios.length > 0)) {
      const rowCount = door.drawerRatios.length + 1;
      for (let r = 0; r < rowCount; r++) {
        const exists = box.handles.some((h) => h.doorId === door.id && (h.rowIndex ?? 0) === r);
        if (exists) continue;
        box.handles.push({
          id: uid('hnd'),
          doorId: door.id,
          rowIndex: r,
          xRatio: 0.5,
          yRatio: door.kind === 'lift' ? 0.78 : 0.5,
          orient: 'horizontal',
          style: defaultStyle,
          lengthCm: defaultHandleLengthCm(defaultStyle),
        });
        added++;
      }
      continue;
    }

    if (door.kind === 'lift') {
      const exists = box.handles.some((h) => h.doorId === door.id);
      if (exists) continue;
      box.handles.push({
        id: uid('hnd'),
        doorId: door.id,
        rowIndex: 0,
        xRatio: 0.5,
        yRatio: 0.86,
        orient: 'horizontal',
        style: defaultStyle,
        lengthCm: defaultHandleLengthCm(defaultStyle),
      });
      added++;
      continue;
    }

    const exists = box.handles.some((h) => h.doorId === door.id);
    if (exists) continue;
    const isPantry = door.hardwareKind === 'pantry-pullout';
    const xRatio = isPantry ? 0.5 : door.hingeSide === 'right' ? 0.14 : 0.86;
    const yRatio = isPantry ? 0.5 : isWall ? 0.82 : 0.18;
    box.handles.push({
      id: uid('hnd'),
      doorId: door.id,
      rowIndex: 0,
      xRatio,
      yRatio,
      orient: 'vertical',
      style: defaultStyle,
      lengthCm: defaultHandleLengthCm(defaultStyle),
    });
    added++;
  }

  return added;
}

/**
 * Automatically lays out balanced doors, drawers, dish-racks, chimney hoods,
 * unit dividers, and symmetrical handles across the entire kitchen while
 * preserving corner clearances and existing walls/openings/appliances.
 */
export function applySmartKitchenDesign(project: ProjectState, options: SmartShellOptions = {}): SmartDesignResult {
  let next: ProjectState = JSON.parse(JSON.stringify(project));
  if (!next.walls.length) {
    return {
      next,
      changed: false,
      changedBoxes: 0,
      placedDoors: 0,
      placedHandles: 0,
      syncedAppliances: 0,
      summary: 'ابتدا دیوار و کابینت‌ها را رسم کنید تا طراحی هوشمند اجرا شود',
    };
  }

  const preset=options.stylePreset;
  if(preset){
    next.designStyle=preset.designStyle;
    next.settings={...DEFAULT_PROJECT_SETTINGS,...next.settings,defaultHoodKind:preset.defaultHoodKind};
  }
  const shell=generateKitchenShell(next,options);
  if(options.details?.region){
    next.kitchenRegion={...options.details.region};
    next.ceiling=next.ceiling?{...next.ceiling,region:options.details.region}:createKitchenCeiling(next,preset,options.details.region);
  }
  if(preset?.designStyle==='modern'&&preset.smartLayout==='integrated'&&!project.settings?.underCabinetLightMode){
    const existing=new Set(project.walls.flatMap(w=>w.boxes.map(b=>b.id)));
    for(const wall of next.walls)for(const box of wall.boxes){
      if(!existing.has(box.id)&&box.smartGenerated&&(box.type==='wall'||box.type==='wall-deep')&&!box.linkedToBoxId&&!box.lighting&&boxInKitchenRegion(wall,box,options.details?.region)){
        box.lighting={mode:'linear',intensity:1};
      }
    }
  }
  const detail=planSmartDetails(next,options.details,preset);next=detail.next;
  const totalBoxes=next.walls.reduce((sum,w)=>sum+w.boxes.filter(b=>b.type!=='fridge').length,0);
  if (!totalBoxes||options.details?.region&&!next.walls.some(w=>w.boxes.some(b=>boxInKitchenRegion(w,b,options.details?.region)&&b.type!=='fridge'))) return {next,changed:false,changedBoxes:0,placedDoors:0,placedHandles:0,syncedAppliances:0,
    summary:'فضای قابل استفاده برای یونیت پیدا نشد؛ ابعاد دیوار و بازشوها را بررسی کنید.'};

  const designStyle = next.designStyle || 'modern';
  const targetDoorStyle: DoorStyle = preset?.doorStyle??(designStyle === 'neoclassic' ? 'cnc' : 'flat');
  const targetHandleStyle: HandleStyle = preset?.handleStyle??(designStyle === 'neoclassic' ? 'knob' : 'simple');
  const defaultHoodKind = next.settings?.defaultHoodKind || 'chimney';

  let changedBoxes = shell.boxesAdded+detail.added;
  let placedDoors = 0;
  let placedHandles = 0;
  let syncedAppliances = 0;

  const columns = next.columns || [];
  // Live layouts are not passed through legacy door-moving logic. Evaluate the
  // actual derived bays, then reflow once before generating fronts.
  const hasLive=next.walls.some(w=>w.boxes.some(b=>b.liveUnitLayout));
  if(hasLive){
    for(const wall of next.walls){
      const zones=getCornerBlockedZonesForWall(wall,next.walls,next.cornerOwners);
      for(const box of wall.boxes.filter(b=>b.type==='base'&&b.liveUnitLayout&&boxInKitchenRegion(wall,b,options.details?.region))){
        // Repair invalid auto-generated old placements. Do not delete or
        // relocate manually installed equipment. Newly placed laundry
        // machines are not repeatedly pushed toward the sink by balancing.
        for(const machine of wall.appliances.filter(a=>a.boxId===box.id&&a.smartGenerated&&isLaundryMachine(a))){
          if(!wall.appliances.some(a=>a.kind==='sink'&&sinkMachineConflict(machine,a,wall)))continue;
          const moved=moveApplianceHierarchically(wall,next.walls,machine.id,machine.offsetX,next.cornerOwners,{exact:true});
          if(moved)syncedAppliances++;
          else{wall.appliances=wall.appliances.filter(a=>a.id!==machine.id);syncedAppliances++;}
        }
        for(const app of wall.appliances.filter(a=>a.boxId===box.id&&a.smartGenerated&&['sink','gas'].includes(a.kind))){
          if(options.equipment||options.pins?.[app.kind as 'gas'|'sink'])continue;
          const original=app.offsetX;
          const usable=getBoxEquipmentFrontSpan(box,zones);
          const cost=(w:Wall,b:CabinetBox,x:number)=>smartFrontBalanceCost(b,w,zones)+Math.abs(x-original)*.18;
          let best=original,bestCost=cost(wall,box,original);
          const candidates=[box.offsetX,box.offsetX+box.width-app.width];
          for(let offset=-30;offset<=30;offset++)candidates.push(original+offset);
          for(const x of candidates){
            if(Math.abs(x-original)>30.05||x<box.offsetX+usable.startCm-.05||x+app.width>box.offsetX+usable.endCm+.05)continue;
            const trial=structuredClone(wall),b=trial.boxes.find(q=>q.id===box.id)!;
            const move=moveApplianceHierarchically(trial,next.walls.map(w=>w.id===wall.id?trial:w),app.id,x,next.cornerOwners,{exact:true});
            if(!move||Math.abs(move.offsetX-x)>.05)continue;
            if(app.kind==='gas'&&trial.boxes.some(q=>q.type==='fridge'&&x<q.offsetX+q.width+40&&x+app.width>q.offsetX-40))continue;
            if(trial.appliances.some(a=>a.kind===(app.kind==='gas'?'sink':'gas')&&x<a.offsetX+a.width+30&&x+app.width>a.offsetX-30))continue;
            if(app.kind==='sink'){
              const shifted=trial.appliances.find(a=>a.id===app.id)!;
              // Never introduce tray overlap merely to equalize fronts.
              if(trial.appliances.some(a=>isLaundryMachine(a)&&(sinkMachineConflict(a,shifted,trial)||overlapsSinkDeck(a,shifted)&&!overlapsSinkDeck(a,app))))continue;
            }
            const score=cost(trial,b,x);
            if(score<bestCost-.01){best=x;bestCost=score;}
          }
          if(Math.abs(best-original)>.05&&moveApplianceHierarchically(wall,next.walls,app.id,best,next.cornerOwners,{exact:true}))syncedAppliances++;
        }
      }
    }
    // Synchronize from the original project, not from provisional auto seams.
    synchronizeLiveUnitLayouts(project,next,project);
  }

  for (const wall of next.walls) {
    if(wall.island?.edges&&edgeOf(wall,'front').kind!=='doors')continue;
    const blockedZones = getCornerBlockedZonesForWall(wall, next.walls, next.cornerOwners);

    // 1) Optimize loose dishwasher/washing positions AND nudge gas/sink to eliminate dead <30cm slivers
    for (const box of wall.boxes) {
      if (box.type !== 'base'||box.decor||box.cornerAssembly||box.cornerAssemblyOwnerId||!boxInKitchenRegion(wall,box,options.details?.region)) continue;
      if (box.liveUnitLayout || options.equipment && wall.appliances.some(a=>!a.smartGenerated&&findParentBoxForAppliance(wall,a)?.id===box.id)) continue;
      const opt = optimizeBoxWithAppliances(wall, next.walls, box, next.cornerOwners);
      if (opt.ok) syncedAppliances++;

      // Nudge gas/sink by a few cm if an unusable <30cm sliver sits on either side
      const usableBox = getBoxUsableFrontSpan(box, blockedZones);
      const boxApps = wall.appliances
        .filter((a) => (a.kind === 'gas' || a.kind === 'sink') && findParentBoxForAppliance(wall, a)?.id === box.id)
        .sort((a, b) => a.offsetX - b.offsetX);
      for (const app of boxApps) {
        const minGlobal = +(box.offsetX + usableBox.startCm).toFixed(1);
        const maxGlobal = +(box.offsetX + usableBox.endCm - app.width).toFixed(1);
        const leftGap = +(app.offsetX - minGlobal).toFixed(1);
        const rightGap = +(maxGlobal - app.offsetX).toFixed(1);
        if (leftGap > 0.5 && leftGap < MIN_DOOR_CM && (maxGlobal - minGlobal === 0 || maxGlobal - minGlobal >= MIN_DOOR_CM)) {
          if (moveApplianceHierarchically(wall, next.walls, app.id, minGlobal, next.cornerOwners, { exact: true })) {
            syncedAppliances++;
          }
        } else if (rightGap > 0.5 && rightGap < MIN_DOOR_CM && (maxGlobal - minGlobal === 0 || maxGlobal - minGlobal >= MIN_DOOR_CM)) {
          if (moveApplianceHierarchically(wall, next.walls, app.id, maxGlobal, next.cornerOwners, { exact: true })) {
            syncedAppliances++;
          }
        }
      }
    }

    // 2) Ensure sink & gas spans, drawers under gas, chimney/hidden hood bays, and over-sink dish racks
    for (const box of wall.boxes) {
      if (box.type === 'fridge'||box.decor||box.cornerAssembly||box.cornerAssemblyOwnerId||!boxInKitchenRegion(wall,box,options.details?.region)) continue;
      if (box.liveUnitLayout||box.decor||box.cornerAssembly||box.cornerAssemblyOwnerId) continue;
      const prevDoors = box.doors.length;
      const res = ensureApplianceSpanReady(
        box,
        wall,
        blockedZones,
        targetDoorStyle,
        defaultHoodKind
      );
      placedDoors += res.doorsAdded;
      syncedAppliances += res.syncedCount;
      if (box.doors.length !== prevDoors || res.syncedCount > 0) changedBoxes++;
    }

    // 3) Fill remaining empty bays on base, tall, closet, and wall cabinets cleanly (excluding columns!)
    for (const box of wall.boxes) {
      if (box.type === 'fridge'||box.decor||box.cornerAssembly||box.cornerAssemblyOwnerId||!boxInKitchenRegion(wall,box,options.details?.region)) continue;
      if (box.liveUnitLayout) {
        const bays=resolveCabinetUnits(box,wall,blockedZones).map(unitToBay);
        if(!box.units?.length)installLiveSeams(box,bays);

        let added=0;
        for(const bay of bays) {
          const existing=box.doors.filter(d=>d.startCm<bay.end-.05&&d.startCm+d.widthCm>bay.start+.05);
          if(existing.length){
            if(box.wardrobePlan||box.linkedToBoxId||bay.kind==='corner'||bay.kind==='oven'||isVoidUnit(bay)||frontsCoverSpan(existing,bay.start,bay.end)&&existing.every(d=>d.kind!=='door'||d.manualFrontSize||d.widthCm<=MAX_DOOR_CM+.05||box.type==='tall'&&d.widthCm<80&&existing.length===1||d.hardwareKind==='pantry-pullout'))continue;
            const ids=new Set(existing.map(d=>d.id));
            box.doors=box.doors.filter(d=>!ids.has(d.id));box.handles=box.handles.filter(h=>!ids.has(h.doorId));
          }
          const fronts=liveBayFronts(bay,existing[0]?.doorStyle??targetDoorStyle,box);
          if(existing[0]?.finish)for(const d of fronts)d.finish=existing[0].finish;
          box.doors.push(...fronts);
          added+=fronts.length;
        }
        box.doors.sort((a,b)=>a.startCm-b.startCm);
        if(box.smartGenerated)for(const door of box.doors)door.doorStyle=targetDoorStyle;
        placedDoors+=added;
        const handles=installMissingSmartHandles(box,targetHandleStyle);
        const corrected=normalizeKitchenHandles(box,true);
        placedHandles+=handles;
        if(corrected)changedBoxes++;
        const shelves=populateSmartShelvesForBox(box,wall,blockedZones);
        attachUnitContents(box);
        if(added||handles||shelves)changedBoxes++;
        continue;
      }
      const prevDoorCount = box.doors.length;
      stripInvalidColumnAndCornerDividers(wall, box, blockedZones, columns);

      const blocked = collectBlockedIntervalsForBox(box, wall, blockedZones, columns);
      const freeSpans = subtractIntervals(0, box.width, blocked);

      for (const sp of freeSpans.flatMap(b => splitAtUnitDividers(box, b.startCm, b.endCm))) {
        const w = +(sp.endCm - sp.startCm).toFixed(1);
        if (w < MIN_DOOR_CM - 0.1) continue;

        if (
          designStyle === 'modern' &&
          (box.type === 'wall' || box.type === 'wall-deep') &&
          !box.linkedToBoxId &&
          w >= MIN_LIFT_DOOR_CM - 0.1 &&
          w <= MAX_LIFT_DOOR_CM + 0.1
        ) {
          addUnitDividerIfInterior(box, sp.startCm);
          addUnitDividerIfInterior(box, sp.endCm);
          const wallRatios = getWallHorizontalDrawerRatios(box);
          box.doors.push({
            id: uid('door'),
            startCm: sp.startCm,
            widthCm: w,
            kind: 'lift',
            doorStyle: targetDoorStyle,
            hardwareKind: wallRatios.length > 0 ? 'lift-bifold' : 'hinged',
            drawerRatios: wallRatios,
          });
          placedDoors++;
        } else {
          if (sp.startCm > 2) addUnitDividerIfInterior(box, sp.startCm);
          if (sp.endCm < box.width - 2) addUnitDividerIfInterior(box, sp.endCm);
          placedDoors += populateVerticalDoorsInSpan(box, sp.startCm, sp.endCm, targetDoorStyle, box.type==='base',next.smartLayoutVariant??0);
        }
      }

      // Pack & compact any leftover dead <30cm slivers across open bays
      compactDisconnectedDoorsInBox(box, blockedZones, wall, next.walls, next.cornerOwners);

      box.doors.sort((a, b) => a.startCm - b.startCm);
      box.unitDividers.sort((a, b) => a - b);

      // Ensure structural unit dividers separate drawers/lifts from adjacent hinged bays
      for (const d of box.doors) {
        if (d.kind === 'drawer' || d.kind === 'lift') {
          addUnitDividerIfInterior(box, d.startCm);
          addUnitDividerIfInterior(box, d.startCm + d.widthCm);
        }
      }

      // Cleanly unitize contiguous door bays for paired hinges & strip blocked-corner double dividers
      const unitizeRes = autoUnitizeBoxForHandles(box, blockedZones);
      stripInvalidColumnAndCornerDividers(wall, box, blockedZones, columns);

      // Enforce <=60cm horizontal lift leaf height on existing wall lift doors too
      if (box.type === 'wall' || box.type === 'wall-deep') {
        const expectedLiftRatios = getWallHorizontalDrawerRatios(box);
        for (const d of box.doors) {
          if (d.kind === 'lift' && expectedLiftRatios.length > 0 && d.drawerRatios.length === 0) {
            d.drawerRatios = [...expectedLiftRatios];
          }
        }
      }

      // Smart internal shelving for wall lift, wall hinged (1..3), and base non-sink hinged (1)
      const shelvesAdded = populateSmartShelvesForBox(box, wall, blockedZones);
      const handlesAdded = installMissingSmartHandles(box, targetHandleStyle);
      const corrected=normalizeKitchenHandles(box,true);
      if(corrected)changedBoxes++;
      placedHandles += handlesAdded;

      if (
        box.doors.length !== prevDoorCount ||
        unitizeRes.addedDividers.length > 0 ||
        handlesAdded > 0 ||
        shelvesAdded > 0
      ) {
        changedBoxes++;
      }
    }
  }

  // Apply material and hardware ONLY after the style-aware shell, appliances
  // and carcasses are solved. Ordinary styling never invokes the shell.
  if(preset){
    synchronizeLiveUnitLayouts(project,next,project);
    const styled=applyKitchenStylePreset(next,preset,true,undefined,true);
    if(styled){next=styled.next;changedBoxes++;}
  }
  // Reference glass is a distinct display accent, not a finish applied to every front.
  if(preset?.displayGlassStyle){
    const candidates=next.walls.flatMap(w=>w.boxes.filter(b=>b.smartGenerated&&['wall','wall-deep','tall'].includes(b.type)&&boxInKitchenRegion(w,b,options.details?.region)&&!b.linkedToBoxId&&!b.decor).flatMap(b=>(b.units??[]).filter(u=>u.kind==='cabinet'&&!u.applianceIds.length).map(u=>({b,u,doors:b.doors.filter(d=>d.unitId===u.id&&d.kind==='door'&&d.widthCm>=40&&d.widthCm<=60)})))).filter(c=>c.doors.length).sort((a,b)=>Number(a.b.type==='tall')-Number(b.b.type==='tall')||b.doors.length-a.doors.length);
    const choice=candidates[0];if(choice){for(const d of choice.doors)d.doorStyle=preset.displayGlassStyle;changedBoxes++;}
  }
  changedBoxes+=applySmartFrames(next,preset,options.details?.region);
  if(options.details?.countertop)next.countertopFinish=options.details.countertop;
  if(options.details?.region)for(const w of next.walls){
    const old=project.walls.find(q=>q.id===w.id);if(!old)continue;
    for(const b of old.boxes.filter(b=>!boxInKitchenRegion(old,b,options.details?.region))){
      const prior=structuredClone(b);if(preset&&!prior.finish)prior.finish=project.cabinetFinish??'warm-white';
      const i=w.boxes.findIndex(q=>q.id===b.id);if(i>=0)w.boxes[i]=prior;else w.boxes.push(prior);
      for(const app of old.appliances.filter(a=>a.boxId===b.id)){const j=w.appliances.findIndex(q=>q.id===app.id);if(j>=0)w.appliances[j]=structuredClone(app);else w.appliances.push(structuredClone(app));}
    }
  }
  // Clear stale sub-selections in case door ids shifted
  next.doorsLocked = false;
  next.doorsHidden = false;
  next.selectedDoorId = null;
  next.selectedHandleId = null;
  next.selectedUnit = null;

  const firstWall = next.walls.find((w) => w.boxes.some((b) => b.type !== 'fridge')) || next.walls[0];
  const firstBox = firstWall?.boxes.find((b) => b.type !== 'fridge') || firstWall?.boxes[0];
  const changed = JSON.stringify(next.ceiling)!==JSON.stringify(project.ceiling)||shell.appliancesAdded>0 || shell.boxesAdded>0 || changedBoxes > 0 || placedDoors > 0 || placedHandles > 0 || syncedAppliances > 0;

  const missing = missingSmartEquipment(next,options);
  const labels={fridge:'یخچال',sink:'سینک',gas:'گاز',washing:'لباسشویی',dishwasher:'ظرفشویی','builtin-oven':'فر',microwave:'مایکروفر'};
  const warning = missing.length ? ` — فضای مناسب برای ${missing.map(k=>labels[k]).join('، ')} پیدا نشد` : '';
  const summary = shell.boxesAdded ? `تکمیل طرح: ${shell.boxesAdded} باکس، ${shell.appliancesAdded} تجهیز و ${placedDoors} در/کشو ساخته شد` :
    placedDoors > 0 || placedHandles > 0
      ? `طراحی هوشمند انجام شد: ${placedDoors} درب/کشو و ${placedHandles} دستگیره چیده و گاز/سینک تنظیم شد`
      : shell.appliancesAdded ? `${shell.appliancesAdded} تجهیز اضافه شد` : 'چیدمان هوشمند کابینت‌ها به‌روزرسانی شد';

  return {
    next,
    changed,
    firstWallId: firstWall?.id,
    firstBoxId: firstBox?.id,
    changedBoxes,
    placedDoors,
    placedHandles,
    syncedAppliances,
    summary: summary + warning+(detail.warnings.length?' — '+detail.warnings.join('؛ '):''),
  };
}

