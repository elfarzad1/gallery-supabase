import { Category, Language } from '../types';
import { BaseProductType, CategoryDefinition } from '../types/database';
import { getEffectiveProductCategorySlug, resolveBaseType } from './productCategories';

export type ArPresetKey = 'rug' | 'table-rug' | 'sculpture';
export type InPlaceArMode = 'ar' | 'camera' | 'qr';

export interface ResolvedProductArConfig {
  baseType: BaseProductType;
  categorySlug: string;
  presetKey: ArPresetKey;
  arCategory: 'floor-non-repeatable' | 'wall-non-repeatable' | 'sculpture';
  placementMode: 'floor' | 'wall';
  defaultWidthCm: number;
  defaultHeightCm: number;
  defaultGlossiness: number;
  defaultMetallic: number;
  hasNativeGlb: boolean;
  hasUsableImage: boolean;
  supportsCameraSpaceMode: boolean;
}

function parsePositiveDimension(value: unknown): number | null {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
}

export function resolveProductTitle(product: any, language: Language = 'fa'): string {
  if (!product) return language === 'fa' ? 'اثر هنری dotVisionX' : 'dotVisionX Artwork';
  if (language === 'fa') {
    return (
      product.titleFa ||
      product.nameFa ||
      product.title ||
      product.titleEn ||
      product.nameEn ||
      'اثر هنری dotVisionX'
    );
  }
  return (
    product.titleEn ||
    product.nameEn ||
    product.title ||
    product.titleFa ||
    product.nameFa ||
    'dotVisionX Artwork'
  );
}

export function resolveProductArConfig(
  product: any,
  categories: CategoryDefinition[] = [],
  fallbackCategory?: Category | string | null
): ResolvedProductArConfig {
  const rawSlug =
    (product ? getEffectiveProductCategorySlug(product, categories) : '') ||
    String(fallbackCategory || 'rug');

  const baseType = resolveBaseType(rawSlug, categories);
  const presetKey: ArPresetKey =
    baseType === 'table-rug'
      ? 'table-rug'
      : baseType === 'sculpture'
      ? 'sculpture'
      : 'rug';

  const isWall = presetKey === 'table-rug';
  const isSculpture = presetKey === 'sculpture';
  const hasNativeGlb = Boolean(product?.glbFileUrl && String(product.glbFileUrl).trim().length > 0);
  const hasUsableImage = Boolean(
    (product?.customTextureUrl && String(product.customTextureUrl).trim().length > 0) ||
      (product?.imageUrl && String(product.imageUrl).trim().length > 0)
  );

  const defaultWidthCm =
    parsePositiveDimension(product?.width) ??
    (isWall ? 100 : isSculpture ? 80 : 150);

  const defaultHeightCm =
    parsePositiveDimension(product?.height) ??
    (isWall ? 150 : isSculpture ? 120 : 220);

  const arCategory: ResolvedProductArConfig['arCategory'] = isSculpture
    ? 'sculpture'
    : isWall
    ? 'wall-non-repeatable'
    : 'floor-non-repeatable';

  return {
    baseType,
    categorySlug: rawSlug || presetKey,
    presetKey,
    arCategory,
    placementMode: isWall ? 'wall' : 'floor',
    defaultWidthCm,
    defaultHeightCm,
    defaultGlossiness: isWall ? 0.25 : 0.15,
    defaultMetallic: isWall ? 0.03 : 0.02,
    hasNativeGlb,
    hasUsableImage,
    supportsCameraSpaceMode: !hasNativeGlb && hasUsableImage,
  };
}

export function resolveInitialInPlaceArMode(
  config: ResolvedProductArConfig,
  requestedMode?: 'ar' | 'camera'
): InPlaceArMode {
  if (requestedMode === 'camera' && config.supportsCameraSpaceMode) {
    return 'camera';
  }
  return 'ar';
}

export interface DeviceNavInfo {
  userAgent?: string;
  maxTouchPoints?: number;
  platform?: string;
}

export function isMobileOrTabletDevice(nav?: DeviceNavInfo): boolean {
  const source: DeviceNavInfo | undefined =
    nav ?? (typeof navigator !== 'undefined' ? navigator : undefined);
  if (!source) return false;

  const ua = String(source.userAgent || '');
  const platform = String(source.platform || '');
  const touchPoints = Number(source.maxTouchPoints || 0);

  if (
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet|Silk|Kindle/i.test(
      ua
    )
  ) {
    return true;
  }

  // Detect iPadOS 13+ reporting Macintosh / MacIntel with multi-touch hardware
  if ((platform === 'MacIntel' || /Macintosh/i.test(ua)) && touchPoints > 1) {
    return true;
  }

  return false;
}

export function shouldOpenQrForLiveEnvironment(nav?: DeviceNavInfo): boolean {
  return !isMobileOrTabletDevice(nav);
}
