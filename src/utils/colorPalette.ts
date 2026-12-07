export interface CanonicalColor {
  id: string;
  hex: string;
  tagFa: string;
  tagEn: string;
  rgb: readonly [number, number, number];
  lab: readonly [number, number, number];
}

export interface DetectedColorSwatch extends CanonicalColor {
  sharePct: number;
}

export interface DominantColorExtractionResult {
  primaryColorHex: string;
  colors: DetectedColorSwatch[];
}

function srgbChannelToLinear(c: number): number {
  const s = Math.max(0, Math.min(255, c)) / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/**
 * Converts sRGB (0..255) into CIE L*a*b* (D65) for perceptually uniform color distance.
 */
export function rgbToLab(r: number, g: number, b: number): readonly [number, number, number] {
  const rl = srgbChannelToLinear(r);
  const gl = srgbChannelToLinear(g);
  const bl = srgbChannelToLinear(b);

  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  const y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750) / 1.0;
  const z = (rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return [
    116 * fy - 16,
    500 * (fx - fy),
    200 * (fy - fz),
  ] as const;
}

export function hexToRgb(hex?: string | null): readonly [number, number, number] | null {
  const clean = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

export function deltaE76(
  a: readonly [number, number, number],
  b: readonly [number, number, number]
): number {
  const dL = a[0] - b[0];
  const dA = a[1] - b[1];
  const dB = a[2] - b[2];
  return Math.sqrt(dL * dL + dA * dA + dB * dB);
}

interface RawColorSeed {
  id: string;
  hex: string;
  tagFa: string;
  tagEn: string;
  rgb: readonly [number, number, number];
}

const RAW_CANONICAL_SEEDS: RawColorSeed[] = [
  { id: 'crimson', hex: '#B22234', tagFa: 'قرمز_لاکی', tagEn: 'CrimsonRed', rgb: [178, 34, 52] },
  { id: 'terracotta', hex: '#C85A32', tagFa: 'نارنجی_آجری', tagEn: 'TerracottaOrange', rgb: [200, 90, 50] },
  { id: 'amber_gold', hex: '#D4A024', tagFa: 'طلایی_زرد', tagEn: 'GoldenAmber', rgb: [212, 160, 36] },
  { id: 'olive', hex: '#6B7A3A', tagFa: 'زیتونی', tagEn: 'OliveGreen', rgb: [107, 122, 58] },
  { id: 'emerald', hex: '#1F6F54', tagFa: 'سبز_زمردی', tagEn: 'EmeraldGreen', rgb: [31, 111, 84] },
  { id: 'turquoise', hex: '#1F8A9C', tagFa: 'فیروزه‌ای', tagEn: 'Turquoise', rgb: [31, 138, 156] },
  { id: 'cobalt', hex: '#2B6CB0', tagFa: 'آبی_لاجوردی', tagEn: 'CobaltBlue', rgb: [43, 108, 176] },
  { id: 'navy', hex: '#1D2D50', tagFa: 'سرمه‌ای', tagEn: 'NavyBlue', rgb: [29, 45, 80] },
  { id: 'plum', hex: '#6B3A7A', tagFa: 'بنفش_ارغوانی', tagEn: 'PlumPurple', rgb: [107, 58, 122] },
  { id: 'umber', hex: '#6E4730', tagFa: 'قهوه‌ای', tagEn: 'WarmUmber', rgb: [110, 71, 48] },
  { id: 'cream', hex: '#DFCDB4', tagFa: 'کرم_بژ', tagEn: 'CreamBeige', rgb: [223, 205, 180] },
  { id: 'gray', hex: '#8C9094', tagFa: 'خاکستری', tagEn: 'NeutralGray', rgb: [140, 144, 148] },
  { id: 'ivory', hex: '#F4F1EA', tagFa: 'سفید_عاجی', tagEn: 'IvoryWhite', rgb: [244, 241, 234] },
  { id: 'charcoal', hex: '#232325', tagFa: 'مشکی_زغالی', tagEn: 'CharcoalBlack', rgb: [35, 35, 37] },
];

export const CANONICAL_PALETTE_14: CanonicalColor[] = RAW_CANONICAL_SEEDS.map((seed) => ({
  ...seed,
  lab: rgbToLab(seed.rgb[0], seed.rgb[1], seed.rgb[2]),
}));

const CANONICAL_TAG_LOOKUP = new Map<string, CanonicalColor>();
for (const entry of CANONICAL_PALETTE_14) {
  CANONICAL_TAG_LOOKUP.set(entry.tagFa.toLowerCase(), entry);
  CANONICAL_TAG_LOOKUP.set(entry.tagEn.toLowerCase(), entry);
  CANONICAL_TAG_LOOKUP.set(entry.id.toLowerCase(), entry);
}

const LEGACY_COLOR_TAG_ALIASES: Record<string, string> = {
  red: 'crimson',
  سرخ: 'crimson',
  قرمز: 'crimson',
  orange: 'terracotta',
  نارنجی: 'terracotta',
  آجری: 'terracotta',
  yellow: 'amber_gold',
  gold: 'amber_gold',
  طلایی: 'amber_gold',
  زرد: 'amber_gold',
  green: 'emerald',
  سبز: 'emerald',
  blue: 'cobalt',
  آبی: 'cobalt',
  لاجوردی: 'cobalt',
  navy: 'navy',
  سرمه‌ای: 'navy',
  سرمه_ای: 'navy',
  purple: 'plum',
  بنفش: 'plum',
  brown: 'umber',
  قهوه_ای: 'umber',
  cream: 'cream',
  بژ: 'cream',
  کرم: 'cream',
  gray: 'gray',
  grey: 'gray',
  نقره‌ای: 'gray',
  white: 'ivory',
  سفید: 'ivory',
  black: 'charcoal',
  مشکی: 'charcoal',
  سیاه: 'charcoal',
};

export function normalizeTagKey(tag: string): string {
  return String(tag || '')
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, '_')
    .toLowerCase();
}

export function resolveCanonicalColorFromTag(tag: string): CanonicalColor | null {
  const norm = normalizeTagKey(tag);
  if (!norm) return null;
  const direct = CANONICAL_TAG_LOOKUP.get(norm);
  if (direct) return direct;
  const aliasId = LEGACY_COLOR_TAG_ALIASES[norm];
  return aliasId ? CANONICAL_PALETTE_14.find((c) => c.id === aliasId) || null : null;
}

export function isCanonicalColorTag(tag: string): boolean {
  const norm = normalizeTagKey(tag);
  return CANONICAL_TAG_LOOKUP.has(norm);
}

/**
 * Quantizes any RGB value into the nearest of the 14 canonical gallery colors using CIELAB deltaE.
 */
export function normalizeRgbToCanonicalColor(r: number, g: number, b: number): CanonicalColor {
  const lab = rgbToLab(r, g, b);
  let best = CANONICAL_PALETTE_14[0];
  let bestDist = Infinity;

  for (const candidate of CANONICAL_PALETTE_14) {
    const dist = deltaE76(lab, candidate.lab);
    if (dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }
  return best;
}

export function normalizeHexToCanonicalColor(hex?: string | null): CanonicalColor | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  return normalizeRgbToCanonicalColor(rgb[0], rgb[1], rgb[2]);
}

/**
 * Analyzes ALL pixels of an unframed full-canvas RGBA artwork buffer, quantizes them into
 * the 14 canonical palette colors, and returns the top 2 normalized dominant colors.
 */
export function extractTwoDominantCanonicalColorsFromRgba(
  rgba: Uint8ClampedArray | Uint8Array | number[],
  width: number,
  height: number
): DominantColorExtractionResult {
  const counts = new Map<string, number>();
  for (const c of CANONICAL_PALETTE_14) {
    counts.set(c.id, 0);
  }

  const totalPixels = Math.max(0, Math.floor(width) * Math.floor(height));
  const maxByteIdx = Math.min(rgba.length, totalPixels * 4);
  let validCount = 0;

  for (let i = 0; i + 3 < maxByteIdx; i += 4) {
    const alpha = rgba[i + 3];
    if (alpha < 128) continue;
    const match = normalizeRgbToCanonicalColor(rgba[i], rgba[i + 1], rgba[i + 2]);
    counts.set(match.id, (counts.get(match.id) || 0) + 1);
    validCount += 1;
  }

  if (validCount === 0) {
    return {
      primaryColorHex: CANONICAL_PALETTE_14[11].hex,
      colors: [],
    };
  }

  const ranked: DetectedColorSwatch[] = CANONICAL_PALETTE_14
    .map((entry) => {
      const count = counts.get(entry.id) || 0;
      return {
        ...entry,
        sharePct: Math.round((count / validCount) * 100),
        _rawCount: count,
      };
    })
    .filter((item) => item._rawCount > 0)
    .sort((a, b) => b._rawCount - a._rawCount)
    .slice(0, 2)
    .map(({ _rawCount, ...rest }) => rest);

  return {
    primaryColorHex: ranked[0]?.hex || CANONICAL_PALETTE_14[11].hex,
    colors: ranked,
  };
}

/**
 * Replaces stale canonical color tags on a tag list with the newly extracted 2 dominant colors,
 * keeping all non-color hashtags intact (putting color tags first so search & matching stay clean).
 */
export function mergeDominantColorTags(
  existingTags: string[],
  colors: CanonicalColor[],
  language: 'fa' | 'en' = 'fa'
): string[] {
  const colorLabels = colors
    .slice(0, 2)
    .map((c) => (language === 'en' ? c.tagEn : c.tagFa))
    .filter(Boolean);

  const nonColorTags = (existingTags || [])
    .map((t) => String(t || '').trim().replace(/^#+/, ''))
    .filter((t) => Boolean(t) && !t.startsWith('collection:') && !isCanonicalColorTag(t));

  return Array.from(new Set([...colorLabels, ...nonColorTags]));
}

function analyzeLoadedImageElement(img: HTMLImageElement): DominantColorExtractionResult {
  const maxDim = 160;
  const w = Math.max(1, img.naturalWidth || img.width || maxDim);
  const h = Math.max(1, img.naturalHeight || img.height || maxDim);
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const targetW = Math.max(1, Math.round(w * scale));
  const targetH = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { primaryColorHex: '#8C9094', colors: [] };
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const imageData = ctx.getImageData(0, 0, targetW, targetH);
  return extractTwoDominantCanonicalColorsFromRgba(imageData.data, targetW, targetH);
}

/**
 * Extracts the top 2 normalized colors across the full uploaded File/Blob in the browser.
 */
export async function analyzeImageFileDominantColors(
  file: Blob
): Promise<DominantColorExtractionResult> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { primaryColorHex: '#8C9094', colors: [] };
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed loading image for color extraction'));
      el.src = objectUrl;
    });
    return analyzeLoadedImageElement(img);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Extracts the top 2 normalized colors from an already-hosted CORS-accessible image URL.
 */
export async function analyzeImageUrlDominantColors(
  url: string
): Promise<DominantColorExtractionResult> {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !url) {
    return { primaryColorHex: '#8C9094', colors: [] };
  }
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed loading remote image for color extraction'));
    el.src = url;
  });
  return analyzeLoadedImageElement(img);
}
