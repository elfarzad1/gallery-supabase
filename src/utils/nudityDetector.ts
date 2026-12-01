/**
 * Utility to analyze images for potential sensitive content (nudity / high skin-density).
 * Uses a combination of offscreen canvas pixel scanning (Skin Tone Detection) and metadata analysis.
 */

// Simple human skin tone range detection in HSV space or RGB boundaries
export function analyzeImageSkinTone(base64OrUrl: string): Promise<{ isFlagged: boolean; skinPercentage: number }> {
  return new Promise((resolve) => {
    // If it's not a valid base64 or image url, or is default/placeholder, skip
    if (!base64OrUrl || base64OrUrl.startsWith('http') && !base64OrUrl.includes(window.location.host) && !base64OrUrl.startsWith('data:')) {
      resolve({ isFlagged: false, skinPercentage: 0 });
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ isFlagged: false, skinPercentage: 0 });
          return;
        }

        // Downscale image for quick pixel analysis (performance optimization)
        canvas.width = 80;
        canvas.height = 80;
        ctx.drawImage(img, 0, 0, 80, 80);

        const imgData = ctx.getImageData(0, 0, 80, 80);
        const data = imgData.data;
        let skinPixels = 0;
        const totalPixels = 80 * 80;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];

          // Standard human skin color range heuristic in RGB space
          // Ref: Peer et al. skin detection algorithm
          const isSkinRGB = 
            r > 95 && g > 40 && b > 20 &&
            Math.max(r, g, b) - Math.min(r, g, b) > 15 &&
            Math.abs(r - g) > 15 &&
            r > g && r > b;

          if (isSkinRGB) {
            skinPixels++;
          }
        }

        const skinPercentage = (skinPixels / totalPixels) * 100;
        // Threshold for potential nudity flag: if more than 48% of the image contains skin tones
        const isFlagged = skinPercentage > 48;

        resolve({
          isFlagged,
          skinPercentage: Math.round(skinPercentage)
        });
      } catch {
        resolve({ isFlagged: false, skinPercentage: 0 });
      }
    };
    img.onerror = () => {
      resolve({ isFlagged: false, skinPercentage: 0 });
    };
    img.src = base64OrUrl;
  });
}

/**
 * Checks file name/metadata for sensitive keywords.
 */
export function containsSensitiveKeywords(text: string): boolean {
  const sensitiveKeywords = [
    'nude', 'naked', 'sex', 'adult', 'bikini', 'porno', 'underwear', 'lingerie',
    'برهنه', 'لخت', 'سکسی', 'پسکسی', 'پورن'
  ];
  const lowerText = text.toLowerCase();
  return sensitiveKeywords.some(keyword => lowerText.includes(keyword));
}
