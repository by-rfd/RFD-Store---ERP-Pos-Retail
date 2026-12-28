import {
  ChevronRight,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallPromptProps {
  storeName?: string;
  variant?: 'button' | 'banner' | 'menuRow';
  primaryColor?: string;
  className?: string;
}

export function PWAInstallPrompt({
  storeName = 'RFD Store',
  variant = 'button',
  primaryColor = '#126AB2',
  className = '',
}: PWAInstallPromptProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [guideTab, setGuideTab] = useState<'android' | 'iphone'>(isIOS ? 'iphone' : 'android');
  const [bannerDismissed, setBannerDismissed] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleTriggerInstall = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setGuideTab(isIOS ? 'iphone' : 'android');
    setShowGuide(true);
  };

  const renderGuideModal = () =>
    showGuide ? (
      <div
        className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
        onClick={() => setShowGuide(false)}
      >
        <div
          className="w-full max-w-sm rounded-2xl bg-white shadow-2xl overflow-hidden text-slate-900"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            style={{ backgroundColor: primaryColor }}
            className="px-5 py-4 text-white flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white p-1.5 shrink-0 flex items-center justify-center">
                <img
                  src="/pwa-192x192.png"
                  alt={storeName}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-black truncate">Instal Aplikasi {storeName}</h3>
                <p className="text-[11px] text-blue-100">Cepat, ringan &amp; tampil seperti aplikasi native</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 shrink-0"
              aria-label="Tutup panduan instal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-3.5 text-xs">
            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setGuideTab('android')}
                className={`h-8 rounded-lg font-bold transition-colors ${
                  guideTab === 'android'
                    ? 'bg-white text-[#126AB2] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Android (Chrome)
              </button>
              <button
                type="button"
                onClick={() => setGuideTab('iphone')}
                className={`h-8 rounded-lg font-bold transition-colors ${
                  guideTab === 'iphone'
                    ? 'bg-white text-[#126AB2] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                iPhone (Safari)
              </button>
            </div>

            {guideTab === 'android' ? (
              <ol className="space-y-2.5 text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#EDF5FC] text-[#126AB2] font-num font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Buka halaman <strong>Website Order</strong> ini di browser{' '}
                    <strong>Google Chrome</strong> (atau Edge).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#EDF5FC] text-[#126AB2] font-num font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span className="flex flex-wrap items-center gap-1">
                    Ketuk ikon menu titik tiga
                    <MoreVertical className="w-3.5 h-3.5 inline text-slate-900" /> di pojok kanan atas.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#EDF5FC] text-[#126AB2] font-num font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    Pilih <strong>Instal aplikasi</strong> atau{' '}
                    <strong>Tambahkan ke layar utama</strong>, lalu ketuk <strong>Instal</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#EDF5FC] text-[#126AB2] font-num font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Buka halaman ini menggunakan browser <strong>Safari</strong> di iPhone / iPad.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#EDF5FC] text-[#126AB2] font-num font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span className="flex flex-wrap items-center gap-1">
                    Ketuk tombol <strong>Bagikan (Share)</strong>
                    <Share className="w-3.5 h-3.5 inline text-[#126AB2]" /> di toolbar bawah Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#EDF5FC] text-[#126AB2] font-num font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span className="flex flex-wrap items-center gap-1">
                    Gulir lalu pilih <strong>Tambah ke Layar Utama</strong>
                    <PlusSquare className="w-3.5 h-3.5 inline text-[#126AB2]" />, kemudian ketuk{' '}
                    <strong>Tambah</strong>.
                  </span>
                </li>
              </ol>
            )}

            {isInstallable && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await install();
                  if (ok) setShowGuide(false);
                }}
                style={{ backgroundColor: primaryColor }}
                className="w-full h-10 rounded-xl text-white font-extrabold flex items-center justify-center gap-2 hover:opacity-95"
              >
                <Download className="w-4 h-4" />
                Instal Otomatis Sekarang
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
            >
              Mengerti
            </button>
          </div>
        </div>
      </div>
    ) : null;

  if (variant === 'banner') {
    if (bannerDismissed) return null;
    return (
      <>
        <div
          className={`bg-white border border-blue-200 rounded-2xl p-3 flex items-center gap-3 shadow-xs ${className}`}
        >
          <div className="w-10 h-10 rounded-xl bg-[#EDF5FC] border border-blue-100 p-1 shrink-0 flex items-center justify-center">
            <img
              src="/pwa-192x192.png"
              alt={storeName}
              className="w-full h-full object-contain rounded-lg"
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-extrabold text-slate-900 truncate">
              Instal Aplikasi {storeName}
            </div>
            <div className="text-[10.5px] text-slate-500 truncate">
              {isIOS
                ? 'Pasang di layar utama iPhone via Safari'
                : isAndroid
                  ? 'Pasang langsung di HP Android tanpa Play Store'
                  : 'Akses belanja lebih cepat dari layar utama HP'}
            </div>
          </div>
          <button
            type="button"
            onClick={handleTriggerInstall}
            style={{ backgroundColor: primaryColor }}
            className="h-8 px-3 rounded-lg text-white text-[11px] font-extrabold flex items-center gap-1 shrink-0 hover:opacity-95"
          >
            <Download className="w-3.5 h-3.5" />
            Instal
          </button>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Sembunyikan banner instal"
            className="p-1 text-slate-400 hover:text-slate-600 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        {renderGuideModal()}
      </>
    );
  }

  if (variant === 'menuRow') {
    return (
      <>
        <button
          type="button"
          onClick={handleTriggerInstall}
          className={`w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 text-left ${className}`}
        >
          <div className="flex items-center gap-3">
            <Smartphone className="w-5 h-5 text-[#126AB2]" />
            <div>
              <div className="font-bold text-slate-900">Instal Aplikasi {storeName}</div>
              <div className="text-[11px] text-slate-500">
                Pasang di layar utama Android atau iPhone
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
        {renderGuideModal()}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleTriggerInstall}
        className={`inline-flex items-center gap-1.5 h-9 px-3 text-xs font-bold rounded-lg bg-white text-[#0B4575] border border-white/40 hover:bg-blue-50 whitespace-nowrap shrink-0 ${className}`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>Instal App</span>
      </button>
      {renderGuideModal()}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-16 md:bottom-4 left-3 z-[80] flex items-center gap-2 rounded-xl bg-[#0B4575] border border-[#FDD604] px-3 py-2 text-[11px] font-bold text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5 text-[#FDD604] shrink-0" />
      <span>Mode Offline — Menampilkan data tersimpan</span>
    </div>
  );
}
