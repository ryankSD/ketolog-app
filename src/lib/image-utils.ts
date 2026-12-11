export interface CompressedImageResult {
  mimeType: string;
  data: string;
  previewUrl: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image.'));
    img.src = src;
  });
}

/**
 * Resizes and compresses a camera/gallery photo client-side so large phone
 * photos stay crisp enough to read Nutrition Facts labels while fitting well
 * under API payload limits.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 1600,
  quality = 0.85
): Promise<CompressedImageResult> {
  const originalDataUrl = await readFileAsDataUrl(file);

  try {
    const img = await loadImage(originalDataUrl);
    const { naturalWidth: width, naturalHeight: height } = img;

    if (!width || !height) {
      throw new Error('Invalid image dimensions.');
    }

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable.');
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);
    const jpegDataUrl = canvas.toDataURL('image/jpeg', quality);
    const base64 = jpegDataUrl.split(',')[1] || '';

    if (!base64) {
      throw new Error('Failed to encode compressed JPEG.');
    }

    return {
      mimeType: 'image/jpeg',
      data: base64,
      previewUrl: jpegDataUrl,
    };
  } catch {
    // Graceful fallback if browser cannot canvas-decode (e.g. raw HEIC)
    const commaIdx = originalDataUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? originalDataUrl.slice(commaIdx + 1) : '';
    const mimeType = file.type || 'image/jpeg';
    return {
      mimeType,
      data: base64,
      previewUrl: originalDataUrl,
    };
  }
}
