# KitchyAR Asset Library

پکیج استاندارد متریال‌های PBR کابینت آشپزخانه و مدل‌های سه‌بعدی دستگیره (`.glb`) برای نرم‌افزار **KitchyAR** (مبتنی بر React، TypeScript، Three.js و WebAR).

## محتویات پکیج

| بخش | تعداد | مسیر | مشخصات فنی |
|---|---:|---|---|
| **ورق‌های MDF** | ۴۰ متریال | `textures/mdf/` | `1024×1024` WebP (sRGB) + Normal/Roughness (`512×512`) + جهت رگه برای لیست برش |
| **کاشی بین‌کابینتی** | ۲۵ متریال | `textures/backsplash/` | `1024×1024` WebP عمود بر سطح (بدون پرسپکتیو) + ابعاد واقعی کاشی و بندکشی |
| **صفحه روی کابینت** | ۱۵ متریال | `textures/countertop/` | `1024×1024` WebP + مقیاس واقعی و جهت طرح |
| **مدل سه‌بعدی دستگیره** | ۲۶ مدل GLB + ۱ حالت Push-to-Open | `handles/` | glTF 2.0 Binary، واحد متر، `Z=0` روی سطح درب، Pivot در مرکز، متریال مستقل |
| **رنگ‌های PBR دستگیره** | ۷ متریال فلزی | `catalog.json` | مشکی مات، استیل برس‌خورده، کروم براق، طلایی مات، برنجی، رزگلد، سفید مات |
| **تصاویر بندانگشتی** | ۱۰۷ تصویر | `thumbnails/` | `256×256` WebP برای بارگذاری سریع در UI |

## نحوه مشاهده گالری محلی (`index.html`)

برای مشاهده گالری و پیش‌نمایش سه‌بعدی تعاملی دستگیره‌ها (بدون نیاز به اینترنت):

```bash
# داخل پوشه استخراج‌شده از ZIP اجرا کنید:
npx serve .
# یا با پایتون:
python -m http.server 8080
```

سپس آدرس `http://localhost:8080` را در مرورگر باز کنید.

## یکپارچه‌سازی با Three.js و TypeScript در KitchyAR

### ۱. اعمال تکسچر با مقیاس واقعی (Real-World UV Repeat) و جهت رگه
```ts
import * as THREE from 'three';

export function createPanelMaterial(asset: MdfAsset, panelW_m: number, panelH_m: number, loader: THREE.TextureLoader) {
  const map = loader.load(asset.files.albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(
    panelW_m / asset.physical_dimensions_m.width,
    panelH_m / asset.physical_dimensions_m.height
  );

  const normalMap = loader.load(asset.files.normal);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.copy(map.repeat);

  const roughnessMap = loader.load(asset.files.roughness);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.copy(map.repeat);

  return new THREE.MeshStandardMaterial({
    map,
    normalMap,
    roughnessMap,
    roughness: 1.0, // controlled by roughnessMap (centered on asset.pbr.roughness)
    metalness: asset.pbr.metalness,
  });
}
```
> **نکته لیست برش (Cutlist):** برای متریال‌هایی که `directional: true` دارند (مثل چوب بلوط و گردو)، موتور بهینه‌سازی ورق نباید قطعه را ۹۰ درجه بچرخاند.

### ۲. تغییر رنگ مستقل دستگیره‌ها و کشش پروفیل‌های خطی
```ts
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export function applyHandleFinish(scene: THREE.Object3D, finish: HandleFinish) {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(finish.hex),
    metalness: finish.metalness,
    roughness: finish.roughness,
  });
  scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      (obj as THREE.Mesh).material = mat;
    }
  });
}

// برای پروفیل‌های مخفی خطی و F-Profile (که scalable_along_x: true دارند):
// تغییر طول پروفیل به اندازه عرض درب (بدون تغییر شکل مقطع YZ):
export function scaleLinearProfile(obj: THREE.Object3D, handleMeta: HandleAsset, targetWidth_mm: number) {
  if (handleMeta.scalable_along_x) {
    obj.scale.set(targetWidth_mm / handleMeta.dimensions_mm.length_mm, 1, 1);
  }
}
```

### ۳. سیستم مختصات دستگیره‌ها
- **واحد:** متر (`1 mm = 0.001 m`)
- **محور X:** امتداد طول دستگیره
- **محور Y:** بالا
- **محور Z مثبت:** بیرون از نمای درب کابینت
- **صفحه نصب روی درب:** `Z = 0`
- **Pivot:** مرکز محل نصب `(0, 0, 0)`
- **حالت Push-to-Open (`hdl_push_to_open`):** فیلد `files.glb` برابر `null` است و نباید هیچ مش سه‌بعدی روی درب رندر شود.

## وضعیت مجوز (License)
تمامی تکسچرها و مدل‌های GLB موجود در این پکیج به‌صورت Procedural/Parametric تولید شده و تحت مجوز **CC0-1.0** برای توزیع تجاری در نرم‌افزار KitchyAR کاملاً آزاد هستند. جزئیات برندها و منابع در `sources.json` ثبت شده است.
