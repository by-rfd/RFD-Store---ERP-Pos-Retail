import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Barcode,
  CheckCircle2,
  Clock,
  CornerUpLeft,
  FileText,
  Info,
  Pencil,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Save,
  Search,
  ShoppingBag,
  Trash2,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  clampStr,
  downloadCsv,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRupiah,
  generateInvoiceNo,
  todayDateInput,
} from '../lib/format';
import { printElement } from '../lib/printUtils';
import type {
  Branch,
  CashAccount,
  CashFlow,
  CashierShift,
  Customer,
  DebtPayment,
  ModuleKey,
  NavSection,
  Product,
  Purchase,
  PurchaseItem,
  PurchaseOrder,
  ReturnRecord,
  Sale,
  StockMovement,
  StoreProfile,
  Supplier,
} from '../types';
import { DataToolbar } from './DataToolbar';

function isOverdue(dueDate?: string): boolean {
  if (!dueDate) return false;
  return dueDate < todayDateInput();
}

/* ------------------- Riwayat Penjualan (Video 01:01) ------------------- */
export function SalesHistoryView({
  sales,
  products = [],
  onViewReceipt,
  onQuickReturn,
  onPayCommission,
}: {
  sales: Sale[];
  products?: Product[];
  onViewReceipt: (sale: Sale) => void;
  onQuickReturn: (sale: Sale) => void;
  onPayCommission?: (sale: Sale) => Promise<void>;
}) {
  const [innerTab, setInnerTab] = useState<'list' | 'price_history' | 'commission'>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'lunas' | 'belum_lunas' | 'retur'>('all');
  const [sortBy, setSortBy] = useState('newest');
  const [selectedId, setSelectedId] = useState('');
  const [pinnedId, setPinnedId] = useState('');
  const [paidCommIds, setPaidCommIds] = useState<string[]>([]);

  const stats = useMemo(() => {
    const validSales = sales.filter((s) => s.paymentStatus !== 'retur');
    const totalSales = validSales.reduce((a, b) => a + b.grandTotal, 0);
    const totalPaid = validSales.reduce((a, b) => a + (b.paidAmount || 0), 0);
    const totalProfit = validSales.reduce((a, b) => a + (b.grandTotal - (b.costTotal || 0)), 0);
    const totalPiutang = sales.filter((s) => s.paymentStatus === 'belum_lunas').reduce((a, b) => a + (b.remainingAmount || 0), 0);
    const piutangCount = sales.filter((s) => s.paymentStatus === 'belum_lunas' && s.remainingAmount > 0).length;
    return { totalSales, totalPaid, totalProfit, totalPiutang, piutangCount, totalCount: sales.length };
  }, [sales]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = sales.filter((s) => {
      if (statusFilter !== 'all' && s.paymentStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        s.invoiceNo.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.cashierName.toLowerCase().includes(q) ||
        s.paymentMethod.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (pinnedId) {
        if (a.id === pinnedId) return -1;
        if (b.id === pinnedId) return 1;
      }
      if (sortBy === 'highest') return b.grandTotal - a.grandTotal;
      if (sortBy === 'lowest') return a.grandTotal - b.grandTotal;
      if (sortBy === 'customer') return a.customerName.localeCompare(b.customerName);
      return (b.soldAt || '').localeCompare(a.soldAt || '');
    });
  }, [sales, statusFilter, search, sortBy, pinnedId]);

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari no. nota, pelanggan, kasir..."
          pinned={Boolean(pinnedId && pinnedId === selectedId)}
          onTogglePin={() => setPinnedId((prev) => (prev === selectedId ? '' : selectedId))}
          filterActive={statusFilter !== 'all'}
          onToggleFilter={() =>
            setStatusFilter((prev) =>
              prev === 'all' ? 'lunas' : prev === 'lunas' ? 'belum_lunas' : prev === 'belum_lunas' ? 'retur' : 'all',
            )
          }
          sortOptions={[
            { key: 'newest', label: 'Terbaru' },
            { key: 'highest', label: 'Nominal Tertinggi' },
            { key: 'lowest', label: 'Nominal Terendah' },
            { key: 'customer', label: 'Pelanggan (A-Z)' },
          ]}
          sortBy={sortBy}
          onSortChange={setSortBy}
          onExportExcel={() =>
            downloadCsv(
              'riwayat-penjualan-rfd-store.csv',
              ['No Nota', 'Tanggal', 'Pelanggan', 'Kasir', 'Metode', 'Status', 'Subtotal', 'Diskon', 'PPN', 'Total', 'Dibayar', 'Sisa Piutang', 'Jatuh Tempo'],
              filtered.map((s) => [s.invoiceNo, s.soldAt, s.customerName, s.cashierName, s.paymentMethod, s.paymentStatus, s.subtotal, s.discountTotal, s.taxAmount, s.grandTotal, s.paidAmount, s.remainingAmount, s.dueDate || '']),
            )
          }
        />

        {/* Icon-badge KPI strip matching video 01:01 */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className="flex items-center gap-2.5 px-3.5 py-3 text-left hover:bg-blue-50/40 transition-colors"
          >
            <span className="w-8 h-8 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] font-medium text-slate-500">Total Penjualan</div>
              <div className="text-sm font-bold text-[#126AB2] tabular-nums truncate">{formatRupiah(stats.totalSales)}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('lunas')}
            className="flex items-center gap-2.5 px-3.5 py-3 text-left hover:bg-emerald-50/40 transition-colors"
          >
            <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] font-medium text-slate-500">Sudah Bayar</div>
              <div className="text-sm font-bold text-emerald-600 tabular-nums truncate">{formatRupiah(stats.totalPaid)}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className="flex items-center gap-2.5 px-3.5 py-3 text-left hover:bg-indigo-50/40 transition-colors"
          >
            <span className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] font-medium text-slate-500">Total Laba</div>
              <div className="text-sm font-bold text-indigo-600 tabular-nums truncate">{formatRupiah(stats.totalProfit)}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('belum_lunas')}
            className="flex items-center gap-2.5 px-3.5 py-3 text-left hover:bg-amber-50/40 transition-colors"
          >
            <span className="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] font-medium text-slate-500">Belum Lunas ({stats.piutangCount})</div>
              <div className="text-sm font-bold text-amber-600 tabular-nums truncate">{formatRupiah(stats.totalPiutang)}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className="flex items-center gap-2.5 px-3.5 py-3 text-left hover:bg-slate-50 transition-colors"
          >
            <span className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] font-medium text-slate-500">Total Transaksi</div>
              <div className="text-sm font-bold text-slate-900 tabular-nums">{formatNumber(stats.totalCount)} nota</div>
            </div>
          </button>
        </div>

        <div className="px-3.5 py-2 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-0.5 bg-blue-100/70 rounded-lg">
              <button
                type="button"
                onClick={() => setInnerTab('list')}
                className={`px-3 py-1 text-xs font-bold rounded-md whitespace-nowrap ${
                  innerTab === 'list' ? 'bg-[#126AB2] text-white shadow-sm' : 'text-[#126AB2]'
                }`}
              >
                Daftar Penjualan
              </button>
              <button
                type="button"
                onClick={() => setInnerTab('price_history')}
                className={`px-3 py-1 text-xs font-bold rounded-md whitespace-nowrap ${
                  innerTab === 'price_history' ? 'bg-[#126AB2] text-white shadow-sm' : 'text-[#126AB2]'
                }`}
              >
                History Harga Jual
              </button>
              <button
                type="button"
                onClick={() => setInnerTab('commission')}
                className={`px-3 py-1 text-xs font-bold rounded-md whitespace-nowrap ${
                  innerTab === 'commission' ? 'bg-[#126AB2] text-white shadow-sm' : 'text-[#126AB2]'
                }`}
              >
                Komisi Sales
              </button>
            </div>

            {innerTab === 'list' && (
              <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
                {([['all', 'Semua'], ['lunas', 'Lunas'], ['belum_lunas', 'Piutang'], ['retur', 'Retur']] as const).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setStatusFilter(k)}
                    className={`px-3 py-1 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
                      statusFilter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            )}
          </div>
          <span className="text-xs text-slate-500 tabular-nums font-medium">{filtered.length} transaksi</span>
        </div>

        <div className="overflow-x-auto">
          {innerTab === 'price_history' ? (
            <table className="w-full text-left text-[12px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
                <tr>
                  <th className="px-3.5 py-2.5">Tanggal / Nota</th>
                  <th className="px-3.5 py-2.5">Barang</th>
                  <th className="px-3.5 py-2.5">Pelanggan</th>
                  <th className="px-3.5 py-2.5 text-right">Qty</th>
                  <th className="px-3.5 py-2.5 text-right">Harga Jual</th>
                  <th className="px-3.5 py-2.5 text-right">Master Harga</th>
                  <th className="px-3.5 py-2.5 text-right">Selisih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.flatMap((s) =>
                  s.items
                    .filter((it) => {
                      const q = search.trim().toLowerCase();
                      return !q || it.name.toLowerCase().includes(q) || s.invoiceNo.toLowerCase().includes(q) || s.customerName.toLowerCase().includes(q);
                    })
                    .map((it, idx) => {
                      const prod = products.find((p) => p.id === it.productId);
                      const masterSell = prod?.sellPrice ?? it.unitPrice;
                      const diff = it.unitPrice - masterSell;
                      return (
                        <tr key={`${s.id}-${idx}`} className="hover:bg-slate-50">
                          <td className="px-3.5 py-2">
                            <div className="font-mono text-xs font-bold text-[#126AB2]">{s.invoiceNo}</div>
                            <div className="text-[10.5px] text-slate-500">{formatDateTime(s.soldAt)}</div>
                          </td>
                          <td className="px-3.5 py-2 font-semibold text-slate-900">{it.name}</td>
                          <td className="px-3.5 py-2 text-slate-600">{s.customerName}</td>
                          <td className="px-3.5 py-2 text-right font-mono">{it.qty} {it.unitName}</td>
                          <td className="px-3.5 py-2 text-right font-mono font-bold">{formatRupiah(it.unitPrice)}</td>
                          <td className="px-3.5 py-2 text-right font-mono text-slate-500">{formatRupiah(masterSell)}</td>
                          <td className={`px-3.5 py-2 text-right font-mono font-bold ${diff > 0 ? 'text-emerald-600' : diff < 0 ? 'text-red-600' : 'text-slate-400'}`}>
                            {diff === 0 ? 'Sesuai' : `${diff > 0 ? '+' : ''}${formatRupiah(diff)}`}
                          </td>
                        </tr>
                      );
                    }),
                )}
              </tbody>
            </table>
          ) : innerTab === 'commission' ? (
            <table className="w-full text-left text-[12px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
                <tr>
                  <th className="px-3.5 py-2.5">No. Nota / Tanggal</th>
                  <th className="px-3.5 py-2.5">Salesman</th>
                  <th className="px-3.5 py-2.5">Pelanggan</th>
                  <th className="px-3.5 py-2.5 text-right">Omzet Nota</th>
                  <th className="px-3.5 py-2.5 text-right">Komisi</th>
                  <th className="px-3.5 py-2.5 text-right">Status Pembayaran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.filter((s) => (s.commissionAmount || 0) > 0 || s.salesRepName).length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-12 text-center text-xs text-slate-400">Belum ada penjualan dengan Salesman &amp; komisi.</td></tr>
                ) : (
                  sales
                    .filter((s) => (s.commissionAmount || 0) > 0 || s.salesRepName)
                    .map((s) => {
                      const isSettled = paidCommIds.includes(s.id);
                      return (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="px-3.5 py-2.5">
                            <div className="font-mono font-bold text-[#126AB2]">{s.invoiceNo}</div>
                            <div className="text-[10.5px] text-slate-500">{formatDateTime(s.soldAt)}</div>
                          </td>
                          <td className="px-3.5 py-2.5 font-semibold text-slate-900">{s.salesRepName || '-'}</td>
                          <td className="px-3.5 py-2.5 text-slate-600">{s.customerName}</td>
                          <td className="px-3.5 py-2.5 text-right font-mono">{formatRupiah(s.grandTotal)}</td>
                          <td className="px-3.5 py-2.5 text-right font-mono font-bold text-emerald-700">{formatRupiah(s.commissionAmount || 0)}</td>
                          <td className="px-3.5 py-2.5 text-right">
                            {isSettled ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">Dibayar</span>
                            ) : onPayCommission ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onPayCommission(s);
                                  setPaidCommIds((p) => [...p, s.id]);
                                }}
                                className="px-2.5 py-1 rounded bg-[#126AB2] text-white text-[10.5px] font-semibold hover:bg-[#0E5590]"
                              >
                                Bayar Komisi
                              </button>
                            ) : (
                              <span className="text-[10.5px] text-amber-700 font-semibold">Terhitung</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                )}
              </tbody>
            </table>
          ) : (
          <table className="w-full text-left text-[12px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5">No. Nota / Waktu</th>
                <th className="px-3.5 py-2.5">Pelanggan</th>
                <th className="px-3.5 py-2.5">Kasir / Metode</th>
                <th className="px-3.5 py-2.5 text-right">Total</th>
                <th className="px-3.5 py-2.5 text-right">Sisa Piutang</th>
                <th className="px-3.5 py-2.5">Jatuh Tempo</th>
                <th className="px-3.5 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-xs text-slate-400">Belum ada data penjualan yang sesuai.</td></tr>
              ) : (
                filtered.map((s) => {
                  const isSelected = selectedId === s.id;
                  const isPinned = pinnedId === s.id;
                  return (
                    <tr
                      key={s.id}
                      onClick={() => setSelectedId(s.id)}
                      className={`cursor-pointer transition-colors ${isSelected ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}
                    >
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            s.paymentStatus === 'lunas'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : s.paymentStatus === 'retur'
                              ? 'bg-red-50 text-red-600 border border-red-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {s.paymentStatus === 'lunas' ? 'Lunas' : s.paymentStatus === 'retur' ? 'Retur' : 'Piutang'}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-mono text-xs font-bold text-[#126AB2] flex items-center gap-1">
                          {isPinned && <span className="w-1.5 h-1.5 rounded-full bg-[#126AB2]" />}
                          {s.invoiceNo}
                        </div>
                        <div className="text-[10.5px] text-slate-500">{formatDateTime(s.soldAt)}</div>
                      </td>
                      <td className="px-3.5 py-2.5 font-semibold text-slate-900">{s.customerName}</td>
                      <td className="px-3.5 py-2.5">
                        <div className="text-slate-700">{s.cashierName}</div>
                        <div className="uppercase text-[10px] font-bold text-slate-400">{s.paymentMethod}</div>
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-bold text-slate-900">{formatRupiah(s.grandTotal)}</td>
                      <td className={`px-3.5 py-2.5 text-right font-mono tabular-nums font-semibold ${s.remainingAmount > 0 ? 'text-amber-700' : 'text-slate-400'}`}>
                        {s.remainingAmount > 0 ? formatRupiah(s.remainingAmount) : '-'}
                      </td>
                      <td className={`px-3.5 py-2.5 font-mono text-[11px] whitespace-nowrap ${s.remainingAmount > 0 && isOverdue(s.dueDate) ? 'text-red-600 font-bold' : 'text-slate-500'}`}>
                        {s.dueDate ? formatDate(s.dueDate) : '-'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onViewReceipt(s)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold text-[#126AB2] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md"
                            title="Lihat Invoice / Cetak Ulang"
                          >
                            <Printer className="w-3 h-3" /> Invoice
                          </button>
                          {s.paymentStatus !== 'retur' && (
                            <button
                              type="button"
                              onClick={() => onQuickReturn(s)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold text-red-600 bg-white border border-slate-200 hover:border-red-200 hover:bg-red-50 rounded-md"
                              title="Retur penjualan"
                            >
                              <RotateCcw className="w-3 h-3" /> Retur
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------- Pembelian Stok (Screenshot 5 + Daftar Pembelian) ------------------- */
export function PurchasesView({
  purchases,
  purchaseOrders = [],
  products,
  suppliers,
  branches = [],
  activeBranchId,
  operatorName = 'ADMIN',
  store,
  onCreatePurchase,
  onUpdateProduct,
  onSaveModule,
  onNavigate,
}: {
  purchases: Purchase[];
  purchaseOrders?: PurchaseOrder[];
  products: Product[];
  suppliers: Supplier[];
  branches?: Branch[];
  activeBranchId: string;
  operatorName?: string;
  store?: StoreProfile | null;
  onCreatePurchase: (params: {
    purchase: Omit<Purchase, 'id' | 'ownerId'>;
    supplier?: Supplier;
    poId?: string;
  }) => Promise<Purchase | void>;
  onUpdateProduct?: (productId: string, payload: Record<string, unknown>) => Promise<void>;
  onSaveModule?: (data: {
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
  }) => Promise<void>;
  onNavigate?: (section: NavSection) => void;
}) {
  const [innerTab, setInnerTab] = useState<'list' | 'price_history'>('list');
  const [entryMode, setEntryMode] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'lunas' | 'belum_lunas' | 'terlambat'>('all');
  const [sortBy, setSortBy] = useState('newest');
  const [selectedId, setSelectedId] = useState('');
  const [pinnedId, setPinnedId] = useState('');

  // Screenshot 5 Entry Form State
  const [txNo, setTxNo] = useState('Auto');
  const [txDate, setTxDate] = useState(todayDateInput());
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [linkedPoId, setLinkedPoId] = useState('');
  const [poNoInput, setPoNoInput] = useState('');
  const [entryBranchId, setEntryBranchId] = useState(activeBranchId || branches[0]?.id || 'pusat');
  const [ppnMode, setPpnMode] = useState<'include' | 'exclude' | 'non'>('include');
  const [headerNote, setHeaderNote] = useState('');
  const [footerNote, setFooterNote] = useState('');
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [selectedRowIdx, setSelectedRowIdx] = useState<number>(-1);
  const [bottomTab, setBottomTab] = useState<'rincian' | 'potongan'>('rincian');

  // Quick Add Row state
  const [quickProdQuery, setQuickProdQuery] = useState('');
  const [quickQty, setQuickQty] = useState('1');

  // Financial Summary state
  const [discountPct, setDiscountPct] = useState('0');
  const [discountExtraRp, setDiscountExtraRp] = useState('0');
  const [taxRatePct, setTaxRatePct] = useState(() => String(store?.taxRate || 11));
  const [otherFee, setOtherFee] = useState('0');
  const [dpPo, setDpPo] = useState('0');
  const [depositUsed, setDepositUsed] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<'tunai' | 'transfer' | 'hutang'>('tunai');
  const [paidInput, setPaidInput] = useState('0');
  const [dueDate, setDueDate] = useState(todayDateInput());
  const [saving, setSaving] = useState(false);
  const [lastSavedPurchase, setLastSavedPurchase] = useState<Purchase | null>(null);
  const [previewPrintPurchase, setPreviewPrintPurchase] = useState<Purchase | null>(null);

  // Sub-modals inside Purchase Entry
  const [supplierPickerOpen, setSupplierPickerOpen] = useState(false);
  const [poPickerOpen, setPoPickerOpen] = useState(false);
  const [itemPickerOpen, setItemPickerOpen] = useState(false);
  const [itemPickerQ, setItemPickerQ] = useState('');
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [detailModalIdx, setDetailModalIdx] = useState<number | null>(null);
  const [serialModalIdx, setSerialModalIdx] = useState<number | null>(null);
  const [serialDraft, setSerialDraft] = useState('');
  const [sellPriceModalIdx, setSellPriceModalIdx] = useState<number | null>(null);
  const [newSellPrice, setNewSellPrice] = useState('');
  const [newWholesalePrice, setNewWholesalePrice] = useState('');
  const [liveClock, setLiveClock] = useState(() => new Date());

  const fakturPrintRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!entryMode) return;
    const t = window.setInterval(() => setLiveClock(new Date()), 1000);
    return () => window.clearInterval(t);
  }, [entryMode]);

  const activeBranchObj = useMemo(
    () => branches.find((b) => b.id === entryBranchId) || branches[0] || { id: 'pusat', code: 'UTM', name: 'Cabang Pusat' },
    [branches, entryBranchId],
  );

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId),
    [suppliers, supplierId],
  );

  // Calculations
  const calc = useMemo(() => {
    const subtotal = items.reduce((a, b) => a + b.subtotal, 0);
    const pctNum = Math.max(0, Math.min(100, Number(discountPct) || 0));
    const discPctRp = Math.round((subtotal * pctNum) / 100);
    const discExtra = Math.max(0, Number(discountExtraRp) || 0);
    const discountTotal = discPctRp + discExtra;
    const dpp = Math.max(0, subtotal - discountTotal);
    const rate = Math.max(0, Number(taxRatePct) || 0);
    const itemTaxSum = items.reduce((acc, it) => acc + Math.round((it.subtotal * (it.taxPct || 0)) / 100), 0);
    const taxAmount =
      ppnMode === 'non'
        ? 0
        : itemTaxSum > 0
          ? itemTaxSum
          : ppnMode === 'exclude'
            ? Math.round((dpp * rate) / 100)
            : Math.round(dpp - dpp / (1 + rate / 100));
    const otherFeeNum = Math.max(0, Number(otherFee) || 0);
    const grandTotal =
      ppnMode === 'exclude'
        ? Math.max(0, dpp + taxAmount + otherFeeNum)
        : Math.max(0, dpp + otherFeeNum);
    const dpPoNum = Math.max(0, Number(dpPo) || 0);
    const depositNum = Math.max(0, Number(depositUsed) || 0);
    const netAfterPrepay = Math.max(0, grandTotal - dpPoNum - depositNum);
    const tunaiDp = paymentMethod === 'hutang' ? Math.max(0, Number(paidInput) || 0) : netAfterPrepay;
    const kredit = Math.max(0, netAfterPrepay - tunaiDp);
    return {
      subtotal,
      pctNum,
      discPctRp,
      discExtra,
      discountTotal,
      taxAmount,
      otherFeeNum,
      grandTotal,
      dpPoNum,
      depositNum,
      tunaiDp,
      kredit,
    };
  }, [items, discountPct, discountExtraRp, taxRatePct, ppnMode, otherFee, dpPo, depositUsed, paymentMethod, paidInput]);

  useEffect(() => {
    if (paymentMethod !== 'hutang') {
      const dueNow = Math.max(0, calc.grandTotal - calc.dpPoNum - calc.depositNum);
      setPaidInput(String(dueNow));
    }
  }, [paymentMethod, calc.grandTotal, calc.dpPoNum, calc.depositNum]);

  const stats = useMemo(() => {
    const totalPembelian = purchases.reduce((a, b) => a + b.grandTotal, 0);
    const sudahBayar = purchases.reduce((a, b) => a + (b.paidAmount || 0), 0);
    const belumBayar = purchases.filter((p) => p.paymentStatus === 'belum_lunas').reduce((a, b) => a + (b.remainingAmount || 0), 0);
    const terlambatCount = purchases.filter((p) => p.paymentStatus === 'belum_lunas' && p.remainingAmount > 0 && isOverdue(p.dueDate)).length;
    const uniqueSuppliers = new Set(purchases.map((p) => p.supplierName)).size;
    return { totalPembelian, sudahBayar, belumBayar, terlambatCount, uniqueSuppliers };
  }, [purchases]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = purchases.filter((p) => {
      if (statusFilter === 'lunas' && p.paymentStatus !== 'lunas') return false;
      if (statusFilter === 'belum_lunas' && !(p.paymentStatus === 'belum_lunas' && p.remainingAmount > 0)) return false;
      if (statusFilter === 'terlambat' && !(p.paymentStatus === 'belum_lunas' && p.remainingAmount > 0 && isOverdue(p.dueDate))) return false;
      if (!q) return true;
      return (
        p.invoiceNo.toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q) ||
        (p.note || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (pinnedId) {
        if (a.id === pinnedId) return -1;
        if (b.id === pinnedId) return 1;
      }
      if (sortBy === 'highest') return b.grandTotal - a.grandTotal;
      if (sortBy === 'lowest') return a.grandTotal - b.grandTotal;
      if (sortBy === 'supplier') return a.supplierName.localeCompare(b.supplierName);
      return (b.purchasedAt || '').localeCompare(a.purchasedAt || '');
    });
  }, [purchases, statusFilter, search, sortBy, pinnedId]);

  const resetEntryForm = () => {
    setTxNo('Auto');
    setTxDate(todayDateInput());
    setSupplierId(suppliers[0]?.id || '');
    setLinkedPoId('');
    setPoNoInput('');
    setEntryBranchId(activeBranchId || branches[0]?.id || 'pusat');
    setPpnMode('include');
    setHeaderNote('');
    setFooterNote('');
    setItems([]);
    setSelectedRowIdx(-1);
    setDiscountPct('0');
    setDiscountExtraRp('0');
    setOtherFee('0');
    setDpPo('0');
    setDepositUsed('0');
    setPaymentMethod('tunai');
    setPaidInput('0');
    setDueDate(todayDateInput());
    setLastSavedPurchase(null);
  };

  const addProductRow = (p: Product, qtyCount = 1) => {
    const qty = Math.max(1, qtyCount);
    const cost = Math.max(0, p.purchasePrice || 0);
    setItems((prev) => {
      const next = [
        ...prev,
        {
          productId: p.id,
          sku: p.sku,
          name: p.name,
          unitName: p.unitName,
          orderedQty: 0,
          qty,
          costPrice: cost,
          discountPct: 0,
          taxPct: 0,
          subtotal: qty * cost,
          serialNumbers: [],
        },
      ];
      setSelectedRowIdx(next.length - 1);
      return next;
    });
  };

  const updateRowField = (idx: number, patch: Partial<PurchaseItem>) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const merged = { ...row, ...patch };
        const gross = Math.max(0, merged.qty) * Math.max(0, merged.costPrice);
        const pot = Math.max(0, Math.min(100, merged.discountPct || 0));
        const net = Math.round(gross * (1 - pot / 100));
        return { ...merged, subtotal: net };
      }),
    );
  };

  const handleLoadPo = (po: PurchaseOrder) => {
    setLinkedPoId(po.id);
    setPoNoInput(po.poNo);
    if (po.supplierId) setSupplierId(po.supplierId);
    setEntryBranchId(po.branchId || activeBranchId);
    setHeaderNote(po.note ? `PO ${po.poNo}: ${po.note}` : `Dari PO ${po.poNo}`);
    setItems(
      po.items.map((it) => ({
        ...it,
        orderedQty: it.qty,
        discountPct: it.discountPct || 0,
        taxPct: it.taxPct || 0,
      })),
    );
    setSelectedRowIdx(po.items.length > 0 ? 0 : -1);
    setPoPickerOpen(false);
  };

  const handleQuickAddEnter = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickProdQuery.trim().toLowerCase();
    if (!q) {
      setItemPickerQ('');
      setItemPickerOpen(true);
      return;
    }
    const qty = Math.max(1, Number(quickQty) || 1);
    const matched =
      products.find((p) => (p.barcode || '').toLowerCase() === q || p.sku.toLowerCase() === q) ||
      products.find((p) => p.name.toLowerCase().includes(q));
    if (matched) {
      addProductRow(matched, qty);
      setQuickProdQuery('');
      setQuickQty('1');
    } else {
      setItemPickerQ(quickProdQuery);
      setItemPickerOpen(true);
    }
  };

  const handleSaveEntry = async () => {
    if (items.length === 0 || saving) return;
    setSaving(true);
    try {
      const sup = suppliers.find((s) => s.id === supplierId);
      const finalInv = txNo.trim() && txNo.trim().toLowerCase() !== 'auto' ? txNo.trim() : generateInvoiceNo('PB');
      const totalPaid = calc.tunaiDp + calc.dpPoNum + calc.depositNum;
      const effectivePaid = Math.min(calc.grandTotal, totalPaid);
      const remainingAmount = Math.max(0, calc.grandTotal - effectivePaid);
      const combinedNote = [headerNote.trim(), footerNote.trim()].filter(Boolean).join(' · ');

      const payload: Omit<Purchase, 'id' | 'ownerId'> = {
        invoiceNo: finalInv,
        branchId: entryBranchId || activeBranchId || 'cab-utama',
        deptCode: activeBranchObj.code || 'UTM',
        poNo: poNoInput.trim(),
        supplierId: sup?.id || '',
        supplierName: sup?.name || 'Supplier Umum',
        items,
        subtotal: calc.subtotal,
        discountPct: calc.pctNum,
        discountTotal: calc.discountTotal,
        ppnMode,
        taxAmount: calc.taxAmount,
        otherFee: calc.otherFeeNum,
        dpPo: calc.dpPoNum,
        depositUsed: calc.depositNum,
        grandTotal: calc.grandTotal,
        paidAmount: effectivePaid,
        remainingAmount,
        paymentMethod: remainingAmount > 0 ? 'hutang' : paymentMethod,
        paymentStatus: remainingAmount > 0 ? 'belum_lunas' : 'lunas',
        dueDate: remainingAmount > 0 ? dueDate : '',
        note: combinedNote,
        purchasedAt: `${txDate || todayDateInput()}T${new Date().toISOString().slice(11)}`,
      };

      const saved = await onCreatePurchase({
        purchase: payload,
        supplier: sup,
        poId: linkedPoId || undefined,
      });

      // Persist serial numbers if any item has them
      if (onSaveModule) {
        for (const it of items) {
          if (it.serialNumbers && it.serialNumbers.length > 0) {
            await onSaveModule({
              module: 'serial_number',
              code: `SN-${finalInv}`,
              title: `${it.name} (${it.serialNumbers.join(', ')})`,
              partnerName: sup?.name || 'Supplier',
              status: 'tersedia',
              amount: it.costPrice,
              date: new Date().toISOString(),
              branchId: entryBranchId,
              note: `Masuk dari faktur ${finalInv}: ${it.serialNumbers.join(', ')}`,
            });
          }
        }
      }

      const finalPurchase: Purchase = saved || {
        ...payload,
        id: `preview-${Date.now()}`,
        ownerId: '',
      };
      setTxNo(finalInv);
      setLastSavedPurchase(finalPurchase);
      setPreviewPrintPurchase(finalPurchase);
    } finally {
      setSaving(false);
    }
  };

  const buildCurrentDraftPurchase = (): Purchase => {
    if (lastSavedPurchase) return lastSavedPurchase;
    const totalPaid = calc.tunaiDp + calc.dpPoNum + calc.depositNum;
    const effectivePaid = Math.min(calc.grandTotal, totalPaid);
    const remainingAmount = Math.max(0, calc.grandTotal - effectivePaid);
    return {
      id: 'draft',
      ownerId: '',
      invoiceNo: txNo === 'Auto' ? 'DRAFT-PB' : txNo,
      branchId: entryBranchId,
      deptCode: activeBranchObj.code,
      poNo: poNoInput,
      supplierId,
      supplierName: selectedSupplier?.name || 'Supplier Umum',
      items,
      subtotal: calc.subtotal,
      discountPct: calc.pctNum,
      discountTotal: calc.discountTotal,
      ppnMode,
      taxAmount: calc.taxAmount,
      otherFee: calc.otherFeeNum,
      dpPo: calc.dpPoNum,
      depositUsed: calc.depositNum,
      grandTotal: calc.grandTotal,
      paidAmount: effectivePaid,
      remainingAmount,
      paymentMethod,
      paymentStatus: remainingAmount > 0 ? 'belum_lunas' : 'lunas',
      dueDate: remainingAmount > 0 ? dueDate : '',
      note: [headerNote, footerNote].filter(Boolean).join(' · '),
      purchasedAt: new Date().toISOString(),
    };
  };

  return (
    <div className="space-y-3">
      {/* SCREENSHOT 5: FULL INPUT PEMBELIAN WORKSPACE */}
      {entryMode ? (
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden text-xs">
          {/* Title Strip */}
          <div className="px-4 py-2.5 bg-gradient-to-r from-[#0D528C] to-[#126AB2] text-white flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-sm">
              <FileText className="w-4 h-4 text-[#FDD604]" />
              <span>Input Transaksi Pembelian Barang Masuk</span>
              {poNoInput && (
                <span className="px-2 py-0.5 rounded bg-white/15 font-mono text-[11px]">
                  PO: {poNoInput}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setEntryMode(false)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold"
            >
              <CornerUpLeft className="w-3.5 h-3.5" /> Kembali ke Daftar
            </button>
          </div>

          {/* 1. Header Metadata Row (Exact Screenshot 5 layout) */}
          <div className="p-3.5 border-b border-slate-200 bg-slate-50/60 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            {/* Left Group: No Transaksi, Tanggal, Supplier */}
            <div className="lg:col-span-3 space-y-1.5">
              <div className="grid grid-cols-[88px_1fr] gap-2 items-center">
                <span className="text-right font-semibold text-slate-700">No Transaksi :</span>
                <input
                  value={txNo}
                  onChange={(e) => setTxNo(e.target.value)}
                  placeholder="Auto"
                  className="h-7 px-2 bg-white border border-slate-300 rounded font-mono font-bold text-[#126AB2]"
                />
              </div>
              <div className="grid grid-cols-[88px_1fr] gap-2 items-center">
                <span className="text-right font-semibold text-slate-700">Tanggal :</span>
                <input
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="h-7 px-2 bg-white border border-slate-300 rounded font-mono"
                />
              </div>
              <div className="grid grid-cols-[88px_1fr] gap-2 items-center">
                <span className="text-right font-semibold text-slate-700">Supplier :</span>
                <div className="flex items-center gap-1">
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="flex-1 min-w-0 h-7 px-2 bg-white border border-slate-300 rounded font-medium"
                  >
                    <option value="">Supplier Umum</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setSupplierPickerOpen(true)}
                    className="w-7 h-7 rounded bg-white border border-slate-300 hover:border-[#126AB2] text-[#126AB2] flex items-center justify-center shrink-0"
                    title="Cari Supplier"
                  >
                    <Search className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Middle-Left: Pesanan (PO) & Masuk ke */}
            <div className="lg:col-span-3 space-y-1.5">
              <div className="grid grid-cols-[75px_1fr] gap-2 items-center">
                <span className="text-right font-semibold text-slate-700">Pesanan :</span>
                <div className="flex items-center gap-1">
                  <input
                    value={poNoInput}
                    onChange={(e) => setPoNoInput(e.target.value)}
                    placeholder="No. PO..."
                    className="flex-1 min-w-0 h-7 px-2 bg-white border border-slate-300 rounded font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setPoPickerOpen(true)}
                    className="w-7 h-7 rounded bg-white border border-slate-300 hover:border-[#126AB2] text-[#126AB2] flex items-center justify-center shrink-0"
                    title="Ambil dari Pesanan Pembelian (PO)"
                  >
                    <Search className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-[75px_1fr] gap-2 items-center">
                <span className="text-right font-semibold text-slate-700">Masuk ke :</span>
                <select
                  value={entryBranchId}
                  onChange={(e) => setEntryBranchId(e.target.value)}
                  className="h-7 px-2 bg-white border border-slate-300 rounded font-semibold"
                >
                  {branches.length === 0 ? (
                    <option value="pusat">UTM - Cabang Pusat</option>
                  ) : (
                    branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code || 'UTM'} - {b.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {/* Center: Notes Box + Informasi Button */}
            <div className="lg:col-span-4 relative">
              <textarea
                value={headerNote}
                onChange={(e) => setHeaderNote(e.target.value)}
                placeholder="Catatan faktur supplier / no. surat jalan / ekspedisi..."
                className="w-full h-full min-h-[78px] p-2.5 pr-24 bg-white border border-slate-300 rounded resize-none text-xs"
              />
              <button
                type="button"
                onClick={() => setInfoModalOpen(true)}
                className="absolute top-2 right-2 px-3 py-1 bg-slate-100 hover:bg-[#EDF5FC] border border-slate-300 rounded text-[11px] font-semibold text-slate-800 inline-flex items-center gap-1"
              >
                <Info className="w-3 h-3 text-[#126AB2]" />
                Informasi
              </button>
            </div>

            {/* Right: Jam, User, Dept, PPN */}
            <div className="lg:col-span-2 space-y-1 text-[11px]">
              <div className="grid grid-cols-[44px_1fr] gap-1.5 items-center">
                <span className="text-right text-slate-600">Jam :</span>
                <input readOnly value={liveClock.toLocaleTimeString('id-ID', { hour12: false })} className="h-6 px-2 bg-slate-100 border border-slate-200 rounded font-mono text-slate-700" />
              </div>
              <div className="grid grid-cols-[44px_1fr] gap-1.5 items-center">
                <span className="text-right text-slate-600">User :</span>
                <input readOnly value={operatorName.toUpperCase()} className="h-6 px-2 bg-slate-100 border border-slate-200 rounded font-mono font-bold text-slate-700 truncate" />
              </div>
              <div className="grid grid-cols-[44px_1fr] gap-1.5 items-center">
                <span className="text-right text-slate-600">Dept. :</span>
                <input readOnly value={activeBranchObj.code || 'UTM'} className="h-6 px-2 bg-slate-100 border border-slate-200 rounded font-mono text-slate-700" />
              </div>
              <div className="grid grid-cols-[44px_1fr] gap-1.5 items-center">
                <span className="text-right font-semibold text-slate-700">PPN :</span>
                <select
                  value={ppnMode}
                  onChange={(e) => setPpnMode(e.target.value as 'include' | 'exclude' | 'non')}
                  className="h-6 px-1.5 bg-white border border-slate-300 rounded font-semibold"
                >
                  <option value="include">Include</option>
                  <option value="exclude">Exclude</option>
                  <option value="non">Non PPN</option>
                </select>
              </div>
            </div>
          </div>

          {/* Quick Add Item Search Bar */}
          <form onSubmit={handleQuickAddEnter} className="px-3.5 py-2 bg-[#EDF5FC] border-b border-blue-200 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-[#126AB2] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={quickProdQuery}
                onChange={(e) => setQuickProdQuery(e.target.value)}
                placeholder="Ketik / Scan Kode Item, Barcode, atau Nama Barang lalu tekan Enter..."
                className="w-full h-8 pl-8 pr-3 bg-white border border-blue-300 rounded-lg text-xs"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-slate-600">Qty:</span>
              <input
                type="number"
                min={1}
                value={quickQty}
                onChange={(e) => setQuickQty(e.target.value)}
                className="w-16 h-8 px-2 text-right font-mono bg-white border border-blue-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="h-8 px-3 bg-[#126AB2] hover:bg-[#0D528C] text-white font-bold rounded-lg inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Item
            </button>
            <button
              type="button"
              onClick={() => {
                setItemPickerQ('');
                setItemPickerOpen(true);
              }}
              className="h-8 px-3 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold rounded-lg"
            >
              Daftar Barang ({products.filter((p) => !p.isService).length})
            </button>
          </form>

          {/* 2. Editable Line-Item Grid matching Screenshot 5 columns */}
          <div className="overflow-x-auto min-h-[240px] max-h-[340px] overflow-y-auto border-b border-slate-200">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-100 border-b border-slate-300 text-[11px] font-bold text-slate-700 z-10">
                <tr>
                  <th className="px-2.5 py-2 w-10 text-center border-r border-slate-200">No</th>
                  <th className="px-2.5 py-2 w-28 border-r border-slate-200">Kode Item</th>
                  <th className="px-2.5 py-2 min-w-[200px] border-r border-slate-200">Keterangan</th>
                  <th className="px-2.5 py-2 w-28 border-r border-slate-200">Jenis</th>
                  <th className="px-2.5 py-2 w-20 text-right border-r border-slate-200">Pesanan</th>
                  <th className="px-2.5 py-2 w-20 text-right border-r border-slate-200">Jumlah</th>
                  <th className="px-2.5 py-2 w-24 border-r border-slate-200">Satuan</th>
                  <th className="px-2.5 py-2 w-28 text-right border-r border-slate-200">Harga</th>
                  <th className="px-2.5 py-2 w-20 text-right border-r border-slate-200">Pot (%)</th>
                  <th className="px-2.5 py-2 w-28 text-right border-r border-slate-200">Total</th>
                  <th className="px-2.5 py-2 w-20 text-right">Tax (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-14 text-center text-slate-400">
                      Belum ada barang ditambahkan. Gunakan kolom scan di atas atau ambil dari Pesanan (PO).
                    </td>
                  </tr>
                ) : (
                  items.map((it, idx) => {
                    const prod = products.find((p) => p.id === it.productId);
                    const unitChoices = prod ? [prod.unitName, ...(prod.multiUnits || []).map((m) => m.unitName)] : [it.unitName];
                    const isSel = selectedRowIdx === idx;
                    return (
                      <tr
                        key={`${it.productId}-${idx}`}
                        onClick={() => setSelectedRowIdx(idx)}
                        className={`cursor-pointer ${isSel ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}
                      >
                        <td className="px-2.5 py-1.5 text-center font-mono text-slate-500 border-r border-slate-100">{idx + 1}</td>
                        <td className="px-2.5 py-1.5 font-mono font-bold text-[#126AB2] border-r border-slate-100">{it.sku}</td>
                        <td className="px-2.5 py-1.5 font-semibold text-slate-900 border-r border-slate-100">
                          <div>{it.name}</div>
                          {it.serialNumbers && it.serialNumbers.length > 0 && (
                            <div className="text-[10px] font-mono text-slate-500">SN: {it.serialNumbers.join(', ')}</div>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5 text-slate-600 border-r border-slate-100">{prod?.categoryName || 'Umum'}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono text-slate-500 border-r border-slate-100">{it.orderedQty || 0}</td>
                        <td className="px-1.5 py-1 border-r border-slate-100">
                          <input
                            type="number"
                            min={1}
                            value={it.qty}
                            onChange={(e) => updateRowField(idx, { qty: Math.max(1, Number(e.target.value) || 1) })}
                            className="w-full h-7 px-1.5 text-right font-mono font-bold bg-white border border-slate-200 rounded"
                          />
                        </td>
                        <td className="px-1.5 py-1 border-r border-slate-100">
                          <select
                            value={it.unitName}
                            onChange={(e) => updateRowField(idx, { unitName: e.target.value })}
                            className="w-full h-7 px-1 bg-white border border-slate-200 rounded text-[11px]"
                          >
                            {unitChoices.map((u) => (
                              <option key={u} value={u}>{u}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-1.5 py-1 border-r border-slate-100">
                          <input
                            type="number"
                            min={0}
                            value={it.costPrice}
                            onChange={(e) => updateRowField(idx, { costPrice: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-full h-7 px-1.5 text-right font-mono bg-white border border-slate-200 rounded"
                          />
                        </td>
                        <td className="px-1.5 py-1 border-r border-slate-100">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={it.discountPct || 0}
                            onChange={(e) => updateRowField(idx, { discountPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                            className="w-full h-7 px-1.5 text-right font-mono bg-white border border-slate-200 rounded"
                          />
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono font-bold text-slate-900 border-r border-slate-100">
                          {formatNumber(it.subtotal)}
                        </td>
                        <td className="px-1.5 py-1">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={it.taxPct || 0}
                            onChange={(e) => updateRowField(idx, { taxPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                            className="w-full h-7 px-1.5 text-right font-mono bg-white border border-slate-200 rounded"
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* 3. Bottom Summary & Actions Matching Screenshot 5 */}
          <div className="p-3.5 bg-slate-50/70 space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Bottom Left: Tabs + Detail Action Strip + Keterangan */}
              <div className="lg:col-span-5 space-y-3">
                <div className="inline-flex border-b border-slate-300 w-full gap-1">
                  <button
                    type="button"
                    onClick={() => setBottomTab('rincian')}
                    className={`px-3 py-1 text-xs font-bold rounded-t border border-b-0 ${
                      bottomTab === 'rincian' ? 'bg-white border-slate-300 text-[#126AB2]' : 'bg-slate-100 border-transparent text-slate-600'
                    }`}
                  >
                    Rincian
                  </button>
                  <button
                    type="button"
                    onClick={() => setBottomTab('potongan')}
                    className={`px-3 py-1 text-xs font-bold rounded-t border border-b-0 ${
                      bottomTab === 'potongan' ? 'bg-white border-slate-300 text-[#126AB2]' : 'bg-slate-100 border-transparent text-slate-600'
                    }`}
                  >
                    Potongan
                  </button>
                </div>

                {bottomTab === 'rincian' ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={selectedRowIdx < 0 || !items[selectedRowIdx]}
                      onClick={() => {
                        if (selectedRowIdx >= 0) {
                          setItems((prev) => prev.filter((_, i) => i !== selectedRowIdx));
                          setSelectedRowIdx(-1);
                        }
                      }}
                      className="h-7 px-2.5 bg-white hover:bg-red-50 hover:text-red-600 border border-slate-300 rounded font-semibold disabled:opacity-45"
                    >
                      Hapus Detail
                    </button>
                    <button
                      type="button"
                      disabled={selectedRowIdx < 0 || !items[selectedRowIdx]}
                      onClick={() => setDetailModalIdx(selectedRowIdx)}
                      className="h-7 px-2.5 bg-white hover:bg-slate-100 border border-slate-300 rounded font-semibold disabled:opacity-45"
                    >
                      Detail Item
                    </button>
                    <button
                      type="button"
                      disabled={selectedRowIdx < 0 || !items[selectedRowIdx]}
                      onClick={() => {
                        if (selectedRowIdx >= 0 && items[selectedRowIdx]) {
                          setSerialDraft((items[selectedRowIdx].serialNumbers || []).join('\n'));
                          setSerialModalIdx(selectedRowIdx);
                        }
                      }}
                      className="h-7 px-2.5 bg-white hover:bg-slate-100 border border-slate-300 rounded font-semibold disabled:opacity-45"
                    >
                      Data Serial
                    </button>
                    <button
                      type="button"
                      disabled={selectedRowIdx < 0 || !items[selectedRowIdx]}
                      onClick={() => {
                        if (selectedRowIdx >= 0 && items[selectedRowIdx]) {
                          const prod = products.find((p) => p.id === items[selectedRowIdx].productId);
                          setNewSellPrice(String(prod?.sellPrice || 0));
                          setNewWholesalePrice(String(prod?.wholesalePrice || 0));
                          setSellPriceModalIdx(selectedRowIdx);
                        }
                      }}
                      className="h-7 px-2.5 bg-white hover:bg-[#EDF5FC] hover:text-[#126AB2] border border-slate-300 rounded font-semibold disabled:opacity-45"
                    >
                      Ubah Harga Jual
                    </button>
                  </div>
                ) : (
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg text-[11px] text-slate-600 flex items-center justify-between">
                    <span>Diskon item terakumulasi + Diskon Faktur ({calc.pctNum}%):</span>
                    <strong className="font-mono text-slate-900">{formatRupiah(calc.discountTotal)}</strong>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-2">
                  <span className="font-semibold text-slate-700 shrink-0">Keterangan :</span>
                  <input
                    value={footerNote}
                    onChange={(e) => setFooterNote(e.target.value)}
                    placeholder="Keterangan tambahan pembelian..."
                    className="flex-1 h-7 px-2.5 bg-white border border-slate-300 rounded"
                  />
                </div>
              </div>

              {/* Bottom Right: 2-Column Financial Panel matching Screenshot 5 */}
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1.5 text-[11.5px]">
                {/* Column 1 */}
                <div className="space-y-1.5">
                  <div className="grid grid-cols-[95px_1fr] gap-2 items-center">
                    <span className="text-right font-semibold text-slate-700">Sub Total :</span>
                    <input readOnly value={formatNumber(calc.subtotal)} className="h-7 px-2.5 bg-slate-100 border border-slate-200 rounded text-right font-mono font-bold text-slate-900" />
                  </div>
                  <div className="grid grid-cols-[95px_64px_1fr] gap-1.5 items-center">
                    <span className="text-right font-semibold text-slate-700">Potongan :</span>
                    <div className="flex items-center gap-1">
                      <input type="number" min={0} max={100} value={discountPct} onChange={(e) => setDiscountPct(e.target.value)} className="w-full h-7 px-1.5 bg-white border border-slate-300 rounded text-right font-mono" />
                      <span className="text-slate-500">%</span>
                    </div>
                    <input readOnly value={formatNumber(calc.discPctRp)} className="h-7 px-2 bg-slate-100 border border-slate-200 rounded text-right font-mono" />
                  </div>
                  <div className="grid grid-cols-[95px_1fr] gap-2 items-center">
                    <span className="text-right font-semibold text-slate-700">Potongan Nota :</span>
                    <input type="number" min={0} value={discountExtraRp} onChange={(e) => setDiscountExtraRp(e.target.value)} className="h-7 px-2 bg-white border border-slate-300 rounded text-right font-mono" />
                  </div>
                  <div className="grid grid-cols-[95px_64px_1fr] gap-1.5 items-center">
                    <span className="text-right font-semibold text-slate-700">Pajak (%) :</span>
                    <input type="number" min={0} max={100} value={taxRatePct} onChange={(e) => setTaxRatePct(e.target.value)} className="h-7 px-1.5 bg-white border border-slate-300 rounded text-right font-mono" />
                    <input readOnly value={formatNumber(calc.taxAmount)} className="h-7 px-2 bg-slate-100 border border-slate-200 rounded text-right font-mono" />
                  </div>
                  <div className="grid grid-cols-[95px_1fr] gap-2 items-center">
                    <span className="text-right font-semibold text-slate-700">Biaya Lain :</span>
                    <input type="number" min={0} value={otherFee} onChange={(e) => setOtherFee(e.target.value)} className="h-7 px-2 bg-white border border-slate-300 rounded text-right font-mono" />
                  </div>
                </div>

                {/* Column 2 */}
                <div className="space-y-1.5">
                  <div className="grid grid-cols-[90px_1fr] gap-2 items-center">
                    <span className="text-right font-bold text-slate-900">Total Akhir :</span>
                    <input readOnly value={formatNumber(calc.grandTotal)} className="h-7 px-2.5 bg-[#EDF5FC] border border-[#126AB2] rounded text-right font-mono font-extrabold text-[#126AB2]" />
                  </div>
                  <div className="grid grid-cols-[90px_1fr] gap-2 items-center">
                    <span className="text-right font-semibold text-slate-700">DP PO :</span>
                    <input type="number" min={0} value={dpPo} onChange={(e) => setDpPo(e.target.value)} className="h-7 px-2 bg-white border border-slate-300 rounded text-right font-mono" />
                  </div>
                  <div className="grid grid-cols-[90px_1fr] gap-2 items-center">
                    <span className="text-right font-semibold text-slate-700">Deposit :</span>
                    <input type="number" min={0} value={depositUsed} onChange={(e) => setDepositUsed(e.target.value)} className="h-7 px-2 bg-white border border-slate-300 rounded text-right font-mono" />
                  </div>
                  <div className="grid grid-cols-[90px_82px_1fr] gap-1.5 items-center">
                    <span className="text-right font-semibold text-slate-700">Tunai / DP :</span>
                    <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as 'tunai' | 'transfer' | 'hutang')} className="h-7 px-1 bg-white border border-slate-300 rounded text-[11px] font-semibold">
                      <option value="tunai">Tunai</option>
                      <option value="transfer">Transfer</option>
                      <option value="hutang">Hutang</option>
                    </select>
                    <input type="number" min={0} value={paidInput} onChange={(e) => setPaidInput(e.target.value)} className="h-7 px-2 bg-white border border-slate-300 rounded text-right font-mono font-bold" />
                  </div>
                  <div className="grid grid-cols-[90px_1fr] gap-2 items-center">
                    <span className="text-right font-semibold text-slate-700">Kredit :</span>
                    <input readOnly value={formatNumber(calc.kredit)} className={`h-7 px-2 border rounded text-right font-mono font-bold ${calc.kredit > 0 ? 'bg-red-50 border-red-300 text-red-600' : 'bg-slate-100 border-slate-200 text-slate-700'}`} />
                  </div>
                  {calc.kredit > 0 && (
                    <div className="grid grid-cols-[90px_1fr] gap-2 items-center">
                      <span className="text-right font-semibold text-red-600">Jatuh Tempo :</span>
                      <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="h-7 px-2 bg-white border border-red-300 rounded font-mono text-[11px]" />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer Action Buttons matching Screenshot 5 */}
            <div className="pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={resetEntryForm}
                  className="inline-flex items-center gap-1.5 h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah
                </button>
                <button
                  type="button"
                  disabled={items.length === 0 || saving}
                  onClick={() => void handleSaveEntry()}
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 bg-[#126AB2] hover:bg-[#0D528C] text-white font-bold rounded-lg disabled:opacity-45"
                >
                  <Save className="w-3.5 h-3.5" /> {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
                <button
                  type="button"
                  onClick={resetEntryForm}
                  className="inline-flex items-center gap-1.5 h-8 px-3 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold rounded-lg"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-red-500" /> Batal
                </button>
                <button
                  type="button"
                  disabled={items.length === 0 && !lastSavedPurchase}
                  onClick={() => setPreviewPrintPurchase(buildCurrentDraftPurchase())}
                  className="inline-flex items-center gap-1.5 h-8 px-3 bg-white hover:bg-[#EDF5FC] border border-slate-300 text-[#126AB2] font-semibold rounded-lg disabled:opacity-45"
                >
                  <Printer className="w-3.5 h-3.5" /> Cetak
                </button>
                <button
                  type="button"
                  disabled={items.length === 0}
                  onClick={() => onNavigate?.('master_barcode')}
                  className="inline-flex items-center gap-1.5 h-8 px-3 bg-white hover:bg-pink-50 border border-slate-300 text-[#EC248C] font-semibold rounded-lg disabled:opacity-45"
                >
                  <Barcode className="w-3.5 h-3.5" /> Cetak Barcode
                </button>
              </div>
              <button
                type="button"
                onClick={() => setEntryMode(false)}
                className="inline-flex items-center gap-1.5 h-8 px-4 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold rounded-lg"
              >
                <CornerUpLeft className="w-3.5 h-3.5 text-red-500" /> Tutup
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* DAFTAR PEMBELIAN & HISTORY HARGA BELI */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <DataToolbar
            addLabel="Tambah"
            addShortcut="F3"
            onAdd={() => {
              resetEntryForm();
              setEntryMode(true);
            }}
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Cari no. faktur, supplier..."
            pinned={Boolean(pinnedId && pinnedId === selectedId)}
            onTogglePin={() => setPinnedId((prev) => (prev === selectedId ? '' : selectedId))}
            filterActive={statusFilter !== 'all'}
            onToggleFilter={() =>
              setStatusFilter((prev) =>
                prev === 'all' ? 'lunas' : prev === 'lunas' ? 'belum_lunas' : prev === 'belum_lunas' ? 'terlambat' : 'all',
              )
            }
            sortOptions={[
              { key: 'newest', label: 'Terbaru' },
              { key: 'highest', label: 'Total Tertinggi' },
              { key: 'lowest', label: 'Total Terendah' },
              { key: 'supplier', label: 'Supplier (A-Z)' },
            ]}
            sortBy={sortBy}
            onSortChange={setSortBy}
            onExportExcel={() =>
              downloadCsv(
                'pembelian-rfd-store.csv',
                ['No Faktur', 'Tanggal', 'Supplier', 'Status', 'Total', 'Dibayar', 'Sisa Hutang', 'Jatuh Tempo'],
                filtered.map((p) => [p.invoiceNo, p.purchasedAt, p.supplierName, p.paymentStatus, p.grandTotal, p.paidAmount, p.remainingAmount, p.dueDate || '']),
              )
            }
          />

          {/* KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
            <button type="button" onClick={() => setStatusFilter('all')} className="flex items-center gap-2.5 px-3.5 py-3 text-left hover:bg-blue-50/40 transition-colors">
              <span className="w-8 h-8 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[10.5px] font-medium text-slate-500">Total Pembelian</div>
                <div className="text-sm font-bold text-[#126AB2] tabular-nums truncate">{formatRupiah(stats.totalPembelian)}</div>
              </div>
            </button>

            <button type="button" onClick={() => setStatusFilter('lunas')} className="flex items-center gap-2.5 px-3.5 py-3 text-left hover:bg-emerald-50/40 transition-colors">
              <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[10.5px] font-medium text-slate-500">Sudah Bayar</div>
                <div className="text-sm font-bold text-emerald-600 tabular-nums truncate">{formatRupiah(stats.sudahBayar)}</div>
              </div>
            </button>

            <button type="button" onClick={() => setStatusFilter('belum_lunas')} className="flex items-center gap-2.5 px-3.5 py-3 text-left hover:bg-amber-50/40 transition-colors">
              <span className="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[10.5px] font-medium text-slate-500">Belum Dibayar</div>
                <div className="text-sm font-bold text-amber-600 tabular-nums truncate">{formatRupiah(stats.belumBayar)}</div>
              </div>
            </button>

            <button type="button" onClick={() => setStatusFilter('terlambat')} className="flex items-center gap-2.5 px-3.5 py-3 text-left hover:bg-red-50/40 transition-colors">
              <span className="w-8 h-8 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[10.5px] font-medium text-slate-500">Lewat Jatuh Tempo</div>
                <div className={`text-sm font-bold tabular-nums ${stats.terlambatCount > 0 ? 'text-red-600' : 'text-slate-900'}`}>{formatNumber(stats.terlambatCount)} faktur</div>
              </div>
            </button>

            <button type="button" onClick={() => setStatusFilter('all')} className="flex items-center gap-2.5 px-3.5 py-3 text-left hover:bg-slate-50 transition-colors">
              <span className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[10.5px] font-medium text-slate-500">Total Supplier</div>
                <div className="text-sm font-bold text-slate-900 tabular-nums">{formatNumber(stats.uniqueSuppliers)} pemasok</div>
              </div>
            </button>
          </div>

          <div className="px-3.5 py-2 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-0.5 bg-blue-100/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setInnerTab('list')}
                  className={`px-3 py-1 text-xs font-bold rounded-md whitespace-nowrap ${innerTab === 'list' ? 'bg-[#126AB2] text-white shadow-sm' : 'text-[#126AB2]'}`}
                >
                  Daftar Pembelian
                </button>
                <button
                  type="button"
                  onClick={() => setInnerTab('price_history')}
                  className={`px-3 py-1 text-xs font-bold rounded-md whitespace-nowrap ${innerTab === 'price_history' ? 'bg-[#126AB2] text-white shadow-sm' : 'text-[#126AB2]'}`}
                >
                  History Harga Beli
                </button>
              </div>
              {innerTab === 'list' && (
                <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
                  {([['all', 'Semua'], ['lunas', 'Lunas'], ['belum_lunas', 'Hutang'], ['terlambat', 'Terlambat']] as const).map(([k, l]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setStatusFilter(k)}
                      className={`px-3 py-1 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
                        statusFilter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <span className="text-xs text-slate-500 tabular-nums font-medium">{filtered.length} faktur</span>
          </div>

          <div className="overflow-x-auto">
            {innerTab === 'price_history' ? (
              <table className="w-full text-left text-[12px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
                  <tr>
                    <th className="px-3.5 py-2.5">Tanggal / Faktur</th>
                    <th className="px-3.5 py-2.5">Barang</th>
                    <th className="px-3.5 py-2.5">Supplier</th>
                    <th className="px-3.5 py-2.5 text-right">Qty</th>
                    <th className="px-3.5 py-2.5 text-right">Harga Beli Faktur</th>
                    <th className="px-3.5 py-2.5 text-right">HPP Master</th>
                    <th className="px-3.5 py-2.5 text-right">Selisih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {purchases.flatMap((p) =>
                    p.items
                      .filter((it) => {
                        const q = search.trim().toLowerCase();
                        return !q || it.name.toLowerCase().includes(q) || p.invoiceNo.toLowerCase().includes(q) || p.supplierName.toLowerCase().includes(q);
                      })
                      .map((it, idx) => {
                        const prod = products.find((pr) => pr.id === it.productId);
                        const masterCost = prod?.purchasePrice ?? it.costPrice;
                        const diff = it.costPrice - masterCost;
                        return (
                          <tr key={`${p.id}-${idx}`} className="hover:bg-slate-50">
                            <td className="px-3.5 py-2">
                              <div className="font-mono text-xs font-bold text-[#126AB2]">{p.invoiceNo}</div>
                              <div className="text-[10.5px] text-slate-500">{formatDateTime(p.purchasedAt)}</div>
                            </td>
                            <td className="px-3.5 py-2 font-semibold text-slate-900">{it.name}</td>
                            <td className="px-3.5 py-2 text-slate-600">{p.supplierName}</td>
                            <td className="px-3.5 py-2 text-right font-mono">{it.qty} {it.unitName}</td>
                            <td className="px-3.5 py-2 text-right font-mono font-bold">{formatRupiah(it.costPrice)}</td>
                            <td className="px-3.5 py-2 text-right font-mono text-slate-500">{formatRupiah(masterCost)}</td>
                            <td className={`px-3.5 py-2 text-right font-mono font-bold ${diff > 0 ? 'text-red-600' : diff < 0 ? 'text-emerald-600' : 'text-slate-400'}`}>
                              {diff === 0 ? 'Tetap' : `${diff > 0 ? '+' : ''}${formatRupiah(diff)}`}
                            </td>
                          </tr>
                        );
                      }),
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left text-[12px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
                  <tr>
                    <th className="px-3.5 py-2.5">Status Bayar</th>
                    <th className="px-3.5 py-2.5">Kode</th>
                    <th className="px-3.5 py-2.5">Tanggal</th>
                    <th className="px-3.5 py-2.5">Supplier</th>
                    <th className="px-3.5 py-2.5 text-right">Total Faktur</th>
                    <th className="px-3.5 py-2.5 text-right">Dibayar</th>
                    <th className="px-3.5 py-2.5 text-right">Sisa Hutang</th>
                    <th className="px-3.5 py-2.5">Jatuh Tempo</th>
                    <th className="px-3.5 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.length === 0 ? (
                    <tr><td colSpan={9} className="px-4 py-12 text-center text-xs text-slate-400">Belum ada transaksi pembelian yang sesuai.</td></tr>
                  ) : (
                    filtered.map((p) => {
                      const isSelected = selectedId === p.id;
                      const isPinned = pinnedId === p.id;
                      const overdue = p.paymentStatus === 'belum_lunas' && p.remainingAmount > 0 && isOverdue(p.dueDate);
                      return (
                        <tr
                          key={p.id}
                          onClick={() => setSelectedId(p.id)}
                          className={`cursor-pointer transition-colors ${isSelected ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}
                        >
                          <td className="px-3.5 py-2.5 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                p.paymentStatus === 'lunas'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : overdue
                                    ? 'bg-red-50 text-red-600 border border-red-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {p.paymentStatus === 'lunas' ? 'Lunas' : overdue ? 'Terlambat' : p.paymentStatus === 'retur' ? 'Retur' : 'Hutang'}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-xs font-bold text-[#126AB2] whitespace-nowrap">
                            <span className="inline-flex items-center gap-1">
                              {isPinned && <span className="w-1.5 h-1.5 rounded-full bg-[#126AB2]" />}
                              {p.invoiceNo}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-[11px] text-slate-500 whitespace-nowrap">{formatDateTime(p.purchasedAt)}</td>
                          <td className="px-3.5 py-2.5">
                            <div className="font-semibold text-slate-900">{p.supplierName}</div>
                            <div className="text-[10.5px] text-slate-400">{p.items.length} jenis barang</div>
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-bold text-slate-900">{formatRupiah(p.grandTotal)}</td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-emerald-700">{formatRupiah(p.paidAmount)}</td>
                          <td className={`px-3.5 py-2.5 text-right font-mono tabular-nums font-semibold ${p.remainingAmount > 0 ? 'text-red-600' : 'text-slate-400'}`}>
                            {p.remainingAmount > 0 ? formatRupiah(p.remainingAmount) : '-'}
                          </td>
                          <td className={`px-3.5 py-2.5 font-mono text-[11px] whitespace-nowrap ${overdue ? 'text-red-600 font-bold' : 'text-slate-500'}`}>
                            {p.dueDate ? formatDate(p.dueDate) : '-'}
                          </td>
                          <td className="px-3.5 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => setPreviewPrintPurchase(p)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold text-[#126AB2] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md"
                            >
                              <Printer className="w-3 h-3" /> Faktur
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Supplier Picker Modal */}
      {supplierPickerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md max-h-[80vh] flex flex-col overflow-hidden shadow-xl text-xs">
            <div className="px-4 py-3 border-b border-slate-200 flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900">Pilih Supplier</h3>
              <button type="button" onClick={() => setSupplierPickerOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {suppliers.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSupplierId(s.id);
                    setSupplierPickerOpen(false);
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#EDF5FC] flex items-center justify-between"
                >
                  <div>
                    <div className="font-bold text-slate-900">{s.name}</div>
                    <div className="text-[11px] text-slate-500">{s.code} · {s.phone || '-'}</div>
                  </div>
                  <div className="text-[11px] font-mono text-amber-700">Hutang: {formatRupiah(s.payableBalance || 0)}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PO Picker Modal */}
      {poPickerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[80vh] flex flex-col overflow-hidden shadow-xl text-xs">
            <div className="px-4 py-3 border-b border-slate-200 flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900">Ambil Item dari Purchase Order (PO)</h3>
              <button type="button" onClick={() => setPoPickerOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {purchaseOrders.filter((o) => o.status !== 'batal').length === 0 ? (
                <div className="p-8 text-center text-slate-400">Belum ada Purchase Order tersedia.</div>
              ) : (
                purchaseOrders
                  .filter((o) => o.status !== 'batal')
                  .map((po) => (
                    <button
                      key={po.id}
                      type="button"
                      onClick={() => handleLoadPo(po)}
                      className="w-full px-4 py-3 text-left hover:bg-[#EDF5FC] flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-mono font-bold text-[#126AB2]">{po.poNo} · {po.status.toUpperCase()}</div>
                        <div className="font-semibold text-slate-900">{po.supplierName} ({po.items.length} item)</div>
                      </div>
                      <div className="font-mono font-bold text-slate-900">{formatRupiah(po.subtotal)}</div>
                    </button>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Item Catalog Picker Modal */}
      {itemPickerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[82vh] flex flex-col overflow-hidden shadow-xl text-xs">
            <div className="px-4 py-3 border-b border-slate-200 flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900">Pilih Barang Masuk</h3>
              <button type="button" onClick={() => setItemPickerOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-3 border-b border-slate-100">
              <input
                autoFocus
                value={itemPickerQ}
                onChange={(e) => setItemPickerQ(e.target.value)}
                placeholder="Cari barang / SKU / barcode..."
                className="w-full h-9 px-3 border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {products
                .filter((p) => {
                  if (p.isService) return false;
                  const q = itemPickerQ.trim().toLowerCase();
                  return !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q);
                })
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      addProductRow(p, Math.max(1, Number(quickQty) || 1));
                      setItemPickerOpen(false);
                      setQuickProdQuery('');
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-[#EDF5FC] flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{p.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">{p.sku} · Stok: {p.stock} {p.unitName}</div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-[#126AB2]">HPP: {formatRupiah(p.purchasePrice)}</div>
                      <div className="text-[10.5px] text-slate-500">Jual: {formatRupiah(p.sellPrice)}</div>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Supplier Information Modal */}
      {infoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl text-xs">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900">Informasi Supplier &amp; Faktur</h3>
              <button type="button" onClick={() => setInfoModalOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-4 space-y-2">
              <div><strong>Nama Supplier:</strong> {selectedSupplier?.name || 'Supplier Umum'}</div>
              <div><strong>Kode / Telepon:</strong> {selectedSupplier?.code || '-'} / {selectedSupplier?.phone || '-'}</div>
              <div><strong>Alamat:</strong> {selectedSupplier?.address || '-'}</div>
              <div><strong>Total Hutang Berjalan:</strong> <span className="font-mono font-bold text-red-600">{formatRupiah(selectedSupplier?.payableBalance || 0)}</span></div>
              <div><strong>Riwayat Transaksi:</strong> {purchases.filter((p) => p.supplierId === supplierId).length} faktur</div>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button type="button" onClick={() => setInfoModalOpen(false)} className="px-4 py-1.5 bg-[#126AB2] text-white font-semibold rounded-lg">Tutup</button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Item Modal */}
      {detailModalIdx !== null && items[detailModalIdx] && (() => {
        const it = items[detailModalIdx];
        const prod = products.find((p) => p.id === it.productId);
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
            <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl text-xs">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
                <h3 className="text-sm font-bold text-slate-900">Detail Item Pembelian</h3>
                <button type="button" onClick={() => setDetailModalIdx(null)}><X className="w-4 h-4 text-slate-500" /></button>
              </div>
              <div className="p-4 space-y-2">
                <div className="font-bold text-sm text-slate-900">{it.name}</div>
                <div className="font-mono text-slate-500">SKU: {it.sku} · Barcode: {prod?.barcode || '-'}</div>
                <div>Stok Saat Ini: <strong>{prod?.stock ?? 0} {it.unitName}</strong> &rarr; Setelah Simpan: <strong className="text-emerald-700">{(prod?.stock ?? 0) + it.qty}</strong></div>
                <div>Harga Jual Master: <strong>{formatRupiah(prod?.sellPrice || 0)}</strong></div>
                <div>HPP Baru: <strong>{formatRupiah(it.costPrice)}</strong></div>
              </div>
              <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
                <button type="button" onClick={() => setDetailModalIdx(null)} className="px-4 py-1.5 bg-[#126AB2] text-white font-semibold rounded-lg">Tutup</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Data Serial Modal */}
      {serialModalIdx !== null && items[serialModalIdx] && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl text-xs">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900">Input Nomor Serial / IMEI ({items[serialModalIdx].name})</h3>
              <button type="button" onClick={() => setSerialModalIdx(null)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-4 space-y-2">
              <p className="text-slate-600">Masukkan 1 nomor serial per baris atau dipisahkan koma.</p>
              <textarea
                rows={5}
                value={serialDraft}
                onChange={(e) => setSerialDraft(e.target.value)}
                placeholder="SN-0001&#10;SN-0002"
                className="w-full p-2.5 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setSerialModalIdx(null)} className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white">Batal</button>
              <button
                type="button"
                onClick={() => {
                  const list = serialDraft.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
                  updateRowField(serialModalIdx, { serialNumbers: list });
                  setSerialModalIdx(null);
                }}
                className="px-4 py-1.5 bg-[#126AB2] text-white font-semibold rounded-lg"
              >
                Simpan Serial
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ubah Harga Jual Modal */}
      {sellPriceModalIdx !== null && items[sellPriceModalIdx] && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm overflow-hidden shadow-xl text-xs">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900">Ubah Harga Jual Master</h3>
              <button type="button" onClick={() => setSellPriceModalIdx(null)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-4 space-y-3">
              <div className="font-semibold text-slate-900">{items[sellPriceModalIdx].name}</div>
              <div className="text-slate-500">HPP Faktur: <strong className="font-mono">{formatRupiah(items[sellPriceModalIdx].costPrice)}</strong></div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Harga Jual Ecer Baru (Rp)</label>
                <input type="number" min={0} value={newSellPrice} onChange={(e) => setNewSellPrice(e.target.value)} className="w-full h-8 px-2.5 border border-slate-300 rounded-lg font-mono text-right" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Harga Grosir Baru (Rp)</label>
                <input type="number" min={0} value={newWholesalePrice} onChange={(e) => setNewWholesalePrice(e.target.value)} className="w-full h-8 px-2.5 border border-slate-300 rounded-lg font-mono text-right" />
              </div>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setSellPriceModalIdx(null)} className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white">Batal</button>
              <button
                type="button"
                onClick={async () => {
                  if (onUpdateProduct) {
                    await onUpdateProduct(items[sellPriceModalIdx].productId, {
                      sellPrice: Math.max(0, Number(newSellPrice) || 0),
                      wholesalePrice: Math.max(0, Number(newWholesalePrice) || 0),
                    });
                  }
                  setSellPriceModalIdx(null);
                }}
                className="px-4 py-1.5 bg-[#126AB2] text-white font-semibold rounded-lg"
              >
                Update Harga
              </button>
            </div>
          </div>
        </div>
      )}

      {/* A4 Faktur Pembelian Preview & Print Modal */}
      {previewPrintPurchase && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Faktur Pembelian · {previewPrintPurchase.invoiceNo}</h3>
              <button type="button" onClick={() => setPreviewPrintPurchase(null)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="flex-1 overflow-auto p-6 bg-slate-100">
              <div ref={fakturPrintRef} className="bg-white border border-slate-200 p-7 max-w-[794px] mx-auto text-xs text-slate-900 space-y-4">
                <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3">
                  <div>
                    <div className="text-lg font-extrabold tracking-tight">{store?.name || 'RFD Store'}</div>
                    <div className="text-[11px] text-slate-600">{store?.address || ''} · {store?.phone || ''}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-base font-black tracking-wide">FAKTUR PEMBELIAN</div>
                    <div className="font-mono font-bold text-[#126AB2]">{previewPrintPurchase.invoiceNo}</div>
                    <div className="text-[11px] text-slate-500">{formatDateTime(previewPrintPurchase.purchasedAt)}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 text-[11.5px]">
                  <div>
                    <div><strong>Supplier:</strong> {previewPrintPurchase.supplierName}</div>
                    <div><strong>No. PO:</strong> {previewPrintPurchase.poNo || '-'}</div>
                    <div><strong>Catatan:</strong> {previewPrintPurchase.note || '-'}</div>
                  </div>
                  <div className="text-right">
                    <div><strong>Departemen:</strong> {previewPrintPurchase.deptCode || 'UTM'}</div>
                    <div><strong>PPN:</strong> {(previewPrintPurchase.ppnMode || 'non').toUpperCase()}</div>
                    <div><strong>Status:</strong> {previewPrintPurchase.paymentStatus === 'lunas' ? 'LUNAS' : 'HUTANG'}</div>
                  </div>
                </div>
                <table className="w-full border-collapse text-[11.5px]">
                  <thead>
                    <tr className="border-y border-slate-900 bg-slate-50">
                      <th className="py-2 px-2 text-center w-8">No</th>
                      <th className="py-2 px-2 text-left">Kode</th>
                      <th className="py-2 px-2 text-left">Nama Barang</th>
                      <th className="py-2 px-2 text-right">Qty</th>
                      <th className="py-2 px-2 text-left">Satuan</th>
                      <th className="py-2 px-2 text-right">Harga Beli</th>
                      <th className="py-2 px-2 text-right">Pot%</th>
                      <th className="py-2 px-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {previewPrintPurchase.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-1.5 px-2 text-center font-mono">{idx + 1}</td>
                        <td className="py-1.5 px-2 font-mono">{it.sku}</td>
                        <td className="py-1.5 px-2 font-medium">{it.name}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{it.qty}</td>
                        <td className="py-1.5 px-2">{it.unitName}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{formatRupiah(it.costPrice)}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{it.discountPct || 0}%</td>
                        <td className="py-1.5 px-2 text-right font-mono font-bold">{formatRupiah(it.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="flex justify-end pt-2 border-t border-slate-900">
                  <div className="w-72 space-y-1 text-[11.5px] font-mono">
                    <div className="flex justify-between"><span>Sub Total</span><span>{formatRupiah(previewPrintPurchase.subtotal)}</span></div>
                    <div className="flex justify-between"><span>Potongan</span><span>-{formatRupiah(previewPrintPurchase.discountTotal)}</span></div>
                    <div className="flex justify-between"><span>Pajak</span><span>{formatRupiah(previewPrintPurchase.taxAmount || 0)}</span></div>
                    <div className="flex justify-between"><span>Biaya Lain</span><span>{formatRupiah(previewPrintPurchase.otherFee || 0)}</span></div>
                    <div className="flex justify-between font-bold text-sm border-t border-slate-300 pt-1"><span>Total Akhir</span><span>{formatRupiah(previewPrintPurchase.grandTotal)}</span></div>
                    <div className="flex justify-between"><span>Dibayar</span><span>{formatRupiah(previewPrintPurchase.paidAmount)}</span></div>
                    <div className="flex justify-between text-red-600 font-bold"><span>Sisa Hutang</span><span>{formatRupiah(previewPrintPurchase.remainingAmount)}</span></div>
                  </div>
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-white flex justify-end gap-2">
              <button type="button" onClick={() => setPreviewPrintPurchase(null)} className="px-4 py-2 text-xs border border-slate-200 rounded-lg">Tutup</button>
              <button
                type="button"
                onClick={() =>
                  printElement(fakturPrintRef.current, {
                    title: `Faktur Pembelian ${previewPrintPurchase.invoiceNo}`,
                    pageSize: 'A4 portrait',
                    margin: '10mm',
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#126AB2] hover:bg-[#0D528C] rounded-lg"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak A4 / PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------- Retur Barang (Return Pembelian / Terima Return / Return Penjualan) ------------------- */
export function ReturnsView({
  returns,
  products,
  activeBranchId,
  mode = 'all',
  onCreateReturn,
}: {
  returns: ReturnRecord[];
  products: Product[];
  activeBranchId: string;
  mode?: 'pembelian' | 'terima' | 'penjualan' | 'all';
  onCreateReturn: (rec: Omit<ReturnRecord, 'id' | 'ownerId'>) => Promise<void>;
}) {
  const defaultType: 'penjualan' | 'pembelian' = mode === 'pembelian' ? 'pembelian' : 'penjualan';
  const [filterType, setFilterType] = useState<'all' | 'penjualan' | 'pembelian'>(
    mode === 'pembelian' ? 'pembelian' : mode === 'penjualan' || mode === 'terima' ? 'penjualan' : 'all',
  );
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [modalOpen, setModalOpen] = useState(false);

  const [returnType, setReturnType] = useState<'penjualan' | 'pembelian'>(defaultType);
  const [partnerName, setPartnerName] = useState('');
  const [refInvoiceNo, setRefInvoiceNo] = useState('');
  const [productId, setProductId] = useState(products[0]?.id || '');
  const [qty, setQty] = useState('1');
  const [reason, setReason] = useState('');
  const [refundMethod, setRefundMethod] = useState<'tunai' | 'transfer' | 'potong_saldo'>('tunai');

  useEffect(() => {
    const nextType: 'penjualan' | 'pembelian' = mode === 'pembelian' ? 'pembelian' : 'penjualan';
    setReturnType(nextType);
    setFilterType(mode === 'pembelian' ? 'pembelian' : mode === 'penjualan' || mode === 'terima' ? 'penjualan' : 'all');
  }, [mode]);

  const selectedProd = products.find((p) => p.id === productId);

  const heading =
    mode === 'pembelian'
      ? { title: 'Return Pembelian', desc: 'Kembalikan barang cacat atau lebih kirim ke supplier' }
      : mode === 'terima'
      ? { title: 'Terima Return', desc: 'Penerimaan barang kembali dari pelanggan ke stok toko' }
      : mode === 'penjualan'
      ? { title: 'Return Penjualan', desc: 'Proses pengembalian barang transaksi penjualan pelanggan' }
      : { title: 'Retur Penjualan & Pembelian', desc: 'Stok dan kas disesuaikan otomatis saat retur disimpan' };

  const stats = useMemo(() => {
    const totalNilai = returns.reduce((a, b) => a + b.totalAmount, 0);
    const returJual = returns.filter((r) => r.returnType === 'penjualan');
    const returBeli = returns.filter((r) => r.returnType === 'pembelian');
    return {
      totalCount: returns.length,
      totalNilai,
      jualSum: returJual.reduce((a, b) => a + b.totalAmount, 0),
      jualCount: returJual.length,
      beliSum: returBeli.reduce((a, b) => a + b.totalAmount, 0),
      beliCount: returBeli.length,
    };
  }, [returns]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = returns.filter((r) => {
      if (filterType !== 'all' && r.returnType !== filterType) return false;
      if (!q) return true;
      return (
        r.returnNo.toLowerCase().includes(q) ||
        r.partnerName.toLowerCase().includes(q) ||
        (r.reason || '').toLowerCase().includes(q) ||
        (r.refInvoiceNo || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'highest') return b.totalAmount - a.totalAmount;
      if (sortBy === 'lowest') return a.totalAmount - b.totalAmount;
      return (b.returnedAt || '').localeCompare(a.returnedAt || '');
    });
  }, [returns, filterType, search, sortBy]);

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Tambah Retur"
          addShortcut="F3"
          onAdd={() => {
            setReturnType(defaultType);
            setProductId(products[0]?.id || '');
            setModalOpen(true);
          }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari no. retur, pihak, alasan..."
          filterActive={filterType !== 'all'}
          onToggleFilter={() =>
            setFilterType((prev) => (prev === 'all' ? 'penjualan' : prev === 'penjualan' ? 'pembelian' : 'all'))
          }
          sortOptions={[
            { key: 'newest', label: 'Terbaru' },
            { key: 'highest', label: 'Nilai Tertinggi' },
            { key: 'lowest', label: 'Nilai Terendah' },
          ]}
          sortBy={sortBy}
          onSortChange={setSortBy}
          onExportExcel={() =>
            downloadCsv(
              `retur-${mode}-rfd-store.csv`,
              ['No Retur', 'Tanggal', 'Jenis', 'No Ref', 'Pihak', 'Alasan', 'Metode', 'Nilai'],
              filtered.map((r) => [r.returnNo, r.returnedAt, r.returnType, r.refInvoiceNo || '', r.partnerName, r.reason || '', r.refundMethod, r.totalAmount]),
            )
          }
        />

        <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/40">
          <div>
            <h2 className="text-sm font-bold text-slate-900">{heading.title}</h2>
            <p className="text-[11px] text-slate-500">{heading.desc}</p>
          </div>
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            {([['all', 'Semua'], ['penjualan', 'Retur Jual'], ['pembelian', 'Retur Beli']] as const).map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterType(k)}
                className={`px-3 py-1 text-xs font-semibold rounded-md whitespace-nowrap ${
                  filterType === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        {/* Icon-badge KPI strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <button type="button" onClick={() => setFilterType('all')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
            <span className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <RotateCcw className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Total Dokumen Retur</div>
              <div className="text-sm font-bold text-slate-900 tabular-nums">{formatNumber(stats.totalCount)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setFilterType('all')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-blue-50/40">
            <span className="w-8 h-8 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Banknote className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Total Nilai Retur</div>
              <div className="text-sm font-bold text-[#126AB2] tabular-nums truncate">{formatRupiah(stats.totalNilai)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setFilterType('penjualan')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-amber-50/40">
            <span className="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Retur Penjualan ({stats.jualCount})</div>
              <div className="text-sm font-bold text-amber-600 tabular-nums truncate">{formatRupiah(stats.jualSum)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setFilterType('pembelian')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-red-50/40">
            <span className="w-8 h-8 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Retur Pembelian ({stats.beliCount})</div>
              <div className="text-sm font-bold text-red-600 tabular-nums truncate">{formatRupiah(stats.beliSum)}</div>
            </div>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Jenis</th>
                <th className="px-4 py-2.5">No. Retur / Waktu</th>
                <th className="px-4 py-2.5">No. Ref</th>
                <th className="px-4 py-2.5">Pihak</th>
                <th className="px-4 py-2.5">Barang &amp; Alasan</th>
                <th className="px-4 py-2.5">Metode</th>
                <th className="px-4 py-2.5 text-right">Nilai</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-xs text-slate-400">Belum ada catatan retur pada kategori ini.</td></tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase ${r.returnType === 'penjualan' ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-red-50 text-red-600 border border-red-200'}`}>
                        Retur {r.returnType === 'penjualan' ? 'Jual' : 'Beli'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-mono text-xs font-bold text-[#126AB2]">{r.returnNo}</div>
                      <div className="text-[10.5px] text-slate-500">{formatDateTime(r.returnedAt)}</div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">{r.refInvoiceNo || '-'}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{r.partnerName}</td>
                    <td className="px-4 py-2.5">
                      <div className="text-slate-800">{r.items.map((it) => `${it.name} (${it.qty} ${it.unitName})`).join(', ')}</div>
                      <div className="text-[10.5px] text-slate-500">{r.reason || '-'}</div>
                    </td>
                    <td className="px-4 py-2.5 uppercase text-[10.5px] font-semibold text-slate-500">{r.refundMethod.replace('_', ' ')}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-slate-900">{formatRupiah(r.totalAmount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!selectedProd) return;
              const q = Math.max(1, Number(qty) || 1);
              const price = returnType === 'penjualan' ? selectedProd.sellPrice : selectedProd.purchasePrice;
              const total = q * price;
              await onCreateReturn({
                returnNo: generateInvoiceNo(returnType === 'penjualan' ? 'RTJ' : 'RTB'),
                returnType,
                refInvoiceNo: clampStr(refInvoiceNo, 60),
                refId: '',
                partnerName: clampStr(partnerName || (returnType === 'penjualan' ? 'Pelanggan Umum' : 'Supplier'), 120),
                branchId: activeBranchId || 'cab-utama',
                items: [{ productId: selectedProd.id, name: selectedProd.name, unitName: selectedProd.unitName, qty: q, price, subtotal: total }],
                totalAmount: total,
                reason: clampStr(reason, 300),
                refundMethod,
                returnedAt: new Date().toISOString(),
              });
              setPartnerName(''); setRefInvoiceNo(''); setReason(''); setQty('1');
              setModalOpen(false);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl text-xs"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Tambah Dokumen Retur</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button type="button" onClick={() => setReturnType('penjualan')} className={`py-1.5 text-xs font-semibold rounded-md ${returnType === 'penjualan' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>Retur Penjualan</button>
                <button type="button" onClick={() => setReturnType('pembelian')} className={`py-1.5 text-xs font-semibold rounded-md ${returnType === 'pembelian' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>Retur Pembelian</button>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">No. Nota Referensi (Opsional)</label>
                <input value={refInvoiceNo} onChange={(e) => setRefInvoiceNo(e.target.value)} placeholder="Contoh: PJ-2026..." className="w-full px-3 py-2 font-mono border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{returnType === 'penjualan' ? 'Nama Pelanggan' : 'Nama Supplier'}</label>
                <input required value={partnerName} onChange={(e) => setPartnerName(e.target.value)} placeholder={returnType === 'penjualan' ? 'Pelanggan Umum' : 'Nama Supplier'} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pilih Barang</label>
                <select value={productId} onChange={(e) => setProductId(e.target.value)} className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg">
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Qty</label>
                  <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} className="w-full px-3 py-2 font-mono border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Metode Pengembalian</label>
                  <select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value as 'tunai' | 'transfer' | 'potong_saldo')} className="w-full px-2.5 py-2 bg-white border border-slate-200 rounded-lg">
                    <option value="tunai">Tunai</option>
                    <option value="transfer">Transfer</option>
                    <option value="potong_saldo">Potong Saldo</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Alasan Retur</label>
                <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Mis. kemasan rusak / salah barang" className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-3.5 py-2 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="px-4 py-2 font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg">Simpan Retur</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ------------------- Hutang & Piutang (Bayar Hutang / Terima Piutang) ------------------- */
export function DebtsView({
  sales,
  purchases,
  customers,
  suppliers,
  debtPayments,
  defaultTab = 'piutang',
  onPayDebt,
}: {
  sales: Sale[];
  purchases: Purchase[];
  customers: Customer[];
  suppliers: Supplier[];
  debtPayments: DebtPayment[];
  defaultTab?: 'piutang' | 'hutang' | 'riwayat';
  onPayDebt: (params: {
    debtType: 'piutang' | 'hutang';
    refDocId: string;
    refInvoiceNo: string;
    partnerId?: string;
    partnerName: string;
    currentPaid: number;
    currentRemaining: number;
    partnerBalance?: number;
    amount: number;
    paymentMethod: 'tunai' | 'transfer' | 'qris';
    branchId: string;
    note?: string;
  }) => Promise<void>;
}) {
  const [tab, setTab] = useState<'piutang' | 'hutang' | 'riwayat'>(defaultTab);
  const [search, setSearch] = useState('');
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [sortBy, setSortBy] = useState('remaining_desc');
  const [payTarget, setPayTarget] = useState<{
    type: 'piutang' | 'hutang';
    id: string;
    invoiceNo: string;
    partnerId?: string;
    partnerName: string;
    paid: number;
    remaining: number;
    branchId: string;
  } | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'tunai' | 'transfer' | 'qris'>('tunai');
  const [note, setNote] = useState('');

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  const openReceivables = useMemo(
    () => sales.filter((s) => s.paymentStatus === 'belum_lunas' && s.remainingAmount > 0),
    [sales],
  );
  const openPayables = useMemo(
    () => purchases.filter((p) => p.paymentStatus === 'belum_lunas' && p.remainingAmount > 0),
    [purchases],
  );

  const totalPiutang = openReceivables.reduce((a, b) => a + b.remainingAmount, 0);
  const totalHutang = openPayables.reduce((a, b) => a + b.remainingAmount, 0);
  const paidPiutang = debtPayments.filter((d) => d.debtType === 'piutang').reduce((a, b) => a + b.amount, 0);
  const paidHutang = debtPayments.filter((d) => d.debtType === 'hutang').reduce((a, b) => a + b.amount, 0);
  const overduePiutang = openReceivables.filter((s) => isOverdue(s.dueDate)).length;
  const overdueHutang = openPayables.filter((p) => isOverdue(p.dueDate)).length;

  const filteredReceivables = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...openReceivables]
      .filter((s) => {
        if (onlyOverdue && !isOverdue(s.dueDate)) return false;
        if (!q) return true;
        return s.invoiceNo.toLowerCase().includes(q) || s.customerName.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (sortBy === 'due_asc') return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
        if (sortBy === 'name') return a.customerName.localeCompare(b.customerName);
        return b.remainingAmount - a.remainingAmount;
      });
  }, [openReceivables, search, onlyOverdue, sortBy]);

  const filteredPayables = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...openPayables]
      .filter((p) => {
        if (onlyOverdue && !isOverdue(p.dueDate)) return false;
        if (!q) return true;
        return p.invoiceNo.toLowerCase().includes(q) || p.supplierName.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (sortBy === 'due_asc') return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
        if (sortBy === 'name') return a.supplierName.localeCompare(b.supplierName);
        return b.remainingAmount - a.remainingAmount;
      });
  }, [openPayables, search, onlyOverdue, sortBy]);

  const filteredHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return debtPayments.filter(
      (dp) =>
        !q ||
        dp.refNo.toLowerCase().includes(q) ||
        dp.partnerName.toLowerCase().includes(q) ||
        (dp.refInvoiceNo || '').toLowerCase().includes(q),
    );
  }, [debtPayments, search]);

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari no. nota, pelanggan/supplier..."
          filterActive={onlyOverdue}
          onToggleFilter={() => setOnlyOverdue((v) => !v)}
          sortOptions={[
            { key: 'remaining_desc', label: 'Sisa Terbesar' },
            { key: 'due_asc', label: 'Jatuh Tempo Terdekat' },
            { key: 'name', label: 'Nama (A-Z)' },
          ]}
          sortBy={sortBy}
          onSortChange={setSortBy}
          onExportExcel={() => {
            if (tab === 'piutang') {
              downloadCsv('piutang-rfd-store.csv', ['No Nota', 'Pelanggan', 'Jatuh Tempo', 'Total', 'Dibayar', 'Sisa'], filteredReceivables.map((s) => [s.invoiceNo, s.customerName, s.dueDate || '', s.grandTotal, s.paidAmount, s.remainingAmount]));
            } else if (tab === 'hutang') {
              downloadCsv('hutang-rfd-store.csv', ['No Faktur', 'Supplier', 'Jatuh Tempo', 'Total', 'Dibayar', 'Sisa'], filteredPayables.map((p) => [p.invoiceNo, p.supplierName, p.dueDate || '', p.grandTotal, p.paidAmount, p.remainingAmount]));
            } else {
              downloadCsv('riwayat-pelunasan-rfd-store.csv', ['Ref', 'Jenis', 'Pihak', 'Nota', 'Metode', 'Jumlah'], filteredHistory.map((d) => [d.refNo, d.debtType, d.partnerName, d.refInvoiceNo || '', d.paymentMethod, d.amount]));
            }
          }}
        />

        {/* Icon-badge KPI strip matching video Bayar Hutang / Terima Piutang */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <button type="button" onClick={() => { setTab('piutang'); setOnlyOverdue(false); }} className="flex items-center gap-2.5 px-3.5 py-3 text-left hover:bg-amber-50/40">
            <span className="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Sisa Piutang</div>
              <div className="text-sm font-bold text-amber-600 tabular-nums truncate">{formatRupiah(totalPiutang)}</div>
            </div>
          </button>

          <button type="button" onClick={() => { setTab('hutang'); setOnlyOverdue(false); }} className="flex items-center gap-2.5 px-3.5 py-3 text-left hover:bg-red-50/40">
            <span className="w-8 h-8 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Sisa Hutang</div>
              <div className="text-sm font-bold text-red-600 tabular-nums truncate">{formatRupiah(totalHutang)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab('riwayat')} className="flex items-center gap-2.5 px-3.5 py-3 text-left hover:bg-emerald-50/40">
            <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Sudah Dibayar</div>
              <div className="text-sm font-bold text-emerald-600 tabular-nums truncate">{formatRupiah(tab === 'hutang' ? paidHutang : paidPiutang)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setOnlyOverdue((v) => !v)} className="flex items-center gap-2.5 px-3.5 py-3 text-left hover:bg-red-50/40">
            <span className="w-8 h-8 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Lewat Jatuh Tempo</div>
              <div className={`text-sm font-bold tabular-nums ${(tab === 'hutang' ? overdueHutang : overduePiutang) > 0 ? 'text-red-600' : 'text-slate-900'}`}>
                {formatNumber(tab === 'hutang' ? overdueHutang : overduePiutang)} nota
              </div>
            </div>
          </button>

          <button type="button" onClick={() => setOnlyOverdue(false)} className="flex items-center gap-2.5 px-3.5 py-3 text-left hover:bg-blue-50/40">
            <span className="w-8 h-8 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Transaksi Terbuka</div>
              <div className="text-sm font-bold text-[#126AB2] tabular-nums">{formatNumber(openReceivables.length + openPayables.length)} nota</div>
            </div>
          </button>
        </div>

        <div className="px-3.5 py-2 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            <button type="button" onClick={() => setTab('piutang')} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === 'piutang' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>
              Terima Piutang ({openReceivables.length})
            </button>
            <button type="button" onClick={() => setTab('hutang')} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === 'hutang' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>
              Bayar Hutang ({openPayables.length})
            </button>
            <button type="button" onClick={() => setTab('riwayat')} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === 'riwayat' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>
              Riwayat Bayar ({debtPayments.length})
            </button>
          </div>
          {onlyOverdue && (
            <button type="button" onClick={() => setOnlyOverdue(false)} className="text-[11px] font-semibold text-red-600 hover:underline">
              Hanya lewat jatuh tempo · Reset
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          {tab === 'piutang' && (
            <table className="w-full text-left text-[12px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">No. Nota</th>
                  <th className="px-4 py-2.5">Pelanggan</th>
                  <th className="px-4 py-2.5">Jatuh Tempo</th>
                  <th className="px-4 py-2.5 text-right">Total Nota</th>
                  <th className="px-4 py-2.5 text-right">Sisa Piutang</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredReceivables.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-12 text-center text-xs text-slate-400">Tidak ada piutang pelanggan yang belum lunas.</td></tr>
                ) : (
                  filteredReceivables.map((s) => {
                    const overdue = isOverdue(s.dueDate);
                    return (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${overdue ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                            {overdue ? 'Terlambat' : 'Belum Lunas'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs font-bold text-[#126AB2]">{s.invoiceNo}</td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{s.customerName}</td>
                        <td className={`px-4 py-2.5 font-mono text-xs ${overdue ? 'text-red-600 font-bold' : 'text-slate-600'}`}>{s.dueDate ? formatDate(s.dueDate) : '-'}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{formatRupiah(s.grandTotal)}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-amber-700">{formatRupiah(s.remainingAmount)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setPayTarget({ type: 'piutang', id: s.id, invoiceNo: s.invoiceNo, partnerId: s.customerId, partnerName: s.customerName, paid: s.paidAmount, remaining: s.remainingAmount, branchId: s.branchId });
                              setAmount(String(s.remainingAmount));
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg"
                          >
                            Terima Bayar
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {tab === 'hutang' && (
            <table className="w-full text-left text-[12px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">No. Faktur</th>
                  <th className="px-4 py-2.5">Supplier</th>
                  <th className="px-4 py-2.5">Jatuh Tempo</th>
                  <th className="px-4 py-2.5 text-right">Total Faktur</th>
                  <th className="px-4 py-2.5 text-right">Sisa Hutang</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPayables.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-12 text-center text-xs text-slate-400">Tidak ada hutang supplier yang belum lunas.</td></tr>
                ) : (
                  filteredPayables.map((p) => {
                    const overdue = isOverdue(p.dueDate);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${overdue ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                            {overdue ? 'Terlambat' : 'Belum Lunas'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs font-bold text-[#126AB2]">{p.invoiceNo}</td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{p.supplierName}</td>
                        <td className={`px-4 py-2.5 font-mono text-xs ${overdue ? 'text-red-600 font-bold' : 'text-slate-600'}`}>{p.dueDate ? formatDate(p.dueDate) : '-'}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{formatRupiah(p.grandTotal)}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-red-600">{formatRupiah(p.remainingAmount)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setPayTarget({ type: 'hutang', id: p.id, invoiceNo: p.invoiceNo, partnerId: p.supplierId, partnerName: p.supplierName, paid: p.paidAmount, remaining: p.remainingAmount, branchId: p.branchId });
                              setAmount(String(p.remainingAmount));
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg"
                          >
                            Bayar Hutang
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}

          {tab === 'riwayat' && (
            <table className="w-full text-left text-[12px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Ref</th>
                  <th className="px-4 py-2.5">Jenis</th>
                  <th className="px-4 py-2.5">Pihak / Nota</th>
                  <th className="px-4 py-2.5">Metode</th>
                  <th className="px-4 py-2.5 text-right">Jumlah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistory.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-12 text-center text-xs text-slate-400">Belum ada riwayat pelunasan.</td></tr>
                ) : (
                  filteredHistory.map((dp) => (
                    <tr key={dp.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono text-xs font-bold text-[#126AB2]">{dp.refNo}</td>
                      <td className="px-4 py-2.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${dp.debtType === 'piutang' ? 'bg-amber-50 text-amber-700' : 'bg-red-50 text-red-600'}`}>
                          {dp.debtType}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">{dp.partnerName} · <span className="font-mono text-xs text-slate-500">{dp.refInvoiceNo}</span></td>
                      <td className="px-4 py-2.5 uppercase text-[10.5px] font-semibold text-slate-500">{dp.paymentMethod}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-emerald-700">{formatRupiah(dp.amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const cust = payTarget.type === 'piutang' ? customers.find((c) => c.id === payTarget.partnerId) : undefined;
              const sup = payTarget.type === 'hutang' ? suppliers.find((s) => s.id === payTarget.partnerId) : undefined;
              await onPayDebt({
                debtType: payTarget.type,
                refDocId: payTarget.id,
                refInvoiceNo: payTarget.invoiceNo,
                partnerId: payTarget.partnerId,
                partnerName: payTarget.partnerName,
                currentPaid: payTarget.paid,
                currentRemaining: payTarget.remaining,
                partnerBalance: payTarget.type === 'piutang' ? cust?.receivableBalance : sup?.payableBalance,
                amount: Number(amount) || 0,
                paymentMethod: method,
                branchId: payTarget.branchId,
                note,
              });
              setPayTarget(null); setNote('');
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-sm overflow-hidden shadow-xl"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900">
                {payTarget.type === 'piutang' ? 'Pelunasan Piutang' : 'Pembayaran Hutang'}
              </h3>
              <button type="button" onClick={() => setPayTarget(null)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="text-slate-600 font-medium">{payTarget.partnerName} · <span className="font-mono text-[#126AB2]">{payTarget.invoiceNo}</span></div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nominal Bayar (maks {formatRupiah(payTarget.remaining)})</label>
                <input required type="number" min="1" max={payTarget.remaining} value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-3 py-2 font-mono border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Metode Pembayaran</label>
                <select value={method} onChange={(e) => setMethod(e.target.value as 'tunai' | 'transfer' | 'qris')} className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg">
                  <option value="tunai">Tunai</option>
                  <option value="transfer">Transfer Bank</option>
                  <option value="qris">QRIS</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Catatan</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Catatan pembayaran..." className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setPayTarget(null)} className="px-3 py-1.5 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="px-4 py-1.5 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg">Simpan Bayar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ------------------- Kas Masuk & Keluar ------------------- */
export function CashFlowView({
  mode = 'all',
  cashFlows,
  accounts,
  activeBranchId,
  onSave,
  onDelete,
}: {
  mode?: 'masuk' | 'keluar' | 'all';
  cashFlows: CashFlow[];
  accounts: CashAccount[];
  activeBranchId: string;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [tab, setTab] = useState<'all' | 'masuk' | 'keluar'>(mode);
  const [search, setSearch] = useState('');
  const [showFilter, setShowFilter] = useState(false);
  const [accountFilter, setAccountFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'newest' | 'amount_desc' | 'amount_asc'>('newest');
  const [selectedId, setSelectedId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [flowType, setFlowType] = useState<'masuk' | 'keluar'>(mode === 'masuk' ? 'masuk' : 'keluar');
  const [category, setCategory] = useState(mode === 'masuk' ? 'Modal Tambahan' : 'Biaya Listrik & Air');
  const [accountName, setAccountName] = useState(accounts[0]?.name || 'Kas Laci Toko');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setTab(mode);
    setFlowType(mode === 'masuk' ? 'masuk' : 'keluar');
    setCategory(mode === 'masuk' ? 'Modal Tambahan' : 'Biaya Listrik & Air');
  }, [mode]);

  const totalIn = useMemo(() => cashFlows.filter((c) => c.flowType === 'masuk').reduce((a, b) => a + b.amount, 0), [cashFlows]);
  const totalOut = useMemo(() => cashFlows.filter((c) => c.flowType === 'keluar').reduce((a, b) => a + b.amount, 0), [cashFlows]);
  const inCount = useMemo(() => cashFlows.filter((c) => c.flowType === 'masuk').length, [cashFlows]);
  const outCount = useMemo(() => cashFlows.filter((c) => c.flowType === 'keluar').length, [cashFlows]);
  const accountOptions = useMemo(() => {
    const names = new Set<string>(['Kas Laci Toko', 'Transfer Bank']);
    accounts.filter((a) => a.type !== 'biaya').forEach((a) => names.add(a.name));
    cashFlows.forEach((c) => { if (c.accountName) names.add(c.accountName); });
    return Array.from(names);
  }, [accounts, cashFlows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = cashFlows.filter((c) => {
      if (tab !== 'all' && c.flowType !== tab) return false;
      if (accountFilter !== 'all' && c.accountName !== accountFilter) return false;
      if (!q) return true;
      return (
        c.refNo.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q) ||
        c.accountName.toLowerCase().includes(q)
      );
    });
    list.sort((a, b) => {
      if (sortBy === 'amount_desc') return b.amount - a.amount;
      if (sortBy === 'amount_asc') return a.amount - b.amount;
      return b.transactedAt.localeCompare(a.transactedAt);
    });
    return list;
  }, [cashFlows, tab, accountFilter, search, sortBy]);

  const selected = filtered.find((c) => c.id === selectedId) || null;
  const pageTitle = mode === 'masuk' ? 'Pemasukan Kas' : mode === 'keluar' ? 'Pengeluaran Kas' : 'Arus Kas Masuk & Keluar';
  const pageDesc =
    mode === 'masuk'
      ? 'Catat pendapatan lain-lain, tambahan modal, dan kas masuk di luar transaksi penjualan'
      : mode === 'keluar'
        ? 'Catat biaya operasional, listrik, sewa, perlengkapan, dan pengeluaran kas toko'
        : 'Pantau seluruh transaksi kas masuk, kas keluar, dan saldo bersih operasional toko';

  const openModal = (defaultType?: 'masuk' | 'keluar') => {
    const nextType = defaultType || (mode === 'masuk' ? 'masuk' : mode === 'keluar' ? 'keluar' : tab === 'masuk' ? 'masuk' : 'keluar');
    setFlowType(nextType);
    setCategory(nextType === 'masuk' ? 'Pendapatan Lain-lain' : 'Biaya Operasional');
    setAccountName(accounts.find((a) => a.type !== 'biaya')?.name || 'Kas Laci Toko');
    setAmount('');
    setDescription('');
    setModalOpen(true);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{pageTitle}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{pageDesc}</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel={mode === 'masuk' ? 'Catat Pemasukan' : mode === 'keluar' ? 'Catat Pengeluaran' : 'Tambah Kas'}
          addShortcut="F3"
          onAdd={() => openModal()}
          canDelete={Boolean(selected)}
          onDelete={() => {
            if (!selected) return;
            void onDelete(selected.id);
            setSelectedId('');
          }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari ref, kategori, akun..."
          filterActive={showFilter || accountFilter !== 'all'}
          onToggleFilter={() => setShowFilter((v) => !v)}
          sortOptions={[
            { key: 'newest', label: 'Terbaru' },
            { key: 'amount_desc', label: 'Nominal Tertinggi' },
            { key: 'amount_asc', label: 'Nominal Terendah' },
          ]}
          sortBy={sortBy}
          onSortChange={(k) => setSortBy(k as typeof sortBy)}
          onExportExcel={() =>
            downloadCsv(
              `arus-kas-${tab}-rfd-store.csv`,
              ['Ref', 'Tanggal', 'Jenis', 'Akun', 'Kategori', 'Keterangan', 'Nominal'],
              filtered.map((c) => [c.refNo, formatDateTime(c.transactedAt), c.flowType, c.accountName, c.category, c.description || '', c.amount]),
            )
          }
        />

        {/* Icon-Badge KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setTab(tab === 'masuk' ? 'all' : 'masuk')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${tab === 'masuk' ? 'bg-emerald-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Kas Masuk</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums leading-tight truncate">{formatRupiah(totalIn)}</div>
              <div className="text-[10px] text-slate-400">{formatNumber(inCount)} transaksi</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab(tab === 'keluar' ? 'all' : 'keluar')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${tab === 'keluar' ? 'bg-red-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Kas Keluar</div>
              <div className="text-base font-extrabold text-red-600 tabular-nums leading-tight truncate">{formatRupiah(totalOut)}</div>
              <div className="text-[10px] text-slate-400">{formatNumber(outCount)} transaksi</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('all')}
            className="p-3.5 flex items-center gap-3 text-left hover:bg-slate-50/70 transition-colors"
          >
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Saldo Bersih</div>
              <div className={`text-base font-extrabold tabular-nums leading-tight truncate ${totalIn - totalOut < 0 ? 'text-red-600' : 'text-[#126AB2]'}`}>
                {formatRupiah(totalIn - totalOut)}
              </div>
              <div className="text-[10px] text-slate-400">selisih masuk - keluar</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('all')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${tab === 'all' ? 'bg-slate-50/90' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Catatan</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums leading-tight">{formatNumber(cashFlows.length)}</div>
              <div className="text-[10px] text-slate-400">semua arus kas</div>
            </div>
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="px-3.5 py-2 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            {([
              { key: 'all', label: `Semua (${cashFlows.length})` },
              { key: 'masuk', label: `Kas Masuk (${inCount})` },
              { key: 'keluar', label: `Kas Keluar (${outCount})` },
            ] as const).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                  tab === t.key ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {showFilter && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-600">Akun:</span>
              <select
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                className="h-7 px-2 bg-white border border-slate-200 rounded-lg text-xs"
              >
                <option value="all">Semua Akun</option>
                {accountOptions.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
              {(accountFilter !== 'all' || search) && (
                <button
                  type="button"
                  onClick={() => { setAccountFilter('all'); setSearch(''); }}
                  className="text-[#126AB2] font-semibold hover:underline"
                >
                  Reset
                </button>
              )}
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Ref / Tanggal</th>
                <th className="px-4 py-2.5">Jenis</th>
                <th className="px-4 py-2.5">Kategori &amp; Keterangan</th>
                <th className="px-4 py-2.5">Akun Kas</th>
                <th className="px-4 py-2.5 text-right">Nominal</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-xs text-slate-400">
                    Belum ada catatan arus kas yang cocok.
                  </td>
                </tr>
              ) : (
                filtered.map((cf) => (
                  <tr
                    key={cf.id}
                    onClick={() => setSelectedId(cf.id)}
                    className={`cursor-pointer transition-colors ${selectedId === cf.id ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}
                  >
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="font-mono text-xs font-bold text-[#126AB2]">{cf.refNo}</div>
                      <div className="text-[10.5px] text-slate-500">{formatDateTime(cf.transactedAt)}</div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                          cf.flowType === 'masuk'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-red-50 text-red-600 border-red-200'
                        }`}
                      >
                        {cf.flowType === 'masuk' ? 'Masuk' : 'Keluar'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{cf.category}</div>
                      <div className="text-[10.5px] text-slate-500">{cf.description || '-'}</div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700 whitespace-nowrap">{cf.accountName}</td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                        cf.flowType === 'masuk' ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {cf.flowType === 'masuk' ? '+' : '-'}{formatRupiah(cf.amount)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void onDelete(cf.id);
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                        title="Hapus catatan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Cash Flow Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!Number(amount)) return;
              setSubmitting(true);
              try {
                await onSave({
                  refNo: generateInvoiceNo(flowType === 'masuk' ? 'KM' : 'KK'),
                  flowType,
                  accountId: accounts.find((a) => a.name === accountName)?.id || '',
                  accountName: clampStr(accountName, 100),
                  category: clampStr(category, 80),
                  amount: Math.max(0, Number(amount)),
                  description: clampStr(description, 300),
                  branchId: activeBranchId || 'cab-utama',
                  transactedAt: new Date().toISOString(),
                });
                setModalOpen(false);
              } finally {
                setSubmitting(false);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {flowType === 'masuk' ? 'Catat Pemasukan Kas' : 'Catat Pengeluaran Kas'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400 hover:text-slate-600" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => { setFlowType('masuk'); setCategory('Pendapatan Lain-lain'); }}
                  className={`py-1.5 font-semibold rounded-md transition-colors ${
                    flowType === 'masuk' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Kas Masuk (+)
                </button>
                <button
                  type="button"
                  onClick={() => { setFlowType('keluar'); setCategory('Biaya Listrik & Air'); }}
                  className={`py-1.5 font-semibold rounded-md transition-colors ${
                    flowType === 'keluar' ? 'bg-white text-red-600 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Kas Keluar (-)
                </button>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Akun Kas / Bank</label>
                <select
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
                >
                  {accountOptions.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Kategori *</label>
                <input
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="mis. Biaya Listrik, Sewa Toko, Tambah Modal"
                  className="w-full h-9 px-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Nominal (Rp) *</label>
                <input
                  required
                  type="number"
                  min="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  className="w-full h-9 px-2.5 font-mono text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Keterangan</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Catatan transaksi..."
                  className="w-full px-2.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg disabled:opacity-50"
              >
                Simpan Arus Kas
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ------------------- Stok Opname & Mutasi ------------------- */
export function StockOpnameView({
  mode = 'all',
  products,
  movements,
  onAdjustStock,
}: {
  mode?: 'koreksi' | 'pemakaian' | 'all';
  products: Product[];
  movements: StockMovement[];
  onAdjustStock: (params: {
    product: Product;
    movementType: 'opname' | 'pemakaian' | 'masuk' | 'keluar';
    qtyInput: number;
    reason: string;
  }) => Promise<void>;
}) {
  const physicalProducts = useMemo(() => products.filter((p) => !p.isService), [products]);
  const [tab, setTab] = useState<'all' | 'koreksi' | 'pemakaian'>(mode);
  const [search, setSearch] = useState('');
  const [showFilter, setShowFilter] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | 'opname' | 'pemakaian' | 'masuk' | 'keluar'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'qty_abs'>('newest');
  const [modalOpen, setModalOpen] = useState(false);

  const [productId, setProductId] = useState(physicalProducts[0]?.id || products[0]?.id || '');
  const [movementType, setMovementType] = useState<'opname' | 'pemakaian' | 'masuk' | 'keluar'>(
    mode === 'pemakaian' ? 'pemakaian' : 'opname',
  );
  const [qtyInput, setQtyInput] = useState('0');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setTab(mode);
    setMovementType(mode === 'pemakaian' ? 'pemakaian' : 'opname');
    setTypeFilter('all');
  }, [mode]);

  const prod = products.find((p) => p.id === productId) || physicalProducts[0];
  const stats = useMemo(() => {
    const opnameCount = movements.filter((m) => m.movementType === 'opname').length;
    const pemakaianCount = movements.filter((m) => m.movementType === 'pemakaian').length;
    const adjCount = movements.filter((m) => m.movementType === 'masuk' || m.movementType === 'keluar').length;
    return { total: movements.length, opnameCount, pemakaianCount, adjCount };
  }, [movements]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = movements.filter((m) => {
      if (tab === 'pemakaian' && m.movementType !== 'pemakaian') return false;
      if (tab === 'koreksi' && m.movementType === 'pemakaian') return false;
      if (typeFilter !== 'all' && m.movementType !== typeFilter) return false;
      if (!q) return true;
      return (
        m.refNo.toLowerCase().includes(q) ||
        m.productName.toLowerCase().includes(q) ||
        (m.reason || '').toLowerCase().includes(q)
      );
    });
    list.sort((a, b) => {
      if (sortBy === 'qty_abs') return Math.abs(b.qtyChange) - Math.abs(a.qtyChange);
      return b.movedAt.localeCompare(a.movedAt);
    });
    return list;
  }, [movements, tab, typeFilter, search, sortBy]);

  const pageTitle = mode === 'pemakaian' ? 'Pemakaian Barang Toko' : mode === 'koreksi' ? 'Koreksi Stok & Opname' : 'Stok Opname & Mutasi Barang';
  const pageDesc =
    mode === 'pemakaian'
      ? 'Catat barang dagang yang dipakai untuk kebutuhan operasional internal toko'
      : 'Sesuaikan stok fisik rak vs sistem dan pantau seluruh riwayat penyesuaian stok';

  const openModal = () => {
    const first = physicalProducts[0] || products[0];
    setProductId(first?.id || '');
    const defaultType = mode === 'pemakaian' ? 'pemakaian' : 'opname';
    setMovementType(defaultType);
    setQtyInput(defaultType === 'opname' ? String(first?.stock ?? 0) : '1');
    setReason(defaultType === 'pemakaian' ? 'Pemakaian internal toko' : '');
    setModalOpen(true);
  };

  const previewAfter = useMemo(() => {
    if (!prod) return 0;
    const n = Number(qtyInput) || 0;
    if (movementType === 'opname') return n;
    if (movementType === 'masuk') return prod.stock + n;
    return prod.stock - n;
  }, [prod, qtyInput, movementType]);

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{pageTitle}</h2>
        <p className="text-xs text-slate-500 mt-0.5">{pageDesc}</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel={mode === 'pemakaian' ? 'Catat Pemakaian' : 'Penyesuaian Stok'}
          addShortcut="F3"
          onAdd={openModal}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari ref, barang, alasan..."
          filterActive={showFilter || typeFilter !== 'all'}
          onToggleFilter={() => setShowFilter((v) => !v)}
          sortOptions={[
            { key: 'newest', label: 'Terbaru' },
            { key: 'qty_abs', label: 'Perubahan Terbesar' },
          ]}
          sortBy={sortBy}
          onSortChange={(k) => setSortBy(k as typeof sortBy)}
          onExportExcel={() =>
            downloadCsv(
              `mutasi-stok-${tab}-rfd-store.csv`,
              ['Ref', 'Waktu', 'Barang', 'Jenis', 'Perubahan', 'Stok Akhir', 'Alasan'],
              filtered.map((m) => [m.refNo, formatDateTime(m.movedAt), m.productName, m.movementType, m.qtyChange, m.stockAfter, m.reason || '']),
            )
          }
        />

        {/* Icon-Badge KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => { setTab('all'); setTypeFilter('all'); }}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${tab === 'all' && typeFilter === 'all' ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Total Log Mutasi</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums">{formatNumber(stats.total)}</div>
              <div className="text-[10px] text-slate-400">riwayat stok</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => { setTab('koreksi'); setTypeFilter(typeFilter === 'opname' ? 'all' : 'opname'); }}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${typeFilter === 'opname' ? 'bg-indigo-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Stok Opname</div>
              <div className="text-base font-extrabold text-indigo-700 tabular-nums">{formatNumber(stats.opnameCount)}</div>
              <div className="text-[10px] text-slate-400">hitung fisik</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => { setTab('pemakaian'); setTypeFilter('all'); }}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${tab === 'pemakaian' ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Pemakaian Toko</div>
              <div className="text-base font-extrabold text-amber-700 tabular-nums">{formatNumber(stats.pemakaianCount)}</div>
              <div className="text-[10px] text-slate-400">konsumsi internal</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => { setTab('koreksi'); setTypeFilter('all'); }}
            className="p-3.5 flex items-center gap-3 text-left hover:bg-slate-50/70 transition-colors"
          >
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Penyesuaian +/-</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums">{formatNumber(stats.adjCount)}</div>
              <div className="text-[10px] text-slate-400">koreksi manual</div>
            </div>
          </button>
        </div>

        {/* Tabs & Filter */}
        <div className="px-3.5 py-2 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            <button type="button" onClick={() => { setTab('all'); setTypeFilter('all'); }} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === 'all' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>
              Semua ({stats.total})
            </button>
            <button type="button" onClick={() => { setTab('koreksi'); setTypeFilter('all'); }} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === 'koreksi' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>
              Koreksi / Opname ({stats.opnameCount + stats.adjCount})
            </button>
            <button type="button" onClick={() => { setTab('pemakaian'); setTypeFilter('all'); }} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === 'pemakaian' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>
              Pemakaian ({stats.pemakaianCount})
            </button>
          </div>
          {showFilter && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(['all', 'opname', 'pemakaian', 'masuk', 'keluar'] as const).map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => setTypeFilter(tp)}
                  className={`h-7 px-2.5 rounded-lg border capitalize font-medium ${
                    typeFilter === tp ? 'bg-[#EDF5FC] border-[#126AB2] text-[#126AB2] font-semibold' : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  {tp === 'all' ? 'Semua Jenis' : tp}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Ref / Waktu</th>
                <th className="px-4 py-2.5">Barang &amp; Alasan</th>
                <th className="px-4 py-2.5">Jenis</th>
                <th className="px-4 py-2.5 text-right">Perubahan</th>
                <th className="px-4 py-2.5 text-right">Stok Akhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-12 text-center text-xs text-slate-400">Belum ada log mutasi stok yang cocok.</td></tr>
              ) : (
                filtered.slice(0, 120).map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="font-mono text-xs font-bold text-[#126AB2]">{m.refNo}</div>
                      <div className="text-[10.5px] text-slate-500">{formatDateTime(m.movedAt)}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{m.productName}</div>
                      <div className="text-[10.5px] text-slate-500">{m.reason || '-'}</div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                          m.movementType === 'pemakaian'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : m.movementType === 'opname'
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : m.movementType === 'masuk'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-red-50 text-red-600 border-red-200'
                        }`}
                      >
                        {m.movementType}
                      </span>
                    </td>
                    <td className={`px-4 py-2.5 text-right font-mono tabular-nums font-bold ${m.qtyChange >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                      {m.qtyChange >= 0 ? '+' : ''}{formatNumber(m.qtyChange)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatNumber(m.stockAfter)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adjust Stock Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!prod) return;
              setSubmitting(true);
              try {
                await onAdjustStock({ product: prod, movementType, qtyInput: Number(qtyInput) || 0, reason });
                setModalOpen(false);
              } finally {
                setSubmitting(false);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {movementType === 'pemakaian' ? 'Catat Pemakaian Barang' : 'Penyesuaian / Koreksi Stok'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400 hover:text-slate-600" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Pilih Barang *</label>
                <select
                  value={prod?.id || ''}
                  onChange={(e) => {
                    const next = products.find((p) => p.id === e.target.value);
                    setProductId(e.target.value);
                    if (movementType === 'opname' && next) setQtyInput(String(next.stock));
                  }}
                  className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
                >
                  {(physicalProducts.length > 0 ? physicalProducts : products).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Stok: {formatNumber(p.stock)} {p.unitName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Jenis Penyesuaian</label>
                <select
                  value={movementType}
                  onChange={(e) => {
                    const next = e.target.value as 'opname' | 'pemakaian' | 'masuk' | 'keluar';
                    setMovementType(next);
                    if (next === 'opname' && prod) setQtyInput(String(prod.stock));
                    else setQtyInput('1');
                  }}
                  className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
                >
                  <option value="opname">Stok Opname (Isi Stok Fisik Aktual)</option>
                  <option value="pemakaian">Pemakaian Barang Toko (Kurangi Stok)</option>
                  <option value="masuk">Penyesuaian Masuk (+)</option>
                  <option value="keluar">Penyesuaian Keluar (-)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  {movementType === 'opname' ? 'Jumlah Stok Fisik Sebenarnya' : 'Jumlah Qty'}
                </label>
                <input
                  required
                  type="number"
                  min="0"
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  className="w-full h-9 px-2.5 font-mono text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
                />
              </div>
              {prod && (
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">
                    Stok Saat Ini: <strong className="text-slate-800">{formatNumber(prod.stock)}</strong>
                  </span>
                  <span className="font-bold text-[#126AB2] tabular-nums">
                    Estimasi Akhir: {formatNumber(previewAfter)} {prod.unitName}
                  </span>
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Alasan / Keterangan</label>
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="mis. hitung fisik rak, barang rusak, dipakai toko"
                  className="w-full h-9 px-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting || !prod}
                className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg disabled:opacity-50"
              >
                Proses Penyesuaian
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ------------------- Tutup Kasir / Shift Laci Kas ------------------- */
export function ShiftsView({
  shifts,
  activeShift,
  cashierName,
  onOpenShift,
  onCloseShift,
}: {
  shifts: CashierShift[];
  activeShift?: CashierShift;
  cashierName: string;
  onOpenShift: (openingCash: number) => Promise<void>;
  onCloseShift: (shift: CashierShift, actualCash: number, note: string) => Promise<void>;
}) {
  const [openingCash, setOpeningCash] = useState('300000');
  const [actualCash, setActualCash] = useState('');
  const [note, setNote] = useState('');

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Shift &amp; Laporan Laci Kasir</h2>
        <p className="text-xs text-slate-500 mt-0.5">Rekonsiliasi modal awal, penjualan tunai, dan uang fisik di laci kasir</p>
      </div>

      {activeShift ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Shift Sedang Berjalan · {activeShift.cashierName}</h3>
              <p className="text-xs text-slate-500">Dibuka pada {formatDateTime(activeShift.openedAt)}</p>
            </div>
            <span className="text-xs font-semibold text-emerald-700">Status: Aktif</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <div className="text-xs text-slate-500">Modal Awal Laci</div>
              <div className="text-lg font-mono font-bold tabular-nums">{formatRupiah(activeShift.openingCash)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Penjualan Tunai</div>
              <div className="text-lg font-mono font-bold tabular-nums text-emerald-700">{formatRupiah(activeShift.cashSales)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Non-Tunai (QRIS/Bank)</div>
              <div className="text-lg font-mono font-bold tabular-nums text-[#0B5FD7]">{formatRupiah(activeShift.nonCashSales)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Seharusnya di Laci</div>
              <div className="text-lg font-mono font-bold tabular-nums text-slate-900">{formatRupiah(activeShift.expectedCash)}</div>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onCloseShift(activeShift, Math.max(0, Number(actualCash) || 0), note);
              setActualCash(''); setNote('');
            }}
            className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-100 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Uang Fisik Aktual di Laci (Rp)</label>
              <input required type="number" min="0" value={actualCash} onChange={(e) => setActualCash(e.target.value)} placeholder={String(activeShift.expectedCash)} className="w-full px-3 py-2 font-mono text-sm border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Catatan Tutup Shift</label>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: Setor ke brankas" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            </div>
            <button type="submit" className="px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800">
              Tutup Shift &amp; Rekap
            </button>
          </form>
        </div>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onOpenShift(Math.max(0, Number(openingCash) || 0));
          }}
          className="bg-white border border-slate-200 rounded-xl p-6 max-w-lg space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900">Buka Shift Kasir Baru · {cashierName}</h3>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Modal Awal Laci Kas (Rp)</label>
            <input required type="number" min="0" value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} className="w-full px-3 py-2 font-mono text-sm border border-slate-200 rounded-lg" />
          </div>
          <button type="submit" className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0B5FD7] rounded-lg hover:bg-[#094DB0]">
            Buka Kasir Sekarang
          </button>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Kasir</th>
                <th className="px-4 py-3 font-semibold">Buka / Tutup</th>
                <th className="px-4 py-3 font-semibold text-right">Modal Awal</th>
                <th className="px-4 py-3 font-semibold text-right">Sistem</th>
                <th className="px-4 py-3 font-semibold text-right">Aktual</th>
                <th className="px-4 py-3 font-semibold text-right">Selisih</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shifts.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-500">Belum ada riwayat shift kasir.</td></tr>
              ) : (
                shifts.map((sh) => (
                  <tr key={sh.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium">{sh.cashierName}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{formatDateTime(sh.openedAt)}</div>
                      <div>{sh.closedAt ? formatDateTime(sh.closedAt) : 'Masih dibuka'}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatRupiah(sh.openingCash)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatRupiah(sh.expectedCash)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{sh.status === 'tutup' ? formatRupiah(sh.actualCash || 0) : '-'}</td>
                    <td className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${(sh.difference || 0) < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                      {sh.status === 'tutup' ? formatRupiah(sh.difference || 0) : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
