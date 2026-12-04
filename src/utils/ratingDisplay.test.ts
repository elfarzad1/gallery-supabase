import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCardRatingBadge, formatSeoHealthScoreDisplay } from './ratingDisplay';

test('formatCardRatingBadge does not emit fake 5.0 when reviewCount is 0', () => {
  const faEmpty = formatCardRatingBadge(5.0, 0, true);
  assert.equal(faEmpty.hasReviews, false);
  assert.equal(faEmpty.label, 'ثبت نظر');
  assert.equal(faEmpty.countLabel, '');

  const enEmpty = formatCardRatingBadge(5.0, 0, false);
  assert.equal(enEmpty.hasReviews, false);
  assert.equal(enEmpty.label, 'Review');
  assert.equal(enEmpty.countLabel, '');
});

test('formatCardRatingBadge formats real ratings when reviews exist', () => {
  const faRated = formatCardRatingBadge(4.6, 12, true);
  assert.equal(faRated.hasReviews, true);
  assert.equal(faRated.label, (4.6).toLocaleString('fa-IR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  assert.equal(faRated.countLabel, (12).toLocaleString('fa-IR'));

  const enRated = formatCardRatingBadge(4, 3, false);
  assert.equal(enRated.hasReviews, true);
  assert.equal(enRated.label, '4.0');
  assert.equal(enRated.countLabel, '3');
});

test('formatSeoHealthScoreDisplay never falls back to fake 96 score', () => {
  assert.equal(formatSeoHealthScoreDisplay(undefined, false, true), '—');
  assert.equal(formatSeoHealthScoreDisplay(null, false, false), '—');
  assert.equal(formatSeoHealthScoreDisplay(undefined, true, true), '...');
  assert.equal(formatSeoHealthScoreDisplay(88, false, false), '88');
  assert.equal(formatSeoHealthScoreDisplay(0, false, false), '0');
});
