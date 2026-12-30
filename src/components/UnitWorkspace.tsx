import React, {useMemo, useRef, useState} from 'react';
import {Check, Columns2, DoorClosed, Lightbulb, Maximize2, Minus, Copy, FlipHorizontal, AlignHorizontalSpaceAround, MousePointer2, PanelsTopLeft, Plus, Ruler, Trash2, X} from 'lucide-react';
import {CABINET_FINISHES,CABINET_FINISH_ORDER} from '../cad/constants';
import {getBoxFrameInsets,getDoorFrontPanels} from '../cad/doorRules';
import {compositionEditor, type CompositionEdit} from '../cad/unitCompositionDesign';
import {unitPanelThickness, unitPartPrefix, type UnitPanel} from '../cad/unitComposition';
import {applyUnitDesign, type UnitDesignAction} from '../cad/wardrobeDesign';
import type {CabinetFinishId, ProjectState} from '../cad/types';
import type {Entry} from './UnitBuilder';

type Selection = {kind: 'cell' | 'panel' | 'shelf'; id: string};
type Coordinates = {x: number; y: number};
type Pane = 'split' | '2d' | '3d';
const mm = (value: number) => Math.round(value * 10);
const label = (axis: UnitPanel['axis']) => axis === 'horizontal' ? 'صفحهٔ افقی' : 'جداکنندهٔ عمودی';
const button = 'ub-button';
const center = (low: number, high: number) => (low + high) / 2;

export function UnitWorkspace({entry, source, apply, render3D}: {
  entry: Entry;
  source: ProjectState;
  apply: (action: UnitDesignAction) => boolean;
  render3D: (project: ProjectState, panelId: string | undefined, shelfId: string | undefined, showFront: boolean, onPick: (panelId?: string, shelfId?: string) => void) => React.ReactNode;
}) {
  const [selected, select] = useState<Selection>({kind: 'cell', id: 'root'});
  const [tool, setTool] = useState<'select' | 'draw' | 'ruler' | 'align'>('select');
  const [pane, setPane] = useState<Pane>(()=>typeof window!=='undefined'&&window.matchMedia('(max-width: 620px)').matches?'2d':'split');
  const [face, setFace] = useState<'front' | 'top' | 'side'>('front');
  const [assembly, setAssembly] = useState<UnitPanel['build']>('board');
  const [pending, setPending] = useState<CompositionEdit | null>(null);
  const [dragLine, setDragLine] = useState<[Coordinates, Coordinates] | null>(null);
  const [ruler, setRuler] = useState<Coordinates[]>([]);
  const [fieldInput, setFieldInput] = useState<string | null>(null);
  const [lockDistance, setLockDistance] = useState(false);
  const [copies, setCopies] = useState(3);
  const [splitStyle, setSplitStyle] = useState(50);
  const svg = useRef<SVGSVGElement>(null);
  const pointer = useRef<{id: number; cell: string; panelId?: string; start: Coordinates} | null>(null);
  const beginPosition = (edit: CompositionEdit) => { setPending(edit); setFieldInput(null); };
  const position = center(entry.start, entry.end);
  const context = useMemo(() => compositionEditor(source, entry.wall, entry.box, position), [source, entry.wall, entry.box, position]);
  const makeAction = (edit: CompositionEdit): UnitDesignAction => ({
    kind: 'composition', wallId: entry.wall.id, boxId: entry.box.id, startCm: entry.start, endCm: entry.end, edit,
  });
  const preview = useMemo(() => pending ? applyUnitDesign(source, makeAction(pending)) : null,
    [source, pending, entry.wall.id, entry.box.id, entry.start, entry.end]);
  const previewProject = preview?.ok ? preview.next : source;
  const previewWall = previewProject.walls.find(wall => wall.id === entry.wall.id);
  const previewBox = previewWall?.boxes.find(box => box.id === entry.box.id);
  const displayed = useMemo(() => preview?.ok && previewWall && previewBox
    ? compositionEditor(previewProject, previewWall, previewBox, position) : context,
  [previewProject, previewWall, previewBox, preview?.ok, position, context]);

  if (!context || !displayed) {
    const w=entry.end-entry.start,h=entry.box.height;
    const faces=entry.box.doors.flatMap(d=>getDoorFrontPanels(entry.box,d,entry.wall))
      .filter(p=>p.door.startCm>=entry.start-.05&&p.door.startCm+p.door.widthCm<=entry.end+.05);
    return <div className="ub-workspace ub-unsupported">
      <div className="ub-workspace-panes">
        <section className="ub-plan" aria-label="نمای دوبعدی یونیت">
          <svg className="ub-plan-svg" viewBox={[-12,-12,w+24,h+24].join(' ')} role="img" aria-label={entry.label}>
            <rect width={w} height={h} className="ub-plan-case"/>
            {faces.map(({door,trimBottom,trimTop},index)=><rect key={door.id+':'+index}
              x={door.startCm-entry.start} y={entry.box.countertopCm+trimTop} width={door.widthCm}
              height={Math.max(0,h-entry.box.plinth-entry.box.countertopCm-trimBottom-trimTop)} className="ub-plan-cell"/>)}
            <text x={w/2} y={h+8} textAnchor="middle" className="ub-plan-metric" fontSize={5}>{mm(w)} mm</text>
          </svg>
        </section>
        <section className="ub-orbit">{render3D(source, undefined, undefined, false, () => {})}</section>
      </div>
      <span>برای ساخت قطعهٔ داخلی، یک دهانهٔ مستطیلی بدون تجهیزات انتخاب کنید.</span>
    </div>;
  }

  const b = previewBox ?? entry.box;
  const activeCell = context.resolved.cells.find(c => selected.kind === 'cell' && c.id === selected.id);
  const activePanel = context.resolved.panels.find(p => selected.kind === 'panel' && p.panel.id === selected.id);
  const reference = context.opening;
  const frame = getBoxFrameInsets(b);
  const h = b.height - b.countertopCm - b.plinth - frame.bottom - frame.top;
  const shelves = b.shelves.filter(s => s.orient !== 'vertical' && s.startCm >= entry.start - .05 && s.endCm <= entry.end + .05);
  const selectedShelf = shelves.find(s => selected.kind === 'shelf' && s.id === selected.id);
  const nativeShelfY = (ratio: number) => frame.bottom + h * (1 - ratio);
  const editableNativeShelf = selectedShelf && b.wardrobePlan?.bays.some(bay =>
    Math.abs(bay.start - entry.start) < .1 && !bay.equipment && !bay.drawers && !bay.corner && !bay.pullout && bay.mode === 'shelves');
  const stockWidth = context.carcass.x1 - context.carcass.x0;
  const stockHeight = b.height - b.countertopCm - b.plinth;
  const margin = Math.max(12, Math.min(22, stockHeight * .1));
  const newPanel = (axis: UnitPanel['axis']) => {
    const cell = activeCell ?? context.resolved.cells[0];
    if (cell) beginPosition({kind: 'split', cell: cell.id, axis, ratio: .5, build: assembly});
  };
  const svgPoint = (event: React.PointerEvent<SVGSVGElement>) => {
    const el = svg.current;
    const matrix = el?.getScreenCTM();
    if (!el || !matrix) return null;
    const point = el.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(matrix.inverse());
    return {x: local.x, y: stockHeight - local.y};
  };
  const relative = (axis: UnitPanel['axis'], location: Coordinates, bounds: typeof reference) =>
    axis === 'horizontal' ? (location.y - bounds.bottom) / (bounds.top - bounds.bottom)
      : (location.x - bounds.left) / (bounds.right - bounds.left);
  const updatePointer = (event: React.PointerEvent<SVGSVGElement>, finish: boolean) => {
    const gesture = pointer.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    const end = svgPoint(event);
    if (!end) return;
    if (finish) { pointer.current = null; setDragLine(null); }
    else setDragLine([gesture.start, end]);
    if (Math.hypot(end.x - gesture.start.x, end.y - gesture.start.y) < 1.2) return;
    if (gesture.panelId) {
      const target = context.resolved.panels.find(p => p.panel.id === gesture.panelId);
      if (target) {
        const ratio = relative(target.panel.axis, end, target.bounds);
        const span = target.panel.axis === 'horizontal' ? target.bounds.top-target.bounds.bottom : target.bounds.right-target.bounds.left;
        beginPosition({kind: 'move', panelId: target.panel.id, ratio,
          offsetCm: lockDistance || target.panel.offsetCm !== undefined ? ratio * span : undefined});
      }
    } else if (finish) {
      const target = context.resolved.cells.find(c => c.id === gesture.cell);
      if (!target) return;
      const axis = Math.abs(end.x - gesture.start.x) >= Math.abs(end.y - gesture.start.y) ? 'horizontal' : 'vertical';
      beginPosition({kind: 'split', cell: target.id, axis, ratio: relative(axis, {
        x: center(gesture.start.x, end.x), y: center(gesture.start.y, end.y),
      }, target.bounds), build: assembly});
    }
  };
  const pendingPanel = pending?.kind === 'move' ? context.resolved.panels.find(p => p.panel.id === pending.panelId) : activePanel;
  const axis = pending?.kind === 'split' ? pending.axis : pendingPanel?.panel.axis;
  const editBounds = pending?.kind === 'split' ? context.resolved.cells.find(c => c.id === pending.cell)?.bounds : pendingPanel?.bounds;
  const origin = axis === 'vertical' ? editBounds?.left : editBounds?.bottom;
  const limit = axis === 'vertical' ? editBounds?.right : editBounds?.top;
  const field = pending?.kind === 'wardrobe-shelf' ? mm(pending.heightCm)
    : pending && 'ratio' in pending && origin !== undefined && limit !== undefined ? mm(pending.ratio * (limit - origin))
      : activePanel && origin !== undefined ? mm(activePanel.position - origin)
        : selectedShelf ? mm(nativeShelfY(selectedShelf.yRatio)) : undefined;
  const applyPending = () => {
    if (!pending || !preview?.ok || !apply(makeAction(pending))) return;
    if (pending.kind === 'remove' || pending.kind === 'split' || pending.kind === 'recipe' || pending.kind === 'array') {
      const leaf = displayed.resolved.cells[0];
      select({kind: 'cell', id: leaf?.id ?? 'root'});
    }
    setPending(null);
    setFieldInput(null);
  };
  const changeSelection = (value: Selection) => {
    if (pending) return;
    if (tool === 'align' && value.kind === 'panel' && activePanel && value.id !== activePanel.panel.id) {
      beginPosition({kind:'align',panelId:activePanel.panel.id,referenceId:value.id});
      return;
    }
    select(value);
    setLockDistance(value.kind === 'panel' && context.resolved.panels.some(p => p.panel.id === value.id && p.panel.offsetCm !== undefined));
    setFieldInput(null);
  };
  const display = selected.kind === 'panel' && activePanel ? label(activePanel.panel.axis) :
    selectedShelf ? 'طبقهٔ کمد' : 'دهانه';
  const selectionBounds = activeCell?.bounds ?? reference;
  const projectedWidth = face==='side'?b.depth:stockWidth;
  const projectedHeight = face==='top'?b.depth:stockHeight;
  const projectStock = (stock: typeof displayed.carcass.parts[number]['stock']) => {
    const [x,y,z,X,Y,Z]=stock;
    if(face==='top')return {x,y:projectedHeight-Z,width:X-x,height:Z-z};
    return {x:z,y:projectedHeight-Y,width:Z-z,height:Y-y};
  };
  const profile = entry.box.decor ? 'display' : entry.wall.island?.attached ? 'peninsula' : entry.wall.island ? 'island' : 'display';
  return <div className="ub-workspace" data-pane={pane} aria-label="کارگاه یونیت">
    <div className="ub-workspace-tabs">
      {([['split', 'دو نما'], ['2d', 'نمای روبه‌رو'], ['3d', 'سه‌بعدی']] as const).map(([value, name]) =>
        <button type="button" key={value} className={button} aria-pressed={pane === value} onClick={() => setPane(value)}>{name}</button>)}
      {pane!=='3d'&&<select aria-label="سطح نمای دوبعدی" value={face} onChange={event=>setFace(event.target.value as typeof face)}>
        <option value="front">روبه‌رو</option><option value="top">بالا</option><option value="side">پهلو</option>
      </select>}
      {pane === 'split' && <label className="ub-pane-ratio">عرض نما <input aria-label="نسبت عرض دو نما" type="range" min="30" max="70" value={splitStyle}
        onChange={event => setSplitStyle(+event.target.value)}/></label>}
    </div>
    <div className="ub-workspace-panes" style={{'--plan-width': splitStyle + '%'} as React.CSSProperties}>
      <section className="ub-plan" aria-label="نمای دوبعدی یونیت" data-testid="unit-assembly-plan">
        {face!=='front'?<svg viewBox={[-margin,-margin,projectedWidth+2*margin,projectedHeight+2*margin].join(' ')}
          className="ub-plan-svg" aria-label={face==='top'?'پلان قطعات':'نمای پهلوی قطعات'}>
          <rect width={projectedWidth} height={projectedHeight} className="ub-plan-case"/>
          {displayed.carcass.parts.filter(part=>!part.id.startsWith(unitPartPrefix)&&part.kind!=='fiber').map(part=>
            <rect key={part.id} {...projectStock(part.stock)} className="ub-plan-cell"/>)}
          {displayed.resolved.parts.map(part=>{
            const id=part.id.slice(unitPartPrefix.length).split('/')[0];
            const panel=displayed.resolved.panels.find(p=>p.panel.id===id);
            return <rect key={part.id} {...projectStock(part.stock)} tabIndex={0} role="button" aria-label={panel?label(panel.panel.axis):'قطعه'}
              className={selected.id===id?'ub-plan-panel is-selected':'ub-plan-panel'}
              onClick={()=>changeSelection({kind:'panel',id})}
              onKeyDown={event=>{if(event.key==='Enter')changeSelection({kind:'panel',id});}}/>;
          })}
          <text x={projectedWidth/2} y={projectedHeight+margin*.65} textAnchor="middle"
            style={{fontSize:margin*.52}} className="ub-plan-metric">{mm(projectedWidth)} mm</text>
        </svg>:<svg ref={svg} viewBox={[-margin, -margin, stockWidth + 2 * margin, stockHeight + 2 * margin].join(' ')}
          className="ub-plan-svg" data-tool={tool}
          onPointerDown={event => {
            if (event.button !== 0 || pointer.current) return;
            const point = svgPoint(event);
            if (!point) return;
            if (tool === 'ruler') {setRuler(points => points.length === 1 ? [points[0], point] : [point]);return;}
            if (pending) return;
            const target = (event.target as Element).closest('[data-cell],[data-panel]');
            const cell = target?.getAttribute('data-cell');
            const panelId = target?.getAttribute('data-panel') || undefined;
            if (panelId && tool === 'select') changeSelection({kind:'panel',id:panelId});
            if ((cell && tool === 'draw') || (panelId && tool === 'select')) {
              pointer.current = {id:event.pointerId, cell:cell ?? '', panelId, start:point};
              event.currentTarget.setPointerCapture(event.pointerId);
            }
          }}
          onPointerMove={event => updatePointer(event, false)} onPointerUp={event => updatePointer(event, true)}
          onPointerCancel={() => {pointer.current=null;setDragLine(null);}}>
          <rect width={stockWidth} height={stockHeight} className="ub-plan-case"/>
          {displayed.resolved.cells.map(({id, bounds}) =>
            <rect key={id} data-cell={id} tabIndex={0} role="button" aria-label={`دهانه ${mm(bounds.right - bounds.left)} در ${mm(bounds.top - bounds.bottom)} میلی‌متر`}
              x={bounds.left} y={stockHeight - bounds.top} width={bounds.right - bounds.left} height={bounds.top - bounds.bottom}
              className={selected.kind === 'cell' && selected.id === id ? 'ub-plan-cell is-selected' : 'ub-plan-cell'}
              onClick={() => tool !== 'ruler' && changeSelection({kind: 'cell', id})}
              onKeyDown={event => {if (event.key === 'Enter' || event.key === ' ') {event.preventDefault();changeSelection({kind: 'cell', id});}}} />)}
          {shelves.map(shelf => <line key={shelf.id} x1={reference.left} x2={reference.right}
            y1={stockHeight - nativeShelfY(shelf.yRatio)} y2={stockHeight - nativeShelfY(shelf.yRatio)}
            className={selectedShelf?.id === shelf.id ? 'ub-plan-native is-selected' : 'ub-plan-native'} tabIndex={0} role="button" aria-label="انتخاب طبقه کمد"
            onClick={() => tool === 'select' && changeSelection({kind: 'shelf', id: shelf.id})}
            onKeyDown={event => {if (event.key === 'Enter') changeSelection({kind: 'shelf', id: shelf.id});}}/>)}
          {displayed.resolved.panels.map(({panel, bounds, position: p}) => {
            const t = unitPanelThickness(panel), horizontal = panel.axis === 'horizontal';
            return <rect key={panel.id} data-panel={panel.id} role="button" tabIndex={0} aria-label={label(panel.axis)}
              x={horizontal ? bounds.left : p - t / 2} y={stockHeight - (horizontal ? p + t / 2 : bounds.top)}
              width={horizontal ? bounds.right - bounds.left : t} height={horizontal ? t : bounds.top - bounds.bottom}
              className={selected.kind === 'panel' && selected.id === panel.id ? 'ub-plan-panel is-selected' : 'ub-plan-panel'}
              style={panel.finish && selected.id!==panel.id ? {fill:CABINET_FINISHES[panel.finish]?.hex} : undefined}
              onClick={() => (tool === 'select' || tool === 'align') && changeSelection({kind: 'panel', id: panel.id})}
              onKeyDown={event => {if(event.key === 'Enter') changeSelection({kind: 'panel', id: panel.id});}}/>;
          })}
          {dragLine && <line className="ub-plan-guide" x1={dragLine[0].x} y1={stockHeight - dragLine[0].y}
            x2={dragLine[1].x} y2={stockHeight - dragLine[1].y}/>}
          {ruler.length === 2 && <line className="ub-plan-guide" x1={ruler[0].x} y1={stockHeight - ruler[0].y}
            x2={ruler[1].x} y2={stockHeight - ruler[1].y}/>}
          <text x={stockWidth / 2} y={stockHeight + margin * .65} textAnchor="middle"
            style={{fontSize: margin * .52}} className="ub-plan-metric">{mm(stockWidth)} mm</text>
        </svg>}
        {pane !== '2d' && <button className="ub-expand" aria-label="بزرگ کردن نمای دوبعدی" onClick={() => setPane('2d')}><Maximize2 size={16}/></button>}
      </section>
      <section className="ub-orbit" aria-label="نمای سه‌بعدی یونیت">
        {render3D(previewProject, activePanel?.panel.id, selectedShelf?.id, pending?.kind==='front', (panelId, shelfId) => {
          if (panelId && context.resolved.panels.some(p => p.panel.id === panelId)) changeSelection({kind: 'panel', id: panelId});
          else if (shelfId && shelves.some(s => s.id === shelfId)) changeSelection({kind: 'shelf', id: shelfId});
        })}
        {pane !== '3d' && <button className="ub-expand" aria-label="بزرگ کردن نمای سه‌بعدی" onClick={() => setPane('3d')}><Maximize2 size={16}/></button>}
      </section>
    </div>
    <div className="ub-inspector">
      <strong>{display}</strong>
      {activeCell && <span dir="ltr">{mm(selectionBounds.right - selectionBounds.left)} × {mm(selectionBounds.top - selectionBounds.bottom)} mm</span>}
      {axis && (activePanel || pending?.kind === 'split') || editableNativeShelf ? <label>فاصله از {axis === 'vertical' ? 'چپ' : 'پایین'}
        <input type="number" aria-label="موقعیت قطعه به میلی‌متر" value={fieldInput ?? field ?? ''} onChange={event => {
          const input = event.target.value;
          setFieldInput(input);
          if (!input || !Number.isFinite(+input)) return;
          const heightCm = +input / 10;
          if (editableNativeShelf && selectedShelf) setPending({kind: 'wardrobe-shelf', shelfId: selectedShelf.id, heightCm});
          else if (origin !== undefined && limit !== undefined && limit > origin) {
            const ratio = heightCm / (limit - origin);
            if (pending?.kind === 'split') setPending({...pending, ratio});
            else if (activePanel) setPending({kind: 'move', panelId: activePanel.panel.id, ratio, offsetCm: lockDistance ? heightCm : undefined});
          }
        }}/><span>mm</span></label> : null}
      {activePanel && <><span>{mm(unitPanelThickness(activePanel.panel))} میلی‌متر</span>
        <label>عقب‌نشینی <input type="number" min={0} aria-label="عقب‌نشینی صفحه به میلی‌متر"
          value={mm(pending?.kind==='depth'?pending.setbackCm:activePanel.panel.frontSetbackCm??0)}
          onChange={event=>setPending({kind:'depth',panelId:activePanel.panel.id,setbackCm:+event.target.value/10})}/> mm</label>
        <label>متریال <select aria-label="متریال قطعه"
          value={(pending?.kind==='finish'?pending.finish:activePanel.panel.finish)??''}
          onChange={event=>beginPosition({kind:'finish',panelId:activePanel.panel.id,finish:(event.target.value||undefined) as CabinetFinishId|undefined})}>
          <option value="">متریال بدنه</option>
          {[...new Set([...(activePanel.panel.finish?[activePanel.panel.finish]:[]),...CABINET_FINISH_ORDER])].map(id=>
            <option key={id} value={id}>{CABINET_FINISHES[id].label}</option>)}
        </select></label>
        <label><input type="checkbox" checked={lockDistance} onChange={event=>{
          const lock=event.target.checked;
          const start=activePanel.panel.axis==='horizontal'?activePanel.bounds.bottom:activePanel.bounds.left;
          const end=activePanel.panel.axis==='horizontal'?activePanel.bounds.top:activePanel.bounds.right;
          const offset=pending?.kind==='move'?(pending.offsetCm??pending.ratio*(end-start)):activePanel.position-start;
          setLockDistance(lock);
          beginPosition({kind:'move',panelId:activePanel.panel.id,ratio:offset/(end-start),offsetCm:lock?offset:undefined});
        }}/> قفل فاصله</label></>}
      {tool === 'align' && !pending && <span>صفحهٔ دوم را برای هم‌راستا کردن بزنید</span>}
      {pending?.kind==='array'&&<label>تعداد قطعات
        <input type="number" aria-label="تعداد قطعات تکثیر" min={2} max={12} value={copies}
          onChange={event=>{setCopies(+event.target.value);setPending({...pending,count:+event.target.value});}}/>
      </label>}
      {tool === 'draw' && !pending && <span>برای رسم صفحه داخل دهانه بکشید</span>}
      {tool === 'ruler' && <span>{ruler.length === 2 ? `${mm(Math.hypot(ruler[1].x - ruler[0].x, ruler[1].y - ruler[0].y))} میلی‌متر` : 'دو نقطه را انتخاب کنید'}</span>}
      {pending && <>
        <button className={button} onClick={() => {setPending(null);setFieldInput(null);}}><X size={16}/> لغو</button>
        <button className={button + ' ub-primary'} disabled={!preview?.ok} onClick={applyPending}><Check size={16}/> اعمال قطعه</button>
        {preview && !preview.ok && <span className="ub-assembly-error" role="alert">{preview.message}</span>}
      </>}
    </div>
    <div className="ub-build-tools" role="toolbar" aria-label="ابزار ساخت یونیت">
      <button className={button} aria-pressed={tool === 'select'} disabled={!!pending} onClick={() => setTool('select')}><MousePointer2 size={16}/> انتخاب</button>
      <button className={button} aria-pressed={tool === 'draw'} disabled={!!pending} onClick={() => {setTool('draw');setFace('front');}}><PanelsTopLeft size={16}/> رسم صفحه</button>
      <button className={button} disabled={!!pending || !context.resolved.cells.length} onClick={() => newPanel('horizontal')}><Minus size={16}/> طبقه</button>
      <button className={button} disabled={!!pending || !context.resolved.cells.length} onClick={() => newPanel('vertical')}><Columns2 size={16}/> تقسیم عمودی</button>
      <select aria-label="ضخامت و ساخت صفحه" value={assembly} disabled={!!pending} onChange={e => setAssembly(e.target.value as UnitPanel['build'])}>
        <option value="board">MDF ۱۶ میلی‌متر</option><option value="doubled">دوبل ۳۲ میلی‌متر</option><option value="boxed">باکسی ۵۰ میلی‌متر</option>
      </select>
      <button className={button} disabled={!!pending || !!entry.box.unitCompositions?.some(c=>c.unitId===context.carcass.unit.id&&c.layout.split)} onClick={() => beginPosition({kind:'recipe',profile})}><Plus size={16}/> نمونهٔ چیدمان</button>
      <button className={button} disabled={!!pending || !activeCell} onClick={() => {
        if(activeCell)beginPosition({kind:'array',cell:activeCell.id,axis:'horizontal',count:copies,build:assembly});
      }}><Copy size={16}/> تکثیر طبقه</button>
      <button className={button} aria-pressed={tool === 'align'} disabled={!!pending || !activePanel} onClick={() => setTool('align')}><AlignHorizontalSpaceAround size={16}/> هم‌راستا</button>
      <button className={button} disabled={!!pending||!context.layout.split} onClick={()=>beginPosition({kind:'mirror'})}>
        <FlipHorizontal size={16}/> قرینهٔ دهانه</button>
      <button className={button} aria-pressed={tool === 'ruler'} disabled={!!pending} onClick={() => {setTool('ruler');setFace('front');setRuler([]);}}><Ruler size={16}/> خط‌کش</button>
      {!b.decor&&!b.wardrobePlan&&<label className="ub-front-choice"><DoorClosed size={16}/><select aria-label="نمای یونیت" disabled={!!pending} value="" onChange={event=>{
        const orientation=event.target.value as 'vertical'|'horizontal';
        if(orientation)beginPosition({kind:'front',orientation});
      }}><option value="">نمای یونیت</option><option value="vertical">در لولایی</option>
        <option value="horizontal">{b.type==='wall'||b.type==='wall-deep'?'در جکی':'کشو'}</option></select></label>}
      {b.decor&&<button className={button} disabled={!!pending} aria-pressed={b.decor.light} onClick={()=>beginPosition({kind:'light',enabled:!b.decor?.light})}>
        <Lightbulb size={16}/> نور داخل دکور</button>}
      <button className={button} disabled={!!pending || !activePanel} onClick={() => {
        if (activePanel) beginPosition({kind: 'remove', panelId: activePanel.panel.id});
      }}><Trash2 size={16}/> حذف صفحه</button>
    </div>
  </div>;
}
