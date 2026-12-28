import type { StoreBundle } from './storeService';
import { todayDateInput } from './format';
import type { ModuleRecord } from '../types';

export type CoaGroup = 'Aset' | 'Kewajiban' | 'Ekuitas' | 'Pendapatan' | 'HPP' | 'Beban';

export interface CoaAccount {
  code: string;
  name: string;
  group: CoaGroup;
  normalBalance: 'Debit' | 'Kredit';
  openingBalance: number;
  cashFlowCategory?: string;
  isSystem?: boolean;
  recordId?: string;
}

export interface JournalLine {
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
}

export interface JournalEntryDoc {
  id: string;
  journalNo: string;
  date: string;
  source:
    | 'Penjualan'
    | 'Pembelian'
    | 'Kas Masuk'
    | 'Kas Keluar'
    | 'Mutasi Kas'
    | 'Hutang/Piutang'
    | 'Retur'
    | 'Perakitan'
    | 'Konsinyasi'
    | 'Tukar Tambah'
    | 'Stok Opname'
    | 'Manual';
  description: string;
  lines: JournalLine[];
  totalAmount: number;
  isManual?: boolean;
  recordId?: string;
}

export interface AkuntanSettingsConfig {
  salesAccount: string;
  purchaseAccount: string;
  hppAccount: string;
  inventoryAccount: string;
  cashAccount: string;
  receivableAccount: string;
  payableAccount: string;
  taxAccount: string;
  retainedEarningsAccount: string;
  cashFlowMethod: 'Langsung' | 'Tidak Langsung';
  defaultOpAccount: string;
}

export const DEFAULT_COA_ACCOUNTS: Omit<CoaAccount, 'openingBalance'>[] = [
  { code: '1101', name: 'Kas Laci Toko', group: 'Aset', normalBalance: 'Debit', cashFlowCategory: 'Operasional Penjualan', isSystem: true },
  { code: '1102', name: 'Bank BCA Toko', group: 'Aset', normalBalance: 'Debit', cashFlowCategory: 'Operasional Penjualan', isSystem: true },
  { code: '1103', name: 'Bank Mandiri / QRIS', group: 'Aset', normalBalance: 'Debit', cashFlowCategory: 'Operasional Penjualan', isSystem: true },
  { code: '1104', name: 'Dompet E-Wallet', group: 'Aset', normalBalance: 'Debit', cashFlowCategory: 'Operasional Penjualan', isSystem: true },
  { code: '1120', name: 'Piutang Usaha', group: 'Aset', normalBalance: 'Debit', cashFlowCategory: 'Operasional Penjualan', isSystem: true },
  { code: '1130', name: 'Persediaan Barang Dagang', group: 'Aset', normalBalance: 'Debit', cashFlowCategory: 'Pembelian Persediaan', isSystem: true },
  { code: '1140', name: 'Deposit Ke Supplier', group: 'Aset', normalBalance: 'Debit', cashFlowCategory: 'Pembelian Persediaan', isSystem: true },
  { code: '1201', name: 'Peralatan & Inventaris Toko', group: 'Aset', normalBalance: 'Debit', cashFlowCategory: 'Investasi Aset', isSystem: true },
  { code: '1205', name: 'Piutang Konsinyasi Keluar', group: 'Aset', normalBalance: 'Debit', cashFlowCategory: 'Operasional Penjualan', isSystem: true },
  { code: '1401', name: 'PPN Masukan', group: 'Aset', normalBalance: 'Debit', cashFlowCategory: 'Pembelian Persediaan', isSystem: true },
  { code: '2101', name: 'Hutang Usaha', group: 'Kewajiban', normalBalance: 'Kredit', cashFlowCategory: 'Pembelian Persediaan', isSystem: true },
  { code: '2102', name: 'PPN Keluaran', group: 'Kewajiban', normalBalance: 'Kredit', cashFlowCategory: 'Operasional Penjualan', isSystem: true },
  { code: '2103', name: 'Deposit Pelanggan', group: 'Kewajiban', normalBalance: 'Kredit', cashFlowCategory: 'Operasional Penjualan', isSystem: true },
  { code: '2104', name: 'Hutang Komisi Sales', group: 'Kewajiban', normalBalance: 'Kredit', cashFlowCategory: 'Biaya Operasional', isSystem: true },
  { code: '2105', name: 'Hutang Konsinyasi Masuk', group: 'Kewajiban', normalBalance: 'Kredit', cashFlowCategory: 'Pembelian Persediaan', isSystem: true },
  { code: '3101', name: 'Modal Pemilik', group: 'Ekuitas', normalBalance: 'Kredit', cashFlowCategory: 'Pendanaan & Modal', isSystem: true },
  { code: '3102', name: 'Laba Ditahan', group: 'Ekuitas', normalBalance: 'Kredit', cashFlowCategory: 'Pendanaan & Modal', isSystem: true },
  { code: '4101', name: 'Pendapatan Penjualan', group: 'Pendapatan', normalBalance: 'Kredit', cashFlowCategory: 'Operasional Penjualan', isSystem: true },
  { code: '4102', name: 'Pendapatan Jasa & PPOB', group: 'Pendapatan', normalBalance: 'Kredit', cashFlowCategory: 'Operasional Penjualan', isSystem: true },
  { code: '4103', name: 'Retur & Potongan Penjualan', group: 'Pendapatan', normalBalance: 'Debit', cashFlowCategory: 'Operasional Penjualan', isSystem: true },
  { code: '5101', name: 'Harga Pokok Penjualan (HPP)', group: 'HPP', normalBalance: 'Debit', cashFlowCategory: 'Pembelian Persediaan', isSystem: true },
  { code: '6101', name: 'Beban Gaji Karyawan', group: 'Beban', normalBalance: 'Debit', cashFlowCategory: 'Biaya Operasional', isSystem: true },
  { code: '6102', name: 'Beban Listrik, Air & Internet', group: 'Beban', normalBalance: 'Debit', cashFlowCategory: 'Biaya Operasional', isSystem: true },
  { code: '6103', name: 'Beban Sewa & Perlengkapan', group: 'Beban', normalBalance: 'Debit', cashFlowCategory: 'Biaya Operasional', isSystem: true },
  { code: '6104', name: 'Selisih Stok Opname', group: 'Beban', normalBalance: 'Debit', cashFlowCategory: 'Biaya Operasional', isSystem: true },
  { code: '6105', name: 'Biaya Kemasan & Overhead Perakitan', group: 'Beban', normalBalance: 'Debit', cashFlowCategory: 'Biaya Operasional', isSystem: true },
  { code: '6109', name: 'Beban Operasional Lainnya', group: 'Beban', normalBalance: 'Debit', cashFlowCategory: 'Biaya Operasional', isSystem: true },
  { code: '7101', name: 'Pendapatan Lain-lain', group: 'Pendapatan', normalBalance: 'Kredit', cashFlowCategory: 'Operasional Penjualan', isSystem: true },
  { code: '8101', name: 'Biaya Lain-lain & Admin Bank', group: 'Beban', normalBalance: 'Debit', cashFlowCategory: 'Biaya Operasional', isSystem: true },
];

export const DEFAULT_AKUNTAN_SETTINGS: AkuntanSettingsConfig = {
  salesAccount: '4101',
  purchaseAccount: '1130',
  hppAccount: '5101',
  inventoryAccount: '1130',
  cashAccount: '1101',
  receivableAccount: '1120',
  payableAccount: '2101',
  taxAccount: '2102',
  retainedEarningsAccount: '3102',
  cashFlowMethod: 'Langsung',
  defaultOpAccount: 'Kas Laci Toko',
};

export function loadAkuntanSettings(records: ModuleRecord[]): {
  config: AkuntanSettingsConfig;
  recordId?: string;
} {
  const rec = records.find((r) => r.module === 'app_settings' && r.code === 'AKUNTAN_SETTINGS');
  if (!rec?.payloadJson) return { config: DEFAULT_AKUNTAN_SETTINGS, recordId: rec?.id };
  try {
    const parsed = JSON.parse(rec.payloadJson) as Partial<AkuntanSettingsConfig>;
    return {
      config: { ...DEFAULT_AKUNTAN_SETTINGS, ...parsed },
      recordId: rec.id,
    };
  } catch {
    return { config: DEFAULT_AKUNTAN_SETTINGS, recordId: rec.id };
  }
}

export function buildCoaList(bundle: StoreBundle): CoaAccount[] {
  const map = new Map<string, CoaAccount>();

  DEFAULT_COA_ACCOUNTS.forEach((a) => {
    map.set(a.code, { ...a, openingBalance: 0 });
  });

  // Merge user custom COA accounts stored in moduleRecords (status: 'akuntan_coa')
  bundle.moduleRecords
    .filter((r) => r.module === 'lainnya' && r.status === 'akuntan_coa')
    .forEach((r) => {
      const grp = (r.partnerName as CoaGroup) || 'Beban';
      const normal: 'Debit' | 'Kredit' = grp === 'Aset' || grp === 'HPP' || grp === 'Beban' ? 'Debit' : 'Kredit';
      let cashFlowCategory = r.accountName || undefined;
      if (r.payloadJson) {
        try {
          const p = JSON.parse(r.payloadJson) as { cashFlowCategory?: string };
          if (p.cashFlowCategory) cashFlowCategory = p.cashFlowCategory;
        } catch {
          // ignore
        }
      }
      map.set(r.code, {
        code: r.code,
        name: r.title,
        group: grp,
        normalBalance: normal,
        openingBalance: r.amount || 0,
        cashFlowCategory,
        isSystem: false,
        recordId: r.id,
      });
    });

  // Merge saved opening balances stored in moduleRecords (status: 'akuntan_saldo_awal')
  bundle.moduleRecords
    .filter((r) => r.module === 'lainnya' && r.status === 'akuntan_saldo_awal')
    .forEach((r) => {
      const existing = map.get(r.code);
      if (existing) {
        existing.openingBalance = r.amount || 0;
      }
    });

  return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
}

export function buildAllJournals(bundle: StoreBundle, coa: CoaAccount[]): JournalEntryDoc[] {
  const coaName = (code: string, fallback: string) => coa.find((c) => c.code === code)?.name || fallback;
  const entries: JournalEntryDoc[] = [];

  // 1. Sales -> Debit Kas/Piutang, Kredit Penjualan (+ PPN) & Debit HPP, Kredit Persediaan
  bundle.sales
    .filter((s) => s.paymentStatus !== 'retur')
    .forEach((s) => {
      const debitCode =
        s.paymentMethod === 'piutang'
          ? '1120'
          : s.paymentMethod === 'tunai'
            ? '1101'
            : s.paymentMethod === 'qris'
              ? '1103'
              : s.paymentMethod === 'ewallet'
                ? '1104'
                : '1102';
      const rev = Math.max(0, s.grandTotal - (s.taxAmount || 0));
      const lines: JournalLine[] = [
        { accountCode: debitCode, accountName: coaName(debitCode, 'Kas / Piutang'), debit: s.grandTotal, credit: 0 },
        { accountCode: '4101', accountName: coaName('4101', 'Pendapatan Penjualan'), debit: 0, credit: rev },
      ];
      if ((s.taxAmount || 0) > 0) {
        lines.push({ accountCode: '2102', accountName: coaName('2102', 'PPN Keluaran'), debit: 0, credit: s.taxAmount });
      }
      if ((s.costTotal || 0) > 0) {
        lines.push({ accountCode: '5101', accountName: coaName('5101', 'HPP'), debit: s.costTotal, credit: 0 });
        lines.push({ accountCode: '1130', accountName: coaName('1130', 'Persediaan Barang Dagang'), debit: 0, credit: s.costTotal });
      }
      if ((s.commissionAmount || 0) > 0) {
        lines.push({ accountCode: '6101', accountName: coaName('6101', 'Beban Gaji & Komisi'), debit: s.commissionAmount || 0, credit: 0 });
        lines.push({ accountCode: '2104', accountName: coaName('2104', 'Hutang Komisi Sales'), debit: 0, credit: s.commissionAmount || 0 });
      }
      entries.push({
        id: `j-sale-${s.id}`,
        journalNo: `JU-${s.invoiceNo}`,
        date: s.soldAt || todayDateInput(),
        source: 'Penjualan',
        description: `Penjualan ${s.invoiceNo} — ${s.customerName}`,
        lines,
        totalAmount: s.grandTotal + (s.costTotal || 0) + (s.commissionAmount || 0),
      });
    });

  // 2. Purchases -> Debit Persediaan, Kredit Kas/Hutang
  bundle.purchases.forEach((p) => {
    const creditCode = p.paymentMethod === 'hutang' ? '2101' : p.paymentMethod === 'tunai' ? '1101' : '1102';
    entries.push({
      id: `j-pur-${p.id}`,
      journalNo: `JU-${p.invoiceNo}`,
      date: p.purchasedAt || todayDateInput(),
      source: 'Pembelian',
      description: `Pembelian ${p.invoiceNo} — ${p.supplierName}`,
      lines: [
        { accountCode: '1130', accountName: coaName('1130', 'Persediaan Barang Dagang'), debit: p.grandTotal, credit: 0 },
        { accountCode: creditCode, accountName: coaName(creditCode, 'Kas / Hutang Usaha'), debit: 0, credit: p.grandTotal },
      ],
      totalAmount: p.grandTotal,
    });
  });

  // 3. CashFlows
  bundle.cashFlows.forEach((cf) => {
    const cashCode = cf.accountName.toLowerCase().includes('bca') ? '1102' : cf.accountName.toLowerCase().includes('mandiri') ? '1103' : '1101';
    if (cf.flowType === 'masuk') {
      entries.push({
        id: `j-cf-${cf.id}`,
        journalNo: `KM-${cf.refNo}`,
        date: cf.transactedAt || todayDateInput(),
        source: 'Kas Masuk',
        description: `${cf.category}: ${cf.description || cf.accountName}`,
        lines: [
          { accountCode: cashCode, accountName: coaName(cashCode, cf.accountName), debit: cf.amount, credit: 0 },
          { accountCode: '7101', accountName: coaName('7101', 'Pendapatan Lain-lain'), debit: 0, credit: cf.amount },
        ],
        totalAmount: cf.amount,
      });
    } else {
      entries.push({
        id: `j-cf-${cf.id}`,
        journalNo: `KK-${cf.refNo}`,
        date: cf.transactedAt || todayDateInput(),
        source: 'Kas Keluar',
        description: `${cf.category}: ${cf.description || cf.accountName}`,
        lines: [
          { accountCode: '6109', accountName: coaName('6109', 'Beban Operasional Lainnya'), debit: cf.amount, credit: 0 },
          { accountCode: cashCode, accountName: coaName(cashCode, cf.accountName), debit: 0, credit: cf.amount },
        ],
        totalAmount: cf.amount,
      });
    }
  });

  // 4. Debt Payments
  bundle.debtPayments.forEach((dp) => {
    const cashCode = dp.paymentMethod === 'tunai' ? '1101' : dp.paymentMethod === 'qris' ? '1103' : '1102';
    const lines: JournalLine[] =
      dp.debtType === 'piutang'
        ? [
            { accountCode: cashCode, accountName: coaName(cashCode, 'Kas/Bank'), debit: dp.amount, credit: 0 },
            { accountCode: '1120', accountName: coaName('1120', 'Piutang Usaha'), debit: 0, credit: dp.amount },
          ]
        : [
            { accountCode: '2101', accountName: coaName('2101', 'Hutang Usaha'), debit: dp.amount, credit: 0 },
            { accountCode: cashCode, accountName: coaName(cashCode, 'Kas/Bank'), debit: 0, credit: dp.amount },
          ];
    entries.push({
      id: `j-dp-${dp.id}`,
      journalNo: `BY-${dp.refNo}`,
      date: dp.paidAt || todayDateInput(),
      source: 'Hutang/Piutang',
      description: `Pelunasan ${dp.debtType === 'piutang' ? 'Piutang' : 'Hutang'} — ${dp.partnerName}`,
      lines,
      totalAmount: dp.amount,
    });
  });

  // 5. Returns (Retur Penjualan & Pembelian)
  bundle.returns.forEach((ret) => {
    const cashCode = ret.refundMethod === 'tunai' ? '1101' : ret.refundMethod === 'transfer' ? '1102' : ret.returnType === 'penjualan' ? '1120' : '2101';
    const lines: JournalLine[] =
      ret.returnType === 'penjualan'
        ? [
            { accountCode: '4103', accountName: coaName('4103', 'Retur & Potongan Penjualan'), debit: ret.totalAmount, credit: 0 },
            { accountCode: cashCode, accountName: coaName(cashCode, 'Kas / Piutang'), debit: 0, credit: ret.totalAmount },
          ]
        : [
            { accountCode: cashCode, accountName: coaName(cashCode, 'Kas / Hutang'), debit: ret.totalAmount, credit: 0 },
            { accountCode: '1130', accountName: coaName('1130', 'Persediaan Barang Dagang'), debit: 0, credit: ret.totalAmount },
          ];
    entries.push({
      id: `j-ret-${ret.id}`,
      journalNo: `RT-${ret.returnNo}`,
      date: ret.returnedAt || todayDateInput(),
      source: 'Retur',
      description: `Retur ${ret.returnType === 'penjualan' ? 'Penjualan' : 'Pembelian'} ${ret.returnNo} — ${ret.partnerName}`,
      lines,
      totalAmount: ret.totalAmount,
    });
  });

  // 6. Extended Module Journals (Perakitan selesai, Konsinyasi tagihan/bayar, Trade-In)
  bundle.moduleRecords
    .filter((r) => r.module === 'perakitan' && r.status === 'selesai' && r.amount > 0)
    .forEach((r) => {
      const overhead = Number(r.secondaryAmount || 0);
      const total = Number(r.amount || 0);
      const compCost = Math.max(0, total - overhead);
      const lines: JournalLine[] = [
        { accountCode: '1130', accountName: coaName('1130', 'Persediaan Barang Dagang'), debit: total, credit: 0 },
      ];
      if (compCost > 0) {
        lines.push({ accountCode: '1130', accountName: coaName('1130', 'Persediaan Komponen'), debit: 0, credit: compCost });
      }
      if (overhead > 0) {
        lines.push({ accountCode: '6105', accountName: coaName('6105', 'Biaya Kemasan & Overhead Perakitan'), debit: 0, credit: overhead });
      }
      entries.push({
        id: `j-asm-${r.id}`,
        journalNo: `RKT-${r.code}`,
        date: r.date || todayDateInput(),
        source: 'Perakitan',
        description: `Perakitan selesai ${r.code} — ${r.title}`,
        lines,
        totalAmount: total,
      });
    });

  bundle.moduleRecords
    .filter((r) => (r.module === 'konsinyasi_in' || r.module === 'konsinyasi_out') && r.status === 'lunas' && r.amount > 0)
    .forEach((r) => {
      const isIn = r.module === 'konsinyasi_in';
      const lines: JournalLine[] = isIn
        ? [
            { accountCode: '2105', accountName: coaName('2105', 'Hutang Konsinyasi Masuk'), debit: r.amount, credit: 0 },
            { accountCode: '1101', accountName: coaName('1101', 'Kas Laci Toko'), debit: 0, credit: r.amount },
          ]
        : [
            { accountCode: '1101', accountName: coaName('1101', 'Kas Laci Toko'), debit: r.amount, credit: 0 },
            { accountCode: '1205', accountName: coaName('1205', 'Piutang Konsinyasi Keluar'), debit: 0, credit: r.amount },
          ];
      entries.push({
        id: `j-ksn-${r.id}`,
        journalNo: `KSN-${r.code}`,
        date: r.date || todayDateInput(),
        source: 'Konsinyasi',
        description: `${isIn ? 'Pembayaran Konsinyasi Masuk' : 'Pelunasan Konsinyasi Keluar'} ${r.code} — ${r.partnerName || r.title}`,
        lines,
        totalAmount: r.amount,
      });
    });

  bundle.moduleRecords
    .filter((r) => r.module === 'trade_in' && r.amount > 0)
    .forEach((r) => {
      const tradeInVal = Number(r.secondaryAmount || 0);
      const netCash = Math.max(0, Number(r.amount || 0));
      const gross = tradeInVal + netCash;
      const lines: JournalLine[] = [];
      if (netCash > 0) lines.push({ accountCode: '1101', accountName: coaName('1101', 'Kas Laci Toko'), debit: netCash, credit: 0 });
      if (tradeInVal > 0) lines.push({ accountCode: '1130', accountName: coaName('1130', 'Persediaan Barang Tukar'), debit: tradeInVal, credit: 0 });
      lines.push({ accountCode: '4101', accountName: coaName('4101', 'Pendapatan Penjualan'), debit: 0, credit: gross });
      entries.push({
        id: `j-ti-${r.id}`,
        journalNo: `TT-${r.code}`,
        date: r.date || todayDateInput(),
        source: 'Tukar Tambah',
        description: `Tukar Tambah ${r.code} — ${r.partnerName || r.title}`,
        lines,
        totalAmount: gross,
      });
    });

  // 7. Manual Journal entries (status: 'akuntan_jurnal')
  bundle.moduleRecords
    .filter((r) => r.module === 'lainnya' && r.status === 'akuntan_jurnal')
    .forEach((r) => {
      let lines: JournalLine[] = [];
      if (r.payloadJson) {
        try {
          lines = JSON.parse(r.payloadJson) as JournalLine[];
        } catch {
          lines = [];
        }
      }
      if (lines.length === 0) {
        lines = [
          { accountCode: r.partnerName || '1101', accountName: coaName(r.partnerName || '1101', 'Akun Debit'), debit: r.amount, credit: 0 },
          { accountCode: r.accountName || '3101', accountName: coaName(r.accountName || '3101', 'Akun Kredit'), debit: 0, credit: r.amount },
        ];
      }
      entries.push({
        id: r.id,
        journalNo: r.code,
        date: r.date,
        source: 'Manual',
        description: r.title,
        lines,
        totalAmount: r.amount,
        isManual: true,
        recordId: r.id,
      });
    });

  return entries.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

export interface UnbalancedJournalIssue {
  journalNo: string;
  date: string;
  source: string;
  description: string;
  totalDebit: number;
  totalCredit: number;
  diff: number;
}

export function findUnbalancedJournals(journals: JournalEntryDoc[]): UnbalancedJournalIssue[] {
  const issues: UnbalancedJournalIssue[] = [];
  journals.forEach((j) => {
    const d = j.lines.reduce((a, l) => a + (Number(l.debit) || 0), 0);
    const k = j.lines.reduce((a, l) => a + (Number(l.credit) || 0), 0);
    if (Math.abs(d - k) > 0.01) {
      issues.push({
        journalNo: j.journalNo,
        date: j.date,
        source: j.source,
        description: j.description,
        totalDebit: d,
        totalCredit: k,
        diff: d - k,
      });
    }
  });
  return issues;
}

export function formatAccountingNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export interface WorksheetRow {
  code: string;
  name: string;
  group: CoaGroup;
  nsDebet: number;
  nsKredit: number;
  ajpDebet: number;
  ajpKredit: number;
  spDebet: number;
  spKredit: number;
  lrDebet: number;
  lrKredit: number;
  nerDebet: number;
  nerKredit: number;
}

export interface WorksheetSummary {
  rows: WorksheetRow[];
  subtotal: {
    nsDebet: number;
    nsKredit: number;
    ajpDebet: number;
    ajpKredit: number;
    spDebet: number;
    spKredit: number;
    lrDebet: number;
    lrKredit: number;
    nerDebet: number;
    nerKredit: number;
  };
  netProfit: number;
  balancing: {
    lrDebet: number;
    lrKredit: number;
    nerDebet: number;
    nerKredit: number;
  };
  balancedTotal: {
    lrDebet: number;
    lrKredit: number;
    nerDebet: number;
    nerKredit: number;
  };
  adjustingCount: number;
}

export function isAdjustingJournal(j: JournalEntryDoc): boolean {
  const no = (j.journalNo || '').toUpperCase();
  const desc = (j.description || '').toLowerCase();
  return j.source === 'Manual' && (no.startsWith('AJP') || desc.includes('penyesuaian'));
}

export function buildWorksheetData(coa: CoaAccount[], journals: JournalEntryDoc[]): WorksheetSummary {
  const regMap = new Map<string, { d: number; k: number }>();
  const ajpMap = new Map<string, { d: number; k: number }>();
  let adjustingCount = 0;

  journals.forEach((j) => {
    const isAdj = isAdjustingJournal(j);
    if (isAdj) adjustingCount += 1;
    const target = isAdj ? ajpMap : regMap;
    j.lines.forEach((ln) => {
      const cur = target.get(ln.accountCode) || { d: 0, k: 0 };
      cur.d += Number(ln.debit) || 0;
      cur.k += Number(ln.credit) || 0;
      target.set(ln.accountCode, cur);
    });
  });

  const rows: WorksheetRow[] = coa.map((acc) => {
    const openSigned = acc.normalBalance === 'Debit' ? acc.openingBalance || 0 : -(acc.openingBalance || 0);
    const reg = regMap.get(acc.code) || { d: 0, k: 0 };
    const ajp = ajpMap.get(acc.code) || { d: 0, k: 0 };

    const nsNet = openSigned + reg.d - reg.k;
    const nsDebet = nsNet >= 0 ? nsNet : 0;
    const nsKredit = nsNet < 0 ? Math.abs(nsNet) : 0;

    const ajpDebet = ajp.d;
    const ajpKredit = ajp.k;

    const spNet = nsNet + ajpDebet - ajpKredit;
    const spDebet = spNet >= 0 ? spNet : 0;
    const spKredit = spNet < 0 ? Math.abs(spNet) : 0;

    const isIncomeStmt = acc.group === 'Pendapatan' || acc.group === 'HPP' || acc.group === 'Beban';
    const lrDebet = isIncomeStmt ? spDebet : 0;
    const lrKredit = isIncomeStmt ? spKredit : 0;
    const nerDebet = !isIncomeStmt ? spDebet : 0;
    const nerKredit = !isIncomeStmt ? spKredit : 0;

    return {
      code: acc.code,
      name: acc.name.toUpperCase(),
      group: acc.group,
      nsDebet,
      nsKredit,
      ajpDebet,
      ajpKredit,
      spDebet,
      spKredit,
      lrDebet,
      lrKredit,
      nerDebet,
      nerKredit,
    };
  });

  const subtotal = rows.reduce(
    (acc, r) => ({
      nsDebet: acc.nsDebet + r.nsDebet,
      nsKredit: acc.nsKredit + r.nsKredit,
      ajpDebet: acc.ajpDebet + r.ajpDebet,
      ajpKredit: acc.ajpKredit + r.ajpKredit,
      spDebet: acc.spDebet + r.spDebet,
      spKredit: acc.spKredit + r.spKredit,
      lrDebet: acc.lrDebet + r.lrDebet,
      lrKredit: acc.lrKredit + r.lrKredit,
      nerDebet: acc.nerDebet + r.nerDebet,
      nerKredit: acc.nerKredit + r.nerKredit,
    }),
    {
      nsDebet: 0,
      nsKredit: 0,
      ajpDebet: 0,
      ajpKredit: 0,
      spDebet: 0,
      spKredit: 0,
      lrDebet: 0,
      lrKredit: 0,
      nerDebet: 0,
      nerKredit: 0,
    },
  );

  const netProfit = subtotal.lrKredit - subtotal.lrDebet;
  const balancing =
    netProfit >= 0
      ? { lrDebet: netProfit, lrKredit: 0, nerDebet: 0, nerKredit: netProfit }
      : { lrDebet: 0, lrKredit: Math.abs(netProfit), nerDebet: Math.abs(netProfit), nerKredit: 0 };

  const balancedTotal = {
    lrDebet: subtotal.lrDebet + balancing.lrDebet,
    lrKredit: subtotal.lrKredit + balancing.lrKredit,
    nerDebet: subtotal.nerDebet + balancing.nerDebet,
    nerKredit: subtotal.nerKredit + balancing.nerKredit,
  };

  return { rows, subtotal, netProfit, balancing, balancedTotal, adjustingCount };
}
