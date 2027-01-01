import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildHoverPiecePreviewGeometries,
  buildPendingDrawGeometries,
  calcMiterAngleDeg,
  collectSnapCandidates,
  detectSmartJoineryAndSnap,
  getJoineryLabelFa,
  roundMm,
} from '../cad/engine';
import { getMaterial } from '../cad/materials';
import {
  DrawMode,
  GeometryBox3D,
  PendingDrawOperation,
  ResolvedRegionBounds,
  ResolvedUnit,
  RulerMeasurement,
  SelectionTarget,
  SnapGuide,
  ThickConstruction,
  ToolId,
  ViewFace,
} from '../cad/types';

interface Viewport2DProps {
  resolved: ResolvedUnit;
  selection: SelectionTarget;
  onSelect: (target: SelectionTarget) => void;
  activeTool: ToolId;
  drawMode: DrawMode;
  drawConstruction: ThickConstruction;
  arrayPreviewCount: number;
  pendingDraw: PendingDrawOperation | null;
  onPendingDrawChange: (op: PendingDrawOperation | null) => void;
  onPreviewGeometriesChange: (geoms: GeometryBox3D[]) => void;
  viewFace: ViewFace;
  onChangeFace: (face: ViewFace) => void;
  snapEnabled: boolean;
  onResizeUnit: (patch: { widthMm?: number; heightMm?: number; depthMm?: number }) => void;
  onSlopeCornerDrag: (corner: 'top_left' | 'top_right', newTopYmm: number) => void;
  onMoveDivider: (dividerId: string, posMm: number) => void;
  onMovePiece: (pieceId: string, offsetYmm: number) => void;
  onMoveExtraPanel: (panelId: string, cxMm: number, cyMm: number) => void;
  onResizeExtraPanel: (
    panelId: string,
    edge: 'left' | 'right' | 'top' | 'bottom',
    coordMm: number,
  ) => void;
  onRegionAction: (regionId: string, clickXmm: number, clickYmm: number) => void;
  onAlignSTarget: (targetYmm: number) => void;
  alignSourceId: string | null;
  ruler: RulerMeasurement | null;
  rulerFirstPoint: { x: number; y: number } | null;
  onRulerPoint: (pt: { x: number; y: number }) => void;
  onEraseTarget: (target: SelectionTarget) => void;
  chainAnchor?: { x: number; y: number } | null;
  isMaximized?: boolean;
  onToggleMaximize?: () => void;
}

type DragState =
  | { kind: 'unit_w'; startX: number; initW: number }
  | { kind: 'unit_h'; startY: number; initH: number }
  | { kind: 'slope_corner'; corner: 'top_left' | 'top_right' }
  | {
      kind: 'divider';
      dividerId: string;
      axis: 'vertical' | 'horizontal';
      startClient: number;
      initPos: number;
    }
  | {
      kind: 'shelf';
      pieceId: string;
      regionY0: number;
      regionH: number;
      startY: number;
      initOffset: number;
    }
  | { kind: 'extra_move'; panelId: string; offsetXmm: number; offsetYmm: number }
  | {
      kind: 'extra_edge';
      panelId: string;
      edge: 'left' | 'right' | 'top' | 'bottom';
    }
  | {
      kind: 'draw';
      startMmX: number;
      startMmY: number;
      curMmX: number;
      curMmY: number;
      startClientX: number;
      startClientY: number;
    }
  | { kind: 'pending_pt'; which: 'start' | 'end' };

const SNAP_STEP_MM = 10;

function snapVal(val: number, enabled: boolean, candidates: number[] = []): number {
  if (!enabled) return roundMm(val);
  for (const c of candidates) {
    if (Math.abs(val - c) < 22) return roundMm(c);
  }
  return Math.round(val / SNAP_STEP_MM) * SNAP_STEP_MM;
}

function projectBox(
  g: GeometryBox3D,
  face: ViewFace,
  unitW: number,
  unitD: number,
): { x: number; y: number; w: number; h: number } {
  switch (face) {
    case 'back':
      return { x: unitW - (g.cx + g.sx / 2), y: g.cy - g.sy / 2, w: g.sx, h: g.sy };
    case 'top':
      return { x: g.cx - g.sx / 2, y: unitD - (g.cz + g.sz / 2), w: g.sx, h: g.sz };
    case 'right':
      return { x: unitD - (g.cz + g.sz / 2), y: g.cy - g.sy / 2, w: g.sz, h: g.sy };
    case 'left':
      return { x: g.cz - g.sz / 2, y: g.cy - g.sy / 2, w: g.sz, h: g.sy };
    default:
      return { x: g.cx - g.sx / 2, y: g.cy - g.sy / 2, w: g.sx, h: g.sy };
  }
}

export const Viewport2D: React.FC<Viewport2DProps> = ({
  resolved,
  selection,
  onSelect,
  activeTool,
  drawMode,
  drawConstruction,
  arrayPreviewCount,
  pendingDraw,
  onPendingDrawChange,
  onPreviewGeometriesChange,
  viewFace,
  onChangeFace,
  snapEnabled,
  onResizeUnit,
  onSlopeCornerDrag,
  onMoveDivider,
  onMovePiece,
  onMoveExtraPanel,
  onResizeExtraPanel,
  onRegionAction,
  onAlignSTarget,
  alignSourceId,
  ruler,
  rulerFirstPoint,
  onRulerPoint,
  onEraseTarget,
  chainAnchor,
  isMaximized,
  onToggleMaximize,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [hoverRegionId, setHoverRegionId] = useState<string | null>(null);
  const [hoverLogicalId, setHoverLogicalId] = useState<string | null>(null);
  const [hoverPtMm, setHoverPtMm] = useState<{ x: number; y: number } | null>(null);
  const [drawTapAnchor, setDrawTapAnchor] = useState<{ x: number; y: number } | null>(null);

  const s = resolved.unit.structure;
  const viewW = viewFace === 'right' || viewFace === 'left' ? s.depthMm : s.widthMm;
  const viewH = viewFace === 'top' ? s.depthMm : s.heightMm;

  // Clear local 2-tap anchor when leaving draw tool or when pendingDraw finishes
  useEffect(() => {
    if (activeTool !== 'draw') {
      setDrawTapAnchor(null);
    } else if (drawMode === 'chain' && chainAnchor && !pendingDraw && !drawTapAnchor) {
      setDrawTapAnchor(chainAnchor);
    }
  }, [activeTool, drawMode, chainAnchor, pendingDraw, drawTapAnchor]);

  // Expand viewBox dynamically so extra panels or pending draw drawn outside 0..W/H are NEVER clipped
  const contentBounds = useMemo(() => {
    let minX = 0;
    let maxX = viewW;
    let minY = 0;
    let maxY = viewH;

    if (viewFace === 'front' || viewFace === 'section' || viewFace === 'back') {
      for (const ep of s.extraPanels) {
        const l = viewFace === 'back' ? s.widthMm - (ep.xMm + ep.widthMm / 2) : ep.xMm - ep.widthMm / 2;
        const r = viewFace === 'back' ? s.widthMm - (ep.xMm - ep.widthMm / 2) : ep.xMm + ep.widthMm / 2;
        minX = Math.min(minX, l);
        maxX = Math.max(maxX, r);
        minY = Math.min(minY, ep.yMm - ep.heightMm / 2);
        maxY = Math.max(maxY, ep.yMm + ep.heightMm / 2);
      }
      if (pendingDraw && viewFace !== 'back') {
        minX = Math.min(minX, pendingDraw.startXmm, pendingDraw.endXmm);
        maxX = Math.max(maxX, pendingDraw.startXmm, pendingDraw.endXmm);
        minY = Math.min(minY, pendingDraw.startYmm, pendingDraw.endYmm);
        maxY = Math.max(maxY, pendingDraw.startYmm, pendingDraw.endYmm);
      }
    }
    return { minX, maxX, minY, maxY };
  }, [s.extraPanels, s.widthMm, viewW, viewH, viewFace, pendingDraw]);

  const spanW = Math.max(viewW, contentBounds.maxX - contentBounds.minX);
  const spanH = Math.max(viewH, contentBounds.maxY - contentBounds.minY);
  const pad = Math.max(spanW, spanH) * 0.2;
  const vbX = contentBounds.minX - pad;
  const vbY = viewH - contentBounds.maxY - pad * 0.72;
  const vbW = contentBounds.maxX - contentBounds.minX + pad * 2.05;
  const vbH = contentBounds.maxY - contentBounds.minY + pad * 1.68;

  // Convert local CAD Y (0=floor, viewH=top) to SVG Y (inverted)
  const toSvgY = (cadY: number) => viewH - cadY;

  const clientToMm = (clientX: number, clientY: number): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const scale = Math.min(rect.width / vbW, rect.height / vbH);
    const drawW = vbW * scale;
    const drawH = vbH * scale;
    const offX = (rect.width - drawW) / 2;
    const offY = (rect.height - drawH) / 2;
    const svgX = vbX + ((clientX - rect.left - offX) / Math.max(1, drawW)) * vbW;
    const svgY = vbY + ((clientY - rect.top - offY) / Math.max(1, drawH)) * vbH;
    return { x: roundMm(svgX), y: roundMm(viewH - svgY) };
  };

  const mmPerPx = (): number => {
    const svg = svgRef.current;
    if (!svg) return 4;
    const rect = svg.getBoundingClientRect();
    const scale = Math.min(rect.width / vbW, rect.height / vbH);
    return 1 / Math.max(0.05, scale);
  };

  const warnIds = useMemo(
    () =>
      new Set(
        resolved.warnings
          .filter((w) => w.severity === 'warn' || w.severity === 'error')
          .map((w) => w.targetId),
      ),
    [resolved.warnings],
  );

  const snapCandidates = useMemo(() => collectSnapCandidates(resolved), [resolved]);

  const snapMmWithGuide = (x: number, y: number): { x: number; y: number; guides: SnapGuide[] } => {
    if (!snapEnabled) return { x: roundMm(x), y: roundMm(y), guides: [] };
    const tol = 28;
    const guides: SnapGuide[] = [];
    let bestX = { val: roundMm(x), dist: tol, label: '' };
    let bestY = { val: roundMm(y), dist: tol, label: '' };
    for (const c of snapCandidates) {
      if (c.axis === 'x') {
        const d = Math.abs(x - c.posMm);
        if (d < bestX.dist) bestX = { val: c.posMm, dist: d, label: c.label };
      } else {
        const d = Math.abs(y - c.posMm);
        if (d < bestY.dist) bestY = { val: c.posMm, dist: d, label: c.label };
      }
    }
    if (bestX.dist < tol) guides.push({ axis: 'x', posMm: bestX.val, label: bestX.label });
    if (bestY.dist < tol) guides.push({ axis: 'y', posMm: bestY.val, label: bestY.label });
    return {
      x: bestX.dist < tol ? bestX.val : Math.round(x / SNAP_STEP_MM) * SNAP_STEP_MM,
      y: bestY.dist < tol ? bestY.val : Math.round(y / SNAP_STEP_MM) * SNAP_STEP_MM,
      guides,
    };
  };

  const visibleGeometries = useMemo(() => {
    const list =
      viewFace === 'section'
        ? resolved.geometries.filter(
            (g) => g.role !== 'door' && g.role !== 'drawer_front' && g.role !== 'back',
          )
        : viewFace === 'front'
          ? resolved.geometries.filter((g) => g.role !== 'drawer_box')
          : resolved.geometries;

    const order = (g: GeometryBox3D) => {
      if (g.role === 'back') return 0;
      if (g.role === 'drawer_box' || g.role === 'thick_core') return 1;
      if (
        g.role === 'left_side' ||
        g.role === 'right_side' ||
        g.role === 'top' ||
        g.role === 'bottom' ||
        g.role === 'plinth'
      )
        return 2;
      if (
        g.role === 'divider' ||
        g.role === 'shelf' ||
        g.role === 'thick_skin' ||
        g.role === 'thick_strip' ||
        g.role === 'waterfall'
      )
        return 3;
      if (g.role === 'hanging_rod' || g.role === 'led_channel' || g.role === 'extra_panel')
        return 4;
      return 5;
    };
    return [...list].sort((a, b) => order(a) - order(b));
  }, [resolved.geometries, viewFace]);

  const leafRegions = useMemo(() => resolved.regions.filter((r) => r.isLeaf), [resolved.regions]);

  // Active smart draw preview operation (either live dragging, 2-tap tracking, OR persistent pendingDraw!)
  const activeDrawOp = useMemo<PendingDrawOperation | null>(() => {
    if (viewFace !== 'front' && viewFace !== 'section') return pendingDraw;
    if (drag?.kind === 'draw') {
      return detectSmartJoineryAndSnap(
        resolved,
        drag.startMmX,
        drag.startMmY,
        drag.curMmX,
        drag.curMmY,
        drawMode,
        drawConstruction,
      );
    }
    if (pendingDraw) return pendingDraw;
    if (activeTool === 'draw' && drawTapAnchor && hoverPtMm) {
      return detectSmartJoineryAndSnap(
        resolved,
        drawTapAnchor.x,
        drawTapAnchor.y,
        hoverPtMm.x,
        hoverPtMm.y,
        drawMode,
        drawConstruction,
      );
    }
    return null;
  }, [viewFace, drag, pendingDraw, activeTool, drawTapAnchor, hoverPtMm, resolved, drawMode, drawConstruction]);

  // Forward live preview geometries to 3D viewport!
  useEffect(() => {
    if (activeDrawOp) {
      onPreviewGeometriesChange(buildPendingDrawGeometries(resolved.unit, activeDrawOp));
      return;
    }
    if (
      (viewFace === 'front' || viewFace === 'section') &&
      hoverRegionId &&
      hoverPtMm &&
      (activeTool === 'split_v' ||
        activeTool === 'split_h' ||
        activeTool === 'shelf' ||
        activeTool === 'thick_panel' ||
        activeTool === 'door' ||
        activeTool === 'drawer' ||
        activeTool === 'rod' ||
        activeTool === 'light' ||
        activeTool === 'arch_niche' ||
        activeTool === 'array')
    ) {
      onPreviewGeometriesChange(
        buildHoverPiecePreviewGeometries(
          resolved,
          hoverRegionId,
          activeTool,
          hoverPtMm.x,
          hoverPtMm.y,
          arrayPreviewCount,
        ),
      );
      return;
    }
    onPreviewGeometriesChange([]);
  }, [
    activeDrawOp,
    resolved,
    viewFace,
    hoverRegionId,
    hoverPtMm,
    activeTool,
    arrayPreviewCount,
    onPreviewGeometriesChange,
  ]);

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (viewFace !== 'front' && viewFace !== 'section') return;
    const rawPt = clientToMm(e.clientX, e.clientY);

    if (activeTool === 'ruler') {
      const snapped = snapMmWithGuide(rawPt.x, rawPt.y);
      onRulerPoint({ x: snapped.x, y: snapped.y });
      return;
    }

    if (activeTool === 'draw') {
      // If user clicked empty canvas while a persistent pendingDraw exists, start fresh draw (Cancel/Replace)
      if (drawTapAnchor) {
        // 2nd tap finishes the draw and locks into persistent pendingDraw preview!
        const op = detectSmartJoineryAndSnap(
          resolved,
          drawTapAnchor.x,
          drawTapAnchor.y,
          rawPt.x,
          rawPt.y,
          drawMode,
          drawConstruction,
        );
        if (Math.hypot(op.endXmm - op.startXmm, op.endYmm - op.startYmm) > 25) {
          onPendingDrawChange(op);
          setDrawTapAnchor(null);
        }
        return;
      }

      const sn = snapMmWithGuide(rawPt.x, rawPt.y);
      (e.target as Element)?.setPointerCapture?.(e.pointerId);
      setDrag({
        kind: 'draw',
        startMmX: sn.x,
        startMmY: sn.y,
        curMmX: sn.x,
        curMmY: sn.y,
        startClientX: e.clientX,
        startClientY: e.clientY,
      });
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rawPt = clientToMm(e.clientX, e.clientY);
    setHoverPtMm(rawPt);

    if (!drag) return;
    const factor = mmPerPx();

    if (drag.kind === 'unit_w') {
      const dx = (e.clientX - drag.startX) * factor;
      const nextW = snapVal(drag.initW + dx, snapEnabled, [600, 900, 1200, 1500, 1800, 2000, 2400]);
      onResizeUnit({ widthMm: nextW });
    } else if (drag.kind === 'unit_h') {
      const dy = (drag.startY - e.clientY) * factor;
      const nextH = snapVal(drag.initH + dy, snapEnabled, [480, 720, 900, 1800, 2000, 2200, 2400]);
      onResizeUnit({ heightMm: nextH });
    } else if (drag.kind === 'slope_corner') {
      const targetY = snapVal(rawPt.y, snapEnabled, [s.heightMm, s.heightMm - 100, s.heightMm - 200]);
      onSlopeCornerDrag(drag.corner, targetY);
    } else if (drag.kind === 'divider') {
      const delta =
        drag.axis === 'vertical'
          ? (e.clientX - drag.startClient) * factor
          : (drag.startClient - e.clientY) * factor;
      onMoveDivider(drag.dividerId, snapVal(drag.initPos + delta, snapEnabled));
    } else if (drag.kind === 'shelf') {
      const dy = (drag.startY - e.clientY) * factor;
      const clamped = Math.max(40, Math.min(drag.regionH - 40, drag.initOffset + dy));
      onMovePiece(drag.pieceId, snapVal(clamped, snapEnabled));
    } else if (drag.kind === 'extra_move') {
      const sn = snapMmWithGuide(rawPt.x + drag.offsetXmm, rawPt.y + drag.offsetYmm);
      onMoveExtraPanel(drag.panelId, sn.x, sn.y);
    } else if (drag.kind === 'extra_edge') {
      const sn = snapMmWithGuide(rawPt.x, rawPt.y);
      const coord = drag.edge === 'left' || drag.edge === 'right' ? sn.x : sn.y;
      onResizeExtraPanel(drag.panelId, drag.edge, coord);
    } else if (drag.kind === 'draw') {
      setDrag({ ...drag, curMmX: rawPt.x, curMmY: rawPt.y });
    } else if (drag.kind === 'pending_pt' && pendingDraw) {
      const nextOp =
        drag.which === 'start'
          ? detectSmartJoineryAndSnap(
              resolved,
              rawPt.x,
              rawPt.y,
              pendingDraw.endXmm,
              pendingDraw.endYmm,
              pendingDraw.kind === 'box' ? 'box' : 'panel',
              pendingDraw.construction,
            )
          : detectSmartJoineryAndSnap(
              resolved,
              pendingDraw.startXmm,
              pendingDraw.startYmm,
              rawPt.x,
              rawPt.y,
              pendingDraw.kind === 'box' ? 'box' : 'panel',
              pendingDraw.construction,
            );
      onPendingDrawChange({
        ...nextOp,
        joinery: pendingDraw.joineryAutoDetected ? nextOp.joinery : pendingDraw.joinery,
        joineryAutoDetected: pendingDraw.joineryAutoDetected,
      });
    }
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    if (drag.kind === 'draw') {
      const movePx = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
      const op = detectSmartJoineryAndSnap(
        resolved,
        drag.startMmX,
        drag.startMmY,
        drag.curMmX,
        drag.curMmY,
        drawMode,
        drawConstruction,
      );
      if (movePx < 10) {
        // Short tap/click -> arm 2-tap draw anchor!
        setDrawTapAnchor({ x: drag.startMmX, y: drag.startMmY });
      } else if (Math.hypot(op.endXmm - op.startXmm, op.endYmm - op.startYmm) > 25) {
        // Drag finished -> KEEP persistent live preview visible in BOTH 2D & 3D!
        onPendingDrawChange(op);
        setDrawTapAnchor(null);
      }
    }
    setDrag(null);
  };

  const handleItemClick = (e: React.MouseEvent, g: GeometryBox3D) => {
    e.stopPropagation();
    const isStructuralPanel =
      g.role === 'left_side' ||
      g.role === 'right_side' ||
      g.role === 'top' ||
      g.role === 'bottom' ||
      g.role === 'back' ||
      g.role === 'plinth' ||
      g.role === 'waterfall';
    const target: SelectionTarget =
      g.role === 'divider'
        ? { kind: 'divider', id: g.logicalId, regionId: '' }
        : g.role === 'extra_panel'
          ? { kind: 'extra', id: g.logicalId }
          : isStructuralPanel
            ? { kind: 'panel', id: g.logicalId }
            : { kind: 'piece', id: g.logicalId, regionId: '' };

    if (activeTool === 'erase') {
      onEraseTarget(target);
      return;
    }
    if (activeTool === 'align_s' && alignSourceId && g.logicalId !== alignSourceId) {
      onAlignSTarget(g.cy - g.sy / 2);
      return;
    }
    if (activeTool === 'ruler') {
      const pt = clientToMm(e.clientX, e.clientY);
      const sn = snapMmWithGuide(pt.x, pt.y);
      onRulerPoint({ x: sn.x, y: sn.y });
      return;
    }
    onSelect(target);
  };

  const handleRegionClick = (e: React.MouseEvent, r: ResolvedRegionBounds) => {
    e.stopPropagation();
    if (activeTool === 'draw' || activeTool === 'ruler' || activeTool === 'move') return;
    const pt = clientToMm(e.clientX, e.clientY);
    if (
      activeTool === 'split_v' ||
      activeTool === 'split_h' ||
      activeTool === 'shelf' ||
      activeTool === 'door' ||
      activeTool === 'drawer' ||
      activeTool === 'rod' ||
      activeTool === 'light' ||
      activeTool === 'thick_panel' ||
      activeTool === 'arch_niche'
    ) {
      onRegionAction(r.id, pt.x, pt.y);
      return;
    }
    onSelect({ kind: 'region', id: r.id });
  };

  const faces: { id: ViewFace; label: string }[] = [
    { id: 'front', label: 'روبرو' },
    { id: 'section', label: 'برش' },
    { id: 'top', label: 'بالا' },
    { id: 'right', label: 'راست' },
    { id: 'back', label: 'پشت' },
  ];

  const isElevation = viewFace === 'front' || viewFace === 'section';
  const showHandles = isElevation && activeTool !== 'draw' && activeTool !== 'ruler' && activeTool !== 'erase';
  const showMoveHandles = showHandles && activeTool === 'move';
  const fontBase = Math.max(26, Math.round(Math.max(spanW, spanH) * 0.028));
  const strokeBase = Math.max(1.2, Math.max(spanW, spanH) * 0.0014);
  const handleR = Math.max(18, Math.max(spanW, spanH) * 0.021);

  const plinthH = s.hasPlinth ? s.plinthHeightMm : 0;
  const slopeL = Math.max(0, s.slopeTopLeftDeltaMm || 0);
  const slopeR = Math.max(0, s.slopeTopRightDeltaMm || 0);
  const hasAnySlope = slopeL > 0.5 || slopeR > 0.5;
  const slopeRiseAbs = Math.abs(slopeR - slopeL);
  const slopeAngleDeg = hasAnySlope
    ? roundMm((Math.atan2(slopeRiseAbs, Math.max(1, s.widthMm)) * 180) / Math.PI)
    : 0;
  const slopeMiterDeg = hasAnySlope ? calcMiterAngleDeg(s.widthMm, slopeRiseAbs) : 45;

  // Render helper for sloped polygon matching 3D ExtrudeGeometry verbatim!
  const renderSlopedPolygon = (
    g: GeometryBox3D,
    rect: { x: number; y: number; w: number; h: number },
    fill: string,
    fillOpacity: number,
    strokeColor: string,
    strokeW: number,
    onClick: (e: React.MouseEvent) => void,
    onEnter: () => void,
    onLeave: () => void,
  ) => {
    const rawSlL = g.slopeLeftDeltaMm ?? 0;
    const rawSlR = g.slopeRightDeltaMm ?? 0;
    // Mirror left/right slope deltas when viewing from back so 2D matches 3D back camera!
    const slL = viewFace === 'back' ? rawSlR : rawSlL;
    const slR = viewFace === 'back' ? rawSlL : rawSlR;
    const midD = (slL + slR) / 2;
    const yOffL = midD - slL;
    const yOffR = midD - slR;

    const x0 = rect.x;
    const x1 = rect.x + rect.w;
    const cy = rect.y + rect.h / 2;
    let pts: [number, number][];
    if (g.role === 'top') {
      pts = [
        [x0, cy + yOffL - rect.h / 2],
        [x1, cy + yOffR - rect.h / 2],
        [x1, cy + yOffR + rect.h / 2],
        [x0, cy + yOffL + rect.h / 2],
      ];
    } else {
      // Trapezoid: flat bottom edge, sloped top edge (back panel / vertical divider)
      pts = [
        [x0, rect.y],
        [x1, rect.y],
        [x1, rect.y + rect.h + yOffR],
        [x0, rect.y + rect.h + yOffL],
      ];
    }
    const pointsAttr = pts.map(([px, py]) => `${px},${toSvgY(py)}`).join(' ');
    return (
      <polygon
        points={pointsAttr}
        fill={fill}
        fillOpacity={fillOpacity}
        stroke={strokeColor}
        strokeWidth={strokeW}
        onClick={onClick}
        onPointerEnter={onEnter}
        onPointerLeave={onLeave}
        style={{ cursor: 'pointer' }}
      />
    );
  };

  // Source Y for Align-S live guide ray
  const alignSourceGeom = alignSourceId
    ? resolved.geometries.find((x) => x.logicalId === alignSourceId) ?? null
    : null;

  return (
    <div className="relative w-full h-full bg-[#FAFBFC] overflow-hidden select-none flex flex-col">
      {/* Compact view face switcher */}
      <div className="absolute top-2.5 right-2.5 flex items-center gap-0.5 p-0.5 rounded-lg bg-white/95 border border-slate-200/90 shadow-sm z-10">
        {faces.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onChangeFace(f.id)}
            className={`px-2.5 h-8 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewFace === f.id
                ? 'bg-[#0F6B6E] text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
            aria-label={`نمای دوبعدی ${f.label}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Maximize toggle button */}
      {onToggleMaximize && (
        <button
          type="button"
          onClick={onToggleMaximize}
          aria-label={isMaximized ? 'خروج از تمام‌صفحه دوبعدی' : 'تمام‌صفحه نمای دوبعدی'}
          className="absolute top-2.5 left-2.5 h-9 w-9 flex items-center justify-center rounded-lg bg-white/95 border border-slate-200/90 text-slate-600 hover:text-slate-900 shadow-sm z-10 cursor-pointer text-xs font-semibold"
        >
          {isMaximized ? '⤡' : '⤢'}
        </button>
      )}

      {/* Subtle blueprint grid + live parametric SVG */}
      <svg
        ref={svgRef}
        data-testid="unit-builder-2d-svg"
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        className={`w-full h-full touch-none ${
          activeTool === 'draw' || activeTool === 'ruler'
            ? 'cursor-crosshair'
            : activeTool === 'move'
              ? 'cursor-move'
              : 'cursor-default'
        }`}
        onPointerDown={handleSvgPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={handleSvgPointerUp}
        onPointerCancel={handleSvgPointerUp}
        onPointerLeave={() => setHoverPtMm(null)}
        onClick={() => {
          if (activeTool === 'select' || activeTool === 'move') onSelect(null);
        }}
      >
        <defs>
          <pattern id="cadGridMinor" width="100" height="100" patternUnits="userSpaceOnUse">
            <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#E9EDF2" strokeWidth="1" />
          </pattern>
          <pattern id="cadGridMajor" width="500" height="500" patternUnits="userSpaceOnUse">
            <rect width="500" height="500" fill="url(#cadGridMinor)" />
            <path d="M 500 0 L 0 0 0 500" fill="none" stroke="#DCE2EA" strokeWidth="2" />
          </pattern>
        </defs>

        <rect
          x={vbX - 1500}
          y={vbY - 1500}
          width={vbW + 3000}
          height={vbH + 3000}
          fill="url(#cadGridMajor)"
        />

        {/* Floor datum line */}
        {viewFace !== 'top' && (
          <line
            x1={contentBounds.minX - pad * 0.65}
            y1={toSvgY(0)}
            x2={contentBounds.maxX + pad * 0.65}
            y2={toSvgY(0)}
            stroke="#94A3B8"
            strokeWidth={strokeBase * 1.4}
          />
        )}

        {/* Clickable Empty Leaf Regions */}
        {isElevation &&
          leafRegions.map((r) => {
            const isSel = selection?.kind === 'region' && selection.id === r.id;
            const isHover = hoverRegionId === r.id;
            const showDash =
              isSel ||
              isHover ||
              (activeTool !== 'select' &&
                activeTool !== 'draw' &&
                activeTool !== 'ruler' &&
                activeTool !== 'erase' &&
                activeTool !== 'move');

            return (
              <g
                key={r.id}
                onClick={(e) => handleRegionClick(e, r)}
                onPointerEnter={() => setHoverRegionId(r.id)}
                onPointerLeave={() => setHoverRegionId((prev) => (prev === r.id ? null : prev))}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  x={r.x0 + 4}
                  y={toSvgY(r.y1) + 4}
                  width={Math.max(10, r.widthMm - 8)}
                  height={Math.max(10, r.heightMm - 8)}
                  fill={
                    isSel
                      ? 'rgba(15, 107, 110, 0.14)'
                      : isHover
                        ? 'rgba(15, 107, 110, 0.06)'
                        : 'rgba(255,255,255,0.01)'
                  }
                  stroke={showDash ? '#0F6B6E' : 'transparent'}
                  strokeWidth={isSel ? strokeBase * 1.8 : strokeBase}
                  strokeDasharray={isSel ? undefined : `${fontBase * 0.4} ${fontBase * 0.25}`}
                  rx={4}
                />
                {(isSel || isHover) && r.widthMm > 140 && r.heightMm > 140 && (
                  <text
                    x={(r.x0 + r.x1) / 2}
                    y={toSvgY((r.y0 + r.y1) / 2)}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill="#0F6B6E"
                    fontSize={fontBase * 0.82}
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                    style={{ pointerEvents: 'none' }}
                    direction="ltr"
                  >
                    {Math.round(r.widthMm / 10)}×{Math.round(r.heightMm / 10)}
                  </text>
                )}
              </g>
            );
          })}

        {/* Physical MDF Panels & Pieces (EXACT 2D↔3D Sync including Sloped Polygons!) */}
        {visibleGeometries.map((g) => {
          const rect = projectBox(g, viewFace, s.widthMm, s.depthMm);
          const matDef = getMaterial(g.materialId);
          const isSelected =
            selection &&
            (selection.kind === 'panel' ||
              selection.kind === 'piece' ||
              selection.kind === 'divider' ||
              selection.kind === 'extra') &&
            selection.id === g.logicalId;
          const isWarn = warnIds.has(g.logicalId);
          const isAlignSource = alignSourceId === g.logicalId;
          const isEraseHover = activeTool === 'erase' && hoverLogicalId === g.logicalId;

          const fill = isEraseHover
            ? 'rgba(225, 29, 72, 0.35)'
            : g.isLight
              ? '#FDE68A'
              : g.isGlass
                ? 'rgba(206, 226, 236, 0.45)'
                : g.role === 'drawer_box' || g.role === 'thick_core'
                  ? '#F1F5F9'
                  : g.role === 'hanging_rod'
                    ? '#94A3B8'
                    : matDef.colorHex;

          const strokeColor = isEraseHover
            ? '#E11D48'
            : isSelected
              ? '#0F6B6E'
              : isAlignSource
                ? '#0284C7'
                : isWarn
                  ? '#B45309'
                  : '#334155';

          const strokeW =
            isEraseHover || isSelected
              ? strokeBase * 2.5
              : isWarn
                ? strokeBase * 1.8
                : strokeBase * 0.85;

          const svgY = toSvgY(rect.y + rect.h);
          const hasSlopedPoly =
            (viewFace === 'front' || viewFace === 'section' || viewFace === 'back') &&
            ((g.slopeLeftDeltaMm ?? 0) > 0.5 || (g.slopeRightDeltaMm ?? 0) > 0.5);

          if (hasSlopedPoly) {
            return (
              <g key={g.meshId}>
                {renderSlopedPolygon(
                  g,
                  rect,
                  fill,
                  g.role === 'back' ? 0.55 : 0.96,
                  strokeColor,
                  strokeW,
                  (e) => handleItemClick(e, g),
                  () => setHoverLogicalId(g.logicalId),
                  () => setHoverLogicalId((p) => (p === g.logicalId ? null : p)),
                )}
              </g>
            );
          }

          if (g.isArch && isElevation) {
            const frame = Math.max(45, rect.w * 0.09);
            const iw = Math.max(20, rect.w - frame * 2);
            const r = iw / 2;
            const archTopY = svgY + frame;
            const cy = archTopY + r;
            const pathD = `
              M ${rect.x} ${svgY}
              H ${rect.x + rect.w}
              V ${svgY + rect.h}
              H ${rect.x + rect.w - frame}
              V ${cy}
              A ${r} ${r} 0 0 0 ${rect.x + frame} ${cy}
              V ${svgY + rect.h}
              H ${rect.x}
              Z
            `;
            return (
              <g
                key={g.meshId}
                onClick={(e) => handleItemClick(e, g)}
                onPointerEnter={() => setHoverLogicalId(g.logicalId)}
                onPointerLeave={() => setHoverLogicalId((p) => (p === g.logicalId ? null : p))}
                style={{ cursor: 'pointer' }}
              >
                <path
                  d={pathD}
                  fill={fill}
                  fillOpacity={0.78}
                  stroke={isSelected ? '#0F6B6E' : isEraseHover ? '#E11D48' : '#B45309'}
                  strokeWidth={strokeW}
                  strokeDasharray={isSelected ? undefined : `${fontBase * 0.35} ${fontBase * 0.2}`}
                />
              </g>
            );
          }

          return (
            <g
              key={g.meshId}
              onClick={(e) => handleItemClick(e, g)}
              onPointerEnter={() => setHoverLogicalId(g.logicalId)}
              onPointerLeave={() => setHoverLogicalId((p) => (p === g.logicalId ? null : p))}
              style={{ cursor: activeTool === 'move' && g.role === 'extra_panel' ? 'move' : 'pointer' }}
              onPointerDown={(e) => {
                if (activeTool === 'move' && g.role === 'extra_panel' && isElevation) {
                  e.stopPropagation();
                  const pt = clientToMm(e.clientX, e.clientY);
                  onSelect({ kind: 'extra', id: g.logicalId });
                  (e.target as Element)?.setPointerCapture?.(e.pointerId);
                  setDrag({
                    kind: 'extra_move',
                    panelId: g.logicalId,
                    offsetXmm: g.cx - pt.x,
                    offsetYmm: g.cy - pt.y,
                  });
                }
              }}
            >
              <rect
                x={rect.x}
                y={svgY}
                width={Math.max(4, rect.w)}
                height={Math.max(4, rect.h)}
                fill={fill}
                fillOpacity={
                  g.role === 'door'
                    ? 0.88
                    : g.role === 'drawer_front'
                      ? 0.92
                      : g.role === 'back'
                        ? 0.55
                        : 0.96
                }
                stroke={strokeColor}
                strokeWidth={strokeW}
                strokeDasharray={
                  g.isConceptual || g.role === 'thick_core'
                    ? `${fontBase * 0.25} ${fontBase * 0.2}`
                    : undefined
                }
              />
              {g.role === 'drawer_front' && (viewFace === 'front' || viewFace === 'back') && (
                <rect
                  x={rect.x + rect.w * 0.35}
                  y={svgY + rect.h * 0.16}
                  width={rect.w * 0.3}
                  height={Math.max(8, rect.h * 0.06)}
                  rx={3}
                  fill="#475569"
                  style={{ pointerEvents: 'none' }}
                />
              )}
              {g.role === 'door' && (viewFace === 'front' || viewFace === 'back') && (
                <rect
                  x={g.labelFa.includes('راست') ? rect.x + rect.w * 0.08 : rect.x + rect.w * 0.88}
                  y={svgY + rect.h * 0.42}
                  width={Math.max(8, rect.w * 0.035)}
                  height={rect.h * 0.16}
                  rx={3}
                  fill="#475569"
                  style={{ pointerEvents: 'none' }}
                />
              )}
              {g.role === 'thick_strip' && isElevation && (
                <line
                  x1={rect.x + 8}
                  y1={svgY + rect.h / 2}
                  x2={rect.x + rect.w - 8}
                  y2={svgY + rect.h / 2}
                  stroke="#64748B"
                  strokeWidth={strokeBase * 0.6}
                  strokeDasharray="16 10"
                  style={{ pointerEvents: 'none' }}
                />
              )}
              {isSelected && (
                <rect
                  x={rect.x}
                  y={svgY}
                  width={Math.max(4, rect.w)}
                  height={Math.max(4, rect.h)}
                  fill="rgba(15, 107, 110, 0.22)"
                  style={{ pointerEvents: 'none' }}
                />
              )}
            </g>
          );
        })}

        {/* Direct Region Overlay Re-clicks in section view */}
        {viewFace === 'section' &&
          activeTool !== 'select' &&
          activeTool !== 'erase' &&
          activeTool !== 'draw' &&
          activeTool !== 'move' &&
          activeTool !== 'ruler' &&
          leafRegions.map((r) => (
            <rect
              key={`ov_${r.id}`}
              x={r.x0 + 6}
              y={toSvgY(r.y1) + 6}
              width={Math.max(10, r.widthMm - 12)}
              height={Math.max(10, r.heightMm - 12)}
              fill="transparent"
              onClick={(e) => handleRegionClick(e, r)}
              onPointerEnter={() => setHoverRegionId(r.id)}
              onPointerLeave={() => setHoverRegionId((prev) => (prev === r.id ? null : prev))}
              style={{ cursor: 'pointer' }}
            />
          ))}

        {/* Live Hover Visual Previews for Split / Shelf / 5cm / Door / Drawer / Rod / Light / Arch / Array */}
        {isElevation &&
          !activeDrawOp &&
          hoverRegionId &&
          hoverPtMm &&
          (() => {
            const r = leafRegions.find((x) => x.id === hoverRegionId);
            if (!r) return null;
            if (activeTool === 'split_v') {
              const ratio = Math.max(0.2, Math.min(0.8, (hoverPtMm.x - r.x0) / Math.max(1, r.widthMm)));
              const px = r.x0 + r.widthMm * ratio;
              const leftW = Math.round((px - r.x0) / 10);
              const rightW = Math.round((r.x1 - px) / 10);
              return (
                <g style={{ pointerEvents: 'none' }}>
                  <line
                    x1={px}
                    y1={toSvgY(r.y0)}
                    x2={px}
                    y2={toSvgY(r.y1)}
                    stroke="#0F6B6E"
                    strokeWidth={Math.max(14, strokeBase * 4)}
                    strokeOpacity={0.7}
                    strokeDasharray="24 12"
                  />
                  <text
                    x={(r.x0 + px) / 2}
                    y={toSvgY((r.y0 + r.y1) / 2)}
                    textAnchor="middle"
                    fill="#0F6B6E"
                    fontSize={fontBase * 0.85}
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                    direction="ltr"
                  >
                    {leftW} cm
                  </text>
                  <text
                    x={(px + r.x1) / 2}
                    y={toSvgY((r.y0 + r.y1) / 2)}
                    textAnchor="middle"
                    fill="#0F6B6E"
                    fontSize={fontBase * 0.85}
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                    direction="ltr"
                  >
                    {rightW} cm
                  </text>
                </g>
              );
            }
            if (activeTool === 'split_h') {
              const ratio = Math.max(0.2, Math.min(0.8, (hoverPtMm.y - r.y0) / Math.max(1, r.heightMm)));
              const py = r.y0 + r.heightMm * ratio;
              const botH = Math.round((py - r.y0) / 10);
              const topH = Math.round((r.y1 - py) / 10);
              return (
                <g style={{ pointerEvents: 'none' }}>
                  <line
                    x1={r.x0}
                    y1={toSvgY(py)}
                    x2={r.x1}
                    y2={toSvgY(py)}
                    stroke="#0F6B6E"
                    strokeWidth={Math.max(14, strokeBase * 4)}
                    strokeOpacity={0.7}
                    strokeDasharray="24 12"
                  />
                  <text
                    x={(r.x0 + r.x1) / 2}
                    y={toSvgY((r.y0 + py) / 2)}
                    textAnchor="middle"
                    fill="#0F6B6E"
                    fontSize={fontBase * 0.85}
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                    direction="ltr"
                  >
                    {botH} cm
                  </text>
                  <text
                    x={(r.x0 + r.x1) / 2}
                    y={toSvgY((py + r.y1) / 2)}
                    textAnchor="middle"
                    fill="#0F6B6E"
                    fontSize={fontBase * 0.85}
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                    direction="ltr"
                  >
                    {topH} cm
                  </text>
                </g>
              );
            }
            if (activeTool === 'shelf' || activeTool === 'thick_panel') {
              const h = activeTool === 'thick_panel' ? 50 : s.panelThicknessMm;
              const py = Math.max(r.y0 + 30, Math.min(r.y1 - h, hoverPtMm.y));
              return (
                <g style={{ pointerEvents: 'none' }}>
                  <rect
                    x={r.x0}
                    y={toSvgY(py + h)}
                    width={r.widthMm}
                    height={h}
                    fill="rgba(15, 107, 110, 0.35)"
                    stroke="#0F6B6E"
                    strokeWidth={strokeBase * 1.8}
                    strokeDasharray="16 8"
                  />
                  <text
                    x={(r.x0 + r.x1) / 2}
                    y={toSvgY(py + h + fontBase * 0.6)}
                    textAnchor="middle"
                    fill="#0F6B6E"
                    fontSize={fontBase * 0.82}
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                    direction="ltr"
                  >
                    Y: {Math.round((py - r.y0) / 10)} cm
                  </text>
                </g>
              );
            }
            if (activeTool === 'array') {
              const count = Math.max(2, Math.min(10, arrayPreviewCount));
              const gapCm = roundMm(r.heightMm / (count + 1) / 10);
              return (
                <g style={{ pointerEvents: 'none' }}>
                  {Array.from({ length: count }).map((_, i) => {
                    const py = r.y0 + ((i + 1) / (count + 1)) * r.heightMm;
                    return (
                      <rect
                        key={i}
                        x={r.x0}
                        y={toSvgY(py + s.panelThicknessMm / 2)}
                        width={r.widthMm}
                        height={s.panelThicknessMm}
                        fill="rgba(15, 107, 110, 0.32)"
                        stroke="#0F6B6E"
                        strokeWidth={strokeBase * 1.5}
                      />
                    );
                  })}
                  <text
                    x={(r.x0 + r.x1) / 2}
                    y={toSvgY(r.y1 - fontBase * 1.1)}
                    textAnchor="middle"
                    fill="#0F6B6E"
                    fontSize={fontBase * 0.85}
                    fontWeight="700"
                  >
                    {count}× فاصله {gapCm} cm
                  </text>
                </g>
              );
            }
            if (activeTool === 'door' || activeTool === 'drawer' || activeTool === 'rod' || activeTool === 'light') {
              const previewList = buildHoverPiecePreviewGeometries(
                resolved,
                r.id,
                activeTool,
                hoverPtMm.x,
                hoverPtMm.y,
                arrayPreviewCount,
              );
              return (
                <g style={{ pointerEvents: 'none' }}>
                  {previewList.map((pg) => (
                    <rect
                      key={pg.meshId}
                      x={pg.cx - pg.sx / 2}
                      y={toSvgY(pg.cy + pg.sy / 2)}
                      width={Math.max(8, pg.sx)}
                      height={Math.max(8, pg.sy)}
                      fill={activeTool === 'light' ? 'rgba(253, 224, 71, 0.65)' : 'rgba(15, 107, 110, 0.28)'}
                      stroke={activeTool === 'light' ? '#CA8A04' : '#0F6B6E'}
                      strokeWidth={strokeBase * 1.8}
                      strokeDasharray="16 8"
                    />
                  ))}
                </g>
              );
            }
            return null;
          })()}

        {/* Align-S Horizontal Ray from Source Piece */}
        {activeTool === 'align_s' && alignSourceGeom && isElevation && (
          <g style={{ pointerEvents: 'none' }}>
            <line
              x1={0}
              y1={toSvgY(alignSourceGeom.cy - alignSourceGeom.sy / 2)}
              x2={viewW}
              y2={toSvgY(alignSourceGeom.cy - alignSourceGeom.sy / 2)}
              stroke="#0284C7"
              strokeWidth={strokeBase * 2}
              strokeDasharray="24 14"
            />
            {hoverPtMm && (
              <line
                x1={alignSourceGeom.cx}
                y1={toSvgY(alignSourceGeom.cy)}
                x2={hoverPtMm.x}
                y2={toSvgY(hoverPtMm.y)}
                stroke="#0284C7"
                strokeWidth={strokeBase * 1.5}
                strokeDasharray="10 10"
              />
            )}
          </g>
        )}

        {/* Drag Handles: Outer W/H + Top Corner Slope Diamond Handles (NO default static slope input!) */}
        {showHandles && (
          <>
            {/* Width Resize Handle (Right edge, clear of slope corner diamond) */}
            <g
              style={{ cursor: 'ew-resize' }}
              onPointerDown={(e) => {
                e.stopPropagation();
                (e.target as Element)?.setPointerCapture?.(e.pointerId);
                setDrag({ kind: 'unit_w', startX: e.clientX, initW: s.widthMm });
              }}
            >
              <circle
                cx={viewW + handleR * 2.5}
                cy={toSvgY(viewH / 2)}
                r={handleR * 1.15}
                fill="#FFFFFF"
                stroke="#0F6B6E"
                strokeWidth={strokeBase * 1.8}
              />
              <path
                d={`M ${viewW + handleR * 1.95} ${toSvgY(viewH / 2)} L ${viewW + handleR * 3.05} ${toSvgY(viewH / 2)} M ${viewW + handleR * 2.2} ${toSvgY(viewH / 2) - handleR * 0.32} L ${viewW + handleR * 1.92} ${toSvgY(viewH / 2)} L ${viewW + handleR * 2.2} ${toSvgY(viewH / 2) + handleR * 0.32} M ${viewW + handleR * 2.8} ${toSvgY(viewH / 2) - handleR * 0.32} L ${viewW + handleR * 3.08} ${toSvgY(viewH / 2)} L ${viewW + handleR * 2.8} ${toSvgY(viewH / 2) + handleR * 0.32}`}
                fill="none"
                stroke="#0F6B6E"
                strokeWidth={strokeBase * 1.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>

            {/* Height Resize Handle (Top edge) */}
            <g
              style={{ cursor: 'ns-resize' }}
              onPointerDown={(e) => {
                e.stopPropagation();
                (e.target as Element)?.setPointerCapture?.(e.pointerId);
                setDrag({ kind: 'unit_h', startY: e.clientY, initH: s.heightMm });
              }}
            >
              <circle
                cx={viewW / 2}
                cy={toSvgY(viewH + handleR * 1.5)}
                r={handleR * 1.15}
                fill="#FFFFFF"
                stroke="#0F6B6E"
                strokeWidth={strokeBase * 1.8}
              />
              <path
                d={`M ${viewW / 2} ${toSvgY(viewH + handleR * 0.95)} L ${viewW / 2} ${toSvgY(viewH + handleR * 2.05)} M ${viewW / 2 - handleR * 0.32} ${toSvgY(viewH + handleR * 1.2)} L ${viewW / 2} ${toSvgY(viewH + handleR * 0.92)} L ${viewW / 2 + handleR * 0.32} ${toSvgY(viewH + handleR * 1.2)} M ${viewW / 2 - handleR * 0.32} ${toSvgY(viewH + handleR * 1.8)} L ${viewW / 2} ${toSvgY(viewH + handleR * 2.08)} L ${viewW / 2 + handleR * 0.32} ${toSvgY(viewH + handleR * 1.8)}`}
                fill="none"
                stroke="#0F6B6E"
                strokeWidth={strokeBase * 1.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>

            {/* Top-Left & Top-Right Diamond Slope Handles (shown prominently in Move mode, subtle on hover/slope) */}
            {(showMoveHandles || hasAnySlope) &&
              (['top_left', 'top_right'] as const).map((corner) => {
                const cx = corner === 'top_left' ? 0 : s.widthMm;
                const cy = corner === 'top_left' ? s.heightMm - slopeL : s.heightMm - slopeR;
                const d = handleR * 1.05;
                return (
                  <g
                    key={corner}
                    data-testid={`slope-handle-${corner}`}
                    style={{ cursor: 'ns-resize' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      (e.target as Element)?.setPointerCapture?.(e.pointerId);
                      setDrag({ kind: 'slope_corner', corner });
                    }}
                  >
                    <polygon
                      points={`${cx},${toSvgY(cy + d)} ${cx + d},${toSvgY(cy)} ${cx},${toSvgY(cy - d)} ${cx - d},${toSvgY(cy)}`}
                      fill="#F59E0B"
                      stroke="#FFFFFF"
                      strokeWidth={strokeBase * 1.8}
                    />
                  </g>
                );
              })}

            {/* Live Slope Angle & Miter Callout cleanly positioned above top Height handle */}
            {hasAnySlope && (
              <g style={{ pointerEvents: 'none' }}>
                <rect
                  x={s.widthMm / 2 - fontBase * 5.6}
                  y={toSvgY(viewH + handleR * 4.4)}
                  width={fontBase * 11.2}
                  height={fontBase * 1.6}
                  rx={8}
                  fill="#FFFBEB"
                  stroke="#F59E0B"
                  strokeWidth={strokeBase * 1.2}
                />
                <text
                  x={s.widthMm / 2}
                  y={toSvgY(viewH + handleR * 4.4) + fontBase * 0.84}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#92400E"
                  fontSize={fontBase * 0.78}
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                  direction="ltr"
                >
                  {slopeAngleDeg}° · Miter {slopeMiterDeg}°
                </text>
              </g>
            )}
          </>
        )}

        {/* Selected Divider Drag Handle */}
        {showHandles &&
          selection?.kind === 'divider' &&
          (() => {
            const g = resolved.geometries.find((x) => x.logicalId === selection.id);
            if (!g) return null;
            const isVert = g.sx < g.sy;
            return (
              <circle
                cx={g.cx}
                cy={toSvgY(g.cy)}
                r={handleR * 1.15}
                fill="#0F6B6E"
                stroke="#FFFFFF"
                strokeWidth={strokeBase * 1.6}
                style={{ cursor: isVert ? 'ew-resize' : 'ns-resize' }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.target as Element)?.setPointerCapture?.(e.pointerId);
                  setDrag({
                    kind: 'divider',
                    dividerId: g.logicalId,
                    axis: isVert ? 'vertical' : 'horizontal',
                    startClient: isVert ? e.clientX : e.clientY,
                    initPos: isVert
                      ? g.cx - (s.hasWaterfallLeft ? 50 : 0) - s.panelThicknessMm
                      : g.cy - plinthH - s.panelThicknessMm,
                  });
                }}
              />
            );
          })()}

        {/* Selected Shelf/Rod Drag Handle */}
        {showHandles &&
          selection?.kind === 'piece' &&
          (() => {
            const g = resolved.geometries.find(
              (x) =>
                x.logicalId === selection.id &&
                (x.role === 'shelf' || x.role === 'thick_strip' || x.role === 'hanging_rod'),
            );
            if (!g) return null;
            const r = resolved.regions.find(
              (reg) =>
                reg.isLeaf && g.cx >= reg.x0 && g.cx <= reg.x1 && g.cy >= reg.y0 && g.cy <= reg.y1,
            );
            if (!r) return null;
            return (
              <circle
                cx={g.cx}
                cy={toSvgY(g.cy)}
                r={handleR * 1.05}
                fill="#0F6B6E"
                stroke="#FFFFFF"
                strokeWidth={strokeBase * 1.6}
                style={{ cursor: 'ns-resize' }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.target as Element)?.setPointerCapture?.(e.pointerId);
                  setDrag({
                    kind: 'shelf',
                    pieceId: g.logicalId,
                    regionY0: r.y0,
                    regionH: r.heightMm,
                    startY: e.clientY,
                    initOffset: g.cy - g.sy / 2 - r.y0,
                  });
                }}
              />
            );
          })()}

        {/* Selected Extra Panel Move + 4 Independent Edge-Drag Handles */}
        {showHandles &&
          selection?.kind === 'extra' &&
          (() => {
            const ep = s.extraPanels.find((p) => p.id === selection.id);
            if (!ep) return null;
            const left = ep.xMm - ep.widthMm / 2;
            const right = ep.xMm + ep.widthMm / 2;
            const bottom = ep.yMm - ep.heightMm / 2;
            const top = ep.yMm + ep.heightMm / 2;
            const edges: { edge: 'left' | 'right' | 'top' | 'bottom'; cx: number; cy: number; cursor: string }[] = [
              { edge: 'left', cx: left, cy: ep.yMm, cursor: 'ew-resize' },
              { edge: 'right', cx: right, cy: ep.yMm, cursor: 'ew-resize' },
              { edge: 'top', cx: ep.xMm, cy: top, cursor: 'ns-resize' },
              { edge: 'bottom', cx: ep.xMm, cy: bottom, cursor: 'ns-resize' },
            ];
            return (
              <g>
                {edges.map((ed) => (
                  <circle
                    key={ed.edge}
                    cx={ed.cx}
                    cy={toSvgY(ed.cy)}
                    r={handleR * 0.85}
                    fill="#FFFFFF"
                    stroke="#0F6B6E"
                    strokeWidth={strokeBase * 1.8}
                    style={{ cursor: ed.cursor }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      (e.target as Element)?.setPointerCapture?.(e.pointerId);
                      setDrag({ kind: 'extra_edge', panelId: ep.id, edge: ed.edge });
                    }}
                  />
                ))}
              </g>
            );
          })()}

        {/* Live Smart Draw Guides + Persistent Preview (stays visible in 2D & 3D until confirmed or canceled!) */}
        {isElevation &&
          activeDrawOp &&
          (() => {
            const previewGeoms = buildPendingDrawGeometries(resolved.unit, activeDrawOp);
            const minX = Math.min(activeDrawOp.startXmm, activeDrawOp.endXmm);
            const maxX = Math.max(activeDrawOp.startXmm, activeDrawOp.endXmm);
            const minY = Math.min(activeDrawOp.startYmm, activeDrawOp.endYmm);
            const maxY = Math.max(activeDrawOp.startYmm, activeDrawOp.endYmm);
            const labelW = Math.round((maxX - minX) / 10);
            const labelH = Math.round((maxY - minY) / 10);
            const badgeText =
              activeDrawOp.kind === 'box'
                ? `باکس ${labelW}×${labelH} cm · ${getJoineryLabelFa(activeDrawOp.joinery)}`
                : activeDrawOp.orientation === 'horizontal'
                  ? `افقی ۰° · ${labelW} cm · ${getJoineryLabelFa(activeDrawOp.joinery)}`
                  : `عمودی ۹۰° · ${labelH} cm · ${getJoineryLabelFa(activeDrawOp.joinery)}`;

            return (
              <g data-testid="draw-preview-overlay">
                {/* Smart Snap Guide Lines */}
                {(activeDrawOp.guides ?? []).map((gd, idx) =>
                  gd.axis === 'x' ? (
                    <line
                      key={`gx_${idx}`}
                      x1={gd.posMm}
                      y1={vbY}
                      x2={gd.posMm}
                      y2={vbY + vbH}
                      stroke="#0284C7"
                      strokeWidth={strokeBase * 1.1}
                      strokeDasharray="18 12"
                      style={{ pointerEvents: 'none' }}
                    />
                  ) : (
                    <line
                      key={`gy_${idx}`}
                      x1={vbX}
                      y1={toSvgY(gd.posMm)}
                      x2={vbX + vbW}
                      y2={toSvgY(gd.posMm)}
                      stroke="#0284C7"
                      strokeWidth={strokeBase * 1.1}
                      strokeDasharray="18 12"
                      style={{ pointerEvents: 'none' }}
                    />
                  ),
                )}

                {/* Exact physical preview panels (identical to committed & 3D ghost meshes) */}
                {previewGeoms.map((pg) => (
                  <rect
                    key={pg.meshId}
                    x={pg.cx - pg.sx / 2}
                    y={toSvgY(pg.cy + pg.sy / 2)}
                    width={Math.max(8, pg.sx)}
                    height={Math.max(8, pg.sy)}
                    fill="rgba(15, 107, 110, 0.38)"
                    stroke="#0B5759"
                    strokeWidth={strokeBase * 2.1}
                    style={{ pointerEvents: 'none' }}
                  />
                ))}

                {/* Live Dimension + Joinery Badge */}
                <rect
                  x={(minX + maxX) / 2 - fontBase * 4.8}
                  y={toSvgY(maxY + fontBase * 2.2)}
                  width={fontBase * 9.6}
                  height={fontBase * 1.5}
                  rx={8}
                  fill="#0F6B6E"
                  style={{ pointerEvents: 'none' }}
                />
                <text
                  x={(minX + maxX) / 2}
                  y={toSvgY(maxY + fontBase * 1.45)}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#FFFFFF"
                  fontSize={fontBase * 0.72}
                  fontWeight="700"
                  style={{ pointerEvents: 'none' }}
                >
                  {badgeText}
                </text>

                {/* Draggable Endpoint Handles on persistent pendingDraw so user can adjust exact span */}
                {pendingDraw && (
                  <>
                    <circle
                      cx={activeDrawOp.startXmm}
                      cy={toSvgY(activeDrawOp.startYmm)}
                      r={handleR * 0.95}
                      fill="#FFFFFF"
                      stroke="#0F6B6E"
                      strokeWidth={strokeBase * 2.2}
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        (e.target as Element)?.setPointerCapture?.(e.pointerId);
                        setDrag({ kind: 'pending_pt', which: 'start' });
                      }}
                    />
                    <circle
                      cx={activeDrawOp.endXmm}
                      cy={toSvgY(activeDrawOp.endYmm)}
                      r={handleR * 0.95}
                      fill="#0F6B6E"
                      stroke="#FFFFFF"
                      strokeWidth={strokeBase * 2.2}
                      style={{ cursor: 'grab' }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        (e.target as Element)?.setPointerCapture?.(e.pointerId);
                        setDrag({ kind: 'pending_pt', which: 'end' });
                      }}
                    />
                  </>
                )}
              </g>
            );
          })()}

        {/* Active 2-tap draw anchor dot before mouse moves */}
        {activeTool === 'draw' && drawTapAnchor && !activeDrawOp && (
          <circle
            cx={drawTapAnchor.x}
            cy={toSvgY(drawTapAnchor.y)}
            r={handleR * 0.7}
            fill="#0F6B6E"
            stroke="#FFFFFF"
            strokeWidth={strokeBase * 1.8}
            style={{ pointerEvents: 'none' }}
          />
        )}

        {/* Active Ruler Measurement Overlay (including live rubber-band!) */}
        {(() => {
          const rA = rulerFirstPoint ?? ruler?.a;
          const rB = rulerFirstPoint && hoverPtMm ? hoverPtMm : ruler?.b;
          if (!rA || !rB) return null;
          return (
            <g style={{ pointerEvents: 'none' }}>
              <line
                x1={rA.x}
                y1={toSvgY(rA.y)}
                x2={rB.x}
                y2={toSvgY(rB.y)}
                stroke="#0284C7"
                strokeWidth={strokeBase * 2}
              />
              <circle cx={rA.x} cy={toSvgY(rA.y)} r={handleR * 0.45} fill="#0284C7" />
              <circle cx={rB.x} cy={toSvgY(rB.y)} r={handleR * 0.45} fill="#0284C7" />
              <rect
                x={(rA.x + rB.x) / 2 - fontBase * 2.4}
                y={toSvgY((rA.y + rB.y) / 2) - fontBase * 1.15}
                width={fontBase * 4.8}
                height={fontBase * 1.4}
                rx={6}
                fill="#0284C7"
              />
              <text
                x={(rA.x + rB.x) / 2}
                y={toSvgY((rA.y + rB.y) / 2) - fontBase * 0.4}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#FFFFFF"
                fontSize={fontBase * 0.88}
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
                direction="ltr"
              >
                {(Math.hypot(rB.x - rA.x, rB.y - rA.y) / 10).toFixed(1)} cm
              </text>
            </g>
          );
        })()}

        {/* Crisp Architectural Outer Dimension Lines */}
        <g style={{ pointerEvents: 'none' }}>
          <line
            x1={0}
            y1={toSvgY(-pad * 0.36)}
            x2={viewW}
            y2={toSvgY(-pad * 0.36)}
            stroke="#64748B"
            strokeWidth={strokeBase}
          />
          <line x1={0} y1={toSvgY(-pad * 0.22)} x2={0} y2={toSvgY(-pad * 0.48)} stroke="#64748B" strokeWidth={strokeBase} />
          <line x1={viewW} y1={toSvgY(-pad * 0.22)} x2={viewW} y2={toSvgY(-pad * 0.48)} stroke="#64748B" strokeWidth={strokeBase} />
          <rect
            x={viewW / 2 - fontBase * 2.4}
            y={toSvgY(-pad * 0.36) - fontBase * 0.7}
            width={fontBase * 4.8}
            height={fontBase * 1.4}
            fill="#FAFBFC"
          />
          <text
            x={viewW / 2}
            y={toSvgY(-pad * 0.36) + fontBase * 0.05}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="#1E293B"
            fontSize={fontBase * 0.95}
            fontFamily="JetBrains Mono, monospace"
            fontWeight="600"
            direction="ltr"
          >
            {Math.round(viewW / 10)} cm
          </text>

          <line
            x1={-pad * 0.42}
            y1={toSvgY(0)}
            x2={-pad * 0.42}
            y2={toSvgY(viewH)}
            stroke="#64748B"
            strokeWidth={strokeBase}
          />
          <line x1={-pad * 0.28} y1={toSvgY(0)} x2={-pad * 0.54} y2={toSvgY(0)} stroke="#64748B" strokeWidth={strokeBase} />
          <line x1={-pad * 0.28} y1={toSvgY(viewH)} x2={-pad * 0.54} y2={toSvgY(viewH)} stroke="#64748B" strokeWidth={strokeBase} />
          <rect
            x={-pad * 0.42 - fontBase * 0.8}
            y={toSvgY(viewH / 2) - fontBase * 2.4}
            width={fontBase * 1.6}
            height={fontBase * 4.8}
            fill="#FAFBFC"
          />
          <text
            x={-pad * 0.42}
            y={toSvgY(viewH / 2)}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="#1E293B"
            fontSize={fontBase * 0.95}
            fontFamily="JetBrains Mono, monospace"
            fontWeight="600"
            transform={`rotate(-90 ${-pad * 0.42} ${toSvgY(viewH / 2)})`}
            direction="ltr"
          >
            {Math.round(viewH / 10)} cm
          </text>
        </g>
      </svg>
    </div>
  );
};
