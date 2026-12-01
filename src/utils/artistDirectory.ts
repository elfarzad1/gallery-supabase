import type { ProductItem, UserProfile } from '../types/database';

export function buildArtworkCountBySeller(
  artworks: Pick<ProductItem, 'sellerId'>[]
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const artwork of artworks) {
    if (!artwork.sellerId) continue;
    counts.set(artwork.sellerId, (counts.get(artwork.sellerId) || 0) + 1);
  }
  return counts;
}

export function getEligibleGalleryArtists(profiles: UserProfile[]): UserProfile[] {
  return profiles
    .filter(
      (profile) =>
        profile.role === 'seller' &&
        !profile.isSuspended &&
        Boolean(profile.displayName?.trim())
    )
    .sort((first, second) =>
      first.displayName.localeCompare(second.displayName, 'fa', { sensitivity: 'base' })
    );
}

export function getHomeArtistsWithArtworks(
  artists: UserProfile[],
  artworkCounts: Map<string, number>,
  limit?: number
): UserProfile[] {
  const withArtworks = artists.filter((artist) => (artworkCounts.get(artist.uid) || 0) > 0);
  if (typeof limit === 'number' && limit >= 0) {
    return withArtworks.slice(0, limit);
  }
  return withArtworks;
}
