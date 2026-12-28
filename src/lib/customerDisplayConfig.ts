import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import type { ModuleRecord } from '../types';
import { db } from './firebase';

export interface CustomerDisplayPoster {
  id: string;
  name: string;
  dataUrl: string;
}

export interface CustomerDisplayConfig {
  showPromo: boolean;
  promoHeader: string;
  promoMainTitle: string;
  promoLabel: string;
  promoDiscountBadge: string;
  promoBadgeSub: string;
  promoTagline: string;
  showQris: boolean;
  qrisMethodLabel: string;
  qrisCaption: string;
  qrisPayload: string;
  qrisImageDataUrl?: string;
  showPointsInfo: boolean;
  pointRedeemValue: number; // Nilai tukar 1 poin ke Rupiah (mis. 100 = Rp 100 / poin)
  tickerMessages: string[];
  tickerSpeedSeconds: number;
  defaultCustomerLabel: string;
  accentTheme: 'royal_magenta' | 'emerald_navy' | 'indigo_coral';
  promoSlides?: string[];
  promoPosters?: CustomerDisplayPoster[];
  slideIntervalSeconds?: number;
}

export const DEFAULT_CUSTOMER_DISPLAY_CONFIG: CustomerDisplayConfig = {
  showPromo: true,
  promoHeader: 'PROMO SPESIAL',
  promoMainTitle: 'AKHIR TAHUN',
  promoLabel: 'DISKON S/D',
  promoDiscountBadge: '25%',
  promoBadgeSub: 'ALL ITEMS',
  promoTagline: 'Belanja Hemat Setiap Hari',
  showQris: true,
  qrisMethodLabel: 'QRIS',
  qrisCaption: 'Scan QRIS di Sini',
  qrisPayload:
    '00020101021126570011ID.RFDSTORE.WWW01189360091530000000000209RFDSTORE0303UMI51440014ID.CO.QRIS.WWW0215ID10200123456780303UMI5204541153033605802ID5909RFD STORE6009MAJALENGKA6304A1B2',
  qrisImageDataUrl: '',
  showPointsInfo: true,
  pointRedeemValue: 100,
  tickerMessages: [
    'Promo Spesial Akhir Tahun! Diskon hingga 25% untuk semua produk',
    'Belanja lebih hemat hanya di RFD Store',
    'Tukarkan poin member Anda langsung di kasir untuk potongan belanja',
    'Terima kasih telah berbelanja',
  ],
  tickerSpeedSeconds: 26,
  defaultCustomerLabel: 'Pelanggan Umum',
  accentTheme: 'royal_magenta',
  promoSlides: [
    'DISKON MEMBER HINGGA 5% SETIAP HARI',
    'TERIMA PEMBAYARAN TUNAI, QRIS & TRANSFER BANK',
    'KUMPULKAN POIN BELANJA & TUKAR HADIAH LANGSUNG',
  ],
  promoPosters: [],
  slideIntervalSeconds: 5,
};

export interface CustomerDisplayCartItem {
  name: string;
  qty: number;
  unitName: string;
  unitPrice: number;
  subtotal: number;
  discount?: number;
}

export interface CustomerDisplayLiveState {
  storeName: string;
  invoicePreview: string;
  cashierName: string;
  branchName: string;
  customerName: string;
  customerMemberType: string;
  customerPoints: number;
  pointsUsed: number;
  pointsEarned: number;
  paymentMethod: 'tunai' | 'qris' | 'ewallet' | 'transfer' | 'piutang';
  items: CustomerDisplayCartItem[];
  subtotal: number;
  memberDiscountAmount: number;
  memberDiscountPercent: number;
  pointsDiscountAmount: number;
  generalDiscountAmount: number;
  discountTotal: number;
  taxEnabled: boolean;
  taxRate: number;
  taxAmount: number;
  grandTotal: number;
  paidAmount: number;
  changeAmount: number;
  splitPayments?: Array<{ method: string; amount: number }>;
  isCompleted?: boolean;
  updatedAt: number;
}

export const CUSTOMER_DISPLAY_CHANNEL = 'rfd_customer_display_channel';
export const CUSTOMER_DISPLAY_LIVE_KEY = 'rfd_customer_display_live_v1';
export const CUSTOMER_DISPLAY_CFG_KEY = 'rfd_customer_display_cfg_v1';
export const CUSTOMER_DISPLAY_QRIS_IMG_KEY = 'rfd_customer_display_qris_img_v1';
export const CUSTOMER_DISPLAY_LIVE_DOC_ID = 'CUSTOMER_DISPLAY_LIVE';

export function loadCustomerDisplayConfig(records: ModuleRecord[]): {
  config: CustomerDisplayConfig;
  recordId?: string;
} {
  let localQrisImg = '';
  try {
    localQrisImg = window.localStorage.getItem(CUSTOMER_DISPLAY_QRIS_IMG_KEY) || '';
  } catch {
    localQrisImg = '';
  }

  const rec = records.find((r) => r.module === 'app_settings' && r.code === 'CUSTOMER_DISPLAY_CFG');
  if (rec?.payloadJson) {
    try {
      const parsed = JSON.parse(rec.payloadJson) as Partial<CustomerDisplayConfig>;
      return {
        config: {
          ...DEFAULT_CUSTOMER_DISPLAY_CONFIG,
          ...parsed,
          qrisImageDataUrl: parsed.qrisImageDataUrl || localQrisImg || '',
          tickerMessages:
            Array.isArray(parsed.tickerMessages) && parsed.tickerMessages.length > 0
              ? parsed.tickerMessages
              : DEFAULT_CUSTOMER_DISPLAY_CONFIG.tickerMessages,
        },
        recordId: rec.id,
      };
    } catch {
      // Fallback to localStorage or defaults
    }
  }

  try {
    const raw = window.localStorage.getItem(CUSTOMER_DISPLAY_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CustomerDisplayConfig>;
      return {
        config: {
          ...DEFAULT_CUSTOMER_DISPLAY_CONFIG,
          ...parsed,
          qrisImageDataUrl: parsed.qrisImageDataUrl || localQrisImg || '',
        },
        recordId: rec?.id,
      };
    }
  } catch {
    // ignore storage access issues
  }

  return {
    config: { ...DEFAULT_CUSTOMER_DISPLAY_CONFIG, qrisImageDataUrl: localQrisImg || '' },
    recordId: rec?.id,
  };
}

export function broadcastCustomerDisplayState(
  state: CustomerDisplayLiveState,
  config: CustomerDisplayConfig,
): void {
  try {
    window.localStorage.setItem(CUSTOMER_DISPLAY_LIVE_KEY, JSON.stringify(state));
    window.localStorage.setItem(CUSTOMER_DISPLAY_CFG_KEY, JSON.stringify(config));
    if (config.qrisImageDataUrl) {
      window.localStorage.setItem(CUSTOMER_DISPLAY_QRIS_IMG_KEY, config.qrisImageDataUrl);
    }
  } catch {
    // ignore quota errors
  }

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(CUSTOMER_DISPLAY_CHANNEL);
      ch.postMessage({ type: 'SYNC', state, config });
      ch.close();
    } catch {
      // ignore unsupported environments
    }
  }
}

const liveDocKnownExists = new Map<string, boolean>();
const lastPushedDisplayPayload = new Map<string, string>();

export async function pushLiveCustomerDisplayToFirestore(
  uid: string,
  state: CustomerDisplayLiveState,
): Promise<void> {
  if (!uid) return;
  try {
    // Trim item list if extremely large so payloadJson always fits well inside 8000 chars rule limit
    let items = state.items.map((it) => ({
      name: it.name.slice(0, 60),
      qty: it.qty,
      unitName: it.unitName.slice(0, 16),
      unitPrice: it.unitPrice,
      subtotal: it.subtotal,
      discount: it.discount || 0,
    }));
    let payloadStr = JSON.stringify({ ...state, items });
    while (payloadStr.length > 7400 && items.length > 1) {
      items = items.slice(0, items.length - 1);
      payloadStr = JSON.stringify({ ...state, items });
    }
    if (payloadStr.length > 7800) {
      payloadStr = JSON.stringify({ ...state, items: items.slice(0, 8) });
    }

    // Deduplicate identical payloads to avoid wasted Firestore writes (ignore volatile updatedAt field)
    const semanticSig = JSON.stringify({ ...state, updatedAt: 0, items });
    if (lastPushedDisplayPayload.get(uid) === semanticSig) {
      return;
    }

    const ref = doc(db, 'stores', uid, 'moduleRecords', CUSTOMER_DISPLAY_LIVE_DOC_ID);
    const known = liveDocKnownExists.get(uid);
    const nowIso = new Date().toISOString().slice(0, 32);

    if (known === true) {
      await updateDoc(ref, {
        code: CUSTOMER_DISPLAY_LIVE_DOC_ID,
        title: 'Live Customer Display',
        status: state.isCompleted ? 'selesai' : 'aktif',
        amount: Number(state.grandTotal) || 0,
        date: nowIso,
        payloadJson: payloadStr,
        updatedAt: serverTimestamp(),
      });
      lastPushedDisplayPayload.set(uid, semanticSig);
      return;
    }

    const snap = await getDoc(ref);
    if (snap.exists()) {
      liveDocKnownExists.set(uid, true);
      await updateDoc(ref, {
        code: CUSTOMER_DISPLAY_LIVE_DOC_ID,
        title: 'Live Customer Display',
        status: state.isCompleted ? 'selesai' : 'aktif',
        amount: Number(state.grandTotal) || 0,
        date: nowIso,
        payloadJson: payloadStr,
        updatedAt: serverTimestamp(),
      });
      lastPushedDisplayPayload.set(uid, semanticSig);
    } else {
      await setDoc(ref, {
        ownerId: uid,
        module: 'app_settings',
        code: CUSTOMER_DISPLAY_LIVE_DOC_ID,
        title: 'Live Customer Display',
        partnerName: (state.customerName || 'Pelanggan Umum').slice(0, 120),
        status: state.isCompleted ? 'selesai' : 'aktif',
        amount: Number(state.grandTotal) || 0,
        secondaryAmount: 0,
        date: nowIso,
        payloadJson: payloadStr,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      liveDocKnownExists.set(uid, true);
      lastPushedDisplayPayload.set(uid, semanticSig);
    }
  } catch {
    // Silent best-effort sync so POS checkout never blocks
  }
}

export function readCachedCustomerDisplaySnapshot(): {
  state: CustomerDisplayLiveState | null;
  config: CustomerDisplayConfig;
} {
  let state: CustomerDisplayLiveState | null = null;
  let config: CustomerDisplayConfig = DEFAULT_CUSTOMER_DISPLAY_CONFIG;

  try {
    const rawState = window.localStorage.getItem(CUSTOMER_DISPLAY_LIVE_KEY);
    if (rawState) state = JSON.parse(rawState) as CustomerDisplayLiveState;
  } catch {
    state = null;
  }

  try {
    const rawCfg = window.localStorage.getItem(CUSTOMER_DISPLAY_CFG_KEY);
    const qrisImg = window.localStorage.getItem(CUSTOMER_DISPLAY_QRIS_IMG_KEY) || '';
    if (rawCfg) {
      const parsed = JSON.parse(rawCfg) as Partial<CustomerDisplayConfig>;
      config = {
        ...DEFAULT_CUSTOMER_DISPLAY_CONFIG,
        ...parsed,
        qrisImageDataUrl: parsed.qrisImageDataUrl || qrisImg || '',
      };
    } else if (qrisImg) {
      config = { ...DEFAULT_CUSTOMER_DISPLAY_CONFIG, qrisImageDataUrl: qrisImg };
    }
  } catch {
    config = DEFAULT_CUSTOMER_DISPLAY_CONFIG;
  }

  return { state, config };
}

export function compressQrisImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar QRIS.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.onload = () => {
        const maxSize = 240;
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(64, Math.round(img.width * scale));
        const h = Math.max(64, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        // Try webp first, fallback jpeg for compact <= 4500 chars payloadJson compatibility
        let out = canvas.toDataURL('image/webp', 0.72);
        if (out.length > 5200) {
          out = canvas.toDataURL('image/jpeg', 0.65);
        }
        resolve(out);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function compressPosterImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar poster.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar poster tidak valid.'));
      img.onload = () => {
        const maxW = 720;
        const maxH = 540;
        const scale = Math.min(1, maxW / img.width, maxH / img.height);
        const w = Math.max(120, Math.round(img.width * scale));
        const h = Math.max(90, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let quality = 0.78;
        let out = canvas.toDataURL('image/webp', quality);
        if (!out.startsWith('data:image/webp')) {
          out = canvas.toDataURL('image/jpeg', 0.72);
        }
        while (out.length > 42000 && quality > 0.32) {
          quality -= 0.12;
          out = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(out);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

