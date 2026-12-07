/**
 * Fast dictionary-first translation utility with bounded server proxy fallback.
 * Eliminates blocking external Google Translate round-trips in the browser.
 */
const TRANSLATION_CACHE = new Map<string, string>();

const INSTANT_GALLERY_PHRASES: Array<[string, string]> = [
  ['مجسمه برنز', 'Bronze Sculpture'],
  ['مجسمه سنگی', 'Stone Sculpture'],
  ['مجسمه چوبی', 'Wood Sculpture'],
  ['مجسمه مدرن', 'Modern Sculpture'],
  ['تابلو نقاشی', 'Painting Canvas'],
  ['نقاشی مدرن', 'Modern Painting'],
  ['نقاشی خط', 'Calligraphy Painting'],
  ['فرش دستباف', 'Handwoven Rug'],
  ['تابلو فرش', 'Pictorial Rug'],
  ['گلیم اصیل', 'Authentic Kilim'],
  ['چیدمان و مجسمه', 'Installation & Sculpture'],
  ['اثر هنری معاصر', 'Contemporary Artwork'],
];

const WORD_GLOSSARY_FA_TO_EN: Record<string, string> = {
  'مجسمه': 'Sculpture',
  'تابلو': 'Artwork',
  'نقاشی': 'Painting',
  'فرش': 'Rug',
  'قالی': 'Carpet',
  'گلیم': 'Kilim',
  'مدرن': 'Modern',
  'کلاسیک': 'Classic',
  'معاصر': 'Contemporary',
  'دستباف': 'Handwoven',
  'برنز': 'Bronze',
  'سنگ': 'Stone',
  'چوب': 'Wood',
  'سرامیک': 'Ceramic',
  'شیشه': 'Glass',
  'بوم': 'Canvas',
  'اکریلیک': 'Acrylic',
  'رنگ روغن': 'Oil',
  'ابریشم': 'Silk',
  'پشم': 'Wool',
  'طلایی': 'Gold',
  'لاجوردی': 'Cobalt Blue',
  'فیروزه‌ای': 'Turquoise',
};

const WORD_GLOSSARY_EN_TO_FA: Record<string, string> = Object.fromEntries(
  Object.entries(WORD_GLOSSARY_FA_TO_EN).map(([fa, en]) => [en.toLowerCase(), fa])
);

function tryInstantLocalTranslation(trimmed: string, targetLang: 'fa' | 'en'): string | null {
  const normalized = trimmed.replace(/\s+/g, ' ').trim();
  const lower = normalized.toLowerCase();

  for (const [fa, en] of INSTANT_GALLERY_PHRASES) {
    if (targetLang === 'en' && normalized === fa) return en;
    if (targetLang === 'fa' && lower === en.toLowerCase()) return fa;
  }

  if (targetLang === 'en' && WORD_GLOSSARY_FA_TO_EN[normalized]) {
    return WORD_GLOSSARY_FA_TO_EN[normalized];
  }
  if (targetLang === 'fa' && WORD_GLOSSARY_EN_TO_FA[lower]) {
    return WORD_GLOSSARY_EN_TO_FA[lower];
  }

  return null;
}

export async function translateText(text: string, targetLang: 'fa' | 'en'): Promise<string> {
  const trimmed = text?.trim();
  if (!trimmed) return '';

  const cacheKey = `${targetLang}::${trimmed}`;
  const cached = TRANSLATION_CACHE.get(cacheKey);
  if (cached) return cached;

  const instant = tryInstantLocalTranslation(trimmed, targetLang);
  if (instant) {
    TRANSLATION_CACHE.set(cacheKey, instant);
    return instant;
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2500);
    try {
      const response = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed, targetLang }),
        signal: controller.signal,
      });

      if (response.ok) {
        const data = await response.json();
        if (data && data.translatedText) {
          TRANSLATION_CACHE.set(cacheKey, data.translatedText);
          return data.translatedText;
        }
      }
    } finally {
      window.clearTimeout(timer);
    }

    return trimmed;
  } catch {
    return trimmed;
  }
}
