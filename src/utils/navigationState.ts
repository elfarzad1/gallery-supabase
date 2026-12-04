export function resolveLanguageFromLocation(
  search: string,
  docLang?: string | null
): 'fa' | 'en' {
  const params = new URLSearchParams(search || '');
  const langParam = params.get('lang');
  if (langParam === 'en' || langParam === 'fa') {
    return langParam;
  }
  return docLang === 'en' ? 'en' : 'fa';
}

const IMMERSIVE_STUDIO_PREFIXES = [
  '/dotgallery/studio/room',
  '/decor/studio/room',
  '/premade-decor',
  '/dotgallery/studio/compare',
  '/decor/studio/compare',
  '/final-selection-test',
  '/dotgallery/studio/exhibition',
  '/decor/studio/exhibition',
  '/rug-expo',
];

export function shouldHideGlobalDock(
  pathname: string,
  search: string,
  historyState?: Record<string, unknown> | null
): boolean {
  const params = new URLSearchParams(search || '');
  if (params.get('view') === 'sim' || Boolean(historyState?.npvSim)) {
    return true;
  }
  if (params.get('step') === 'sim' || Boolean(historyState?.npvSelection)) {
    return true;
  }
  const normalizedPath = (pathname || '/').toLowerCase();
  return IMMERSIVE_STUDIO_PREFIXES.some(
    (prefix) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`)
  );
}
