import { CABINET_BOARD_CM as BOARD } from './constants';
import type { CabinetFinishId } from './types';
import type { CarcassPart, StockCuboid } from './carcassParts';

/** Local cabinet space in cm, anchored to the clear faces of a real carcass. */
export interface UnitOpening { left: number; right: number; bottom: number; top: number; back: number; front: number }
export interface UnitCell { split?: UnitPanel }
export interface UnitPanel {
  id: string;
  axis: 'horizontal' | 'vertical';
  ratio: number;
  /** Optional fixed distance from the host face, in cm. */
  offsetCm?: number;
  finish?: CabinetFinishId;
  /** Front setback measured from the carcass opening. */
  frontSetbackCm?: number;
  build: 'board' | 'doubled' | 'boxed';
  lower: UnitCell;
  upper: UnitCell;
}
export interface UnitComposition { unitId: string; layout: UnitCell }
export interface PositionedCell { id: string; bounds: UnitOpening }
export interface PositionedPanel { cell: string; bounds: UnitOpening; panel: UnitPanel; position: number }

export const unitPanelThickness = (panel: Pick<UnitPanel, 'build'>) => panel.build === 'boxed' ? 5 : panel.build === 'doubled' ? 2 * BOARD : BOARD;
export const evenlySpacedPanels = (count: number) => Array.from({length: count}, (_, index) => (index + 1) / (count + 1));
export const unitPartPrefix = 'assembly:';

export function splitUnitCell(id: string, axis: UnitPanel['axis'], ratio = .5, build: UnitPanel['build'] = 'board',
  lower: UnitCell = {}, upper: UnitCell = {}): UnitCell {
  return {split: {id, axis, ratio, build, lower, upper}};
}

export function resolveUnitComposition(layout: UnitCell, opening: UnitOpening) {
  const cells: PositionedCell[] = [];
  const panels: PositionedPanel[] = [];
  const parts: CarcassPart[] = [];
  const panelIds = new Set<string>();

  function resolve(cell: UnitCell, bounds: UnitOpening, id: string): boolean {
    const panel = cell.split;
    if (!panel) {
      cells.push({id, bounds});
      return true;
    }
    if (!panel.id || panelIds.has(panel.id) || !Number.isFinite(panel.ratio) || panel.ratio <= 0 || panel.ratio >= 1) return false;
    const {left, right, bottom, top, back} = bounds;
    const front = bounds.front - (panel.frontSetbackCm ?? 0);
    if(!Number.isFinite(front)||front>bounds.front)return false;
    const horizontal = panel.axis === 'horizontal';
    const start = horizontal ? bottom : left;
    const end = horizontal ? top : right;
    const thickness = unitPanelThickness(panel);
    const position = start + (panel.offsetCm ?? (end - start) * panel.ratio);
    if (!Number.isFinite(position)) return false;
    const lo = position - thickness / 2, hi = position + thickness / 2;
    if (lo < start + 5 || hi > end - 5 || right - left < 10 || top - bottom < 10 || front - back < 8) return false;

    panelIds.add(panel.id);
    panels.push({cell: id, bounds, panel, position});
    const stock: StockCuboid = horizontal
      ? [left, lo, back, right, hi, front]
      : [lo, bottom, back, hi, top, front];
    const add = (suffix: string, blank: StockCuboid, kind: CarcassPart['kind']) => {
      parts.push({id: unitPartPrefix + panel.id + suffix, kind, stock: blank, solids: [blank], grooves: [], finish: panel.finish});
    };
    const kind = horizontal ? 'shelf' : 'side-left';
    if (panel.build === 'board') add('', stock, kind);
    else if (panel.build === 'doubled') {
      const [x, y, z, X, Y, Z] = stock;
      add('/skin-a', horizontal ? [x, y, z, X, position, Z] : [x, y, z, position, Y, Z], kind);
      add('/skin-b', horizontal ? [x, position, z, X, Y, Z] : [position, y, z, X, Y, Z], kind);
    } else {
      const [x, y, z, X, Y, Z] = stock;
      // A 50 mm panel is assembled from separate stock with a clear inner cavity.
      if (horizontal) {
        add('/skin-a', [x, y, z, X, y + BOARD, Z], kind);
        add('/skin-b', [x, Y - BOARD, z, X, Y, Z], kind);
        add('/front', [x, y + BOARD, Z - BOARD, X, Y - BOARD, Z], 'trim-front');
        add('/back', [x, y + BOARD, z, X, Y - BOARD, z + BOARD], 'trim-front');
      } else {
        add('/skin-a', [x, y, z, x + BOARD, Y, Z], kind);
        add('/skin-b', [X - BOARD, y, z, X, Y, Z], kind);
        add('/front', [x + BOARD, y, Z - BOARD, X - BOARD, Y, Z], 'trim-front');
        add('/back', [x + BOARD, y, z, X - BOARD, Y, z + BOARD], 'trim-front');
      }
    }
    return horizontal
      ? resolve(panel.lower, {...bounds, top: lo}, id + '/a') && resolve(panel.upper, {...bounds, bottom: hi}, id + '/b')
      : resolve(panel.lower, {...bounds, right: lo}, id + '/a') && resolve(panel.upper, {...bounds, left: hi}, id + '/b');
  }

  return resolve(layout, opening, 'root')
    ? {ok: true as const, cells, panels, parts}
    : {ok: false as const, cells: [], panels: [], parts: []};
}

/** Equal spacing is calculated from clear opening and actual board thickness. */
export function unitPanelArray(opening: UnitOpening, axis: UnitPanel['axis'], count: number, build: UnitPanel['build'],
  id: (index: number) => string): UnitCell {
  const bottom = axis === 'horizontal' ? opening.bottom : opening.left;
  const top = axis === 'horizontal' ? opening.top : opening.right;
  const thickness = unitPanelThickness({build});
  const clear = (top - bottom - count * thickness) / (count + 1);
  const stack = (index: number, start: number): UnitCell => {
    if (index >= count || clear <= 0) return {};
    const position = bottom + clear * (index + 1) + thickness * (index + .5);
    return splitUnitCell(id(index), axis, (position - start) / (top - start), build, {}, stack(index + 1, position + thickness / 2));
  };
  return stack(0, bottom);
}

/** Recipe ratios are fitted to the current cabinet's usable faces by the same
 * resolver as a manually drawn split. */
export function openUnitRecipe(profile: 'display' | 'island' | 'peninsula', opening: UnitOpening, glazed = false): UnitCell {
  const width = opening.right - opening.left, height = opening.top - opening.bottom;
  const horizontal = splitUnitCell('shelf', 'horizontal', profile === 'display' ? .4 : .52,
    width >= 42 && !glazed ? 'boxed' : 'board');
  const nested = profile === 'display' && !glazed && width >= 52 && height >= 55
    ? splitUnitCell('shelf', 'horizontal', .4, 'boxed', {}, splitUnitCell('divider', 'vertical', .57))
    : profile === 'island' && width >= 66 && height >= 49
      ? splitUnitCell('divider', 'vertical', .61, 'board', horizontal)
      : profile === 'peninsula' && height >= 45
        ? splitUnitCell('shelf', 'horizontal', .38, 'boxed', {}, splitUnitCell('upper-shelf', 'horizontal', .55))
        : horizontal;
  if (resolveUnitComposition(nested, opening).ok) return nested;
  return resolveUnitComposition(horizontal, opening).ok ? horizontal : {};
}
