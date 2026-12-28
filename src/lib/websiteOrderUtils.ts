import type { CashAccount, ModuleRecord } from '../types';

export interface WebsiteOrderItemPayload {
  productId: string;
  sku: string;
  name: string;
  unitName: string;
  qty: number;
  unitPrice: number;
  costPrice: number;
  subtotal: number;
  isService?: boolean;
}

export type WebsitePaymentStatus =
  | 'menunggu'
  | 'menunggu_acc'
  | 'dibayar'
  | 'ditolak'
  | 'cod';

export interface WebsiteOrderPayload {
  items: WebsiteOrderItemPayload[];
  deliveryType: 'antar' | 'ambil';
  buyerPhone: string;
  buyerAddr: string;
  paymentMethod: 'qris' | 'transfer' | 'cod';
  paymentStatus: WebsitePaymentStatus;
  paymentAccount?: string;
  paymentRef?: string;
  senderName?: string;
  paidAt?: string;
  paymentProofDataUrl?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  rejectReason?: string;
  subtotal?: number;
  shippingFee?: number;
  discount?: number;
}

export function parseWebsiteOrderPayload(record: ModuleRecord): WebsiteOrderPayload | null {
  if (!record.payloadJson) return null;
  try {
    const parsed = JSON.parse(record.payloadJson) as Partial<WebsiteOrderPayload>;
    if (!parsed || typeof parsed !== 'object') return null;
    const validStatuses: WebsitePaymentStatus[] = [
      'menunggu',
      'menunggu_acc',
      'dibayar',
      'ditolak',
      'cod',
    ];
    return {
      items: Array.isArray(parsed.items) ? parsed.items : [],
      deliveryType: parsed.deliveryType === 'ambil' ? 'ambil' : 'antar',
      buyerPhone: parsed.buyerPhone || '',
      buyerAddr: parsed.buyerAddr || '',
      paymentMethod:
        parsed.paymentMethod === 'qris' || parsed.paymentMethod === 'cod'
          ? parsed.paymentMethod
          : 'transfer',
      paymentStatus: validStatuses.includes(parsed.paymentStatus as WebsitePaymentStatus)
        ? (parsed.paymentStatus as WebsitePaymentStatus)
        : 'menunggu',
      paymentAccount: parsed.paymentAccount || '',
      paymentRef: parsed.paymentRef || '',
      senderName: parsed.senderName || '',
      paidAt: parsed.paidAt || '',
      paymentProofDataUrl: parsed.paymentProofDataUrl || '',
      verifiedBy: parsed.verifiedBy || '',
      verifiedAt: parsed.verifiedAt || '',
      rejectReason: parsed.rejectReason || '',
      subtotal: Number(parsed.subtotal || 0),
      shippingFee: Number(parsed.shippingFee || 0),
      discount: Number(parsed.discount || 0),
    };
  } catch {
    return null;
  }
}

export function compressImageToDataUrl(
  file: File,
  maxDimension = 900,
  quality = 0.7,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal memproses gambar.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function compressDataUrlForFirestore(dataUrl: string, maxChars = 110000): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Gambar tidak valid atau format tidak didukung.'));
    img.onload = () => {
      const attempts: Array<[number, number]> = [
        [600, 0.8],
        [500, 0.74],
        [420, 0.68],
        [360, 0.6],
        [300, 0.54],
        [240, 0.48],
      ];
      for (const [maxDim, quality] of attempts) {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal memproses gambar.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const out = canvas.toDataURL('image/jpeg', quality);
        if (out.length <= maxChars) {
          resolve(out);
          return;
        }
      }
      reject(new Error('Ukuran gambar tetap terlalu besar setelah dikompres.'));
    };
    img.src = dataUrl;
  });
}

export function getStoreTransferDestinations(cashAccounts: CashAccount[], bankInfoText?: string) {
  const fromAccounts = cashAccounts
    .filter((a) => a.type === 'bank' || a.type === 'ewallet')
    .map((a) => {
      const digitsMatch = a.name.match(/\d{6,}/);
      return {
        id: a.id,
        label: a.name,
        accountNumber: digitsMatch ? digitsMatch[0] : a.code || a.name,
        type: a.type,
      };
    });

  const customBank = (bankInfoText || '').trim();
  if (customBank && !fromAccounts.some((a) => customBank.includes(a.accountNumber || a.label))) {
    fromAccounts.unshift({
      id: 'web-bank-primary',
      label: customBank,
      accountNumber: customBank,
      type: 'bank',
    });
  }

  return fromAccounts;
}

export function playNewOrderChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [880, 1174.66, 1396.91];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.001, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.26);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore autoplay restriction before user interaction
  }
}
