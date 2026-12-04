export interface CardRatingBadge {
  hasReviews: boolean;
  label: string;
  countLabel: string;
}

export function formatCardRatingBadge(
  avgRating: number,
  reviewCount: number,
  isFa: boolean
): CardRatingBadge {
  if (Number.isFinite(reviewCount) && reviewCount > 0 && Number.isFinite(avgRating)) {
    const locale = isFa ? 'fa-IR' : 'en-US';
    return {
      hasReviews: true,
      label: avgRating.toLocaleString(locale, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }),
      countLabel: reviewCount.toLocaleString(locale),
    };
  }

  return {
    hasReviews: false,
    label: isFa ? 'ثبت نظر' : 'Review',
    countLabel: '',
  };
}

export function formatSeoHealthScoreDisplay(
  healthScore: number | undefined | null,
  loadingAudit: boolean,
  isFa: boolean
): string {
  if (typeof healthScore === 'number' && Number.isFinite(healthScore)) {
    const clamped = Math.max(0, Math.min(100, Math.round(healthScore)));
    return clamped.toLocaleString(isFa ? 'fa-IR' : 'en-US');
  }
  if (loadingAudit) {
    return '...';
  }
  return '—';
}
