import { CategoryDefinition, ProductItem, UserProfile } from '../types/database';
import { getEffectiveProductCategorySlug, resolveBaseType } from './productCategories';

export const SCULPTURE_MAX_GLB_BYTES = 50 * 1024 * 1024;
export const GLB_INPUT_ACCEPT = '.glb,model/gltf-binary,application/octet-stream';

export function isValidGlbFilename(fileName?: string | null): boolean {
  if (!fileName || typeof fileName !== 'string') return false;
  return fileName.trim().toLowerCase().endsWith('.glb');
}

const REMOVED_LEGACY_MODEL_PATHS = new Set([
  '/ar expo rug.glb',
  '/ar%20expo%20rug.glb',
  '/ar expo rug.usdz',
  '/ar%20expo%20rug.usdz',
  '/models/bronze-horizon-sculpture.glb',
  '/models/travertine-totem-sculpture.glb',
  '/gallery-wall-sample.glb',
  '/gallery-wall-sample-soft-light.glb',
]);

export function sanitizeLegacyRemovedModelUrl(rawUrl?: string | null): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;

  let pathOnly = trimmed;
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      pathOnly = new URL(trimmed).pathname;
    } else {
      pathOnly = trimmed.split(/[?#]/)[0];
    }
  } catch {
    pathOnly = trimmed.split(/[?#]/)[0];
  }

  let normalized = pathOnly.toLowerCase();
  try {
    normalized = decodeURIComponent(normalized);
  } catch {
    // keep raw lowercase if malformed percent-encoding
  }
  if (!normalized.startsWith('/')) normalized = `/${normalized}`;

  if (REMOVED_LEGACY_MODEL_PATHS.has(normalized) || REMOVED_LEGACY_MODEL_PATHS.has(pathOnly.toLowerCase())) {
    return undefined;
  }
  return trimmed;
}

export function validateGlbHeaderBytes(bytes: Uint8Array): { valid: boolean; reasonFa?: string; reasonEn?: string } {
  if (!bytes || bytes.byteLength < 20) {
    return {
      valid: false,
      reasonFa: 'فایل GLB انتخابی معتبر نیست یا حجم آن ناقص است.',
      reasonEn: 'Selected GLB file is empty or incomplete.',
    };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const declaredLength = view.getUint32(8, true);

  if (magic !== 0x46546c67 || version !== 2) {
    return {
      valid: false,
      reasonFa: 'ساختار فایل باینری با استاندارد glTF 2.0 (.glb) مطابقت ندارد.',
      reasonEn: 'Binary header does not match glTF 2.0 (.glb).',
    };
  }
  if (declaredLength < 20 || declaredLength > bytes.byteLength) {
    return {
      valid: false,
      reasonFa: 'فایل GLB انتخابی آسیب دیده یا بریده شده است (طول باینری نامعتبر).',
      reasonEn: 'GLB binary payload appears truncated or corrupted.',
    };
  }
  return { valid: true };
}

export interface SellerQuotaSummary {
  regularCount: number;
  regularLimit: number;
  remainingRegularSlots: number;
  sculptureCount: number;
  sculptureLimit: number;
  remainingSculptureSlots: number;
  sculptureArEnabled: boolean;
}

export function getSellerQuotaSummary(
  products: Pick<ProductItem, 'sellerId' | 'category' | 'categorySlug'>[],
  user: Pick<UserProfile, 'uid' | 'uploadLimit' | 'sculptureArEnabled' | 'sculptureArLimit'> | null | undefined,
  categories: CategoryDefinition[]
): SellerQuotaSummary {
  const sellerProducts = user?.uid ? products.filter((p) => p.sellerId === user.uid) : [];
  let regularCount = 0;
  let sculptureCount = 0;

  for (const prod of sellerProducts) {
    const base = resolveBaseType(getEffectiveProductCategorySlug(prod, categories), categories);
    if (base === 'sculpture') {
      sculptureCount += 1;
    } else {
      regularCount += 1;
    }
  }

  const regularLimit = Math.max(0, Number(user?.uploadLimit ?? 10));
  const sculptureArEnabled = Boolean(user?.sculptureArEnabled);
  const sculptureLimit = sculptureArEnabled ? Math.max(0, Number(user?.sculptureArLimit ?? 0)) : 0;

  return {
    regularCount,
    regularLimit,
    remainingRegularSlots: Math.max(0, regularLimit - regularCount),
    sculptureCount,
    sculptureLimit,
    remainingSculptureSlots: Math.max(0, sculptureLimit - sculptureCount),
    sculptureArEnabled,
  };
}

export interface GlbFileQuotaMetrics {
  fileBytes: number;
  maxBytes: number;
  percentOfLimit: number;
  remainingBytes: number;
  uploadedBytes: number;
  uploadPercent: number;
  isNearLimit: boolean;
}

export function getGlbFileQuotaMetrics(
  fileSizeBytes: number,
  maxBytes: number = SCULPTURE_MAX_GLB_BYTES,
  uploadPercent?: number | null
): GlbFileQuotaMetrics {
  const safeMax = Math.max(1, Number(maxBytes) || SCULPTURE_MAX_GLB_BYTES);
  const safeFileBytes = Math.max(0, Number(fileSizeBytes) || 0);
  const percentOfLimit = Math.min(100, Math.max(0, Math.round((safeFileBytes / safeMax) * 1000) / 10));
  const remainingBytes = Math.max(0, safeMax - safeFileBytes);
  const clampedUploadPercent =
    uploadPercent == null ? 0 : Math.min(100, Math.max(0, Number(uploadPercent) || 0));
  const uploadedBytes = Math.round((safeFileBytes * clampedUploadPercent) / 100);

  return {
    fileBytes: safeFileBytes,
    maxBytes: safeMax,
    percentOfLimit,
    remainingBytes,
    uploadedBytes,
    uploadPercent: clampedUploadPercent,
    isNearLimit: percentOfLimit >= 80,
  };
}

export interface SellerGlbStorageSummary {
  totalUploadedBytes: number;
  uploadedSculptureCount: number;
  maxSingleFileBytes: number;
  maxAllocatedBytes: number;
  percentOfAllocatedCapacity: number;
}

export function getSellerGlbStorageSummary(
  products: Pick<ProductItem, 'sellerId' | 'category' | 'categorySlug' | 'glbFileSizeBytes'>[],
  userId: string | undefined,
  categories: CategoryDefinition[],
  sculptureLimit: number,
  maxPerFileBytes: number = SCULPTURE_MAX_GLB_BYTES
): SellerGlbStorageSummary {
  const safeMaxFile = Math.max(1, Number(maxPerFileBytes) || SCULPTURE_MAX_GLB_BYTES);
  const safeLimit = Math.max(0, Math.floor(Number(sculptureLimit) || 0));
  const sellerSculptures = userId
    ? products.filter(
        (p) =>
          p.sellerId === userId &&
          resolveBaseType(getEffectiveProductCategorySlug(p, categories), categories) === 'sculpture'
      )
    : [];

  let totalUploadedBytes = 0;
  for (const sc of sellerSculptures) {
    const size = Number(sc.glbFileSizeBytes);
    if (Number.isFinite(size) && size > 0) {
      totalUploadedBytes += size;
    }
  }

  const effectiveSlots = Math.max(safeLimit, sellerSculptures.length, 1);
  const maxAllocatedBytes = effectiveSlots * safeMaxFile;
  const percentOfAllocatedCapacity = Math.min(
    100,
    Math.max(0, Math.round((totalUploadedBytes / maxAllocatedBytes) * 1000) / 10)
  );

  return {
    totalUploadedBytes,
    uploadedSculptureCount: sellerSculptures.length,
    maxSingleFileBytes: safeMaxFile,
    maxAllocatedBytes,
    percentOfAllocatedCapacity,
  };
}

