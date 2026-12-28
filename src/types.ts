export type EmployeeRole = 'owner' | 'admin' | 'kasir' | 'gudang';

export type NavSection =
  | 'dashboard'
  | 'pos'
  // MASTER - DATA UTAMA & OPERASIONAL
  | 'master_products'
  | 'master_customers'
  | 'master_customer_accounts'
  | 'master_suppliers'
  | 'master_accounts'
  | 'master_biaya'
  | 'master_lainnya'
  // Legacy master routes kept for compatibility
  | 'master_services'
  | 'master_categories'
  | 'master_salesreps'
  | 'master_branches'
  | 'master_employees'
  | 'master_barcode'
  // TRANSAKSI - UTAMA
  | 'tx_purchases'
  | 'tx_sales'
  | 'tx_so'
  | 'tx_trade_in'
  | 'tx_pengiriman'
  | 'tx_po'
  | 'tx_ppob'
  | 'tx_website'
  // TRANSAKSI - PERAKITAN & KONSINYASI
  | 'tx_perakitan_order'
  | 'tx_perakitan_proses'
  | 'tx_konsinyasi_masuk'
  | 'tx_konsinyasi_keluar'
  // TRANSAKSI - KEUANGAN
  | 'tx_bayar_hutang'
  | 'tx_terima_piutang'
  | 'tx_angsuran'
  | 'tx_debts'
  // TRANSAKSI - RETUR
  | 'tx_return_pembelian'
  | 'tx_terima_return'
  | 'tx_return_penjualan'
  | 'tx_returns'
  // TRANSAKSI - GIRO
  | 'tx_giro_in'
  | 'tx_giro_out'
  // TRANSAKSI - LAINNYA
  | 'tx_servis'
  | 'tx_brilink'
  | 'tx_gadai'
  | 'tx_kartu_member'
  // Legacy tx routes
  | 'tx_cashflow'
  | 'tx_transfers'
  | 'tx_stock'
  | 'tx_shifts'
  // BACK OFFICE - KEUANGAN
  | 'bo_pemasukan'
  | 'bo_pengeluaran'
  | 'bo_mutasi_kas'
  | 'bo_tabungan'
  | 'bo_voucher'
  // BACK OFFICE - KARYAWAN
  | 'bo_absensi'
  | 'bo_kasbon'
  | 'bo_selisih_kas'
  | 'bo_gaji'
  // BACK OFFICE - STOK
  | 'bo_mutasi_barang'
  | 'bo_koreksi_stok'
  | 'bo_pemakaian'
  | 'bo_arus_stok'
  | 'bo_item_inout'
  | 'bo_serial'
  | 'bo_perbaikan_saldo'
  // BACK OFFICE - ONLINE
  | 'bo_shopee'
  | 'bo_marketplace'
  // BACK OFFICE - POINT MEMBER
  | 'bo_tukar_point'
  | 'bo_transfer_point'
  | 'bo_reset_point'
  // BACK OFFICE - SYSTEM
  | 'bo_chat'
  | 'bo_histori'
  | 'bo_log'
  | 'bo_database'
  | 'bo_tiket'
  // LAPORAN (15 Categories + App 2 extensions)
  | 'report_sales'
  | 'report_purchases'
  | 'report_hutang'
  | 'report_piutang'
  | 'report_giro'
  | 'report_gadai'
  | 'report_absensi'
  | 'report_servis'
  | 'report_stock'
  | 'report_profit'
  | 'report_pengeluaran'
  | 'report_point'
  | 'report_pajak'
  | 'report_keuangan'
  | 'report_analisis'
  | 'report_master'
  | 'report_kas'
  | 'report_laba_kotor'
  | 'report_persediaan'
  // Legacy report routes kept mapped
  | 'report_cashier'
  | 'report_balance'
  | 'report_journal'
  | 'report_pareto'
  | 'report_cashflow'
  | 'report_debts'
  // AKUNTAN (16 Menu Akuntansi)
  | 'akuntan_coa'
  | 'akuntan_kas_masuk'
  | 'akuntan_kas_keluar'
  | 'akuntan_kas_transfer'
  | 'akuntan_dep_pelanggan'
  | 'akuntan_dep_supplier'
  | 'akuntan_dep_saldo'
  | 'akuntan_jurnal'
  | 'akuntan_buku_besar'
  | 'akuntan_neraca_lajur'
  | 'akuntan_saldo_perkiraan'
  | 'akuntan_saldo_hutang'
  | 'akuntan_saldo_piutang'
  | 'akuntan_setting_perkiraan'
  | 'akuntan_setting_aruskas'
  | 'akuntan_kategori_aruskas'
  | 'akuntan_tutup_tahun'
  // SETTINGS
  | 'settings_store'
  | 'settings_umum'
  | 'settings_poin'
  | 'settings_printer'
  | 'settings_access'
  | 'settings_cabang'
  | 'settings_wa'
  | 'settings_affiliasi'
  | 'settings_attendance';

export type ModuleKey =
  | 'biaya'
  | 'lainnya'
  | 'ppob'
  | 'website_order'
  | 'website_config'
  | 'angsuran'
  | 'giro_in'
  | 'giro_out'
  | 'servis'
  | 'brilink'
  | 'gadai'
  | 'tabungan'
  | 'voucher'
  | 'kasbon'
  | 'selisih_kas'
  | 'gaji'
  | 'mutasi_kas'
  | 'pemakaian'
  | 'marketplace'
  | 'point_tx'
  | 'tiket'
  | 'chat'
  | 'referral'
  | 'app_settings'
  | 'customer_account'
  | 'e_receipt'
  | 'promo_rule'
  | 'sales_order'
  | 'trade_in'
  | 'perakitan'
  | 'konsinyasi_in'
  | 'konsinyasi_out'
  | 'shipping'
  | 'serial_number'
  | 'price_history'
  | 'item_inout'
  | 'numbering_cfg';

export interface ModuleRecord {
  id: string;
  ownerId: string;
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActivityLog {
  id: string;
  ownerId: string;
  action: string;
  module: string;
  detail: string;
  userName: string;
  refNo?: string;
  loggedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreProfile {
  id: string;
  ownerId: string;
  name: string;
  tagline?: string;
  address?: string;
  phone?: string;
  receiptFooter?: string;
  taxEnabled: boolean;
  taxRate: number;
  pointsPerRupiah: number;
  paperSize: '58mm' | '80mm';
  demoSeeded?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Branch {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  address?: string;
  phone?: string;
  isMain: boolean;
  status: 'aktif' | 'nonaktif';
}

export interface Category {
  id: string;
  ownerId: string;
  name: string;
  description?: string;
}

export interface Unit {
  id: string;
  ownerId: string;
  name: string;
  shortName: string;
}

export interface ProductMultiUnit {
  unitName: string;
  conversion: number; // e.g., 1 Dus = 40 Pcs
  sellPrice: number;
  barcode?: string;
}

export interface Product {
  id: string;
  ownerId: string;
  sku: string;
  barcode?: string;
  name: string;
  categoryId?: string;
  categoryName?: string;
  unitName: string;
  purchasePrice: number;
  sellPrice: number;
  wholesalePrice?: number;
  wholesaleMinQty?: number;
  multiUnits?: ProductMultiUnit[];
  stock: number;
  minStock: number;
  branchId?: string;
  rackLocation?: string;
  imageUrl?: string;
  isService?: boolean;
  status: 'aktif' | 'nonaktif';
}

export interface Customer {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  phone?: string;
  address?: string;
  memberType: 'umum' | 'member' | 'grosir';
  discountPercent: number;
  points: number;
  receivableBalance: number;
}

export interface Supplier {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  phone?: string;
  address?: string;
  payableBalance: number;
}

export interface Employee {
  id: string;
  ownerId: string;
  name: string;
  username?: string;
  passwordHash?: string;
  role: EmployeeRole;
  phone?: string;
  pin?: string;
  branchId?: string;
  permissions?: string[];
  status: 'aktif' | 'nonaktif';
}

export interface SalesRep {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  phone?: string;
  commissionPercent: number;
  status: 'aktif' | 'nonaktif';
}

export interface PurchaseOrder {
  id: string;
  ownerId: string;
  poNo: string;
  branchId: string;
  supplierId?: string;
  supplierName: string;
  items: PurchaseItem[];
  subtotal: number;
  expectedDate?: string;
  status: 'draft' | 'dipesan' | 'diterima' | 'batal';
  note?: string;
  orderedAt: string;
}

export interface BranchTransfer {
  id: string;
  ownerId: string;
  transferNo: string;
  fromBranchId: string;
  fromBranchName: string;
  toBranchId: string;
  toBranchName: string;
  productId: string;
  productName: string;
  qty: number;
  unitName: string;
  status: 'dikirim' | 'diterima';
  note?: string;
  transferredAt: string;
}

export interface Attendance {
  id: string;
  ownerId: string;
  employeeId: string;
  employeeName: string;
  date: string;
  clockIn: string;
  clockOut?: string;
  status: 'hadir' | 'izin' | 'sakit' | 'terlambat';
  note?: string;
}

export interface CashAccount {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  type: 'kas' | 'bank' | 'ewallet' | 'biaya';
  balance: number;
}

export interface SaleItem {
  productId: string;
  sku: string;
  name: string;
  unitName: string;
  conversion: number;
  qty: number;
  baseQty: number;
  unitPrice: number;
  costPrice: number;
  discount: number;
  subtotal: number;
  isWholesale?: boolean;
  isService?: boolean;
}

export interface Sale {
  id: string;
  ownerId: string;
  invoiceNo: string;
  branchId: string;
  branchName?: string;
  customerId?: string;
  customerName: string;
  cashierName: string;
  salesRepId?: string;
  salesRepName?: string;
  commissionAmount?: number;
  items: SaleItem[];
  subtotal: number;
  discountTotal: number;
  taxAmount: number;
  grandTotal: number;
  costTotal: number;
  paidAmount: number;
  changeAmount: number;
  remainingAmount: number;
  paymentMethod: 'tunai' | 'transfer' | 'qris' | 'ewallet' | 'piutang';
  paymentStatus: 'lunas' | 'belum_lunas' | 'retur';
  dueDate?: string;
  pointsEarned?: number;
  pointsUsed?: number;
  note?: string;
  soldAt: string;
}

export interface PurchaseItem {
  productId: string;
  sku: string;
  name: string;
  unitName: string;
  qty: number;
  orderedQty?: number;
  costPrice: number;
  discountPct?: number;
  taxPct?: number;
  subtotal: number;
  serialNumbers?: string[];
}

export interface Purchase {
  id: string;
  ownerId: string;
  invoiceNo: string;
  branchId: string;
  deptCode?: string;
  poNo?: string;
  supplierId?: string;
  supplierName: string;
  items: PurchaseItem[];
  subtotal: number;
  discountPct?: number;
  discountTotal: number;
  ppnMode?: 'include' | 'exclude' | 'non';
  taxAmount?: number;
  otherFee?: number;
  dpPo?: number;
  depositUsed?: number;
  grandTotal: number;
  paidAmount: number;
  remainingAmount: number;
  paymentMethod: 'tunai' | 'transfer' | 'hutang';
  paymentStatus: 'lunas' | 'belum_lunas' | 'retur';
  dueDate?: string;
  note?: string;
  purchasedAt: string;
}

export interface ReturnItem {
  productId: string;
  name: string;
  unitName: string;
  qty: number;
  price: number;
  subtotal: number;
}

export interface ReturnRecord {
  id: string;
  ownerId: string;
  returnNo: string;
  returnType: 'penjualan' | 'pembelian';
  refInvoiceNo?: string;
  refId?: string;
  partnerName: string;
  branchId: string;
  items: ReturnItem[];
  totalAmount: number;
  reason?: string;
  refundMethod: 'tunai' | 'transfer' | 'potong_saldo';
  returnedAt: string;
}

export interface CashFlow {
  id: string;
  ownerId: string;
  refNo: string;
  flowType: 'masuk' | 'keluar';
  accountId?: string;
  accountName: string;
  category: string;
  amount: number;
  description?: string;
  branchId: string;
  transactedAt: string;
}

export interface DebtPayment {
  id: string;
  ownerId: string;
  refNo: string;
  debtType: 'piutang' | 'hutang';
  refDocId: string;
  refInvoiceNo?: string;
  partnerId?: string;
  partnerName: string;
  amount: number;
  paymentMethod: 'tunai' | 'transfer' | 'qris';
  note?: string;
  paidAt: string;
}

export interface StockMovement {
  id: string;
  ownerId: string;
  refNo: string;
  movementType: 'masuk' | 'keluar' | 'opname' | 'pemakaian' | 'retur';
  productId: string;
  productName: string;
  branchId: string;
  qtyChange: number;
  stockBefore: number;
  stockAfter: number;
  reason?: string;
  operatorName?: string;
  movedAt: string;
}

export interface CashierShift {
  id: string;
  ownerId: string;
  cashierName: string;
  branchId: string;
  openedAt: string;
  closedAt?: string;
  openingCash: number;
  cashSales: number;
  nonCashSales: number;
  cashIn: number;
  cashOut: number;
  expectedCash: number;
  actualCash?: number;
  difference?: number;
  status: 'buka' | 'tutup';
  note?: string;
}

export interface HeldCart {
  id: string;
  label: string;
  savedAt: string;
  customerId: string;
  items: SaleItem[];
  discountValue: number;
  discountMode: 'rp' | 'pct';
  note: string;
}
