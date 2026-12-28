import { Coins, Eye, MinusCircle, Printer, Save, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_POINT_SETTINGS,
  formatPointReceiptMessage,
  loadPointSettings,
  type PointSettingMode,
  type PointSettingsConfig,
} from '../lib/pointAndGeneralConfig';
import { printElement } from '../lib/printUtils';
import type { ModuleKey, ModuleRecord, StoreProfile } from '../types';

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

export function PointSettingsView({
  store,
  moduleRecords,
  onSaveModule,
  onSyncStorePoints,
  onClose,
}: {
  store: StoreProfile;
  moduleRecords: ModuleRecord[];
  onSaveModule: SaveModuleFn;
  onSyncStorePoints?: (amountPerPoint: number) => Promise<void>;
  onClose: () => void;
}) {
  const loaded = loadPointSettings(moduleRecords);
  const [form, setForm] = useState<PointSettingsConfig>(loaded.config);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const previewPrintRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const next = loadPointSettings(moduleRecords);
    setForm(next.config);
  }, [loaded.recordId]);

  const isDisabled = form.mode === 'none';

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      const cleanAmt = Math.max(1, Number(form.amountPerPoint) || 100);
      const cleanVal = Math.max(1, Number(form.pointExchangeValue) || 100);
      const payload: PointSettingsConfig = {
        ...form,
        amountPerPoint: cleanAmt,
        pointExchangeValue: cleanVal,
        expiryDays: Math.max(1, Number(form.expiryDays) || 15),
        nonMemberLabel: (form.nonMemberLabel || 'UMUM').trim() || 'UMUM',
      };
      await onSaveModule(
        {
          module: 'app_settings',
          code: 'POINT_SETTINGS',
          title: 'Pengaturan Poin Pelanggan & Transaksi',
          status: payload.mode === 'none' ? 'nonaktif' : 'aktif',
          amount: cleanAmt,
          secondaryAmount: cleanVal,
          date: new Date().toISOString(),
          payloadJson: JSON.stringify(payload),
        },
        loaded.recordId,
      );
      if (onSyncStorePoints && payload.mode !== 'none') {
        await onSyncStorePoints(cleanAmt);
      }
      setMsg('Pengaturan Poin berhasil disimpan.');
    } finally {
      setSaving(false);
    }
  };

  const handleTutupPoint = async () => {
    const next: PointSettingsConfig = {
      ...form,
      mode: 'none',
      closedAt: new Date().toISOString(),
    };
    setForm(next);
    setSaving(true);
    try {
      await onSaveModule(
        {
          module: 'app_settings',
          code: 'POINT_SETTINGS',
          title: 'Pengaturan Poin Pelanggan & Transaksi',
          status: 'ditutup',
          amount: next.amountPerPoint,
          secondaryAmount: next.pointExchangeValue,
          date: new Date().toISOString(),
          note: `Periode poin ditutup pada ${new Date().toLocaleString('id-ID')}`,
          payloadJson: JSON.stringify(next),
        },
        loaded.recordId,
      );
      setMsg('Periode pengumpulan Poin telah ditutup.');
    } finally {
      setSaving(false);
    }
  };

  const sampleReceiptMsg = formatPointReceiptMessage(
    { ...form, mode: form.mode === 'none' ? 'gift' : form.mode },
    { earnedPoints: 25, totalPoints: 185, soldAtIso: new Date().toISOString() },
  );

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-display font-bold text-slate-900">Poin Pelanggan &amp; Transaksi</h1>
            <p className="text-xs text-slate-500">
              Atur skema perolehan poin faktur, periode penukaran, nilai tukar nominal, dan keterangan cetak di struk penjualan.
            </p>
          </div>
        </div>
        {form.closedAt && (
          <span className="text-[11px] font-medium text-slate-500">
            Terakhir ditutup: {new Date(form.closedAt).toLocaleDateString('id-ID')}
          </span>
        )}
      </div>

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-xs">
        {/* 5 Mode Radios matching Screenshot 6 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 p-3.5 bg-[#F4F7FB] border border-slate-200 rounded-xl">
          {(
            [
              ['none', 'Tidak Memakai Point'],
              ['discount', 'Point Menjadi Potongan'],
              ['customer_group', 'Point Grup Pelanggan'],
              ['gift', 'Point Tukar Hadiah'],
              ['item', 'Point Item'],
            ] as Array<[PointSettingMode, string]>
          ).map(([modeVal, label]) => (
            <label key={modeVal} className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
              <input
                type="radio"
                name="pointMode"
                checked={form.mode === modeVal}
                onChange={() => setForm({ ...form, mode: modeVal })}
                className="accent-[#126AB2]"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        {/* Two-column body matching Screenshot 6 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left column: Numeric, Dates, Non Member & Options */}
          <div className="lg:col-span-6 space-y-3">
            <div className="grid grid-cols-[190px_1fr] items-center gap-2">
              <label className="text-right font-semibold text-slate-600">1 Point Setiap Kelipatan Faktur :</label>
              <input
                type="number"
                min={1}
                disabled={isDisabled}
                value={form.amountPerPoint}
                onChange={(e) => setForm({ ...form, amountPerPoint: Number(e.target.value) })}
                className="h-9 px-3 border border-slate-200 rounded-lg font-num font-bold text-right disabled:bg-slate-100 disabled:text-slate-400"
              />
            </div>

            <div className="grid grid-cols-[190px_1fr] items-center gap-2">
              <label className="text-right font-semibold text-slate-600">Masa periode Point Dari :</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  disabled={isDisabled}
                  value={form.collectStart}
                  onChange={(e) => setForm({ ...form, collectStart: e.target.value })}
                  className="flex-1 h-9 px-2 border border-slate-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-400"
                />
                <span className="text-slate-500">s/d</span>
                <input
                  type="date"
                  disabled={isDisabled}
                  value={form.collectEnd}
                  onChange={(e) => setForm({ ...form, collectEnd: e.target.value })}
                  className="flex-1 h-9 px-2 border border-slate-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-[190px_1fr] items-center gap-2">
              <label className="text-right font-semibold text-slate-600">Masa tukar Point Dari :</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  disabled={isDisabled}
                  value={form.redeemStart}
                  onChange={(e) => setForm({ ...form, redeemStart: e.target.value })}
                  className="flex-1 h-9 px-2 border border-slate-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-400"
                />
                <span className="text-slate-500">s/d</span>
                <input
                  type="date"
                  disabled={isDisabled}
                  value={form.redeemEnd}
                  onChange={(e) => setForm({ ...form, redeemEnd: e.target.value })}
                  className="flex-1 h-9 px-2 border border-slate-200 rounded-lg disabled:bg-slate-100 disabled:text-slate-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-[190px_1fr] items-center gap-2">
              <label className="text-right font-semibold text-slate-600">Pelanggan Umum / non member :</label>
              <input
                disabled={isDisabled}
                value={form.nonMemberLabel}
                onChange={(e) => setForm({ ...form, nonMemberLabel: e.target.value })}
                className="h-9 px-3 border border-slate-200 rounded-lg font-mono uppercase disabled:bg-slate-100 disabled:text-slate-400"
                placeholder="UMUM"
              />
            </div>

            <div className="grid grid-cols-[190px_1fr] items-center gap-2">
              <span className="text-right font-semibold text-slate-600">Non Member dapat Point :</span>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isDisabled}
                  checked={form.allowNonMember}
                  onChange={(e) => setForm({ ...form, allowNonMember: e.target.checked })}
                  className="accent-[#126AB2]"
                />
                <span className="text-slate-600">Aktifkan perolehan poin untuk pelanggan umum</span>
              </label>
            </div>

            <div className="grid grid-cols-[190px_1fr] items-center gap-2 pt-2 border-t border-slate-100">
              <label className="text-right font-semibold text-slate-600">Nilai Tukar nominal per 1 point :</label>
              <input
                type="number"
                min={1}
                disabled={isDisabled}
                value={form.pointExchangeValue}
                onChange={(e) => setForm({ ...form, pointExchangeValue: Number(e.target.value) })}
                className="h-9 px-3 border border-slate-200 rounded-lg font-num font-bold text-right disabled:bg-slate-100 disabled:text-slate-400"
              />
            </div>

            <div className="grid grid-cols-[190px_1fr] items-center gap-2">
              <label className="text-right font-semibold text-slate-600">Masa berlaku Poin setiap transaksi :</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  disabled={isDisabled}
                  value={form.expiryDays}
                  onChange={(e) => setForm({ ...form, expiryDays: Number(e.target.value) })}
                  className="w-24 h-9 px-3 border border-slate-200 rounded-lg font-num font-bold text-right disabled:bg-slate-100 disabled:text-slate-400"
                />
                <span className="font-semibold text-slate-600">Hari</span>
              </div>
            </div>

            <div className="grid grid-cols-[190px_1fr] items-center gap-2">
              <span className="text-right font-semibold text-slate-800">Tampil Tombol Ambil Poin di Penjualan :</span>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.showRedeemButtonInPos}
                  onChange={(e) => setForm({ ...form, showRedeemButtonInPos: e.target.checked })}
                  className="accent-[#126AB2]"
                />
                <span className="text-slate-600">Tampilkan tombol tukar poin di Kasir POS</span>
              </label>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Keterangan Saat Cetak Penjualan (Point Item) :
                </label>
                <textarea
                  rows={3}
                  disabled={isDisabled}
                  value={form.msgItem}
                  onChange={(e) => setForm({ ...form, msgItem: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg leading-relaxed disabled:bg-slate-100 disabled:text-slate-400"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Keterangan Saat Cetak Penjualan (Point Grup Pelanggan) :
                </label>
                <textarea
                  rows={3}
                  disabled={isDisabled}
                  value={form.msgGrup}
                  onChange={(e) => setForm({ ...form, msgGrup: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg leading-relaxed disabled:bg-slate-100 disabled:text-slate-400"
                />
              </div>
            </div>
          </div>

          {/* Right column: Receipt Message Templates */}
          <div className="lg:col-span-6 space-y-4">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                Keterangan Saat Cetak Penjualan (Point Tukar Hadiah) :
              </label>
              <textarea
                rows={4}
                disabled={isDisabled}
                value={form.msgTukarHadiah}
                onChange={(e) => setForm({ ...form, msgTukarHadiah: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg leading-relaxed disabled:bg-slate-100 disabled:text-slate-400"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                Keterangan Saat Cetak Penjualan (Point Menjadi Potongan) :
              </label>
              <textarea
                rows={4}
                disabled={isDisabled}
                value={form.msgPotongan}
                onChange={(e) => setForm({ ...form, msgPotongan: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg leading-relaxed disabled:bg-slate-100 disabled:text-slate-400"
              />
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-[11px] leading-relaxed text-slate-700">
              <div>
                <strong>Keterangan :</strong> [PNT] : Point Faktur, [MPD]/[MPS] : Masa Pengumpulan Point Dari/Sampai, [TTD]/[TTS] : Tanggal Tukar Dari/Sampai, [TBP] : Tanggal Berlaku Point (untuk point yang menjadi potongan/voucher), [TOP] : Total Point
              </div>
              <div className="font-bold text-rose-600">
                Penting : Jangan mengubah Setting point ini apabila proses masa periode pengumpulan point sudah berjalan.
              </div>
            </div>
          </div>
        </div>

        {msg && (
          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
            {msg}
          </div>
        )}

        {/* Footer actions matching Screenshot 6 */}
        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setForm(DEFAULT_POINT_SETTINGS)}
            className="h-9 px-3 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 font-medium"
          >
            Reset Standar
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isDisabled}
              onClick={() => setPreviewOpen(true)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-45 rounded-lg font-semibold text-slate-700"
            >
              <Eye className="w-3.5 h-3.5" /> Preview
            </button>
            <button
              type="button"
              disabled={isDisabled || saving}
              onClick={() => void handleTutupPoint()}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-45 rounded-lg font-semibold text-rose-700"
            >
              <MinusCircle className="w-3.5 h-3.5" /> Tutup Point
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] disabled:opacity-50 text-white rounded-lg font-semibold"
            >
              <Save className="w-3.5 h-3.5" /> {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 h-9 px-4 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg font-semibold text-slate-700"
            >
              Tutup
            </button>
          </div>
        </div>
      </form>

      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden text-xs">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Pratinjau Keterangan Poin di Struk</h3>
              <button type="button" onClick={() => setPreviewOpen(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="p-5 bg-slate-100 flex justify-center">
              <div ref={previewPrintRef} className="w-[260px] bg-white border border-slate-200 p-4 font-sans text-[11px]">
                <div className="text-center font-extrabold text-sm">{store.name}</div>
                <div className="border-t border-dotted border-slate-600 my-2" />
                <div className="flex justify-between">
                  <span>Pelanggan</span>
                  <span>Budi Santoso</span>
                </div>
                <div className="flex justify-between">
                  <span>Total Belanja</span>
                  <span className="font-bold">Rp 250.000</span>
                </div>
                <div className="border-t border-dotted border-slate-600 my-2" />
                <div className="text-center leading-relaxed text-[10.5px] whitespace-pre-line">
                  {sampleReceiptMsg}
                </div>
              </div>
            </div>
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  printElement(previewPrintRef.current, {
                    title: 'Preview Poin Struk',
                    pageSize: '58mm auto',
                    margin: '2mm',
                  })
                }
                className="inline-flex items-center gap-1.5 h-8 px-3.5 bg-[#126AB2] text-white rounded-lg font-semibold"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak Contoh
              </button>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="h-8 px-3 border border-slate-200 bg-white rounded-lg"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
