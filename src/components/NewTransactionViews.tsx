import { AlertTriangle, ArrowRight, Calendar, CheckCircle2, Clock, Package, Trash2, Truck, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { clampStr, downloadCsv, formatDateTime, formatNumber, formatRupiah, generateInvoiceNo, todayDateInput } from '../lib/format';
import type { Branch, BranchTransfer, Product, PurchaseItem, PurchaseOrder, Supplier } from '../types';
import { DataToolbar } from './DataToolbar';

/* ------------------- Purchase Order (PO) / Pengiriman PO ------------------- */
export function PurchaseOrdersView({
  purchaseOrders,
  products,
  suppliers,
  activeBranchId,
  onCreatePo,
  onUpdatePoStatus,
  onConvertToPurchase,
}: {
  purchaseOrders: PurchaseOrder[];
  products: Product[];
  suppliers: Supplier[];
  activeBranchId: string;
  onCreatePo: (payload: Record<string, unknown>) => Promise<void>;
  onUpdatePoStatus: (po: PurchaseOrder, status: 'draft' | 'dipesan' | 'diterima' | 'batal') => Promise<void>;
  onConvertToPurchase: (params: {
    po: PurchaseOrder;
    paymentMethod: 'tunai' | 'transfer' | 'hutang';
    paidAmount: number;
    dueDate: string;
  }) => Promise<void>;
}) {
  const physicalProducts = useMemo(() => products.filter((p) => !p.isService), [products]);
  const [modalOpen, setModalOpen] = useState(false);
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [expectedDate, setExpectedDate] = useState(todayDateInput());
  const [note, setNote] = useState('');
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [pickProductId, setPickProductId] = useState(physicalProducts[0]?.id || '');
  const [pickQty, setPickQty] = useState('10');

  const [tab, setTab] = useState<'aktif' | 'diterima' | 'semua'>('aktif');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [selectedPoId, setSelectedPoId] = useState<string>('');

  const [receivePo, setReceivePo] = useState<PurchaseOrder | null>(null);
  const [payMethod, setPayMethod] = useState<'tunai' | 'transfer' | 'hutang'>('transfer');
  const [paidInput, setPaidInput] = useState('0');
  const [dueDate, setDueDate] = useState(todayDateInput());
  const [submitting, setSubmitting] = useState(false);

  const subtotal = items.reduce((a, b) => a + b.subtotal, 0);

  const stats = useMemo(() => {
    const nowMs = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const activeList = purchaseOrders.filter((p) => p.status === 'draft' || p.status === 'dipesan');
    const receivedList = purchaseOrders.filter((p) => p.status === 'diterima');
    const waitingOver7 = activeList.filter((p) => {
      const t = Date.parse(p.orderedAt || '');
      return !Number.isNaN(t) && nowMs - t > sevenDaysMs;
    }).length;
    const totalValue = purchaseOrders.filter((p) => p.status !== 'batal').reduce((a, b) => a + b.subtotal, 0);
    return {
      aktifCount: activeList.length,
      totalValue,
      diterimaCount: receivedList.length,
      waitingOver7,
    };
  }, [purchaseOrders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = purchaseOrders.filter((po) => {
      if (tab === 'aktif' && po.status !== 'draft' && po.status !== 'dipesan') return false;
      if (tab === 'diterima' && po.status !== 'diterima') return false;
      if (!q) return true;
      return (
        po.poNo.toLowerCase().includes(q) ||
        po.supplierName.toLowerCase().includes(q) ||
        (po.note || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'highest') return b.subtotal - a.subtotal;
      if (sortBy === 'lowest') return a.subtotal - b.subtotal;
      if (sortBy === 'supplier') return a.supplierName.localeCompare(b.supplierName);
      return (b.orderedAt || '').localeCompare(a.orderedAt || '');
    });
  }, [purchaseOrders, tab, search, sortBy]);

  const selectedPo = filtered.find((p) => p.id === selectedPoId) || filtered[0] || null;

  const addItem = () => {
    const prod = physicalProducts.find((p) => p.id === pickProductId);
    const qty = Math.max(1, Number(pickQty) || 1);
    if (!prod) return;
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.productId === prod.id);
      if (idx >= 0) {
        const copy = [...prev];
        const nextQty = copy[idx].qty + qty;
        copy[idx] = { ...copy[idx], qty: nextQty, subtotal: nextQty * copy[idx].costPrice };
        return copy;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          sku: prod.sku,
          name: prod.name,
          unitName: prod.unitName,
          qty,
          costPrice: prod.purchasePrice,
          subtotal: qty * prod.purchasePrice,
        },
      ];
    });
  };

  const statusBadge: Record<string, string> = {
    draft: 'bg-slate-100 text-slate-700',
    dipesan: 'bg-blue-50 text-[#126AB2] border border-blue-200',
    diterima: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    batal: 'bg-red-50 text-red-600 border border-red-200',
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Buat PO"
          addShortcut="F3"
          onAdd={() => {
            setItems([]);
            setSupplierId(suppliers[0]?.id || '');
            setPickProductId(physicalProducts[0]?.id || '');
            setNote('');
            setModalOpen(true);
          }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari no. PO, supplier, catatan..."
          filterActive={tab !== 'aktif'}
          onToggleFilter={() => setTab((prev) => (prev === 'aktif' ? 'diterima' : prev === 'diterima' ? 'semua' : 'aktif'))}
          sortOptions={[
            { key: 'newest', label: 'Terbaru' },
            { key: 'highest', label: 'Nilai Tertinggi' },
            { key: 'lowest', label: 'Nilai Terendah' },
            { key: 'supplier', label: 'Supplier (A-Z)' },
          ]}
          sortBy={sortBy}
          onSortChange={setSortBy}
          onExportExcel={() =>
            downloadCsv(
              'pengiriman-po-rfd-store.csv',
              ['No PO', 'Tanggal', 'Supplier', 'Item', 'Estimasi Datang', 'Total', 'Status'],
              filtered.map((p) => [p.poNo, p.orderedAt, p.supplierName, p.items.length, p.expectedDate || '', p.subtotal, p.status]),
            )
          }
        />

        {/* Icon-badge KPI strip matching video 01:23 */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setTab('aktif')}
            className="flex items-center gap-3 px-4 py-3 text-left hover:bg-blue-50/40 transition-colors"
          >
            <span className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">PO Aktif</div>
              <div className="text-lg font-bold text-[#126AB2] tabular-nums leading-tight">{formatNumber(stats.aktifCount)}</div>
              <div className="text-[10.5px] text-slate-400">menunggu pengiriman</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('semua')}
            className="flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 transition-colors"
          >
            <span className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Package className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Nilai PO</div>
              <div className="text-base sm:text-lg font-bold text-slate-900 tabular-nums leading-tight truncate">{formatRupiah(stats.totalValue)}</div>
              <div className="text-[10.5px] text-slate-400">semua PO aktif & diterima</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('diterima')}
            className="flex items-center gap-3 px-4 py-3 text-left hover:bg-emerald-50/40 transition-colors"
          >
            <span className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Dikirim / Diterima</div>
              <div className="text-lg font-bold text-emerald-600 tabular-nums leading-tight">{formatNumber(stats.diterimaCount)}</div>
              <div className="text-[10.5px] text-slate-400">sudah masuk stok</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('aktif')}
            className="flex items-center gap-3 px-4 py-3 text-left hover:bg-amber-50/40 transition-colors"
          >
            <span className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Menunggu &gt;7 Hari</div>
              <div className={`text-lg font-bold tabular-nums leading-tight ${stats.waitingOver7 > 0 ? 'text-amber-600' : 'text-slate-900'}`}>
                {formatNumber(stats.waitingOver7)}
              </div>
              <div className="text-[10.5px] text-slate-400">perlu follow-up supplier</div>
            </div>
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            {([
              ['aktif', `Aktif (${stats.aktifCount})`],
              ['diterima', `Dikirim (${stats.diterimaCount})`],
              ['semua', `Semua (${purchaseOrders.length})`],
            ] as const).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  tab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500 font-medium tabular-nums">{filtered.length} dokumen PO</span>
        </div>

        {/* Master-Detail Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[400px]">
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200 divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">
                <Truck className="w-8 h-8 mx-auto mb-2 opacity-40" />
                Tidak ada Purchase Order pada filter ini.
              </div>
            ) : (
              filtered.map((po) => {
                const isSelected = selectedPo?.id === po.id;
                return (
                  <button
                    key={po.id}
                    type="button"
                    onClick={() => setSelectedPoId(po.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors ${
                      isSelected ? 'bg-[#EDF5FC] border-l-4 border-l-[#126AB2]' : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-bold text-[#126AB2]">{po.poNo}</div>
                        <div className="text-sm font-bold text-slate-900 truncate mt-0.5">{po.supplierName}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${statusBadge[po.status] || 'bg-slate-100 text-slate-600'}`}>
                        {po.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-2 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> {po.expectedDate || '-'} · {po.items.length} item
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">{formatRupiah(po.subtotal)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-7 p-5 bg-slate-50/40 flex flex-col">
            {!selectedPo ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-xs text-slate-400 py-16">
                <AlertTriangle className="w-8 h-8 mb-2 opacity-30" />
                Pilih salah satu PO di sebelah kiri untuk melihat detail barang dan memproses pengiriman.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#126AB2]">{selectedPo.poNo}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${statusBadge[selectedPo.status] || 'bg-slate-100 text-slate-600'}`}>
                        {selectedPo.status}
                      </span>
                    </div>
                    <div className="text-base font-bold text-slate-900 mt-1">{selectedPo.supplierName}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Dipesan: {formatDateTime(selectedPo.orderedAt)} · Estimasi Terima: <strong className="text-slate-700">{selectedPo.expectedDate || '-'}</strong>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">Estimasi Total Nilai</div>
                    <div className="text-xl font-bold font-mono text-slate-900 tabular-nums">{formatRupiah(selectedPo.subtotal)}</div>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                    Daftar Barang Dipesan ({selectedPo.items.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="border-b border-slate-100 text-[10.5px] uppercase text-slate-400">
                        <tr>
                          <th className="px-4 py-2">Barang</th>
                          <th className="px-4 py-2 text-right">Qty</th>
                          <th className="px-4 py-2 text-right">Harga Beli</th>
                          <th className="px-4 py-2 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedPo.items.map((it) => (
                          <tr key={it.productId}>
                            <td className="px-4 py-2.5">
                              <div className="font-semibold text-slate-900">{it.name}</div>
                              <div className="text-[10.5px] font-mono text-slate-400">{it.sku}</div>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">{it.qty} {it.unitName}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{formatRupiah(it.costPrice)}</td>
                            <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-slate-900">{formatRupiah(it.subtotal)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {selectedPo.note && (
                  <div className="p-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-600">
                    <span className="font-bold text-slate-800">Catatan:</span> {selectedPo.note}
                  </div>
                )}

                {(selectedPo.status === 'draft' || selectedPo.status === 'dipesan') && (
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setReceivePo(selectedPo);
                        setPayMethod('transfer');
                        setPaidInput(String(selectedPo.subtotal));
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg shadow-xs"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Terima &amp; Jadi Pembelian
                    </button>
                    <button
                      type="button"
                      onClick={() => void onUpdatePoStatus(selectedPo, 'batal')}
                      className="px-4 py-2 text-xs font-semibold text-red-600 bg-white border border-red-200 hover:bg-red-50 rounded-lg"
                    >
                      Batalkan PO
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Create PO Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Buat Purchase Order (PO)</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier</label>
                  <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg">
                    {suppliers.length === 0 && <option value="">Supplier Umum</option>}
                    {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Estimasi Tanggal Terima</label>
                  <input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 items-end p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="flex-1 min-w-[180px]">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Pilih Barang</label>
                  <select value={pickProductId} onChange={(e) => setPickProductId(e.target.value)} className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg">
                    {physicalProducts.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} (stok {p.stock})</option>
                    ))}
                  </select>
                </div>
                <div className="w-24">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Qty</label>
                  <input type="number" min="1" value={pickQty} onChange={(e) => setPickQty(e.target.value)} className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg" />
                </div>
                <button type="button" onClick={addItem} className="px-3 py-1.5 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg">
                  + Tambah
                </button>
              </div>

              {items.length > 0 && (
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {items.map((it, idx) => (
                    <div key={it.productId} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-slate-900 truncate">{it.name}</div>
                        <div className="font-mono text-[11px] text-slate-500">{it.qty} {it.unitName} × {formatRupiah(it.costPrice)}</div>
                      </div>
                      <div className="font-mono font-semibold tabular-nums">{formatRupiah(it.subtotal)}</div>
                      <button type="button" onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))} className="p-1 text-slate-400 hover:text-red-600">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="px-3 py-2.5 bg-slate-50 flex justify-between text-xs font-bold">
                    <span>Estimasi Total PO</span>
                    <span className="font-mono tabular-nums text-[#126AB2]">{formatRupiah(subtotal)}</span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan PO</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: Pengiriman pagi sebelum jam 10" className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-3.5 py-2 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button
                type="button"
                disabled={items.length === 0 || submitting}
                onClick={async () => {
                  setSubmitting(true);
                  try {
                    const sup = suppliers.find((s) => s.id === supplierId);
                    await onCreatePo({
                      poNo: generateInvoiceNo('PO'),
                      branchId: activeBranchId,
                      supplierId: sup?.id || '',
                      supplierName: sup?.name || 'Supplier Umum',
                      items,
                      subtotal,
                      expectedDate,
                      status: 'dipesan',
                      note: clampStr(note, 300),
                      orderedAt: new Date().toISOString(),
                    });
                    setModalOpen(false);
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg disabled:opacity-50"
              >
                Simpan Purchase Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receive PO Modal */}
      {receivePo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <h3 className="text-sm font-bold text-slate-900">Terima Barang dari {receivePo.poNo}</h3>
            <p className="text-xs text-slate-600">
              Stok {receivePo.items.length} jenis barang dari <strong>{receivePo.supplierName}</strong> akan otomatis bertambah sebesar total <strong>{formatRupiah(receivePo.subtotal)}</strong>.
            </p>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Metode Pembayaran</label>
                <select
                  value={payMethod}
                  onChange={(e) => {
                    const v = e.target.value as 'tunai' | 'transfer' | 'hutang';
                    setPayMethod(v);
                    setPaidInput(v === 'hutang' ? '0' : String(receivePo.subtotal));
                  }}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg"
                >
                  <option value="transfer">Transfer Bank (Lunas)</option>
                  <option value="tunai">Tunai Kas Toko (Lunas)</option>
                  <option value="hutang">Tempo / Hutang Supplier</option>
                </select>
              </div>
              {payMethod === 'hutang' && (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">DP / Dibayar Awal (Rp)</label>
                    <input type="number" min="0" value={paidInput} onChange={(e) => setPaidInput(e.target.value)} className="w-full px-3 py-2 font-mono border border-slate-200 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Jatuh Tempo</label>
                    <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
                  </div>
                </>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReceivePo(null)} className="px-3.5 py-2 text-xs border border-slate-200 rounded-lg">Batal</button>
              <button
                type="button"
                disabled={submitting}
                onClick={async () => {
                  setSubmitting(true);
                  try {
                    await onConvertToPurchase({
                      po: receivePo,
                      paymentMethod: payMethod,
                      paidAmount: Number(paidInput) || 0,
                      dueDate,
                    });
                    setReceivePo(null);
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                Konfirmasi Terima &amp; Tambah Stok
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------- Transfer Stok Antar Cabang / Mutasi Barang ------------------- */
export function BranchTransfersView({
  transfers,
  branches,
  products,
  onCreateTransfer,
  onMarkReceived,
}: {
  transfers: BranchTransfer[];
  branches: Branch[];
  products: Product[];
  onCreateTransfer: (params: { transfer: Omit<BranchTransfer, 'id' | 'ownerId'>; product: Product }) => Promise<void>;
  onMarkReceived: (t: BranchTransfer) => Promise<void>;
}) {
  const physicalProducts = useMemo(() => products.filter((p) => !p.isService), [products]);
  const [tab, setTab] = useState<'all' | 'dikirim' | 'diterima'>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'qty_desc'>('newest');
  const [modalOpen, setModalOpen] = useState(false);

  const [fromBranchId, setFromBranchId] = useState(branches[0]?.id || '');
  const [toBranchId, setToBranchId] = useState(branches[1]?.id || branches[0]?.id || '');
  const [productId, setProductId] = useState(physicalProducts[0]?.id || '');
  const [qty, setQty] = useState('5');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const stats = useMemo(() => {
    const dikirim = transfers.filter((t) => t.status === 'dikirim').length;
    const diterima = transfers.filter((t) => t.status === 'diterima').length;
    const totalQty = transfers.reduce((a, b) => a + b.qty, 0);
    return { total: transfers.length, dikirim, diterima, totalQty };
  }, [transfers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = transfers.filter((t) => {
      if (tab !== 'all' && t.status !== tab) return false;
      if (!q) return true;
      return (
        t.transferNo.toLowerCase().includes(q) ||
        t.productName.toLowerCase().includes(q) ||
        t.fromBranchName.toLowerCase().includes(q) ||
        t.toBranchName.toLowerCase().includes(q)
      );
    });
    list.sort((a, b) => {
      if (sortBy === 'qty_desc') return b.qty - a.qty;
      return b.transferredAt.localeCompare(a.transferredAt);
    });
    return list;
  }, [transfers, tab, search, sortBy]);

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Mutasi Barang / Transfer Cabang</h2>
        <p className="text-xs text-slate-500 mt-0.5">Catat perpindahan persediaan barang dari satu outlet ke outlet lainnya</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Buat Transfer"
          addShortcut="F3"
          onAdd={() => {
            setErr('');
            setFromBranchId(branches[0]?.id || '');
            setToBranchId(branches[1]?.id || branches[0]?.id || '');
            setProductId(physicalProducts[0]?.id || '');
            setQty('5');
            setNote('');
            setModalOpen(true);
          }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari no transfer, barang, cabang..."
          sortOptions={[
            { key: 'newest', label: 'Terbaru' },
            { key: 'qty_desc', label: 'Qty Terbesar' },
          ]}
          sortBy={sortBy}
          onSortChange={(k) => setSortBy(k as typeof sortBy)}
          onExportExcel={() =>
            downloadCsv(
              'mutasi-barang-rfd-store.csv',
              ['No. Transfer', 'Tanggal', 'Dari', 'Ke', 'Barang', 'Qty', 'Satuan', 'Status', 'Catatan'],
              filtered.map((t) => [t.transferNo, formatDateTime(t.transferredAt), t.fromBranchName, t.toBranchName, t.productName, t.qty, t.unitName, t.status, t.note || '']),
            )
          }
        />

        {/* Icon-Badge KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200 bg-white">
          <button type="button" onClick={() => setTab('all')} className={`p-3.5 flex items-center gap-3 text-left transition-colors ${tab === 'all' ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Total Mutasi</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums">{formatNumber(stats.total)}</div>
              <div className="text-[10px] text-slate-400">surat jalan</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab(tab === 'dikirim' ? 'all' : 'dikirim')} className={`p-3.5 flex items-center gap-3 text-left transition-colors ${tab === 'dikirim' ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Dalam Pengiriman</div>
              <div className="text-base font-extrabold text-amber-700 tabular-nums">{formatNumber(stats.dikirim)}</div>
              <div className="text-[10px] text-slate-400">menunggu terima</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab(tab === 'diterima' ? 'all' : 'diterima')} className={`p-3.5 flex items-center gap-3 text-left transition-colors ${tab === 'diterima' ? 'bg-emerald-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Sudah Diterima</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums">{formatNumber(stats.diterima)}</div>
              <div className="text-[10px] text-slate-400">selesai mutasi</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab('all')} className="p-3.5 flex items-center gap-3 text-left hover:bg-slate-50/70 transition-colors">
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Total Qty Pindah</div>
              <div className="text-base font-extrabold text-indigo-700 tabular-nums">{formatNumber(stats.totalQty)}</div>
              <div className="text-[10px] text-slate-400">unit barang</div>
            </div>
          </button>
        </div>

        {/* Status Tabs */}
        <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/60 flex items-center gap-1">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            <button type="button" onClick={() => setTab('all')} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === 'all' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>
              Semua ({stats.total})
            </button>
            <button type="button" onClick={() => setTab('dikirim')} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === 'dikirim' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>
              Dikirim ({stats.dikirim})
            </button>
            <button type="button" onClick={() => setTab('diterima')} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === 'diterima' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>
              Diterima ({stats.diterima})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">No. Transfer</th>
                <th className="px-4 py-2.5">Rute Cabang</th>
                <th className="px-4 py-2.5">Barang</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-xs text-slate-400">Belum ada riwayat transfer stok antar cabang.</td></tr>
              ) : (
                filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="font-mono text-xs font-bold text-[#126AB2]">{t.transferNo}</div>
                      <div className="text-[10.5px] text-slate-500">{formatDateTime(t.transferredAt)}</div>
                    </td>
                    <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <span className="font-medium text-slate-800">{t.fromBranchName}</span>
                        <ArrowRight className="w-3 h-3 text-slate-400" />
                        <span className="font-semibold text-[#126AB2]">{t.toBranchName}</span>
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{t.productName}</div>
                      {t.note && <div className="text-[10.5px] text-slate-400">{t.note}</div>}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold">{formatNumber(t.qty)} {t.unitName}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                          t.status === 'diterima'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {t.status === 'dikirim' && (
                        <button
                          type="button"
                          onClick={() => void onMarkReceived(t)}
                          className="h-7 px-2.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                        >
                          Tandai Diterima
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Transfer Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setErr('');
              const from = branches.find((b) => b.id === fromBranchId);
              const to = branches.find((b) => b.id === toBranchId);
              const prod = physicalProducts.find((p) => p.id === productId);
              if (!from || !to || !prod) {
                setErr('Pilih cabang asal, tujuan, dan barang terlebih dulu.');
                return;
              }
              if (from.id === to.id) {
                setErr('Cabang asal dan tujuan tidak boleh sama.');
                return;
              }
              setSubmitting(true);
              try {
                await onCreateTransfer({
                  transfer: {
                    transferNo: generateInvoiceNo('TRF'),
                    fromBranchId: from.id,
                    fromBranchName: from.name,
                    toBranchId: to.id,
                    toBranchName: to.name,
                    productId: prod.id,
                    productName: prod.name,
                    qty: Math.max(1, Number(qty) || 1),
                    unitName: prod.unitName,
                    status: 'dikirim',
                    note: clampStr(note, 300),
                    transferredAt: new Date().toISOString(),
                  },
                  product: prod,
                });
                setModalOpen(false);
              } finally {
                setSubmitting(false);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Buat Surat Jalan Mutasi Stok</h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400 hover:text-slate-600" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Dari Cabang *</label>
                  <select value={fromBranchId} onChange={(e) => setFromBranchId(e.target.value)} className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]">
                    {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Ke Cabang *</label>
                  <select value={toBranchId} onChange={(e) => setToBranchId(e.target.value)} className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]">
                    {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Barang *</label>
                <select value={productId} onChange={(e) => setProductId(e.target.value)} className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]">
                  {physicalProducts.map((p) => <option key={p.id} value={p.id}>{p.name} (stok {formatNumber(p.stock)})</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Jumlah Transfer *</label>
                <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} className="w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Keterangan</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: Kurir internal" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]" />
              </div>
              {err && <div className="text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{err}</div>}
              {branches.length < 2 && (
                <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Tambahkan minimal 2 cabang di menu Master Lainnya → Cabang untuk melakukan transfer antar cabang.
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button
                type="submit"
                disabled={branches.length < 2 || submitting}
                className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg disabled:opacity-50"
              >
                Kirim Transfer Stok
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
