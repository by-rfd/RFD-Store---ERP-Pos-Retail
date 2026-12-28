import type { ModuleRecord } from '../types';

/* =====================================================================
 * 1. PENGATURAN POIN PELANGGAN / TRANSAKSI (Screenshot 6)
 * ===================================================================== */
export type PointSettingMode = 'none' | 'discount' | 'customer_group' | 'gift' | 'item';

export interface PointSettingsConfig {
  mode: PointSettingMode;
  amountPerPoint: number; // 1 Point Setiap Kelipatan Faktur
  collectStart: string; // YYYY-MM-DD (MPD)
  collectEnd: string; // YYYY-MM-DD (MPS)
  redeemStart: string; // YYYY-MM-DD (TTD)
  redeemEnd: string; // YYYY-MM-DD (TTS)
  nonMemberLabel: string; // Pelanggan Umum / non member (default: UMUM)
  allowNonMember: boolean; // Non Member dapat Point
  pointExchangeValue: number; // Nilai Tukar nominal per 1 point
  expiryDays: number; // Masa berlaku Poin setiap transaksi (Hari)
  showRedeemButtonInPos: boolean; // Tampil Tombol Ambil Poin di Penjualan
  msgTukarHadiah: string;
  msgPotongan: string;
  msgItem: string;
  msgGrup: string;
  closedAt?: string;
}

export const DEFAULT_POINT_SETTINGS: PointSettingsConfig = {
  mode: 'none',
  amountPerPoint: 100,
  collectStart: '2026-01-01',
  collectEnd: '2026-12-31',
  redeemStart: '2027-01-01',
  redeemEnd: '2027-01-31',
  nonMemberLabel: 'UMUM',
  allowNonMember: false,
  pointExchangeValue: 100,
  expiryDays: 15,
  showRedeemButtonInPos: false,
  msgTukarHadiah:
    'Point Transaksi : [PNT], Periode penukaran Point dari [TTD] s/d [TTS]. Kumpulkan sebanyak banyaknya dapatkan hadiahnya.',
  msgPotongan:
    'Nilai Point Nominal [PNT], Tukarkan sebagai Voucher belanja, sampai tanggal [TBP]',
  msgItem:
    'Point Transaksi : [PNT], Periode penukaran Point dari [TTD] s/d [TTS]. Kumpulkan sebanyak banyaknya dapatkan hadiahnya. Total Point : [TOP]',
  msgGrup:
    'Point Grup Pelanggan : [PNT], Periode penukaran Point dari [TTD] s/d [TTS]. Total Point : [TOP]',
  closedAt: '',
};

export function loadPointSettings(records: ModuleRecord[]): {
  config: PointSettingsConfig;
  recordId?: string;
} {
  const rec = records.find((r) => r.module === 'app_settings' && r.code === 'POINT_SETTINGS');
  if (!rec?.payloadJson) return { config: DEFAULT_POINT_SETTINGS, recordId: rec?.id };
  try {
    const parsed = JSON.parse(rec.payloadJson) as Partial<PointSettingsConfig>;
    return { config: { ...DEFAULT_POINT_SETTINGS, ...parsed }, recordId: rec.id };
  } catch {
    return { config: DEFAULT_POINT_SETTINGS, recordId: rec.id };
  }
}

function fmtSlashDate(iso: string): string {
  if (!iso) return '-';
  const clean = iso.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function isPointCollectionActive(cfg: PointSettingsConfig, nowDate = new Date()): boolean {
  if (cfg.mode === 'none') return false;
  const today = nowDate.toISOString().slice(0, 10);
  if (cfg.collectStart && today < cfg.collectStart) return false;
  if (cfg.collectEnd && today > cfg.collectEnd) return false;
  return true;
}

export function isPointRedeemActive(cfg: PointSettingsConfig, nowDate = new Date()): boolean {
  if (cfg.mode === 'none') return false;
  const today = nowDate.toISOString().slice(0, 10);
  if (cfg.redeemStart && today < cfg.redeemStart) return false;
  if (cfg.redeemEnd && today > cfg.redeemEnd) return false;
  return true;
}

export function formatPointReceiptMessage(
  cfg: PointSettingsConfig,
  params: {
    earnedPoints: number;
    totalPoints: number;
    soldAtIso?: string;
  },
): string {
  if (cfg.mode === 'none') return '';
  let template = cfg.msgTukarHadiah;
  if (cfg.mode === 'discount') template = cfg.msgPotongan;
  else if (cfg.mode === 'item') template = cfg.msgItem;
  else if (cfg.mode === 'customer_group') template = cfg.msgGrup;

  const baseDate = params.soldAtIso ? new Date(params.soldAtIso) : new Date();
  const validDate = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;
  const tbpDate = new Date(validDate.getTime() + Math.max(1, cfg.expiryDays || 15) * 86400000)
    .toISOString()
    .slice(0, 10);

  return template
    .replace(/\[PNT\]/g, String(Math.max(0, Math.round(params.earnedPoints))))
    .replace(/\[MPD\]/g, fmtSlashDate(cfg.collectStart))
    .replace(/\[MPS\]/g, fmtSlashDate(cfg.collectEnd))
    .replace(/\[TTD\]/g, fmtSlashDate(cfg.redeemStart))
    .replace(/\[TTS\]/g, fmtSlashDate(cfg.redeemEnd))
    .replace(/\[TBP\]/g, fmtSlashDate(tbpDate))
    .replace(/\[TOP\]/g, String(Math.max(0, Math.round(params.totalPoints))));
}

/* =====================================================================
 * 2. PENGATURAN UMUM (8 Sub-tab dari Aplikasi 2)
 * ===================================================================== */
export interface GeneralOptionsConfig {
  // Profil & Sistem
  bindOfficeAddress: boolean;
  bindOfficeCompanyName: boolean;
  useDeptInventoryAccount: boolean;
  hppMethod: 'average' | 'fifo' | 'lifo';
  // Transaksi 1
  showItemImageOnTx: boolean;
  confirmBelowHpp: boolean;
  minProfitPct: number;
  showBrandColumn: boolean;
  showInfoColumn: boolean;
  showCategoryColumn: boolean;
  showExpiredColumn: boolean;
  showReturnQtyColumn: boolean;
  autoShowSalesOnCustomer: boolean;
  showPurchaseDiscountInfo: boolean;
  defaultCashCustomerId: string;
  defaultBackOfficeCustomerId: string;
  customerPickMode: 'kode' | 'nama';
  purchaseIncludeTaxMode: 'ppn_masukan' | 'include_hpp';
  txFeeMode: 'include' | 'terpisah';
  checkMinStock: boolean;
  checkOutOfStock: boolean;
  allowZeroQty: boolean;
  confirmChangeCustomer: boolean;
  defaultDueDays: number;
  defaultTaxMode: 'include' | 'exclude' | 'non';
  taxTypeLabel: string;
  // Transaksi 2
  gridFontFamily: string;
  txGridFontSize: number;
  searchGridFontSize: number;
  priceAdjustMode: 'Manual' | 'Otomatis';
  checkOpenModuleMode: 'Aktif' | 'Tidak Aktif';
  showPendingCrossComputer: 'Aktif' | 'Tidak Aktif';
  maximizedSearchGrid: boolean;
  maxSearchRows: number;
  searchNameColWidth: number;
  warnAfterYearClose: boolean;
  barcodeCipherMap: Record<string, string>;
  // Penjualan & Pembulatan
  sellPriceFromSettings: boolean;
  soPriceLevel: string;
  salePriceLevel: string;
  posPriceLevel: string;
  enableRounding: boolean;
  roundingDenomMode: 'Custom' | '100' | '500' | '1000';
  roundingStep: number;
  // Desimal Digit
  calcDecimalDigits: number;
  reportDecimalDigits: number;
  priceDecimalDigits: number;
  qtyDecimalDigits: number;
  discountDecimalDigits: number;
  thousandSeparator: '.' | ',';
  decimalSeparator: ',' | '.';
  // Login & Database
  loginRequirePassword: boolean;
  autoOpenLastModule: boolean;
  enableReportDesign: boolean;
  showDebtReceivableReminder: boolean;
  showNewsUpdate: boolean;
  enableCashDrawerMode: boolean;
  itemFormMode: 'Kecil' | 'Sedang' | 'Besar';
  dataDisplayMode: string;
  itemRowDisplayMode: string;
  itemSortMode: 'Kode Item' | 'Nama Item' | 'Jenis';
  showMinStockReminder: boolean;
  // Background
  backgroundStyle: 'solid' | 'image';
  backgroundImageDataUrl: string;
  // Opsi Timbangan
  useScaleBarcode: boolean;
  scaleFlagDigits: number;
  scaleItemDigits: number;
  scaleWeightDigits: number;
  scaleFlag1: string;
  scaleFlag2: string;
  scaleFlag3: string;
  scaleKgUnit: string;
  scaleGramUnit: string;
}

export const DEFAULT_BARCODE_CIPHER_MAP: Record<string, string> = {
  '1': 'R',
  '2': 'F',
  '3': 'D',
  '4': 'S',
  '5': 'T',
  '6': 'O',
  '7': 'E',
  '8': 'P',
  '9': 'K',
  '0': 'X',
};

export const DEFAULT_GENERAL_OPTIONS: GeneralOptionsConfig = {
  bindOfficeAddress: false,
  bindOfficeCompanyName: false,
  useDeptInventoryAccount: false,
  hppMethod: 'average',
  showItemImageOnTx: false,
  confirmBelowHpp: true,
  minProfitPct: 0,
  showBrandColumn: false,
  showInfoColumn: true,
  showCategoryColumn: true,
  showExpiredColumn: false,
  showReturnQtyColumn: false,
  autoShowSalesOnCustomer: true,
  showPurchaseDiscountInfo: false,
  defaultCashCustomerId: '',
  defaultBackOfficeCustomerId: '',
  customerPickMode: 'nama',
  purchaseIncludeTaxMode: 'ppn_masukan',
  txFeeMode: 'include',
  checkMinStock: false,
  checkOutOfStock: true,
  allowZeroQty: true,
  confirmChangeCustomer: false,
  defaultDueDays: 10,
  defaultTaxMode: 'include',
  taxTypeLabel: 'PPN',
  gridFontFamily: 'Plus Jakarta Sans',
  txGridFontSize: 11,
  searchGridFontSize: 11,
  priceAdjustMode: 'Manual',
  checkOpenModuleMode: 'Aktif',
  showPendingCrossComputer: 'Tidak Aktif',
  maximizedSearchGrid: false,
  maxSearchRows: 100,
  searchNameColWidth: 220,
  warnAfterYearClose: false,
  barcodeCipherMap: { ...DEFAULT_BARCODE_CIPHER_MAP },
  sellPriceFromSettings: false,
  soPriceLevel: 'Satu Harga',
  salePriceLevel: 'Satu Harga',
  posPriceLevel: 'Satu Harga',
  enableRounding: false,
  roundingDenomMode: 'Custom',
  roundingStep: 500,
  calcDecimalDigits: 3,
  reportDecimalDigits: 2,
  priceDecimalDigits: 0,
  qtyDecimalDigits: 2,
  discountDecimalDigits: 2,
  thousandSeparator: '.',
  decimalSeparator: ',',
  loginRequirePassword: true,
  autoOpenLastModule: false,
  enableReportDesign: true,
  showDebtReceivableReminder: false,
  showNewsUpdate: true,
  enableCashDrawerMode: false,
  itemFormMode: 'Sedang',
  dataDisplayMode: 'Tampil Semua Data',
  itemRowDisplayMode: 'Tampil Sesuai Satuan',
  itemSortMode: 'Kode Item',
  showMinStockReminder: false,
  backgroundStyle: 'solid',
  backgroundImageDataUrl: '',
  useScaleBarcode: false,
  scaleFlagDigits: 2,
  scaleItemDigits: 5,
  scaleWeightDigits: 5,
  scaleFlag1: '20',
  scaleFlag2: '10',
  scaleFlag3: '22',
  scaleKgUnit: 'KG',
  scaleGramUnit: 'GRAM',
};

export function loadGeneralOptions(records: ModuleRecord[]): {
  config: GeneralOptionsConfig;
  recordId?: string;
} {
  const rec = records.find((r) => r.module === 'app_settings' && r.code === 'GENERAL_OPTIONS');
  if (!rec?.payloadJson) return { config: DEFAULT_GENERAL_OPTIONS, recordId: rec?.id };
  try {
    const parsed = JSON.parse(rec.payloadJson) as Partial<GeneralOptionsConfig>;
    return {
      config: {
        ...DEFAULT_GENERAL_OPTIONS,
        ...parsed,
        barcodeCipherMap: { ...DEFAULT_BARCODE_CIPHER_MAP, ...(parsed.barcodeCipherMap || {}) },
      },
      recordId: rec.id,
    };
  } catch {
    return { config: DEFAULT_GENERAL_OPTIONS, recordId: rec.id };
  }
}

export function encodePriceWithMap(price: number, cipherMap?: Record<string, string>): string {
  const map = { ...DEFAULT_BARCODE_CIPHER_MAP, ...(cipherMap || {}) };
  return String(Math.max(0, Math.round(price)))
    .split('')
    .map((ch) => map[ch] || ch)
    .join('');
}
