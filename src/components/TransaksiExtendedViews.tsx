import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Landmark,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { downloadExcelTemplateXlsx, downloadExcelXlsx, parseExcelOrCsvFile } from '../lib/excelUtils';
import { downloadCsv, formatDate, formatNumber, formatRupiah, generateInvoiceNo, todayDateInput } from '../lib/format';
import type { ModuleKey, ModuleRecord, Product, StoreProfile } from '../types';
import { DataToolbar } from './DataToolbar';
export { MemberCardDesignerView as KartuMemberView } from './MemberCardDesignerView';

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

function isPastDue(dueDate?: string): boolean {
  if (!dueDate) return false;
  return dueDate < todayDateInput();
}

function isDueSoon(dueDate?: string): boolean {
  if (!dueDate) return false;
  const today = todayDateInput();
  if (dueDate < today) return false;
  const diff = (Date.parse(dueDate) - Date.parse(today)) / (1000 * 60 * 60 * 24);
  return diff >= 0 && diff <= 7;
}

/* =====================================================================
 * 1. PPOB (Video 01:26 - 01:38)
 * ===================================================================== */
const PPOB_CATEGORIES = [
  'Pulsa',
  'Data',
  'PLN',
  'E-Money',
  'Games',
  'Aktivasi Voucher',
  'Axis Data',
  'eSIM',
  'Gas',
  'Masa Aktif',
  'Paket SMS & Telpon',
  'Streaming',
  'TV',
  'Media Sosial',
  'Malaysia TOPUP',
  'Singapore TOPUP',
  'Thailand TOPUP',
];

const PPOB_CATALOG: Record<string, Array<{ code: string; name: string; cost: number }>> = {
  Pulsa: [
    { code: 'TSEL10', name: 'Telkomsel 10.000', cost: 10250 },
    { code: 'TSEL25', name: 'Telkomsel 25.000', cost: 24900 },
    { code: 'TSEL50', name: 'Telkomsel 50.000', cost: 49500 },
    { code: 'ISAT20', name: 'Indosat 20.000', cost: 20100 },
    { code: 'XL50', name: 'XL Axiata 50.000', cost: 49600 },
  ],
  Data: [
    { code: 'DT10', name: 'Telkomsel OMG 10GB 30H', cost: 44000 },
    { code: 'DT25', name: 'Indosat Freedom 25GB 30H', cost: 68000 },
    { code: 'DT15', name: 'XL Xtra Combo 15GB', cost: 54000 },
  ],
  PLN: [
    { code: 'PLN20', name: 'Token PLN 20.000', cost: 20300 },
    { code: 'PLN50', name: 'Token PLN 50.000', cost: 50300 },
    { code: 'PLN100', name: 'Token PLN 100.000', cost: 100300 },
    { code: 'PLN200', name: 'Token PLN 200.000', cost: 200300 },
  ],
  'E-Money': [
    { code: 'DANA50', name: 'Saldo DANA 50.000', cost: 50600 },
    { code: 'GOPAY50', name: 'GoPay Customer 50.000', cost: 50800 },
    { code: 'OVO100', name: 'OVO Cash 100.000', cost: 100900 },
  ],
};

interface PpobItemDisplay {
  id?: string;
  code: string;
  name: string;
  category: string;
  cost: number;
  sellPrice?: number;
  isCustom?: boolean;
}

export function PpobView({ records, onSave, onDelete }: { records: ModuleRecord[]; onSave: SaveModFn; onDelete: (id: string) => Promise<void> }) {
  const [cat, setCat] = useState('Pulsa');
  const [targetNo, setTargetNo] = useState('');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [profitMargin, setProfitMargin] = useState(2000);

  // Manual category & product + Excel upload states
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ModuleRecord | null>(null);
  const [itemForm, setItemForm] = useState({ code: '', name: '', category: 'Pulsa', cost: 10000, sellPrice: 12000 });
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadInfo, setUploadInfo] = useState('');

  const customCategories = useMemo(
    () => records.filter((r) => r.module === 'ppob' && r.status === 'kategori'),
    [records],
  );
  const customItems = useMemo(
    () => records.filter((r) => r.module === 'ppob' && r.status === 'katalog'),
    [records],
  );
  const ppobTx = useMemo(
    () => records.filter((r) => r.module === 'ppob' && r.status !== 'katalog' && r.status !== 'kategori'),
    [records],
  );

  const allCategories = useMemo(() => {
    const seen = new Set<string>(PPOB_CATEGORIES);
    customCategories.forEach((c) => {
      if (c.title.trim()) seen.add(c.title.trim());
    });
    customItems.forEach((it) => {
      if (it.partnerName?.trim()) seen.add(it.partnerName.trim());
    });
    return Array.from(seen);
  }, [customCategories, customItems]);

  const totalSales = ppobTx.reduce((a, b) => a + b.amount, 0);
  const totalProfit = ppobTx.reduce((a, b) => a + (b.secondaryAmount || 0), 0);

  const items: PpobItemDisplay[] = useMemo(() => {
    const customForCat: PpobItemDisplay[] = customItems
      .filter((r) => (r.partnerName || 'Pulsa').toLowerCase() === cat.toLowerCase())
      .map((r) => ({
        id: r.id,
        code: r.code,
        name: r.title,
        category: r.partnerName || cat,
        cost: r.amount,
        sellPrice: r.secondaryAmount && r.secondaryAmount > 0 ? r.secondaryAmount : undefined,
        isCustom: true,
      }));

    const customCodes = new Set(customForCat.map((c) => c.code.toUpperCase()));
    const builtIn: PpobItemDisplay[] = (PPOB_CATALOG[cat] || []).filter(
      (b) => !customCodes.has(b.code.toUpperCase()),
    ).map((b) => ({
      code: b.code,
      name: b.name,
      category: cat,
      cost: b.cost,
      isCustom: false,
    }));

    const fallback: PpobItemDisplay[] =
      customForCat.length === 0 && builtIn.length === 0
        ? [
            { code: `${cat.slice(0, 3).toUpperCase()}25`, name: `${cat} Paket 25.000`, category: cat, cost: 24500 },
            { code: `${cat.slice(0, 3).toUpperCase()}50`, name: `${cat} Paket 50.000`, category: cat, cost: 48800 },
            { code: `${cat.slice(0, 3).toUpperCase()}100`, name: `${cat} Paket 100.000`, category: cat, cost: 97500 },
          ]
        : [];

    const merged = [...customForCat, ...builtIn, ...fallback];
    const q = catalogSearch.trim().toLowerCase();
    return q ? merged.filter((it) => it.name.toLowerCase().includes(q) || it.code.toLowerCase().includes(q)) : merged;
  }, [cat, catalogSearch, customItems]);

  const filteredTx = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return ppobTx;
    return ppobTx.filter(
      (r) => r.code.toLowerCase().includes(q) || r.title.toLowerCase().includes(q) || (r.partnerName || '').toLowerCase().includes(q),
    );
  }, [ppobTx, historySearch]);

  const handleOrder = async (item: PpobItemDisplay) => {
    const num = targetNo.trim() || '081200000000';
    const sellPrice = item.sellPrice && item.sellPrice > 0 ? item.sellPrice : item.cost + profitMargin;
    const margin = Math.max(0, sellPrice - item.cost);
    await onSave({
      module: 'ppob',
      code: generateInvoiceNo('PPOB'),
      title: `${item.name} — ${num}`,
      partnerName: num,
      status: 'berhasil',
      amount: sellPrice,
      secondaryAmount: margin,
      date: new Date().toISOString(),
      accountName: 'Saldo PPOB',
      note: `Kategori: ${item.category} · Modal ${formatRupiah(item.cost)}`,
    });
    setTargetNo('');
  };

  const downloadPpobTemplate = () => {
    downloadExcelTemplateXlsx(
      'template-katalog-ppob-rfd-store.xlsx',
      ['Kode', 'Nama Produk', 'Kategori', 'Harga Modal', 'Harga Jual'],
      [
        ['TSEL10', 'Telkomsel Pulsa 10.000', 'Pulsa', 10200, 12000],
        ['PLN50', 'Token Listrik PLN 50.000', 'PLN', 50250, 52500],
        ['ML86', 'Mobile Legends 86 Diamonds', 'Games', 20500, 23000],
        ['PDAM01', 'Tagihan Air PDAM Bulanan', 'PDAM', 1000, 3500],
      ],
      [
        ['Kolom', 'Keterangan Pengisian'],
        ['Kode', 'Kode SKU produk PPOB (unik)'],
        ['Nama Produk', 'Nama produk yang tampil di menu PPOB'],
        ['Kategori', 'Nama kategori (otomatis dibuat jika belum ada)'],
        ['Harga Modal', 'Harga modal / kulakan tanpa titik/koma'],
        ['Harga Jual', 'Harga jual ke pelanggan (kosong = Modal + Laba default)'],
      ],
    );
  };

  const handleUploadPpobExcel = async (file: File) => {
    setUploading(true);
    setUploadInfo('');
    try {
      const rows = await parseExcelOrCsvFile(file);
      const dataRows = rows.slice(1);
      let importedCount = 0;
      const addedCats = new Set<string>(allCategories.map((c) => c.toLowerCase()));

      for (const cols of dataRows.slice(0, 150)) {
        const [rawCode, rawName, rawCat, rawCost, rawSell] = cols;
        if (!rawName) continue;
        const itemCat = (rawCat || cat || 'Pulsa').trim();
        if (!addedCats.has(itemCat.toLowerCase())) {
          addedCats.add(itemCat.toLowerCase());
          await onSave({
            module: 'ppob',
            code: `CAT-${Date.now().toString().slice(-4)}`,
            title: itemCat,
            partnerName: itemCat,
            status: 'kategori',
            amount: 0,
            date: new Date().toISOString(),
          });
        }
        const cost = Number(String(rawCost || '0').replace(/[^0-9.-]/g, '')) || 0;
        const sell = Number(String(rawSell || '0').replace(/[^0-9.-]/g, '')) || cost + profitMargin;
        await onSave({
          module: 'ppob',
          code: (rawCode || `PPB-${Date.now().toString().slice(-4)}`).slice(0, 60),
          title: rawName.slice(0, 180),
          partnerName: itemCat.slice(0, 150),
          status: 'katalog',
          amount: Math.max(0, cost),
          secondaryAmount: Math.max(0, sell),
          date: new Date().toISOString(),
        });
        importedCount++;
      }
      setUploadInfo(`Berhasil mengimpor ${importedCount} produk PPOB.`);
      window.setTimeout(() => {
        setUploadModalOpen(false);
        setUploadInfo('');
      }, 1100);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div>
            <h1 className="text-base font-bold text-slate-900">PPOB &amp; Produk Digital</h1>
            <p className="text-xs text-slate-500">Pulsa, paket data, token PLN, e-money — tambah kategori &amp; produk manual atau upload Excel</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => { setNewCatName(''); setCatModalOpen(true); }}
              className="inline-flex items-center gap-1 h-8 px-2.5 font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5 text-[#126AB2]" /> Kategori
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingItem(null);
                setItemForm({ code: `PPB-${String(customItems.length + 1).padStart(3, '0')}`, name: '', category: cat, cost: 10000, sellPrice: 10000 + profitMargin });
                setItemModalOpen(true);
              }}
              className="inline-flex items-center gap-1 h-8 px-2.5 font-bold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" /> Produk PPOB
            </button>
            <button
              type="button"
              onClick={downloadPpobTemplate}
              className="inline-flex items-center gap-1 h-8 px-2.5 font-semibold text-[#126AB2] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Template Excel
            </button>
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="inline-flex items-center gap-1 h-8 px-2.5 font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg"
            >
              <Upload className="w-3.5 h-3.5" /> Upload Excel
            </button>
            <div className="flex items-center gap-1.5 pl-1 border-l border-slate-200">
              <span className="text-slate-500 font-semibold">Laba default:</span>
              <input
                type="number"
                value={profitMargin}
                onChange={(e) => setProfitMargin(Math.max(0, Number(e.target.value)))}
                className="w-20 h-8 px-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold text-right"
              />
            </div>
          </div>
        </div>

        {/* Icon-badge KPI strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Total Transaksi</div>
              <div className="text-sm font-bold text-slate-900 tabular-nums">{formatNumber(ppobTx.length)}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Omzet PPOB</div>
              <div className="text-sm font-bold text-[#126AB2] tabular-nums truncate">{formatRupiah(totalSales)}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Total Laba</div>
              <div className="text-sm font-bold text-emerald-600 tabular-nums truncate">{formatRupiah(totalProfit)}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Produk Kustom</div>
              <div className="text-xs font-bold text-amber-700 truncate">{formatNumber(customItems.length)} item · {allCategories.length} kategori</div>
            </div>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div className="relative">
              <Smartphone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={targetNo}
                onChange={(e) => setTargetNo(e.target.value)}
                placeholder="Nomor HP / ID pelanggan / nomor meter..."
                className="w-full h-10 pl-9 pr-3 text-sm font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
              />
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder={`Cari produk di kategori ${cat}...`}
                className="w-full h-10 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 items-center">
            {allCategories.map((c) => {
              const customCatRec = customCategories.find((cr) => cr.title.toLowerCase() === c.toLowerCase());
              return (
                <div key={c} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => { setCat(c); setCatalogSearch(''); }}
                    className={`px-2.5 py-1 text-[11px] font-semibold border transition-colors ${
                      customCatRec ? 'rounded-l-lg border-r-0' : 'rounded-lg'
                    } ${
                      cat === c
                        ? 'bg-[#126AB2] text-white border-[#126AB2]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {c}
                  </button>
                  {customCatRec && (
                    <button
                      type="button"
                      onClick={() => void onDelete(customCatRec.id)}
                      title={`Hapus kategori ${c}`}
                      className={`px-1.5 py-1 text-[11px] border rounded-r-lg transition-colors ${
                        cat === c
                          ? 'bg-[#0E5590] text-white border-[#126AB2] hover:bg-red-600'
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            {items.map((it) => {
              const displaySell = it.sellPrice && it.sellPrice > 0 ? it.sellPrice : it.cost + profitMargin;
              const customRec = it.id ? customItems.find((r) => r.id === it.id) : undefined;
              return (
                <div
                  key={`${it.code}-${it.id || 'def'}`}
                  className="relative group p-3 rounded-xl border border-slate-200 hover:border-[#126AB2] hover:bg-blue-50/40 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => void handleOrder(it)}
                    className="w-full text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold text-slate-400">{it.code}</span>
                      {it.isCustom && (
                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-blue-50 text-[#126AB2] rounded">
                          Manual/Excel
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-slate-900 mt-0.5 pr-10">{it.name}</div>
                    <div className="flex items-center justify-between mt-2 text-xs">
                      <span className="text-slate-500">Modal {formatRupiah(it.cost)}</span>
                      <span className="font-bold text-[#126AB2] tabular-nums">{formatRupiah(displaySell)}</span>
                    </div>
                  </button>
                  {customRec && (
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity bg-white/95 rounded-md px-1 py-0.5 shadow-xs border border-slate-200">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingItem(customRec);
                          setItemForm({
                            code: customRec.code,
                            name: customRec.title,
                            category: customRec.partnerName || cat,
                            cost: customRec.amount,
                            sellPrice: customRec.secondaryAmount || customRec.amount + profitMargin,
                          });
                          setItemModalOpen(true);
                        }}
                        className="p-0.5 text-slate-400 hover:text-[#126AB2]"
                        title="Edit produk PPOB"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDelete(customRec.id)}
                        className="p-0.5 text-slate-400 hover:text-red-600"
                        title="Hapus produk PPOB"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {items.length === 0 && (
              <div className="col-span-full text-center py-6 text-xs text-slate-400">Produk PPOB tidak ditemukan.</div>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          search={historySearch}
          onSearchChange={setHistorySearch}
          searchPlaceholder="Cari kode atau nomor tujuan..."
          onExportExcel={() =>
            downloadExcelXlsx(
              'riwayat-ppob-rfd-store.xlsx',
              ['Kode', 'Tanggal', 'Produk / Tujuan', 'Harga Jual', 'Laba', 'Status'],
              filteredTx.map((r) => [r.code, r.date, r.title, r.amount, r.secondaryAmount || 0, r.status]),
            )
          }
          onDownloadTemplate={downloadPpobTemplate}
          onImportExcel={() => setUploadModalOpen(true)}
        />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                <th className="px-4 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Tanggal</th>
                <th className="px-4 py-2.5">Produk / Tujuan</th>
                <th className="px-4 py-2.5 text-right">Harga Jual</th>
                <th className="px-4 py-2.5 text-right">Laba</th>
                <th className="px-4 py-2.5 text-right">Hapus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTx.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono font-bold text-[#126AB2]">{r.code}</td>
                  <td className="px-4 py-2.5 text-slate-500">{formatDate(r.date)}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{r.title}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-bold">{formatRupiah(r.amount)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-emerald-600 font-bold">{formatRupiah(r.secondaryAmount || 0)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button type="button" onClick={() => void onDelete(r.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                  </td>
                </tr>
              ))}
              {filteredTx.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Klik salah satu produk di atas untuk mencatat transaksi PPOB.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Category Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newCatName.trim()) return;
              const label = newCatName.trim();
              await onSave({
                module: 'ppob',
                code: `CAT-${Date.now().toString().slice(-4)}`,
                title: label,
                partnerName: label,
                status: 'kategori',
                amount: 0,
                date: new Date().toISOString(),
              });
              setCat(label);
              setCatModalOpen(false);
            }}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-sm shadow-xl overflow-hidden text-xs"
          >
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold">Tambah Kategori PPOB Manual</h3>
              <button type="button" onClick={() => setCatModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="font-semibold text-slate-600">Nama Kategori *</label>
                <input
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Mis: PDAM / BPJS / WiFi IndiHome"
                  className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
                />
              </div>
            </div>
            <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setCatModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan Kategori</button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Item PPOB Modal */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSave(
                {
                  module: 'ppob',
                  code: itemForm.code.trim() || `PPB-${Date.now().toString().slice(-4)}`,
                  title: itemForm.name.trim(),
                  partnerName: itemForm.category.trim() || cat,
                  status: 'katalog',
                  amount: Math.max(0, Number(itemForm.cost) || 0),
                  secondaryAmount: Math.max(0, Number(itemForm.sellPrice) || 0),
                  date: editingItem?.date || new Date().toISOString(),
                },
                editingItem?.id,
              );
              setCat(itemForm.category.trim() || cat);
              setItemModalOpen(false);
            }}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden text-xs"
          >
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold">{editingItem ? 'Edit Produk PPOB' : 'Tambah Produk PPOB Manual'}</h3>
              <button type="button" onClick={() => setItemModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-600">Kode SKU *</label>
                  <input required value={itemForm.code} onChange={(e) => setItemForm({ ...itemForm, code: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Kategori *</label>
                  <select value={itemForm.category} onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    {allCategories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Nama Produk PPOB *</label>
                <input required value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} placeholder="Mis: Token PLN 50.000 / Kuota 15GB" className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-600">Harga Modal (Rp)</label>
                  <input type="number" min="0" value={itemForm.cost} onChange={(e) => setItemForm({ ...itemForm, cost: Number(e.target.value) })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Harga Jual (Rp)</label>
                  <input type="number" min="0" value={itemForm.sellPrice} onChange={(e) => setItemForm({ ...itemForm, sellPrice: Number(e.target.value) })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-mono" />
                </div>
              </div>
            </div>
            <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setItemModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan Produk</button>
            </div>
          </form>
        </div>
      )}

      {/* Upload Excel PPOB Modal */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-5 space-y-3 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Upload Katalog PPOB dari Excel</h3>
              <button type="button" onClick={() => setUploadModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <p className="text-slate-600 leading-relaxed">
              Kolom Excel: <code className="bg-slate-100 px-1 rounded">Kode, Nama Produk, Kategori, Harga Modal, Harga Jual</code>. Kategori yang belum ada akan otomatis dibuat.
            </p>
            <button
              type="button"
              onClick={downloadPpobTemplate}
              className="w-full h-9 rounded-lg border border-blue-200 bg-blue-50 text-[#126AB2] font-bold hover:bg-blue-100 transition-colors"
            >
              Download Template Excel PPOB (.xlsx)
            </button>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              disabled={uploading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadPpobExcel(file);
              }}
              className="block w-full border border-dashed border-slate-300 rounded-lg p-3.5 text-slate-600"
            />
            {uploading && <div className="text-[#126AB2] font-semibold">Mengimpor produk PPOB...</div>}
            {uploadInfo && <div className="text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">{uploadInfo}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 2. WEBSITE ORDER LEGACY EXPORT (kept for safety; App uses WebsiteOrderSuiteView)
 * ===================================================================== */
const WEB_THEMES = [
  { id: 'blue', name: 'Biru Modern', primary: '#126AB2', bg: '#EDF5FC' },
  { id: 'emerald', name: 'Hijau Segar', primary: '#059669', bg: '#ECFDF5' },
  { id: 'slate', name: 'Minimalis Gelap', primary: '#0F172A', bg: '#F8FAFC' },
  { id: 'rose', name: 'Merah Berani', primary: '#DC2626', bg: '#FEF2F2' },
];

export function WebsiteOrderView({
  store,
  products,
  records,
  onSave,
}: {
  store: StoreProfile;
  products: Product[];
  records: ModuleRecord[];
  onSave: SaveModFn;
}) {
  const [tab, setTab] = useState<'pesanan' | 'setup' | 'ulasan'>('pesanan');
  const [storeOnline, setStoreOnline] = useState(true);
  const [themeId, setThemeId] = useState('blue');
  const [bannerText, setBannerText] = useState('Gratis Ongkir Radius 3 Km untuk Belanja Rp 100.000!');
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);

  const orders = useMemo(() => records.filter((r) => r.module === 'website_order'), [records]);
  const theme = WEB_THEMES.find((t) => t.id === themeId) || WEB_THEMES[0];
  const visibleGoods = products.filter((p) => !p.isService && !hiddenIds.includes(p.id));
  const slug = store.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'toko-saya';

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Website Order &amp; Toko Online</h1>
          <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
            <Globe className="w-3.5 h-3.5 text-[#126AB2]" />
            <span className="font-mono text-[#126AB2]">rfdretail.net/{slug}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setPreviewOpen(true)} className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium bg-white border border-slate-200 rounded-lg">
            <ExternalLink className="w-3.5 h-3.5" /> Lihat Website
          </button>
          <button type="button" onClick={() => setStoreOnline((v) => !v)} className="h-8 px-3 text-xs font-semibold rounded-lg bg-slate-900 text-white">
            {storeOnline ? 'Tutup Sementara' : 'Buka Toko'}
          </button>
        </div>
      </div>
      <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-1 w-fit">
        {(['pesanan', 'setup', 'ulasan'] as const).map((k) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize ${tab === k ? 'bg-[#126AB2] text-white' : 'text-slate-600'}`}>{k}</button>
        ))}
      </div>
      {tab === 'pesanan' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
          {orders.length} pesanan online masuk.
        </div>
      )}
      {tab === 'setup' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
          <input value={bannerText} onChange={(e) => setBannerText(e.target.value)} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
          <div className="flex gap-2">
            {WEB_THEMES.map((t) => (
              <button key={t.id} type="button" onClick={() => setThemeId(t.id)} className="px-3 py-1.5 rounded border text-xs">{t.name}</button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void onSave({ module: 'website_config', code: 'WEB-CFG', title: store.name, status: storeOnline ? 'online' : 'tutup', amount: visibleGoods.length, date: new Date().toISOString(), note: bannerText })}
            className="h-9 px-4 bg-[#126AB2] text-white font-semibold rounded-lg"
          >
            Simpan
          </button>
          <button type="button" onClick={() => setHiddenIds([])} className="ml-2 h-9 px-3 border border-slate-200 rounded-lg">Reset Produk</button>
        </div>
      )}
      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl w-full max-w-lg p-4">
            <div className="flex justify-between items-center mb-2">
              <strong style={{ color: theme.primary }}>{store.name}</strong>
              <button type="button" onClick={() => setPreviewOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-slate-600">{bannerText}</p>
          </div>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 3. PEMBAYARAN ANGSURAN (Video 03:11 - 03:12) — Master-Detail + KPI Strip
 * ===================================================================== */
export function AngsuranView({ records, onSave, onDelete }: { records: ModuleRecord[]; onSave: SaveModFn; onDelete: (id: string) => Promise<void> }) {
  const all = useMemo(() => records.filter((r) => r.module === 'angsuran'), [records]);
  const [tab, setTab] = useState<'aktif' | 'lunas' | 'semua'>('aktif');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ModuleRecord | null>(null);

  const [partner, setPartner] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState(500000);
  const [paidAmount, setPaidAmount] = useState(0);
  const [dueDate, setDueDate] = useState(todayDateInput());
  const [note, setNote] = useState('');

  const [payOpen, setPayOpen] = useState<ModuleRecord | null>(null);
  const [payInput, setPayInput] = useState('0');

  const stats = useMemo(() => {
    const aktifList = all.filter((r) => r.status !== 'lunas');
    const totalSisa = aktifList.reduce((a, b) => a + Math.max(0, b.amount - (b.secondaryAmount || 0)), 0);
    const soonCount = aktifList.filter((r) => isDueSoon(r.dueDate)).length;
    const lateCount = aktifList.filter((r) => isPastDue(r.dueDate)).length;
    return { aktifCount: aktifList.length, lunasCount: all.length - aktifList.length, totalSisa, soonCount, lateCount };
  }, [all]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((r) => {
      if (tab === 'aktif' && r.status === 'lunas') return false;
      if (tab === 'lunas' && r.status !== 'lunas') return false;
      if (!q) return true;
      return r.code.toLowerCase().includes(q) || (r.partnerName || '').toLowerCase().includes(q) || r.title.toLowerCase().includes(q);
    });
  }, [all, tab, search]);

  const selected = filtered.find((r) => r.id === selectedId) || filtered[0] || null;

  const openAdd = () => {
    setEditing(null);
    setPartner('');
    setTitle('');
    setAmount(500000);
    setPaidAmount(0);
    setDueDate(todayDateInput());
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (r: ModuleRecord) => {
    setEditing(r);
    setPartner(r.partnerName || '');
    setTitle(r.title);
    setAmount(r.amount);
    setPaidAmount(r.secondaryAmount || 0);
    setDueDate(r.dueDate || todayDateInput());
    setNote(r.note || '');
    setModalOpen(true);
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Tambah"
          addShortcut="F3"
          onAdd={openAdd}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari kode, pelanggan, keterangan..."
          filterActive={tab !== 'aktif'}
          onToggleFilter={() => setTab((p) => (p === 'aktif' ? 'lunas' : p === 'lunas' ? 'semua' : 'aktif'))}
          onExportExcel={() =>
            downloadCsv(
              'pembayaran-angsuran-rfd-store.csv',
              ['Kode', 'Pelanggan', 'Keterangan', 'Jatuh Tempo', 'Total', 'Terbayar', 'Sisa', 'Status'],
              filtered.map((r) => [r.code, r.partnerName || '', r.title, r.dueDate || '', r.amount, r.secondaryAmount || 0, Math.max(0, r.amount - (r.secondaryAmount || 0)), r.status]),
            )
          }
        />

        {/* Icon-badge KPI strip matching video 03:11 */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <button type="button" onClick={() => setTab('aktif')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-blue-50/40">
            <span className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Faktur Angsuran Aktif</div>
              <div className="text-base font-bold text-[#126AB2] tabular-nums">{formatNumber(stats.aktifCount)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab('aktif')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
            <span className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Banknote className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Total Sisa Angsuran</div>
              <div className="text-sm sm:text-base font-bold text-slate-900 tabular-nums truncate">{formatRupiah(stats.totalSisa)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab('aktif')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-amber-50/40">
            <span className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Jatuh Tempo 7 Hari</div>
              <div className="text-base font-bold text-amber-600 tabular-nums">{formatNumber(stats.soonCount)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab('aktif')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-red-50/40">
            <span className="w-9 h-9 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Terlambat</div>
              <div className={`text-base font-bold tabular-nums ${stats.lateCount > 0 ? 'text-red-600' : 'text-slate-900'}`}>{formatNumber(stats.lateCount)}</div>
            </div>
          </button>
        </div>

        <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            {([['aktif', `Aktif (${stats.aktifCount})`], ['lunas', `Lunas (${stats.lunasCount})`], ['semua', `Semua (${all.length})`]] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setTab(k)} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
                {l}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500 tabular-nums font-medium">{filtered.length} angsuran</span>
        </div>

        {/* Master-Detail Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[360px]">
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200 divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">Belum ada jadwal angsuran pada filter ini.</div>
            ) : (
              filtered.map((r) => {
                const sisa = Math.max(0, r.amount - (r.secondaryAmount || 0));
                const late = r.status !== 'lunas' && isPastDue(r.dueDate);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedId(r.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors ${
                      selected?.id === r.id ? 'bg-[#EDF5FC] border-l-4 border-l-[#126AB2]' : 'hover:bg-slate-50 border-l-4 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-bold text-[#126AB2]">{r.code}</div>
                        <div className="text-sm font-bold text-slate-900 truncate mt-0.5">{r.partnerName}</div>
                        <div className="text-[11px] text-slate-500 truncate">{r.title}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${r.status === 'lunas' ? 'bg-emerald-50 text-emerald-700' : late ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700'}`}>
                        {r.status === 'lunas' ? 'Lunas' : late ? 'Terlambat' : 'Berjalan'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between mt-2 text-[11px] text-slate-500">
                      <span>Jatuh tempo: {r.dueDate || '-'}</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">Sisa {formatRupiah(sisa)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-7 p-5 bg-slate-50/40">
            {!selected ? (
              <div className="h-full flex flex-col items-center justify-center text-xs text-slate-400 py-14">
                <CreditCard className="w-8 h-8 mb-2 opacity-30" />
                Pilih faktur angsuran untuk melihat detail &amp; mencatat pembayaran.
              </div>
            ) : (() => {
              const paid = selected.secondaryAmount || 0;
              const sisa = Math.max(0, selected.amount - paid);
              const pct = selected.amount > 0 ? Math.min(100, Math.round((paid / selected.amount) * 100)) : 0;
              return (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-200">
                    <div>
                      <div className="font-mono text-xs font-bold text-[#126AB2]">{selected.code}</div>
                      <div className="text-base font-bold text-slate-900 mt-0.5">{selected.partnerName}</div>
                      <div className="text-xs text-slate-500">{selected.title} · Jatuh tempo: {selected.dueDate || '-'}</div>
                    </div>
                    <span className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase ${selected.status === 'lunas' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                      {selected.status === 'lunas' ? 'Lunas' : 'Berjalan'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-white border border-slate-200 rounded-xl p-3">
                      <div className="text-[10.5px] text-slate-500">Total Tagihan</div>
                      <div className="text-sm font-bold font-mono text-slate-900 mt-0.5">{formatRupiah(selected.amount)}</div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-3">
                      <div className="text-[10.5px] text-slate-500">Sudah Dibayar</div>
                      <div className="text-sm font-bold font-mono text-emerald-600 mt-0.5">{formatRupiah(paid)}</div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-3">
                      <div className="text-[10.5px] text-slate-500">Sisa Angsuran</div>
                      <div className="text-sm font-bold font-mono text-amber-600 mt-0.5">{formatRupiah(sisa)}</div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold text-slate-700">
                      <span>Progres Pelunasan</span>
                      <span className="font-mono text-[#126AB2]">{pct}%</span>
                    </div>
                    <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-[#126AB2] rounded-full transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  {selected.note && (
                    <div className="bg-white border border-slate-200 rounded-lg p-3 text-xs text-slate-600">
                      <strong className="text-slate-800">Catatan:</strong> {selected.note}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {selected.status !== 'lunas' && (
                      <>
                        <button
                          type="button"
                          onClick={() => { setPayOpen(selected); setPayInput(String(sisa)); }}
                          className="px-4 py-2 text-xs font-bold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg"
                        >
                          Catat Pembayaran
                        </button>
                        <button
                          type="button"
                          onClick={() => void onSave({ ...selected, module: 'angsuran', status: 'lunas', secondaryAmount: selected.amount }, selected.id)}
                          className="px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg"
                        >
                          Tandai Lunas
                        </button>
                      </>
                    )}
                    <button type="button" onClick={() => openEdit(selected)} className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 rounded-lg">
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button type="button" onClick={() => void onDelete(selected.id)} className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-red-600 bg-white border border-red-200 hover:bg-red-50 rounded-lg">
                      <Trash2 className="w-3.5 h-3.5" /> Hapus
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!partner.trim()) return;
              const isPaid = paidAmount >= amount && amount > 0;
              await onSave(
                {
                  module: 'angsuran',
                  code: editing?.code || generateInvoiceNo('ANG'),
                  title: title || 'Cicilan Nota Kredit',
                  partnerName: partner,
                  status: isPaid ? 'lunas' : 'berjalan',
                  amount,
                  secondaryAmount: Math.min(amount, Math.max(0, paidAmount)),
                  date: editing?.date || todayDateInput(),
                  dueDate,
                  note,
                },
                editing?.id,
              );
              setModalOpen(false);
            }}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{editing ? 'Edit Angsuran' : 'Catat Angsuran Baru'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pelanggan</label>
                <input required value={partner} onChange={(e) => setPartner(e.target.value)} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Keterangan Nota</label>
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Cicilan Nota PJ-..." className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Total Tagihan (Rp)</label>
                  <input type="number" min="0" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-full h-9 px-3 font-mono border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sudah Dibayar (Rp)</label>
                  <input type="number" min="0" value={paidAmount} onChange={(e) => setPaidAmount(Number(e.target.value))} className="w-full h-9 px-3 font-mono border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Jatuh Tempo</label>
                <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Catatan</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3.5 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-semibold rounded-lg">Simpan</button>
            </div>
          </form>
        </div>
      )}

      {/* Pay Installment Modal */}
      {payOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const nextPaid = (payOpen.secondaryAmount || 0) + Math.max(0, Number(payInput) || 0);
              await onSave(
                {
                  ...payOpen,
                  module: 'angsuran',
                  secondaryAmount: Math.min(payOpen.amount, nextPaid),
                  status: nextPaid >= payOpen.amount ? 'lunas' : 'berjalan',
                },
                payOpen.id,
              );
              setPayOpen(null);
            }}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-sm shadow-xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Bayar Angsuran {payOpen.code}</h3>
              <button type="button" onClick={() => setPayOpen(null)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div className="text-slate-600">{payOpen.partnerName} · Sisa <strong>{formatRupiah(Math.max(0, payOpen.amount - (payOpen.secondaryAmount || 0)))}</strong></div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nominal Setoran (Rp)</label>
                <input required type="number" min="1" value={payInput} onChange={(e) => setPayInput(e.target.value)} className="w-full h-9 px-3 font-mono border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setPayOpen(null)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan Bayar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 4. GIRO IN / GIRO OUT (Unified DataToolbar + KPI Strip + Modal)
 * ===================================================================== */
export function GiroView({ direction, records, onSave, onDelete }: { direction: 'in' | 'out'; records: ModuleRecord[]; onSave: SaveModFn; onDelete: (id: string) => Promise<void> }) {
  const modKey: ModuleKey = direction === 'in' ? 'giro_in' : 'giro_out';
  const all = useMemo(() => records.filter((r) => r.module === modKey), [records, modKey]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'belum_cair' | 'cair' | 'tolak'>('all');
  const [sortBy, setSortBy] = useState('due_asc');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ModuleRecord | null>(null);

  const [bankNo, setBankNo] = useState('');
  const [partner, setPartner] = useState('');
  const [accountName, setAccountName] = useState('Bank BCA Toko');
  const [amount, setAmount] = useState(1000000);
  const [dueDate, setDueDate] = useState(todayDateInput());
  const [note, setNote] = useState('');

  const stats = useMemo(() => {
    const totalVal = all.reduce((a, b) => a + b.amount, 0);
    const belum = all.filter((r) => r.status === 'belum_cair');
    const cair = all.filter((r) => r.status === 'cair');
    const overdue = belum.filter((r) => isPastDue(r.dueDate)).length;
    return {
      totalVal,
      belumSum: belum.reduce((a, b) => a + b.amount, 0),
      belumCount: belum.length,
      cairSum: cair.reduce((a, b) => a + b.amount, 0),
      cairCount: cair.length,
      overdue,
    };
  }, [all]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = all.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return r.code.toLowerCase().includes(q) || r.title.toLowerCase().includes(q) || (r.partnerName || '').toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'highest') return b.amount - a.amount;
      return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
    });
  }, [all, statusFilter, search, sortBy]);

  const openAdd = () => {
    setEditing(null);
    setBankNo('');
    setPartner('');
    setAccountName('Bank BCA Toko');
    setAmount(1000000);
    setDueDate(todayDateInput());
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (r: ModuleRecord) => {
    setEditing(r);
    setBankNo(r.title);
    setPartner(r.partnerName || '');
    setAccountName(r.accountName || 'Bank BCA Toko');
    setAmount(r.amount);
    setDueDate(r.dueDate || todayDateInput());
    setNote(r.note || '');
    setModalOpen(true);
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Tambah Giro"
          addShortcut="F3"
          onAdd={openAdd}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari no. giro, bank, pihak..."
          filterActive={statusFilter !== 'all'}
          onToggleFilter={() =>
            setStatusFilter((p) => (p === 'all' ? 'belum_cair' : p === 'belum_cair' ? 'cair' : p === 'cair' ? 'tolak' : 'all'))
          }
          sortOptions={[
            { key: 'due_asc', label: 'Tanggal Cair Terdekat' },
            { key: 'highest', label: 'Nominal Tertinggi' },
          ]}
          sortBy={sortBy}
          onSortChange={setSortBy}
          onExportExcel={() =>
            downloadCsv(
              `giro-${direction}-rfd-store.csv`,
              ['Kode', 'Bank / No Giro', direction === 'in' ? 'Pelanggan' : 'Supplier', 'Tanggal Cair', 'Status', 'Nominal'],
              filtered.map((r) => [r.code, r.title, r.partnerName || '', r.dueDate || '', r.status, r.amount]),
            )
          }
        />

        {/* Icon-badge KPI strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <button type="button" onClick={() => setStatusFilter('all')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-blue-50/40">
            <span className="w-8 h-8 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              {direction === 'in' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Total Giro {direction === 'in' ? 'Masuk' : 'Keluar'}</div>
              <div className="text-sm font-bold text-[#126AB2] tabular-nums truncate">{formatRupiah(stats.totalVal)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setStatusFilter('belum_cair')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-amber-50/40">
            <span className="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Belum Cair ({stats.belumCount})</div>
              <div className="text-sm font-bold text-amber-600 tabular-nums truncate">{formatRupiah(stats.belumSum)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setStatusFilter('cair')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-emerald-50/40">
            <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Sudah Cair ({stats.cairCount})</div>
              <div className="text-sm font-bold text-emerald-600 tabular-nums truncate">{formatRupiah(stats.cairSum)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setStatusFilter('belum_cair')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-red-50/40">
            <span className="w-8 h-8 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Lewat Tanggal Cair</div>
              <div className={`text-sm font-bold tabular-nums ${stats.overdue > 0 ? 'text-red-600' : 'text-slate-900'}`}>{formatNumber(stats.overdue)} bilyet</div>
            </div>
          </button>
        </div>

        <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            {([['all', 'Semua'], ['belum_cair', 'Belum Cair'], ['cair', 'Cair'], ['tolak', 'Ditolak']] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setStatusFilter(k)} className={`px-3 py-1 text-xs font-semibold rounded-md ${statusFilter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
                {l}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500 font-medium tabular-nums">{filtered.length} bilyet giro</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Bank / No. Giro</th>
                <th className="px-4 py-2.5">{direction === 'in' ? 'Pelanggan' : 'Supplier'}</th>
                <th className="px-4 py-2.5">Tanggal Cair</th>
                <th className="px-4 py-2.5 text-right">Nominal</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => {
                const overdue = r.status === 'belum_cair' && isPastDue(r.dueDate);
                return (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${r.status === 'cair' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : r.status === 'tolak' ? 'bg-red-50 text-red-700 border border-red-200' : overdue ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                        {r.status === 'cair' ? 'Sudah Cair' : r.status === 'tolak' ? 'Ditolak' : overdue ? 'Lewat Tgl' : 'Belum Cair'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono font-bold text-[#126AB2]">{r.code}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{r.title}</div>
                      <div className="text-[10.5px] text-slate-400">{r.accountName || '-'}</div>
                    </td>
                    <td className="px-4 py-2.5">{r.partnerName}</td>
                    <td className={`px-4 py-2.5 font-mono ${overdue ? 'text-red-600 font-bold' : 'text-slate-600'}`}>{r.dueDate || '-'}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{formatRupiah(r.amount)}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1.5">
                      {r.status === 'belum_cair' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void onSave(
                                {
                                  ...r,
                                  module: modKey,
                                  status: 'cair',
                                  note: `${r.note ? r.note + ' · ' : ''}Cair/Lunas (${todayDateInput()})`,
                                },
                                r.id,
                              )
                            }
                            className="px-2 py-1 text-[10.5px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                          >
                            Cairkan (Lunas)
                          </button>
                          <button
                            type="button"
                            onClick={() => void onSave({ ...r, module: modKey, status: 'tolak' }, r.id)}
                            className="px-2 py-1 text-[10.5px] font-bold text-red-600 bg-red-50 border border-red-200 rounded-md hover:bg-red-100"
                          >
                            Tolak
                          </button>
                        </>
                      )}
                      {r.status !== 'belum_cair' && (
                        <button
                          type="button"
                          onClick={() => void onSave({ ...r, module: modKey, status: 'belum_cair' }, r.id)}
                          className="px-2 py-1 text-[10.5px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100"
                        >
                          Reset Pending
                        </button>
                      )}
                      <button type="button" onClick={() => openEdit(r)} className="p-1 text-slate-400 hover:text-[#126AB2]" title="Edit"><Edit3 className="w-3.5 h-3.5 inline" /></button>
                      <button type="button" onClick={() => void onDelete(r.id)} className="p-1 text-slate-400 hover:text-red-600" title="Hapus"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">Belum ada data giro.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!bankNo.trim() || !partner.trim()) return;
              await onSave(
                {
                  module: modKey,
                  code: editing?.code || generateInvoiceNo(direction === 'in' ? 'BG-IN' : 'BG-OUT'),
                  title: bankNo,
                  partnerName: partner,
                  status: editing?.status || 'belum_cair',
                  amount,
                  date: editing?.date || todayDateInput(),
                  dueDate,
                  accountName,
                  note,
                },
                editing?.id,
              );
              setModalOpen(false);
            }}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{editing ? 'Edit Bilyet Giro' : `Tambah Giro ${direction === 'in' ? 'Masuk' : 'Keluar'}`}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Bank &amp; No. Bilyet</label>
                <input required value={bankNo} onChange={(e) => setBankNo(e.target.value)} placeholder="BCA - 8821001" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{direction === 'in' ? 'Pelanggan' : 'Supplier'}</label>
                <input required value={partner} onChange={(e) => setPartner(e.target.value)} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nominal Giro (Rp)</label>
                  <input type="number" min="0" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-full h-9 px-3 font-mono border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal Cair</label>
                  <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Rekening Tujuan</label>
                <input value={accountName} onChange={(e) => setAccountName(e.target.value)} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Catatan</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-semibold rounded-lg">Simpan Giro</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 5. SERVIS BARANG (Video 03:21)
 * ===================================================================== */
export function ServisBarangView({ records, onSave, onDelete }: { records: ModuleRecord[]; onSave: SaveModFn; onDelete: (id: string) => Promise<void> }) {
  const list = useMemo(() => records.filter((r) => r.module === 'servis'), [records]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'sedang_diservis' | 'siap_diambil' | 'diambil'>('all');
  const [sortBy, setSortBy] = useState('newest');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ModuleRecord | null>(null);
  const [form, setForm] = useState({ partner: '', phone: '', item: '', serial: '', keluhan: '', teknisi: 'Rizky', jasa: 100000, part: 0, diskon: 0, dp: 0, dueDate: todayDateInput() });

  const stats = useMemo(() => {
    const sedang = list.filter((x) => x.status === 'sedang_diservis').length;
    const siap = list.filter((x) => x.status === 'siap_diambil').length;
    const totalRev = list.reduce((a, b) => a + b.amount, 0);
    const piutang = list.filter((x) => x.status !== 'diambil').reduce((a, b) => a + (b.secondaryAmount || 0), 0);
    return { sedang, siap, totalRev, piutang };
  }, [list]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out = list.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return r.code.toLowerCase().includes(q) || (r.partnerName || '').toLowerCase().includes(q) || r.title.toLowerCase().includes(q) || (r.note || '').toLowerCase().includes(q);
    });
    return [...out].sort((a, b) => {
      if (sortBy === 'highest') return b.amount - a.amount;
      return (b.date || '').localeCompare(a.date || '');
    });
  }, [list, statusFilter, search, sortBy]);

  const openAdd = () => {
    setEditing(null);
    setForm({ partner: '', phone: '', item: '', serial: '', keluhan: '', teknisi: 'Rizky', jasa: 100000, part: 0, diskon: 0, dp: 0, dueDate: todayDateInput() });
    setModalOpen(true);
  };

  const openEdit = (r: ModuleRecord) => {
    setEditing(r);
    try {
      const parsed = JSON.parse(r.payloadJson || '{}') as Partial<typeof form>;
      setForm({
        partner: parsed.partner || r.partnerName || '',
        phone: parsed.phone || '',
        item: parsed.item || r.title,
        serial: parsed.serial || '',
        keluhan: parsed.keluhan || r.note || '',
        teknisi: parsed.teknisi || 'Rizky',
        jasa: Number(parsed.jasa ?? r.amount) || 0,
        part: Number(parsed.part ?? 0) || 0,
        diskon: Number(parsed.diskon ?? 0) || 0,
        dp: Number(parsed.dp ?? Math.max(0, r.amount - (r.secondaryAmount || 0))) || 0,
        dueDate: parsed.dueDate || r.dueDate || todayDateInput(),
      });
    } catch {
      setForm({ partner: r.partnerName || '', phone: '', item: r.title, serial: '', keluhan: r.note || '', teknisi: 'Rizky', jasa: r.amount, part: 0, diskon: 0, dp: Math.max(0, r.amount - (r.secondaryAmount || 0)), dueDate: r.dueDate || todayDateInput() });
    }
    setModalOpen(true);
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Tambah"
          addShortcut="F3"
          onAdd={openAdd}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari no. servis, pelanggan, barang..."
          filterActive={statusFilter !== 'all'}
          onToggleFilter={() =>
            setStatusFilter((p) => (p === 'all' ? 'sedang_diservis' : p === 'sedang_diservis' ? 'siap_diambil' : p === 'siap_diambil' ? 'diambil' : 'all'))
          }
          sortOptions={[
            { key: 'newest', label: 'Terbaru' },
            { key: 'highest', label: 'Biaya Tertinggi' },
          ]}
          sortBy={sortBy}
          onSortChange={setSortBy}
          onExportExcel={() =>
            downloadCsv(
              'servis-barang-rfd-store.csv',
              ['No Servis', 'Tanggal', 'Pelanggan', 'Barang', 'Status', 'Total', 'Sisa'],
              filtered.map((r) => [r.code, r.date, r.partnerName || '', r.title, r.status, r.amount, r.secondaryAmount || 0]),
            )
          }
        />

        {/* Clickable icon-badge KPI strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <button type="button" onClick={() => setStatusFilter('sedang_diservis')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-amber-50/40">
            <span className="w-8 h-8 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Sedang Diservis</div>
              <div className="text-base font-bold text-amber-600 tabular-nums">{formatNumber(stats.sedang)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setStatusFilter('siap_diambil')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-emerald-50/40">
            <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Siap Diambil</div>
              <div className="text-base font-bold text-emerald-600 tabular-nums">{formatNumber(stats.siap)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setStatusFilter('all')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-blue-50/40">
            <span className="w-8 h-8 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Banknote className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Pendapatan Servis</div>
              <div className="text-sm sm:text-base font-bold text-[#126AB2] tabular-nums truncate">{formatRupiah(stats.totalRev)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setStatusFilter('all')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
            <span className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Piutang Servis</div>
              <div className="text-sm sm:text-base font-bold text-slate-900 tabular-nums truncate">{formatRupiah(stats.piutang)}</div>
            </div>
          </button>
        </div>

        <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            {([['all', 'Semua'], ['sedang_diservis', 'Diservis'], ['siap_diambil', 'Siap Diambil'], ['diambil', 'Diambil']] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setStatusFilter(k)} className={`px-3 py-1 text-xs font-semibold rounded-md ${statusFilter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
                {l}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500 font-medium tabular-nums">{filtered.length} tiket</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[11.5px]">
            <thead>
              <tr className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">No. Servis</th>
                <th className="px-3 py-2.5">Tanggal</th>
                <th className="px-3 py-2.5">Pelanggan</th>
                <th className="px-3 py-2.5">Barang / Keluhan</th>
                <th className="px-3 py-2.5 text-right">Jumlah</th>
                <th className="px-3 py-2.5 text-right">Sisa</th>
                <th className="px-3 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${r.status === 'diambil' ? 'bg-slate-100 text-slate-600' : r.status === 'siap_diambil' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                      {r.status === 'diambil' ? 'Diambil' : r.status === 'siap_diambil' ? 'Siap Diambil' : 'Diservis'}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono font-bold text-[#126AB2]">{r.code}</td>
                  <td className="px-3 py-2 text-slate-500">{formatDate(r.date)}</td>
                  <td className="px-3 py-2 font-semibold">{r.partnerName}</td>
                  <td className="px-3 py-2">
                    <div className="font-semibold text-slate-900">{r.title}</div>
                    <div className="text-[10.5px] text-slate-500">{r.note}</div>
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-bold tabular-nums">{formatRupiah(r.amount)}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-700 font-semibold">{formatRupiah(r.secondaryAmount || 0)}</td>
                  <td className="px-3 py-2 text-right space-x-1.5 whitespace-nowrap">
                    {r.status !== 'siap_diambil' && r.status !== 'diambil' && (
                      <button type="button" onClick={() => void onSave({ ...r, module: 'servis', status: 'siap_diambil' }, r.id)} className="text-emerald-600 font-semibold hover:underline">Siap</button>
                    )}
                    {r.status !== 'diambil' && (
                      <button type="button" onClick={() => void onSave({ ...r, module: 'servis', status: 'diambil', secondaryAmount: 0 }, r.id)} className="text-[#126AB2] font-semibold hover:underline">Selesai</button>
                    )}
                    <button type="button" onClick={() => openEdit(r)} className="text-slate-400 hover:text-[#126AB2]" title="Edit"><Edit3 className="w-3.5 h-3.5 inline" /></button>
                    <button type="button" onClick={() => void onDelete(r.id)} className="text-slate-400 hover:text-red-600" title="Hapus"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-400">Belum ada data servis barang.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const total = Math.max(0, form.jasa + form.part - form.diskon);
              await onSave(
                {
                  module: 'servis',
                  code: editing?.code || generateInvoiceNo('SRV'),
                  title: form.item,
                  partnerName: form.partner,
                  status: editing?.status || 'sedang_diservis',
                  amount: total,
                  secondaryAmount: Math.max(0, total - form.dp),
                  date: editing?.date || new Date().toISOString(),
                  dueDate: form.dueDate,
                  note: `${form.keluhan} · Teknisi: ${form.teknisi}`,
                  payloadJson: JSON.stringify(form),
                },
                editing?.id,
              );
              setModalOpen(false);
            }}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden text-xs"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-1.5"><Wrench className="w-4 h-4 text-[#126AB2]" /> {editing ? 'Edit Tiket Servis' : 'Penerimaan Servis'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="font-semibold text-slate-700">Nama Pelanggan</label>
                <input required value={form.partner} onChange={(e) => setForm({ ...form, partner: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div className="col-span-2">
                <label className="font-semibold text-slate-700">Nama Barang / Unit</label>
                <input required value={form.item} onChange={(e) => setForm({ ...form, item: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div className="col-span-2">
                <label className="font-semibold text-slate-700">Keluhan</label>
                <input required value={form.keluhan} onChange={(e) => setForm({ ...form, keluhan: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Biaya Jasa</label>
                <input type="number" value={form.jasa} onChange={(e) => setForm({ ...form, jasa: Number(e.target.value) })} className="mt-1 w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Spare Part</label>
                <input type="number" value={form.part} onChange={(e) => setForm({ ...form, part: Number(e.target.value) })} className="mt-1 w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Teknisi</label>
                <input value={form.teknisi} onChange={(e) => setForm({ ...form, teknisi: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-700">DP Dibayar</label>
                <input type="number" value={form.dp} onChange={(e) => setForm({ ...form, dp: Number(e.target.value) })} className="mt-1 w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-semibold rounded-lg">Simpan Servis</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 6. BRILINK (Video 03:23 - 03:35) — Visual Card Selectors + Live Breakdown
 * ===================================================================== */
export function BrilinkView({ records, onSave, onDelete }: { records: ModuleRecord[]; onSave: SaveModFn; onDelete: (id: string) => Promise<void> }) {
  const list = useMemo(() => records.filter((r) => r.module === 'brilink'), [records]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'penarikan' | 'transfer' | 'custom'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<{
    bank: string;
    tipe: 'penarikan' | 'transfer' | 'custom';
    jalur: 'sesama' | 'antar_bank';
    partner: string;
    nominal: number;
    admBank: number;
    feeToko: number;
  }>({ bank: 'BRI', tipe: 'transfer', jalur: 'antar_bank', partner: 'Pelanggan Umum', nominal: 500000, admBank: 6500, feeToko: 3500 });

  const totalNominal = list.reduce((a, b) => a + b.amount, 0);
  const totalFee = list.reduce((a, b) => a + (b.secondaryAmount || 0), 0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((r) => {
      if (typeFilter !== 'all' && !r.title.toLowerCase().includes(typeFilter)) return false;
      if (!q) return true;
      return r.code.toLowerCase().includes(q) || r.title.toLowerCase().includes(q) || (r.partnerName || '').toLowerCase().includes(q);
    });
  }, [list, typeFilter, search]);

  const totalPembayaran =
    form.tipe === 'transfer' ? form.nominal + form.admBank + form.feeToko : Math.max(0, form.nominal - form.feeToko);

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Tambah"
          addShortcut="F3"
          onAdd={() => setModalOpen(true)}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari kode, bank, pelanggan..."
          filterActive={typeFilter !== 'all'}
          onToggleFilter={() =>
            setTypeFilter((p) => (p === 'all' ? 'transfer' : p === 'transfer' ? 'penarikan' : p === 'penarikan' ? 'custom' : 'all'))
          }
          onExportExcel={() =>
            downloadCsv(
              'brilink-rfd-store.csv',
              ['Kode', 'Tanggal', 'Layanan', 'Pelanggan', 'Nominal', 'Adm + Fee'],
              filtered.map((r) => [r.code, r.date, r.title, r.partnerName || '', r.amount, r.secondaryAmount || 0]),
            )
          }
        />

        {/* Icon-badge KPI strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-x divide-y sm:divide-y-0 divide-slate-100 border-b border-slate-200">
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Total Transaksi</div>
              <div className="text-base font-bold text-slate-900 tabular-nums">{formatNumber(list.length)}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Landmark className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Volume Transaksi</div>
              <div className="text-base font-bold text-[#126AB2] tabular-nums truncate">{formatRupiah(totalNominal)}</div>
            </div>
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Total Adm + Fee</div>
              <div className="text-base font-bold text-emerald-600 tabular-nums truncate">{formatRupiah(totalFee)}</div>
            </div>
          </div>
        </div>

        <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            {([['all', 'Semua'], ['penarikan', 'Penarikan'], ['transfer', 'Transfer'], ['custom', 'Custom']] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setTypeFilter(k)} className={`px-3 py-1 text-xs font-semibold rounded-md ${typeFilter === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>
                {l}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500 font-medium tabular-nums">{filtered.length} transaksi</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                <th className="px-4 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Tanggal</th>
                <th className="px-4 py-2.5">Layanan</th>
                <th className="px-4 py-2.5">Pelanggan</th>
                <th className="px-4 py-2.5 text-right">Nominal</th>
                <th className="px-4 py-2.5 text-right">Adm + Fee</th>
                <th className="px-4 py-2.5 text-right">Hapus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono font-bold text-[#126AB2]">{r.code}</td>
                  <td className="px-4 py-2.5 text-slate-500">{formatDate(r.date)}</td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900">{r.title}</div>
                    <div className="text-[10.5px] text-slate-400">{r.note}</div>
                  </td>
                  <td className="px-4 py-2.5">{r.partnerName}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{formatRupiah(r.amount)}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-600 tabular-nums">{formatRupiah(r.secondaryAmount || 0)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button type="button" onClick={() => void onDelete(r.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">Belum ada transaksi BRILink.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Video-matched BRILink modal (03:26 - 03:35) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const label = form.tipe === 'transfer' ? 'Transfer' : form.tipe === 'penarikan' ? 'Penarikan' : 'Custom';
              await onSave({
                module: 'brilink',
                code: generateInvoiceNo('BRL'),
                title: `${label} ${form.bank} (${form.jalur === 'sesama' ? 'Sesama' : 'Antar Bank'})`,
                partnerName: form.partner || 'Pelanggan Umum',
                status: 'selesai',
                amount: form.nominal,
                secondaryAmount: form.admBank + form.feeToko,
                date: new Date().toISOString(),
                accountName: `Bank ${form.bank}`,
                note: `Adm Bank ${formatRupiah(form.admBank)} · Fee Toko ${formatRupiah(form.feeToko)}`,
              });
              setModalOpen(false);
            }}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-lg shadow-xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-1.5"><Landmark className="w-4 h-4 text-[#126AB2]" /> Transaksi BRILink Baru</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-5 space-y-4">
              {/* Visual card selectors for Jenis Transaksi */}
              <div className="space-y-1.5">
                <div className="font-bold text-slate-700">Jenis Transaksi</div>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    ['penarikan', 'Penarikan', 'Tarik tunai', Banknote],
                    ['transfer', 'Transfer', 'Kirim uang', ArrowLeftRight],
                    ['custom', 'Custom', 'Layanan lain', Sparkles],
                  ] as const).map(([k, title, sub, Icon]) => {
                    const active = form.tipe === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setForm({ ...form, tipe: k, admBank: k === 'transfer' ? (form.jalur === 'sesama' ? 0 : 6500) : 0 })}
                        className={`p-3 rounded-xl border text-left transition-all ${active ? 'border-[#126AB2] bg-blue-50/70 ring-1 ring-[#126AB2]' : 'border-slate-200 hover:bg-slate-50'}`}
                      >
                        <Icon className={`w-4 h-4 mb-1.5 ${active ? 'text-[#126AB2]' : 'text-slate-500'}`} />
                        <div className={`font-bold ${active ? 'text-[#126AB2]' : 'text-slate-900'}`}>{title}</div>
                        <div className="text-[10px] text-slate-500">{sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sesama / Antar Bank sub-cards */}
              <div className="grid grid-cols-2 gap-2">
                {([
                  ['sesama', 'Sesama Bank', 'Biaya admin ringan'],
                  ['antar_bank', 'Antar Bank', 'Transfer lintas bank'],
                ] as const).map(([k, title, sub]) => {
                  const active = form.jalur === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setForm({ ...form, jalur: k, admBank: k === 'sesama' ? 0 : 6500 })}
                      className={`p-2.5 rounded-lg border text-left flex items-center gap-2.5 ${active ? 'border-[#126AB2] bg-blue-50/60' : 'border-slate-200 hover:bg-slate-50'}`}
                    >
                      <Building2 className={`w-4 h-4 shrink-0 ${active ? 'text-[#126AB2]' : 'text-slate-400'}`} />
                      <div>
                        <div className="font-bold text-slate-900">{title}</div>
                        <div className="text-[10px] text-slate-500">{sub}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700">Pilih Bank</label>
                  <select value={form.bank} onChange={(e) => setForm({ ...form, bank: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    <option value="BRI">BRI</option>
                    <option value="BCA">BCA</option>
                    <option value="Mandiri">Mandiri</option>
                    <option value="BNI">BNI</option>
                    <option value="BSI">BSI</option>
                    <option value="SeaBank">SeaBank</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Pelanggan</label>
                  <input value={form.partner} onChange={(e) => setForm({ ...form, partner: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="font-semibold text-slate-700">Nominal</label>
                  <input type="number" min="0" value={form.nominal} onChange={(e) => setForm({ ...form, nominal: Number(e.target.value) })} className="mt-1 w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Adm Bank</label>
                  <input type="number" min="0" value={form.admBank} onChange={(e) => setForm({ ...form, admBank: Number(e.target.value) })} className="mt-1 w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Fee Toko</label>
                  <input type="number" min="0" value={form.feeToko} onChange={(e) => setForm({ ...form, feeToko: Number(e.target.value) })} className="mt-1 w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
                </div>
              </div>

              {/* Live breakdown summary box */}
              <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl space-y-1.5">
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Nominal Pokok</span>
                  <span className="font-mono">{formatRupiah(form.nominal)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Adm Bank + Fee Toko</span>
                  <span className="font-mono">{formatRupiah(form.admBank + form.feeToko)}</span>
                </div>
                <div className="pt-1.5 border-t border-blue-200 flex items-center justify-between">
                  <span className="font-bold text-slate-900 uppercase tracking-wide text-[11px]">
                    {form.tipe === 'transfer' ? 'Total Pembayaran' : 'Total Serah Tunai'}
                  </span>
                  <span className="font-mono text-base font-extrabold text-[#126AB2] tabular-nums">{formatRupiah(totalPembayaran)}</span>
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-semibold rounded-lg">Simpan Transaksi</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 7. GADAI (Video 03:37) — Unified DataToolbar + KPI Strip + Modal + Actions
 * ===================================================================== */
export function GadaiView({ records, onSave, onDelete }: { records: ModuleRecord[]; onSave: SaveModFn; onDelete: (id: string) => Promise<void> }) {
  const [tab, setTab] = useState<'semua' | 'aktif' | 'jatuh_tempo' | 'ditebus' | 'hangus'>('semua');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [item, setItem] = useState('');
  const [partner, setPartner] = useState('');
  const [amount, setAmount] = useState(1000000);
  const [interestPct, setInterestPct] = useState(5);
  const [dueDate, setDueDate] = useState(todayDateInput());
  const [note, setNote] = useState('');

  const all = useMemo(() => records.filter((r) => r.module === 'gadai'), [records]);

  const stats = useMemo(() => {
    const aktif = all.filter((r) => r.status === 'aktif');
    const pinjamanAktif = aktif.reduce((a, b) => a + b.amount, 0);
    const jatuhHangus = all.filter((r) => r.status === 'jatuh_tempo' || r.status === 'hangus' || (r.status === 'aktif' && isPastDue(r.dueDate))).length;
    const totalDitebus = all.filter((r) => r.status === 'ditebus').reduce((a, b) => a + b.amount + (b.secondaryAmount || 0), 0);
    return { pinjamanAktif, aktifCount: aktif.length, jatuhHangus, totalDitebus };
  }, [all]);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((r) => {
      if (tab !== 'semua' && r.status !== tab) return false;
      if (!q) return true;
      return r.code.toLowerCase().includes(q) || r.title.toLowerCase().includes(q) || (r.partnerName || '').toLowerCase().includes(q);
    });
  }, [all, tab, search]);

  const extendDueDate = async (r: ModuleRecord) => {
    const base = r.dueDate ? new Date(r.dueDate) : new Date();
    base.setDate(base.getDate() + 30);
    const nextDue = base.toISOString().slice(0, 10);
    await onSave(
      { ...r, module: 'gadai', dueDate: nextDue, status: 'aktif', secondaryAmount: (r.secondaryAmount || 0) + Math.round(r.amount * 0.05) },
      r.id,
    );
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Gadai Baru"
          addShortcut="F3"
          onAdd={() => { setItem(''); setPartner(''); setAmount(1000000); setInterestPct(5); setDueDate(todayDateInput()); setNote(''); setModalOpen(true); }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari kode, barang jaminan, nasabah..."
          filterActive={tab !== 'semua'}
          onToggleFilter={() =>
            setTab((p) => (p === 'semua' ? 'aktif' : p === 'aktif' ? 'jatuh_tempo' : p === 'jatuh_tempo' ? 'ditebus' : p === 'ditebus' ? 'hangus' : 'semua'))
          }
          onExportExcel={() =>
            downloadCsv(
              'gadai-barang-rfd-store.csv',
              ['Kode', 'Barang Jaminan', 'Nasabah', 'Jatuh Tempo', 'Status', 'Pinjaman', 'Bunga'],
              list.map((r) => [r.code, r.title, r.partnerName || '', r.dueDate || '', r.status, r.amount, r.secondaryAmount || 0]),
            )
          }
        />

        {/* Clickable icon-badge KPI strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <button type="button" onClick={() => setTab('aktif')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-blue-50/40">
            <span className="w-8 h-8 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Banknote className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Pinjaman Berjalan</div>
              <div className="text-sm sm:text-base font-bold text-[#126AB2] tabular-nums truncate">{formatRupiah(stats.pinjamanAktif)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab('aktif')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-indigo-50/40">
            <span className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Kontrak Aktif</div>
              <div className="text-base font-bold text-indigo-600 tabular-nums">{formatNumber(stats.aktifCount)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab('jatuh_tempo')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-red-50/40">
            <span className="w-8 h-8 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10.5px] text-slate-500">Jatuh Tempo / Hangus</div>
              <div className={`text-base font-bold tabular-nums ${stats.jatuhHangus > 0 ? 'text-red-600' : 'text-slate-900'}`}>{formatNumber(stats.jatuhHangus)}</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab('ditebus')} className="flex items-center gap-3 px-4 py-3 text-left hover:bg-emerald-50/40">
            <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] text-slate-500">Total Ditebus</div>
              <div className="text-sm sm:text-base font-bold text-emerald-600 tabular-nums truncate">{formatRupiah(stats.totalDitebus)}</div>
            </div>
          </button>
        </div>

        <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            {([
              ['semua', 'Semua'],
              ['aktif', 'Aktif'],
              ['jatuh_tempo', 'Jatuh Tempo'],
              ['ditebus', 'Ditebus'],
              ['hangus', 'Hangus'],
            ] as const).map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
              >
                {l}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500 font-medium tabular-nums">{list.length} kontrak</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Barang Jaminan</th>
                <th className="px-4 py-2.5">Nasabah</th>
                <th className="px-4 py-2.5">Jatuh Tempo</th>
                <th className="px-4 py-2.5 text-right">Pinjaman</th>
                <th className="px-4 py-2.5 text-right">Bunga</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${r.status === 'ditebus' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : r.status === 'hangus' ? 'bg-red-50 text-red-700 border border-red-200' : r.status === 'jatuh_tempo' ? 'bg-orange-50 text-orange-700 border border-orange-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                      {r.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono font-bold text-[#126AB2]">{r.code}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{r.title}</td>
                  <td className="px-4 py-2.5">{r.partnerName}</td>
                  <td className={`px-4 py-2.5 font-mono ${r.status === 'aktif' && isPastDue(r.dueDate) ? 'text-red-600 font-bold' : 'text-slate-600'}`}>{r.dueDate || '-'}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{formatRupiah(r.amount)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-600 font-semibold">{formatRupiah(r.secondaryAmount || 0)}</td>
                  <td className="px-4 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                    {(r.status === 'aktif' || r.status === 'jatuh_tempo') && (
                      <>
                        <button type="button" onClick={() => void extendDueDate(r)} className="text-[#126AB2] font-semibold hover:underline">Perpanjang</button>
                        <button type="button" onClick={() => void onSave({ ...r, module: 'gadai', status: 'ditebus' }, r.id)} className="text-emerald-600 font-semibold hover:underline">Tebus</button>
                        <button type="button" onClick={() => void onSave({ ...r, module: 'gadai', status: 'hangus' }, r.id)} className="text-red-600 font-semibold hover:underline">Hangus</button>
                      </>
                    )}
                    <button type="button" onClick={() => void onDelete(r.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                  </td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-400">Tidak ada data gadai pada filter ini.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!item.trim() || !partner.trim()) return;
              await onSave({
                module: 'gadai',
                code: generateInvoiceNo('GD'),
                title: item,
                partnerName: partner,
                status: 'aktif',
                amount,
                secondaryAmount: Math.round((amount * interestPct) / 100),
                date: todayDateInput(),
                dueDate,
                note: note || `Bunga standar ${interestPct}%/bulan`,
              });
              setModalOpen(false);
            }}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Input Kontrak Gadai Baru</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Barang Jaminan</label>
                <input required value={item} onChange={(e) => setItem(e.target.value)} placeholder="Laptop / HP / Emas" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Nasabah</label>
                <input required value={partner} onChange={(e) => setPartner(e.target.value)} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nilai Pinjaman (Rp)</label>
                  <input type="number" min="0" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-full h-9 px-3 font-mono border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bunga (%/bln)</label>
                  <input type="number" min="0" step="0.5" value={interestPct} onChange={(e) => setInterestPct(Number(e.target.value))} className="w-full h-9 px-3 font-mono border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Jatuh Tempo</label>
                <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Catatan</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Kelengkapan / kondisi fisik barang" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg flex justify-between">
                <span className="text-slate-600 font-semibold">Estimasi Bunga / Bulan</span>
                <span className="font-mono font-bold text-[#126AB2]">{formatRupiah(Math.round((amount * interestPct) / 100))}</span>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-semibold rounded-lg">Simpan Gadai</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
