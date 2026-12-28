import { Check, Copy, Eye, Gift, Image as ImageIcon, Megaphone, Monitor, QrCode, RotateCcw, Save, Sparkles, Trash2, Upload } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import {
  compressPosterImageToDataUrl,
  compressQrisImageToDataUrl,
  DEFAULT_CUSTOMER_DISPLAY_CONFIG,
  type CustomerDisplayConfig,
  type CustomerDisplayLiveState,
} from '../lib/customerDisplayConfig';
import { formatRupiah } from '../lib/format';
import type { StoreProfile } from '../types';
import { CustomerDisplayScreen } from './CustomerDisplayScreen';

interface CustomerDisplaySettingsViewProps {
  store: StoreProfile;
  initialConfig: CustomerDisplayConfig;
  onSave: (cfg: CustomerDisplayConfig) => Promise<void>;
}

export function CustomerDisplaySettingsView({
  store,
  initialConfig,
  onSave,
}: CustomerDisplaySettingsViewProps) {
  const [form, setForm] = useState<CustomerDisplayConfig>(initialConfig);
  const [tickerDraft, setTickerDraft] = useState<string>(initialConfig.tickerMessages.join('\n'));
  const [slidesDraft, setSlidesDraft] = useState<string>((initialConfig.promoSlides || []).join('\n'));
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [showLivePreview, setShowLivePreview] = useState(false);
  const [qrisUploadErr, setQrisUploadErr] = useState('');
  const [posterUploadErr, setPosterUploadErr] = useState('');

  useEffect(() => {
    setForm(initialConfig);
    setTickerDraft(initialConfig.tickerMessages.join('\n'));
    setSlidesDraft((initialConfig.promoSlides || []).join('\n'));
  }, [initialConfig]);

  const dualScreenUrl = `${window.location.origin}${window.location.pathname}?display=customer`;

  const buildPayload = (): CustomerDisplayConfig => ({
    ...form,
    pointRedeemValue: Math.max(1, Number(form.pointRedeemValue) || 100),
    tickerSpeedSeconds: Math.max(10, Math.min(60, Number(form.tickerSpeedSeconds) || 24)),
    slideIntervalSeconds: Math.max(3, Math.min(30, Number(form.slideIntervalSeconds) || 5)),
    promoPosters: (form.promoPosters || []).slice(0, 4),
    promoSlides: slidesDraft
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
    tickerMessages: tickerDraft
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
  });

  const handleUploadQris = async (file: File) => {
    setQrisUploadErr('');
    try {
      const dataUrl = await compressQrisImageToDataUrl(file);
      setForm((prev) => ({ ...prev, qrisImageDataUrl: dataUrl }));
    } catch (err) {
      setQrisUploadErr(err instanceof Error ? err.message : 'Gagal memproses gambar QRIS.');
    }
  };

  const handleUploadPoster = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setPosterUploadErr('');
    const current = form.promoPosters || [];
    if (current.length >= 4) {
      setPosterUploadErr('Maksimal 4 poster promo yang dapat ditampilkan sekaligus.');
      return;
    }
    try {
      const remaining = 4 - current.length;
      const picked = Array.from(files).slice(0, remaining);
      const nextPosters = [...current];
      for (const file of picked) {
        const dataUrl = await compressPosterImageToDataUrl(file);
        nextPosters.push({
          id: `pst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Poster Promo',
          dataUrl,
        });
      }
      setForm((prev) => ({ ...prev, promoPosters: nextPosters }));
    } catch (err) {
      setPosterUploadErr(err instanceof Error ? err.message : 'Gagal memproses gambar poster.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedOk(false);
    try {
      await onSave(buildPayload());
      setSavedOk(true);
      window.setTimeout(() => setSavedOk(false), 2600);
    } finally {
      setSaving(false);
    }
  };

  const samplePreviewState: CustomerDisplayLiveState = {
    storeName: store?.name || 'RFD Store',
    invoicePreview: '#RFD-20261226-0042',
    cashierName: 'Andi Pratama',
    branchName: 'PUSAT',
    customerName: 'Budi Santoso',
    customerMemberType: 'member',
    customerPoints: 185,
    pointsUsed: 50,
    pointsEarned: 18,
    paymentMethod: 'qris',
    items: [
      { name: 'Minyak Goreng 2L', qty: 1, unitName: 'Pcs', unitPrice: 34500, subtotal: 34500 },
      { name: 'Beras Premium 5kg', qty: 1, unitName: 'Sak', unitPrice: 72000, subtotal: 72000 },
      { name: 'Susu UHT Full Cream', qty: 2, unitName: 'Ktk', unitPrice: 18500, subtotal: 37000 },
      { name: 'Gula Pasir 1kg', qty: 1, unitName: 'Bks', unitPrice: 16500, subtotal: 16500 },
    ],
    subtotal: 160000,
    memberDiscountAmount: 8000,
    memberDiscountPercent: 5,
    pointsDiscountAmount: 50 * (form.pointRedeemValue || 100),
    generalDiscountAmount: 0,
    discountTotal: 8000 + 50 * (form.pointRedeemValue || 100),
    taxEnabled: store?.taxEnabled || false,
    taxRate: store?.taxRate || 11,
    taxAmount: 0,
    grandTotal: Math.max(0, 160000 - 8000 - 50 * (form.pointRedeemValue || 100)),
    paidAmount: 0,
    changeAmount: 0,
    updatedAt: Date.now(),
  };

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-[#126AB2] flex items-center justify-center shrink-0">
            <Monitor className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-display font-bold text-slate-900">
              Konfigurasi Customer Display &amp; Poin Kasir
            </h2>
            <p className="text-xs text-slate-500">
              Atur promo layar pelanggan, upload gambar QRIS toko, teks berjalan, serta nilai tukar poin member.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(dualScreenUrl);
              setCopiedUrl(true);
              window.setTimeout(() => setCopiedUrl(false), 2200);
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 whitespace-nowrap"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedUrl ? 'Tautan Layar 2 Disalin' : 'Salin Link Layar Ke-2'}
          </button>

          <button
            type="button"
            onClick={() => setShowLivePreview(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-[#126AB2] bg-blue-50 border border-blue-200 rounded-xl hover:bg-blue-100 whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" /> Pratinjau Display
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        {/* Left Column: Promo Banner + Theme */}
        <div className="lg:col-span-6 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-display font-bold text-slate-900 text-sm">
                <Sparkles className="w-4 h-4 text-[#E11D74]" /> Banner Promo Customer Display
              </div>
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.showPromo}
                  onChange={(e) => setForm({ ...form, showPromo: e.target.checked })}
                />
                Tampilkan Promo
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-600">Judul Atas Promo</label>
                <input
                  value={form.promoHeader}
                  onChange={(e) => setForm({ ...form, promoHeader: e.target.value })}
                  className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-xl"
                  placeholder="PROMO SPESIAL"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Judul Utama (Magenta)</label>
                <input
                  value={form.promoMainTitle}
                  onChange={(e) => setForm({ ...form, promoMainTitle: e.target.value })}
                  className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-xl"
                  placeholder="AKHIR TAHUN"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Label Keterangan Diskon</label>
                <input
                  value={form.promoLabel}
                  onChange={(e) => setForm({ ...form, promoLabel: e.target.value })}
                  className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-xl"
                  placeholder="DISKON S/D"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Angka Diskon Sorotan</label>
                <input
                  value={form.promoDiscountBadge}
                  onChange={(e) => setForm({ ...form, promoDiscountBadge: e.target.value })}
                  className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-xl font-num font-bold"
                  placeholder="25%"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Pita Bawah Diskon</label>
                <input
                  value={form.promoBadgeSub}
                  onChange={(e) => setForm({ ...form, promoBadgeSub: e.target.value })}
                  className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-xl"
                  placeholder="ALL ITEMS"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Tema Warna Display</label>
                <select
                  value={form.accentTheme}
                  onChange={(e) => setForm({ ...form, accentTheme: e.target.value as CustomerDisplayConfig['accentTheme'] })}
                  className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-xl bg-white"
                >
                  <option value="royal_magenta">Biru Royal &amp; Magenta (Rekomendasi)</option>
                  <option value="emerald_navy">Navy &amp; Emerald</option>
                  <option value="indigo_coral">Indigo &amp; Oranye</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-600">Tagline Bawah Banner</label>
                <input
                  value={form.promoTagline}
                  onChange={(e) => setForm({ ...form, promoTagline: e.target.value })}
                  className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-xl"
                  placeholder="Belanja Hemat Setiap Hari"
                />
              </div>
            </div>
          </div>

          {/* Running Text Ticker */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-display font-bold text-slate-900 text-sm">
                <Megaphone className="w-4 h-4 text-amber-500" /> Teks Berjalan Bawah (Running Text)
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-500 font-medium">Durasi Putar:</span>
                <input
                  type="number"
                  min={10}
                  max={60}
                  value={form.tickerSpeedSeconds}
                  onChange={(e) => setForm({ ...form, tickerSpeedSeconds: Number(e.target.value) })}
                  className="w-16 h-8 px-2 border border-slate-200 rounded-lg text-center font-num font-bold"
                />
                <span className="text-slate-400">dtk</span>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              Pisahkan tiap pengumuman dengan baris baru (Enter). Teks berjalan ini tampil di Customer Display maupun bar bawah Kasir.
            </p>
            <textarea
              rows={4}
              value={tickerDraft}
              onChange={(e) => setTickerDraft(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl leading-relaxed"
              placeholder="Promo Spesial Akhir Tahun!..."
            />
          </div>

          {/* Promo Slideshow Banner Rotation */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-display font-bold text-slate-900 text-sm">
                <Sparkles className="w-4 h-4 text-[#126AB2]" /> Slideshow Banner Promo
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-500 font-medium">Ganti Tiap:</span>
                <input
                  type="number"
                  min={3}
                  max={30}
                  value={form.slideIntervalSeconds ?? 5}
                  onChange={(e) => setForm({ ...form, slideIntervalSeconds: Number(e.target.value) })}
                  className="w-16 h-8 px-2 border border-slate-200 rounded-lg text-center font-num font-bold"
                />
                <span className="text-slate-400">dtk</span>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              Pisahkan tiap slide banner dengan baris baru (Enter). Akan berganti otomatis pada kartu promo layar pelanggan.
            </p>
            <textarea
              rows={3}
              value={slidesDraft}
              onChange={(e) => setSlidesDraft(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl leading-relaxed"
              placeholder="DISKON MEMBER HINGGA 5% SETIAP HARI&#10;TERIMA PEMBAYARAN TUNAI & QRIS"
            />
          </div>

          {/* Upload Poster Promo (Max 4 Images) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display font-bold text-slate-900 text-sm">
                <ImageIcon className="w-4 h-4 text-[#EC248C]" /> Upload Poster Promo (Maks. 4 Gambar)
              </div>
              <span className="text-[11px] font-bold text-slate-500 font-num">
                {(form.promoPosters || []).length}/4 Poster
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Poster yang diunggah akan berganti otomatis di area promo Customer Display. Cocok untuk banner diskon produk atau katalog mingguan.
            </p>

            <label
              className={`flex items-center justify-center gap-2 h-10 px-3 border border-dashed rounded-xl font-semibold transition-colors ${
                (form.promoPosters || []).length >= 4
                  ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-pink-50/50 border-[#EC248C]/40 text-[#EC248C] hover:bg-pink-50 cursor-pointer'
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>
                {(form.promoPosters || []).length >= 4
                  ? 'Maksimal 4 Poster Tercapai'
                  : 'Pilih / Upload Gambar Poster (JPG/PNG)...'}
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={(form.promoPosters || []).length >= 4}
                className="hidden"
                onChange={(e) => {
                  void handleUploadPoster(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>

            {posterUploadErr && (
              <p className="text-[11px] text-rose-600 font-semibold">{posterUploadErr}</p>
            )}

            {(form.promoPosters || []).length > 0 && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                {(form.promoPosters || []).map((poster) => (
                  <div
                    key={poster.id}
                    className="border border-slate-200 rounded-xl p-2 bg-slate-50 space-y-2"
                  >
                    <div className="relative aspect-[16/10] bg-white rounded-lg overflow-hidden border border-slate-200">
                      <img
                        src={poster.dataUrl}
                        alt={poster.name}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            promoPosters: (prev.promoPosters || []).filter((p) => p.id !== poster.id),
                          }))
                        }
                        title="Hapus poster"
                        className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-white/90 text-rose-600 hover:bg-rose-50 shadow-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      value={poster.name}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          promoPosters: (prev.promoPosters || []).map((p) =>
                            p.id === poster.id ? { ...p, name: e.target.value } : p,
                          ),
                        }))
                      }
                      placeholder="Judul poster"
                      className="w-full h-7 px-2 bg-white border border-slate-200 rounded-lg text-[11px] font-medium"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: QRIS + Loyalty Point Settings */}
        <div className="lg:col-span-6 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-display font-bold text-slate-900 text-sm">
                <QrCode className="w-4 h-4 text-[#0B47A9]" /> Kode / Upload QRIS Toko
              </div>
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.showQris}
                  onChange={(e) => setForm({ ...form, showQris: e.target.checked })}
                />
                Tampilkan QRIS
              </label>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 items-start">
              <div className="flex-1 space-y-3 w-full">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-600">Label QRIS</label>
                    <input
                      value={form.qrisMethodLabel}
                      onChange={(e) => setForm({ ...form, qrisMethodLabel: e.target.value })}
                      className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-xl"
                      placeholder="QRIS"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Teks Bawah QR</label>
                    <input
                      value={form.qrisCaption}
                      onChange={(e) => setForm({ ...form, qrisCaption: e.target.value })}
                      className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-xl"
                      placeholder="Scan QRIS di Sini"
                    />
                  </div>
                </div>

                {/* Upload Gambar QRIS Toko */}
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0B47A9]">Upload Gambar QRIS Toko (PNG/JPG)</span>
                    {form.qrisImageDataUrl && (
                      <button
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, qrisImageDataUrl: '' }))}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                      >
                        <Trash2 className="w-3 h-3" /> Hapus Gambar
                      </button>
                    )}
                  </div>
                  <label className="flex items-center justify-center gap-2 h-9 px-3 bg-white border border-dashed border-blue-400 rounded-lg cursor-pointer hover:bg-blue-50 font-semibold text-[#126AB2]">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{form.qrisImageDataUrl ? 'Ganti Gambar QRIS Toko...' : 'Pilih / Upload Foto QRIS Toko...'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleUploadQris(file);
                      }}
                    />
                  </label>
                  {qrisUploadErr && <p className="text-[11px] text-rose-600 font-semibold">{qrisUploadErr}</p>}
                  <p className="text-[10.5px] text-slate-500">
                    Jika gambar QRIS diupload, gambar tersebut akan tampil di Customer Display &amp; Modal Pembayaran QRIS menggantikan QR generator.
                  </p>
                </div>

                <div>
                  <label className="font-semibold text-slate-600">Atau Isi Data String QRIS Statis</label>
                  <textarea
                    rows={2}
                    value={form.qrisPayload}
                    onChange={(e) => setForm({ ...form, qrisPayload: e.target.value })}
                    className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-xl font-mono text-[11px]"
                    placeholder="Tempelkan payload string QRIS statis toko Anda..."
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col items-center shrink-0 mx-auto sm:mx-0">
                <div className="p-2 bg-white rounded-xl border border-slate-200">
                  {form.qrisImageDataUrl ? (
                    <img
                      src={form.qrisImageDataUrl}
                      alt="QRIS Toko"
                      className="w-24 h-24 object-contain rounded-md"
                    />
                  ) : (
                    <QRCodeSVG
                      value={form.qrisPayload?.trim() || 'RFD STORE QRIS'}
                      size={96}
                      level="M"
                    />
                  )}
                </div>
                <span className="mt-1.5 text-[10.5px] font-bold text-slate-600">
                  {form.qrisCaption || 'Scan QRIS di Sini'}
                </span>
              </div>
            </div>
          </div>

          {/* Loyalty Points Exchange Configuration */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-display font-bold text-slate-900 text-sm">
                <Gift className="w-4 h-4 text-emerald-600" /> Poin Pelanggan &amp; Penukaran di Kasir
              </div>
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.showPointsInfo}
                  onChange={(e) => setForm({ ...form, showPointsInfo: e.target.checked })}
                />
                Tampilkan Poin di Display
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-600">Nilai Tukar 1 Poin (Rp)</label>
                <input
                  type="number"
                  min={1}
                  value={form.pointRedeemValue}
                  onChange={(e) => setForm({ ...form, pointRedeemValue: Number(e.target.value) })}
                  className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-xl font-num font-bold"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Contoh: 50 poin ditukar = potongan{' '}
                  <strong className="font-num text-emerald-700">
                    {formatRupiah(50 * (Number(form.pointRedeemValue) || 100))}
                  </strong>
                </p>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Label Default Pelanggan Umum</label>
                <input
                  value={form.defaultCustomerLabel}
                  onChange={(e) => setForm({ ...form, defaultCustomerLabel: e.target.value })}
                  className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-xl"
                  placeholder="Pelanggan Umum"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Atur perolehan poin per Rp belanja di tab <strong>Setup Toko &amp; Fitur</strong> (saat ini:{' '}
                  <span className="font-num font-semibold">{formatRupiah(store.pointsPerRupiah)}/pt</span>).
                </p>
              </div>
            </div>
          </div>

          {/* Save & Reset Bar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setForm(DEFAULT_CUSTOMER_DISPLAY_CONFIG);
                setTickerDraft(DEFAULT_CUSTOMER_DISPLAY_CONFIG.tickerMessages.join('\n'));
                setSlidesDraft((DEFAULT_CUSTOMER_DISPLAY_CONFIG.promoSlides || []).join('\n'));
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Default
            </button>

            <div className="flex items-center gap-3">
              {savedOk && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <Check className="w-4 h-4" /> Pengaturan tersimpan
                </span>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 h-9 px-5 bg-[#126AB2] hover:bg-[#0E5590] disabled:opacity-50 text-white font-semibold rounded-xl shadow-xs whitespace-nowrap"
              >
                <Save className="w-4 h-4" /> {saving ? 'Menyimpan...' : 'Simpan Pengaturan Display'}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Live Preview Modal */}
      {showLivePreview && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 p-3 sm:p-5 flex items-center justify-center backdrop-blur-xs">
          <div className="w-full max-w-6xl h-[88vh]">
            <CustomerDisplayScreen
              liveState={samplePreviewState}
              config={buildPayload()}
              isModal={true}
              onClose={() => setShowLivePreview(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
