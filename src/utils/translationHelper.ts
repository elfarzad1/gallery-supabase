/**
 * Real-time client-side translation utility.
 * Uses Google Translate's public gtx endpoint to translate between English and Farsi.
 */
export async function translateText(text: string, targetLang: 'fa' | 'en'): Promise<string> {
  const trimmed = text?.trim();
  if (!trimmed) return '';

  try {
    // 1. Try proxying through our own backend server first (extremely robust, bypasses network filters & CORS)
    try {
      const response = await fetch('/api/translate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: trimmed, targetLang }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data && data.translatedText) {
          return data.translatedText;
        }
      }
    } catch {
      // Backend proxy fallback ignored
    }

    // 2. Fallback: Direct client-side fetch to Google Translate API
    const sl = targetLang === 'fa' ? 'en' : 'fa';
    const tl = targetLang;

    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&q=${encodeURIComponent(trimmed)}`;
    
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`);
    }

    const data = await response.json();
    if (data && data[0]) {
      // Reassemble translated parts
      const translation = data[0].map((part: any) => part[0]).join('');
      return translation;
    }
    
    return trimmed;
  } catch {
    return trimmed; // fallback to original text on failure
  }
}
