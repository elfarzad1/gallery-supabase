import test from 'node:test';
import assert from 'node:assert/strict';
import type { UserProfile } from '../types/database';
import {
  buildArtworkCountBySeller,
  getEligibleGalleryArtists,
  getHomeArtistsWithArtworks,
} from './artistDirectory';

function makeArtist(uid: string, displayName: string, extra: Partial<UserProfile> = {}): UserProfile {
  return {
    uid,
    email: `${uid}@example.com`,
    displayName,
    role: 'seller',
    favorites: [],
    createdAt: 0,
    isSuspended: false,
    ...extra,
  };
}

test('buildArtworkCountBySeller counts artworks per sellerId', () => {
  const counts = buildArtworkCountBySeller([
    { sellerId: 'a1' },
    { sellerId: 'a1' },
    { sellerId: 'a3' },
  ]);
  assert.equal(counts.get('a1'), 2);
  assert.equal(counts.get('a2'), undefined);
  assert.equal(counts.get('a3'), 1);
});

test('getEligibleGalleryArtists filters active sellers with non-empty display names', () => {
  const profiles: UserProfile[] = [
    makeArtist('s1', 'Claude Monet'),
    makeArtist('s2', 'Suspended Artist', { isSuspended: true }),
    makeArtist('s3', '   '),
    makeArtist('v1', 'Visitor User', { role: 'visitor' }),
  ];
  const eligible = getEligibleGalleryArtists(profiles);
  assert.deepEqual(
    eligible.map((a) => a.uid),
    ['s1']
  );
});

test('getHomeArtistsWithArtworks excludes artists who have 0 uploaded artworks and respects limit', () => {
  const artists = [
    makeArtist('s1', 'Claude Monet'),
    makeArtist('s2', 'Julian Beever'),
    makeArtist('s3', 'Leonardo da Vinci'),
    makeArtist('s4', 'Salvador Dalí'),
  ];
  const counts = buildArtworkCountBySeller([
    { sellerId: 's1' },
    { sellerId: 's3' },
    { sellerId: 's4' },
  ]);

  const homeArtists = getHomeArtistsWithArtworks(artists, counts, 2);
  assert.deepEqual(
    homeArtists.map((a) => a.uid),
    ['s1', 's3']
  );

  const allWithArtworks = getHomeArtistsWithArtworks(artists, counts);
  assert.deepEqual(
    allWithArtworks.map((a) => a.uid),
    ['s1', 's3', 's4']
  );
  assert.equal(
    allWithArtworks.some((a) => a.uid === 's2'),
    false
  );
});
