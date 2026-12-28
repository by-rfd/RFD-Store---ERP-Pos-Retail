import { Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { clampStr, downloadCsv, formatNumber, formatRupiah } from '../lib/format';
import type { Branch, Category, Product, ProductMultiUnit, Unit } from '../types';

interface MasterProductsViewProps {
  products: Product[];
  categories: Category[];
  units: Unit[];
  branches: Branch[];
  onSave: (payload: Record<string, unknown>, existingId?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function MasterProductsView({
  products,
  categories,
  units,
  branches,
  onSave,
  onDelete,
}: MasterProductsViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'empty'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);

  // Form states
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [unitName, setUnitName] = useState('Pcs');
  const [purchasePrice, setPurchasePrice] = useState('0');
  const [sellPrice, setSellPrice] = useState('0');
  const [wholesalePrice, setWholesalePrice] = useState('0');
  const [wholesaleMinQty, setWholesaleMinQty] = useState('10');
  const [stock, setStock] = useState('0');
  const [minStock, setMinStock] = useState('5');
  const [branchId, setBranchId] = useState('');
  const [rackLocation, setRackLocation] = useState('');
  const [status, setStatus] = useState<'aktif' | 'nonaktif'>('aktif');
  const [multiUnits, setMultiUnits] = useState<ProductMultiUnit[]>([]);

  const physicalProducts = useMemo(() => products.filter((p) => !p.isService), [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return physicalProducts.filter((p) => {
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (stockFilter === 'low' && p.stock > p.minStock) return false;
      if (stockFilter === 'empty' && p.stock > 0) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.rackLocation || '').toLowerCase().includes(q)
      );
    });
  }, [physicalProducts, search, categoryFilter, stockFilter]);

  const openCreate = () => {
    setEditing(null);
    setSku(`BRG-${String(physicalProducts.length + 1).padStart(3, '0')}`);
    setBarcode('');
    setName('');
    setCategoryId(categories[0]?.id || '');
    setUnitName(units[0]?.shortName || 'Pcs');
    setPurchasePrice('');
    setSellPrice('');
    setWholesalePrice('');
    setWholesaleMinQty('10');
    setStock('0');
    setMinStock('5');
    setBranchId(branches[0]?.id || '');
    setRackLocation('');
    setStatus('aktif');
    setMultiUnits([]);
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setSku(p.sku);
    setBarcode(p.barcode || '');
    setName(p.name);
    setCategoryId(p.categoryId || '');
    setUnitName(p.unitName);
    setPurchasePrice(String(p.purchasePrice));
    setSellPrice(String(p.sellPrice));
    setWholesalePrice(String(p.wholesalePrice || 0));
    setWholesaleMinQty(String(p.wholesaleMinQty || 0));
    setStock(String(p.stock));
    setMinStock(String(p.minStock));
    setBranchId(p.branchId || branches[0]?.id || '');
    setRackLocation(p.rackLocation || '');
    setStatus(p.status);
    setMultiUnits(p.multiUnits ? [...p.multiUnits] : []);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !sku.trim()) return;
    setSaving(true);
    try {
      const cat = categories.find((c) => c.id === categoryId);
      const cleanMulti = multiUnits
        .filter((m) => m.unitName.trim() && Number(m.conversion) > 0)
        .slice(0, 5)
        .map((m) => ({
          unitName: clampStr(m.unitName, 30),
          conversion: Math.max(1, Number(m.conversion)),
          sellPrice: Math.max(0, Number(m.sellPrice)),
          barcode: clampStr(m.barcode, 64),
        }));

      await onSave(
        {
          sku: clampStr(sku, 60),
          barcode: clampStr(barcode, 64),
          name: clampStr(name, 160),
          categoryId: clampStr(categoryId, 128),
          categoryName: clampStr(cat?.name || '', 80),
          unitName: clampStr(unitName || 'Pcs', 30),
          purchasePrice: Math.max(0, Number(purchasePrice) || 0),
          sellPrice: Math.max(0, Number(sellPrice) || 0),
          wholesalePrice: Math.max(0, Number(wholesalePrice) || 0),
          wholesaleMinQty: Math.max(0, Number(wholesaleMinQty) || 0),
          multiUnits: cleanMulti,
          stock: Number(stock) || 0,
          minStock: Math.max(0, Number(minStock) || 0),
          branchId: clampStr(branchId, 128),
          rackLocation: clampStr(rackLocation, 60),
          isService: false,
          status,
        },
        editing?.id,
      );
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    downloadCsv(
      'master-barang.csv',
      ['SKU', 'Barcode', 'Nama Barang', 'Kategori', 'Rak/Lokasi', 'Satuan', 'Harga Beli', 'Harga Jual', 'Harga Grosir', 'Stok', 'Stok Min', 'Status'],
      filtered.map((p) => [
        p.sku,
        p.barcode || '',
        p.name,
        p.categoryName || '',
        p.rackLocation || '',
        p.unitName,
        p.purchasePrice,
        p.sellPrice,
        p.wholesalePrice || 0,
        p.stock,
        p.minStock,
        p.status,
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Master Barang &amp; Stok</h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {formatNumber(physicalProducts.length)} produk terdaftar · Mendukung barcode, lokasi rak, harga grosir &amp; multi-satuan
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor CSV
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B5FD7] rounded-lg hover:bg-[#094DB0] transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Barang
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama barang, SKU, atau scan barcode..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B5FD7]/20 focus:border-[#0B5FD7]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-[#0B5FD7]"
        >
          <option value="all">Semua Kategori</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start md:self-auto">
          {([
            ['all', 'Semua'],
            ['low', 'Menipis'],
            ['empty', 'Habis'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStockFilter(key)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                stockFilter === key
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">SKU / Barcode</th>
                <th className="px-4 py-3 font-semibold">Nama Barang</th>
                <th className="px-4 py-3 font-semibold">Kategori</th>
                <th className="px-4 py-3 font-semibold text-right">Harga Beli</th>
                <th className="px-4 py-3 font-semibold text-right">Harga Jual</th>
                <th className="px-4 py-3 font-semibold text-right">Grosir</th>
                <th className="px-4 py-3 font-semibold text-right">Stok</th>
                <th className="px-4 py-3 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-xs text-slate-500">
                    Tidak ada barang yang sesuai pencarian. Klik &ldquo;Tambah Barang&rdquo; untuk mendaftarkan produk baru.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const isLow = p.stock <= p.minStock;
                  const margin = p.purchasePrice > 0 ? Math.round(((p.sellPrice - p.purchasePrice) / p.purchasePrice) * 100) : 0;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-slate-900">{p.sku}</div>
                        <div className="font-mono text-[11px] text-slate-500">{p.barcode || '-'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{p.name}</div>
                        <div className="text-[11px] text-slate-500">
                          Satuan dasar: {p.unitName}
                          {p.rackLocation ? ` · Rak: ${p.rackLocation}` : ''}
                          {p.multiUnits && p.multiUnits.length > 0
                            ? ` · +${p.multiUnits.map((m) => `1 ${m.unitName}=${m.conversion}`).join(', ')}`
                            : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{p.categoryName || '-'}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                        {formatRupiah(p.purchasePrice)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-mono tabular-nums font-semibold text-slate-900">
                          {formatRupiah(p.sellPrice)}
                        </div>
                        <div className="text-[11px] text-emerald-700 tabular-nums">+{margin}%</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                        {p.wholesalePrice && p.wholesalePrice > 0 ? (
                          <div>
                            <div>{formatRupiah(p.wholesalePrice)}</div>
                            <div className="text-[11px] text-slate-500">min {p.wholesaleMinQty || 1}</div>
                          </div>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`font-mono tabular-nums font-semibold ${
                            p.stock <= 0 ? 'text-red-600' : isLow ? 'text-amber-700' : 'text-slate-900'
                          }`}
                        >
                          {formatNumber(p.stock)} {p.unitName}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="p-1.5 text-slate-500 hover:text-[#0B5FD7] hover:bg-blue-50 rounded-md"
                            aria-label={`Ubah ${p.name}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(p)}
                            className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md"
                            aria-label={`Hapus ${p.name}`}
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

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editing ? 'Ubah Data Barang' : 'Tambah Barang Baru'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-500 hover:text-slate-900">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kode SKU *</label>
                  <input
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs focus:outline-none focus:border-[#0B5FD7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Barcode</label>
                  <input
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="Opsional (scan barcode)"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs focus:outline-none focus:border-[#0B5FD7]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Barang *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Indomie Goreng Spesial 85g"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FD7]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kategori</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#0B5FD7]"
                  >
                    <option value="">Tanpa Kategori</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Satuan Dasar *</label>
                  <input
                    required
                    list="unit-suggestions"
                    value={unitName}
                    onChange={(e) => setUnitName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FD7]"
                  />
                  <datalist id="unit-suggestions">
                    {units.map((u) => (
                      <option key={u.id} value={u.shortName} />
                    ))}
                    <option value="Pcs" />
                    <option value="Pack" />
                    <option value="Dus" />
                    <option value="Kg" />
                    <option value="Btl" />
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'aktif' | 'nonaktif')}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#0B5FD7]"
                  >
                    <option value="aktif">Aktif</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Harga Beli (HPP)</label>
                  <input
                    type="number"
                    min="0"
                    value={purchasePrice}
                    onChange={(e) => setPurchasePrice(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs tabular-nums focus:outline-none focus:border-[#0B5FD7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Harga Jual Ecer</label>
                  <input
                    type="number"
                    min="0"
                    value={sellPrice}
                    onChange={(e) => setSellPrice(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs tabular-nums focus:outline-none focus:border-[#0B5FD7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Harga Grosir</label>
                  <input
                    type="number"
                    min="0"
                    value={wholesalePrice}
                    onChange={(e) => setWholesalePrice(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs tabular-nums focus:outline-none focus:border-[#0B5FD7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Min. Qty Grosir</label>
                  <input
                    type="number"
                    min="0"
                    value={wholesaleMinQty}
                    onChange={(e) => setWholesaleMinQty(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs tabular-nums focus:outline-none focus:border-[#0B5FD7]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Stok Saat Ini</label>
                  <input
                    type="number"
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs tabular-nums focus:outline-none focus:border-[#0B5FD7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Batas Stok Minimum</label>
                  <input
                    type="number"
                    min="0"
                    value={minStock}
                    onChange={(e) => setMinStock(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs tabular-nums focus:outline-none focus:border-[#0B5FD7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Lokasi Rak / Gudang</label>
                  <input
                    value={rackLocation}
                    onChange={(e) => setRackLocation(e.target.value)}
                    placeholder="Contoh: Rak A1"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-[#0B5FD7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Cabang Utama</label>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#0B5FD7]"
                  >
                    <option value="">Semua Cabang</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Multi-Unit Conversion */}
              <div className="pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">Konversi Multi-Satuan (Maks. 5)</div>
                    <div className="text-[11px] text-slate-500">Contoh: 1 Dus = 40 Pcs dengan harga jual khusus</div>
                  </div>
                  {multiUnits.length < 5 && (
                    <button
                      type="button"
                      onClick={() =>
                        setMultiUnits((prev) => [...prev, { unitName: 'Dus', conversion: 12, sellPrice: 0, barcode: '' }])
                      }
                      className="text-xs font-medium text-[#0B5FD7] hover:underline"
                    >
                      + Tambah Satuan
                    </button>
                  )}
                </div>
                {multiUnits.map((mu, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 mb-2 items-center">
                    <input
                      value={mu.unitName}
                      onChange={(e) => {
                        const copy = [...multiUnits];
                        copy[idx] = { ...copy[idx], unitName: e.target.value };
                        setMultiUnits(copy);
                      }}
                      placeholder="Satuan"
                      className="col-span-3 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                    />
                    <input
                      type="number"
                      min="1"
                      value={mu.conversion}
                      onChange={(e) => {
                        const copy = [...multiUnits];
                        copy[idx] = { ...copy[idx], conversion: Number(e.target.value) };
                        setMultiUnits(copy);
                      }}
                      placeholder="Isi"
                      className="col-span-2 px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-xs tabular-nums"
                    />
                    <input
                      type="number"
                      min="0"
                      value={mu.sellPrice}
                      onChange={(e) => {
                        const copy = [...multiUnits];
                        copy[idx] = { ...copy[idx], sellPrice: Number(e.target.value) };
                        setMultiUnits(copy);
                      }}
                      placeholder="Harga Jual"
                      className="col-span-3 px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-xs tabular-nums"
                    />
                    <input
                      value={mu.barcode || ''}
                      onChange={(e) => {
                        const copy = [...multiUnits];
                        copy[idx] = { ...copy[idx], barcode: e.target.value };
                        setMultiUnits(copy);
                      }}
                      placeholder="Barcode"
                      className="col-span-3 px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setMultiUnits((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 p-1 text-slate-400 hover:text-red-600 justify-self-center"
                      aria-label="Hapus satuan"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0B5FD7] rounded-lg hover:bg-[#094DB0] disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : 'Simpan Barang'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-sm w-full">
            <h3 className="text-sm font-bold text-slate-900 mb-2">Hapus Barang?</h3>
            <p className="text-xs text-slate-600 mb-5">
              Produk <strong>{confirmDelete.name}</strong> akan dihapus dari daftar master barang.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = confirmDelete.id;
                  setConfirmDelete(null);
                  await onDelete(id);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
