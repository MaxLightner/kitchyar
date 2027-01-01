
/** Offline Iranian market baseline. These are budgeting estimates, not live supplier quotations.
 * Sources record what was observed; a model/size without a matching SKU is explicitly estimated.
 * All monetary values are TOMAN and use the price item's existing unit.
 */
import {catalogMdfMaterial} from './catalogMdf';
export const MARKET_DATE='2027-01-01';
export const MARKET_VERSION='ir-1405-10-11-v1';
export const MARKET_BUILD_PERCENT=25;
export const MARKET_INSTALL_PERCENT=10;
export type MarketSource={name:string;url:string;observation:string};
export const MARKET_SOURCES={
 mdf:{name:'سلام ساختمان؛ ورق MDF',url:'https://salamsakhteman.com/blog/قیمت-ورق-ام-دی-اف/',observation:'۹ دی ۱۴۰۵: سفید دورو ۱۳٫۸ تا ۲۶ و رنگی دورو ۱۴ تا ۲۷ میلیون برای ۱۸۳×۳۶۶؛ هایگلاس ۱۲۲×۲۴۴ حدود ۱۴٫۴ تا ۲۶ میلیون تومان؛ نرخ پالتی.'},
 hdf:{name:'ورقچی؛ ورق سه میل',url:'https://varaqchi.com/قیمت-ورق-سه-میل',observation:'۲۴ آذر ۱۴۰۵: ابعاد ۱۸۳×۲۴۴؛ قیمت فقط با استعلام. مبلغ با نسبت تقریبی ضخامت نسبت به MDF پایه برآورد شده؛ قیمت تأیید‌شده فروشنده نیست.'},
 band:{name:'چوب کالا؛ نوار PVC',url:'https://choobkala.com/product/pvc-edge-banding-tape-1011/',observation:'نرخ نمایشی ۲۰×۲: ۷۱۰۰ و ۳۵×۲: ۱۴۳۰۰ تومان/متر؛ فروش آنلاین بسته است، قیمت نیاز به استعلام دارد.'},
 hardware:{name:'یراق ۱۱۰',url:'https://yaragh110.com/shop/',observation:'مشاهده ۱۱ دی: لولا آلبا حدود ۱۳۰ هزار (ناموجود)، دستگیره ۲۶۰ تا ۵۳۸ هزار، ریل آرام‌بند تاندم ۱٫۶ تا ۲٫۱۵ میلیون، آبچکان ۹۹۰ هزار تا ۳٫۸ میلیون تومان.'},
 rail:{name:'یراق ۱۱۰؛ ریل کابینت',url:'https://yaragh110.com/product-category/cabinet-fittings/',observation:'ریل ساچمه‌ای ۳۷۳٬۷۵۰ تا ۸۹۷٬۰۰۰ تومان، مدل و اندازه متفاوت.'},
 push:{name:'ابزارکلاب؛ مگنت تاچ',url:'https://abzarwood.ir/product/dumara-cabinet-magnet-touch-model-jetty-base-2-pcs-8/',observation:'بسته دو عددی ۹۵٬۲۰۰ تومان؛ هر عدد ۴۷٬۶۰۰ تومان.'},
 rod:{name:'ایما یراق؛ رگال کمد',url:'https://imayaragh.com/product-category/wall-closet-equipment/wall-closet-accessory/regal-wardrobe',observation:'رگال بیضی آلبا ۲۴۲ هزار تا ۴٫۱۲ میلیون، بسته به نوع و ابعاد؛ قیمت هر متر برآوردی.'},
 paint:{name:'سنجاق؛ رنگ‌کاری چوب',url:'https://sanjagh.pro/price/رنگ-کاری-چوب',observation:'دی ۱۴۰۵: سطح تخت مات ۲ تا ۳٫۳۵ میلیون و پلی‌یورتان کابینت ۳٫۵ تا ۵ میلیون/مترمربع.'},
 mirror:{name:'رویال دکورات؛ آینه',url:'https://royaldecorat.com/product/آینه-دکوراتیو/',observation:'قیمت نمایشی ۴۵۰ هزار تومان/مترمربع؛ فروشنده استعلام را الزامی می‌داند.'},
 leg:{name:'جبلی؛ یراق کابینت',url:'https://jebelii.com/p-c/cabinet-fittings/',observation:'پایه پلاستیکی حدود ۱۷٬۸۰۰ و جک آرام‌بند ۲۱۰٬۰۰۰ تومان.'},
 pin:{name:'یراق کوبه؛ پین طبقه',url:'https://cuobeh.ir/product/پيم-طبقه-ميله-اي-سفيد/',observation:'پین طبقه ۱۴۰۰ تومان؛ تاریخ تغییر قیمت مشخص نیست.'},
 basket:{name:'یراق کوبه؛ اکسسوری کابینت',url:'https://cuobeh.ir/product-category/فروشگاه/abchek/',observation:'آبچکان ۵۵۰ تا ۶۰۰ هزار و اکسسوری‌های متنوع؛ نوع و سایز در قیمت اثر دارد.'},
 screw:{name:'ام‌ام‌سون کالا؛ پیچ MDF',url:'https://mm7kala.ir/p/109441/پیچ-ام-دی-اف-مدل-440-بسته-100-عددی',observation:'بسته ۱۰۰ عددی ۳۲۹ هزار تومان؛ معادل ۳۲۹۰ تومان/عدد.'},
 led:{name:'وال‌لایت؛ پروفیل نوری',url:'https://wall-light.com/product/led-aluminum-profile-code-27',observation:'قاب و دیفیوزر سه‌متری ۱٬۲۶۰٬۰۰۰ تومان؛ معادل ۴۲۰ هزار تومان/متر.'},
 cut:{name:'کارینو MDF؛ برش CNC',url:'https://karinoomdf.ir/blog/rahnamaye_gheymat_borosh_cnc/',observation:'نرخ گزارش‌شده ورق بزرگ ۳۵۰ تا ۷۵۰ هزار تومان بسته به خدمات؛ قیمت قطعه با فرض ۱۰ قطعه در هر ورق برآورد شده.'},
 machining:{name:'داری چوب؛ نمونه آموزشی فاکتور',url:'https://darichoob.com/blog/mdf-cutting-edge-banding-cost/',observation:'نمونه آموزشی نوارزنی ۱۸ هزار و جای لولا ۲۰ هزار تومان؛ قیمت قطعی بازار نیست. شیار/پخ و خدمات مرتبط نیازمند استعلام.'},
 design:{name:'نبض قیمت؛ کابینت آذر ۱۴۰۵',url:'https://nabzgheymat.ir/قیمت-کابینت-آشپزخانه-آذر-۱۴۰۵-در-بازار/',observation:'بازدید و طرح سه‌بعدی ۱٫۷ تا ۴ میلیون تومان/پروژه؛ نصب ۲ تا ۳٫۵ میلیون/متر طول.'},
 transport:{name:'تسنیم؛ نرخ حمل بار تهران',url:'https://www.tasnimnews.ir/fa/news/1405/08/25/3750069/نرخ-حمل-بار-وانت-در-تهران-اعلام-شد-ورودیه-از-500-هزار-تومان',observation:'۲۵ آبان ۱۴۰۵؛ ورودیه ۵۰۰ هزار تا ۱ میلیون تومان؛ مسیر و بار متغیر.'},
 counter:{name:'سلام ساختمان؛ صفحه کابینت',url:'https://salamsakhteman.com/blog/قیمت-صفحه-کابینت/',observation:'۹ دی؛ صفحه شرکتی ۳ سانت ۸٫۴–۱۹٫۵ و دست‌ساز ۶٫۵–۱۶ میلیون/متر طول، شامل اجرا. تبدیل به مترمربع با فرض عمق ۶۰cm و کسر تقریبی اجرت برآوردی است.'},
 quartz:{name:'استون‌سیتی؛ اسلب کوارتز',url:'https://stoncity.com/fa/catalog/kwartz-28ef9e',observation:'اسلب ۲ سانتی ۳۳ میلیون تومان/مترمربع؛ تأیید فروشنده ۴ آذر ۱۴۰۵. طرح‌ها معادل واقعی همین کالا نیستند.'},
 marble:{name:'کالا ساخت؛ اسلب مرمر',url:'https://kalasakht.com/product/اسلب_مرمر_طلایی',observation:'۳ دی ۱۴۰۵، مرمر انیکس ممتاز ۴۵ میلیون تومان/مترمربع؛ طرح‌های اقتصادی با منبع قیمت سنگ صفحه هم‌رده تخمین خورده‌اند.'},
 slab:{name:'سنجاق؛ نصب صفحه کابینت',url:'https://sanjagh.pro/price/ساخت-و-نصب-صفحه-کابینت',observation:'۱۰ دی ۱۴۰۵: نصب سنگ ۱٫۸ تا ۳٫۵ میلیون/مترمربع؛ برش سینک و گاز به تفکیک قیمت داده نشده.'},
 tile:{name:'کالا ساخت؛ کاشی بین کابینتی',url:'https://kalasakht.com/product/کاشی-بین-کابینتی-مشکی',observation:'۳ دی ۱۴۰۵، ۲٫۲ میلیون تومان/مترمربع.'},
 tileArt:{name:'کاشی سوسن',url:'https://tilesoo.com/kitchen-backsplash-tile/',observation:'۱۴۰۵؛ مترویی ۱٫۹۵ تا ۲٫۵، مدرن ۱٫۹۵ تا ۳ و کاشی برشی ۳٫۹۵ تا ۶ میلیون/مترمربع.'},
 glass:{name:'کامادر؛ شیشه سکوریت',url:'https://kamadoors.com/نمایندگی-شیشه-سکوریت-در-اصفهان-شرکت-کا/',observation:'۱۴۰۵؛ شفاف ۵–۶ میل ۱٫۰۹ تا ۱٫۳ میلیون/مترمربع، رنگی ۱٫۳ تا ۱٫۹ میلیون.'},
 frosted:{name:'کامادر؛ شیشه مات',url:'https://kamadoors.com/شیشه-مات/',observation:'نرخ نمایشی شیشه ساتینا/سندبلاست ۲۹۰–۴۸۰ هزار تومان/مترمربع؛ ضخامت نامشخص، استعلام لازم.'},
 fridge:{name:'نبض قیمت؛ یخچال ۵ دی ۱۴۰۵',url:'https://nabzgheymat.ir/قیمت-لوازم-خانگی-امروز-شنبه-۵-دی-۱۴۰۵-│/',observation:'۱۹ فوت حدود ۹۹–۱۰۵، دوقلو ۱۸۸–۳۴۵ و ساید ۲۳۴–۳۶۲ میلیون تومان.'},
 laundry:{name:'نبض قیمت؛ لوازم خانگی آذر ۱۴۰۵',url:'https://nabzgheymat.ir/قیمت-لوازم-خانگی-ایرانی-در-بازار-آذر-۱۴/',observation:'۶kg حدود ۶۷–۷۵، ۸kg حدود ۸۰–۹۹، ۹kg حدود ۱۰۵–۱۲۵ و ظرفشویی ۱۳–۱۵ نفره حدود ۹۰–۱۳۵ میلیون.'},
 sink:{name:'ساختمان استور؛ سینک استیل البرز',url:'https://sakhtemanstore.com/product/سینک-ظرفشویی-استیل-البرز-مدل-737-توکار/',observation:'سینک ۷۳۷ حدود ۱۹٫۷۳ میلیون، مدل ۶۱۰ حدود ۱۷٫۰۷ و ۸۵۵ حدود ۲۵٫۶۸ میلیون تومان.'},
 gas:{name:'ایران اخوان؛ اجاق صفحه‌ای',url:'https://iranakhavan.com/product-category/گاز-صفحه-ای-اخوان/',observation:'مشاهده ۱۱ دی؛ نمونه‌های فروشگاه حدود ۴۲٫۴ تا ۷۴ میلیون؛ مدل کوچک با نسبت اندازه برآورد شده.'},
 hood:{name:'ایران اخوان؛ هود مورب H89',url:'https://iranakhavan.com/product/هود-اخوان-کد-h89/',observation:'هود ۹۰ سانتی ۲۸٬۲۵۱٬۰۷۵ تومان.'},
 oven:{name:'ایران اخوان؛ فر و گاز',url:'https://iranakhavan.com/shop/',observation:'فر برقی رومیزی FR1 حدود ۵۰٫۲ میلیون؛ فر توکار هم‌رده برآوردی.'},
 microwave:{name:'خانه لوکس؛ مایکروفر مایدیا',url:'https://khaaneyelux.ir/مایکروفر-مایدیا-مدل-mw-f2824-efp-w-2/',observation:'نمونه ۲۸ لیتری ۱۲٫۷۴ میلیون تومان.'},
 small:{name:'خونه کالا؛ لوازم برقی',url:'https://khunekala.com/product-category/kitchen-appliances/',observation:'کتری ۴٫۱، مخلوط‌کن ۱۶٫۰۶۵ و ساندویچ‌ساز ۱۷٫۹ میلیون تومان، نمونه‌های متفاوت.'},
 coffee:{name:'سفیرکالا؛ قهوه‌ساز',url:'https://www.safirkala.com/product-category/سبک-زندگی-لایف-استایل/ماگ-،-میکسر-و-غذاساز/?orderby=rating',observation:'نمونه دستگاه اسپرسو ساز کوچک ۱۹٫۴۵ تا ۲۰٫۶۸ میلیون تومان.'},
 decor:{name:'پرشین هوم؛ ظروف سرامیکی',url:'https://persianhomeshop.com/product-category/ظروف-سرامیکی/page/2/',observation:'گلدان سه‌تکه ۵۱۸٬۷۰۰، میوه‌خوری ۱٫۳۲ تا ۱٫۸۶ میلیون؛ اشیای دیگر با مقایسه هم‌رده تخمین خورده‌اند.'},
 mug:{name:'الماس پلاسکو؛ ماگ',url:'https://plascoalmas.com/shop/',observation:'ماگ تک دردار ۴۸۸ هزار تومان.'},
 chair:{name:'آرین؛ صندلی اپن',url:'https://www.arianchair.com/product-category/home/dining-tables/',observation:'نمونه صندلی اپن نارون ۸٫۸ میلیون تومان.'},
 dining:{name:'لمپاف؛ ست ناهارخوری چهار نفره',url:'https://lampouf.com/product/dining-table-dtj96/',observation:'ست DTJ96 از ۶۸٫۴ میلیون تومان؛ مدل عمومی با سطح قیمت اقتصادی‌تر برآورد شده.'},
 tv:{name:'زرین کالا؛ تلویزیون ۵۵ اینچ',url:'https://zarinkala.com/products/933',observation:'۹ دی ۱۴۰۵، ایکس‌ویژن ۵۵ اینچ ۱۲۵٬۲۰۵٬۱۰۰ تومان.'},
 light:{name:'دکورشاپ؛ چراغ آویز',url:'https://decorshop.ir/product/چراغ-آویز-چشمه-نور-کد-a6395-bk-مشکی/',observation:'آویز خطی ۴٫۳۵۷ میلیون تومان؛ تاریخ نرخ مشخص نیست.'},
 linear:{name:'برق‌آسا؛ چراغ خطی',url:'https://barqasa.com/category/lighting/linear-light',observation:'چراغ خطی از ۳۴۸ هزار تومان؛ اندازه و توان متفاوت.'},
 trim:{name:'نقش چوب؛ منبت و زهوار',url:'https://naghshechoob.com/',observation:'تاج ۶۱۸ هزار تا ۲٫۴۳۵ میلیون، زهوار ۹۶۵ هزار، ستون ۶۴۰ هزار تا ۱٫۲۵۳ میلیون تومان؛ ابعاد و جنس باید استعلام شود.'},
} satisfies Record<string,MarketSource>;
type SourceId=keyof typeof MARKET_SOURCES;
export type MarketRate={price:number;source:MarketSource;sourceId:SourceId;date:string;kind:'market'|'estimate';basis:string};
type Seed=[number,SourceId,string?,MarketRate['kind']?];
const rate=([price,sourceId,basis,kind]:Seed):MarketRate=>({price,source:MARKET_SOURCES[sourceId],sourceId,date:MARKET_DATE,kind:kind??'estimate',basis:basis??'نمونه کالای هم‌رده؛ مدل دقیق نیازمند استعلام است.'});
const hardware:Record<string,Seed>={
 hinge_soft:[130000,'hardware','نمونه لولا آلبا، موجودی نیازمند استعلام.','market'],
 drawer_rail:[650000,'rail','یک جفت ریل ساچمه‌ای؛ میان بازه قیمت.'],handle_bar:[260000,'hardware'],plinth_leg:[18000,'leg','قیمت گرد شده پایه پلاستیکی.','market'],shelf_pin:[1400,'pin','نمونه پیم طبقه.','market'],
 lift:[210000,'leg'],pantry:[9000000,'basket','برآورد مکانیزم سوپری بلند؛ قیمت قطعی موجود نیست.'],push:[47600,'push','قیمت بسته دو عدد تقسیم بر ۲.','market'],corner:[8500000,'basket','برآورد مکانیزم کنج.'],
 oval_rod:[450000,'rod','برآورد هر متر رگال، نیازمند استعلام.'],rod_flange:[75000,'rod'],led_profile:[420000,'led','۱٬۲۶۰٬۰۰۰ تقسیم بر ۳ متر.','market'],
 led:[400000,'linear','برآورد ریسه هر متر، بدون پروفیل و ترانس.'],spot:[350000,'linear'],transformer:[950000,'linear'],screw:[3290,'screw','قیمت بسته ۱۰۰ عددی تقسیم بر ۱۰۰.','market'],dowel:[3000,'screw'],connector:[35000,'hardware'],basket:[2200000,'basket'],dish_rack:[1500000,'hardware']};
const services:Record<string,Seed>={
 cut:[55000,'cut','۵۵۰ هزار/ورق تقسیم بر ۱۰ قطعه؛ برآورد کارگاه، نرخ واقعی وابسته به تعداد و شکل قطعه.'],
 band:[18000,'machining','برآورد اجرت هر متر بدون بهای نوار؛ نمونه آموزشی است.'],groove:[35000,'machining','نرخ پیشنهادی برآوردی شیار؛ نیازمند استعلام.'],miter:[85000,'machining','نرخ پیشنهادی برآوردی فارسی‌بر؛ نیازمند استعلام.'],
 design:[2800000,'design','وسط بازه تقریبی طراحی هر پروژه.'],transport:[1500000,'transport','برآورد حمل یک پروژه محلی، نه نرخ مسافت.'],drill:[20000,'machining'],paint:[4250000,'paint','میانه بازه پلی‌یورتان کابینت، هر مترمربع.'], 'countertop-cut':[1000000,'slab','فرض برش جای تجهیزات؛ نرخ نصب کامل صفحه نیست.']};
const decor:Record<string,Seed>={
 avocado_pbr:[180000,'decor'],bar_stool_square:[8800000,'chair'],round_bar_chair:[8800000,'chair'],blender:[16065000,'small'],coffee_machine:[20000000,'coffee'],electric_kettle:[4100000,'small'],microwave:[12740000,'microwave'],toaster:[7900000,'small'],
 book_set:[700000,'decor'],cookbooks:[700000,'decor'],local_books:[700000,'decor'],ceramic_bowl:[650000,'decor'],ceramic_vase:[520000,'decor'],cooking_pot_stew:[2200000,'decor'],cutting_knife:[650000,'decor'],enamel_pot:[2500000,'decor'],fruit_basket:[1500000,'decor'],frying_pan:[1600000,'decor'],honey_jar:[480000,'decor'],knife_block:[2200000,'decor'],local_bowl:[650000,'decor'],local_jar:[420000,'decor'],local_pot:[1700000,'decor'],moka_pot:[2800000,'coffee'],mug_cup:[488000,'mug'],olive_oil:[650000,'decor'],plant_pot_1:[600000,'decor'],plant_pot_2:[700000,'decor'],plant_pot_3:[900000,'decor'],plant_succulent_scan:[500000,'decor'],potted_tree_corner:[2500000,'decor'],rolling_pin:[400000,'decor'],salad_bowl:[800000,'decor'],spice_jar:[400000,'decor'],spice_pepper:[250000,'decor'],spice_rack:[1100000,'hardware'],spice_salt:[250000,'decor'],tea_cup_saucer:[500000,'mug'],teapot:[1600000,'decor'],utensil_crock:[900000,'decor'],wood_board_scan:[650000,'decor']};
const roundPrice=(n:number)=>{const increment=n>=1000000?100000:1000;return Math.max(100,Math.round(n/increment)*increment);};
export function defaultMarketRate(item:{id:string}):MarketRate|undefined{
 const id=item.id;
 if(id.startsWith('cad-')){
   const m=id.match(/^cad-(.+)-(\d+)(?:@(\d+)x(\d+))?$/);
   if(!m)return undefined;
   const [,sig,th,sw,sh]=m,t=+th,w=+(sw??3630),h=+(sh??1810);
   if(!(t>0&&w>0&&h>0))return undefined;
   const thin=/back-hdf|drawer-bottom|back_hdf|hdf/.test(sig)||t<=5;
   if(thin)return rate([roundPrice(19800000*(w*h/(3660*1830))*(t/16)),'hdf','ورق نازک: تخمین تناسب ضخامت و مساحت از ورق پایه؛ قیمت HDF باید استعلام شود.']);
   const finish=sig.startsWith('mdf_')?sig.slice(4).split(/_smooth|_hex-/)[0]:sig;
   const catalog=catalogMdfMaterial(finish);
   const gloss=/gloss|supermat|pet_|poly/.test(sig)||catalog?.finish==='high-gloss'||catalog?.finish==='pet'||catalog?.finish==='supermat';
   const white=/neutral|warm-white|white|خام/.test(sig);
   const n=gloss&&!sig.includes('neutral')?21000000*(w*h/(2440*1220)): (white?19800000:20500000)*(w*h/(3660*1830));
   return rate([roundPrice(n*t/16),'mdf',`برآورد ${t}mm / ${w}×${h}mm؛ تبدیل قیمت مرجع بر اساس مساحت و ضخامت؛ قیمت واقعی رنگ و برند باید استعلام شود.`]);
 }
 if(id.startsWith('band:')){const t=Number(id.slice(5));if(!(t>0))return undefined;return rate([t<=18?7100:t<=25?10600:t<=32?14300:17700,'band','عرض نوار متناسب با ضخامت قطعه؛ نرخ به ازای متر طول.']);}
 if(id.startsWith('hardware:')){const key=id.slice(9);if(key.startsWith('handle:'))return rate([/long|profile|hidden|f-profile/.test(key)?538000:/knob|mushroom/.test(key)?145000:260000,'hardware']);return hardware[key]?rate(hardware[key]):undefined;}
 if(id.startsWith('service:'))return services[id.slice(8)]?rate(services[id.slice(8)]):undefined;
 if(id.startsWith('glass:'))return rate(id.endsWith('frosted')?[480000,'frosted']:id.endsWith('mirror')?[450000,'mirror','نمونه قیمت نمایشی، نیازمند استعلام.']:[1200000,'glass']);
 if(id.startsWith('countertop:'))return rate(/quartz/.test(id)?[33000000,'quartz']:/marble|calacatta/.test(id)?[25000000,'marble','برآورد طرح مرمر اقتصادی‌تر از اسلب ممتاز.']:/stone/.test(id)?[25000000,'quartz','برآورد اسلب سنگ هم‌رده.']:/solid|concrete/.test(id)?[23000000,'counter','برآورد مصالح: پایین بازه صفحه اجراشده با تبدیل به مساحت و کسر اجرت.']:[16000000,'counter','برآورد صفحه شرکتی/چوب طرح‌دار، بدون اجرت مجزا.']);
 if(id.startsWith('backsplash:'))return rate(/mosaic|herringbone|hex|3d/.test(id)?[2500000,'tileArt']:[2200000,'tile']);
 if(id.startsWith('appliance:')){
   const [,kind,model='']=id.split(':');
   switch(kind){
      case 'fridge':return rate(/twin/.test(model)?[240000000,'fridge']:/side|sbs|french|instaview/.test(model)?[300000000,'fridge']:/single|topfreezer/.test(model)?[105000000,'fridge']:[145000000,'fridge']);
      case 'washing':return rate([model==='6'?72000000:model==='9'?115000000:95000000,'laundry']);
      case 'dishwasher':return rate([115000000,'laundry']);
      case 'sink':return rate([/workstation|ceramic|granite|corner/.test(model)?26000000:/single|steel-1/.test(model)?17000000:20000000,'sink']);
      case 'gas':return rate([Number(model)>0&&Number(model)<=35?22000000:Number(model)<=60&&Number(model)>0?35000000:50000000,'gas']);
      case 'hood':return rate([/cylinder/.test(model)?36000000:28000000,'hood']);
      case 'builtin-oven':return rate([50000000,'oven']);
      case 'microwave':return rate([12740000,'microwave']);
   }
 }
 if(id.startsWith('decor:')){const k=id.slice(6);return rate(decor[k]??[650000,'decor','آبجکت عمومی؛ قیمت دقیق شناسایی نشده، استعلام لازم.']);}
 if(id.startsWith('furniture:'))return rate(id.endsWith(':tv')?[125200000,'tv']:[55000000,'dining']);
 if(id.startsWith('fixture:')){
   const k=id.slice(8);return rate(k.startsWith('island_hood')?[36000000,'hood']:k.startsWith('chandelier')?[7800000,'light']:k.startsWith('pendant')?[4357000,'light']:/halogen|recessed/.test(k)?[350000,'linear']:/track/.test(k)?[2300000,'linear']:/led|flush/.test(k)?[700000,'linear']:/pilaster/.test(k)?[1250000,'trim']:/cornice|capital/.test(k)?[1200000,'trim']:/frame|trim|plinth|moulding/.test(k)?[850000,'trim']:[650000,'trim','قطعه تزئینی مدل‌سازی شده؛ قیمت هم‌رده برآوردی.']);
 }
 return undefined;
}

