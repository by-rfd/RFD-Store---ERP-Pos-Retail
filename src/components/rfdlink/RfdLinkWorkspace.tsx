import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  Award,
  Banknote,
  Bluetooth,
  Building2,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  FileSpreadsheet,
  HandCoins,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Store,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { downloadExcelXlsx } from '../../lib/excelUtils';
import { formatDate, formatDateTime, formatNumber, formatRupiah, generateInvoiceNo, todayDateInput } from '../../lib/format';
import {
  RFDLINK_ALL_TAB_OPTIONS,
  RFDLINK_DEFAULT_BANKS,
  RFDLINK_DEFAULT_ROLE_PERMISSIONS,
  RFDLINK_DENOMINATIONS,
  RFDLINK_DRAWER_LABELS,
  normalizeDrawer,
  normalizeWaPhone,
  parseRfdLinkPayload,
  type RfdLinkAuditPayload,
  type RfdLinkClosingPayload,
  type RfdLinkCounterSalePayload,
  type RfdLinkCustomerDebtPayload,
  type RfdLinkCustomerPointPayload,
  type RfdLinkDrawer,
  type RfdLinkSaldoAwalPayload,
  type RfdLinkSaldoMovePayload,
  type RfdLinkSettingsPayload,
  type RfdLinkStoreDebtPayload,
  type RfdLinkTab,
  type RfdLinkTrxPayload,
} from '../../lib/rfdlinkTypes';
import type { Branch, CashAccount, Employee, EmployeeRole, ModuleKey, ModuleRecord, StoreProfile } from '../../types';
import { RfdLinkPosSection } from './RfdLinkPosSection';
import { RfdLinkPpobCatalog } from './RfdLinkPpobCatalog';
import {
  ThermalReceiptPreview,
  printThermalBluetooth,
  printThermalUsbBrowser,
  type ThermalReceiptData,
} from './RfdLinkThermalPrint';

type SaveModFn = (
  data: {
    module: ModuleKey;
    code: string;
    title: string;
    partnerName?: string;
    status: string;
    amount: number;
    secondaryAmount?: number;
    date: string;
    dueDate?: string;
    branchId?: string;
    accountName?: string;
    note?: string;
    payloadJson?: string;
  },
  id?: string,
) => Promise<void>;

interface RfdLinkWorkspaceProps {
  store: StoreProfile;
  branches: Branch[];
  employees: Employee[];
  records: ModuleRecord[];
  cashAccounts: CashAccount[];
  operatorName: string;
  operatorRole: EmployeeRole;
  initialTab?: RfdLinkTab;
  onSaveModule: SaveModFn;
  onDeleteModule: (id: string) => Promise<void>;
  onExit: () => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const JENIS_OPTIONS: RfdLinkTrxPayload['jenis'][] = [
  'Tarik Tunai', 'Transfer', 'Pemb Virtual', 'Mode Pulsa', 'Jasa Lain', 'Operasional',
];

const TIPE_BY_JENIS: Record<RfdLinkTrxPayload['jenis'], string[]> = {
  'Tarik Tunai': ['Tartun EDC', 'Tartun QRIS', 'Tartun ATM', 'Tartun e-Wallet'],
  Transfer: ['Sesama Bank', 'Antar Bank', 'Top-Up e-Wallet', 'Transfer Virtual'],
  'Pemb Virtual': ['BPJS', 'PLN', 'PDAM', 'Angsuran', 'Briva', 'Virtual Lain'],
  'Mode Pulsa': ['Mode Pulsa', 'Paket Data', 'Token Listrik'],
  'Jasa Lain': ['Cetak / Fotokopi', 'Registrasi', 'Jasa Admin'],
  Operasional: ['Operasional', 'Konsumsi', 'Listrik / Internet', 'Gaji / Bonus'],
};

const SOURCE_LACI_AGEN = 'LACI AGEN';
const SOURCE_LACI_KONTER = 'LACI KONTER & PPOB';

function normalizeSourceLabel(raw?: string): string {
  const s = (raw || '').trim().toUpperCase();
  if (s === 'LACI PPOB' || s === 'LACI RETAIL' || s === 'LACI KONTER' || s === SOURCE_LACI_KONTER) {
    return SOURCE_LACI_KONTER;
  }
  if (s === 'LACI' || s === SOURCE_LACI_AGEN) return SOURCE_LACI_AGEN;
  return raw || '';
}

function isLegacyBrilinkTrx(rec: ModuleRecord): boolean {
  if (rec.module !== 'brilink') return false;
  const p = parseRfdLinkPayload(rec);
  return !p || !p.kind || p.kind === 'trx';
}

function toTrxPayload(rec: ModuleRecord): RfdLinkTrxPayload {
  const raw = parseRfdLinkPayload<Partial<RfdLinkTrxPayload> & { bank?: string; jalur?: string; feeToko?: number }>(rec);
  if (raw && raw.kind === 'trx' && raw.jenis) {
    return {
      kind: 'trx',
      drawer: 'agen',
      jenis: raw.jenis,
      tipe: raw.tipe || raw.jenis,
      fromSource: normalizeSourceLabel(raw.fromSource) || SOURCE_LACI_AGEN,
      toSource: raw.toSource ? normalizeSourceLabel(raw.toSource) : '',
      nominal: Number(raw.nominal ?? rec.amount ?? 0),
      adminDalam: Number(raw.adminDalam ?? 0),
      adminLuar: Number(raw.adminLuar ?? rec.secondaryAmount ?? 0),
      admBank: Number(raw.admBank ?? 0),
      saldoAwalFrom: Number(raw.saldoAwalFrom ?? 0),
      saldoAkhirFrom: Number(raw.saldoAkhirFrom ?? 0),
      saldoAwalTo: Number(raw.saldoAwalTo ?? 0),
      saldoAkhirTo: Number(raw.saldoAkhirTo ?? 0),
      customerPhone: raw.customerPhone,
      operatorName: raw.operatorName || 'Admin',
      branchName: raw.branchName,
      bankName: raw.bankName || raw.toSource,
    };
  }
  const legacyBank = raw?.bank || rec.accountName || 'BRI';
  const legacyJenis: RfdLinkTrxPayload['jenis'] =
    (raw?.tipe || '').toLowerCase().includes('tarik')
      ? 'Tarik Tunai'
      : (raw?.tipe || '').toLowerCase().includes('bayar')
      ? 'Pemb Virtual'
      : 'Transfer';
  return {
    kind: 'trx',
    drawer: 'agen',
    jenis: legacyJenis,
    tipe: raw?.tipe || legacyJenis,
    fromSource: legacyJenis === 'Tarik Tunai' ? SOURCE_LACI_AGEN : legacyBank,
    toSource: legacyJenis === 'Tarik Tunai' ? legacyBank : SOURCE_LACI_AGEN,
    nominal: Number(rec.amount || 0),
    adminDalam: 0,
    adminLuar: Number(rec.secondaryAmount ?? raw?.feeToko ?? 0),
    admBank: Number(raw?.admBank ?? 0),
    saldoAwalFrom: 0,
    saldoAkhirFrom: 0,
    saldoAwalTo: 0,
    saldoAkhirTo: 0,
    operatorName: rec.partnerName || 'Admin',
    bankName: legacyBank,
  };
}

export function RfdLinkWorkspace({
  store,
  branches,
  employees,
  records,
  operatorName,
  operatorRole,
  initialTab = 'dashboard',
  onSaveModule,
  onDeleteModule,
  onExit,
  onNotify,
}: RfdLinkWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<RfdLinkTab>(initialTab);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    transaksi: true,
    saldo: true,
    closing: true,
    crm: true,
    sistem: false,
  });

  // Dashboard date filters
  const now = new Date();
  const [dashYear, setDashYear] = useState(String(now.getFullYear()));
  const [dashMonth, setDashMonth] = useState(String(now.getMonth() + 1).padStart(2, '0'));
  const [dashDay, setDashDay] = useState('all');

  // Transaksi filters
  const [trxDate, setTrxDate] = useState('');
  const [trxJenis, setTrxJenis] = useState('all');
  const [trxBank, setTrxBank] = useState('all');
  const [trxTipe, setTrxTipe] = useState('all');
  const [trxPegawai, setTrxPegawai] = useState('all');
  const [showCashflow, setShowCashflow] = useState(false);

  // Add/Edit Trx Modal
  const [trxModalOpen, setTrxModalOpen] = useState(false);
  const [editingTrx, setEditingTrx] = useState<ModuleRecord | null>(null);
  const [trxForm, setTrxForm] = useState({
    jenis: 'Transfer' as RfdLinkTrxPayload['jenis'],
    tipe: 'Antar Bank',
    fromSource: 'BRI',
    toSource: SOURCE_LACI_AGEN,
    nominal: '',
    adminDalam: '0',
    adminLuar: '5000',
    admBank: '0',
    customerPhone: '',
    customerName: '',
    note: '',
  });

  // Shared delete confirmation modal
  const [confirmDelete, setConfirmDelete] = useState<{
    rec: ModuleRecord;
    label: string;
    skipAudit?: boolean;
  } | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Saldo Move / Loan / Pay form + edit id
  const [editingMove, setEditingMove] = useState<ModuleRecord | null>(null);
  const [moveForm, setMoveForm] = useState({
    fromSource: 'BRI',
    toSource: SOURCE_LACI_AGEN,
    nominal: '',
    adminFee: '0',
    lenderOrBorrower: '',
    refLoanId: '',
    note: '',
  });

  // Saldo Awal form + edit id
  const [editingAwal, setEditingAwal] = useState<ModuleRecord | null>(null);
  const [awalForm, setAwalForm] = useState({
    sourceType: 'laci_agen' as 'laci_agen' | 'laci_konter' | 'bank' | 'ewallet',
    sourceName: SOURCE_LACI_AGEN,
    amount: '',
    shiftDate: todayDateInput(),
    note: '',
  });

  // Closing Tunai state (ONLY 2 drawers: 'agen' | 'konter')
  const [closingDrawer, setClosingDrawer] = useState<RfdLinkDrawer>('agen');
  const [denomCounts, setDenomCounts] = useState<Record<string, number>>({});
  const [closingSaldoInputs, setClosingSaldoInputs] = useState<Record<string, string>>({});

  // CRM Poin
  const [poinSearch, setPoinSearch] = useState('');
  const [poinModalOpen, setPoinModalOpen] = useState(false);
  const [editingPoin, setEditingPoin] = useState<{ rec: ModuleRecord; data: RfdLinkCustomerPointPayload } | null>(null);
  const [redeemTarget, setRedeemTarget] = useState<{ rec: ModuleRecord; data: RfdLinkCustomerPointPayload } | null>(null);
  const [redeemForm, setRedeemForm] = useState({ reward: 'Voucher Potongan Rp 10.000', pointsUsed: '5' });
  const [newPoinForm, setNewPoinForm] = useState({ name: '', phone: '', address: '', points: '0' });

  // Hutang Pelanggan & Hutang Toko
  const [custDebtModal, setCustDebtModal] = useState(false);
  const [editingCustDebt, setEditingCustDebt] = useState<{ rec: ModuleRecord; data: RfdLinkCustomerDebtPayload } | null>(null);
  const [custDebtForm, setCustDebtForm] = useState({
    name: '',
    phone: '',
    principal: '',
    adminLoket: '3000',
    drawer: 'agen' as RfdLinkDrawer,
    note: '',
  });
  const [payCustDebtTarget, setPayCustDebtTarget] = useState<{ rec: ModuleRecord; data: RfdLinkCustomerDebtPayload } | null>(null);
  const [payAmountInput, setPayAmountInput] = useState('');
  const [payNoteInput, setPayNoteInput] = useState('');

  const [storeDebtModal, setStoreDebtModal] = useState(false);
  const [editingStoreDebt, setEditingStoreDebt] = useState<{ rec: ModuleRecord; data: RfdLinkStoreDebtPayload } | null>(null);
  const [storeDebtForm, setStoreDebtForm] = useState({
    lenderName: '',
    phone: '',
    principal: '',
    dueDate: '',
    note: '',
  });
  const [payStoreDebtTarget, setPayStoreDebtTarget] = useState<{ rec: ModuleRecord; data: RfdLinkStoreDebtPayload } | null>(null);

  // Master Bank
  const [newBankName, setNewBankName] = useState('');

  // Thermal Receipt Modal
  const [receiptModal, setReceiptModal] = useState<ThermalReceiptData | null>(null);
  const [btStatus, setBtStatus] = useState('');
  const receiptRef = useRef<HTMLDivElement>(null);

  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState<RfdLinkSettingsPayload | null>(null);

  // Audit search
  const [auditSearch, setAuditSearch] = useState('');

  // --- Derived Collections ---
  const brilinkRecords = useMemo(
    () => records.filter((r) => r.module === 'brilink'),
    [records],
  );

  const settingsRec = useMemo(
    () => brilinkRecords.find((r) => parseRfdLinkPayload(r)?.kind === 'settings') || null,
    [brilinkRecords],
  );

  const settings: RfdLinkSettingsPayload = useMemo(() => {
    const raw = settingsRec ? parseRfdLinkPayload<Partial<RfdLinkSettingsPayload>>(settingsRec) : null;
    return {
      kind: 'settings',
      paperSize: raw?.paperSize === '80mm' ? '80mm' : '58mm',
      storeHeader: raw?.storeHeader || `${store.name} — RFDLink`,
      storeAddress: raw?.storeAddress || store.address || '',
      storePhone: raw?.storePhone || store.phone || '',
      receiptFooter: raw?.receiptFooter || 'Simpan struk ini sebagai bukti transaksi sah.',
      bluetoothPrinterName: raw?.bluetoothPrinterName || '',
      rolePermissions: {
        kasir: raw?.rolePermissions?.kasir || RFDLINK_DEFAULT_ROLE_PERMISSIONS.kasir,
        supervisor: raw?.rolePermissions?.supervisor || RFDLINK_DEFAULT_ROLE_PERMISSIONS.supervisor,
      },
    };
  }, [settingsRec, store]);

  const effectiveSettings = settingsDraft || settings;

  const allowedTabs = useMemo<RfdLinkTab[]>(() => {
    if (operatorRole === 'owner') return RFDLINK_ALL_TAB_OPTIONS.map((t) => t.key);
    if (operatorRole === 'admin') return settings.rolePermissions.supervisor;
    return settings.rolePermissions.kasir;
  }, [operatorRole, settings.rolePermissions]);

  const canAccess = (tab: RfdLinkTab) => operatorRole === 'owner' || allowedTabs.includes(tab);

  const masterBanks = useMemo(() => {
    const custom = brilinkRecords
      .filter((r) => parseRfdLinkPayload(r)?.kind === 'master_bank')
      .map((r) => ({ rec: r, name: r.title.trim() }))
      .filter((b) => b.name);
    const seen = new Set<string>(RFDLINK_DEFAULT_BANKS.map((x) => x.toUpperCase()));
    const merged: Array<{ rec?: ModuleRecord; name: string; custom: boolean }> = RFDLINK_DEFAULT_BANKS.map((n) => ({
      name: n,
      custom: false,
    }));
    custom.forEach((b) => {
      if (!seen.has(b.name.toUpperCase())) {
        seen.add(b.name.toUpperCase());
        merged.push({ rec: b.rec, name: b.name, custom: true });
      }
    });
    return merged;
  }, [brilinkRecords]);

  const allBankNames = useMemo(() => masterBanks.map((b) => b.name), [masterBanks]);
  const allSources = useMemo(
    () => [SOURCE_LACI_AGEN, SOURCE_LACI_KONTER, ...allBankNames],
    [allBankNames],
  );

  const trxList = useMemo(
    () =>
      brilinkRecords
        .filter(isLegacyBrilinkTrx)
        .map((rec) => ({ rec, data: toTrxPayload(rec) }))
        .sort((a, b) => b.rec.date.localeCompare(a.rec.date)),
    [brilinkRecords],
  );

  const moveList = useMemo(
    () =>
      brilinkRecords
        .map((rec) => {
          const p = parseRfdLinkPayload<RfdLinkSaldoMovePayload>(rec);
          if (!p || (p.kind !== 'pindah' && p.kind !== 'pinjam' && p.kind !== 'bayar')) return null;
          return {
            rec,
            data: {
              ...p,
              fromSource: normalizeSourceLabel(p.fromSource),
              toSource: normalizeSourceLabel(p.toSource),
            },
          };
        })
        .filter((x): x is { rec: ModuleRecord; data: RfdLinkSaldoMovePayload } => Boolean(x))
        .sort((a, b) => b.rec.date.localeCompare(a.rec.date)),
    [brilinkRecords],
  );

  const saldoAwalList = useMemo(
    () =>
      brilinkRecords
        .map((rec) => {
          const p = parseRfdLinkPayload<RfdLinkSaldoAwalPayload>(rec);
          if (p?.kind !== 'saldo_awal') return null;
          return { rec, data: p };
        })
        .filter((x): x is { rec: ModuleRecord; data: RfdLinkSaldoAwalPayload } => Boolean(x))
        .sort((a, b) => b.rec.date.localeCompare(a.rec.date)),
    [brilinkRecords],
  );

  const auditList = useMemo(
    () =>
      brilinkRecords
        .map((rec) => {
          const p = parseRfdLinkPayload<RfdLinkAuditPayload>(rec);
          if (p?.kind !== 'audit') return null;
          return { rec, data: p };
        })
        .filter((x): x is { rec: ModuleRecord; data: RfdLinkAuditPayload } => Boolean(x))
        .sort((a, b) => b.rec.date.localeCompare(a.rec.date)),
    [brilinkRecords],
  );

  const closingList = useMemo(
    () =>
      brilinkRecords
        .map((rec) => {
          const p = parseRfdLinkPayload<RfdLinkClosingPayload>(rec);
          if (p?.kind !== 'closing_tunai' && p?.kind !== 'closing_saldo') return null;
          return { rec, data: p };
        })
        .filter((x): x is { rec: ModuleRecord; data: RfdLinkClosingPayload } => Boolean(x))
        .sort((a, b) => b.rec.date.localeCompare(a.rec.date)),
    [brilinkRecords],
  );

  const custDebtList = useMemo(
    () =>
      brilinkRecords
        .map((rec) => {
          const p = parseRfdLinkPayload<RfdLinkCustomerDebtPayload>(rec);
          if (p?.kind !== 'hutang_pelanggan') return null;
          return { rec, data: { ...p, drawer: normalizeDrawer(p.drawer) } };
        })
        .filter((x): x is { rec: ModuleRecord; data: RfdLinkCustomerDebtPayload } => Boolean(x))
        .sort((a, b) => b.rec.date.localeCompare(a.rec.date)),
    [brilinkRecords],
  );

  const storeDebtList = useMemo(
    () =>
      brilinkRecords
        .map((rec) => {
          const p = parseRfdLinkPayload<RfdLinkStoreDebtPayload>(rec);
          if (p?.kind !== 'hutang_toko') return null;
          return { rec, data: p };
        })
        .filter((x): x is { rec: ModuleRecord; data: RfdLinkStoreDebtPayload } => Boolean(x))
        .sort((a, b) => b.rec.date.localeCompare(a.rec.date)),
    [brilinkRecords],
  );

  const pointList = useMemo(
    () =>
      brilinkRecords
        .map((rec) => {
          const p = parseRfdLinkPayload<RfdLinkCustomerPointPayload>(rec);
          if (p?.kind !== 'poin_pelanggan') return null;
          return { rec, data: p };
        })
        .filter((x): x is { rec: ModuleRecord; data: RfdLinkCustomerPointPayload } => Boolean(x))
        .sort((a, b) => b.data.points - a.data.points),
    [brilinkRecords],
  );

  const konterSales = useMemo(
    () =>
      brilinkRecords
        .map((rec) => {
          const p = parseRfdLinkPayload<RfdLinkCounterSalePayload>(rec);
          if (p?.kind !== 'sale_konter') return null;
          return { rec, data: p };
        })
        .filter((x): x is { rec: ModuleRecord; data: RfdLinkCounterSalePayload } => Boolean(x)),
    [brilinkRecords],
  );

  // Only standalone legacy PPOB tx (not created by POS Ref POS:) to prevent double-counting
  const standalonePpobTx = useMemo(
    () =>
      records.filter(
        (r) =>
          r.module === 'ppob' &&
          r.status !== 'katalog' &&
          r.status !== 'kategori' &&
          !(r.note || '').startsWith('Ref POS:'),
      ),
    [records],
  );

  // --- Separate Ledger / Balance Calculation (2 drawers only: Laci Agen & Laci Konter & PPOB) ---
  const balances = useMemo(() => {
    const map: Record<string, number> = {
      [SOURCE_LACI_AGEN]: 0,
      [SOURCE_LACI_KONTER]: 0,
    };
    allBankNames.forEach((b) => {
      map[b] = 0;
    });

    // Latest Saldo Awal per source (legacy laci_ppob / laci_retail roll safely into Laci Konter & PPOB)
    const latestAwal: Record<string, { date: string; amount: number }> = {};
    saldoAwalList.forEach(({ rec, data }) => {
      const key =
        data.sourceType === 'laci_agen'
          ? SOURCE_LACI_AGEN
          : data.sourceType === 'laci_konter' || data.sourceType === 'laci_ppob' || data.sourceType === 'laci_retail'
          ? SOURCE_LACI_KONTER
          : normalizeSourceLabel(data.sourceName);
      if (!latestAwal[key] || rec.date >= latestAwal[key].date) {
        latestAwal[key] = { date: rec.date, amount: data.amount };
      }
    });
    Object.entries(latestAwal).forEach(([k, v]) => {
      map[k] = v.amount;
    });

    // Apply Agen transactions strictly to Laci Agen / Bank
    trxList.forEach(({ data }) => {
      if (data.jenis === 'Operasional') {
        map[data.fromSource] = (map[data.fromSource] || 0) - data.nominal;
      } else {
        if (data.fromSource) {
          map[data.fromSource] = (map[data.fromSource] || 0) - data.nominal - data.admBank;
        }
        if (data.toSource && data.toSource !== data.fromSource) {
          map[data.toSource] = (map[data.toSource] || 0) + data.nominal;
        }
        map[SOURCE_LACI_AGEN] = (map[SOURCE_LACI_AGEN] || 0) + data.adminLuar + data.adminDalam;
      }
    });

    // Apply Fund Moves (Pindah / Pinjam / Bayar)
    moveList.forEach(({ data }) => {
      if (data.fromSource) {
        map[data.fromSource] = (map[data.fromSource] || 0) - data.nominal - (data.adminFee || 0);
      }
      if (data.toSource) {
        map[data.toSource] = (map[data.toSource] || 0) + data.nominal;
      }
    });

    // Apply POS Konter & PPOB cash sales strictly to Laci Konter & PPOB
    konterSales.forEach(({ data }) => {
      if (data.paymentMethod === 'tunai') {
        map[SOURCE_LACI_KONTER] = (map[SOURCE_LACI_KONTER] || 0) + data.grandTotal;
      }
    });

    // Apply legacy standalone PPOB sales (non-POS) into Laci Konter & PPOB
    standalonePpobTx.forEach((r) => {
      map[SOURCE_LACI_KONTER] = (map[SOURCE_LACI_KONTER] || 0) + (r.amount || 0);
    });

    return map;
  }, [allBankNames, saldoAwalList, trxList, moveList, konterSales, standalonePpobTx]);

  const laciAgenBalance = balances[SOURCE_LACI_AGEN] || 0;
  const laciKonterBalance = balances[SOURCE_LACI_KONTER] || 0;
  const totalCashAsset = laciAgenBalance + laciKonterBalance;
  const totalBankAsset = allBankNames.reduce((a, b) => a + (balances[b] || 0), 0);
  const totalAssetGross = totalCashAsset + totalBankAsset;
  const totalStoreDebtRemaining = storeDebtList.reduce(
    (a, b) => a + Math.max(0, b.data.principal - b.data.paidAmount),
    0,
  );
  const totalCustomerDebtRemaining = custDebtList.reduce(
    (a, b) => a + Math.max(0, b.data.principal + b.data.adminLoket - b.data.paidAmount),
    0,
  );
  const asetSebelumHutang = totalAssetGross;
  const asetBersihSetelahHutang = totalAssetGross - totalStoreDebtRemaining;

  // --- Audit Logger ---
  const writeAudit = async (params: {
    action: RfdLinkAuditPayload['action'];
    targetKind: string;
    refCode: string;
    beforeValue: number;
    afterValue: number;
    reason: string;
  }) => {
    try {
      const payload: RfdLinkAuditPayload = {
        kind: 'audit',
        action: params.action,
        targetKind: params.targetKind,
        refCode: params.refCode,
        beforeValue: params.beforeValue,
        afterValue: params.afterValue,
        diff: params.afterValue - params.beforeValue,
        operatorName,
        reason: params.reason,
      };
      await onSaveModule({
        module: 'brilink',
        code: generateInvoiceNo('AUD'),
        title: `${params.action}: ${params.refCode}`,
        partnerName: operatorName,
        status: params.action.toLowerCase(),
        amount: params.afterValue,
        secondaryAmount: params.afterValue - params.beforeValue,
        date: new Date().toISOString(),
        accountName: 'Audit',
        note: params.reason.slice(0, 480),
        payloadJson: JSON.stringify(payload),
      });
    } catch {
      // Do not block primary CRUD operation if audit write fails
    }
  };

  // --- Dashboard Filtered Metrics ---
  const dashMetrics = useMemo(() => {
    const matchDate = (iso: string) => {
      const y = iso.slice(0, 4);
      const m = iso.slice(5, 7);
      const d = iso.slice(8, 10);
      if (dashYear !== 'all' && y !== dashYear) return false;
      if (dashMonth !== 'all' && m !== dashMonth) return false;
      if (dashDay !== 'all' && d !== dashDay) return false;
      return true;
    };
    const fTrx = trxList.filter((t) => matchDate(t.rec.date));
    const fKonter = konterSales.filter((s) => matchDate(s.rec.date));
    const fPpobLegacy = standalonePpobTx.filter((r) => matchDate(r.date));

    const agenProfitGross = fTrx
      .filter((t) => t.data.jenis !== 'Operasional')
      .reduce((a, b) => a + b.data.adminDalam + b.data.adminLuar, 0);
    const konterProfit = fKonter.reduce((a, b) => a + b.data.profit, 0) + fPpobLegacy.reduce((a, b) => a + (b.secondaryAmount || 0), 0);
    const profitKotor = agenProfitGross + konterProfit;

    const admBank = fTrx.reduce((a, b) => a + b.data.admBank, 0);
    const operasional = fTrx
      .filter((t) => t.data.jenis === 'Operasional')
      .reduce((a, b) => a + b.data.nominal, 0);
    const potBankOps = admBank + operasional;
    const profitBersih = profitKotor - potBankOps;

    return {
      txCount: fTrx.length + fKonter.length + fPpobLegacy.length,
      agenCount: fTrx.length,
      konterCount: fKonter.length + fPpobLegacy.length,
      agenOmset: fTrx.filter((t) => t.data.jenis !== 'Operasional').reduce((a, b) => a + b.data.nominal, 0),
      konterOmset: fKonter.reduce((a, b) => a + b.data.grandTotal, 0) + fPpobLegacy.reduce((a, b) => a + (b.amount || 0), 0),
      profitKotor,
      pengeluaran: operasional,
      admBank,
      potBankOps,
      profitBersih,
    };
  }, [trxList, konterSales, standalonePpobTx, dashYear, dashMonth, dashDay]);

  // --- Transaksi Filtered ---
  const filteredTrx = useMemo(() => {
    return trxList.filter(({ rec, data }) => {
      if (trxDate && rec.date.slice(0, 10) !== trxDate) return false;
      if (trxJenis !== 'all' && data.jenis !== trxJenis) return false;
      if (trxTipe !== 'all' && data.tipe !== trxTipe) return false;
      if (trxBank !== 'all' && data.fromSource !== trxBank && data.toSource !== trxBank) return false;
      if (trxPegawai !== 'all' && data.operatorName !== trxPegawai) return false;
      return true;
    });
  }, [trxList, trxDate, trxJenis, trxTipe, trxBank, trxPegawai]);

  const trxSummary = useMemo(() => {
    const transfer = filteredTrx.filter((t) => t.data.jenis === 'Transfer').reduce((a, b) => a + b.data.nominal, 0);
    const tarikTunai = filteredTrx.filter((t) => t.data.jenis === 'Tarik Tunai').reduce((a, b) => a + b.data.nominal, 0);
    const omset = filteredTrx.filter((t) => t.data.jenis !== 'Operasional').reduce((a, b) => a + b.data.nominal, 0);
    const admBank = filteredTrx.reduce((a, b) => a + b.data.admBank, 0);
    const operasional = filteredTrx.filter((t) => t.data.jenis === 'Operasional').reduce((a, b) => a + b.data.nominal, 0);
    const gross = filteredTrx.filter((t) => t.data.jenis !== 'Operasional').reduce((a, b) => a + b.data.adminDalam + b.data.adminLuar, 0);
    return { transfer, tarikTunai, omset, admBank, operasional, profit: gross - admBank - operasional };
  }, [filteredTrx]);

  // --- Handlers ---
  const openAddTrx = () => {
    setEditingTrx(null);
    setTrxForm({
      jenis: 'Transfer',
      tipe: 'Antar Bank',
      fromSource: allBankNames[0] || 'BRI',
      toSource: SOURCE_LACI_AGEN,
      nominal: '',
      adminDalam: '0',
      adminLuar: '5000',
      admBank: '0',
      customerPhone: '',
      customerName: '',
      note: '',
    });
    setTrxModalOpen(true);
  };

  const openEditTrx = (rec: ModuleRecord, data: RfdLinkTrxPayload) => {
    setEditingTrx(rec);
    setTrxForm({
      jenis: data.jenis,
      tipe: data.tipe,
      fromSource: data.fromSource,
      toSource: data.toSource,
      nominal: String(data.nominal),
      adminDalam: String(data.adminDalam),
      adminLuar: String(data.adminLuar),
      admBank: String(data.admBank),
      customerPhone: data.customerPhone || '',
      customerName: rec.partnerName || '',
      note: rec.note || '',
    });
    setTrxModalOpen(true);
  };

  const handleSaveTrx = async () => {
    const nominal = Number(trxForm.nominal || 0);
    const adminDalam = Number(trxForm.adminDalam || 0);
    const adminLuar = Number(trxForm.adminLuar || 0);
    const admBank = Number(trxForm.admBank || 0);
    if (nominal <= 0) {
      onNotify('Nominal transaksi harus lebih dari 0.', 'err');
      return;
    }

    const beforeFrom = balances[trxForm.fromSource] || 0;
    const beforeTo = balances[trxForm.toSource] || 0;
    const afterFrom =
      trxForm.jenis === 'Operasional'
        ? beforeFrom - nominal
        : beforeFrom - nominal - admBank;
    const afterTo =
      trxForm.jenis === 'Operasional' ? beforeTo : beforeTo + nominal;

    const code = editingTrx?.code || generateInvoiceNo('eL');
    const nowIso = editingTrx?.date || new Date().toISOString();

    const payload: RfdLinkTrxPayload = {
      kind: 'trx',
      drawer: 'agen',
      jenis: trxForm.jenis,
      tipe: trxForm.tipe,
      fromSource: trxForm.fromSource,
      toSource: trxForm.jenis === 'Operasional' ? '' : trxForm.toSource,
      nominal,
      adminDalam,
      adminLuar,
      admBank,
      saldoAwalFrom: beforeFrom,
      saldoAkhirFrom: afterFrom,
      saldoAwalTo: beforeTo,
      saldoAkhirTo: afterTo,
      customerPhone: trxForm.customerPhone.trim() || undefined,
      operatorName,
      branchName: branches[0]?.name || store.name,
      bankName: trxForm.jenis === 'Tarik Tunai' ? trxForm.toSource : trxForm.fromSource,
    };

    await onSaveModule(
      {
        module: 'brilink',
        code,
        title: `${trxForm.jenis} — ${trxForm.tipe}`,
        partnerName: trxForm.customerName.trim() || operatorName,
        status: 'berhasil',
        amount: nominal,
        secondaryAmount: adminDalam + adminLuar - admBank,
        date: nowIso,
        accountName: trxForm.fromSource,
        note: (trxForm.note || `${trxForm.fromSource} → ${trxForm.toSource || '-'}`).slice(0, 480),
        payloadJson: JSON.stringify(payload),
      },
      editingTrx?.id,
    );

    if (!editingTrx && trxForm.jenis !== 'Operasional' && (trxForm.customerPhone.trim() || trxForm.customerName.trim())) {
      const cPhone = trxForm.customerPhone.trim();
      const cName = trxForm.customerName.trim();
      const found = pointList.find(
        (p) =>
          (cPhone && normalizeWaPhone(p.data.phone) === normalizeWaPhone(cPhone)) ||
          (cName && p.rec.title.toLowerCase() === cName.toLowerCase()),
      );
      if (found) {
        const nextPt: RfdLinkCustomerPointPayload = {
          ...found.data,
          points: found.data.points + 1,
          totalTx: found.data.totalTx + 1,
        };
        await onSaveModule(
          {
            module: 'brilink',
            code: found.rec.code,
            title: found.rec.title,
            partnerName: found.data.phone,
            status: 'aktif',
            amount: nextPt.points,
            secondaryAmount: nextPt.totalTx,
            date: nowIso,
            accountName: 'CRM Poin',
            note: `+1 poin dari ${code}`.slice(0, 480),
            payloadJson: JSON.stringify(nextPt),
          },
          found.rec.id,
        );
      } else {
        const nextPt: RfdLinkCustomerPointPayload = {
          kind: 'poin_pelanggan',
          phone: cPhone || '-',
          points: 1,
          totalTx: 1,
          redeemedRewards: [],
        };
        await onSaveModule({
          module: 'brilink',
          code: generateInvoiceNo('PNT'),
          title: cName || cPhone,
          partnerName: cPhone || '-',
          status: 'aktif',
          amount: 1,
          secondaryAmount: 1,
          date: nowIso,
          accountName: 'CRM Poin',
          note: `Member baru dari ${code}`.slice(0, 480),
          payloadJson: JSON.stringify(nextPt),
        });
      }
    }

    await writeAudit({
      action: editingTrx ? 'UBAH' : 'TAMBAH',
      targetKind: 'trx',
      refCode: code,
      beforeValue: editingTrx ? editingTrx.amount : beforeFrom,
      afterValue: nominal,
      reason: `${editingTrx ? 'Edit' : 'Input'} ${trxForm.jenis} (${trxForm.tipe}) ${trxForm.fromSource} → ${trxForm.toSource || '-'}`,
    });

    setEditingTrx(null);
    setTrxModalOpen(false);
  };

  // Universal Delete Handler (works reliably across ALL tabs)
  const executeConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeletingBusy(true);
    try {
      const target = confirmDelete;
      await onDeleteModule(target.rec.id);
      if (!target.skipAudit) {
        await writeAudit({
          action: 'HAPUS',
          targetKind: parseRfdLinkPayload(target.rec)?.kind || 'data',
          refCode: target.rec.code,
          beforeValue: target.rec.amount,
          afterValue: 0,
          reason: `Hapus ${target.label}`,
        });
      }
      setConfirmDelete(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus data.', 'err');
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleSaveMove = async (kind: 'pindah' | 'pinjam' | 'bayar') => {
    const nominal = Number(moveForm.nominal || 0);
    if (nominal <= 0) {
      onNotify('Nominal harus lebih dari 0.', 'err');
      return;
    }
    const code = editingMove?.code || generateInvoiceNo(kind === 'pindah' ? 'PND' : kind === 'pinjam' ? 'PJM' : 'BYR');
    const payload: RfdLinkSaldoMovePayload = {
      kind,
      fromSource: moveForm.fromSource,
      toSource: moveForm.toSource,
      nominal,
      adminFee: Number(moveForm.adminFee || 0),
      lenderOrBorrower: moveForm.lenderOrBorrower.trim() || undefined,
      refLoanId: moveForm.refLoanId || undefined,
      operatorName,
      isPaidOff: kind === 'bayar',
    };
    await onSaveModule(
      {
        module: 'brilink',
        code,
        title: `${kind.toUpperCase()}: ${moveForm.fromSource} → ${moveForm.toSource}`,
        partnerName: moveForm.lenderOrBorrower.trim() || operatorName,
        status: kind === 'pinjam' ? 'belum_lunas' : 'selesai',
        amount: nominal,
        secondaryAmount: payload.adminFee,
        date: editingMove?.date || new Date().toISOString(),
        accountName: moveForm.fromSource,
        note: (moveForm.note || `${kind} saldo`).slice(0, 480),
        payloadJson: JSON.stringify(payload),
      },
      editingMove?.id,
    );

    if (!editingMove && kind === 'bayar' && moveForm.refLoanId) {
      const loan = moveList.find((m) => m.rec.id === moveForm.refLoanId && m.data.kind === 'pinjam');
      if (loan) {
        const updated = { ...loan.data, isPaidOff: true };
        await onSaveModule(
          {
            module: 'brilink',
            code: loan.rec.code,
            title: loan.rec.title,
            partnerName: loan.rec.partnerName,
            status: 'lunas',
            amount: loan.rec.amount,
            secondaryAmount: loan.rec.secondaryAmount,
            date: loan.rec.date,
            accountName: loan.rec.accountName,
            note: `${loan.rec.note || ''} [LUNAS via ${code}]`.slice(0, 480),
            payloadJson: JSON.stringify(updated),
          },
          loan.rec.id,
        );
      }
    }

    await writeAudit({
      action: editingMove ? 'UBAH' : kind === 'pindah' ? 'PINDAH' : kind === 'pinjam' ? 'PINJAM' : 'BAYAR',
      targetKind: kind,
      refCode: code,
      beforeValue: editingMove ? editingMove.amount : balances[moveForm.fromSource] || 0,
      afterValue: nominal,
      reason: `${editingMove ? 'Edit ' : ''}${kind.toUpperCase()} saldo ${formatRupiah(nominal)} dari ${moveForm.fromSource} ke ${moveForm.toSource}`,
    });

    setEditingMove(null);
    setMoveForm({ ...moveForm, nominal: '', adminFee: '0', note: '', lenderOrBorrower: '', refLoanId: '' });
  };

  const handleSaveSaldoAwal = async () => {
    const amount = Number(awalForm.amount || 0);
    if (amount < 0) return;
    const mappedName =
      awalForm.sourceType === 'laci_agen'
        ? SOURCE_LACI_AGEN
        : awalForm.sourceType === 'laci_konter'
        ? SOURCE_LACI_KONTER
        : awalForm.sourceName;

    const code = editingAwal?.code || generateInvoiceNo('AWL');
    const payload: RfdLinkSaldoAwalPayload = {
      kind: 'saldo_awal',
      sourceType: awalForm.sourceType,
      sourceName: mappedName,
      amount,
      operatorName,
      shiftDate: awalForm.shiftDate,
    };
    await onSaveModule(
      {
        module: 'brilink',
        code,
        title: `Saldo Awal — ${mappedName}`,
        partnerName: operatorName,
        status: 'aktif',
        amount,
        date: editingAwal?.date || new Date().toISOString(),
        accountName: mappedName,
        note: (awalForm.note || `Saldo awal ${awalForm.shiftDate}`).slice(0, 480),
        payloadJson: JSON.stringify(payload),
      },
      editingAwal?.id,
    );
    await writeAudit({
      action: editingAwal ? 'UBAH' : 'TAMBAH',
      targetKind: 'saldo_awal',
      refCode: code,
      beforeValue: editingAwal ? editingAwal.amount : balances[mappedName] || 0,
      afterValue: amount,
      reason: `${editingAwal ? 'Edit' : 'Set'} saldo awal ${mappedName} menjadi ${formatRupiah(amount)}`,
    });
    setEditingAwal(null);
    setAwalForm({ ...awalForm, amount: '', note: '' });
  };

  const handleSaveClosingTunai = async () => {
    const physical = RFDLINK_DENOMINATIONS.reduce(
      (sum, d) => sum + d * (denomCounts[String(d)] || 0),
      0,
    );
    const systemTotal = closingDrawer === 'agen' ? laciAgenBalance : laciKonterBalance;
    const diff = physical - systemTotal;
    const code = generateInvoiceNo('CLZ');
    const payload: RfdLinkClosingPayload = {
      kind: 'closing_tunai',
      drawer: closingDrawer,
      denominations: denomCounts,
      systemTotal,
      physicalTotal: physical,
      difference: diff,
      operatorName,
    };
    await onSaveModule({
      module: 'brilink',
      code,
      title: `Closing Tunai — ${RFDLINK_DRAWER_LABELS[closingDrawer]}`,
      partnerName: operatorName,
      status: diff === 0 ? 'cocok' : 'selisih',
      amount: physical,
      secondaryAmount: diff,
      date: new Date().toISOString(),
      accountName: RFDLINK_DRAWER_LABELS[closingDrawer],
      note: `Sistem ${formatRupiah(systemTotal)} vs Fisik ${formatRupiah(physical)} (Selisih ${formatRupiah(diff)})`.slice(0, 480),
      payloadJson: JSON.stringify(payload),
    });
    await writeAudit({
      action: 'CLOSING',
      targetKind: 'closing_tunai',
      refCode: code,
      beforeValue: systemTotal,
      afterValue: physical,
      reason: `Closing ${RFDLINK_DRAWER_LABELS[closingDrawer]} — selisih ${formatRupiah(diff)}`,
    });
    setDenomCounts({});
  };

  const handleSaveClosingSaldo = async () => {
    const sourceBalances: Record<string, number> = {};
    let physicalTotal = 0;
    allBankNames.forEach((b) => {
      const val = Number(closingSaldoInputs[b] ?? balances[b] ?? 0);
      sourceBalances[b] = val;
      physicalTotal += val;
    });
    const diff = physicalTotal - totalBankAsset;
    const code = generateInvoiceNo('CLS');
    const payload: RfdLinkClosingPayload = {
      kind: 'closing_saldo',
      sourceBalances,
      systemTotal: totalBankAsset,
      physicalTotal,
      difference: diff,
      operatorName,
    };
    await onSaveModule({
      module: 'brilink',
      code,
      title: 'Closing Semua Saldo Bank & e-Wallet',
      partnerName: operatorName,
      status: diff === 0 ? 'cocok' : 'selisih',
      amount: physicalTotal,
      secondaryAmount: diff,
      date: new Date().toISOString(),
      accountName: 'Semua Bank',
      note: `Sistem ${formatRupiah(totalBankAsset)} vs Aktual ${formatRupiah(physicalTotal)}`.slice(0, 480),
      payloadJson: JSON.stringify(payload),
    });
    await writeAudit({
      action: 'CLOSING',
      targetKind: 'closing_saldo',
      refCode: code,
      beforeValue: totalBankAsset,
      afterValue: physicalTotal,
      reason: `Closing semua saldo bank/digital — selisih ${formatRupiah(diff)}`,
    });
    setClosingSaldoInputs({});
  };

  const handleExportTrxExcel = () => {
    downloadExcelXlsx(
      `rfdlink-transaksi-${todayDateInput()}.xlsx`,
      ['No Transaksi', 'Tanggal', 'Petugas', 'Dari', 'Ke', 'Jenis', 'Tipe', 'Nominal', 'Admin Dalam', 'Admin Luar', 'Adm Bank', 'Profit'],
      filteredTrx.map(({ rec, data }) => [
        rec.code,
        formatDateTime(rec.date),
        data.operatorName,
        data.fromSource,
        data.toSource || '-',
        data.jenis,
        data.tipe,
        data.nominal,
        data.adminDalam,
        data.adminLuar,
        data.admBank,
        data.adminDalam + data.adminLuar - data.admBank,
      ]),
      'RFDLink_Transaksi',
    );
    onNotify('Laporan Excel RFDLink berhasil diunduh.');
  };

  const handleCopyWaReport = async () => {
    const lines = [
      `*LAPORAN RFDLINK — ${store.name}*`,
      `Tanggal: ${trxDate || todayDateInput()}`,
      `Laci Agen: ${formatRupiah(laciAgenBalance)}`,
      `Laci Konter & PPOB: ${formatRupiah(laciKonterBalance)}`,
      `Saldo Bank/Digital: ${formatRupiah(totalBankAsset)}`,
      `Total Aset: ${formatRupiah(totalAssetGross)}`,
      `---`,
      `Transfer: ${formatRupiah(trxSummary.transfer)}`,
      `Tarik Tunai: ${formatRupiah(trxSummary.tarikTunai)}`,
      `Omset Agen: ${formatRupiah(trxSummary.omset)}`,
      `Adm Bank: ${formatRupiah(trxSummary.admBank)}`,
      `Operasional: ${formatRupiah(trxSummary.operasional)}`,
      `*Profit Bersih Agen: ${formatRupiah(trxSummary.profit)}*`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(lines);
      onNotify('Rekap WhatsApp disalin ke clipboard.');
    } catch {
      onNotify('Gagal menyalin teks ke clipboard.', 'err');
    }
  };

  const openTrxReceipt = (rec: ModuleRecord, data: RfdLinkTrxPayload) => {
    setBtStatus('');
    setReceiptModal({
      header: settings.storeHeader || store.name,
      address: settings.storeAddress,
      phone: settings.storePhone,
      title: `${data.jenis} — ${data.tipe}`,
      refNo: rec.code,
      date: rec.date,
      drawerLabel: 'Laci Agen',
      operator: data.operatorName,
      lines: [
        { label: 'Sumber Dana', value: `${data.fromSource} → ${data.toSource || '-'}` },
        { label: 'Nominal', value: formatRupiah(data.nominal), bold: true },
        { label: 'Biaya Admin', value: formatRupiah(data.adminLuar + data.adminDalam) },
        ...(data.customerPhone ? [{ label: 'No. Pelanggan', value: data.customerPhone }] : []),
      ],
      totalLabel: 'TOTAL BAYAR',
      totalValue: data.nominal + data.adminLuar,
      footer: settings.receiptFooter,
      paperSize: settings.paperSize,
    });
  };

  const handleSaveSettings = async (next: RfdLinkSettingsPayload) => {
    await onSaveModule(
      {
        module: 'brilink',
        code: 'RLK-SETTINGS',
        title: 'Pengaturan RFDLink',
        partnerName: operatorName,
        status: 'aktif',
        amount: 0,
        date: new Date().toISOString(),
        accountName: 'Sistem',
        note: `Paper ${next.paperSize} · ${next.storeHeader}`.slice(0, 480),
        payloadJson: JSON.stringify(next),
      },
      settingsRec?.id,
    );
    setSettingsDraft(null);
  };

  // --- Navigation Sections ---
  const navGroups: Array<{
    key: string;
    label: string;
    items: Array<{ id: RfdLinkTab; label: string; icon: typeof LayoutDashboard; badge?: string }>;
  }> = [
    {
      key: 'transaksi',
      label: 'TRANSAKSI',
      items: [
        { id: 'trx', label: 'Transaksi Agen', icon: ArrowLeftRight },
        { id: 'pos', label: 'Kasir POS (Konter & PPOB)', icon: ShoppingCart },
        { id: 'ppob', label: 'Katalog & Stok PPOB', icon: Smartphone, badge: 'Stok' },
      ],
    },
    {
      key: 'saldo',
      label: 'KELOLA SALDO',
      items: [
        { id: 'pindah', label: 'Pindah Saldo', icon: RefreshCw },
        { id: 'pinjam', label: 'Pinjam Saldo', icon: HandCoins },
        { id: 'bayar', label: 'Bayar Saldo', icon: CreditCard },
        { id: 'saldo_awal', label: 'Saldo / Kas Awal', icon: Wallet },
      ],
    },
    {
      key: 'closing',
      label: 'CLOSINGAN & AUDIT',
      items: [
        { id: 'closing_tunai', label: 'Hitung Uang Tunai', icon: Banknote },
        { id: 'closing_saldo', label: 'Hitung Semua Saldo', icon: Calculator },
        { id: 'audit', label: 'Analisa Selisih Saldo', icon: Activity },
      ],
    },
    {
      key: 'crm',
      label: 'CRM & HUTANG',
      items: [
        { id: 'poin', label: 'Poin Pelanggan', icon: Award },
        { id: 'hutang_pelanggan', label: 'Hutang Pelanggan', icon: Users },
        { id: 'hutang_toko', label: 'Hutang Toko', icon: Store },
      ],
    },
    {
      key: 'sistem',
      label: 'STRUK & AKSES',
      items: [
        { id: 'struk', label: 'Cetak Struk 58/80mm', icon: Printer },
        { id: 'bank', label: 'Master Bank', icon: Landmark },
        { id: 'setting_struk', label: 'Pengaturan Struk', icon: Settings },
        { id: 'akses', label: 'Hak Akses', icon: ShieldCheck },
      ],
    },
  ];

  const selectTab = (tab: RfdLinkTab) => {
    setActiveTab(tab);
    setEditingMove(null);
    setEditingAwal(null);
    setMobileNavOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full w-[252px] bg-[#0D1F3C] text-white select-none">
      <div className="h-[62px] px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#126AB2] flex items-center justify-center shrink-0 ring-2 ring-[#FDD604]/70">
            <Landmark className="w-4 h-4 text-[#FDD604]" />
          </div>
          <div className="min-w-0">
            <div className="text-base font-black tracking-tight leading-none">
              RFD<span className="text-[#FDD604]">Link</span>
            </div>
            <div className="text-[9.5px] font-bold uppercase tracking-widest text-blue-200 mt-0.5 truncate">
              Agen · Konter · PPOB
            </div>
          </div>
        </div>
        <button type="button" onClick={() => setMobileNavOpen(false)} className="lg:hidden p-1 text-white/70 hover:text-white">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-3 pt-3 pb-2 shrink-0">
        <button
          type="button"
          onClick={onExit}
          className="w-full h-9 px-3 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold flex items-center gap-2 text-blue-100 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#FDD604]" />
          Kembali ke RFD Retail
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-1">
        {canAccess('dashboard') && (
          <button
            type="button"
            onClick={() => selectTab('dashboard')}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'dashboard'
                ? 'bg-[#126AB2] text-white border-l-4 border-[#FDD604]'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            <span>Dashboard</span>
          </button>
        )}

        {navGroups.map((g) => {
          const visibleItems = g.items.filter((it) => canAccess(it.id));
          if (visibleItems.length === 0) return null;
          const isOpen = openGroups[g.key];
          return (
            <div key={g.key} className="pt-2">
              <button
                type="button"
                onClick={() => setOpenGroups((p) => ({ ...p, [g.key]: !p[g.key] }))}
                className="w-full flex items-center justify-between px-3 py-1 text-[10px] font-bold tracking-wider text-blue-300/80 uppercase hover:text-white"
              >
                <span>{g.label}</span>
                {isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              </button>
              {isOpen && (
                <div className="mt-0.5 space-y-0.5">
                  {visibleItems.map((it) => {
                    const Icon = it.icon;
                    const active = activeTab === it.id;
                    return (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => selectTab(it.id)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[12px] font-semibold transition-colors ${
                          active
                            ? 'bg-[#126AB2] text-white border-l-4 border-[#EC248C]'
                            : 'text-slate-300 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{it.label}</span>
                        </span>
                        {it.badge && (
                          <span className="text-[9px] font-extrabold bg-[#FDD604] text-[#0D1F3C] px-1.5 py-0.5 rounded uppercase">
                            {it.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 bg-black/20 shrink-0 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-bold text-white truncate">{operatorName}</div>
          <div className="text-[10px] font-semibold text-[#FDD604] uppercase">{operatorRole}</div>
        </div>
        <button type="button" onClick={onExit} title="Keluar RFDLink" className="p-1.5 rounded-lg hover:bg-white/10 text-blue-200 hover:text-white">
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  // Denomination calculator total (2 drawers only)
  const denomPhysicalTotal = RFDLINK_DENOMINATIONS.reduce(
    (s, d) => s + d * (denomCounts[String(d)] || 0),
    0,
  );
  const denomSystemTotal = closingDrawer === 'agen' ? laciAgenBalance : laciKonterBalance;

  const filteredPoints = pointList.filter((p) => {
    const q = poinSearch.trim().toLowerCase();
    if (!q) return true;
    return p.rec.title.toLowerCase().includes(q) || p.data.phone.toLowerCase().includes(q);
  });

  const sampleReceipt: ThermalReceiptData = {
    header: settings.storeHeader || store.name,
    address: settings.storeAddress,
    phone: settings.storePhone,
    title: 'CONTOH STRUK RFDLINK',
    refNo: 'RLK-PREVIEW-01',
    date: new Date().toISOString(),
    drawerLabel: 'Laci Agen',
    operator: operatorName,
    lines: [
      { label: 'Layanan', value: 'Transfer Antar Bank' },
      { label: 'Nominal', value: formatRupiah(500000), bold: true },
      { label: 'Admin Loket', value: formatRupiah(5000) },
    ],
    totalLabel: 'TOTAL BAYAR',
    totalValue: 505000,
    footer: settings.receiptFooter,
    paperSize: settings.paperSize,
  };

  if (activeTab === 'pos') {
    return (
      <RfdLinkPosSection
        records={records}
        konterDrawerBalance={laciKonterBalance}
        operatorName={operatorName}
        storeName={store.name}
        settings={settings}
        onSaveModule={onSaveModule}
        onDeleteModule={onDeleteModule}
        onOpenPpobCatalog={() => selectTab('ppob')}
        onOpenCustomers={() => selectTab('poin')}
        onOpenSettings={() => selectTab('setting_struk')}
        onExit={() => selectTab('dashboard')}
        onWriteAudit={writeAudit}
        onNotify={onNotify}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F0F4FA] text-slate-900">
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">{sidebarContent}</aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileNavOpen(false)} />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-[58px] px-4 lg:px-6 bg-white border-b border-slate-200 sticky top-0 z-30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-slate-700 hover:bg-slate-100"
              aria-label="Menu RFDLink"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[#0D1F3C] truncate">
                {RFDLINK_ALL_TAB_OPTIONS.find((t) => t.key === activeTab)?.label || 'RFDLink'}
              </div>
              <div className="text-[10.5px] text-slate-500 truncate hidden sm:block">
                {store.name} · 2 Laci Terpisah (Agen &amp; Konter/PPOB) — Laci Retail ada di RFD Retail
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-1.5 px-2.5 h-8 rounded-lg bg-[#0D1F3C] text-white text-[11px] font-bold">
              <span>{operatorRole.toUpperCase()}</span>
              <span className="text-[#FDD604]">•</span>
              <span className="max-w-[120px] truncate">{operatorName}</span>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="h-8 px-3 rounded-lg bg-[#EC248C] text-white text-xs font-bold hover:brightness-95"
            >
              RFD Retail
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto space-y-5">
          {/* ============ DASHBOARD ============ */}
          {activeTab === 'dashboard' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#126AB2] p-4 flex flex-wrap items-end gap-3 text-white shadow-sm">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-blue-100 mb-1">Tahun</label>
                  <select
                    value={dashYear}
                    onChange={(e) => setDashYear(e.target.value)}
                    className="h-9 px-3 rounded-lg bg-white text-slate-900 text-xs font-bold font-num focus:outline-none"
                  >
                    <option value="all">Semua</option>
                    {['2024', '2025', '2026', '2027'].map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-blue-100 mb-1">Bulan</label>
                  <select
                    value={dashMonth}
                    onChange={(e) => setDashMonth(e.target.value)}
                    className="h-9 px-3 rounded-lg bg-white text-slate-900 text-xs font-bold focus:outline-none"
                  >
                    <option value="all">Semua Bulan</option>
                    {MONTHS_ID.map((m, idx) => (
                      <option key={m} value={String(idx + 1).padStart(2, '0')}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-blue-100 mb-1">Tanggal</label>
                  <select
                    value={dashDay}
                    onChange={(e) => setDashDay(e.target.value)}
                    className="h-9 px-3 rounded-lg bg-white text-slate-900 text-xs font-bold font-num focus:outline-none"
                  >
                    <option value="all">Semua</option>
                    {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDashYear(String(now.getFullYear()));
                    setDashMonth(String(now.getMonth() + 1).padStart(2, '0'));
                    setDashDay('all');
                  }}
                  className="h-9 px-3.5 rounded-lg bg-[#FDD604] text-[#0D1F3C] text-xs font-extrabold hover:brightness-95"
                >
                  Reset Bulan Ini
                </button>
              </div>

              <div className="rounded-2xl bg-[#126AB2] p-5 text-white shadow-md space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center">
                      <Building2 className="w-5 h-5 text-[#FDD604]" />
                    </div>
                    <div>
                      <h2 className="text-sm font-extrabold">
                        Ringkasan RFDLink ({Math.max(1, branches.length)} outlet)
                      </h2>
                      <p className="text-[11px] text-blue-100">
                        Laci Agen &amp; Laci Konter/PPOB terpisah dari laci kasir RFD Retail
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-white/15 text-[11px] font-bold font-num">
                    {dashMetrics.txCount} Transaksi Periode
                  </span>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-xl bg-white/12 p-3.5 border border-white/15">
                    <div className="text-[10.5px] font-bold uppercase text-blue-100">Profit Kotor</div>
                    <div className="mt-1 text-xl font-extrabold font-num tabular-nums">{formatRupiah(dashMetrics.profitKotor)}</div>
                    <div className="text-[10px] text-blue-100/80 mt-0.5">Agen + Konter &amp; PPOB</div>
                  </div>
                  <div className="rounded-xl bg-white/12 p-3.5 border border-white/15">
                    <div className="text-[10.5px] font-bold uppercase text-blue-100">Pengeluaran</div>
                    <div className="mt-1 text-xl font-extrabold font-num tabular-nums">{formatRupiah(dashMetrics.pengeluaran)}</div>
                    <div className="text-[10px] text-blue-100/80 mt-0.5">Total Biaya Operasional</div>
                  </div>
                  <div className="rounded-xl bg-white/12 p-3.5 border border-white/15">
                    <div className="text-[10.5px] font-bold uppercase text-blue-100">Pot Bank + Ops</div>
                    <div className="mt-1 text-xl font-extrabold font-num tabular-nums">{formatRupiah(dashMetrics.potBankOps)}</div>
                    <div className="text-[10px] text-blue-100/80 mt-0.5">Adm Bank {formatNumber(dashMetrics.admBank)}</div>
                  </div>
                  <div className="rounded-xl bg-emerald-600 p-3.5 border border-emerald-400/40">
                    <div className="text-[10.5px] font-bold uppercase text-emerald-100">Profit Bersih</div>
                    <div className="mt-1 text-xl font-extrabold font-num tabular-nums">{formatRupiah(dashMetrics.profitBersih)}</div>
                    <div className="text-[10px] text-emerald-100/90 mt-0.5">Kotor − Pot Bank − Ops</div>
                  </div>

                  <div className="rounded-xl bg-white/12 p-3.5 border border-white/15">
                    <div className="text-[10.5px] font-bold uppercase text-blue-100">Asset Cash (2 Laci)</div>
                    <div className="mt-1 text-xl font-extrabold font-num tabular-nums">{formatRupiah(totalCashAsset)}</div>
                    <div className="text-[10px] text-blue-100/80 mt-0.5">Laci Agen + Konter/PPOB</div>
                  </div>
                  <div className="rounded-xl bg-white/12 p-3.5 border border-white/15">
                    <div className="text-[10.5px] font-bold uppercase text-blue-100">Asset Saldo</div>
                    <div className="mt-1 text-xl font-extrabold font-num tabular-nums">{formatRupiah(totalBankAsset)}</div>
                    <div className="text-[10px] text-blue-100/80 mt-0.5">Rekening Bank &amp; e-Wallet</div>
                  </div>
                  <div className="rounded-xl bg-[#EC248C] p-3.5 border border-pink-300/30">
                    <div className="text-[10.5px] font-bold uppercase text-pink-100">Hutang Toko</div>
                    <div className="mt-1 text-xl font-extrabold font-num tabular-nums">{formatRupiah(totalStoreDebtRemaining)}</div>
                    <div className="text-[10px] text-pink-100/90 mt-0.5">Piutang Pelanggan: {formatNumber(totalCustomerDebtRemaining)}</div>
                  </div>
                  <div className="rounded-xl bg-[#FDD604] text-[#0D1F3C] p-3.5">
                    <div className="text-[10px] font-extrabold uppercase">Aset Toko (Sebelum Hutang)</div>
                    <div className="mt-1 text-xl font-black font-num tabular-nums">{formatRupiah(asetSebelumHutang)}</div>
                    <div className="text-[10px] font-bold mt-0.5">
                      Bersih: {formatRupiah(asetBersihSetelahHutang)}
                    </div>
                  </div>
                </div>
              </div>

              {/* 2 SEPARATE DRAWERS */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-sm">
                  <div className="px-4 py-3 bg-[#126AB2] text-white flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase">Laci Agen (Tarik Tunai / Transfer / Virtual)</span>
                    <Landmark className="w-4 h-4 text-[#FDD604]" />
                  </div>
                  <div className="p-4 space-y-2">
                    <div className="text-2xl font-black text-slate-900 font-num tabular-nums">
                      {formatRupiah(laciAgenBalance)}
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                      <div>
                        <span className="text-slate-500">Transaksi Periode</span>
                        <div className="font-bold font-num">{dashMetrics.agenCount}</div>
                      </div>
                      <div>
                        <span className="text-slate-500">Omset Agen</span>
                        <div className="font-bold font-num">{formatRupiah(dashMetrics.agenOmset)}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => selectTab('trx')}
                      className="w-full mt-2 h-9 rounded-lg bg-blue-50 text-[#126AB2] text-xs font-bold hover:bg-blue-100"
                    >
                      Buka Transaksi Agen
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-sm">
                  <div className="px-4 py-3 bg-[#EC248C] text-white flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase">Laci Konter &amp; PPOB (Barang Konter + Pulsa)</span>
                    <ShoppingCart className="w-4 h-4 text-[#FDD604]" />
                  </div>
                  <div className="p-4 space-y-2">
                    <div className="text-2xl font-black text-slate-900 font-num tabular-nums">
                      {formatRupiah(laciKonterBalance)}
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                      <div>
                        <span className="text-slate-500">Transaksi Periode</span>
                        <div className="font-bold font-num">{dashMetrics.konterCount}</div>
                      </div>
                      <div>
                        <span className="text-slate-500">Omset Konter &amp; PPOB</span>
                        <div className="font-bold font-num">{formatRupiah(dashMetrics.konterOmset)}</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-2">
                      <button
                        type="button"
                        onClick={() => selectTab('pos')}
                        className="h-9 rounded-lg bg-[#EC248C] text-white text-xs font-bold hover:brightness-95"
                      >
                        Kasir POS
                      </button>
                      <button
                        type="button"
                        onClick={() => selectTab('ppob')}
                        className="h-9 rounded-lg bg-pink-50 text-[#EC248C] text-xs font-bold hover:bg-pink-100"
                      >
                        Katalog PPOB
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============ TRANSAKSI AGEN ============ */}
          {activeTab === 'trx' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
                <div className="rounded-xl bg-[#126AB2] text-white p-3">
                  <div className="text-[10px] font-bold uppercase text-blue-100">Transfer</div>
                  <div className="text-sm font-extrabold font-num tabular-nums mt-0.5">{formatRupiah(trxSummary.transfer)}</div>
                </div>
                <div className="rounded-xl bg-teal-600 text-white p-3">
                  <div className="text-[10px] font-bold uppercase text-teal-100">Tarik Tunai</div>
                  <div className="text-sm font-extrabold font-num tabular-nums mt-0.5">{formatRupiah(trxSummary.tarikTunai)}</div>
                </div>
                <div className="rounded-xl bg-[#0D1F3C] text-white p-3">
                  <div className="text-[10px] font-bold uppercase text-blue-200">Omset</div>
                  <div className="text-sm font-extrabold font-num tabular-nums mt-0.5">{formatRupiah(trxSummary.omset)}</div>
                </div>
                <div className="rounded-xl bg-[#FDD604] text-[#0D1F3C] p-3">
                  <div className="text-[10px] font-extrabold uppercase">Adm Bank</div>
                  <div className="text-sm font-black font-num tabular-nums mt-0.5">{formatRupiah(trxSummary.admBank)}</div>
                </div>
                <div className="rounded-xl bg-orange-600 text-white p-3">
                  <div className="text-[10px] font-bold uppercase text-orange-100">Operasional</div>
                  <div className="text-sm font-extrabold font-num tabular-nums mt-0.5">{formatRupiah(trxSummary.operasional)}</div>
                </div>
                <div className="rounded-xl bg-emerald-600 text-white p-3">
                  <div className="text-[10px] font-bold uppercase text-emerald-100">Profit</div>
                  <div className="text-sm font-extrabold font-num tabular-nums mt-0.5">{formatRupiah(trxSummary.profit)}</div>
                </div>
              </div>

              <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase text-slate-500">Total Aset RFDLink</span>
                  <span className="text-2xl font-black text-emerald-700 font-num tabular-nums">
                    {formatRupiah(totalAssetGross)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold font-num">
                    LACI AGEN: {formatRupiah(laciAgenBalance)}
                  </span>
                  <span className="px-3 py-1.5 rounded-lg bg-[#EC248C] text-white text-[11px] font-bold font-num">
                    LACI KONTER &amp; PPOB: {formatRupiah(laciKonterBalance)}
                  </span>
                  {allBankNames.slice(0, 6).map((b) => (
                    <span key={b} className="px-3 py-1.5 rounded-lg bg-[#126AB2] text-white text-[11px] font-bold font-num">
                      {b}: {formatRupiah(balances[b] || 0)}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={handleExportTrxExcel} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold">
                    <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
                  </button>
                  <button type="button" onClick={() => void handleCopyWaReport()} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-green-600 text-white text-xs font-bold">
                    <MessageCircle className="w-3.5 h-3.5" /> WA
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const first = filteredTrx[0];
                      if (first) openTrxReceipt(first.rec, first.data);
                      else onNotify('Belum ada transaksi untuk dicetak.', 'err');
                    }}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#126AB2] text-white text-xs font-bold"
                  >
                    <Printer className="w-3.5 h-3.5" /> Struk
                  </button>
                  <button type="button" onClick={() => setShowCashflow((v) => !v)} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#FDD604] text-[#0D1F3C] text-xs font-extrabold">
                    <TrendingUp className="w-3.5 h-3.5" /> Cashflow
                  </button>
                  <button type="button" onClick={openAddTrx} className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#EC248C] text-white text-xs font-bold ml-auto">
                    <Plus className="w-3.5 h-3.5" /> Tambah Transaksi
                  </button>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                  <select value={trxJenis} onChange={(e) => setTrxJenis(e.target.value)} className="h-8 px-2.5 border border-slate-200 rounded-lg text-xs">
                    <option value="all">--Jenis--</option>
                    {JENIS_OPTIONS.map((j) => <option key={j} value={j}>{j}</option>)}
                  </select>
                  <select value={trxBank} onChange={(e) => setTrxBank(e.target.value)} className="h-8 px-2.5 border border-slate-200 rounded-lg text-xs">
                    <option value="all">--Bank / Sumber--</option>
                    {allSources.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <select value={trxTipe} onChange={(e) => setTrxTipe(e.target.value)} className="h-8 px-2.5 border border-slate-200 rounded-lg text-xs">
                    <option value="all">--Tipe--</option>
                    {Object.values(TIPE_BY_JENIS).flat().map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <input type="date" value={trxDate} onChange={(e) => setTrxDate(e.target.value)} className="h-8 px-2.5 border border-slate-200 rounded-lg text-xs font-num" />
                  <select value={trxPegawai} onChange={(e) => setTrxPegawai(e.target.value)} className="h-8 px-2.5 border border-slate-200 rounded-lg text-xs">
                    <option value="all">--Pegawai--</option>
                    {Array.from(new Set([operatorName, ...employees.map((e) => e.name), ...trxList.map((t) => t.data.operatorName)])).map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>

                {showCashflow && (
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <div>
                      <div className="text-[10px] font-bold text-slate-500">Kas Masuk (Tarik Tunai + Fee)</div>
                      <div className="font-extrabold font-num text-emerald-700">{formatRupiah(trxSummary.tarikTunai + trxSummary.profit)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-slate-500">Kas Keluar (Transfer + Ops)</div>
                      <div className="font-extrabold font-num text-red-600">{formatRupiah(trxSummary.transfer + trxSummary.operasional)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-slate-500">Arus Bersih</div>
                      <div className="font-extrabold font-num text-[#126AB2]">
                        {formatRupiah(trxSummary.tarikTunai + trxSummary.profit - trxSummary.transfer - trxSummary.operasional)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-slate-500">Total Transaksi Tampil</div>
                      <div className="font-extrabold font-num">{filteredTrx.length} Trx</div>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-[11.5px]">
                    <thead className="bg-[#0D1F3C] text-white">
                      <tr>
                        <th className="px-2.5 py-2.5 text-center font-bold">No</th>
                        <th className="px-2.5 py-2.5 text-left font-bold">Tanggal / Petugas</th>
                        <th className="px-2.5 py-2.5 text-left font-bold">No Transaksi</th>
                        <th className="px-2.5 py-2.5 text-left font-bold">Sumber Dana</th>
                        <th className="px-2.5 py-2.5 text-left font-bold">Jenis</th>
                        <th className="px-2.5 py-2.5 text-left font-bold">Tipe</th>
                        <th className="px-2.5 py-2.5 text-right font-bold">Saldo Awal</th>
                        <th className="px-2.5 py-2.5 text-right font-bold">Nominal</th>
                        <th className="px-2.5 py-2.5 text-right font-bold">Adm Dalam</th>
                        <th className="px-2.5 py-2.5 text-right font-bold">Adm Luar</th>
                        <th className="px-2.5 py-2.5 text-right font-bold">Adm Bank</th>
                        <th className="px-2.5 py-2.5 text-right font-bold">Saldo Akhir</th>
                        <th className="px-2.5 py-2.5 text-center font-bold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredTrx.length === 0 ? (
                        <tr><td colSpan={13} className="py-10 text-center text-slate-400">Belum ada transaksi agen.</td></tr>
                      ) : (
                        filteredTrx.map(({ rec, data }, i) => (
                          <tr key={rec.id} className="hover:bg-slate-50">
                            <td className="px-2.5 py-2 text-center font-num text-slate-500">{i + 1}</td>
                            <td className="px-2.5 py-2">
                              <div className="font-bold text-slate-800">{data.operatorName}</div>
                              <div className="text-[10px] text-slate-500">{formatDateTime(rec.date)}</div>
                            </td>
                            <td className="px-2.5 py-2 font-num font-bold text-[#126AB2]">{rec.code}</td>
                            <td className="px-2.5 py-2 font-bold text-slate-700 whitespace-nowrap">
                              {data.fromSource} {data.toSource ? `→ ${data.toSource}` : ''}
                            </td>
                            <td className="px-2.5 py-2 font-semibold">{data.jenis}</td>
                            <td className="px-2.5 py-2 text-slate-600">{data.tipe}</td>
                            <td className="px-2.5 py-2 text-right font-num tabular-nums text-slate-500">{formatNumber(data.saldoAwalFrom)}</td>
                            <td className="px-2.5 py-2 text-right font-num tabular-nums font-bold text-[#126AB2]">{formatNumber(data.nominal)}</td>
                            <td className="px-2.5 py-2 text-right font-num tabular-nums">{formatNumber(data.adminDalam)}</td>
                            <td className="px-2.5 py-2 text-right font-num tabular-nums text-emerald-700 font-bold">{formatNumber(data.adminLuar)}</td>
                            <td className="px-2.5 py-2 text-right font-num tabular-nums text-orange-600">{formatNumber(data.admBank)}</td>
                            <td className="px-2.5 py-2 text-right font-num tabular-nums font-bold text-slate-800">{formatNumber(data.saldoAkhirFrom)}</td>
                            <td className="px-2.5 py-2 text-center whitespace-nowrap">
                              <div className="inline-flex gap-1">
                                <button type="button" onClick={() => openTrxReceipt(rec, data)} className="p-1.5 rounded bg-slate-100 text-slate-700 hover:bg-slate-200" title="Struk">
                                  <Printer className="w-3.5 h-3.5" />
                                </button>
                                <button type="button" onClick={() => openEditTrx(rec, data)} className="p-1.5 rounded bg-blue-50 text-[#126AB2] hover:bg-blue-100" title="Edit">
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button type="button" onClick={() => setConfirmDelete({ rec, label: `Transaksi ${rec.code} (${rec.title})` })} className="p-1.5 rounded bg-red-50 text-red-600 hover:bg-red-100" title="Hapus">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ============ KATALOG & STOK PPOB ONLY ============ */}
          {activeTab === 'ppob' && (
            <RfdLinkPpobCatalog
              records={records}
              onSaveModule={onSaveModule}
              onDeleteModule={onDeleteModule}
              onOpenPos={() => selectTab('pos')}
              onWriteAudit={writeAudit}
              onNotify={onNotify}
            />
          )}

          {/* ============ PINDAH / PINJAM / BAYAR SALDO ============ */}
          {(activeTab === 'pindah' || activeTab === 'pinjam' || activeTab === 'bayar') && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0D1F3C] uppercase">
                      {editingMove
                        ? `Edit ${activeTab.toUpperCase()} (${editingMove.code})`
                        : activeTab === 'pindah'
                        ? 'Pindah Saldo Antar Sumber Dana / Laci'
                        : activeTab === 'pinjam'
                        ? 'Pinjam Saldo Antar Cabang / Akun'
                        : 'Bayar / Pelunasan Saldo'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {activeTab === 'bayar'
                        ? 'Pelunasan saldo dipisahkan agar tidak bercampur dengan omset transaksi harian.'
                        : 'Semua perubahan saldo otomatis masuk ke log analisa selisih saldo.'}
                    </p>
                  </div>
                  {editingMove && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMove(null);
                        setMoveForm({ ...moveForm, nominal: '', adminFee: '0', note: '', lenderOrBorrower: '', refLoanId: '' });
                      }}
                      className="text-xs font-bold text-slate-500 hover:text-slate-800"
                    >
                      Batal Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="font-bold text-slate-600">Dari Sumber Dana</label>
                    <select value={moveForm.fromSource} onChange={(e) => setMoveForm({ ...moveForm, fromSource: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg">
                      {allSources.map((s) => <option key={s} value={s}>{s} ({formatNumber(balances[s] || 0)})</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-slate-600">Ke Tujuan Dana</label>
                    <select value={moveForm.toSource} onChange={(e) => setMoveForm({ ...moveForm, toSource: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg">
                      {allSources.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-slate-600">Nominal (Rp)</label>
                    <input type="number" min={0} value={moveForm.nominal} onChange={(e) => setMoveForm({ ...moveForm, nominal: e.target.value })} placeholder="0" className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg font-num" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600">Biaya Admin (Rp)</label>
                    <input type="number" min={0} value={moveForm.adminFee} onChange={(e) => setMoveForm({ ...moveForm, adminFee: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg font-num" />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  {activeTab !== 'pindah' && (
                    <div>
                      <label className="font-bold text-slate-600">
                        {activeTab === 'pinjam' ? 'Peminjam / Cabang' : 'Pilih Pinjaman (Opsional)'}
                      </label>
                      {activeTab === 'bayar' ? (
                        <select
                          value={moveForm.refLoanId}
                          onChange={(e) => {
                            const loan = moveList.find((m) => m.rec.id === e.target.value);
                            setMoveForm({
                              ...moveForm,
                              refLoanId: e.target.value,
                              nominal: loan ? String(loan.data.nominal) : moveForm.nominal,
                              lenderOrBorrower: loan?.data.lenderOrBorrower || '',
                            });
                          }}
                          className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg"
                        >
                          <option value="">-- Bayar manual --</option>
                          {moveList
                            .filter((m) => m.data.kind === 'pinjam' && !m.data.isPaidOff)
                            .map((m) => (
                              <option key={m.rec.id} value={m.rec.id}>
                                {m.rec.code} · {formatRupiah(m.data.nominal)} ({m.data.lenderOrBorrower || m.data.toSource})
                              </option>
                            ))}
                        </select>
                      ) : (
                        <input value={moveForm.lenderOrBorrower} onChange={(e) => setMoveForm({ ...moveForm, lenderOrBorrower: e.target.value })} placeholder="Nama cabang / akun peminjam" className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg" />
                      )}
                    </div>
                  )}
                  <div className={activeTab === 'pindah' ? 'md:col-span-2' : ''}>
                    <label className="font-bold text-slate-600">Catatan</label>
                    <input value={moveForm.note} onChange={(e) => setMoveForm({ ...moveForm, note: e.target.value })} placeholder="Keterangan pergerakan saldo..." className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                  <div className="flex items-end">
                    <button type="button" onClick={() => void handleSaveMove(activeTab)} className="w-full h-9 rounded-lg bg-[#126AB2] text-white font-bold hover:brightness-105">
                      {editingMove ? 'Update Data' : `Simpan ${activeTab === 'pindah' ? 'Pindah Saldo' : activeTab === 'pinjam' ? 'Pinjaman' : 'Pelunasan'}`}
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#0D1F3C] text-white">
                      <tr>
                        <th className="px-3 py-2.5 text-left font-bold">Kode</th>
                        <th className="px-3 py-2.5 text-left font-bold">Waktu</th>
                        <th className="px-3 py-2.5 text-left font-bold">Dari → Ke</th>
                        <th className="px-3 py-2.5 text-left font-bold">Keterangan</th>
                        <th className="px-3 py-2.5 text-right font-bold">Nominal</th>
                        <th className="px-3 py-2.5 text-center font-bold">Status</th>
                        <th className="px-3 py-2.5 text-center font-bold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {moveList.filter((m) => m.data.kind === activeTab).length === 0 ? (
                        <tr><td colSpan={7} className="py-10 text-center text-slate-400">Belum ada riwayat.</td></tr>
                      ) : (
                        moveList
                          .filter((m) => m.data.kind === activeTab)
                          .map(({ rec, data }) => (
                            <tr key={rec.id} className="hover:bg-slate-50">
                              <td className="px-3 py-2.5 font-num font-bold text-[#126AB2]">{rec.code}</td>
                              <td className="px-3 py-2.5 text-slate-500">{formatDateTime(rec.date)}</td>
                              <td className="px-3 py-2.5 font-bold">{data.fromSource} → {data.toSource}</td>
                              <td className="px-3 py-2.5 text-slate-600">{rec.note || '-'}</td>
                              <td className="px-3 py-2.5 text-right font-num font-bold">{formatRupiah(data.nominal)}</td>
                              <td className="px-3 py-2.5 text-center">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${data.kind === 'pinjam' && !data.isPaidOff ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}>
                                  {data.kind === 'pinjam' && !data.isPaidOff ? 'Belum Lunas' : 'Selesai'}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                <div className="inline-flex gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingMove(rec);
                                      setMoveForm({
                                        fromSource: data.fromSource,
                                        toSource: data.toSource,
                                        nominal: String(data.nominal),
                                        adminFee: String(data.adminFee || 0),
                                        lenderOrBorrower: data.lenderOrBorrower || '',
                                        refLoanId: data.refLoanId || '',
                                        note: rec.note || '',
                                      });
                                    }}
                                    className="p-1.5 rounded bg-blue-50 text-[#126AB2] hover:bg-blue-100"
                                    title="Edit"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDelete({ rec, label: `${rec.code} (${rec.title})` })}
                                    className="p-1.5 rounded bg-red-50 text-red-600 hover:bg-red-100"
                                    title="Hapus"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ============ SALDO / KAS AWAL ============ */}
          {activeTab === 'saldo_awal' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-[#0D1F3C] uppercase">
                    {editingAwal ? `Edit Saldo Awal (${editingAwal.code})` : 'Input Saldo / Kas Awal per Laci & Rekening'}
                  </h3>
                  {editingAwal && (
                    <button type="button" onClick={() => { setEditingAwal(null); setAwalForm({ ...awalForm, amount: '', note: '' }); }} className="text-xs font-bold text-slate-500">
                      Batal Edit
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="font-bold text-slate-600">Kategori</label>
                    <select
                      value={awalForm.sourceType}
                      onChange={(e) => {
                        const st = e.target.value as 'laci_agen' | 'laci_konter' | 'bank' | 'ewallet';
                        setAwalForm({
                          ...awalForm,
                          sourceType: st,
                          sourceName:
                            st === 'laci_agen'
                              ? SOURCE_LACI_AGEN
                              : st === 'laci_konter'
                              ? SOURCE_LACI_KONTER
                              : allBankNames[0] || 'BRI',
                        });
                      }}
                      className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg"
                    >
                      <option value="laci_agen">Laci Agen (Tunai)</option>
                      <option value="laci_konter">Laci Konter &amp; PPOB (Tunai)</option>
                      <option value="bank">Rekening Bank</option>
                      <option value="ewallet">e-Wallet</option>
                    </select>
                  </div>
                  {(awalForm.sourceType === 'bank' || awalForm.sourceType === 'ewallet') && (
                    <div>
                      <label className="font-bold text-slate-600">Nama Bank / e-Wallet</label>
                      <select value={awalForm.sourceName} onChange={(e) => setAwalForm({ ...awalForm, sourceName: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg">
                        {allBankNames.map((b) => <option key={b} value={b}>{b}</option>)}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="font-bold text-slate-600">Nominal Saldo Awal (Rp)</label>
                    <input type="number" min={0} value={awalForm.amount} onChange={(e) => setAwalForm({ ...awalForm, amount: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg font-num" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600">Tanggal Shift</label>
                    <input type="date" value={awalForm.shiftDate} onChange={(e) => setAwalForm({ ...awalForm, shiftDate: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg font-num" />
                  </div>
                </div>
                <button type="button" onClick={() => void handleSaveSaldoAwal()} className="h-9 px-5 rounded-lg bg-[#126AB2] text-white text-xs font-bold">
                  {editingAwal ? 'Update Saldo Awal' : 'Simpan Saldo Awal'}
                </button>
              </div>

              <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-[#0D1F3C] text-white">
                    <tr>
                      <th className="px-3 py-2.5 text-left font-bold">Tanggal</th>
                      <th className="px-3 py-2.5 text-left font-bold">Sumber / Laci</th>
                      <th className="px-3 py-2.5 text-left font-bold">Petugas</th>
                      <th className="px-3 py-2.5 text-right font-bold">Saldo Awal</th>
                      <th className="px-3 py-2.5 text-center font-bold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {saldoAwalList.length === 0 ? (
                      <tr><td colSpan={5} className="py-10 text-center text-slate-400">Belum ada saldo awal dicatat.</td></tr>
                    ) : (
                      saldoAwalList.map(({ rec, data }) => {
                        const mappedLabel =
                          data.sourceType === 'laci_agen'
                            ? SOURCE_LACI_AGEN
                            : data.sourceType === 'laci_konter' || data.sourceType === 'laci_ppob' || data.sourceType === 'laci_retail'
                            ? SOURCE_LACI_KONTER
                            : data.sourceName;
                        return (
                          <tr key={rec.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2.5 font-num">{data.shiftDate || formatDate(rec.date)}</td>
                            <td className="px-3 py-2.5 font-bold text-[#126AB2]">{mappedLabel}</td>
                            <td className="px-3 py-2.5">{data.operatorName}</td>
                            <td className="px-3 py-2.5 text-right font-num font-bold">{formatRupiah(data.amount)}</td>
                            <td className="px-3 py-2.5 text-center whitespace-nowrap">
                              <div className="inline-flex gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingAwal(rec);
                                    const nextType =
                                      data.sourceType === 'laci_ppob' || data.sourceType === 'laci_retail'
                                        ? 'laci_konter'
                                        : data.sourceType;
                                    setAwalForm({
                                      sourceType: nextType,
                                      sourceName: mappedLabel,
                                      amount: String(data.amount),
                                      shiftDate: data.shiftDate || todayDateInput(),
                                      note: rec.note || '',
                                    });
                                  }}
                                  className="p-1.5 rounded bg-blue-50 text-[#126AB2] hover:bg-blue-100"
                                  title="Edit"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete({ rec, label: `Saldo Awal ${mappedLabel} (${formatRupiah(data.amount)})` })}
                                  className="p-1.5 rounded bg-red-50 text-red-600 hover:bg-red-100"
                                  title="Hapus"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ============ CLOSING HITUNG UANG TUNAI (2 DRAWERS) ============ */}
          {activeTab === 'closing_tunai' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0D1F3C] uppercase">Hitung Uang Tunai (2 Laci RFDLink)</h3>
                    <p className="text-xs text-slate-500">Pilih Laci Agen atau Laci Konter &amp; PPOB lalu hitung fisik uang tunai.</p>
                  </div>
                  <div className="flex gap-1.5">
                    {(['agen', 'konter'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setClosingDrawer(d)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                          closingDrawer === d ? 'bg-[#126AB2] text-white' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {RFDLINK_DRAWER_LABELS[d]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {RFDLINK_DENOMINATIONS.map((d) => {
                    const cnt = denomCounts[String(d)] || 0;
                    return (
                      <div key={d} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
                        <div className="text-[11px] font-extrabold text-[#0D1F3C] font-num">{formatRupiah(d)}</div>
                        <input
                          type="number"
                          min={0}
                          value={cnt || ''}
                          onChange={(e) => setDenomCounts((p) => ({ ...p, [String(d)]: Math.max(0, Number(e.target.value || 0)) }))}
                          placeholder="0 lembar"
                          className="w-full h-8 px-2 bg-white border border-slate-200 rounded font-num text-xs"
                        />
                        <div className="text-[10px] font-bold text-[#126AB2] font-num text-right">{formatRupiah(d * cnt)}</div>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-xl bg-slate-100">
                    <div className="text-[10.5px] font-bold text-slate-500">Saldo Sistem ({RFDLINK_DRAWER_LABELS[closingDrawer]})</div>
                    <div className="text-lg font-black font-num">{formatRupiah(denomSystemTotal)}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#126AB2] text-white">
                    <div className="text-[10.5px] font-bold text-blue-100">Total Hitung Fisik</div>
                    <div className="text-lg font-black font-num">{formatRupiah(denomPhysicalTotal)}</div>
                  </div>
                  <div className={`p-3.5 rounded-xl ${denomPhysicalTotal - denomSystemTotal === 0 ? 'bg-emerald-600 text-white' : 'bg-[#EC248C] text-white'}`}>
                    <div className="text-[10.5px] font-bold opacity-90">Selisih</div>
                    <div className="text-lg font-black font-num">{formatRupiah(denomPhysicalTotal - denomSystemTotal)}</div>
                  </div>
                </div>

                <button type="button" onClick={() => void handleSaveClosingTunai()} className="h-9 px-5 rounded-lg bg-[#0D1F3C] text-white text-xs font-bold">
                  Simpan Closing Tunai
                </button>
              </div>

              {closingList.filter((c) => c.data.kind === 'closing_tunai').length > 0 && (
                <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2">
                  <div className="text-xs font-extrabold text-[#0D1F3C] uppercase">Riwayat Closing Tunai</div>
                  {closingList
                    .filter((c) => c.data.kind === 'closing_tunai')
                    .map(({ rec, data }) => (
                      <div key={rec.id} className="flex flex-wrap justify-between items-center gap-2 text-xs p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                        <div>
                          <span className="font-bold text-[#0D1F3C]">{rec.title}</span>
                          <span className="text-slate-400 ml-2">{formatDateTime(rec.date)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`font-num font-bold ${data.difference === 0 ? 'text-emerald-600' : 'text-[#EC248C]'}`}>
                            Selisih: {formatRupiah(data.difference)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ rec, label: `${rec.title} (${rec.code})` })}
                            className="p-1.5 rounded bg-red-50 text-red-600 hover:bg-red-100"
                            title="Hapus closing"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* ============ CLOSING HITUNG SEMUA SALDO ============ */}
          {activeTab === 'closing_saldo' && (
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
              <h3 className="text-sm font-extrabold text-[#0D1F3C] uppercase">Hitung Semua Saldo Bank &amp; e-Wallet</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {allBankNames.map((b) => {
                  const sys = balances[b] || 0;
                  const act = Number(closingSaldoInputs[b] ?? sys);
                  const diff = act - sys;
                  return (
                    <div key={b} className="p-3 rounded-xl border border-slate-200 space-y-1.5 text-xs">
                      <div className="flex justify-between font-bold">
                        <span className="text-[#126AB2]">{b}</span>
                        <span className="font-num text-slate-500">Sistem: {formatNumber(sys)}</span>
                      </div>
                      <input
                        type="number"
                        value={closingSaldoInputs[b] ?? String(sys)}
                        onChange={(e) => setClosingSaldoInputs((p) => ({ ...p, [b]: e.target.value }))}
                        className="w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num font-bold"
                      />
                      <div className={`text-[10.5px] font-bold font-num text-right ${diff === 0 ? 'text-emerald-600' : 'text-[#EC248C]'}`}>
                        Selisih: {formatRupiah(diff)}
                      </div>
                    </div>
                  );
                })}
              </div>
              <button type="button" onClick={() => void handleSaveClosingSaldo()} className="h-9 px-5 rounded-lg bg-[#126AB2] text-white text-xs font-bold">
                Simpan Closing Semua Saldo
              </button>

              {closingList.length > 0 && (
                <div className="pt-4 border-t border-slate-200 space-y-1.5">
                  <div className="text-xs font-bold text-slate-600">Riwayat Closingan Terakhir</div>
                  {closingList.slice(0, 10).map(({ rec, data }) => (
                    <div key={rec.id} className="flex flex-wrap justify-between items-center gap-2 text-xs p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                      <div>
                        <span className="font-bold text-[#0D1F3C]">{rec.title}</span>
                        <span className="text-slate-400 ml-2">{formatDateTime(rec.date)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`font-num font-bold ${data.difference === 0 ? 'text-emerald-600' : 'text-[#EC248C]'}`}>
                          Selisih: {formatRupiah(data.difference)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete({ rec, label: `${rec.title} (${rec.code})` })}
                          className="p-1.5 rounded bg-red-50 text-red-600 hover:bg-red-100"
                          title="Hapus closing"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ============ ANALISA SELISIH SALDO (AUDIT LOG) ============ */}
          {activeTab === 'audit' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0D1F3C] uppercase">Analisa Selisih Saldo &amp; Audit Aktivitas</h3>
                  <p className="text-xs text-slate-500">Mencatat otomatis siapa &amp; kapan menambah, mengubah, menghapus transaksi atau closing saldo.</p>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input value={auditSearch} onChange={(e) => setAuditSearch(e.target.value)} placeholder="Cari kode / petugas..." className="h-8 pl-8 pr-3 border border-slate-200 rounded-lg text-xs" />
                </div>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#0D1F3C] text-white">
                      <tr>
                        <th className="px-3 py-2.5 text-left font-bold">Waktu</th>
                        <th className="px-3 py-2.5 text-left font-bold">Aksi</th>
                        <th className="px-3 py-2.5 text-left font-bold">Petugas</th>
                        <th className="px-3 py-2.5 text-left font-bold">Referensi</th>
                        <th className="px-3 py-2.5 text-left font-bold">Keterangan</th>
                        <th className="px-3 py-2.5 text-right font-bold">Sebelum</th>
                        <th className="px-3 py-2.5 text-right font-bold">Sesudah</th>
                        <th className="px-3 py-2.5 text-right font-bold">Selisih</th>
                        {operatorRole === 'owner' && <th className="px-3 py-2.5 text-center font-bold">Hapus</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {auditList
                        .filter((a) => {
                          const q = auditSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            a.data.refCode.toLowerCase().includes(q) ||
                            a.data.operatorName.toLowerCase().includes(q) ||
                            a.data.reason.toLowerCase().includes(q)
                          );
                        })
                        .map(({ rec, data }) => (
                          <tr key={rec.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2 text-slate-500 whitespace-nowrap">{formatDateTime(rec.date)}</td>
                            <td className="px-3 py-2">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${data.action === 'HAPUS' ? 'bg-red-100 text-red-700' : data.action === 'UBAH' ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-[#126AB2]'}`}>
                                {data.action}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-bold">{data.operatorName}</td>
                            <td className="px-3 py-2 font-num font-bold text-[#126AB2]">{data.refCode}</td>
                            <td className="px-3 py-2 text-slate-600">{data.reason}</td>
                            <td className="px-3 py-2 text-right font-num">{formatNumber(data.beforeValue)}</td>
                            <td className="px-3 py-2 text-right font-num font-bold">{formatNumber(data.afterValue)}</td>
                            <td className={`px-3 py-2 text-right font-num font-bold ${data.diff < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                              {data.diff > 0 ? `+${formatNumber(data.diff)}` : formatNumber(data.diff)}
                            </td>
                            {operatorRole === 'owner' && (
                              <td className="px-3 py-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete({ rec, label: `Log Audit ${rec.code}`, skipAudit: true })}
                                  className="p-1 rounded bg-red-50 text-red-600 hover:bg-red-100"
                                  title="Hapus log"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ============ POIN PELANGGAN ============ */}
          {activeTab === 'poin' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl p-4">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0D1F3C] flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#EC248C]" /> Poin Pelanggan (CRM)
                  </h3>
                  <p className="text-xs text-slate-500">1 transaksi = +1 poin otomatis. Kumpulkan &amp; tukar hadiah langsung di konter.</p>
                </div>
                <div className="flex gap-2">
                  <input value={poinSearch} onChange={(e) => setPoinSearch(e.target.value)} placeholder="Cari nama / HP..." className="h-8 px-3 border border-slate-200 rounded-lg text-xs" />
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPoin(null);
                      setNewPoinForm({ name: '', phone: '', address: '', points: '0' });
                      setPoinModalOpen(true);
                    }}
                    className="h-8 px-3 rounded-lg bg-[#126AB2] text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Member
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-[#6D28D9] text-white p-5">
                  <div className="text-[11px] font-bold uppercase text-purple-100">Total Poin Pelanggan</div>
                  <div className="text-3xl font-black font-num mt-1">{formatNumber(pointList.reduce((a, b) => a + b.data.points, 0))} Poin</div>
                  <div className="text-[11px] text-purple-100 mt-1">Aturan aktif: 1 Transaksi = 1 Poin</div>
                </div>
                <div className="rounded-2xl bg-emerald-600 text-white p-5">
                  <div className="text-[11px] font-bold uppercase text-emerald-100">Pelanggan Terdaftar</div>
                  <div className="text-3xl font-black font-num mt-1">{pointList.length} Member</div>
                  <div className="text-[11px] text-emerald-100 mt-1">Total {formatNumber(pointList.reduce((a, b) => a + b.data.totalTx, 0))} transaksi tercatat</div>
                </div>
              </div>

              <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#0D1F3C] text-white">
                      <tr>
                        <th className="px-3 py-2.5 text-left font-bold">Nama Pelanggan</th>
                        <th className="px-3 py-2.5 text-left font-bold">No HP / WA</th>
                        <th className="px-3 py-2.5 text-right font-bold">Total Trx</th>
                        <th className="px-3 py-2.5 text-right font-bold">Poin</th>
                        <th className="px-3 py-2.5 text-center font-bold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredPoints.length === 0 ? (
                        <tr><td colSpan={5} className="py-10 text-center text-slate-400">Belum ada member poin pelanggan.</td></tr>
                      ) : (
                        filteredPoints.map(({ rec, data }) => (
                          <tr key={rec.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2.5 font-bold text-slate-900">{rec.title}</td>
                            <td className="px-3 py-2.5 font-num text-slate-600">{data.phone}</td>
                            <td className="px-3 py-2.5 text-right font-num">{data.totalTx}</td>
                            <td className="px-3 py-2.5 text-right font-num font-black text-[#6D28D9]">{data.points} pts</td>
                            <td className="px-3 py-2.5 text-center whitespace-nowrap">
                              <div className="inline-flex gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const next: RfdLinkCustomerPointPayload = { ...data, points: data.points + 1, totalTx: data.totalTx + 1 };
                                    await onSaveModule(
                                      {
                                        module: 'brilink',
                                        code: rec.code,
                                        title: rec.title,
                                        partnerName: data.phone,
                                        status: 'aktif',
                                        amount: next.points,
                                        secondaryAmount: next.totalTx,
                                        date: new Date().toISOString(),
                                        accountName: 'CRM Poin',
                                        note: `Manual +1 poin oleh ${operatorName}`.slice(0, 480),
                                        payloadJson: JSON.stringify(next),
                                      },
                                      rec.id,
                                    );
                                  }}
                                  className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 font-bold hover:bg-emerald-100"
                                >
                                  +1 Poin
                                </button>
                                <button type="button" onClick={() => setRedeemTarget({ rec, data })} className="px-2 py-1 rounded bg-purple-50 text-purple-700 font-bold hover:bg-purple-100">
                                  Tukar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPoin({ rec, data });
                                    setNewPoinForm({ name: rec.title, phone: data.phone, address: data.address || '', points: String(data.points) });
                                    setPoinModalOpen(true);
                                  }}
                                  className="p-1.5 rounded bg-blue-50 text-[#126AB2] hover:bg-blue-100"
                                  title="Edit member"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete({ rec, label: `Member Poin "${rec.title}"` })}
                                  className="p-1.5 rounded bg-red-50 text-red-600 hover:bg-red-100"
                                  title="Hapus member"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ============ HUTANG PELANGGAN ============ */}
          {activeTab === 'hutang_pelanggan' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl p-4">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0D1F3C] uppercase">Hutang Pelanggan &amp; Tagih WhatsApp</h3>
                  <p className="text-xs text-slate-500">Catat nominal, admin loket, cicilan, lalu kirim tagihan langsung lewat WhatsApp.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCustDebt(null);
                    setCustDebtForm({ name: '', phone: '', principal: '', adminLoket: '3000', drawer: 'agen', note: '' });
                    setCustDebtModal(true);
                  }}
                  className="h-9 px-4 rounded-lg bg-[#EC248C] text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Catat Hutang Baru
                </button>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#0D1F3C] text-white">
                      <tr>
                        <th className="px-3 py-2.5 text-left font-bold">Pelanggan</th>
                        <th className="px-3 py-2.5 text-left font-bold">No WA</th>
                        <th className="px-3 py-2.5 text-right font-bold">Pokok + Admin</th>
                        <th className="px-3 py-2.5 text-right font-bold">Dibayar</th>
                        <th className="px-3 py-2.5 text-right font-bold">Sisa</th>
                        <th className="px-3 py-2.5 text-center font-bold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {custDebtList.length === 0 ? (
                        <tr><td colSpan={6} className="py-10 text-center text-slate-400">Belum ada hutang pelanggan.</td></tr>
                      ) : (
                        custDebtList.map(({ rec, data }) => {
                          const total = data.principal + data.adminLoket;
                          const sisa = Math.max(0, total - data.paidAmount);
                          const waDigits = normalizeWaPhone(data.phone);
                          const waText = encodeURIComponent(
                            `Halo ${rec.title}, mengingatkan tagihan di ${store.name} sebesar ${formatRupiah(sisa)} (Ref: ${rec.code}). Terima kasih.`,
                          );
                          return (
                            <tr key={rec.id} className="hover:bg-slate-50">
                              <td className="px-3 py-2.5 font-bold text-slate-900">
                                <div>{rec.title}</div>
                                <div className="text-[10px] text-slate-400">{RFDLINK_DRAWER_LABELS[normalizeDrawer(data.drawer)]}</div>
                              </td>
                              <td className="px-3 py-2.5 font-num">{data.phone}</td>
                              <td className="px-3 py-2.5 text-right font-num">{formatRupiah(total)}</td>
                              <td className="px-3 py-2.5 text-right font-num text-emerald-700">{formatRupiah(data.paidAmount)}</td>
                              <td className="px-3 py-2.5 text-right font-num font-black text-[#EC248C]">{formatRupiah(sisa)}</td>
                              <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                <div className="inline-flex gap-1">
                                  {sisa > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPayCustDebtTarget({ rec, data });
                                        setPayAmountInput(String(sisa));
                                        setPayNoteInput('');
                                      }}
                                      className="px-2 py-1 rounded bg-[#126AB2] text-white font-bold"
                                    >
                                      Cicil
                                    </button>
                                  )}
                                  <a
                                    href={waDigits ? `https://wa.me/${waDigits}?text=${waText}` : `https://wa.me/?text=${waText}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 text-white font-bold"
                                  >
                                    <MessageCircle className="w-3 h-3" /> WA
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCustDebt({ rec, data });
                                      setCustDebtForm({
                                        name: rec.title,
                                        phone: data.phone,
                                        principal: String(data.principal),
                                        adminLoket: String(data.adminLoket),
                                        drawer: normalizeDrawer(data.drawer),
                                        note: rec.note || '',
                                      });
                                      setCustDebtModal(true);
                                    }}
                                    className="p-1.5 rounded bg-blue-50 text-[#126AB2] hover:bg-blue-100"
                                    title="Edit"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDelete({ rec, label: `Hutang Pelanggan "${rec.title}" (${rec.code})` })}
                                    className="p-1.5 rounded bg-red-50 text-red-600 hover:bg-red-100"
                                    title="Hapus"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ============ HUTANG TOKO ============ */}
          {activeTab === 'hutang_toko' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-[#EC248C] text-white p-4">
                  <div className="text-[11px] font-bold uppercase text-pink-100">Total Sisa Hutang Toko</div>
                  <div className="text-2xl font-black font-num mt-1">{formatRupiah(totalStoreDebtRemaining)}</div>
                </div>
                <div className="rounded-2xl bg-[#FDD604] text-[#0D1F3C] p-4">
                  <div className="text-[11px] font-extrabold uppercase">Aset Toko Sebelum Hutang</div>
                  <div className="text-2xl font-black font-num mt-1">{formatRupiah(asetSebelumHutang)}</div>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setEditingStoreDebt(null);
                    setStoreDebtForm({ lenderName: '', phone: '', principal: '', dueDate: '', note: '' });
                    setStoreDebtModal(true);
                  }}
                  className="h-9 px-4 rounded-lg bg-[#0D1F3C] text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Catat Hutang Toko
                </button>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-[#0D1F3C] text-white">
                    <tr>
                      <th className="px-3 py-2.5 text-left font-bold">Pemberi Pinjaman</th>
                      <th className="px-3 py-2.5 text-left font-bold">Jatuh Tempo</th>
                      <th className="px-3 py-2.5 text-right font-bold">Pokok</th>
                      <th className="px-3 py-2.5 text-right font-bold">Dibayar</th>
                      <th className="px-3 py-2.5 text-right font-bold">Sisa</th>
                      <th className="px-3 py-2.5 text-center font-bold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {storeDebtList.length === 0 ? (
                      <tr><td colSpan={6} className="py-10 text-center text-slate-400">Belum ada hutang toko dicatat.</td></tr>
                    ) : (
                      storeDebtList.map(({ rec, data }) => {
                        const sisa = Math.max(0, data.principal - data.paidAmount);
                        return (
                          <tr key={rec.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2.5 font-bold">{data.lenderName}</td>
                            <td className="px-3 py-2.5 font-num text-slate-500">{data.dueDate || '-'}</td>
                            <td className="px-3 py-2.5 text-right font-num">{formatRupiah(data.principal)}</td>
                            <td className="px-3 py-2.5 text-right font-num text-emerald-700">{formatRupiah(data.paidAmount)}</td>
                            <td className="px-3 py-2.5 text-right font-num font-black text-[#EC248C]">{formatRupiah(sisa)}</td>
                            <td className="px-3 py-2.5 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                {sisa > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPayStoreDebtTarget({ rec, data });
                                      setPayAmountInput(String(sisa));
                                      setPayNoteInput('');
                                    }}
                                    className="px-2 py-1 rounded bg-[#126AB2] text-white font-bold"
                                  >
                                    Bayar
                                  </button>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-emerald-600 font-bold mr-1">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Lunas
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingStoreDebt({ rec, data });
                                    setStoreDebtForm({
                                      lenderName: data.lenderName,
                                      phone: data.phone || '',
                                      principal: String(data.principal),
                                      dueDate: data.dueDate || '',
                                      note: rec.note || '',
                                    });
                                    setStoreDebtModal(true);
                                  }}
                                  className="p-1.5 rounded bg-blue-50 text-[#126AB2] hover:bg-blue-100"
                                  title="Edit"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete({ rec, label: `Hutang Toko "${data.lenderName}" (${rec.code})` })}
                                  className="p-1.5 rounded bg-red-50 text-red-600 hover:bg-red-100"
                                  title="Hapus"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ============ CETAK STRUK 58/80mm ============ */}
          {activeTab === 'struk' && (
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0D1F3C] uppercase">
                    Cetak Struk Thermal Bluetooth &amp; USB ({settings.paperSize})
                  </h3>
                  <p className="text-xs text-slate-500">Tes cetak langsung dari HP (Web Bluetooth ESC/POS) atau printer USB/Browser 58mm/80mm.</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await printThermalBluetooth(sampleReceipt);
                      setBtStatus(res.msg);
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#126AB2] text-white text-xs font-bold"
                  >
                    <Bluetooth className="w-4 h-4" /> Tes Bluetooth
                  </button>
                  <button type="button" onClick={() => printThermalUsbBrowser(receiptRef.current, sampleReceipt)} className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#EC248C] text-white text-xs font-bold">
                    <Printer className="w-4 h-4" /> Tes USB / Browser
                  </button>
                </div>
              </div>
              {btStatus && <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-[#0D1F3C]">{btStatus}</div>}
              <div className="p-5 rounded-xl bg-slate-100">
                <div ref={receiptRef}>
                  <ThermalReceiptPreview data={sampleReceipt} />
                </div>
              </div>
            </div>
          )}

          {/* ============ MASTER BANK ============ */}
          {activeTab === 'bank' && (
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
              <h3 className="text-sm font-extrabold text-[#0D1F3C] uppercase">Master Bank &amp; e-Wallet</h3>
              <div className="flex gap-2 max-w-md">
                <input value={newBankName} onChange={(e) => setNewBankName(e.target.value)} placeholder="Tambah bank / e-wallet (mis. SeaBank)" className="flex-1 h-9 px-3 border border-slate-200 rounded-lg text-xs" />
                <button
                  type="button"
                  onClick={async () => {
                    const nm = newBankName.trim();
                    if (!nm) return;
                    await onSaveModule({
                      module: 'brilink',
                      code: generateInvoiceNo('BNK'),
                      title: nm,
                      partnerName: 'Master Bank',
                      status: 'aktif',
                      amount: 0,
                      date: new Date().toISOString(),
                      accountName: nm,
                      note: 'Master bank RFDLink',
                      payloadJson: JSON.stringify({ kind: 'master_bank' }),
                    });
                    setNewBankName('');
                  }}
                  className="h-9 px-4 rounded-lg bg-[#126AB2] text-white text-xs font-bold"
                >
                  Tambah
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {masterBanks.map((b) => (
                  <div key={b.name} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-[#0D1F3C]">{b.name}</div>
                      <div className="text-[10.5px] font-num font-bold text-[#126AB2]">{formatRupiah(balances[b.name] || 0)}</div>
                    </div>
                    {b.custom && b.rec && (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete({ rec: b.rec!, label: `Bank "${b.name}"` })}
                        className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                        title="Hapus bank"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ============ PENGATURAN STRUK ============ */}
          {activeTab === 'setting_struk' && (
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 max-w-2xl text-xs">
              <h3 className="text-sm font-extrabold text-[#0D1F3C] uppercase">Pengaturan Struk Thermal</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-600">Ukuran Kertas</label>
                  <select
                    value={effectiveSettings.paperSize}
                    onChange={(e) => setSettingsDraft({ ...effectiveSettings, paperSize: e.target.value === '80mm' ? '80mm' : '58mm' })}
                    className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg"
                  >
                    <option value="58mm">58mm (Thermal Mini)</option>
                    <option value="80mm">80mm (Thermal Lebar)</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-600">No. HP / WA Toko</label>
                  <input value={effectiveSettings.storePhone} onChange={(e) => setSettingsDraft({ ...effectiveSettings, storePhone: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg font-num" />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-600">Header Nama Toko di Struk</label>
                <input value={effectiveSettings.storeHeader} onChange={(e) => setSettingsDraft({ ...effectiveSettings, storeHeader: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-bold text-slate-600">Alamat</label>
                <input value={effectiveSettings.storeAddress} onChange={(e) => setSettingsDraft({ ...effectiveSettings, storeAddress: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-bold text-slate-600">Footer Struk</label>
                <input value={effectiveSettings.receiptFooter} onChange={(e) => setSettingsDraft({ ...effectiveSettings, receiptFooter: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <button type="button" onClick={() => void handleSaveSettings(effectiveSettings)} className="h-9 px-5 rounded-lg bg-[#126AB2] text-white font-bold">
                Simpan Pengaturan Struk
              </button>
            </div>
          )}

          {/* ============ HAK AKSES ============ */}
          {activeTab === 'akses' && (
            <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
              <div>
                <h3 className="text-sm font-extrabold text-[#0D1F3C] uppercase">Hak Akses Pegawai &amp; Supervisor</h3>
                <p className="text-xs text-slate-500">Pilih fitur RFDLink yang bisa diakses masing-masing role. Owner selalu memiliki akses penuh.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[#0D1F3C] text-white">
                    <tr>
                      <th className="px-3 py-2.5 text-left font-bold">Menu / Fitur RFDLink</th>
                      <th className="px-3 py-2.5 text-center font-bold">Kasir / Pegawai</th>
                      <th className="px-3 py-2.5 text-center font-bold">Supervisor / Admin</th>
                      <th className="px-3 py-2.5 text-center font-bold">Owner</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {RFDLINK_ALL_TAB_OPTIONS.map((opt) => {
                      const kChecked = effectiveSettings.rolePermissions.kasir.includes(opt.key);
                      const sChecked = effectiveSettings.rolePermissions.supervisor.includes(opt.key);
                      const toggleRole = (roleKey: 'kasir' | 'supervisor') => {
                        const cur = effectiveSettings.rolePermissions[roleKey];
                        const next = cur.includes(opt.key) ? cur.filter((x) => x !== opt.key) : [...cur, opt.key];
                        setSettingsDraft({
                          ...effectiveSettings,
                          rolePermissions: { ...effectiveSettings.rolePermissions, [roleKey]: next },
                        });
                      };
                      return (
                        <tr key={opt.key} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-semibold">{opt.label}</td>
                          <td className="px-3 py-2 text-center">
                            <input type="checkbox" checked={kChecked} onChange={() => toggleRole('kasir')} className="w-4 h-4 accent-[#126AB2]" />
                          </td>
                          <td className="px-3 py-2 text-center">
                            <input type="checkbox" checked={sChecked} onChange={() => toggleRole('supervisor')} className="w-4 h-4 accent-[#EC248C]" />
                          </td>
                          <td className="px-3 py-2 text-center">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 mx-auto" />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <button type="button" onClick={() => void handleSaveSettings(effectiveSettings)} className="h-9 px-5 rounded-lg bg-[#126AB2] text-white text-xs font-bold">
                Simpan Hak Akses
              </button>
            </div>
          )}
        </main>
      </div>

      {/* ============ MODAL: TAMBAH/EDIT TRANSAKSI AGEN ============ */}
      {trxModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-3.5 bg-[#0D1F3C] text-white flex items-center justify-between">
              <span className="text-sm font-extrabold">{editingTrx ? 'Edit Transaksi RFDLink' : 'Tambah Transaksi RFDLink'}</span>
              <button type="button" onClick={() => setTrxModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-600">Jenis</label>
                  <select
                    value={trxForm.jenis}
                    onChange={(e) => {
                      const j = e.target.value as RfdLinkTrxPayload['jenis'];
                      setTrxForm({
                        ...trxForm,
                        jenis: j,
                        tipe: TIPE_BY_JENIS[j][0],
                        fromSource: j === 'Tarik Tunai' ? SOURCE_LACI_AGEN : allBankNames[0] || 'BRI',
                        toSource: j === 'Tarik Tunai' ? allBankNames[0] || 'BRI' : SOURCE_LACI_AGEN,
                      });
                    }}
                    className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg"
                  >
                    {JENIS_OPTIONS.map((j) => <option key={j} value={j}>{j}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-600">Tipe</label>
                  <select value={trxForm.tipe} onChange={(e) => setTrxForm({ ...trxForm, tipe: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg">
                    {TIPE_BY_JENIS[trxForm.jenis].map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-600">Sumber Dana (Keluar)</label>
                  <select value={trxForm.fromSource} onChange={(e) => setTrxForm({ ...trxForm, fromSource: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg">
                    {allSources.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                {trxForm.jenis !== 'Operasional' && (
                  <div>
                    <label className="font-bold text-slate-600">Tujuan Dana (Masuk)</label>
                    <select value={trxForm.toSource} onChange={(e) => setTrxForm({ ...trxForm, toSource: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg">
                      {allSources.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                )}
              </div>
              <div>
                <label className="font-bold text-slate-600">Nominal (Rp)</label>
                <input type="number" min={0} value={trxForm.nominal} onChange={(e) => setTrxForm({ ...trxForm, nominal: e.target.value })} className="w-full h-10 mt-1 px-3 border border-slate-200 rounded-lg font-num text-sm font-bold" />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="font-bold text-slate-600">Admin Dalam</label>
                  <input type="number" min={0} value={trxForm.adminDalam} onChange={(e) => setTrxForm({ ...trxForm, adminDalam: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg font-num" />
                </div>
                <div>
                  <label className="font-bold text-slate-600">Admin Luar</label>
                  <input type="number" min={0} value={trxForm.adminLuar} onChange={(e) => setTrxForm({ ...trxForm, adminLuar: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg font-num" />
                </div>
                <div>
                  <label className="font-bold text-slate-600">Adm Bank</label>
                  <input type="number" min={0} value={trxForm.admBank} onChange={(e) => setTrxForm({ ...trxForm, admBank: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg font-num" />
                </div>
              </div>
              {trxForm.jenis !== 'Operasional' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-600">Nama Pelanggan (+1 Poin)</label>
                    <input value={trxForm.customerName} onChange={(e) => setTrxForm({ ...trxForm, customerName: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600">No HP / WA</label>
                    <input value={trxForm.customerPhone} onChange={(e) => setTrxForm({ ...trxForm, customerPhone: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg font-num" />
                  </div>
                </div>
              )}
              <div>
                <label className="font-bold text-slate-600">Catatan</label>
                <input value={trxForm.note} onChange={(e) => setTrxForm({ ...trxForm, note: e.target.value })} className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setTrxModalOpen(false)} className="px-4 py-2 rounded-lg border text-xs font-bold">Batal</button>
              <button type="button" onClick={() => void handleSaveTrx()} className="px-4 py-2 rounded-lg bg-[#126AB2] text-white text-xs font-bold">Simpan Transaksi</button>
            </div>
          </div>
        </div>
      )}

      {/* ============ UNIVERSAL DELETE CONFIRMATION MODAL ============ */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-xl">
            <div className="text-sm font-extrabold text-slate-900">Hapus Data Ini?</div>
            <p className="text-xs text-slate-600">
              <b>{confirmDelete.label}</b> akan dihapus permanen{confirmDelete.skipAudit ? '.' : ' dan tercatat di Analisa Selisih Saldo.'}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" disabled={deletingBusy} onClick={() => setConfirmDelete(null)} className="px-3 py-1.5 rounded-lg border text-xs font-bold">
                Batal
              </button>
              <button type="button" disabled={deletingBusy} onClick={() => void executeConfirmDelete()} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold disabled:opacity-50">
                {deletingBusy ? 'Menghapus...' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ MODAL: TAMBAH / EDIT MEMBER POIN ============ */}
      {poinModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3 text-xs shadow-xl">
            <div className="text-sm font-extrabold text-[#0D1F3C]">
              {editingPoin ? 'Edit Member Poin' : 'Tambah Member Poin Baru'}
            </div>
            <input value={newPoinForm.name} onChange={(e) => setNewPoinForm({ ...newPoinForm, name: e.target.value })} placeholder="Nama pelanggan *" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
            <input value={newPoinForm.phone} onChange={(e) => setNewPoinForm({ ...newPoinForm, phone: e.target.value })} placeholder="No WA / HP" className="w-full h-9 px-3 border border-slate-200 rounded-lg font-num" />
            <input value={newPoinForm.address} onChange={(e) => setNewPoinForm({ ...newPoinForm, address: e.target.value })} placeholder="Alamat (opsional)" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
            {editingPoin && (
              <div>
                <label className="font-bold text-slate-600">Jumlah Poin</label>
                <input type="number" min={0} value={newPoinForm.points} onChange={(e) => setNewPoinForm({ ...newPoinForm, points: e.target.value })} className="w-full h-9 mt-1 px-3 border border-slate-200 rounded-lg font-num" />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPoinModalOpen(false)} className="px-3 py-1.5 rounded-lg border font-bold">Batal</button>
              <button
                type="button"
                onClick={async () => {
                  if (!newPoinForm.name.trim()) return;
                  const pts = editingPoin ? Math.max(0, Number(newPoinForm.points || 0)) : 0;
                  const payload: RfdLinkCustomerPointPayload = {
                    kind: 'poin_pelanggan',
                    phone: newPoinForm.phone.trim() || '-',
                    address: newPoinForm.address.trim() || undefined,
                    points: pts,
                    totalTx: editingPoin ? editingPoin.data.totalTx : 0,
                    redeemedRewards: editingPoin ? editingPoin.data.redeemedRewards || [] : [],
                  };
                  await onSaveModule(
                    {
                      module: 'brilink',
                      code: editingPoin?.rec.code || generateInvoiceNo('PNT'),
                      title: newPoinForm.name.trim(),
                      partnerName: payload.phone,
                      status: 'aktif',
                      amount: pts,
                      secondaryAmount: payload.totalTx,
                      date: editingPoin?.rec.date || new Date().toISOString(),
                      accountName: 'CRM Poin',
                      note: editingPoin ? `Edit member oleh ${operatorName}` : 'Member baru RFDLink',
                      payloadJson: JSON.stringify(payload),
                    },
                    editingPoin?.rec.id,
                  );
                  setEditingPoin(null);
                  setNewPoinForm({ name: '', phone: '', address: '', points: '0' });
                  setPoinModalOpen(false);
                }}
                className="px-4 py-1.5 rounded-lg bg-[#126AB2] text-white font-bold"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ MODAL: TUKAR HADIAH ============ */}
      {redeemTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3 text-xs shadow-xl">
            <div className="text-sm font-extrabold text-[#6D28D9]">Tukar Hadiah — {redeemTarget.rec.title}</div>
            <div>Saldo poin saat ini: <b className="font-num">{redeemTarget.data.points} pts</b></div>
            <input value={redeemForm.reward} onChange={(e) => setRedeemForm({ ...redeemForm, reward: e.target.value })} placeholder="Nama hadiah" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
            <input type="number" min={1} value={redeemForm.pointsUsed} onChange={(e) => setRedeemForm({ ...redeemForm, pointsUsed: e.target.value })} placeholder="Jumlah poin" className="w-full h-9 px-3 border border-slate-200 rounded-lg font-num" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRedeemTarget(null)} className="px-3 py-1.5 rounded-lg border font-bold">Batal</button>
              <button
                type="button"
                onClick={async () => {
                  const used = Math.max(1, Number(redeemForm.pointsUsed || 1));
                  if (used > redeemTarget.data.points) {
                    onNotify('Poin pelanggan tidak cukup.', 'err');
                    return;
                  }
                  const next: RfdLinkCustomerPointPayload = {
                    ...redeemTarget.data,
                    points: redeemTarget.data.points - used,
                    redeemedRewards: [
                      ...(redeemTarget.data.redeemedRewards || []),
                      { date: new Date().toISOString(), reward: redeemForm.reward, pointsUsed: used },
                    ],
                  };
                  await onSaveModule(
                    {
                      module: 'brilink',
                      code: redeemTarget.rec.code,
                      title: redeemTarget.rec.title,
                      partnerName: redeemTarget.data.phone,
                      status: 'aktif',
                      amount: next.points,
                      secondaryAmount: next.totalTx,
                      date: new Date().toISOString(),
                      accountName: 'CRM Poin',
                      note: `Tukar ${redeemForm.reward} (-${used} pts)`.slice(0, 480),
                      payloadJson: JSON.stringify(next),
                    },
                    redeemTarget.rec.id,
                  );
                  setRedeemTarget(null);
                }}
                className="px-4 py-1.5 rounded-lg bg-[#6D28D9] text-white font-bold"
              >
                Tukar Poin
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ MODAL: HUTANG PELANGGAN (TAMBAH / EDIT) ============ */}
      {custDebtModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3 text-xs shadow-xl">
            <div className="text-sm font-extrabold text-[#0D1F3C]">
              {editingCustDebt ? 'Edit Hutang Pelanggan' : 'Catat Hutang Pelanggan'}
            </div>
            <input value={custDebtForm.name} onChange={(e) => setCustDebtForm({ ...custDebtForm, name: e.target.value })} placeholder="Nama pelanggan *" className="w-full h-9 px-3 border rounded-lg" />
            <input value={custDebtForm.phone} onChange={(e) => setCustDebtForm({ ...custDebtForm, phone: e.target.value })} placeholder="No WhatsApp" className="w-full h-9 px-3 border rounded-lg font-num" />
            <input type="number" value={custDebtForm.principal} onChange={(e) => setCustDebtForm({ ...custDebtForm, principal: e.target.value })} placeholder="Nominal hutang (Rp)" className="w-full h-9 px-3 border rounded-lg font-num" />
            <input type="number" value={custDebtForm.adminLoket} onChange={(e) => setCustDebtForm({ ...custDebtForm, adminLoket: e.target.value })} placeholder="Admin loket (Rp)" className="w-full h-9 px-3 border rounded-lg font-num" />
            <select value={custDebtForm.drawer} onChange={(e) => setCustDebtForm({ ...custDebtForm, drawer: e.target.value as RfdLinkDrawer })} className="w-full h-9 px-2.5 border rounded-lg">
              <option value="agen">Laci Agen</option>
              <option value="konter">Laci Konter &amp; PPOB</option>
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCustDebtModal(false)} className="px-3 py-1.5 rounded-lg border font-bold">Batal</button>
              <button
                type="button"
                onClick={async () => {
                  const principal = Number(custDebtForm.principal || 0);
                  const adminLoket = Number(custDebtForm.adminLoket || 0);
                  if (!custDebtForm.name.trim() || principal <= 0) return;
                  const existingPaid = editingCustDebt ? editingCustDebt.data.paidAmount : 0;
                  const total = principal + adminLoket;
                  const payload: RfdLinkCustomerDebtPayload = {
                    kind: 'hutang_pelanggan',
                    phone: custDebtForm.phone.trim(),
                    adminLoket,
                    principal,
                    paidAmount: existingPaid,
                    payments: editingCustDebt ? editingCustDebt.data.payments || [] : [],
                    drawer: custDebtForm.drawer,
                  };
                  await onSaveModule(
                    {
                      module: 'brilink',
                      code: editingCustDebt?.rec.code || generateInvoiceNo('HTG'),
                      title: custDebtForm.name.trim(),
                      partnerName: custDebtForm.phone.trim(),
                      status: existingPaid >= total ? 'lunas' : existingPaid > 0 ? 'cicil' : 'belum_lunas',
                      amount: total,
                      secondaryAmount: existingPaid,
                      date: editingCustDebt?.rec.date || new Date().toISOString(),
                      accountName: RFDLINK_DRAWER_LABELS[custDebtForm.drawer],
                      note: (custDebtForm.note || 'Hutang pelanggan').slice(0, 480),
                      payloadJson: JSON.stringify(payload),
                    },
                    editingCustDebt?.rec.id,
                  );
                  setEditingCustDebt(null);
                  setCustDebtForm({ name: '', phone: '', principal: '', adminLoket: '3000', drawer: 'agen', note: '' });
                  setCustDebtModal(false);
                }}
                className="px-4 py-1.5 rounded-lg bg-[#EC248C] text-white font-bold"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ MODAL: CICIL HUTANG PELANGGAN ============ */}
      {payCustDebtTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3 text-xs shadow-xl">
            <div className="text-sm font-extrabold">Bayar Hutang — {payCustDebtTarget.rec.title}</div>
            <input type="number" value={payAmountInput} onChange={(e) => setPayAmountInput(e.target.value)} className="w-full h-9 px-3 border rounded-lg font-num" />
            <input value={payNoteInput} onChange={(e) => setPayNoteInput(e.target.value)} placeholder="Catatan cicilan" className="w-full h-9 px-3 border rounded-lg" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayCustDebtTarget(null)} className="px-3 py-1.5 rounded-lg border font-bold">Batal</button>
              <button
                type="button"
                onClick={async () => {
                  const amt = Number(payAmountInput || 0);
                  if (amt <= 0) return;
                  const nextPaid = payCustDebtTarget.data.paidAmount + amt;
                  const total = payCustDebtTarget.data.principal + payCustDebtTarget.data.adminLoket;
                  const next: RfdLinkCustomerDebtPayload = {
                    ...payCustDebtTarget.data,
                    paidAmount: nextPaid,
                    payments: [
                      ...(payCustDebtTarget.data.payments || []),
                      { date: new Date().toISOString(), amount: amt, note: payNoteInput, operator: operatorName },
                    ],
                  };
                  await onSaveModule(
                    {
                      module: 'brilink',
                      code: payCustDebtTarget.rec.code,
                      title: payCustDebtTarget.rec.title,
                      partnerName: payCustDebtTarget.rec.partnerName,
                      status: nextPaid >= total ? 'lunas' : 'cicil',
                      amount: total,
                      secondaryAmount: nextPaid,
                      date: payCustDebtTarget.rec.date,
                      accountName: payCustDebtTarget.rec.accountName,
                      note: `Dibayar ${formatRupiah(nextPaid)} / ${formatRupiah(total)}`.slice(0, 480),
                      payloadJson: JSON.stringify(next),
                    },
                    payCustDebtTarget.rec.id,
                  );
                  setPayCustDebtTarget(null);
                }}
                className="px-4 py-1.5 rounded-lg bg-[#126AB2] text-white font-bold"
              >
                Simpan Pembayaran
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ MODAL: HUTANG TOKO (TAMBAH / EDIT) ============ */}
      {storeDebtModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3 text-xs shadow-xl">
            <div className="text-sm font-extrabold text-[#0D1F3C]">
              {editingStoreDebt ? 'Edit Hutang Toko' : 'Catat Hutang Toko'}
            </div>
            <input value={storeDebtForm.lenderName} onChange={(e) => setStoreDebtForm({ ...storeDebtForm, lenderName: e.target.value })} placeholder="Nama pemberi pinjaman *" className="w-full h-9 px-3 border rounded-lg" />
            <input type="number" value={storeDebtForm.principal} onChange={(e) => setStoreDebtForm({ ...storeDebtForm, principal: e.target.value })} placeholder="Nominal pinjaman (Rp)" className="w-full h-9 px-3 border rounded-lg font-num" />
            <input type="date" value={storeDebtForm.dueDate} onChange={(e) => setStoreDebtForm({ ...storeDebtForm, dueDate: e.target.value })} className="w-full h-9 px-3 border rounded-lg font-num" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setStoreDebtModal(false)} className="px-3 py-1.5 rounded-lg border font-bold">Batal</button>
              <button
                type="button"
                onClick={async () => {
                  const principal = Number(storeDebtForm.principal || 0);
                  if (!storeDebtForm.lenderName.trim() || principal <= 0) return;
                  const existingPaid = editingStoreDebt ? editingStoreDebt.data.paidAmount : 0;
                  const payload: RfdLinkStoreDebtPayload = {
                    kind: 'hutang_toko',
                    lenderName: storeDebtForm.lenderName.trim(),
                    phone: storeDebtForm.phone.trim() || undefined,
                    principal,
                    paidAmount: existingPaid,
                    dueDate: storeDebtForm.dueDate || undefined,
                    payments: editingStoreDebt ? editingStoreDebt.data.payments || [] : [],
                  };
                  await onSaveModule(
                    {
                      module: 'brilink',
                      code: editingStoreDebt?.rec.code || generateInvoiceNo('HTK'),
                      title: `Hutang Toko — ${payload.lenderName}`,
                      partnerName: payload.lenderName,
                      status: existingPaid >= principal ? 'lunas' : existingPaid > 0 ? 'cicil' : 'belum_lunas',
                      amount: principal,
                      secondaryAmount: existingPaid,
                      date: editingStoreDebt?.rec.date || new Date().toISOString(),
                      dueDate: payload.dueDate,
                      accountName: 'Hutang Toko',
                      note: (storeDebtForm.note || 'Pinjaman modal toko').slice(0, 480),
                      payloadJson: JSON.stringify(payload),
                    },
                    editingStoreDebt?.rec.id,
                  );
                  setEditingStoreDebt(null);
                  setStoreDebtForm({ lenderName: '', phone: '', principal: '', dueDate: '', note: '' });
                  setStoreDebtModal(false);
                }}
                className="px-4 py-1.5 rounded-lg bg-[#0D1F3C] text-white font-bold"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ MODAL: BAYAR HUTANG TOKO ============ */}
      {payStoreDebtTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3 text-xs shadow-xl">
            <div className="text-sm font-extrabold">Bayar Hutang Toko — {payStoreDebtTarget.data.lenderName}</div>
            <input type="number" value={payAmountInput} onChange={(e) => setPayAmountInput(e.target.value)} className="w-full h-9 px-3 border rounded-lg font-num" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayStoreDebtTarget(null)} className="px-3 py-1.5 rounded-lg border font-bold">Batal</button>
              <button
                type="button"
                onClick={async () => {
                  const amt = Number(payAmountInput || 0);
                  if (amt <= 0) return;
                  const nextPaid = payStoreDebtTarget.data.paidAmount + amt;
                  const next: RfdLinkStoreDebtPayload = {
                    ...payStoreDebtTarget.data,
                    paidAmount: nextPaid,
                    payments: [
                      ...(payStoreDebtTarget.data.payments || []),
                      { date: new Date().toISOString(), amount: amt, note: payNoteInput, operator: operatorName },
                    ],
                  };
                  await onSaveModule(
                    {
                      module: 'brilink',
                      code: payStoreDebtTarget.rec.code,
                      title: payStoreDebtTarget.rec.title,
                      partnerName: payStoreDebtTarget.data.lenderName,
                      status: nextPaid >= next.principal ? 'lunas' : 'cicil',
                      amount: next.principal,
                      secondaryAmount: nextPaid,
                      date: payStoreDebtTarget.rec.date,
                      accountName: 'Hutang Toko',
                      note: `Dibayar ${formatRupiah(nextPaid)} / ${formatRupiah(next.principal)}`.slice(0, 480),
                      payloadJson: JSON.stringify(next),
                    },
                    payStoreDebtTarget.rec.id,
                  );
                  setPayStoreDebtTarget(null);
                }}
                className="px-4 py-1.5 rounded-lg bg-[#126AB2] text-white font-bold"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============ MODAL: CETAK STRUK TRANSAKSI ============ */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-4 py-3 bg-[#0D1F3C] text-white flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase">Struk Thermal ({receiptModal.paperSize})</span>
              <button type="button" onClick={() => setReceiptModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 bg-slate-100">
              <div ref={receiptRef}>
                <ThermalReceiptPreview data={receiptModal} />
              </div>
              {btStatus && <div className="mt-3 p-2.5 rounded-lg bg-blue-50 border text-[11px]">{btStatus}</div>}
            </div>
            <div className="p-4 flex justify-end gap-2 border-t">
              <button
                type="button"
                onClick={async () => {
                  const res = await printThermalBluetooth(receiptModal);
                  setBtStatus(res.msg);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#126AB2] text-white text-xs font-bold"
              >
                <Bluetooth className="w-3.5 h-3.5" /> Bluetooth
              </button>
              <button type="button" onClick={() => printThermalUsbBrowser(receiptRef.current, receiptModal)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#EC248C] text-white text-xs font-bold">
                <Printer className="w-3.5 h-3.5" /> USB / Browser
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
