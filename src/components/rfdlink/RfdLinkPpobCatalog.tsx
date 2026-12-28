import {
  AlertTriangle,
  Copy,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { downloadExcelTemplateXlsx, parseExcelOrCsvFile } from '../../lib/excelUtils';
import { formatNumber, formatRupiah } from '../../lib/format';
import {
  RFDLINK_DEFAULT_PPOB_CATALOG,
  RFDLINK_DEFAULT_PPOB_CATEGORIES,
  parsePpobMeta,
  type RfdLinkPpobMeta,
} from '../../lib/rfdlinkTypes';
import type { ModuleKey, ModuleRecord } from '../../types';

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

interface RfdLinkPpobCatalogProps {
  records: ModuleRecord[];
  onSaveModule: SaveModFn;
  onDeleteModule: (id: string) => Promise<void>;
  onOpenPos: () => void;
  onWriteAudit: (params: {
    action: 'TAMBAH' | 'UBAH' | 'HAPUS';
    targetKind: string;
    refCode: string;
    beforeValue: number;
    afterValue: number;
    reason: string;
  }) => Promise<void>;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

const EMPTY_FORM = {
  code: '',
  name: '',
  category: 'Pulsa',
  cost: '',
  sellPrice: '',
  unlimitedStock: true,
  stock: '0',
  note: '',
};

export function RfdLinkPpobCatalog({
  records,
  onSaveModule,
  onDeleteModule,
  onOpenPos,
  onWriteAudit,
  onNotify,
}: RfdLinkPpobCatalogProps) {
  const [selectedCat, setSelectedCat] = useState('Semua');
  const [search, setSearch] = useState('');

  // Modals
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ModuleRecord | null>(null);
  const [itemForm, setItemForm] = useState(EMPTY_FORM);
  const [itemError, setItemError] = useState('');
  const [saving, setSaving] = useState(false);

  // Upload Excel
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadInfo, setUploadInfo] = useState('');

  // Delete confirm modal
  const [confirmDelete, setConfirmDelete] = useState<{ rec: ModuleRecord; label: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const customCategories = useMemo(
    () => records.filter((r) => r.module === 'ppob' && r.status === 'kategori'),
    [records],
  );
  const customItems = useMemo(
    () => records.filter((r) => r.module === 'ppob' && r.status === 'katalog'),
    [records],
  );

  const allCategories = useMemo(() => {
    const seen = new Set<string>(RFDLINK_DEFAULT_PPOB_CATEGORIES);
    customCategories.forEach((c) => {
      if (c.title.trim()) seen.add(c.title.trim());
    });
    customItems.forEach((it) => {
      if (it.partnerName?.trim()) seen.add(it.partnerName.trim());
    });
    return Array.from(seen);
  }, [customCategories, customItems]);

  const combinedRows = useMemo(() => {
    const customCodes = new Set(customItems.map((c) => c.code.toUpperCase()));
    const fromCustom = customItems.map((rec) => {
      const meta = parsePpobMeta(rec);
      return {
        key: rec.id,
        rec,
        code: rec.code,
        name: rec.title,
        category: rec.partnerName || 'Pulsa',
        cost: Number(rec.amount || 0),
        sellPrice: Number(rec.secondaryAmount && rec.secondaryAmount > 0 ? rec.secondaryAmount : rec.amount + 2000),
        stock: meta.unlimitedStock ? null : Number(meta.stock ?? 0),
        unlimitedStock: Boolean(meta.unlimitedStock),
        isCustom: true,
        note: meta.note || '',
      };
    });

    const fromDefault = RFDLINK_DEFAULT_PPOB_CATALOG.filter((d) => !customCodes.has(d.code.toUpperCase())).map(
      (d) => ({
        key: `def-${d.code}`,
        rec: undefined as ModuleRecord | undefined,
        code: d.code,
        name: d.name,
        category: d.category,
        cost: d.cost,
        sellPrice: d.sellPrice,
        stock: null as number | null,
        unlimitedStock: true,
        isCustom: false,
        note: '',
      }),
    );

    const all = [...fromCustom, ...fromDefault];
    const q = search.trim().toLowerCase();
    return all.filter((row) => {
      if (selectedCat !== 'Semua' && row.category.toLowerCase() !== selectedCat.toLowerCase()) return false;
      if (
        q &&
        !row.code.toLowerCase().includes(q) &&
        !row.name.toLowerCase().includes(q) &&
        !row.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [customItems, selectedCat, search]);

  const openAddItem = () => {
    setEditingItem(null);
    setItemError('');
    setItemForm({
      ...EMPTY_FORM,
      code: `PPB-${String(customItems.length + 1).padStart(3, '0')}`,
      category: selectedCat !== 'Semua' ? selectedCat : 'Pulsa',
    });
    setItemModalOpen(true);
  };

  const openEditItem = (rec: ModuleRecord) => {
    const meta = parsePpobMeta(rec);
    setEditingItem(rec);
    setItemError('');
    setItemForm({
      code: rec.code,
      name: rec.title,
      category: rec.partnerName || 'Pulsa',
      cost: String(rec.amount || 0),
      sellPrice: String(rec.secondaryAmount && rec.secondaryAmount > 0 ? rec.secondaryAmount : rec.amount + 2000),
      unlimitedStock: Boolean(meta.unlimitedStock),
      stock: String(meta.stock ?? 0),
      note: meta.note || '',
    });
    setItemModalOpen(true);
  };

  const handleSaveItem = async () => {
    setItemError('');
    const code = itemForm.code.trim().toUpperCase();
    const name = itemForm.name.trim();
    const category = itemForm.category.trim() || 'Pulsa';
    const cost = Number(itemForm.cost || 0);
    const sellPrice = Number(itemForm.sellPrice || 0);
    const stockNum = Math.max(0, Math.floor(Number(itemForm.stock || 0)));

    if (!code || !name) {
      setItemError('Kode dan nama produk PPOB wajib diisi.');
      return;
    }
    if (!Number.isFinite(cost) || cost < 0) {
      setItemError('Harga modal tidak boleh negatif.');
      return;
    }
    if (!Number.isFinite(sellPrice) || sellPrice <= cost) {
      setItemError(`Harga jual (${formatRupiah(sellPrice)}) harus lebih besar dari harga modal (${formatRupiah(cost)}).`);
      return;
    }

    const meta: RfdLinkPpobMeta = {
      unlimitedStock: itemForm.unlimitedStock,
      stock: itemForm.unlimitedStock ? undefined : stockNum,
      note: itemForm.note.trim() || undefined,
    };

    setSaving(true);
    try {
      await onSaveModule(
        {
          module: 'ppob',
          code,
          title: name,
          partnerName: category,
          status: 'katalog',
          amount: cost,
          secondaryAmount: sellPrice,
          date: editingItem?.date || new Date().toISOString(),
          accountName: 'Katalog PPOB',
          note: (meta.unlimitedStock ? `Stok: Unlimited` : `Stok: ${stockNum}`).slice(0, 480),
          payloadJson: JSON.stringify(meta),
        },
        editingItem?.id,
      );
      await onWriteAudit({
        action: editingItem ? 'UBAH' : 'TAMBAH',
        targetKind: 'ppob_katalog',
        refCode: code,
        beforeValue: editingItem ? Number(editingItem.secondaryAmount || editingItem.amount) : 0,
        afterValue: sellPrice,
        reason: `${editingItem ? 'Edit' : 'Tambah'} katalog PPOB ${name} (${meta.unlimitedStock ? 'Unlimited' : `stok ${stockNum}`})`,
      });
      setItemModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyDefaultToCatalog = async (row: {
    code: string;
    name: string;
    category: string;
    cost: number;
    sellPrice: number;
  }) => {
    setEditingItem(null);
    setItemError('');
    setItemForm({
      code: row.code,
      name: row.name,
      category: row.category,
      cost: String(row.cost),
      sellPrice: String(row.sellPrice),
      unlimitedStock: true,
      stock: '10',
      note: '',
    });
    setItemModalOpen(true);
  };

  const handleAddCategory = async () => {
    const label = newCatName.trim();
    if (!label) return;
    await onSaveModule({
      module: 'ppob',
      code: `CAT-${Date.now().toString().slice(-4)}`,
      title: label,
      partnerName: label,
      status: 'kategori',
      amount: 0,
      date: new Date().toISOString(),
      accountName: 'Kategori PPOB',
      note: `Kategori PPOB: ${label}`,
    });
    setNewCatName('');
    setCatModalOpen(false);
    setSelectedCat(label);
  };

  const downloadTemplate = () => {
    downloadExcelTemplateXlsx(
      'template-katalog-stok-ppob-rfdlink.xlsx',
      ['Kode', 'Nama Produk', 'Kategori', 'Harga Modal', 'Harga Jual', 'Stok'],
      [
        ['TSEL10', 'Telkomsel Pulsa 10.000', 'Pulsa', 10200, 12000, ''],
        ['PLN50', 'Token Listrik PLN 50.000', 'Token PLN', 50250, 52500, 20],
        ['ML86', 'Mobile Legends 86 Diamonds', 'Games', 20500, 23000, 50],
      ],
      [
        ['Kolom', 'Keterangan'],
        ['Kode', 'Kode unik produk PPOB'],
        ['Nama Produk', 'Nama produk yang tampil di Kasir POS Konter & PPOB'],
        ['Kategori', 'Nama kategori (otomatis dibuat jika belum ada)'],
        ['Harga Modal', 'Angka tanpa titik/koma'],
        ['Harga Jual', 'Harus lebih besar dari harga modal'],
        ['Stok', 'Angka stok, atau kosongkan untuk Unlimited'],
      ],
    );
  };

  const handleUploadExcel = async (file: File) => {
    setUploading(true);
    setUploadInfo('');
    try {
      const rows = await parseExcelOrCsvFile(file);
      const dataRows = rows.slice(1);
      let imported = 0;
      const addedCats = new Set(allCategories.map((c) => c.toLowerCase()));
      for (const cols of dataRows.slice(0, 150)) {
        const [rawCode, rawName, rawCat, rawCost, rawSell, rawStock] = cols;
        if (!rawName) continue;
        const category = (rawCat || 'Pulsa').trim();
        if (!addedCats.has(category.toLowerCase())) {
          addedCats.add(category.toLowerCase());
          await onSaveModule({
            module: 'ppob',
            code: `CAT-${Date.now().toString().slice(-4)}`,
            title: category,
            partnerName: category,
            status: 'kategori',
            amount: 0,
            date: new Date().toISOString(),
          });
        }
        const cost = Math.max(0, Number(String(rawCost || '0').replace(/[^0-9.-]/g, '')) || 0);
        const rawSellNum = Number(String(rawSell || '0').replace(/[^0-9.-]/g, '')) || 0;
        const sellPrice = rawSellNum > cost ? rawSellNum : cost + 2000;
        const hasStock = String(rawStock || '').trim() !== '';
        const stockNum = hasStock ? Math.max(0, Math.floor(Number(String(rawStock).replace(/[^0-9]/g, '')) || 0)) : undefined;
        const meta: RfdLinkPpobMeta = {
          unlimitedStock: !hasStock,
          stock: stockNum,
        };
        await onSaveModule({
          module: 'ppob',
          code: (rawCode || `PPB-${Date.now().toString().slice(-4)}-${imported}`).slice(0, 60).toUpperCase(),
          title: rawName.slice(0, 180),
          partnerName: category.slice(0, 150),
          status: 'katalog',
          amount: cost,
          secondaryAmount: sellPrice,
          date: new Date().toISOString(),
          accountName: 'Katalog PPOB',
          note: meta.unlimitedStock ? 'Stok: Unlimited' : `Stok: ${stockNum}`,
          payloadJson: JSON.stringify(meta),
        });
        imported++;
      }
      setUploadInfo(`Berhasil mengimpor ${imported} produk ke Katalog PPOB.`);
      onNotify(`${imported} produk PPOB berhasil diimpor.`);
      window.setTimeout(() => {
        setUploadModalOpen(false);
        setUploadInfo('');
      }, 900);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membaca file Excel.', 'err');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await onDeleteModule(confirmDelete.rec.id);
      await onWriteAudit({
        action: 'HAPUS',
        targetKind: confirmDelete.rec.status === 'kategori' ? 'ppob_kategori' : 'ppob_katalog',
        refCode: confirmDelete.rec.code,
        beforeValue: Number(confirmDelete.rec.secondaryAmount || confirmDelete.rec.amount || 0),
        afterValue: 0,
        reason: `Hapus ${confirmDelete.label}`,
      });
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Info banner redirecting checkout to Kasir POS Konter & PPOB */}
      <div className="rounded-xl bg-[#EC248C] text-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-[#FDD604]" />
          </div>
          <div>
            <div className="text-sm font-extrabold">Katalog &amp; Stok PPOB (Khusus Daftar Produk)</div>
            <div className="text-xs text-pink-100 mt-0.5">
              Menu ini hanya untuk mengatur kategori, harga, dan stok PPOB. Semua transaksi penjualan PPOB &amp; barang konter dilakukan lewat <b>Kasir POS (Laci Konter &amp; PPOB)</b>.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenPos}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#FDD604] text-[#0D1F3C] text-xs font-extrabold hover:brightness-95"
        >
          <ShoppingCart className="w-4 h-4" /> Buka Kasir POS
        </button>
      </div>

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#126AB2] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode / nama produk PPOB..."
              className="w-full h-9 pl-8 pr-3 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:bg-white focus:border-[#126AB2]"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setNewCatName('');
                setCatModalOpen(true);
              }}
              className="inline-flex items-center gap-1 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="w-3.5 h-3.5 text-[#126AB2]" /> Kategori
            </button>
            <button
              type="button"
              onClick={downloadTemplate}
              className="inline-flex items-center gap-1 h-9 px-3 rounded-lg bg-blue-50 border border-blue-200 text-xs font-bold text-[#126AB2] hover:bg-blue-100"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Template Excel
            </button>
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="inline-flex items-center gap-1 h-9 px-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
            >
              <Upload className="w-3.5 h-3.5" /> Upload Excel
            </button>
            <button
              type="button"
              onClick={openAddItem}
              className="inline-flex items-center gap-1 h-9 px-3.5 rounded-lg bg-[#126AB2] text-white text-xs font-bold hover:brightness-105"
            >
              <Plus className="w-3.5 h-3.5" /> Produk PPOB
            </button>
          </div>
        </div>

        {/* Category pills */}
        <div className="flex flex-wrap gap-1.5 items-center">
          <button
            type="button"
            onClick={() => setSelectedCat('Semua')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
              selectedCat === 'Semua'
                ? 'bg-[#0D1F3C] text-white border-[#0D1F3C]'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Semua ({combinedRows.length})
          </button>
          {allCategories.map((c) => {
            const customCat = customCategories.find((x) => x.title.toLowerCase() === c.toLowerCase());
            return (
              <div key={c} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => setSelectedCat(c)}
                  className={`px-2.5 py-1 text-[11px] font-bold border ${
                    customCat ? 'rounded-l-lg border-r-0' : 'rounded-lg'
                  } ${
                    selectedCat === c
                      ? 'bg-[#126AB2] text-white border-[#126AB2]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {c}
                </button>
                {customCat && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete({ rec: customCat, label: `Kategori "${c}"` })}
                    title={`Hapus kategori ${c}`}
                    className={`px-1.5 py-1 text-[11px] border rounded-r-lg ${
                      selectedCat === c
                        ? 'bg-[#0B4575] text-white border-[#126AB2] hover:bg-red-600'
                        : 'bg-slate-50 text-slate-400 border-slate-200 hover:text-red-600'
                    }`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Product table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#0D1F3C] text-white">
              <tr>
                <th className="px-3 py-2.5 text-left font-bold">Kode</th>
                <th className="px-3 py-2.5 text-left font-bold">Nama Produk PPOB</th>
                <th className="px-3 py-2.5 text-left font-bold">Kategori</th>
                <th className="px-3 py-2.5 text-right font-bold">Modal</th>
                <th className="px-3 py-2.5 text-right font-bold">Harga Jual</th>
                <th className="px-3 py-2.5 text-right font-bold">Laba</th>
                <th className="px-3 py-2.5 text-center font-bold">Stok</th>
                <th className="px-3 py-2.5 text-center font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {combinedRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Tidak ada produk PPOB yang cocok.
                  </td>
                </tr>
              ) : (
                combinedRows.map((row) => {
                  const laba = Math.max(0, row.sellPrice - row.cost);
                  return (
                    <tr key={row.key} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-num font-bold text-[#126AB2] whitespace-nowrap">
                        <div>{row.code}</div>
                        <div className="text-[9.5px] font-semibold text-slate-400 uppercase">
                          {row.isCustom ? 'Katalog Toko' : 'Bawaan'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-bold text-slate-900">{row.name}</td>
                      <td className="px-3 py-2.5">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10.5px]">
                          {row.category}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-num tabular-nums text-slate-600">
                        {formatRupiah(row.cost)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-num tabular-nums font-bold text-slate-900">
                        {formatRupiah(row.sellPrice)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-num tabular-nums font-bold text-emerald-700">
                        {formatRupiah(laba)}
                      </td>
                      <td className="px-3 py-2.5 text-center font-num font-bold">
                        {row.unlimitedStock ? (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-[#126AB2] text-[10.5px]">
                            Unlimited
                          </span>
                        ) : (
                          <span
                            className={`px-2 py-0.5 rounded text-[10.5px] ${
                              (row.stock ?? 0) <= 0
                                ? 'bg-red-100 text-red-700'
                                : (row.stock ?? 0) <= 5
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {formatNumber(row.stock ?? 0)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        {row.isCustom && row.rec ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditItem(row.rec!)}
                              className="p-1.5 rounded bg-blue-50 text-[#126AB2] hover:bg-blue-100"
                              title="Edit produk PPOB"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ rec: row.rec!, label: `Produk PPOB "${row.name}"` })}
                              className="p-1.5 rounded bg-red-50 text-red-600 hover:bg-red-100"
                              title="Hapus produk PPOB"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleCopyDefaultToCatalog(row)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-[#126AB2] font-bold text-[10.5px]"
                            title="Atur harga/stok produk ini"
                          >
                            <Copy className="w-3 h-3" /> Atur Stok
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Product Modal */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-3.5 bg-[#0D1F3C] text-white flex items-center justify-between">
              <span className="text-sm font-extrabold">
                {editingItem ? 'Edit Produk PPOB' : 'Tambah Produk PPOB'}
              </span>
              <button type="button" onClick={() => setItemModalOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {itemError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-bold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{itemError}</span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-600">Kode *</label>
                  <input
                    value={itemForm.code}
                    onChange={(e) => setItemForm({ ...itemForm, code: e.target.value })}
                    className="w-full h-9 mt-1 px-3 border border-slate-200 rounded-lg font-num"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600">Kategori</label>
                  <select
                    value={itemForm.category}
                    onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })}
                    className="w-full h-9 mt-1 px-2.5 border border-slate-200 rounded-lg"
                  >
                    {allCategories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-600">Nama Produk PPOB *</label>
                <input
                  value={itemForm.name}
                  onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                  placeholder="Contoh: Telkomsel 20.000 / Token PLN 50.000"
                  className="w-full h-9 mt-1 px-3 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-600">Harga Modal *</label>
                  <input
                    type="number"
                    min={0}
                    value={itemForm.cost}
                    onChange={(e) => setItemForm({ ...itemForm, cost: e.target.value })}
                    className="w-full h-9 mt-1 px-3 border border-slate-200 rounded-lg font-num"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-600">Harga Jual *</label>
                  <input
                    type="number"
                    min={0}
                    value={itemForm.sellPrice}
                    onChange={(e) => setItemForm({ ...itemForm, sellPrice: e.target.value })}
                    className="w-full h-9 mt-1 px-3 border border-slate-200 rounded-lg font-num"
                  />
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={itemForm.unlimitedStock}
                    onChange={(e) => setItemForm({ ...itemForm, unlimitedStock: e.target.checked })}
                    className="w-4 h-4 accent-[#126AB2]"
                  />
                  Stok Unlimited (Saldo Server)
                </label>
                {!itemForm.unlimitedStock && (
                  <div>
                    <label className="font-bold text-slate-600">Jumlah Stok Tersedia</label>
                    <input
                      type="number"
                      min={0}
                      value={itemForm.stock}
                      onChange={(e) => setItemForm({ ...itemForm, stock: e.target.value })}
                      className="w-full h-9 mt-1 px-3 bg-white border border-slate-200 rounded-lg font-num font-bold"
                    />
                  </div>
                )}
              </div>
              <div>
                <label className="font-bold text-slate-600">Catatan (Opsional)</label>
                <input
                  value={itemForm.note}
                  onChange={(e) => setItemForm({ ...itemForm, note: e.target.value })}
                  className="w-full h-9 mt-1 px-3 border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setItemModalOpen(false)} className="px-4 py-2 rounded-lg border font-bold">
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveItem()}
                className="px-4 py-2 rounded-lg bg-[#126AB2] text-white font-bold disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan Produk'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Category Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3 text-xs shadow-xl">
            <div className="text-sm font-extrabold text-[#0D1F3C]">Tambah Kategori PPOB</div>
            <input
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Contoh: WiFi / TV Kabel / Voucher Game"
              className="w-full h-9 px-3 border border-slate-200 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCatModalOpen(false)} className="px-3 py-1.5 rounded-lg border font-bold">
                Batal
              </button>
              <button type="button" onClick={() => void handleAddCategory()} className="px-4 py-1.5 rounded-lg bg-[#126AB2] text-white font-bold">
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Excel Modal */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 text-xs shadow-xl">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-[#0D1F3C]">Upload Excel Katalog &amp; Stok PPOB</span>
              <button type="button" onClick={() => setUploadModalOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600">
              Format kolom: <b>Kode, Nama Produk, Kategori, Harga Modal, Harga Jual, Stok</b> (kosongkan Stok untuk Unlimited).
            </p>
            <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 rounded-xl cursor-pointer hover:border-[#126AB2] hover:bg-blue-50/40">
              <Upload className="w-6 h-6 text-[#126AB2] mb-2" />
              <span className="font-bold text-slate-700">{uploading ? 'Mengimpor...' : 'Pilih File Excel (.xlsx / .csv)'}</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUploadExcel(file);
                }}
              />
            </label>
            {uploadInfo && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold">
                {uploadInfo}
              </div>
            )}
            <div className="flex justify-between items-center">
              <button type="button" onClick={downloadTemplate} className="text-[#126AB2] font-bold hover:underline">
                Download Template Excel
              </button>
              <button type="button" onClick={() => setUploadModalOpen(false)} className="px-3 py-1.5 rounded-lg border font-bold">
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-xl">
            <div className="text-sm font-extrabold text-slate-900">Hapus Data PPOB?</div>
            <p className="text-xs text-slate-600">
              {confirmDelete.label} akan dihapus permanen dan dicatat di audit log.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold disabled:opacity-50"
              >
                {deleting ? 'Menghapus...' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
