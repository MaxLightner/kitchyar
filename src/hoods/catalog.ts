import type { ApplianceFinish } from '../three/models/laundry/buildWashingMachine';

export type ApplianceCategory = 'hood' | 'fridge' | 'cooktop' | 'sink' | 'laundry';

export type HoodModelId =
  | 'curved-black'
  | 'curved-steel'
  | 'tbox-steel'
  | 'angled-dual-black'
  | 'pyramid-black'
  | 'framed-rounded-black';

export type FridgeModelId =
  | 'fridge-sbs-homebar'
  | 'fridge-twin-steel'
  | 'fridge-combi-white'
  | 'fridge-instaview-black'
  | 'fridge-topfreezer-steel'
  | 'fridge-french-4drawer';

export type CooktopModelId =
  | 'hob-glass-5'
  | 'hob-steel-5-right'
  | 'hob-steel-5-center'
  | 'hob-steel-3'
  | 'hob-domino-2'
  | 'hob-ceramic-4'
  | 'hob-induction-4';

export type SinkModelId =
  | 'sink-double-flat-chrome'
  | 'sink-single-granite-black'
  | 'sink-double-ribbed-steel'
  | 'sink-single-deep-steel'
  | 'sink-workstation-dual-tap'
  | 'sink-workstation-gunmetal'
  | 'sink-single-fan-steel'
  | 'sink-double-grid-steel'
  | 'sink-corner-v-steel'
  | 'sink-corner-l-steel'
  | 'sink-corner-granite-brown';

export type LaundryModelId =
  | 'washer-frontload'
  | 'dishwasher-freestanding';

export type ApplianceModelId =
  | HoodModelId
  | FridgeModelId
  | CooktopModelId
  | SinkModelId
  | LaundryModelId;

export interface ApplianceCatalogItem {
  id: ApplianceModelId;
  category: ApplianceCategory;
  titleFa: string;
  subtitleFa: string;
  initialCameraPos: readonly [number, number, number];
  cameraTarget: readonly [number, number, number];
  supportsIgnition?: boolean;
  ignitionKind?: 'gas' | 'radiant';
  supportsFinishPicker?: boolean;
  defaultFinish?: ApplianceFinish;
}

export type HoodCatalogItem = ApplianceCatalogItem;

export const APPLIANCE_CATALOG: readonly ApplianceCatalogItem[] = [
  // --- 6 Kitchen Hoods ---
  {
    id: 'curved-black',
    category: 'hood',
    titleFa: 'هود شومینه‌ای شیشه منحنی مشکی',
    subtitleFa: 'دودکش مکعبی مشکی · شیشه سکوریت خم مشکی · دو فیلتر آلومینیومی',
    initialCameraPos: [1.05, -0.18, 1.95],
    cameraTarget: [0, 0.1, 0],
  },
  {
    id: 'curved-steel',
    category: 'hood',
    titleFa: 'هود شومینه‌ای شیشه منحنی استیل',
    subtitleFa: 'دودکش نیم‌استوانه استیل · شیشه خم شفاف · نمایشگر دیجیتال آبی',
    initialCameraPos: [0.45, -0.14, 2.08],
    cameraTarget: [0, 0.12, 0],
  },
  {
    id: 'tbox-steel',
    category: 'hood',
    titleFa: 'هود شومینه‌ای تی‌شکل استیل',
    subtitleFa: 'بدنه استیل فلت · نوار شیشه‌ای مشکی جلو · سه فیلتر آلومینیومی',
    initialCameraPos: [-1.15, -0.28, 1.95],
    cameraTarget: [0, 0.1, 0],
  },
  {
    id: 'angled-dual-black',
    category: 'hood',
    titleFa: 'هود شیشه‌ای مورب دوپله مشکی',
    subtitleFa: 'پنل لمسی بالا · درب شیشه‌ای بزرگ پایین · دودکش مشکی شیاردار',
    initialCameraPos: [1.45, -0.18, 1.75],
    cameraTarget: [0, 0.08, -0.02],
  },
  {
    id: 'pyramid-black',
    category: 'hood',
    titleFa: 'هود شومینه‌ای هرمی مشکی مات',
    subtitleFa: 'کاپوت هرمی مشکی مات · کلیدهای فشاری جلو · فیلتر آلومینیومی',
    initialCameraPos: [0.85, -0.22, 2.05],
    cameraTarget: [0, 0.1, 0],
  },
  {
    id: 'framed-rounded-black',
    category: 'hood',
    titleFa: 'هود مورب قاب‌دار گوشه‌گرد مشکی',
    subtitleFa: 'قاب گوشه‌گرد مشکی مات · درب شناور مکش پیرامونی · دودکش مشکی',
    initialCameraPos: [-1.42, -0.06, 1.78],
    cameraTarget: [0, 0.08, -0.02],
  },

  // --- 6 Refrigerators ---
  {
    id: 'fridge-sbs-homebar',
    category: 'fridge',
    titleFa: 'یخچال ساید بای ساید هوم‌باردار استیل تیره',
    subtitleFa: 'دستگیره‌های خم استیل · آبسردکن و یخ‌ساز دیجیتال · درب هوم‌بار',
    initialCameraPos: [-1.65, 0.12, 3.45],
    cameraTarget: [0, 0.0, 0],
  },
  {
    id: 'fridge-twin-steel',
    category: 'fridge',
    titleFa: 'یخچال و فریزر دوقلو استیل',
    subtitleFa: 'دو نمایشگر دیجیتال عمودی · دستگیره لوله‌ای مرکزی · آبریز روی درب',
    initialCameraPos: [0.85, 0.08, 3.65],
    cameraTarget: [0, 0.0, 0],
  },
  {
    id: 'fridge-combi-white',
    category: 'fridge',
    titleFa: 'یخچال کمبی فریزر پایین سفید',
    subtitleFa: 'دو درب بالا و پایین · دستگیره عمودی کناری · آبسردکن و پنل دیجیتال',
    initialCameraPos: [-1.55, 0.14, 3.45],
    cameraTarget: [0, 0.0, 0],
  },
  {
    id: 'fridge-instaview-black',
    category: 'fridge',
    titleFa: 'یخچال ساید چهاردر اینستاویو مشکی مات',
    subtitleFa: 'پنل شیشه‌ای اینستاویو با قفسه داخلی نورپردازی‌شده · آبسردکن چهاردر',
    initialCameraPos: [0.95, 0.08, 3.62],
    cameraTarget: [0, 0.0, 0],
  },
  {
    id: 'fridge-topfreezer-steel',
    category: 'fridge',
    titleFa: 'یخچال فریزر بالا استیل',
    subtitleFa: 'فریزر بالا با نوار کنترل افقی · دستگیره مخفی کناری · آبسردکن مرکزی',
    initialCameraPos: [-1.15, 0.1, 3.52],
    cameraTarget: [0, 0.0, 0],
  },
  {
    id: 'fridge-french-4drawer',
    category: 'fridge',
    titleFa: 'یخچال فرنچ دور چهار تکه استیل',
    subtitleFa: 'دو درب فرانسوی بالا · کشوی میانی با جزئیات مسی · کشوی عمیق فریزر',
    initialCameraPos: [0.95, 0.08, 3.62],
    cameraTarget: [0, 0.0, 0],
  },

  // --- 7 Cooktops & Hobs ---
  {
    id: 'hob-glass-5',
    category: 'cooktop',
    titleFa: 'اجاق گاز صفحه‌ای ۵ شعله شیشه‌ای مشکی',
    subtitleFa: 'شیشه سکوریت مشکی · سرشعله پلوپز وسط · ۵ ولوم جلو با خطوط راهنما',
    initialCameraPos: [0.15, 1.48, 1.38],
    cameraTarget: [0, 0.02, 0.04],
    supportsIgnition: true,
    ignitionKind: 'gas',
  },
  {
    id: 'hob-steel-5-right',
    category: 'cooktop',
    titleFa: 'اجاق گاز صفحه‌ای ۵ شعله استیل پلوپز کنار',
    subtitleFa: 'سینی استیل ضدزنگ · ۳ شبکه چدنی یکپارچه · پلوپز سه‌حلقه سمت راست',
    initialCameraPos: [0.18, 1.5, 1.36],
    cameraTarget: [0, 0.02, 0.04],
    supportsIgnition: true,
    ignitionKind: 'gas',
  },
  {
    id: 'hob-steel-5-center',
    category: 'cooktop',
    titleFa: 'اجاق گاز صفحه‌ای ۵ شعله استیل پلوپز وسط',
    subtitleFa: 'سینی استیل برس‌خورده · پلوپز دوحلقه مرکزی · ۵ ولوم روی پنل شیب‌دار',
    initialCameraPos: [-0.48, 1.32, 1.42],
    cameraTarget: [0, 0.02, 0.02],
    supportsIgnition: true,
    ignitionKind: 'gas',
  },
  {
    id: 'hob-steel-3',
    category: 'cooktop',
    titleFa: 'اجاق گاز صفحه‌ای ۳ شعله استیل',
    subtitleFa: 'سینی استیل کامپکت · دو شعله چپ و یک پلوپز راست · ۳ ولوم جلو',
    initialCameraPos: [0.16, 1.44, 1.24],
    cameraTarget: [0, 0.02, 0.04],
    supportsIgnition: true,
    ignitionKind: 'gas',
  },
  {
    id: 'hob-domino-2',
    category: 'cooktop',
    titleFa: 'اجاق گاز صفحه‌ای ۲ شعله شیشه‌ای دومینو',
    subtitleFa: 'طراحی عمودی دو شعله · شیشه سکوریت مشکی · ۲ ولوم جلو',
    initialCameraPos: [0.42, 1.36, 1.26],
    cameraTarget: [0, 0.02, 0.02],
    supportsIgnition: true,
    ignitionKind: 'gas',
  },
  {
    id: 'hob-ceramic-4',
    category: 'cooktop',
    titleFa: 'اجاق برقی سرامیکی لمسی ۴ شعله مشکی',
    subtitleFa: 'صفحه سرامیکی بدون فریم · زون دوحلقه و بریج · پنل کنترل لمسی',
    initialCameraPos: [-0.36, 1.36, 1.38],
    cameraTarget: [0, 0.01, 0.03],
    supportsIgnition: true,
    ignitionKind: 'radiant',
  },
  {
    id: 'hob-induction-4',
    category: 'cooktop',
    titleFa: 'اجاق القایی شیشه‌ای ۴ شعله دایره‌ای',
    subtitleFa: 'شیشه مشکی براق · ۴ ناحیه پخت دایره‌ای هم‌مرکز · کنترل لمسی جلو',
    initialCameraPos: [0.34, 1.38, 1.38],
    cameraTarget: [0, 0.01, 0.03],
    supportsIgnition: true,
    ignitionKind: 'radiant',
  },

  // --- 11 Kitchen Sinks ---
  {
    id: 'sink-double-flat-chrome',
    category: 'sink',
    titleFa: 'سینک دولگن عمیق سینی فلت با شیر کروم',
    subtitleFa: 'استیل برس‌خورده عمیق · زیراب مربع · عایق مشکی زیرین و شیر شاوری قوسی',
    initialCameraPos: [-0.62, 1.25, 1.45],
    cameraTarget: [0, -0.02, 0],
  },
  {
    id: 'sink-single-granite-black',
    category: 'sink',
    titleFa: 'سینک گرانیتی تک‌لگن مشکی مات',
    subtitleFa: 'گرانیت مشکی مات یک‌تکه · شیر اهرمی L مشکی · سرریز دایره‌ای کروم',
    initialCameraPos: [-0.46, 1.24, 1.46],
    cameraTarget: [0, 0.03, 0],
  },
  {
    id: 'sink-double-ribbed-steel',
    category: 'sink',
    titleFa: 'سینک دولگن استیل سینی خط‌دار چپ',
    subtitleFa: 'دو لگن گوشه‌گرد · سینی شیاردار چپ · شیر قوسی استیل برس‌خورده',
    initialCameraPos: [0.35, 1.38, 1.5],
    cameraTarget: [0, 0.0, 0],
  },
  {
    id: 'sink-single-deep-steel',
    category: 'sink',
    titleFa: 'سینک تک‌لگن عمیق استیل با شیر قوسی',
    subtitleFa: 'لگن عمیق دست‌ساز استیل · سرریز مستطیلی کناری · شیر قوسی استیل',
    initialCameraPos: [0.42, 1.18, 1.38],
    cameraTarget: [0, -0.01, 0],
  },
  {
    id: 'sink-workstation-dual-tap',
    category: 'sink',
    titleFa: 'سینک ورک‌استیشن هوشمند دو شیر آب',
    subtitleFa: 'شیر اصلی + شیر تصفیه + لیوان‌شور · سبد سوراخ‌دار و رول خشک‌کن استیل',
    initialCameraPos: [-0.55, 1.24, 1.42],
    cameraTarget: [0, 0.0, 0],
  },
  {
    id: 'sink-workstation-gunmetal',
    category: 'sink',
    titleFa: 'سینک ورک‌استیشن آبشاری دودی مات',
    subtitleFa: 'بدنه نانو دودی · خروجی آبشار خطی · سبد آبکش و تخته برش کشویی',
    initialCameraPos: [0.22, 1.32, 1.36],
    cameraTarget: [0, 0.0, 0],
  },
  {
    id: 'sink-single-fan-steel',
    category: 'sink',
    titleFa: 'سینک تک‌لگن استیل کلاسیک سینی بادبزنی',
    subtitleFa: 'قاب لبه گرد کلاسیک · سینی شیار بادبزنی راست · شیر قوسی استیل',
    initialCameraPos: [0.38, 1.28, 1.38],
    cameraTarget: [0, 0.0, 0],
  },
  {
    id: 'sink-double-grid-steel',
    category: 'sink',
    titleFa: 'سینک دولگن استیل سینی شش‌خانه',
    subtitleFa: 'دو لگن گوشه‌گرد · سینی شش‌پنلی راست · شیر L استیل برس‌خورده',
    initialCameraPos: [-0.42, 1.38, 1.5],
    cameraTarget: [0, 0.0, 0],
  },
  {
    id: 'sink-corner-v-steel',
    category: 'sink',
    titleFa: 'سینک کنج دولگن متقارن استیل',
    subtitleFa: 'طراحی زاویه‌دار کنج · دو لگن قرینه · شیر قوسی استیل و سینی V میانی',
    initialCameraPos: [0.28, 1.42, 1.38],
    cameraTarget: [0, 0.02, 0],
  },
  {
    id: 'sink-corner-l-steel',
    category: 'sink',
    titleFa: 'سینک کنج دولگن L استیل با سینی راست',
    subtitleFa: 'چیدمان زاویه‌دار L · دو لگن گوشه‌گرد · شیر L استیل و سینی مورب راست',
    initialCameraPos: [0.36, 1.42, 1.4],
    cameraTarget: [0, 0.02, 0],
  },
  {
    id: 'sink-corner-granite-brown',
    category: 'sink',
    titleFa: 'سینک کنج گرانیتی دولگن قهوه‌ای',
    subtitleFa: 'گرانیت قهوه‌ای تیره · لگن پخ‌دار کنج · سینی L فلت و شیر هم‌رنگ',
    initialCameraPos: [-0.42, 1.32, 1.38],
    cameraTarget: [0, -0.02, 0.04],
  },

  // --- 2 Finish-Switchable Laundry & Dishwashing Appliances ---
  {
    id: 'washer-frontload',
    category: 'laundry',
    titleFa: 'ماشین لباسشویی درب از جلو دیجیتال',
    subtitleFa: 'دیگ استیل مشبک با درب شیشه‌ای دودی · ولوم چرخشی و پنل لمسی · بدنه سه‌رنگ',
    initialCameraPos: [-1.12, 0.24, 2.72],
    cameraTarget: [0, 0, 0],
    supportsFinishPicker: true,
    defaultFinish: 'silver',
  },
  {
    id: 'dishwasher-freestanding',
    category: 'laundry',
    titleFa: 'ماشین ظرفشویی مبله دیجیتال',
    subtitleFa: 'دستگیره مخفی پاکتی · نوار کنترل لمسی بالا · قابل تغییر در سه رنگ بدنه',
    initialCameraPos: [1.05, 0.22, 2.72],
    cameraTarget: [0, 0, 0],
    supportsFinishPicker: true,
    defaultFinish: 'silver',
  },
] as const;

export const HOOD_CATALOG = APPLIANCE_CATALOG;

export const APPLIANCE_SECTIONS: readonly {
  category: ApplianceCategory;
  headingFa: string;
}[] = [
  { category: 'hood', headingFa: 'هودهای آشپزخانه' },
  { category: 'fridge', headingFa: 'یخچال و فریزرها' },
  { category: 'cooktop', headingFa: 'اجاق گازها و صفحات پخت' },
  { category: 'sink', headingFa: 'سینک‌های ظرفشویی' },
  { category: 'laundry', headingFa: 'ماشین لباسشویی و ظرفشویی' },
];

export function getApplianceById(
  id: ApplianceModelId,
): ApplianceCatalogItem | undefined {
  return APPLIANCE_CATALOG.find((item) => item.id === id);
}

export const getHoodById = getApplianceById;

export function validateApplianceCatalog(
  items: readonly ApplianceCatalogItem[],
): boolean {
  if (items.length !== 32) return false;
  const seenIds = new Set<string>();
  let hoods = 0;
  let fridges = 0;
  let cooktops = 0;
  let sinks = 0;
  let laundry = 0;
  for (const item of items) {
    if (!item.id || !item.titleFa.trim() || !item.subtitleFa.trim()) {
      return false;
    }
    if (seenIds.has(item.id)) {
      return false;
    }
    seenIds.add(item.id);
    if (item.category === 'hood') hoods += 1;
    else if (item.category === 'fridge') fridges += 1;
    else if (item.category === 'cooktop') {
      cooktops += 1;
      if (!item.supportsIgnition || !item.ignitionKind) return false;
    } else if (item.category === 'sink') sinks += 1;
    else if (item.category === 'laundry') {
      laundry += 1;
      if (!item.supportsFinishPicker || !item.defaultFinish) return false;
    }
  }
  return hoods === 6 && fridges === 6 && cooktops === 7 && sinks === 11 && laundry === 2;
}

export const validateHoodCatalog = validateApplianceCatalog;
