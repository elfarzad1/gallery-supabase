import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EXHIBITION_CONFIG,
  calculateExhibitionHostingFee,
  computeExhibitionPhase,
  isExhibitionTicketActive,
  validateExhibitionSubmission,
  type ExhibitionSubmissionInput,
} from './exhibitionRules';

function makeValidInput(overrides: Partial<ExhibitionSubmissionInput> = {}): ExhibitionSubmissionInput {
  return {
    titleFa: 'نمایشگاه پاییزه نور و رنگ',
    summaryFa: 'مجموعه‌ای از آثار معاصر با محوریت نورپردازی و رنگ‌های گرم در فضای داخلی.',
    artStyle: 'اکسپرسیونیسم معاصر',
    coverUrl: '/media/u1/00000000-0000-0000-0000-000000000001.webp',
    startsAt: Date.now() + 3600_000,
    endsAt: Date.now() + 86400_000 * 7,
    hasPaintings: true,
    hasSculptures: true,
    declaredTotalCount: 2,
    declaredPaintingCount: 1,
    declaredSculptureCount: 1,
    enableWatermark: true,
    ticketPrice: 120_000,
    ticketValidityHours: 3,
    items: [
      { titleFa: 'غروب کویر', ownerName: 'سارا محمدی', artworkType: 'painting', imageUrl: '/media/u1/00000000-0000-0000-0000-000000000002.webp' },
      { titleFa: 'فرم برنزی', ownerName: 'علی رضایی', artworkType: 'sculpture', imageUrl: '/media/u1/00000000-0000-0000-0000-000000000003.webp' },
    ],
    ...overrides,
  };
}

test('calculateExhibitionHostingFee combines base, painting, and sculpture fees deterministically', () => {
  const fee = calculateExhibitionHostingFee({ paintingCount: 2, sculptureCount: 1 }, DEFAULT_EXHIBITION_CONFIG);
  assert.equal(fee, 500_000 + 2 * 50_000 + 150_000);
  assert.equal(calculateExhibitionHostingFee({ paintingCount: 0, sculptureCount: 0 }, DEFAULT_EXHIBITION_CONFIG), 0);
});

test('validateExhibitionSubmission accepts valid paid exhibition with 3-hour minimum ticket', () => {
  const res = validateExhibitionSubmission(makeValidInput());
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.hostingFeeAmount, 500_000 + 50_000 + 150_000);
  }
});

test('validateExhibitionSubmission rejects paid exhibition with ticket validity under 3 hours', () => {
  const res = validateExhibitionSubmission(makeValidInput({ ticketPrice: 100_000, ticketValidityHours: 2 }));
  assert.equal(res.ok, false);
});

test('validateExhibitionSubmission enforces artwork quota and declared sculpture count', () => {
  const overMax = validateExhibitionSubmission(
    makeValidInput({ declaredTotalCount: 25, declaredPaintingCount: 24, declaredSculptureCount: 1 })
  );
  assert.equal(overMax.ok, false);

  const mismatchFlag = validateExhibitionSubmission(
    makeValidInput({ hasSculptures: false })
  );
  assert.equal(mismatchFlag.ok, false);

  const tooManySculptures = validateExhibitionSubmission(
    makeValidInput({ declaredTotalCount: 6, declaredPaintingCount: 0, hasPaintings: false, declaredSculptureCount: 6 })
  );
  assert.equal(tooManySculptures.ok, false);
});

test('isExhibitionTicketActive and computeExhibitionPhase evaluate timestamps accurately', () => {
  const now = 1_700_000_000_000;
  assert.equal(isExhibitionTicketActive({ status: 'paid', expiresAt: now + 1000 }, now), true);
  assert.equal(isExhibitionTicketActive({ status: 'paid', expiresAt: now - 1000 }, now), false);
  assert.equal(isExhibitionTicketActive({ status: 'pending', expiresAt: now + 1000 }, now), false);

  assert.equal(computeExhibitionPhase({ startsAt: now + 100, endsAt: now + 500 }, now), 'upcoming');
  assert.equal(computeExhibitionPhase({ startsAt: now - 100, endsAt: now + 500 }, now), 'live');
  assert.equal(computeExhibitionPhase({ startsAt: now - 500, endsAt: now - 100 }, now), 'ended');
});
