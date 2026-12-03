import crypto from 'node:crypto';

export function buildCatalogProductsEtag(scopeKey: string, serializedBody: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(scopeKey)
    .update('\0')
    .update(serializedBody)
    .digest('hex')
    .slice(0, 16);
  return `W/"${digest}"`;
}

function normalizeEtagToken(token: string): string {
  return token.trim().replace(/^W\//, '');
}

export function isIfNoneMatchHit(
  ifNoneMatchHeader: string | string[] | undefined,
  currentEtag: string
): boolean {
  if (!ifNoneMatchHeader || !currentEtag) return false;
  const headerStr = Array.isArray(ifNoneMatchHeader)
    ? ifNoneMatchHeader.join(',')
    : ifNoneMatchHeader;
  const normalizedTarget = normalizeEtagToken(currentEtag);

  return headerStr.split(',').some((candidate) => {
    const trimmed = candidate.trim();
    if (!trimmed) return false;
    if (trimmed === '*') return true;
    return normalizeEtagToken(trimmed) === normalizedTarget;
  });
}
