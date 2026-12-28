import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Bell, Building2, CheckCircle2, Globe, Menu, RefreshCw, ShoppingCart, UserCheck, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AkuntanSuiteView, type AkuntanSectionKey } from './components/AkuntanViews';
import { type RegisterCustomerAccountFn } from './components/AlfagiftStorefront';
import { AttendanceProView } from './components/AttendanceProView';
import {
  ArusStokProView,
  GajiKaryawanProView,
  KasbonProView,
  SelisihKasInsentifProView,
} from './components/BackOfficeProViews';
import {
  ChatInboxView,
  DatabaseInfoView,
  HistoriProgramView,
  MarketplaceConnectView,
  MutasiKasView,
  PointMemberView,
  StokShopeeView,
  TabunganPelangganView,
  TiketBantuanView,
  VoucherView,
} from './components/BackOfficeViews';
import { CustomerAccountsView } from './components/CustomerAccountsView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import {
  BranchesView,
  CategoriesUnitsView,
  CustomersView,
  EmployeesView,
  SuppliersView,
} from './components/MasterDataViews';
import { MasterBarangVideoView, MasterBiayaView, MasterLainnyaView } from './components/MasterSuiteViews';
import {
  KonsinyasiView,
  PerakitanView,
  PersediaanUpgradeView,
  SalesOrderView,
  ShippingDataView,
  TradeInView,
} from './components/MergedModulesViews';
import {
  AccessMatrixView,
  BarcodeLabelView,
  SalesRepsView,
  ServicesView,
} from './components/NewMasterViews';
import { BranchTransfersView, PurchaseOrdersView } from './components/NewTransactionViews';
import { PosView } from './components/PosView';
import { PointSettingsView } from './components/PointSettingsView';
import { PrinterSettingsView } from './components/PrinterSettingsView';
import { ReceiptModal } from './components/ReceiptModal';
import { ReportsSuiteView, type ReportSuiteKey } from './components/ReportsSuiteViews';
import {
  GeneralSettingsSuiteView,
  NotifikasiWaView,
  PengaturanUmumView,
  PortalAffiliasiView,
} from './components/SettingsSuiteViews';
import { CashAccountsView } from './components/SettingsViews';
import { Sidebar } from './components/Sidebar';
import {
  CashFlowView,
  DebtsView,
  PurchasesView,
  ReturnsView,
  SalesHistoryView,
  ShiftsView,
  StockOpnameView,
} from './components/TransactionsViews';
import {
  AngsuranView,
  GadaiView,
  GiroView,
  ServisBarangView,
} from './components/TransaksiExtendedViews';
import { RfdLinkWorkspace } from './components/rfdlink/RfdLinkWorkspace';
import { StandaloneCustomerDisplay } from './components/CustomerDisplayScreen';
import { MemberCardDesignerView } from './components/MemberCardDesignerView';
import { WebsiteOrderSuiteView } from './components/WebsiteOrderSuiteView';
import {
  buildEReceiptModulePayload,
  findMatchingMemberAccount,
  generateMemberAccountCode,
  generateMemberCustomerCode,
  normalizePhone,
  parseCustomerAccount,
} from './lib/customerAccountUtils';
import {
  CUSTOMER_DISPLAY_CFG_KEY,
  loadCustomerDisplayConfig,
  type CustomerDisplayConfig,
} from './lib/customerDisplayConfig';
import { normalizeUsername, usernameToAuthEmail, verifyPassword } from './lib/authCrypto';
import { auth, db, testConnection } from './lib/firebase';
import { clampStr, formatRupiah, generateInvoiceNo } from './lib/format';
import { saveLocalBundleSnapshot, subscribeOfflineQueue } from './lib/offlineQueue';
import { loadPointSettings } from './lib/pointAndGeneralConfig';
import { loadPrintDesign, type PrintDesignConfig } from './lib/printUtils';
import { loadStoreLogo } from './lib/storeLogo';
import { StoreLogoContext } from './lib/StoreLogoContext';
import {
  adjustStockAtomic,
  clearAllStoreData,
  convertPoToPurchaseAtomic,
  createBranchTransferAtomic,
  createPurchaseAtomic,
  createReturnAtomic,
  createSaleAtomic,
  deleteModuleRecord,
  loadStoreBundle,
  logActivity,
  recordDebtPaymentAtomic,
  refreshStoreCollection,
  removeEntity,
  saveModuleRecord,
  saveStoreProfile,
  seedIndonesianRetailDemo,
  syncPendingOfflineOps,
  upsertEntity,
  type StoreBundle,
} from './lib/storeService';
import { parseWebsiteOrderPayload, playNewOrderChime } from './lib/websiteOrderUtils';
import type { Customer, Employee, EmployeeRole, ModuleKey, ModuleRecord, NavSection, Sale } from './types';

const SECTION_LABELS: Record<NavSection, string> = {
  dashboard: 'Ringkasan Bisnis',
  pos: 'Kasir (POS) — Penjualan Baru',
  master_products: 'Master / Data Barang',
  master_customers: 'Master / Data Pelanggan',
  master_customer_accounts: 'Master / Akun Pelanggan',
  master_suppliers: 'Master / Data Supplier',
  master_accounts: 'Master / Data Kas',
  master_biaya: 'Master / Data Biaya',
  master_lainnya: 'Master / Lainnya',
  master_services: 'Master / Data Jasa',
  master_categories: 'Master / Kategori & Satuan',
  master_salesreps: 'Master / Sales & Komisi',
  master_branches: 'Master / Cabang',
  master_employees: 'Master / Karyawan',
  master_barcode: 'Master / Cetak Barcode',
  tx_purchases: 'Transaksi / Pembelian',
  tx_sales: 'Transaksi / Penjualan',
  tx_so: 'Transaksi / Pesanan Penjualan (SO)',
  tx_po: 'Transaksi / Pengiriman PO',
  tx_ppob: 'RFDLink / PPOB',
  tx_website: 'Transaksi / Website Order',
  tx_trade_in: 'Transaksi / Tukar Tambah (Trade-In)',
  tx_pengiriman: 'Transaksi / Data Pengiriman & Ekspedisi',
  tx_bayar_hutang: 'Transaksi / Bayar Hutang',
  tx_terima_piutang: 'Transaksi / Terima Piutang',
  tx_angsuran: 'Transaksi / Pembayaran Angsuran',
  tx_debts: 'Transaksi / Hutang & Piutang',
  tx_return_pembelian: 'Transaksi / Return Pembelian',
  tx_terima_return: 'Transaksi / Terima Return',
  tx_return_penjualan: 'Transaksi / Return Penjualan',
  tx_returns: 'Transaksi / Retur Barang',
  tx_giro_in: 'Transaksi / Giro In',
  tx_giro_out: 'Transaksi / Giro Out',
  tx_servis: 'Transaksi / Servis Barang',
  tx_brilink: 'RFDLink',
  tx_gadai: 'Transaksi / Gadai',
  tx_perakitan_order: 'Transaksi / Order Perakitan',
  tx_perakitan_proses: 'Transaksi / Perakitan (Proses & Selesai)',
  tx_konsinyasi_masuk: 'Transaksi / Konsinyasi Masuk',
  tx_konsinyasi_keluar: 'Transaksi / Konsinyasi Keluar',
  tx_kartu_member: 'Transaksi / Kartu Member',
  tx_cashflow: 'Transaksi / Kas Masuk & Keluar',
  tx_transfers: 'Transaksi / Transfer Cabang',
  tx_stock: 'Transaksi / Stok Opname',
  tx_shifts: 'Transaksi / Tutup Kasir',
  bo_pemasukan: 'Back Office / Pemasukan',
  bo_pengeluaran: 'Back Office / Pengeluaran',
  bo_mutasi_kas: 'Back Office / Mutasi Kas',
  bo_tabungan: 'Back Office / Tabungan Pelanggan',
  bo_voucher: 'Back Office / Voucher',
  bo_absensi: 'Back Office / Absensi Karyawan',
  bo_kasbon: 'Back Office / Kasbon Karyawan',
  bo_selisih_kas: 'Back Office / Selisih Kas & Insentif',
  bo_gaji: 'Back Office / Gaji Karyawan',
  bo_mutasi_barang: 'Back Office / Mutasi Barang',
  bo_koreksi_stok: 'Back Office / Koreksi Stok',
  bo_pemakaian: 'Back Office / Pemakaian Barang',
  bo_item_inout: 'Back Office / Item Masuk, Keluar & Saldo Awal',
  bo_serial: 'Back Office / Serial Number & IMEI',
  bo_perbaikan_saldo: 'Back Office / Perbaikan Saldo Stok',
  bo_arus_stok: 'Back Office / Arus Stok',
  bo_shopee: 'Back Office / Stok ke Shopee',
  bo_marketplace: 'Back Office / Marketplace Connect',
  bo_tukar_point: 'Back Office / Tukar Point',
  bo_transfer_point: 'Back Office / Transfer Point',
  bo_reset_point: 'Back Office / Reset Point',
  bo_chat: 'Back Office / Chat',
  bo_histori: 'Back Office / Histori Program',
  bo_log: 'Back Office / Log File',
  bo_database: 'Back Office / Database',
  bo_tiket: 'Back Office / Tiket Bantuan',
  report_sales: 'Laporan / Penjualan',
  report_purchases: 'Laporan / Pembelian',
  report_hutang: 'Laporan / Hutang',
  report_piutang: 'Laporan / Piutang',
  report_giro: 'Laporan / Giro',
  report_gadai: 'Laporan / Gadai',
  report_absensi: 'Laporan / Absensi',
  report_servis: 'Laporan / Servis',
  report_stock: 'Laporan / Stok',
  report_profit: 'Laporan / Labarugi',
  report_pengeluaran: 'Laporan / Pengeluaran',
  report_point: 'Laporan / Point',
  report_pajak: 'Laporan / Pajak',
  report_keuangan: 'Laporan / Keuangan',
  report_analisis: 'Laporan / Analisis Bisnis',
  report_master: 'Laporan / Master',
  report_kas: 'Laporan / Kas Masuk, Keluar & Transfer',
  report_laba_kotor: 'Laporan / Laba Kotor Jual',
  report_persediaan: 'Laporan / Persediaan',
  report_cashier: 'Laporan / Kasir',
  report_balance: 'Laporan / Neraca',
  report_journal: 'Laporan / Jurnal',
  report_pareto: 'Laporan / Analisis ABC',
  report_cashflow: 'Laporan / Arus Kas',
  report_debts: 'Laporan / Hutang & Piutang',
  akuntan_coa: 'Akuntan / Daftar Perkiraan',
  akuntan_kas_masuk: 'Akuntan / Kas Masuk',
  akuntan_kas_keluar: 'Akuntan / Kas Keluar',
  akuntan_kas_transfer: 'Akuntan / Kas Transfer',
  akuntan_dep_pelanggan: 'Akuntan / Deposit Pelanggan',
  akuntan_dep_supplier: 'Akuntan / Deposit Ke Supplier',
  akuntan_dep_saldo: 'Akuntan / Deposit Saldo',
  akuntan_jurnal: 'Akuntan / Daftar Jurnal',
  akuntan_buku_besar: 'Akuntan / Buku Besar',
  akuntan_neraca_lajur: 'Akuntan / Neraca Lajur',
  akuntan_saldo_perkiraan: 'Akuntan / Saldo Awal Perkiraan',
  akuntan_saldo_hutang: 'Akuntan / Saldo Awal Hutang',
  akuntan_saldo_piutang: 'Akuntan / Saldo Awal Piutang',
  akuntan_setting_perkiraan: 'Akuntan / Setting Perkiraan',
  akuntan_setting_aruskas: 'Akuntan / Setting Arus Kas',
  akuntan_kategori_aruskas: 'Akuntan / Kategori Arus Kas',
  akuntan_tutup_tahun: 'Akuntan / Proses Tutup Tahun',
  settings_store: 'Settings / General & Desain',
  settings_umum: 'Settings / Pengaturan Umum',
  settings_poin: 'Settings / Pengaturan Poin',
  settings_printer: 'Settings / Pengaturan Printer',
  settings_access: 'Settings / User & Akses',
  settings_cabang: 'Settings / Cabang',
  settings_wa: 'Settings / Notifikasi WA',
  settings_affiliasi: 'Settings / Portal Affiliasi',
  settings_attendance: 'Settings / Absensi',
};

const REPORT_NAV_MAP: Partial<Record<NavSection, ReportSuiteKey>> = {
  report_sales: 'penjualan',
  report_purchases: 'pembelian',
  report_hutang: 'hutang',
  report_piutang: 'piutang',
  report_debts: 'piutang',
  report_giro: 'giro',
  report_gadai: 'gadai',
  report_absensi: 'absensi',
  report_servis: 'servis',
  report_stock: 'stok',
  report_profit: 'labarugi',
  report_pengeluaran: 'pengeluaran',
  report_cashflow: 'pengeluaran',
  report_point: 'point',
  report_pajak: 'pajak',
  report_keuangan: 'keuangan',
  report_balance: 'keuangan',
  report_journal: 'keuangan',
  report_cashier: 'keuangan',
  report_analisis: 'analisis',
  report_pareto: 'analisis',
  report_master: 'master',
  report_kas: 'kas',
  report_laba_kotor: 'laba_kotor',
  report_persediaan: 'persediaan',
};

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [bundle, setBundle] = useState<StoreBundle | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const isCustomerDisplayStandalone = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('display') === 'customer';
  }, []);

  const isOrderAppMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'order' || params.get('view') === 'order';
  }, []);

  const [activeNav, setActiveNav] = useState<NavSection>(() => (isOrderAppMode ? 'tx_website' : 'dashboard'));
  const [isFullKasir, setIsFullKasir] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [activeEmployee, setActiveEmployee] = useState<Employee | null>(null);
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [settingsTab, setSettingsTab] = useState<
    'setup' | 'desain' | 'display_customer' | 'penomoran' | 'alat_data' | 'tentang' | 'storage' | 'reset' | 'panduan'
  >('setup');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncingOffline, setIsSyncingOffline] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [liveWebsiteOrders, setLiveWebsiteOrders] = useState<ModuleRecord[]>([]);
  const [liveOrdersSynced, setLiveOrdersSynced] = useState(false);
  const [onlineOrderAlert, setOnlineOrderAlert] = useState<ModuleRecord | null>(null);
  const [preloadedPosOrder, setPreloadedPosOrder] = useState<ModuleRecord | null>(null);
  const [switchUserOpen, setSwitchUserOpen] = useState(false);
  const [switchUsername, setSwitchUsername] = useState('');
  const [switchPassword, setSwitchPassword] = useState('');
  const [switchError, setSwitchError] = useState('');
  const seenOnlineOrdersRef = useRef<Map<string, string>>(new Map());
  const onlineInitRef = useRef(false);

  useEffect(() => {
    if (activeNav !== 'pos' && isFullKasir) {
      setIsFullKasir(false);
    }
  }, [activeNav, isFullKasir]);

  const showToast = useCallback((msg: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ type, msg });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Keep offline queue counter synced & monitor browser connectivity
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!user?.uid) {
      setPendingSyncCount(0);
      return;
    }
    return subscribeOfflineQueue(user.uid, setPendingSyncCount);
  }, [user?.uid]);

  // Keep local snapshot warm whenever state changes so offline reloads retain latest edits
  useEffect(() => {
    if (user?.uid && bundle) {
      saveLocalBundleSnapshot(user.uid, bundle);
    }
  }, [user?.uid, bundle]);

  const runOfflineSyncNow = useCallback(
    async (targetUid: string, silentIfEmpty = true) => {
      if (!targetUid) return;
      setIsSyncingOffline(true);
      try {
        const res = await syncPendingOfflineOps(targetUid);
        if (res.synced > 0) {
          showToast(`${res.synced} data lokal berhasil disinkronkan ke Firestore.`);
        } else if (!silentIfEmpty && res.remaining > 0) {
          showToast('Database belum terjangkau. Data tetap aman tersimpan di lokal.', 'err');
        }
      } finally {
        setIsSyncingOffline(false);
      }
    },
    [showToast],
  );

  // Auto-replay pending local queue when reconnecting or periodically ONLY while items are queued
  useEffect(() => {
    if (!authReady || !user?.uid || pendingSyncCount === 0 || !isOnline) return;
    const targetUid = user.uid;
    void runOfflineSyncNow(targetUid, true);
    const timer = window.setInterval(() => {
      void runOfflineSyncNow(targetUid, true);
    }, 25000);
    return () => window.clearInterval(timer);
  }, [authReady, user?.uid, pendingSyncCount, isOnline, runOfflineSyncNow]);

  const refreshCollections = useCallback(
    async <K extends keyof Omit<StoreBundle, 'profile'>>(targetUid: string, keys: K[]) => {
      try {
        const entries = await Promise.all(
          keys.map(async (k) => [k, await refreshStoreCollection(targetUid, k)] as const),
        );
        setBundle((prev) => {
          if (!prev) return prev;
          const next = { ...prev } as StoreBundle;
          entries.forEach(([k, val]) => {
            (next as unknown as Record<string, unknown>)[k] = val;
          });
          return next;
        });
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menyegarkan data toko.', 'err');
      }
    },
    [showToast],
  );

  const refreshData = useCallback(
    async (uid: string) => {
      setDataLoading(true);
      try {
        const data = await loadStoreBundle(uid);
        setBundle(data);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memuat data toko.', 'err');
      } finally {
        setDataLoading(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (isCustomerDisplayStandalone) return;
    if (authReady && user) {
      void refreshData(user.uid);
    } else if (authReady && !user) {
      setBundle(null);
      setActiveEmployee(null);
      setLiveWebsiteOrders([]);
      setLiveOrdersSynced(false);
      onlineInitRef.current = false;
      seenOnlineOrdersRef.current.clear();
    }
  }, [authReady, user, refreshData, isCustomerDisplayStandalone]);

  // Real-time listener for incoming Website Orders so Kasir gets instant alert & chime
  useEffect(() => {
    if (isCustomerDisplayStandalone || !authReady || !user?.uid) return;
    const uidRef = user.uid;
    const q = query(
      collection(db, 'stores', uidRef, 'moduleRecords'),
      where('ownerId', '==', uidRef),
      where('module', '==', 'website_order'),
      limit(50),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ModuleRecord, 'id'>) }))
          .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

        if (!onlineInitRef.current) {
          list.forEach((rec) => {
            const parsed = parseWebsiteOrderPayload(rec);
            seenOnlineOrdersRef.current.set(rec.id, `${rec.status}:${parsed?.paymentStatus || ''}`);
          });
          onlineInitRef.current = true;
        } else {
          let newestAlert: ModuleRecord | null = null;
          list.forEach((rec) => {
            const parsed = parseWebsiteOrderPayload(rec);
            const sig = `${rec.status}:${parsed?.paymentStatus || ''}`;
            const prevSig = seenOnlineOrdersRef.current.get(rec.id);
            const becameReady =
              (!prevSig && (rec.status === 'baru' || rec.status === 'menunggu')) ||
              (prevSig && prevSig !== sig && (rec.status === 'baru' || parsed?.paymentStatus === 'dibayar'));
            if (becameReady && !newestAlert) {
              newestAlert = rec;
            }
            seenOnlineOrdersRef.current.set(rec.id, sig);
          });
          if (newestAlert) {
            setOnlineOrderAlert(newestAlert);
            playNewOrderChime();
          }
        }
        setLiveWebsiteOrders(list);
        setLiveOrdersSynced(true);
      },
      () => {
        // Silent fallback to bundle.moduleRecords on transient listener errors
      },
    );
    return () => unsub();
  }, [isCustomerDisplayStandalone, authReady, user?.uid]);

  const handleLogin = async (params: {
    mode: 'login' | 'register';
    username: string;
    password: string;
    storeName?: string;
  }) => {
    setLoginError('');
    setLoginLoading(true);
    try {
      const email = usernameToAuthEmail(params.username);
      if (!email) {
        setLoginError('Username tidak valid.');
        return;
      }
      if (params.mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, email, params.password);
        const displayName = params.storeName || params.username;
        await updateProfile(cred.user, { displayName });
        await saveStoreProfile(cred.user.uid, {
          name: displayName,
          tagline: 'Solusi Belanja Lengkap & Terpercaya',
          address: '',
          phone: '',
          receiptFooter: 'Terima kasih telah berbelanja!',
          taxEnabled: false,
          taxRate: 11,
          pointsPerRupiah: 10000,
          paperSize: '58mm',
        });
      } else {
        await signInWithEmailAndPassword(auth, email, params.password);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setLoginError(
          'Metode login Username/Password (Email/Password) belum diaktifkan di Firebase Console > Authentication > Sign-in method.',
        );
      } else if (code === 'auth/invalid-credential' || code === 'auth/user-not-found' || code === 'auth/wrong-password') {
        setLoginError('Username atau password salah.');
      } else if (code === 'auth/email-already-in-use') {
        setLoginError('Username tersebut sudah terdaftar. Silakan pilih Masuk User.');
      } else if (code === 'auth/weak-password') {
        setLoginError('Password terlalu lemah (minimal 6 karakter).');
      } else {
        setLoginError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
      }
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setActiveEmployee(null);
    setActiveNav('dashboard');
  };

  const activeRole: EmployeeRole = activeEmployee?.role || 'owner';
  const operatorName = activeEmployee?.name || user?.displayName || user?.email?.split('@')[0] || 'Owner';
  const activeBranchId = useMemo(() => {
    if (branchFilter !== 'all') return branchFilter;
    return bundle?.branches[0]?.id || 'cab-pusat';
  }, [branchFilter, bundle?.branches]);

  const activeBranchName = useMemo(() => {
    if (branchFilter === 'all') return bundle?.branches[0]?.name || bundle?.profile?.name || 'CABANG 1';
    return bundle?.branches.find((b) => b.id === branchFilter)?.name || 'CABANG 1';
  }, [branchFilter, bundle?.branches, bundle?.profile?.name]);

  const activeShift = useMemo(() => bundle?.shifts.find((s) => s.status === 'buka'), [bundle?.shifts]);
  const lowStockCount = useMemo(
    () => (bundle?.products || []).filter((p) => !p.isService && p.status === 'aktif' && p.stock <= p.minStock).length,
    [bundle?.products],
  );

  const dbCollectionCounts = useMemo(() => {
    if (!bundle) return [];
    return [
      { name: 'products', count: bundle.products.length, desc: 'Master barang & jasa' },
      { name: 'customers', count: bundle.customers.length, desc: 'Data pelanggan & member' },
      { name: 'suppliers', count: bundle.suppliers.length, desc: 'Data supplier / pemasok' },
      { name: 'branches', count: bundle.branches.length, desc: 'Cabang & outlet toko' },
      { name: 'categories', count: bundle.categories.length, desc: 'Kategori barang' },
      { name: 'units', count: bundle.units.length, desc: 'Satuan barang' },
      { name: 'cashAccounts', count: bundle.cashAccounts.length, desc: 'Akun kas, bank & e-wallet' },
      { name: 'employees', count: bundle.employees.length, desc: 'Karyawan & hak akses' },
      { name: 'salesReps', count: bundle.salesReps.length, desc: 'Sales & komisi' },
      { name: 'sales', count: bundle.sales.length, desc: 'Transaksi penjualan POS' },
      { name: 'purchases', count: bundle.purchases.length, desc: 'Pembelian stok supplier' },
      { name: 'purchaseOrders', count: bundle.purchaseOrders.length, desc: 'Purchase Order (PO)' },
      { name: 'returns', count: bundle.returns.length, desc: 'Retur penjualan & pembelian' },
      { name: 'cashFlows', count: bundle.cashFlows.length, desc: 'Arus kas masuk & keluar' },
      { name: 'debtPayments', count: bundle.debtPayments.length, desc: 'Pembayaran hutang & piutang' },
      { name: 'branchTransfers', count: bundle.branchTransfers.length, desc: 'Mutasi barang antar cabang' },
      { name: 'stockMovements', count: bundle.stockMovements.length, desc: 'Kartu stok & koreksi' },
      { name: 'shifts', count: bundle.shifts.length, desc: 'Tutup kasir / shift' },
      { name: 'attendance', count: bundle.attendance.length, desc: 'Absensi karyawan' },
      { name: 'moduleRecords', count: bundle.moduleRecords.length, desc: 'Data modul Biaya, Giro, Servis, Gadai, BRILink, dll.' },
      { name: 'activityLogs', count: bundle.activityLogs.length, desc: 'Histori aktivitas program' },
    ];
  }, [bundle]);

  const mergedModuleRecords = useMemo(() => {
    const base = bundle?.moduleRecords || [];
    if (!liveOrdersSynced) return base;
    return [...base.filter((r) => r.module !== 'website_order'), ...liveWebsiteOrders];
  }, [bundle?.moduleRecords, liveOrdersSynced, liveWebsiteOrders]);

  const onlineOrders = useMemo(
    () =>
      mergedModuleRecords
        .filter((r) => r.module === 'website_order')
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [mergedModuleRecords],
  );

  const pendingOnlineCount = useMemo(
    () => onlineOrders.filter((o) => o.status === 'baru' || o.status === 'menunggu').length,
    [onlineOrders],
  );

  const customerAccountRecords = useMemo(
    () => mergedModuleRecords.filter((r) => r.module === 'customer_account'),
    [mergedModuleRecords],
  );

  const totalDocs = useMemo(() => dbCollectionCounts.reduce((a, b) => a + b.count, 0), [dbCollectionCounts]);
  const printDesignData = useMemo(() => loadPrintDesign(mergedModuleRecords), [mergedModuleRecords]);
  const customerDisplayData = useMemo(
    () => loadCustomerDisplayConfig(mergedModuleRecords),
    [mergedModuleRecords],
  );
  const pointSettingsData = useMemo(() => loadPointSettings(mergedModuleRecords), [mergedModuleRecords]);
  const storeLogoData = useMemo(() => loadStoreLogo(mergedModuleRecords), [mergedModuleRecords]);

  useEffect(() => {
    if (!bundle || isCustomerDisplayStandalone) return;
    try {
      window.localStorage.setItem(CUSTOMER_DISPLAY_CFG_KEY, JSON.stringify(customerDisplayData.config));
    } catch {
      // ignore storage quota errors
    }
  }, [bundle, isCustomerDisplayStandalone, customerDisplayData.config]);

  if (isCustomerDisplayStandalone) {
    return (
      <StandaloneCustomerDisplay
        uid={user?.uid}
        authReady={authReady}
        onLogin={() => {
          window.location.href = window.location.origin;
        }}
        storeName={bundle?.profile?.name}
        fallbackConfig={bundle ? customerDisplayData.config : undefined}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FB]">
        <div className="text-sm font-medium text-slate-500">Memuat aplikasi...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginView onLogin={handleLogin} loading={loginLoading} error={loginError} />;
  }

  if (!bundle || !bundle.profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FB]">
        <div className="text-center space-y-2">
          <RefreshCw className="w-6 h-6 text-[#126AB2] animate-spin mx-auto" />
          <div className="text-sm font-medium text-slate-600">Menyiapkan data toko Anda...</div>
        </div>
      </div>
    );
  }

  const uid = user.uid;
  const store = bundle.profile;

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      await seedIndonesianRetailDemo(uid);
      await refreshData(uid);
      showToast('Data contoh RFD Retail untuk RFD Store berhasil diisi.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengisi data contoh.', 'err');
    } finally {
      setSeeding(false);
    }
  };

  const handleCrudSave = async (colName: string, payload: Record<string, unknown>, id?: string, msg = 'Data tersimpan.') => {
    try {
      const savedId = await upsertEntity(uid, colName, payload, id);
      setBundle((prev) => {
        if (!prev) return prev;
        const key = colName as keyof Omit<StoreBundle, 'profile'>;
        const existing = prev[key];
        if (!Array.isArray(existing)) return prev;
        const nextArr = [...existing] as unknown as Array<Record<string, unknown>>;
        const idx = id ? nextArr.findIndex((item) => String(item.id) === id) : -1;
        if (idx >= 0) {
          nextArr[idx] = { ...nextArr[idx], ...payload, id: savedId };
        } else {
          nextArr.unshift({ ...payload, ownerId: uid, id: savedId });
        }
        return { ...prev, [key]: nextArr };
      });
      showToast(msg);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan data.', 'err');
    }
  };

  const handleCrudDelete = async (colName: string, id: string, msg = 'Data dihapus.') => {
    try {
      await removeEntity(uid, colName, id);
      void logActivity(uid, { action: 'HAPUS', module: colName, detail: msg, userName: operatorName });
      setBundle((prev) => {
        if (!prev) return prev;
        const key = colName as keyof Omit<StoreBundle, 'profile'>;
        const existing = prev[key];
        if (!Array.isArray(existing)) return prev;
        return {
          ...prev,
          [key]: (existing as unknown as Array<Record<string, unknown>>).filter((item) => String(item.id) !== id),
        };
      });
      showToast(msg);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus data.', 'err');
    }
  };

  const handleSaveWebsiteModule = async (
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
  ): Promise<string | undefined> => {
    try {
      const branchId = data.branchId || activeBranchId;
      const savedId = await saveModuleRecord(uid, { ...data, branchId }, id);
      if (data.module !== 'app_settings') {
        void logActivity(uid, {
          action: id ? 'UBAH' : 'TAMBAH',
          module: data.module.toUpperCase(),
          detail: `${data.code} — ${data.title}`,
          userName: operatorName,
          refNo: data.code,
        });
      }
      const nextRec: ModuleRecord = {
        id: savedId,
        ownerId: uid,
        module: data.module,
        code: data.code,
        title: data.title,
        partnerName: data.partnerName,
        status: data.status,
        amount: data.amount,
        secondaryAmount: data.secondaryAmount,
        date: data.date,
        dueDate: data.dueDate,
        branchId,
        accountName: data.accountName,
        note: data.note,
        payloadJson: data.payloadJson,
      };
      setBundle((prev) => {
        if (!prev) return prev;
        const list = prev.moduleRecords.filter((r) => r.id !== savedId);
        return {
          ...prev,
          moduleRecords: [nextRec, ...list].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
        };
      });
      showToast('Data berhasil disimpan.');
      return savedId;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan data.', 'err');
      return undefined;
    }
  };

  const handleSaveModule = async (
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
  ): Promise<void> => {
    await handleSaveWebsiteModule(data, id);
  };

  const handleDeleteModule = async (id: string) => {
    try {
      await deleteModuleRecord(uid, id);
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              moduleRecords: prev.moduleRecords.filter((r) => r.id !== id),
            }
          : prev,
      );
      showToast('Data dihapus.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus data.', 'err');
    }
  };

  const handleUpdateOnlineOrderStatus = async (order: ModuleRecord, nextStatus: string) => {
    try {
      await saveModuleRecord(
        uid,
        {
          module: 'website_order',
          code: order.code,
          title: order.title,
          partnerName: order.partnerName,
          status: nextStatus,
          amount: order.amount,
          secondaryAmount: order.secondaryAmount,
          date: order.date,
          dueDate: order.dueDate,
          branchId: order.branchId || activeBranchId,
          accountName: order.accountName,
          note: order.note,
          payloadJson: order.payloadJson,
        },
        order.id,
      );
      showToast(`Pesanan ${order.code} diperbarui menjadi "${nextStatus}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui status pesanan.', 'err');
    }
  };

  const handleVerifyOnlineOrderPayment = async (
    order: ModuleRecord,
    decision: 'acc' | 'tolak',
    reason?: string,
  ) => {
    try {
      const parsed = parseWebsiteOrderPayload(order);
      if (!parsed) {
        showToast('Payload pesanan tidak valid.', 'err');
        return;
      }
      const isAcc = decision === 'acc';
      const nowIso = new Date().toISOString();
      const updatedPayload = {
        ...parsed,
        paymentStatus: isAcc ? ('dibayar' as const) : ('ditolak' as const),
        verifiedBy: operatorName,
        verifiedAt: nowIso,
        rejectReason: isAcc ? undefined : (reason || 'Bukti pembayaran tidak sesuai / dana belum masuk.').slice(0, 220),
      };
      const methodLabel = (parsed.paymentMethod || 'TRANSFER').toUpperCase();
      await saveModuleRecord(
        uid,
        {
          module: 'website_order',
          code: order.code,
          title: order.title,
          partnerName: order.partnerName,
          status: isAcc ? 'diproses' : 'menunggu',
          amount: order.amount,
          secondaryAmount: order.secondaryAmount,
          date: order.date,
          dueDate: order.dueDate,
          branchId: order.branchId || activeBranchId,
          accountName: isAcc ? `${methodLabel} · LUNAS` : `${methodLabel} · DITOLAK`,
          note: (isAcc
            ? `[ACC Kasir: ${operatorName}] Pembayaran ${methodLabel} diterima.`
            : `[DITOLAK Kasir: ${operatorName}] ${updatedPayload.rejectReason}`
          ).slice(0, 480),
          payloadJson: JSON.stringify(updatedPayload),
        },
        order.id,
      );
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              moduleRecords: prev.moduleRecords.map((r) =>
                r.id === order.id
                  ? {
                      ...r,
                      status: isAcc ? 'diproses' : 'menunggu',
                      accountName: isAcc ? `${methodLabel} · LUNAS` : `${methodLabel} · DITOLAK`,
                      note: (isAcc
                        ? `[ACC Kasir: ${operatorName}] Pembayaran ${methodLabel} diterima.`
                        : `[DITOLAK Kasir: ${operatorName}] ${updatedPayload.rejectReason}`
                      ).slice(0, 480),
                      payloadJson: JSON.stringify(updatedPayload),
                    }
                  : r,
              ),
            }
          : prev,
      );
      showToast(
        isAcc
          ? `Pembayaran pesanan ${order.code} telah di-ACC (LUNAS).`
          : `Bukti pembayaran ${order.code} ditolak. Pembeli diminta upload ulang.`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran.', 'err');
    }
  };

  const handleLoadWebsiteOrderToPos = async (order: ModuleRecord) => {
    setOnlineOrderAlert(null);
    if (order.status === 'baru') {
      await handleUpdateOnlineOrderStatus(order, 'diproses');
    }
    setPreloadedPosOrder(order);
    setActiveNav('pos');
  };

  const handleSaveCustomerAccount = async (
    params: Parameters<RegisterCustomerAccountFn>[0],
  ): Promise<{
    accountId: string;
    accountCode: string;
    customerId: string;
    customerCode: string;
    name: string;
    phone: string;
  }> => {
    const cleanName = params.name.trim() || 'Pelanggan Member';
    const cleanPhone = params.phone.trim();
    const normPhone = normalizePhone(cleanPhone);

    const existingAccRec = params.id
      ? customerAccountRecords.find((r) => r.id === params.id)
      : customerAccountRecords.find((r) => {
          const parsed = parseCustomerAccount(r);
          return parsed && normalizePhone(parsed.phone) === normPhone && normPhone.length > 0;
        });
    const existingParsed = existingAccRec ? parseCustomerAccount(existingAccRec) : null;

    const existingCustomer =
      bundle.customers.find((c) => c.id === (params.customerId || existingParsed?.customerId)) ||
      bundle.customers.find((c) => normalizePhone(c.phone) === normPhone && normPhone.length > 0);

    const customerCode = existingCustomer?.code || generateMemberCustomerCode(bundle.customers.length);
    const customerPayload = {
      code: customerCode,
      name: cleanName,
      phone: cleanPhone || existingCustomer?.phone || '',
      address: params.address?.trim() ?? existingCustomer?.address ?? '',
      memberType:
        existingCustomer && existingCustomer.memberType !== 'umum'
          ? existingCustomer.memberType
          : ('member' as const),
      discountPercent: existingCustomer ? Number(existingCustomer.discountPercent || 2) : 2,
      points: existingCustomer ? Number(existingCustomer.points || 0) : 0,
      receivableBalance: existingCustomer ? Number(existingCustomer.receivableBalance || 0) : 0,
    };

    const customerId = await upsertEntity(uid, 'customers', customerPayload, existingCustomer?.id);

    const accountCode = existingAccRec?.code || generateMemberAccountCode(customerAccountRecords.length);
    const joinedAt = existingParsed?.joinedAt || new Date().toISOString();
    const stars = Number(params.stars ?? existingParsed?.stars ?? 0);
    const stamps = Number(params.stamps ?? existingParsed?.stamps ?? 0);
    const tier = params.tier || existingParsed?.tier || 'NEWBIE';

    const payloadJson = JSON.stringify({
      customerId,
      customerCode,
      name: cleanName,
      phone: cleanPhone,
      email: params.email?.trim() || existingParsed?.email || '',
      address: params.address?.trim() || existingParsed?.address || customerPayload.address,
      pin: params.pin.trim() || existingParsed?.pin || '123456',
      tier,
      stars,
      stamps,
      joinedAt,
      status: params.status || 'aktif',
    });

    const accountId = await saveModuleRecord(
      uid,
      {
        module: 'customer_account',
        code: accountCode,
        title: cleanName,
        partnerName: cleanPhone,
        status: params.status || 'aktif',
        amount: customerPayload.points,
        secondaryAmount: stars,
        date: joinedAt,
        branchId: activeBranchId,
        accountName: customerCode,
        note: params.address?.trim() || existingParsed?.address || '',
        payloadJson,
      },
      existingAccRec?.id || params.id,
    );

    void logActivity(uid, {
      action: existingAccRec ? 'UBAH' : 'TAMBAH',
      module: 'Akun Pelanggan',
      detail: `${cleanName} (${cleanPhone}) — Member ${customerCode}`,
      userName: operatorName,
      refNo: accountCode,
    });

    await refreshCollections(uid, ['customers', 'moduleRecords']);
    showToast(`Akun member ${cleanName} (${customerCode}) aktif & tersinkron!`);

    return {
      accountId,
      accountCode,
      customerId,
      customerCode,
      name: cleanName,
      phone: cleanPhone,
    };
  };

  const handleSendEReceipt = async (sale: Sale, targetCustomer?: Customer, targetAccountId?: string) => {
    try {
      const resolvedCustomer = targetCustomer || bundle.customers.find((c) => c.id === sale.customerId);
      const branch = bundle.branches.find((b) => b.id === sale.branchId);
      const matchedAcc = targetAccountId
        ? customerAccountRecords.find((r) => r.id === targetAccountId)
        : findMatchingMemberAccount(customerAccountRecords, resolvedCustomer);
      const payload = buildEReceiptModulePayload({
        sale,
        storeName: store.name,
        storeAddress: store.address,
        branchCode: branch?.code,
        branchName: branch?.name || sale.branchName,
        customer: resolvedCustomer,
        accountId: matchedAcc?.id || targetAccountId,
        footer: printDesignData.config.strukNotice || store.receiptFooter,
      });
      await saveModuleRecord(uid, payload);
      void logActivity(uid, {
        action: 'KIRIM E-RECEIPT',
        module: 'E-Receipt',
        detail: `E-Receipt ${sale.invoiceNo} dikirim ke ${resolvedCustomer?.name || sale.customerName}`,
        userName: operatorName,
        refNo: sale.invoiceNo,
      });
      await refreshCollections(uid, ['moduleRecords']);
      showToast(`E-Receipt ${sale.invoiceNo} berhasil dikirim ke akun member!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim E-Receipt.', 'err');
    }
  };

  const handleQuickReturn = async (sale: Sale) => {
    try {
      await createReturnAtomic({
        uid,
        record: {
          returnNo: generateInvoiceNo('RTJ'),
          returnType: 'penjualan',
          refInvoiceNo: sale.invoiceNo,
          refId: sale.id,
          partnerName: sale.customerName,
          branchId: sale.branchId,
          items: sale.items.map((it) => ({
            productId: it.productId,
            name: it.name,
            unitName: it.unitName,
            qty: it.baseQty,
            price: it.unitPrice / Math.max(1, it.conversion),
            subtotal: it.subtotal,
          })),
          totalAmount: sale.grandTotal,
          reason: `Retur penuh nota ${sale.invoiceNo}`,
          refundMethod: sale.paymentMethod === 'piutang' ? 'potong_saldo' : 'tunai',
          returnedAt: new Date().toISOString(),
        },
        products: bundle.products,
      });
      void logActivity(uid, {
        action: 'RETUR',
        module: 'Retur Penjualan',
        detail: `Retur nota ${sale.invoiceNo}`,
        userName: operatorName,
        refNo: sale.invoiceNo,
      });
      await refreshCollections(uid, ['returns', 'products', 'stockMovements', 'cashFlows', 'sales']);
      showToast(`Retur ${sale.invoiceNo} berhasil diproses.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses retur.', 'err');
    }
  };

  const reportKey = REPORT_NAV_MAP[activeNav];

  const hideShellForFullKasir = isFullKasir && activeNav === 'pos';
  const isRfdLinkFullScreen = activeNav === 'tx_brilink' || activeNav === 'tx_ppob';

  if (isRfdLinkFullScreen) {
    return (
      <>
        <RfdLinkWorkspace
          store={store}
          branches={bundle.branches}
          employees={bundle.employees}
          records={bundle.moduleRecords}
          cashAccounts={bundle.cashAccounts}
          operatorName={operatorName}
          operatorRole={activeRole}
          initialTab={activeNav === 'tx_ppob' ? 'ppob' : 'dashboard'}
          onSaveModule={handleSaveModule}
          onDeleteModule={handleDeleteModule}
          onExit={() => setActiveNav('dashboard')}
          onNotify={showToast}
        />
        {toast && (
          <div
            className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl border text-xs font-semibold shadow-lg no-print ${
              toast.type === 'err'
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-gradient-to-r from-[#0B4575] to-[#126AB2] border-[#126AB2] text-white'
            }`}
          >
            {toast.msg}
          </div>
        )}
      </>
    );
  }

  return (
    <StoreLogoContext.Provider value={storeLogoData.logoUrl}>
    <div className="min-h-screen flex bg-gradient-to-br from-[#E4EEF9] via-[#F2F6FC] to-[#EAF3FC] text-slate-900">
      {!hideShellForFullKasir && (
        <Sidebar
          active={activeNav}
          onSelect={setActiveNav}
          storeName={store.name}
          activeBranchName={activeBranchName}
          role={activeRole}
          permissions={activeEmployee?.permissions}
          operatorName={operatorName}
          avatarUrl={user.photoURL}
          lowStockCount={lowStockCount}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onSwitchUser={() => {
            setSwitchError('');
            setSwitchUsername('');
            setSwitchPassword('');
            setSwitchUserOpen(true);
          }}
          onLogout={handleLogout}
        />
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top RFD Tri-Color Accent Strip */}
        {!hideShellForFullKasir && (
          <div className="h-[3px] w-full bg-gradient-to-r from-[#126AB2] via-[#EC248C] to-[#FDD604] shrink-0 no-print" />
        )}

        {/* Compact Branded Top Header */}
        {!hideShellForFullKasir && (
          <header className="h-[58px] px-4 lg:px-6 bg-white/95 backdrop-blur-xs border-b border-blue-200/75 sticky top-0 z-30 flex items-center justify-between gap-4 no-print shadow-[0_2px_10px_-6px_rgba(18,106,178,0.22)]">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md"
                aria-label="Buka navigasi"
              >
                <Menu className="w-5 h-5" />
              </button>
              <span className="hidden sm:inline-block w-2 h-2 rounded-full bg-[#EC248C] shrink-0" />
              <div className="text-[13px] font-bold text-[#0D4678] truncate whitespace-nowrap">
                {SECTION_LABELS[activeNav]}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {bundle.branches.length > 0 && activeNav !== 'dashboard' && (
                <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-600 bg-[#EDF5FC]/70 border border-blue-200/80 rounded-lg px-2.5 h-8">
                  <Building2 className="w-3.5 h-3.5 text-[#126AB2]" />
                  <select
                    value={branchFilter}
                    onChange={(e) => setBranchFilter(e.target.value)}
                    className="bg-transparent font-semibold text-slate-700 focus:outline-none cursor-pointer"
                  >
                    <option value="all">Semua Cabang</option>
                    {bundle.branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={() => setActiveNav('tx_website')}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-bold rounded-lg border transition-colors whitespace-nowrap ${
                  pendingOnlineCount > 0
                    ? 'bg-pink-50 border-[#EC248C]/40 text-[#EC248C] hover:bg-pink-100'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-[#EDF5FC] hover:text-[#126AB2]'
                }`}
                title="Lihat pesanan masuk dari Website Order"
              >
                <Globe className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Order Web</span>
                {pendingOnlineCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#EC248C] text-white font-num text-[10px] animate-pulse">
                    {pendingOnlineCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => void refreshData(uid)}
                disabled={dataLoading}
                className="p-2 text-slate-500 hover:text-[#126AB2] hover:bg-[#EDF5FC] rounded-lg transition-colors"
                title="Segarkan data"
              >
                <RefreshCw className={`w-4 h-4 ${dataLoading ? 'animate-spin' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => {
                  setSwitchError('');
                  setSwitchUsername('');
                  setSwitchPassword('');
                  setSwitchUserOpen(true);
                }}
                className="hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-[#EDF5FC] hover:text-[#126AB2] whitespace-nowrap"
                title="Login / Ganti Operator"
              >
                <UserCheck className="w-3.5 h-3.5 text-[#126AB2]" />
                <span>{operatorName}</span>
              </button>

              {activeNav !== 'pos' && activeNav !== 'dashboard' && (
                <button
                  type="button"
                  onClick={() => setActiveNav('pos')}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-bold text-white bg-gradient-to-r from-[#126AB2] to-[#0E5590] rounded-lg hover:from-[#0E5590] hover:to-[#0A4170] shadow-xs transition-all whitespace-nowrap"
                >
                  <ShoppingCart className="w-3.5 h-3.5 text-[#FDD604]" />
                  Kasir
                </button>
              )}
            </div>
          </header>
        )}

        {/* Main Viewport */}
        <main className={hideShellForFullKasir ? 'flex-1 w-full h-screen overflow-hidden p-0' : 'flex-1 p-4 lg:p-5 max-w-[1480px] w-full mx-auto'}>
          {activeNav === 'dashboard' && (
            <DashboardView
              store={store}
              branches={bundle.branches}
              products={bundle.products}
              customers={bundle.customers}
              cashAccounts={bundle.cashAccounts}
              sales={bundle.sales}
              purchases={bundle.purchases}
              cashFlows={bundle.cashFlows}
              moduleRecords={bundle.moduleRecords}
              activityLogs={bundle.activityLogs}
              branchFilter={branchFilter}
              onBranchChange={setBranchFilter}
              onNavigate={setActiveNav}
              onSeedDemo={handleSeedDemo}
              seeding={seeding}
              onViewReceipt={setReceiptSale}
              operatorName={operatorName}
            />
          )}

          {activeNav === 'pos' && (
            <PosView
              uid={uid}
              store={store}
              products={bundle.products}
              categories={bundle.categories}
              customers={bundle.customers}
              salesReps={bundle.salesReps}
              branches={bundle.branches}
              activeBranchId={activeBranchId}
              cashierName={operatorName}
              activeShift={activeShift}
              cashAccounts={bundle.cashAccounts}
              moduleRecords={mergedModuleRecords}
              displayConfig={customerDisplayData.config}
              pointSettings={pointSettingsData.config}
              isFullKasir={isFullKasir}
              onToggleFullKasir={() => setIsFullKasir((v) => !v)}
              onOpenDisplaySettings={() => {
                setIsFullKasir(false);
                setSettingsTab('display_customer');
                setActiveNav('settings_store');
              }}
              onNavigate={setActiveNav}
              lastSale={bundle.sales[0] || null}
              onReprintLastSale={setReceiptSale}
              onlineOrders={onlineOrders}
              customerAccounts={customerAccountRecords}
              preloadedOnlineOrder={preloadedPosOrder}
              onClearPreloadedOrder={() => setPreloadedPosOrder(null)}
              onUpdateOnlineOrderStatus={handleUpdateOnlineOrderStatus}
              onVerifyOnlineOrderPayment={handleVerifyOnlineOrderPayment}
              onSendEReceipt={handleSendEReceipt}
              onLogModuleRecord={handleSaveModule}
              onQuickAddCustomer={async (payload) => {
                await handleCrudSave(
                  'customers',
                  { ...payload, address: '', points: 0, receivableBalance: 0 },
                  undefined,
                  `Pelanggan "${payload.name}" ditambahkan.`,
                );
              }}
              onCheckout={async ({ sale, customer }) => {
                const saved = await createSaleAtomic({
                  uid,
                  sale,
                  products: bundle.products,
                  customer,
                  activeShift,
                });
                void logActivity(uid, {
                  action: 'PENJUALAN',
                  module: 'Penjualan',
                  detail: `Nota ${saved.invoiceNo} — ${saved.customerName} (${saved.paymentMethod.toUpperCase()})`,
                  userName: operatorName,
                  refNo: saved.invoiceNo,
                });
                await refreshCollections(uid, ['sales', 'products', 'stockMovements', 'customers', 'cashFlows', 'shifts']);
                showToast(`Transaksi ${saved.invoiceNo} berhasil disimpan.`);
                return saved;
              }}
              onReceiptReady={setReceiptSale}
            />
          )}

          {/* MASTER */}
          {activeNav === 'master_products' && (
            <MasterBarangVideoView
              products={bundle.products}
              categories={bundle.categories}
              units={bundle.units}
              branches={bundle.branches}
              moduleRecords={bundle.moduleRecords}
              onSave={(payload, id) => handleCrudSave('products', payload, id, id ? 'Barang diperbarui.' : 'Barang ditambahkan.')}
              onDelete={(id) => handleCrudDelete('products', id, 'Barang dihapus.')}
              onSaveModule={handleSaveModule}
              onDeleteModule={handleDeleteModule}
              onOpenServices={() => setActiveNav('master_services')}
              onOpenBarcode={() => setActiveNav('master_barcode')}
            />
          )}
          {activeNav === 'master_services' && (
            <ServicesView
              products={bundle.products}
              onSave={(payload, id) => handleCrudSave('products', payload, id, 'Data jasa disimpan.')}
              onDelete={(id) => handleCrudDelete('products', id, 'Data jasa dihapus.')}
            />
          )}
          {activeNav === 'master_categories' && (
            <CategoriesUnitsView
              categories={bundle.categories}
              units={bundle.units}
              onSaveCategory={(p, id) => handleCrudSave('categories', p, id, 'Kategori disimpan.')}
              onDeleteCategory={(id) => handleCrudDelete('categories', id, 'Kategori dihapus.')}
              onSaveUnit={(p, id) => handleCrudSave('units', p, id, 'Satuan disimpan.')}
              onDeleteUnit={(id) => handleCrudDelete('units', id, 'Satuan dihapus.')}
            />
          )}
          {activeNav === 'master_customers' && (
            <CustomersView
              customers={bundle.customers}
              onSave={(p, id) => handleCrudSave('customers', p, id, 'Data pelanggan disimpan.')}
              onDelete={(id) => handleCrudDelete('customers', id, 'Pelanggan dihapus.')}
            />
          )}
          {activeNav === 'master_customer_accounts' && (
            <CustomerAccountsView
              store={store}
              records={mergedModuleRecords}
              customers={bundle.customers}
              sales={bundle.sales}
              onSaveAccount={async (params) => {
                await handleSaveCustomerAccount(params);
              }}
              onDeleteAccount={handleDeleteModule}
              onSendEReceipt={handleSendEReceipt}
              onRefresh={() => refreshData(uid)}
            />
          )}
          {activeNav === 'master_suppliers' && (
            <SuppliersView
              suppliers={bundle.suppliers}
              onSave={(p, id) => handleCrudSave('suppliers', p, id, 'Data supplier disimpan.')}
              onDelete={(id) => handleCrudDelete('suppliers', id, 'Supplier dihapus.')}
            />
          )}
          {activeNav === 'master_accounts' && (
            <CashAccountsView
              accounts={bundle.cashAccounts}
              onSave={(p, id) => handleCrudSave('cashAccounts', p, id, 'Akun kas tersimpan.')}
              onDelete={(id) => handleCrudDelete('cashAccounts', id, 'Akun dihapus.')}
            />
          )}
          {activeNav === 'master_biaya' && (
            <MasterBiayaView
              records={bundle.moduleRecords}
              onSave={(d, id) => handleSaveModule(d, id)}
              onDelete={handleDeleteModule}
            />
          )}
          {activeNav === 'master_lainnya' && (
            <MasterLainnyaView
              categories={bundle.categories}
              units={bundle.units}
              salesReps={bundle.salesReps}
              moduleRecords={bundle.moduleRecords}
              onSaveCategory={(p, id) => handleCrudSave('categories', p, id, 'Kategori disimpan.')}
              onDeleteCategory={(id) => handleCrudDelete('categories', id, 'Kategori dihapus.')}
              onSaveUnit={(p, id) => handleCrudSave('units', p, id, 'Satuan disimpan.')}
              onDeleteUnit={(id) => handleCrudDelete('units', id, 'Satuan dihapus.')}
              onSaveSalesRep={(p, id) => handleCrudSave('salesReps', p, id, 'Data sales disimpan.')}
              onDeleteSalesRep={(id) => handleCrudDelete('salesReps', id, 'Sales dihapus.')}
              onSaveModule={(d, id) => handleSaveModule(d, id)}
              onDeleteModule={handleDeleteModule}
            />
          )}
          {activeNav === 'master_salesreps' && (
            <SalesRepsView
              salesReps={bundle.salesReps}
              sales={bundle.sales}
              onSave={(p, id) => handleCrudSave('salesReps', p, id, 'Data sales disimpan.')}
              onDelete={(id) => handleCrudDelete('salesReps', id, 'Sales dihapus.')}
            />
          )}
          {(activeNav === 'master_branches' || activeNav === 'settings_cabang') && (
            <BranchesView
              branches={bundle.branches}
              onSave={(p, id) => handleCrudSave('branches', p, id, 'Data cabang disimpan.')}
              onDelete={(id) => handleCrudDelete('branches', id, 'Cabang dihapus.')}
            />
          )}
          {activeNav === 'master_employees' && (
            <EmployeesView
              employees={bundle.employees}
              branches={bundle.branches}
              activeEmployeeId={activeEmployee?.id || ''}
              onSwitchOperator={(emp) => {
                setActiveEmployee(emp);
                showToast(`Beralih ke akses ${emp.name} (${emp.role}).`);
              }}
              onSave={(p, id) => handleCrudSave('employees', p, id, 'Data karyawan disimpan.')}
              onDelete={(id) => handleCrudDelete('employees', id, 'Karyawan dihapus.')}
            />
          )}
          {activeNav === 'master_barcode' && (
            <BarcodeLabelView
              products={bundle.products}
              store={store}
              moduleRecords={mergedModuleRecords}
              onSaveModule={handleSaveModule}
              onDeleteModule={handleDeleteModule}
              onUpdateProductRack={async (productId, rackLocation) => {
                await upsertEntity(uid, 'products', { rackLocation }, productId);
                setBundle((prev) =>
                  prev
                    ? {
                        ...prev,
                        products: prev.products.map((p) => (p.id === productId ? { ...p, rackLocation } : p)),
                      }
                    : prev,
                );
              }}
            />
          )}

          {/* TRANSAKSI */}
          {activeNav === 'tx_sales' && (
            <SalesHistoryView
              sales={bundle.sales}
              products={bundle.products}
              onViewReceipt={setReceiptSale}
              onQuickReturn={handleQuickReturn}
              onPayCommission={async (sale) => {
                const comm = Number(sale.commissionAmount || 0);
                if (comm <= 0) return;
                await handleCrudSave(
                  'cashFlows',
                  {
                    refNo: `KMS-${sale.invoiceNo}`,
                    flowType: 'keluar',
                    accountId: '',
                    accountName: bundle.cashAccounts[0]?.name || 'Kas Utama',
                    category: 'Komisi Sales',
                    amount: comm,
                    description: `Pembayaran komisi sales ${sale.salesRepName || ''} nota ${sale.invoiceNo}`,
                    branchId: sale.branchId || activeBranchId,
                    transactedAt: new Date().toISOString(),
                  },
                  undefined,
                  `Komisi ${sale.salesRepName || 'Sales'} (${formatRupiah(comm)}) dibayarkan.`,
                );
              }}
            />
          )}
          {activeNav === 'tx_so' && (
            <SalesOrderView
              records={bundle.moduleRecords}
              products={bundle.products}
              customers={bundle.customers}
              activeBranchId={activeBranchId}
              activeBranchName={activeBranchName}
              cashierName={operatorName}
              activeShift={activeShift}
              onSaveModule={handleSaveModule}
              onDeleteModule={handleDeleteModule}
              onConvertToSale={async ({ sale, customer }) => {
                const saved = await createSaleAtomic({
                  uid,
                  sale,
                  products: bundle.products,
                  customer,
                  activeShift,
                });
                void logActivity(uid, {
                  action: 'PENJUALAN SO',
                  module: 'Sales Order',
                  detail: `Konversi SO -> ${saved.invoiceNo} (${saved.customerName})`,
                  userName: operatorName,
                  refNo: saved.invoiceNo,
                });
                await refreshCollections(uid, ['sales', 'products', 'stockMovements', 'customers', 'cashFlows', 'shifts']);
                showToast(`Sales Order berhasil dikonversi ke Penjualan ${saved.invoiceNo}.`);
                return saved;
              }}
            />
          )}
          {activeNav === 'tx_po' && (
            <PurchaseOrdersView
              purchaseOrders={bundle.purchaseOrders}
              products={bundle.products}
              suppliers={bundle.suppliers}
              activeBranchId={activeBranchId}
              onCreatePo={(p) => handleCrudSave('purchaseOrders', p, undefined, 'PO berhasil dibuat.')}
              onUpdatePoStatus={async (po, status) => {
                await handleCrudSave(
                  'purchaseOrders',
                  {
                    poNo: po.poNo,
                    branchId: po.branchId,
                    supplierId: po.supplierId || '',
                    supplierName: po.supplierName,
                    items: po.items,
                    subtotal: po.subtotal,
                    expectedDate: po.expectedDate || '',
                    status,
                    note: po.note || '',
                    orderedAt: po.orderedAt,
                  },
                  po.id,
                  `Status PO: ${status}.`,
                );
              }}
              onConvertToPurchase={async ({ po, paymentMethod, paidAmount, dueDate }) => {
                try {
                  const created = await convertPoToPurchaseAtomic({
                    uid,
                    po,
                    paymentMethod,
                    paidAmount,
                    dueDate,
                    products: bundle.products,
                    suppliers: bundle.suppliers,
                  });
                  await refreshCollections(uid, ['purchases', 'purchaseOrders', 'products', 'stockMovements', 'suppliers', 'cashFlows']);
                  showToast(`PO ${po.poNo} dikonversi menjadi Pembelian ${created.invoiceNo}.`);
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Gagal menerima PO.', 'err');
                }
              }}
            />
          )}
          {activeNav === 'tx_purchases' && (
            <PurchasesView
              purchases={bundle.purchases}
              purchaseOrders={bundle.purchaseOrders}
              products={bundle.products}
              suppliers={bundle.suppliers}
              branches={bundle.branches}
              activeBranchId={activeBranchId}
              operatorName={operatorName}
              store={store}
              onSaveModule={handleSaveModule}
              onUpdateProduct={(productId, payload) =>
                handleCrudSave('products', payload, productId, 'Harga jual produk diperbarui.')
              }
              onNavigate={setActiveNav}
              onCreatePurchase={async ({ purchase, supplier, poId }) => {
                const created = await createPurchaseAtomic({
                  uid,
                  purchase,
                  products: bundle.products,
                  supplier,
                  poId,
                  operatorName,
                });
                await refreshCollections(uid, ['purchases', 'purchaseOrders', 'products', 'stockMovements', 'suppliers', 'cashFlows']);
                showToast(`Pembelian ${purchase.invoiceNo} disimpan.`);
                return created;
              }}
            />
          )}
          {activeNav === 'tx_website' && (
            <WebsiteOrderSuiteView
              store={store}
              branches={bundle.branches}
              categories={bundle.categories}
              products={bundle.products}
              customers={bundle.customers}
              cashAccounts={bundle.cashAccounts}
              displayConfig={customerDisplayData.config}
              records={mergedModuleRecords}
              onSave={handleSaveWebsiteModule}
              onRegisterCustomerAccount={handleSaveCustomerAccount}
              onLoadToPos={(order) => void handleLoadWebsiteOrderToPos(order)}
              onUpdateProductImage={async (productId, imageUrl) => {
                await upsertEntity(uid, 'products', { imageUrl }, productId);
                setBundle((prev) =>
                  prev
                    ? {
                        ...prev,
                        products: prev.products.map((p) => (p.id === productId ? { ...p, imageUrl } : p)),
                      }
                    : prev,
                );
              }}
              onOpenSettings={() => setActiveNav('settings_store')}
              defaultStorefrontOpen={isOrderAppMode}
            />
          )}
          {(activeNav === 'tx_debts' || activeNav === 'tx_bayar_hutang' || activeNav === 'tx_terima_piutang') && (
            <DebtsView
              sales={bundle.sales}
              purchases={bundle.purchases}
              customers={bundle.customers}
              suppliers={bundle.suppliers}
              debtPayments={bundle.debtPayments}
              defaultTab={activeNav === 'tx_bayar_hutang' ? 'hutang' : 'piutang'}
              onPayDebt={async (params) => {
                await recordDebtPaymentAtomic({ uid, ...params });
                await refreshCollections(uid, ['sales', 'purchases', 'customers', 'suppliers', 'debtPayments', 'cashFlows']);
                showToast('Pembayaran hutang/piutang dicatat.');
              }}
            />
          )}
          {activeNav === 'tx_angsuran' && (
            <AngsuranView records={bundle.moduleRecords} onSave={handleSaveModule} onDelete={handleDeleteModule} />
          )}
          {(activeNav === 'tx_returns' ||
            activeNav === 'tx_return_pembelian' ||
            activeNav === 'tx_terima_return' ||
            activeNav === 'tx_return_penjualan') && (
            <ReturnsView
              returns={bundle.returns}
              products={bundle.products}
              activeBranchId={activeBranchId}
              mode={
                activeNav === 'tx_return_pembelian'
                  ? 'pembelian'
                  : activeNav === 'tx_terima_return'
                  ? 'terima'
                  : activeNav === 'tx_return_penjualan'
                  ? 'penjualan'
                  : 'all'
              }
              onCreateReturn={async (rec) => {
                await createReturnAtomic({ uid, record: rec, products: bundle.products });
                await refreshCollections(uid, ['returns', 'products', 'stockMovements', 'cashFlows', 'sales', 'purchases']);
                showToast(`Retur ${rec.returnNo} dicatat.`);
              }}
            />
          )}
          {activeNav === 'tx_giro_in' && (
            <GiroView direction="in" records={bundle.moduleRecords} onSave={handleSaveModule} onDelete={handleDeleteModule} />
          )}
          {activeNav === 'tx_giro_out' && (
            <GiroView direction="out" records={bundle.moduleRecords} onSave={handleSaveModule} onDelete={handleDeleteModule} />
          )}
          {activeNav === 'tx_servis' && (
            <ServisBarangView records={bundle.moduleRecords} onSave={handleSaveModule} onDelete={handleDeleteModule} />
          )}
          {activeNav === 'tx_gadai' && (
            <GadaiView records={bundle.moduleRecords} onSave={handleSaveModule} onDelete={handleDeleteModule} />
          )}
          {activeNav === 'tx_trade_in' && (
            <TradeInView
              records={bundle.moduleRecords}
              products={bundle.products}
              customers={bundle.customers}
              activeBranchId={activeBranchId}
              onSaveModule={handleSaveModule}
              onDeleteModule={handleDeleteModule}
              onAdjustStock={async ({ product, movementType, qtyInput, reason }) => {
                await adjustStockAtomic({
                  uid,
                  product,
                  movementType,
                  qtyInput,
                  branchId: activeBranchId,
                  reason,
                  operatorName,
                });
                await refreshCollections(uid, ['products', 'stockMovements']);
              }}
            />
          )}
          {activeNav === 'tx_pengiriman' && (
            <ShippingDataView
              records={bundle.moduleRecords}
              sales={bundle.sales}
              activeBranchId={activeBranchId}
              onSaveModule={handleSaveModule}
              onDeleteModule={handleDeleteModule}
            />
          )}
          {(activeNav === 'tx_perakitan_order' || activeNav === 'tx_perakitan_proses') && (
            <PerakitanView
              mode={activeNav === 'tx_perakitan_proses' ? 'proses' : 'order'}
              records={bundle.moduleRecords}
              products={bundle.products}
              activeBranchId={activeBranchId}
              onSaveModule={handleSaveModule}
              onDeleteModule={handleDeleteModule}
              onAdjustStock={async ({ product, movementType, qtyInput, reason }) => {
                await adjustStockAtomic({
                  uid,
                  product,
                  movementType,
                  qtyInput,
                  branchId: activeBranchId,
                  reason,
                  operatorName,
                });
                await refreshCollections(uid, ['products', 'stockMovements']);
              }}
            />
          )}
          {(activeNav === 'tx_konsinyasi_masuk' || activeNav === 'tx_konsinyasi_keluar') && (
            <KonsinyasiView
              direction={activeNav === 'tx_konsinyasi_masuk' ? 'in' : 'out'}
              records={bundle.moduleRecords}
              products={bundle.products}
              suppliers={bundle.suppliers}
              customers={bundle.customers}
              activeBranchId={activeBranchId}
              onSaveModule={handleSaveModule}
              onDeleteModule={handleDeleteModule}
              onAdjustStock={async ({ product, movementType, qtyInput, reason }) => {
                await adjustStockAtomic({
                  uid,
                  product,
                  movementType,
                  qtyInput,
                  branchId: activeBranchId,
                  reason,
                  operatorName,
                });
                await refreshCollections(uid, ['products', 'stockMovements']);
              }}
            />
          )}
          {activeNav === 'tx_kartu_member' && (
            <MemberCardDesignerView
              customers={bundle.customers}
              store={store}
              records={bundle.moduleRecords}
              onSaveModule={handleSaveModule}
              onNotify={showToast}
            />
          )}

          {/* BACK OFFICE */}
          {(activeNav === 'tx_cashflow' || activeNav === 'bo_pemasukan' || activeNav === 'bo_pengeluaran') && (
            <CashFlowView
              mode={activeNav === 'bo_pemasukan' ? 'masuk' : activeNav === 'bo_pengeluaran' ? 'keluar' : 'all'}
              cashFlows={bundle.cashFlows}
              accounts={bundle.cashAccounts}
              activeBranchId={activeBranchId}
              onSave={(p) => handleCrudSave('cashFlows', p, undefined, 'Arus kas tercatat.')}
              onDelete={(id) => handleCrudDelete('cashFlows', id, 'Catatan kas dihapus.')}
            />
          )}
          {activeNav === 'bo_mutasi_kas' && (
            <MutasiKasView accounts={bundle.cashAccounts} records={bundle.moduleRecords} onSave={handleSaveModule} onDelete={handleDeleteModule} />
          )}
          {activeNav === 'bo_tabungan' && (
            <TabunganPelangganView customers={bundle.customers} records={bundle.moduleRecords} onSave={handleSaveModule} onDelete={handleDeleteModule} />
          )}
          {activeNav === 'bo_voucher' && (
            <VoucherView records={bundle.moduleRecords} onSave={handleSaveModule} onDelete={handleDeleteModule} />
          )}
          {(activeNav === 'bo_absensi' || activeNav === 'settings_attendance') && (
            <AttendanceProView
              employees={bundle.employees}
              attendance={bundle.attendance}
              branches={bundle.branches}
              records={bundle.moduleRecords}
              onSave={(p, id) => handleCrudSave('attendance', p, id, 'Absensi tercatat.')}
              onDelete={(id) => handleCrudDelete('attendance', id, 'Data absensi dihapus.')}
              onSaveModule={handleSaveModule}
              onRefresh={() => refreshData(uid)}
              storeName={store.name}
            />
          )}
          {activeNav === 'bo_kasbon' && (
            <KasbonProView
              employees={bundle.employees}
              accounts={bundle.cashAccounts}
              branches={bundle.branches}
              records={bundle.moduleRecords}
              operatorName={operatorName}
              onSave={handleSaveModule}
              onDelete={handleDeleteModule}
            />
          )}
          {activeNav === 'bo_selisih_kas' && (
            <SelisihKasInsentifProView
              employees={bundle.employees}
              accounts={bundle.cashAccounts}
              branches={bundle.branches}
              records={bundle.moduleRecords}
              onSave={handleSaveModule}
              onDelete={handleDeleteModule}
              onRefresh={() => refreshData(uid)}
            />
          )}
          {activeNav === 'bo_gaji' && (
            <GajiKaryawanProView
              employees={bundle.employees}
              attendance={bundle.attendance}
              branches={bundle.branches}
              records={bundle.moduleRecords}
              storeName={store.name}
              onSave={handleSaveModule}
              onDelete={handleDeleteModule}
              onRefresh={() => refreshData(uid)}
            />
          )}
          {(activeNav === 'tx_transfers' || activeNav === 'bo_mutasi_barang') && (
            <BranchTransfersView
              transfers={bundle.branchTransfers}
              branches={bundle.branches}
              products={bundle.products}
              onCreateTransfer={async ({ transfer, product }) => {
                try {
                  await createBranchTransferAtomic({ uid, transfer, product, operatorName });
                  await refreshCollections(uid, ['branchTransfers', 'stockMovements']);
                  showToast(`Mutasi ${transfer.transferNo} berhasil dicatat.`);
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Gagal membuat mutasi cabang.', 'err');
                }
              }}
              onMarkReceived={async (t) => {
                await handleCrudSave(
                  'branchTransfers',
                  {
                    transferNo: t.transferNo,
                    fromBranchId: t.fromBranchId,
                    fromBranchName: t.fromBranchName,
                    toBranchId: t.toBranchId,
                    toBranchName: t.toBranchName,
                    productId: t.productId,
                    productName: t.productName,
                    qty: t.qty,
                    unitName: t.unitName,
                    status: 'diterima',
                    note: t.note || '',
                    transferredAt: t.transferredAt,
                  },
                  t.id,
                  `Mutasi ${t.transferNo} diterima.`,
                );
              }}
            />
          )}
          {(activeNav === 'tx_stock' || activeNav === 'bo_koreksi_stok' || activeNav === 'bo_pemakaian') && (
            <StockOpnameView
              mode={activeNav === 'bo_pemakaian' ? 'pemakaian' : activeNav === 'bo_koreksi_stok' ? 'koreksi' : 'all'}
              products={bundle.products}
              movements={bundle.stockMovements}
              onAdjustStock={async ({ product, movementType, qtyInput, reason }) => {
                await adjustStockAtomic({
                  uid,
                  product,
                  movementType,
                  qtyInput,
                  branchId: activeBranchId,
                  reason,
                  operatorName,
                });
                await refreshCollections(uid, ['products', 'stockMovements']);
                showToast(`Stok ${product.name} berhasil disesuaikan.`);
              }}
            />
          )}
          {(activeNav === 'bo_item_inout' || activeNav === 'bo_serial' || activeNav === 'bo_perbaikan_saldo') && (
            <PersediaanUpgradeView
              initialTab={
                activeNav === 'bo_serial'
                  ? 'serial'
                  : activeNav === 'bo_perbaikan_saldo'
                    ? 'perbaikan'
                    : 'inout'
              }
              products={bundle.products}
              branches={bundle.branches}
              movements={bundle.stockMovements}
              records={bundle.moduleRecords}
              activeBranchId={activeBranchId}
              onAdjustStock={async ({ product, movementType, qtyInput, reason }) => {
                await adjustStockAtomic({
                  uid,
                  product,
                  movementType,
                  qtyInput,
                  branchId: activeBranchId,
                  reason,
                  operatorName,
                });
                await refreshCollections(uid, ['products', 'stockMovements']);
                showToast(`Stok ${product.name} disesuaikan.`);
              }}
              onSaveModule={handleSaveModule}
              onDeleteModule={handleDeleteModule}
              onFixProductStock={async (productId, nextStock) => {
                await upsertEntity(uid, 'products', { stock: nextStock }, productId);
                setBundle((prev) =>
                  prev
                    ? {
                        ...prev,
                        products: prev.products.map((p) => (p.id === productId ? { ...p, stock: nextStock } : p)),
                      }
                    : prev,
                );
                showToast('Saldo stok produk disinkronkan.');
              }}
            />
          )}
          {activeNav === 'bo_arus_stok' && (
            <ArusStokProView
              products={bundle.products}
              movements={bundle.stockMovements}
              categories={bundle.categories}
              branches={bundle.branches}
              onRefresh={() => refreshData(uid)}
            />
          )}
          {activeNav === 'bo_shopee' && <StokShopeeView products={bundle.products} />}
          {activeNav === 'bo_marketplace' && <MarketplaceConnectView />}
          {activeNav === 'bo_tukar_point' && (
            <PointMemberView mode="tukar" customers={bundle.customers} records={bundle.moduleRecords} onSave={handleSaveModule} onDelete={handleDeleteModule} />
          )}
          {activeNav === 'bo_transfer_point' && (
            <PointMemberView mode="transfer" customers={bundle.customers} records={bundle.moduleRecords} onSave={handleSaveModule} onDelete={handleDeleteModule} />
          )}
          {activeNav === 'bo_reset_point' && (
            <PointMemberView mode="reset" customers={bundle.customers} records={bundle.moduleRecords} onSave={handleSaveModule} onDelete={handleDeleteModule} />
          )}
          {activeNav === 'bo_chat' && <ChatInboxView customers={bundle.customers} />}
          {(activeNav === 'bo_histori' || activeNav === 'bo_log') && (
            <HistoriProgramView mode={activeNav === 'bo_log' ? 'log' : 'histori'} logs={bundle.activityLogs} />
          )}
          {activeNav === 'bo_database' && (
            <DatabaseInfoView
              counts={dbCollectionCounts}
              onOpenBackupTools={() => {
                setSettingsTab('alat_data');
                setActiveNav('settings_store');
              }}
            />
          )}
          {activeNav === 'bo_tiket' && (
            <TiketBantuanView operatorName={operatorName} records={bundle.moduleRecords} onSave={handleSaveModule} onDelete={handleDeleteModule} />
          )}
          {activeNav === 'tx_shifts' && (
            <ShiftsView
              shifts={bundle.shifts}
              activeShift={activeShift}
              cashierName={operatorName}
              onOpenShift={async (openingCash) => {
                await handleCrudSave(
                  'shifts',
                  {
                    cashierName: operatorName,
                    branchId: activeBranchId,
                    openedAt: new Date().toISOString(),
                    closedAt: '',
                    openingCash,
                    cashSales: 0,
                    nonCashSales: 0,
                    cashIn: 0,
                    cashOut: 0,
                    expectedCash: openingCash,
                    status: 'buka',
                    note: '',
                  },
                  undefined,
                  'Shift kasir dibuka.',
                );
              }}
              onCloseShift={async (shift, actualCash, note) => {
                await handleCrudSave(
                  'shifts',
                  {
                    cashSales: shift.cashSales,
                    nonCashSales: shift.nonCashSales,
                    cashIn: shift.cashIn,
                    cashOut: shift.cashOut,
                    expectedCash: shift.expectedCash,
                    actualCash,
                    difference: actualCash - shift.expectedCash,
                    closedAt: new Date().toISOString(),
                    status: 'tutup',
                    note,
                  },
                  shift.id,
                  'Shift kasir ditutup.',
                );
              }}
            />
          )}

          {/* AKUNTAN (16 Menu) */}
          {activeNav.startsWith('akuntan_') && (
            <AkuntanSuiteView
              section={activeNav as AkuntanSectionKey}
              bundle={bundle}
              activeBranchId={activeBranchId}
              onSaveModule={handleSaveModule}
              onDeleteModule={handleDeleteModule}
              onCrudSave={handleCrudSave}
              onCrudDelete={handleCrudDelete}
            />
          )}

          {/* LAPORAN */}
          {reportKey && <ReportsSuiteView reportKey={reportKey} bundle={bundle} design={printDesignData.config} />}

          {/* SETTINGS */}
          {activeNav === 'settings_store' && (
            <GeneralSettingsSuiteView
              store={store}
              totalDocs={totalDocs}
              initialTab={settingsTab}
              bundle={bundle}
              moduleRecords={bundle.moduleRecords}
              activeBranchId={activeBranchId}
              onSaveModule={handleSaveModule}
              onImportProducts={async (rows) => {
                let count = 0;
                for (const r of rows) {
                  const cleanSku = clampStr(r.sku || `SKU-${Date.now()}-${count}`, 60) || `SKU-${count + 1}`;
                  const cleanName = clampStr(r.name, 160);
                  if (!cleanName) continue;
                  await upsertEntity(uid, 'products', {
                    sku: cleanSku,
                    barcode: clampStr(r.barcode, 64),
                    name: cleanName,
                    categoryId: clampStr(r.categoryId, 128),
                    categoryName: clampStr(r.categoryName || 'Umum', 80),
                    unitName: clampStr(r.unitName || 'Pcs', 30) || 'Pcs',
                    purchasePrice: Math.max(0, Number(r.purchasePrice) || 0),
                    sellPrice: Math.max(0, Number(r.sellPrice) || 0),
                    wholesalePrice: Math.max(0, Number(r.wholesalePrice) || 0),
                    wholesaleMinQty: Math.max(0, Number(r.wholesaleMinQty) || 0),
                    stock: Number.isFinite(Number(r.stock)) ? Number(r.stock) : 0,
                    minStock: Math.max(0, Number(r.minStock) || 0),
                    branchId: clampStr(r.branchId || activeBranchId, 128),
                    rackLocation: clampStr(r.rackLocation, 60),
                    isService: Boolean(r.isService),
                    status: r.status === 'nonaktif' ? 'nonaktif' : 'aktif',
                  });
                  count++;
                }
                await refreshCollections(uid, ['products']);
                showToast(`${count} produk berhasil diimpor.`);
                return count;
              }}
              onImportCustomers={async (rows) => {
                let count = 0;
                for (const r of rows) {
                  const cleanName = clampStr(r.name, 120);
                  if (!cleanName) continue;
                  await upsertEntity(uid, 'customers', {
                    code: clampStr(r.code || `PLG-${Date.now()}-${count}`, 40) || `PLG-${count + 1}`,
                    name: cleanName,
                    phone: clampStr(r.phone, 40),
                    address: clampStr(r.address, 300),
                    memberType: r.memberType === 'member' || r.memberType === 'grosir' ? r.memberType : 'umum',
                    discountPercent: Math.max(0, Math.min(100, Number(r.discountPercent) || 0)),
                    points: Math.max(0, Number(r.points) || 0),
                    receivableBalance: Math.max(0, Number(r.receivableBalance) || 0),
                  });
                  count++;
                }
                await refreshCollections(uid, ['customers']);
                showToast(`${count} pelanggan berhasil diimpor.`);
                return count;
              }}
              onImportSuppliers={async (rows) => {
                let count = 0;
                for (const r of rows) {
                  const cleanName = clampStr(r.name, 120);
                  if (!cleanName) continue;
                  await upsertEntity(uid, 'suppliers', {
                    code: clampStr(r.code || `SUP-${Date.now()}-${count}`, 40) || `SUP-${count + 1}`,
                    name: cleanName,
                    phone: clampStr(r.phone, 40),
                    address: clampStr(r.address, 300),
                    payableBalance: Math.max(0, Number(r.payableBalance) || 0),
                  });
                  count++;
                }
                await refreshCollections(uid, ['suppliers']);
                showToast(`${count} supplier berhasil diimpor.`);
                return count;
              }}
              printDesign={printDesignData.config}
              onSavePrintDesign={async (cfg: PrintDesignConfig) => {
                await handleSaveModule(
                  {
                    module: 'app_settings',
                    code: 'PRINT_DESIGN',
                    title: 'Desain Struk & Faktur RFD Store',
                    status: 'aktif',
                    amount: 0,
                    date: new Date().toISOString(),
                    payloadJson: JSON.stringify(cfg),
                  },
                  printDesignData.recordId,
                );
                showToast('Desain Struk & Faktur berhasil disimpan.');
              }}
              customerDisplayConfig={customerDisplayData.config}
              onSaveCustomerDisplayConfig={async (cfg: CustomerDisplayConfig) => {
                try {
                  window.localStorage.setItem(CUSTOMER_DISPLAY_CFG_KEY, JSON.stringify(cfg));
                } catch {
                  // ignore storage errors
                }
                await handleSaveModule(
                  {
                    module: 'app_settings',
                    code: 'CUSTOMER_DISPLAY_CFG',
                    title: 'Konfigurasi Display Customer RFD Store',
                    status: 'aktif',
                    amount: cfg.pointRedeemValue,
                    date: new Date().toISOString(),
                    payloadJson: JSON.stringify(cfg),
                  },
                  customerDisplayData.recordId,
                );
                showToast('Konfigurasi Display Customer berhasil disimpan.');
              }}
              onSave={async (data) => {
                await saveStoreProfile(uid, data);
                setBundle((prev) =>
                  prev && prev.profile
                    ? { ...prev, profile: { ...prev.profile, ...data } }
                    : prev,
                );
                showToast('Pengaturan toko tersimpan.');
              }}
              onClearAllData={async (options, onProgress) => {
                const res = await clearAllStoreData(uid, options, onProgress);
                await refreshData(uid);
                showToast(`${res.deletedCount} data berhasil dikosongkan.`);
                return res;
              }}
            />
          )}
          {activeNav === 'settings_umum' && (
            <PengaturanUmumView
              customers={bundle.customers}
              units={bundle.units}
              moduleRecords={mergedModuleRecords}
              onSaveModule={handleSaveModule}
              onClose={() => setActiveNav('dashboard')}
            />
          )}
          {activeNav === 'settings_poin' && (
            <PointSettingsView
              store={store}
              moduleRecords={mergedModuleRecords}
              onSaveModule={handleSaveModule}
              onSyncStorePoints={async (amt) => {
                await saveStoreProfile(uid, { ...store, pointsPerRupiah: amt });
                setBundle((prev) =>
                  prev && prev.profile
                    ? { ...prev, profile: { ...prev.profile, pointsPerRupiah: amt } }
                    : prev,
                );
              }}
              onClose={() => setActiveNav('dashboard')}
            />
          )}
          {activeNav === 'settings_printer' && (
            <PrinterSettingsView
              printDesign={printDesignData.config}
              onSave={async (cfg: PrintDesignConfig) => {
                await handleSaveModule(
                  {
                    module: 'app_settings',
                    code: 'PRINT_DESIGN',
                    title: 'Desain Struk & Faktur RFD Store',
                    status: 'aktif',
                    amount: 0,
                    date: new Date().toISOString(),
                    payloadJson: JSON.stringify(cfg),
                  },
                  printDesignData.recordId,
                );
                showToast('Pengaturan printer berhasil disimpan.');
              }}
            />
          )}
          {activeNav === 'settings_access' && (
            <AccessMatrixView
              employees={bundle.employees}
              branches={bundle.branches}
              activeEmployeeId={activeEmployee?.id || ''}
              onSwitchOperator={(emp) => {
                setActiveEmployee(emp);
                showToast(`Beralih ke akses ${emp.name} (${emp.role}).`);
              }}
              onSaveEmployee={(p, id) => handleCrudSave('employees', p, id, 'Data user & hak akses disimpan.')}
              onDeleteEmployee={(id) => handleCrudDelete('employees', id, 'User dihapus.')}
            />
          )}
          {activeNav === 'settings_wa' && <NotifikasiWaView />}
          {activeNav === 'settings_affiliasi' && <PortalAffiliasiView store={store} />}
        </main>
      </div>

      {receiptSale && (
        <ReceiptModal
          sale={receiptSale}
          store={store}
          customer={bundle.customers.find((c) => c.id === receiptSale.customerId)}
          allCustomers={bundle.customers}
          customerAccounts={customerAccountRecords}
          design={printDesignData.config}
          pointSettings={pointSettingsData.config}
          operatorName={operatorName}
          onSendEReceipt={handleSendEReceipt}
          onOpenDesignSettings={() => {
            setSettingsTab('desain');
            setActiveNav('settings_store');
          }}
          onClose={() => setReceiptSale(null)}
        />
      )}

      {/* Live Incoming Website Order Notification Banner */}
      {onlineOrderAlert && (() => {
        const parsedAlert = parseWebsiteOrderPayload(onlineOrderAlert);
        const isPaidAlert = parsedAlert?.paymentStatus === 'dibayar';
        return (
          <div className="fixed top-16 right-4 z-50 w-[340px] max-w-[calc(100vw-2rem)] bg-white border-2 border-[#EC248C] rounded-2xl shadow-2xl overflow-hidden no-print">
            <div className="bg-gradient-to-r from-[#0D528C] via-[#126AB2] to-[#EC248C] px-4 py-2.5 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <Bell className="w-4 h-4 text-[#FDD604] animate-bounce" />
                <span>Pesanan Online Baru Masuk!</span>
              </div>
              <button
                type="button"
                onClick={() => setOnlineOrderAlert(null)}
                className="p-0.5 rounded hover:bg-white/20"
                aria-label="Tutup pemberitahuan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-num font-extrabold text-[#126AB2]">{onlineOrderAlert.code}</span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isPaidAlert
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
                >
                  {isPaidAlert && <CheckCircle2 className="w-3 h-3" />}
                  {parsedAlert?.paymentMethod?.toUpperCase() || onlineOrderAlert.accountName || 'WEB'} ·{' '}
                  {isPaidAlert ? 'Sudah Dibayar' : 'Menunggu'}
                </span>
              </div>
              <div>
                <div className="font-bold text-slate-900">{onlineOrderAlert.partnerName || 'Pembeli Web'}</div>
                <div className="text-[11px] text-slate-500 line-clamp-1">{onlineOrderAlert.title}</div>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                <span className="font-num text-sm font-black text-[#EC248C]">
                  {formatRupiah(onlineOrderAlert.amount)}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOnlineOrderAlert(null);
                      setActiveNav('tx_website');
                    }}
                    className="h-7 px-2.5 rounded-lg border border-slate-200 text-slate-700 font-bold text-[11px] hover:bg-slate-50"
                  >
                    Detail
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLoadWebsiteOrderToPos(onlineOrderAlert)}
                    className="h-7 px-2.5 rounded-lg bg-[#126AB2] hover:bg-[#0D528C] text-white font-bold text-[11px]"
                  >
                    Muat ke Kasir
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {switchUserOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 no-print">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSwitchError('');
              const targetUser = normalizeUsername(switchUsername);
              if (!targetUser) {
                setSwitchError('Masukkan username operator.');
                return;
              }
              const matched = bundle.employees.find(
                (emp) => (emp.username || '').toLowerCase() === targetUser && emp.status !== 'nonaktif',
              );
              if (!matched) {
                setSwitchError(`User "${targetUser}" tidak ditemukan atau nonaktif.`);
                return;
              }
              const okHash = matched.passwordHash ? await verifyPassword(switchPassword, matched.passwordHash) : false;
              const okPin = !matched.passwordHash && matched.pin ? matched.pin === switchPassword : false;
              if (!okHash && !okPin) {
                setSwitchError('Password / PIN operator tidak sesuai.');
                return;
              }
              setActiveEmployee(matched);
              setSwitchUserOpen(false);
              setActiveNav('dashboard');
              showToast(`Login operator: ${matched.name} (${matched.role.toUpperCase()})`);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-sm shadow-xl overflow-hidden text-xs"
          >
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Ganti User / Operator Kasir</h3>
              <button type="button" onClick={() => setSwitchUserOpen(false)}>
                <X className="w-4 h-4 text-slate-400 hover:text-slate-700" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              {switchError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium">
                  {switchError}
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Username Operator</label>
                <input
                  required
                  value={switchUsername}
                  onChange={(e) => setSwitchUsername(e.target.value)}
                  placeholder="Contoh: kasir1"
                  className="w-full h-9 px-3 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Password / PIN Operator</label>
                <input
                  type="password"
                  required
                  value={switchPassword}
                  onChange={(e) => setSwitchPassword(e.target.value)}
                  placeholder="Masukkan password atau PIN"
                  className="w-full h-9 px-3 border border-slate-200 rounded-lg"
                />
              </div>
              {activeEmployee && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveEmployee(null);
                    setSwitchUserOpen(false);
                    showToast('Kembali ke akses Pemilik Utama (Owner).');
                  }}
                  className="w-full h-8 text-xs font-semibold text-[#126AB2] bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                >
                  Kembali ke Pemilik Utama (Owner)
                </button>
              )}
            </div>
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setSwitchUserOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">
                Batal
              </button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-semibold rounded-lg">
                Masuk Operator
              </button>
            </div>
          </form>
        </div>
      )}

      {(!isOnline || pendingSyncCount > 0) && (
        <div className="fixed bottom-5 left-5 z-50 flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 shadow-lg no-print max-w-sm">
          <span className={`h-2 w-2 rounded-full shrink-0 ${isOnline ? 'bg-blue-500 animate-pulse' : 'bg-amber-500 animate-pulse'}`} />
          <span className="leading-snug">
            {!isOnline
              ? pendingSyncCount > 0
                ? `Offline — ${pendingSyncCount} data aman disimpan di lokal, menunggu koneksi.`
                : 'Mode Offline — memakai data lokal sementara.'
              : `${pendingSyncCount} data lokal menunggu dikirim ke Firestore.`}
          </span>
          {isOnline && pendingSyncCount > 0 && user?.uid && (
            <button
              type="button"
              disabled={isSyncingOffline}
              onClick={() => void runOfflineSyncNow(user.uid, false)}
              className="shrink-0 rounded-lg bg-[#126AB2] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0E5590] disabled:opacity-60"
            >
              {isSyncingOffline ? 'Mengirim...' : 'Kirim Sekarang'}
            </button>
          )}
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl border text-xs font-semibold shadow-lg no-print ${
            toast.type === 'err'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-gradient-to-r from-[#0B4575] to-[#126AB2] border-[#126AB2] text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
    </StoreLogoContext.Provider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
