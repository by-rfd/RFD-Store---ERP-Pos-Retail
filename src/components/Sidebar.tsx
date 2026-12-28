import {
  Activity,
  ArrowLeftRight,
  Banknote,
  BarChart3,
  Barcode,
  BookOpen,
  Briefcase,
  Building2,
  Calculator,
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  Database,
  FileSpreadsheet,
  FileText,
  Gift,
  Globe,
  HardDrive,
  HeadphonesIcon,
  History,
  IdCard,
  Landmark,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Lock,
  LogOut,
  MessageCircle,
  Package,
  PackageMinus,
  Percent,
  Printer,
  Receipt,
  Repeat,
  RotateCcw,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sliders,
  SlidersHorizontal,
  Store,
  Ticket,
  TrendingUp,
  Truck,
  Undo2,
  UserCheck,
  UserMinus,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import type { EmployeeRole, NavSection } from '../types';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  storeName: string;
  activeBranchName?: string;
  role: EmployeeRole;
  permissions?: string[];
  operatorName: string;
  avatarUrl?: string | null;
  lowStockCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSwitchUser?: () => void;
  onLogout: () => void;
}

interface MenuItem {
  id: NavSection;
  label: string;
  icon: ComponentType<{ className?: string }>;
  roles: EmployeeRole[];
  count?: number;
}

interface MenuSubGroup {
  heading: string;
  items: MenuItem[];
}

interface MenuGroup {
  key: string;
  title: string;
  icon: ComponentType<{ className?: string }>;
  subgroups: MenuSubGroup[];
}

export function Sidebar({
  active,
  onSelect,
  storeName,
  activeBranchName,
  role,
  permissions,
  operatorName,
  avatarUrl,
  lowStockCount,
  mobileOpen,
  onCloseMobile,
  onSwitchUser,
  onLogout,
}: SidebarProps) {
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    master: true,
    transaksi: true,
    backoffice: false,
    akuntan: false,
    laporan: false,
    settings: false,
  });

  // Keyboard Ctrl+K / Cmd+K focus for menu search (matching video)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const groups: MenuGroup[] = useMemo(
    () => [
      {
        key: 'master',
        title: 'Master',
        icon: Layers,
        subgroups: [
          {
            heading: 'DATA UTAMA',
            items: [
              { id: 'master_products', label: 'Barang', icon: Package, roles: ['owner', 'admin', 'gudang'], count: lowStockCount || undefined },
              { id: 'master_customers', label: 'Pelanggan', icon: Users, roles: ['owner', 'admin', 'kasir'] },
              { id: 'master_customer_accounts', label: 'Akun Pelanggan', icon: UserCheck, roles: ['owner', 'admin', 'kasir'] },
              { id: 'master_suppliers', label: 'Supplier', icon: Truck, roles: ['owner', 'admin', 'gudang'] },
              { id: 'master_barcode', label: 'Cetak Barcode', icon: Barcode, roles: ['owner', 'admin', 'gudang'] },
            ],
          },
          {
            heading: 'OPERASIONAL',
            items: [
              { id: 'master_accounts', label: 'Kas', icon: Wallet, roles: ['owner', 'admin'] },
              { id: 'master_biaya', label: 'Biaya', icon: Receipt, roles: ['owner', 'admin'] },
              { id: 'master_lainnya', label: 'Lainnya', icon: SlidersHorizontal, roles: ['owner', 'admin', 'gudang'] },
            ],
          },
        ],
      },
      {
        key: 'transaksi',
        title: 'Transaksi',
        icon: ShoppingCart,
        subgroups: [
          {
            heading: 'UTAMA',
            items: [
              { id: 'tx_purchases', label: 'Pembelian', icon: ShoppingBag, roles: ['owner', 'admin', 'gudang'] },
              { id: 'tx_sales', label: 'Penjualan', icon: Receipt, roles: ['owner', 'admin', 'kasir'] },
              { id: 'tx_shifts', label: 'Tutup Kasir (Shift)', icon: Lock, roles: ['owner', 'admin', 'kasir'] },
              { id: 'tx_so', label: 'Pesanan Penjualan (SO)', icon: ClipboardList, roles: ['owner', 'admin', 'kasir'] },
              { id: 'tx_trade_in', label: 'Tukar Tambah', icon: ArrowLeftRight, roles: ['owner', 'admin', 'kasir'] },
              { id: 'tx_pengiriman', label: 'Data Pengiriman', icon: Truck, roles: ['owner', 'admin', 'kasir', 'gudang'] },
              { id: 'tx_po', label: 'Pengiriman PO', icon: ClipboardList, roles: ['owner', 'admin', 'gudang'] },
              { id: 'tx_website', label: 'Website Order', icon: Globe, roles: ['owner', 'admin', 'kasir'] },
            ],
          },
          {
            heading: 'PERAKITAN & KONSINYASI',
            items: [
              { id: 'tx_perakitan_order', label: 'Pesanan Perakitan', icon: Layers, roles: ['owner', 'admin', 'gudang'] },
              { id: 'tx_perakitan_proses', label: 'Proses Perakitan & Jadi', icon: Wrench, roles: ['owner', 'admin', 'gudang'] },
              { id: 'tx_konsinyasi_masuk', label: 'Konsinyasi Masuk', icon: ArrowLeftRight, roles: ['owner', 'admin', 'gudang'] },
              { id: 'tx_konsinyasi_keluar', label: 'Konsinyasi Keluar', icon: ArrowLeftRight, roles: ['owner', 'admin', 'kasir'] },
            ],
          },
          {
            heading: 'KEUANGAN',
            items: [
              { id: 'tx_bayar_hutang', label: 'Bayar Hutang', icon: CreditCard, roles: ['owner', 'admin'] },
              { id: 'tx_terima_piutang', label: 'Terima Piutang', icon: Banknote, roles: ['owner', 'admin', 'kasir'] },
              { id: 'tx_angsuran', label: 'Pembayaran Angsuran', icon: CalendarCheck, roles: ['owner', 'admin', 'kasir'] },
            ],
          },
          {
            heading: 'RETUR',
            items: [
              { id: 'tx_return_pembelian', label: 'Return Pembelian', icon: Undo2, roles: ['owner', 'admin', 'gudang'] },
              { id: 'tx_terima_return', label: 'Terima Return', icon: RotateCcw, roles: ['owner', 'admin', 'gudang'] },
              { id: 'tx_return_penjualan', label: 'Return Penjualan', icon: Undo2, roles: ['owner', 'admin', 'kasir'] },
            ],
          },
          {
            heading: 'GIRO',
            items: [
              { id: 'tx_giro_in', label: 'Giro In', icon: ArrowLeftRight, roles: ['owner', 'admin'] },
              { id: 'tx_giro_out', label: 'Giro Out', icon: ArrowLeftRight, roles: ['owner', 'admin'] },
            ],
          },
          {
            heading: 'LAINNYA',
            items: [
              { id: 'tx_servis', label: 'Servis Barang', icon: Wrench, roles: ['owner', 'admin', 'kasir'] },
              { id: 'tx_brilink', label: 'RFDLink', icon: Landmark, roles: ['owner', 'admin', 'kasir'] },
              { id: 'tx_gadai', label: 'Gadai', icon: Briefcase, roles: ['owner', 'admin'] },
              { id: 'tx_kartu_member', label: 'Kartu Member', icon: IdCard, roles: ['owner', 'admin', 'kasir'] },
            ],
          },
        ],
      },
      {
        key: 'backoffice',
        title: 'Back Office',
        icon: Building2,
        subgroups: [
          {
            heading: 'KEUANGAN',
            items: [
              { id: 'bo_tabungan', label: 'Tabungan Pelanggan', icon: Wallet, roles: ['owner', 'admin', 'kasir'] },
              { id: 'bo_voucher', label: 'Voucher', icon: Ticket, roles: ['owner', 'admin'] },
            ],
          },
          {
            heading: 'KARYAWAN',
            items: [
              { id: 'bo_absensi', label: 'Absensi Karyawan', icon: UserCheck, roles: ['owner', 'admin', 'kasir', 'gudang'] },
              { id: 'bo_kasbon', label: 'Kasbon Karyawan', icon: UserMinus, roles: ['owner', 'admin'] },
              { id: 'bo_selisih_kas', label: 'Selisih Kas & Insentif', icon: Calculator, roles: ['owner', 'admin'] },
              { id: 'bo_gaji', label: 'Gaji Karyawan', icon: Banknote, roles: ['owner', 'admin'] },
            ],
          },
          {
            heading: 'STOK',
            items: [
              { id: 'tx_stock', label: 'Stok Opname', icon: ClipboardCheck, roles: ['owner', 'admin', 'gudang'] },
              { id: 'bo_mutasi_barang', label: 'Mutasi Barang', icon: ArrowLeftRight, roles: ['owner', 'admin', 'gudang'] },
              { id: 'bo_koreksi_stok', label: 'Koreksi Stok', icon: ClipboardCheck, roles: ['owner', 'admin', 'gudang'] },
              { id: 'bo_pemakaian', label: 'Pemakaian Barang', icon: PackageMinus, roles: ['owner', 'admin', 'gudang'] },
              { id: 'bo_arus_stok', label: 'Arus Stok', icon: Activity, roles: ['owner', 'admin', 'gudang'] },
              { id: 'bo_item_inout', label: 'Item Masuk / Keluar', icon: Package, roles: ['owner', 'admin', 'gudang'] },
              { id: 'bo_serial', label: 'Manajemen Serial', icon: Barcode, roles: ['owner', 'admin', 'gudang', 'kasir'] },
              { id: 'bo_perbaikan_saldo', label: 'Perbaikan Saldo Stok', icon: Wrench, roles: ['owner', 'admin', 'gudang'] },
            ],
          },
          {
            heading: 'ONLINE',
            items: [
              { id: 'bo_shopee', label: 'Stok ke Shopee', icon: FileSpreadsheet, roles: ['owner', 'admin', 'gudang'] },
              { id: 'bo_marketplace', label: 'Marketplace Connect', icon: Store, roles: ['owner', 'admin'] },
            ],
          },
          {
            heading: 'POINT MEMBER',
            items: [
              { id: 'bo_tukar_point', label: 'Tukar Point', icon: Gift, roles: ['owner', 'admin', 'kasir'] },
              { id: 'bo_transfer_point', label: 'Transfer Point', icon: ArrowLeftRight, roles: ['owner', 'admin'] },
              { id: 'bo_reset_point', label: 'Reset Point', icon: RotateCcw, roles: ['owner', 'admin'] },
            ],
          },
          {
            heading: 'SYSTEM',
            items: [
              { id: 'bo_chat', label: 'Chat', icon: MessageCircle, roles: ['owner', 'admin', 'kasir'] },
              { id: 'bo_histori', label: 'Histori Program', icon: History, roles: ['owner', 'admin'] },
              { id: 'bo_log', label: 'Log File', icon: FileText, roles: ['owner', 'admin'] },
              { id: 'bo_database', label: 'Database', icon: Database, roles: ['owner', 'admin'] },
              { id: 'bo_tiket', label: 'Tiket Bantuan', icon: LifeBuoy, roles: ['owner', 'admin', 'kasir', 'gudang'] },
            ],
          },
        ],
      },
      {
        key: 'akuntan',
        title: 'Akuntan',
        icon: BookOpen,
        subgroups: [
          {
            heading: 'KAS & PERKIRAAN',
            items: [
              { id: 'akuntan_coa', label: 'Daftar Perkiraan', icon: Layers, roles: ['owner', 'admin'] },
              { id: 'akuntan_kas_masuk', label: 'Kas Masuk', icon: TrendingUp, roles: ['owner', 'admin'] },
              { id: 'akuntan_kas_keluar', label: 'Kas Keluar', icon: Receipt, roles: ['owner', 'admin'] },
              { id: 'akuntan_kas_transfer', label: 'Kas Transfer', icon: Repeat, roles: ['owner', 'admin'] },
            ],
          },
          {
            heading: 'DEPOSIT',
            items: [
              { id: 'akuntan_dep_pelanggan', label: 'Deposit Pelanggan', icon: Users, roles: ['owner', 'admin', 'kasir'] },
              { id: 'akuntan_dep_supplier', label: 'Deposit Ke Supplier', icon: Truck, roles: ['owner', 'admin'] },
              { id: 'akuntan_dep_saldo', label: 'Deposit Saldo', icon: Wallet, roles: ['owner', 'admin'] },
            ],
          },
          {
            heading: 'JURNAL & BUKU BESAR',
            items: [
              { id: 'akuntan_jurnal', label: 'Daftar Jurnal', icon: FileText, roles: ['owner', 'admin'] },
              { id: 'akuntan_buku_besar', label: 'Buku Besar', icon: BookOpen, roles: ['owner', 'admin'] },
              { id: 'akuntan_neraca_lajur', label: 'Neraca Lajur', icon: FileSpreadsheet, roles: ['owner', 'admin'] },
            ],
          },
          {
            heading: 'SALDO AWAL',
            items: [
              { id: 'akuntan_saldo_perkiraan', label: 'Saldo Awal Perkiraan', icon: Scale, roles: ['owner', 'admin'] },
              { id: 'akuntan_saldo_hutang', label: 'Saldo Awal Hutang', icon: CreditCard, roles: ['owner', 'admin'] },
              { id: 'akuntan_saldo_piutang', label: 'Saldo Awal Piutang', icon: Banknote, roles: ['owner', 'admin'] },
            ],
          },
          {
            heading: 'PENGATURAN & TUTUP BUKU',
            items: [
              { id: 'akuntan_setting_perkiraan', label: 'Setting Perkiraan', icon: Sliders, roles: ['owner', 'admin'] },
              { id: 'akuntan_setting_aruskas', label: 'Setting Arus Kas', icon: SlidersHorizontal, roles: ['owner', 'admin'] },
              { id: 'akuntan_kategori_aruskas', label: 'Kategori Arus Kas', icon: ClipboardList, roles: ['owner', 'admin'] },
              { id: 'akuntan_tutup_tahun', label: 'Proses Tutup Tahun', icon: Lock, roles: ['owner'] },
            ],
          },
        ],
      },
      {
        key: 'laporan',
        title: 'Laporan',
        icon: BarChart3,
        subgroups: [
          {
            heading: 'LAPORAN BISNIS',
            items: [
              { id: 'report_master', label: 'Master', icon: Layers, roles: ['owner', 'admin', 'gudang'] },
              { id: 'report_sales', label: 'Penjualan', icon: FileText, roles: ['owner', 'admin'] },
              { id: 'report_laba_kotor', label: 'Laba Kotor Jual', icon: TrendingUp, roles: ['owner', 'admin'] },
              { id: 'report_purchases', label: 'Pembelian', icon: ShoppingBag, roles: ['owner', 'admin', 'gudang'] },
              { id: 'report_persediaan', label: 'Persediaan', icon: Package, roles: ['owner', 'admin', 'gudang'] },
              { id: 'report_kas', label: 'Kas Masuk / Keluar / Transfer', icon: Wallet, roles: ['owner', 'admin'] },
              { id: 'report_hutang', label: 'Hutang', icon: CreditCard, roles: ['owner', 'admin'] },
              { id: 'report_piutang', label: 'Piutang', icon: Banknote, roles: ['owner', 'admin'] },
              { id: 'report_giro', label: 'Giro', icon: ArrowLeftRight, roles: ['owner', 'admin'] },
              { id: 'report_gadai', label: 'Gadai', icon: Briefcase, roles: ['owner', 'admin'] },
              { id: 'report_absensi', label: 'Absensi', icon: UserCheck, roles: ['owner', 'admin'] },
              { id: 'report_servis', label: 'Servis', icon: Wrench, roles: ['owner', 'admin'] },
              { id: 'report_stock', label: 'Stok', icon: Package, roles: ['owner', 'admin', 'gudang'] },
              { id: 'report_profit', label: 'Labarugi', icon: TrendingUp, roles: ['owner', 'admin'] },
              { id: 'report_pengeluaran', label: 'Pengeluaran', icon: Receipt, roles: ['owner', 'admin'] },
              { id: 'report_point', label: 'Point', icon: Gift, roles: ['owner', 'admin'] },
              { id: 'report_pajak', label: 'Pajak', icon: Percent, roles: ['owner', 'admin'] },
              { id: 'report_keuangan', label: 'Keuangan', icon: Scale, roles: ['owner', 'admin'] },
              { id: 'report_analisis', label: 'Analisis Bisnis', icon: BookOpen, roles: ['owner', 'admin'] },
            ],
          },
        ],
      },
      {
        key: 'settings',
        title: 'Settings',
        icon: Settings,
        subgroups: [
          {
            heading: 'PENGATURAN',
            items: [
              { id: 'settings_store', label: 'General & Desain', icon: HardDrive, roles: ['owner', 'admin'] },
              { id: 'settings_umum', label: 'Pengaturan Umum', icon: Sliders, roles: ['owner', 'admin'] },
              { id: 'settings_poin', label: 'Pengaturan Poin', icon: Gift, roles: ['owner', 'admin'] },
              { id: 'settings_printer', label: 'Pengaturan Printer', icon: Printer, roles: ['owner', 'admin'] },
              { id: 'settings_access', label: 'User & Akses', icon: ShieldCheck, roles: ['owner', 'admin'] },
              { id: 'settings_cabang', label: 'Cabang', icon: Building2, roles: ['owner', 'admin'] },
              { id: 'settings_wa', label: 'Notifikasi WA', icon: MessageCircle, roles: ['owner', 'admin'] },
              { id: 'settings_affiliasi', label: 'Portal Affiliasi', icon: HeadphonesIcon, roles: ['owner', 'admin'] },
            ],
          },
        ],
      },
    ],
    [lowStockCount],
  );

  // Auto-open group containing active menu
  useEffect(() => {
    const match = groups.find((g) => g.subgroups.some((sg) => sg.items.some((it) => it.id === active)));
    if (match) {
      setOpenGroups((prev) => (prev[match.key] ? prev : { ...prev, [match.key]: true }));
    }
  }, [active, groups]);

  const canSee = (item: MenuItem) => {
    if (role === 'owner') return true;
    if (permissions && permissions.length > 0) return permissions.includes(item.id);
    return item.roles.includes(role);
  };

  const handleNav = (id: NavSection) => {
    onSelect(id);
    onCloseMobile();
  };

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const roleLabels: Record<EmployeeRole, string> = {
    owner: 'Owner',
    admin: 'Admin',
    kasir: 'Kasir',
    gudang: 'Gudang',
  };

  const q = search.trim().toLowerCase();

  const content = (
    <div className="flex flex-col h-full bg-gradient-to-b from-white via-[#F9FBFF] to-[#EDF5FC]/70 border-r border-blue-200/80 w-[256px] shadow-[2px_0_16px_-10px_rgba(18,106,178,0.2)]">
      {/* Brand header: Deep Royal Blue RFD Store Banner + White Logo */}
      <div className="h-[62px] px-4 flex items-center justify-between bg-gradient-to-r from-[#0B4575] via-[#126AB2] to-[#197AD0] border-b-2 border-[#EC248C] shrink-0">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="text-left min-w-0 flex items-center gap-2.5"
        >
          <img
            src="/assets/rfd_store_white_tp.png"
            alt="RFD Store"
            className="h-7 w-auto object-contain shrink-0 rfd-logo-animated"
          />
          <div className="min-w-0 border-l border-white/25 pl-2">
            <div className="font-display text-[12.5px] leading-none font-extrabold tracking-tight text-white whitespace-nowrap">
              <span>RFD</span> <span className="text-[#FDD604]">Retail</span>
            </div>
            <div className="text-[9.5px] font-bold uppercase tracking-wider text-blue-100 mt-1 truncate">
              {activeBranchName || storeName || 'CABANG 1'}
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-white/80 hover:text-white rounded-md"
          aria-label="Tutup menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Menu Search Box */}
      <div className="px-3 pt-3 pb-2 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#126AB2] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            ref={searchRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari menu..."
            className="w-full h-8 pl-8 pr-12 text-xs bg-[#EDF5FC]/60 border border-blue-200/80 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#126AB2]/20 focus:border-[#126AB2]"
          />
          {search ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label="Bersihkan pencarian"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-semibold text-[#126AB2] bg-white border border-blue-200 rounded px-1 py-0.5 leading-none">
              Ctrl+K
            </span>
          )}
        </div>
      </div>

      {/* Scrollable Accordion Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-1">
        {!q && (
          <div className="space-y-1 pb-2.5 border-b border-blue-100 mb-2">
            <button
              type="button"
              onClick={() => handleNav('dashboard')}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-[12.5px] font-medium rounded-lg transition-colors ${
                active === 'dashboard'
                  ? 'bg-gradient-to-r from-[#EDF5FC] to-pink-50/70 text-[#0B4575] font-bold border-l-[3px] border-[#EC248C]'
                  : 'text-slate-700 hover:bg-[#EDF5FC]/60'
              }`}
            >
              <LayoutDashboard className={`w-4 h-4 shrink-0 ${active === 'dashboard' ? 'text-[#126AB2]' : 'text-slate-500'}`} />
              <span>Ringkasan Bisnis</span>
            </button>
            <button
              type="button"
              onClick={() => handleNav('pos')}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-[12.5px] font-bold rounded-xl transition-all shadow-xs ${
                active === 'pos'
                  ? 'bg-gradient-to-r from-[#0B4575] via-[#126AB2] to-[#EC248C] text-white ring-2 ring-[#FDD604]'
                  : 'bg-gradient-to-r from-[#126AB2] via-[#1973C4] to-[#EC248C] text-white hover:brightness-105'
              }`}
            >
              <ShoppingCart className="w-4 h-4 text-[#FDD604] shrink-0" />
              <span>+ Penjualan Baru (POS)</span>
            </button>
          </div>
        )}

        {groups.map((group) => {
          const GroupIcon = group.icon;
          const filteredSubgroups = group.subgroups
            .map((sg) => ({
              ...sg,
              items: sg.items.filter(
                (it) =>
                  canSee(it) &&
                  (!q ||
                    it.label.toLowerCase().includes(q) ||
                    group.title.toLowerCase().includes(q) ||
                    sg.heading.toLowerCase().includes(q)),
              ),
            }))
            .filter((sg) => sg.items.length > 0);

          if (filteredSubgroups.length === 0) return null;
          const isOpen = q ? true : openGroups[group.key];
          const hasActive = filteredSubgroups.some((sg) => sg.items.some((it) => it.id === active));

          return (
            <div key={group.key} className="pt-0.5">
              <button
                type="button"
                onClick={() => toggleGroup(group.key)}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 text-[12.5px] font-semibold rounded-lg transition-colors ${
                  hasActive && !isOpen ? 'bg-[#EDF5FC] text-[#126AB2]' : 'text-slate-800 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2">
                  <GroupIcon className={`w-4 h-4 ${hasActive ? 'text-[#126AB2]' : 'text-slate-400'}`} />
                  {group.title}
                </span>
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>

              {isOpen && (
                <div className="mt-1 ml-2 pl-2 border-l border-slate-100 space-y-2.5 pb-1.5">
                  {filteredSubgroups.map((sg) => (
                    <div key={sg.heading}>
                      <div className="px-2 pb-1 text-[9.5px] font-bold tracking-wider text-slate-400 uppercase">
                        {sg.heading}
                      </div>
                      <div className="space-y-0.5">
                        {sg.items.map((item) => {
                          const Icon = item.icon;
                          const isActive = active === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleNav(item.id)}
                              className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 text-[12px] rounded-md transition-colors ${
                                isActive
                                  ? 'bg-gradient-to-r from-[#EDF5FC] to-pink-50/75 text-[#0B4575] font-bold border-l-[3px] border-[#EC248C]'
                                  : 'text-slate-600 hover:bg-[#EDF5FC]/60 hover:text-[#0D4678] font-medium'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#EC248C]' : 'text-slate-400'}`} />
                                <span className="truncate">{item.label}</span>
                              </span>
                              {item.count ? (
                                <span className="text-[10px] font-num font-bold text-[#EC248C] bg-pink-50 border border-pink-200/70 px-1.5 py-0.5 rounded">
                                  {item.count}
                                </span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Operator Footer */}
      <div className="p-3 border-t border-blue-200/70 shrink-0 bg-gradient-to-r from-[#EDF5FC] to-pink-50/40">
        <div className="flex items-center gap-2.5">
          <img
            src={avatarUrl || '/src/assets/images/owner_avatar_1798224127452.jpg'}
            alt={operatorName}
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-full object-cover border-2 border-[#126AB2] shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[#0B4575] truncate">{operatorName}</div>
            <div className="text-[10.5px] font-semibold text-[#EC248C]">{roleLabels[role]}</div>
          </div>
          {onSwitchUser && (
            <button
              type="button"
              onClick={onSwitchUser}
              title="Ganti User / Operator"
              className="px-2 py-1 text-[10.5px] font-bold text-[#126AB2] bg-white border border-blue-200 rounded-md hover:bg-blue-50 transition-colors"
            >
              Ganti
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            title="Keluar akun"
            className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
            aria-label="Keluar akun"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0 no-print">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-900/40" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
