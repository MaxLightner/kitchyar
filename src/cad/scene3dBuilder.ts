import { nativeFront } from '../unitBuilder/nativeFront';
import type { GeometryBox3D, UnitAssembly } from '../unitBuilder/types';
import {addFixtures} from "./fixtureScene";
import { buildAssemblyPreviewGroup } from '../unitBuilder/adapters';
import {buildCeiling3D} from './ceiling3d';
import {cooktopForWidth,cooktopPhysicalWidth} from './cooktopDimensions';
import {makeDecorObject} from './decorObjectMeshes';
import {islandBoardParts,islandSlab,edgeOf,edgeExtension} from './islandLayout';
import {decorPolygon} from './detailUnits';
import {assetMaterial} from './assetLibrary';
import {libraryMaps} from './materials3d';
import type { LibraryHandleFinishId } from './assetLibrary';
import {buildLibraryHandle} from './libraryHandleMeshes';
import { frontPanelHandles } from './frontLeafModel';
import { isSharedWardrobe, wardrobeOpeningBounds } from './wardrobeGeometry';
import { sinkLayout, sinkScale, sinkMirrored, applianceSupport } from './sinkGeometry';
import { CABINET_BOARD_CM, CABINET_BACK_CM } from './constants';
import { buildDrawerParts } from './carcassParts';
import {resolveUnit} from '../components/workshop/cad/engine';
import {getMaterial as workshopMaterial} from '../components/workshop/cad/materials';
import {workshopSolid} from '../components/workshop/cad/solid';
import {workshopFinish} from './workshopBridge';
import { buildUnitCarcasses } from './unitManufacturing';
import { builtinInstallation } from './builtinInstallation';
import { cornerAssemblyPlan,cornerCountertopPolygons } from './cornerAssembly';
import { drawerMountingBounds, drawerSupportSeams } from './drawerMounting';
import { fitHandleLengthCm } from './handleGeometry';
import * as THREE from 'three';
import {
  APPLIANCE_CONFIGS,
  APRON_SINK_DEPTH_CM,
  CORNER_FILLER_CM,
  DEFAULT_COLUMN_DEPTH_CM,
  FRIDGE_FRAME_CM,
  FRIDGE_MODELS,
} from './constants';
import {
  analyzeCornerJunction,
  detectCornerJunctions,
  getCornerBlockedZonesForWall,
  getWallVectors,
} from './cornerLogic';
import {
  applyHandlesToBoxDoors,
  canDoorOpenIn3D,
  computeWallBacksplashSpans,
  doesFridgeTouchCabinet,
  getBoxCarpentryElements,
  getBoxFrameInsets,
  getDoorFrontPanels,
  effectiveInteriorShelves,
  findParentBoxForAppliance,
  effectiveHoodKind,
  getUnitsInBox,
  isDividerNearBlockedCorner,
  isDoorAdjacentToInsideCorner,
} from './doorRules';
import { buildDining3D, buildTelevisionSet3D, createDiningMaterials } from './dining3d';
import { readSurfaceFinish } from './surfaceFinish';
import { bakeKitchenOcclusion, kitchenOcclusionGeometryKey } from './kitchenOcclusion';
import { addCeilingFillLights, addKitchenLightDecal } from './kitchenLighting';
import { getCabinetLighting, getKitchenCabinetLightMode } from './cabinetLighting';
import { limitKitchenHdrIrradiance } from './kitchenEnvironment';
import { getWallColumnSpans } from './openingRules';
import { createKitchenMaterialPack, getEquipmentEdgeNormalMap, KitchenMaterialPack, isSharedKitchenTexture } from './materials3d';
import { fitAppliance, makeFridge, makeHood, makeCooktop, makeSink, makeWashingMachine, makeDishwasher, toneApplianceMetal } from './applianceModels';
import { fridgeDepthCm, fridgeFrontCm } from './fridgePlacement';
import { createWallVisibilityGeometry, type WallRect } from './wallVisibility';
import {
  createCountertopSectionGeometry,
  createSinkCountertopGeometry,
  expandBasinCutoutOutline,
  normalizeCountertopExtrudeUVs,
} from './countertopGeometry';
import { deriveFloorPolygon } from './floorPolygon';
import { computeDoorHandleSpots } from './handleSpots';
import {
  ApplianceItem,
  BlockedZone,
  CabinetBox,
  CabinetFinishId,
  DoorStyle,
  DoorUnit,
  HandleStyle,
  Orientation,
  ProjectState,
  ToolId,
  Wall,
  WallOpening,
} from './types';

export const CM = 0.01; // 1 cm = 0.01 world meter

export interface Scene3DHitData {
  kind:
    | 'wall'
    | 'ceiling'
    | 'backsplash'
    | 'countertop'
    | 'box'
    | 'door'
    | 'unit'
    | 'unit-div'
    | 'shelf'
    | 'frame'
    | 'handle'
    | 'handle-spot'
    | 'appliance'
    | 'opening'
    | 'column'
    | 'dining'
    | 'decor-object'
    | 'under-cabinet-light'
    | 'box-handle'
    | 'drawer-resize-handle'
    | 'door-seam-handle';
  wallId: string;
  boxId?: string;
  doorId?: string;
  /** Unique animated leaf/drawer part; keeps façade selection tied to doorId. */
  animationId?: string;
  appId?: string;
  subPart?: 'gas' | 'hood';
  openingId?: string;
  columnId?: string;
  diningId?: string;
  decorId?:string;
  lightBoxIds?: string[];
  frameId?: string;
  shelfId?: string;
  handleId?: string;
  spotId?: string;
  rowIndex?: number;
  xRatio?: number;
  yRatio?: number;
  seamCm?: number;
  unitStart?: number;
  unitEnd?: number;
  handleSide?: 'left' | 'right' | 'top' | 'bottom';
  edge?: 'left' | 'right';
  leftDoorId?: string;
  localXCm?: number;
  localYCm?: number;
}

export interface AnimatedDoorHandle {
  doorId: string;
  group: THREE.Group;
  kind: 'hinge-left' | 'hinge-right' | 'lift' | 'bifold' | 'drawer';
  normalSign: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseRotX: number;
  baseRotY: number;
  maxAngle?: number;
  maxSlide?: number;
  lowerLeaf?: THREE.Group;
  liftArms?: Array<{ mesh: THREE.Mesh; fixed: THREE.Vector3; moving: THREE.Vector3 }>;
}

const LIFT_X_AXIS = new THREE.Vector3(1, 0, 0);
const LIFT_Y_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * Quintic ease-in-out curve for damped soft-close ("آرام‌بند") cabinet door motion.
 */
export function easeInOutSoftClose(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/**
 * Applies normalized `[0..1]` open progress to an animated door handle using soft-close easing.
 */
export function applyAnimatedDoorProgress(
  handle: AnimatedDoorHandle,
  rawProgress: number
): void {
  const e = easeInOutSoftClose(rawProgress);
  handle.group.position.set(handle.baseX, handle.baseY, handle.baseZ);
  handle.group.rotation.x = handle.baseRotX;
  handle.group.rotation.y = handle.baseRotY;

  if (handle.kind === 'hinge-left') {
    handle.group.rotation.y =
      handle.baseRotY - handle.normalSign * e * (handle.maxAngle ?? 1.38);
  } else if (handle.kind === 'hinge-right') {
    handle.group.rotation.y =
      handle.baseRotY + handle.normalSign * e * (handle.maxAngle ?? 1.38);
  } else if (handle.kind === 'lift' || handle.kind === 'bifold') {
    const angle = -handle.normalSign * e * (handle.maxAngle ?? 1.25);
    handle.group.rotation.x = handle.baseRotX + angle;
    // Counter-rotate the lower leaf so it hangs vertically from the moving hinge.
    if (handle.lowerLeaf) handle.lowerLeaf.rotation.x = -angle;
    for (const arm of handle.liftArms ?? []) {
      const to = arm.moving.clone().applyAxisAngle(LIFT_X_AXIS, angle).add(handle.group.position);
      const axis = to.clone().sub(arm.fixed);
      arm.mesh.position.copy(arm.fixed).lerp(to, 0.5);
      arm.mesh.scale.y = axis.length();
      arm.mesh.quaternion.setFromUnitVectors(LIFT_Y_AXIS, axis.normalize());
    }
  } else {
    handle.group.position.z =
      handle.baseZ + handle.normalSign * e * (handle.maxSlide ?? 0.34);
  }
}

export interface BuiltKitchenScene {
  root: THREE.Group;
  interactables: THREE.Object3D[];
  animatedDoors: AnimatedDoorHandle[];
  wallTransforms: Map<
    string,
    {
      origin: THREE.Vector3;
      tangent: THREE.Vector3;
      normal: THREE.Vector3;
      rightVec: THREE.Vector3;
      normalSign: 1 | -1;
      lengthCm: number;
      heightCm: number;
    }
  >;
  bounds: THREE.Box3;
  syncOcclusion?: () => void;
  activateOcclusion?: () => void;
  /** Costly source models are populated after the first scene frame. */
  deferredEquipmentJobs?: Array<() => void>;
  /** Replace only affected procedural equipment without rebuilding the room. */
  updateEquipment?: (project: ProjectState) => boolean;
  updateLighting: (project: ProjectState, stage?: number) => void;
}

/** Ignore only lighting state to avoid rebuilding all kitchen meshes when toggling a lamp. */
const LIGHTING_ONLY_KEYS = new Set([
  'lighting', 'underCabinetLight', 'ovenLightOn', 'flameOn', 'underCabinetLightMode',
  'linearLightIntensity', 'halogenLightIntensity', 'facadeLightIntensity', 'facadeLightEnabled',
  'ceilingAreaIntensity', 'ceilingLightIntensities', 'hdrIntensity', 'cameraLightIntensity',
  'ambientLightIntensity', 'enableAmbientLight', 'enableReflections', 'arCalibration',
]);
export function kitchenGeometryKey(project: ProjectState): string {
  return JSON.stringify(project, (key, value) => LIGHTING_ONLY_KEYS.has(key) ? undefined : value);
}


/** Stable room geometry identity. Cosmetic appliance model/finish updates can be
 * applied to their existing holders without reconstructing cabinets, camera,
 * reflections, or other equipment. Structural size/position edits still rebuild. */
export function kitchenStructuralKey(project: ProjectState): string {
  return JSON.stringify(project, function (key, value) {
    if (key === 'equipmentFinish' || key === 'fridgeModel' ||
        key === 'sinkFinish' || key === 'hoodModel' || key === 'hoodFinish' ||
        key === 'cooktopModel') return undefined;
    if (key === 'finish' && this && typeof this === 'object' &&
        'kind' in this && 'offsetX' in this) return undefined;
    return LIGHTING_ONLY_KEYS.has(key) ? undefined : value;
  });
}

export function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (!gl) return true;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer)) {
        return true;
      }
    }
  } catch {
    // ignore probe errors
  }
  return false;
}

export function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (obj.userData.decorAnchor) obj.userData.decorDisposed=true;
    if(obj.userData.fixtureInstance){ // Templates own the geometry and textures.
      const mat=(obj as THREE.Mesh).material;
      for(const m of Array.isArray(mat)?mat:[mat])materials.add(m);
      return;
    }
    if (obj.userData.sharedDecorTemplate) return; // cache owns immutable GLB resources
    if (obj instanceof THREE.InstancedMesh) obj.dispose();
    if (obj.userData.kitchenOcclusionTexture instanceof THREE.Data3DTexture) {
      textures.add(obj.userData.kitchenOcclusionTexture);
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        materials.add(m);
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) textures.add(std.map);
        if (std.roughnessMap) textures.add(std.roughnessMap);
        if (std.bumpMap) textures.add(std.bumpMap);
        if (std.normalMap) textures.add(std.normalMap);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  textures.forEach(t => { if (!isSharedKitchenTexture(t)) t.dispose(); });
  materials.forEach((m) => { if (!m.userData.sharedApplianceMaterial) m.dispose(); });
}

function createFloorTileTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // One complete 100x100cm white porcelain tile per texture repeat.
  ctx.fillStyle = '#fcfcfa';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(223,226,228,0.14)';
  for (let i = 0; i < 64; i++) {
    const x = (i * 73) % 253 + 1;
    const y = (i * 137) % 253 + 1;
    ctx.fillRect(x, y, 1, 1);
  }
  // 2px grout (approximately 8mm per metre on this preview map).
  ctx.strokeStyle = '#d7d9d9';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1, 1);
  tex.anisotropy = 8;
  return tex;
}

function addOutlineHighlight(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  cx: number,
  cy: number,
  cz: number,
  color = 0x4f46e5
) {
  const boxGeo = new THREE.BoxGeometry(w + 0.012, h + 0.012, d + 0.012);
  const edges = new THREE.EdgesGeometry(boxGeo);
  boxGeo.dispose();
  const mat = new THREE.LineBasicMaterial({ color });
  const seg = new THREE.LineSegments(edges, mat);
  seg.position.set(cx, cy, cz);
  parent.add(seg);
}

export function buildHandleMesh(
  style: HandleStyle,
  orient: 'vertical' | 'horizontal',
  lengthCm: number,
  w: number,
  h: number,
  thick: number,
  normalSign: number,
  matDarkChrome: THREE.Material,
  matHiddenTrim: THREE.Material,
  xRatio = 0.5,
  yRatio = 0.5,
  finish?:LibraryHandleFinishId
): THREE.Object3D {
  const grp = new THREE.Group();
  if (style === 'handleless') return grp;
  const libraryHandle=buildLibraryHandle(style,orient,lengthCm,w,h,thick,normalSign,matDarkChrome,xRatio,yRatio,finish);
  if(libraryHandle)return libraryHandle;

  if (style === 'knob') {
    // True half-sphere mushroom/button knob spaced ~1.5cm off the door surface on a narrow neck stem
    const stemLen = 0.015;
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0045, 0.0055, stemLen, 18),
      matDarkChrome
    );
    neck.rotation.x = Math.PI / 2;
    neck.position.z = normalSign * (thick * 0.5 + stemLen * 0.5);

    const headGeo = new THREE.SphereGeometry(0.018, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const head = new THREE.Mesh(headGeo, matDarkChrome);
    head.rotation.x = normalSign > 0 ? Math.PI / 2 : -Math.PI / 2;
    head.position.z = normalSign * (thick * 0.5 + stemLen);
    grp.add(neck, head);
    return grp;
  }

  const lenM = fitHandleLengthCm(style, orient, lengthCm, w / CM, h / CM, xRatio, yRatio) * CM;
  const vertical = orient === 'vertical';
  if (style === 'f-profile') {
    const edge = (vertical ? xRatio : 1 - yRatio) >= 0.5 ? 1 : -1;
    const cross = vertical ? w : h;
    const anchor = vertical ? (xRatio - 0.5) * w : (0.5 - yRatio) * h;
    const along = vertical ? (yRatio - 0.5) * h : (0.5 - xRatio) * w;
    const rail = (width: number, offset: number, depth: number, z: number, material: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(vertical ? width : lenM, vertical ? lenM : width, depth), material);
      const center = edge * (cross / 2 - offset) - anchor;
      mesh.position.set(vertical ? center : along, vertical ? along : center, normalSign * z);
      grp.add(mesh);
    };
    rail(0.025, 0.0125, 0.006, thick / 2 - 0.004, matHiddenTrim);
    rail(0.004, 0.003, 0.010, thick / 2, matDarkChrome);
    rail(0.003, 0.023, 0.004, thick / 2 - 0.002, matDarkChrome);
    return grp;
  }
  if (style === 'hidden' || style === 'tab') {
    const width = vertical ? 0.012 : lenM;
    const height = vertical ? lenM : 0.012;
    const recess = style === 'hidden';
    const strip = new THREE.Mesh(new THREE.BoxGeometry(width, height, recess ? 0.0008 : 0.01),
      recess ? matHiddenTrim : matDarkChrome);
    strip.position.z = normalSign * (thick * 0.5 + (recess ? 0.0006 : 0.006));
    grp.add(strip);
    if (recess) {
      const shadow = new THREE.Mesh(new THREE.BoxGeometry(width * (vertical ? 0.53 : 0.96),
        height * (vertical ? 0.96 : 0.53), 0.0006), matDarkChrome);
      shadow.position.z = normalSign * (thick * 0.5 + 0.0013);
      grp.add(shadow);
    }
    return grp;
  }
  if (style === 'arch') {
    const point = (t: number, z: number) => new THREE.Vector3(vertical ? 0 : t, vertical ? t : 0,
      normalSign * (thick * 0.5 + z));
    const curve = new THREE.QuadraticBezierCurve3(point(-lenM / 2, 0.004), point(0, 0.048), point(lenM / 2, 0.004));
    grp.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.0055, 7, false), matDarkChrome));
    return grp;
  }
  const barGeo =
    orient === 'vertical'
      ? new THREE.BoxGeometry(0.01, lenM, 0.012)
      : new THREE.BoxGeometry(lenM, 0.01, 0.012);
  const bar = new THREE.Mesh(barGeo, matDarkChrome);
  bar.position.set(0, 0, normalSign * (thick * 0.5 + 0.02));
  grp.add(bar);

  const postGeo = new THREE.BoxGeometry(0.008, 0.008, 0.016);
  const offset = lenM * 0.36;
  const p1 = new THREE.Mesh(postGeo, matDarkChrome);
  const p2 = new THREE.Mesh(postGeo, matDarkChrome);
  if (orient === 'vertical') {
    p1.position.set(0, offset, normalSign * (thick * 0.5 + 0.008));
    p2.position.set(0, -offset, normalSign * (thick * 0.5 + 0.008));
  } else {
    p1.position.set(offset, 0, normalSign * (thick * 0.5 + 0.008));
    p2.position.set(-offset, 0, normalSign * (thick * 0.5 + 0.008));
  }
  grp.add(p1, p2);
  return grp;
}

/**
 * Preview the actual handle geometry at the exact positions the Install action
 * would choose. Ghosts live on the rendered door leaves, so they inherit wall
 * transforms and opening animations without modifying the saved project.
 */
export function attachSelectedHandlePreviews(
  built: BuiltKitchenScene,
  project: ProjectState,
  style: HandleStyle,
  orient: Orientation
): THREE.Object3D[] {
  if (project.doorsHidden) return [];
  const selected = new Set(project.multiSelection?.doorIds ?? []);
  if (project.selectedDoorId) selected.add(project.selectedDoorId);
  if (selected.size === 0) return [];

  const candidates = new Map<string, THREE.Mesh[]>();
  for (const node of built.interactables) {
    const data = node.userData as Scene3DHitData;
    if (data.kind !== 'door' || !data.doorId || !selected.has(data.doorId)) continue;
    if (!(node instanceof THREE.Mesh) || !(node.geometry instanceof THREE.BoxGeometry)) continue;
    const key = `${data.wallId}:${data.boxId}:${data.doorId}`;
    if (!candidates.has(key)) candidates.set(key, []);
    candidates.get(key)!.push(node);
  }

  const previews: THREE.Object3D[] = [];
  for (const wall of project.walls) {
    for (const box of wall.boxes) {
      const targetIds = box.doors.filter((door) => selected.has(door.id)).map((door) => door.id);
      if (targetIds.length === 0) continue;
      const previewBox: CabinetBox = {
        ...box,
        doors: box.doors.map((door) => ({ ...door })),
        handles: [],
      };
      applyHandlesToBoxDoors(
        previewBox, targetIds, style, orient, undefined,
        getCornerBlockedZonesForWall(wall, project.walls, project.cornerOwners)
      );
      for (const handle of previewBox.handles) {
        const key = `${wall.id}:${box.id}:${handle.doorId}`;
        const panels = candidates.get(key) ?? [];
        const rowKey = `${handle.doorId}:row:${handle.rowIndex ?? 0}`;
        const rowPanels = panels.filter((panel) => panel.userData.animationId === rowKey);
        const options = rowPanels.length > 0 ? rowPanels : panels;
        const panel = options.reduce<THREE.Mesh | null>((best, node) => {
          const size = (node.geometry as THREE.BoxGeometry).parameters;
          const area = size.width * size.height;
          if (!best) return node;
          const old = (best.geometry as THREE.BoxGeometry).parameters;
          return area > old.width * old.height ? node : best;
        }, null);
        if (!panel) continue;
        const size = (panel.geometry as THREE.BoxGeometry).parameters;
        const normalSign = built.wallTransforms.get(wall.id)?.normalSign ?? 1;
        const material = new THREE.MeshStandardMaterial({
          color: 0x0d9488,
          metalness: 0.56,
          roughness: 0.23,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        });
        const preview = buildHandleMesh(
          handle.style, handle.orient, handle.lengthCm || 16,
          size.width, size.height, CABINET_BOARD_CM * CM, normalSign, material, material, handle.xRatio, handle.yRatio
        );
        preview.position.set(
          (handle.xRatio - 0.5) * size.width,
          (0.5 - handle.yRatio) * size.height,
          normalSign * 0.006
        );
        preview.userData = { previewOnly: true, doorId: handle.doorId };
        panel.add(preview);
        previews.push(preview);
      }
    }
  }
  return previews;
}

export interface HandleSpotOverlaySet {
  overlays: THREE.Object3D[];
  spotInteractables: THREE.Object3D[];
  setHoveredSpot: (spotId: string | null) => void;
  dispose: () => void;
}

/**
 * Attaches visible interactive handle candidate markers onto rendered 3D door leaves
 * using the exact same `computeDoorHandleSpots` coordinates as 2D FrontCanvas.
 */
export function attachHandleCandidateSpots(
  built: BuiltKitchenScene,
  project: ProjectState
): HandleSpotOverlaySet {
  const overlays: THREE.Object3D[] = [];
  const spotInteractables: THREE.Object3D[] = [];
  if (project.doorsHidden) {
    return { overlays, spotInteractables, setHoveredSpot: () => {}, dispose: () => {} };
  }

  const candidates = new Map<string, THREE.Mesh[]>();
  for (const node of built.interactables) {
    const data = node.userData as Scene3DHitData;
    if (data.kind !== 'door' || !data.doorId) continue;
    if (!(node instanceof THREE.Mesh) || !(node.geometry instanceof THREE.BoxGeometry)) continue;
    const key = `${data.wallId}:${data.boxId}:${data.doorId}`;
    if (!candidates.has(key)) candidates.set(key, []);
    candidates.get(key)!.push(node);
  }

  const matRingIdle = new THREE.MeshBasicMaterial({
    color: 0x0f766e,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthTest: false,
  });
  const matDotIdle = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthTest: false,
  });
  const matRingOccupied = new THREE.MeshBasicMaterial({
    color: 0x059669,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthTest: false,
  });
  const matRingHover = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.98,
    side: THREE.DoubleSide,
    depthTest: false,
  });
  const matHit = new THREE.MeshBasicMaterial({
    visible: false,
    side: THREE.DoubleSide,
  });

  const ringGeo = new THREE.RingGeometry(0.016, 0.025, 20);
  const dotGeo = new THREE.CircleGeometry(0.014, 16);
  const hitGeo = new THREE.CircleGeometry(0.044, 16);

  const ringBySpotId = new Map<string, { ring: THREE.Mesh; occupied: boolean }>();

  for (const wall of project.walls) {
    const normalSign = built.wallTransforms.get(wall.id)?.normalSign ?? 1;
    for (const box of wall.boxes) {
      if (box.type === 'fridge') continue;
      for (const door of box.doors) {
        if (door.kind === 'fridge' || door.kind === 'open' || door.kind === 'rail') continue;
        const spots = computeDoorHandleSpots(box, door);
        if (!spots.length) continue;

        const key = `${wall.id}:${box.id}:${door.id}`;
        const panels = candidates.get(key) ?? [];

        for (const sp of spots) {
          const rowKey = `${door.id}:row:${sp.rowIndex}`;
          const rowPanels = panels.filter((p) => p.userData.animationId === rowKey);
          const options = rowPanels.length > 0 ? rowPanels : panels;
          const panel = options.reduce<THREE.Mesh | null>((best, node) => {
            const size = (node.geometry as THREE.BoxGeometry).parameters;
            const area = size.width * size.height;
            if (!best) return node;
            const old = (best.geometry as THREE.BoxGeometry).parameters;
            return area > old.width * old.height ? node : best;
          }, null);
          if (!panel) continue;

          const size = (panel.geometry as THREE.BoxGeometry).parameters;
          const occupied = box.handles.some(
            (h) =>
              h.doorId === door.id &&
              (h.rowIndex ?? 0) === sp.rowIndex &&
              Math.abs(h.xRatio - sp.xRatio) < 0.1 &&
              Math.abs(h.yRatio - sp.yRatio) < 0.1
          );

          const marker = new THREE.Group();
          marker.position.set(
            (sp.xRatio - 0.5) * size.width,
            (0.5 - sp.yRatio) * size.height,
            normalSign * (size.depth * 0.5 + 0.008)
          );
          if (normalSign < 0) marker.rotation.y = Math.PI;

          const dot = new THREE.Mesh(dotGeo, matDotIdle);
          dot.renderOrder = 18;
          const ring = new THREE.Mesh(ringGeo, occupied ? matRingOccupied : matRingIdle);
          ring.renderOrder = 19;
          const hitMesh = new THREE.Mesh(hitGeo, matHit);
          hitMesh.userData = {
            kind: 'handle-spot',
            wallId: wall.id,
            boxId: box.id,
            doorId: door.id,
            spotId: sp.spotId,
            rowIndex: sp.rowIndex,
            xRatio: sp.xRatio,
            yRatio: sp.yRatio,
          } as Scene3DHitData;

          marker.add(dot, ring, hitMesh);
          panel.add(marker);
          overlays.push(marker);
          spotInteractables.push(hitMesh);
          ringBySpotId.set(sp.spotId, { ring, occupied });
        }
      }
    }
  }

  let prevHover: string | null = null;
  const setHoveredSpot = (spotId: string | null) => {
    if (prevHover === spotId) return;
    if (prevHover) {
      const oldEntry = ringBySpotId.get(prevHover);
      if (oldEntry) {
        oldEntry.ring.material = oldEntry.occupied ? matRingOccupied : matRingIdle;
        oldEntry.ring.scale.setScalar(1);
      }
    }
    prevHover = spotId;
    if (spotId) {
      const entry = ringBySpotId.get(spotId);
      if (entry) {
        entry.ring.material = matRingHover;
        entry.ring.scale.setScalar(1.35);
      }
    }
  };

  const dispose = () => {
    for (const ov of overlays) {
      ov.parent?.remove(ov);
    }
    ringGeo.dispose();
    dotGeo.dispose();
    hitGeo.dispose();
    matRingIdle.dispose();
    matDotIdle.dispose();
    matRingOccupied.dispose();
    matRingHover.dispose();
    matHit.dispose();
  };

  return { overlays, spotInteractables, setHoveredSpot, dispose };
}

function applianceAppearanceKey(item: ApplianceItem, equipmentFinish: string): string {
  return JSON.stringify([
    item.sinkModel, item.sinkFinish, item.cooktopModel, item.hoodModel,
    item.hoodFinish, item.hoodKind, item.finish, equipmentFinish,
  ]);
}

/** Dispose per-model geometry without destroying room-wide material instances. */
function disposeReplacedEquipment(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    geometries.add(node.geometry);
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
      if (mat.userData.applianceInstanceMaterial) materials.add(mat);
    }
  });
  geometries.forEach(geo => geo.dispose());
  materials.forEach(mat => mat.dispose());
}

export function buildKitchen3DScene(
  project: ProjectState,
  opts: { doorOpenProgress?: number; hideFloor?: boolean; hideBacksplash?: boolean; floorOpacity?: number; tool?: ToolId; onTextureReady?: () => void; deferOcclusion?: boolean; deferEquipment?: boolean } = {}
): BuiltKitchenScene {
  const root = new THREE.Group();
  const interactables: THREE.Object3D[] = [];
  const animatedDoors: AnimatedDoorHandle[] = [];
  const deferredEquipmentJobs: Array<() => void> = [];
  const applianceViews = new Map<string, { signature: string; refresh: (wall: Wall, item: ApplianceItem, next: ProjectState) => void }>();
  const fridgeViews = new Map<string, { model?: string; refresh: (wall: Wall, box: CabinetBox, next: ProjectState) => void }>();
  let registerOvenParts = (_group: THREE.Object3D) => {};
  const linearControls: Array<{ boxId: string; group: THREE.Group; strip: THREE.Mesh; area: THREE.RectAreaLight }> = [];
  const cooktopControls: Array<{ id: string; setLit: (lit: boolean) => void }> = [];
  const halogenControls: Array<{ boxId: string; group: THREE.Group; decals: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] }> = [];
  const facadeControls: Array<{ boxId: string; group: THREE.Group; decals: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] }> = [];
  const wallTransforms = new Map<
    string,
    {
      origin: THREE.Vector3;
      tangent: THREE.Vector3;
      normal: THREE.Vector3;
      rightVec: THREE.Vector3;
      normalSign: 1 | -1;
      lengthCm: number;
      heightCm: number;
    }
  >();

  const doorsHidden = Boolean(project.doorsHidden);
  const doorOpenProgress = Math.max(0, Math.min(1, opts.doorOpenProgress ?? 0));

  // Shared procedural material pack (finishes, gradient+bevel normal doors, tiles, countertops)
  const matPack = createKitchenMaterialPack(project, opts.onTextureReady);
  const floorAsset = project.settings?.floorFinish ? assetMaterial(project.settings.floorFinish) : undefined;
  const floorTex = floorAsset ? libraryMaps(floorAsset, opts.onTextureReady).map : createFloorTileTexture();
  const matFloor = new THREE.MeshPhysicalMaterial({
    map: floorTex,
    ...readSurfaceFinish(project.settings, 3),
    transparent: (opts.floorOpacity ?? 1) < 1,
    opacity: Math.max(0, Math.min(1, opts.floorOpacity ?? 1)),
    depthWrite: (opts.floorOpacity ?? 1) >= 1,
  });
  matFloor.userData.sceneReflection = true;
  if (floorAsset) matFloor.userData.assetCoverage = { width: floorAsset.width, height: floorAsset.height };
  const matWall = new THREE.MeshStandardMaterial({
    color: 0xf4f1ec,
    roughness: 0.9,
    metalness: 0.02,
    transparent: true, opacity: 0.8, depthWrite: false,
  });
  const matColumn=matWall.clone();
  matColumn.transparent=false;matColumn.opacity=1;matColumn.depthWrite=true;
  const matWallActive = new THREE.MeshStandardMaterial({
    color: 0xe6eefc,
    roughness: 0.85,
    metalness: 0.03,
    transparent: true, opacity: 0.8, depthWrite: false,
  });
  const matActiveWallAccent = new THREE.MeshStandardMaterial({
    color: 0x4f46e5,
    roughness: 0.35,
    metalness: 0.15,
  });
  const matCarcass = matPack.matCarcass;
  const matCabinetBack = matPack.matCabinetBack;
  const matPlinth = matPack.matPlinth;
  const matCountertop = matPack.matCountertop;
  const matDoorRevealDark = matPack.matDoorRevealDark;
  const defaultCabFinish: CabinetFinishId = project.cabinetFinish || 'warm-white';
  const matDoorModern = matPack.getDoorMaterial(defaultCabFinish, 'flat', doorOpenProgress < 0.08, false);
  // Both clear and frosted glazing allow the cabinet interior to remain
  // visible as appropriate, without a separate transmission render pass.
  const matGlass = new THREE.MeshPhysicalMaterial({
    color: 0xeaf6ff, transparent: true, opacity: 0.16,
    depthWrite: false, side: THREE.DoubleSide, roughness: 0.07,
    metalness: 0.08, clearcoat: 0.7,
  });
  const matFrostedGlass = new THREE.MeshPhysicalMaterial({
    color: 0xd7e1e8, transparent: true, opacity: 0.75,
    depthWrite: false, side: THREE.DoubleSide,
    roughness: 0.78, metalness: 0.01, clearcoat: 0.05,
  });
  const matWindowGlass = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.48,
    roughness: 0.08,
    metalness: 0.05,
  });
  const matFrame = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.45,
    metalness: 0.12,
  });
  const matDivider = new THREE.MeshStandardMaterial({
    color: 0xd8b4fe,
    roughness: 0.58,
    metalness: 0.05,
  });
  const matShelf = matCarcass;
  const matSteel = new THREE.MeshStandardMaterial({
    color: 0x969da6,
    roughness: 0.38,
    metalness: 0.84,
    envMapIntensity: 1.18,
  });
  const equipmentFinish = project.settings?.equipmentFinish ?? 'silver';
  const equipmentColor = equipmentFinish === 'white' ? 0xe7e9ea : equipmentFinish === 'black' ? 0x111419 : 0x969da6;
  const matEquipment = new THREE.MeshPhysicalMaterial({
    color: equipmentColor,
    roughness: equipmentFinish === 'silver' ? 0.43 : 0.42,
    metalness: equipmentFinish === 'silver' ? 0.92 : 0.12,
    normalMap: getEquipmentEdgeNormalMap(),
    normalScale: new THREE.Vector2(equipmentFinish === 'silver' ? 1.9 : 1.35, equipmentFinish === 'silver' ? 1.9 : 1.35),
    clearcoat: equipmentFinish === 'silver' ? 0.24 : 0.38,
    clearcoatRoughness: 0.24,
    envMapIntensity: equipmentFinish === 'silver' ? 1.25 : 1.10,
  });
  const matPorcelain = new THREE.MeshPhysicalMaterial({
    color: 0xf5f2ec,
    roughness: 0.18,
    clearcoat: 0.6,
    envMapIntensity: 1.45,
  });
  const matDarkChrome = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.22,
    metalness: 0.85,
    envMapIntensity: 1.55,
  });
  const matHiddenTrim = new THREE.MeshStandardMaterial({
    color: 0x252932,
    roughness: 0.52,
    metalness: 0.15,
  });
  const matGlassCooktop = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.1,
    metalness: 0.28,
    envMapIntensity: 1.7,
  });
  const matHandleGizmo = new THREE.MeshStandardMaterial({
    color: 0x4f46e5,
    roughness: 0.3,
    metalness: 0.2,
  });
  const matDrawerGizmo = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    emissive: 0x0f766e,
    emissiveIntensity: 0.28,
    roughness: 0.28,
    metalness: 0.2,
  });
  const matSeamGizmo = new THREE.MeshStandardMaterial({
    color: 0x059669,
    emissive: 0x059669,
    emissiveIntensity: 0.28,
    roughness: 0.28,
    metalness: 0.2,
  });

  // Compute scene bounding box across walls
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const w of project.walls) {
    minX = Math.min(minX, w.x1Cm * CM, w.x2Cm * CM);
    maxX = Math.max(maxX, w.x1Cm * CM, w.x2Cm * CM);
    minZ = Math.min(minZ, w.y1Cm * CM, w.y2Cm * CM);
    maxZ = Math.max(maxZ, w.y1Cm * CM, w.y2Cm * CM);
  }
  if (!Number.isFinite(minX)) {
    minX = -2;
    maxX = 2;
    minZ = -2;
    maxZ = 2;
  }
  const bounds = new THREE.Box3();
  const vertices = deriveFloorPolygon(project.walls);
  if (!opts.hideFloor) {
    if (vertices.length >= 3) {
      // THREE.Shape is in XY; -Z in shape space becomes +Z after rotating onto the floor.
      const outline = new THREE.Shape();
      outline.moveTo(vertices[0].x * CM, -vertices[0].y * CM);
      for (let i = 1; i < vertices.length; i++) {
        outline.lineTo(vertices[i].x * CM, -vertices[i].y * CM);
      }
      outline.closePath();
      const geo = new THREE.ShapeGeometry(outline);
      geo.rotateX(-Math.PI / 2);
      // World-aligned 1m UVs: the tile grid does not stretch with room dimensions.
      const pos = geo.getAttribute('position');
      const uv = geo.getAttribute('uv');
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, pos.getX(i), pos.getZ(i));
      }
      uv.needsUpdate = true;
      const floorMesh = new THREE.Mesh(geo, matFloor);
      floorMesh.position.y = -0.012;
      floorMesh.receiveShadow = true;
      floorMesh.userData = { kind: 'floor' };
      root.add(floorMesh);
      bounds.expandByObject(floorMesh);
    }
  }

  const roomWalls=project.walls.filter(w=>!w.cabinetAxis);
  const ceilingHeightM = (roomWalls.length?Math.max(...roomWalls.map(w=>w.height)):(project.settings?.wallHeightCm??300)) * CM;
  const ceilingIntensity = project.settings?.ceilingAreaIntensity ??
    (project.settings?.ceilingLightIntensities?.[0] ?? 12);
  const ceilingControls = addCeilingFillLights(root, vertices, ceilingHeightM, ceilingIntensity);
  addFixtures(root,project,b=>matPack.getCabinetBodyMaterial(b.finish||defaultCabFinish,b),opts.onTextureReady);
  if(project.ceiling){const ceiling=buildCeiling3D(project,matPack.getDoorMaterial(project.ceiling.finish,'flat',false,false));root.add(ceiling.group);interactables.push(...ceiling.hits);}
  const kitchenLightMode = getKitchenCabinetLightMode(project);

  const stripMaterial = new THREE.MeshBasicMaterial({ color: 0xffdfb6 });
  for (const wall of project.walls) {
    const v = getWallVectors(wall);
    const tangent = new THREE.Vector3(v.tx, 0, v.ty).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    // Right-handed vector orthogonal to (tangent, up)
    const rightVec = new THREE.Vector3().crossVectors(tangent, up).normalize();
    const normal = new THREE.Vector3(v.nx, 0, v.ny).normalize();
    const normalSign: 1 | -1 = rightVec.dot(normal) >= 0 ? 1 : -1;

    const wallGrp = new THREE.Group();wallGrp.name='wall-run:'+wall.id;
    const origin = new THREE.Vector3(wall.x1Cm * CM, 0, wall.y1Cm * CM);
    const basis = new THREE.Matrix4().makeBasis(tangent, up, rightVec);
    wallGrp.position.copy(origin);
    wallGrp.quaternion.setFromRotationMatrix(basis);

    wallTransforms.set(wall.id, {
      origin,
      tangent,
      normal,
      rightVec,
      normalSign,
      lengthCm: wall.length,
      heightCm: wall.height,
    });

    const wallLenM = wall.length * CM;
    const wallHM = wall.height * CM;
    const wallThick = 0.14;
    const isWallActive = wall.id === project.activeWallId;

    const bsSpans=wall.cabinetAxis?[]:computeWallBacksplashSpans(wall,project.walls,project.cornerOwners);
    const bareBacksplash=opts.hideBacksplash||project.backsplashFinish==='transparent';
    const wallCuts:WallRect[]=[];
    // Extrude wall face with rectangular cutouts for windows & room doors!
    const wallShape = new THREE.Shape();
    wallShape.moveTo(0, 0);
    wallShape.lineTo(wallLenM, 0);
    wallShape.lineTo(wallLenM, wallHM);
    wallShape.lineTo(0, wallHM);
    wallShape.closePath();

    for (const op of wall.openings || []) {
      if (op.kind === 'column') continue;
      const ox1 = Math.max(0.01, op.offsetX * CM);
      const ox2 = Math.min(wallLenM - 0.01, (op.offsetX + op.width) * CM);
      const oy1 = Math.max(0.01, op.elevY * CM);
      const oy2 = Math.min(wallHM - 0.01, (op.elevY + op.height) * CM);
      if (ox2 - ox1 > 0.05 && oy2 - oy1 > 0.05) {
        const hole = new THREE.Path();
        hole.moveTo(ox1, oy1);
        hole.lineTo(ox2, oy1);
        hole.lineTo(ox2, oy2);
        hole.lineTo(ox1, oy2);
        hole.closePath();
        wallShape.holes.push(hole);
        wallCuts.push({x1:ox1,x2:ox2,y1:oy1,y2:oy2});
      }
    }

    if(bareBacksplash){
      for(const sp of bsSpans){
        if((sp.endCm-sp.startCm)*CM<.04||(sp.topY-sp.botY)*CM<.06)continue;
        wallCuts.push({x1:sp.startCm*CM,x2:sp.endCm*CM,y1:sp.botY*CM,y2:sp.topY*CM});
      }
    }
    const wallGeo = bareBacksplash
      ? createWallVisibilityGeometry(wallLenM,wallHM,wallThick,wallCuts)
      : new THREE.ExtrudeGeometry(wallShape,{depth:wallThick,bevelEnabled:false});
    // Position extrusion strictly behind z=0 relative to normalSign!
    wallGeo.translate(0, 0, normalSign > 0 ? -wallThick : 0);
    const wallMesh = new THREE.Mesh(wallGeo, isWallActive ? matWallActive : matWall);
    wallMesh.receiveShadow = true;
    wallMesh.castShadow = true;
    wallMesh.userData = { kind: 'wall', wallId: wall.id } as Scene3DHitData;
    if(!wall.cabinetAxis){wallGrp.add(wallMesh);interactables.push(wallMesh);}else wallGeo.dispose();

    if (!wall.cabinetAxis && isWallActive && project.walls.length > 1) {
      const topAccent = new THREE.Mesh(
        new THREE.BoxGeometry(wallLenM, 0.028, wallThick + 0.012),
        matActiveWallAccent
      );
      topAccent.position.set(
        wallLenM / 2,
        wallHM + 0.014,
        normalSign > 0 ? -wallThick / 2 : wallThick / 2
      );
      topAccent.userData = { kind: 'wall', wallId: wall.id } as Scene3DHitData;
      wallGrp.add(topAccent);
      interactables.push(topAccent);
    }

    // Openings (Window glass & frames, Room Doors, Structural Columns)
    for (const op of wall.openings || []) {
      const opGrp = buildOpening3D(
        wall,
        op,
        normalSign,
        op.id === project.selectedOpeningId,
        matFrame,
        matWindowGlass,
        matCarcass,
        matDarkChrome,
        matColumn
      );
      const opHitData = { kind: 'opening', wallId: wall.id, openingId: op.id } as Scene3DHitData;
      opGrp.userData = opHitData;
      opGrp.traverse((ch) => {
        if ((ch as THREE.Mesh).isMesh) {
          ch.userData = opHitData;
          interactables.push(ch);
        }
      });
      wallGrp.add(opGrp);
    }

    // Backsplash tile zones above base countertops (between base top and wall cabinets / hood)
    for (const sp of bsSpans) {
      const spanW = (sp.endCm - sp.startCm) * CM;
      const spanH = (sp.topY - sp.botY) * CM;
      if (spanW < 0.04 || spanH < 0.06) continue;
      // Raycast-only editing target; it cannot write depth or hide the camera feed.
      const bsMat = bareBacksplash ? new THREE.MeshBasicMaterial({visible:false,depthWrite:false})
        : matPack.createBacksplashSpanMaterial(sp.endCm - sp.startCm, sp.topY - sp.botY);
      const bsMesh = new THREE.Mesh(new THREE.BoxGeometry(spanW, spanH, 0.015), bsMat);
      bsMesh.position.set(
        (sp.startCm + (sp.endCm - sp.startCm) / 2) * CM,
        (sp.botY + (sp.topY - sp.botY) / 2) * CM,
        normalSign * 0.008
      );
      bsMesh.receiveShadow = !bareBacksplash;
      bsMesh.castShadow = false;
      bsMesh.userData = { kind: 'backsplash', wallId: wall.id } as Scene3DHitData;
      wallGrp.add(bsMesh);
      interactables.push(bsMesh);
      if (!bareBacksplash && project.selectedSurface === 'backsplash') {
        addOutlineHighlight(wallGrp, spanW, spanH, 0.02, bsMesh.position.x, bsMesh.position.y, bsMesh.position.z);
      }
    }

    const blockedZones = getCornerBlockedZonesForWall(wall, project.walls, project.cornerOwners);

    const uppers = wall.boxes.filter(b => b.type === 'wall' || b.type === 'wall-deep')
      .sort((a, b) => a.elevY - b.elevY || a.depth - b.depth || a.offsetX - b.offsetX);
    const runs: Array<{
      start: number; end: number; elevation: number; height: number; depth: number;
      mode: ReturnType<typeof getCabinetLighting>['mode']; intensity: number; boxIds: string[];
    }> = [];
    for (const box of uppers) {
      const { intensity } = getCabinetLighting(box);
      const mode = getCabinetLighting(box).mode;
      runs.push({
        start: box.offsetX, end: box.offsetX + box.width, elevation: box.elevY, height: box.height,
        depth: box.depth, mode, intensity, boxIds: [box.id],
      });
    }
    for (const run of runs) {
      // Exactly one continuous strip / area light per upper-cabinet box.
      const length = Math.max(0.08, (run.end - run.start) * CM - 0.006);
      const y = run.elevation * CM - 0.009;
      const x = (run.start + run.end) * CM / 2;
      const z = normalSign * Math.min(0.055, run.depth * CM / 2);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(length, 0.015, 0.028), stripMaterial);
      strip.position.set(x, y, z);
      strip.userData = { kind: 'under-cabinet-light', wallId: wall.id, lightBoxIds: run.boxIds } satisfies Scene3DHitData;
      wallGrp.add(strip);
      interactables.push(strip);

      // Both lamp types are created once; later switches only set group visibility.
      const linearGroup = new THREE.Group();
      const area = new THREE.RectAreaLight(0xffdfb6, 0, length, 0.045);
      area.position.set(x, y - 0.022, normalSign * 0.09);
      area.lookAt(x, y - 0.32, normalSign * 0.008);
      linearGroup.add(area);
      wallGrp.add(linearGroup);
      linearControls.push({ boxId: run.boxIds[0], group: linearGroup, strip, area });

      const halogenGroup = new THREE.Group();
      const decals: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
      // Render the same soft cones on backsplash tiles but without any
      // per-fixture SpotLights. One controllable strip belongs to each box.
      const count = Math.min(6, Math.max(1, Math.ceil(length / 1)));
      for (let i = 0; i < count; i++) {
        const spotX = run.start * CM + length * (i + 0.5) / count;
        decals.push(addKitchenLightDecal(halogenGroup,
          spotX, y - 0.28, normalSign * 0.020,
          Math.min(0.75, length / count + 0.22), 0.68, 0xffdfb6));
      }
      wallGrp.add(halogenGroup);
      halogenControls.push({ boxId: run.boxIds[0], group: halogenGroup, decals });
    }

    // Each upper box owns its facade fake spotlight(s), controlled in its own inspector.
    for (const box of uppers) {
      const hasTierAbove = uppers.some(upper => upper.id !== box.id &&
        upper.elevY >= box.elevY + box.height - 1 &&
        upper.offsetX < box.offsetX + box.width - 1 &&
        upper.offsetX + upper.width > box.offsetX + 1);
      if (hasTierAbove) continue;
      const group = new THREE.Group();
      const decals: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
      const width = box.width * CM;
      const count = Math.min(8, Math.max(1, Math.ceil(width)));
      for (let index = 0; index < count; index++) {
        const x = (box.offsetX + box.width * (index + 0.5) / count) * CM;
        // Physical beam top begins at the box crown, not the center of the door.
        const height = Math.min(1.1, box.height * CM * 0.9);
        const top = (box.elevY + box.height) * CM + 0.045;
        decals.push(addKitchenLightDecal(group, x, top - height / 2,
          normalSign * (box.depth * CM + 0.035), Math.min(0.80, width / count + 0.18), height));
      }
      wallGrp.add(group);
      facadeControls.push({ boxId: box.id, group, decals });
    }

    // Render all Cabinet Boxes on this wall    // Render all Cabinet Boxes on this wall
    for (const box of wall.boxes) {
      const isBoxSel =
        box.id === project.activeBoxId ||
        Boolean(project.multiSelection?.boxIds.includes(box.id));

      const boxMats = {
        matCarcass, matCabinetBack, matEquipment, matPlinth, matCountertop,
        matDoorRevealDark, matDoorModern, matGlass, matFrostedGlass,
        matFrame, matDivider, matShelf, matSteel, matDarkChrome,
        matHiddenTrim, matHandleGizmo, matDrawerGizmo, matSeamGizmo,
      };
      let boxGrp = buildBox3D({
        wall,
        box,
        normalSign,
        doorsHidden,
        doorOpenProgress,
        isBoxSel,
        tool: opts.tool,
        project,
        blockedZones,
        animatedDoors,
        interactables,
        matPack,
        deferEquipment: opts.deferEquipment ? job => deferredEquipmentJobs.push(job) : undefined,
        mats: boxMats,
      });
      wallGrp.add(boxGrp);
      if (box.type === 'fridge') {
        fridgeViews.set(wall.id + '/' + box.id, {
          model: box.fridgeModel,
          refresh(nextWall, nextBox, nextProject) {
            // The room geometry key confirms that the fridge cabinet's size
            // and its surrounding frame have not changed.
            const oldGroup = boxGrp;
            const oldNodes = new Set<THREE.Object3D>();
            oldGroup.traverse(node => oldNodes.add(node));
            for (let i = interactables.length - 1; i >= 0; i--) {
              if (oldNodes.has(interactables[i])) interactables.splice(i, 1);
            }
            boxGrp = buildBox3D({
              wall: nextWall, box: nextBox, normalSign, doorsHidden,
              doorOpenProgress, isBoxSel, tool: opts.tool, project: nextProject,
              blockedZones, animatedDoors, interactables, matPack,
              mats: boxMats, // Build only this source model immediately
            });
            wallGrp.add(boxGrp);
            wallGrp.remove(oldGroup);
            disposeReplacedEquipment(oldGroup);
          },
        });
      }
    }

    // Continuous counter / top slab segments? Each base box carries its countertop mesh flush to neighbors,
    // now render all Appliances (Sink + Faucet, Gas + Hood, Dishwasher, Washing Machine)
    for (const app of wall.appliances) {
      const appHolder = new THREE.Group();appHolder.name='appliance:'+app.id;
      wallGrp.add(appHolder);
      const installAppliance = (
        nextWall: Wall = wall,
        nextApp: ApplianceItem = app,
        nextProject: ProjectState = project,
      ) => {
        const oldGroups = [...appHolder.children];
        const oldNodes = new Set<THREE.Object3D>();
        for (const old of oldGroups) old.traverse(node => oldNodes.add(node));
        for (let i = interactables.length - 1; i >= 0; i--) {
          if (oldNodes.has(interactables[i])) interactables.splice(i, 1);
        }
        for (let i = cooktopControls.length - 1; i >= 0; i--) {
          if (cooktopControls[i].id === nextApp.id) cooktopControls.splice(i, 1);
        }
        const selected = nextApp.id === nextProject.selectedApplianceId;
        const appGrp = buildAppliance3D(
          nextWall, nextApp, normalSign, selected,
          selected ? (nextProject.selectedApplianceSubPart ?? null) : null,
          nextProject.settings?.equipmentFinish ?? 'silver',
          matsForApps({
            matSteel, matDarkChrome, matGlassCooktop, matCarcass,
            matDoorModern: matPorcelain, matEquipment, matGlass,
          }),
          cooktopControls,
        );
        const appHitData = { kind: 'appliance', wallId: nextWall.id, appId: nextApp.id } as Scene3DHitData;
        appGrp.userData = appHitData;
        appGrp.traverse(ch => {
          if (!(ch instanceof THREE.Mesh)) return;
          const subPart = (ch.userData as Scene3DHitData | undefined)?.subPart;
          ch.userData = subPart ? { ...appHitData, subPart } : appHitData;
          interactables.push(ch);
        });
        appHolder.add(appGrp);
        for (const old of oldGroups) {
          appHolder.remove(old);
          disposeReplacedEquipment(old);
        }
        registerOvenParts(appGrp);
      };
      applianceViews.set(wall.id + '/' + app.id, {
        signature: applianceAppearanceKey(app, project.settings?.equipmentFinish ?? 'silver'),
        refresh: installAppliance,
      });
      if (opts.deferEquipment) deferredEquipmentJobs.push(() => installAppliance());
      else installAppliance();
    }

    const slab=islandSlab(wall,project.walls);
    if(slab){
      let mesh:THREE.Mesh;
      if(slab.attachInset&&slab.back){
        const shape=new THREE.Shape();const poly=[[0,0],[slab.attachInset,0],[slab.attachInset,-slab.back],[slab.width,-slab.back],[slab.width,slab.depth],[0,slab.depth]];
        poly.forEach(([x,z],i)=>i?shape.lineTo(x*CM,-normalSign*z*CM):shape.moveTo(x*CM,-normalSign*z*CM));shape.closePath();
        const g=new THREE.ExtrudeGeometry(shape,{depth:slab.thickness*CM,bevelEnabled:false});g.rotateX(-Math.PI/2);mesh=new THREE.Mesh(g,matCountertop);mesh.position.y=(slab.top-slab.thickness)*CM;
      }else{mesh=new THREE.Mesh(new THREE.BoxGeometry(slab.width*CM,slab.thickness*CM,(slab.depth+slab.back)*CM),matCountertop);mesh.position.set(slab.width*CM/2,(slab.top-slab.thickness/2)*CM,normalSign*(slab.depth-slab.back)*CM/2);}
      mesh.userData={kind:'countertop',wallId:wall.id,boxId:wall.boxes[0]?.id};mesh.castShadow=true;mesh.receiveShadow=true;wallGrp.add(mesh);interactables.push(mesh);
      for(const left of [true,false])if(left?(wall.island!.waterfallLeft&&!wall.island!.attached):wall.island!.waterfallRight){
        const fall=new THREE.Mesh(new THREE.BoxGeometry(slab.thickness*CM,slab.top*CM,(slab.depth+slab.back)*CM),matCountertop);
        fall.position.set((left?-slab.thickness/2:slab.width+slab.thickness/2)*CM,slab.top*CM/2,normalSign*(slab.depth-slab.back)*CM/2);
        fall.userData={kind:'box',wallId:wall.id,boxId:wall.boxes[0]?.id};fall.castShadow=true;wallGrp.add(fall);interactables.push(fall);
      }
    }
    if(wall.island?.edges&&!wall.island.secondary&&!wall.island.edgeModule&&wall.boxes.length){
      const b=wall.boxes[0],len=wall.length*CM,d=Math.max(...wall.boxes.map(q=>q.depth))*CM,h=(b.elevY+b.height)*CM,t=b.countertopCm*CM;
      const solid=(x:number,z:number,sx:number,sz:number,y:number,sy:number,material:THREE.Material,kind:'countertop'|'box'='countertop')=>{
        if(sx<=0||sz<=0||sy<=0)return;const mesh=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),material);mesh.position.set(x,y,z*normalSign);mesh.userData={kind,wallId:wall.id,boxId:b.id};mesh.castShadow=true;mesh.receiveShadow=true;wallGrp.add(mesh);interactables.push(mesh);
      };
      for(const edge of ['front','back','left','right'] as const){
        const kind=edgeOf(wall,edge).kind,e=edgeExtension(wall,edge)*CM;if(kind==='breakfast'){
          if(edge==='front')solid(len/2,d+e/2,len,e,h-t/2,t,matCountertop);
          if(edge==='left'||edge==='right'){const x=edge==='left'?-e/2:len+e/2;solid(x,d/2,e,d,h-t/2,t,matCountertop);
            if(e>.35)for(const z of [.08,d-.08])solid(edge==='left'?-e+.07:len+e-.07,z,.05,.05,(h-t)/2,h-t,matCountertop,'box');}
          if(edge==='back'&&!slab&&wall.island.overhangCm===0)solid(len/2,-e/2,len,e,h-t/2,t,matCountertop);
        }else if(kind==='waterfall'&&(edge==='front'||edge==='back'))solid(len/2,edge==='front'?d+t/2:-t/2,len,t,h/2,h,matCountertop,'box');
      }
    }
    // Local GLB accessories are hosted on cabinet-local coordinates, not
    // free room coordinates; no cut parts or structural selection.
    for(const o of project.decorObjects??[]){
      const b=wall.boxes.find(q=>q.id===o.boxId);if(!b)continue;
      const g=makeDecorObject(o,opts.onTextureReady,anchor=>{anchor.traverse(node=>{if(node instanceof THREE.Mesh){node.userData={...node.userData,kind:'decor-object',wallId:wall.id,boxId:b.id,decorId:o.id} as Scene3DHitData;interactables.push(node);}});}),y=o.surface==='countertop'?b.elevY+b.height:o.surface==='floor'?0:b.elevY+b.plinth+o.yCm;
      g.position.set((b.offsetX+o.xCm)*CM,y*CM,normalSign*o.zCm*CM);g.rotation.y=(normalSign<0?Math.PI:0)+(o.rotation??0);if(o.mirrored)g.scale.x*=-1;g.name='decor:'+o.id;wallGrp.add(g);if(project.selectedDecorId===o.id){const sel=new THREE.Box3Helper(new THREE.Box3().setFromObject(g),0x6366f1);root.add(sel);}
    }
    root.add(wallGrp);
    bounds.expandByObject(wallGrp);
  }

  // Freestanding structural columns placed on the room floor
  for (const col of project.columns || []) {
    const cw = Math.max(0.15, col.widthCm * CM);
    const cd = Math.max(0.1, col.depthCm * CM);
    const ch = Math.max(0.4, col.heightCm * CM);
    const colGrp = new THREE.Group();
    const colMesh = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), matColumn);
    colMesh.position.set(col.xCm * CM, ch / 2, col.yCm * CM);
    colMesh.castShadow = true;
    colMesh.receiveShadow = true;
    const colHit: Scene3DHitData = { kind: 'column', wallId: '', columnId: col.id };
    colMesh.userData = colHit;
    colGrp.add(colMesh);
    interactables.push(colMesh);
    if (col.id === project.selectedColumnId) {
      addOutlineHighlight(colGrp, cw, ch, cd, col.xCm * CM, ch / 2, col.yCm * CM);
    }
    root.add(colGrp);
    bounds.expandByObject(colGrp);
  }

  const diningSets = project.diningSets ?? [];
  if (diningSets.length) {
    const diningMaterials = createDiningMaterials(opts.onTextureReady);
    for (const item of diningSets) {
      const set = item.kind === 'tv' ? buildTelevisionSet3D(diningMaterials.wood, matHiddenTrim, matGlassCooktop)
        : buildDining3D(item.seats, diningMaterials, item.shape);
      set.position.set(item.xCm * CM, 0, item.yCm * CM);
      set.rotation.y = -item.rotation * Math.PI / 180;
      if(item.mirrored)set.scale.x=-1;
      const hit: Scene3DHitData = { kind: 'dining', wallId: '', diningId: item.id };
      set.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return;
        node.userData = hit;
        interactables.push(node);
      });
      root.add(set);
      const setBounds = new THREE.Box3().setFromObject(set);
      bounds.union(setBounds);
      if (project.selectedDiningId === item.id) {
        const outline = new THREE.Box3Helper(setBounds, 0x6366f1);
        root.add(outline);
      }
    }
  }

  // Solid architectural infill for upper cabinet corners (wall & wall-deep) so L/U upper corners are never hollow
  const cornerInfills = buildUpperCornerInfills3D(project, matPack, doorOpenProgress);
  if (cornerInfills.children.length > 0) {
    root.add(cornerInfills);
    bounds.expandByObject(cornerInfills);
  }

  const sceneMaterials = new Set<THREE.MeshStandardMaterial>();
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      if (material instanceof THREE.MeshStandardMaterial) sceneMaterials.add(material);
    }
  });
  sceneMaterials.forEach(limitKitchenHdrIrradiance);

  // Cache direct references so changing a light never reconstructs cabinets or geometry.
  const ovenParts = new Map<string, { light?: THREE.PointLight; cavity?: THREE.MeshStandardMaterial; glass?: THREE.MeshPhysicalMaterial }>();
  registerOvenParts = group => {
    group.traverse(node => {
      const id = node.userData.ovenControlId as string | undefined;
      if (!id) return;
      const part = ovenParts.get(id) ?? {};
      if (node.userData.ovenControlPart === 'light' && node instanceof THREE.PointLight) part.light = node;
      if (node.userData.ovenControlPart === 'cavity' && node instanceof THREE.Mesh) part.cavity = node.material as THREE.MeshStandardMaterial;
      if (node.userData.ovenControlPart === 'glass' && node instanceof THREE.Mesh) part.glass = node.material as THREE.MeshPhysicalMaterial;
      ovenParts.set(id, part);
    });
  };
  registerOvenParts(root);
  const updateLighting = (next: ProjectState, stage = 3) => {
    const settings = next.settings;
    const boxLights = new Map(next.walls.flatMap(wall => wall.boxes.map(box => [box.id, getCabinetLighting(box)] as const)));
    const facadeEnabled = new Map(next.walls.flatMap(wall => wall.boxes.map(box => [box.id, Boolean(box.facadeLightEnabled)] as const)));
    for (const item of linearControls) {
      const visible = stage >= 4 && boxLights.get(item.boxId)?.mode === 'linear';
      item.group.visible = visible;
      item.strip.visible = visible;
      item.area.intensity = (boxLights.get(item.boxId)?.intensity ?? 1) * (settings?.linearLightIntensity ?? 5);
    }
    for (const item of halogenControls) {
      item.group.visible = stage >= 4 && boxLights.get(item.boxId)?.mode === 'halogen';
      const intensity = (boxLights.get(item.boxId)?.intensity ?? 1) * (settings?.halogenLightIntensity ?? 1);
      item.decals.forEach(decal => { decal.material.opacity = Math.min(0.78, Math.max(0, 0.35 * intensity)); });
    }
    for (const item of facadeControls) {
      item.group.visible = stage >= 4 && facadeEnabled.get(item.boxId) === true;
      item.decals.forEach(decal => { decal.material.opacity = Math.min(0.8, Math.max(0, 0.35 * (settings?.facadeLightIntensity ?? 1))); });
    }
    ceilingControls.forEach(light => { light.intensity = settings?.ceilingAreaIntensity ?? settings?.ceilingLightIntensities?.[0] ?? 12; });
    const cooktopStates = new Map(next.walls.flatMap(w => w.appliances
      .filter(a => a.kind === 'gas').map(a => [a.id, Boolean(a.flameOn)] as const)));
    for (const control of cooktopControls) control.setLit(cooktopStates.get(control.id) ?? false);
    for (const wall of next.walls) for (const appliance of wall.appliances) {
      const parts = ovenParts.get(appliance.id);
      if (!parts) continue;
      const on = Boolean(appliance.ovenLightOn);
      if (parts.light) parts.light.visible = stage >= 1 && on;
      if (parts.cavity) {
        parts.cavity.color.setHex(on ? 0xffd28a : 0x161920);
        parts.cavity.emissiveIntensity = on ? 0.012 : 0;
      }
      if (parts.glass) {
        parts.glass.color.setHex(on ? 0xfde68a : 0x090d16);
        parts.glass.emissiveIntensity = on ? 0.0045 : 0;
        parts.glass.opacity = on ? 0.34 : 0.84;
        parts.glass.metalness = on ? 0.1 : 0.25;
      }
    }
  };
  let syncAo: (() => void) | undefined;
  const activateOcclusion = () => {
    if (syncAo || project.settings?.ambientOcclusion === false) return;
    syncAo = bakeKitchenOcclusion(root, bounds,
      new Set(animatedDoors.map(part => part.group)), kitchenOcclusionGeometryKey(project));
    if (syncAo) root.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
        if (mat instanceof THREE.MeshStandardMaterial) mat.needsUpdate = true;
      }
    });
  };
  updateLighting(project, opts.deferOcclusion ? 0 : 3);
  if (!opts.deferOcclusion) activateOcclusion();

  const updateEquipment = (next: ProjectState): boolean => {
    let changed = false;
    for (const nextWall of next.walls) {
      for (const item of nextWall.appliances) {
        const view = applianceViews.get(nextWall.id + '/' + item.id);
        if (!view) continue;
        const signature = applianceAppearanceKey(item, next.settings?.equipmentFinish ?? 'silver');
        if (view.signature !== signature) {
          view.refresh(nextWall, item, next);
          view.signature = signature;
          changed = true;
        }
      }
      for (const box of nextWall.boxes) {
        if (box.type !== 'fridge') continue;
        const view = fridgeViews.get(nextWall.id + '/' + box.id);
        if (view && view.model !== box.fridgeModel) {
          view.refresh(nextWall, box, next);
          view.model = box.fridgeModel;
          changed = true;
        }
      }
    }
    if (changed) updateLighting(next, 4);
    return changed;
  };
  const scaledMaterials=new Map<string,THREE.Material>();
  root.traverse(node=>{
    if(!(node instanceof THREE.Mesh)||Array.isArray(node.material))return;
    const orig=node.material as THREE.MeshStandardMaterial,coverage=orig.userData.assetCoverage;
    if(!coverage||!orig.map)return;
    node.geometry.computeBoundingBox();const size=node.geometry.boundingBox?.getSize(new THREE.Vector3());if(!size)return;
    // CountertopGeometry already projects UVs in meters using its legacy 1.8m/0.62m factors.
    // Box faces use normalized UVs; for thin side/shelf panels use their visible dimensions.
    const metricTop=coverage.top&&node.userData.kind==='countertop';
    const u=(metricTop?1.8:coverage.top?1:Math.max(.001,size.x<.05?size.z:size.x))/coverage.width;
    const v=(metricTop ? 0.62 :coverage.top?1:Math.max(.001,size.y<.05?size.z:size.y))/coverage.height;
    // Deterministic per-front flips preserve the grain axis and the exact
    // catalog scale. Four variants: normal, mirror U, mirror V, rotate 180°.
    const seed=String(node.userData.doorId??node.userData.boxId??'');
    let hash=2166136261;for(let i=0;i<seed.length;i++)hash=Math.imul(hash^seed.charCodeAt(i),16777619);
    const flipU=!!coverage.woodGrain&&!!(hash&1),flipV=!!coverage.woodGrain&&!!(hash&2);
    const key=orig.uuid+':'+u.toFixed(4)+':'+v.toFixed(4)+':'+Number(flipU)+Number(flipV);
    let scaled=scaledMaterials.get(key);
    if(!scaled){const mat=orig.clone();mat.onBeforeCompile=orig.onBeforeCompile;mat.customProgramCacheKey=orig.customProgramCacheKey;
      for(const prop of ['map','normalMap','roughnessMap'] as const){const tex=orig[prop];if(!tex)continue;const clone=tex.clone();delete clone.userData.sharedKitchenTexture;clone.repeat.set(flipU?-u:u,flipV?-v:v);clone.offset.set(flipU?u:0,flipV?v:0);clone.needsUpdate=true;mat[prop]=clone;}
      scaled=mat;scaledMaterials.set(key,mat);
    }
    node.material=scaled;
  });
  return { root, interactables, animatedDoors, wallTransforms, bounds,
    deferredEquipmentJobs, updateEquipment,
    syncOcclusion: () => syncAo?.(), activateOcclusion, updateLighting };
}

function buildUpperCornerInfills3D(
  project: ProjectState,
  matPack: KitchenMaterialPack,
  doorOpenProgress: number
): THREE.Group {
  const grp = new THREE.Group();
  grp.name = 'upper-corner-infills';
  const junctions = detectCornerJunctions(project.walls, project.cornerOwners);
  const tiers: Array<'wall' | 'wall-deep'> = ['wall', 'wall-deep'];
  const defaultFinish: CabinetFinishId = project.cabinetFinish || 'warm-white';

  for (const j of junctions) {
    const wA = project.walls.find((w) => w.id === j.wallAId);
    const wB = project.walls.find((w) => w.id === j.wallBId);
    if (!wA || !wB) continue;

    const geom = analyzeCornerJunction(wA, j.wallAEnd, wB, j.wallBEnd);
    if(geom.kind==='inside-90'&&wA.boxes.some(b=>b.units?.length)&&wB.boxes.some(b=>b.units?.length))continue;
    const vA = getWallVectors(wA);
    const vB = getWallVectors(wB);
    const cornerPos =
      j.wallAEnd === 'start'
        ? { x: wA.x1Cm, y: wA.y1Cm }
        : { x: wA.x2Cm, y: wA.y2Cm };
    const dirA = j.wallAEnd === 'start' ? { x: vA.tx, y: vA.ty } : { x: -vA.tx, y: -vA.ty };
    const dirB = j.wallBEnd === 'start' ? { x: vB.tx, y: vB.ty } : { x: -vB.tx, y: -vB.ty };

    for (const tier of tiers) {
      const boxesA = wA.boxes.filter((b) => b.type === tier && !b.linkedToBoxId);
      const boxesB = wB.boxes.filter((b) => b.type === tier && !b.linkedToBoxId);
      if (!boxesA.length || !boxesB.length) continue;

      const distToCorner = (w: Wall, end: 'start' | 'end', b: CabinetBox) =>
        end === 'start' ? b.offsetX : Math.max(0, w.length - (b.offsetX + b.width));

      const nearA = boxesA
        .map((b) => ({ b, dist: distToCorner(wA, j.wallAEnd, b) }))
        .sort((x, y) => x.dist - y.dist)[0];
      const nearB = boxesB
        .map((b) => ({ b, dist: distToCorner(wB, j.wallBEnd, b) }))
        .sort((x, y) => x.dist - y.dist)[0];

      const defaultDepth = tier === 'wall-deep' ? 58 : 32;
      if (!nearA || !nearB) continue;
      if (nearA.dist > defaultDepth + 45 || nearB.dist > defaultDepth + 45) continue;

      const depthA = nearA.b.depth || defaultDepth;
      const depthB = nearB.b.depth || defaultDepth;
      const elevCm = Math.max(nearA.b.elevY, nearB.b.elevY);
      const topCm = Math.min(nearA.b.elevY + nearA.b.height, nearB.b.elevY + nearB.b.height);
      const hCm = topCm - elevCm;
      if (hCm < 15) continue;

      const finish = nearA.b.finish || nearB.b.finish || defaultFinish;
      const bodyMat = matPack.getCabinetBodyMaterial(finish);
      const doorMat = matPack.getDoorMaterial(finish, 'flat', doorOpenProgress < 0.08, false);

      if (geom.kind === 'inside-90' || geom.kind === 'inside-angled') {
        // Fill empty corner space only. Extending into an existing cabinet duplicates its faces.
        const coverA = Math.min(nearA.dist, geom.getSetbackCm(depthB));
        const coverB = Math.min(nearB.dist, geom.getSetbackCm(depthA));
        if (coverA <= 1 || coverB <= 1) continue;

        // Build solid prism covering the inside corner intersection between both upper cabinet runs
        const p0 = { x: cornerPos.x * CM, z: cornerPos.y * CM };
        const pA = {
          x: (cornerPos.x + dirA.x * coverA) * CM,
          z: (cornerPos.y + dirA.y * coverA) * CM,
        };
        const pB = {
          x: (cornerPos.x + dirB.x * coverB) * CM,
          z: (cornerPos.y + dirB.y * coverB) * CM,
        };
        const pInner = {
          x: (cornerPos.x + dirA.x * coverA + dirB.x * coverB) * CM,
          z: (cornerPos.y + dirA.y * coverA + dirB.y * coverB) * CM,
        };

        const shape = new THREE.Shape();
        shape.moveTo(p0.x, -p0.z);
        shape.lineTo(pA.x, -pA.z);
        shape.lineTo(pInner.x, -pInner.z);
        shape.lineTo(pB.x, -pB.z);
        shape.closePath();

        const geo = new THREE.ExtrudeGeometry(shape, {
          depth: (hCm - 0.3) * CM,
          bevelEnabled: false,
        });
        geo.rotateX(-Math.PI / 2);
        const infill = new THREE.Mesh(geo, bodyMat);
        infill.position.y = (elevCm + 0.15) * CM;
        infill.castShadow = true;
        infill.receiveShadow = true;
        grp.add(infill);

        // Add subtle corner fascia trim plates on exposed inner faces if either box stopped short
        if (nearA.dist > depthB + 1.5) {
          const trimLen = (nearA.dist - depthB) * CM;
          if (trimLen > 0.02) {
            const pTrimStart = {
              x: (cornerPos.x + dirA.x * depthB + dirB.x * depthA) * CM,
              z: (cornerPos.y + dirA.y * depthB + dirB.y * depthA) * CM,
            };
            const trimMesh = new THREE.Mesh(
              new THREE.BoxGeometry(trimLen, hCm * CM, 0.018),
              doorMat
            );
            const angle = Math.atan2(-(dirA.y), dirA.x);
            trimMesh.rotation.y = angle;
            trimMesh.position.set(
              pTrimStart.x + dirA.x * (trimLen / 2),
              (elevCm + hCm / 2) * CM,
              pTrimStart.z + dirA.y * (trimLen / 2)
            );
            grp.add(trimMesh);
          }
        }
        if (nearB.dist > depthA + 1.5) {
          const trimLen = (nearB.dist - depthA) * CM;
          if (trimLen > 0.02) {
            const pTrimStart = {
              x: (cornerPos.x + dirB.x * depthA + dirA.x * depthB) * CM,
              z: (cornerPos.y + dirB.y * depthA + dirA.y * depthB) * CM,
            };
            const trimMesh = new THREE.Mesh(
              new THREE.BoxGeometry(trimLen, hCm * CM, 0.018),
              doorMat
            );
            const angle = Math.atan2(-(dirB.y), dirB.x);
            trimMesh.rotation.y = angle;
            trimMesh.position.set(
              pTrimStart.x + dirB.x * (trimLen / 2),
              (elevCm + hCm / 2) * CM,
              pTrimStart.z + dirB.y * (trimLen / 2)
            );
            grp.add(trimMesh);
          }
        }
      } else if (geom.kind === 'outside' && nearA.dist <= 6 && nearB.dist <= 6) {
        // Fill outer corner wedge between upper cabinets meeting at an exterior bend
        const cX = cornerPos.x * CM;
        const cZ = cornerPos.y * CM;
        const outA = { x: (cornerPos.x + vA.nx * depthA) * CM, z: (cornerPos.y + vA.ny * depthA) * CM };
        const outB = { x: (cornerPos.x + vB.nx * depthB) * CM, z: (cornerPos.y + vB.ny * depthB) * CM };
        const shape = new THREE.Shape();
        shape.moveTo(cX, -cZ);
        shape.lineTo(outA.x, -outA.z);
        shape.lineTo(outB.x, -outB.z);
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, {
          depth: hCm * CM,
          bevelEnabled: false,
        });
        geo.rotateX(-Math.PI / 2);
        const wedge = new THREE.Mesh(geo, doorMat);
        wedge.position.y = elevCm * CM;
        wedge.castShadow = true;
        wedge.receiveShadow = true;
        grp.add(wedge);
      }
    }
  }

  return grp;
}

function matsForApps<T>(x: T): T {
  return x;
}

function buildOpening3D(
  wall: Wall,
  op: WallOpening,
  normalSign: number,
  isSelected: boolean,
  matFrame: THREE.Material,
  matWindowGlass: THREE.Material,
  matDoorLeaf: THREE.Material,
  matKnob: THREE.Material,
  matWall: THREE.Material
): THREE.Group {
  const grp = new THREE.Group();
  const ow = op.width * CM;
  const oh = op.height * CM;
  const ox = (op.offsetX + op.width / 2) * CM;
  const oy = (op.elevY + op.height / 2) * CM;

  if (op.kind === 'column') {
    const colD = Math.max(0.1, (op.depthCm ?? DEFAULT_COLUMN_DEPTH_CM) * CM);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(ow, oh, colD), matWall);
    mesh.position.set(ox, oy, normalSign * (colD / 2));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    grp.add(mesh);
    if (isSelected) addOutlineHighlight(grp, ow, oh, colD, ox, oy, normalSign * (colD / 2));
    return grp;
  }

  const wallDepth = 0.14;
  const zCenter = -normalSign * (wallDepth * 0.5);

  if (op.kind === 'window') {
    const fw = 0.045;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(ow, fw, wallDepth + 0.01), matFrame);
    topBar.position.set(ox, oy + oh / 2 - fw / 2, zCenter);
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(ow + 0.03, fw, wallDepth + 0.04), matFrame);
    botBar.position.set(ox, oy - oh / 2 + fw / 2, zCenter);
    const leftBar = new THREE.Mesh(new THREE.BoxGeometry(fw, oh, wallDepth + 0.01), matFrame);
    leftBar.position.set(ox - ow / 2 + fw / 2, oy, zCenter);
    const rightBar = new THREE.Mesh(new THREE.BoxGeometry(fw, oh, wallDepth + 0.01), matFrame);
    rightBar.position.set(ox + ow / 2 - fw / 2, oy, zCenter);
    const midMullion = new THREE.Mesh(new THREE.BoxGeometry(0.03, oh - fw * 2, 0.04), matFrame);
    midMullion.position.set(ox, oy, zCenter);
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.1, ow - fw * 2), Math.max(0.1, oh - fw * 2), 0.014),
      matWindowGlass
    );
    glass.position.set(ox, oy, zCenter);
    grp.add(topBar, botBar, leftBar, rightBar, midMullion, glass);
    if (isSelected) addOutlineHighlight(grp, ow, oh, wallDepth, ox, oy, zCenter);
    return grp;
  }

  // Room door
  const fw = 0.05;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(ow, fw, wallDepth + 0.02), matFrame);
  topBar.position.set(ox, oy + oh / 2 - fw / 2, zCenter);
  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(fw, oh, wallDepth + 0.02), matFrame);
  leftBar.position.set(ox - ow / 2 + fw / 2, oy, zCenter);
  const rightBar = new THREE.Mesh(new THREE.BoxGeometry(fw, oh, wallDepth + 0.02), matFrame);
  rightBar.position.set(ox + ow / 2 - fw / 2, oy, zCenter);
  const leaf = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.2, ow - fw * 2), Math.max(0.2, oh - fw), 0.04),
    matDoorLeaf
  );
  leaf.position.set(ox, oy - fw / 2, zCenter);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.015, 0.07), matKnob);
  const handleX = op.swingDir?.startsWith('left') ? ox + ow / 2 - 0.14 : ox - ow / 2 + 0.14;
  handle.position.set(handleX, 1.0, zCenter);
  grp.add(topBar, leftBar, rightBar, leaf, handle);
  if (isSelected) addOutlineHighlight(grp, ow, oh, wallDepth, ox, oy, zCenter);
  return grp;
}

function buildBox3D(ctx: {
  wall: Wall;
  box: CabinetBox;
  normalSign: number;
  doorsHidden: boolean;
  doorOpenProgress: number;
  isBoxSel: boolean;
  tool?: ToolId;
  project: ProjectState;
  blockedZones: ReturnType<typeof getCornerBlockedZonesForWall>;
  animatedDoors: AnimatedDoorHandle[];
  interactables: THREE.Object3D[];
  matPack: KitchenMaterialPack;
  deferEquipment?: (job: () => void) => void;
  mats: {
    matCarcass: THREE.Material;
    matCabinetBack: THREE.Material;
    matEquipment: THREE.Material;
    matPlinth: THREE.Material;
    matCountertop: THREE.Material;
    matDoorRevealDark: THREE.Material;
    matDoorModern: THREE.Material;
    matGlass: THREE.Material;
    matFrostedGlass: THREE.Material;
    matFrame: THREE.Material;
    matDivider: THREE.Material;
    matShelf: THREE.Material;
    matSteel: THREE.Material;
    matDarkChrome: THREE.Material;
    matHiddenTrim: THREE.Material;
    matHandleGizmo: THREE.Material;
    matDrawerGizmo: THREE.Material;
    matSeamGizmo: THREE.Material;
  };
}): THREE.Group {
  const { wall, box, normalSign, doorsHidden, doorOpenProgress, isBoxSel, tool, project, blockedZones, animatedDoors, interactables, matPack, mats } = ctx;
  const grp = new THREE.Group();
  grp.userData = { kind: 'box', wallId: wall.id, boxId: box.id } as Scene3DHitData;

  if(box.workshopAssembly){
    for(const solid of resolveUnit(box.workshopAssembly).geometries){
      if(doorsHidden&&(solid.role==='door'||solid.role==='drawer_front'))continue;
      const finish=workshopFinish(solid.materialId);
      const material=solid.isLight?new THREE.MeshBasicMaterial({color:0xffe6b0}):
        solid.isGlass?mats.matGlass:solid.isMetal?mats.matSteel:solid.materialId==='back_hdf'?mats.matCabinetBack:
        finish?matPack.getCabinetBodyMaterial(finish,{...box,color:undefined,texture:'smooth'}):
          new THREE.MeshStandardMaterial({color:workshopMaterial(solid.materialId).colorHex});
      const mesh=new THREE.Mesh(workshopSolid(solid),material);
      mesh.position.set(box.offsetX*CM+solid.cx/1000,box.elevY*CM+solid.cy/1000,normalSign*solid.cz/1000);
      mesh.userData={kind:'box',wallId:wall.id,boxId:box.id,stockPartId:solid.logicalId};
      mesh.castShadow=!solid.isGlass&&!solid.isLight;mesh.receiveShadow=true;
      grp.add(mesh);interactables.push(mesh);
    }
    return grp;
  }
  const boxFinish: CabinetFinishId = box.finish || project.cabinetFinish || 'warm-white';
  const boxBodyMat = matPack.getCabinetBodyMaterial(boxFinish, box);

  const bx = box.offsetX * CM;
  const bw = box.width * CM;
  const bh = box.height * CM;
  const by = box.elevY * CM;
  const bd = box.depth * CM;
  const plinthM = box.plinth * CM;
  const topPadM = box.countertopCm * CM;
  const bodyH = Math.max(0.14, bh - plinthM - topPadM);
  const bodyBottomY = by + plinthM;
  const board = CABINET_BOARD_CM * CM;
  const renderDetailPlinth=(c:ReturnType<typeof buildUnitCarcasses>[number],p:ReturnType<typeof buildUnitCarcasses>[number]['parts'][number])=>{
    const [x,y,z,X,Y,Z]=p.stock;
    const mesh=new THREE.Mesh(new THREE.BoxGeometry((X-x)*CM,(Y-y)*CM,(Z-z)*CM),mats.matPlinth);
    mesh.position.set(bx+(c.x0+(x+X)/2)*CM,bodyBottomY+(y+Y)/2*CM,normalSign*(z+Z)/2*CM);
    mesh.userData={kind:'box',wallId:wall.id,boxId:box.id,stockPartId:p.id};mesh.castShadow=true;mesh.receiveShadow=true;grp.add(mesh);interactables.push(mesh);
  };
  if(box.customAssembly){
    const customGrp=buildAssemblyPreviewGroup(box.customAssembly,CM,doorsHidden,matPack,(g,i)=>buildResolvedUnitFront(box.customAssembly!,g,i,project,matPack,mats,animatedDoors));
    customGrp.position.set(bx+bw/2,by,0);
    customGrp.scale.z=normalSign;
    customGrp.traverse(o=>{if((o as THREE.Mesh).isMesh){o.userData={...o.userData,kind:'box',wallId:wall.id,boxId:box.id};interactables.push(o as THREE.Object3D);}});
    grp.add(customGrp);
    return grp;
  }
  if(box.cornerAssemblyOwnerId){for(const c of buildUnitCarcasses(box,wall,blockedZones,project.walls))for(const p of c.parts)if(p.kind==='plinth')renderDetailPlinth(c,p);return grp;}
  for(const p of islandBoardParts(box,wall,project.walls)){
    const [x,y,z,X,Y,Z]=p.stock,[[sx,sz],[ex,ez]]=p.panelSegmentXZ!;
    const mesh=new THREE.Mesh(new THREE.BoxGeometry((X-x)*CM,(Y-y)*CM,(Z-z)*CM),boxBodyMat);
    mesh.position.set(bx+(sx+ex)/2*CM,bodyBottomY+(y+Y)/2*CM,normalSign*(sz+ez)/2*CM);
    mesh.rotation.y=-Math.atan2(normalSign*(ez-sz),ex-sx);mesh.userData={kind:'box',wallId:wall.id,boxId:box.id,stockPartId:p.id};mesh.castShadow=true;mesh.receiveShadow=true;grp.add(mesh);interactables.push(mesh);
  }
  if(wall.island&&!wall.island.secondary&&!islandSlab(wall,project.walls)&&box.countertopCm>0&&!box.decor){
    for(const left of [true,false])if(left?wall.island.waterfallLeft&&!wall.island.attached&&box.offsetX<.05:wall.island.waterfallRight&&box.offsetX+box.width>=wall.length-.05){
      const back=wall.island.overhangCm*CM,stone=new THREE.Mesh(new THREE.BoxGeometry(topPadM,bh,bd+back+.02),mats.matCountertop);
      stone.position.set(bx+(left?-topPadM/2:bw+topPadM/2),by+bh/2,normalSign*(bd+.02-back)/2);stone.castShadow=true;grp.add(stone);
    }
  }
  if(box.cornerAssembly||box.decor){
    const addPoly=(poly:[number,number][],y:number,thickness:number,mat:THREE.Material,id:string,hit?:{wallId:string;boxId:string})=>{
      const shape=new THREE.Shape();
      poly.forEach(([x,z],i)=>i?shape.lineTo(x*CM,-normalSign*z*CM):shape.moveTo(x*CM,-normalSign*z*CM));
      shape.closePath();
      const geo=new THREE.ExtrudeGeometry(shape,{depth:thickness*CM,bevelEnabled:false});
      geo.rotateX(-Math.PI/2);
      const mesh=new THREE.Mesh(geo,mat);mesh.position.set(bx,bodyBottomY+y*CM,0);
      mesh.userData={kind:hit?'countertop':'box',wallId:hit?.wallId??wall.id,boxId:hit?.boxId??box.id,stockPartId:id};mesh.castShadow=true;mesh.receiveShadow=true;
      grp.add(mesh);interactables.push(mesh);
    };
    for(const c of buildUnitCarcasses(box,wall,blockedZones,project.walls))for(const p of c.parts){
      const [x,y,z,X,Y,Z]=p.stock;
      if((p.kind==='corner-door'||p.id.startsWith('decor-glass-frame-'))&&doorsHidden)continue;
      if(p.kind==='plinth'&&!p.panelSegmentXZ){renderDetailPlinth(c,p);continue;}
      if(p.planPolygonXZ)addPoly(p.planPolygonXZ,y,Y-y,box.decor?boxBodyMat:mats.matCarcass,p.id);
      if(!p.panelSegmentXZ&&!p.planPolygonXZ&&p.solids.length){
        const material=p.finish?matPack.getCabinetBodyMaterial(p.finish,{...box,color:undefined,texture:'smooth'}):boxBodyMat;
        for(const [l,b,r,L,B,R] of p.solids){
          const mesh=new THREE.Mesh(new THREE.BoxGeometry((L-l)*CM,(B-b)*CM,(R-r)*CM),material);
          mesh.position.set(bx+(c.x0+(l+L)/2)*CM,bodyBottomY+(b+B)/2*CM,normalSign*(r+R)/2*CM);
          mesh.userData={kind:'box',wallId:wall.id,boxId:box.id,stockPartId:p.id,stockSizeMm:[(X-x)*10,(Y-y)*10,(Z-z)*10]};
          mesh.castShadow=true;mesh.receiveShadow=true;grp.add(mesh);interactables.push(mesh);
        }
      }
      if(p.panelSegmentXZ){
        const [[sx,sz],[ex,ez]]=p.panelSegmentXZ;
        const mat=p.kind==='plinth'?mats.matPlinth:p.kind==='corner-door'||p.kind==='trim-front'?boxBodyMat:mats.matCarcass;
        const mesh=new THREE.Mesh(new THREE.BoxGeometry((X-x)*CM,(Y-y)*CM,(Z-z)*CM),mat);
        mesh.position.set(bx+(sx+ex)/2*CM,bodyBottomY+(y+Y)/2*CM,normalSign*(sz+ez)/2*CM);
        mesh.rotation.y=-Math.atan2(normalSign*(ez-sz),ex-sx);
        mesh.userData={kind:'box',wallId:wall.id,boxId:box.id,stockPartId:p.id};mesh.castShadow=true;mesh.receiveShadow=true;
        if(p.kind==='corner-door'){
          const right=Boolean(p.id.startsWith('corner-door-1-')),pivot=new THREE.Group(),angle=mesh.rotation.y,len=(X-x)*CM;
          pivot.position.set(bx+(right?ex:sx)*CM,bodyBottomY+(y+Y)/2*CM,normalSign*(right?ez:sz)*CM);pivot.rotation.y=angle;
          mesh.position.set((right?-1:1)*len/2,0,0);mesh.rotation.y=0;pivot.add(mesh);
          if(box.preferredHandleStyle!=='handleless'&&box.preferredHandleStyle!=='hidden'){
            const pull=new THREE.Mesh(new THREE.BoxGeometry(.014,Math.min(.2,(Y-y)*CM*.38),.025),mats.matSteel);
            pull.position.set((right?-1:1)*Math.max(.025,len-.045),box.type==='wall'||box.type==='wall-deep'?-(Y-y)*CM*.32:box.type==='base'?(Y-y)*CM*.32:0,normalSign*.02);pivot.add(pull);
          }
          grp.add(pivot);
          const anim:AnimatedDoorHandle={doorId:box.id+'_'+p.id,group:pivot,kind:right?'hinge-right':'hinge-left',normalSign,baseX:pivot.position.x,baseY:pivot.position.y,baseZ:pivot.position.z,baseRotX:0,baseRotY:angle,maxAngle:1.5};
          animatedDoors.push(anim);applyAnimatedDoorProgress(anim,doorOpenProgress);
        }else grp.add(mesh);
        interactables.push(mesh);
      }
    }
    if(box.decor){
      const o=box.decor;
      if(o.glass&&!doorsHidden)for(const door of box.doors){
        const bands=Math.ceil(bodyH/1.9);
        for(let j=0;j<bands;j++){
          const h=bodyH/bands,mesh=new THREE.Mesh(new THREE.BoxGeometry(Math.max(.02,door.widthCm*CM-.085),Math.max(.02,h-.085),.004),mats.matGlass);
          mesh.position.set(bx+(door.startCm+door.widthCm/2)*CM,bodyBottomY+(j+.5)*h,normalSign*bd);grp.add(mesh);
          const pull=new THREE.Mesh(new THREE.BoxGeometry(.014,.11,.025),mats.matSteel);pull.position.set(bx+(door.startCm+(door.hingeSide==='right'?4:door.widthCm-4))*CM,bodyBottomY+(j+.5)*h,normalSign*(bd+.018));grp.add(pull);
        }
      }
      if(o.light){const strip=new THREE.Mesh(new THREE.BoxGeometry(Math.max(.05,bw-.05),.009,.012),new THREE.MeshBasicMaterial({color:0xffe6b0}));strip.position.set(bx+bw/2,bodyBottomY+bodyH-.025,normalSign*.045);grp.add(strip);}
      if(box.plinth>0){const kick=new THREE.Mesh(new THREE.BoxGeometry(bw,plinthM,Math.max(.03,bd-.08)),mats.matPlinth);kick.position.set(bx+bw/2,by+plinthM/2,normalSign*bd/2);grp.add(kick);}
    }
    if(box.countertopCm>0&&box.decor)addPoly(decorPolygon(box),bodyH/CM,box.countertopCm,mats.matCountertop,'detail-countertop',{wallId:wall.id,boxId:box.id});
    if(box.cornerAssembly&&box.type==='base'){
      const proxyWall=project.walls.find(w=>w.boxes.some(b=>b.id===box.cornerAssembly!.returnBoxId));
      const proxy=proxyWall?.boxes.find(b=>b.id===box.cornerAssembly!.returnBoxId);
      const adjacent=(w:Wall,b:CabinetBox)=>w.boxes.find(q=>q.id!==b.id&&q.type==='base'&&!q.cornerAssembly&&!q.cornerAssemblyOwnerId&&(Math.abs(q.offsetX+q.width-b.offsetX)<.12||Math.abs(b.offsetX+b.width-q.offsetX)<.12));
      for(const section of cornerCountertopPolygons(box)){
        const w=section.run==='return'&&proxyWall?proxyWall:wall;
        const host=section.run==='diagonal'?box:adjacent(w,section.run==='return'&&proxy?proxy:box)??(section.run==='return'&&proxy?proxy:box);
        addPoly(section.polygon,bodyH/CM,box.countertopCm,mats.matCountertop,'countertop-'+section.run,{wallId:w.id,boxId:host.id});
      }
    }
    return grp;
  }

  if(wall.island&&!wall.island.secondary&&!islandSlab(wall,project.walls)&&box.countertopCm>0&&wall.island.overhangCm>0){
    const o=wall.island.overhangCm*CM,extra=new THREE.Mesh(new THREE.BoxGeometry(bw,topPadM,o),mats.matCountertop);
    extra.position.set(bx+bw/2,by+bh-topPadM/2,-normalSign*o/2);extra.castShadow=true;grp.add(extra);
  }
  // 1. Plinth (recessed 4cm, cut around floor appliances!)
  if (plinthM > 0.005 && !['base','closet','tall'].includes(box.type)) {
    let spans: Array<{ s: number; e: number }> = [{ s: box.offsetX, e: box.offsetX + box.width }];
    if (box.type === 'base') {
      const floorApps = wall.appliances.filter(
        (a) =>
          (a.kind === 'dishwasher' || a.kind === 'washing') &&
          a.offsetX < box.offsetX + box.width - 1 &&
          a.offsetX + a.width > box.offsetX + 1
      );
      for (const fa of floorApps) {
        const next: Array<{ s: number; e: number }> = [];
        for (const sp of spans) {
          if (fa.offsetX + fa.width <= sp.s + 0.5 || fa.offsetX >= sp.e - 0.5) next.push(sp);
          else {
            if (fa.offsetX - sp.s > 1) next.push({ s: sp.s, e: fa.offsetX });
            if (sp.e - (fa.offsetX + fa.width) > 1) next.push({ s: fa.offsetX + fa.width, e: sp.e });
          }
        }
        spans = next;
      }
    }
    const plinthD = Math.max(0.1, bd - 0.04);
    for (const sp of spans) {
      const pw = (sp.e - sp.s) * CM;
      const pm = new THREE.Mesh(new THREE.BoxGeometry(pw, plinthM, plinthD), mats.matPlinth);
      pm.position.set((sp.s + (sp.e - sp.s) / 2) * CM, by + plinthM / 2, normalSign * (plinthD / 2));
      if(!pm.userData.kind) pm.userData = { kind: 'box', wallId: wall.id, boxId: box.id, ...pm.userData } as Scene3DHitData;
      grp.add(pm);
      interactables.push(pm);
    }
  }

  // 2. Realistic Refrigerator enclosure & multi-leaf stainless doors
  if (box.type === 'fridge') {
    const model = box.fridgeModel || 'side-by-side';
    const cfg = FRIDGE_MODELS[model];
    const hasFridgeFrame = box.hasFridgeFrame ?? true;
    const ff = hasFridgeFrame ? FRIDGE_FRAME_CM * CM : 0;
    // Regular enclosures are 60 or 80cm deep. The fridge front ALWAYS
    // protrudes at least 15cm in front of this surround. Concealed fronts
    // are MDF-finished and flush with the extended surround instead.
    const frameDepth = box.fridgeConcealed ? bd :
      (box.fridgeFrameDepthCm === 80 ? 0.80 : 0.60);

    if (ff > 0) {
      for(const {unit,parts} of buildUnitCarcasses(box,wall,blockedZones,project.walls)){
        for(const part of parts){
          let mesh:THREE.Mesh;
          const [x,y,z,X,Y,Z]=part.stock;
          if(part.miterPolygonXZ){
            const shape=new THREE.Shape(part.miterPolygonXZ.map(([a,b])=>new THREE.Vector2(a*CM,-b*CM*normalSign)));
            const geometry=new THREE.ExtrudeGeometry(shape,{depth:(Y-y)*CM,bevelEnabled:false});
            geometry.rotateX(-Math.PI/2);
            mesh=new THREE.Mesh(geometry,boxBodyMat);
            mesh.position.set(bx,by+y*CM,0);
          }else{
            mesh=new THREE.Mesh(new THREE.BoxGeometry((X-x)*CM,(Y-y)*CM,(Z-z)*CM),boxBodyMat);
            mesh.position.set(bx+(x+X)/2*CM,by+(y+Y)/2*CM,normalSign*(z+Z)/2*CM);
          }
          mesh.userData={kind:'box',wallId:wall.id,boxId:box.id,stockPartId:unit.id+'_'+part.id};
          mesh.castShadow=true;mesh.receiveShadow=true;grp.add(mesh);interactables.push(mesh);
        }
      }
    }
    const fW = Math.max(0.4, bw - ff * 2 - (hasFridgeFrame ? .020 : 0));
    const fH = Math.max(1.2, cfg.height * CM);
    const fD = box.fridgeConcealed ? frameDepth - 0.042 : bd - 0.045;
    if (!box.fridgeConcealed) {
      // Install the ORIGINAL supplied fridge design. None of the former
      // primitive refrigerator bodies/doors are rendered for visible fridges.
      const installFridge = () => {
      const realFridge = fitAppliance(makeFridge(box.fridgeModel), {
        // Cabinet depth is not the fridge's physical body depth.
        w: fW, h: fH, d: fridgeDepthCm(box.fridgeModel) * CM,
      }, normalSign, 'floor', 'physical');
      const visualDepth = new THREE.Box3().setFromObject(realFridge).getSize(new THREE.Vector3()).z;
      const frontCm = fridgeFrontCm(box.fridgeModel, frameDepth / CM);
      realFridge.position.set(bx + bw / 2, by,
        normalSign * (frontCm * CM - visualDepth / 2));
      const hitData = { kind: 'box', wallId: wall.id, boxId: box.id } as Scene3DHitData;
      realFridge.traverse(child => {
        if (!(child instanceof THREE.Mesh)) return;
        child.userData = hitData;
        interactables.push(child);
      });
      grp.add(realFridge);
      };
      if (ctx.deferEquipment) ctx.deferEquipment(installFridge);
      else installFridge();
      if (isBoxSel) {
        addOutlineHighlight(grp, bw, bh, bd, bx + bw / 2, by + bh / 2, normalSign * (bd / 2));
        addBox3DHandles(grp, wall.id, box, bodyBottomY, bh, bd, normalSign, mats.matHandleGizmo, interactables);
      }
      return grp;
    }
    const doorThick = 0.036;
    const cx = bx + bw / 2;
    // Concealed MDF front must be flush with the full-depth surround.
    const frontDoorZ = normalSign * (frameDepth - doorThick / 2);

    const matBrushedInox = box.fridgeConcealed
      ? matPack.getDoorMaterial(boxFinish, 'flat', true, false, box)
      : mats.matEquipment;
    const matShellDark = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.45,
      metalness: 0.35,
    });
    const matLedBlue = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });

    // Main insulated cabinet chassis behind door leaves
    const fBody = new THREE.Mesh(new THREE.BoxGeometry(fW, fH - 0.02, fD), matShellDark);
    fBody.position.set(cx, by + (fH - 0.02) / 2, normalSign * (fD / 2));
    fBody.castShadow = true;
    fBody.receiveShadow = true;
    fBody.userData = { kind: 'box', wallId: wall.id, boxId: box.id } as Scene3DHitData;
    grp.add(fBody);
    interactables.push(fBody);

    // Bottom slotted ventilation kick-grille
    const ventH = 0.075;
    const ventBase = new THREE.Mesh(new THREE.BoxGeometry(fW - 0.02, ventH, doorThick * 0.75), mats.matDarkChrome);
    ventBase.position.set(cx, by + ventH / 2 + 0.008, normalSign * (fD + doorThick * 0.3));
    if (!box.fridgeConcealed) grp.add(ventBase);
    for (let sIdx = -2; sIdx <= 2; sIdx++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(fW - 0.08, 0.006, 0.008), mats.matSteel);
      slat.position.set(cx, by + ventH * 0.5 + sIdx * 0.011, normalSign * (fD + doorThick * 0.7));
      if (!box.fridgeConcealed) grp.add(slat);
    }

    const addFridgeHandle = (hx: number, hy: number, hLen: number) => {
      if (box.fridgeConcealed) return;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, hLen, 12), mats.matSteel);
      bar.position.set(hx, hy, normalSign * (fD + doorThick + 0.026));
      bar.castShadow = true;
      const post1 = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.016, 0.028), mats.matDarkChrome);
      post1.position.set(hx, hy + hLen * 0.38, normalSign * (fD + doorThick + 0.012));
      const post2 = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.016, 0.028), mats.matDarkChrome);
      post2.position.set(hx, hy - hLen * 0.38, normalSign * (fD + doorThick + 0.012));
      grp.add(bar, post1, post2);
    };

    const addDispenserAlcove = (dx: number, dy: number, dw: number, dh: number) => {
      if (box.fridgeConcealed) return;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(dw, dh, 0.014), mats.matDarkChrome);
      frame.position.set(dx, dy, normalSign * (fD + doorThick + 0.002));
      const led = new THREE.Mesh(new THREE.BoxGeometry(dw * 0.58, 0.016, 0.006), matLedBlue);
      led.position.set(dx, dy + dh * 0.34, normalSign * (fD + doorThick + 0.01));
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.006, 0.028, 10), mats.matSteel);
      spout.position.set(dx, dy + dh * 0.14, normalSign * (fD + doorThick + 0.014));
      const tray = new THREE.Mesh(new THREE.BoxGeometry(dw * 0.75, 0.012, 0.018), mats.matSteel);
      tray.position.set(dx, dy - dh * 0.38, normalSign * (fD + doorThick + 0.01));
      grp.add(frame, led, spout, tray);
    };

    const leavesTop = by + fH - 0.012;
    const leavesBot = by + ventH + 0.022;
    const leavesH = Math.max(0.9, leavesTop - leavesBot);
    const leavesMidY = leavesBot + leavesH / 2;

    if (model === 'single-door') {
      const singleD = new THREE.Mesh(new THREE.BoxGeometry(fW - 0.012, leavesH, doorThick), matBrushedInox);
      singleD.position.set(cx, leavesMidY, frontDoorZ);
      singleD.castShadow = true;
      singleD.userData = { kind: 'box', wallId: wall.id, boxId: box.id } as Scene3DHitData;
      grp.add(singleD);
      interactables.push(singleD);

      const hingeCap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.045), mats.matDarkChrome);
      hingeCap.position.set(cx - fW * 0.42, by + fH - 0.002, normalSign * (fD + 0.015));
      if (!box.fridgeConcealed) grp.add(hingeCap);
      addFridgeHandle(cx + fW * 0.37, leavesMidY + leavesH * 0.05, leavesH * 0.62);
    } else if (model === 'single') {
      const freezerH = leavesH * 0.31;
      const upperH = leavesH - freezerH - 0.014;
      const upperY = leavesTop - upperH / 2;
      const freezerY = leavesBot + freezerH / 2;

      const dUpper = new THREE.Mesh(new THREE.BoxGeometry(fW - 0.012, upperH, doorThick), matBrushedInox);
      dUpper.position.set(cx, upperY, frontDoorZ);
      const dFreezer = new THREE.Mesh(new THREE.BoxGeometry(fW - 0.012, freezerH, doorThick), matBrushedInox);
      dFreezer.position.set(cx, freezerY, frontDoorZ);
      dUpper.castShadow = dFreezer.castShadow = true;
      dUpper.userData = dFreezer.userData = { kind: 'box', wallId: wall.id, boxId: box.id } as Scene3DHitData;
      grp.add(dUpper, dFreezer);
      interactables.push(dUpper, dFreezer);

      // Top hinge cap + stainless bar handles
      const hingeCap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.045), mats.matDarkChrome);
      hingeCap.position.set(cx - fW * 0.42, by + fH - 0.002, normalSign * (fD + 0.015));
      if (!box.fridgeConcealed) grp.add(hingeCap);
      addFridgeHandle(cx + fW * 0.38, upperY - upperH * 0.08, upperH * 0.56);
      addFridgeHandle(cx + fW * 0.38, freezerY, freezerH * 0.65);
    } else if (model === 'twin') {
      const leafW = (fW - 0.026) / 2;
      const leftX = cx - leafW / 2 - 0.008;
      const rightX = cx + leafW / 2 + 0.008;

      const dLeft = new THREE.Mesh(new THREE.BoxGeometry(leafW, leavesH, doorThick), matBrushedInox);
      dLeft.position.set(leftX, leavesMidY, frontDoorZ);
      const dRight = new THREE.Mesh(new THREE.BoxGeometry(leafW, leavesH, doorThick), matBrushedInox);
      dRight.position.set(rightX, leavesMidY, frontDoorZ);
      dLeft.castShadow = dRight.castShadow = true;
      dLeft.userData = dRight.userData = { kind: 'box', wallId: wall.id, boxId: box.id } as Scene3DHitData;
      grp.add(dLeft, dRight);
      interactables.push(dLeft, dRight);

      // Twin top hinge caps + center handles + dispenser alcove
      const capL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.02, 0.045), mats.matDarkChrome);
      capL.position.set(cx - fW * 0.43, by + fH - 0.002, normalSign * (fD + 0.015));
      const capR = capL.clone();
      capR.position.x = cx + fW * 0.43;
      if (!box.fridgeConcealed) grp.add(capL, capR);

      addDispenserAlcove(leftX, leavesBot + leavesH * 0.58, Math.min(0.22, leafW * 0.55), 0.32);
      addFridgeHandle(cx - 0.045, leavesBot + leavesH * 0.52, leavesH * 0.58);
      addFridgeHandle(cx + 0.045, leavesBot + leavesH * 0.52, leavesH * 0.58);
    } else {
      // Side-by-Side (classic 42% narrow freezer left, 58% fresh food right)
      const gap = 0.012;
      const leftW = (fW - gap - 0.012) * 0.41;
      const rightW = (fW - gap - 0.012) * 0.59;
      const seamX = cx - fW / 2 + 0.006 + leftW + gap / 2;
      const leftX = seamX - gap / 2 - leftW / 2;
      const rightX = seamX + gap / 2 + rightW / 2;

      const dLeft = new THREE.Mesh(new THREE.BoxGeometry(leftW, leavesH, doorThick), matBrushedInox);
      dLeft.position.set(leftX, leavesMidY, frontDoorZ);
      const dRight = new THREE.Mesh(new THREE.BoxGeometry(rightW, leavesH, doorThick), matBrushedInox);
      dRight.position.set(rightX, leavesMidY, frontDoorZ);
      dLeft.castShadow = dRight.castShadow = true;
      dLeft.userData = dRight.userData = { kind: 'box', wallId: wall.id, boxId: box.id } as Scene3DHitData;
      grp.add(dLeft, dRight);
      interactables.push(dLeft, dRight);

      const capL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.02, 0.045), mats.matDarkChrome);
      capL.position.set(cx - fW * 0.43, by + fH - 0.002, normalSign * (fD + 0.015));
      const capR = capL.clone();
      capR.position.x = cx + fW * 0.43;
      if (!box.fridgeConcealed) grp.add(capL, capR);

      addDispenserAlcove(leftX, leavesBot + leavesH * 0.58, Math.min(0.22, leftW * 0.62), 0.34);
      addFridgeHandle(seamX - 0.042, leavesBot + leavesH * 0.52, leavesH * 0.56);
      addFridgeHandle(seamX + 0.042, leavesBot + leavesH * 0.52, leavesH * 0.56);
    }

    if (isBoxSel) {
      addOutlineHighlight(grp, bw, bh, bd, bx + bw / 2, by + bh / 2, normalSign * (bd / 2));
      addBox3DHandles(grp, wall.id, box, bodyBottomY, bh, bd, normalSign, mats.matHandleGizmo, interactables);
    }
    return grp;
  }

  // 3. Carcass panels (left, right, top, bottom, back), carving open bays for exposed chimney hoods!
  const carcD = Math.max(0.12, bd - 0.02);
  const cz = normalSign * (carcD / 2);
  const bodyCenterY = bodyBottomY + bodyH / 2;

  const unitCarcasses=buildUnitCarcasses(box,wall,blockedZones,project.walls);
  const solidHorizSpans=unitCarcasses.filter(c=>c.parts.length).map(c=>({s:c.x0,e:c.x1}));
  const carcassMeshes: THREE.Mesh[] = [];
  const rawIn=getBoxFrameInsets(box);
  const scaleX=Math.max(.2,(box.width-rawIn.left-rawIn.right)/Math.max(1,box.width));
  const colSpans=getWallColumnSpans(wall,project.columns||[]);
  const structuralSeams=drawerSupportSeams(box).filter(u=>
    !isDividerNearBlockedCorner(box,u,blockedZones)&&!colSpans.some(cs=>
      box.elevY<cs.elevY+cs.height-1&&box.elevY+box.height>cs.elevY+1&&u>=cs.startCm-box.offsetX-1.5&&u<=cs.endCm-box.offsetX+1.5));
  const sinkBowls = box.type === 'base' ? wall.appliances
    .filter(app=>{const sp=applianceSupport(app,wall);return app.kind==='sink'&&sp.start>=box.offsetX-.1&&sp.end<=box.offsetX+box.width+.1;})
    .flatMap(app => sinkFootprint(app, bd, normalSign).bowls) : [];

  // Cooktops are surface mounted: the black/steel plate rests on uninterrupted
  // countertop stone. Only actual sinks cut through the slab.
  const countertopCutouts = sinkBowls;

  // Every structural bay is independently manufactured (including the
  // two 16mm sides at shared boundaries). Grooves are real removed volume.
  for(const {unit,x0,parts} of unitCarcasses){
    const u0=unit.startCm,u1=unit.endCm;
    for(const part of parts){
      const fr=part.frameId?box.frames?.find(f=>f.id===part.frameId):undefined;
      const trimMat=fr?.color?new THREE.MeshStandardMaterial({color:fr.color,roughness:.4}):fr?.id===project.selectedFrameId?mats.matHandleGizmo:fr?.finish?matPack.getDoorMaterial(fr.finish,'flat',false,false):boxBodyMat;
      if(part.miterPolygonXZ){
        const shape=new THREE.Shape();
        part.miterPolygonXZ.forEach(([x,z],i)=>i?shape.lineTo(x*CM,-normalSign*z*CM):shape.moveTo(x*CM,-normalSign*z*CM));
        shape.closePath();
        const geo=new THREE.ExtrudeGeometry(shape,{depth:(part.stock[4]-part.stock[1])*CM,bevelEnabled:false});
        geo.rotateX(-Math.PI/2);
        const mesh=new THREE.Mesh(geo,trimMat);
        mesh.position.set(bx+x0*CM,bodyBottomY+part.stock[1]*CM,0);
        mesh.userData={kind:fr?'frame':'box',wallId:wall.id,boxId:box.id,frameId:fr?.id,stockPartId:unit.id+'_'+part.id};
        carcassMeshes.push(mesh);continue;
      }
      const seam=part.kind==='side-left'&&structuralSeams.some(s=>Math.abs(s-u0)<.1)?u0:
        part.kind==='side-right'&&structuralSeams.some(s=>Math.abs(s-u1)<.1)?u1:undefined;
      const isDivSel=seam!==undefined&&project.selectedUnitDivider?.boxId===box.id&&Math.abs(project.selectedUnitDivider.seamCm-seam)<=1.2;
      const mat=part.finish?matPack.getCabinetBodyMaterial(part.finish,{...box,color:undefined,texture:'smooth'}):fr?trimMat:part.kind==='plinth'?mats.matPlinth:part.kind==='fiber'?mats.matCabinetBack:isDivSel?mats.matHandleGizmo:
        ((part.kind==='side-left'||part.kind==='side-right')&&seam===undefined||part.kind==='trim-front'||part.kind==='trim-return')?boxBodyMat:mats.matCarcass;
      for(const [x,y,z,X,Y,Z] of part.solids){
        const mesh=new THREE.Mesh(new THREE.BoxGeometry((X-x)*CM,(Y-y)*CM,(Z-z)*CM),mat);
        mesh.position.set(bx+(x0+(x+X)/2)*CM,bodyBottomY+(y+Y)/2*CM,normalSign*(z+Z)/2*CM);
        mesh.userData={kind:fr?'frame':seam===undefined?'box':'unit-div',wallId:wall.id,boxId:box.id,seamCm:seam,frameId:fr?.id,
          stockPartId:unit.id+'_'+part.id,stockSizeMm:[(part.stock[3]-part.stock[0])*10,(part.stock[4]-part.stock[1])*10,(part.stock[5]-part.stock[2])*10]} as Scene3DHitData;
        carcassMeshes.push(mesh);
      }
    }
  }
  for (const pm of carcassMeshes) {
    pm.castShadow = true;
    pm.receiveShadow = true;
    pm.userData = { kind: 'box', wallId: wall.id, boxId: box.id, ...pm.userData } as Scene3DHitData;
    grp.add(pm);
    interactables.push(pm);
  }

  // 4. Countertop Stone Slab (flush width, corner overhang trim, independent top/bottom front edge profiles)
  const primaryIsland=wall.island&&!wall.island.edgeModule&&project.walls.find(w=>w.island?.groupId===wall.island!.groupId&&!w.island.secondary&&!w.island.edgeModule);
  if (topPadM > 0.005 && !(primaryIsland&&islandSlab(primaryIsland,project.walls))) {
    const slabD = bd + 0.02;
    const ctTopEdge = project.settings?.countertopTopEdge ?? 'square';
    const ctBottomEdge = project.settings?.countertopBottomEdge ?? 'square';

    // Trim 2cm where an owner perpendicular wall's base countertop overhangs into a non-owner corner start/end
    let trimLeftM = 0;
    let trimRightM = 0;
    const cornerJunctions = detectCornerJunctions(project.walls, project.cornerOwners);
    for (const z of blockedZones) {
      if (z.tier !== 'lower' || z.role !== 'side-profile') continue;
      const j = cornerJunctions.find((cj) => cj.key === z.cornerKey);
      if (!j || j.ownerWallId === wall.id) continue;
      const ownerWall = project.walls.find((ow) => ow.id === j.ownerWallId);
      const ownerEnd = j.wallAId === ownerWall?.id ? j.wallAEnd : j.wallBEnd;
      const ownerHasCountertopAtCorner = Boolean(
        ownerWall?.boxes.some(
          (ob) =>
            ob.type === 'base' &&
            ob.countertopCm > 0 &&
            (ownerEnd === 'start' ? ob.offsetX <= 5 : ob.offsetX + ob.width >= ownerWall.length - 5)
        )
      );
      if (!ownerHasCountertopAtCorner) continue;
      if (z.startCm <= 1 && Math.abs(box.offsetX - z.endCm) <= 1.2) {
        trimLeftM = Math.max(trimLeftM, 0.02);
      }
      if (z.endCm >= wall.length - 1 && Math.abs(box.offsetX + box.width - z.startCm) <= 1.2) {
        trimRightM = Math.max(trimRightM, 0.02);
      }
    }

    const slabStartX = bx + trimLeftM;
    const slabW = Math.max(0.04, bw - trimLeftM - trimRightM);
    const slabSign: 1 | -1 = normalSign >= 0 ? 1 : -1;
    const slabGeo = countertopCutouts.length
      ? createSinkCountertopGeometry({
          startX: slabStartX,
          width: slabW,
          depth: slabD,
          thickness: topPadM,
          normalSign: slabSign,
          topEdge: ctTopEdge,
          bottomEdge: ctBottomEdge,
          bowls: countertopCutouts,
        })
      : createCountertopSectionGeometry({
          startX: slabStartX,
          width: slabW,
          zStart: 0,
          zEnd: slabD,
          thickness: topPadM,
          normalSign: slabSign,
          topEdge: ctTopEdge,
          bottomEdge: ctBottomEdge,
        });

    const slab = new THREE.Mesh(slabGeo, mats.matCountertop);
    slab.position.y = bodyBottomY + bodyH;
    slab.castShadow = true;
    slab.receiveShadow = true;
    slab.userData = { kind: 'countertop', wallId: wall.id, boxId: box.id } as Scene3DHitData;
    grp.add(slab);
    interactables.push(slab);
    if (project.selectedSurface === 'countertop') {
      addOutlineHighlight(
        grp,
        slabW,
        topPadM,
        slabD,
        slabStartX + slabW / 2,
        bodyBottomY + bodyH + topPadM / 2,
        slabSign * (slabD / 2)
      );
    }
  }

  // Compute inner frame insets
  const innerBottomY = bodyBottomY + rawIn.bottom * CM;
  const innerH = Math.max(0.08, bodyH - (rawIn.top + rawIn.bottom) * CM);
  const trimFaceZ = normalSign * (carcD + 0.01);
  const frontFaceZ = box.facadeMount && box.facadeMount!=='overlay' ? normalSign*(carcD+0.007) : trimFaceZ;

  // 5. Perimeter / Seam Frames (excluding seam frames colliding with columns)
  for (const fr of unitCarcasses.length?[]:box.frames || []) {
    if (fr.side === 'seam' && fr.seamCm !== undefined) {
      const inCol = colSpans.some(
        (cs) =>
          box.elevY < cs.elevY + cs.height - 1 &&
          box.elevY + box.height > cs.elevY + 1 &&
          fr.seamCm! >= cs.startCm - box.offsetX - 1.5 &&
          fr.seamCm! <= cs.endCm - box.offsetX + 1.5
      );
      if (inCol) continue;
    }
    const fM = fr.widthCm * CM;
    const isFSel = fr.id === project.selectedFrameId;
    const fMat = fr.facadePreset&&box.facadeMount==='body-inset' ? boxBodyMat : fr.color ? new THREE.MeshStandardMaterial({ color: fr.color, roughness: 0.4 }) : isFSel ? mats.matHandleGizmo : fr.finish?matPack.getDoorMaterial(fr.finish,'flat',false,false):mats.matFrame;
    let mesh: THREE.Mesh | null = null;
    if (fr.side === 'left') {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(fM, bodyH, 0.022), fMat);
      mesh.position.set(bx + fM / 2, bodyCenterY, trimFaceZ);
    } else if (fr.side === 'right') {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(fM, bodyH, 0.022), fMat);
      mesh.position.set(bx + bw - fM / 2, bodyCenterY, trimFaceZ);
    } else if (fr.side === 'top') {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, fM, 0.022), fMat);
      mesh.position.set(bx + bw / 2, bodyBottomY + bodyH - fM / 2, trimFaceZ);
    } else if (fr.side === 'bottom') {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, fM, 0.022), fMat);
      mesh.position.set(bx + bw / 2, bodyBottomY + fM / 2, trimFaceZ);
    } else if (fr.side === 'seam' && fr.seamCm !== undefined) {
      const sx = bx + (rawIn.left + fr.seamCm * scaleX) * CM;
      mesh = new THREE.Mesh(new THREE.BoxGeometry(fM, innerH, 0.022), fMat);
      mesh.position.set(sx, innerBottomY + innerH / 2, trimFaceZ);
    }
    if (mesh) {
      mesh.userData = { kind: 'frame', wallId: wall.id, boxId: box.id, frameId: fr.id } as Scene3DHitData;
      grp.add(mesh);
      interactables.push(mesh);
    }
  }

  const jointWidth = 0.0022;
  const backFaceZ = normalSign * 0.0116;
  const joints: JointLine[] = [];
  for (const span of solidHorizSpans) {
    const left = bx + span.s * CM + board;
    const right = bx + span.e * CM - board;
    if (right <= left) continue;
    const midX = (left + right) / 2;
    joints.push([right - left, jointWidth, midX, bodyBottomY + board, backFaceZ],
      [right - left, jointWidth, midX, bodyBottomY + bodyH - board, backFaceZ],
      [jointWidth, bodyH - 2 * board, left, bodyCenterY, backFaceZ],
      [jointWidth, bodyH - 2 * board, right, bodyCenterY, backFaceZ]);
  }
  for (const divider of structuralSeams) {
    if (isDividerNearBlockedCorner(box, divider, blockedZones)) continue;
    const x = bx + (rawIn.left + divider * scaleX) * CM;
    if (!solidHorizSpans.some(span => x > bx + span.s * CM && x < bx + span.e * CM)) continue;
    for (const side of [-1, 1]) joints.push([jointWidth, innerH, x + side * 0.016, innerBottomY + innerH / 2, backFaceZ]);
  }

  // 7. Interior Shelves (horizontal shelves & vertical partitions)
  for (const sh of effectiveInteriorShelves(box,wall)) {
    const isShSel = sh.id === project.selectedShelfId;
    if (sh.orient === 'vertical') {
      const xCm = sh.startCm + (sh.xRatio ?? 0.5) * (sh.endCm - sh.startCm);
      const vx = bx + (rawIn.left + xCm * scaleX) * CM;
      const vh = Math.max(0.08, innerH - 0.02);
      const vMesh = new THREE.Mesh(
        new THREE.BoxGeometry(board, vh, carcD - 0.04),
        isShSel ? mats.matHandleGizmo : mats.matShelf
      );
      vMesh.position.set(vx, innerBottomY + innerH / 2, normalSign * ((carcD - 0.04) / 2 + 0.01));
      joints.push([jointWidth, vh, vx - 0.009, vMesh.position.y, backFaceZ], [jointWidth, vh, vx + 0.009, vMesh.position.y, backFaceZ]);
      vMesh.userData = { kind: 'shelf', wallId: wall.id, boxId: box.id, shelfId: sh.id } as Scene3DHitData;
      grp.add(vMesh);
      interactables.push(vMesh);
      continue;
    }

    const bounds=wardrobeOpeningBounds(box,sh.startCm,sh.endCm,rawIn,scaleX);
    const shared=isSharedWardrobe(box);
    const sx = bx + (shared?bounds.left:rawIn.left+sh.startCm*scaleX+CABINET_BOARD_CM)*CM;
    const sw = Math.max(0.06,shared?(bounds.right-bounds.left)*CM:(sh.endCm-sh.startCm)*scaleX*CM-0.032);
    const sy = innerBottomY + innerH * (1 - sh.yRatio);
    const shMesh = new THREE.Mesh(
      new THREE.BoxGeometry(sw, board, carcD - 0.04),
      isShSel ? mats.matHandleGizmo : mats.matShelf
    );
    shMesh.position.set(sx + sw / 2, sy, normalSign * ((carcD - 0.04) / 2 + 0.01));
    joints.push([sw, jointWidth, shMesh.position.x, sy + 0.009, backFaceZ]);
    shMesh.userData = { kind: 'shelf', wallId: wall.id, boxId: box.id, shelfId: sh.id } as Scene3DHitData;
    grp.add(shMesh);
    interactables.push(shMesh);
  }

  // Hanging rails remain independent interior fittings even with overlaid hinged doors.
  for(const rod of box.wardrobeRods??[]){
    const bounds=wardrobeOpeningBounds(box,rod.startCm,rod.endCm,rawIn,scaleX);
    const l=bx+bounds.left*CM;
    const r=bx+bounds.right*CM;
    if(r<=l+.04)continue;
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,r-l,12),mats.matSteel);
    mesh.rotation.z=Math.PI/2;
    mesh.position.set((l+r)/2,innerBottomY+innerH*Math.max(.05,Math.min(.95,rod.yRatio)),normalSign*carcD*.5);
    grp.add(mesh);
  }

  // Facade gaps come from the actual panel edges. Never leave fixed black
  // seam lines across the opening when hinged doors/drawers move.
  addJointLines(grp, joints, mats.matDoorRevealDark);

  // 7b. Real corner fillers and base top rails; no decorative side stiles.
  const carpentry = getBoxCarpentryElements(box, wall, blockedZones, project.columns || []);
  for (const cp of carpentry) {
    if(cp.kind==='corner-filler'&&box.units?.some(u=>u.corner&&cp.startCm>=u.startCm-.5&&cp.startCm+cp.widthCm<=u.endCm+.5))continue;
    if(cp.kind==='top-rail')continue; // structural top braces are built above
    const cxPos = bx + (rawIn.left + (cp.startCm + cp.widthCm / 2) * scaleX) * CM;
    const cw = Math.max(0.015, cp.widthCm * scaleX * CM + (cp.depthMode === 'corner-filler' ? 0.002 : 0));
    const ch = Math.max(0.02, Math.min(innerH, cp.heightCm * CM));
    const cyPos = innerBottomY + innerH - cp.topOffsetCm * CM - ch / 2;
    const depth = cp.depthMode === 'corner-filler' ? 0.022 : 0.018;
    const czPos =
      cp.depthMode === 'corner-filler'
        ? frontFaceZ - normalSign * 0.002
        : normalSign * (carcD - depth / 2);

    const cpMesh = new THREE.Mesh(
      new THREE.BoxGeometry(cw, ch, depth),
      boxBodyMat
    );
    cpMesh.position.set(cxPos, cyPos, czPos);
    cpMesh.castShadow = true;
    cpMesh.receiveShadow = true;
    cpMesh.userData = { kind: 'box', wallId: wall.id, boxId: box.id } as Scene3DHitData;
    grp.add(cpMesh);
    interactables.push(cpMesh);
  }

  // Inside drawers are fittings behind the full door. Keep them visible in cutaway mode.
    for (const front of box.doors.flatMap(d => getDoorFrontPanels(box, d, wall, true))) {
      const inside=front.compartmentKey==='wardrobe-inside';
      if(doorsHidden&&!inside)continue;
      buildDoor3D({
        wall,
        box: front.door.frontLeafParentId ? {...box,handles:frontPanelHandles(box,front.door)} : inside||front.compartmentKey==='wardrobe-bottom'||(front.compartmentKey&&front.door.kind==='drawer'&&box.type==='tall') ? {
          ...box, handles: Array.from({length:front.door.drawerRatios.length+1},(_,rowIndex)=>({
            id:front.door.id+':drawer:'+rowIndex,doorId:front.door.id,rowIndex,xRatio:.5,yRatio:.5,
            orient:'horizontal' as const,style:box.preferredHandleStyle??box.handles.find(h=>h.doorId===front.door.id)?.style??'simple',lengthCm:box.preferredHandleStyle==='handleless'?0:16
          }))
        } : {...box,handles:frontPanelHandles(box,front.door)},
        door: front.door,
        animationId: inside?front.door.id+":inside":front.trimTop || front.trimBottom ? front.door.id + ":section:" + front.door.startCm + ":" + front.trimBottom : front.door.id,
        blockedZones,
        boxFinish,
        bx,
        bw,
        rawIn,
        scaleX,
        innerBottomY: innerBottomY + front.trimBottom * CM,
        innerH: innerH - (front.trimTop + front.trimBottom) * CM,
        frontFaceZ:inside?frontFaceZ-normalSign*.055:frontFaceZ,
        carcD:inside?Math.max(.1,carcD-.055):carcD,
        inside,
        normalSign,
        doorOpenProgress,
        project,
        animatedDoors,
        interactables,
        grp,
        matPack,
        mats,
      });
    }


  // 8. When Doors are Hidden -> Render selectable/interactive Unit Bay overlays
  if (doorsHidden) {
    const units = getUnitsInBox(box, blockedZones);
    for (const u of units) {
      if (u.blockedReason === 'یخچال طبقه داخلی ندارد') continue;
      const ux = bx + (rawIn.left + u.startCm * scaleX) * CM;
      const uw = Math.max(0.08, u.widthCm * scaleX * CM - 0.01);
      const isUSel =
        project.selectedUnit?.boxId === box.id &&
        Math.abs(project.selectedUnit.startCm - u.startCm) <= 1.8 &&
        Math.abs(project.selectedUnit.endCm - u.endCm) <= 1.8;

      const uMat = new THREE.MeshStandardMaterial({
        color: isUSel ? 0x7c3aed : 0x94a3b8,
        transparent: true,
        opacity: isUSel ? 0.34 : 0.14,
        roughness: 0.6,
      });
      const uBay = new THREE.Mesh(new THREE.BoxGeometry(uw, innerH - 0.02, carcD * 0.8), uMat);
      uBay.position.set(ux + uw / 2 + 0.005, innerBottomY + innerH / 2, normalSign * (carcD * 0.45));
      uBay.userData = {
        kind: 'unit',
        wallId: wall.id,
        boxId: box.id,
        unitStart: u.startCm,
        unitEnd: u.endCm,
      } as Scene3DHitData;
      grp.add(uBay);
      interactables.push(uBay);
    }
  } else {
    // 9b. 3D Drawer resize handles (40..110cm) and touching door seam resize handles in Select mode
    const showSelectHandles = tool === 'select' || (tool === undefined && Boolean(project.selectedDoorId));
    if (showSelectHandles) {
      const sortedDoors = [...box.doors].sort((a, b) => a.startCm - b.startCm);
      const gizmoZ = frontFaceZ + normalSign * 0.028;
      const midY = innerBottomY + innerH / 2;
      for (let di = 0; di < sortedDoors.length; di++) {
        const door = sortedDoors[di];
        const isDoorSel =
          door.id === project.selectedDoorId ||
          Boolean(project.multiSelection?.doorIds.includes(door.id));
        const dxLeft = bx + (rawIn.left + door.startCm * scaleX) * CM;
        const dwM = Math.max(0.05, door.widthCm * scaleX * CM);

        if (door.kind === 'drawer' && isDoorSel) {
          const mkDrawerPill = (px: number, edge: 'left' | 'right') => {
            const pill = new THREE.Mesh(
              new THREE.BoxGeometry(0.032, 0.16, 0.032),
              mats.matDrawerGizmo
            );
            pill.position.set(px, midY, gizmoZ);
            pill.renderOrder = 20;
            pill.userData = {
              kind: 'drawer-resize-handle',
              wallId: wall.id,
              boxId: box.id,
              doorId: door.id,
              edge,
            } as Scene3DHitData;
            grp.add(pill);
            interactables.push(pill);
          };
          mkDrawerPill(dxLeft, 'left');
          mkDrawerPill(dxLeft + dwM, 'right');
        }

        const nextDoor = di < sortedDoors.length - 1 ? sortedDoors[di + 1] : null;
        if (
          nextDoor &&
          door.kind !== 'fridge' &&
          door.kind !== 'drawer' &&
          nextDoor.kind !== 'drawer' &&
          Math.abs(door.startCm + door.widthCm - nextDoor.startCm) <= 1.2 &&
          (isBoxSel ||
            isDoorSel ||
            nextDoor.id === project.selectedDoorId ||
            Boolean(project.multiSelection?.doorIds.includes(nextDoor.id)))
        ) {
          const seamPill = new THREE.Mesh(
            new THREE.BoxGeometry(0.03, 0.17, 0.03),
            mats.matSeamGizmo
          );
          seamPill.position.set(dxLeft + dwM, midY, gizmoZ);
          seamPill.renderOrder = 20;
          seamPill.userData = {
            kind: 'door-seam-handle',
            wallId: wall.id,
            boxId: box.id,
            leftDoorId: door.id,
          } as Scene3DHitData;
          grp.add(seamPill);
          interactables.push(seamPill);
        }
      }
    }
  }

  // Selection wireframe + 3D move/resize handles
  if (isBoxSel) {
    addOutlineHighlight(grp, bw, bh, bd, bx + bw / 2, by + bh / 2, normalSign * (bd / 2));
    if (tool === 'move') {
      addBox3DHandles(grp, wall.id, box, by, bh, bd, normalSign, mats.matHandleGizmo, interactables);
    }
  }

  return grp;
}

function addBox3DHandles(
  grp: THREE.Group,
  wallId: string,
  box: CabinetBox,
  by: number,
  bh: number,
  bd: number,
  normalSign: number,
  mat: THREE.Material,
  interactables: THREE.Object3D[]
) {
  const bx = box.offsetX * CM;
  const bw = box.width * CM;
  const frontZ = normalSign * (bd + 0.045);

  const mkPill = (
    w: number,
    h: number,
    d: number,
    px: number,
    py: number,
    pz: number,
    handleSide: 'left' | 'right' | 'top' | 'bottom'
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(px, py, pz);
    m.userData = { kind: 'box-handle', wallId, boxId: box.id, handleSide } as Scene3DHitData;
    grp.add(m);
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(w, 0.095), Math.max(h, 0.095), Math.max(d, 0.06)),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.copy(m.position);
    hit.userData = m.userData;
    grp.add(hit);
    interactables.push(hit);
  };

  // Left & Right width resize pills
  mkPill(0.035, 0.14, 0.035, bx - 0.025, by + bh / 2, frontZ, 'left');
  mkPill(0.035, 0.14, 0.035, bx + bw + 0.025, by + bh / 2, frontZ, 'right');
  // Top height resize pill
  mkPill(0.16, 0.035, 0.035, bx + bw / 2, by + bh + 0.025, frontZ, 'top');
  // Bottom elevation resize pill for wall cabinets
  if (box.type === 'wall' || box.type === 'wall-deep') {
    mkPill(0.16, 0.035, 0.035, bx + bw / 2, by - 0.025, frontZ, 'bottom');
  }
}

type JointLine = [width: number, height: number, x: number, y: number, z: number];

function addJointLines(group: THREE.Group, lines: JointLine[], material: THREE.Material) {
  if (!lines.length) return;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, lines.length);
  const transform = new THREE.Object3D();
  lines.forEach(([width, height, x, y, z], index) => {
    transform.position.set(x, y, z);
    transform.scale.set(width, height, 0.0014);
    transform.updateMatrix();
    mesh.setMatrixAt(index, transform.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  group.add(mesh);
}

/** Same panel renderer and handle geometry as the kitchen, with local resolved opening bounds. */
export function buildResolvedUnitFront(unit:UnitAssembly,g:GeometryBox3D,index:number,project:ProjectState,matPack:KitchenMaterialPack,mats:Parameters<typeof buildDoor3D>[0]['mats'],animatedDoors:AnimatedDoorHandle[]=[]):THREE.Group {
 const {box,door}=nativeFront(unit,g,index);
 const wall={id:'ub:'+unit.id,boxes:[box],appliances:[],openings:[]} as unknown as Wall;
 const grp=new THREE.Group();
 buildDoor3D({frontOnly:true,wall,box,door,animationId:g.meshId,blockedZones:[],boxFinish:box.finish??'warm-white',bx:-box.width*CM/2,bw:box.width*CM,rawIn:{left:0,right:0,top:0,bottom:0},scaleX:1,innerBottomY:-box.height*CM/2,innerH:box.height*CM,frontFaceZ:0,carcD:box.depth*CM,normalSign:1,doorOpenProgress:0,project,animatedDoors,interactables:[],grp,matPack,mats});
 grp.traverse(o=>{o.userData={...o.userData,logicalId:g.logicalId,role:g.role,meshId:g.meshId};});
 return grp;
}

function buildDoor3D(ctx: {
  inside?: boolean;
  frontOnly?: boolean;
  wall: Wall;
  box: CabinetBox;
  door: DoorUnit;
  animationId: string;
  blockedZones: BlockedZone[];
  boxFinish: CabinetFinishId;
  bx: number;
  bw: number;
  rawIn: { left: number; right: number; top: number; bottom: number };
  scaleX: number;
  innerBottomY: number;
  innerH: number;
  frontFaceZ: number;
  carcD: number;
  normalSign: number;
  doorOpenProgress: number;
  project: ProjectState;
  animatedDoors: AnimatedDoorHandle[];
  interactables: THREE.Object3D[];
  grp: THREE.Group;
  matPack: KitchenMaterialPack;
  mats: {
    matDoorRevealDark: THREE.Material;
    matCarcass: THREE.Material;
    matCabinetBack: THREE.Material;
    matGlass: THREE.Material;
    matFrostedGlass: THREE.Material;
    matFrame: THREE.Material;
    matSteel: THREE.Material;
    matDarkChrome: THREE.Material;
    matHiddenTrim: THREE.Material;
    matHandleGizmo: THREE.Material;
  };
}) {
  const {
    wall,
    box,
    door,
    animationId,
    blockedZones,
    boxFinish,
    bx,
    rawIn,
    scaleX,
    innerBottomY,
    innerH,
    frontFaceZ,
    carcD,
    normalSign,
    doorOpenProgress,
    project,
    animatedDoors,
    interactables,
    grp,
    matPack,
    mats,
  } = ctx;
  const inside=!!ctx.inside;

  // Compute apron sink extra top inset if door sits right beneath ceramic apron sink
  let apronExtraM = 0;
  if (box.type === 'base') {
    const hasApron = wall.appliances.some((a) => {
      if (a.kind !== 'sink' || a.sinkModel !== 'ceramic-apron') return false;
      const ls = a.offsetX - box.offsetX;
      const le = ls + a.width;
      const mid = door.startCm + door.widthCm / 2;
      return mid >= ls - 1 && mid <= le + 1;
    });
    if (hasApron) apronExtraM = APRON_SINK_DEPTH_CM * CM;
  }

  // 4cm corner filler clearance so doors abutting an inside-corner perpendicular cabinet never clash
  let cornerLeftTrimCm = 0;
  let cornerRightTrimCm = 0;
  const boxTier =
    box.type === 'wall' ? 'wall-lower' : box.type === 'wall-deep' ? 'wall-upper' : 'lower';
  for (const z of blockedZones) {
    const tierMatches =
      z.tier === boxTier || ((box.type === 'tall' || box.type === 'closet') && z.tier === 'lower');
    if (!tierMatches || (z.boxId && z.boxId !== box.id)) continue;
    const ls = +(z.startCm - box.offsetX).toFixed(1);
    const le = +(z.endCm - box.offsetX).toFixed(1);
    if (door.widthCm >= 34 && Math.abs(door.startCm - le) <= 0.8) {
      cornerLeftTrimCm = Math.max(cornerLeftTrimCm, CORNER_FILLER_CM);
    }
    if (door.widthCm >= 34 && Math.abs(door.startCm + door.widthCm - ls) <= 0.8) {
      cornerRightTrimCm = Math.max(cornerRightTrimCm, CORNER_FILLER_CM);
    }
  }
  const effectiveStartCm = door.startCm + cornerLeftTrimCm;
  const effectiveWidthCm = Math.max(0, door.widthCm - cornerLeftTrimCm - cornerRightTrimCm);

  const insetDrawer=ctx.inside ? .03:0;
  const dw = Math.max(0.001, effectiveWidthCm * scaleX * CM - 0.006 - 2*insetDrawer);
  const dh = Math.max(0.001, innerH - apronExtraM - 0.006);
  const dxLeft = bx + (rawIn.left + effectiveStartCm * scaleX) * CM + 0.003 + insetDrawer;
  const dyBot = innerBottomY + 0.003;
  const doorThick = CABINET_BOARD_CM * CM;
  const isSel =
    door.id === project.selectedDoorId || Boolean(project.multiSelection?.doorIds.includes(door.id));

  if (door.kind === 'open' || door.kind === 'rail') {
    if (door.kind === 'rail') {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, dw - 0.02, 12), mats.matSteel);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(dxLeft + dw / 2, dyBot + dh * 0.85, normalSign * (carcD * 0.5));
      grp.add(rod);
    }
    return;
  }

  const dStyle: DoorStyle = door.doorStyle || 'flat';
  const isClosed = doorOpenProgress < 0.08;
  const doorFinish = door.finish ?? boxFinish;
  const doorAppearance = door.finish ? { reflection: box.reflection, roughness: box.roughness } : box;
  const doorMat = matPack.getDoorMaterial(doorFinish, dStyle, isClosed, isSel, doorAppearance);
  const doorEdgeMat = matPack.getDoorEdgeMaterial(doorFinish, isClosed, isSel);
  const doorBoxMats: THREE.Material[] = [doorEdgeMat, doorEdgeMat, doorEdgeMat, doorEdgeMat, doorMat, doorMat];
  const doorCncInnerMat = matPack.getDoorInnerCncMaterial(doorFinish, isSel);

  const doorHit: Scene3DHitData = {
    kind: 'door',
    animationId,
    wallId: wall.id,
    boxId: box.id,
    doorId: door.id,
  };

  // Flat door geometry is UNCHANGED. The sole extra vertex attribute tells
  // the fragment shader the physical dimensions, so the specular edge response
  // is 5mm on every panel; CNC bars and wooden lattice bars need it too.
  const addDoorNormalDimensions = (geometry: THREE.BoxGeometry, pw: number, ph: number) => {
    const attr = new Float32Array(geometry.getAttribute('position').count * 2);
    for (let i = 0; i < attr.length; i += 2) {
      attr[i] = pw;
      attr[i + 1] = ph;
    }
    geometry.setAttribute('cabinetDoorSize', new THREE.BufferAttribute(attr, 2));
    return geometry;
  };

  const makePanelMesh = (pw: number, ph: number, cx: number, cy: number, targetParent: THREE.Group, row = 0) => {
    const profile = box.handles.find(h => h.doorId === door.id && (h.rowIndex ?? 0) === row && h.style === 'f-profile');
    if (profile) {
      if (profile.orient === 'vertical') {
        const inset = Math.min(0.025, pw / 4);
        pw -= inset; cx += (profile.xRatio >= 0.5 ? -1 : 1) * inset / 2;
      } else {
        const inset = Math.min(0.025, ph / 4);
        ph -= inset; cy += (profile.yRatio <= 0.5 ? -1 : 1) * inset / 2;
      }
    }
    if (dStyle === 'glass' || dStyle === 'glass-frosted' || dStyle === 'glass-grid') {
      const woodGrid = dStyle === 'glass-grid';
      const st = Math.min(0.045, pw / 4, ph / 4);
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(0.04, pw - (woodGrid ? st * 2 : 0)),
          Math.max(0.04, ph - (woodGrid ? st * 2 : 0)), 0.008),
        dStyle === 'glass-frosted' ? mats.matFrostedGlass : mats.matGlass
      );
      glass.position.set(cx, cy, 0);
      glass.userData = doorHit;
      targetParent.add(glass);
      interactables.push(glass);
      if (woodGrid) {
        // Physical glazing bars in the selected cabinet's wood/paint finish.
        const addBar = (w: number, h: number, x: number, y: number) => {
          const bar = new THREE.Mesh(addDoorNormalDimensions(new THREE.BoxGeometry(w, h, doorThick), w, h), doorMat);
          bar.position.set(cx + x, cy + y, 0);
          bar.castShadow = true;
          bar.userData = doorHit;
          targetParent.add(bar);
          interactables.push(bar);
        };
        addBar(pw, st, 0, ph / 2 - st / 2);
        addBar(pw, st, 0, -ph / 2 + st / 2);
        addBar(st, ph - 2 * st, -pw / 2 + st / 2, 0);
        addBar(st, ph - 2 * st, pw / 2 - st / 2, 0);
        const innerW = pw - 2 * st, innerH = ph - 2 * st;
        for (const side of [-1, 1]) {
          addBar(0.014, innerH, side * innerW / 6, 0);
          addBar(innerW, 0.014, 0, side * innerH / 6);
        }
      }
    } else if (dStyle === 'cnc'||dStyle==='shaker') {
      // A routed single blank. Clamp the profile for narrow leaves and shallow drawers.
      const shaker=dStyle==='shaker';
      const st=shaker?Math.min(.07,pw*.22,ph*.22):Math.min(.055,pw*.16,ph/4);
      const recess=shaker?Math.min(.006,doorThick*.4):doorThick*.28;
      const back = new THREE.Mesh(addDoorNormalDimensions(
        new THREE.BoxGeometry(pw-2*st,ph-2*st,doorThick-recess),pw-2*st,ph-2*st),
        shaker?doorBoxMats:doorCncInnerMat);
      back.position.set(cx,cy,-normalSign*recess/2);
      const topR = new THREE.Mesh(addDoorNormalDimensions(new THREE.BoxGeometry(pw, st, doorThick), pw, st), doorBoxMats);
      topR.position.set(cx, cy + ph / 2 - st / 2, 0);
      const botR = new THREE.Mesh(addDoorNormalDimensions(new THREE.BoxGeometry(pw, st, doorThick), pw, st), doorBoxMats);
      botR.position.set(cx, cy - ph / 2 + st / 2, 0);
      const lR = new THREE.Mesh(addDoorNormalDimensions(new THREE.BoxGeometry(st, ph - st * 2, doorThick), st, ph - st * 2), doorBoxMats);
      lR.position.set(cx - pw / 2 + st / 2, cy, 0);
      const rR = new THREE.Mesh(addDoorNormalDimensions(new THREE.BoxGeometry(st, ph - st * 2, doorThick), st, ph - st * 2), doorBoxMats);
      rR.position.set(cx + pw / 2 - st / 2, cy, 0);
      // A small contact shadow inside the rebate, independent of shadow-map quality.
      const halfW=pw/2-st,halfH=ph/2-st;
      const fade=Math.min(shaker ? .012 : .018,halfW*.42,halfH*.42);
      const positions:number[]=[],colors:number[]=[],indices:number[]=[];
      const bands=shaker?[[0,.46],[1,0]]:[[0,.55],[.38,.04],[.58,.31],[1,0]];
      for(const [offset,opacity] of bands){
        const u=halfW-offset*fade,v=halfH-offset*fade;
        positions.push(-u,-v,0,u,-v,0,u,v,0,-u,v,0);
        for(let i=0;i<4;i++)colors.push(0,0,0,opacity);
      }
      for(let ring=0;ring<bands.length-1;ring++)for(let i=0;i<4;i++){
        const a=4*ring+i,b=4*ring+(i+1)%4;
        indices.push(a,b,b+4,a,b+4,a+4);
      }
      const relief=new THREE.BufferGeometry();
      relief.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      relief.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
      relief.setIndex(indices);
      const shade=new THREE.Mesh(relief,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:normalSign===1?THREE.FrontSide:THREE.BackSide}));
      shade.position.set(cx,cy,normalSign*(doorThick/2-recess+.0003));
      targetParent.add(shade,back, topR, botR, lR, rR);
      for (const m of [back, topR, botR, lR, rR]) {
        m.castShadow = true;
        m.receiveShadow = true;
        m.userData = doorHit;
        interactables.push(m);
      }
    } else {
      const panelGeometry = new THREE.BoxGeometry(pw, ph, doorThick);
      // Only adds metadata for the shading program; no changed geometry,
      // positions, bevel or silhouette. Works at any door dimensions.
      addDoorNormalDimensions(panelGeometry, pw, ph);
      const panel = new THREE.Mesh(panelGeometry, doorBoxMats);
      panel.position.set(cx, cy, 0);
      panel.castShadow = true;
      panel.receiveShadow = true;
      panel.userData = doorHit;
      targetParent.add(panel);
      interactables.push(panel);
    }
  };

  if (door.kind === 'lift' && door.hardwareKind === 'lift-bifold') {
    const upper = new THREE.Group();
    const lower = new THREE.Group();
    const upperHeight = dh * (door.drawerRatios[0] ?? 2 / 3);
    const lowerHeight = dh - upperHeight;
    const baseX = dxLeft + dw / 2;
    const baseY = dyBot + dh;
    upper.position.set(baseX, baseY, frontFaceZ);
    lower.position.y = -upperHeight;
    upper.add(lower);
    makePanelMesh(dw, upperHeight - 0.003, 0, -upperHeight / 2, upper);
    makePanelMesh(dw, lowerHeight - 0.003, 0, -lowerHeight / 2, lower, 1);
    grp.add(upper);

    for (const h of box.handles) {
      if (h.doorId !== door.id) continue;
      const isLower = h.rowIndex === 1;
      const leafHeight = isLower ? lowerHeight : upperHeight;
      const grip = buildHandleMesh(h.style, h.orient, h.lengthCm || 16, dw, leafHeight,
        doorThick, normalSign, mats.matDarkChrome, mats.matHiddenTrim, h.xRatio, h.yRatio, h.finish);
      grip.position.set((h.xRatio - 0.5) * dw, -leafHeight * h.yRatio, 0);
      grip.userData = { ...doorHit, kind: 'handle', handleId: h.id };
      (isLower ? lower : upper).add(grip);
      grip.traverse(child => { if (child instanceof THREE.Mesh) interactables.push(child); });
    }

    upper.traverse(child => {
      if (child instanceof THREE.Mesh || child.userData.kind === 'handle')
        child.userData = { ...child.userData, animationId };
    });

    if (canDoorOpenIn3D(box, door)) {
      const armGeometry = new THREE.CylinderGeometry(0.009, 0.009, 1, 10);
      const liftArms = [-1, 1].map(side => {
        const x = side * (dw / 2 - Math.min(0.035, dw / 6));
        const fixed = new THREE.Vector3(baseX + x, baseY - upperHeight * 0.82, frontFaceZ - normalSign * Math.min(carcD * 0.52, 0.15));
        const moving = new THREE.Vector3(x, -upperHeight * 0.73, -normalSign * 0.012);
        const mesh = new THREE.Mesh(armGeometry, mats.matDarkChrome);
        mesh.castShadow = true;
        grp.add(mesh);
        return { mesh, fixed, moving };
      });
      const anim: AnimatedDoorHandle = {
        doorId: animationId, group: upper, lowerLeaf: lower, liftArms, kind: 'bifold',
        normalSign, baseX, baseY, baseZ: frontFaceZ, baseRotX: 0, baseRotY: 0, maxAngle: Math.PI / 3,
      };
      applyAnimatedDoorProgress(anim, doorOpenProgress);
      animatedDoors.push(anim);
    }
    return;
  }

  // Drawers or stacked Lift doors
  if (door.kind === 'drawer' || (door.kind === 'lift' && door.drawerRatios.length > 0)) {
    const pts = [0, ...door.drawerRatios, 1];
    for (let r = 0; r < pts.length - 1; r++) {
      const partId = `${animationId}:row:${r}`;
      // pts are top-down (0 top .. 1 bottom in 2D SVG)
      const rTop = 1 - pts[r];
      const rBot = 1 - pts[r + 1];
      const rowH = Math.max(0.05, (rTop - rBot) * dh - 0.003);
      const rowBotY = dyBot + rBot * dh + 0.0015;
      const rowGrp = new THREE.Group();

      const rowCanOpen = canDoorOpenIn3D(box, door, r);

      if (door.kind === 'drawer') {
        const baseX = dxLeft + dw / 2;
        const baseY = rowBotY + rowH / 2;
        rowGrp.position.set(baseX, baseY, frontFaceZ);
        makePanelMesh(dw, rowH, 0, 0, rowGrp, r);
        if(!ctx.frontOnly){
        // Use the actual inner mounting faces (16 mm board or half of a
        // double divider), not an arbitrary 110 mm deduction from the front.
        const mount = drawerMountingBounds(box,door,rawIn,scaleX,inside);
        const leftFace=bx+mount.left*CM,rightFace=bx+mount.right*CM;
        const clearance=mount.clearance*CM;
        const bodyCenter=(leftFace+rightFace)/2-baseX;
        const drawerDepth = Math.max(0.08, carcD - CABINET_BACK_CM*CM - 0.04);
        const sideH = Math.max(0.03, Math.min(0.16, rowH * 0.58));
        const bodyW = Math.max(0.02, rightFace-leftFace-clearance*2);
        const bodyY = -rowH / 2 + sideH / 2 + 0.01;
        if(inside){
          for(const face of [leftFace,rightFace])for(const rear of [false,true]){
            const spacer=new THREE.Mesh(new THREE.BoxGeometry(mount.spacer*CM,sideH,.1),mats.matCarcass);
            spacer.position.set(face+(face===leftFace?-1:1)*mount.spacer*CM/2,baseY+bodyY,frontFaceZ-normalSign*(rear?Math.max(.05,drawerDepth-.05):.05));
            spacer.userData={kind:'box',wallId:wall.id,boxId:box.id} as Scene3DHitData;
            grp.add(spacer);interactables.push(spacer);
          }
        }
        const drawerParts: THREE.Mesh[]=[];
        for(const part of buildDrawerParts(bodyW/CM,sideH/CM,drawerDepth/CM)){
          for(const [x,y,z,X,Y,Z] of part.solids){
            const mesh=new THREE.Mesh(new THREE.BoxGeometry((X-x)*CM,(Y-y)*CM,(Z-z)*CM),
              part.id==='drawer-bottom'?mats.matCabinetBack:mats.matCarcass);
            mesh.position.set(bodyCenter-bodyW/2+(x+X)/2*CM,-rowH/2+.01+(y+Y)/2*CM,
              -normalSign*(drawerDepth+.01-(z+Z)/2*CM));
            drawerParts.push(mesh);
          }
        }
        // Simplified side-mount runners: fixed track meets the inner face;
        // moving track meets the drawer side. Their gap totals the clearance.
        if(rightFace-leftFace>clearance*2+.02){
          const railH=Math.min(.035,sideH*.65),railD=drawerDepth*.88,railY=bodyY-sideH*.15;
          for(const side of [-1,1]){
            const seam=side<0?mount.leftSeam:mount.rightSeam;
            const atOuter=side<0?door.startCm<=.1:door.startCm+door.widthCm>=box.width-.1;
            if(!atOuter&&(seam===undefined||isDividerNearBlockedCorner(box,seam,blockedZones)||getWallColumnSpans(wall,project.columns||[]).some(cs=>box.elevY<cs.elevY+cs.height-1&&box.elevY+box.height>cs.elevY+1&&seam>=cs.startCm-box.offsetX-1.5&&seam<=cs.endCm-box.offsetX+1.5)))continue;
            const face=side<0?leftFace:rightFace;
            const fixed=new THREE.Mesh(new THREE.BoxGeometry(clearance/2,railH,railD),mats.matSteel);
            fixed.position.set(face-side*clearance/4,baseY+railY,frontFaceZ-normalSign*(railD/2+.025));
            fixed.userData={kind:'box',wallId:wall.id,boxId:box.id} as Scene3DHitData;
            grp.add(fixed);interactables.push(fixed);
            const sliding=new THREE.Mesh(new THREE.BoxGeometry(clearance/2,railH*.8,railD),mats.matSteel);
            sliding.position.set(face-side*clearance*.75-baseX,railY,-normalSign*(railD/2+.025));
            drawerParts.push(sliding);
          }
        }
        const drawerJoints = new THREE.Group();
        drawerJoints.rotation.x = Math.PI / 2;
        drawerJoints.position.set(bodyCenter,-rowH / 2 + 0.021,0);
        const jointX = bodyW / 2 - 0.012;
        const midZ = -normalSign * (drawerDepth / 2 + 0.01);
        addJointLines(drawerJoints, [
          [0.0022, drawerDepth - 0.024, -jointX, midZ, 0],
          [0.0022, drawerDepth - 0.024, jointX, midZ, 0],
          [bodyW - 0.024, 0.0022, 0, -normalSign * 0.022, 0],
          [bodyW - 0.024, 0.0022, 0, -normalSign * (drawerDepth - 0.002), 0],
        ], mats.matDoorRevealDark);
        rowGrp.add(drawerJoints);
        for (const part of drawerParts) {
          part.castShadow = true;
          part.receiveShadow = true;
          part.userData = doorHit;
          interactables.push(part);
          rowGrp.add(part);
        }
        }
        if (rowCanOpen) {
          const handle: AnimatedDoorHandle = {
            doorId: partId,
            group: rowGrp,
            kind: 'drawer',
            normalSign,
            baseX,
            baseY,
            baseZ: frontFaceZ,
            baseRotX: 0,
            baseRotY: 0,
            maxSlide: 0.34,
          };
          if (doorOpenProgress > 0) applyAnimatedDoorProgress(handle, doorOpenProgress);
          animatedDoors.push(handle);
        }
      } else {
        const hinge = door.frontCutHinges ? (door.hingeSide === 'right' ? -1 : 1) : 0;
        const baseX = dxLeft + dw / 2 - hinge * dw / 2;
        const baseY = rowBotY + rowH / (hinge ? 2 : 1);
        rowGrp.position.set(baseX, baseY, frontFaceZ);
        makePanelMesh(dw, rowH, hinge * dw / 2, hinge ? 0 : -rowH / 2, rowGrp, r);
        if (rowCanOpen) {
          const handle: AnimatedDoorHandle = {
            doorId: partId,
            group: rowGrp,
            kind: hinge ? (hinge > 0 ? 'hinge-left' : 'hinge-right') : 'lift',
            normalSign,
            baseX,
            baseY,
            baseZ: frontFaceZ,
            baseRotX: 0,
            baseRotY: 0,
            maxAngle: 1.15,
          };
          if (doorOpenProgress > 0) applyAnimatedDoorProgress(handle, doorOpenProgress);
          animatedDoors.push(handle);
        }
      }

      // Attach handles belonging to this row
      for (const h of box.handles) {
        if (h.doorId !== door.id || h.rowIndex !== r) continue;
        const hingeOffset = door.frontCutHinges ? (door.hingeSide === 'right' ? -dw / 2 : dw / 2) : 0;
        const hx = (h.xRatio - 0.5) * dw + hingeOffset;
        const hy =
          door.kind === 'drawer' || door.frontCutHinges
            ? (0.5 - h.yRatio) * rowH
            : -h.yRatio * rowH;
        const hMesh = buildHandleMesh(
          h.style,
          h.orient,
          h.lengthCm || 16,
          dw,
          rowH,
          doorThick,
          normalSign,
          mats.matDarkChrome,
          mats.matHiddenTrim,
          h.xRatio,
          h.yRatio,
          h.finish
        );
        hMesh.position.set(hx, hy, 0);
        hMesh.userData = {
          kind: door.frontLeafParentId?'door':'handle',
          wallId: wall.id,
          boxId: box.id,
          doorId: door.id,
          handleId: h.id,
          animationId: partId,
        } as Scene3DHitData;
        rowGrp.add(hMesh);
        hMesh.traverse(child => { if (child instanceof THREE.Mesh) interactables.push(child); });
      }

      rowGrp.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) child.userData = { ...child.userData, animationId: partId };
      });
      grp.add(rowGrp);
    }
    return;
  }

  // Single Lift door (top-hinged)
  if (door.kind === 'lift') {
    const canOpen = canDoorOpenIn3D(box, door);
    const pivot = new THREE.Group();
    const baseX = dxLeft + dw / 2;
    const baseY = dyBot + dh;
    pivot.position.set(baseX, baseY, frontFaceZ);
    makePanelMesh(dw, dh, 0, -dh / 2, pivot);
    if (canOpen) {
      const animHandle: AnimatedDoorHandle = {
        doorId: animationId,
        group: pivot,
        kind: 'lift',
        normalSign,
        baseX,
        baseY,
        baseZ: frontFaceZ,
        baseRotX: 0,
        baseRotY: 0,
        maxAngle: 1.25,
      };
      if (doorOpenProgress > 0) applyAnimatedDoorProgress(animHandle, doorOpenProgress);
      animatedDoors.push(animHandle);
    }

    for (const h of box.handles) {
      if (h.doorId !== door.id) continue;
      const hx = (h.xRatio - 0.5) * dw;
      const hy = -h.yRatio * dh;
      const hMesh = buildHandleMesh(
        h.style,
        h.orient,
        h.lengthCm || 16,
        dw,
        dh,
        doorThick,
        normalSign,
        mats.matDarkChrome,
        mats.matHiddenTrim,
          h.xRatio,
          h.yRatio,
          h.finish
      );
      hMesh.position.set(hx, hy, 0);
      hMesh.userData = {
        kind: door.frontLeafParentId?'door':'handle',
        wallId: wall.id,
        boxId: box.id,
        doorId: door.id,
        animationId,
        handleId: h.id,
      } as Scene3DHitData;
      pivot.add(hMesh);
      hMesh.traverse(child => { if (child instanceof THREE.Mesh) interactables.push(child); });
    }

    grp.add(pivot);
    return;
  }

  // Pantry pull-out vs standard Hinged Door
  const isPantry = door.hardwareKind === 'pantry-pullout';
  if (isPantry) {
    const canOpen = canDoorOpenIn3D(box, door);
    const pivot = new THREE.Group();
    const baseX = dxLeft + dw / 2;
    const baseY = dyBot + dh / 2;
    pivot.position.set(baseX, baseY, frontFaceZ);
    makePanelMesh(dw, dh, 0, 0, pivot);
    const basketDepth = Math.min(0.53, carcD - 0.025);
    if (basketDepth >= 0.18) addPantryBaskets(pivot, dw, dh, basketDepth, normalSign, mats.matSteel);
    if (canOpen) {
      const animHandle: AnimatedDoorHandle = {
        doorId: animationId,
        group: pivot,
        kind: 'drawer',
        normalSign,
        baseX,
        baseY,
        baseZ: frontFaceZ,
        baseRotX: 0,
        baseRotY: 0,
        maxSlide: Math.max(0.26, basketDepth - 0.04),
      };
      if (doorOpenProgress > 0) applyAnimatedDoorProgress(animHandle, doorOpenProgress);
      animatedDoors.push(animHandle);
    }

    for (const h of box.handles) {
      if (h.doorId !== door.id) continue;
      const hx = (h.xRatio - 0.5) * dw;
      const hy = (0.5 - h.yRatio) * dh;
      const hMesh = buildHandleMesh(
        h.style,
        h.orient,
        h.lengthCm || 16,
        dw,
        dh,
        doorThick,
        normalSign,
        mats.matDarkChrome,
        mats.matHiddenTrim,
          h.xRatio,
          h.yRatio,
          h.finish
      );
      hMesh.position.set(hx, hy, 0);
      hMesh.userData = {
        kind: door.frontLeafParentId?'door':'handle',
        wallId: wall.id,
        boxId: box.id,
        doorId: door.id,
        animationId,
        handleId: h.id,
      } as Scene3DHitData;
      pivot.add(hMesh);
      hMesh.traverse(child => { if (child instanceof THREE.Mesh) interactables.push(child); });
    }

    grp.add(pivot);
    return;
  }

  // Hinged vertical door (with optional top/bottom drawerBand!)
  const hasDoorHandle = canDoorOpenIn3D(box, door);
  const firstHand = box.handles.find((h) => h.doorId === door.id);
  const hingeSide: 'left' | 'right' =
    door.hingeSide ||
    (firstHand && firstHand.xRatio <= 0.35
      ? 'right'
      : firstHand && firstHand.xRatio >= 0.65
      ? 'left'
      : 'left');

  const pivotX = hingeSide === 'left' ? dxLeft : dxLeft + dw;
  const panelOffsetX = hingeSide === 'left' ? dw / 2 : -dw / 2;

  let leafBot = dyBot;
  let leafH = dh;
  if (door.drawerBand) {
    const gapM = 0.004;
    const bandH = Math.max(0.08, dh * door.drawerBand.ratio - gapM / 2);
    leafH = Math.max(0.1, dh - bandH - gapM);
    const isTop = door.drawerBand.position === 'top';
    const bandCenterY = isTop ? dyBot + dh - bandH / 2 : dyBot + bandH / 2;
    leafBot = isTop ? dyBot : dyBot + bandH + gapM;

    const bandGrp = new THREE.Group();
    const tallHinge = Boolean(door.tallDoorSplit && (box.type === 'tall' || box.type === 'closet'));
    const bandBaseX = tallHinge ? pivotX : dxLeft + dw / 2;
    bandGrp.position.set(bandBaseX, bandCenterY, frontFaceZ);
    makePanelMesh(dw, bandH, tallHinge ? panelOffsetX : 0, 0, bandGrp);
  // The inner-drawer band follows the handle chosen for its front, not a fixed bar.
   const picked = box.handles.find(h => h.doorId === door.id);
    const pullMesh = buildHandleMesh(
      picked?.style ?? 'simple',
      'horizontal',
      picked?.lengthCm || Math.min(18, Math.max(8, Math.round(dw / CM / 2))),
      dw,
      bandH,
      doorThick,
      normalSign,
      mats.matDarkChrome,
      mats.matHiddenTrim,
      0.5,
      0.5,
      picked?.finish
    );
    pullMesh.position.set(tallHinge ? panelOffsetX : 0, 0, 0);
    pullMesh.traverse((ch) => {
      if ((ch as THREE.Mesh).isMesh) {
        ch.userData = doorHit;
        interactables.push(ch);
      }
    });
    bandGrp.add(pullMesh);
    const bandPartId = `${animationId}:band`;
    bandGrp.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) child.userData = { ...child.userData, animationId: bandPartId };
    });
    if (hasDoorHandle) {
      const bandHandle: AnimatedDoorHandle = {
        doorId: bandPartId,
        group: bandGrp,
        kind: tallHinge ? (hingeSide === 'left' ? 'hinge-left' : 'hinge-right') : 'drawer',
        normalSign,
        baseX: bandBaseX,
        baseY: bandCenterY,
        baseZ: frontFaceZ,
        baseRotX: 0,
        baseRotY: 0,
        maxSlide: 0.34,
        maxAngle: tallHinge ? 1.4 : undefined,
      };
      if (doorOpenProgress > 0) applyAnimatedDoorProgress(bandHandle, doorOpenProgress);
      animatedDoors.push(bandHandle);
    }
    grp.add(bandGrp);
  }

  const pivot = new THREE.Group();
  const pivotBaseY = leafBot + leafH / 2;
  pivot.position.set(pivotX, pivotBaseY, frontFaceZ);
  makePanelMesh(dw, leafH, panelOffsetX, 0, pivot);

  if (hasDoorHandle) {
    const swingKind = hingeSide === 'left' ? 'hinge-left' : 'hinge-right';
    const isCornerSwing = isDoorAdjacentToInsideCorner(box, door, blockedZones);
    const pivotHandle: AnimatedDoorHandle = {
      doorId: animationId,
      group: pivot,
      kind: swingKind,
      normalSign,
      baseX: pivotX,
      baseY: pivotBaseY,
      baseZ: frontFaceZ,
      baseRotX: 0,
      baseRotY: 0,
      maxAngle: isCornerSwing ? 1.38 : 1.68,
    };
    if (doorOpenProgress > 0) applyAnimatedDoorProgress(pivotHandle, doorOpenProgress);
    animatedDoors.push(pivotHandle);
  }

  for (const h of box.handles) {
    if (h.doorId !== door.id) continue;
    const hx = panelOffsetX + (h.xRatio - 0.5) * dw;
    const hy = (0.5 - h.yRatio) * leafH;
    const hMesh = buildHandleMesh(
      h.style,
      h.orient,
      h.lengthCm || 16,
      dw,
      leafH,
      doorThick,
      normalSign,
      mats.matDarkChrome,
      mats.matHiddenTrim,
          h.xRatio,
          h.yRatio,
          h.finish
    );
    hMesh.position.set(hx, hy, 0);
    hMesh.userData = {
      kind: 'handle',
      wallId: wall.id,
      boxId: box.id,
      doorId: door.id,
      animationId,
      handleId: h.id,
    } as Scene3DHitData;
    pivot.add(hMesh);
    hMesh.traverse(child => { if (child instanceof THREE.Mesh) interactables.push(child); });
  }

  grp.add(pivot);
}

function addPantryBaskets(parent: THREE.Group, width: number, height: number, depth: number, sign: number, material: THREE.Material) {
  const basketWidth = Math.max(0.08, width - 0.034);
  const levels = Math.max(1, Math.min(5, Math.floor(height / 0.31)));
  const ribCount = Math.max(3, Math.ceil(depth / 0.055));
  const wire = new THREE.BoxGeometry(1, 1, 1);
  const parts = new THREE.InstancedMesh(wire, material, levels * (ribCount + 10) + 2);
  const transform = new THREE.Object3D();
  let index = 0;
  const bar = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    transform.position.set(x, y, -sign * (z + 0.02));
    transform.scale.set(w, h, d);
    transform.updateMatrix();
    parts.setMatrixAt(index++, transform.matrix);
  };
  for (const side of [-1, 1]) bar(side * basketWidth / 2, 0, depth - 0.02, 0.016, height - 0.05, 0.016);
  for (let level = 0; level < levels; level++) {
    const y = -height / 2 + 0.07 + level * (height - 0.08) / levels;
    for (let i = 0; i < ribCount; i++) bar(0, y, depth * (i + 0.5) / ribCount, basketWidth, 0.005, 0.006);
    for (const side of [-1, 1]) {
      for (const rise of [0, 0.075]) {
        bar(side * basketWidth / 2, y + rise, depth / 2, 0.007, 0.007, depth);
        bar(0, y + rise, side < 0 ? 0.004 : depth - 0.004, basketWidth, 0.007, 0.007);
      }
      bar(side * basketWidth / 2, y + 0.036, depth * 0.30, 0.007, 0.075, 0.007);
    }
  }
  parts.instanceMatrix.needsUpdate = true;
  parent.add(parts);
}

/** The new ZIP's decks and bowl centers, in source-model local metres.
 * These EXACT local bowl footprints drive both countertop cutting and visual
 * placement. This prevents a model from sitting on a solid countertop.
 * Corner contours require a dedicated cutout mask; the holes here use the
 * bowl's safe bounding rectangle (rotated bowls expand by a few mm).
 */
function sinkModelPlacement(app: ApplianceItem, depth: number, sign: number) {
  const layout=sinkLayout(app.sinkModel);
  const scale=sinkScale(app.width,depth/CM,app.sinkModel);
  const x = (app.offsetX + app.width / 2) * CM;
  const z = sign * (depth - .015 - layout.d * scale / 2 -
    (layout.sourceCenterZ ?? 0) * scale);
  return {layout, scale, x, z};
}
function sinkFootprint(app: ApplianceItem, depth: number, sign: number) {
  const {layout, scale, x, z} = sinkModelPlacement(app,depth,sign);
  const width = layout.w * scale, length = layout.d * scale;
  const bowls = layout.holes.map(bowl => {
    let outline = bowl.outline;
    if (bowl.rot !== undefined) {
      // Copy the EXACT corner rotation / radius / arc subdivision used by
      // addRotatedRoundedHole in src/three/sinkHelpers.ts.
      const hw=bowl.w/2, hd=bowl.d/2, r=Math.min(.075,hw*.85,hd*.85);
      const corners: Array<[number,number,number]> = [
        [-hw+r,-hd+r,Math.PI],[hw-r,-hd+r,-Math.PI*.5],
        [hw-r,hd-r,0],[-hw+r,hd-r,Math.PI*.5],
      ];
      const local: Array<[number,number]> = [];
      for (const [cx,cz,start] of corners) for (let n=0;n<=4;n++){
        const angle=start+(n/4)*(Math.PI/2);
        const lx=cx+Math.cos(angle)*r, lz=cz+Math.sin(angle)*r;
        local.push([
          bowl.x+lx*Math.cos(bowl.rot)+lz*Math.sin(bowl.rot),
          bowl.z-lx*Math.sin(bowl.rot)+lz*Math.cos(bowl.rot),
        ]);
      }
      outline=local;
    }
    const gap = .008; // 8 mm of stone clearance on EACH side of the bowl
    const contour = outline?.map(([px,pz]): [number,number] => [
      x + px * scale * (sinkMirrored(app.sinkModel)?-1:1), z + sign * pz * scale,
    ]);
    return {
      x: x + bowl.x * scale * (sinkMirrored(app.sinkModel)?-1:1), z: z + sign * bowl.z * scale,
      width: bowl.w * scale + gap * 2,
      length: bowl.d * scale + gap * 2,
      outline: contour ? expandBasinCutoutOutline(contour, gap) : undefined,
    };
  });
  // Legacy projects remain supported: they now use a new source model.
  return {x,z,width,length,bowls};
}

type SinkBowl = ReturnType<typeof sinkFootprint>['bowls'][number];

function sinkPath(x: number, z: number, width: number, length: number, radius: number) {
  const path = new THREE.Shape();
  radius = Math.min(radius, width / 2, length / 2);
  const l = x - width / 2, r = x + width / 2;
  const b = -z - length / 2, t = -z + length / 2;
  path.moveTo(l + radius, b);
  path.lineTo(r - radius, b);
  path.quadraticCurveTo(r, b, r, b + radius);
  path.lineTo(r, t - radius);
  path.quadraticCurveTo(r, t, r - radius, t);
  path.lineTo(l + radius, t);
  path.quadraticCurveTo(l, t, l, t - radius);
  path.lineTo(l, b + radius);
  path.quadraticCurveTo(l, b, l + radius, b);
  return path;
}

function sinkSlabGeometry(x: number, z: number, width: number, length: number,
  thickness: number, bowls: SinkBowl[], radius: number) {
  const shape = sinkPath(x, z, width, length, radius);
  shape.holes.push(...bowls.map(bowl => {
    if (!bowl.outline?.length) return sinkPath(bowl.x, bowl.z, bowl.width, bowl.length, .045);
    const pts = bowl.outline.map(([px,pz]) => new THREE.Vector2(px,-pz));
    if (!THREE.ShapeUtils.isClockWise(pts)) pts.reverse();
    const path = new THREE.Path();
    pts.forEach((pt,i) => i ? path.lineTo(pt.x,pt.y) : path.moveTo(pt.x,pt.y));
    path.closePath();
    return path;
  }));
  return new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2);
}

function buildAppliance3D(
  wall: Wall,
  app: ApplianceItem,
  normalSign: number,
  isSelected: boolean,
  selectedSubPart: 'gas' | 'hood' | null,
  defaultEquipmentFinish: 'silver' | 'white' | 'black',
  mats: {
    matSteel: THREE.Material;
    matDarkChrome: THREE.Material;
    matGlassCooktop: THREE.Material;
    matCarcass: THREE.Material;
    matDoorModern: THREE.Material;
    matEquipment: THREE.Material;
    matGlass: THREE.Material;
  },
  cooktopControls: Array<{ id: string; setLit: (lit: boolean) => void }>,
): THREE.Group {
  const grp = new THREE.Group();
  const resolveMatForFinish = (fin: 'silver' | 'white' | 'black', fallback: THREE.Material): THREE.Material => {
    if (fin === 'white') return mats.matDoorModern;
    if (fin === 'black') return mats.matDarkChrome;
    return fallback;
  };
  const underBox = findParentBoxForAppliance(wall, app) ?? wall.boxes.find(b => b.type === 'base');

  const topElevCm = underBox ? underBox.elevY + underBox.height : 86;
  const plinthCm = underBox?.plinth ?? 10;
  const counterCm = underBox?.countertopCm ?? 4;
  const boxDepthCm = underBox?.depth ?? 60;

  const aw = app.width * CM;
  const ax = (app.offsetX + app.width / 2) * CM;
  const topY = topElevCm * CM;
  const cz = normalSign * (boxDepthCm * CM * 0.5);

  if (app.kind === 'sink') {
    const { layout, scale, x, z } = sinkModelPlacement(app, boxDepthCm * CM, normalSign);
    const model = makeSink(app.sinkModel);
    toneApplianceMetal(model, app.sinkFinish ?? defaultEquipmentFinish, true);
    // The model's deck is made at local y=0 and the basins extend below it;
    // align this exactly with the countertop's perforated top.
    model.scale.set(scale * (sinkMirrored(app.sinkModel)?-1:1), scale, normalSign * scale);
    model.position.set(x, topY + .002, z);
    model.traverse(child => {
      if (child instanceof THREE.Mesh) child.castShadow = true;
    });
    grp.add(model);
    if (isSelected) addOutlineHighlight(grp, layout.w * scale, .30, layout.d * scale,
      x, topY - .08, z);
    return grp;
  }

  if (app.kind === 'gas') {
    const hoodParts: THREE.Object3D[] = [];
    // Use real source-model widths: 5 burners = 90cm. Previously the
    // placement subtracted 6cm and a 9cm height cap reduced the entire model.
    const model=app.cooktopModel??cooktopForWidth(app.width);
    const cookW = cooktopPhysicalWidth(model,app.width)*CM;
    const cookD = Math.min(0.55, Math.max(0.38, boxDepthCm * CM - 0.04));
    const hob = makeCooktop(model);
    toneApplianceMetal(hob.group, app.finish ?? defaultEquipmentFinish);
    const cooktop = fitAppliance(hob.group, {
      w: cookW, h: 100, d: 100, // width-led, never shrink X to satisfy a Y/Z cap
    }, normalSign, 'floor');
    const sourceHobDepth = new THREE.Box3().setFromObject(cooktop).getSize(new THREE.Vector3()).z;
    // Preserve the authored burner/grate proportions; cap depth only when necessary.
    if(sourceHobDepth>cookD) cooktop.scale.z *= cookD / Math.max(.001, sourceHobDepth);
    // Hob sheet is seated into the countertop, not floating above it.
    // Its front edge faces the room rather than being placed inside the wall.
    const cooktopDepth = new THREE.Box3().setFromObject(cooktop).getSize(new THREE.Vector3()).z;
    // Model's CENTER is half its own visual depth away from the room-facing
    // countertop edge; never put the center at 57cm (20cm overhang).
    const cooktopZ = normalSign * (boxDepthCm * CM - 0.01 - cooktopDepth / 2);
    // After removing the model's underside chassis, fitAppliance's local
    // Y=0 is the underside of the black/steel top sheet. Seat it 1mm above
    // the stone to avoid z-fighting; do not recess or cut the countertop.
    cooktop.position.set(ax, topY + .001, cooktopZ);
    hob.setLit(Boolean(app.flameOn));
    cooktopControls.push({ id: app.id, setLit: hob.setLit });
    cooktop.traverse(child => {
      if (child instanceof THREE.Mesh) child.userData.subPart = 'gas';
    });
    grp.add(cooktop);

    // Connected Hood above gas (chimney, angled glass, exposed box, cylinder, or hidden)
    const hoodD = 0.42;
    const frameAbove = wall.boxes.flatMap(box => (box.frames ?? [])
      .filter(frame => frame.side === 'top' && (box.type === 'wall' || box.type === 'wall-deep') &&
        box.offsetX <= app.offsetX + app.width / 2 && box.offsetX + box.width >= app.offsetX + app.width / 2)
      .map(frame => (box.elevY + box.height - frame.widthCm) * CM))
      .filter(height => height > topY + 0.67);
    const hoodTop = Math.min(wall.height * CM, ...frameAbove);
    const upperHoodBox = wall.boxes
      .filter(b => (b.type === 'wall' || b.type === 'wall-deep') &&
        b.offsetX < app.offsetX + app.width - 3 && b.offsetX + b.width > app.offsetX + 3)
      .sort((a,b) => a.elevY - b.elevY)[0];
    // Bottom of ALL exposed hoods is level with the nearby upper cabinet bottom.
    const hoodY = upperHoodBox ? upperHoodBox.elevY * CM : Math.min(hoodTop - .055, topY + .69);
    const hoodMat = resolveMatForFinish(app.hoodFinish ?? defaultEquipmentFinish, mats.matSteel);
    const effKind = effectiveHoodKind(wall, app);
    const hModel = app.hoodModel ?? 'chimney';
    let hoodOutlineCenterY = hoodY + 0.12;
    let hoodOutlineH = 0.32;
    let hoodOutlineZ = normalSign * (hoodD / 2);

    if (effKind !== 'chimney') {
      const hiddenHood = new THREE.Mesh(new THREE.BoxGeometry(Math.max(aw, cookW), 0.04, 0.28), hoodMat);
      hiddenHood.position.set(ax, hoodY - .012, normalSign * 0.16);
      hoodParts.push(hiddenHood);
      hoodOutlineCenterY = hoodY + .02;
      hoodOutlineH = 0.08;
      hoodOutlineZ = normalSign * 0.16;
    } else {
      const sourceHood = makeHood(app.hoodModel);
      toneApplianceMetal(sourceHood, app.hoodFinish ?? defaultEquipmentFinish);
      const model = fitAppliance(sourceHood, {
        w: Math.max(0.55, cookW, aw),
        h: 100, d: 100, // retain actual width, not the old 42cm depth scale cap
      }, normalSign);
      // The wall-facing rear surface of every source hood must touch Z=0.
      // fitAppliance centers the source model, so placing its origin at the
      // entire hood depth pushed the rear ~20cm away from the wall.
      const fittedHoodDepth = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).z;
      model.position.set(ax, hoodY, normalSign * (fittedHoodDepth / 2 + 0.001));
      model.traverse(child => { if (child instanceof THREE.Mesh) child.userData.subPart = 'hood'; });
      hoodParts.push(model);
      hoodOutlineCenterY = hoodY + 0.24;
      hoodOutlineH = 0.65;
      hoodOutlineZ = normalSign * (hoodD * 0.55);
    }

    for (const hp of hoodParts) {
      hp.castShadow = true;
      hp.userData = { subPart: 'hood' };
      grp.add(hp);
    }

    if (isSelected) {
      if (selectedSubPart === 'hood') {
        addOutlineHighlight(grp, aw, hoodOutlineH, hoodD, ax, hoodOutlineCenterY, hoodOutlineZ);
      } else {
        addOutlineHighlight(grp, aw, 0.15, cookD, ax, topY + 0.05, cooktopZ);
      }
    }
    return grp;
  }

  // Built-in Oven & Built-in Microwave (mounted in Base or Tall cabinet)
  if (app.kind === 'builtin-oven' || app.kind === 'microwave') {
    const isMicro = app.kind === 'microwave';
    const installation=underBox?builtinInstallation(underBox,app):undefined;
    const machW = aw - 0.012;
    const rawH = (isMicro ? 0.38 : 0.60);
    const machH = rawH;
    const machD = Math.min(boxDepthCm * CM, isMicro ? 0.44 : 0.56);
    const baseElevM = (installation?.elevation??(app.elevY??82))*CM;
    const midY = baseElevM + machH / 2;
    const frontZ = normalSign * (boxDepthCm * CM);

    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(machW, machH, machD),
      mats.matEquipment
    );
    chassis.position.set(ax, midY, frontZ - normalSign * (machD / 2));
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    grp.add(chassis);

    // Full-depth support shelves above and below built-in ovens and microwaves.


    // Top control bezel strip with rotary dials / digital LED display
    const ctrlH = isMicro ? 0.065 : 0.085;
    const ctrl = new THREE.Mesh(
      new THREE.BoxGeometry(machW - 0.012, ctrlH, 0.022),
      mats.matDarkChrome
    );
    ctrl.position.set(ax, baseElevM + machH - ctrlH / 2 - 0.008, frontZ + normalSign * 0.009);
    grp.add(ctrl);

    const knobOffsets = isMicro ? [0.16, 0.22] : [-0.18, 0.18];
    for (const ko of knobOffsets) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 16), mats.matSteel);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(ax + ko, ctrl.position.y, frontZ + normalSign * 0.022);
      grp.add(knob);
    }

    // Lit or unlit recessed interior cavity + baking racks visible through front glass
    const winW = machW - 0.09;
    const winH = machH - ctrlH - 0.075;
    const winY = baseElevM + 0.036 + winH / 2;
    const cavityMat = new THREE.MeshStandardMaterial({
      color: app.ovenLightOn ? 0xffd28a : 0x161920,
      emissive: 0xffa340, emissiveIntensity: app.ovenLightOn ? 0.012 : 0,
      roughness: 0.35,
    });
    const ovenLight = new THREE.PointLight(0xffc477, 0.05, 0.4, 2);
    ovenLight.castShadow = false;
    ovenLight.position.set(ax + winW * 0.32, winY + winH * 0.28, frontZ - normalSign * 0.04);
    ovenLight.userData.ovenControlId = app.id;
    ovenLight.userData.ovenControlPart = 'light';
    ovenLight.visible = Boolean(app.ovenLightOn);
    grp.add(ovenLight);
    const cavity = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.02, winH - 0.02, 0.018), cavityMat);
    cavity.userData.ovenControlId = app.id;
    cavity.userData.ovenControlPart = 'cavity';
    cavity.position.set(ax, winY, frontZ - normalSign * 0.004);
    grp.add(cavity);

    for (const rOffset of [-winH * 0.16, winH * 0.14]) {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.04, 0.005, 0.016), mats.matSteel);
      rack.position.set(ax, winY + rOffset, frontZ + normalSign * 0.002);
      grp.add(rack);
    }

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: app.ovenLightOn ? 0xfde68a : 0x090d16,
      emissive: 0xd97706,
      emissiveIntensity: app.ovenLightOn ? 0.0045 : 0,
      transparent: true,
      opacity: app.ovenLightOn ? 0.34 : 0.84,
      roughness: 0.08,
      metalness: app.ovenLightOn ? 0.1 : 0.25,
      envMapIntensity: 1.7,
    });
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(winW, winH, 0.01), glassMat);
    doorGlass.userData.ovenControlId = app.id;
    doorGlass.userData.ovenControlPart = 'glass';
    doorGlass.position.set(ax, winY, frontZ + normalSign * 0.011);
    grp.add(doorGlass);

    if (!isMicro) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.03, 0.014, 0.024), mats.matSteel);
      handle.position.set(ax, winY + winH / 2 - 0.018, frontZ + normalSign * 0.028);
      grp.add(handle);
    }

    if (isSelected) {
      addOutlineHighlight(grp, machW, machH, 0.06, ax, midY, frontZ);
    }
    return grp;
  }

  // Replacement source models: no primitive old washing machine/dishwasher.
  const machH = Math.max(.65, (topElevCm - counterCm) * CM);
  const machW = Math.max(.4, aw - .016);
  const machD = Math.max(.45, boxDepthCm * CM - .014);
  const finish = app.finish ?? defaultEquipmentFinish;
  const source = app.kind === 'washing' ? makeWashingMachine(finish) : makeDishwasher(finish);
  toneApplianceMetal(source, finish);
  const applianceMesh = fitAppliance(source, {w:machW,h:machH,d:machD},normalSign);
  // The fitted model is centered in Z. Position its actual FRONT, not its
  // center, at/behind the countertop edge: never >1cm beyond the stone.
  // Preserve the exact white/silver geometry, materials and details from the
  // user's ZIP; no substitute primitives or material overrides here.
  const fittedDepth = new THREE.Box3().setFromObject(applianceMesh).getSize(new THREE.Vector3()).z;
  // Stone actually extends 2cm beyond the carcass (slabD = bd + .02).
  // The previous reference was 1.2cm behind the stone edge, exposing the
  // toe-kick in front of the washer. Bring its visible front just 8mm beyond
  // the stone, never more than the 1cm appliance overhang allowance.
  const stoneFront = boxDepthCm * CM + 0.02;
  const targetFront = stoneFront + (app.kind === 'washing' ? 0.008 : 0.001);
  applianceMesh.position.set(ax, 0,
    normalSign * (targetFront - fittedDepth / 2));
  applianceMesh.traverse(child => {
    if (child instanceof THREE.Mesh) { child.castShadow = true; child.receiveShadow = true; }
  });
  grp.add(applianceMesh);
  if (isSelected) addOutlineHighlight(grp,machW,machH,machD,
    ax,machH / 2,normalSign*(machD / 2));
  return grp;
}

/**
 * Computes the world-space bounding center & size for the currently selected 3D entity
 * (column, appliance, door, shelf, handle, frame, opening, active box, multiSelection, or active wall)
 * so Zoom-to-Selected can frame it cleanly in 3D Orbit mode.
 */
export function computeSelectionFocusTarget3D(
  built: BuiltKitchenScene,
  project: ProjectState
): { center: THREE.Vector3; size: THREE.Vector3 } | null {
  const focusBox = new THREE.Box3();
  let matched = false;

  const ms = project.multiSelection;
  const multiDoors = new Set(ms?.doorIds || []);
  const multiBoxes = new Set(ms?.boxIds || []);
  const multiApps = new Set(ms?.applianceIds || []);
  const multiOps = new Set(ms?.openingIds || []);
  const hasMulti = multiDoors.size + multiBoxes.size + multiApps.size + multiOps.size > 0;

  for (const node of built.interactables) {
    const data = node.userData as Scene3DHitData | undefined;
    if (!data) continue;
    let isMatch = false;

    if (hasMulti) {
      if (data.doorId && multiDoors.has(data.doorId)) isMatch = true;
      else if (data.boxId && multiBoxes.has(data.boxId)) isMatch = true;
      else if (data.appId && multiApps.has(data.appId)) isMatch = true;
      else if (data.openingId && multiOps.has(data.openingId)) isMatch = true;
    } else if (project.selectedColumnId) {
      isMatch = data.kind === 'column' && data.columnId === project.selectedColumnId;
    } else if (project.selectedApplianceId) {
      isMatch = data.kind === 'appliance' && data.appId === project.selectedApplianceId;
    } else if (project.selectedOpeningId) {
      isMatch = data.kind === 'opening' && data.openingId === project.selectedOpeningId;
    } else if (project.selectedDoorId) {
      isMatch = data.doorId === project.selectedDoorId;
    } else if (project.selectedShelfId) {
      isMatch = data.kind === 'shelf' && data.shelfId === project.selectedShelfId;
    } else if (project.selectedHandleId) {
      isMatch = data.kind === 'handle' && data.handleId === project.selectedHandleId;
    } else if (project.selectedFrameId) {
      isMatch = data.kind === 'frame' && data.frameId === project.selectedFrameId;
    } else if (project.activeBoxId) {
      isMatch = data.boxId === project.activeBoxId;
    } else if (project.activeWallId) {
      isMatch = data.wallId === project.activeWallId;
    }

    if (isMatch) {
      focusBox.expandByObject(node);
      matched = true;
    }
  }

  if (!matched || focusBox.isEmpty()) return null;
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  focusBox.getCenter(center);
  focusBox.getSize(size);
  return { center, size };
}

