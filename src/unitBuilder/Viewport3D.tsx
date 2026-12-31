import {createKitchenMaterialPack,isSharedKitchenTexture} from '../cad/materials3d';
import {buildResolvedUnitFront} from '../cad/scene3dBuilder';
import {buildPresetProject} from '../cad/presets';
import type {ProjectState} from '../cad/types';
import {toKitchenFinish} from './materials';
import { frameMiterGeometry } from './geometryFactory';
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getMaterial } from './materials';
import {
  GeometryBox3D,
  MaterialId,
  ResolvedUnit,
  SelectionTarget,
  ViewFace,
} from './types';
import {
  applyRealScaleBoxUVs,
  buildContactShadowTexture,
  buildMaterialTextures,
  ProceduralMaterialSet,
} from './textures';

interface Viewport3DProps {
  resolved: ResolvedUnit;
  project?:ProjectState;
  previewGeometries?: GeometryBox3D[];
  selection: SelectionTarget;
  onSelect: (target: SelectionTarget) => void;
  showNeighbors: boolean;
  explodedFactor: number;
  cameraPreset: ViewFace | 'iso';
  cameraPresetTrigger: number;
  onPickFaceIn3D?: (face: ViewFace) => void;
  isMaximized?: boolean;
  onToggleMaximize?: () => void;
  onRequestPreset?: (preset: ViewFace | 'iso') => void;
}

const MM_TO_M = 0.001;
const HIGHLIGHT_TEAL = 0x0f6b6e;
const HIGHLIGHT_AMBER = 0xb45309;

// Pre-allocated scratch helpers (zero GC inside render loop)
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  resolved,
  project,
  previewGeometries = [],
  selection,
  onSelect,
  showNeighbors,
  explodedFactor,
  cameraPreset,
  cameraPresetTrigger,
  isMaximized,
  onToggleMaximize,
  onRequestPreset,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [contextLost, setContextLost] = useState(false);

  // Store reactive callbacks/props in refs so WebGLRenderer mounts ONCE
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const resolvedRef = useRef(resolved);
  resolvedRef.current = resolved;
  const previewGeomsRef = useRef(previewGeometries);
  previewGeomsRef.current = previewGeometries;
  const selectionRef = useRef(selection);
  selectionRef.current = selection;

  const sceneApiRef = useRef<{
    rebuild: () => void;
    rebuildPreviews: () => void;
    applySelectionVisuals: () => void;
    moveCameraToPreset: (preset: ViewFace | 'iso') => void;
    setShowNeighbors: (v: boolean) => void;
    setExploded: (v: number) => void;
  } | null>(null);

  // Single mount lifecycle for WebGLRenderer, Scene, RoomEnvironment, Lighting, Controls
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'unit-builder-3d-canvas');
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#ECEFF3');
    scene.fog = new THREE.Fog('#ECEFF3', 6.5, 16);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const width = Math.max(100, container.clientWidth);
    const height = Math.max(100, container.clientHeight);
    renderer.setSize(width, height, false);
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.05, 40);
    camera.position.set(1.9, 1.85, 2.95);
    camera.lookAt(0, 1.05, 0);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.65;
    controls.maxDistance = 8.5;
    controls.maxPolarAngle = Math.PI * 0.51;
    controls.target.set(0, 1.05, 0);
    controls.update();

    // 3-Point Warm/Cool Studio Lighting Rig
    const hemi = new THREE.HemisphereLight('#F4F8FF', '#D4CCC0', 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF5E6', 1.45);
    keyLight.position.set(3.2, 4.8, 3.8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2.4;
    keyLight.shadow.camera.right = 2.4;
    keyLight.shadow.camera.top = 2.8;
    keyLight.shadow.camera.bottom = -1.2;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#D8E8F8', 0.55);
    rimLight.position.set(-2.8, 2.2, -3.2);
    scene.add(rimLight);

    // Subtle Studio Floor & Ground Grid (offset Y to avoid Z-fighting)
    const floorGeo = new THREE.PlaneGeometry(24, 24);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#E7EBEF',
      roughness: 0.92,
      metalness: 0.0,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.004;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const grid = new THREE.GridHelper(12, 24, '#C8D0DA', '#DCE1E8');
    grid.position.y = -0.002;
    (grid.material as THREE.Material).opacity = 0.65;
    (grid.material as THREE.Material).transparent = true;
    scene.add(grid);

    // Soft radial contact shadow plane
    const contactShadowTex = buildContactShadowTexture();
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.85,
      }),
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.001;
    scene.add(contactShadow);

    // Scene content groups
    const unitGroup = new THREE.Group();
    const regionProxyGroup = new THREE.Group();
    const neighborsGroup = new THREE.Group();
    const previewGroup = new THREE.Group();
    scene.add(unitGroup);
    scene.add(neighborsGroup);
    scene.add(regionProxyGroup);
    scene.add(previewGroup);

    const kitchenProject=project??buildPresetProject('single');
    const pack=createKitchenMaterialPack(kitchenProject,()=>requestRender());
    const sharedMats={matCarcass:pack.matCarcass,matCabinetBack:pack.matCabinetBack,matDoorRevealDark:pack.matDoorRevealDark,
      matGlass:new THREE.MeshPhysicalMaterial({color:0xeaf6ff,transparent:true,opacity:.16,depthWrite:false,roughness:.07}),
      matFrostedGlass:new THREE.MeshPhysicalMaterial({color:0xd7e1e8,transparent:true,opacity:.75,depthWrite:false,roughness:.78}),
      matFrame:new THREE.MeshStandardMaterial({color:0x64748b,roughness:.45,metalness:.12}),
      matSteel:new THREE.MeshStandardMaterial({color:0x969da6,roughness:.38,metalness:.84}),
      matDarkChrome:new THREE.MeshStandardMaterial({color:0x1e293b,roughness:.22,metalness:.85}),
      matHiddenTrim:new THREE.MeshStandardMaterial({color:0x252932,roughness:.52,metalness:.15}),
      matHandleGizmo:new THREE.MeshStandardMaterial({color:0x4f46e5})};
    // Cache procedural PBR textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const texCache = new Map<MaterialId, ProceduralMaterialSet | null>();
    const getTex = (id: MaterialId) => {
      if (!texCache.has(id)) {
        texCache.set(id, buildMaterialTextures(id, maxAniso));
      }
      return texCache.get(id) ?? null;
    };

    // Shared materials cache (reused across rebuilds)
    const matCache = new Map<string, THREE.Material>();
    const getPbrMat = (id: MaterialId, isLight = false, isConceptual = false) => {
      const key = `${id}_${isLight ? 'L' : ''}_${isConceptual ? 'C' : ''}`;
      if (matCache.has(key)) return matCache.get(key)!;
      const def = getMaterial(id);

      let mat: THREE.Material;
      if (isLight) {
        mat = new THREE.MeshStandardMaterial({
          color: '#FFF6DC',
          emissive: new THREE.Color('#FFD98A'),
          emissiveIntensity: 1.5,
          roughness: 0.2,
          metalness: 0.1,
        });
      } else if (def.kind === 'glass') {
        mat = new THREE.MeshPhysicalMaterial({
          color: '#DCE7EC',
          roughness: 0.08,
          metalness: 0.05,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
          clearcoat: 1.0,
          ior: 1.52,
        });
      } else if (def.kind === 'metal') {
        mat = new THREE.MeshStandardMaterial({
          color: def.colorHex,
          roughness: def.roughness,
          metalness: def.metalness,
        });
      } else {
        mat = id==='back_hdf'?pack.matCabinetBack:pack.getCabinetBodyMaterial(toKitchenFinish(id));
      }
      matCache.set(key, mat);
      return mat;
    };

    const edgeLineMat = new THREE.LineBasicMaterial({
      color: '#475569',
      transparent: true,
      opacity: 0.28,
    });
    const selEdgeMat = new THREE.LineBasicMaterial({
      color: HIGHLIGHT_TEAL,
      linewidth: 2,
    });
    const warnEdgeMat = new THREE.LineBasicMaterial({
      color: HIGHLIGHT_AMBER,
    });
    const previewFillMat = new THREE.MeshBasicMaterial({
      color: HIGHLIGHT_TEAL,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const previewEdgeMat = new THREE.LineBasicMaterial({
      color: '#0B5759',
      transparent: true,
      opacity: 0.92,
    });

    // Camera transition state
    let transitionActive = false;
    let lastExploded = 0;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        let polls = 0;
        const poll = () => {
          polls += 1;
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED && polls < 8) {
            frameId = window.setTimeout(poll, 16);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 24);
          }
        };
        frameId = window.setTimeout(poll, 16);
      } else {
        frameId = window.setTimeout(cb, 24);
      }
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;

        if (transitionActive) {
          const alpha = isSoftwareGl ? 1 : 0.16;
          camera.position.lerp(_targetPos, alpha);
          controls.target.lerp(_targetLook, alpha);
          if (
            camera.position.distanceTo(_targetPos) < 0.015 &&
            controls.target.distanceTo(_targetLook) < 0.015
          ) {
            camera.position.copy(_targetPos);
            controls.target.copy(_targetLook);
            transitionActive = false;
          } else {
            renderDirty = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      transitionActive = false;
    });

    // Helper: clear dynamic geometries safely
    const clearGroup = (g: THREE.Group) => {
      while (g.children.length > 0) {
        const child = g.children[0];
        g.remove(child);
        child.traverse((obj) => {
          if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
            obj.geometry?.dispose();
            // Do not dispose shared cached materials
          }
        });
      }
    };

    const interactiveMeshes: THREE.Object3D[] = [];
    const regionProxyMeshes: THREE.Mesh[] = [];
    const baseOffsets = new Map<THREE.Object3D, THREE.Vector3>();
    const explodeDirs = new Map<THREE.Object3D, THREE.Vector3>();

    const applyExplodedTransforms = (factor: number) => {
      lastExploded = factor;
      baseOffsets.forEach((basePos, obj) => {
        const dir = explodeDirs.get(obj);
        if (!dir) return;
        obj.position.set(
          basePos.x + dir.x * factor,
          basePos.y + dir.y * factor,
          basePos.z + dir.z * factor,
        );
      });
      requestRender();
    };

    const applySelectionVisuals = () => {
      const sel = selectionRef.current;
      const warnIds = new Set(
        resolvedRef.current.warnings
          .filter((w) => w.severity === 'warn' || w.severity === 'error')
          .map((w) => w.targetId),
      );

      for (const obj of interactiveMeshes) {
        const logicalId = obj.userData.logicalId as string;
        const isSelected =
          sel &&
          (sel.kind === 'panel' ||
            sel.kind === 'piece' ||
            sel.kind === 'divider' ||
            sel.kind === 'extra') &&
          sel.id === logicalId;

        const edgeChild = obj.children.find((c) => c.userData.isEdgeOverlay) as
          | THREE.LineSegments
          | undefined;
        if (edgeChild) {
          if (isSelected) {
            edgeChild.material = selEdgeMat;
            edgeChild.visible = true;
          } else if (warnIds.has(logicalId)) {
            edgeChild.material = warnEdgeMat;
            edgeChild.visible = true;
          } else {
            edgeChild.material = edgeLineMat;
            edgeChild.visible = true;
          }
        }
        const hlMesh = obj.children.find((c) => c.userData.isHighlightOverlay) as
          | THREE.Mesh
          | undefined;
        if (hlMesh) {
          hlMesh.visible = Boolean(isSelected);
        }
      }

      for (const pMesh of regionProxyMeshes) {
        const regId = pMesh.userData.regionId as string;
        const isSelected = sel?.kind === 'region' && sel.id === regId;
        const mat = pMesh.material as THREE.MeshBasicMaterial;
        mat.opacity = isSelected ? 0.16 : 0;
        const wire = pMesh.children[0] as THREE.LineSegments | undefined;
        if (wire) {
          wire.visible = isSelected;
        }
      }

      requestRender();
    };

    const rebuild = () => {
      clearGroup(unitGroup);
      clearGroup(regionProxyGroup);
      clearGroup(neighborsGroup);
      interactiveMeshes.length = 0;
      regionProxyMeshes.length = 0;
      baseOffsets.clear();
      explodeDirs.clear();

      const res = resolvedRef.current;
      const s = res.unit.structure;
      const halfW = s.widthMm / 2;
      const halfD = s.depthMm / 2;

      contactShadow.scale.set(
        (s.widthMm + 360) * MM_TO_M,
        (s.depthMm + 360) * MM_TO_M,
        1,
      );

      const indexes=new Map<string,number>();
      for (const g of res.geometries) {
        const matDef = getMaterial(g.materialId);
        let mesh: THREE.Mesh;

        const worldX = (g.cx - halfW) * MM_TO_M;
        const worldY = g.cy * MM_TO_M;
        const worldZ = (g.cz - halfD) * MM_TO_M;
        const sx = Math.max(0.002, g.sx * MM_TO_M);
        const sy = Math.max(0.002, g.sy * MM_TO_M);
        const sz = Math.max(0.002, g.sz * MM_TO_M);

        if(g.role==='door'||g.role==='drawer_front'){
          const i=indexes.get(g.logicalId)??0;indexes.set(g.logicalId,i+1);
          const native=buildResolvedUnitFront(res.unit,g,i,kitchenProject,pack,sharedMats);
          native.position.set(worldX,worldY,worldZ);
          native.traverse(o=>{if(o instanceof THREE.Mesh&&o.userData.logicalId)interactiveMeshes.push(o);});
          unitGroup.add(native);baseOffsets.set(native,native.position.clone());explodeDirs.set(native,new THREE.Vector3(0,0,.34));
          continue;
        }
        if (g.role === 'hanging_rod') {
          const rodGeo = new THREE.CylinderGeometry(0.011, 0.011, sx, 16);
          rodGeo.rotateZ(Math.PI / 2);
          mesh = new THREE.Mesh(rodGeo, getPbrMat('brushed_alu'));
          // Add left/right metallic flange brackets for composite 3-part rod
          const flangeGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.012, 12);
          flangeGeo.rotateZ(Math.PI / 2);
          const fMat = getPbrMat('brushed_alu');
          const fL = new THREE.Mesh(flangeGeo, fMat);
          fL.position.x = -sx / 2 + 0.006;
          const fR = new THREE.Mesh(flangeGeo.clone(), fMat);
          fR.position.x = sx / 2 - 0.006;
          mesh.add(fL, fR);
        } else if (g.isArch) {
          // Real arch cutout shape via ExtrudeGeometry (conceptual preview)
          const shape = new THREE.Shape();
          const w = sx;
          const h = sy;
          const r = Math.min(w * 0.42, h * 0.36);
          const frameSide = Math.max(0.045, w * 0.09);
          shape.moveTo(-w / 2, -h / 2);
          shape.lineTo(w / 2, -h / 2);
          shape.lineTo(w / 2, h / 2);
          shape.lineTo(-w / 2, h / 2);
          shape.closePath();

          const hole = new THREE.Path();
          const iw = w / 2 - frameSide;
          const archCenterY = h / 2 - frameSide - r;
          hole.moveTo(-iw, -h / 2);
          hole.lineTo(iw, -h / 2);
          hole.lineTo(iw, archCenterY);
          hole.absarc(0, archCenterY, iw, 0, Math.PI, false);
          hole.lineTo(-iw, -h / 2);
          shape.holes.push(hole);

          const archGeo = new THREE.ExtrudeGeometry(shape, {
            depth: sz,
            bevelEnabled: false,
            curveSegments: 24,
          });
          archGeo.translate(0, 0, -sz / 2);
          mesh = new THREE.Mesh(archGeo, getPbrMat(g.materialId, false, true));
        } else if (g.miterPolygonXZ) {
          mesh=new THREE.Mesh(frameMiterGeometry(g,MM_TO_M)!,getPbrMat(g.materialId));
        } else if ((g.slopeLeftDeltaMm ?? 0) > 0.5 || (g.slopeRightDeltaMm ?? 0) > 0.5) {
          // Real dual-corner sloped geometry: parallelogram for top panel, trapezoid for back/divider
          const slL = (g.slopeLeftDeltaMm ?? 0) * MM_TO_M;
          const slR = (g.slopeRightDeltaMm ?? 0) * MM_TO_M;
          const midD = (slL + slR) / 2;
          const yOffL = midD - slL;
          const yOffR = midD - slR;
          const shape = new THREE.Shape();
          if (g.role === 'top') {
            shape.moveTo(-sx / 2, yOffL - sy / 2);
            shape.lineTo(sx / 2, yOffR - sy / 2);
            shape.lineTo(sx / 2, yOffR + sy / 2);
            shape.lineTo(-sx / 2, yOffL + sy / 2);
          } else {
            // Trapezoid: flat bottom edge, sloped top edge (back panel / vertical divider)
            shape.moveTo(-sx / 2, -sy / 2);
            shape.lineTo(sx / 2, -sy / 2);
            shape.lineTo(sx / 2, sy / 2 + yOffR);
            shape.lineTo(-sx / 2, sy / 2 + yOffL);
          }
          shape.closePath();
          const slopeGeo = new THREE.ExtrudeGeometry(shape, {
            depth: sz,
            bevelEnabled: false,
          });
          slopeGeo.translate(0, 0, -sz / 2);
          mesh = new THREE.Mesh(slopeGeo, getPbrMat(g.materialId));
        } else {
          const boxGeo = new THREE.BoxGeometry(sx, sy, sz);
          const coverage=getPbrMat(g.materialId).userData.assetCoverage;
          applyRealScaleBoxUVs(
            boxGeo,
            g.sx,
            g.sy,
            g.sz,
            coverage?coverage.width*1000:matDef.tileWidthMm,
            coverage?coverage.height*1000:matDef.tileHeightMm,
            g.grainAxis,
            g.continuousGrainGroup ? g.cx - g.sx / 2 : 0,
            g.continuousGrainGroup ? g.cy - g.sy / 2 : 0,
          );
          mesh = new THREE.Mesh(
            boxGeo,
            getPbrMat(g.materialId, Boolean(g.isLight), Boolean(g.isConceptual)),
          );
        }

        mesh.position.set(worldX, worldY, worldZ);
        mesh.rotation.z=(g.angleDeg??0)*Math.PI/180;
        mesh.castShadow = !isSoftwareGl && !g.isGlass && !g.isLight;
        mesh.receiveShadow = !isSoftwareGl && !g.isLight;
        mesh.userData = {
          logicalId: g.logicalId,
          role: g.role,
          meshId: g.meshId,
        };

        // Crisp CAD edge overlay
        if (g.role !== 'hanging_rod' && g.role !== 'led_channel') {
          const eGeo = new THREE.EdgesGeometry(mesh.geometry);
          const eLine = new THREE.LineSegments(eGeo, edgeLineMat);
          eLine.userData.isEdgeOverlay = true;
          mesh.add(eLine);
        }

        // Translucent selection highlight shell (toggled by applySelectionVisuals)
        if (g.role !== 'hanging_rod' && g.role !== 'led_channel') {
          const hlGeo = new THREE.BoxGeometry(sx + 0.004, sy + 0.004, sz + 0.004);
          const hlMat = new THREE.MeshBasicMaterial({
            color: HIGHLIGHT_TEAL,
            transparent: true,
            opacity: 0.22,
            depthWrite: false,
          });
          const hl = new THREE.Mesh(hlGeo, hlMat);
          hl.visible = false;
          hl.userData.isHighlightOverlay = true;
          mesh.add(hl);
        }

        // Subtle warm light strip accent mesh under LED profile
        if (g.isLight) {
          const glowGeo = new THREE.BoxGeometry(sx, 0.003, 0.01);
          const glow = new THREE.Mesh(
            glowGeo,
            new THREE.MeshBasicMaterial({ color: '#FFE7A8' }),
          );
          glow.position.y = -0.005;
          mesh.add(glow);
        }

        // Explode direction vector based on structural role
        const ex = new THREE.Vector3();
        if (g.role === 'left_side' || g.role === 'waterfall' && g.cx < halfW) ex.set(-0.28, 0, 0);
        else if (g.role === 'right_side' || g.role === 'waterfall' && g.cx >= halfW) ex.set(0.28, 0, 0);
        else if (g.role === 'top') ex.set(0, 0.24, 0);
        else if (g.role === 'bottom' || g.role === 'plinth') ex.set(0, -0.16, 0);
        else if (g.role === 'back') ex.set(0, 0, -0.32);
        else if (g.role === 'thick_skin') ex.set(0, g.labelFa.includes('رویه') ? 0.08 : -0.06, 0);
        else if (g.role === 'thick_strip') ex.set(0, 0, 0.14);
        else if (g.role === 'drawer_box') ex.set(0, 0, 0.18);

        baseOffsets.set(mesh, mesh.position.clone());
        explodeDirs.set(mesh, ex);
        unitGroup.add(mesh);
        interactiveMeshes.push(mesh);
      }

      // Clickable empty leaf region proxy volumes (for direct 3D region picking)
      for (const r of res.regions) {
        if (!r.isLeaf) continue;
        const pGeo = new THREE.BoxGeometry(
          Math.max(0.05, (r.widthMm - 10) * MM_TO_M),
          Math.max(0.05, (r.heightMm - 10) * MM_TO_M),
          Math.max(0.05, (r.depthMm - 20) * MM_TO_M),
        );
        const pMat = new THREE.MeshBasicMaterial({
          color: HIGHLIGHT_TEAL,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const pMesh = new THREE.Mesh(pGeo, pMat);
        pMesh.position.set(
          ((r.x0 + r.x1) / 2 - halfW) * MM_TO_M,
          ((r.y0 + r.y1) / 2) * MM_TO_M,
          ((r.z0 + r.z1) / 2 - halfD) * MM_TO_M,
        );
        pMesh.userData = { regionId: r.id };

        const wGeo = new THREE.EdgesGeometry(pGeo);
        const wire = new THREE.LineSegments(
          wGeo,
          new THREE.LineBasicMaterial({ color: HIGHLIGHT_TEAL }),
        );
        wire.visible = false;
        pMesh.add(wire);

        regionProxyGroup.add(pMesh);
        regionProxyMeshes.push(pMesh);
      }

      // Ghosted Kitchen Neighbors
      const nbMat = new THREE.MeshStandardMaterial({
        color: '#CBD5E1',
        roughness: 0.9,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      });
      const nbEdgeMat = new THREE.LineBasicMaterial({
        color: '#94A3B8',
        transparent: true,
        opacity: 0.5,
      });
      for (const nb of res.unit.neighbors) {
        const geo = new THREE.BoxGeometry(
          nb.widthMm * MM_TO_M,
          nb.heightMm * MM_TO_M,
          nb.depthMm * MM_TO_M,
        );
        const m = new THREE.Mesh(geo, nbMat);
        m.position.set(
          (nb.xMm + nb.widthMm / 2 - halfW) * MM_TO_M,
          (nb.yMm + nb.heightMm / 2) * MM_TO_M,
          (nb.zMm + nb.depthMm / 2 - halfD) * MM_TO_M,
        );
        m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), nbEdgeMat));
        neighborsGroup.add(m);
      }

      applyExplodedTransforms(lastExploded);
      applySelectionVisuals();
      requestRender();
    };

    const rebuildPreviews = () => {
      clearGroup(previewGroup);
      const list = previewGeomsRef.current;
      if (!list || list.length === 0) {
        requestRender();
        return;
      }
      const s = resolvedRef.current.unit.structure;
      const halfW = s.widthMm / 2;
      const halfD = s.depthMm / 2;

      for (const g of list) {
        const worldX = (g.cx - halfW) * MM_TO_M;
        const worldY = g.cy * MM_TO_M;
        const worldZ = (g.cz - halfD) * MM_TO_M;
        const sx = Math.max(0.004, g.sx * MM_TO_M);
        const sy = Math.max(0.004, g.sy * MM_TO_M);
        const sz = Math.max(0.004, g.sz * MM_TO_M);

        let geo: THREE.BufferGeometry;
        if (g.role === 'hanging_rod') {
          geo = new THREE.CylinderGeometry(0.012, 0.012, sx, 12);
          geo.rotateZ(Math.PI / 2);
        } else if (g.isArch) {
          const shape = new THREE.Shape();
          const r = Math.min(sx * 0.42, sy * 0.36);
          const frameSide = Math.max(0.045, sx * 0.09);
          shape.moveTo(-sx / 2, -sy / 2);
          shape.lineTo(sx / 2, -sy / 2);
          shape.lineTo(sx / 2, sy / 2);
          shape.lineTo(-sx / 2, sy / 2);
          shape.closePath();
          const hole = new THREE.Path();
          const iw = sx / 2 - frameSide;
          const archCenterY = sy / 2 - frameSide - r;
          hole.moveTo(-iw, -sy / 2);
          hole.lineTo(iw, -sy / 2);
          hole.lineTo(iw, archCenterY);
          hole.absarc(0, archCenterY, iw, 0, Math.PI, false);
          hole.lineTo(-iw, -sy / 2);
          shape.holes.push(hole);
          geo = new THREE.ExtrudeGeometry(shape, { depth: sz, bevelEnabled: false, curveSegments: 20 });
          geo.translate(0, 0, -sz / 2);
        } else {
          geo = frameMiterGeometry(g,MM_TO_M)??new THREE.BoxGeometry(sx, sy, sz);
        }

        const m = new THREE.Mesh(geo, previewFillMat);
        m.position.set(worldX, worldY, worldZ);
        m.renderOrder = 10;
        const eLine = new THREE.LineSegments(new THREE.EdgesGeometry(geo), previewEdgeMat);
        eLine.renderOrder = 11;
        m.add(eLine);
        previewGroup.add(m);
      }
      if (isSoftwareGl) {
        controls.update();
        renderer.render(scene, camera);
      } else {
        requestRender();
      }
    };

    const moveCameraToPreset = (preset: ViewFace | 'iso') => {
      const s = resolvedRef.current.unit.structure;
      const cy = s.heightMm * 0.5 * MM_TO_M;
      const dist = Math.max(s.widthMm, s.heightMm, s.depthMm) * 0.00185 + 0.9;
      _targetLook.set(0, cy, 0);

      switch (preset) {
        case 'front':
        case 'section':
          _targetPos.set(0, cy, dist * 1.15);
          break;
        case 'back':
          _targetPos.set(0, cy, -dist * 1.15);
          break;
        case 'top':
          _targetPos.set(0, cy + dist * 1.2, 0.25);
          break;
        case 'right':
          _targetPos.set(dist * 1.15, cy, 0);
          break;
        case 'left':
          _targetPos.set(-dist * 1.15, cy, 0);
          break;
        default:
          _targetPos.set(dist * 0.72, cy + dist * 0.36, dist * 0.92);
          break;
      }
      transitionActive = true;
      requestRender();
    };

    // Unified Pointer tap/click picking (ignores camera orbit drags)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let tapPointer:number|null=null;
    const pointers=new Set<number>();

    const onPointerDown = (e: PointerEvent) => {
      pointers.add(e.pointerId);
      if(pointers.size!==1){tapPointer=null;return;}
      tapPointer=e.pointerId;
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      const isTap=tapPointer===e.pointerId&&pointers.size===0;
      tapPointer=null;
      if(!isTap)return;
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moved > 6) return; // User was orbiting camera, not tapping

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      if (hits.length > 0) {
        const hit = hits[0].object;
        const logicalId = hit.userData.logicalId as string;
        const role = hit.userData.role as string;
        if (role === 'divider') {
          onSelectRef.current({ kind: 'divider', id: logicalId, regionId: '' });
        } else if (role === 'extra_panel') {
          onSelectRef.current({ kind: 'extra', id: logicalId });
        } else if (
          role === 'left_side' ||
          role === 'right_side' ||
          role === 'top' ||
          role === 'bottom' ||
          role === 'back' ||
          role === 'plinth' ||
          role === 'waterfall'
        ) {
          onSelectRef.current({ kind: 'panel', id: logicalId });
        } else {
          onSelectRef.current({ kind: 'piece', id: logicalId, regionId: '' });
        }
        return;
      }

      // Check empty region volume click
      const regHits = raycaster.intersectObjects(regionProxyMeshes, false);
      if (regHits.length > 0) {
        const regId = regHits[0].object.userData.regionId as string;
        onSelectRef.current({ kind: 'region', id: regId });
      } else {
        onSelectRef.current(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    const onPointerCancel=(e:PointerEvent)=>{pointers.delete(e.pointerId);tapPointer=null;};
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel',onPointerCancel);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const resizeObserver = new ResizeObserver(() => {
      if (disposed) return;
      const w = Math.max(80, container.clientWidth);
      const h = Math.max(80, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      if (isSoftwareGl) {
        controls.update();
        renderer.render(scene, camera);
      } else {
        requestRender();
      }
    });
    resizeObserver.observe(container);

    sceneApiRef.current = {
      rebuild,
      rebuildPreviews,
      applySelectionVisuals,
      moveCameraToPreset,
      setShowNeighbors: (v: boolean) => {
        neighborsGroup.visible = v;
        requestRender();
      },
      setExploded: applyExplodedTransforms,
    };

    // Initial build & guaranteed immediate frame 1 render
    rebuild();
    rebuildPreviews();
    neighborsGroup.visible = true;
    const initS = resolvedRef.current.unit.structure;
    const initCy = initS.heightMm * 0.5 * MM_TO_M;
    const initDist = Math.max(initS.widthMm, initS.heightMm, initS.depthMm) * 0.00185 + 0.9;
    camera.position.set(initDist * 0.72, initCy + initDist * 0.32, initDist * 0.92);
    controls.target.set(0, initCy, 0);
    controls.update();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    renderer.render(scene, camera);
    renderer.domElement.dataset.ready = 'true';
    renderer.domElement.dataset.meshCount = String(interactiveMeshes.length);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel',onPointerCancel);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      clearGroup(unitGroup);
      clearGroup(regionProxyGroup);
      clearGroup(neighborsGroup);
      clearGroup(previewGroup);
      texCache.forEach((t) => {
        t?.map.dispose();
        t?.bumpMap.dispose();
      });
      matCache.forEach((m) => m.dispose());
      Object.values(sharedMats).forEach(m=>m.dispose());
      edgeLineMat.dispose();
      selEdgeMat.dispose();
      warnEdgeMat.dispose();
      previewFillMat.dispose();
      previewEdgeMat.dispose();
      contactShadowTex.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      envTex.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // Reactive syncs without tearing down WebGL context
  useEffect(() => {
    sceneApiRef.current?.rebuild();
    sceneApiRef.current?.rebuildPreviews();
  }, [resolved]);

  useEffect(() => {
    sceneApiRef.current?.rebuildPreviews();
  }, [previewGeometries]);

  useEffect(() => {
    sceneApiRef.current?.applySelectionVisuals();
  }, [selection]);

  useEffect(() => {
    sceneApiRef.current?.setShowNeighbors(showNeighbors);
  }, [showNeighbors]);

  useEffect(() => {
    sceneApiRef.current?.setExploded(explodedFactor);
  }, [explodedFactor]);

  useEffect(() => {
    if (cameraPresetTrigger > 0) {
      sceneApiRef.current?.moveCameraToPreset(cameraPreset);
    }
  }, [cameraPreset, cameraPresetTrigger]);

  const presets: { id: ViewFace | 'iso'; label: string }[] = [
    { id: 'iso', label: '۳D' },
    { id: 'front', label: 'روبرو' },
    { id: 'top', label: 'بالا' },
    { id: 'right', label: 'راست' },
    { id: 'back', label: 'پشت' },
  ];

  return (
    <div className="relative w-full h-full bg-[#ECEFF3] overflow-hidden select-none">
      {/* Dedicated empty mount div for Three.js WebGL canvas */}
      <div ref={mountRef} className="w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#ECEFF3] text-slate-700 text-sm">
          نمای سه‌بعدی در حال بازیابی…
        </div>
      )}

      {/* Minimal top-corner floating controls (solid rgba, NO backdrop-filter over WebGL!) */}
      <div className="absolute top-2.5 right-2.5 left-14 flex justify-end items-center gap-1 z-10 pointer-events-none">
        <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/95 border border-slate-200/90 shadow-sm max-w-full overflow-x-auto pointer-events-auto">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onRequestPreset?.(p.id)}
              className={`px-2.5 h-10 shrink-0 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                cameraPreset === p.id
                  ? 'bg-[#0F6B6E] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
              aria-label={`نمای سه‌بعدی ${p.label}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Maximize toggle button */}
      {onToggleMaximize && (
        <button
          type="button"
          onClick={onToggleMaximize}
          aria-label={isMaximized ? 'خروج از تمام‌صفحه سه‌بعدی' : 'تمام‌صفحه نمای سه‌بعدی'}
          className="absolute top-2.5 left-2.5 h-9 w-9 flex items-center justify-center rounded-lg bg-white/95 border border-slate-200/90 text-slate-600 hover:text-slate-900 shadow-sm z-10 cursor-pointer text-xs font-semibold"
        >
          {isMaximized ? '⤡' : '⤢'}
        </button>
      )}
    </div>
  );
};

