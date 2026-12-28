import {
  AlertTriangle,
  Archive,
  Box,
  Building,
  Check,
  CreditCard,
  Edit3,
  Folder,
  FolderTree,
  Globe,
  HelpCircle,
  Info,
  Layers,
  MapPin,
  Package,
  Palette,
  Percent,
  Pin,
  Plus,
  Ruler,
  Scale,
  Search,
  Sparkles,
  Star,
  Store,
  Tag,
  Trash2,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { parsePromoRules, type PromoRule, type PromoRuleType } from '../lib/erpUpgradeHelpers';
import { downloadExcelTemplateXlsx, downloadExcelXlsx, parseExcelOrCsvFile } from '../lib/excelUtils';
import { downloadCsv, formatDate, formatNumber, formatRupiah, generateInvoiceNo, todayDateInput } from '../lib/format';
import type { Branch, Category, ModuleKey, ModuleRecord, Product, ProductMultiUnit, SalesRep, Unit } from '../types';
import { DataToolbar } from './DataToolbar';

/* =====================================================================
 * 1. DATA BARANG — Exact Header Toolbar & KPI Strip + Datasheet & Promo Upgrade
 * ===================================================================== */
interface MasterBarangVideoViewProps {
  products: Product[];
  categories: Category[];
  units: Unit[];
  branches: Branch[];
  moduleRecords?: ModuleRecord[];
  onSave: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSaveModule?: (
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
      accountName?: string;
      note?: string;
      payloadJson?: string;
    },
    id?: string,
  ) => Promise<void>;
  onDeleteModule?: (id: string) => Promise<void>;
  onOpenServices: () => void;
  onOpenBarcode: () => void;
}

export function MasterBarangVideoView({
  products,
  categories,
  units,
  branches,
  moduleRecords = [],
  onSave,
  onDelete,
  onSaveModule,
  onDeleteModule,
  onOpenServices,
  onOpenBarcode,
}: MasterBarangVideoViewProps) {
  const [innerTab, setInnerTab] = useState<'list' | 'datasheet' | 'promo'>('list');
  const [inputMode, setInputMode] = useState<'mudah' | 'sedang' | 'mahir'>('sedang');
  const [multiUnitsDraft, setMultiUnitsDraft] = useState<ProductMultiUnit[]>([]);
  const [metaDraft, setMetaDraft] = useState({
    itemType: 'Inventory' as 'Inventory' | 'Jasa' | 'Rakitan' | 'Non-Stok',
    brand: '',
    bomSummary: '',
  });
  const [promoModalOpen, setPromoModalOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState<PromoRule | null>(null);
  const [promoForm, setPromoForm] = useState({
    code: '',
    name: '',
    promoType: 'discount' as PromoRuleType,
    active: true,
    startDate: todayDateInput(),
    endDate: '2026-12-31',
    targetScope: 'all' as 'all' | 'category' | 'products',
    targetCategory: '',
    targetProductIds: [] as string[],
    customerGroup: '',
    discountPercent: 10,
    discountAmount: 0,
    buyQty: 2,
    freeProductId: '',
    freeQty: 1,
    minSpend: 100000,
    tebusProductId: '',
    tebusPrice: 5000,
    priority: 10,
  });
  const [dsCols, setDsCols] = useState({
    barcode: true,
    category: true,
    rack: true,
    minStock: true,
    hpp: true,
    wholesale: true,
  });
  const [dsDrafts, setDsDrafts] = useState<
    Record<string, { sku?: string; barcode?: string; name?: string; rackLocation?: string; stock?: number; minStock?: number; purchasePrice?: number; sellPrice?: number; wholesalePrice?: number }>
  >({});
  const [savingDs, setSavingDs] = useState(false);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'minus' | 'habis' | 'min'>('all');
  const [showFilterBar, setShowFilterBar] = useState(false);
  const [leftPanelOpen, setLeftPanelOpen] = useState(false);
  const [cellEdit, setCellEdit] = useState(false);
  const [sortBy, setSortBy] = useState<'name' | 'sku' | 'stock_asc' | 'stock_desc' | 'price_desc'>('name');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [showExtraCols, setShowExtraCols] = useState(true);
  const [editing, setEditing] = useState<Product | null>(null);
  const [inlineDraft, setInlineDraft] = useState<Record<string, { stock?: number; sellPrice?: number; purchasePrice?: number }>>({});

  const [form, setForm] = useState({
    sku: '',
    barcode: '',
    name: '',
    categoryId: '',
    unitName: 'Pcs',
    purchasePrice: 0,
    sellPrice: 0,
    wholesalePrice: 0,
    wholesaleMinQty: 5,
    stock: 0,
    minStock: 5,
    rackLocation: 'Rak A1',
    branchId: '',
    status: 'aktif' as 'aktif' | 'nonaktif',
  });

  const goods = useMemo(() => products.filter((p) => !p.isService), [products]);

  const kpis = useMemo(() => {
    const total = goods.length;
    const totalStock = goods.reduce((a, b) => a + b.stock, 0);
    const totalNilai = goods.reduce((a, b) => a + Math.max(0, b.stock) * b.purchasePrice, 0);
    const minus = goods.filter((p) => p.stock < 0).length;
    const habis = goods.filter((p) => p.stock === 0).length;
    const min = goods.filter((p) => p.stock > 0 && p.stock <= p.minStock).length;
    return { total, totalStock, totalNilai, minus, habis, min };
  }, [goods]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const arr = goods.filter((p) => {
      if (catFilter !== 'all' && p.categoryId !== catFilter) return false;
      if (stockFilter === 'minus' && p.stock >= 0) return false;
      if (stockFilter === 'habis' && p.stock !== 0) return false;
      if (stockFilter === 'min' && !(p.stock > 0 && p.stock <= p.minStock)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.rackLocation || '').toLowerCase().includes(q)
      );
    });
    const sorted = [...arr].sort((a, b) => {
      const aPin = pinnedIds.includes(a.id) ? -1 : 0;
      const bPin = pinnedIds.includes(b.id) ? -1 : 0;
      if (aPin !== bPin) return aPin - bPin;
      if (sortBy === 'sku') return a.sku.localeCompare(b.sku);
      if (sortBy === 'stock_asc') return a.stock - b.stock;
      if (sortBy === 'stock_desc') return b.stock - a.stock;
      if (sortBy === 'price_desc') return b.sellPrice - a.sellPrice;
      return a.name.localeCompare(b.name);
    });
    return sorted;
  }, [goods, search, catFilter, stockFilter, sortBy, pinnedIds]);

  const promoRules = useMemo(() => parsePromoRules(moduleRecords), [moduleRecords]);
  const productMetaMap = useMemo(() => {
    const m = new Map<string, { id: string; itemType?: string; brand?: string; bomSummary?: string }>();
    moduleRecords
      .filter((r) => r.module === 'lainnya' && r.status === 'product_meta')
      .forEach((r) => {
        try {
          const parsed = r.payloadJson ? (JSON.parse(r.payloadJson) as { itemType?: string; brand?: string; bomSummary?: string }) : {};
          m.set(r.code, { id: r.id, ...parsed });
        } catch {
          m.set(r.code, { id: r.id });
        }
      });
    return m;
  }, [moduleRecords]);

  const openAdd = () => {
    setEditing(null);
    setMultiUnitsDraft([]);
    setMetaDraft({ itemType: 'Inventory', brand: '', bomSummary: '' });
    setForm({
      sku: `BRG-${String(goods.length + 1).padStart(3, '0')}`,
      barcode: '',
      name: '',
      categoryId: categories[0]?.id || '',
      unitName: units[0]?.shortName || 'Pcs',
      purchasePrice: 0,
      sellPrice: 0,
      wholesalePrice: 0,
      wholesaleMinQty: 5,
      stock: 0,
      minStock: 5,
      rackLocation: 'Rak A1',
      branchId: branches[0]?.id || 'cab-pusat',
      status: 'aktif',
    });
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setMultiUnitsDraft(p.multiUnits || []);
    const pm = productMetaMap.get(p.sku);
    setMetaDraft({
      itemType: (pm?.itemType as typeof metaDraft.itemType) || (p.isService ? 'Jasa' : 'Inventory'),
      brand: pm?.brand || '',
      bomSummary: pm?.bomSummary || '',
    });
    setForm({
      sku: p.sku,
      barcode: p.barcode || '',
      name: p.name,
      categoryId: p.categoryId || '',
      unitName: p.unitName,
      purchasePrice: p.purchasePrice,
      sellPrice: p.sellPrice,
      wholesalePrice: p.wholesalePrice || 0,
      wholesaleMinQty: p.wholesaleMinQty || 5,
      stock: p.stock,
      minStock: p.minStock,
      rackLocation: p.rackLocation || '',
      branchId: p.branchId || branches[0]?.id || 'cab-pusat',
      status: p.status,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cat = categories.find((c) => c.id === form.categoryId);
    const cleanedMultiUnits = multiUnitsDraft
      .filter((u) => u.unitName.trim() && u.conversion > 1)
      .slice(0, 5);
    await onSave(
      {
        sku: form.sku,
        barcode: form.barcode,
        name: form.name,
        categoryId: form.categoryId,
        categoryName: cat?.name || 'Umum',
        unitName: form.unitName,
        purchasePrice: Number(form.purchasePrice) || 0,
        sellPrice: Number(form.sellPrice) || 0,
        wholesalePrice: Number(form.wholesalePrice) || 0,
        wholesaleMinQty: Number(form.wholesaleMinQty) || 0,
        multiUnits: cleanedMultiUnits,
        stock: Number(form.stock) || 0,
        minStock: Number(form.minStock) || 0,
        branchId: form.branchId,
        rackLocation: form.rackLocation,
        isService: metaDraft.itemType === 'Jasa' || metaDraft.itemType === 'Non-Stok',
        status: form.status,
      },
      editing?.id,
    );
    if (onSaveModule && (metaDraft.brand.trim() || metaDraft.bomSummary.trim() || metaDraft.itemType !== 'Inventory')) {
      const existingMeta = productMetaMap.get(form.sku);
      await onSaveModule(
        {
          module: 'lainnya',
          code: form.sku,
          title: form.name,
          partnerName: 'product_meta',
          status: 'product_meta',
          amount: 0,
          date: todayDateInput(),
          payloadJson: JSON.stringify(metaDraft),
        },
        existingMeta?.id,
      );
    }
    setModalOpen(false);
  };

  const saveDatasheetBatch = async () => {
    const entries = Object.entries(dsDrafts);
    if (entries.length === 0) return;
    setSavingDs(true);
    try {
      for (const [prodId, d] of entries) {
        const p = goods.find((x) => x.id === prodId);
        if (!p) continue;
        await onSave(
          {
            sku: d.sku ?? p.sku,
            barcode: d.barcode ?? (p.barcode || ''),
            name: d.name ?? p.name,
            categoryId: p.categoryId || '',
            categoryName: p.categoryName || 'Umum',
            unitName: p.unitName,
            purchasePrice: d.purchasePrice ?? p.purchasePrice,
            sellPrice: d.sellPrice ?? p.sellPrice,
            wholesalePrice: d.wholesalePrice ?? (p.wholesalePrice || 0),
            wholesaleMinQty: p.wholesaleMinQty || 0,
            multiUnits: p.multiUnits || [],
            stock: d.stock ?? p.stock,
            minStock: d.minStock ?? p.minStock,
            branchId: p.branchId || 'cab-pusat',
            rackLocation: d.rackLocation ?? (p.rackLocation || ''),
            isService: !!p.isService,
            status: p.status,
          },
          p.id,
        );
      }
      setDsDrafts({});
    } finally {
      setSavingDs(false);
    }
  };

  const commitInline = async (p: Product) => {
    const d = inlineDraft[p.id];
    if (!d) return;
    await onSave(
      {
        sku: p.sku,
        barcode: p.barcode || '',
        name: p.name,
        categoryId: p.categoryId || '',
        categoryName: p.categoryName || 'Umum',
        unitName: p.unitName,
        purchasePrice: d.purchasePrice ?? p.purchasePrice,
        sellPrice: d.sellPrice ?? p.sellPrice,
        wholesalePrice: p.wholesalePrice || 0,
        wholesaleMinQty: p.wholesaleMinQty || 0,
        multiUnits: p.multiUnits || [],
        stock: d.stock ?? p.stock,
        minStock: p.minStock,
        branchId: p.branchId || 'cab-pusat',
        rackLocation: p.rackLocation || '',
        isService: false,
        status: p.status,
      },
      p.id,
    );
    setInlineDraft((prev) => {
      const next = { ...prev };
      delete next[p.id];
      return next;
    });
  };

  const handleImportCsv = async (file: File) => {
    const rows = await parseExcelOrCsvFile(file);
    const dataRows = rows.slice(1);
    for (const cols of dataRows.slice(0, 100)) {
      const [sku, name, catName, unit, stockStr, hppStr, sellStr, wholesaleStr, rackStr] = cols;
      if (!name) continue;
      await onSave({
        sku: sku || `IMP-${Date.now().toString().slice(-4)}`,
        barcode: '',
        name,
        categoryId: categories.find((c) => c.name.toLowerCase() === (catName || '').toLowerCase())?.id || categories[0]?.id || '',
        categoryName: catName || 'Umum',
        unitName: unit || 'Pcs',
        purchasePrice: Number(String(hppStr || '0').replace(/[^0-9.-]/g, '')) || 0,
        sellPrice: Number(String(sellStr || '0').replace(/[^0-9.-]/g, '')) || 0,
        wholesalePrice: Number(String(wholesaleStr || '0').replace(/[^0-9.-]/g, '')) || 0,
        wholesaleMinQty: 5,
        multiUnits: [],
        stock: Number(String(stockStr || '0').replace(/[^0-9.-]/g, '')) || 0,
        minStock: 5,
        branchId: branches[0]?.id || 'cab-pusat',
        rackLocation: rackStr || 'Rak A1',
        isService: false,
        status: 'aktif',
      });
    }
    setImportOpen(false);
  };

  const downloadBarangTemplate = () => {
    downloadExcelTemplateXlsx(
      'template-import-barang-rfd-store.xlsx',
      ['Kode', 'Nama Barang', 'Kategori', 'Satuan', 'Stok', 'HPP', 'Harga Jual', 'Harga Grosir', 'Lokasi Rak'],
      [
        ['BRG-101', 'Minyak Goreng 2L', 'SEMBAKO', 'Pcs', 40, 31000, 34500, 33000, 'Rak A1'],
        ['BRG-102', 'Beras Premium 5kg', 'SEMBAKO', 'Sak', 25, 65000, 72000, 70000, 'Rak A2'],
      ],
      [
        ['Kolom', 'Keterangan Pengisian'],
        ['Kode', 'Kode unik / SKU barang (contoh: BRG-101)'],
        ['Nama Barang', 'Nama produk yang tampil di kasir & faktur'],
        ['Kategori', 'Nama kategori (Sembako, Minuman, Snack, dll.)'],
        ['Satuan', 'Satuan dasar (Pcs, Pack, Box, Kg, Sak)'],
        ['Stok', 'Jumlah stok awal angka bulat'],
        ['HPP', 'Harga pokok pembelian angka tanpa titik'],
        ['Harga Jual', 'Harga jual retail angka tanpa titik'],
        ['Harga Grosir', 'Opsional harga grosir angka tanpa titik'],
        ['Lokasi Rak', 'Opsional kode rak penyimpanan'],
      ],
    );
  };

  const selectedProduct = goods.find((p) => p.id === selectedId);
  const isSelectedPinned = selectedId ? pinnedIds.includes(selectedId) : false;

  return (
    <div className="space-y-3">
      {/* Sub-Menu Tabs adopted from App 2: Daftar Barang | Datasheet Massal | Diskon & Promosi */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <div className="flex flex-wrap items-center gap-1 text-xs">
          {[
            { key: 'list' as const, label: `Daftar Barang (${goods.length})`, Icon: Package },
            { key: 'datasheet' as const, label: 'Datasheet (Edit Massal)', Icon: Layers },
            { key: 'promo' as const, label: `Diskon Periode & Promosi (${promoRules.filter((r) => r.active).length})`, Icon: Sparkles },
          ].map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setInnerTab(key)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-colors ${
                innerTab === key ? 'bg-[#126AB2] text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>
        {innerTab === 'datasheet' && Object.keys(dsDrafts).length > 0 && (
          <button
            type="button"
            disabled={savingDs}
            onClick={() => void saveDatasheetBatch()}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
          >
            <Check className="w-3.5 h-3.5" /> {savingDs ? 'Menyimpan...' : `Simpan ${Object.keys(dsDrafts).length} Perubahan Massal`}
          </button>
        )}
      </div>

      {innerTab === 'list' && (
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        {/* Top Row: Exact DataToolbar matching image_a9d57df1.png */}
        <DataToolbar
          addLabel="Tambah"
          addShortcut="F3"
          onAdd={openAdd}
          canEdit={Boolean(selectedProduct)}
          onEdit={() => selectedProduct && openEdit(selectedProduct)}
          showCellEdit
          cellEdit={cellEdit}
          onToggleCellEdit={() => setCellEdit((v) => !v)}
          pinned={isSelectedPinned}
          onTogglePin={() => {
            if (!selectedId) return;
            setPinnedIds((prev) => (prev.includes(selectedId) ? prev.filter((id) => id !== selectedId) : [...prev, selectedId]));
          }}
          canDelete={Boolean(selectedProduct)}
          onDelete={() => selectedProduct && void onDelete(selectedProduct.id)}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari kode, nama, barcode..."
          filterActive={showFilterBar || catFilter !== 'all' || stockFilter !== 'all'}
          onToggleFilter={() => setShowFilterBar((v) => !v)}
          sortBy={sortBy}
          onSortChange={(k) => setSortBy(k as typeof sortBy)}
          sortOptions={[
            { key: 'name', label: 'Nama Barang (A–Z)' },
            { key: 'sku', label: 'Kode Barang' },
            { key: 'stock_asc', label: 'Stok Terendah' },
            { key: 'stock_desc', label: 'Stok Tertinggi' },
            { key: 'price_desc', label: 'Harga Tertinggi' },
          ]}
          onToggleColumns={() => setShowExtraCols((v) => !v)}
          showBarcodeAction
          onBarcode={onOpenBarcode}
          onExportExcel={() =>
            downloadExcelXlsx(
              'data-barang-rfd-store.xlsx',
              ['Kode', 'Barcode', 'Nama Barang', 'Kategori', 'Satuan', 'Rak', 'Stok', 'Min Stok', 'HPP', 'Harga Umum', 'Harga Grosir'],
              filtered.map((p) => [p.sku, p.barcode || '', p.name, p.categoryName || '', p.unitName, p.rackLocation || '', p.stock, p.minStock, p.purchasePrice, p.sellPrice, p.wholesalePrice || 0]),
            )
          }
          onDownloadTemplate={downloadBarangTemplate}
          onImportExcel={() => setImportOpen(true)}
          deleteAllLabel="Hapus Semua Barang"
          onDeleteAll={() => setConfirmDeleteAll(true)}
          leftPanelOpen={leftPanelOpen}
          onToggleLeftPanel={() => setLeftPanelOpen((v) => !v)}
        />

        {/* Icon-Badge KPI Strip matching image_a9d57df1.png */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-x divide-y sm:divide-y-0 divide-slate-100 border-b border-slate-200 bg-white">
          <button type="button" onClick={() => setStockFilter('all')} className="p-3.5 flex items-center gap-3 text-left hover:bg-slate-50/70 transition-colors">
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Package className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Barang</div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums leading-tight">{formatNumber(kpis.total)}</div>
              <div className="text-[10px] text-slate-400">SKU aktif</div>
            </div>
          </button>

          <button type="button" onClick={() => setStockFilter('all')} className="p-3.5 flex items-center gap-3 text-left hover:bg-slate-50/70 transition-colors">
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Archive className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Nilai Stok</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums leading-tight truncate">{formatRupiah(kpis.totalNilai)}</div>
              <div className="text-[10px] text-slate-400">pokok + sisa HPP</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStockFilter(stockFilter === 'minus' ? 'all' : 'minus')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${stockFilter === 'minus' ? 'bg-red-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Stok Minus</div>
              <div className="text-lg font-extrabold text-red-600 tabular-nums leading-tight">{formatNumber(kpis.minus)}</div>
              <div className="text-[10px] text-slate-400">perlu koreksi stok</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStockFilter(stockFilter === 'habis' ? 'all' : 'habis')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${stockFilter === 'habis' ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Box className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Stok Habis</div>
              <div className="text-lg font-extrabold text-amber-600 tabular-nums leading-tight">{formatNumber(kpis.habis)}</div>
              <div className="text-[10px] text-slate-400">stok 0</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStockFilter(stockFilter === 'min' ? 'all' : 'min')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${stockFilter === 'min' ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Info className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Di Bawah Minimum</div>
              <div className="text-lg font-extrabold text-indigo-600 tabular-nums leading-tight">{formatNumber(kpis.min)}</div>
              <div className="text-[10px] text-slate-400">segera restock</div>
            </div>
          </button>
        </div>

        {/* Optional Filter Bar */}
        {showFilterBar && (
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600">Kategori:</span>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="all">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <button type="button" onClick={onOpenServices} className="ml-auto h-8 px-3 bg-white border border-slate-200 rounded-lg font-semibold text-slate-700 hover:bg-slate-100">
              Buka Data Jasa
            </button>
            <button
              type="button"
              onClick={() => {
                setCatFilter('all');
                setStockFilter('all');
              }}
              className="h-8 px-2.5 text-[#126AB2] font-semibold hover:underline"
            >
              Reset Filter
            </button>
          </div>
        )}

        {/* Optional Cell Edit Hint Banner */}
        {cellEdit && (
          <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 flex items-center justify-between text-xs text-amber-800">
            <span>
              <strong>Mode Cell Edit aktif</strong> — ubah angka Stok, HPP, atau Harga langsung di tabel lalu klik ikon centang di kolom Aksi untuk menyimpan.
            </span>
            <button type="button" onClick={() => setCellEdit(false)} className="font-semibold underline hover:text-amber-900">
              Selesai
            </button>
          </div>
        )}

        {/* Main Table (+ optional left category panel toggled from More dropdown) */}
        <div className="flex">
          {leftPanelOpen && (
            <div className="w-56 shrink-0 border-r border-slate-200 bg-slate-50/50 p-2.5 space-y-0.5 max-h-[540px] overflow-y-auto">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 pb-1.5">Filter Kategori</div>
              <button
                type="button"
                onClick={() => setCatFilter('all')}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between ${catFilter === 'all' ? 'bg-[#EDF5FC] text-[#126AB2] font-semibold' : 'text-slate-600 hover:bg-white'}`}
              >
                <span>Semua</span>
                <span className="text-[10px] tabular-nums">{goods.length}</span>
              </button>
              {categories.map((c) => {
                const cnt = goods.filter((p) => p.categoryId === c.id).length;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCatFilter(c.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between ${catFilter === c.id ? 'bg-[#EDF5FC] text-[#126AB2] font-semibold' : 'text-slate-600 hover:bg-white'}`}
                  >
                    <span className="truncate">{c.name}</span>
                    <span className="text-[10px] tabular-nums text-slate-400">{cnt}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex-1 overflow-x-auto">
            <table className="w-full text-[11.5px]">
              <thead>
                <tr className="bg-slate-50/80 text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 text-left">
                  <th className="px-3 py-2.5">Kode</th>
                  <th className="px-3 py-2.5">Nama Barang</th>
                  <th className="px-3 py-2.5">Rating</th>
                  <th className="px-3 py-2.5">Kategori</th>
                  {showExtraCols && <th className="px-3 py-2.5">Golongan</th>}
                  <th className="px-3 py-2.5">Sat</th>
                  <th className="px-3 py-2.5 text-right">Stok</th>
                  <th className="px-3 py-2.5 text-right">HPP</th>
                  {showExtraCols && <th className="px-3 py-2.5 text-right">Hrg Terakhir</th>}
                  <th className="px-3 py-2.5 text-right">Hrg Jual Umum</th>
                  {showExtraCols && <th className="px-3 py-2.5 text-right">Hrg Grosir</th>}
                  <th className="px-3 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const isLow = p.stock <= p.minStock;
                  const isSel = selectedId === p.id;
                  const isPinned = pinnedIds.includes(p.id);
                  const draft = inlineDraft[p.id];
                  const rating = p.stock > p.minStock * 2 ? 5 : p.stock > p.minStock ? 4 : p.stock > 0 ? 3 : 1;
                  return (
                    <tr
                      key={p.id}
                      onClick={() => setSelectedId(p.id)}
                      className={`cursor-pointer transition-colors ${isSel ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}
                    >
                      <td className="px-3 py-2 font-mono font-semibold text-slate-700 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          {isPinned && <Pin className="w-3 h-3 text-[#126AB2] shrink-0" />}
                          {p.sku}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-900 min-w-[200px]">
                        <div>{p.name}</div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {p.barcode || '-'}{p.rackLocation ? ` · ${p.rackLocation}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((i) => (
                            <Star key={i} className={`w-3 h-3 ${i <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}`} />
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2 uppercase text-[10.5px] font-semibold text-slate-600 whitespace-nowrap">{p.categoryName || 'UMUM'}</td>
                      {showExtraCols && <td className="px-3 py-2 text-slate-400 whitespace-nowrap">-</td>}
                      <td className="px-3 py-2 uppercase text-slate-600 whitespace-nowrap">{p.unitName}</td>
                      <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                        {cellEdit ? (
                          <input
                            type="number"
                            value={draft?.stock ?? p.stock}
                            onChange={(e) => setInlineDraft((prev) => ({ ...prev, [p.id]: { ...prev[p.id], stock: Number(e.target.value) } }))}
                            className="w-16 h-6 px-1.5 text-right border border-amber-300 rounded bg-white text-xs"
                          />
                        ) : (
                          <span className={`font-bold px-1.5 py-0.5 rounded ${p.stock <= 0 ? 'bg-red-50 text-red-600' : isLow ? 'bg-amber-50 text-amber-700' : 'text-slate-900'}`}>
                            {formatNumber(p.stock)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap text-slate-700">
                        {cellEdit ? (
                          <input
                            type="number"
                            value={draft?.purchasePrice ?? p.purchasePrice}
                            onChange={(e) => setInlineDraft((prev) => ({ ...prev, [p.id]: { ...prev[p.id], purchasePrice: Number(e.target.value) } }))}
                            className="w-24 h-6 px-1.5 text-right border border-amber-300 rounded bg-white text-xs"
                          />
                        ) : (
                          formatNumber(p.purchasePrice)
                        )}
                      </td>
                      {showExtraCols && <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap text-slate-500">{formatNumber(p.purchasePrice)}</td>}
                      <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap font-bold text-[#126AB2]">
                        {cellEdit ? (
                          <input
                            type="number"
                            value={draft?.sellPrice ?? p.sellPrice}
                            onChange={(e) => setInlineDraft((prev) => ({ ...prev, [p.id]: { ...prev[p.id], sellPrice: Number(e.target.value) } }))}
                            className="w-24 h-6 px-1.5 text-right border border-amber-300 rounded bg-white text-xs"
                          />
                        ) : (
                          formatNumber(p.sellPrice)
                        )}
                      </td>
                      {showExtraCols && (
                        <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap text-emerald-700 font-semibold">
                          {p.wholesalePrice ? formatNumber(p.wholesalePrice) : '-'}
                        </td>
                      )}
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {cellEdit && draft ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void commitInline(p);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 text-white text-[10.5px] font-semibold"
                          >
                            <Check className="w-3 h-3" /> Simpan
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button type="button" onClick={(e) => { e.stopPropagation(); openEdit(p); }} className="p-1 text-slate-400 hover:text-[#126AB2]" title="Edit">
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" onClick={(e) => { e.stopPropagation(); void onDelete(p.id); }} className="p-1 text-slate-400 hover:text-red-600" title="Hapus">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={showExtraCols ? 12 : 9} className="px-3 py-10 text-center text-slate-400">
                      Tidak ada barang yang cocok. Klik <strong>+ Tambah F3</strong> untuk membuat data baru.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      )}

      {/* TAB 2: DATASHEET MASSAL (Edit Massal ala App 2) */}
      {innerTab === 'datasheet' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari di datasheet..."
                  className="h-8 pl-8 pr-3 bg-slate-50 border border-slate-200 rounded-lg w-52"
                />
              </div>
              {(
                [
                  { k: 'barcode', l: 'Barcode' },
                  { k: 'rack', l: 'Rak' },
                  { k: 'minStock', l: 'Min Stok' },
                  { k: 'hpp', l: 'HPP' },
                  { k: 'wholesale', l: 'Grosir' },
                ] as const
              ).map((c) => (
                <label key={c.k} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-slate-50 cursor-pointer text-[11px] font-semibold text-slate-600">
                  <input
                    type="checkbox"
                    checked={dsCols[c.k]}
                    onChange={(e) => setDsCols((prev) => ({ ...prev, [c.k]: e.target.checked }))}
                  />
                  {c.l}
                </label>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadExcelXlsx(
                    'datasheet-barang-rfd-store.xlsx',
                    ['SKU', 'Barcode', 'Nama Barang', 'Kategori', 'Rak', 'Satuan', 'Stok', 'Min Stok', 'HPP', 'Harga Jual', 'Harga Grosir'],
                    filtered.map((p) => [p.sku, p.barcode || '', p.name, p.categoryName || '', p.rackLocation || '', p.unitName, p.stock, p.minStock, p.purchasePrice, p.sellPrice, p.wholesalePrice || 0]),
                  )
                }
                className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700"
              >
                Export Datasheet (.xlsx)
              </button>
              <button
                type="button"
                disabled={Object.keys(dsDrafts).length === 0 || savingDs}
                onClick={() => void saveDatasheetBatch()}
                className="h-8 px-3.5 rounded-lg bg-[#126AB2] disabled:opacity-40 text-white font-bold"
              >
                Simpan Massal ({Object.keys(dsDrafts).length})
              </button>
            </div>
          </div>
          <div className="overflow-x-auto max-h-[580px]">
            <table className="w-full text-[11.5px]">
              <thead className="sticky top-0 bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200 z-10">
                <tr>
                  <th className="px-2.5 py-2 text-left">SKU</th>
                  {dsCols.barcode && <th className="px-2.5 py-2 text-left">Barcode</th>}
                  <th className="px-2.5 py-2 text-left">Nama Barang</th>
                  {dsCols.rack && <th className="px-2.5 py-2 text-left">Rak</th>}
                  <th className="px-2.5 py-2 text-right">Stok</th>
                  {dsCols.minStock && <th className="px-2.5 py-2 text-right">Min</th>}
                  {dsCols.hpp && <th className="px-2.5 py-2 text-right">HPP</th>}
                  <th className="px-2.5 py-2 text-right">Hrg Jual</th>
                  {dsCols.wholesale && <th className="px-2.5 py-2 text-right">Hrg Grosir</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const d = dsDrafts[p.id];
                  const dirty = Boolean(d);
                  return (
                    <tr key={p.id} className={dirty ? 'bg-amber-50/50' : 'hover:bg-slate-50'}>
                      <td className="px-2 py-1.5">
                        <input
                          value={d?.sku ?? p.sku}
                          onChange={(e) => setDsDrafts((prev) => ({ ...prev, [p.id]: { ...prev[p.id], sku: e.target.value } }))}
                          className="w-24 h-7 px-1.5 border border-slate-200 rounded bg-white font-num text-[11px]"
                        />
                      </td>
                      {dsCols.barcode && (
                        <td className="px-2 py-1.5">
                          <input
                            value={d?.barcode ?? (p.barcode || '')}
                            onChange={(e) => setDsDrafts((prev) => ({ ...prev, [p.id]: { ...prev[p.id], barcode: e.target.value } }))}
                            className="w-28 h-7 px-1.5 border border-slate-200 rounded bg-white font-num text-[11px]"
                          />
                        </td>
                      )}
                      <td className="px-2 py-1.5">
                        <input
                          value={d?.name ?? p.name}
                          onChange={(e) => setDsDrafts((prev) => ({ ...prev, [p.id]: { ...prev[p.id], name: e.target.value } }))}
                          className="w-56 h-7 px-2 border border-slate-200 rounded bg-white font-semibold text-[11px]"
                        />
                      </td>
                      {dsCols.rack && (
                        <td className="px-2 py-1.5">
                          <input
                            value={d?.rackLocation ?? (p.rackLocation || '')}
                            onChange={(e) => setDsDrafts((prev) => ({ ...prev, [p.id]: { ...prev[p.id], rackLocation: e.target.value } }))}
                            className="w-20 h-7 px-1.5 border border-slate-200 rounded bg-white text-[11px]"
                          />
                        </td>
                      )}
                      <td className="px-2 py-1.5 text-right">
                        <input
                          type="number"
                          value={d?.stock ?? p.stock}
                          onChange={(e) => setDsDrafts((prev) => ({ ...prev, [p.id]: { ...prev[p.id], stock: Number(e.target.value) } }))}
                          className="w-16 h-7 px-1.5 border border-slate-200 rounded bg-white text-right font-num font-bold"
                        />
                      </td>
                      {dsCols.minStock && (
                        <td className="px-2 py-1.5 text-right">
                          <input
                            type="number"
                            value={d?.minStock ?? p.minStock}
                            onChange={(e) => setDsDrafts((prev) => ({ ...prev, [p.id]: { ...prev[p.id], minStock: Number(e.target.value) } }))}
                            className="w-14 h-7 px-1.5 border border-slate-200 rounded bg-white text-right font-num"
                          />
                        </td>
                      )}
                      {dsCols.hpp && (
                        <td className="px-2 py-1.5 text-right">
                          <input
                            type="number"
                            value={d?.purchasePrice ?? p.purchasePrice}
                            onChange={(e) => setDsDrafts((prev) => ({ ...prev, [p.id]: { ...prev[p.id], purchasePrice: Number(e.target.value) } }))}
                            className="w-24 h-7 px-1.5 border border-slate-200 rounded bg-white text-right font-num"
                          />
                        </td>
                      )}
                      <td className="px-2 py-1.5 text-right">
                        <input
                          type="number"
                          value={d?.sellPrice ?? p.sellPrice}
                          onChange={(e) => setDsDrafts((prev) => ({ ...prev, [p.id]: { ...prev[p.id], sellPrice: Number(e.target.value) } }))}
                          className="w-24 h-7 px-1.5 border border-slate-200 rounded bg-white text-right font-num font-bold text-[#126AB2]"
                        />
                      </td>
                      {dsCols.wholesale && (
                        <td className="px-2 py-1.5 text-right">
                          <input
                            type="number"
                            value={d?.wholesalePrice ?? (p.wholesalePrice || 0)}
                            onChange={(e) => setDsDrafts((prev) => ({ ...prev, [p.id]: { ...prev[p.id], wholesalePrice: Number(e.target.value) } }))}
                            className="w-24 h-7 px-1.5 border border-slate-200 rounded bg-white text-right font-num text-emerald-700"
                          />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: DISKON PERIODE & PROMOSI (Buy X Get Y, Diskon Periode, Tebus Murah) */}
      {innerTab === 'promo' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Diskon Periode &amp; Aturan Promosi Kasir</h2>
              <p className="text-xs text-slate-500">Diskon Periode, Beli X Gratis Y, dan Tebus Murah yang otomatis aktif saat checkout di Kasir POS</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingPromo(null);
                setPromoForm({
                  code: generateInvoiceNo('PRM'),
                  name: '',
                  promoType: 'discount',
                  active: true,
                  startDate: todayDateInput(),
                  endDate: '2026-12-31',
                  targetScope: 'all',
                  targetCategory: categories[0]?.name || '',
                  targetProductIds: [],
                  customerGroup: '',
                  discountPercent: 10,
                  discountAmount: 0,
                  buyQty: 2,
                  freeProductId: goods[0]?.id || '',
                  freeQty: 1,
                  minSpend: 100000,
                  tebusProductId: goods[0]?.id || '',
                  tebusPrice: 5000,
                  priority: 10,
                });
                setPromoModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#126AB2] hover:bg-[#0E5590] text-white text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" /> Buat Promo Baru
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                  <th className="px-4 py-2.5">Kode &amp; Nama Promo</th>
                  <th className="px-4 py-2.5">Tipe</th>
                  <th className="px-4 py-2.5">Detail Aturan</th>
                  <th className="px-4 py-2.5">Periode</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {promoRules.map((pr) => (
                  <tr key={pr.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-slate-900">{pr.name}</div>
                      <div className="text-[10.5px] font-num text-[#126AB2]">{pr.code} · Prioritas #{pr.priority}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        pr.promoType === 'buy_x_get_y' ? 'bg-pink-50 text-[#EC248C]' : pr.promoType === 'tebus_murah' ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-[#126AB2]'
                      }`}>
                        {pr.promoType === 'buy_x_get_y' ? 'Beli X Gratis Y' : pr.promoType === 'tebus_murah' ? 'Tebus Murah' : 'Diskon Periode'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {pr.promoType === 'discount' && (
                        <span>
                          Potongan {pr.discountPercent > 0 ? `${pr.discountPercent}%` : ''} {pr.discountAmount > 0 ? `+ ${formatRupiah(pr.discountAmount)}` : ''} ({pr.targetScope === 'category' ? `Kategori ${pr.targetCategory}` : 'Semua Item'})
                        </span>
                      )}
                      {pr.promoType === 'buy_x_get_y' && (
                        <span>Beli {pr.buyQty} gratis {pr.freeQty} ({pr.freeProductName || 'Bonus'})</span>
                      )}
                      {pr.promoType === 'tebus_murah' && (
                        <span>Belanja ≥ {formatRupiah(pr.minSpend)} → {pr.tebusProductName || 'Item'} hanya {formatRupiah(pr.tebusPrice)}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-num text-slate-500">
                      {formatDate(pr.startDate)} – {formatDate(pr.endDate)}
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          onSaveModule?.(
                            {
                              module: 'promo_rule',
                              code: pr.code,
                              title: pr.name,
                              status: pr.active ? 'nonaktif' : 'aktif',
                              amount: pr.discountPercent,
                              secondaryAmount: pr.discountAmount,
                              date: pr.startDate,
                              dueDate: pr.endDate,
                              payloadJson: JSON.stringify({ ...pr, active: !pr.active }),
                            },
                            pr.id,
                          )
                        }
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${pr.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}
                      >
                        {pr.active ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPromo(pr);
                          setPromoForm({
                            code: pr.code,
                            name: pr.name,
                            promoType: pr.promoType,
                            active: pr.active,
                            startDate: pr.startDate || todayDateInput(),
                            endDate: pr.endDate || '2026-12-31',
                            targetScope: pr.targetScope,
                            targetCategory: pr.targetCategory || '',
                            targetProductIds: pr.targetProductIds || [],
                            customerGroup: pr.customerGroup || '',
                            discountPercent: pr.discountPercent,
                            discountAmount: pr.discountAmount,
                            buyQty: pr.buyQty,
                            freeProductId: pr.freeProductId || '',
                            freeQty: pr.freeQty,
                            minSpend: pr.minSpend,
                            tebusProductId: pr.tebusProductId || '',
                            tebusPrice: pr.tebusPrice,
                            priority: pr.priority,
                          });
                          setPromoModalOpen(true);
                        }}
                        className="p-1 text-slate-400 hover:text-[#126AB2]"
                      >
                        <Edit3 className="w-3.5 h-3.5 inline" />
                      </button>
                      <button type="button" onClick={() => void onDeleteModule?.(pr.id)} className="p-1 text-slate-400 hover:text-red-600">
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
                {promoRules.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                      Belum ada aturan promo aktif. Klik <strong>Buat Promo Baru</strong> untuk menambah Diskon Periode, Buy X Get Y, atau Tebus Murah.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Promo Modal */}
      {promoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!onSaveModule) return;
              const freeProd = goods.find((g) => g.id === promoForm.freeProductId);
              const tebusProd = goods.find((g) => g.id === promoForm.tebusProductId);
              await onSaveModule(
                {
                  module: 'promo_rule',
                  code: promoForm.code.trim() || generateInvoiceNo('PRM'),
                  title: promoForm.name.trim(),
                  status: promoForm.active ? 'aktif' : 'nonaktif',
                  amount: Number(promoForm.discountPercent) || 0,
                  secondaryAmount: Number(promoForm.discountAmount) || 0,
                  date: promoForm.startDate,
                  dueDate: promoForm.endDate,
                  payloadJson: JSON.stringify({
                    ...promoForm,
                    freeProductName: freeProd?.name || '',
                    tebusProductName: tebusProd?.name || '',
                  }),
                },
                editingPromo?.id,
              );
              setPromoModalOpen(false);
            }}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-lg overflow-hidden shadow-xl text-xs"
          >
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{editingPromo ? 'Edit Aturan Promo' : 'Buat Aturan Promo Baru'}</h3>
              <button type="button" onClick={() => setPromoModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-4 grid grid-cols-2 gap-3 max-h-[72vh] overflow-y-auto">
              <div>
                <label className="font-semibold text-slate-600">Kode Promo</label>
                <input required value={promoForm.code} onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Jenis Promo</label>
                <select value={promoForm.promoType} onChange={(e) => setPromoForm({ ...promoForm, promoType: e.target.value as PromoRuleType })} className="mt-1 w-full h-8 px-2 border border-slate-200 rounded-lg bg-white">
                  <option value="discount">Diskon Periode (% / Rp)</option>
                  <option value="buy_x_get_y">Beli X Gratis Y</option>
                  <option value="tebus_murah">Tebus Murah (Min Belanja)</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="font-semibold text-slate-600">Nama Promosi *</label>
                <input required value={promoForm.name} onChange={(e) => setPromoForm({ ...promoForm, name: e.target.value })} placeholder="Promo Akhir Pekan / Tebus Minyak Goreng" className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Mulai Berlaku</label>
                <input type="date" value={promoForm.startDate} onChange={(e) => setPromoForm({ ...promoForm, startDate: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Berakhir Tanggal</label>
                <input type="date" value={promoForm.endDate} onChange={(e) => setPromoForm({ ...promoForm, endDate: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              {promoForm.promoType === 'discount' && (
                <>
                  <div>
                    <label className="font-semibold text-slate-600">Target Diskon</label>
                    <select value={promoForm.targetScope} onChange={(e) => setPromoForm({ ...promoForm, targetScope: e.target.value as 'all' | 'category' })} className="mt-1 w-full h-8 px-2 border border-slate-200 rounded-lg bg-white">
                      <option value="all">Semua Barang</option>
                      <option value="category">Per Kategori</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Kategori Target</label>
                    <select disabled={promoForm.targetScope !== 'category'} value={promoForm.targetCategory} onChange={(e) => setPromoForm({ ...promoForm, targetCategory: e.target.value })} className="mt-1 w-full h-8 px-2 border border-slate-200 rounded-lg bg-white disabled:bg-slate-50">
                      {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Diskon (%)</label>
                    <input type="number" min={0} max={100} value={promoForm.discountPercent} onChange={(e) => setPromoForm({ ...promoForm, discountPercent: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Potongan Flat / Qty (Rp)</label>
                    <input type="number" min={0} value={promoForm.discountAmount} onChange={(e) => setPromoForm({ ...promoForm, discountAmount: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num" />
                  </div>
                </>
              )}
              {promoForm.promoType === 'buy_x_get_y' && (
                <>
                  <div>
                    <label className="font-semibold text-slate-600">Minimal Beli (Qty)</label>
                    <input type="number" min={1} value={promoForm.buyQty} onChange={(e) => setPromoForm({ ...promoForm, buyQty: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Qty Bonus Gratis</label>
                    <input type="number" min={1} value={promoForm.freeQty} onChange={(e) => setPromoForm({ ...promoForm, freeQty: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num" />
                  </div>
                  <div className="col-span-2">
                    <label className="font-semibold text-slate-600">Produk Bonus Gratis</label>
                    <select value={promoForm.freeProductId} onChange={(e) => setPromoForm({ ...promoForm, freeProductId: e.target.value })} className="mt-1 w-full h-8 px-2 border border-slate-200 rounded-lg bg-white">
                      {goods.map((g) => <option key={g.id} value={g.id}>{g.sku} — {g.name}</option>)}
                    </select>
                  </div>
                </>
              )}
              {promoForm.promoType === 'tebus_murah' && (
                <>
                  <div>
                    <label className="font-semibold text-slate-600">Min. Belanja (Rp)</label>
                    <input type="number" min={0} value={promoForm.minSpend} onChange={(e) => setPromoForm({ ...promoForm, minSpend: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Harga Tebus Murah (Rp)</label>
                    <input type="number" min={0} value={promoForm.tebusPrice} onChange={(e) => setPromoForm({ ...promoForm, tebusPrice: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num" />
                  </div>
                  <div className="col-span-2">
                    <label className="font-semibold text-slate-600">Produk Tebus Murah</label>
                    <select value={promoForm.tebusProductId} onChange={(e) => setPromoForm({ ...promoForm, tebusProductId: e.target.value })} className="mt-1 w-full h-8 px-2 border border-slate-200 rounded-lg bg-white">
                      {goods.map((g) => <option key={g.id} value={g.id}>{g.sku} — {g.name}</option>)}
                    </select>
                  </div>
                </>
              )}
              <div>
                <label className="font-semibold text-slate-600">Khusus Grup Member</label>
                <select value={promoForm.customerGroup} onChange={(e) => setPromoForm({ ...promoForm, customerGroup: e.target.value })} className="mt-1 w-full h-8 px-2 border border-slate-200 rounded-lg bg-white">
                  <option value="">Semua Pelanggan</option>
                  <option value="member">Member</option>
                  <option value="grosir">Grosir</option>
                  <option value="umum">Umum</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Prioritas (Angka kecil lebih dulu)</label>
                <input type="number" value={promoForm.priority} onChange={(e) => setPromoForm({ ...promoForm, priority: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num" />
              </div>
            </div>
            <div className="px-4 py-3 border-t border-slate-100 flex justify-end gap-2">
              <button type="button" onClick={() => setPromoModalOpen(false)} className="h-8 px-3 border border-slate-200 rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-bold rounded-lg">Simpan Promo</button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Modal with 3-Mode Switcher (Mudah / Sedang / Mahir) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-200 w-full max-w-xl overflow-hidden shadow-xl">
            <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">{editing ? 'Edit Data Barang' : 'Tambah Barang Baru'}</h3>
              <div className="flex items-center gap-2">
                <div className="inline-flex bg-slate-100 rounded-lg p-0.5 text-[11px] font-bold">
                  {(['mudah', 'sedang', 'mahir'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setInputMode(m)}
                      className={`px-2.5 py-1 rounded-md capitalize transition-colors ${inputMode === m ? 'bg-[#126AB2] text-white' : 'text-slate-600'}`}
                    >
                      Mode {m}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="p-4 grid grid-cols-2 gap-3 text-xs max-h-[70vh] overflow-y-auto">
              <div>
                <label className="font-semibold text-slate-600">Kode Barang</label>
                <input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Barcode</label>
                <input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div className="col-span-2">
                <label className="font-semibold text-slate-600">Nama Barang</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Kategori</label>
                <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white">
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Satuan Dasar</label>
                <select value={form.unitName} onChange={(e) => setForm({ ...form, unitName: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white">
                  {units.length ? units.map((u) => <option key={u.id} value={u.shortName}>{u.shortName}</option>) : <option value="Pcs">Pcs</option>}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-600">HPP / Harga Beli</label>
                <input type="number" value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Harga Jual Umum</label>
                <input type="number" value={form.sellPrice} onChange={(e) => setForm({ ...form, sellPrice: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Stok Saat Ini</label>
                <input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'aktif' | 'nonaktif' })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white">
                  <option value="aktif">Aktif</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
              </div>

              {inputMode !== 'mudah' && (
                <>
                  <div>
                    <label className="font-semibold text-slate-600">Harga Grosir</label>
                    <input type="number" value={form.wholesalePrice} onChange={(e) => setForm({ ...form, wholesalePrice: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Min. Qty Grosir</label>
                    <input type="number" value={form.wholesaleMinQty} onChange={(e) => setForm({ ...form, wholesaleMinQty: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Stok Minimum</label>
                    <input type="number" value={form.minStock} onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Lokasi Rak</label>
                    <input value={form.rackLocation} onChange={(e) => setForm({ ...form, rackLocation: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Jenis Item</label>
                    <select value={metaDraft.itemType} onChange={(e) => setMetaDraft({ ...metaDraft, itemType: e.target.value as typeof metaDraft.itemType })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white">
                      <option value="Inventory">Inventory (Stok Fisik)</option>
                      <option value="Rakitan">Rakitan / Assembly (BOM)</option>
                      <option value="Jasa">Jasa / Layanan</option>
                      <option value="Non-Stok">Non-Stok / Biaya</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Merek / Brand</label>
                    <input value={metaDraft.brand} onChange={(e) => setMetaDraft({ ...metaDraft, brand: e.target.value })} placeholder="Opsional" className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                </>
              )}

              {inputMode === 'mahir' && (
                <div className="col-span-2 pt-2 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#126AB2]">Multi-Satuan &amp; Harga Bertingkat (Dus/Pack/Box)</span>
                    <button
                      type="button"
                      onClick={() =>
                        setMultiUnitsDraft((prev) =>
                          prev.length >= 5 ? prev : [...prev, { unitName: 'Dus', conversion: 12, sellPrice: form.sellPrice * 12, barcode: '' }],
                        )
                      }
                      className="px-2 py-1 rounded bg-[#EDF5FC] text-[#126AB2] font-bold text-[11px]"
                    >
                      + Tambah Satuan
                    </button>
                  </div>
                  {multiUnitsDraft.map((mu, idx) => (
                    <div key={idx} className="grid grid-cols-4 gap-1.5 items-center bg-slate-50 p-2 rounded-lg">
                      <input
                        value={mu.unitName}
                        onChange={(e) => setMultiUnitsDraft((prev) => prev.map((x, i) => (i === idx ? { ...x, unitName: e.target.value } : x)))}
                        placeholder="Satuan"
                        className="h-7 px-2 border border-slate-200 rounded bg-white"
                      />
                      <input
                        type="number"
                        min={2}
                        value={mu.conversion}
                        onChange={(e) => setMultiUnitsDraft((prev) => prev.map((x, i) => (i === idx ? { ...x, conversion: Number(e.target.value) } : x)))}
                        placeholder="Isi"
                        className="h-7 px-2 border border-slate-200 rounded bg-white font-num"
                      />
                      <input
                        type="number"
                        value={mu.sellPrice}
                        onChange={(e) => setMultiUnitsDraft((prev) => prev.map((x, i) => (i === idx ? { ...x, sellPrice: Number(e.target.value) } : x)))}
                        placeholder="Harga Jual"
                        className="h-7 px-2 border border-slate-200 rounded bg-white font-num"
                      />
                      <button
                        type="button"
                        onClick={() => setMultiUnitsDraft((prev) => prev.filter((_, i) => i !== idx))}
                        className="h-7 text-red-600 hover:bg-red-50 rounded font-semibold"
                      >
                        Hapus
                      </button>
                    </div>
                  ))}
                  <div>
                    <label className="font-semibold text-slate-600">Catatan Komponen BOM / Perakitan</label>
                    <input
                      value={metaDraft.bomSummary}
                      onChange={(e) => setMetaDraft({ ...metaDraft, bomSummary: e.target.value })}
                      placeholder="Contoh: 1x Kopi 200g + 2x Gula Sachet + 1x Cup"
                      className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="px-4 py-3 border-t border-slate-100 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg">Simpan Barang</button>
            </div>
          </form>
        </div>
      )}

      {/* Import Excel / CSV Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-5 space-y-3 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Import Barang dari Excel / CSV</h3>
              <button type="button" onClick={() => setImportOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <p className="text-slate-600">
              Format kolom: <code className="bg-slate-100 px-1 rounded">Kode, Nama Barang, Kategori, Satuan, Stok, HPP, Harga Jual, Harga Grosir, Rak</code>
            </p>
            <button
              type="button"
              onClick={downloadBarangTemplate}
              className="w-full h-9 rounded-lg border border-blue-200 bg-blue-50 text-[#126AB2] font-bold hover:bg-blue-100 transition-colors"
            >
              Download Template Excel (.xlsx)
            </button>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportCsv(file);
              }}
              className="block w-full text-xs border border-dashed border-slate-300 rounded-lg p-3"
            />
          </div>
        </div>
      )}

      {/* Safe Delete All Confirmation Modal */}
      {confirmDeleteAll && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-sm p-5 space-y-3 shadow-xl text-xs">
            <h3 className="text-sm font-bold text-red-600">Hapus Semua Barang?</h3>
            <p className="text-slate-600">Tindakan ini akan menghapus <strong>{goods.length}</strong> data barang dari toko Anda. Pastikan Anda sudah Export ke Excel sebagai cadangan.</p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setConfirmDeleteAll(false)} className="h-8 px-3 border border-slate-200 rounded-lg">Batal</button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmDeleteAll(false);
                  for (const item of goods) {
                    await onDelete(item.id);
                  }
                }}
                className="h-8 px-3 bg-red-600 text-white font-semibold rounded-lg"
              >
                Ya, Hapus Semua
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 2. DATA BIAYA — Uses DataToolbar + Icon KPI cards + Progress bars
 * ===================================================================== */
interface MasterBiayaViewProps {
  records: ModuleRecord[];
  onSave: (data: { module: 'biaya'; code: string; title: string; status: string; amount: number; secondaryAmount: number; date: string; accountName?: string; note?: string }, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function MasterBiayaView({ records, onSave, onDelete }: MasterBiayaViewProps) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [showFilterBar, setShowFilterBar] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'hampir' | 'over'>('all');
  const [sortBy, setSortBy] = useState<'budget_desc' | 'spent_desc' | 'pct_desc' | 'name'>('budget_desc');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ModuleRecord | null>(null);
  const [form, setForm] = useState({ code: '', title: '', budget: 0, spent: 0, accountName: 'Kas Laci Toko', note: '' });

  const allBiaya = useMemo(() => records.filter((r) => r.module === 'biaya'), [records]);

  const biayaList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allBiaya.filter((r) => {
      const spent = r.secondaryAmount || 0;
      const ratio = r.amount > 0 ? (spent / r.amount) * 100 : 0;
      if (statusFilter === 'hampir' && !(ratio >= 75 && ratio < 100)) return false;
      if (statusFilter === 'over' && ratio < 100) return false;
      return !q || r.code.toLowerCase().includes(q) || r.title.toLowerCase().includes(q) || (r.accountName || '').toLowerCase().includes(q);
    });
    list.sort((a, b) => {
      const pa = pinnedIds.includes(a.id) ? 0 : 1;
      const pb = pinnedIds.includes(b.id) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      if (sortBy === 'name') return a.title.localeCompare(b.title);
      if (sortBy === 'spent_desc') return (b.secondaryAmount || 0) - (a.secondaryAmount || 0);
      if (sortBy === 'pct_desc') {
        const ra = a.amount > 0 ? (a.secondaryAmount || 0) / a.amount : 0;
        const rb = b.amount > 0 ? (b.secondaryAmount || 0) / b.amount : 0;
        return rb - ra;
      }
      return b.amount - a.amount;
    });
    return list;
  }, [allBiaya, search, statusFilter, sortBy, pinnedIds]);

  const totalBudget = allBiaya.reduce((a, b) => a + b.amount, 0);
  const totalSpent = allBiaya.reduce((a, b) => a + (b.secondaryAmount || 0), 0);
  const remaining = totalBudget - totalSpent;
  const pct = totalBudget > 0 ? Math.min(100, (totalSpent / totalBudget) * 100) : 0;
  const hampirCount = allBiaya.filter((b) => {
    const r = b.amount > 0 ? ((b.secondaryAmount || 0) / b.amount) * 100 : 0;
    return r >= 75 && r < 100;
  }).length;
  const overCount = allBiaya.filter((b) => b.amount > 0 && ((b.secondaryAmount || 0) / b.amount) * 100 >= 100).length;
  const selected = biayaList.find((b) => b.id === selectedId);
  const isSelectedPinned = selectedId ? pinnedIds.includes(selectedId) : false;

  const openAdd = () => {
    setEditing(null);
    setForm({ code: `BY-${String(allBiaya.length + 1).padStart(2, '0')}`, title: '', budget: 1000000, spent: 0, accountName: 'Kas Laci Toko', note: '' });
    setModalOpen(true);
  };

  const openEdit = (b: ModuleRecord) => {
    setEditing(b);
    setForm({ code: b.code, title: b.title, budget: b.amount, spent: b.secondaryAmount || 0, accountName: b.accountName || '', note: b.note || '' });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave(
      {
        module: 'biaya',
        code: form.code,
        title: form.title,
        status: 'aktif',
        amount: Number(form.budget) || 0,
        secondaryAmount: Number(form.spent) || 0,
        date: todayDateInput(),
        accountName: form.accountName,
        note: form.note,
      },
      editing?.id,
    );
    setModalOpen(false);
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Tambah"
          addShortcut="F3"
          onAdd={openAdd}
          canEdit={Boolean(selected)}
          onEdit={() => selected && openEdit(selected)}
          pinned={isSelectedPinned}
          onTogglePin={() => {
            if (!selectedId) return;
            setPinnedIds((prev) => (prev.includes(selectedId) ? prev.filter((id) => id !== selectedId) : [...prev, selectedId]));
          }}
          canDelete={Boolean(selected)}
          onDelete={() => selected && void onDelete(selected.id)}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari kode / nama biaya / akun..."
          filterActive={showFilterBar || statusFilter !== 'all'}
          onToggleFilter={() => setShowFilterBar((v) => !v)}
          sortOptions={[
            { key: 'budget_desc', label: 'Anggaran Terbesar' },
            { key: 'spent_desc', label: 'Realisasi Terbesar' },
            { key: 'pct_desc', label: 'Serapan Tertinggi (%)' },
            { key: 'name', label: 'Nama Pos Biaya (A–Z)' },
          ]}
          sortBy={sortBy}
          onSortChange={(k) => setSortBy(k as typeof sortBy)}
          onExportExcel={() =>
            downloadCsv(
              'data-biaya-rfd-store.xlsx',
              ['Kode', 'Pos Biaya', 'Akun Kas', 'Anggaran', 'Realisasi'],
              biayaList.map((b) => [b.code, b.title, b.accountName || '', b.amount, b.secondaryAmount || 0]),
            )
          }
          onDownloadTemplate={() =>
            downloadExcelTemplateXlsx(
              'template-pos-biaya-rfd-store.xlsx',
              ['Kode', 'Pos Biaya', 'Akun Kas', 'Anggaran', 'Realisasi', 'Catatan'],
              [
                ['BY-01', 'Listrik & Air Toko', 'Kas Laci Toko', 1500000, 0, 'Tagihan bulanan'],
                ['BY-02', 'Internet & WiFi', 'Bank BCA Toko', 450000, 0, 'Paket bisnis'],
              ],
            )
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <button type="button" onClick={() => setStatusFilter('all')} className="p-3.5 flex items-center gap-3 text-left hover:bg-slate-50/70 transition-colors">
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Anggaran / Bulan</div>
              <div className="text-base font-extrabold tabular-nums text-slate-900 truncate">{formatRupiah(totalBudget)}</div>
              <div className="text-[10px] text-slate-400">{allBiaya.length} pos biaya</div>
            </div>
          </button>

          <button type="button" onClick={() => setSortBy('spent_desc')} className="p-3.5 flex items-center gap-3 text-left hover:bg-slate-50/70 transition-colors">
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Percent className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Realisasi Bulan Ini</div>
              <div className="text-base font-extrabold tabular-nums text-[#126AB2] truncate">{formatRupiah(totalSpent)}</div>
              <div className="text-[10px] text-slate-400">{pct.toFixed(1)}% terserap</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'hampir' ? 'all' : 'hampir')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${statusFilter === 'hampir' ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Hampir Habis (≥75%)</div>
              <div className="text-lg font-extrabold tabular-nums text-amber-600 leading-tight">{formatNumber(hampirCount)}</div>
              <div className="text-[10px] text-slate-400">perlu perhatian</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'over' ? 'all' : 'over')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${statusFilter === 'over' ? 'bg-red-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Check className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Sisa Anggaran</div>
              <div className={`text-base font-extrabold tabular-nums truncate ${remaining >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{formatRupiah(remaining)}</div>
              <div className="text-[10px] text-slate-400">{overCount} melebihi batas</div>
            </div>
          </button>
        </div>

        {/* Optional Filter Bar */}
        {showFilterBar && (
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600">Status Serapan:</span>
            {([
              { key: 'all', label: 'Semua' },
              { key: 'hampir', label: `Hampir Habis (${hampirCount})` },
              { key: 'over', label: `Melebihi Anggaran (${overCount})` },
            ] as const).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`h-7 px-2.5 rounded-lg border font-medium transition-colors ${
                  statusFilter === opt.key ? 'bg-[#EDF5FC] border-[#126AB2] text-[#126AB2] font-semibold' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => { setStatusFilter('all'); setSearch(''); }}
              className="ml-auto h-7 px-2.5 text-[#126AB2] font-semibold hover:underline"
            >
              Reset Filter
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50/80 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 text-left">
                <th className="px-4 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Nama Pos Biaya</th>
                <th className="px-4 py-2.5">Akun Kas</th>
                <th className="px-4 py-2.5 text-right">Anggaran</th>
                <th className="px-4 py-2.5 text-right">Realisasi</th>
                <th className="px-4 py-2.5 w-52">Progres</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {biayaList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">Belum ada pos biaya yang cocok.</td>
                </tr>
              ) : (
                biayaList.map((b) => {
                  const spent = b.secondaryAmount || 0;
                  const rawRatio = b.amount > 0 ? (spent / b.amount) * 100 : 0;
                  const ratio = Math.min(100, rawRatio);
                  const barColor = rawRatio >= 95 ? 'bg-red-500' : rawRatio >= 75 ? 'bg-amber-500' : 'bg-[#126AB2]';
                  const isPinned = pinnedIds.includes(b.id);
                  return (
                    <tr key={b.id} onClick={() => setSelectedId(b.id)} className={`cursor-pointer ${selectedId === b.id ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}>
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-700 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          {isPinned && <Pin className="w-3 h-3 text-[#126AB2] shrink-0" />}
                          {b.code}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900 flex items-center gap-2">
                          <span>{b.title}</span>
                          {rawRatio >= 100 && <span className="px-1.5 py-0.5 text-[10px] font-bold bg-red-50 text-red-600 rounded border border-red-200">Over</span>}
                        </div>
                        {b.note && <div className="text-[10.5px] text-slate-400">{b.note}</div>}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{b.accountName || '-'}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-medium whitespace-nowrap">{formatRupiah(b.amount)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-bold text-slate-900 whitespace-nowrap">{formatRupiah(spent)}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full ${barColor}`} style={{ width: `${ratio}%` }} />
                          </div>
                          <span className={`text-[10.5px] font-semibold tabular-nums w-11 text-right ${rawRatio >= 100 ? 'text-red-600' : ''}`}>{rawRatio.toFixed(0)}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <button type="button" onClick={(e) => { e.stopPropagation(); openEdit(b); }} className="p-1 text-slate-400 hover:text-[#126AB2]"><Edit3 className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); void onDelete(b.id); }} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold">{editing ? 'Edit Pos Biaya' : 'Tambah Pos Biaya'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-600">Kode</label>
                  <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Akun Kas Default</label>
                  <input value={form.accountName} onChange={(e) => setForm({ ...form, accountName: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Nama Pos Biaya</label>
                <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-600">Anggaran / Bulan</label>
                  <input type="number" value={form.budget} onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Realisasi Bulan Ini</label>
                  <input type="number" value={form.spent} onChange={(e) => setForm({ ...form, spent: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Catatan</label>
                <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-4 py-3 border-t border-slate-100 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3 text-xs border border-slate-200 rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] rounded-lg">Simpan</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 3. MASTER LAINNYA — EXACT Match to Video 1 (Screen_Recording_082556)
 * ===================================================================== */
type LainnyaKey =
  | 'kategori'
  | 'satuan'
  | 'rak'
  | 'ukuran'
  | 'warna'
  | 'pengiriman'
  | 'ekspedisi'
  | 'emoney'
  | 'agen'
  | 'group_harga'
  | 'diskon_kategori'
  | 'sales'
  | 'grup_pelanggan'
  | 'wilayah'
  | 'instansi';

interface MasterLainnyaViewProps {
  categories: Category[];
  units: Unit[];
  salesReps: SalesRep[];
  moduleRecords: ModuleRecord[];
  onSaveCategory: (p: Record<string, unknown>, id?: string) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onSaveUnit: (p: Record<string, unknown>, id?: string) => Promise<void>;
  onDeleteUnit: (id: string) => Promise<void>;
  onSaveSalesRep: (p: Record<string, unknown>, id?: string) => Promise<void>;
  onDeleteSalesRep: (id: string) => Promise<void>;
  onSaveModule: (
    data: { module: 'lainnya'; code: string; title: string; partnerName: string; status: string; amount: number; secondaryAmount?: number; date: string; dueDate?: string; note?: string; payloadJson?: string },
    id?: string,
  ) => Promise<void>;
  onDeleteModule: (id: string) => Promise<void>;
}

export function MasterLainnyaView({
  categories,
  units,
  salesReps,
  moduleRecords,
  onSaveCategory,
  onDeleteCategory,
  onSaveUnit,
  onDeleteUnit,
  onSaveSalesRep,
  onDeleteSalesRep,
  onSaveModule,
  onDeleteModule,
}: MasterLainnyaViewProps) {
  const [tab, setTab] = useState<LainnyaKey>('kategori');
  const [selectedCatId, setSelectedCatId] = useState<string>(categories[0]?.id || '');
  const [newCatName, setNewCatName] = useState('');
  const [newSubName, setNewSubName] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [modalForm, setModalForm] = useState({ code: '', title: '', phone: '', address: '', qtyMin: 2, diskon: 10, note: '' });

  const subCategories = useMemo(
    () => moduleRecords.filter((r) => r.module === 'lainnya' && r.partnerName === 'subkategori'),
    [moduleRecords],
  );

  const countFor = (k: LainnyaKey) => {
    if (k === 'kategori') return categories.length;
    if (k === 'satuan') return units.length;
    if (k === 'sales') return salesReps.length;
    return moduleRecords.filter((r) => r.module === 'lainnya' && r.partnerName === k).length;
  };

  const navGroups: Array<{ heading: string; items: Array<{ key: LainnyaKey; label: string; desc: string; icon: typeof Folder; hint: string; colLabel: string }> }> = [
    {
      heading: 'DETAIL BARANG',
      items: [
        { key: 'kategori', label: 'Kategori & Sub Kategori', desc: 'Kelompok barang utama', icon: FolderTree, hint: 'Dipakai di Master Barang (pilihan Kategori dan Sub Kategori) dan filter laporan', colLabel: 'KATEGORI' },
        { key: 'satuan', label: 'Satuan', desc: 'PCS, BOX, KG...', icon: Scale, hint: 'Dipakai di Master Barang (Satuan 1–4) dan kasir', colLabel: 'SATUAN' },
        { key: 'rak', label: 'Lokasi Rak', desc: 'Tempat simpan barang', icon: MapPin, hint: 'Dipakai di Master Barang (Lokasi) untuk memudahkan mencari barang', colLabel: 'LOKASI RAK' },
        { key: 'ukuran', label: 'Ukuran', desc: 'S, M, L, XL, XXL...', icon: Ruler, hint: 'Dipakai di barang dengan cek per ukuran / warna', colLabel: 'UKURAN' },
        { key: 'warna', label: 'Warna', desc: 'Varian warna barang', icon: Palette, hint: 'Dipakai di barang dengan varian warna', colLabel: 'WARNA' },
      ],
    },
    {
      heading: 'PENJUALAN & HARGA',
      items: [
        { key: 'pengiriman', label: 'Pengiriman', desc: 'Jasa / cara kirim', icon: Truck, hint: 'Dipakai di kasir (kolom Pengiriman / jasa kirim)', colLabel: 'JASA PENGIRIMAN' },
        { key: 'ekspedisi', label: 'Ekspedisi & Kurir', desc: 'JNE, J&T, SiCepat, Grab...', icon: Globe, hint: 'Referensi ekspedisi untuk menu Pengiriman Penjualan & Website Order', colLabel: 'EKSPEDISI' },
        { key: 'emoney', label: 'E-Money & QRIS', desc: 'GoPay, OVO, DANA, QRIS...', icon: CreditCard, hint: 'Kanal dompet digital & QRIS yang tampil pada split payment kasir', colLabel: 'KANAL E-MONEY' },
        { key: 'agen', label: 'Agen', desc: 'Kelompok harga agen', icon: Store, hint: 'Dipakai di kasir (pilihan Agen) dan harga per group di Master Barang', colLabel: 'NAMA AGEN' },
        { key: 'group_harga', label: 'Group Harga Pelanggan', desc: 'Harga khusus pelanggan', icon: Tag, hint: 'Dipakai di Master Pelanggan (group harga) dan harga per group di Master Barang', colLabel: 'NAMA GROUP' },
        { key: 'diskon_kategori', label: 'Diskon Kategori', desc: 'Diskon gabungan semua varian', icon: Percent, hint: 'Contoh: kategori ABC, satuan DUS, 5 = all bags cash; 10 = diskon khusus penjualan. Tiap aturan cocok dipakai potongan terbesar.', colLabel: 'KATEGORI' },
        { key: 'sales', label: 'Sales', desc: 'Salesman & sales keliling', icon: UserCheck, hint: 'Dipakai di penjualan & Master Pelanggan (kolom Sales). Login aplikasi & absensi sales diatur di Back Office → Absensi → Pengaturan → Sales', colLabel: 'SALES' },
      ],
    },
    {
      heading: 'PELANGGAN',
      items: [
        { key: 'grup_pelanggan', label: 'Grup Pelanggan', desc: 'Bronze, Silver, Gold, VIP...', icon: Users, hint: 'Segmen loyalitas pelanggan untuk aturan Promo & Diskon Periode', colLabel: 'GRUP PELANGGAN' },
        { key: 'wilayah', label: 'Wilayah / Area', desc: 'Kecamatan / zona kirim', icon: MapPin, hint: 'Zona pengiriman pelanggan & analisis penjualan per wilayah', colLabel: 'WILAYAH / AREA' },
        { key: 'instansi', label: 'Instansi', desc: 'Kantor / sekolah pelanggan', icon: Building, hint: 'Muncul sebagai pilihan Instansi saat input Master Pelanggan; data nama ikut mengubah pelanggan yang memakainya', colLabel: 'INSTANSI' },
      ],
    },
  ];

  const allMeta = navGroups.flatMap((g) => g.items);
  const activeMeta = allMeta.find((m) => m.key === tab) || allMeta[0];
  const activeCat = categories.find((c) => c.id === selectedCatId) || categories[0];
  const activeSubs = subCategories.filter((s) => s.code === activeCat?.id);

  const openAddModal = () => {
    setEditingId(undefined);
    setModalForm({
      code: tab === 'sales' ? `SLS-${String(salesReps.length + 1).padStart(2, '0')}` : '',
      title: '',
      phone: '',
      address: '',
      qtyMin: 2,
      diskon: 10,
      note: '',
    });
    setModalOpen(true);
  };

  const openEditItem = (
    id: string,
    opts: { code?: string; title: string; phone?: string; qtyMin?: number; diskon?: number; note?: string },
  ) => {
    setEditingId(id);
    setModalForm({
      code: opts.code || '',
      title: opts.title,
      phone: opts.phone || '',
      address: '',
      qtyMin: opts.qtyMin ?? 2,
      diskon: opts.diskon ?? 10,
      note: opts.note || '',
    });
    setModalOpen(true);
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalForm.title.trim()) return;
    if (tab === 'kategori') {
      await onSaveCategory({ name: modalForm.title.trim().toUpperCase(), description: modalForm.note.trim() }, editingId);
    } else if (tab === 'satuan') {
      await onSaveUnit({ name: modalForm.title.trim(), shortName: modalForm.title.trim().toUpperCase().slice(0, 10) }, editingId);
    } else if (tab === 'sales') {
      await onSaveSalesRep(
        {
          code: modalForm.code.trim() || `SLS-${Date.now().toString().slice(-3)}`,
          name: modalForm.title.trim(),
          phone: modalForm.phone.trim(),
          commissionPercent: Number(modalForm.diskon) || 0,
          status: 'aktif',
        },
        editingId,
      );
    } else if (tab === 'diskon_kategori') {
      await onSaveModule(
        {
          module: 'lainnya',
          code: `DSK-${Date.now().toString().slice(-3)}`,
          title: modalForm.title.trim().toUpperCase(),
          partnerName: 'diskon_kategori',
          status: 'aktif',
          amount: Number(modalForm.qtyMin) || 2,
          secondaryAmount: Number(modalForm.diskon) || 0,
          date: todayDateInput(),
          dueDate: '2026-12-31',
          note: modalForm.note.trim() || 'Semua cara bayar; penjualan toko',
        },
        editingId,
      );
    } else {
      await onSaveModule(
        {
          module: 'lainnya',
          code: modalForm.code.trim() || `${tab.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-3)}`,
          title: modalForm.title.trim(),
          partnerName: tab,
          status: 'aktif',
          amount: 0,
          date: todayDateInput(),
          note: modalForm.note.trim(),
        },
        editingId,
      );
    }
    setModalOpen(false);
  };

  const q = tableSearch.trim().toLowerCase();
  const genericRows = moduleRecords
    .filter((r) => r.module === 'lainnya' && r.partnerName === tab)
    .filter((r) => !q || r.title.toLowerCase().includes(q) || r.code.toLowerCase().includes(q));

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <h1 className="text-lg font-bold text-slate-900">Master Lainnya</h1>
        <HelpCircle className="w-4 h-4 text-slate-400" />
      </div>
      <p className="text-xs text-slate-500 -mt-2">Data referensi yang dipakai saat input barang dan transaksi</p>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs grid grid-cols-1 lg:grid-cols-12 min-h-[580px]">
        {/* Left Vertical Menu Panel matching Video 1 */}
        <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 p-3 space-y-4 bg-white">
          {navGroups.map((grp) => (
            <div key={grp.heading} className="space-y-1">
              <div className="px-2.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">{grp.heading}</div>
              {grp.items.map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setTab(item.key);
                      setTableSearch('');
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                      active ? 'bg-[#EDF5FC] text-[#126AB2]' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#126AB2]' : 'text-slate-400'}`} />
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs truncate ${active ? 'font-bold' : 'font-semibold'}`}>{item.label}</div>
                      <div className={`text-[10px] truncate ${active ? 'text-blue-500' : 'text-slate-400'}`}>{item.desc}</div>
                    </div>
                    <span className={`text-[10.5px] font-bold tabular-nums px-1.5 py-0.5 rounded ${active ? 'bg-blue-100 text-[#126AB2]' : 'text-slate-400'}`}>
                      {countFor(item.key)}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-9 flex flex-col">
          {/* Header Row */}
          <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-bold text-slate-900">{activeMeta.label}</h2>
                <span className="px-2 py-0.5 text-[10.5px] font-semibold bg-slate-100 text-slate-600 rounded-full tabular-nums">
                  {countFor(tab)} data
                </span>
              </div>
              <p className="text-[11.5px] text-slate-500 mt-0.5">{activeMeta.desc}</p>
            </div>

            {tab !== 'kategori' && (
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder={`Cari ${activeMeta.label.toLowerCase()}...`}
                    className="h-8 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg w-48 focus:outline-none focus:border-[#126AB2]"
                  />
                </div>
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1 h-8 px-3.5 text-xs font-bold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah
                </button>
              </div>
            )}
          </div>

          {/* KATEGORI & SUB KATEGORI: Exact 2-step side-by-side split */}
          {tab === 'kategori' ? (
            <div className="flex-1 flex flex-col">
              <div className="px-5 py-2.5 bg-slate-50/70 border-b border-slate-100 flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-[#126AB2] text-white text-[10px] font-bold flex items-center justify-center">1</span>
                  Buat atau pilih kategori
                </span>
                <span className="text-slate-300">→</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold flex items-center justify-center">2</span>
                  Tambahkan sub kategori (opsional)
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 flex-1 divide-y md:divide-y-0 md:divide-x divide-slate-100">
                {/* Col 1: Kategori */}
                <div className="p-4 flex flex-col gap-3">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newCatName.trim()) return;
                      await onSaveCategory({ name: newCatName.trim().toUpperCase(), description: '' });
                      setNewCatName('');
                    }}
                    className="flex gap-2"
                  >
                    <input
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="Ketik kategori baru, lalu Enter"
                      className="flex-1 h-8 px-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
                    />
                    <button type="submit" className="h-8 px-3 text-xs font-bold text-white bg-[#126AB2] rounded-lg whitespace-nowrap">
                      + Tambah
                    </button>
                  </form>

                  <div className="divide-y divide-slate-100 border border-slate-100 rounded-lg overflow-y-auto max-h-[380px]">
                    {categories.map((c) => {
                      const subCnt = subCategories.filter((s) => s.code === c.id).length;
                      const isSel = activeCat?.id === c.id;
                      return (
                        <div
                          key={c.id}
                          onClick={() => setSelectedCatId(c.id)}
                          className={`group px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer text-xs ${
                            isSel ? 'bg-[#EDF5FC] text-[#126AB2]' : 'hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Folder className={`w-4 h-4 shrink-0 ${isSel ? 'text-[#126AB2]' : 'text-slate-400'}`} />
                            <span className="font-bold truncate uppercase">{c.name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] text-slate-400 mr-1">{subCnt > 0 ? `${subCnt} sub` : 'tanpa sub'}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditItem(c.id, { title: c.name, note: c.description || '' });
                              }}
                              className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-[#126AB2]"
                              title="Edit kategori"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void onDeleteCategory(c.id);
                              }}
                              className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-600"
                              title="Hapus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {categories.length === 0 && (
                      <div className="px-4 py-8 text-center text-xs text-slate-400">Belum ada kategori.</div>
                    )}
                  </div>
                </div>

                {/* Col 2: Sub Kategori */}
                <div className="p-4 flex flex-col gap-3">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                    Sub Kategori dari <span className="text-[#126AB2]">{activeCat?.name || '-'}</span>
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newSubName.trim() || !activeCat) return;
                      await onSaveModule({
                        module: 'lainnya',
                        code: activeCat.id,
                        title: newSubName.trim().toUpperCase(),
                        partnerName: 'subkategori',
                        status: 'aktif',
                        amount: 0,
                        date: todayDateInput(),
                        note: activeCat.name,
                      });
                      setNewSubName('');
                    }}
                    className="flex gap-2"
                  >
                    <input
                      value={newSubName}
                      onChange={(e) => setNewSubName(e.target.value)}
                      disabled={!activeCat}
                      placeholder="Ketik sub kategori (mis. SNACK) lalu Enter"
                      className="flex-1 h-8 px-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2] disabled:bg-slate-50"
                    />
                    <button type="submit" disabled={!activeCat} className="h-8 px-3 text-xs font-bold text-white bg-[#126AB2] rounded-lg disabled:opacity-40 whitespace-nowrap">
                      + Tambah
                    </button>
                  </form>

                  {activeSubs.length === 0 ? (
                    <div className="flex-1 border border-dashed border-slate-200 rounded-xl p-8 flex flex-col items-center justify-center text-center text-xs text-slate-400">
                      <FolderTree className="w-8 h-8 text-slate-200 mb-2" />
                      <div className="font-bold text-slate-600">
                        {activeCat?.name || 'Kategori'} belum punya sub kategori
                      </div>
                      <p className="mt-1 max-w-xs leading-relaxed">
                        Sub kategori bersifat <strong>opsional</strong>. Bila perlu, ketik di kotak atas, misalnya <strong>SNACK</strong>, lalu tekan Enter.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-100 rounded-lg">
                      {activeSubs.map((s) => (
                        <div key={s.id} className="px-3 py-2 flex items-center justify-between text-xs hover:bg-slate-50">
                          <span className="font-semibold text-slate-800">{s.title}</span>
                          <button type="button" onClick={() => void onDeleteModule(s.id)} className="text-slate-400 hover:text-red-600">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : tab === 'satuan' ? (
            <div className="flex-1 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                    <th className="px-5 py-2.5 w-14">No</th>
                    <th className="px-5 py-2.5">Satuan</th>
                    <th className="px-5 py-2.5 text-right w-24">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {units
                    .filter((u) => !q || u.shortName.toLowerCase().includes(q) || u.name.toLowerCase().includes(q))
                    .map((u, idx) => (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="px-5 py-2.5 text-slate-400 tabular-nums">{idx + 1}</td>
                        <td className="px-5 py-2.5 font-bold uppercase text-slate-800">{u.shortName}</td>
                        <td className="px-5 py-2.5 text-right whitespace-nowrap">
                          <button type="button" onClick={() => openEditItem(u.id, { title: u.name || u.shortName })} className="p-1 text-slate-400 hover:text-[#126AB2]" title="Edit satuan"><Edit3 className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => void onDeleteUnit(u.id)} className="p-1 text-slate-400 hover:text-red-600" title="Hapus satuan"><Trash2 className="w-3.5 h-3.5" /></button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : tab === 'sales' ? (
            <div className="flex-1 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                    <th className="px-4 py-2.5 w-12">No</th>
                    <th className="px-4 py-2.5">Kode</th>
                    <th className="px-4 py-2.5">Nama</th>
                    <th className="px-4 py-2.5">Telepon</th>
                    <th className="px-4 py-2.5 text-right">Komisi</th>
                    <th className="px-4 py-2.5 text-right w-24">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {salesReps
                    .filter((s) => !q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q))
                    .map((s, idx) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 text-slate-400">{idx + 1}</td>
                        <td className="px-4 py-2.5 font-mono font-bold text-[#126AB2]">{s.code}</td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{s.name}</td>
                        <td className="px-4 py-2.5 font-mono text-slate-600">{s.phone || '-'}</td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{s.commissionPercent}%</td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <button type="button" onClick={() => openEditItem(s.id, { code: s.code, title: s.name, phone: s.phone || '', diskon: s.commissionPercent })} className="p-1 text-slate-400 hover:text-[#126AB2]" title="Edit sales"><Edit3 className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => void onDeleteSalesRep(s.id)} className="p-1 text-slate-400 hover:text-red-600" title="Hapus sales"><Trash2 className="w-3.5 h-3.5" /></button>
                        </td>
                      </tr>
                    ))}
                  {salesReps.length === 0 && (
                    <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-400">Belum ada data sales. Klik <strong>+ Tambah</strong>.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : tab === 'diskon_kategori' ? (
            <div className="flex-1 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                    <th className="px-4 py-2.5 w-12">No</th>
                    <th className="px-4 py-2.5">Kategori</th>
                    <th className="px-4 py-2.5">Syarat Qty Gabungan</th>
                    <th className="px-4 py-2.5">Diskon</th>
                    <th className="px-4 py-2.5">Berlaku</th>
                    <th className="px-4 py-2.5">Periode</th>
                    <th className="px-4 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {genericRows.map((r, idx) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-slate-400">{idx + 1}</td>
                      <td className="px-4 py-2.5 font-bold text-[#126AB2] uppercase">{r.title}</td>
                      <td className="px-4 py-2.5 font-semibold">≥ {r.amount} unit</td>
                      <td className="px-4 py-2.5 font-bold text-emerald-700">{r.secondaryAmount || 0}%</td>
                      <td className="px-4 py-2.5 text-slate-600">{r.note || 'Semua cara bayar'}</td>
                      <td className="px-4 py-2.5 text-slate-500">{r.date} s/d {r.dueDate || '∞'}</td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <button type="button" onClick={() => openEditItem(r.id, { code: r.code, title: r.title, qtyMin: r.amount, diskon: r.secondaryAmount || 0, note: r.note || '' })} className="p-1 text-slate-400 hover:text-[#126AB2]" title="Edit diskon"><Edit3 className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => void onDeleteModule(r.id)} className="p-1 text-slate-400 hover:text-red-600" title="Hapus diskon"><Trash2 className="w-3.5 h-3.5" /></button>
                      </td>
                    </tr>
                  ))}
                  {genericRows.length === 0 && (
                    <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-400">Belum ada aturan diskon kategori.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex-1 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                    <th className="px-5 py-2.5 w-14">No</th>
                    <th className="px-5 py-2.5">{activeMeta.colLabel}</th>
                    <th className="px-5 py-2.5">Keterangan</th>
                    <th className="px-5 py-2.5 text-right w-24">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {genericRows.map((r, idx) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-5 py-2.5 text-slate-400 tabular-nums">{idx + 1}</td>
                      <td className="px-5 py-2.5 font-bold uppercase text-slate-800">{r.title}</td>
                      <td className="px-5 py-2.5 text-slate-500">{r.note || '-'}</td>
                      <td className="px-5 py-2.5 text-right whitespace-nowrap">
                        <button type="button" onClick={() => openEditItem(r.id, { code: r.code, title: r.title, note: r.note || '' })} className="p-1 text-slate-400 hover:text-[#126AB2]" title="Edit data"><Edit3 className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => void onDeleteModule(r.id)} className="p-1 text-slate-400 hover:text-red-600" title="Hapus data"><Trash2 className="w-3.5 h-3.5" /></button>
                      </td>
                    </tr>
                  ))}
                  {genericRows.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-5 py-16 text-center text-slate-400">
                        <div className="font-semibold text-slate-600">Belum ada data</div>
                        <div className="text-[11px] mt-1">Klik <strong>Tambah</strong> untuk membuat data pertama.</div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Bottom hint strip matching Video 1 */}
          <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500 flex items-center gap-2">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>{activeMeta.hint}</span>
          </div>
        </div>
      </div>

      {/* Add Modal for generic tabs */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form onSubmit={handleModalSubmit} className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden text-xs">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold">{editingId ? 'Edit' : 'Tambah'} {activeMeta.label}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-4 space-y-3">
              {tab === 'sales' && (
                <div>
                  <label className="font-semibold text-slate-600">Kode Sales</label>
                  <input value={modalForm.code} onChange={(e) => setModalForm({ ...modalForm, code: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                </div>
              )}
              <div>
                <label className="font-semibold text-slate-600">{tab === 'diskon_kategori' ? 'Nama Kategori' : `Nama ${activeMeta.label}`}</label>
                <input required value={modalForm.title} onChange={(e) => setModalForm({ ...modalForm, title: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              {tab === 'sales' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-600">No. Telepon</label>
                    <input value={modalForm.phone} onChange={(e) => setModalForm({ ...modalForm, phone: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Komisi (%)</label>
                    <input type="number" step="0.5" value={modalForm.diskon} onChange={(e) => setModalForm({ ...modalForm, diskon: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                </div>
              )}
              {tab === 'diskon_kategori' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-600">Min. Qty Gabungan</label>
                    <input type="number" value={modalForm.qtyMin} onChange={(e) => setModalForm({ ...modalForm, qtyMin: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Diskon (%)</label>
                    <input type="number" value={modalForm.diskon} onChange={(e) => setModalForm({ ...modalForm, diskon: Number(e.target.value) })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                </div>
              )}
              {tab !== 'satuan' && tab !== 'sales' && (
                <div>
                  <label className="font-semibold text-slate-600">Keterangan</label>
                  <input value={modalForm.note} onChange={(e) => setModalForm({ ...modalForm, note: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                </div>
              )}
            </div>
            <div className="px-4 py-3 border-t border-slate-100 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3 border border-slate-200 rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
