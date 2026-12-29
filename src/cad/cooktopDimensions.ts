import type { CooktopModel } from './types';

/** Catalogue nominal sizes (cm) used for placement, not mesh bounding-box guesses. */
export const COOKTOP_WIDTH_CM: Record<CooktopModel,number>={
 'hob-domino-2':30,'hob-steel-3':60,'hob-ceramic-4':60,'hob-induction-4':60,
 'hob-glass-5':90,'hob-steel-5-right':90,'hob-steel-5-center':90,
};
export function cooktopForWidth(width:number):CooktopModel{
 return width<=35?'hob-domino-2':width<=60?'hob-steel-3':'hob-glass-5';
}
/** Explicit model wins when an older saved scene still reserves the wrong width.
 * Nonstandard but compatible 35/75/80cm variants are allowed. */
export function cooktopPhysicalWidth(model:CooktopModel|undefined,reserved:number):number{
 if(!model)return reserved;
 const nominal=COOKTOP_WIDTH_CM[model];
 if(nominal===30&&reserved>=30&&reserved<=35)return reserved;
 if(nominal===90&&reserved>=75&&reserved<=90)return reserved;
 return nominal;
}
