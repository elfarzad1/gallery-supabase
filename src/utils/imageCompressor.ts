/**
 * Client-side image optimization & compression strictly using Blob / File & Object URLs.
 * Base64 / Data URL conversion is intentionally avoided to prevent memory bloat and DB pollution.
 */

export const MAX_FILE_SIZE_MB = 10;
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10,485,760 bytes
export const MAX_UPLOAD_FILE_SIZE_BYTES = MAX_FILE_SIZE_BYTES;

export interface CompressBlobOptions {
  maxDimension?: number;
  quality?: number;
  targetMaxSizeBytes?: number;
  mimeType?: 'image/webp' | 'image/jpeg';
  preferWebp?: boolean;
}

export interface CompressedBlobResult {
  blob: Blob;
  wasCompressed: boolean;
  originalBytes: number;
  finalBytes: number;
  width: number;
  height: number;
}

export function getEstimatedByteSize(fileOrBlob: File | Blob): number {
  return fileOrBlob.size;
}

export function isFileExceedingLimit(fileOrBlob: File | Blob, maxBytes = MAX_FILE_SIZE_BYTES): boolean {
  return fileOrBlob.size > maxBytes;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function canvasToBlobAsync(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        // Fallback to JPEG if browser cannot encode requested mimeType
        if (mimeType !== 'image/jpeg') {
          canvas.toBlob(
            (fallbackBlob) => {
              if (fallbackBlob) resolve(fallbackBlob);
              else reject(new Error('امکان تبدیل بوم تصویر به فایل باینری (Blob) وجود ندارد.'));
            },
            'image/jpeg',
            quality
          );
        } else {
          reject(new Error('امکان تبدیل بوم تصویر به فایل باینری (Blob) وجود ندارد.'));
        }
      },
      mimeType,
      quality
    );
  });
}

/**
 * Compresses an image File/Blob down to targetMaxSizeBytes using Canvas + Object URLs + Blob output.
 * Never produces a Base64 Data URL.
 */
export async function compressImageToBlob(
  fileOrBlob: File | Blob,
  options: CompressBlobOptions = {}
): Promise<CompressedBlobResult> {
  const {
    maxDimension = 3840,
    quality = 0.9,
    targetMaxSizeBytes = MAX_FILE_SIZE_BYTES,
    mimeType = 'image/webp',
    preferWebp = true,
  } = options;

  const originalBytes = fileOrBlob.size;
  const objectUrl = URL.createObjectURL(fileOrBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('فایل تصویر انتخاب‌شده معتبر نیست یا قابل خواندن نیست.'));
      el.src = objectUrl;
    });

    const naturalW = img.naturalWidth || img.width || 1200;
    const naturalH = img.naturalHeight || img.height || 1200;

    let width = naturalW;
    let height = naturalH;

    if (width > maxDimension || height > maxDimension) {
      if (width > height) {
        height = Math.max(1, Math.round((height * maxDimension) / width));
        width = maxDimension;
      } else {
        width = Math.max(1, Math.round((width * maxDimension) / height));
        height = maxDimension;
      }
    }

    const needsResize = width !== naturalW || height !== naturalH;
    const exceedsTarget = originalBytes > targetMaxSizeBytes;
    const wantsWebpConversion =
      preferWebp &&
      mimeType === 'image/webp' &&
      fileOrBlob.type !== 'image/webp' &&
      originalBytes > 80 * 1024;

    // If file already fits size, dimension, and format limits, preserve original File/Blob directly
    if (!exceedsTarget && !needsResize && !wantsWebpConversion) {
      return {
        blob: fileOrBlob,
        wasCompressed: false,
        originalBytes,
        finalBytes: originalBytes,
        width: naturalW,
        height: naturalH,
      };
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      if (!exceedsTarget) {
        return {
          blob: fileOrBlob,
          wasCompressed: false,
          originalBytes,
          finalBytes: originalBytes,
          width: naturalW,
          height: naturalH,
        };
      }
      throw new Error('مرورگر امکان پردازش و فشرده‌سازی تصویر را ندارد.');
    }

    const renderPass = async (w: number, h: number, q: number): Promise<Blob> => {
      canvas.width = w;
      canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);
      return canvasToBlobAsync(canvas, mimeType, q);
    };

    let currentQuality = quality;
    let currentW = width;
    let currentH = height;
    let bestBlob = await renderPass(currentW, currentH, currentQuality);

    // Iteratively compress until size <= targetMaxSizeBytes
    let iteration = 0;
    const maxIterations = 16;
    while (bestBlob.size > targetMaxSizeBytes && iteration < maxIterations) {
      iteration++;
      currentQuality = Math.max(0.38, currentQuality - 0.06);
      if (iteration >= 2 || bestBlob.size > targetMaxSizeBytes * 1.25) {
        currentW = Math.max(200, Math.round(currentW * 0.8));
        currentH = Math.max(200, Math.round(currentH * 0.8));
      }
      bestBlob = await renderPass(currentW, currentH, currentQuality);
      if (bestBlob.size > targetMaxSizeBytes && mimeType !== 'image/jpeg') {
        const jpegCandidate = await canvasToBlobAsync(canvas, 'image/jpeg', currentQuality);
        if (jpegCandidate.size < bestBlob.size) {
          bestBlob = jpegCandidate;
        }
      }
    }

    // If compressed output somehow grew larger than an already-under-limit original file, keep original
    if (!exceedsTarget && bestBlob.size >= originalBytes) {
      return {
        blob: fileOrBlob,
        wasCompressed: false,
        originalBytes,
        finalBytes: originalBytes,
        width: naturalW,
        height: naturalH,
      };
    }

    return {
      blob: bestBlob,
      wasCompressed: true,
      originalBytes,
      finalBytes: bestBlob.size,
      width: currentW,
      height: currentH,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Preloads an image into browser cache so it's instantly available when transitioning screens.
 */
const imageCache = new Map<string, HTMLImageElement>();

export function preloadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (!src) {
      reject(new Error('No image URL provided'));
      return;
    }

    if (imageCache.has(src)) {
      const cached = imageCache.get(src)!;
      if (cached.complete) {
        resolve(cached);
        return;
      }
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => {
      const fallbackImg = new Image();
      fallbackImg.onload = () => {
        imageCache.set(src, fallbackImg);
        resolve(fallbackImg);
      };
      fallbackImg.onerror = (err) => reject(err);
      fallbackImg.src = src;
    };
    img.src = src;
  });
}
