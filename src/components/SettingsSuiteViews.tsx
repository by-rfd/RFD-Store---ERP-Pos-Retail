import { BookOpen, Check, Copy, Download, FileSpreadsheet, FolderDown, HardDrive, Hash, KeyRound, Loader2, Lock, LockOpen, MessageCircle, Share2, ShieldAlert, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEFAULT_NUMBERING_CONFIG, exportMultiSheetExcel, formatAutoRefNo, loadNumberingConfig, type NumberingConfig } from '../lib/erpUpgradeHelpers';
import { downloadExcelTemplateXlsx, parseExcelOrCsvFile } from '../lib/excelUtils';
import { formatNumber, formatRupiah } from '../lib/format';
import type { CustomerDisplayConfig } from '../lib/customerDisplayConfig';
import type { PrintDesignConfig } from '../lib/printUtils';
import { compressStoreLogoFile, loadStoreLogo, STORE_LOGO_CODE } from '../lib/storeLogo';
import { useStoreLogo } from '../lib/StoreLogoContext';
import type { StoreBundle } from '../lib/storeService';
import type { Customer, ModuleKey, ModuleRecord, Product, StoreProfile, Supplier } from '../types';
import { CustomerDisplaySettingsView } from './CustomerDisplaySettingsView';
import { PrintDesignSettingsView } from './PrintDesignSettingsView';
import { MANUAL_CHAPTERS } from '../lib/manualData';
import { generateUserManualPdf } from '../lib/userManualPdf';

const OWNER_DELETE_KEY_CODE = 'OWNER_DELETE_KEY';

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateRandomSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

type SaveModuleFn = (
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

/* =====================================================================
 * 1. SETTINGS -> GENERAL (Video 08:35 + App 2 Tools)
 * ===================================================================== */
export function GeneralSettingsSuiteView({
  store,
  totalDocs,
  onSave,
  printDesign,
  onSavePrintDesign,
  customerDisplayConfig,
  onSaveCustomerDisplayConfig,
  initialTab = 'setup',
  bundle,
  moduleRecords = [],
  onSaveModule,
  onImportProducts,
  onImportCustomers,
  onImportSuppliers,
  activeBranchId = '',
  onClearAllData,
}: {
  store: StoreProfile;
  totalDocs: number;
  onSave: (data: Omit<StoreProfile, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  printDesign?: PrintDesignConfig;
  onSavePrintDesign?: (cfg: PrintDesignConfig) => Promise<void>;
  customerDisplayConfig?: CustomerDisplayConfig;
  onSaveCustomerDisplayConfig?: (cfg: CustomerDisplayConfig) => Promise<void>;
  initialTab?: 'setup' | 'desain' | 'display_customer' | 'penomoran' | 'alat_data' | 'tentang' | 'storage' | 'reset' | 'panduan';
  bundle?: StoreBundle;
  moduleRecords?: ModuleRecord[];
  onSaveModule?: SaveModuleFn;
  onImportProducts?: (rows: Array<Omit<Product, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<number>;
  onImportCustomers?: (rows: Array<Omit<Customer, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<number>;
  onImportSuppliers?: (rows: Array<Omit<Supplier, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<number>;
  activeBranchId?: string;
  onClearAllData?: (
    options: { keepSettings: boolean; keepBranches: boolean },
    onProgress: (label: string, step: number, total: number) => void,
  ) => Promise<{ deletedCount: number }>;
}) {
  const [tab, setTab] = useState<'setup' | 'desain' | 'display_customer' | 'penomoran' | 'alat_data' | 'tentang' | 'storage' | 'reset' | 'panduan'>(initialTab);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [form, setForm] = useState({
    name: store?.name || '',
    tagline: store.tagline || '',
    address: store.address || '',
    phone: store.phone || '',
    receiptFooter: store.receiptFooter || '',
    taxEnabled: store.taxEnabled,
    taxRate: store.taxRate,
    pointsPerRupiah: store.pointsPerRupiah,
    paperSize: store.paperSize,
  });
  const [hppMethod, setHppMethod] = useState<'average' | 'fifo' | 'lifo'>('average');
  const activeLogoUrl = useStoreLogo();
  const storeLogoMeta = loadStoreLogo(moduleRecords);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoMsg, setLogoMsg] = useState('');
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetKeepBranches, setResetKeepBranches] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetProgress, setResetProgress] = useState('');
  const [resetResultMsg, setResetResultMsg] = useState('');
  const [resetErrorMsg, setResetErrorMsg] = useState('');
  const [ownerKeyUnlocked, setOwnerKeyUnlocked] = useState(false);
  const [manualBusy, setManualBusy] = useState(false);
  const [manualError, setManualError] = useState('');
  const [ownerKeyInput, setOwnerKeyInput] = useState('');
  const [ownerNewKey, setOwnerNewKey] = useState('');
  const [ownerNewKeyConfirm, setOwnerNewKeyConfirm] = useState('');
  const [ownerKeyHint, setOwnerKeyHint] = useState('');
  const [ownerOldKeyForChange, setOwnerOldKeyForChange] = useState('');
  const [ownerKeyBusy, setOwnerKeyBusy] = useState(false);
  const [ownerKeyMsg, setOwnerKeyMsg] = useState('');
  const [ownerKeyErr, setOwnerKeyErr] = useState('');
  const [showChangeKeyForm, setShowChangeKeyForm] = useState(false);

  // Auto-lock Reset & Restore whenever leaving the tab
  useEffect(() => {
    if (tab !== 'reset') {
      setOwnerKeyUnlocked(false);
      setOwnerKeyInput('');
      setShowChangeKeyForm(false);
    }
  }, [tab]);

  const ownerKeyRec = moduleRecords.find(
    (r) => r.module === 'app_settings' && r.code === OWNER_DELETE_KEY_CODE,
  );
  const parsedOwnerKey = (() => {
    if (!ownerKeyRec?.payloadJson) return null;
    try {
      const p = JSON.parse(ownerKeyRec.payloadJson) as { hash?: string; salt?: string; hint?: string };
      return p.hash && p.salt ? { hash: p.hash, salt: p.salt, hint: p.hint || '' } : null;
    } catch {
      return null;
    }
  })();

  const handleUploadStoreLogo = async (file: File) => {
    if (!onSaveModule) {
      setLogoMsg('Fungsi simpan belum tersedia.');
      return;
    }
    setLogoBusy(true);
    setLogoMsg('');
    try {
      const dataUrl = await compressStoreLogoFile(file);
      await onSaveModule(
        {
          module: 'app_settings',
          code: STORE_LOGO_CODE,
          title: 'Logo Toko Utama',
          status: 'aktif',
          amount: dataUrl.length,
          date: new Date().toISOString(),
          payloadJson: JSON.stringify({ logoDataUrl: dataUrl }),
        },
        storeLogoMeta.recordId,
      );
      setLogoMsg('Logo toko berhasil disimpan dan diterapkan ke struk, faktur, laporan, serta tampilan toko.');
    } catch (err) {
      setLogoMsg(err instanceof Error ? err.message : 'Gagal mengunggah logo.');
    } finally {
      setLogoBusy(false);
    }
  };

  const handleResetStoreLogo = async () => {
    if (!onSaveModule) return;
    setLogoBusy(true);
    setLogoMsg('');
    try {
      await onSaveModule(
        {
          module: 'app_settings',
          code: STORE_LOGO_CODE,
          title: 'Logo Toko Utama',
          status: 'aktif',
          amount: 0,
          date: new Date().toISOString(),
          payloadJson: JSON.stringify({ logoDataUrl: '' }),
        },
        storeLogoMeta.recordId,
      );
      setLogoMsg('Logo toko dikembalikan ke default.');
    } finally {
      setLogoBusy(false);
    }
  };

  // Numbering Config
  const numberingData = loadNumberingConfig(moduleRecords);
  const [numCfg, setNumCfg] = useState<NumberingConfig>(numberingData.config);
  const [numSaving, setNumSaving] = useState(false);
  const [numMsg, setNumMsg] = useState('');

  useEffect(() => {
    setNumCfg(numberingData.config);
  }, [numberingData.recordId]);

  // Import/Export/Backup state
  const [importKind, setImportKind] = useState<'product' | 'customer' | 'supplier' | 'ipos_legacy'>('product');
  const [toolStatus, setToolStatus] = useState('');
  const [toolBusy, setToolBusy] = useState(false);
  const [backupFolderName, setBackupFolderName] = useState('');

  const handleSaveNumbering = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveModule) return;
    setNumSaving(true);
    setNumMsg('');
    try {
      await onSaveModule(
        {
          module: 'numbering_cfg',
          code: 'NUMBERING_CFG',
          title: 'Konfigurasi Penomoran Otomatis',
          status: 'aktif',
          amount: numCfg.digits,
          date: new Date().toISOString(),
          payloadJson: JSON.stringify(numCfg),
        },
        numberingData.recordId,
      );
      setNumMsg('Pengaturan penomoran otomatis berhasil disimpan.');
    } finally {
      setNumSaving(false);
    }
  };

  const handleExportMultiSheet = () => {
    if (!bundle) {
      setToolStatus('Data toko belum siap untuk diekspor.');
      return;
    }
    exportMultiSheetExcel(
      [
        {
          name: 'Master Barang',
          rows: bundle.products.map((p) => ({
            SKU: p.sku,
            Barcode: p.barcode || '',
            Nama: p.name,
            Kategori: p.categoryName || '',
            Satuan: p.unitName,
            Harga_Beli: p.purchasePrice,
            Harga_Jual: p.sellPrice,
            Harga_Grosir: p.wholesalePrice || 0,
            Stok: p.stock,
            Stok_Min: p.minStock,
            Rak: p.rackLocation || '',
          })),
        },
        {
          name: 'Pelanggan',
          rows: bundle.customers.map((c) => ({
            Kode: c.code,
            Nama: c.name,
            Telepon: c.phone || '',
            Alamat: c.address || '',
            Tipe: c.memberType,
            Diskon_Pct: c.discountPercent,
            Poin: c.points,
            Piutang: c.receivableBalance,
          })),
        },
        {
          name: 'Supplier',
          rows: bundle.suppliers.map((s) => ({
            Kode: s.code,
            Nama: s.name,
            Telepon: s.phone || '',
            Alamat: s.address || '',
            Hutang: s.payableBalance,
          })),
        },
        {
          name: 'Penjualan',
          rows: bundle.sales.map((s) => ({
            No_Nota: s.invoiceNo,
            Tanggal: s.soldAt,
            Pelanggan: s.customerName,
            Kasir: s.cashierName,
            Metode: s.paymentMethod,
            Status: s.paymentStatus,
            Grand_Total: s.grandTotal,
            HPP: s.costTotal,
          })),
        },
        {
          name: 'Pembelian',
          rows: bundle.purchases.map((p) => ({
            No_Faktur: p.invoiceNo,
            Tanggal: p.purchasedAt,
            Supplier: p.supplierName,
            Metode: p.paymentMethod,
            Status: p.paymentStatus,
            Grand_Total: p.grandTotal,
            Sisa_Hutang: p.remainingAmount,
          })),
        },
      ],
      `RFD-Store-Lengkap-${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
    setToolStatus('Export Excel Multi-Sheet berhasil diunduh.');
  };

  const handleDownloadTemplate = () => {
    if (importKind === 'product' || importKind === 'ipos_legacy') {
      downloadExcelTemplateXlsx(
        'template-import-barang-rfd.xlsx',
        ['SKU/Kode', 'Barcode', 'Nama Barang', 'Kategori', 'Satuan', 'Harga Beli', 'Harga Jual', 'Stok', 'Stok Min', 'Rak'],
        [['BRG-001', '8991002101', 'Contoh Produk Retail', 'Sembako', 'Pcs', 12000, 15000, 24, 5, 'A1']],
        [
          ['Kolom', 'Keterangan'],
          ['SKU/Kode', 'Kode unik barang (wajib diisi)'],
          ['Harga Beli / Jual', 'Angka tanpa tanda titik/Rp'],
        ],
      );
    } else if (importKind === 'customer') {
      downloadExcelTemplateXlsx(
        'template-import-pelanggan-rfd.xlsx',
        ['Kode', 'Nama Pelanggan', 'Telepon', 'Alamat', 'Tipe (umum/member/grosir)', 'Diskon (%)'],
        [['PLG-010', 'Toko Maju Jaya', '081234567890', 'Majalengka', 'member', 5]],
      );
    } else {
      downloadExcelTemplateXlsx(
        'template-import-supplier-rfd.xlsx',
        ['Kode', 'Nama Supplier', 'Telepon', 'Alamat'],
        [['SUP-010', 'PT Sumber Makmur', '0215551234', 'Bandung']],
      );
    }
    setToolStatus('Template import .xlsx berhasil diunduh.');
  };

  const handleFileImport = async (file: File) => {
    setToolBusy(true);
    setToolStatus('');
    try {
      const rows = await parseExcelOrCsvFile(file);
      if (rows.length < 2) {
        setToolStatus('File kosong atau hanya berisi baris header.');
        return;
      }
      const body = rows.slice(1);
      if ((importKind === 'product' || importKind === 'ipos_legacy') && onImportProducts) {
        const mapped: Array<Omit<Product, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>> = body
          .filter((r) => (r[2] || r[1] || r[0] || '').trim())
          .map((r, idx) => {
            const isLegacy = importKind === 'ipos_legacy';
            const sku = (r[0] || `IMP-${idx + 1}`).trim();
            const barcode = (isLegacy ? r[0] : r[1] || r[0] || '').trim();
            const name = (isLegacy ? r[1] || r[2] : r[2] || r[1] || `Item ${idx + 1}`).trim();
            const cat = (isLegacy ? r[2] || 'Umum' : r[3] || 'Umum').trim();
            const unit = (isLegacy ? r[3] || 'Pcs' : r[4] || 'Pcs').trim();
            const buy = Math.max(0, Number(String(isLegacy ? r[4] : r[5]).replace(/[^0-9.-]/g, '')) || 0);
            const sell = Math.max(0, Number(String(isLegacy ? r[5] : r[6]).replace(/[^0-9.-]/g, '')) || buy);
            const stock = Number(String(isLegacy ? r[6] : r[7]).replace(/[^0-9.-]/g, '')) || 0;
            const minStock = Math.max(0, Number(String(isLegacy ? r[7] : r[8]).replace(/[^0-9.-]/g, '')) || 5);
            const rack = (isLegacy ? r[8] : r[9]) || '';
            return {
              sku: sku.slice(0, 60),
              barcode: barcode.slice(0, 64),
              name: name.slice(0, 160),
              categoryName: cat.slice(0, 80),
              unitName: unit.slice(0, 30) || 'Pcs',
              purchasePrice: buy,
              sellPrice: sell,
              wholesalePrice: 0,
              wholesaleMinQty: 0,
              stock,
              minStock,
              branchId: activeBranchId || 'cab-1',
              rackLocation: rack.slice(0, 60),
              isService: false,
              status: 'aktif',
            };
          });
        const count = await onImportProducts(mapped);
        setToolStatus(`Berhasil mengimpor ${count} data barang ke Cloud Firestore.`);
      } else if (importKind === 'customer' && onImportCustomers) {
        const mapped: Array<Omit<Customer, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>> = body
          .filter((r) => (r[1] || r[0] || '').trim())
          .map((r, idx) => {
            const rawType = (r[4] || 'umum').toLowerCase();
            const memberType: Customer['memberType'] = rawType === 'grosir' ? 'grosir' : rawType === 'member' ? 'member' : 'umum';
            return {
              code: (r[0] || `PLG-IMP-${idx + 1}`).slice(0, 40),
              name: (r[1] || 'Pelanggan').slice(0, 120),
              phone: (r[2] || '').slice(0, 40),
              address: (r[3] || '').slice(0, 300),
              memberType,
              discountPercent: Math.min(100, Math.max(0, Number(r[5]) || 0)),
              points: 0,
              receivableBalance: 0,
            };
          });
        const count = await onImportCustomers(mapped);
        setToolStatus(`Berhasil mengimpor ${count} pelanggan.`);
      } else if (importKind === 'supplier' && onImportSuppliers) {
        const mapped: Array<Omit<Supplier, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>> = body
          .filter((r) => (r[1] || r[0] || '').trim())
          .map((r, idx) => ({
            code: (r[0] || `SUP-IMP-${idx + 1}`).slice(0, 40),
            name: (r[1] || 'Supplier').slice(0, 120),
            phone: (r[2] || '').slice(0, 40),
            address: (r[3] || '').slice(0, 300),
            payableBalance: 0,
          }));
        const count = await onImportSuppliers(mapped);
        setToolStatus(`Berhasil mengimpor ${count} supplier.`);
      } else {
        setToolStatus('Handler import tidak tersedia untuk jenis data ini.');
      }
    } catch (err) {
      setToolStatus(err instanceof Error ? err.message : 'Gagal membaca file import.');
    } finally {
      setToolBusy(false);
    }
  };

  const handleDownloadJsonBackup = () => {
    if (!bundle) return;
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        app: 'RFD Retail — RFD Store',
        data: bundle,
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `backup-rfd-store-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setToolStatus('File backup JSON lengkap berhasil diunduh.');
  };

  const handleSaveBackupToFolder = async () => {
    if (!bundle) return;
    const w = window as unknown as { showDirectoryPicker?: (opts?: { mode?: string }) => Promise<{ name: string; getFileHandle: (name: string, opts: { create: boolean }) => Promise<{ createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }> }> }> };
    if (typeof w.showDirectoryPicker !== 'function') {
      setToolStatus('Browser ini belum mendukung File System Access API. Gunakan tombol Unduh Backup JSON.');
      return;
    }
    try {
      const dir = await w.showDirectoryPicker({ mode: 'readwrite' });
      const fileName = `backup-rfd-store-${new Date().toISOString().slice(0, 10)}.json`;
      const fh = await dir.getFileHandle(fileName, { create: true });
      const wr = await fh.createWritable();
      await wr.write(JSON.stringify({ exportedAt: new Date().toISOString(), data: bundle }, null, 2));
      await wr.close();
      setBackupFolderName(dir.name);
      setToolStatus(`Backup JSON tersimpan langsung ke folder "${dir.name}/${fileName}".`);
    } catch {
      setToolStatus('Penyimpanan ke folder dibatalkan atau izin tidak diberikan.');
    }
  };

  const handleRestoreJsonBackup = async (file: File) => {
    setToolBusy(true);
    setToolStatus('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { data?: Partial<StoreBundle> };
      const d = parsed.data;
      if (!d) {
        setToolStatus('Format JSON backup tidak valid.');
        return;
      }
      let restored = 0;
      if (onImportProducts && Array.isArray(d.products) && d.products.length > 0) {
        restored += await onImportProducts(
          d.products.map((p) => ({
            sku: p.sku,
            barcode: p.barcode || '',
            name: p.name,
            categoryId: p.categoryId || '',
            categoryName: p.categoryName || 'Umum',
            unitName: p.unitName || 'Pcs',
            purchasePrice: Number(p.purchasePrice) || 0,
            sellPrice: Number(p.sellPrice) || 0,
            wholesalePrice: Number(p.wholesalePrice) || 0,
            wholesaleMinQty: Number(p.wholesaleMinQty) || 0,
            stock: Number(p.stock) || 0,
            minStock: Number(p.minStock) || 0,
            branchId: p.branchId || activeBranchId || 'cab-1',
            rackLocation: p.rackLocation || '',
            isService: Boolean(p.isService),
            status: p.status === 'nonaktif' ? 'nonaktif' : 'aktif',
          })),
        );
      }
      if (onImportCustomers && Array.isArray(d.customers) && d.customers.length > 0) {
        restored += await onImportCustomers(
          d.customers.map((c) => ({
            code: c.code,
            name: c.name,
            phone: c.phone || '',
            address: c.address || '',
            memberType: c.memberType || 'umum',
            discountPercent: Number(c.discountPercent) || 0,
            points: Number(c.points) || 0,
            receivableBalance: Number(c.receivableBalance) || 0,
          })),
        );
      }
      if (onImportSuppliers && Array.isArray(d.suppliers) && d.suppliers.length > 0) {
        restored += await onImportSuppliers(
          d.suppliers.map((s) => ({
            code: s.code,
            name: s.name,
            phone: s.phone || '',
            address: s.address || '',
            payableBalance: Number(s.payableBalance) || 0,
          })),
        );
      }
      setToolStatus(`Restore JSON selesai (${restored} master barang/pelanggan/supplier dipulihkan).`);
    } catch (err) {
      setToolStatus(err instanceof Error ? err.message : 'Gagal memulihkan file JSON.');
    } finally {
      setToolBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Pengaturan General</h1>
        <p className="text-xs text-slate-500">Identitas toko, desain cetak, penomoran otomatis, import/export, backup &amp; panduan sistem</p>
      </div>
      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {[
          { k: 'setup', l: 'Setup Toko & Fitur' },
          { k: 'desain', l: 'Desain Nota & Faktur' },
          { k: 'display_customer', l: 'Display Customer' },
          { k: 'penomoran', l: 'Penomoran Otomatis' },
          { k: 'alat_data', l: 'Import / Export / Backup' },
          { k: 'tentang', l: 'Tentang Aplikasi' },
          { k: 'storage', l: 'Disk & Penyimpanan' },
          { k: 'reset', l: 'Reset & Restore' },
          { k: 'panduan', l: 'Panduan Pengguna' },
        ].map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => setTab(t.k as typeof tab)}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 ${tab === t.k ? 'border-[#126AB2] text-[#126AB2]' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {t.l}
          </button>
        ))}
      </div>

      {tab === 'setup' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onSave(form);
          }}
          className="bg-white border border-slate-200 rounded-xl p-5 max-w-2xl space-y-4 text-xs"
        >
          <div className="border border-slate-200 bg-slate-50/70 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-28 h-16 bg-white border border-slate-200 rounded-lg flex items-center justify-center p-2 shrink-0 overflow-hidden">
                  <img
                    src={activeLogoUrl}
                    alt={form.name || 'Logo Toko'}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-slate-900">Logo Toko Utama</div>
                  <div className="text-[11px] text-slate-500 leading-snug mt-0.5">
                    Otomatis dipakai di Struk Thermal, Watermark Struk, Faktur Penjualan, Laporan A4, Kartu Member, Display Customer &amp; POS.
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#126AB2] hover:bg-[#0E5590] text-white font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{logoBusy ? 'Mengunggah...' : 'Upload Logo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={logoBusy}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleUploadStoreLogo(f);
                    }}
                  />
                </label>
                {storeLogoMeta.isCustom && (
                  <button
                    type="button"
                    disabled={logoBusy}
                    onClick={() => void handleResetStoreLogo()}
                    className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold"
                  >
                    Reset Default
                  </button>
                )}
              </div>
            </div>
            <div className="text-[10.5px] text-slate-500">
              Format disarankan: PNG transparan / WEBP / JPG (maks 2 MB). Gambar otomatis dikompres agar sinkron cepat di Cloud.
            </div>
            {logoMsg && (
              <div className={`text-[11px] font-semibold px-3 py-1.5 rounded-lg border ${logoMsg.includes('Gagal') || logoMsg.includes('terlalu besar') ? 'bg-red-50 border-red-200 text-red-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700'}`}>
                {logoMsg}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-600">Nama Toko</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Nomor Telepon / WA</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg" />
            </div>
            <div className="sm:col-span-2">
              <label className="font-semibold text-slate-600">Tagline</label>
              <input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg" />
            </div>
            <div className="sm:col-span-2">
              <label className="font-semibold text-slate-600">Alamat Toko</label>
              <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg" />
            </div>
            <div className="sm:col-span-2">
              <label className="font-semibold text-slate-600">Footer Nota / Struk</label>
              <textarea rows={2} value={form.receiptFooter} onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })} className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Ukuran Kertas Struk</label>
              <select value={form.paperSize} onChange={(e) => setForm({ ...form, paperSize: e.target.value as '58mm' | '80mm' })} className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg bg-white">
                <option value="58mm">Thermal 58mm</option>
                <option value="80mm">Thermal 80mm</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-600">Metode HPP</label>
              <select value={hppMethod} onChange={(e) => setHppMethod(e.target.value as 'average' | 'fifo' | 'lifo')} className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg bg-white">
                <option value="average">Rata-rata (Average)</option>
                <option value="fifo">FIFO</option>
                <option value="lifo">LIFO</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-600">Nilai Belanja per 1 Poin (Rp)</label>
              <input type="number" value={form.pointsPerRupiah} onChange={(e) => setForm({ ...form, pointsPerRupiah: Number(e.target.value) })} className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="font-semibold text-slate-600">Tarif PPN (%)</label>
              <input type="number" value={form.taxRate} onChange={(e) => setForm({ ...form, taxRate: Number(e.target.value) })} className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg" />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
            <input type="checkbox" checked={form.taxEnabled} onChange={(e) => setForm({ ...form, taxEnabled: e.target.checked })} />
            Aktifkan PPN otomatis di Kasir POS
          </label>
          <div>
            <button type="submit" className="h-9 px-5 bg-[#126AB2] hover:bg-[#0E5590] text-white font-semibold rounded-lg">
              Simpan Pengaturan
            </button>
          </div>
        </form>
      )}

      {tab === 'desain' && printDesign && onSavePrintDesign && (
        <PrintDesignSettingsView store={store} initialDesign={printDesign} onSave={onSavePrintDesign} />
      )}

      {tab === 'display_customer' && customerDisplayConfig && onSaveCustomerDisplayConfig && (
        <CustomerDisplaySettingsView
          store={store}
          initialConfig={customerDisplayConfig}
          onSave={onSaveCustomerDisplayConfig}
        />
      )}

      {tab === 'penomoran' && (
        <form onSubmit={handleSaveNumbering} className="bg-white border border-slate-200 rounded-xl p-5 max-w-3xl space-y-4 text-xs">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <Hash className="w-4 h-4 text-[#126AB2]" /> Setting Penomoran Otomatis Transaksi &amp; Master
            </div>
            <button
              type="button"
              onClick={() => setNumCfg(DEFAULT_NUMBERING_CONFIG)}
              className="h-7 px-2.5 text-[11px] font-semibold border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Reset Standar
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {([
              ['po', 'Pesanan PO'],
              ['purchase', 'Pembelian'],
              ['purchase_return', 'Retur Beli'],
              ['so', 'Sales Order'],
              ['sale', 'Penjualan'],
              ['pos', 'Kasir POS'],
              ['sale_return', 'Retur Jual'],
              ['trade_in', 'Tukar Tambah'],
              ['assembly', 'Perakitan'],
              ['transfer', 'Mutasi Gudang'],
              ['opname', 'Stok Opname'],
              ['cash', 'Kas Masuk/Keluar'],
              ['customer', 'Pelanggan'],
              ['supplier', 'Supplier'],
              ['sales', 'Salesman'],
            ] as Array<[keyof NumberingConfig, string]>).map(([k, label]) => (
              <div key={k}>
                <label className="block font-semibold text-slate-600 mb-1">{label}</label>
                <input
                  value={String(numCfg[k])}
                  onChange={(e) => setNumCfg({ ...numCfg, [k]: e.target.value.toUpperCase().slice(0, 8) })}
                  className="w-full h-8 px-2.5 border border-slate-200 rounded-lg font-mono font-bold uppercase"
                />
                <div className="text-[10px] text-slate-400 font-mono mt-0.5">{formatAutoRefNo(String(numCfg[k]), 1, numCfg)}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label className="font-semibold text-slate-600">Jumlah Digit Nomor Urut</label>
              <select
                value={numCfg.digits}
                onChange={(e) => setNumCfg({ ...numCfg, digits: Number(e.target.value) })}
                className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg bg-white"
              >
                <option value={3}>3 Digit (001)</option>
                <option value={4}>4 Digit (0001)</option>
                <option value={5}>5 Digit (00001)</option>
                <option value={6}>6 Digit (000001)</option>
              </select>
            </div>
            <label className="inline-flex items-center gap-2 font-medium text-slate-700 pt-6 cursor-pointer">
              <input
                type="checkbox"
                checked={numCfg.includeDate}
                onChange={(e) => setNumCfg({ ...numCfg, includeDate: e.target.checked })}
              />
              Sertakan kode Tahun-Bulan (YYMM) pada nomor otomatis
            </label>
          </div>
          {numMsg && <div className="text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 font-semibold">{numMsg}</div>}
          <div>
            <button type="submit" disabled={numSaving || !onSaveModule} className="h-9 px-5 bg-[#126AB2] hover:bg-[#0E5590] text-white font-semibold rounded-lg disabled:opacity-50">
              {numSaving ? 'Menyimpan...' : 'Simpan Format Penomoran'}
            </button>
          </div>
        </form>
      )}

      {tab === 'alat_data' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Export Multi-Sheet &amp; Import Excel / CSV / iPos
            </div>
            <p className="text-slate-500">Ekspor seluruh tabel transaksi &amp; master sekaligus dalam 1 file `.xlsx`, atau impor massal barang, pelanggan, supplier, serta format iPos 3/4/5.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleExportMultiSheet} className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-semibold rounded-lg inline-flex items-center gap-1.5">
                <Download className="w-4 h-4" /> Export Excel Multi-Sheet (.xlsx)
              </button>
            </div>
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select value={importKind} onChange={(e) => setImportKind(e.target.value as typeof importKind)} className="h-9 px-2.5 border border-slate-200 rounded-lg bg-white font-semibold">
                  <option value="product">Import Master Barang (Excel/CSV)</option>
                  <option value="ipos_legacy">Import Legacy iPos 3 / 4 / 5</option>
                  <option value="customer">Import Data Pelanggan</option>
                  <option value="supplier">Import Data Supplier</option>
                </select>
                <button type="button" onClick={handleDownloadTemplate} className="h-9 px-3 border border-emerald-300 bg-emerald-50 text-emerald-700 font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 hover:bg-emerald-100">
                  <Download className="w-3.5 h-3.5" /> Unduh Template (.xlsx)
                </button>
              </div>
              <label className="flex items-center justify-center gap-2 h-10 px-4 border-2 border-dashed border-blue-300 bg-blue-50/60 hover:bg-blue-50 rounded-xl cursor-pointer font-semibold text-[#126AB2]">
                <Upload className="w-4 h-4" />
                <span>{toolBusy ? 'Memproses file...' : 'Pilih File Excel (.xlsx/.xls) atau CSV untuk Diimpor...'}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  disabled={toolBusy}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileImport(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <FolderDown className="w-4 h-4 text-[#126AB2]" /> Backup &amp; Restore Database JSON
            </div>
            <p className="text-slate-500">Cadangkan seluruh data Cloud Firestore Anda ke file JSON atau langsung simpan ke folder lokal di komputer Anda.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleDownloadJsonBackup} className="h-9 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg inline-flex items-center gap-1.5">
                <Download className="w-4 h-4" /> Unduh Backup JSON
              </button>
              <button type="button" onClick={() => void handleSaveBackupToFolder()} className="h-9 px-4 bg-white border border-slate-200 hover:bg-slate-50 font-semibold rounded-lg inline-flex items-center gap-1.5">
                <FolderDown className="w-4 h-4 text-[#126AB2]" /> Simpan ke Folder Lokal {backupFolderName ? `(${backupFolderName})` : ''}
              </button>
            </div>
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="font-semibold text-slate-700">Pulihkan Master dari File Backup JSON:</div>
              <label className="flex items-center justify-center gap-2 h-10 px-4 border-2 border-dashed border-amber-300 bg-amber-50/60 hover:bg-amber-50 rounded-xl cursor-pointer font-semibold text-amber-800">
                <Upload className="w-4 h-4" />
                <span>{toolBusy ? 'Memulihkan...' : 'Pilih File Backup (.json) untuk Restore...'}</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  disabled={toolBusy}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleRestoreJsonBackup(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
            </div>
            {toolStatus && (
              <div className="p-2.5 bg-blue-50 border border-blue-200 text-[#0D528C] rounded-lg font-semibold">
                {toolStatus}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'tentang' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 max-w-lg space-y-2 text-xs">
          <div className="flex items-center gap-3">
            <img src={activeLogoUrl} alt={store.name || 'RFD Store'} className="h-8 w-auto object-contain" />
            <span className="font-display text-lg font-extrabold text-[#126AB2]">
              RFD <span className="text-[#EC248C]">Retail</span>
            </span>
          </div>
          <p className="text-slate-600">Sistem Kasir POS, Inventaris Multi-Cabang, Perakitan, Konsinyasi, Pembukuan &amp; Back Office Retail berbasis cloud.</p>
          <div className="pt-2 border-t border-slate-100 space-y-1 text-slate-500">
            <div>Penyimpanan Data: Cloud Firestore</div>
            <div>Autentikasi: Akun Google Terverifikasi</div>
          </div>
        </div>
      )}

      {tab === 'storage' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 max-w-lg space-y-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <HardDrive className="w-4 h-4 text-[#126AB2]" /> Penggunaan Cloud Data
          </div>
          <div className="font-num text-2xl font-bold text-[#126AB2] tabular-nums">{formatNumber(totalDocs)} dokumen</div>
          <p className="text-slate-500">Seluruh data produk, transaksi, pelanggan, dan laporan tersinkronisasi aman di Cloud Firestore Anda.</p>
        </div>
      )}

      {tab === 'reset' && (
        <div className="space-y-4 max-w-2xl text-xs">
          {/* Permanent Database Lock Status */}
          <div className="bg-[#EDF5FC] border border-blue-200 rounded-xl p-4 space-y-1.5 text-slate-800">
            <div className="flex items-center gap-2 font-bold text-sm text-[#0D528C]">
              <Lock className="w-4 h-4 text-[#126AB2]" /> Fitur Reset &amp; Restore Dikunci
            </div>
            <p className="leading-relaxed">
              Seluruh riwayat transaksi keuangan &amp; audit (<strong>penjualan, pembelian, retur, hutang/piutang, mutasi stok, shift kasir, dan log aktivitas</strong>)
              kini <strong>terkunci permanen di database</strong> sehingga tidak dapat dihapus secara tidak sengaja.
              Penghapusan data master/operasional hanya dapat dilakukan oleh <strong>Owner</strong> menggunakan <strong>Kata Kunci / Kode Hapus Owner</strong>.
            </p>
          </div>

          {/* Step 1: Set up Owner Delete Keyword if not created yet */}
          {!parsedOwnerKey && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5 shadow-xs">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                <KeyRound className="w-4 h-4 text-[#126AB2]" /> Buat Kata Kunci / Kode Hapus Owner
              </div>
              <p className="text-slate-600">
                Belum ada kode keamanan Owner. Buat kata kunci rahasia (minimal 6 karakter) untuk mengunci akses Reset &amp; Hapus data master.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kata Kunci / Kode Baru</label>
                  <input
                    type="password"
                    value={ownerNewKey}
                    onChange={(e) => setOwnerNewKey(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ulangi Kata Kunci</label>
                  <input
                    type="password"
                    value={ownerNewKeyConfirm}
                    onChange={(e) => setOwnerNewKeyConfirm(e.target.value)}
                    placeholder="Ketik ulang kata kunci"
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Petunjuk (Opsional)</label>
                <input
                  type="text"
                  value={ownerKeyHint}
                  onChange={(e) => setOwnerKeyHint(e.target.value)}
                  placeholder="Contoh: Tanggal lahir / kode brankas"
                  className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                />
              </div>
              {ownerKeyErr && (
                <div className="text-[11.5px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {ownerKeyErr}
                </div>
              )}
              {ownerKeyMsg && (
                <div className="text-[11.5px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  {ownerKeyMsg}
                </div>
              )}
              <button
                type="button"
                disabled={ownerKeyBusy || !onSaveModule}
                onClick={async () => {
                  setOwnerKeyErr('');
                  setOwnerKeyMsg('');
                  const k = ownerNewKey.trim();
                  if (k.length < 6) {
                    setOwnerKeyErr('Kata kunci / kode minimal 6 karakter.');
                    return;
                  }
                  if (k !== ownerNewKeyConfirm.trim()) {
                    setOwnerKeyErr('Konfirmasi kata kunci tidak cocok.');
                    return;
                  }
                  if (!onSaveModule) return;
                  setOwnerKeyBusy(true);
                  try {
                    const salt = generateRandomSalt();
                    const hash = await sha256Hex(`${salt}:${k}`);
                    await onSaveModule(
                      {
                        module: 'app_settings',
                        code: OWNER_DELETE_KEY_CODE,
                        title: 'Kata Kunci Hapus Owner',
                        status: 'aktif',
                        amount: 0,
                        date: new Date().toISOString(),
                        note: 'Disimpan terenkripsi (SHA-256)',
                        payloadJson: JSON.stringify({ hash, salt, hint: ownerKeyHint.trim().slice(0, 60) }),
                      },
                      ownerKeyRec?.id,
                    );
                    setOwnerNewKey('');
                    setOwnerNewKeyConfirm('');
                    setOwnerKeyHint('');
                    setOwnerKeyMsg('Kata kunci Owner berhasil disimpan. Gunakan kata kunci ini saat perlu membuka akses hapus.');
                  } catch (err) {
                    setOwnerKeyErr(err instanceof Error ? err.message : 'Gagal menyimpan kata kunci.');
                  } finally {
                    setOwnerKeyBusy(false);
                  }
                }}
                className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] disabled:opacity-50 text-white font-bold rounded-lg"
              >
                {ownerKeyBusy ? 'Menyimpan...' : 'Simpan Kata Kunci Owner'}
              </button>
            </div>
          )}

          {/* Step 2: Locked Gate (when keyword exists and session is locked) */}
          {parsedOwnerKey && !ownerKeyUnlocked && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5 shadow-xs">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                <Lock className="w-4 h-4 text-[#126AB2]" /> Masukkan Kata Kunci / Kode Owner untuk Membuka
              </div>
              {parsedOwnerKey.hint && (
                <div className="text-[11px] text-slate-500">Petunjuk: {parsedOwnerKey.hint}</div>
              )}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="password"
                  value={ownerKeyInput}
                  onChange={(e) => setOwnerKeyInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void (async () => {
                        setOwnerKeyErr('');
                        setOwnerKeyMsg('');
                        const h = await sha256Hex(`${parsedOwnerKey.salt}:${ownerKeyInput.trim()}`);
                        if (h === parsedOwnerKey.hash) {
                          setOwnerKeyUnlocked(true);
                          setOwnerKeyInput('');
                        } else {
                          setOwnerKeyErr('Kata kunci / kode Owner salah. Akses tetap terkunci.');
                        }
                      })();
                    }
                  }}
                  placeholder="Masukkan kata kunci Owner"
                  className="flex-1 h-9 px-3 border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={async () => {
                    setOwnerKeyErr('');
                    setOwnerKeyMsg('');
                    const h = await sha256Hex(`${parsedOwnerKey.salt}:${ownerKeyInput.trim()}`);
                    if (h === parsedOwnerKey.hash) {
                      setOwnerKeyUnlocked(true);
                      setOwnerKeyInput('');
                    } else {
                      setOwnerKeyErr('Kata kunci / kode Owner salah. Akses tetap terkunci.');
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg whitespace-nowrap"
                >
                  <LockOpen className="w-3.5 h-3.5" /> Buka Akses Owner
                </button>
              </div>
              {ownerKeyErr && (
                <div className="text-[11.5px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {ownerKeyErr}
                </div>
              )}
              {ownerKeyMsg && (
                <div className="text-[11.5px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  {ownerKeyMsg}
                </div>
              )}
            </div>
          )}

          {/* Step 3: Unlocked Owner Panel */}
          {parsedOwnerKey && ownerKeyUnlocked && (
            <div className="bg-white border border-red-200 rounded-xl p-5 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div className="inline-flex items-center gap-2 font-bold text-amber-800 text-sm">
                  <ShieldAlert className="w-4 h-4 text-amber-600" /> Akses Owner Terbuka (Sementara)
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowChangeKeyForm((v) => !v);
                      setOwnerKeyErr('');
                      setOwnerKeyMsg('');
                    }}
                    className="h-8 px-3 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg font-semibold"
                  >
                    Ubah Kode Owner
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOwnerKeyUnlocked(false);
                      setResetConfirmText('');
                      setShowChangeKeyForm(false);
                    }}
                    className="inline-flex items-center gap-1 h-8 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold"
                  >
                    <Lock className="w-3.5 h-3.5" /> Kunci Kembali
                  </button>
                </div>
              </div>

              {showChangeKeyForm && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="font-bold text-slate-800">Ubah Kata Kunci / Kode Hapus Owner</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="password"
                      value={ownerOldKeyForChange}
                      onChange={(e) => setOwnerOldKeyForChange(e.target.value)}
                      placeholder="Kode lama"
                      className="h-9 px-3 bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="password"
                      value={ownerNewKey}
                      onChange={(e) => setOwnerNewKey(e.target.value)}
                      placeholder="Kode baru (min 6)"
                      className="h-9 px-3 bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="password"
                      value={ownerNewKeyConfirm}
                      onChange={(e) => setOwnerNewKeyConfirm(e.target.value)}
                      placeholder="Ulangi kode baru"
                      className="h-9 px-3 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={ownerKeyBusy || !onSaveModule}
                    onClick={async () => {
                      setOwnerKeyErr('');
                      setOwnerKeyMsg('');
                      const oldHash = await sha256Hex(`${parsedOwnerKey.salt}:${ownerOldKeyForChange.trim()}`);
                      if (oldHash !== parsedOwnerKey.hash) {
                        setOwnerKeyErr('Kode lama tidak cocok.');
                        return;
                      }
                      const next = ownerNewKey.trim();
                      if (next.length < 6) {
                        setOwnerKeyErr('Kode baru minimal 6 karakter.');
                        return;
                      }
                      if (next !== ownerNewKeyConfirm.trim()) {
                        setOwnerKeyErr('Konfirmasi kode baru tidak cocok.');
                        return;
                      }
                      if (!onSaveModule) return;
                      setOwnerKeyBusy(true);
                      try {
                        const salt = generateRandomSalt();
                        const hash = await sha256Hex(`${salt}:${next}`);
                        await onSaveModule(
                          {
                            module: 'app_settings',
                            code: OWNER_DELETE_KEY_CODE,
                            title: 'Kata Kunci Hapus Owner',
                            status: 'aktif',
                            amount: 0,
                            date: new Date().toISOString(),
                            note: 'Disimpan terenkripsi (SHA-256)',
                            payloadJson: JSON.stringify({ hash, salt, hint: parsedOwnerKey.hint }),
                          },
                          ownerKeyRec?.id,
                        );
                        setOwnerOldKeyForChange('');
                        setOwnerNewKey('');
                        setOwnerNewKeyConfirm('');
                        setShowChangeKeyForm(false);
                        setOwnerKeyMsg('Kata kunci Owner berhasil diperbarui.');
                      } finally {
                        setOwnerKeyBusy(false);
                      }
                    }}
                    className="h-8 px-3.5 bg-[#126AB2] text-white font-bold rounded-lg"
                  >
                    Simpan Kode Baru
                  </button>
                  {ownerKeyErr && <div className="text-[11px] font-semibold text-red-700">{ownerKeyErr}</div>}
                </div>
              )}

              {ownerKeyMsg && (
                <div className="text-[11.5px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  {ownerKeyMsg}
                </div>
              )}

              <div className="space-y-1">
                <div className="font-bold text-red-700 text-sm">Kosongkan Data Master &amp; Operasional (Khusus Owner)</div>
                <p className="text-slate-600">
                  Menghapus barang, kategori, satuan, pelanggan, supplier, sales, PO, transfer cabang, absensi, arus kas, dan catatan modul.
                  Riwayat transaksi keuangan (penjualan, pembelian, retur, hutang/piutang, mutasi stok, shift, log aktivitas) <strong>tetap terkunci aman</strong>.
                </p>
              </div>

              {bundle && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div className="text-[10.5px] text-slate-500">Barang</div>
                    <div className="font-num font-bold text-slate-900 text-sm">{bundle.products.length}</div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div className="text-[10.5px] text-slate-500">Pelanggan / Supp</div>
                    <div className="font-num font-bold text-slate-900 text-sm">
                      {bundle.customers.length + bundle.suppliers.length}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div className="text-[10.5px] text-slate-500">Transaksi (Terkunci)</div>
                    <div className="font-num font-bold text-[#126AB2] text-sm">
                      {bundle.sales.length + bundle.purchases.length}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div className="text-[10.5px] text-slate-500">Total Dokumen</div>
                    <div className="font-num font-bold text-slate-900 text-sm">{totalDocs}</div>
                  </div>
                </div>
              )}

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-slate-600 cursor-not-allowed">
                  <input
                    type="checkbox"
                    checked={true}
                    disabled
                    className="rounded border-slate-300 text-[#126AB2]"
                  />
                  <span>Selalu pertahankan Logo Toko, Kode Owner, Desain Struk/Faktur, Printer, Poin &amp; Display Customer</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={resetKeepBranches}
                    onChange={(e) => setResetKeepBranches(e.target.checked)}
                    className="rounded border-slate-300 text-[#126AB2]"
                  />
                  <span>Pertahankan Daftar Cabang Toko</span>
                </label>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-200">
                <label className="block font-semibold text-slate-800">
                  Ketik <span className="font-mono text-red-700 bg-red-50 px-1.5 py-0.5 rounded">HAPUS SEMUA</span> untuk konfirmasi akhir:
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={resetConfirmText}
                    onChange={(e) => setResetConfirmText(e.target.value)}
                    placeholder="Ketik HAPUS SEMUA"
                    disabled={resetBusy}
                    className="flex-1 h-9 px-3 border border-slate-300 rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-red-400"
                  />
                  <button
                    type="button"
                    disabled={resetBusy || resetConfirmText.trim().toUpperCase() !== 'HAPUS SEMUA' || !onClearAllData}
                    onClick={async () => {
                      if (!onClearAllData) return;
                      setResetBusy(true);
                      setResetErrorMsg('');
                      setResetResultMsg('');
                      setResetProgress('Memulai penghapusan data master...');
                      try {
                        const res = await onClearAllData(
                          { keepSettings: true, keepBranches: resetKeepBranches },
                          (label, step, total) => setResetProgress(`${label} (${step}/${total})`),
                        );
                        setResetConfirmText('');
                        setResetProgress('');
                        setOwnerKeyUnlocked(false);
                        setResetResultMsg(
                          `Berhasil mengosongkan ${res.deletedCount} data master/operasional. Riwayat transaksi keuangan tetap aman & akses dikunci kembali.`,
                        );
                      } catch (err) {
                        setResetProgress('');
                        setResetErrorMsg(err instanceof Error ? err.message : 'Gagal mengosongkan data.');
                      } finally {
                        setResetBusy(false);
                      }
                    }}
                    className="h-9 px-4 bg-red-600 hover:bg-red-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold rounded-lg whitespace-nowrap"
                  >
                    {resetBusy ? 'Menghapus...' : 'Kosongkan Data Master'}
                  </button>
                </div>
              </div>

              {resetProgress && (
                <div className="text-[11.5px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                  {resetProgress}
                </div>
              )}
              {resetResultMsg && (
                <div className="text-[11.5px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  {resetResultMsg}
                </div>
              )}
              {resetErrorMsg && (
                <div className="text-[11.5px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {resetErrorMsg}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'panduan' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs max-w-5xl">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                <BookOpen className="w-4 h-4 text-[#126AB2]" /> Buku Panduan Lengkap {store.name || 'RFD Retail'} (PDF A4)
              </div>
              <p className="text-[11.5px] text-slate-500 mt-0.5">
                Cover resmi, Daftar Isi bernomor halaman otomatis, 7 bab lengkap per menu &amp; sub-menu, 7 diagram &amp; contoh cetak nyata, plus lampiran harian.
              </p>
            </div>
            <button
              type="button"
              disabled={manualBusy}
              onClick={async () => {
                setManualBusy(true);
                setManualError('');
                try {
                  await generateUserManualPdf(store.name || 'RFD Store');
                } catch (err) {
                  setManualError(err instanceof Error ? err.message : 'Gagal menyusun file PDF panduan.');
                } finally {
                  setManualBusy(false);
                }
              }}
              className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] disabled:opacity-60 text-white font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 shadow-sm shrink-0 cursor-pointer"
            >
              {manualBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {manualBusy ? 'Menyusun PDF...' : 'Download Buku Panduan (PDF)'}
            </button>
          </div>

          {manualError && (
            <div className="text-[11.5px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {manualError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {MANUAL_CHAPTERS.map((ch) => {
              const subCount = ch.subgroups.reduce((acc, sg) => acc + sg.items.length, 0);
              const imgCount = (ch.diagram ? 1 : 0) + (ch.secondaryDiagram ? 1 : 0);
              return (
                <div key={ch.number} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#0B4575] text-white">{ch.number}</span>
                      <span className="text-[10px] font-semibold text-slate-500">
                        {subCount} topik{imgCount > 0 ? ` · ${imgCount} gambar` : ''}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900 mt-1.5">{ch.title}</div>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{ch.subtitle}</p>
                  </div>
                </div>
              );
            })}
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-col justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-600 text-white">LAMPIRAN</span>
                <div className="font-bold text-amber-950 mt-1.5">Checklist, Pintasan &amp; Tips Teknis</div>
                <p className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
                  Checklist buka-tutup toko, pintasan keyboard kasir (Ctrl+K, F2, F4, F8/F9), info PWA, offline-first &amp; hosting.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 2. NOTIFIKASI WA (Video 09:40)
 * ===================================================================== */
export function NotifikasiWaView() {
  const [tplNota, setTplNota] = useState(true);
  const [tplPiutang, setTplPiutang] = useState(true);
  const [tplServis, setTplServis] = useState(false);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Notifikasi WhatsApp</h1>
        <p className="text-xs text-slate-500">Pengaturan kirim struk otomatis, pengingat jatuh tempo & status servis via WA</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-bold text-[#126AB2]">LANGKAH 1</div>
          <div className="font-bold text-slate-900 mt-1">Mode Kirim Langsung</div>
          <p className="text-slate-500 mt-1">Saat ini tombol kirim struk WA di modal nota menggunakan tautan langsung WhatsApp Web/App tanpa biaya gateway.</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-bold text-[#126AB2]">LANGKAH 2</div>
          <div className="font-bold text-slate-900 mt-1">Gateway Otomatis (Opsional)</div>
          <p className="text-slate-500 mt-1">Anda dapat menghubungkan layanan WA API pihak ketiga untuk pengiriman pesan otomatis tanpa klik manual.</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-bold text-[#126AB2]">LANGKAH 3</div>
          <div className="font-bold text-slate-900 mt-1">Template Pesan Aktif</div>
          <div className="mt-2 space-y-2">
            <label className="flex items-center justify-between cursor-pointer">
              <span>Struk Penjualan</span>
              <input type="checkbox" checked={tplNota} onChange={(e) => setTplNota(e.target.checked)} />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Pengingat Piutang</span>
              <input type="checkbox" checked={tplPiutang} onChange={(e) => setTplPiutang(e.target.checked)} />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>Servis Siap Diambil</span>
              <input type="checkbox" checked={tplServis} onChange={(e) => setTplServis(e.target.checked)} />
            </label>
          </div>
        </div>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs flex items-center gap-3">
        <MessageCircle className="w-5 h-5 text-emerald-600 shrink-0" />
        <span className="text-slate-600">Semua struk penjualan sudah mendukung tombol <strong>Kirim WhatsApp</strong> langsung dari Riwayat Penjualan maupun selesai transaksi Kasir.</span>
      </div>
    </div>
  );
}

/* =====================================================================
 * 3. PORTAL AFFILIASI (Video 09:46)
 * ===================================================================== */
export function PortalAffiliasiView({ store }: { store: StoreProfile }) {
  const [copied, setCopied] = useState(false);
  const [referrals, setReferrals] = useState(5);
  const refCode = `RFD-${(store?.name || 'STORE').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6) || 'STORE'}`;
  const estCommission = referrals * 150000;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Portal Affiliasi</h1>
        <p className="text-xs text-slate-500">Bagikan kode referral Anda dan hitung potensi komisi kemitraan</p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Share2 className="w-4 h-4 text-[#126AB2]" /> Kode Referral Anda
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-11 px-4 bg-[#EDF5FC] border border-[#126AB2]/20 rounded-lg flex items-center font-num text-base font-extrabold tracking-widest text-[#126AB2]">
              {refCode}
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(refCode);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="h-11 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white rounded-lg font-semibold inline-flex items-center gap-1.5"
            >
              {copied ? <Check className="w-4 h-4 text-[#FDD604]" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Disalin' : 'Salin'}
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <div className="font-bold text-slate-900">Simulasi Komisi Referral</div>
          <label className="block text-slate-600">
            Jumlah toko diajak bergabung: <strong>{referrals} toko</strong>
            <input type="range" min={1} max={50} value={referrals} onChange={(e) => setReferrals(Number(e.target.value))} className="w-full mt-2 accent-[#126AB2]" />
          </label>
          <div className="p-3 bg-[#EDF5FC] border border-[#126AB2]/20 rounded-lg flex items-center justify-between">
            <span className="font-semibold text-[#0D528C]">Estimasi Komisi (Rp 150.000/toko)</span>
            <span className="font-num text-base font-bold text-[#126AB2] tabular-nums">{formatRupiah(estCommission)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =====================================================================
 * 4. PENGATURAN UMUM (8 Sub-Tab dari Aplikasi 2)
 * ===================================================================== */
import {
  DEFAULT_BARCODE_CIPHER_MAP,
  DEFAULT_GENERAL_OPTIONS,
  encodePriceWithMap,
  loadGeneralOptions,
  type GeneralOptionsConfig,
} from '../lib/pointAndGeneralConfig';

export function PengaturanUmumView({
  customers = [],
  units = [],
  moduleRecords = [],
  onSaveModule,
  onClose,
}: {
  customers?: Customer[];
  units?: Array<{ id: string; name: string; shortName: string }>;
  moduleRecords?: ModuleRecord[];
  onSaveModule: SaveModuleFn;
  onClose?: () => void;
}) {
  type UmumTab =
    | 'profil'
    | 'transaksi1'
    | 'transaksi2'
    | 'penjualan'
    | 'desimal'
    | 'login_db'
    | 'background'
    | 'timbangan';

  const [subTab, setSubTab] = useState<UmumTab>('profil');
  const loaded = loadGeneralOptions(moduleRecords);
  const [opt, setOpt] = useState<GeneralOptionsConfig>(loaded.config);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    setOpt(loadGeneralOptions(moduleRecords).config);
  }, [loaded.recordId]);

  const handleUploadBg = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 900;
        const scale = Math.min(1, maxW / img.width);
        const w = Math.max(160, Math.round(img.width * scale));
        const h = Math.max(100, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const url = canvas.toDataURL('image/jpeg', 0.68);
          setOpt((prev) => ({ ...prev, backgroundStyle: 'image', backgroundImageDataUrl: url }));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    try {
      await onSaveModule(
        {
          module: 'app_settings',
          code: 'GENERAL_OPTIONS',
          title: 'Pengaturan Umum Sistem Retail',
          status: 'aktif',
          amount: opt.defaultDueDays || 0,
          date: new Date().toISOString(),
          payloadJson: JSON.stringify(opt),
        },
        loaded.recordId,
      );
      setStatusMsg('Pengaturan Umum berhasil disimpan.');
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ k: UmumTab; l: string }> = [
    { k: 'profil', l: 'Profil & HPP' },
    { k: 'transaksi1', l: 'Transaksi 1' },
    { k: 'transaksi2', l: 'Transaksi 2 & Sandi' },
    { k: 'penjualan', l: 'Penjualan & Pembulatan' },
    { k: 'desimal', l: 'Desimal Digit' },
    { k: 'login_db', l: 'Login & Database' },
    { k: 'background', l: 'Background' },
    { k: 'timbangan', l: 'Opsi Timbangan' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Pengaturan Umum</h1>
          <p className="text-xs text-slate-500">
            Konfigurasi menyeluruh sistem transaksi, sandi harga barcode, level harga jual, desimal digit, timbangan &amp; tampilan
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpt(DEFAULT_GENERAL_OPTIONS)}
          className="h-8 px-3 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg text-xs font-semibold text-slate-600"
        >
          Reset Default
        </button>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {tabs.map((t) => (
          <button
            key={t.k}
            type="button"
            onClick={() => setSubTab(t.k)}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors ${
              subTab === t.k ? 'border-[#126AB2] text-[#126AB2]' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.l}
          </button>
        ))}
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-5 space-y-5 text-xs">
        {subTab === 'profil' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl">
            <div className="space-y-3">
              <div className="font-bold text-slate-800">Sinkronisasi Identitas Cabang / Kantor</div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={opt.bindOfficeCompanyName}
                  onChange={(e) => setOpt({ ...opt, bindOfficeCompanyName: e.target.checked })}
                />
                <span>Kunci nama perusahaan utama pada header laporan</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={opt.bindOfficeAddress}
                  onChange={(e) => setOpt({ ...opt, bindOfficeAddress: e.target.checked })}
                />
                <span>Kunci alamat kantor utama pada cetakan faktur</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={opt.useDeptInventoryAccount}
                  onChange={(e) => setOpt({ ...opt, useDeptInventoryAccount: e.target.checked })}
                />
                <span>Gunakan perkiraan persediaan terpisah per Departemen/Gudang</span>
              </label>
            </div>
            <div className="space-y-3">
              <div className="font-bold text-slate-800">Metode Penilaian HPP (Persediaan)</div>
              <select
                value={opt.hppMethod}
                onChange={(e) => setOpt({ ...opt, hppMethod: e.target.value as GeneralOptionsConfig['hppMethod'] })}
                className="w-full h-9 px-3 border border-slate-200 rounded-lg bg-white font-semibold"
              >
                <option value="average">Average (Rata-Rata Tertimbang)</option>
                <option value="fifo">FIFO (First In First Out)</option>
                <option value="lifo">LIFO (Last In First Out)</option>
              </select>
              <p className="text-[11px] text-slate-500">
                Disarankan menggunakan metode Rata-Rata (Average) untuk toko retail dan minimarket.
              </p>
            </div>
          </div>
        )}

        {subTab === 'transaksi1' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <div className="font-bold text-[#126AB2] border-b border-slate-100 pb-1.5">Tampilan Kolom &amp; Validasi Item</div>
              {[
                ['Tampil Gambar Item pada Transaksi', 'showItemImageOnTx'],
                ['Konfirmasi jika Harga Jual di bawah HPP', 'confirmBelowHpp'],
                ['Tampilkan Kolom Merek', 'showBrandColumn'],
                ['Tampilkan Kolom Keterangan/Info', 'showInfoColumn'],
                ['Tampilkan Kolom Jenis / Kategori', 'showCategoryColumn'],
                ['Tampilkan Kolom Tanggal Kadaluarsa', 'showExpiredColumn'],
                ['Tampilkan Kolom Qty Retur', 'showReturnQtyColumn'],
                ['Otomatis tampil Sales sesuai Pelanggan', 'autoShowSalesOnCustomer'],
                ['Tampil informasi ubah potongan Pembelian', 'showPurchaseDiscountInfo'],
              ].map(([lbl, key]) => (
                <label key={key} className="flex items-center justify-between py-0.5 cursor-pointer">
                  <span>{lbl}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(opt[key as keyof GeneralOptionsConfig])}
                    onChange={(e) => setOpt({ ...opt, [key]: e.target.checked })}
                  />
                </label>
              ))}
              <div className="grid grid-cols-[1fr_110px] items-center gap-2 pt-1">
                <span>Batas Minimum Profit / Margin (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={opt.minProfitPct}
                  onChange={(e) => setOpt({ ...opt, minProfitPct: Number(e.target.value) || 0 })}
                  className="h-8 px-2.5 border border-slate-200 rounded-lg text-right font-num"
                />
              </div>
              <div className="grid grid-cols-[1fr_170px] items-center gap-2">
                <span>Pelanggan Default Kasir POS</span>
                <select
                  value={opt.defaultCashCustomerId}
                  onChange={(e) => setOpt({ ...opt, defaultCashCustomerId: e.target.value })}
                  className="h-8 px-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">Pelanggan Umum</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-[1fr_170px] items-center gap-2">
                <span>Pelanggan Default Penjualan Back Office</span>
                <select
                  value={opt.defaultBackOfficeCustomerId}
                  onChange={(e) => setOpt({ ...opt, defaultBackOfficeCustomerId: e.target.value })}
                  className="h-8 px-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">-- Pilih --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-3">
              <div className="font-bold text-[#126AB2] border-b border-slate-100 pb-1.5">Aturan Pajak, Stok &amp; Jatuh Tempo</div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-600">Cara Pilih Pelanggan</label>
                  <select
                    value={opt.customerPickMode}
                    onChange={(e) => setOpt({ ...opt, customerPickMode: e.target.value as 'kode' | 'nama' })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="nama">Pilih dengan Nama</option>
                    <option value="kode">Pilih dengan Kode</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Pajak Include Pembelian</label>
                  <select
                    value={opt.purchaseIncludeTaxMode}
                    onChange={(e) => setOpt({ ...opt, purchaseIncludeTaxMode: e.target.value as GeneralOptionsConfig['purchaseIncludeTaxMode'] })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="ppn_masukan">Pajak Menjadi PPN Masukan</option>
                    <option value="include_hpp">Masuk Nilai Persediaan (HPP)</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Opsi Biaya pada Transaksi</label>
                  <select
                    value={opt.txFeeMode}
                    onChange={(e) => setOpt({ ...opt, txFeeMode: e.target.value as 'include' | 'terpisah' })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="include">Ditambah dengan Total</option>
                    <option value="terpisah">Tidak ditambah dengan Total</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Mode Pajak Default</label>
                  <select
                    value={opt.defaultTaxMode}
                    onChange={(e) => setOpt({ ...opt, defaultTaxMode: e.target.value as 'include' | 'exclude' | 'non' })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="include">Include Pajak</option>
                    <option value="exclude">Exclude Pajak</option>
                    <option value="non">Non Pajak</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Jumlah Hari Jatuh Tempo Default</label>
                  <input
                    type="number"
                    min={0}
                    value={opt.defaultDueDays}
                    onChange={(e) => setOpt({ ...opt, defaultDueDays: Number(e.target.value) || 0 })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg text-right font-num"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Label Jenis Pajak</label>
                  <input
                    value={opt.taxTypeLabel}
                    onChange={(e) => setOpt({ ...opt, taxTypeLabel: e.target.value })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="pt-1 space-y-1.5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={opt.checkMinStock} onChange={(e) => setOpt({ ...opt, checkMinStock: e.target.checked })} />
                  <span>Peringatan jika mencapai Stok Minimum</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={opt.checkOutOfStock} onChange={(e) => setOpt({ ...opt, checkOutOfStock: e.target.checked })} />
                  <span>Cek Stok Habis saat pilih item pada transaksi penjualan</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={opt.allowZeroQty} onChange={(e) => setOpt({ ...opt, allowZeroQty: e.target.checked })} />
                  <span>Transaksi boleh menginput jumlah angka nol (0)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={opt.confirmChangeCustomer} onChange={(e) => setOpt({ ...opt, confirmChangeCustomer: e.target.checked })} />
                  <span>Tampil konfirmasi saat ganti pelanggan di penjualan</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {subTab === 'transaksi2' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="font-bold text-[#126AB2] border-b border-slate-100 pb-1.5">Grid Pencarian &amp; Transaksi</div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-600">Font Tabel / Grid</label>
                  <input
                    value={opt.gridFontFamily}
                    onChange={(e) => setOpt({ ...opt, gridFontFamily: e.target.value })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Penyesuaian Harga</label>
                  <select
                    value={opt.priceAdjustMode}
                    onChange={(e) => setOpt({ ...opt, priceAdjustMode: e.target.value as 'Manual' | 'Otomatis' })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Manual">Manual</option>
                    <option value="Otomatis">Otomatis</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Ukuran Font Grid Transaksi</label>
                  <input
                    type="number"
                    min={9}
                    max={18}
                    value={opt.txGridFontSize}
                    onChange={(e) => setOpt({ ...opt, txGridFontSize: Number(e.target.value) || 11 })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Ukuran Font Pencarian</label>
                  <input
                    type="number"
                    min={9}
                    max={18}
                    value={opt.searchGridFontSize}
                    onChange={(e) => setOpt({ ...opt, searchGridFontSize: Number(e.target.value) || 11 })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Maksimal Baris Pencarian</label>
                  <input
                    type="number"
                    min={20}
                    max={1000}
                    value={opt.maxSearchRows}
                    onChange={(e) => setOpt({ ...opt, maxSearchRows: Number(e.target.value) || 100 })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Lebar Kolom Nama (px)</label>
                  <input
                    type="number"
                    min={120}
                    max={500}
                    value={opt.searchNameColWidth}
                    onChange={(e) => setOpt({ ...opt, searchNameColWidth: Number(e.target.value) || 220 })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={opt.maximizedSearchGrid} onChange={(e) => setOpt({ ...opt, maximizedSearchGrid: e.target.checked })} />
                <span>Perlebar modal pencarian item secara otomatis</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={opt.warnAfterYearClose} onChange={(e) => setOpt({ ...opt, warnAfterYearClose: e.target.checked })} />
                <span>Peringatkan jika mengedit transaksi setelah Tutup Tahun</span>
              </label>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                <span className="font-bold text-[#126AB2]">Sandi Harga Barcode (0–9)</span>
                <button
                  type="button"
                  onClick={() => setOpt({ ...opt, barcodeCipherMap: { ...DEFAULT_BARCODE_CIPHER_MAP } })}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-900"
                >
                  Reset Sandi
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Digunakan pada fitur <strong>Aktif Sandi Harga Pokok / Jual</strong> di menu Cetak Barcode untuk menyamarkan angka harga modal di label rak/barang.
              </p>
              <div className="grid grid-cols-5 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((digit) => (
                  <label key={digit} className="block text-center">
                    <span className="block text-[10.5px] font-mono text-slate-500 mb-0.5">{digit}</span>
                    <input
                      maxLength={2}
                      value={opt.barcodeCipherMap[digit] || ''}
                      onChange={(e) =>
                        setOpt({
                          ...opt,
                          barcodeCipherMap: { ...opt.barcodeCipherMap, [digit]: e.target.value.toUpperCase() },
                        })
                      }
                      className="w-full h-8 text-center border border-slate-300 rounded-lg font-mono font-bold bg-white uppercase"
                    />
                  </label>
                ))}
              </div>
              <div className="text-[11px] text-slate-600 font-mono">
                Contoh: Rp 15.000 → <strong>{encodePriceWithMap(15000, opt.barcodeCipherMap)}</strong>
              </div>
            </div>
          </div>
        )}

        {subTab === 'penjualan' && (
          <div className="max-w-xl space-y-3">
            <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={opt.sellPriceFromSettings}
                onChange={(e) => setOpt({ ...opt, sellPriceFromSettings: e.target.checked })}
              />
              <span>Pengaturan Harga Jual Mengikuti Pengaturan Ini</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                ['Harga pada Pesanan Jual (SO)', 'soPriceLevel'],
                ['Harga pada Penjualan', 'salePriceLevel'],
                ['Harga pada Kasir POS', 'posPriceLevel'],
              ].map(([lbl, key]) => (
                <div key={key}>
                  <label className="font-semibold text-slate-600">{lbl}</label>
                  <select
                    value={String(opt[key as keyof GeneralOptionsConfig] || 'Satu Harga')}
                    onChange={(e) => setOpt({ ...opt, [key]: e.target.value })}
                    className="mt-1 w-full h-8 px-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Satu Harga">Satu Harga</option>
                    <option value="Berdasarkan Level Harga">Berdasarkan Level Harga</option>
                    <option value="Berdasarkan Jumlah">Berdasarkan Jumlah</option>
                    <option value="Berdasarkan Grup Pelanggan">Berdasarkan Grup Pelanggan</option>
                  </select>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={opt.enableRounding}
                  onChange={(e) => setOpt({ ...opt, enableRounding: e.target.checked })}
                />
                <span>Aktifkan Pembulatan Total Akhir pada Kasir dan Penjualan</span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-600">Pecahan Terkecil</label>
                  <select
                    value={opt.roundingDenomMode}
                    onChange={(e) => setOpt({ ...opt, roundingDenomMode: e.target.value as GeneralOptionsConfig['roundingDenomMode'] })}
                    className="mt-1 w-full h-8 px-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Custom">Custom</option>
                    <option value="100">Rp 100</option>
                    <option value="500">Rp 500</option>
                    <option value="1000">Rp 1.000</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Isi Pecahan Custom (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={opt.roundingStep}
                    onChange={(e) => setOpt({ ...opt, roundingStep: Number(e.target.value) || 0 })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg text-right font-num"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {subTab === 'desimal' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl">
            <div className="space-y-2.5">
              <div className="font-bold text-[#126AB2] border-b border-slate-100 pb-1.5">Ketelitian Digit Desimal</div>
              {[
                ['Digit Desimal Perhitungan', 'calcDecimalDigits'],
                ['Digit Desimal Laporan', 'reportDecimalDigits'],
                ['Digit Desimal Harga', 'priceDecimalDigits'],
                ['Digit Desimal Jumlah / Qty', 'qtyDecimalDigits'],
                ['Digit Desimal Potongan / Diskon', 'discountDecimalDigits'],
              ].map(([lbl, key]) => (
                <div key={key} className="grid grid-cols-[1fr_90px] items-center gap-2">
                  <span>{lbl}</span>
                  <input
                    type="number"
                    min={0}
                    max={4}
                    value={Number(opt[key as keyof GeneralOptionsConfig]) || 0}
                    onChange={(e) => setOpt({ ...opt, [key]: Math.max(0, Math.min(4, Number(e.target.value) || 0)) })}
                    className="h-8 px-2.5 border border-slate-200 rounded-lg text-right font-num font-bold"
                  />
                </div>
              ))}
            </div>
            <div className="space-y-3">
              <div className="font-bold text-[#126AB2] border-b border-slate-100 pb-1.5">Pemisah Ribuan &amp; Desimal</div>
              <div>
                <label className="font-semibold text-slate-600">Pemisah Ribuan</label>
                <select
                  value={opt.thousandSeparator}
                  onChange={(e) => setOpt({ ...opt, thousandSeparator: e.target.value as '.' | ',' })}
                  className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white font-mono"
                >
                  <option value=".">Titik (.) — Contoh: 100.000</option>
                  <option value=",">Koma (,) — Contoh: 100,000</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Pemisah Desimal</label>
                <select
                  value={opt.decimalSeparator}
                  onChange={(e) => setOpt({ ...opt, decimalSeparator: e.target.value as ',' | '.' })}
                  className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white font-mono"
                >
                  <option value=",">Koma (,) — Contoh: 100.000,50</option>
                  <option value=".">Titik (.) — Contoh: 100,000.50</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {subTab === 'login_db' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl">
            <div className="space-y-2.5">
              <div className="font-bold text-[#126AB2] border-b border-slate-100 pb-1.5">Opsi Login &amp; Pengingat</div>
              {[
                ['Wajib masukkan Password saat Login Operator', 'loginRequirePassword'],
                ['Buka modul terakhir otomatis setelah login', 'autoOpenLastModule'],
                ['Aktifkan Desain Laporan A4 Formal', 'enableReportDesign'],
                ['Tampil Pengingat Hutang & Piutang Jatuh Tempo', 'showDebtReceivableReminder'],
                ['Tampil Pembaruan & Tips Sistem', 'showNewsUpdate'],
                ['Aktifkan Sinyal Laci Kasir (Cash Drawer)', 'enableCashDrawerMode'],
                ['Tampil Pengingat Stok Minimum saat Login', 'showMinStockReminder'],
              ].map(([lbl, key]) => (
                <label key={key} className="flex items-center justify-between py-0.5 cursor-pointer">
                  <span>{lbl}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(opt[key as keyof GeneralOptionsConfig])}
                    onChange={(e) => setOpt({ ...opt, [key]: e.target.checked })}
                  />
                </label>
              ))}
            </div>
            <div className="space-y-3">
              <div className="font-bold text-[#126AB2] border-b border-slate-100 pb-1.5">Tampilan Form &amp; Pengurutan Item</div>
              <div>
                <label className="font-semibold text-slate-600">Ukuran Form Input Barang</label>
                <select
                  value={opt.itemFormMode}
                  onChange={(e) => setOpt({ ...opt, itemFormMode: e.target.value as GeneralOptionsConfig['itemFormMode'] })}
                  className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Kecil">Kecil / Ringkas</option>
                  <option value="Sedang">Sedang (Standar)</option>
                  <option value="Besar">Besar / Lengkap</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Urutan Default Daftar Item</label>
                <select
                  value={opt.itemSortMode}
                  onChange={(e) => setOpt({ ...opt, itemSortMode: e.target.value as GeneralOptionsConfig['itemSortMode'] })}
                  className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Kode Item">Kode Item</option>
                  <option value="Nama Item">Nama Item</option>
                  <option value="Jenis">Jenis / Kategori</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {subTab === 'background' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-2xl items-center">
            <div className="space-y-3">
              <div className="font-bold text-[#126AB2]">Gambar Latar Workspace</div>
              <p className="text-slate-600 leading-relaxed">
                Pilih gambar latar khusus toko atau kembalikan ke gradien biru/putih standar RFD Retail. Gambar dikompresi otomatis agar ringan.
              </p>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#126AB2] text-white rounded-lg font-semibold cursor-pointer hover:bg-[#0E5590]">
                  <Upload className="w-3.5 h-3.5" /> Pilih Gambar...
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadBg(f);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setOpt({ ...opt, backgroundStyle: 'solid', backgroundImageDataUrl: '' })}
                  className="h-9 px-3.5 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg font-semibold text-rose-600"
                >
                  Bersihkan Background
                </button>
              </div>
            </div>
            <div className="h-40 rounded-xl border border-slate-200 overflow-hidden bg-gradient-to-br from-[#126AB2] to-[#0B4575] flex items-center justify-center">
              {opt.backgroundImageDataUrl ? (
                <img src={opt.backgroundImageDataUrl} alt="Background Preview" className="w-full h-full object-cover" />
              ) : (
                <div className="text-center text-white">
                  <div className="text-sm font-display font-extrabold">RFD RETAIL</div>
                  <div className="text-[11px] opacity-80">Tema Gradien Standar</div>
                </div>
              )}
            </div>
          </div>
        )}

        {subTab === 'timbangan' && (
          <div className="space-y-4 max-w-3xl">
            <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={opt.useScaleBarcode}
                onChange={(e) => setOpt({ ...opt, useScaleBarcode: e.target.checked })}
              />
              <span>Aktifkan Mode Barcode Timbangan Digital (EAN-13 / Weight Label)</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="font-semibold text-slate-600">Jumlah Digit Flag</label>
                <input type="number" min={1} max={4} value={opt.scaleFlagDigits} onChange={(e) => setOpt({ ...opt, scaleFlagDigits: Number(e.target.value) || 2 })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Jumlah Digit Kode Item</label>
                <input type="number" min={3} max={8} value={opt.scaleItemDigits} onChange={(e) => setOpt({ ...opt, scaleItemDigits: Number(e.target.value) || 5 })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Jumlah Digit Berat (Gram)</label>
                <input type="number" min={3} max={6} value={opt.scaleWeightDigits} onChange={(e) => setOpt({ ...opt, scaleWeightDigits: Number(e.target.value) || 5 })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-num" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Nilai Flag 1</label>
                <input value={opt.scaleFlag1} onChange={(e) => setOpt({ ...opt, scaleFlag1: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-mono" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Nilai Flag 2</label>
                <input value={opt.scaleFlag2} onChange={(e) => setOpt({ ...opt, scaleFlag2: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-mono" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Nilai Flag 3</label>
                <input value={opt.scaleFlag3} onChange={(e) => setOpt({ ...opt, scaleFlag3: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-mono" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Satuan KG</label>
                <select value={opt.scaleKgUnit} onChange={(e) => setOpt({ ...opt, scaleKgUnit: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white">
                  <option value="KG">KG</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.shortName.toUpperCase()}>{u.shortName.toUpperCase()}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Satuan GRAM</label>
                <select value={opt.scaleGramUnit} onChange={(e) => setOpt({ ...opt, scaleGramUnit: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white">
                  <option value="GRAM">GRAM</option>
                  <option value="GR">GR</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.shortName.toUpperCase()}>{u.shortName.toUpperCase()}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 space-y-1 font-mono">
              <div>Contoh: Flag 2 digit (20) + Kode Item 5 digit (08990) + Berat 5 digit (00800 = 800 gr) → Barcode: <strong>200899000800</strong></div>
              <div className="font-sans text-rose-600 font-semibold">Catatan: Berat yang terbaca pada barcode timbangan adalah dalam satuan GRAM.</div>
            </div>
          </div>
        )}

        {statusMsg && (
          <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg font-semibold">
            {statusMsg}
          </div>
        )}

        <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-5 bg-[#126AB2] hover:bg-[#0E5590] disabled:opacity-50 text-white font-semibold rounded-lg"
          >
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan Umum'}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg font-semibold text-slate-700"
            >
              Tutup
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

