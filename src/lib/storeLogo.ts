import type { ModuleRecord } from '../types';

export const DEFAULT_STORE_LOGO_URL = '/assets/aistudio/RFD_STORE_PINK_TP_44ea8871.png';
export const STORE_LOGO_CODE = 'STORE_LOGO';

export function loadStoreLogo(records?: ModuleRecord[]): {
  logoUrl: string;
  isCustom: boolean;
  recordId?: string;
} {
  const rec = (records || []).find((r) => r.module === 'app_settings' && r.code === STORE_LOGO_CODE);
  if (!rec?.payloadJson) {
    return { logoUrl: DEFAULT_STORE_LOGO_URL, isCustom: false, recordId: rec?.id };
  }
  try {
    const parsed = JSON.parse(rec.payloadJson) as { logoDataUrl?: string };
    const url = (parsed.logoDataUrl || '').trim();
    if (url && (url.startsWith('data:image/') || url.startsWith('https://') || url.startsWith('/'))) {
      return { logoUrl: url, isCustom: true, recordId: rec.id };
    }
  } catch {
    // ignore invalid json
  }
  return { logoUrl: DEFAULT_STORE_LOGO_URL, isCustom: false, recordId: rec.id };
}

/**
 * Compresses uploaded store logo while preserving alpha transparency
 * so it comfortably fits inside Firestore moduleRecords.payloadJson (250KB limit).
 */
export function compressStoreLogoFile(file: File, maxChars = 190000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file logo.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Data gambar tidak valid.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung. Gunakan PNG, JPG, atau WEBP.'));
      img.onload = () => {
        const tryEncode = (maxDim: number, quality: number, mime: 'image/webp' | 'image/png' | 'image/jpeg'): string => {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return src;
          ctx.clearRect(0, 0, w, h);
          if (mime === 'image/jpeg') {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
          }
          ctx.drawImage(img, 0, 0, w, h);
          return mime === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL(mime, quality);
        };

        const attempts: Array<[number, number, 'image/webp' | 'image/png' | 'image/jpeg']> = [
          [480, 0.88, 'image/webp'],
          [380, 0.82, 'image/webp'],
          [320, 0.75, 'image/webp'],
          [280, 1.0, 'image/png'],
          [220, 1.0, 'image/png'],
          [320, 0.78, 'image/jpeg'],
          [240, 0.65, 'image/jpeg'],
        ];

        for (const [dim, q, mime] of attempts) {
          const out = tryEncode(dim, q, mime);
          if (out.length <= maxChars) {
            resolve(out);
            return;
          }
        }
        reject(new Error('Ukuran file logo terlalu besar. Gunakan gambar yang lebih sederhana (maks ~2 MB).'));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
