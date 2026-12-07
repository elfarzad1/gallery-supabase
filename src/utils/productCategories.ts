import {
  BaseProductType,
  CategoryDefinition,
  CategoryFilterKey,
  ProductItem,
  UserProfile,
} from '../types/database';

export const CORE_BASE_TYPES: BaseProductType[] = [
  'rug',
  'table-rug',
  'sculpture',
];

export const BASE_TYPE_LABELS: {
  id: BaseProductType;
  fa: string;
  en: string;
  engineFa: string;
  engineEn: string;
}[] = [
  {
    id: 'rug',
    fa: 'هنر کف',
    en: 'Floor Art',
    engineFa: 'یک اثر مستقل روی سطح زمین با ابعاد دقیق سانتی‌متری (قابل نمایش در پیش‌نمایش فضا)',
    engineEn: 'Single-piece floor scale placement (supports Space Preview)',
  },
  {
    id: 'table-rug',
    fa: 'آثار هنری دیواری',
    en: 'Wall Art',
    engineFa: 'یک اثر هنری مستقل و قاب‌شده روی دیوار',
    engineEn: 'Single-piece vertical wall artwork with gallery frame options',
  },
  {
    id: 'sculpture',
    fa: 'مجسمه و آثار حجمی',
    en: 'Sculpture & 3D Works',
    engineFa: 'مدل سه‌بعدی استاندارد GLB با نمایشگر تعاملی ۳۶۰ درجه و مشاهده زنده در محیط',
    engineEn: 'Interactive GLB 3D sculpture viewer with true-scale mobile space view',
  },
];

export const ALL_CATEGORY_FILTERS: { key: CategoryFilterKey; fa: string; en: string }[] = [
  { key: 'color', fa: 'فیلتر طیف رنگ', en: 'Color Palette' },
  { key: 'material', fa: 'فیلتر تکنیک و متریال', en: 'Medium & Material' },
  { key: 'weave', fa: 'فیلتر سبک اجرا (دست‌ساز/ادیشن)', en: 'Execution Style' },
  { key: 'size', fa: 'فیلتر ابعاد اثر (طول و عرض)', en: 'Artwork Dimensions' },
  { key: 'price', fa: 'مرتب‌سازی قیمت', en: 'Price Sort' },
  { key: 'collection', fa: 'فیلتر کالکشن هنرمند', en: 'Artist Collections' },
  { key: 'hashtags', fa: 'فیلتر کلیدواژه‌های تخصصی اثر', en: 'Artwork Tags' },
];

export const DEFAULT_CATEGORY_FILTERS: CategoryFilterKey[] = [
  'color',
  'material',
  'weave',
  'size',
  'price',
  'collection',
  'hashtags',
];

export const PRODUCT_CATEGORIES: { id: BaseProductType; fa: string; en: string }[] = [
  { id: 'rug', fa: 'هنر کف', en: 'Floor Art' },
  { id: 'table-rug', fa: 'آثار هنری دیواری', en: 'Wall Art' },
  { id: 'sculpture', fa: 'مجسمه و آثار حجمی', en: 'Sculpture & 3D Works' },
];

export function displayCategoryHashtags(slug: string, hashtags: CategoryDefinition['hashtags']): CategoryDefinition['hashtags'] {
  const legacyTags = slug === 'rug'
    ? [
        { oldFa: 'فرش_دستباف', oldEn: 'HandKnotted', fa: 'هنر_کف', en: 'FloorArt' },
        { oldFa: 'فرش_ابریشم', oldEn: 'SilkRug', fa: 'اثر_دست‌ساز', en: 'HandmadeArt' },
      ]
    : slug === 'table-rug'
      ? [
          { oldFa: 'تابلوفرش', oldEn: 'PictorialRug', fa: 'هنر_دیواری', en: 'WallArt' },
          { oldFa: 'ابریشم_تبریز', oldEn: 'TabrizSilk', fa: 'اثر_هنری', en: 'Artwork' },
        ]
      : [];
  return hashtags.map(tag => {
    const replacement = legacyTags.find(item => item.oldFa === tag.fa && item.oldEn === tag.en);
    return replacement ? { ...tag, fa: replacement.fa, en: replacement.en } : tag;
  });
}

export const DEFAULT_CATEGORIES: CategoryDefinition[] = [
  {
    id: 'rug',
    slug: 'rug',
    nameFa: 'هنر کف',
    nameEn: 'Floor Art',
    descriptionFa: 'آثار هنری مستقل و دست‌ساز برای نمایش روی کف در ابعاد واقعی.',
    descriptionEn: 'Individual floor artworks visualized at true scale.',
    baseType: 'rug',
    filtersConfig: ['color', 'material', 'weave', 'size', 'price', 'collection', 'hashtags'],
    hashtags: [
      { fa: 'هنر_کف', en: 'FloorArt' },
      { fa: 'تومپ_لوی', en: 'TrompeLOeil' },
      { fa: 'پاستل', en: 'Pastel' },
      { fa: 'رئالیسم', en: 'Realism' },
      { fa: 'هنر_معاصر', en: 'ContemporaryArt' },
      { fa: 'اثر_دست‌ساز', en: 'HandmadeArt' },
    ],
    materialsConfig: [
      { value: 'silk', labelFa: 'ابریشم طبیعی', labelEn: 'Pure Silk' },
      { value: 'carpet', labelFa: 'پشم و الیاف دست‌ریس', labelEn: 'Handspun Wool' },
      { value: 'bamboo-silk', labelFa: 'ابریشم بامبو', labelEn: 'Bamboo Silk' },
      { value: 'acrylic', labelFa: 'الیاف هنری بافت‌دار', labelEn: 'Textured Art Fiber' },
    ],
    sortOrder: 1,
    isActive: true,
    unitLabelFa: 'اثر',
    unitLabelEn: 'Piece',
    maxOrderQty: null,
    createdAt: 1700000000000,
  },
  {
    id: 'table-rug',
    slug: 'table-rug',
    nameFa: 'آثار هنری دیواری',
    nameEn: 'Wall Art',
    descriptionFa: 'نقاشی، نگارگری، تابلوی بافتنی و آثار هنری دیواری با نمایش دقیق در ابعاد واقعی.',
    descriptionEn: 'Wall art, paintings, and framed gallery pieces displayed at true scale.',
    baseType: 'table-rug',
    filtersConfig: ['color', 'material', 'weave', 'size', 'price', 'collection', 'hashtags'],
    hashtags: [
      { fa: 'امپرسیونیسم', en: 'Impressionism' },
      { fa: 'پست_امپرسیونیسم', en: 'PostImpressionism' },
      { fa: 'رئالیسم', en: 'Realism' },
      { fa: 'کوبیسم', en: 'Cubism' },
      { fa: 'سوررئالیسم', en: 'Surrealism' },
      { fa: 'رنسانس', en: 'Renaissance' },
      { fa: 'رنگ_روغن', en: 'OilPaint' },
      { fa: 'اکریلیک', en: 'Acrylic' },
      { fa: 'آبرنگ', en: 'Watercolor' },
      { fa: 'کاردک', en: 'PaletteKnife' },
      { fa: 'قلم‌مو', en: 'Brushwork' },
    ],
    materialsConfig: [
      { value: 'canvas', labelFa: 'بوم و رنگ روغن / اکریلیک', labelEn: 'Canvas & Paint' },
      { value: 'silk', labelFa: 'ابریشم و تاروپود هنری', labelEn: 'Silk & Fine Thread' },
      { value: 'carpet', labelFa: 'الیاف طبیعی و ابریشم', labelEn: 'Natural Fiber & Silk' },
    ],
    sortOrder: 2,
    isActive: true,
    unitLabelFa: 'اثر',
    unitLabelEn: 'Piece',
    maxOrderQty: 1,
    createdAt: 1700000000000,
  },
  {
    id: 'sculpture',
    slug: 'sculpture',
    nameFa: 'مجسمه و آثار حجمی',
    nameEn: 'Sculpture & 3D Works',
    descriptionFa: 'مجسمه‌ها، تندیس‌ها و آثار حجمی معاصر با فایل سه‌بعدی استاندارد GLB و امکان مشاهده زنده در فضای واقعی.',
    descriptionEn: 'Contemporary sculptures & 3D works featuring interactive GLB inspection and true-scale live space view.',
    baseType: 'sculpture',
    filtersConfig: ['color', 'material', 'price', 'collection', 'hashtags'],
    hashtags: [
      { fa: 'مجسمه', en: 'sculpture' },
      { fa: 'آثار_حجمی', en: '3d_art' },
      { fa: 'تندیس_معاصر', en: 'ContemporarySculpture' },
      { fa: 'تراش_سنگ', en: 'StoneCarving' },
      { fa: 'ریخته‌گری_برنز', en: 'BronzeCasting' },
      { fa: 'هنر_معاصر', en: 'ContemporaryArt' },
    ],
    materialsConfig: [
      { value: 'bronze', labelFa: 'برنز', labelEn: 'Bronze' },
      { value: 'stone', labelFa: 'سنگ طبیعی و تراورتن', labelEn: 'Natural Stone & Travertine' },
      { value: 'ceramic', labelFa: 'سرامیک و سفال هنری', labelEn: 'Art Ceramic' },
      { value: 'wood', labelFa: 'چوب دست‌تراش', labelEn: 'Carved Wood' },
      { value: 'mixed-media', labelFa: 'میکسدمدیا و فلز', labelEn: 'Mixed Media & Metal' },
    ],
    sortOrder: 3,
    isActive: true,
    unitLabelFa: 'اثر',
    unitLabelEn: 'Sculpture',
    maxOrderQty: 1,
    createdAt: 1700000000000,
  },
];

export function normalizeLegacyBaseType(cat?: string | null): BaseProductType {
  const c = (cat || 'rug').toLowerCase().trim();
  if (c === 'sculpture' || c === 'sculptures' || c === 'statue' || c === '3d-sculpture' || c === '3d') {
    return 'sculpture';
  }
  if (c === 'table-rug' || c === 'tablo' || c === 'tablo-rug' || c === 'table_rug' || c === 'carpet-tablo' || c === 'wall-art') {
    return 'table-rug';
  }
  return 'rug';
}

export function resolveCategoryDef(
  slugOrCat: string | null | undefined,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES
): CategoryDefinition | undefined {
  const list = categories.length > 0 ? categories : DEFAULT_CATEGORIES;
  const raw = (slugOrCat || '').toLowerCase().trim();
  if (!raw) return list.find(c => c.slug === 'rug') || list[0];

  const exact = list.find(c => c.slug.toLowerCase() === raw || c.id.toLowerCase() === raw);
  if (exact) return exact;

  const base = normalizeLegacyBaseType(raw);
  return list.find(c => c.slug === base) || list.find(c => c.baseType === base);
}

export function resolveBaseType(
  slugOrCat: string | null | undefined,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES
): BaseProductType {
  const raw = (slugOrCat || '').toLowerCase().trim();
  if (!raw) return 'rug';
  const def = (categories.length > 0 ? categories : DEFAULT_CATEGORIES).find(
    c => c.slug.toLowerCase() === raw || c.id.toLowerCase() === raw
  );
  if (def) return def.baseType;
  return normalizeLegacyBaseType(raw);
}

export function isSculptureCategory(
  slugOrCat: string | null | undefined,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES
): boolean {
  return resolveBaseType(slugOrCat, categories) === 'sculpture';
}

export function isGalleryArtwork(
  product: Pick<ProductItem, 'category' | 'categorySlug'>,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES
): boolean {
  const baseType = resolveBaseType(product.categorySlug || product.category, categories);
  return baseType === 'rug' || baseType === 'table-rug' || baseType === 'sculpture';
}

export function getEffectiveProductCategorySlug(
  product: Pick<ProductItem, 'category' | 'categorySlug'>,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES
): string {
  const candidate = (product.categorySlug || product.category || 'rug').toLowerCase().trim();
  const list = categories.length > 0 ? categories : DEFAULT_CATEGORIES;
  const exact = list.find(c => c.slug.toLowerCase() === candidate || c.id.toLowerCase() === candidate);
  if (exact) return exact.slug;
  return normalizeLegacyBaseType(candidate);
}

export function doesProductMatchCategory(
  product: Pick<ProductItem, 'category' | 'categorySlug'>,
  targetSlug: string,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES
): boolean {
  const target = targetSlug.toLowerCase().trim();
  if (!target || target === 'all') return true;
  if (target === 'premade-decor') {
    return resolveBaseType(product.categorySlug || product.category, categories) === 'rug';
  }
  const prodSlug = getEffectiveProductCategorySlug(product, categories).toLowerCase();
  if (prodSlug === target) return true;

  // Allow legacy aliases when matching one of the 4 core slugs
  if (CORE_BASE_TYPES.includes(target as BaseProductType)) {
    const prodExplicitCustomSlug = product.categorySlug?.toLowerCase().trim();
    if (
      prodExplicitCustomSlug &&
      prodExplicitCustomSlug !== target &&
      categories.some(c => c.slug.toLowerCase() === prodExplicitCustomSlug)
    ) {
      return false;
    }
    return normalizeLegacyBaseType(product.categorySlug || product.category) === target;
  }

  return false;
}

export function allowedProductCategories(
  user: UserProfile | null,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES
): string[] {
  const active = (categories.length > 0 ? categories : DEFAULT_CATEGORIES).filter(c => c.isActive);
  if (user?.role === 'seller') {
    const canUploadSculpture = Boolean(user.sculptureArEnabled) && Number(user.sculptureArLimit ?? 0) > 0;
    const basePool = active.filter(c => (c.baseType === 'sculpture' ? canUploadSculpture : true));
    if (user.allowedCategories != null) {
      const allowedSet = new Set(user.allowedCategories.map(s => s.toLowerCase().trim()));
      return basePool
        .filter(c => (c.baseType === 'sculpture' && canUploadSculpture) || allowedSet.has(c.slug.toLowerCase()))
        .map(c => c.slug);
    }
    return basePool.map(c => c.slug);
  }
  return active.map(c => c.slug);
}

export interface ProductOrderingRules {
  priceInquiryOnly: boolean;
  showLastPriceOnInquiry: boolean;
  unitLabelFa: string;
  unitLabelEn: string;
  maxOrderQty: number | null;
}

const HANDMADE_KEYWORDS = ['دستباف', 'دست بافت', 'دست‌باف', 'handwoven', 'handmade', 'hand-knotted', 'handknotted'];

export function getBaseTypeDefaultUnit(baseType: BaseProductType): {
  unitFa: string;
  unitEn: string;
  defaultMaxQty: number | null;
} {
  switch (baseType) {
    case 'sculpture':
      return { unitFa: 'اثر', unitEn: 'Sculpture', defaultMaxQty: 1 };
    case 'table-rug':
      return { unitFa: 'اثر', unitEn: 'Piece', defaultMaxQty: 1 };
    case 'rug':
    default:
      return { unitFa: 'اثر', unitEn: 'Piece', defaultMaxQty: null };
  }
}

export function isHandmadeProduct(
  product?: Partial<Pick<ProductItem, 'titleFa' | 'titleEn' | 'tags' | 'material' | 'descriptionFa' | 'descriptionEn'>> | null,
  categoryDef?: Pick<CategoryDefinition, 'slug' | 'nameFa' | 'nameEn'> | null
): boolean {
  const parts = [
    product?.titleFa || '',
    product?.titleEn || '',
    product?.material || '',
    product?.descriptionFa || '',
    product?.descriptionEn || '',
    categoryDef?.slug || '',
    categoryDef?.nameFa || '',
    categoryDef?.nameEn || '',
    ...(Array.isArray(product?.tags) ? product.tags : []),
  ]
    .join(' ')
    .toLowerCase();
  return HANDMADE_KEYWORDS.some((kw) => parts.includes(kw));
}

export function resolveProductOrderingRules(
  product?: Partial<ProductItem> | null,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES
): ProductOrderingRules {
  const catDef = resolveCategoryDef(product?.categorySlug || product?.category || 'rug', categories);
  const baseType = catDef?.baseType || resolveBaseType(product?.categorySlug || product?.category, categories);
  const baseDefault = getBaseTypeDefaultUnit(baseType);

  const priceInquiryOnly = Boolean(catDef?.priceInquiryOnly);
  const showLastPriceOnInquiry = Boolean(priceInquiryOnly && catDef?.showLastPriceOnInquiry);

  const unitLabelFa =
    (product?.unitLabelFa && product.unitLabelFa.trim()) ||
    (catDef?.unitLabelFa && catDef.unitLabelFa.trim()) ||
    baseDefault.unitFa;
  const unitLabelEn =
    (product?.unitLabelEn && product.unitLabelEn.trim()) ||
    (catDef?.unitLabelEn && catDef.unitLabelEn.trim()) ||
    baseDefault.unitEn;

  let maxOrderQty: number | null = null;
  if (product?.maxOrderQty != null && Number.isFinite(Number(product.maxOrderQty)) && Number(product.maxOrderQty) >= 1) {
    maxOrderQty = Math.floor(Number(product.maxOrderQty));
  } else if (catDef?.maxOrderQty != null && Number.isFinite(Number(catDef.maxOrderQty)) && Number(catDef.maxOrderQty) >= 1) {
    maxOrderQty = Math.floor(Number(catDef.maxOrderQty));
  } else if (baseDefault.defaultMaxQty != null) {
    maxOrderQty = baseDefault.defaultMaxQty;
  } else if (baseType === 'rug' && isHandmadeProduct(product, catDef)) {
    maxOrderQty = 1;
  }

  return {
    priceInquiryOnly,
    showLastPriceOnInquiry,
    unitLabelFa,
    unitLabelEn,
    maxOrderQty,
  };
}

