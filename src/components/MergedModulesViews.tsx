import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRightLeft,
  Barcode,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  FileSpreadsheet,
  Hammer,
  PackageCheck,
  PackageMinus,
  PackagePlus,
  Plus,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Trash2,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { exportMultiSheetExcel, formatAutoRefNo, loadNumberingConfig } from '../lib/erpUpgradeHelpers';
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
import type {
  Branch,
  CashierShift,
  Customer,
  ModuleKey,
  ModuleRecord,
  Product,
  Sale,
  SaleItem,
  StockMovement,
  Supplier,
} from '../types';
import { DataToolbar } from './DataToolbar';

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

type AdjustStockFn = (params: {
  product: Product;
  movementType: 'opname' | 'pemakaian' | 'masuk' | 'keluar';
  qtyInput: number;
  reason: string;
}) => Promise<void>;

/* =====================================================================
 * 1. PESANAN PENJUALAN (SALES ORDER / SO) -> Konversi ke Penjualan
 * ===================================================================== */
interface SalesOrderPayload {
  customerId: string;
  customerName: string;
  items: SaleItem[];
  note: string;
  shippingCost: number;
  convertedSaleNo?: string;
}

export function SalesOrderView({
  records,
  products,
  customers,
  activeBranchId,
  activeBranchName,
  cashierName,
  activeShift,
  onSaveModule,
  onDeleteModule,
  onConvertToSale,
}: {
  records: ModuleRecord[];
  products: Product[];
  customers: Customer[];
  activeBranchId: string;
  activeBranchName: string;
  cashierName: string;
  activeShift?: CashierShift;
  onSaveModule: SaveModFn;
  onDeleteModule: (id: string) => Promise<void>;
  onConvertToSale: (params: { sale: Omit<Sale, 'id' | 'ownerId'>; customer?: Customer }) => Promise<Sale>;
}) {
  const soRecords = useMemo(() => records.filter((r) => r.module === 'sales_order'), [records]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'dipesan' | 'selesai' | 'batal'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [converting, setConverting] = useState<ModuleRecord | null>(null);

  const [customerId, setCustomerId] = useState(customers[0]?.id || '');
  const [dueDate, setDueDate] = useState(todayDateInput());
  const [shippingCost, setShippingCost] = useState(0);
  const [note, setNote] = useState('');
  const [pickProdId, setPickProdId] = useState(products[0]?.id || '');
  const [pickQty, setPickQty] = useState(1);
  const [items, setItems] = useState<SaleItem[]>([]);

  // Convert to Sale dialog state
  const [payMethod, setPayMethod] = useState<'tunai' | 'transfer' | 'qris' | 'piutang'>('tunai');
  const [paidInput, setPaidInput] = useState('');

  const numberingCfg = useMemo(() => loadNumberingConfig(records), [records]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return soRecords.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        (r.partnerName || '').toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q)
      );
    });
  }, [soRecords, statusFilter, search]);

  const stats = useMemo(() => {
    const open = soRecords.filter((r) => r.status === 'dipesan' || r.status === 'draft');
    const done = soRecords.filter((r) => r.status === 'selesai');
    return {
      total: soRecords.length,
      openCount: open.length,
      openValue: open.reduce((a, b) => a + b.amount, 0),
      doneCount: done.length,
    };
  }, [soRecords]);

  const subtotal = items.reduce((a, b) => a + b.subtotal, 0);
  const grandTotal = subtotal + Math.max(0, Number(shippingCost) || 0);

  const addOrderLine = () => {
    const p = products.find((x) => x.id === pickProdId);
    if (!p) return;
    const qty = Math.max(1, Number(pickQty) || 1);
    const existingIdx = items.findIndex((it) => it.productId === p.id);
    if (existingIdx >= 0) {
      setItems((prev) =>
        prev.map((it, i) =>
          i === existingIdx
            ? {
                ...it,
                qty: it.qty + qty,
                baseQty: (it.qty + qty) * it.conversion,
                subtotal: (it.qty + qty) * it.unitPrice,
              }
            : it,
        ),
      );
    } else {
      setItems((prev) => [
        ...prev,
        {
          productId: p.id,
          sku: p.sku,
          name: p.name,
          unitName: p.unitName,
          conversion: 1,
          qty,
          baseQty: qty,
          unitPrice: p.sellPrice,
          costPrice: p.purchasePrice,
          discount: 0,
          subtotal: qty * p.sellPrice,
          isService: Boolean(p.isService),
        },
      ]);
    }
    setPickQty(1);
  };

  const handleSaveSo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    const cust = customers.find((c) => c.id === customerId);
    const code = formatAutoRefNo(numberingCfg.config.so, soRecords.length + 1, numberingCfg.config);
    const payload: SalesOrderPayload = {
      customerId: cust?.id || '',
      customerName: cust?.name || 'Pelanggan Umum',
      items,
      note,
      shippingCost: Math.max(0, Number(shippingCost) || 0),
    };
    await onSaveModule({
      module: 'sales_order',
      code,
      title: items.map((i) => `${i.qty}x ${i.name}`).join(', ').slice(0, 180),
      partnerName: payload.customerName,
      status: 'dipesan',
      amount: grandTotal,
      secondaryAmount: payload.shippingCost,
      date: new Date().toISOString(),
      dueDate,
      branchId: activeBranchId,
      note: clampStr(note, 300),
      payloadJson: JSON.stringify(payload),
    });
    setItems([]);
    setNote('');
    setShippingCost(0);
    setModalOpen(false);
  };

  const handleConfirmConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!converting) return;
    let parsed: SalesOrderPayload | null = null;
    try {
      parsed = JSON.parse(converting.payloadJson || '{}') as SalesOrderPayload;
    } catch {
      parsed = null;
    }
    const orderItems = parsed?.items || [];
    if (orderItems.length === 0) return;
    const cust = customers.find((c) => c.id === parsed?.customerId);
    const ship = parsed?.shippingCost || converting.secondaryAmount || 0;
    const itemsSub = orderItems.reduce((a, b) => a + b.subtotal, 0);
    const total = itemsSub + ship;
    const costTotal = orderItems.reduce((a, b) => a + (b.costPrice || 0) * b.baseQty, 0);
    const paidNum = payMethod === 'piutang' ? Math.max(0, Math.min(total, Number(paidInput) || 0)) : total;
    const remaining = Math.max(0, total - paidNum);
    const invoiceNo = formatAutoRefNo(numberingCfg.config.sale, Math.floor(Math.random() * 900) + 100, numberingCfg.config);

    const createdSale = await onConvertToSale({
      sale: {
        invoiceNo,
        branchId: activeBranchId || 'cab-utama',
        branchName: activeBranchName,
        customerId: cust?.id || '',
        customerName: parsed?.customerName || converting.partnerName || 'Pelanggan Umum',
        cashierName: cashierName || 'Kasir',
        items: orderItems,
        subtotal: itemsSub,
        discountTotal: 0,
        taxAmount: 0,
        grandTotal: total,
        costTotal,
        paidAmount: paidNum,
        changeAmount: 0,
        remainingAmount: remaining,
        paymentMethod: payMethod,
        paymentStatus: remaining > 0 ? 'belum_lunas' : 'lunas',
        dueDate: remaining > 0 ? converting.dueDate || todayDateInput() : '',
        note: `Konversi dari SO ${converting.code}${ship > 0 ? ` (Ongkir ${formatRupiah(ship)})` : ''}`,
        soldAt: new Date().toISOString(),
      },
      customer: cust,
    });

    await onSaveModule(
      {
        ...converting,
        module: 'sales_order',
        status: 'selesai',
        note: `${converting.note ? converting.note + ' · ' : ''}Faktur: ${createdSale.invoiceNo}`,
        payloadJson: JSON.stringify({ ...parsed, convertedSaleNo: createdSale.invoiceNo }),
      },
      converting.id,
    );
    setConverting(null);
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Pesanan Baru (SO)"
          addShortcut="F3"
          onAdd={() => {
            setCustomerId(customers[0]?.id || '');
            setPickProdId(products[0]?.id || '');
            setItems([]);
            setModalOpen(true);
          }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari no. SO, pelanggan, barang..."
          filterActive={statusFilter !== 'all'}
          onToggleFilter={() =>
            setStatusFilter((p) => (p === 'all' ? 'dipesan' : p === 'dipesan' ? 'selesai' : p === 'selesai' ? 'batal' : 'all'))
          }
          onExportExcel={() =>
            downloadCsv(
              'pesanan-penjualan-so.csv',
              ['No SO', 'Tanggal', 'Pelanggan', 'Item', 'Kirim', 'Status', 'Total'],
              filtered.map((r) => [r.code, r.date, r.partnerName || '', r.title, r.dueDate || '', r.status, r.amount]),
            )
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Total Pesanan (SO)</div>
              <div className="text-sm font-bold text-slate-900 tabular-nums">{formatNumber(stats.total)}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Menunggu Diproses</div>
              <div className="text-sm font-bold text-amber-600 tabular-nums">{formatNumber(stats.openCount)} SO</div>
            </div>
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Nilai Order Terbuka</div>
              <div className="text-sm font-bold text-indigo-600 tabular-nums truncate">{formatRupiah(stats.openValue)}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Sudah Jadi Faktur</div>
              <div className="text-sm font-bold text-emerald-600 tabular-nums">{formatNumber(stats.doneCount)} SO</div>
            </div>
          </div>
        </div>

        <div className="px-3.5 py-2 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            {([['all', 'Semua'], ['dipesan', 'Dipesan'], ['selesai', 'Selesai (Faktur)'], ['batal', 'Dibatalkan']] as const).map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatusFilter(k)}
                className={`px-3 py-1 text-xs font-semibold rounded-md ${statusFilter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
              >
                {l}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500 font-medium tabular-nums">
            {filtered.length} pesanan {activeShift ? `· Shift: ${activeShift.cashierName}` : ''}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">No. SO / Tanggal</th>
                <th className="px-4 py-2.5">Pelanggan</th>
                <th className="px-4 py-2.5">Daftar Item</th>
                <th className="px-4 py-2.5">Target Kirim</th>
                <th className="px-4 py-2.5 text-right">Total</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-xs text-slate-400">Belum ada Pesanan Penjualan (Sales Order).</td></tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          r.status === 'selesai'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : r.status === 'batal'
                              ? 'bg-red-50 text-red-600 border border-red-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-mono text-xs font-bold text-[#126AB2]">{r.code}</div>
                      <div className="text-[10.5px] text-slate-500">{formatDateTime(r.date)}</div>
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{r.partnerName}</td>
                    <td className="px-4 py-2.5">
                      <div className="text-slate-800">{r.title}</div>
                      {r.note && <div className="text-[10.5px] text-slate-400">{r.note}</div>}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">{r.dueDate ? formatDate(r.dueDate) : '-'}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{formatRupiah(r.amount)}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1.5">
                      {(r.status === 'dipesan' || r.status === 'draft') && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setPayMethod('tunai');
                              setPaidInput(String(r.amount));
                              setConverting(r);
                            }}
                            className="px-2.5 py-1 text-[10.5px] font-bold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-md"
                          >
                            Buat Faktur Jual
                          </button>
                          <button
                            type="button"
                            onClick={() => void onSaveModule({ ...r, module: 'sales_order', status: 'batal' }, r.id)}
                            className="text-xs font-semibold text-red-600 hover:underline"
                          >
                            Batal
                          </button>
                        </>
                      )}
                      <button type="button" onClick={() => void onDeleteModule(r.id)} className="text-slate-400 hover:text-red-600">
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create SO Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSaveSo} className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Buat Pesanan Penjualan (Sales Order)</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Pelanggan</label>
                  <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    <option value="">Pelanggan Umum</option>
                    {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tgl Kirim / Deadline</label>
                  <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Estimasi Ongkir (Rp)</label>
                  <input type="number" min="0" value={shippingCost} onChange={(e) => setShippingCost(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-12 gap-2 items-end">
                <div className="col-span-7">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Pilih Barang</label>
                  <select value={pickProdId} onChange={(e) => setPickProdId(e.target.value)} className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded-lg">
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({formatRupiah(p.sellPrice)})</option>)}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Qty</label>
                  <input type="number" min="1" value={pickQty} onChange={(e) => setPickQty(Number(e.target.value) || 1)} className="w-full h-8 px-2 font-mono bg-white border border-slate-200 rounded-lg" />
                </div>
                <button type="button" onClick={addOrderLine} className="col-span-3 h-8 font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg">
                  + Tambah Item
                </button>
              </div>

              <table className="w-full text-xs border-t border-slate-200">
                <tbody className="divide-y divide-slate-100">
                  {items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2 font-semibold text-slate-900">{it.name}</td>
                      <td className="py-2 text-right font-mono">{it.qty} {it.unitName}</td>
                      <td className="py-2 text-right font-mono">{formatRupiah(it.unitPrice)}</td>
                      <td className="py-2 text-right font-mono font-bold">{formatRupiah(it.subtotal)}</td>
                      <td className="py-2 text-right">
                        <button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="text-slate-400 hover:text-red-600">
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-400">Belum ada barang dipilih.</td></tr>}
                </tbody>
              </table>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Catatan Order</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Catatan pengiriman / DP..." className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>Total SO: <strong className="font-mono text-sm text-[#126AB2]">{formatRupiah(grandTotal)}</strong></div>
              <button type="submit" disabled={items.length === 0} className="px-4 py-2 font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg disabled:opacity-50">
                Simpan Pesanan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Convert SO to Sale Modal */}
      {converting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleConfirmConvert} className="bg-white border border-slate-200 rounded-xl w-full max-w-sm shadow-xl overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold">Konversi {converting.code} ke Faktur</h3>
              <button type="button" onClick={() => setConverting(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg flex justify-between font-bold">
                <span>Total Tagihan</span>
                <span className="font-mono text-[#126AB2]">{formatRupiah(converting.amount)}</span>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Metode Pembayaran</label>
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as 'tunai' | 'transfer' | 'qris' | 'piutang')} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                  <option value="tunai">Tunai</option>
                  <option value="transfer">Transfer Bank</option>
                  <option value="qris">QRIS</option>
                  <option value="piutang">Piutang / Tempo</option>
                </select>
              </div>
              {payMethod === 'piutang' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">DP / Uang Muka (Rp)</label>
                  <input type="number" min="0" max={converting.amount} value={paidInput} onChange={(e) => setPaidInput(e.target.value)} className="w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setConverting(null)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Terbitkan Faktur &amp; Potong Stok</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 2. TUKAR TAMBAH (TRADE-IN)
 * ===================================================================== */
export function TradeInView({
  records,
  products,
  customers,
  activeBranchId,
  onSaveModule,
  onDeleteModule,
  onAdjustStock,
}: {
  records: ModuleRecord[];
  products: Product[];
  customers: Customer[];
  activeBranchId: string;
  onSaveModule: SaveModFn;
  onDeleteModule: (id: string) => Promise<void>;
  onAdjustStock: AdjustStockFn;
}) {
  const list = useMemo(() => records.filter((r) => r.module === 'trade_in'), [records]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [customerName, setCustomerName] = useState(customers[0]?.name || 'Pelanggan Umum');
  const [returnItemId, setReturnItemId] = useState(products[0]?.id || '');
  const [returnQty, setReturnQty] = useState(1);
  const [returnCustomVal, setReturnCustomVal] = useState('');
  const [newItemId, setNewItemId] = useState(products[1]?.id || products[0]?.id || '');
  const [newQty, setNewQty] = useState(1);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const retProd = products.find((p) => p.id === returnItemId);
  const newProd = products.find((p) => p.id === newItemId);
  const returnVal = returnCustomVal !== '' ? Math.max(0, Number(returnCustomVal) || 0) : (retProd?.sellPrice || 0) * returnQty;
  const newVal = (newProd?.sellPrice || 0) * newQty;
  const netDiff = newVal - returnVal;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter(
      (r) =>
        !q ||
        r.code.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        (r.partnerName || '').toLowerCase().includes(q),
    );
  }, [list, search]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!retProd || !newProd) return;
    setSaving(true);
    try {
      const code = generateInvoiceNo('TT');
      await onAdjustStock({
        product: retProd,
        movementType: 'masuk',
        qtyInput: returnQty,
        reason: `Tukar Tambah Masuk (${code}) dari ${customerName}`,
      });
      await onAdjustStock({
        product: newProd,
        movementType: 'keluar',
        qtyInput: newQty,
        reason: `Tukar Tambah Pengganti (${code}) ke ${customerName}`,
      });
      await onSaveModule({
        module: 'trade_in',
        code,
        title: `${returnQty}x ${retProd.name} ⇄ ${newQty}x ${newProd.name}`,
        partnerName: customerName || 'Pelanggan Umum',
        status: netDiff >= 0 ? 'tambah_bayar' : 'kembali_uang',
        amount: Math.abs(netDiff),
        secondaryAmount: returnVal,
        date: new Date().toISOString(),
        branchId: activeBranchId,
        note: note || `Masuk: ${formatRupiah(returnVal)} · Keluar: ${formatRupiah(newVal)}`,
        payloadJson: JSON.stringify({
          returnItemId: retProd.id,
          returnItemName: retProd.name,
          returnQty,
          returnVal,
          newItemId: newProd.id,
          newItemName: newProd.name,
          newQty,
          newVal,
          netDiff,
        }),
      });
      setModalOpen(false);
      setNote('');
      setReturnCustomVal('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Tukar Tambah Baru"
          addShortcut="F3"
          onAdd={() => {
            setReturnItemId(products[0]?.id || '');
            setNewItemId(products[1]?.id || products[0]?.id || '');
            setModalOpen(true);
          }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari no. bukti, pelanggan, barang..."
          onExportExcel={() =>
            downloadCsv(
              'tukar-tambah-rfd-store.csv',
              ['Kode', 'Tanggal', 'Pelanggan', 'Detail Tukar', 'Nilai Lama', 'Selisih Bayar'],
              filtered.map((r) => [r.code, r.date, r.partnerName || '', r.title, r.secondaryAmount || 0, r.amount]),
            )
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 divide-x divide-y sm:divide-y-0 divide-slate-100 border-b border-slate-200">
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Transaksi Tukar Tambah</div>
              <div className="text-sm font-bold text-slate-900 tabular-nums">{formatNumber(list.length)}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <PackagePlus className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Nilai Barang Masuk</div>
              <div className="text-sm font-bold text-emerald-600 tabular-nums truncate">
                {formatRupiah(list.reduce((a, b) => a + (b.secondaryAmount || 0), 0))}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Total Selisih Nilai</div>
              <div className="text-sm font-bold text-[#126AB2] tabular-nums truncate">
                {formatRupiah(list.reduce((a, b) => a + b.amount, 0))}
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Kode / Tanggal</th>
                <th className="px-4 py-2.5">Pelanggan</th>
                <th className="px-4 py-2.5">Pertukaran Barang (Masuk ⇄ Keluar)</th>
                <th className="px-4 py-2.5 text-right">Nilai Barang Masuk</th>
                <th className="px-4 py-2.5 text-right">Selisih</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-xs text-slate-400">Belum ada transaksi Tukar Tambah.</td></tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <div className="font-mono text-xs font-bold text-[#126AB2]">{r.code}</div>
                      <div className="text-[10.5px] text-slate-500">{formatDateTime(r.date)}</div>
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{r.partnerName}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-800">{r.title}</div>
                      <div className="text-[10.5px] text-slate-400">{r.note}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700">{formatRupiah(r.secondaryAmount || 0)}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">
                      <span className={r.status === 'tambah_bayar' ? 'text-[#126AB2]' : 'text-amber-700'}>
                        {r.status === 'tambah_bayar' ? 'Bayar +' : 'Kembalian '}
                        {formatRupiah(r.amount)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button type="button" onClick={() => void onDeleteModule(r.id)} className="text-slate-400 hover:text-red-600">
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Transaksi Tukar Tambah Barang</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pelanggan</label>
                <input list="ti-cust-list" required value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
                <datalist id="ti-cust-list">
                  {customers.map((c) => <option key={c.id} value={c.name} />)}
                </datalist>
              </div>
              <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-lg space-y-2">
                <div className="font-bold text-emerald-800">1. Barang Dikembalikan (Stok +)</div>
                <div className="grid grid-cols-12 gap-2">
                  <select value={returnItemId} onChange={(e) => setReturnItemId(e.target.value)} className="col-span-6 h-8 px-2 bg-white border border-slate-200 rounded-lg">
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({formatRupiah(p.sellPrice)})</option>)}
                  </select>
                  <input type="number" min="1" value={returnQty} onChange={(e) => setReturnQty(Math.max(1, Number(e.target.value) || 1))} className="col-span-2 h-8 px-2 font-mono bg-white border border-slate-200 rounded-lg" title="Qty" />
                  <input type="number" min="0" value={returnCustomVal} onChange={(e) => setReturnCustomVal(e.target.value)} placeholder={`Nilai: ${returnVal}`} className="col-span-4 h-8 px-2 font-mono bg-white border border-slate-200 rounded-lg" title="Nilai tukar disepakati" />
                </div>
              </div>
              <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-lg space-y-2">
                <div className="font-bold text-[#126AB2]">2. Barang Pengganti Baru (Stok -)</div>
                <div className="grid grid-cols-12 gap-2">
                  <select value={newItemId} onChange={(e) => setNewItemId(e.target.value)} className="col-span-9 h-8 px-2 bg-white border border-slate-200 rounded-lg">
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({formatRupiah(p.sellPrice)})</option>)}
                  </select>
                  <input type="number" min="1" value={newQty} onChange={(e) => setNewQty(Math.max(1, Number(e.target.value) || 1))} className="col-span-3 h-8 px-2 font-mono bg-white border border-slate-200 rounded-lg" title="Qty" />
                </div>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex justify-between items-center font-bold">
                <span>{netDiff >= 0 ? 'Pelanggan Tambah Bayar' : 'Uang Kembalian ke Pelanggan'}</span>
                <span className="text-sm font-mono text-[#126AB2]">{formatRupiah(Math.abs(netDiff))}</span>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Catatan</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Kondisi barang bekas / alasan tukar..." className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" disabled={saving} className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg disabled:opacity-50">
                Proses Tukar Tambah
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 3. DATA PENGIRIMAN PENJUALAN & EKSPEDISI
 * ===================================================================== */
export function ShippingDataView({
  records,
  sales,
  activeBranchId,
  onSaveModule,
  onDeleteModule,
}: {
  records: ModuleRecord[];
  sales: Sale[];
  activeBranchId: string;
  onSaveModule: SaveModFn;
  onDeleteModule: (id: string) => Promise<void>;
}) {
  const shippings = useMemo(() => records.filter((r) => r.module === 'shipping'), [records]);
  const ekspedisiOptions = useMemo(() => {
    const custom = records
      .filter((r) => r.module === 'lainnya' && r.accountName === 'ekspedisi')
      .map((r) => r.title);
    return Array.from(new Set(['JNE', 'J&T Express', 'SiCepat', 'AnterAja', 'Kurir Toko', ...custom]));
  }, [records]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'dikemas' | 'dikirim' | 'selesai'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ModuleRecord | null>(null);
  const [form, setForm] = useState({
    invoiceNo: sales[0]?.invoiceNo || '',
    customerName: sales[0]?.customerName || '',
    expedition: ekspedisiOptions[0] || 'Kurir Toko',
    trackingNo: '',
    cost: 15000,
    shipDate: todayDateInput(),
    status: 'dikirim',
    note: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shippings.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        (r.partnerName || '').toLowerCase().includes(q) ||
        (r.note || '').toLowerCase().includes(q)
      );
    });
  }, [shippings, statusFilter, search]);

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Input Pengiriman"
          addShortcut="F3"
          onAdd={() => {
            setEditing(null);
            setForm({
              invoiceNo: sales[0]?.invoiceNo || '',
              customerName: sales[0]?.customerName || '',
              expedition: ekspedisiOptions[0] || 'Kurir Toko',
              trackingNo: '',
              cost: 15000,
              shipDate: todayDateInput(),
              status: 'dikirim',
              note: '',
            });
            setModalOpen(true);
          }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari no. resi, faktur, penerima, ekspedisi..."
          filterActive={statusFilter !== 'all'}
          onToggleFilter={() =>
            setStatusFilter((p) => (p === 'all' ? 'dikemas' : p === 'dikemas' ? 'dikirim' : p === 'dikirim' ? 'selesai' : 'all'))
          }
          onExportExcel={() =>
            downloadCsv(
              'pengiriman-penjualan.csv',
              ['No Pengiriman', 'Faktur', 'Penerima', 'Ekspedisi', 'No Resi', 'Ongkir', 'Status', 'Tanggal'],
              filtered.map((r) => [r.code, r.title, r.partnerName || '', r.accountName || '', r.note || '', r.amount, r.status, r.date]),
            )
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <button type="button" onClick={() => setStatusFilter('all')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
            <span className="w-8 h-8 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0"><Truck className="w-4 h-4" /></span>
            <div><div className="text-[10.5px] text-slate-500">Total Pengiriman</div><div className="text-sm font-bold tabular-nums">{formatNumber(shippings.length)}</div></div>
          </button>
          <button type="button" onClick={() => setStatusFilter('dikemas')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-amber-50/40">
            <span className="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0"><Boxes className="w-4 h-4" /></span>
            <div><div className="text-[10.5px] text-slate-500">Sedang Dikemas</div><div className="text-sm font-bold text-amber-600 tabular-nums">{shippings.filter((s) => s.status === 'dikemas').length}</div></div>
          </button>
          <button type="button" onClick={() => setStatusFilter('dikirim')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-indigo-50/40">
            <span className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0"><Truck className="w-4 h-4" /></span>
            <div><div className="text-[10.5px] text-slate-500">Dalam Perjalanan</div><div className="text-sm font-bold text-indigo-600 tabular-nums">{shippings.filter((s) => s.status === 'dikirim').length}</div></div>
          </button>
          <button type="button" onClick={() => setStatusFilter('selesai')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-emerald-50/40">
            <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><PackageCheck className="w-4 h-4" /></span>
            <div><div className="text-[10.5px] text-slate-500">Total Ongkir</div><div className="text-sm font-bold text-emerald-600 tabular-nums">{formatRupiah(shippings.reduce((a, b) => a + b.amount, 0))}</div></div>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Kode / Tanggal</th>
                <th className="px-4 py-2.5">Faktur &amp; Resi</th>
                <th className="px-4 py-2.5">Penerima</th>
                <th className="px-4 py-2.5">Ekspedisi</th>
                <th className="px-4 py-2.5 text-right">Ongkir</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-xs text-slate-400">Belum ada data pengiriman penjualan.</td></tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${r.status === 'selesai' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : r.status === 'dikirim' ? 'bg-blue-50 text-[#126AB2] border border-blue-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-mono font-bold text-[#126AB2]">{r.code}</div>
                      <div className="text-[10.5px] text-slate-500">{formatDate(r.date)}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-mono font-semibold text-slate-900">{r.title}</div>
                      <div className="text-[10.5px] text-slate-500">{r.note || '-'}</div>
                    </td>
                    <td className="px-4 py-2.5 font-semibold">{r.partnerName}</td>
                    <td className="px-4 py-2.5">{r.accountName || '-'}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{formatRupiah(r.amount)}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1.5">
                      {r.status !== 'selesai' && (
                        <button type="button" onClick={() => void onSaveModule({ ...r, module: 'shipping', status: 'selesai' }, r.id)} className="text-emerald-600 font-semibold hover:underline">
                          Selesai
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(r);
                          setForm({
                            invoiceNo: r.title,
                            customerName: r.partnerName || '',
                            expedition: r.accountName || ekspedisiOptions[0],
                            trackingNo: r.note || '',
                            cost: r.amount,
                            shipDate: r.date.slice(0, 10),
                            status: r.status,
                            note: '',
                          });
                          setModalOpen(true);
                        }}
                        className="text-[#126AB2] font-semibold hover:underline"
                      >
                        Edit
                      </button>
                      <button type="button" onClick={() => void onDeleteModule(r.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                    </td>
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
              await onSaveModule(
                {
                  module: 'shipping',
                  code: editing?.code || generateInvoiceNo('SHP'),
                  title: form.invoiceNo || 'Pengiriman Langsung',
                  partnerName: form.customerName || 'Pelanggan Umum',
                  status: form.status,
                  amount: Math.max(0, Number(form.cost) || 0),
                  date: form.shipDate,
                  branchId: activeBranchId,
                  accountName: form.expedition,
                  note: form.trackingNo ? `Resi: ${form.trackingNo}${form.note ? ' · ' + form.note : ''}` : form.note,
                },
                editing?.id,
              );
              setModalOpen(false);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold">{editing ? 'Update Pengiriman' : 'Catat Pengiriman Penjualan'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">No. Faktur Penjualan</label>
                <input
                  list="shp-sales-list"
                  value={form.invoiceNo}
                  onChange={(e) => {
                    const matched = sales.find((s) => s.invoiceNo === e.target.value);
                    setForm({ ...form, invoiceNo: e.target.value, customerName: matched ? matched.customerName : form.customerName });
                  }}
                  className="w-full h-9 px-3 border border-slate-200 rounded-lg font-mono"
                />
                <datalist id="shp-sales-list">{sales.map((s) => <option key={s.id} value={s.invoiceNo}>{s.customerName}</option>)}</datalist>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Penerima / Pelanggan</label>
                <input required value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ekspedisi</label>
                  <select value={form.expedition} onChange={(e) => setForm({ ...form, expedition: e.target.value })} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    {ekspedisiOptions.map((ex) => <option key={ex} value={ex}>{ex}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    <option value="dikemas">Dikemas</option>
                    <option value="dikirim">Dikirim</option>
                    <option value="selesai">Selesai / Diterima</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. Resi</label>
                  <input value={form.trackingNo} onChange={(e) => setForm({ ...form, trackingNo: e.target.value })} placeholder="JP00123..." className="w-full h-9 px-3 font-mono border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ongkir (Rp)</label>
                  <input type="number" min="0" value={form.cost} onChange={(e) => setForm({ ...form, cost: Number(e.target.value) || 0 })} className="w-full h-9 px-3 font-mono border border-slate-200 rounded-lg" />
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan Pengiriman</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 4. PERAKITAN (BOM): PESANAN PERAKITAN & PROSES PERAKITAN / HASIL JADI
 * ===================================================================== */
interface BomComponent {
  productId: string;
  productName: string;
  qtyPerUnit: number;
  unitCost: number;
}

interface PerakitanPayload {
  targetProductId: string;
  targetProductName: string;
  qty: number;
  overheadCost: number;
  components: BomComponent[];
  stockCommitted?: boolean;
}

export function PerakitanView({
  mode = 'order',
  records,
  products,
  activeBranchId,
  onSaveModule,
  onDeleteModule,
  onAdjustStock,
}: {
  mode?: 'order' | 'proses';
  records: ModuleRecord[];
  products: Product[];
  activeBranchId: string;
  onSaveModule: SaveModFn;
  onDeleteModule: (id: string) => Promise<void>;
  onAdjustStock: AdjustStockFn;
}) {
  const [tab, setTab] = useState<'order' | 'proses' | 'selesai'>(mode === 'proses' ? 'proses' : 'order');
  useEffect(() => {
    setTab(mode === 'proses' ? 'proses' : 'order');
  }, [mode]);

  const all = useMemo(() => records.filter((r) => r.module === 'perakitan'), [records]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalKind, setModalKind] = useState<'order' | 'proses' | 'selesai'>('order');
  const [targetProductId, setTargetProductId] = useState(products[0]?.id || '');
  const [qty, setQty] = useState(1);
  const [overheadCost, setOverheadCost] = useState(0);
  const [components, setComponents] = useState<BomComponent[]>([]);
  const [pickCompId, setPickCompId] = useState(products[1]?.id || products[0]?.id || '');
  const [pickCompQty, setPickCompQty] = useState(1);
  const [note, setNote] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((r) => {
      if (r.status !== tab) return false;
      if (!q) return true;
      return r.code.toLowerCase().includes(q) || r.title.toLowerCase().includes(q) || (r.note || '').toLowerCase().includes(q);
    });
  }, [all, tab, search]);

  const materialCostPerUnit = components.reduce((a, c) => a + c.qtyPerUnit * c.unitCost, 0);
  const totalEstimatedHpp = (materialCostPerUnit + overheadCost) * qty;

  const commitPerakitanStock = async (code: string, payload: PerakitanPayload) => {
    for (const comp of payload.components) {
      const prod = products.find((p) => p.id === comp.productId);
      if (prod && !prod.isService) {
        await onAdjustStock({
          product: prod,
          movementType: 'keluar',
          qtyInput: comp.qtyPerUnit * payload.qty,
          reason: `Bahan Perakitan ${code} -> ${payload.targetProductName}`,
        });
      }
    }
    const targetProd = products.find((p) => p.id === payload.targetProductId);
    if (targetProd && !targetProd.isService) {
      await onAdjustStock({
        product: targetProd,
        movementType: 'masuk',
        qtyInput: payload.qty,
        reason: `Hasil Jadi Perakitan ${code}`,
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetProd = products.find((p) => p.id === targetProductId);
    if (!targetProd) return;
    const code = generateInvoiceNo(modalKind === 'order' ? 'ORD-ASM' : 'ASM');
    const payload: PerakitanPayload = {
      targetProductId: targetProd.id,
      targetProductName: targetProd.name,
      qty,
      overheadCost,
      components,
      stockCommitted: modalKind === 'selesai',
    };
    if (modalKind === 'selesai') {
      await commitPerakitanStock(code, payload);
    }
    await onSaveModule({
      module: 'perakitan',
      code,
      title: `${qty}x ${targetProd.name}`,
      partnerName: `${components.length} komponen bahan`,
      status: modalKind,
      amount: totalEstimatedHpp || targetProd.purchasePrice * qty,
      secondaryAmount: qty,
      date: new Date().toISOString(),
      branchId: activeBranchId,
      note: note || `Perakitan ${qty} unit`,
      payloadJson: JSON.stringify(payload),
    });
    setModalOpen(false);
    setComponents([]);
    setNote('');
  };

  const handleMarkDone = async (rec: ModuleRecord) => {
    let payload: PerakitanPayload | null = null;
    try {
      payload = JSON.parse(rec.payloadJson || '{}') as PerakitanPayload;
    } catch {
      payload = null;
    }
    if (payload && !payload.stockCommitted) {
      await commitPerakitanStock(rec.code, payload);
    }
    await onSaveModule(
      {
        ...rec,
        module: 'perakitan',
        status: 'selesai',
        payloadJson: payload ? JSON.stringify({ ...payload, stockCommitted: true }) : rec.payloadJson,
      },
      rec.id,
    );
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel={tab === 'order' ? 'Pesanan Perakitan' : 'Proses Perakitan'}
          addShortcut="F3"
          onAdd={() => {
            setModalKind(tab === 'order' ? 'order' : 'proses');
            setTargetProductId(products[0]?.id || '');
            setPickCompId(products[1]?.id || products[0]?.id || '');
            setComponents([]);
            setQty(1);
            setOverheadCost(0);
            setModalOpen(true);
          }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari no. bukti, item rakitan..."
          onExportExcel={() =>
            downloadCsv(
              'perakitan-rfd-store.csv',
              ['No Bukti', 'Tanggal', 'Item Rakitan', 'Komponen', 'Status', 'Estimasi HPP'],
              all.map((r) => [r.code, r.date, r.title, r.partnerName || '', r.status, r.amount]),
            )
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 divide-x divide-y sm:divide-y-0 divide-slate-100 border-b border-slate-200">
          <button type="button" onClick={() => setTab('order')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-amber-50/40">
            <span className="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0"><ClipboardList className="w-4 h-4" /></span>
            <div><div className="text-[10.5px] text-slate-500">Pesanan Perakitan</div><div className="text-sm font-bold text-amber-600 tabular-nums">{all.filter((x) => x.status === 'order').length}</div></div>
          </button>
          <button type="button" onClick={() => setTab('proses')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-blue-50/40">
            <span className="w-8 h-8 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0"><Hammer className="w-4 h-4" /></span>
            <div><div className="text-[10.5px] text-slate-500">Sedang Dirakit</div><div className="text-sm font-bold text-[#126AB2] tabular-nums">{all.filter((x) => x.status === 'proses').length}</div></div>
          </button>
          <button type="button" onClick={() => setTab('selesai')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-emerald-50/40">
            <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><PackageCheck className="w-4 h-4" /></span>
            <div><div className="text-[10.5px] text-slate-500">Hasil Jadi (Masuk Stok)</div><div className="text-sm font-bold text-emerald-600 tabular-nums">{all.filter((x) => x.status === 'selesai').length}</div></div>
          </button>
        </div>

        <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            {([['order', 'Pesanan Perakitan'], ['proses', 'Proses Rakit'], ['selesai', 'Selesai (Hasil Jadi)']] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setTab(k)} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
                {l}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500 font-medium tabular-nums">{filtered.length} dokumen</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">No. Bukti / Tanggal</th>
                <th className="px-4 py-2.5">Item Rakitan (Hasil Jadi)</th>
                <th className="px-4 py-2.5">Komponen BOM</th>
                <th className="px-4 py-2.5 text-right">Nilai HPP</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-12 text-center text-xs text-slate-400">Belum ada data pada tab ini.</td></tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <div className="font-mono font-bold text-[#126AB2]">{r.code}</div>
                      <div className="text-[10.5px] text-slate-500">{formatDateTime(r.date)}</div>
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{r.title}</td>
                    <td className="px-4 py-2.5">
                      <div>{r.partnerName}</div>
                      <div className="text-[10.5px] text-slate-400">{r.note}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{formatRupiah(r.amount)}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1.5">
                      {r.status === 'order' && (
                        <button type="button" onClick={() => void onSaveModule({ ...r, module: 'perakitan', status: 'proses' }, r.id)} className="px-2.5 py-1 text-[10.5px] font-bold text-white bg-[#126AB2] rounded-md">
                          Mulai Rakit
                        </button>
                      )}
                      {r.status === 'proses' && (
                        <button type="button" onClick={() => void handleMarkDone(r)} className="px-2.5 py-1 text-[10.5px] font-bold text-white bg-emerald-600 rounded-md">
                          Proses Jadi (+Stok)
                        </button>
                      )}
                      <button type="button" onClick={() => void onDeleteModule(r.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-1.5"><Wrench className="w-4 h-4 text-[#126AB2]" /> Form Perakitan Barang (BOM)</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Produk Hasil Jadi</label>
                  <select value={targetProductId} onChange={(e) => setTargetProductId(e.target.value)} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name} (Stok: {p.stock})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Qty Hasil</label>
                  <input type="number" min="1" value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} className="w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tahap Proses</label>
                  <select value={modalKind} onChange={(e) => setModalKind(e.target.value as 'order' | 'proses' | 'selesai')} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    <option value="order">Pesanan Perakitan (Order)</option>
                    <option value="proses">Sedang Dirakit (Proses)</option>
                    <option value="selesai">Langsung Selesai (+Stok Jadi, -Bahan)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Biaya Jasa / Overhead / Unit</label>
                  <input type="number" min="0" value={overheadCost} onChange={(e) => setOverheadCost(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="font-bold text-slate-700">Komponen Bahan Baku per 1 Unit</div>
                <div className="grid grid-cols-12 gap-2">
                  <select value={pickCompId} onChange={(e) => setPickCompId(e.target.value)} className="col-span-7 h-8 px-2 bg-white border border-slate-200 rounded-lg">
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({formatRupiah(p.purchasePrice)})</option>)}
                  </select>
                  <input type="number" min="1" value={pickCompQty} onChange={(e) => setPickCompQty(Math.max(1, Number(e.target.value) || 1))} className="col-span-2 h-8 px-2 font-mono bg-white border border-slate-200 rounded-lg" />
                  <button
                    type="button"
                    onClick={() => {
                      const cp = products.find((p) => p.id === pickCompId);
                      if (!cp) return;
                      setComponents((prev) => [...prev, { productId: cp.id, productName: cp.name, qtyPerUnit: pickCompQty, unitCost: cp.purchasePrice }]);
                    }}
                    className="col-span-3 h-8 font-semibold text-white bg-[#126AB2] rounded-lg"
                  >
                    + Bahan
                  </button>
                </div>
                {components.map((c, idx) => (
                  <div key={idx} className="flex items-center justify-between text-[11px] bg-white px-2.5 py-1.5 rounded border border-slate-200">
                    <span>{c.qtyPerUnit}x {c.productName} ({formatRupiah(c.unitCost)})</span>
                    <button type="button" onClick={() => setComponents((prev) => prev.filter((_, i) => i !== idx))} className="text-red-500"><X className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>

              <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg flex justify-between font-bold">
                <span>Estimasi Total HPP Perakitan</span>
                <span className="font-mono text-[#126AB2]">{formatRupiah(totalEstimatedHpp)}</span>
              </div>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Catatan produksi..." className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan Perakitan</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 5. KONSINYASI MASUK & KELUAR (5-Tab ERP Flow + Cek/BG Lunas)
 * ===================================================================== */
export function KonsinyasiView({
  direction,
  records,
  products,
  suppliers,
  customers,
  activeBranchId,
  onSaveModule,
  onDeleteModule,
  onAdjustStock,
}: {
  direction: 'in' | 'out';
  records: ModuleRecord[];
  products: Product[];
  suppliers: Supplier[];
  customers: Customer[];
  activeBranchId: string;
  onSaveModule: SaveModFn;
  onDeleteModule: (id: string) => Promise<void>;
  onAdjustStock: AdjustStockFn;
}) {
  const modKey: ModuleKey = direction === 'in' ? 'konsinyasi_in' : 'konsinyasi_out';
  const isIn = direction === 'in';
  const all = useMemo(() => records.filter((r) => r.module === modKey), [records, modKey]);

  const [tab, setTab] = useState<'order' | 'main' | 'return' | 'bill' | 'payment'>('main');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);

  const partners = useMemo(
    () => (isIn ? suppliers.map((s) => s.name) : customers.map((c) => c.name)),
    [isIn, suppliers, customers],
  );
  const [partnerName, setPartnerName] = useState(partners[0] || (isIn ? 'Supplier Konsinyasi' : 'Mitra Outlet'));
  const [pickProdId, setPickProdId] = useState(products[0]?.id || '');
  const [pickQty, setPickQty] = useState(10);
  const [note, setNote] = useState('');

  // Payment / BG Cek state
  const [payPartner, setPayPartner] = useState(partners[0] || '');
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<'tunai' | 'transfer' | 'ewallet' | 'cek_bg'>('tunai');
  const [bgNo, setBgNo] = useState('');
  const [bgDue, setBgDue] = useState(todayDateInput());

  const stats = useMemo(() => {
    const mainVal = all.filter((r) => r.status === 'main').reduce((a, b) => a + b.amount, 0);
    const retVal = all.filter((r) => r.status === 'return').reduce((a, b) => a + b.amount, 0);
    const paidVal = all.filter((r) => r.status === 'payment' && r.accountName !== 'BG_PENDING' && r.accountName !== 'BG_TOLAK').reduce((a, b) => a + b.amount, 0);
    const outstanding = Math.max(0, mainVal - retVal - paidVal);
    return { mainVal, retVal, paidVal, outstanding };
  }, [all]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((r) => {
      if (r.status !== tab) return false;
      if (!q) return true;
      return r.code.toLowerCase().includes(q) || r.title.toLowerCase().includes(q) || (r.partnerName || '').toLowerCase().includes(q);
    });
  }, [all, tab, search]);

  const handleSaveConsignDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === pickProdId);
    if (!prod) return;
    const unitPrice = isIn ? prod.purchasePrice : prod.sellPrice;
    const total = pickQty * unitPrice;
    const prefix = tab === 'order' ? 'ORD-K' : tab === 'return' ? 'RET-K' : tab === 'bill' ? 'TAG-K' : 'KS';
    const code = generateInvoiceNo(isIn ? `${prefix}M` : `${prefix}K`);

    if (tab === 'main') {
      await onAdjustStock({
        product: prod,
        movementType: isIn ? 'masuk' : 'keluar',
        qtyInput: pickQty,
        reason: `Konsinyasi ${isIn ? 'Masuk' : 'Keluar'} ${code} - ${partnerName}`,
      });
    } else if (tab === 'return') {
      await onAdjustStock({
        product: prod,
        movementType: isIn ? 'keluar' : 'masuk',
        qtyInput: pickQty,
        reason: `Retur Konsinyasi ${code} - ${partnerName}`,
      });
    }

    await onSaveModule({
      module: modKey,
      code,
      title: `${pickQty}x ${prod.name}`,
      partnerName: partnerName || (isIn ? 'Supplier' : 'Mitra'),
      status: tab,
      amount: total,
      secondaryAmount: pickQty,
      date: new Date().toISOString(),
      branchId: activeBranchId,
      note: note || `Harga satuan ${formatRupiah(unitPrice)}`,
      payloadJson: JSON.stringify({ productId: prod.id, qty: pickQty, unitPrice }),
    });
    setModalOpen(false);
    setNote('');
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel={tab === 'payment' ? 'Catat Bayar / Cek BG' : isIn ? 'Tambah Konsinyasi Masuk' : 'Tambah Konsinyasi Keluar'}
          addShortcut="F3"
          onAdd={() => {
            if (tab === 'payment') {
              setPayPartner(partners[0] || '');
              setPayAmount(stats.outstanding);
              setPayModalOpen(true);
            } else {
              setPickProdId(products[0]?.id || '');
              setPartnerName(partners[0] || (isIn ? 'Supplier Konsinyasi' : 'Mitra Outlet'));
              setModalOpen(true);
            }
          }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari kode, barang, mitra/supplier..."
          onExportExcel={() =>
            downloadCsv(
              `konsinyasi-${direction}.csv`,
              ['Kode', 'Tab', 'Tanggal', 'Partner', 'Barang', 'Nilai', 'Catatan'],
              all.map((r) => [r.code, r.status, r.date, r.partnerName || '', r.title, r.amount, r.note || '']),
            )
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0"><Boxes className="w-4 h-4" /></span>
            <div className="min-w-0"><div className="text-[10.5px] text-slate-500">Total {isIn ? 'Titipan Masuk' : 'Titipan Keluar'}</div><div className="text-sm font-bold text-[#126AB2] tabular-nums truncate">{formatRupiah(stats.mainVal)}</div></div>
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0"><RotateCcw className="w-4 h-4" /></span>
            <div className="min-w-0"><div className="text-[10.5px] text-slate-500">Total Retur Konsinyasi</div><div className="text-sm font-bold text-amber-600 tabular-nums truncate">{formatRupiah(stats.retVal)}</div></div>
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><CheckCircle2 className="w-4 h-4" /></span>
            <div className="min-w-0"><div className="text-[10.5px] text-slate-500">Sudah Dibayar / Lunas</div><div className="text-sm font-bold text-emerald-600 tabular-nums truncate">{formatRupiah(stats.paidVal)}</div></div>
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0"><AlertTriangle className="w-4 h-4" /></span>
            <div className="min-w-0"><div className="text-[10.5px] text-slate-500">{isIn ? 'Sisa Hutang Konsinyasi' : 'Sisa Piutang Konsinyasi'}</div><div className="text-sm font-bold text-red-600 tabular-nums truncate">{formatRupiah(stats.outstanding)}</div></div>
          </div>
        </div>

        <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            {([
              ['order', 'Pesanan'],
              ['main', isIn ? 'Penerimaan Titipan' : 'Pengiriman Titipan'],
              ['return', 'Retur'],
              ['bill', isIn ? 'Tagihan Supplier' : 'Cek & Tagihan Mitra'],
              ['payment', 'Pembayaran & BG/Cek'],
            ] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setTab(k)} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
                {l} ({all.filter((x) => x.status === k).length})
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setPayPartner(partners[0] || '');
              setPayAmount(stats.outstanding);
              setPayModalOpen(true);
            }}
            className="h-7 px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            + Bayar / Setor
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Kode / Tanggal</th>
                <th className="px-4 py-2.5">{isIn ? 'Supplier' : 'Mitra'}</th>
                <th className="px-4 py-2.5">Keterangan Barang / Pembayaran</th>
                <th className="px-4 py-2.5 text-right">Nilai</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-12 text-center text-xs text-slate-400">Belum ada data pada tab ini.</td></tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <div className="font-mono font-bold text-[#126AB2]">{r.code}</div>
                      <div className="text-[10.5px] text-slate-500">{formatDateTime(r.date)}</div>
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{r.partnerName}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-900">{r.title}</div>
                      <div className="text-[10.5px] text-slate-500">
                        {r.accountName === 'BG_PENDING' && <span className="text-amber-700 font-bold mr-1">[BG Belum Cair]</span>}
                        {r.accountName === 'BG_CAIR' && <span className="text-emerald-700 font-bold mr-1">[BG Lunas/Cair]</span>}
                        {r.accountName === 'BG_TOLAK' && <span className="text-red-600 font-bold mr-1">[BG Ditolak]</span>}
                        {r.note}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{formatRupiah(r.amount)}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1.5">
                      {r.status === 'order' && (
                        <button type="button" onClick={() => void onSaveModule({ ...r, module: modKey, status: 'main' }, r.id)} className="text-[#126AB2] font-semibold hover:underline">
                          Proses Titipan
                        </button>
                      )}
                      {r.status === 'main' && (
                        <button type="button" onClick={() => void onSaveModule({ ...r, module: modKey, status: 'bill' }, r.id)} className="text-emerald-600 font-semibold hover:underline">
                          Buat Tagihan
                        </button>
                      )}
                      {r.status === 'payment' && r.accountName === 'BG_PENDING' && (
                        <>
                          <button type="button" onClick={() => void onSaveModule({ ...r, module: modKey, accountName: 'BG_CAIR' }, r.id)} className="text-emerald-600 font-bold hover:underline">Cairkan BG</button>
                          <button type="button" onClick={() => void onSaveModule({ ...r, module: modKey, accountName: 'BG_TOLAK' }, r.id)} className="text-red-600 font-bold hover:underline">Tolak</button>
                        </>
                      )}
                      <button type="button" onClick={() => void onDeleteModule(r.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSaveConsignDoc} className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold">{isIn ? 'Konsinyasi Masuk' : 'Konsinyasi Keluar'} — {tab.toUpperCase()}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{isIn ? 'Supplier Penitip' : 'Mitra / Pelanggan'}</label>
                <input list="ks-partner-list" required value={partnerName} onChange={(e) => setPartnerName(e.target.value)} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
                <datalist id="ks-partner-list">{partners.map((p) => <option key={p} value={p} />)}</datalist>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Barang</label>
                  <select value={pickProdId} onChange={(e) => setPickProdId(e.target.value)} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Qty</label>
                  <input type="number" min="1" value={pickQty} onChange={(e) => setPickQty(Math.max(1, Number(e.target.value) || 1))} className="w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Catatan</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan</button>
            </div>
          </form>
        </div>
      )}

      {payModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveModule({
                module: modKey,
                code: generateInvoiceNo('BYR-KS'),
                title: `${payMethod === 'cek_bg' ? 'Cek/BG ' + bgNo : payMethod.toUpperCase()} — ${payPartner}`,
                partnerName: payPartner,
                status: 'payment',
                amount: Math.max(0, Number(payAmount) || 0),
                date: new Date().toISOString(),
                dueDate: payMethod === 'cek_bg' ? bgDue : '',
                branchId: activeBranchId,
                accountName: payMethod === 'cek_bg' ? 'BG_PENDING' : payMethod.toUpperCase(),
                note: payMethod === 'cek_bg' ? `Jatuh tempo BG: ${bgDue}` : 'Pelunasan konsinyasi',
              });
              setPayModalOpen(false);
              setTab('payment');
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-sm shadow-xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold">Bayar / Setor Konsinyasi</h3>
              <button type="button" onClick={() => setPayModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Partner</label>
                <input required value={payPartner} onChange={(e) => setPayPartner(e.target.value)} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nominal (Rp)</label>
                <input required type="number" min="1" value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value) || 0)} className="w-full h-9 px-3 font-mono border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Metode</label>
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as 'tunai' | 'transfer' | 'ewallet' | 'cek_bg')} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                  <option value="tunai">Tunai</option>
                  <option value="transfer">Transfer Bank</option>
                  <option value="ewallet">E-Wallet / QRIS</option>
                  <option value="cek_bg">Cek / Bilyet Giro</option>
                </select>
              </div>
              {payMethod === 'cek_bg' && (
                <div className="grid grid-cols-2 gap-2">
                  <input required value={bgNo} onChange={(e) => setBgNo(e.target.value)} placeholder="No. BG/Cek" className="h-9 px-2.5 border border-slate-200 rounded-lg font-mono" />
                  <input type="date" value={bgDue} onChange={(e) => setBgDue(e.target.value)} className="h-9 px-2.5 border border-slate-200 rounded-lg" />
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setPayModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 6. PERSEDIAAN UPGRADE: ITEM MASUK/KELUAR, SERIAL IMEI, PERBAIKAN SALDO
 * ===================================================================== */
export function PersediaanUpgradeView({
  initialTab,
  products,
  branches,
  movements,
  records,
  activeBranchId,
  onAdjustStock,
  onSaveModule,
  onDeleteModule,
  onFixProductStock,
}: {
  initialTab: 'inout' | 'serial' | 'perbaikan';
  products: Product[];
  branches: Branch[];
  movements: StockMovement[];
  records: ModuleRecord[];
  activeBranchId: string;
  onAdjustStock: AdjustStockFn;
  onSaveModule: SaveModFn;
  onDeleteModule: (id: string) => Promise<void>;
  onFixProductStock: (productId: string, nextStock: number) => Promise<void>;
}) {
  const [tab, setTab] = useState<'inout' | 'serial' | 'perbaikan'>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const [search, setSearch] = useState('');
  const [ioModalOpen, setIoModalOpen] = useState(false);
  const [ioKind, setIoKind] = useState<'item_in' | 'item_out' | 'opening_stock'>('item_in');
  const [ioProdId, setIoProdId] = useState(products[0]?.id || '');
  const [ioQty, setIoQty] = useState(1);
  const [ioReason, setIoReason] = useState('');

  // Serial state
  const serials = useMemo(() => records.filter((r) => r.module === 'serial_number'), [records]);
  const [serialProdId, setSerialProdId] = useState(products[0]?.id || '');
  const [serialNo, setSerialNo] = useState('');
  const [serialBranch, setSerialBranch] = useState(branches[0]?.name || 'Cabang Utama');
  const [reconciling, setReconciling] = useState(false);

  const ioRecords = useMemo(() => records.filter((r) => r.module === 'item_inout'), [records]);

  const filteredSerials = useMemo(() => {
    const q = search.trim().toLowerCase();
    return serials.filter((s) => !q || s.code.toLowerCase().includes(q) || s.title.toLowerCase().includes(q) || (s.partnerName || '').toLowerCase().includes(q));
  }, [serials, search]);

  const reconciliationRows = useMemo(() => {
    const movementMap = new Map<string, number>();
    movements.forEach((m) => {
      movementMap.set(m.productId, (movementMap.get(m.productId) || 0) + m.qtyChange);
    });
    return products
      .filter((p) => !p.isService)
      .map((p) => {
        const latestMov = movements.find((m) => m.productId === p.id);
        const expectedByMov = latestMov ? latestMov.stockAfter : p.stock;
        const sumDeltas = movementMap.get(p.id) || 0;
        const diff = p.stock - expectedByMov;
        return { product: p, expectedStock: expectedByMov, sumDeltas, diff };
      });
  }, [products, movements]);

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            <button type="button" onClick={() => setTab('inout')} className={`px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1.5 ${tab === 'inout' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
              <ArrowRightLeft className="w-3.5 h-3.5" /> Item Masuk / Keluar / Saldo Awal
            </button>
            <button type="button" onClick={() => setTab('serial')} className={`px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1.5 ${tab === 'serial' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
              <Barcode className="w-3.5 h-3.5" /> Manajemen Serial / IMEI ({serials.length})
            </button>
            <button type="button" onClick={() => setTab('perbaikan')} className={`px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1.5 ${tab === 'perbaikan' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
              <RefreshCw className="w-3.5 h-3.5" /> Perbaikan Saldo Stok
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportMultiSheetExcel(
                  [
                    {
                      name: 'Item Masuk Keluar',
                      rows: ioRecords.map((r) => ({
                        Kode: r.code,
                        Jenis: r.status,
                        Tanggal: r.date,
                        Barang: r.title,
                        Qty: r.secondaryAmount || 0,
                        Keterangan: r.note || '',
                      })),
                    },
                    {
                      name: 'Serial & IMEI',
                      rows: serials.map((s) => ({
                        'Serial/IMEI': s.code,
                        Produk: s.title,
                        Status: s.status,
                        Lokasi: s.accountName || '',
                        Tanggal: s.date,
                        Ref: s.note || '',
                      })),
                    },
                  ],
                  'persediaan-lengkap-rfd.xlsx',
                )
              }
              className="inline-flex items-center gap-1 h-8 px-3 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Export Excel
            </button>
          </div>
        </div>

        {tab === 'inout' && (
          <div>
            <div className="p-3.5 border-b border-slate-100 flex flex-wrap gap-2 bg-slate-50/50">
              <button type="button" onClick={() => { setIoKind('item_in'); setIoModalOpen(true); }} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#126AB2] text-white text-xs font-semibold">
                <PackagePlus className="w-3.5 h-3.5" /> + Item Masuk
              </button>
              <button type="button" onClick={() => { setIoKind('item_out'); setIoModalOpen(true); }} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-amber-600 text-white text-xs font-semibold">
                <PackageMinus className="w-3.5 h-3.5" /> - Item Keluar
              </button>
              <button type="button" onClick={() => { setIoKind('opening_stock'); setIoModalOpen(true); }} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50">
                <Plus className="w-3.5 h-3.5" /> Input Saldo Awal Item
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Kode / Tanggal</th>
                    <th className="px-4 py-2.5">Jenis</th>
                    <th className="px-4 py-2.5">Barang</th>
                    <th className="px-4 py-2.5 text-right">Qty</th>
                    <th className="px-4 py-2.5 text-right">Nilai</th>
                    <th className="px-4 py-2.5 text-right">Hapus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ioRecords.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-12 text-center text-xs text-slate-400">Belum ada dokumen Item Masuk / Keluar / Saldo Awal.</td></tr>
                  ) : (
                    ioRecords.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">
                          <div className="font-mono font-bold text-[#126AB2]">{r.code}</div>
                          <div className="text-[10.5px] text-slate-500">{formatDateTime(r.date)}</div>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${r.status === 'item_in' ? 'bg-emerald-50 text-emerald-700' : r.status === 'item_out' ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-[#126AB2]'}`}>
                            {r.status === 'item_in' ? 'Item Masuk' : r.status === 'item_out' ? 'Item Keluar' : 'Saldo Awal'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">{r.title}</div>
                          <div className="text-[10.5px] text-slate-400">{r.note}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold">{formatNumber(r.secondaryAmount || 0)}</td>
                        <td className="px-4 py-2.5 text-right font-mono">{formatRupiah(r.amount)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <button type="button" onClick={() => void onDeleteModule(r.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'serial' && (
          <div className="p-4 space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const prod = products.find((p) => p.id === serialProdId);
                if (!prod || !serialNo.trim()) return;
                await onSaveModule({
                  module: 'serial_number',
                  code: serialNo.trim(),
                  title: prod.name,
                  partnerName: prod.sku,
                  status: 'tersedia',
                  amount: prod.sellPrice,
                  date: new Date().toISOString(),
                  branchId: activeBranchId,
                  accountName: serialBranch,
                  note: 'Registrasi manual SN / IMEI',
                });
                setSerialNo('');
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl items-end text-xs"
            >
              <div className="sm:col-span-4">
                <label className="block font-semibold text-slate-600 mb-1">Produk</label>
                <select value={serialProdId} onChange={(e) => setSerialProdId(e.target.value)} className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg">
                  {products.filter((p) => !p.isService).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="block font-semibold text-slate-600 mb-1">Nomor Serial / IMEI *</label>
                <input required value={serialNo} onChange={(e) => setSerialNo(e.target.value)} placeholder="Scan atau ketik SN / IMEI..." className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg font-mono" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-600 mb-1">Cabang / Lokasi</label>
                <input value={serialBranch} onChange={(e) => setSerialBranch(e.target.value)} className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg" />
              </div>
              <button type="submit" className="sm:col-span-2 h-9 bg-[#126AB2] text-white font-semibold rounded-lg hover:bg-[#0E5590]">
                + Simpan SN
              </button>
            </form>

            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nomor serial, IMEI, atau nama produk..." className="w-full sm:w-80 h-8 px-3 text-xs border border-slate-200 rounded-lg" />

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-[12px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Nomor Serial / IMEI</th>
                    <th className="px-4 py-2.5">Barang</th>
                    <th className="px-4 py-2.5">Lokasi</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Tgl &amp; Catatan</th>
                    <th className="px-4 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSerials.length === 0 ? (
                    <tr><td colSpan={6} className="px-4 py-10 text-center text-xs text-slate-400">Belum ada nomor serial / IMEI terdaftar. Catat di atas atau ketik &quot;sn:...&quot; di catatan Kasir POS.</td></tr>
                  ) : (
                    filteredSerials.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono font-bold text-[#126AB2]">{s.code}</td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{s.title}</td>
                        <td className="px-4 py-2.5 text-slate-600">{s.accountName || '-'}</td>
                        <td className="px-4 py-2.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${s.status === 'tersedia' ? 'bg-emerald-50 text-emerald-700' : s.status === 'terjual' ? 'bg-blue-50 text-[#126AB2]' : 'bg-amber-50 text-amber-700'}`}>
                            {s.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-[11px] text-slate-500">{formatDate(s.date)} · {s.note || '-'}</td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() =>
                              void onSaveModule(
                                { ...s, module: 'serial_number', status: s.status === 'tersedia' ? 'terjual' : s.status === 'terjual' ? 'retur' : 'tersedia' },
                                s.id,
                              )
                            }
                            className="text-xs font-semibold text-[#126AB2] hover:underline"
                          >
                            Ubah Status
                          </button>
                          <button type="button" onClick={() => void onDeleteModule(s.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'perbaikan' && (
          <div className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs">
              <div>
                <div className="font-bold text-[#126AB2]">Rekonsiliasi Saldo Stok vs Mutasi Kartu Stok</div>
                <div className="text-slate-600">Bandingkan stok saat ini di Master Barang dengan log mutasi terakhir (`stockAfter`) dan sinkronkan jika ada selisih.</div>
              </div>
              <button
                type="button"
                disabled={reconciling}
                onClick={async () => {
                  setReconciling(true);
                  try {
                    for (const row of reconciliationRows) {
                      if (row.diff !== 0) {
                        await onFixProductStock(row.product.id, row.expectedStock);
                      }
                    }
                  } finally {
                    setReconciling(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 bg-[#126AB2] text-white font-semibold rounded-lg hover:bg-[#0E5590] disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${reconciling ? 'animate-spin' : ''}`} /> Sinkronkan Semua Selisih
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-[12px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">SKU / Barang</th>
                    <th className="px-4 py-2.5 text-right">Stok Master</th>
                    <th className="px-4 py-2.5 text-right">Saldo Kartu Stok Terakhir</th>
                    <th className="px-4 py-2.5 text-right">Akumulasi Perubahan</th>
                    <th className="px-4 py-2.5 text-right">Status / Selisih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reconciliationRows.slice(0, 80).map((r) => (
                    <tr key={r.product.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900">{r.product.name}</div>
                        <div className="font-mono text-[10.5px] text-slate-400">{r.product.sku}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold">{formatNumber(r.product.stock)}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatNumber(r.expectedStock)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-500">{r.sumDeltas >= 0 ? `+${r.sumDeltas}` : r.sumDeltas}</td>
                      <td className="px-4 py-2.5 text-right">
                        {r.diff === 0 ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold">Sesuai</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void onFixProductStock(r.product.id, r.expectedStock)}
                            className="px-2.5 py-1 rounded bg-amber-100 text-amber-800 text-[10.5px] font-bold hover:bg-amber-200"
                          >
                            Selisih {r.diff > 0 ? `+${r.diff}` : r.diff} · Perbaiki
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {ioModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const prod = products.find((p) => p.id === ioProdId);
              if (!prod) return;
              const code = generateInvoiceNo(ioKind === 'item_in' ? 'IN' : ioKind === 'item_out' ? 'OUT' : 'SA');
              await onAdjustStock({
                product: prod,
                movementType: ioKind === 'item_in' ? 'masuk' : ioKind === 'item_out' ? 'keluar' : 'opname',
                qtyInput: ioQty,
                reason: ioReason || (ioKind === 'item_in' ? 'Item Masuk Manual' : ioKind === 'item_out' ? 'Item Keluar Manual' : 'Saldo Awal Item'),
              });
              await onSaveModule({
                module: 'item_inout',
                code,
                title: prod.name,
                partnerName: prod.sku,
                status: ioKind,
                amount: prod.purchasePrice * ioQty,
                secondaryAmount: ioQty,
                date: new Date().toISOString(),
                branchId: activeBranchId,
                note: ioReason || '-',
              });
              setIoModalOpen(false);
              setIoReason('');
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {ioKind === 'item_in' ? 'Catat Item Masuk (+)' : ioKind === 'item_out' ? 'Catat Item Keluar (-)' : 'Input Saldo Awal Item'}
              </h3>
              <button type="button" onClick={() => setIoModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pilih Barang</label>
                <select value={ioProdId} onChange={(e) => setIoProdId(e.target.value)} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                  {products.filter((p) => !p.isService).map((p) => <option key={p.id} value={p.id}>{p.name} (Stok: {p.stock})</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{ioKind === 'opening_stock' ? 'Stok Saldo Awal' : 'Jumlah Qty'}</label>
                <input required type="number" min="0" value={ioQty} onChange={(e) => setIoQty(Math.max(0, Number(e.target.value) || 0))} className="w-full h-9 px-3 font-mono border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Keterangan / Alasan</label>
                <input value={ioReason} onChange={(e) => setIoReason(e.target.value)} placeholder="Bonus supplier / sample / stok awal..." className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setIoModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan &amp; Update Stok</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
