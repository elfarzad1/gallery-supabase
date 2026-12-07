import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_PALETTE_14,
  extractTwoDominantCanonicalColorsFromRgba,
  isCanonicalColorTag,
  mergeDominantColorTags,
  normalizeRgbToCanonicalColor,
} from './colorPalette';

function fillRgbaBlock(
  target: Uint8ClampedArray,
  startPixel: number,
  pixelCount: number,
  rgba: [number, number, number, number]
) {
  for (let i = 0; i < pixelCount; i++) {
    const idx = (startPixel + i) * 4;
    target[idx] = rgba[0];
    target[idx + 1] = rgba[1];
    target[idx + 2] = rgba[2];
    target[idx + 3] = rgba[3];
  }
}

test('canonical gallery palette contains exactly 14 distinct normalized colors', () => {
  assert.equal(CANONICAL_PALETTE_14.length, 14);
  const uniqueFa = new Set(CANONICAL_PALETTE_14.map((c) => c.tagFa));
  const uniqueEn = new Set(CANONICAL_PALETTE_14.map((c) => c.tagEn));
  assert.equal(uniqueFa.size, 14);
  assert.equal(uniqueEn.size, 14);
});

test('normalizeRgbToCanonicalColor maps close shades of gray into NeutralGray instead of proliferating gray variants', () => {
  const lightGray = normalizeRgbToCanonicalColor(152, 155, 158);
  const midGray = normalizeRgbToCanonicalColor(126, 129, 134);
  assert.equal(lightGray.id, 'gray');
  assert.equal(midGray.id, 'gray');
});

test('extractTwoDominantCanonicalColorsFromRgba inspects entire image and returns top 2 normalized colors', () => {
  // 10x10 image = 100 pixels: 60 cobalt blue, 30 golden amber, 10 crimson accents
  const pixels = new Uint8ClampedArray(100 * 4);
  fillRgbaBlock(pixels, 0, 60, [38, 102, 174, 255]);
  fillRgbaBlock(pixels, 60, 30, [215, 162, 34, 255]);
  fillRgbaBlock(pixels, 90, 10, [178, 32, 48, 255]);

  const result = extractTwoDominantCanonicalColorsFromRgba(pixels, 10, 10);
  assert.equal(result.colors.length, 2);
  assert.equal(result.colors[0].id, 'cobalt');
  assert.equal(result.colors[0].tagFa, 'آبی_لاجوردی');
  assert.equal(result.colors[0].sharePct, 60);
  assert.equal(result.colors[1].id, 'amber_gold');
  assert.equal(result.colors[1].tagFa, 'طلایی_زرد');
  assert.equal(result.colors[1].sharePct, 30);
  assert.equal(result.primaryColorHex, '#2B6CB0');
});

test('mergeDominantColorTags swaps outdated color hashtags for new dominant colors while preserving art movement & tool tags', () => {
  const cobalt = CANONICAL_PALETTE_14.find((c) => c.id === 'cobalt')!;
  const amber = CANONICAL_PALETTE_14.find((c) => c.id === 'amber_gold')!;

  const merged = mergeDominantColorTags(
    ['خاکستری', 'پست_امپرسیونیسم', 'رنگ_روغن', 'collection:featured'],
    [cobalt, amber],
    'fa'
  );

  assert.deepEqual(merged, ['آبی_لاجوردی', 'طلایی_زرد', 'پست_امپرسیونیسم', 'رنگ_روغن']);
  assert.equal(isCanonicalColorTag('آبی_لاجوردی'), true);
  assert.equal(isCanonicalColorTag('پست_امپرسیونیسم'), false);
});
