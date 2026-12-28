import {
  Check,
  Clock,
  Copy,
  Gift,
  Maximize2,
  Megaphone,
  Minimize2,
  ReceiptText,
  Settings,
  ShoppingCart,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  CUSTOMER_DISPLAY_CHANNEL,
  CUSTOMER_DISPLAY_CFG_KEY,
  CUSTOMER_DISPLAY_LIVE_DOC_ID,
  CUSTOMER_DISPLAY_LIVE_KEY,
  DEFAULT_CUSTOMER_DISPLAY_CONFIG,
  readCachedCustomerDisplaySnapshot,
  type CustomerDisplayConfig,
  type CustomerDisplayLiveState,
} from '../lib/customerDisplayConfig';
import { db } from '../lib/firebase';
import { formatNumber, formatRupiah } from '../lib/format';
import { useStoreLogo } from '../lib/StoreLogoContext';

interface CustomerDisplayScreenProps {
  liveState: CustomerDisplayLiveState;
  config: CustomerDisplayConfig;
  isModal?: boolean;
  onClose?: () => void;
  onOpenSettings?: () => void;
}

const THEME_MAP: Record<
  CustomerDisplayConfig['accentTheme'],
  {
    headerGrad: string;
    tableHeadGrad: string;
    ctaGrad: string;
    footerGrad: string;
    pelangganBg: string;
    headlineAccent: string;
  }
> = {
  royal_magenta: {
    headerGrad: 'from-[#0D528C] via-[#126AB2] to-[#0E5590]',
    tableHeadGrad: 'from-[#126AB2] to-[#1A7AC9]',
    ctaGrad: 'from-[#EC248C] via-[#EC248C] to-[#CE1A78]',
    footerGrad: 'from-[#0B4575] via-[#126AB2] to-[#0B4575]',
    pelangganBg: 'bg-[#126AB2]',
    headlineAccent: 'text-[#EC248C]',
  },
  emerald_navy: {
    headerGrad: 'from-[#062E4E] via-[#0B4774] to-[#083659]',
    tableHeadGrad: 'from-[#0B4774] to-[#0E5D94]',
    ctaGrad: 'from-[#059669] via-[#10B981] to-[#047857]',
    footerGrad: 'from-[#052641] via-[#093C64] to-[#052641]',
    pelangganBg: 'bg-[#0B4774]',
    headlineAccent: 'text-[#059669]',
  },
  indigo_coral: {
    headerGrad: 'from-[#1E1B4B] via-[#312E81] to-[#1E1B4B]',
    tableHeadGrad: 'from-[#312E81] to-[#4338CA]',
    ctaGrad: 'from-[#EA580C] via-[#F97316] to-[#DC2626]',
    footerGrad: 'from-[#17153B] via-[#27246A] to-[#17153B]',
    pelangganBg: 'bg-[#312E81]',
    headlineAccent: 'text-[#EA580C]',
  },
};

export function CustomerDisplayScreen({
  liveState,
  config,
  isModal = false,
  onClose,
  onOpenSettings,
  needsAuthPrompt = false,
  onRequestAuth,
}: CustomerDisplayScreenProps & {
  needsAuthPrompt?: boolean;
  onRequestAuth?: () => void;
}) {
  const storeLogo = useStoreLogo();
  const [now, setNow] = useState(() => new Date());
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const posters = useMemo(
    () => (config.promoPosters || []).filter((p) => Boolean(p?.dataUrl)),
    [config.promoPosters],
  );

  const slides = useMemo(
    () => (config.promoSlides || []).map((s) => s.trim()).filter(Boolean),
    [config.promoSlides],
  );

  const totalRotationCount = posters.length > 0 ? posters.length : slides.length;

  useEffect(() => {
    if (totalRotationCount <= 1) return;
    const ms = Math.max(3, Number(config.slideIntervalSeconds) || 5) * 1000;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % totalRotationCount);
    }, ms);
    return () => window.clearInterval(timer);
  }, [totalRotationCount, config.slideIntervalSeconds]);

  useEffect(() => {
    const onFsChange = () => setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const theme = THEME_MAP[config.accentTheme || 'royal_magenta'] || THEME_MAP.royal_magenta;

  const formattedDate = useMemo(
    () =>
      now.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    [now],
  );

  const formattedTime = useMemo(() => {
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss} WIB`;
  }, [now]);

  const totalItemQty = useMemo(
    () => liveState.items.reduce((sum, item) => sum + item.qty, 0),
    [liveState.items],
  );

  const tickerText = useMemo(() => {
    const cleaned = config.tickerMessages.map((t) => t.trim()).filter(Boolean);
    if (cleaned.length === 0) return 'Selamat Berbelanja di RFD Store · Terima kasih atas kunjungan Anda';
    return cleaned.join('   •   ');
  }, [config.tickerMessages]);

  const paymentLabelMap: Record<CustomerDisplayLiveState['paymentMethod'], string> = {
    tunai: 'TUNAI',
    qris: config.qrisMethodLabel || 'QRIS',
    ewallet: 'E-WALLET',
    transfer: 'TRANSFER',
    piutang: 'PIUTANG',
  };

  const dualScreenUrl = `${window.location.origin}${window.location.pathname}?display=customer`;

  const handleCopyDualUrl = () => {
    void navigator.clipboard?.writeText(dualScreenUrl);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 2200);
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore if iframe disallows fullscreen
    }
  };

  const qrisValue =
    config.qrisPayload?.trim() ||
    `RFD-STORE|${liveState.invoicePreview}|RP${liveState.grandTotal}`;

  const activePoster = posters.length > 0 ? posters[slideIndex % posters.length] : null;

  return (
    <div className={`flex flex-col ${isModal ? 'w-full h-full rounded-2xl' : 'w-screen h-screen'} bg-[#EDF3FC] text-slate-900 select-none overflow-hidden font-sans`}>
      {/* 1. TOP FULL-WIDTH DEEP-BLUE HEADER */}
      <header
        className={`relative bg-gradient-to-r ${theme.headerGrad} text-white px-5 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-4 shadow-md shrink-0`}
      >
        <div className="flex flex-wrap items-center gap-4 lg:gap-6 min-w-0">
          {/* Logo Brand (White & Pink Transparent + Left/Right Flick Animation) */}
          <div className="flex items-center gap-3 shrink-0">
            <img
              src="/assets/rfd_store_white_tp.png"
              alt={liveState.storeName || 'RFD Store'}
              className="h-10 lg:h-11 w-auto object-contain rfd-logo-display-flick"
            />
          </div>

          <div className="hidden sm:block h-8 w-px bg-white/25" />

          {/* Cashier Info */}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <User className="w-4 h-4 text-white" />
            </div>
            <div className="leading-tight">
              <div className="text-[11px] text-blue-100 font-medium">Kasir:</div>
              <div className="text-sm lg:text-base font-display font-bold tracking-tight">
                {liveState.cashierName || 'Kasir RFD'}
              </div>
            </div>
          </div>

          <div className="hidden md:block h-8 w-px bg-white/25" />

          {/* Transaction No */}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <ReceiptText className="w-4 h-4 text-white" />
            </div>
            <div className="leading-tight">
              <div className="text-[11px] text-blue-100 font-medium">No. Transaksi:</div>
              <div className="text-sm lg:text-base font-num font-bold tracking-tight tabular-nums">
                {liveState.invoicePreview}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Clock + Controls */}
        <div className="flex items-center gap-3 shrink-0 ml-auto">
          <div className="flex items-center gap-2.5 bg-[#072B4B]/70 border border-[#FDD604]/55 rounded-2xl px-3.5 py-1.5 shadow-sm">
            <div className="w-9 h-9 rounded-full border-2 border-[#FDD604] bg-[#FDD604]/20 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4 text-[#FDD604]" />
            </div>
            <div className="text-right leading-tight">
              <div className="text-[11.5px] font-semibold text-[#FDD604]">{formattedDate}</div>
              <div className="text-base lg:text-lg font-num font-black text-white tabular-nums tracking-wide">
                {formattedTime}
              </div>
            </div>
          </div>

          {/* Discreet Utility Buttons */}
          <div className="flex items-center gap-1.5 pl-2 border-l border-white/20">
            {needsAuthPrompt && onRequestAuth && (
              <button
                type="button"
                onClick={onRequestAuth}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[#FDD604] hover:bg-[#eab308] text-[#0D528C] text-[11px] font-extrabold transition-colors whitespace-nowrap"
              >
                Hubungkan Akun Toko
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyDualUrl}
              title="Salin tautan layar ke-2 (monitor eksternal)"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-white/12 hover:bg-white/20 text-[11px] font-semibold text-white transition-colors whitespace-nowrap"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden xl:inline">{copiedUrl ? 'Tautan Disalin' : 'Link Layar 2'}</span>
            </button>

            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                title="Pengaturan Display Customer"
                className="w-8 h-8 rounded-lg bg-white/12 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
              >
                <Settings className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              title={isBrowserFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
              className="w-8 h-8 rounded-lg bg-white/12 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            >
              {isBrowserFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {isModal && onClose && (
              <button
                type="button"
                onClick={onClose}
                title="Tutup Pratinjau Display"
                className="w-8 h-8 rounded-lg bg-rose-500/80 hover:bg-rose-500 flex items-center justify-center text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 2. MAIN WORKSPACE: LEFT PROMO + CUSTOMER/QRIS | RIGHT CART + MAGENTA TOTAL */}
      <main className="flex-1 min-h-0 p-3.5 lg:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 overflow-y-auto lg:overflow-hidden">
        {/* LEFT COLUMN (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-3.5 min-h-0">
          {/* Promo Showcase Card */}
          <div
            className={`relative flex-1 min-h-[185px] rounded-3xl bg-gradient-to-br from-[#F7FAFF] via-white to-[#E6F0FE] border border-blue-200/70 shadow-sm overflow-hidden flex flex-col justify-between ${
              config.showPromo && activePoster ? 'p-2' : 'p-4 lg:p-5'
            }`}
          >
            {!(config.showPromo && activePoster) && (
              <>
                <div className="pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full bg-blue-100/70" />
                <div className="pointer-events-none absolute -bottom-12 -left-10 w-40 h-40 rounded-full bg-blue-600/15" />
                <div className="pointer-events-none absolute top-4 left-5 w-4 h-4 rotate-12 bg-amber-400 rounded-xs opacity-90" />
                <div className="pointer-events-none absolute top-8 left-12 w-3 h-3 -rotate-12 bg-blue-600 rounded-xs opacity-80" />
                <div className="pointer-events-none absolute bottom-20 right-6 w-3.5 h-3.5 rotate-45 bg-[#E11D74] rounded-xs opacity-80" />
              </>
            )}

            {config.showPromo && activePoster ? (
              <div className="relative z-10 flex-1 w-full h-full min-h-[165px] rounded-2xl overflow-hidden bg-slate-900 flex items-center justify-center">
                <img
                  src={activePoster.dataUrl}
                  alt={activePoster.name || 'Poster Promo'}
                  className="w-full h-full object-contain bg-slate-950"
                />
                {activePoster.name && (
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                    <span className="px-3 py-1 rounded-lg bg-slate-950/75 text-white text-xs font-bold backdrop-blur-xs truncate">
                      {activePoster.name}
                    </span>
                    {posters.length > 1 && (
                      <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-950/65">
                        {posters.map((p, idx) => (
                          <span
                            key={p.id}
                            className={`h-1.5 rounded-full transition-all ${
                              idx === slideIndex % posters.length ? 'w-4 bg-[#FDD604]' : 'w-1.5 bg-white/50'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : config.showPromo ? (
              <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center">
                <div className="text-base lg:text-xl font-display font-extrabold italic tracking-wide text-[#0B3C96] uppercase">
                  {config.promoHeader || 'PROMO SPESIAL'}
                </div>
                <div
                  className={`text-3xl sm:text-4xl xl:text-[42px] font-display font-black italic tracking-tight leading-none mt-0.5 uppercase drop-shadow-xs ${theme.headlineAccent}`}
                >
                  {config.promoMainTitle || 'AKHIR TAHUN'}
                </div>

                {/* Cart Graphic + Yellow Discount Badge */}
                <div className="mt-4 lg:mt-5 flex items-center justify-center gap-4 lg:gap-6 w-full">
                  {/* Stylized Shopping Cart Illustration */}
                  <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                    <div className="flex flex-col gap-1.5 items-end">
                      <span className="w-6 h-1 rounded-full bg-[#FDD604]" />
                      <span className="w-9 h-1 rounded-full bg-[#FDD604]" />
                      <span className="w-5 h-1 rounded-full bg-[#FDD604]" />
                    </div>
                    <div className="w-20 h-20 lg:w-24 lg:h-24 rounded-2xl bg-[#126AB2]/10 border border-[#126AB2]/20 flex items-center justify-center text-[#126AB2] shadow-inner">
                      <ShoppingCart className="w-12 h-12 lg:w-14 lg:h-14 stroke-[2.2]" />
                    </div>
                  </div>

                  {/* Yellow Burst Discount Card */}
                  <div className="relative bg-[#FDD604] text-[#0D528C] rounded-2xl px-6 py-3.5 shadow-md border-2 border-[#f0c800] transform -rotate-2">
                    <div className="text-xs lg:text-sm font-display font-extrabold uppercase tracking-wider">
                      {config.promoLabel || 'DISKON S/D'}
                    </div>
                    <div className="text-4xl lg:text-5xl font-num font-black leading-none tracking-tight my-0.5">
                      {config.promoDiscountBadge || '25%'}
                    </div>
                    <div className="mt-1.5 inline-block bg-[#126AB2] text-white text-[11px] lg:text-xs font-display font-extrabold uppercase tracking-widest px-4 py-1 rounded-md shadow-xs">
                      {config.promoBadgeSub || 'ALL ITEMS'}
                    </div>
                  </div>
                </div>

                {/* Tagline & Slideshow Banner */}
                <div className="mt-4 lg:mt-5 space-y-2">
                  <div className="text-base lg:text-lg font-display font-bold italic text-[#126AB2]">
                    "{config.promoTagline || 'Belanja Hemat Setiap Hari'}"
                  </div>
                  <div className="mx-auto h-1 w-40 rounded-full bg-gradient-to-r from-[#FDD604] via-[#EC248C] to-transparent" />
                  {slides.length > 0 && (
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/90 border border-blue-200 shadow-xs text-[11px] font-bold text-[#0B3C96]">
                      <span className="w-2 h-2 rounded-full bg-[#EC248C] animate-pulse" />
                      <span>{slides[slideIndex % slides.length]}</span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center gap-3">
                <img
                  src={storeLogo}
                  alt={liveState.storeName}
                  className="h-24 w-auto object-contain rfd-logo-display-flick"
                />
                <div className="text-xl font-display font-extrabold text-[#0B3C96]">
                  Selamat Datang di {liveState.storeName || 'RFD Store'}
                </div>
                <p className="text-sm text-slate-600 max-w-xs">{config.promoTagline}</p>
              </div>
            )}
          </div>

          {/* Bottom-Left Customer, Member Points, Payment & Large Scannable QRIS Card */}
          <div className="bg-white border border-blue-200/80 rounded-2xl shadow-sm p-3.5 lg:p-4 flex flex-col sm:flex-row items-stretch justify-between gap-4 shrink-0">
            {/* Left stack: Customer + Member Points + Payment Method */}
            <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className={`${theme.pelangganBg} text-white rounded-xl px-3 py-1.5 flex items-center gap-2`}>
                  <User className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-xs font-semibold">Pelanggan :</span>
                </div>
                <div className="px-0.5">
                  <div className="text-lg lg:text-xl font-display font-extrabold text-[#08388C] truncate">
                    {liveState.customerName || config.defaultCustomerLabel || 'Pelanggan Umum'}
                  </div>
                  {config.showPointsInfo && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-num font-bold px-2 py-0.5 rounded-md bg-blue-50 text-[#0B47A9] border border-blue-200">
                        <Gift className="w-3 h-3" />
                        {formatNumber(liveState.customerPoints)} pt
                      </span>
                      {liveState.pointsUsed > 0 && (
                        <span className="inline-flex items-center text-[11px] font-num font-bold px-2 py-0.5 rounded-md bg-pink-50 text-[#E11D74] border border-pink-200">
                          Tukar -{formatNumber(liveState.pointsUsed)} pt
                        </span>
                      )}
                      {liveState.pointsEarned > 0 && (
                        <span className="inline-flex items-center text-[11px] font-num font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                          +{formatNumber(liveState.pointsEarned)} pt baru
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Method */}
              <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <div className="text-[11px] font-semibold text-[#0B3C96] mb-1">Metode Pembayaran :</div>
                  <div className="inline-block px-3.5 py-1.5 rounded-xl border-2 border-[#0B47A9]/25 bg-blue-50/75 text-[#0B47A9] font-display font-black tracking-wider text-base">
                    {paymentLabelMap[liveState.paymentMethod] || 'QRIS'}
                  </div>
                </div>
                {liveState.paidAmount > 0 && (
                  <div className="text-right">
                    <div className="text-[10.5px] font-semibold text-slate-400">Dibayar</div>
                    <div className="text-sm font-num font-bold text-emerald-700">
                      {formatRupiah(liveState.paidAmount)}
                    </div>
                    {liveState.splitPayments && liveState.splitPayments.length > 1 && (
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {liveState.splitPayments.map((sp) => `${sp.method.toUpperCase()} ${formatRupiah(sp.amount)}`).join(' + ')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Enlarged Scannable QRIS Code (Uploaded Image or Generated QR) */}
            {config.showQris && (
              <div className="flex flex-col items-center justify-center shrink-0 sm:pl-4 sm:border-l border-slate-200">
                <div className="relative p-2.5 bg-white rounded-2xl border-2 border-[#126AB2]/35 shadow-sm flex items-center justify-center">
                  {config.qrisImageDataUrl ? (
                    <img
                      src={config.qrisImageDataUrl}
                      alt="QRIS Toko"
                      className="w-36 h-36 xl:w-44 xl:h-44 object-contain rounded-lg"
                    />
                  ) : (
                    <div className="w-36 h-36 xl:w-40 xl:h-40 flex items-center justify-center">
                      <QRCodeSVG
                        value={qrisValue}
                        size={160}
                        level="M"
                        bgColor="#FFFFFF"
                        fgColor="#0F172A"
                        className="w-full h-full"
                      />
                    </div>
                  )}
                </div>
                <span className="mt-1.5 text-xs font-display font-extrabold text-[#0B47A9] tracking-tight text-center">
                  {config.qrisCaption || 'Scan QRIS di Sini'}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (7 cols): CART TABLE + SUMMARY + MAGENTA TOTAL */}
        <div className="lg:col-span-7 flex flex-col gap-3.5 min-h-0">
          {/* Shopping List Panel */}
          <div className="flex-1 min-h-[260px] bg-white border border-blue-200/80 rounded-3xl shadow-sm overflow-hidden flex flex-col">
            {/* Panel Header */}
            <div
              className={`bg-gradient-to-r ${theme.tableHeadGrad} text-white px-5 py-3 flex items-center justify-between shrink-0`}
            >
              <div className="flex items-center gap-3">
                <ShoppingCart className="w-5 h-5" />
                <h2 className="text-base lg:text-lg font-display font-bold tracking-tight">
                  Daftar Belanja <span className="mx-1.5 opacity-70">•</span>{' '}
                  <span className="font-num">{formatNumber(totalItemQty)} Item</span>
                </h2>
              </div>
              <div className="text-xs font-medium text-blue-100">
                {liveState.items.length} baris produk
              </div>
            </div>

            {/* Items Table */}
            <div className="flex-1 min-h-0 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-xs font-display font-bold text-[#08388C] z-10">
                  <tr>
                    <th className="py-2.5 pl-5 pr-2 w-10">No</th>
                    <th className="py-2.5 px-2">Nama Barang</th>
                    <th className="py-2.5 px-2 text-center w-16">Qty</th>
                    <th className="py-2.5 px-3 text-right w-28">Harga</th>
                    <th className="py-2.5 pl-3 pr-5 text-right w-32">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs lg:text-sm">
                  {liveState.items.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-16 text-center">
                        <div className="flex flex-col items-center justify-center text-slate-400 gap-2">
                          <ShoppingCart className="w-9 h-9 text-blue-200" />
                          <div className="font-display font-bold text-slate-600 text-sm">
                            Menunggu Item Belanja
                          </div>
                          <p className="text-xs text-slate-400">
                            Daftar barang yang dipindai kasir akan tampil di layar ini secara otomatis.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    liveState.items.map((item, idx) => (
                      <tr key={`${item.name}-${idx}`} className="hover:bg-blue-50/40 transition-colors">
                        <td className="py-2.5 pl-5 pr-2 font-num text-slate-500 font-semibold">{idx + 1}</td>
                        <td className="py-2.5 px-2">
                          <div className="font-semibold text-slate-900 leading-snug">{item.name}</div>
                          {item.discount && item.discount > 0 ? (
                            <div className="text-[11px] font-num text-rose-600">
                              Potongan item: -{formatRupiah(item.discount)}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-2 text-center font-num font-bold text-slate-800">
                          {item.qty} <span className="text-[11px] font-sans font-normal text-slate-500">{item.unitName}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-num text-slate-700 font-medium">
                          {formatRupiah(item.unitPrice)}
                        </td>
                        <td className="py-2.5 pl-3 pr-5 text-right font-num font-bold text-slate-900">
                          {formatRupiah(item.subtotal)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Light-Blue Summary Breakdown */}
            <div className="bg-[#DCEBFE]/85 border-t border-blue-200/80 px-5 py-3 space-y-1 text-xs lg:text-sm shrink-0">
              <div className="flex items-center justify-between text-slate-800 font-semibold">
                <span>Subtotal</span>
                <span className="font-num font-bold text-slate-900">{formatRupiah(liveState.subtotal)}</span>
              </div>

              {liveState.memberDiscountAmount > 0 && (
                <div className="flex items-center justify-between text-[#08388C] font-semibold">
                  <span>Diskon Member ({liveState.memberDiscountPercent}%)</span>
                  <span className="font-num font-bold">-{formatRupiah(liveState.memberDiscountAmount)}</span>
                </div>
              )}

              {liveState.pointsDiscountAmount > 0 && (
                <div className="flex items-center justify-between text-[#E11D74] font-semibold">
                  <span>Tukar Poin ({formatNumber(liveState.pointsUsed)} pt)</span>
                  <span className="font-num font-bold">-{formatRupiah(liveState.pointsDiscountAmount)}</span>
                </div>
              )}

              {liveState.generalDiscountAmount > 0 && (
                <div className="flex items-center justify-between text-slate-700 font-semibold">
                  <span>Diskon Tambahan</span>
                  <span className="font-num font-bold">-{formatRupiah(liveState.generalDiscountAmount)}</span>
                </div>
              )}

              {liveState.taxEnabled && liveState.taxAmount > 0 && (
                <div className="flex items-center justify-between text-slate-700 font-semibold">
                  <span>PPN ({liveState.taxRate}%)</span>
                  <span className="font-num font-bold">{formatRupiah(liveState.taxAmount)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Vibrant Magenta/Pink Total Bayar Card */}
          <div
            className={`bg-gradient-to-r ${theme.ctaGrad} text-white rounded-2xl px-6 py-4 shadow-lg flex flex-wrap items-center justify-between gap-4 shrink-0`}
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-white/18 flex items-center justify-center shrink-0">
                <Wallet className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-lg lg:text-2xl font-display font-extrabold tracking-tight">Total Bayar</span>
                  {liveState.isCompleted && (
                    <span className="px-2.5 py-0.5 rounded-md bg-[#FDD604] text-[#0D528C] font-display font-black text-[11px] uppercase tracking-wider">
                      LUNAS · TERIMA KASIH
                    </span>
                  )}
                </div>
                {liveState.changeAmount > 0 && (
                  <div className="text-xs font-num font-bold text-pink-100 mt-0.5">
                    Kembali: {formatRupiah(liveState.changeAmount)}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-5 ml-auto">
              <div className="hidden sm:block h-9 w-0.5 bg-white/35 rounded-full" />
              <div className="text-3xl sm:text-4xl lg:text-[42px] font-num font-black tracking-tight leading-none">
                {formatRupiah(liveState.grandTotal)}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* 3. BOTTOM NAVY RUNNING TICKER BAR */}
      <footer
        className={`relative bg-gradient-to-r ${theme.footerGrad} text-white px-5 py-2.5 flex items-center gap-3 overflow-hidden shrink-0`}
      >
        <div className="flex items-center gap-2 shrink-0 z-10 bg-[#FDD604] text-[#0D528C] px-2.5 py-1 rounded-lg font-display font-extrabold text-xs shadow-xs">
          <Megaphone className="w-4 h-4" />
          <span className="hidden sm:inline uppercase tracking-wide">Info</span>
        </div>

        <div className="flex-1 overflow-hidden relative">
          <div
            className="animate-rfd-marquee text-xs lg:text-sm font-medium text-blue-50 tracking-wide"
            style={{ '--marquee-duration': `${Math.max(10, config.tickerSpeedSeconds || 24)}s` } as CSSProperties}
          >
            <span className="pr-16">{tickerText}</span>
            <span className="pr-16" aria-hidden="true">
              {tickerText}
            </span>
          </div>
        </div>

        {/* Diagonal Yellow & Pink Accent Stripes */}
        <div className="hidden md:flex items-center gap-1.5 shrink-0 pr-1 opacity-95">
          <span className="w-2 h-6 bg-[#FDD604] -skew-x-12 rounded-xs" />
          <span className="w-2 h-6 bg-[#EC248C] -skew-x-12 rounded-xs" />
        </div>
      </footer>
    </div>
  );
}

/* =====================================================================
 * STANDALONE DUAL-MONITOR ROUTE (?display=customer)
 * ===================================================================== */
export function StandaloneCustomerDisplay({
  storeName,
  fallbackConfig,
  uid,
  authReady = true,
  onLogin,
}: {
  storeName?: string;
  fallbackConfig?: CustomerDisplayConfig;
  uid?: string;
  authReady?: boolean;
  onLogin?: () => void;
}) {
  const initial = useMemo(() => readCachedCustomerDisplaySnapshot(), []);
  const [config, setConfig] = useState<CustomerDisplayConfig>(fallbackConfig || initial.config);
  const [liveState, setLiveState] = useState<CustomerDisplayLiveState>(
    initial.state || {
      storeName: storeName || 'RFD Store',
      invoicePreview: '#RFD-MENUNGGU',
      cashierName: 'Kasir RFD',
      branchName: 'PUSAT',
      customerName: 'Pelanggan Umum',
      customerMemberType: 'umum',
      customerPoints: 0,
      pointsUsed: 0,
      pointsEarned: 0,
      paymentMethod: 'qris',
      items: [],
      subtotal: 0,
      memberDiscountAmount: 0,
      memberDiscountPercent: 0,
      pointsDiscountAmount: 0,
      generalDiscountAmount: 0,
      discountTotal: 0,
      taxEnabled: false,
      taxRate: 11,
      taxAmount: 0,
      grandTotal: 0,
      paidAmount: 0,
      changeAmount: 0,
      updatedAt: Date.now(),
    },
  );

  useEffect(() => {
    if (fallbackConfig) {
      setConfig(fallbackConfig);
    }
  }, [fallbackConfig]);

  // Real-time Firestore onSnapshot listener (works across partitioned iframes, tabs, & monitors)
  useEffect(() => {
    if (!uid) return;
    const liveRef = doc(db, 'stores', uid, 'moduleRecords', CUSTOMER_DISPLAY_LIVE_DOC_ID);
    const unsubLive = onSnapshot(
      liveRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as { payloadJson?: string };
        if (data?.payloadJson) {
          try {
            const parsed = JSON.parse(data.payloadJson) as CustomerDisplayLiveState;
            setLiveState((prev) => (parsed.updatedAt >= (prev.updatedAt || 0) ? parsed : prev));
          } catch {
            // ignore malformed JSON
          }
        }
      },
      () => {
        // ignore transient snapshot errors
      },
    );

    const cfgQuery = query(
      collection(db, 'stores', uid, 'moduleRecords'),
      where('ownerId', '==', uid),
      where('module', '==', 'app_settings'),
      limit(20),
    );
    const unsubCfg = onSnapshot(
      cfgQuery,
      (snap) => {
        const cfgDoc = snap.docs.find((d) => (d.data() as { code?: string }).code === 'CUSTOMER_DISPLAY_CFG');
        if (cfgDoc) {
          const data = cfgDoc.data() as { payloadJson?: string };
          if (data?.payloadJson) {
            try {
              const parsed = JSON.parse(data.payloadJson) as Partial<CustomerDisplayConfig>;
              setConfig((prev) => ({
                ...DEFAULT_CUSTOMER_DISPLAY_CONFIG,
                ...parsed,
                qrisImageDataUrl: parsed.qrisImageDataUrl || prev.qrisImageDataUrl || '',
              }));
            } catch {
              // ignore
            }
          }
        }
      },
      () => {
        // ignore
      },
    );

    return () => {
      unsubLive();
      unsubCfg();
    };
  }, [uid]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === CUSTOMER_DISPLAY_LIVE_KEY && e.newValue) {
        try {
          setLiveState(JSON.parse(e.newValue) as CustomerDisplayLiveState);
        } catch {
          // ignore
        }
      }
      if (e.key === CUSTOMER_DISPLAY_CFG_KEY && e.newValue) {
        try {
          setConfig({
            ...DEFAULT_CUSTOMER_DISPLAY_CONFIG,
            ...(JSON.parse(e.newValue) as Partial<CustomerDisplayConfig>),
          });
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', onStorage);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(CUSTOMER_DISPLAY_CHANNEL);
      bc.onmessage = (ev: MessageEvent<{ type?: string; state?: CustomerDisplayLiveState; config?: CustomerDisplayConfig }>) => {
        if (ev.data?.type === 'SYNC') {
          if (ev.data.state) setLiveState(ev.data.state);
          if (ev.data.config) setConfig(ev.data.config);
        }
      };
      bc.postMessage({ type: 'REQUEST_SYNC' });
    }

    const poll = window.setInterval(() => {
      const snap = readCachedCustomerDisplaySnapshot();
      if (snap.state) {
        setLiveState((prev) => (snap.state && snap.state.updatedAt > (prev.updatedAt || 0) ? snap.state : prev));
      }
      if (snap.config) {
        setConfig((prev) =>
          JSON.stringify(snap.config) !== JSON.stringify(prev) ? snap.config : prev,
        );
      }
    }, 450);

    return () => {
      window.removeEventListener('storage', onStorage);
      window.clearInterval(poll);
      bc?.close();
    };
  }, []);

  return (
    <CustomerDisplayScreen
      liveState={liveState}
      config={config}
      isModal={false}
      needsAuthPrompt={Boolean(authReady && !uid)}
      onRequestAuth={onLogin}
    />
  );
}
