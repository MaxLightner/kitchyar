import { APPLIANCE_CONFIGS, CABINET_BOARD_CM } from './constants';
import type { ApplianceItem, CabinetBox } from './types';

export const isBuiltIn = (kind:string) => kind==='builtin-oven'||kind==='microwave';
export const isUpper = (box:CabinetBox) => box.type==='wall'||box.type==='wall-deep';
/** Nominal installation envelope, not a manufacturer's certified cutout.
 * The 60 cm appliance front overlays a 56.8 cm housing opening. */
export function builtinInstallation(box:CabinetBox,app:Pick<ApplianceItem,'kind'|'elevY'|'width'>){
  const cfg=APPLIANCE_CONFIGS[app.kind],t=CABINET_BOARD_CM;
  const bottom=box.elevY+box.plinth,top=box.elevY+box.height-box.countertopCm;
  const height=cfg.heightCm??60;
  const min=bottom+t, max=top-height-4;
  const elevation=box.type==='base'?min:isUpper(box)?(app.elevY??min):(app.elevY??(app.kind==='microwave'?110:82));
  return {elevation,height,low:elevation-bottom,high:elevation-bottom+height,
    nicheWidth:app.width-2*t,depth:cfg.depth,
    fits:box.depth>=cfg.depth+2&&min<=max+.05&&elevation>=min-.05&&elevation<=max+.05};
}
