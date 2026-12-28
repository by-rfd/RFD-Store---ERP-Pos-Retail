import { FileText, Printer, Receipt, RotateCcw, Save } from 'lucide-react';
import { useRef, useState } from 'react';
import { DEFAULT_PRINT_DESIGN, printElement, type PrintDesignConfig } from '../lib/printUtils';
import type { Customer, Sale, StoreProfile } from '../types';
import { FakturPenjualanDoc, StrukThermalDoc } from './PrintDocuments';

const SAMPLE_STRUK_SALE: Sale = {
  id: 'sample-struk',
  ownerId: 'demo',
  invoiceNo: 'RFD/18/XII/26',
  branchId: 'cab-1',
  customerName: 'Rizal',
  cashierName: 'Admin',
  items: [
    {
      productId: 'p1',
      sku: 'DCK-01',
      name: 'Djarum Coklat',
      unitName: 'bks',
      conversion: 1,
      qty: 1,
      baseQty: 1,
      unitPrice: 20000,
      costPrice: 18500,
      discount: 0,
      subtotal: 20000,
    },
    {
      productId: 'p2',
      sku: 'IDA-01',
      name: 'Indomie Aceh',
      unitName: 'pcs',
      conversion: 1,
      qty: 1,
      baseQty: 1,
      unitPrice: 4500,
      costPrice: 3800,
      discount: 0,
      subtotal: 4500,
    },
  ],
  subtotal: 24500,
  costTotal: 22300,
  discountTotal: 0,
  taxAmount: 0,
  grandTotal: 24500,
  paidAmount: 30000,
  changeAmount: 5500,
  remainingAmount: 0,
  paymentMethod: 'tunai',
  paymentStatus: 'lunas',
  pointsEarned: 0,
  soldAt: '2026-12-26T09:00:00',
};

const SAMPLE_FAKTUR_SALE: Sale = {
  id: 'sample-faktur',
  ownerId: 'demo',
  invoiceNo: '0002/RFD/UTM/0503',
  branchId: 'cab-1',
  customerName: 'Pak Udi',
  cashierName: 'Admin',
  note: 'KTA PBVSI',
  items: [
    {
      productId: 'f1',
      sku: 'PVC-01',
      name: 'Cetak Kartu PVC',
      unitName: 'PCS',
      conversion: 1,
      qty: 59,
      baseQty: 59,
      unitPrice: 10000,
      costPrice: 5000,
      discount: 0,
      subtotal: 590000,
    },
  ],
  subtotal: 590000,
  costTotal: 295000,
  discountTotal: 0,
  taxAmount: 0,
  grandTotal: 590000,
  paidAmount: 590000,
  changeAmount: 0,
  remainingAmount: 0,
  paymentMethod: 'transfer',
  paymentStatus: 'lunas',
  soldAt: '2025-05-08T12:14:05',
};

const SAMPLE_CUSTOMER: Customer = {
  id: 'cust-demo',
  ownerId: 'demo',
  code: 'PLG-001',
  name: 'Rizal',
  address: 'Majalengka',
  memberType: 'member',
  discountPercent: 0,
  points: 3543,
  receivableBalance: 34000,
};

export function PrintDesignSettingsView({
  store,
  initialDesign,
  onSave,
}: {
  store: StoreProfile;
  initialDesign: PrintDesignConfig;
  onSave: (cfg: PrintDesignConfig) => Promise<void>;
}) {
  const [design, setDesign] = useState<PrintDesignConfig>(initialDesign);
  const [previewTab, setPreviewTab] = useState<'struk' | 'faktur' | 'laporan'>('faktur');
  const [saving, setSaving] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(design);
    } finally {
      setSaving(false);
    }
  };

  const handleTestPrint = () => {
    if (previewTab === 'faktur') {
      printElement(previewRef.current, {
        title: `Tes Cetak Faktur — ${design.fakturStoreName}`,
        pageSize: 'A4 landscape',
        margin: '8mm',
      });
    } else if (previewTab === 'laporan') {
      printElement(previewRef.current, {
        title: `Tes Cetak Laporan A4 — ${design.fakturStoreName}`,
        pageSize: 'A4 portrait',
        margin: `${Math.max(5, Number(design.reportPaperMarginMm) || 10)}mm`,
      });
    } else {
      const mm = design.strukPaperSize === '80mm' ? '80mm' : '58mm';
      printElement(previewRef.current, {
        title: `Tes Cetak Struk — ${design.strukStoreName}`,
        pageSize: `${mm} auto`,
        margin: '2mm',
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Desain Struk Thermal &amp; Faktur Penjualan</h2>
          <p className="text-[11.5px] text-slate-500">
            Atur tampilan cetak sesuai template RFD Store. Perubahan langsung terlihat pada pratinjau.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDesign(DEFAULT_PRINT_DESIGN)}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Default RFD
          </button>
          <button
            type="button"
            onClick={handleTestPrint}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
          >
            <Printer className="w-3.5 h-3.5" /> Tes Cetak {previewTab === 'faktur' ? 'Faktur' : previewTab === 'laporan' ? 'Laporan A4' : 'Struk'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Form Editor */}
        <form onSubmit={handleSave} className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3 pb-3 border-b border-slate-100">
            <div>
              <label className="font-semibold text-slate-600">Default Saat Buka Cetak</label>
              <select
                value={design.defaultDocType}
                onChange={(e) => setDesign({ ...design, defaultDocType: e.target.value as 'struk' | 'faktur' })}
                className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white"
              >
                <option value="struk">Struk Thermal</option>
                <option value="faktur">Faktur Penjualan</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-600">Lebar Kertas Struk</label>
              <select
                value={design.strukPaperSize}
                onChange={(e) => setDesign({ ...design, strukPaperSize: e.target.value as '58mm' | '80mm' })}
                className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white"
              >
                <option value="58mm">Thermal 58mm</option>
                <option value="80mm">Thermal 80mm</option>
              </select>
            </div>
            <label className="col-span-2 inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={design.showLogo}
                onChange={(e) => setDesign({ ...design, showLogo: e.target.checked })}
              />
              Tampilkan Logo RFD Store di atas struk &amp; faktur
            </label>
          </div>

          {previewTab === 'faktur' ? (
            <div className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#126AB2]">Pengaturan Faktur Penjualan</div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-semibold text-slate-600">Judul Dokumen</label>
                  <input value={design.fakturTitle} onChange={(e) => setDesign({ ...design, fakturTitle: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Nama Toko</label>
                  <input value={design.fakturStoreName} onChange={(e) => setDesign({ ...design, fakturStoreName: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Alamat Faktur</label>
                <textarea rows={2} value={design.fakturAddress} onChange={(e) => setDesign({ ...design, fakturAddress: e.target.value })} className="mt-1 w-full p-2 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-semibold text-slate-600">No. Telepon</label>
                  <input value={design.fakturPhone} onChange={(e) => setDesign({ ...design, fakturPhone: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Website</label>
                  <input value={design.fakturWebsite} onChange={(e) => setDesign({ ...design, fakturWebsite: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="font-bold text-slate-700">Kotak Rekening Pembayaran</div>
                <input value={design.fakturBankTitle} onChange={(e) => setDesign({ ...design, fakturBankTitle: e.target.value })} placeholder="Judul" className="w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white" />
                <input value={design.fakturBankLine1} onChange={(e) => setDesign({ ...design, fakturBankLine1: e.target.value })} placeholder="Rekening 1" className="w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white" />
                <input value={design.fakturBankLine2} onChange={(e) => setDesign({ ...design, fakturBankLine2: e.target.value })} placeholder="Rekening 2" className="w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white" />
                <input value={design.fakturBankAccountName} onChange={(e) => setDesign({ ...design, fakturBankAccountName: e.target.value })} placeholder="Atas Nama" className="w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white" />
              </div>
              <div className="grid grid-cols-2 gap-2.5 items-end">
                <div>
                  <label className="font-semibold text-slate-600">Nama Penandatangan</label>
                  <input value={design.fakturSignerName} onChange={(e) => setDesign({ ...design, fakturSignerName: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                </div>
                <label className="inline-flex items-center gap-2 font-medium text-slate-700 pb-1.5 cursor-pointer">
                  <input type="checkbox" checked={design.showSignature} onChange={(e) => setDesign({ ...design, showSignature: e.target.checked })} />
                  Tampilkan Tanda Tangan
                </label>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Teks Ucapan Terima Kasih</label>
                <input value={design.fakturThanks} onChange={(e) => setDesign({ ...design, fakturThanks: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Kotak Peringatan Merah</label>
                <textarea rows={2} value={design.fakturWarning} onChange={(e) => setDesign({ ...design, fakturWarning: e.target.value })} className="mt-1 w-full p-2 border border-red-200 rounded-lg" />
              </div>
            </div>
          ) : previewTab === 'laporan' ? (
            <div className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#126AB2]">Pengaturan Cetak Laporan A4</div>
              <div>
                <label className="font-semibold text-slate-600">Judul Kop Laporan A4</label>
                <input
                  value={design.reportHeaderTitle ?? 'LAPORAN OPERASIONAL & KEUANGAN'}
                  onChange={(e) => setDesign({ ...design, reportHeaderTitle: e.target.value })}
                  className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5 items-end">
                <div>
                  <label className="font-semibold text-slate-600">Margin Kertas A4 (mm)</label>
                  <input
                    type="number"
                    min={5}
                    max={25}
                    value={design.reportPaperMarginMm ?? 10}
                    onChange={(e) => setDesign({ ...design, reportPaperMarginMm: Number(e.target.value) || 10 })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <label className="inline-flex items-center gap-2 font-medium text-slate-700 pb-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={design.reportShowSignature ?? true}
                    onChange={(e) => setDesign({ ...design, reportShowSignature: e.target.checked })}
                  />
                  Tampilkan Tanda Tangan Laporan
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-semibold text-slate-600">Label Kolom TTD Kiri</label>
                  <input
                    value={design.reportLeftSignerLabel ?? 'Disiapkan Oleh (Admin / Kasir)'}
                    onChange={(e) => setDesign({ ...design, reportLeftSignerLabel: e.target.value })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Label Kolom TTD Kanan</label>
                  <input
                    value={design.reportRightSignerLabel ?? 'Disetujui Oleh (Pemilik Toko)'}
                    onChange={(e) => setDesign({ ...design, reportRightSignerLabel: e.target.value })}
                    className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#126AB2]">Pengaturan Struk Thermal</div>
              <div>
                <label className="font-semibold text-slate-600">Nama Toko di Struk</label>
                <input value={design.strukStoreName} onChange={(e) => setDesign({ ...design, strukStoreName: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Alamat di Struk</label>
                <input value={design.strukAddress} onChange={(e) => setDesign({ ...design, strukAddress: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-semibold text-slate-600">No. Telepon</label>
                  <input value={design.strukPhone} onChange={(e) => setDesign({ ...design, strukPhone: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Website</label>
                  <input value={design.strukWebsite} onChange={(e) => setDesign({ ...design, strukWebsite: e.target.value })} className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Catatan Bawah Struk</label>
                <textarea rows={2} value={design.strukNotice} onChange={(e) => setDesign({ ...design, strukNotice: e.target.value })} className="mt-1 w-full p-2 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Tanggal Hangus Poin</label>
                <input value={design.strukPointExpiry} onChange={(e) => setDesign({ ...design, strukPointExpiry: e.target.value })} placeholder="01/01/2027" className="mt-1 w-full h-8 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={design.strukShowPoints} onChange={(e) => setDesign({ ...design, strukShowPoints: e.target.checked })} />
                  Tampilkan Poin
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={design.strukShowDebt} onChange={(e) => setDesign({ ...design, strukShowDebt: e.target.checked })} />
                  Tampilkan Utang
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={design.strukShowBarcode} onChange={(e) => setDesign({ ...design, strukShowBarcode: e.target.checked })} />
                  Tampilkan Barcode
                </label>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full h-9 inline-flex items-center justify-center gap-2 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Desain Nota & Faktur'}
          </button>
        </form>

        {/* Live Preview Panel */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between flex-wrap gap-2">
            <span className="text-xs font-bold text-slate-700">Pratinjau Langsung</span>
            <div className="inline-flex bg-slate-200/80 rounded-lg p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setPreviewTab('struk')}
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-md ${
                  previewTab === 'struk' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" /> Struk Thermal
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('faktur')}
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-md ${
                  previewTab === 'faktur' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> Faktur Penjualan
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('laporan')}
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-md ${
                  previewTab === 'laporan' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> Laporan A4
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-6 bg-slate-100 overflow-x-auto flex justify-center">
            <div ref={previewRef} className="w-full flex justify-center">
              {previewTab === 'struk' ? (
                <StrukThermalDoc
                  sale={SAMPLE_STRUK_SALE}
                  store={store}
                  customer={SAMPLE_CUSTOMER}
                  design={design}
                />
              ) : previewTab === 'laporan' ? (
                <div
                  className="w-full max-w-[660px] bg-white border border-slate-300 shadow-sm text-slate-900 text-xs"
                  style={{ padding: `${Math.max(12, (design.reportPaperMarginMm ?? 10) * 2)}px` }}
                >
                  <div className="flex items-start justify-between border-b-2 border-[#126AB2] pb-3 mb-3">
                    <div>
                      <div className="font-display text-base font-extrabold text-[#126AB2]">{design.fakturStoreName || store.name}</div>
                      <div className="text-[11px] text-slate-500 max-w-sm">{design.fakturAddress || store.address}</div>
                      <div className="text-[11px] text-slate-500">Telp: {design.fakturPhone || store.phone}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-slate-900">{design.reportHeaderTitle || 'LAPORAN OPERASIONAL & KEUANGAN'}</div>
                      <div className="text-[11px] text-slate-500">Margin A4: {design.reportPaperMarginMm ?? 10}mm · Periode Berjalan</div>
                    </div>
                  </div>
                  <table className="w-full border border-slate-300 text-[11px] mb-4">
                    <thead className="bg-slate-100">
                      <tr>
                        <th className="p-2 border border-slate-300 text-left">Kode</th>
                        <th className="p-2 border border-slate-300 text-left">Uraian Contoh</th>
                        <th className="p-2 border border-slate-300 text-right">Nilai (Rp)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="p-2 border border-slate-300 font-mono">1101</td>
                        <td className="p-2 border border-slate-300">Kas Laci Toko</td>
                        <td className="p-2 border border-slate-300 text-right font-mono">12.500.000</td>
                      </tr>
                      <tr>
                        <td className="p-2 border border-slate-300 font-mono">4101</td>
                        <td className="p-2 border border-slate-300">Penjualan Barang Dagang</td>
                        <td className="p-2 border border-slate-300 text-right font-mono">45.800.000</td>
                      </tr>
                    </tbody>
                  </table>
                  {(design.reportShowSignature ?? true) && (
                    <div className="grid grid-cols-2 gap-8 pt-4 text-center text-[11px]">
                      <div>
                        <div className="text-slate-600">{design.reportLeftSignerLabel || 'Disiapkan Oleh (Admin / Kasir)'}</div>
                        <div className="h-14" />
                        <div className="border-t border-slate-400 mx-8 pt-1 font-semibold">Admin Toko</div>
                      </div>
                      <div>
                        <div className="text-slate-600">{design.reportRightSignerLabel || 'Disetujui Oleh (Pemilik Toko)'}</div>
                        <div className="h-14" />
                        <div className="border-t border-slate-400 mx-8 pt-1 font-semibold">{design.fakturSignerName || 'Pemilik Toko'}</div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <FakturPenjualanDoc
                  sale={SAMPLE_FAKTUR_SALE}
                  store={store}
                  customer={SAMPLE_CUSTOMER}
                  design={design}
                  operatorName="Admin"
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
