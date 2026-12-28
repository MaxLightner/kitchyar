// Curated manufacturer-catalog base colors. All product codes and source links are explicit.
// UV coverage and numerical roughness are preview estimates, not measured product data.
import type { CabinetFinishId } from './types';
export interface CatalogMdfMaterial {
  id: CabinetFinishId;
  brand: string;
  code: string;
  name: string;
  productUrl: string;
  sourceImageUrl: string;
  finish: 'melamine' | 'supermat' | 'pet' | 'high-gloss';
  directional: boolean;
  patterned: boolean;
  hex: string;
  roughness: number;
  width: number;
  height: number;
  coverageEstimated: true;
  files: { albedo: string; thumbnail: string };
}
export const catalogMdf: Readonly<Partial<Record<CabinetFinishId, CatalogMdfMaterial>>> = {
  "warm-white": {
    "id": "warm-white",
    "brand": "AGT",
    "code": "3028",
    "name": "سفید صدفی · AGT 3028",
    "productUrl": "https://mdfsearch.ir/catalog/products/AGT/p-review-1031",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/092d841b7e1f222a493dd1b9c34b1111afc3fe5a0733545d8eb6e8d87cd5fac4",
    "finish": "supermat",
    "directional": false,
    "patterned": false,
    "hex": "#fafafa",
    "roughness": 0.48,
    "width": 1,
    "height": 1,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/agt-3028.webp",
      "thumbnail": "catalog-mdf/thumbs/agt-3028.webp"
    }
  },
  "cashmere": {
    "id": "cashmere",
    "brand": "AGT",
    "code": "3019",
    "name": "کرم صحرا · AGT 3019",
    "productUrl": "https://mdfsearch.ir/catalog/products/AGT/p-review-1037",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/e478221364439ad8e01131328a8095085c9fe41fa31a41c796288069b34e8358",
    "finish": "supermat",
    "directional": false,
    "patterned": false,
    "hex": "#c8bfae",
    "roughness": 0.48,
    "width": 1,
    "height": 1,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/agt-3019.webp",
      "thumbnail": "catalog-mdf/thumbs/agt-3019.webp"
    }
  },
  "greige": {
    "id": "greige",
    "brand": "AGT",
    "code": "3013",
    "name": "بژ گریژ · AGT 3013",
    "productUrl": "https://mdfsearch.ir/catalog/products/AGT/p-review-1018",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/7b8a97e31f317e96779f3447d1cb6560de6f57ea5a0d2acab6e97b577eea144f",
    "finish": "supermat",
    "directional": false,
    "patterned": false,
    "hex": "#cacabe",
    "roughness": 0.48,
    "width": 1,
    "height": 1,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/agt-3013.webp",
      "thumbnail": "catalog-mdf/thumbs/agt-3013.webp"
    }
  },
  "sage-green": {
    "id": "sage-green",
    "brand": "AGT",
    "code": "3015",
    "name": "سبز مکارون · AGT 3015",
    "productUrl": "https://mdfsearch.ir/catalog/products/AGT/p-review-1027",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/d46db2aa6132a8255b49e8d67d0238562decb0b2a7796cb476fad732a5c30200",
    "finish": "supermat",
    "directional": false,
    "patterned": false,
    "hex": "#8c9791",
    "roughness": 0.48,
    "width": 1,
    "height": 1,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/agt-3015.webp",
      "thumbnail": "catalog-mdf/thumbs/agt-3015.webp"
    }
  },
  "navy-matte": {
    "id": "navy-matte",
    "brand": "AGT",
    "code": "3011",
    "name": "آبی لندن · AGT 3011",
    "productUrl": "https://mdfsearch.ir/catalog/products/AGT/p-review-1026",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/9b4c18e734a29863455a0870d17c83cbf2048701dfc92c3dc0143b5a4a942e4a",
    "finish": "supermat",
    "directional": false,
    "patterned": false,
    "hex": "#0f2435",
    "roughness": 0.48,
    "width": 1,
    "height": 1,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/agt-3011.webp",
      "thumbnail": "catalog-mdf/thumbs/agt-3011.webp"
    }
  },
  "charcoal": {
    "id": "charcoal",
    "brand": "AGT",
    "code": "3048",
    "name": "طوسی الیت · AGT 3048",
    "productUrl": "https://mdfsearch.ir/catalog/products/AGT/p-review-1002",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/dc2fa07f918fb93ea03b4a8abae9846867b18af48dd1ce6958b40e8247c123ba",
    "finish": "pet",
    "directional": false,
    "patterned": false,
    "hex": "#434343",
    "roughness": 0.45,
    "width": 1,
    "height": 1,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/agt-3048.webp",
      "thumbnail": "catalog-mdf/thumbs/agt-3048.webp"
    }
  },
  "natural-oak": {
    "id": "natural-oak",
    "brand": "Visspan",
    "code": "C-2222",
    "name": "بلوط طبیعی فلگ‌استف · Visspan C-2222",
    "productUrl": "https://mdfsearch.ir/catalog/products/Visspan/p-C-2222",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/5957229c9d519d943be646ec8fd4a581d4893ff8e9fc1a77e0b974d64a98fc14",
    "finish": "melamine",
    "directional": true,
    "patterned": true,
    "hex": "#917a55",
    "roughness": 0.58,
    "width": 1,
    "height": 1.372,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/visspan-c-2222.webp",
      "thumbnail": "catalog-mdf/thumbs/visspan-c-2222.webp"
    }
  },
  "walnut": {
    "id": "walnut",
    "brand": "Visspan",
    "code": "C-925",
    "name": "گردو ایرانی · Visspan C-925",
    "productUrl": "https://mdfsearch.ir/catalog/products/Visspan/p-C-925",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/f2b4f5c6808567375c4f9f6a6583c61b4157f250f6b83240cf1b2d2c8517073d",
    "finish": "melamine",
    "directional": true,
    "patterned": true,
    "hex": "#7b644c",
    "roughness": 0.58,
    "width": 1,
    "height": 1.372,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/visspan-c-925.webp",
      "thumbnail": "catalog-mdf/thumbs/visspan-c-925.webp"
    }
  },
  "mdf_oak_01": {
    "id": "mdf_oak_01",
    "brand": "Visspan",
    "code": "C-758",
    "name": "بلوط سونوما روشن · Visspan C-758",
    "productUrl": "https://mdfsearch.ir/catalog/products/Visspan/p-C-758",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/15c2ce17b51ea6051d3c21317367e56555ea3148449bb935b9aa5bda500e5e6a",
    "finish": "melamine",
    "directional": true,
    "patterned": true,
    "hex": "#c4b6a1",
    "roughness": 0.58,
    "width": 1,
    "height": 1.372,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/visspan-c-758.webp",
      "thumbnail": "catalog-mdf/thumbs/visspan-c-758.webp"
    }
  },
  "mdf_oak_02": {
    "id": "mdf_oak_02",
    "brand": "Visspan",
    "code": "C-2221",
    "name": "بلوط فلگ‌استف روشن · Visspan C-2221",
    "productUrl": "https://mdfsearch.ir/catalog/products/Visspan/p-C-2221",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/b5cbd855ec6ab9c20c58705118ef7528efef8f25c468ad6cbc2b15f060fa67ff",
    "finish": "melamine",
    "directional": true,
    "patterned": true,
    "hex": "#b8afa1",
    "roughness": 0.58,
    "width": 1,
    "height": 1.372,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/visspan-c-2221.webp",
      "thumbnail": "catalog-mdf/thumbs/visspan-c-2221.webp"
    }
  },
  "mdf_oak_03": {
    "id": "mdf_oak_03",
    "brand": "Visspan",
    "code": "C-935",
    "name": "بلوط روشن ویسپان · Visspan C-935",
    "productUrl": "https://mdfsearch.ir/catalog/products/Visspan/p-C-935",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/218cbe0623e6273cba94ad4d643b0a07b755e05f9292278e3d923fd5be91fbff",
    "finish": "melamine",
    "directional": true,
    "patterned": true,
    "hex": "#7a6856",
    "roughness": 0.58,
    "width": 1,
    "height": 1.372,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/visspan-c-935.webp",
      "thumbnail": "catalog-mdf/thumbs/visspan-c-935.webp"
    }
  },
  "mdf_oak_04": {
    "id": "mdf_oak_04",
    "brand": "Visspan",
    "code": "C-936",
    "name": "بلوط تیره · Visspan C-936",
    "productUrl": "https://mdfsearch.ir/catalog/products/Visspan/p-C-936",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/b7426896fc589ba60b6d3df8debeed3e09a1a9a4efe09c57512a5b28d796d2c5",
    "finish": "melamine",
    "directional": true,
    "patterned": true,
    "hex": "#43352b",
    "roughness": 0.58,
    "width": 1,
    "height": 1.372,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/visspan-c-936.webp",
      "thumbnail": "catalog-mdf/thumbs/visspan-c-936.webp"
    }
  },
  "mdf_walnut_01": {
    "id": "mdf_walnut_01",
    "brand": "Visspan",
    "code": "C-956",
    "name": "گردو کیاونا · Visspan C-956",
    "productUrl": "https://mdfsearch.ir/catalog/products/Visspan/p-C-956",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/f8ce935754e663082d38c6223646e17a892139bc527d339101575e9df634c014",
    "finish": "melamine",
    "directional": true,
    "patterned": true,
    "hex": "#78675a",
    "roughness": 0.58,
    "width": 1,
    "height": 1.372,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/visspan-c-956.webp",
      "thumbnail": "catalog-mdf/thumbs/visspan-c-956.webp"
    }
  },
  "mdf_solid_01": {
    "id": "mdf_solid_01",
    "brand": "AGT",
    "code": "3027",
    "name": "سبز جنگلی · AGT 3027",
    "productUrl": "https://mdfsearch.ir/catalog/products/AGT/p-review-1021",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/661b41ff08d97cdab03101f30c2bb3b4fed9c773b5e2529f8c888eea2b0d60e1",
    "finish": "supermat",
    "directional": false,
    "patterned": false,
    "hex": "#45544d",
    "roughness": 0.48,
    "width": 1,
    "height": 1,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/agt-3027.webp",
      "thumbnail": "catalog-mdf/thumbs/agt-3027.webp"
    }
  },
  "mdf_solid_02": {
    "id": "mdf_solid_02",
    "brand": "AGT",
    "code": "3026",
    "name": "قرمز روستیک · AGT 3026",
    "productUrl": "https://mdfsearch.ir/catalog/products/AGT/p-review-1035",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/1a6919e064d24f3e3c3425ca4d3c11a89cba1b468cd6789aa5603ab938106bdf",
    "finish": "supermat",
    "directional": false,
    "patterned": false,
    "hex": "#532527",
    "roughness": 0.48,
    "width": 1,
    "height": 1,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/agt-3026.webp",
      "thumbnail": "catalog-mdf/thumbs/agt-3026.webp"
    }
  },
  "mdf_supermat_01": {
    "id": "mdf_supermat_01",
    "brand": "AGT",
    "code": "3022",
    "name": "طوسی رویال · AGT 3022",
    "productUrl": "https://mdfsearch.ir/catalog/products/AGT/p-review-1034",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/17aa2bb3613795bcaee2c9df3b4be547826250500b94a20c72d8d7e8578a1a04",
    "finish": "supermat",
    "directional": false,
    "patterned": false,
    "hex": "#5e5d5b",
    "roughness": 0.48,
    "width": 1,
    "height": 1,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/agt-3022.webp",
      "thumbnail": "catalog-mdf/thumbs/agt-3022.webp"
    }
  },
  "mdf_concrete_01": {
    "id": "mdf_concrete_01",
    "brand": "AGT",
    "code": "3057",
    "name": "اسلیت خاکستری تیره · AGT 3057",
    "productUrl": "https://mdfsearch.ir/catalog/products/AGT/p-review-1011",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/f19b91d157c9500c865d3652f26a356b4e525041ea59d422cd06f8a96e5d02d8",
    "finish": "pet",
    "directional": false,
    "patterned": true,
    "hex": "#42403a",
    "roughness": 0.48,
    "width": 1,
    "height": 1,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/agt-3057.webp",
      "thumbnail": "catalog-mdf/thumbs/agt-3057.webp"
    }
  },
  "mdf_concrete_02": {
    "id": "mdf_concrete_02",
    "brand": "AGT",
    "code": "3056",
    "name": "اسلیت کرم · AGT 3056",
    "productUrl": "https://mdfsearch.ir/catalog/products/AGT/p-review-1010",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/d979b94e4bc8464c37c79e5fb0b3ae772f9ebe14899160bcc22962fe6e4ebb0d",
    "finish": "pet",
    "directional": false,
    "patterned": true,
    "hex": "#d2c6b7",
    "roughness": 0.48,
    "width": 1,
    "height": 1,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/agt-3056.webp",
      "thumbnail": "catalog-mdf/thumbs/agt-3056.webp"
    }
  },
  "mdf_concrete_03": {
    "id": "mdf_concrete_03",
    "brand": "AGT",
    "code": "3069",
    "name": "اسلیت بژ · AGT 3069",
    "productUrl": "https://mdfsearch.ir/catalog/products/AGT/p-review-1008",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/21d9da5f7f0a101b2e29405f0a40b677c858bb480947d88a7d753f54d61bbae0",
    "finish": "pet",
    "directional": false,
    "patterned": true,
    "hex": "#ac9e8c",
    "roughness": 0.48,
    "width": 1,
    "height": 1,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/agt-3069.webp",
      "thumbnail": "catalog-mdf/thumbs/agt-3069.webp"
    }
  },
  "mdf_concrete_04": {
    "id": "mdf_concrete_04",
    "brand": "AGT",
    "code": "3058",
    "name": "اسلیت قهوه‌ای · AGT 3058",
    "productUrl": "https://mdfsearch.ir/catalog/products/AGT/p-review-1009",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/artwork/30bf8382b2fe66466231fe9fbc7a7a52a81ce4fe704deabfd64d6a5b0f4c41f6",
    "finish": "pet",
    "directional": false,
    "patterned": true,
    "hex": "#635e57",
    "roughness": 0.48,
    "width": 1,
    "height": 1,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/agt-3058.webp",
      "thumbnail": "catalog-mdf/thumbs/agt-3058.webp"
    }
  },
  "mdf_gloss_01": {
    "id": "mdf_gloss_01",
    "brand": "Pak Choob",
    "code": "701",
    "name": "هایگلاس سفید · Pak Choob 701",
    "productUrl": "https://mdfsearch.ir/catalog/products/Pak%20Choob/p-xWqiPLC3jY",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/sources/pakchoob/13e37ff32f163fd9964a-e31da5f1f877-swatch.webp",
    "finish": "high-gloss",
    "directional": false,
    "patterned": false,
    "hex": "#ffffff",
    "roughness": 0.12,
    "width": 1,
    "height": 1.414,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/pakchoob-701.webp",
      "thumbnail": "catalog-mdf/thumbs/pakchoob-701.webp"
    }
  },
  "mdf_gloss_02": {
    "id": "mdf_gloss_02",
    "brand": "Pak Choob",
    "code": "749",
    "name": "هایگلاس بیانکو · Pak Choob 749",
    "productUrl": "https://mdfsearch.ir/catalog/products/Pak%20Choob/p-1VMYU8sUDV",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/sources/pakchoob/c2c8a0ec53369443ad3a-496ea93729ce-swatch.webp",
    "finish": "high-gloss",
    "directional": false,
    "patterned": false,
    "hex": "#faf5ec",
    "roughness": 0.12,
    "width": 1,
    "height": 1.414,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/pakchoob-749.webp",
      "thumbnail": "catalog-mdf/thumbs/pakchoob-749.webp"
    }
  },
  "mdf_gloss_04": {
    "id": "mdf_gloss_04",
    "brand": "Pak Choob",
    "code": "738",
    "name": "هایگلاس آنتراسیت · Pak Choob 738",
    "productUrl": "https://mdfsearch.ir/catalog/products/Pak%20Choob/p-m7hgkHSfdb",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/sources/pakchoob/1bd95faf2659784d708f-ce64b25ec4d3-swatch.webp",
    "finish": "high-gloss",
    "directional": false,
    "patterned": false,
    "hex": "#423e39",
    "roughness": 0.12,
    "width": 1,
    "height": 1.414,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/pakchoob-738.webp",
      "thumbnail": "catalog-mdf/thumbs/pakchoob-738.webp"
    }
  },
  "mdf_stone_03": {
    "id": "mdf_stone_03",
    "brand": "Pak Choob",
    "code": "208",
    "name": "هایگلاس مرمر عاجی · Pak Choob 208",
    "productUrl": "https://mdfsearch.ir/catalog/products/Pak%20Choob/p-Pv3bApmFdA",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/sources/pakchoob/80108f38cf744930a1cc-c23a622a97b7-swatch.webp",
    "finish": "high-gloss",
    "directional": false,
    "patterned": true,
    "hex": "#cdcccc",
    "roughness": 0.12,
    "width": 1,
    "height": 1,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/pakchoob-208.webp",
      "thumbnail": "catalog-mdf/thumbs/pakchoob-208.webp"
    }
  },
  "mdf_stone_01": {
    "id": "mdf_stone_01",
    "brand": "Pak Choob",
    "code": "207",
    "name": "هایگلاس مرمر مشکی · Pak Choob 207",
    "productUrl": "https://mdfsearch.ir/catalog/products/Pak%20Choob/p-9TvmorQpjm",
    "sourceImageUrl": "https://mdfsearch.ir/catalog/sources/pakchoob/82a24070941793962dfe-4ee48ef308f7-swatch.webp",
    "finish": "high-gloss",
    "directional": false,
    "patterned": true,
    "hex": "#090909",
    "roughness": 0.12,
    "width": 1,
    "height": 1.024,
    "coverageEstimated": true,
    "files": {
      "albedo": "catalog-mdf/pakchoob-207.webp",
      "thumbnail": "catalog-mdf/thumbs/pakchoob-207.webp"
    }
  }
};
export const catalogMdfOrder: CabinetFinishId[] = ["warm-white","cashmere","greige","sage-green","navy-matte","charcoal","natural-oak","walnut","mdf_oak_01","mdf_oak_02","mdf_oak_03","mdf_oak_04","mdf_walnut_01","mdf_solid_01","mdf_solid_02","mdf_supermat_01","mdf_concrete_01","mdf_concrete_02","mdf_concrete_03","mdf_concrete_04","mdf_gloss_01","mdf_gloss_02","mdf_gloss_04","mdf_stone_03","mdf_stone_01"];
// Old synthetic IDs are deliberately NOT in the picker. They resolve to the nearest
// real decodeable catalog sample so saved project references never become invalid.
export const legacyMdfAliases: Readonly<Partial<Record<CabinetFinishId,CabinetFinishId>>> = {
  "mdf_walnut_02": "walnut",
  "mdf_walnut_03": "walnut",
  "mdf_walnut_04": "mdf_walnut_01",
  "mdf_lightwood_01": "mdf_oak_01",
  "mdf_lightwood_02": "mdf_oak_02",
  "mdf_lightwood_03": "natural-oak",
  "mdf_lightwood_04": "mdf_oak_01",
  "mdf_darkwood_01": "mdf_oak_04",
  "mdf_darkwood_02": "mdf_oak_04",
  "mdf_darkwood_03": "walnut",
  "mdf_darkwood_04": "mdf_oak_04",
  "mdf_stone_02": "mdf_concrete_01",
  "mdf_stone_04": "mdf_stone_03",
  "mdf_gloss_03": "mdf_gloss_02",
  "mdf_supermat_02": "charcoal",
  "mdf_supermat_03": "sage-green",
  "mdf_supermat_04": "navy-matte",
  "mdf_white_01": "warm-white",
  "mdf_white_02": "cashmere",
  "mdf_white_03": "cashmere",
  "mdf_white_04": "warm-white",
  "mdf_solid_03": "navy-matte",
  "mdf_solid_04": "greige"
};
export function catalogMdfMaterial(id: string): CatalogMdfMaterial | undefined {
  const finish = id as CabinetFinishId;
  return catalogMdf[finish] ?? catalogMdf[legacyMdfAliases[finish] ?? finish];
}

// Prior projects can explicitly apply a wood texture to a legacy solid finish.
// New catalog IDs always identify a single product, irrespective of that old brush.
export function effectiveCatalogMdfMaterial(finish: string, legacyTexture?: string): CatalogMdfMaterial | undefined {
  if (!finish.startsWith('mdf_')) {
    if (legacyTexture === 'oak') return catalogMdfMaterial('natural-oak');
    if (legacyTexture === 'walnut') return catalogMdfMaterial('walnut');
  }
  return catalogMdfMaterial(finish);
}
