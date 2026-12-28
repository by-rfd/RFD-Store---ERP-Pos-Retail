import { Barcode, Check, Download, Eye, MinusCircle, Pencil, Plus, Printer, Search, ShieldCheck, SlidersHorizontal, Trash2, UserPlus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { hashPassword, normalizeUsername } from '../lib/authCrypto';
import { encodeBarcodeCipher, getTodayCompactDateCode } from '../lib/erpUpgradeHelpers';
import { printElement } from '../lib/printUtils';
import { useStoreLogo } from '../lib/StoreLogoContext';
import { clampStr, downloadCsv, formatNumber, formatRupiah } from '../lib/format';
import type { Branch, Employee, EmployeeRole, ModuleKey, ModuleRecord, NavSection, Product, Sale, SalesRep, StoreProfile } from '../types';
import { BarcodeSvg } from './BarcodeSvg';

/* ------------------- Master Data Jasa ------------------- */
export function ServicesView({
  products,
  onSave,
  onDelete,
}: {
  products: Product[];
  onSave: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const services = useMemo(() => products.filter((p) => p.isService), [products]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Product | null>(null);

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [unitName, setUnitName] = useState('Paket');
  const [purchasePrice, setPurchasePrice] = useState('0');
  const [sellPrice, setSellPrice] = useState('0');
  const [status, setStatus] = useState<'aktif' | 'nonaktif'>('aktif');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => !q || s.name.toLowerCase().includes(q) || s.sku.toLowerCase().includes(q));
  }, [services, search]);

  const openNew = () => {
    setEditing(null);
    setSku(`JAS-${String(services.length + 1).padStart(3, '0')}`);
    setName('');
    setUnitName('Paket');
    setPurchasePrice('0');
    setSellPrice('0');
    setStatus('aktif');
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setSku(p.sku);
    setName(p.name);
    setUnitName(p.unitName);
    setPurchasePrice(String(p.purchasePrice));
    setSellPrice(String(p.sellPrice));
    setStatus(p.status);
    setModalOpen(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Master Data Jasa</h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {formatNumber(services.length)} layanan terdaftar · Item non-stok (tidak memotong persediaan saat terjual di kasir)
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B5FD7] rounded-lg hover:bg-[#094DB0] whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Tambah Jasa
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama jasa atau kode..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FD7]"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">Kode</th>
              <th className="px-4 py-3 font-semibold">Nama Layanan / Jasa</th>
              <th className="px-4 py-3 font-semibold">Satuan</th>
              <th className="px-4 py-3 font-semibold text-right">Biaya Modal</th>
              <th className="px-4 py-3 font-semibold text-right">Tarif Jual</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-xs text-slate-500">
                  Belum ada data jasa. Tambahkan biaya antar, servis, instalasi, atau layanan lainnya.
                </td>
              </tr>
            ) : (
              filtered.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">{s.sku}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{s.name}</td>
                  <td className="px-4 py-3 text-slate-600">{s.unitName}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">{formatRupiah(s.purchasePrice)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#0B5FD7]">{formatRupiah(s.sellPrice)}</td>
                  <td className="px-4 py-3 text-xs capitalize text-slate-600">{s.status}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button type="button" onClick={() => openEdit(s)} className="p-1.5 text-slate-500 hover:text-[#0B5FD7] rounded-md" aria-label={`Ubah ${s.name}`}>
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => setConfirmDelete(s)} className="p-1.5 text-slate-500 hover:text-red-600 rounded-md" aria-label={`Hapus ${s.name}`}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!name.trim()) return;
              await onSave(
                {
                  sku: clampStr(sku, 60),
                  barcode: clampStr(sku.replace(/[^a-zA-Z0-9]/g, ''), 64),
                  name: clampStr(name, 160),
                  categoryId: '',
                  categoryName: 'Jasa Layanan',
                  unitName: clampStr(unitName || 'Paket', 30),
                  purchasePrice: Math.max(0, Number(purchasePrice) || 0),
                  sellPrice: Math.max(0, Number(sellPrice) || 0),
                  wholesalePrice: 0,
                  wholesaleMinQty: 0,
                  multiUnits: [],
                  stock: 0,
                  minStock: 0,
                  branchId: '',
                  rackLocation: '-',
                  isService: true,
                  status,
                },
                editing?.id,
              );
              setModalOpen(false);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{editing ? 'Ubah Data Jasa' : 'Tambah Data Jasa'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kode Jasa *</label>
                  <input required value={sku} onChange={(e) => setSku(e.target.value)} className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Satuan *</label>
                  <input required value={unitName} onChange={(e) => setUnitName(e.target.value)} placeholder="Trip / Jam / Paket" className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Jasa / Layanan *</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Jasa Antar Belanja" className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Biaya Modal (Rp)</label>
                  <input type="number" min="0" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tarif Jual (Rp) *</label>
                  <input type="number" min="0" required value={sellPrice} onChange={(e) => setSellPrice(e.target.value)} className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <select value={status} onChange={(e) => setStatus(e.target.value as 'aktif' | 'nonaktif')} className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg">
                  <option value="aktif">Aktif</option>
                  <option value="nonaktif">Nonaktif</option>
                </select>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-3.5 py-2 text-xs font-medium border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#0B5FD7] rounded-lg">Simpan Jasa</button>
            </div>
          </form>
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-sm w-full">
            <h3 className="text-sm font-bold text-slate-900 mb-2">Hapus Jasa?</h3>
            <p className="text-xs text-slate-600 mb-5">Layanan <strong>{confirmDelete.name}</strong> akan dihapus.</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDelete(null)} className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg">Batal</button>
              <button type="button" onClick={async () => { const id = confirmDelete.id; setConfirmDelete(null); await onDelete(id); }} className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg">Hapus</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------- Master Data Sales & Komisi ------------------- */
export function SalesRepsView({
  salesReps,
  sales,
  onSave,
  onDelete,
}: {
  salesReps: SalesRep[];
  sales: Sale[];
  onSave: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [commissionPercent, setCommissionPercent] = useState('2.5');
  const [editingId, setEditingId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const map = new Map<string, { count: number; omzet: number; commission: number }>();
    sales
      .filter((s) => s.paymentStatus !== 'retur' && s.salesRepId)
      .forEach((s) => {
        const cur = map.get(s.salesRepId!) || { count: 0, omzet: 0, commission: 0 };
        cur.count += 1;
        cur.omzet += s.grandTotal;
        cur.commission += s.commissionAmount || 0;
        map.set(s.salesRepId!, cur);
      });
    return map;
  }, [sales]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Master Data Sales &amp; Komisi</h2>
        <p className="text-xs text-slate-500 mt-0.5">Kelola data sales marketing dan persentase komisi penjualan</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            await onSave(
              {
                code: clampStr(code || `SLS-${String(salesReps.length + 1).padStart(3, '0')}`, 40),
                name: clampStr(name, 120),
                phone: clampStr(phone, 30),
                commissionPercent: Math.max(0, Number(commissionPercent) || 0),
              },
              editingId || undefined,
            );
            setCode('');
            setName('');
            setPhone('');
            setCommissionPercent('2.5');
            setEditingId(null);
          }}
          className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4 h-fit"
        >
          <h3 className="text-sm font-bold text-slate-900">{editingId ? 'Ubah Data Sales' : 'Tambah Sales Baru'}</h3>
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Kode Sales</label>
              <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Otomatis jika kosong" className="w-full px-3 py-2 font-mono border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Sales *</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Budi Santoso" className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">No. Telepon / WhatsApp</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0812..." className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Komisi (%)</label>
              <input type="number" step="0.1" min="0" required value={commissionPercent} onChange={(e) => setCommissionPercent(e.target.value)} className="w-full px-3 py-2 font-mono border border-slate-200 rounded-lg" />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            {editingId && (
              <button
                type="button"
                onClick={() => { setEditingId(null); setCode(''); setName(''); setPhone(''); setCommissionPercent('2.5'); }}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              >
                Batal
              </button>
            )}
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#0B5FD7] rounded-lg">Simpan Sales</button>
          </div>
        </form>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Kode</th>
                <th className="px-4 py-3 font-semibold">Nama Sales</th>
                <th className="px-4 py-3 font-semibold">Kontak</th>
                <th className="px-4 py-3 font-semibold text-center">Komisi %</th>
                <th className="px-4 py-3 font-semibold text-right">Total Omzet</th>
                <th className="px-4 py-3 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {salesReps.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-xs text-slate-500">Belum ada data sales marketing.</td>
                </tr>
              ) : (
                salesReps.map((sr) => {
                  const st = stats.get(sr.id) || { count: 0, omzet: 0, commission: 0 };
                  return (
                    <tr key={sr.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-semibold">{sr.code}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{sr.name}</td>
                      <td className="px-4 py-3 text-slate-600">{sr.phone || '-'}</td>
                      <td className="px-4 py-3 text-center font-mono tabular-nums">{sr.commissionPercent}%</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#0B5FD7]">
                        {formatRupiah(st.omzet)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(sr.id);
                              setCode(sr.code);
                              setName(sr.name);
                              setPhone(sr.phone || '');
                              setCommissionPercent(String(sr.commissionPercent));
                            }}
                            className="p-1 text-slate-400 hover:text-[#0B5FD7]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => onDelete(sr.id)} className="p-1 text-slate-400 hover:text-red-600">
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
    </div>
  );
}

/* ------------------- Cetak Label Barcode & Harga Rak (Screenshots 1-4) ------------------- */
type BarcodePrintOption = '1_item' | 'semua_rak' | 'beberapa_barang' | 'beberapa_rak';
type BarcodeColumnSource = 'KodeItem' | 'Barcode' | 'SKU';
type RackPriceType = 'satu_harga' | 'satuan' | 'jumlah' | 'level_harga';
type CipherMode = 'pokok' | 'jual' | 'keduanya';

interface BarcodeTemplateItem {
  id: string;
  name: string;
  kind: 'barang' | 'rak';
  cols: number;
  widthMm: number;
  heightMm: number;
  showShopName: boolean;
  showBarcode: boolean;
  showPrice: boolean;
  showCipher: boolean;
  isPromo: boolean;
  fontSize: number;
  validUntil: string;
  builtIn?: boolean;
  moduleId?: string;
}

const DEFAULT_BARCODE_TEMPLATES: BarcodeTemplateItem[] = [
  { id: 'KERTAS_A4', name: 'KERTAS_A4', kind: 'barang', cols: 3, widthMm: 62, heightMm: 28, showShopName: true, showBarcode: true, showPrice: true, showCipher: true, isPromo: false, fontSize: 10, validUntil: '31/12/2027', builtIn: true },
  { id: 'ROL_106x15', name: 'ROL_106x15', kind: 'barang', cols: 3, widthMm: 33, heightMm: 15, showShopName: true, showBarcode: true, showPrice: true, showCipher: true, isPromo: false, fontSize: 9, validUntil: '31/12/2027', builtIn: true },
  { id: 'ROL_106x28mm', name: 'ROL_106x28mm', kind: 'barang', cols: 3, widthMm: 33, heightMm: 28, showShopName: true, showBarcode: true, showPrice: true, showCipher: true, isPromo: false, fontSize: 10, validUntil: '31/12/2027', builtIn: true },
  { id: 'ROL_73x15', name: 'ROL_73x15', kind: 'barang', cols: 2, widthMm: 34, heightMm: 15, showShopName: true, showBarcode: true, showPrice: true, showCipher: true, isPromo: false, fontSize: 9, validUntil: '31/12/2027', builtIn: true },
  { id: 'ROL_96x18mm', name: 'ROL_96x18mm', kind: 'barang', cols: 3, widthMm: 30, heightMm: 18, showShopName: true, showBarcode: true, showPrice: true, showCipher: true, isPromo: false, fontSize: 9, validUntil: '31/12/2027', builtIn: true },
  { id: 'RAK_A4', name: 'RAK_A4', kind: 'rak', cols: 2, widthMm: 90, heightMm: 54, showShopName: true, showBarcode: false, showPrice: true, showCipher: false, isPromo: false, fontSize: 12, validUntil: '31/12/2027', builtIn: true },
  { id: 'RAK_PROMO_RFD', name: 'RAK_PROMO_RFD', kind: 'rak', cols: 2, widthMm: 90, heightMm: 54, showShopName: true, showBarcode: false, showPrice: true, showCipher: false, isPromo: true, fontSize: 12, validUntil: '31/12/2027', builtIn: true },
];

export function BarcodeLabelView({
  products,
  store,
  moduleRecords = [],
  onSaveModule,
  onDeleteModule,
  onUpdateProductRack,
}: {
  products: Product[];
  store: StoreProfile;
  moduleRecords?: ModuleRecord[];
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
      branchId?: string;
      accountName?: string;
      note?: string;
      payloadJson?: string;
    },
    id?: string,
  ) => Promise<void>;
  onDeleteModule?: (id: string) => Promise<void>;
  onUpdateProductRack?: (productId: string, rackLocation: string) => Promise<void>;
}) {
  const storeLogo = useStoreLogo();
  const physicalProducts = useMemo(() => products.filter((p) => !p.isService && p.status !== 'nonaktif'), [products]);
  const [printOption, setPrintOption] = useState<BarcodePrintOption>('1_item');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('KERTAS_A4');
  const [templateOverrides, setTemplateOverrides] = useState<Record<string, Partial<BarcodeTemplateItem>>>({});

  // Mode 1_item / semua_rak single-item lookup
  const [itemCodeInput, setItemCodeInput] = useState('');
  const [pickedSingleProductId, setPickedSingleProductId] = useState<string>(() => physicalProducts[0]?.id || '');
  const [columnSource, setColumnSource] = useState<BarcodeColumnSource>('KodeItem');
  const [singleQty, setSingleQty] = useState<number>(10);

  // Mode semua_rak filters
  const [filterCategory, setFilterCategory] = useState<string>('');
  const [filterUnit, setFilterUnit] = useState<string>('');
  const [filterRack, setFilterRack] = useState<string>('');
  const [rackPriceType, setRackPriceType] = useState<RackPriceType>('satu_harga');

  // Mode beberapa_barang / beberapa_rak multi-picker
  const [multiSelected, setMultiSelected] = useState<Record<string, number>>(() =>
    physicalProducts[0] ? { [physicalProducts[0].id]: 4 } : {},
  );
  const [cipherMode, setCipherMode] = useState<CipherMode>('pokok');

  // Modals
  const [lookupModalOpen, setLookupModalOpen] = useState(false);
  const [lookupSearch, setLookupSearch] = useState('');
  const [multiPickerOpen, setMultiPickerOpen] = useState(false);
  const [multiPickerSearch, setMultiPickerSearch] = useState('');
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [barTenderModalOpen, setBarTenderModalOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState<'new' | 'edit' | null>(null);
  const [tplDraft, setTplDraft] = useState<BarcodeTemplateItem>(DEFAULT_BARCODE_TEMPLATES[0]);
  const [tplSaving, setTplSaving] = useState(false);
  const [planogramModalOpen, setPlanogramModalOpen] = useState(false);
  const [planogramSearch, setPlanogramSearch] = useState('');
  const [planogramDrafts, setPlanogramDrafts] = useState<Record<string, string>>({});
  const [planogramBulkVal, setPlanogramBulkVal] = useState('');
  const [planogramSavingId, setPlanogramSavingId] = useState<string | null>(null);
  const [planogramMsg, setPlanogramMsg] = useState('');

  const sheetRef = useRef<HTMLDivElement>(null);
  const modalSheetRef = useRef<HTMLDivElement>(null);
  const dateCode = useMemo(() => getTodayCompactDateCode(), []);

  const isRackMode = printOption === 'semua_rak' || printOption === 'beberapa_rak';
  const requiredKind: 'barang' | 'rak' = isRackMode ? 'rak' : 'barang';

  const customTemplates = useMemo<BarcodeTemplateItem[]>(() => {
    return moduleRecords
      .filter((r) => r.module === 'app_settings' && r.code.startsWith('BARCODE_TPL_') && r.payloadJson)
      .map((r) => {
        try {
          const parsed = JSON.parse(r.payloadJson || '{}') as Partial<BarcodeTemplateItem>;
          return {
            id: r.code,
            name: parsed.name || r.title || r.code,
            kind: parsed.kind === 'rak' ? 'rak' : 'barang',
            cols: Number(parsed.cols) || 3,
            widthMm: Number(parsed.widthMm) || 50,
            heightMm: Number(parsed.heightMm) || 25,
            showShopName: parsed.showShopName !== false,
            showBarcode: parsed.kind === 'rak' ? Boolean(parsed.showBarcode) : parsed.showBarcode !== false,
            showPrice: parsed.showPrice !== false,
            showCipher: parsed.showCipher !== false,
            isPromo: Boolean(parsed.isPromo),
            fontSize: Number(parsed.fontSize) || 10,
            validUntil: parsed.validUntil || '31/12/2027',
            builtIn: false,
            moduleId: r.id,
          } satisfies BarcodeTemplateItem;
        } catch {
          return null;
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [moduleRecords]);

  const allTemplates = useMemo(() => {
    const mergedBuiltIn = DEFAULT_BARCODE_TEMPLATES.map((t) => ({
      ...t,
      ...(templateOverrides[t.id] || {}),
    }));
    return [...mergedBuiltIn, ...customTemplates];
  }, [customTemplates, templateOverrides]);

  const visibleTemplates = useMemo(
    () => allTemplates.filter((t) => t.kind === requiredKind),
    [allTemplates, requiredKind],
  );

  useEffect(() => {
    if (!visibleTemplates.some((t) => t.id === selectedTemplateId)) {
      setSelectedTemplateId(visibleTemplates[0]?.id || (isRackMode ? 'RAK_A4' : 'KERTAS_A4'));
    }
  }, [isRackMode, selectedTemplateId, visibleTemplates]);

  const activeTemplate = useMemo(
    () => visibleTemplates.find((t) => t.id === selectedTemplateId) || visibleTemplates[0] || DEFAULT_BARCODE_TEMPLATES[0],
    [visibleTemplates, selectedTemplateId],
  );

  const singleProduct = useMemo(() => {
    const q = itemCodeInput.trim().toLowerCase();
    if (q) {
      const exact = physicalProducts.find(
        (p) => p.sku.toLowerCase() === q || (p.barcode || '').toLowerCase() === q || p.name.toLowerCase().includes(q),
      );
      if (exact) return exact;
    }
    return physicalProducts.find((p) => p.id === pickedSingleProductId) || physicalProducts[0];
  }, [physicalProducts, itemCodeInput, pickedSingleProductId]);

  const categoryOptions = useMemo(
    () => Array.from(new Set(physicalProducts.map((p) => p.categoryName).filter(Boolean) as string[])).sort(),
    [physicalProducts],
  );
  const unitOptions = useMemo(
    () => Array.from(new Set(physicalProducts.map((p) => p.unitName).filter(Boolean))).sort(),
    [physicalProducts],
  );
  const rackOptions = useMemo(
    () => Array.from(new Set(physicalProducts.map((p) => p.rackLocation).filter(Boolean) as string[])).sort(),
    [physicalProducts],
  );

  const labelsToPrint = useMemo(() => {
    const out: { key: string; product: Product }[] = [];
    if (printOption === '1_item') {
      if (singleProduct) {
        const count = Math.max(1, Math.min(120, Number(singleQty) || 1));
        for (let i = 0; i < count; i++) out.push({ key: `${singleProduct.id}-${i}`, product: singleProduct });
      }
      return out;
    }
    if (printOption === 'semua_rak') {
      const q = itemCodeInput.trim().toLowerCase();
      const filteredRack = physicalProducts.filter((p) => {
        if (q && !(p.sku.toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q) || p.name.toLowerCase().includes(q))) {
          return false;
        }
        if (filterCategory && p.categoryName !== filterCategory) return false;
        if (filterUnit && p.unitName !== filterUnit) return false;
        if (filterRack && p.rackLocation !== filterRack) return false;
        return true;
      });
      filteredRack.slice(0, 120).forEach((p, idx) => out.push({ key: `${p.id}-${idx}`, product: p }));
      return out;
    }
    Object.entries(multiSelected).forEach(([id, qty]) => {
      const p = physicalProducts.find((x) => x.id === id);
      if (!p || qty <= 0) return;
      for (let i = 0; i < Math.min(60, qty); i++) {
        out.push({ key: `${id}-${i}`, product: p });
      }
    });
    return out;
  }, [printOption, singleProduct, singleQty, physicalProducts, itemCodeInput, filterCategory, filterUnit, filterRack, multiSelected]);

  const getCodeValue = (p: Product) => {
    if (columnSource === 'Barcode') return p.barcode || p.sku;
    if (columnSource === 'SKU') return p.sku;
    return p.sku || p.barcode || '-';
  };

  const getCipherDisplay = (p: Product) => {
    const hpp = encodeBarcodeCipher(p.purchasePrice || 0);
    const hj = encodeBarcodeCipher(p.sellPrice || 0);
    if (cipherMode === 'pokok') return hpp;
    if (cipherMode === 'jual') return hj;
    return `${hpp}/${hj}`;
  };

  const gridColsClass =
    activeTemplate.cols <= 1
      ? 'grid-cols-1 max-w-[340px]'
      : activeTemplate.cols === 2
        ? 'grid-cols-1 sm:grid-cols-2 max-w-[704px]'
        : 'grid-cols-2 sm:grid-cols-3';

  const handleOpenNewTemplate = () => {
    setTplDraft({
      ...activeTemplate,
      id: `CUSTOM_${Date.now()}`,
      name: isRackMode ? `RAK_CUSTOM_${customTemplates.length + 1}` : `ROL_CUSTOM_${customTemplates.length + 1}`,
      kind: requiredKind,
      builtIn: false,
      moduleId: undefined,
    });
    setTemplateModalOpen('new');
  };

  const handleOpenEditTemplate = () => {
    setTplDraft({ ...activeTemplate });
    setTemplateModalOpen('edit');
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = clampStr(tplDraft.name, 40) || 'TEMPLATE_BARU';
    if (tplDraft.builtIn && templateModalOpen === 'edit') {
      setTemplateOverrides((prev) => ({ ...prev, [tplDraft.id]: { ...tplDraft, name: cleanName } }));
      setTemplateModalOpen(null);
      return;
    }
    if (!onSaveModule) {
      setTemplateModalOpen(null);
      return;
    }
    setTplSaving(true);
    try {
      const code = tplDraft.id.startsWith('BARCODE_TPL_') ? tplDraft.id : `BARCODE_TPL_${Date.now()}`;
      await onSaveModule(
        {
          module: 'app_settings',
          code,
          title: cleanName,
          status: 'aktif',
          amount: 0,
          date: new Date().toISOString(),
          payloadJson: JSON.stringify({ ...tplDraft, id: code, name: cleanName, builtIn: false }),
        },
        tplDraft.moduleId,
      );
      setSelectedTemplateId(code);
      setTemplateModalOpen(null);
    } finally {
      setTplSaving(false);
    }
  };

  const handleDeleteTemplate = async () => {
    if (activeTemplate.builtIn) return;
    if (activeTemplate.moduleId && onDeleteModule) {
      await onDeleteModule(activeTemplate.moduleId);
      setSelectedTemplateId(visibleTemplates[0]?.id || 'KERTAS_A4');
    }
  };

  const handleBarTenderExport = () => {
    const uniqueMap = new Map<string, { product: Product; qty: number }>();
    labelsToPrint.forEach(({ product }) => {
      const prev = uniqueMap.get(product.id);
      uniqueMap.set(product.id, { product, qty: (prev?.qty || 0) + 1 });
    });
    const rows = Array.from(uniqueMap.values()).map(({ product, qty }) => [
      product.sku,
      product.barcode || product.sku,
      product.name,
      product.sellPrice,
      product.wholesalePrice || product.sellPrice,
      encodeBarcodeCipher(product.purchasePrice || 0),
      encodeBarcodeCipher(product.sellPrice || 0),
      dateCode,
      product.unitName,
      qty,
    ]);
    downloadCsv(
      `bartender-barcode-${activeTemplate.name.toLowerCase()}.csv`,
      ['KodeItem', 'Barcode', 'NamaBarang', 'HargaJual', 'HargaGrosir', 'SandiPokok', 'SandiJual', 'Tanggal', 'Satuan', 'Qty'],
      rows,
    );
    setBarTenderModalOpen(true);
  };

  const renderLabelCard = (key: string, product: Product) => {
    const isPromo = activeTemplate.isPromo;
    const priceStr = formatRupiah(product.sellPrice).replace('Rp', '').trim();
    const cipherCode = getCipherDisplay(product);
    const codeVal = getCodeValue(product);

    if (!isRackMode) {
      return (
        <div
          key={key}
          className="print-barcode-card rounded-lg border border-slate-300 bg-white p-2 flex flex-col items-center justify-between text-center"
          style={{ minHeight: `${Math.max(58, activeTemplate.heightMm * 3.1)}px` }}
        >
          {activeTemplate.showShopName && (
            <div className="text-[9px] font-bold text-[#126AB2] uppercase tracking-wider truncate w-full">
              {store.name}
            </div>
          )}
          <div className="font-bold text-slate-900 truncate w-full leading-tight mt-0.5" style={{ fontSize: `${activeTemplate.fontSize}px` }}>
            {product.name}
          </div>
          {activeTemplate.showBarcode && (
            <div className="my-1 w-full flex justify-center overflow-hidden">
              <BarcodeSvg value={codeVal} height={Math.max(20, Math.round(activeTemplate.heightMm * 0.9))} />
            </div>
          )}
          <div className="flex items-center justify-between w-full text-[9px] font-mono text-slate-600 px-0.5">
            <span className="truncate">{codeVal}</span>
            {activeTemplate.showCipher && <span className="font-bold text-slate-500">{cipherCode}</span>}
          </div>
          {activeTemplate.showPrice && (
            <div className="text-xs font-black font-num text-slate-900 mt-0.5">
              {formatRupiah(product.sellPrice)}
            </div>
          )}
        </div>
      );
    }

    const shelfPriceCqw =
      priceStr.length <= 6 ? 14.4 : priceStr.length <= 8 ? 13.0 : priceStr.length <= 10 ? 10.8 : 8.8;

    return (
      <div
        key={key}
        className={`print-shelf-tag break-inside-avoid flex flex-col overflow-hidden select-none border ${
          isPromo
            ? 'bg-[#FFD800] border-[#EAB308]/60'
            : 'bg-white border-slate-200'
        }`}
        style={{
          width: '100%',
          maxWidth: '340px',
          aspectRatio: '340 / 204',
          margin: '0 auto',
          containerType: 'inline-size',
          fontFamily: '"Inter", ui-sans-serif, system-ui, sans-serif',
          color: '#1A1A1A',
          WebkitPrintColorAdjust: 'exact',
          printColorAdjust: 'exact',
        }}
      >
        {/* Top Row: Store Logo (left) + Periode Promo (right, promo only) */}
        <div
          className="shrink-0 flex items-center justify-between gap-[2cqw]"
          style={{
            paddingTop: '2.8cqw',
            paddingLeft: '4.5cqw',
            paddingRight: '4.8cqw',
            minHeight: '9.8cqw',
          }}
        >
          {activeTemplate.showShopName ? (
            <img
              src={storeLogo}
              alt={store.name}
              className="block object-contain object-left"
              style={{ height: '7.5cqw', maxWidth: '38cqw', width: 'auto' }}
            />
          ) : (
            <span
              className="uppercase tracking-tight truncate"
              style={{ fontSize: '3.5cqw', fontWeight: 700, color: '#1A1A1A' }}
            >
              {store.name}
            </span>
          )}
          {isPromo && (
            <span
              className="whitespace-nowrap shrink-0"
              style={{
                fontSize: '3.4cqw',
                fontWeight: 400,
                lineHeight: 1.1,
                color: '#1A1A1A',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              s.d. {activeTemplate.validUntil}
            </span>
          )}
        </div>

        {/* Middle Content: Price Row + Product Info stacked cleanly without overlap */}
        <div className="flex-1 min-h-0 flex flex-col justify-between">
          {/* Price Row: Rp. (left) + Giant Inter Bold Price (right) */}
          <div
            className="flex-1 min-h-0 flex items-center justify-between gap-[2cqw]"
            style={{
              paddingTop: '1.2cqw',
              paddingBottom: '0.6cqw',
              paddingLeft: '8.5cqw',
              paddingRight: '9.5cqw',
            }}
          >
            {activeTemplate.showPrice ? (
              <>
                <span
                  className="shrink-0 leading-none"
                  style={{
                    alignSelf: 'flex-start',
                    marginTop: '1.2cqw',
                    fontSize: '6.4cqw',
                    fontWeight: 400,
                    color: '#1A1A1A',
                    letterSpacing: '-0.01em',
                  }}
                >
                  Rp.
                </span>
                <span
                  className="text-right leading-none whitespace-nowrap"
                  style={{
                    fontSize: `${shelfPriceCqw}cqw`,
                    fontWeight: 700,
                    color: '#1A1A1A',
                    letterSpacing: '-0.02em',
                    lineHeight: 0.96,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {priceStr}
                </span>
              </>
            ) : (
              <span
                className="leading-none"
                style={{
                  fontSize: '5.8cqw',
                  fontWeight: 700,
                  color: '#1A1A1A',
                }}
              >
                {product.unitName}
              </span>
            )}
          </div>

          {/* Product Info Block: NAMA BARANG, KODE BARANG / BARCODE, PLANOGRAM + TGL CETAK LABEL */}
          <div
            className="shrink-0 flex flex-col"
            style={{
              paddingLeft: '8cqw',
              paddingRight: '7.5cqw',
              paddingBottom: '1.6cqw',
              gap: '0.4cqw',
              color: '#1A1A1A',
            }}
          >
            {rackPriceType !== 'satu_harga' && (
              <div
                className="flex flex-wrap gap-x-[1.8cqw] leading-tight truncate"
                style={{ fontSize: '2.5cqw', fontWeight: 500, color: '#1A1A1A' }}
              >
                {rackPriceType === 'satuan' &&
                  (product.multiUnits && product.multiUnits.length > 0 ? (
                    product.multiUnits.slice(0, 2).map((mu) => (
                      <span key={mu.unitName}>
                        1 {mu.unitName} ({mu.conversion} {product.unitName}): <strong>{formatRupiah(mu.sellPrice)}</strong>
                      </span>
                    ))
                  ) : (
                    <span>Satuan: {product.unitName}</span>
                  ))}
                {rackPriceType === 'jumlah' && (
                  <span>
                    Grosir min {product.wholesaleMinQty || 5} {product.unitName}:{' '}
                    <strong>{formatRupiah(product.wholesalePrice || product.sellPrice)}</strong>
                  </span>
                )}
                {rackPriceType === 'level_harga' && (
                  <span>
                    Umum {formatRupiah(product.sellPrice)} · Grosir {formatRupiah(product.wholesalePrice || product.sellPrice)}
                  </span>
                )}
              </div>
            )}

            {/* Nama Barang */}
            <div
              className="uppercase truncate"
              style={{
                fontSize: '3.75cqw',
                fontWeight: 700,
                lineHeight: 1.18,
                letterSpacing: '0em',
                color: '#1A1A1A',
              }}
            >
              {product.name}
            </div>

            {/* Kode Barang / Barcode */}
            <div
              className="flex items-center justify-between gap-[2cqw]"
              style={{
                fontSize: '2.95cqw',
                fontWeight: 400,
                lineHeight: 1.24,
                color: '#1A1A1A',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <span className="uppercase truncate">
                {product.sku} / {product.barcode || codeVal}
              </span>
              {activeTemplate.showCipher && (
                <span className="shrink-0" style={{ fontSize: '2.7cqw', fontWeight: 600 }}>
                  {cipherCode}
                </span>
              )}
            </div>

            {/* Planogram (left) + Tgl Cetak Label (right) */}
            <div
              className="flex items-center justify-between gap-[2cqw]"
              style={{
                fontSize: '2.95cqw',
                fontWeight: 400,
                lineHeight: 1.24,
                color: '#1A1A1A',
              }}
            >
              <span className="uppercase truncate">{product.rackLocation || 'RAK-UMUM'}</span>
              <span
                className="shrink-0"
                style={{ fontVariantNumeric: 'tabular-nums', paddingRight: '1.5cqw' }}
              >
                {dateCode}
              </span>
            </div>

            {activeTemplate.showBarcode && (
              <div className="pt-[0.4cqw] flex justify-center bg-white/95 rounded-xs px-1 overflow-hidden" style={{ maxHeight: '4.5cqw' }}>
                <BarcodeSvg value={codeVal} height={12} />
              </div>
            )}
          </div>
        </div>

        {/* Signature Bottom Curved Wave (Pink -> White divider -> Royal Blue) */}
        <div
          className="shrink-0 w-full overflow-hidden"
          style={{ height: '9.4cqw' }}
        >
          <svg
            viewBox="0 0 340 32"
            preserveAspectRatio="none"
            className="w-full h-full block"
            aria-hidden="true"
          >
            {/* Straight Pink Band */}
            <path d="M 0,5 L 340,5 L 340,32 L 0,32 Z" fill="#EC1E85" />
            {/* Thin White Swoosh Divider */}
            <path
              d="M 0,32 C 11,17 24,12 46,12 L 296,12 C 316,12 329,7 340,0 L 340,32 Z"
              fill="#FFFFFF"
            />
            {/* Royal Blue Swoosh Band */}
            <path
              d="M 2,32 C 13,19 26,15 48,15 L 296,15 C 316,15 330,9 340,0.5 L 340,32 Z"
              fill="#0B6BB5"
            />
          </svg>
        </div>
      </div>
    );
  };

  const selectedMultiCount = Object.values(multiSelected).filter((q) => q > 0).length;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Cetak Barcode &amp; Label Harga Rak</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pengaturan opsi cetak label tempel barang &amp; label harga rak, template A4 / roll thermal, serta ekspor BarTender
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const initial: Record<string, string> = {};
              physicalProducts.forEach((p) => {
                initial[p.id] = p.rackLocation || '';
              });
              setPlanogramDrafts(initial);
              setPlanogramMsg('');
              setPlanogramModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#EDF5FC] text-[#126AB2] text-xs font-bold border border-blue-200 transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Atur Planogram
          </button>
          <span className="px-2.5 py-1 rounded-lg bg-[#EDF5FC] text-[#126AB2] font-mono text-xs font-bold border border-blue-200">
            {labelsToPrint.length} label siap cetak
          </span>
        </div>
      </div>

      {/* Main 2-column configuration matching Screenshots 1-4 */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs no-print">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Opsi Pilihan Cetak + Listbox Template + Baru/Disain/Hapus */}
          <div className="lg:col-span-5 space-y-4">
            <div>
              <div className="text-xs font-bold text-slate-900 mb-2.5">Opsi Pilihan Cetak :</div>
              <div className="space-y-2 text-xs font-semibold text-slate-800">
                {(
                  [
                    ['1_item', 'Cetak 1 Item untuk tempel dibarang'],
                    ['semua_rak', 'Cetak Semua Item untuk ditaruh pada rak'],
                    ['beberapa_barang', 'Cetak Beberapa Item tempel dibarang'],
                    ['beberapa_rak', 'Tempel Beberapa Item ditaruh pada rak'],
                  ] as [BarcodePrintOption, string][]
                ).map(([val, lbl]) => (
                  <label
                    key={val}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                      printOption === val
                        ? 'bg-[#EDF5FC] border-[#126AB2] text-[#0B4575]'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="barcode_print_option"
                      checked={printOption === val}
                      onChange={() => setPrintOption(val)}
                      className="accent-[#126AB2]"
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Template Listbox */}
            <div>
              <div className="border border-slate-300 rounded-lg overflow-hidden bg-white min-h-[168px] max-h-[210px] overflow-y-auto divide-y divide-slate-100">
                {visibleTemplates.map((tpl) => {
                  const isSel = tpl.id === activeTemplate.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setSelectedTemplateId(tpl.id)}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                        isSel
                          ? 'bg-[#126AB2] text-white font-bold'
                          : 'bg-white text-slate-800 hover:bg-slate-50 font-medium'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <Barcode className={`w-4 h-4 shrink-0 ${isSel ? 'text-white' : 'text-[#EC248C]'}`} />
                        <span className="truncate">{tpl.name}</span>
                      </span>
                      <span className={`text-[10px] font-mono shrink-0 ${isSel ? 'text-blue-100' : 'text-slate-400'}`}>
                        {tpl.cols} kol · {tpl.widthMm}x{tpl.heightMm}mm
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Baru / Disain / Hapus Buttons */}
              <div className="grid grid-cols-3 gap-2 mt-2.5">
                <button
                  type="button"
                  onClick={handleOpenNewTemplate}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-800 bg-slate-50 hover:bg-emerald-50 hover:text-emerald-700 border border-slate-300 rounded-lg transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-600" />
                  Baru
                </button>
                <button
                  type="button"
                  onClick={handleOpenEditTemplate}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-800 bg-slate-50 hover:bg-[#EDF5FC] hover:text-[#126AB2] border border-slate-300 rounded-lg transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#126AB2]" />
                  Disain
                </button>
                <button
                  type="button"
                  disabled={activeTemplate.builtIn}
                  onClick={() => void handleDeleteTemplate()}
                  title={activeTemplate.builtIn ? 'Template bawaan tidak dapat dihapus' : 'Hapus template kustom'}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-800 bg-slate-50 hover:bg-red-50 hover:text-red-600 border border-slate-300 rounded-lg transition-colors disabled:opacity-45"
                >
                  <MinusCircle className="w-3.5 h-3.5 text-red-600" />
                  Hapus
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Dynamic parameters + Aktif Sandi + Preview/BarTender + Penting/Saran */}
          <div className="lg:col-span-7 space-y-4">
            {/* Mode-Specific Parameter Area */}
            {printOption === '1_item' && (
              <div className="space-y-3 text-xs bg-slate-50/70 border border-slate-200 rounded-xl p-4">
                <div className="grid grid-cols-[135px_1fr] gap-3 items-start">
                  <label className="text-right font-semibold text-slate-700 pt-2">Kode Item :</label>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        value={itemCodeInput}
                        onChange={(e) => setItemCodeInput(e.target.value)}
                        placeholder={singleProduct?.sku || 'Ketik SKU / Barcode...'}
                        className="w-48 h-8 px-2.5 bg-white border border-slate-300 rounded-lg font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setLookupSearch('');
                          setLookupModalOpen(true);
                        }}
                        className="h-8 px-2.5 bg-white border border-slate-300 hover:border-[#126AB2] text-[#126AB2] rounded-lg inline-flex items-center gap-1 font-semibold"
                        title="Cari Barang"
                      >
                        <Search className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      readOnly
                      value={singleProduct ? `${singleProduct.name} — ${formatRupiah(singleProduct.sellPrice)}` : 'Belum ada item dipilih'}
                      className="w-full h-8 px-2.5 bg-slate-100 border border-slate-200 rounded-lg text-slate-700 font-medium"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-[135px_1fr] gap-3 items-center">
                  <label className="text-right font-semibold text-slate-700">Kolom yang diambil :</label>
                  <select
                    value={columnSource}
                    onChange={(e) => setColumnSource(e.target.value as BarcodeColumnSource)}
                    className="w-48 h-8 px-2.5 bg-white border border-slate-300 rounded-lg font-medium"
                  >
                    <option value="KodeItem">KodeItem</option>
                    <option value="Barcode">Barcode</option>
                    <option value="SKU">SKU</option>
                  </select>
                </div>

                <div className="grid grid-cols-[135px_1fr] gap-3 items-center">
                  <label className="text-right font-semibold text-slate-700">Jumlah Barcode :</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={singleQty}
                    onChange={(e) => setSingleQty(Math.max(1, Math.min(120, Number(e.target.value) || 1)))}
                    className="w-28 h-8 px-2.5 bg-white border border-slate-300 rounded-lg text-right font-mono font-bold"
                  />
                </div>
              </div>
            )}

            {printOption === 'semua_rak' && (
              <div className="space-y-3 text-xs bg-slate-50/70 border border-slate-200 rounded-xl p-4">
                <div className="grid grid-cols-[135px_1fr] gap-3 items-start">
                  <label className="text-right font-semibold text-slate-700 pt-2">Kode Item :</label>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        value={itemCodeInput}
                        onChange={(e) => setItemCodeInput(e.target.value)}
                        placeholder="Semua Item (atau filter kode/nama)"
                        className="w-56 h-8 px-2.5 bg-white border border-slate-300 rounded-lg font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setLookupSearch('');
                          setLookupModalOpen(true);
                        }}
                        className="h-8 px-2.5 bg-white border border-slate-300 hover:border-[#126AB2] text-[#126AB2] rounded-lg inline-flex items-center"
                      >
                        <Search className="w-3.5 h-3.5" />
                      </button>
                      {itemCodeInput && (
                        <button
                          type="button"
                          onClick={() => setItemCodeInput('')}
                          className="h-8 px-2 text-[11px] font-semibold text-slate-600 hover:text-red-600"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    <input
                      readOnly
                      value={
                        itemCodeInput.trim() && singleProduct
                          ? `${singleProduct.name} (${singleProduct.sku})`
                          : `Menampilkan ${labelsToPrint.length} item rak aktif`
                      }
                      className="w-full h-8 px-2.5 bg-slate-100 border border-slate-200 rounded-lg text-slate-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="grid grid-cols-[135px_1fr] gap-2 items-center">
                    <label className="text-right font-semibold text-slate-700">Jenis :</label>
                    <select
                      value={filterCategory}
                      onChange={(e) => setFilterCategory(e.target.value)}
                      className="w-full h-8 px-2 bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="">-- Semua Jenis --</option>
                      {categoryOptions.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-[75px_1fr] gap-2 items-center">
                    <label className="text-right font-semibold text-slate-700">Satuan :</label>
                    <select
                      value={filterUnit}
                      onChange={(e) => setFilterUnit(e.target.value)}
                      className="w-full h-8 px-2 bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="">-- Semua --</option>
                      {unitOptions.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-[135px_1fr] gap-2 items-center">
                  <label className="text-right font-semibold text-slate-700">Merek / Rak :</label>
                  <select
                    value={filterRack}
                    onChange={(e) => setFilterRack(e.target.value)}
                    className="w-60 h-8 px-2 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="">-- Semua Lokasi Rak --</option>
                    {rackOptions.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-[135px_1fr] gap-3 items-center pt-1">
                  <label className="text-right font-semibold text-slate-700">Tipe Harga Jual :</label>
                  <div className="flex flex-wrap items-center gap-4">
                    {(
                      [
                        ['satu_harga', 'Satu Harga'],
                        ['satuan', 'Satuan'],
                        ['jumlah', 'Jumlah'],
                        ['level_harga', 'Level Harga'],
                      ] as [RackPriceType, string][]
                    ).map(([v, l]) => (
                      <label key={v} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="rack_price_type"
                          checked={rackPriceType === v}
                          onChange={() => setRackPriceType(v)}
                          className="accent-[#126AB2]"
                        />
                        <span>{l}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {(printOption === 'beberapa_barang' || printOption === 'beberapa_rak') && (
              <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-6 flex flex-col items-center justify-center gap-2.5 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMultiPickerSearch('');
                    setMultiPickerOpen(true);
                  }}
                  className="inline-flex items-center gap-2.5 px-6 py-3 bg-white hover:bg-[#EDF5FC] border-2 border-[#126AB2] text-[#126AB2] rounded-xl font-bold text-sm shadow-xs transition-colors"
                >
                  <Barcode className="w-5 h-5 text-[#EC248C]" />
                  Pilih Item Cetak
                </button>
                <div className="text-xs text-slate-600">
                  Terpilih <strong>{selectedMultiCount}</strong> produk ({labelsToPrint.length} total label siap cetak)
                </div>
              </div>
            )}

            {/* Aktif Sandi + Primary Actions */}
            <div className="space-y-4 pt-1">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="font-semibold text-slate-700 min-w-[115px] sm:text-right">Aktif Sandi :</span>
                <div className="flex flex-wrap items-center gap-4">
                  {(
                    [
                      ['pokok', 'Harga Pokok'],
                      ['jual', 'Harga Jual'],
                      ['keduanya', 'Aktif Keduanya'],
                    ] as [CipherMode, string][]
                  ).map(([val, lbl]) => (
                    <label key={val} className="inline-flex items-center gap-1.5 cursor-pointer font-medium text-slate-800">
                      <input
                        type="radio"
                        name="barcode_cipher_mode"
                        checked={cipherMode === val}
                        onChange={() => setCipherMode(val)}
                        className="accent-[#126AB2]"
                      />
                      <span>{lbl}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={labelsToPrint.length === 0}
                  onClick={() => setPreviewModalOpen(true)}
                  className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#126AB2] hover:bg-[#0D528C] text-white font-bold text-sm shadow-xs disabled:opacity-50 transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  Preview + Cetak
                </button>
                <button
                  type="button"
                  disabled={labelsToPrint.length === 0}
                  onClick={handleBarTenderExport}
                  className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-bold text-sm shadow-xs disabled:opacity-50 transition-colors"
                >
                  <Download className="w-4 h-4 text-[#EC248C]" />
                  Print dari BarTender
                </button>
              </div>

              {/* Exact Penting & Saran Info Panel matching Screenshots 1-4 */}
              <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-3.5 text-[11px] text-slate-700 leading-relaxed space-y-1">
                <p>
                  <strong className="text-slate-900">Penting :</strong> Dalam pembuatan label barcode anda harus melakukan uji coba berkali-kali sehingga barcode dapat dibaca mudah oleh scanner.
                </p>
                <p className="font-semibold text-slate-800">Saran :</p>
                <ol className="list-decimal pl-4 space-y-0.5">
                  <li>Kode barcode tidak lebih dari 10 digit, lebih dari 10 digit akan membutuhkan ukuran label yang lebih lebar.</li>
                  <li>Gunnakan Barcode tipe 128, tipe ini adalah akan menghasilkan ukuran paling baik.</li>
                  <li>Saat mendisain anda harus mencoba berkali-kali sampai dapat terbaca oleh scanner.</li>
                  <li>Jika menggunakan Printer barcode anda mungkin harus melakukan setting terbaik pada Control Panel karena tidak semua printer barcode memiliki konfigurasi sama.</li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Live Preview Canvas */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-100 no-print">
          <div className="text-xs font-bold text-slate-800 flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#126AB2]" />
            Pratinjau Kertas ({activeTemplate.name} · {activeTemplate.cols} Kolom)
          </div>
          <button
            type="button"
            disabled={labelsToPrint.length === 0}
            onClick={() =>
              printElement(sheetRef.current, {
                title: `Label ${activeTemplate.name} — ${store.name}`,
                pageSize: activeTemplate.name.includes('A4') ? 'A4 portrait' : `${Math.max(72, activeTemplate.widthMm * activeTemplate.cols + 8)}mm auto`,
                margin: '6mm',
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0D528C] rounded-lg disabled:opacity-50"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak / Save PDF
          </button>
        </div>

        {labelsToPrint.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-400">
            Pilih item terlebih dahulu untuk melihat pratinjau label barcode atau harga rak.
          </div>
        ) : (
          <div ref={sheetRef} className={`print-area grid ${gridColsClass} gap-3 mx-auto`}>
            {labelsToPrint.map(({ key, product }) => renderLabelCard(key, product))}
          </div>
        )}
      </div>

      {/* Lookup Single Product Modal */}
      {lookupModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[82vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Cari &amp; Pilih Item</h3>
              <button type="button" onClick={() => setLookupModalOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-3 border-b border-slate-100">
              <input
                autoFocus
                value={lookupSearch}
                onChange={(e) => setLookupSearch(e.target.value)}
                placeholder="Cari nama barang, SKU, atau barcode..."
                className="w-full h-9 px-3 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 text-xs">
              {physicalProducts
                .filter((p) => {
                  const q = lookupSearch.trim().toLowerCase();
                  return !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q);
                })
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPickedSingleProductId(p.id);
                      setItemCodeInput(p.sku);
                      setLookupModalOpen(false);
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-[#EDF5FC] flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{p.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">{p.sku} · {p.barcode || '-'}</div>
                    </div>
                    <div className="font-mono font-bold text-[#126AB2]">{formatRupiah(p.sellPrice)}</div>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Multi-Select Item Modal (Screenshot 1 & 3) */}
      {multiPickerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Pilih Item &amp; Jumlah Label Cetak</h3>
              <button type="button" onClick={() => setMultiPickerOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-3 border-b border-slate-100 flex flex-wrap items-center gap-2">
              <input
                autoFocus
                value={multiPickerSearch}
                onChange={(e) => setMultiPickerSearch(e.target.value)}
                placeholder="Cari barang / SKU / barcode..."
                className="flex-1 min-w-[200px] h-8 px-3 text-xs border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                onClick={() => {
                  const next: Record<string, number> = {};
                  physicalProducts.slice(0, 30).forEach((p) => { next[p.id] = 1; });
                  setMultiSelected(next);
                }}
                className="h-8 px-2.5 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700"
              >
                Pilih 30 Item (Qty 1)
              </button>
              <button
                type="button"
                onClick={() => setMultiSelected({})}
                className="h-8 px-2.5 text-[11px] font-semibold bg-red-50 hover:bg-red-100 rounded-lg text-red-600"
              >
                Kosongkan
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 text-xs">
              {physicalProducts
                .filter((p) => {
                  const q = multiPickerSearch.trim().toLowerCase();
                  return !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q);
                })
                .map((p) => {
                  const qty = multiSelected[p.id] || 0;
                  return (
                    <div key={p.id} className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50">
                      <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={qty > 0}
                          onChange={(e) =>
                            setMultiSelected((prev) => ({
                              ...prev,
                              [p.id]: e.target.checked ? Math.max(1, prev[p.id] || 1) : 0,
                            }))
                          }
                          className="accent-[#126AB2]"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{p.name}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {p.sku} · {formatRupiah(p.sellPrice)} · Sandi: {getCipherDisplay(p)}
                          </div>
                        </div>
                      </label>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="number"
                          min={0}
                          max={60}
                          value={qty}
                          onChange={(e) =>
                            setMultiSelected((prev) => ({
                              ...prev,
                              [p.id]: Math.max(0, Math.min(60, Number(e.target.value) || 0)),
                            }))
                          }
                          className="w-16 h-7 px-2 text-center font-mono border border-slate-200 rounded-md"
                        />
                        <span className="text-[10.5px] text-slate-500">label</span>
                      </div>
                    </div>
                  );
                })}
            </div>
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs text-slate-600">
                Terpilih: <strong>{selectedMultiCount}</strong> item
              </span>
              <button
                type="button"
                onClick={() => setMultiPickerOpen(false)}
                className="px-4 py-2 text-xs font-bold text-white bg-[#126AB2] hover:bg-[#0D528C] rounded-lg"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Template New / Designer Modal */}
      {templateModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <form onSubmit={handleSaveTemplate} className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl text-xs">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">
                {templateModalOpen === 'new' ? 'Buat Template Label Baru' : `Disain Template: ${tplDraft.name}`}
              </h3>
              <button type="button" onClick={() => setTemplateModalOpen(null)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Template</label>
                <input
                  required
                  value={tplDraft.name}
                  onChange={(e) => setTplDraft((p) => ({ ...p, name: e.target.value }))}
                  className="w-full h-8 px-2.5 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kolom</label>
                  <input type="number" min={1} max={5} value={tplDraft.cols} onChange={(e) => setTplDraft((p) => ({ ...p, cols: Math.max(1, Math.min(5, Number(e.target.value) || 1)) }))} className="w-full h-8 px-2 border border-slate-200 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Lebar (mm)</label>
                  <input type="number" min={20} max={200} value={tplDraft.widthMm} onChange={(e) => setTplDraft((p) => ({ ...p, widthMm: Number(e.target.value) || 50 }))} className="w-full h-8 px-2 border border-slate-200 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tinggi (mm)</label>
                  <input type="number" min={12} max={120} value={tplDraft.heightMm} onChange={(e) => setTplDraft((p) => ({ ...p, heightMm: Number(e.target.value) || 25 }))} className="w-full h-8 px-2 border border-slate-200 rounded-lg font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ukuran Font (px)</label>
                  <input type="number" min={8} max={16} value={tplDraft.fontSize} onChange={(e) => setTplDraft((p) => ({ ...p, fontSize: Number(e.target.value) || 10 }))} className="w-full h-8 px-2 border border-slate-200 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Berlaku s.d. (Promo)</label>
                  <input value={tplDraft.validUntil} onChange={(e) => setTplDraft((p) => ({ ...p, validUntil: e.target.value }))} className="w-full h-8 px-2 border border-slate-200 rounded-lg font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={tplDraft.showShopName} onChange={(e) => setTplDraft((p) => ({ ...p, showShopName: e.target.checked }))} /> Tampilkan Logo/Toko</label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={tplDraft.showBarcode} onChange={(e) => setTplDraft((p) => ({ ...p, showBarcode: e.target.checked }))} /> Tampilkan Barcode</label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={tplDraft.showPrice} onChange={(e) => setTplDraft((p) => ({ ...p, showPrice: e.target.checked }))} /> Tampilkan Harga</label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={tplDraft.showCipher} onChange={(e) => setTplDraft((p) => ({ ...p, showCipher: e.target.checked }))} /> Tampilkan Sandi</label>
                {tplDraft.kind === 'rak' && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer col-span-2"><input type="checkbox" checked={tplDraft.isPromo} onChange={(e) => setTplDraft((p) => ({ ...p, isPromo: e.target.checked }))} /> Tema Kuning Promo RFD Store</label>
                )}
              </div>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setTemplateModalOpen(null)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" disabled={tplSaving} className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg disabled:opacity-50">
                {tplSaving ? 'Menyimpan...' : 'Simpan Disain'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Preview + Cetak Modal */}
      {previewModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Preview &amp; Cetak Label — {activeTemplate.name} ({labelsToPrint.length} label)
              </h3>
              <button type="button" onClick={() => setPreviewModalOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="flex-1 overflow-auto p-6 pb-8 bg-slate-100">
              <div ref={modalSheetRef} className={`print-area bg-white p-5 rounded-lg border border-slate-200 grid ${gridColsClass} gap-3 mx-auto`}>
                {labelsToPrint.map(({ key, product }) => renderLabelCard(key, product))}
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex items-center justify-end gap-2">
              <button type="button" onClick={() => setPreviewModalOpen(false)} className="px-4 py-2 text-xs font-semibold border border-slate-200 rounded-lg">Tutup</button>
              <button
                type="button"
                onClick={() =>
                  printElement(modalSheetRef.current, {
                    title: `Cetak Barcode ${activeTemplate.name} — ${store.name}`,
                    pageSize: activeTemplate.name.includes('A4') ? 'A4 portrait' : `${Math.max(72, activeTemplate.widthMm * activeTemplate.cols + 8)}mm auto`,
                    margin: '6mm',
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#126AB2] hover:bg-[#0D528C] rounded-lg"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak / Unduh PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BarTender Guide Modal */}
      {barTenderModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl text-xs">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Data CSV BarTender Siap!</h3>
              <button type="button" onClick={() => setBarTenderModalOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
            </div>
            <div className="p-4 space-y-2.5 text-slate-700 leading-relaxed">
              <p>File CSV sumber data untuk Seagull BarTender sudah diunduh otomatis dengan kolom:</p>
              <div className="p-2.5 bg-slate-100 rounded-lg font-mono text-[11px] text-slate-800">
                KodeItem, Barcode, NamaBarang, HargaJual, HargaGrosir, SandiPokok, SandiJual, Tanggal, Satuan, Qty
              </div>
              <p>Buka file layout <strong>.btw</strong> Anda di BarTender &rarr; Database Connection Setup &rarr; pilih file CSV ini untuk mencetak label barcode Code-128 langsung ke printer barcode.</p>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button type="button" onClick={() => setBarTenderModalOpen(false)} className="px-4 py-1.5 bg-[#126AB2] text-white font-semibold rounded-lg">Mengerti</button>
            </div>
          </div>
        </div>
      )}

      {/* Pengaturan Planogram Modal */}
      {planogramModalOpen && (() => {
        const q = planogramSearch.trim().toLowerCase();
        const rows = physicalProducts.filter((p) => {
          if (!q) return true;
          return (
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            (p.barcode || '').toLowerCase().includes(q) ||
            (p.rackLocation || '').toLowerCase().includes(q)
          );
        });
        const handleSaveOne = async (p: Product) => {
          if (!onUpdateProductRack) return;
          const nextRack = (planogramDrafts[p.id] ?? p.rackLocation ?? '').trim().slice(0, 60);
          setPlanogramSavingId(p.id);
          setPlanogramMsg('');
          try {
            await onUpdateProductRack(p.id, nextRack);
            setPlanogramMsg(`Planogram ${p.name} disimpan (${nextRack || 'kosong'}).`);
          } catch (err) {
            setPlanogramMsg(err instanceof Error ? err.message : 'Gagal menyimpan planogram.');
          } finally {
            setPlanogramSavingId(null);
          }
        };
        const handleSaveAllChanged = async () => {
          if (!onUpdateProductRack) return;
          const changed = rows.filter(
            (p) => (planogramDrafts[p.id] ?? p.rackLocation ?? '').trim() !== (p.rackLocation || '').trim(),
          );
          if (changed.length === 0) {
            setPlanogramMsg('Tidak ada perubahan planogram.');
            return;
          }
          setPlanogramSavingId('__all__');
          setPlanogramMsg('');
          try {
            for (const p of changed) {
              await onUpdateProductRack(p.id, (planogramDrafts[p.id] ?? '').trim().slice(0, 60));
            }
            setPlanogramMsg(`Berhasil menyimpan ${changed.length} planogram produk.`);
          } catch (err) {
            setPlanogramMsg(err instanceof Error ? err.message : 'Gagal menyimpan sebagian planogram.');
          } finally {
            setPlanogramSavingId(null);
          }
        };
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 no-print">
            <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[86vh] flex flex-col overflow-hidden shadow-2xl text-xs">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-[#EDF5FC]">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Pengaturan Planogram / Lokasi Rak</h3>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Kode planogram tampil otomatis di bawah Kode Barang / Barcode pada label harga rak.
                  </p>
                </div>
                <button type="button" onClick={() => setPlanogramModalOpen(false)}><X className="w-4 h-4 text-slate-500" /></button>
              </div>
              <div className="p-3.5 border-b border-slate-200 flex flex-col sm:flex-row gap-2.5 bg-slate-50">
                <input
                  value={planogramSearch}
                  onChange={(e) => setPlanogramSearch(e.target.value)}
                  placeholder="Cari nama barang, SKU, barcode, atau planogram..."
                  className="flex-1 h-9 px-3 bg-white border border-slate-200 rounded-lg"
                />
                <div className="flex items-center gap-1.5">
                  <input
                    value={planogramBulkVal}
                    onChange={(e) => setPlanogramBulkVal(e.target.value)}
                    placeholder="Contoh: 017-02-04-A-03-1"
                    className="w-44 h-9 px-2.5 bg-white border border-slate-200 rounded-lg font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = planogramBulkVal.trim();
                      if (!val) return;
                      setPlanogramDrafts((prev) => {
                        const next = { ...prev };
                        rows.forEach((p) => {
                          next[p.id] = val;
                        });
                        return next;
                      });
                    }}
                    className="h-9 px-3 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg font-semibold whitespace-nowrap"
                  >
                    Isi ke Hasil ({rows.length})
                  </button>
                </div>
              </div>
              {planogramMsg && (
                <div className="mx-3.5 mt-2.5 px-3 py-2 rounded-lg bg-[#EDF5FC] text-[#0D528C] font-semibold border border-blue-200">
                  {planogramMsg}
                </div>
              )}
              <div className="flex-1 overflow-auto divide-y divide-slate-100">
                {rows.map((p) => {
                  const draft = planogramDrafts[p.id] ?? p.rackLocation ?? '';
                  const isDirty = draft.trim() !== (p.rackLocation || '').trim();
                  return (
                    <div key={p.id} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 hover:bg-slate-50">
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-slate-900 truncate">{p.name}</div>
                        <div className="text-[10.5px] text-slate-500 font-mono truncate">
                          {p.sku} / {p.barcode || '-'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          value={draft}
                          maxLength={60}
                          onChange={(e) =>
                            setPlanogramDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          placeholder="Kode Planogram / Rak"
                          className={`w-48 h-8 px-2.5 border rounded-lg font-mono text-[11px] ${
                            isDirty ? 'border-[#126AB2] bg-[#EDF5FC]/40' : 'border-slate-200 bg-white'
                          }`}
                        />
                        <button
                          type="button"
                          disabled={!onUpdateProductRack || !isDirty || planogramSavingId === p.id || planogramSavingId === '__all__'}
                          onClick={() => void handleSaveOne(p)}
                          className="h-8 px-3 rounded-lg bg-[#126AB2] hover:bg-[#0E5590] disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold"
                        >
                          {planogramSavingId === p.id ? '...' : 'Simpan'}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {rows.length === 0 && (
                  <div className="py-12 text-center text-slate-400">Produk tidak ditemukan.</div>
                )}
              </div>
              <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">Format bebas, contoh: <strong>017-02-04-A-03-1</strong> atau <strong>RAK-A1-B2</strong></span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPlanogramModalOpen(false)}
                    className="h-8 px-3 border border-slate-200 bg-white rounded-lg font-semibold"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    disabled={!onUpdateProductRack || planogramSavingId === '__all__'}
                    onClick={() => void handleSaveAllChanged()}
                    className="h-8 px-4 bg-[#126AB2] hover:bg-[#0E5590] disabled:opacity-50 text-white font-bold rounded-lg"
                  >
                    {planogramSavingId === '__all__' ? 'Menyimpan...' : 'Simpan Semua Perubahan'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

/* ------------------- Manajemen User & Matriks Hak Akses ------------------- */
const ACCESS_GROUPS: { group: string; items: { id: NavSection; label: string }[] }[] = [
  {
    group: 'Master Data',
    items: [
      { id: 'master_products', label: 'Barang & Stok' },
      { id: 'master_services', label: 'Data Jasa' },
      { id: 'master_categories', label: 'Kategori & Satuan' },
      { id: 'master_customers', label: 'Pelanggan / Member' },
      { id: 'master_customer_accounts', label: 'Akun Pelanggan' },
      { id: 'master_suppliers', label: 'Supplier' },
      { id: 'master_salesreps', label: 'Sales & Komisi' },
      { id: 'master_branches', label: 'Cabang / Outlet' },
      { id: 'master_accounts', label: 'Akun Kas' },
      { id: 'master_biaya', label: 'Data Biaya' },
      { id: 'master_employees', label: 'Karyawan' },
      { id: 'master_barcode', label: 'Cetak Barcode' },
    ],
  },
  {
    group: 'Transaksi & Back Office',
    items: [
      { id: 'pos', label: 'Kasir (POS)' },
      { id: 'tx_sales', label: 'Riwayat Penjualan' },
      { id: 'tx_shifts', label: 'Tutup Kasir (Shift)' },
      { id: 'tx_so', label: 'Pesanan Penjualan (SO)' },
      { id: 'tx_trade_in', label: 'Tukar Tambah' },
      { id: 'tx_pengiriman', label: 'Data Pengiriman' },
      { id: 'tx_perakitan_order', label: 'Pesanan Perakitan' },
      { id: 'tx_perakitan_proses', label: 'Proses Perakitan' },
      { id: 'tx_konsinyasi_masuk', label: 'Konsinyasi Masuk' },
      { id: 'tx_konsinyasi_keluar', label: 'Konsinyasi Keluar' },
      { id: 'tx_po', label: 'Purchase Order (PO)' },
      { id: 'tx_purchases', label: 'Pembelian Stok' },
      { id: 'tx_returns', label: 'Retur Barang' },
      { id: 'tx_debts', label: 'Hutang & Piutang' },
      { id: 'tx_stock', label: 'Stok Opname' },
      { id: 'bo_item_inout', label: 'Item Masuk / Keluar' },
      { id: 'bo_serial', label: 'Manajemen Serial' },
      { id: 'bo_perbaikan_saldo', label: 'Perbaikan Saldo Stok' },
    ],
  },
  {
    group: 'Laporan',
    items: [
      { id: 'report_master', label: 'Lap. Master' },
      { id: 'report_sales', label: 'Lap. Penjualan' },
      { id: 'report_laba_kotor', label: 'Lap. Laba Kotor Jual' },
      { id: 'report_purchases', label: 'Lap. Pembelian' },
      { id: 'report_persediaan', label: 'Lap. Persediaan' },
      { id: 'report_kas', label: 'Lap. Kas Masuk / Keluar / Transfer' },
      { id: 'report_profit', label: 'Laba Rugi' },
      { id: 'report_keuangan', label: 'Lap. Keuangan (Neraca / Jurnal / Buku Besar)' },
      { id: 'report_stock', label: 'Stok & Valuasi' },
      { id: 'report_analisis', label: 'Analisis Bisnis (ABC)' },
      { id: 'report_hutang', label: 'Lap. Hutang' },
      { id: 'report_piutang', label: 'Lap. Piutang' },
    ],
  },
  {
    group: 'Pengaturan',
    items: [
      { id: 'settings_store', label: 'General & Desain Nota' },
      { id: 'settings_umum', label: 'Pengaturan Umum' },
      { id: 'settings_poin', label: 'Pengaturan Poin' },
      { id: 'settings_cabang', label: 'Cabang' },
      { id: 'settings_attendance', label: 'Absensi Karyawan' },
      { id: 'settings_access', label: 'User & Akses' },
    ],
  },
];

export function AccessMatrixView({
  employees = [],
  branches = [],
  activeEmployeeId = '',
  onSwitchOperator,
  onSaveEmployee,
  onDeleteEmployee,
}: {
  employees: Employee[];
  branches: Branch[];
  activeEmployeeId?: string;
  onSwitchOperator?: (emp: Employee) => void;
  onSaveEmployee: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  onDeleteEmployee?: (id: string) => Promise<void>;
}) {
  const [selectedEmpId, setSelectedEmpId] = useState<string>(employees[0]?.id || '');
  const [saving, setSaving] = useState(false);

  // User Create / Edit Modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Employee | null>(null);
  const [uName, setUName] = useState('');
  const [uUsername, setUUsername] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRole, setURole] = useState<EmployeeRole>('kasir');
  const [uPhone, setUPhone] = useState('');
  const [uPin, setUPin] = useState('1234');
  const [uBranchId, setUBranchId] = useState(branches[0]?.id || '');
  const [uStatus, setUStatus] = useState<'aktif' | 'nonaktif'>('aktif');
  const [uErr, setUErr] = useState('');
  const [uSaving, setUSaving] = useState(false);

  const currentEmp = employees.find((e) => e.id === selectedEmpId) || employees[0];
  const [permissions, setPermissions] = useState<NavSection[]>(
    ((currentEmp?.permissions || []) as NavSection[]) || ACCESS_GROUPS.flatMap((g) => g.items.map((i) => i.id)),
  );

  useEffect(() => {
    if (currentEmp) {
      setPermissions(
        currentEmp.permissions && currentEmp.permissions.length > 0
          ? (currentEmp.permissions as NavSection[])
          : ACCESS_GROUPS.flatMap((g) => g.items.map((i) => i.id)),
      );
    }
  }, [selectedEmpId, currentEmp]);

  const openAddUserModal = () => {
    setEditingUser(null);
    setUName('');
    setUUsername('');
    setUPassword('');
    setURole('kasir');
    setUPhone('');
    setUPin('1234');
    setUBranchId(branches[0]?.id || '');
    setUStatus('aktif');
    setUErr('');
    setUserModalOpen(true);
  };

  const openEditUserModal = (emp: Employee) => {
    setEditingUser(emp);
    setUName(emp.name);
    setUUsername(emp.username || '');
    setUPassword('');
    setURole(emp.role);
    setUPhone(emp.phone || '');
    setUPin(emp.pin || '1234');
    setUBranchId(emp.branchId || '');
    setUStatus(emp.status || 'aktif');
    setUErr('');
    setUserModalOpen(true);
  };

  const handleSaveUserModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setUErr('');
    const cleanName = clampStr(uName, 120);
    const cleanUsername = normalizeUsername(uUsername);
    if (!cleanName) {
      setUErr('Nama lengkap wajib diisi.');
      return;
    }
    if (!cleanUsername) {
      setUErr('Username wajib diisi (huruf/angka tanpa spasi).');
      return;
    }
    const duplicate = employees.find(
      (emp) => (emp.username || '').toLowerCase() === cleanUsername && emp.id !== editingUser?.id,
    );
    if (duplicate) {
      setUErr(`Username "${cleanUsername}" sudah dipakai oleh ${duplicate.name}.`);
      return;
    }
    if (!editingUser && uPassword.length < 4) {
      setUErr('Password user baru minimal 4 karakter.');
      return;
    }
    if (editingUser && uPassword && uPassword.length < 4) {
      setUErr('Password baru minimal 4 karakter.');
      return;
    }

    setUSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: cleanName,
        username: clampStr(cleanUsername, 60),
        role: uRole,
        phone: clampStr(uPhone, 40),
        pin: clampStr(uPin, 10),
        branchId: clampStr(uBranchId, 128),
        permissions: editingUser?.permissions || ACCESS_GROUPS.flatMap((g) => g.items.map((i) => i.id)),
        status: uStatus,
      };
      if (uPassword) {
        payload.passwordHash = await hashPassword(uPassword);
      } else if (editingUser?.passwordHash) {
        payload.passwordHash = editingUser.passwordHash;
      }
      await onSaveEmployee(payload, editingUser?.id);
      setUserModalOpen(false);
    } finally {
      setUSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Manajemen User &amp; Hak Akses</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tambah, edit, hapus user operator toko beserta username, password, dan matriks izin menunya
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAddUserModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Tambah User
          </button>
          <button
            type="button"
            disabled={!currentEmp || saving}
            onClick={async () => {
              if (!currentEmp) return;
              setSaving(true);
              try {
                const payload: Record<string, unknown> = {
                  name: currentEmp.name,
                  username: currentEmp.username || '',
                  role: currentEmp.role,
                  phone: currentEmp.phone || '',
                  pin: currentEmp.pin || '',
                  branchId: currentEmp.branchId || '',
                  permissions,
                  status: currentEmp.status,
                };
                if (currentEmp.passwordHash) payload.passwordHash = currentEmp.passwordHash;
                await onSaveEmployee(payload, currentEmp.id);
              } finally {
                setSaving(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#126AB2] rounded-lg hover:bg-[#0E5590] disabled:opacity-50"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {saving ? 'Menyimpan...' : 'Simpan Hak Akses'}
          </button>
        </div>
      </div>

      {/* Daftar User Terdaftar (CRUD Table) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700">Daftar User / Operator Toko ({employees.length})</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/70 border-b border-slate-200 text-[10.5px] uppercase text-slate-500 font-bold">
              <tr>
                <th className="px-4 py-2.5">Nama</th>
                <th className="px-4 py-2.5">Username</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Cabang</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Belum ada user operator. Klik tombol <strong>+ Tambah User</strong> untuk mendaftarkan kasir / admin / gudang.
                  </td>
                </tr>
              ) : (
                employees.map((emp) => {
                  const isSel = currentEmp?.id === emp.id;
                  const branchName = branches.find((b) => b.id === emp.branchId)?.name || 'Semua Cabang';
                  return (
                    <tr
                      key={emp.id}
                      onClick={() => setSelectedEmpId(emp.id)}
                      className={`cursor-pointer ${isSel ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}
                    >
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {emp.name}
                        {activeEmployeeId === emp.id && (
                          <span className="ml-2 text-[10.5px] font-bold text-[#EC248C]">· Operator Aktif</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-700">{emp.username || '-'}</td>
                      <td className="px-4 py-2.5 uppercase font-semibold text-[#126AB2]">{emp.role}</td>
                      <td className="px-4 py-2.5 text-slate-600">{branchName}</td>
                      <td className="px-4 py-2.5">
                        <span className={emp.status === 'nonaktif' ? 'text-red-600 font-semibold' : 'text-emerald-700 font-semibold'}>
                          {emp.status === 'nonaktif' ? 'Nonaktif' : 'Aktif'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {onSwitchOperator && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSwitchOperator(emp);
                              }}
                              className="px-2 py-1 text-[11px] font-semibold text-[#126AB2] hover:underline"
                            >
                              Pakai Akses
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditUserModal(emp);
                            }}
                            title="Edit User"
                            className="p-1.5 text-slate-500 hover:text-[#126AB2]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {onDeleteEmployee && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (window.confirm(`Hapus user "${emp.name}"?`)) {
                                  void onDeleteEmployee(emp.id);
                                }
                              }}
                              title="Hapus User"
                              className="p-1.5 text-slate-500 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
        </div>
      </div>

      {currentEmp && (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label className="text-xs font-medium text-slate-700 shrink-0">Atur Izin Menu Untuk:</label>
              <select
                value={currentEmp.id}
                onChange={(e) => setSelectedEmpId(e.target.value)}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} (@{emp.username || emp.role}) — {emp.role.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openEditUserModal(currentEmp)}
                className="h-8 px-3 text-xs font-semibold border border-slate-200 rounded-lg bg-white hover:bg-slate-50 inline-flex items-center gap-1"
              >
                <Pencil className="w-3.5 h-3.5" /> Edit User
              </button>
              {onDeleteEmployee && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Hapus user "${currentEmp.name}"?`)) {
                      void onDeleteEmployee(currentEmp.id);
                    }
                  }}
                  className="h-8 px-3 text-xs font-semibold border border-red-200 text-red-600 rounded-lg bg-red-50 hover:bg-red-100 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Hapus User
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {ACCESS_GROUPS.map((g) => (
              <div key={g.group} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="text-sm font-bold text-slate-900">{g.group}</h3>
                  <button
                    type="button"
                    onClick={() => {
                      const ids = g.items.map((i) => i.id);
                      const all = ids.every((id) => permissions.includes(id));
                      if (all) setPermissions((prev) => prev.filter((id) => !ids.includes(id)));
                      else setPermissions((prev) => Array.from(new Set([...prev, ...ids])));
                    }}
                    className="text-xs text-[#126AB2] font-medium hover:underline"
                  >
                    Pilih Semua
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-1.5 max-h-[340px] overflow-y-auto pr-1">
                  {g.items.map((i) => {
                    const checked = permissions.includes(i.id);
                    return (
                      <label key={i.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-50 cursor-pointer">
                        <span className="text-xs font-medium text-slate-700">{i.label}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) setPermissions((prev) => [...prev, i.id]);
                            else setPermissions((prev) => prev.filter((id) => id !== i.id));
                          }}
                          className="w-4 h-4 text-[#126AB2] rounded border-slate-300 focus:ring-[#126AB2]"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {userModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form onSubmit={handleSaveUserModal} className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">
                {editingUser ? `Edit User — ${editingUser.name}` : 'Daftarkan User Baru'}
              </h3>
              <button type="button" onClick={() => setUserModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400 hover:text-slate-700" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {uErr && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium">{uErr}</div>
              )}
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Nama Lengkap *</label>
                <input required value={uName} onChange={(e) => setUName(e.target.value)} placeholder="Contoh: Siti Kasir" className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Username Login *</label>
                  <input required value={uUsername} onChange={(e) => setUUsername(e.target.value)} placeholder="kasir1" className="w-full h-9 px-3 border border-slate-200 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    {editingUser ? 'Reset Password' : 'Password *'}
                  </label>
                  <input
                    type="password"
                    required={!editingUser}
                    value={uPassword}
                    onChange={(e) => setUPassword(e.target.value)}
                    placeholder={editingUser ? 'Kosongkan jika tetap' : 'Minimal 4 karakter'}
                    className="w-full h-9 px-3 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Role / Jabatan</label>
                  <select value={uRole} onChange={(e) => setURole(e.target.value as EmployeeRole)} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    <option value="kasir">Kasir</option>
                    <option value="gudang">Staf Gudang</option>
                    <option value="admin">Admin Toko</option>
                    <option value="owner">Pemilik (Owner)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Status Akun</label>
                  <select value={uStatus} onChange={(e) => setUStatus(e.target.value as 'aktif' | 'nonaktif')} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    <option value="aktif">Aktif</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">PIN Cepat (Kasir)</label>
                  <input value={uPin} onChange={(e) => setUPin(e.target.value)} maxLength={6} className="w-full h-9 px-3 border border-slate-200 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Cabang</label>
                  <select value={uBranchId} onChange={(e) => setUBranchId(e.target.value)} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    <option value="">Semua Cabang</option>
                    {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">No. Telepon / WhatsApp</label>
                <input value={uPhone} onChange={(e) => setUPhone(e.target.value)} placeholder="08xxxxxxxxxx" className="w-full h-9 px-3 border border-slate-200 rounded-lg font-mono" />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setUserModalOpen(false)} className="h-9 px-4 border border-slate-200 bg-white rounded-lg font-semibold">Batal</button>
              <button type="submit" disabled={uSaving} className="h-9 px-5 bg-[#126AB2] hover:bg-[#0E5590] text-white rounded-lg font-bold disabled:opacity-60">
                {uSaving ? 'Menyimpan...' : editingUser ? 'Simpan Perubahan' : 'Daftarkan User'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
