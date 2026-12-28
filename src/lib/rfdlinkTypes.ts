import type { ModuleRecord } from '../types';

/**
 * RFDLink hanya memiliki 2 laci kas:
 * - 'agen'   : Laci Agen (Tarik Tunai, Transfer, Pemb Virtual, Jasa Lain, Operasional)
 * - 'konter' : Laci Konter & PPOB (Penjualan barang konter + PPOB/pulsa)
 * Laci Retail berada di aplikasi utama RFD Retail.
 */
export type RfdLinkDrawer = 'agen' | 'konter';

export type RfdLinkKind =
  | 'trx'
  | 'pindah'
  | 'pinjam'
  | 'bayar'
  | 'saldo_awal'
  | 'closing_tunai'
  | 'closing_saldo'
  | 'audit'
  | 'hutang_pelanggan'
  | 'hutang_toko'
  | 'poin_pelanggan'
  | 'produk_konter'
  | 'sale_konter'
  | 'master_bank'
  | 'settings';

export type RfdLinkTab =
  | 'dashboard'
  | 'trx'
  | 'ppob'
  | 'pos'
  | 'pindah'
  | 'pinjam'
  | 'bayar'
  | 'saldo_awal'
  | 'closing_tunai'
  | 'closing_saldo'
  | 'audit'
  | 'hutang_pelanggan'
  | 'hutang_toko'
  | 'poin'
  | 'struk'
  | 'bank'
  | 'setting_struk'
  | 'akses';

export interface RfdLinkWholesaleTier {
  minQty: number;
  price: number;
}

export interface RfdLinkCounterProduct {
  sku: string;
  barcode?: string;
  name: string;
  unitName: string;
  costPrice: number;
  sellPrice: number;
  stock: number;
  minStock: number;
  wholesaleTiers: RfdLinkWholesaleTier[];
}

export interface RfdLinkTrxPayload {
  kind: 'trx';
  drawer: RfdLinkDrawer;
  jenis: 'Tarik Tunai' | 'Transfer' | 'Pemb Virtual' | 'Mode Pulsa' | 'Jasa Lain' | 'Operasional';
  tipe: string;
  fromSource: string;
  toSource: string;
  nominal: number;
  adminDalam: number;
  adminLuar: number;
  admBank: number;
  saldoAwalFrom: number;
  saldoAkhirFrom: number;
  saldoAwalTo: number;
  saldoAkhirTo: number;
  customerPhone?: string;
  operatorName: string;
  branchName?: string;
  bankName?: string;
}

export interface RfdLinkSaldoMovePayload {
  kind: 'pindah' | 'pinjam' | 'bayar';
  fromSource: string;
  toSource: string;
  nominal: number;
  adminFee?: number;
  refLoanId?: string;
  operatorName: string;
  lenderOrBorrower?: string;
  isPaidOff?: boolean;
}

export interface RfdLinkSaldoAwalPayload {
  kind: 'saldo_awal';
  sourceType: 'laci_agen' | 'laci_konter' | 'laci_ppob' | 'laci_retail' | 'bank' | 'ewallet';
  sourceName: string;
  amount: number;
  operatorName: string;
  shiftDate: string;
}

export interface RfdLinkClosingPayload {
  kind: 'closing_tunai' | 'closing_saldo';
  drawer?: RfdLinkDrawer;
  denominations?: Record<string, number>;
  sourceBalances?: Record<string, number>;
  systemTotal: number;
  physicalTotal: number;
  difference: number;
  operatorName: string;
}

export interface RfdLinkAuditPayload {
  kind: 'audit';
  action: 'TAMBAH' | 'UBAH' | 'HAPUS' | 'CLOSING' | 'PINDAH' | 'PINJAM' | 'BAYAR' | 'POS';
  targetKind: string;
  refCode: string;
  beforeValue: number;
  afterValue: number;
  diff: number;
  operatorName: string;
  reason: string;
}

export interface RfdLinkCustomerDebtPayload {
  kind: 'hutang_pelanggan';
  phone: string;
  adminLoket: number;
  principal: number;
  paidAmount: number;
  payments: Array<{ date: string; amount: number; note?: string; operator?: string }>;
  drawer: RfdLinkDrawer;
}

export interface RfdLinkStoreDebtPayload {
  kind: 'hutang_toko';
  lenderName: string;
  phone?: string;
  principal: number;
  paidAmount: number;
  dueDate?: string;
  payments: Array<{ date: string; amount: number; note?: string; operator?: string }>;
}

export interface RfdLinkCustomerPointPayload {
  kind: 'poin_pelanggan';
  phone: string;
  address?: string;
  points: number;
  totalTx: number;
  redeemedRewards: Array<{ date: string; reward: string; pointsUsed: number }>;
}

export interface RfdLinkCounterSaleItem {
  productId: string;
  itemType?: 'konter' | 'ppob';
  sku: string;
  name: string;
  unitName: string;
  qty: number;
  costPrice: number;
  unitPrice: number;
  appliedTierLabel?: string;
  targetNumber?: string;
  tokenNumber?: string;
  category?: string;
  subtotal: number;
}

export interface RfdLinkCounterSalePayload {
  kind: 'sale_konter';
  drawer: 'konter' | 'retail';
  items: RfdLinkCounterSaleItem[];
  subtotal: number;
  discount: number;
  grandTotal: number;
  costTotal: number;
  profit: number;
  paidAmount: number;
  changeAmount: number;
  paymentMethod: 'tunai' | 'qris' | 'transfer' | 'ewallet' | 'piutang';
  operatorName: string;
  customerName?: string;
  customerPhone?: string;
}

export interface RfdLinkPpobMeta {
  stock?: number;
  unlimitedStock?: boolean;
  note?: string;
}

export interface RfdLinkSettingsPayload {
  kind: 'settings';
  paperSize: '58mm' | '80mm';
  storeHeader: string;
  storeAddress: string;
  storePhone: string;
  receiptFooter: string;
  bluetoothPrinterName?: string;
  rolePermissions: {
    kasir: RfdLinkTab[];
    supervisor: RfdLinkTab[];
  };
}

export function normalizeDrawer(raw?: string): RfdLinkDrawer {
  if (raw === 'konter' || raw === 'ppob' || raw === 'retail') return 'konter';
  return 'agen';
}

export const RFDLINK_DRAWER_LABELS: Record<RfdLinkDrawer, string> = {
  agen: 'Laci Agen',
  konter: 'Laci Konter & PPOB',
};

export const RFDLINK_DEFAULT_BANKS = [
  'BRI',
  'BCA',
  'BNI',
  'Mandiri',
  'BSI',
  'DANA',
  'OVO',
  'GoPay',
  'ShopeePay',
  'LinkAja',
];

export const RFDLINK_DEFAULT_PPOB_CATEGORIES = [
  'Pulsa',
  'Paket Data',
  'Token PLN',
  'E-Money',
  'Games',
  'PDAM',
  'BPJS',
  'Voucher',
];

export const RFDLINK_DEFAULT_PPOB_CATALOG: Array<{
  code: string;
  name: string;
  category: string;
  cost: number;
  sellPrice: number;
}> = [
  { code: 'TSEL10', name: 'Telkomsel Pulsa 10.000', category: 'Pulsa', cost: 10250, sellPrice: 12000 },
  { code: 'TSEL25', name: 'Telkomsel Pulsa 25.000', category: 'Pulsa', cost: 24900, sellPrice: 27000 },
  { code: 'TSEL50', name: 'Telkomsel Pulsa 50.000', category: 'Pulsa', cost: 49500, sellPrice: 52000 },
  { code: 'ISAT20', name: 'Indosat Pulsa 20.000', category: 'Pulsa', cost: 20100, sellPrice: 22000 },
  { code: 'XL50', name: 'XL Axiata Pulsa 50.000', category: 'Pulsa', cost: 49600, sellPrice: 52000 },
  { code: 'DT10', name: 'Telkomsel OMG 10GB 30H', category: 'Paket Data', cost: 44000, sellPrice: 48000 },
  { code: 'DT25', name: 'Indosat Freedom 25GB 30H', category: 'Paket Data', cost: 68000, sellPrice: 73000 },
  { code: 'PLN20', name: 'Token PLN 20.000', category: 'Token PLN', cost: 20300, sellPrice: 22500 },
  { code: 'PLN50', name: 'Token PLN 50.000', category: 'Token PLN', cost: 50300, sellPrice: 52500 },
  { code: 'PLN100', name: 'Token PLN 100.000', category: 'Token PLN', cost: 100300, sellPrice: 102500 },
  { code: 'DANA50', name: 'Saldo DANA 50.000', category: 'E-Money', cost: 50600, sellPrice: 53000 },
  { code: 'GOPAY50', name: 'GoPay Customer 50.000', category: 'E-Money', cost: 50800, sellPrice: 53000 },
  { code: 'OVO100', name: 'OVO Cash 100.000', category: 'E-Money', cost: 100900, sellPrice: 103500 },
];

export const RFDLINK_DEFAULT_ROLE_PERMISSIONS: {
  kasir: RfdLinkTab[];
  supervisor: RfdLinkTab[];
} = {
  kasir: [
    'dashboard',
    'trx',
    'ppob',
    'pos',
    'closing_tunai',
    'hutang_pelanggan',
    'poin',
    'struk',
  ],
  supervisor: [
    'dashboard',
    'trx',
    'ppob',
    'pos',
    'pindah',
    'pinjam',
    'bayar',
    'saldo_awal',
    'closing_tunai',
    'closing_saldo',
    'audit',
    'hutang_pelanggan',
    'poin',
    'struk',
    'bank',
    'setting_struk',
  ],
};

export const RFDLINK_ALL_TAB_OPTIONS: Array<{ key: RfdLinkTab; label: string }> = [
  { key: 'dashboard', label: 'Dashboard Ringkasan' },
  { key: 'trx', label: 'Transaksi Agen' },
  { key: 'ppob', label: 'Katalog & Stok PPOB' },
  { key: 'pos', label: 'Kasir POS (Konter & PPOB)' },
  { key: 'pindah', label: 'Pindah Saldo' },
  { key: 'pinjam', label: 'Pinjam Saldo' },
  { key: 'bayar', label: 'Bayar Saldo' },
  { key: 'saldo_awal', label: 'Saldo / Kas Awal' },
  { key: 'closing_tunai', label: 'Closing Hitung Uang Tunai' },
  { key: 'closing_saldo', label: 'Closing Hitung Semua Saldo' },
  { key: 'audit', label: 'Analisa Selisih Saldo' },
  { key: 'hutang_pelanggan', label: 'Hutang Pelanggan' },
  { key: 'hutang_toko', label: 'Hutang Toko' },
  { key: 'poin', label: 'Poin Pelanggan' },
  { key: 'struk', label: 'Cetak Struk 58/80mm' },
  { key: 'bank', label: 'Master Bank' },
  { key: 'setting_struk', label: 'Pengaturan Struk' },
  { key: 'akses', label: 'Hak Akses Pegawai & Supervisor' },
];

export const RFDLINK_DENOMINATIONS = [
  100000, 75000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100,
];

export function parseRfdLinkPayload<T = Record<string, unknown>>(rec: ModuleRecord): (T & { kind?: RfdLinkKind }) | null {
  if (!rec.payloadJson) return null;
  try {
    const parsed = JSON.parse(rec.payloadJson) as T & { kind?: RfdLinkKind };
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parsePpobMeta(rec: ModuleRecord): RfdLinkPpobMeta {
  if (!rec.payloadJson) return { unlimitedStock: true };
  try {
    const parsed = JSON.parse(rec.payloadJson) as RfdLinkPpobMeta;
    if (!parsed || typeof parsed !== 'object') return { unlimitedStock: true };
    return {
      stock: typeof parsed.stock === 'number' && Number.isFinite(parsed.stock) ? parsed.stock : undefined,
      unlimitedStock: parsed.unlimitedStock ?? typeof parsed.stock !== 'number',
      note: parsed.note,
    };
  } catch {
    return { unlimitedStock: true };
  }
}

export function getBestWholesalePrice(
  product: RfdLinkCounterProduct,
  qty: number,
): { unitPrice: number; appliedTierLabel?: string } {
  const validTiers = (product.wholesaleTiers || [])
    .filter((t) => Number(t.minQty) > 0 && Number(t.price) > Number(product.costPrice))
    .sort((a, b) => Number(b.minQty) - Number(a.minQty));
  const match = validTiers.find((t) => qty >= Number(t.minQty));
  if (match) {
    return {
      unitPrice: Number(match.price),
      appliedTierLabel: `Grosir ≥${match.minQty} ${product.unitName}`,
    };
  }
  return { unitPrice: Number(product.sellPrice) };
}

export function normalizeWaPhone(raw?: string): string {
  const digits = (raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}
