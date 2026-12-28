import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Globe,
  Headphones,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Package,
  Palette,
  QrCode,
  RefreshCw,
  Search,
  Share2,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  Ticket,
  Trash2,
  Truck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useMemo, useRef, useState } from 'react';
import type { CustomerDisplayConfig } from '../lib/customerDisplayConfig';
import { formatDate, formatRupiah } from '../lib/format';
import { printElement } from '../lib/printUtils';
import { useStoreLogo } from '../lib/StoreLogoContext';
import { compressDataUrlForFirestore, compressImageToDataUrl, parseWebsiteOrderPayload } from '../lib/websiteOrderUtils';
import type { Branch, CashAccount, Category, Customer, ModuleKey, ModuleRecord, Product, StoreProfile } from '../types';
import { AlfagiftStorefront, type RegisterCustomerAccountFn } from './AlfagiftStorefront';
import { PWAInstallPrompt } from './PWAInstallBanner';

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
) => Promise<string | void>;

interface ThemeSwatch {
  id: string;
  name: string;
  primary: string;
  dark: string;
  soft: string;
}

const WEB_THEMES: ThemeSwatch[] = [
  { id: 'rfd_brand', name: 'Biru & Pink RFD Store', primary: '#126AB2', dark: '#0D528C', soft: '#EDF5FC' },
  { id: 'rfd_pink', name: 'Pink Magenta RFD', primary: '#EC248C', dark: '#BE185D', soft: '#FDF2F8' },
  { id: 'rfd_gold', name: 'Biru & Kuning RFD', primary: '#126AB2', dark: '#0A4373', soft: '#FEFCE8' },
  { id: 'emerald', name: 'Hijau Segar', primary: '#059669', dark: '#047857', soft: '#ECFDF5' },
  { id: 'slate', name: 'Minimalis Gelap', primary: '#0F172A', dark: '#020617', soft: '#F8FAFC' },
];

type BuilderSection =
  | 'ringkasan'
  | 'tampilan'
  | 'banner'
  | 'kontak'
  | 'libur'
  | 'pembayaran'
  | 'pengiriman'
  | 'barang'
  | 'voucher'
  | 'paket'
  | 'member'
  | 'halaman'
  | 'blog'
  | 'seo'
  | 'domain'
  | 'lainnya';

interface WebsiteConfigPayload {
  themeId?: string;
  hiddenIds?: string[];
  bannerHeadline?: string;
  bannerSubtitle?: string;
  bannerTag?: string;
  whatsapp?: string;
  instagram?: string;
  bankInfo?: string;
  qrisEnabled?: boolean;
  codEnabled?: boolean;
  pickupEnabled?: boolean;
  courierEnabled?: boolean;
  shippingFlatFee?: number;
  holidayMode?: boolean;
  holidayNote?: string;
  seoTitle?: string;
  seoDescription?: string;
  customDomain?: string;
  notifyBrowser?: boolean;
  autoMsgNewOrder?: string;
  blogPosts?: Array<{ id: string; title: string; date: string }>;
  vouchers?: Array<{ id: string; code: string; discount: number }>;
}

export function WebsiteOrderSuiteView({
  store,
  branches,
  categories,
  products,
  customers = [],
  records,
  cashAccounts = [],
  displayConfig,
  onSave,
  onRegisterCustomerAccount,
  onOpenSettings,
  onLoadToPos,
  onUpdateProductImage,
  defaultStorefrontOpen = false,
}: {
  store: StoreProfile;
  branches: Branch[];
  categories: Category[];
  products: Product[];
  customers?: Customer[];
  records: ModuleRecord[];
  cashAccounts?: CashAccount[];
  displayConfig?: CustomerDisplayConfig;
  onSave: SaveModFn;
  onRegisterCustomerAccount?: RegisterCustomerAccountFn;
  onOpenSettings?: () => void;
  onLoadToPos?: (order: ModuleRecord) => void;
  onUpdateProductImage?: (productId: string, imageUrl: string) => Promise<void>;
  defaultStorefrontOpen?: boolean;
}) {
  const storeLogo = useStoreLogo();
  const existingCfg = useMemo(() => records.find((r) => r.module === 'website_config'), [records]);
  const parsedCfg = useMemo<WebsiteConfigPayload>(() => {
    try {
      return existingCfg?.payloadJson ? (JSON.parse(existingCfg.payloadJson) as WebsiteConfigPayload) : {};
    } catch {
      return {};
    }
  }, [existingCfg]);

  // View mode: dashboard | builder | storefront
  const [viewMode, setViewMode] = useState<'dashboard' | 'builder'>('dashboard');
  const [storefrontOpen, setStorefrontOpen] = useState(defaultStorefrontOpen);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [proofPreviewOrder, setProofPreviewOrder] = useState<ModuleRecord | null>(null);
  const [rejectReasonDraft, setRejectReasonDraft] = useState('');
  const qrPosterRef = useRef<HTMLDivElement>(null);

  // Dashboard state
  const [dashTab, setDashTab] = useState<'pesanan' | 'statistik' | 'ulasan' | 'pesan'>('pesanan');
  const [searchOrder, setSearchOrder] = useState('');
  const [statusFilter, setStatusFilter] = useState<'baru' | 'diproses' | 'dikirim' | 'ditolak' | 'semua'>('baru');
  const [periodFilter, setPeriodFilter] = useState<'today' | '7d' | '30d' | 'month'>('7d');
  const [selectedBranchId, setSelectedBranchId] = useState(branches[0]?.id || 'all');

  // Config state synced with Firestore
  const [storeOnline, setStoreOnline] = useState(existingCfg ? existingCfg.status === 'online' : true);
  const [notifyBrowser, setNotifyBrowser] = useState(parsedCfg.notifyBrowser ?? true);
  const [themeId, setThemeId] = useState(
    !parsedCfg.themeId || parsedCfg.themeId === 'orange' || parsedCfg.themeId === 'rfd_blue' ? 'rfd_brand' : parsedCfg.themeId,
  );
  const [hiddenIds, setHiddenIds] = useState<string[]>(parsedCfg.hiddenIds || []);
  const [bannerTag, setBannerTag] = useState(parsedCfg.bannerTag || 'SELAMAT DATANG');
  const [bannerHeadline, setBannerHeadline] = useState(
    parsedCfg.bannerHeadline || `Belanja di ${store.name}, langsung dari toko`,
  );
  const [bannerSubtitle, setBannerSubtitle] = useState(
    parsedCfg.bannerSubtitle || 'Harga & stok sama dengan kasir toko. Pesan dari rumah, pesanan langsung kami siapkan.',
  );
  const [whatsapp, setWhatsapp] = useState(parsedCfg.whatsapp || store.phone || '');
  const [instagram, setInstagram] = useState(parsedCfg.instagram || '');
  const [bankInfo, setBankInfo] = useState(parsedCfg.bankInfo || '');
  const [qrisEnabled, setQrisEnabled] = useState(parsedCfg.qrisEnabled ?? true);
  const [codEnabled, setCodEnabled] = useState(parsedCfg.codEnabled ?? true);
  const [pickupEnabled, setPickupEnabled] = useState(parsedCfg.pickupEnabled ?? true);
  const [courierEnabled, setCourierEnabled] = useState(parsedCfg.courierEnabled ?? true);
  const [shippingFlatFee, setShippingFlatFee] = useState(parsedCfg.shippingFlatFee ?? 10000);
  const [holidayMode, setHolidayMode] = useState(parsedCfg.holidayMode ?? false);
  const [holidayNote, setHolidayNote] = useState(parsedCfg.holidayNote || 'Toko sedang libur sementara.');
  const [seoTitle, setSeoTitle] = useState(parsedCfg.seoTitle || `${store.name} — Toko Online Resmi`);
  const [seoDescription, setSeoDescription] = useState(
    parsedCfg.seoDescription || `Belanja kebutuhan harian langsung dari ${store.name}. Stok asli toko, cepat & terpercaya.`,
  );
  const [customDomain, setCustomDomain] = useState(parsedCfg.customDomain || '');
  const [autoMsgNewOrder, setAutoMsgNewOrder] = useState(
    parsedCfg.autoMsgNewOrder ||
      `Halo {nama}, terima kasih telah berbelanja di ${store.name}! Pesanan {kode} sebesar {total} sedang kami proses.`,
  );
  const [blogPosts, setBlogPosts] = useState(parsedCfg.blogPosts || []);
  const [vouchers, setVouchers] = useState(parsedCfg.vouchers || []);
  const [newBlogTitle, setNewBlogTitle] = useState('');
  const [newVoucherCode, setNewVoucherCode] = useState('');
  const [newVoucherDisc, setNewVoucherDisc] = useState(10000);
  const [savingCfg, setSavingCfg] = useState(false);

  // Builder sidebar section
  const [builderSec, setBuilderSec] = useState<BuilderSection>('ringkasan');

  // AI Product Photo finder state
  const [aiProductBusyId, setAiProductBusyId] = useState<string | null>(null);
  const [aiBatchRunning, setAiBatchRunning] = useState(false);
  const [aiBatchProgress, setAiBatchProgress] = useState<{ current: number; total: number; ok: number; fail: number; label: string } | null>(null);
  const [aiPhotoMsg, setAiPhotoMsg] = useState<string>('');
  const [aiPhotoErrors, setAiPhotoErrors] = useState<Record<string, string>>({});
  const [goodsSearch, setGoodsSearch] = useState('');
  const aiCancelRef = useRef(false);
  const productUploadRef = useRef<HTMLInputElement>(null);
  const [uploadTargetId, setUploadTargetId] = useState<string | null>(null);

  const theme = WEB_THEMES.find((t) => t.id === themeId) || WEB_THEMES[0];
  const slug = store.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28) || 'rfd-store';
  const siteUrl = customDomain.trim() || `rfdretail.net/${slug}`;
  const installAppUrl = useMemo(() => {
    if (typeof window === 'undefined') return `https://${siteUrl}/?mode=order`;
    return `${window.location.origin}/?mode=order`;
  }, [siteUrl]);

  const goods = useMemo(() => products.filter((p) => !p.isService && p.status === 'aktif'), [products]);
  const visibleGoods = useMemo(() => goods.filter((p) => !hiddenIds.includes(p.id)), [goods, hiddenIds]);
  const orders = useMemo(() => records.filter((r) => r.module === 'website_order'), [records]);
  const customerAccountRecords = useMemo(() => records.filter((r) => r.module === 'customer_account'), [records]);
  const eReceiptRecords = useMemo(() => records.filter((r) => r.module === 'e_receipt'), [records]);

  const countBaru = orders.filter((o) => o.status === 'baru' || o.status === 'menunggu').length;
  const countDiproses = orders.filter((o) => o.status === 'diproses').length;
  const countDikirim = orders.filter((o) => o.status === 'dikirim' || o.status === 'selesai').length;
  const countDitolak = orders.filter((o) => o.status === 'ditolak').length;
  const omzet30 = orders
    .filter((o) => o.status !== 'ditolak')
    .reduce((sum, o) => sum + o.amount, 0);

  const filteredOrders = useMemo(() => {
    const q = searchOrder.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter === 'baru' && !(o.status === 'baru' || o.status === 'menunggu')) return false;
      if (statusFilter === 'diproses' && o.status !== 'diproses') return false;
      if (statusFilter === 'dikirim' && !(o.status === 'dikirim' || o.status === 'selesai')) return false;
      if (statusFilter === 'ditolak' && o.status !== 'ditolak') return false;
      if (!q) return true;
      return (
        o.code.toLowerCase().includes(q) ||
        (o.partnerName || '').toLowerCase().includes(q) ||
        (o.note || '').toLowerCase().includes(q) ||
        o.title.toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, searchOrder]);

  // 10-step completeness checklist matching Video 2 exactly
  const checklist = [
    { label: 'Terima pesanan aktif', done: storeOnline },
    { label: 'Logo toko', done: true },
    { label: 'Nomor WhatsApp / telepon', done: Boolean(whatsapp.trim() || store.phone?.trim()) },
    { label: 'Alamat & jam buka', done: Boolean(store.address?.trim()) },
    { label: 'Rekening atau QRIS', done: Boolean(bankInfo.trim() || qrisEnabled) },
    { label: 'Banner promo beranda', done: Boolean(bannerHeadline.trim()) },
    { label: 'Social media', done: Boolean(instagram.trim()) },
    { label: 'Barang tampil di website', done: visibleGoods.length > 0 },
    { label: 'Barang tampil punya gambar', done: visibleGoods.some((p) => Boolean(p.imageUrl)) },
    { label: 'Artikel / blog', done: blogPosts.length > 0 },
  ];
  const completedSteps = checklist.filter((c) => c.done).length;
  const completenessPct = Math.round((completedSteps / checklist.length) * 100);

  const persistConfig = async (overrideOnline?: boolean) => {
    setSavingCfg(true);
    try {
      const isOnline = overrideOnline ?? storeOnline;
      const payload: WebsiteConfigPayload = {
        themeId,
        hiddenIds,
        bannerHeadline,
        bannerSubtitle,
        bannerTag,
        whatsapp,
        instagram,
        bankInfo,
        qrisEnabled,
        codEnabled,
        pickupEnabled,
        courierEnabled,
        shippingFlatFee,
        holidayMode,
        holidayNote,
        seoTitle,
        seoDescription,
        customDomain,
        notifyBrowser,
        autoMsgNewOrder,
        blogPosts,
        vouchers,
      };
      await onSave(
        {
          module: 'website_config',
          code: 'WEB-CFG',
          title: store.name,
          status: isOnline ? 'online' : 'tutup',
          amount: visibleGoods.length,
          date: new Date().toISOString(),
          note: bannerHeadline,
          payloadJson: JSON.stringify(payload),
        },
        existingCfg?.id,
      );
    } finally {
      setSavingCfg(false);
    }
  };

  const handleCopyUrl = () => {
    try {
      void navigator.clipboard?.writeText(installAppUrl);
    } catch {
      // ignore clipboard errors in restricted frames
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const fetchAndApplyAiPhoto = async (product: Product): Promise<boolean> => {
    if (!onUpdateProductImage) {
      setAiPhotoErrors((prev) => ({ ...prev, [product.id]: 'Penyimpanan foto belum tersedia.' }));
      return false;
    }
    setAiProductBusyId(product.id);
    setAiPhotoErrors((prev) => {
      const next = { ...prev };
      delete next[product.id];
      return next;
    });
    try {
      const resp = await fetch('/api/ai/product-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productName: product.name,
          sku: product.sku,
          barcode: product.barcode || '',
          categoryName: product.categoryName || '',
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        imageDataUrl?: string;
        sourceTitle?: string;
        error?: string;
      };
      if (!resp.ok || !data.imageDataUrl) {
        const msg = data.error || `Gagal mencari foto (${resp.status}).`;
        setAiPhotoErrors((prev) => ({ ...prev, [product.id]: msg }));
        return false;
      }
      const compressed = await compressDataUrlForFirestore(data.imageDataUrl, 110000);
      await onUpdateProductImage(product.id, compressed);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengambil foto dari AI.';
      setAiPhotoErrors((prev) => ({ ...prev, [product.id]: msg }));
      return false;
    } finally {
      setAiProductBusyId(null);
    }
  };

  const handleBatchAiPhotos = async () => {
    const missing = visibleGoods.filter((p) => !p.imageUrl);
    if (missing.length === 0) {
      setAiPhotoMsg('Semua produk yang tampil di website sudah memiliki foto.');
      return;
    }
    aiCancelRef.current = false;
    setAiBatchRunning(true);
    setAiPhotoMsg('');
    let ok = 0;
    let fail = 0;
    for (let i = 0; i < missing.length; i += 1) {
      if (aiCancelRef.current) break;
      const p = missing[i];
      setAiBatchProgress({ current: i + 1, total: missing.length, ok, fail, label: p.name });
      const success = await fetchAndApplyAiPhoto(p);
      if (success) ok += 1;
      else fail += 1;
    }
    setAiBatchRunning(false);
    setAiBatchProgress(null);
    setAiPhotoMsg(
      aiCancelRef.current
        ? `Dihentikan. ${ok} foto diterapkan, ${fail} gagal.`
        : `Selesai: ${ok} foto berhasil diterapkan${fail > 0 ? `, ${fail} belum ditemukan` : ''}.`,
    );
  };

  const handleManualProductPhoto = async (file?: File) => {
    if (!file || !uploadTargetId || !onUpdateProductImage) return;
    setAiProductBusyId(uploadTargetId);
    setAiPhotoErrors((prev) => {
      const next = { ...prev };
      delete next[uploadTargetId];
      return next;
    });
    try {
      const raw = await compressImageToDataUrl(file, 720, 0.78);
      const compressed = await compressDataUrlForFirestore(raw, 110000);
      await onUpdateProductImage(uploadTargetId, compressed);
      setAiPhotoMsg('Foto produk manual berhasil disimpan.');
    } catch (err) {
      setAiPhotoErrors((prev) => ({
        ...prev,
        [uploadTargetId]: err instanceof Error ? err.message : 'Gagal memproses gambar.',
      }));
    } finally {
      setAiProductBusyId(null);
      setUploadTargetId(null);
      if (productUploadRef.current) productUploadRef.current.value = '';
    }
  };

  const builderNavGroups: Array<{ heading?: string; items: Array<{ key: BuilderSection; label: string; icon: typeof Globe; badge?: number }> }> = [
    {
      items: [{ key: 'ringkasan', label: 'Ringkasan', icon: Globe }],
    },
    {
      heading: 'TAMPILAN',
      items: [
        { key: 'tampilan', label: 'Tampilan', icon: Palette },
        { key: 'banner', label: 'Banner promo', icon: ImageIcon },
        { key: 'kontak', label: 'Kontak & sosial media', icon: Share2 },
        { key: 'libur', label: 'Libur / tutup otomatis', icon: Clock },
      ],
    },
    {
      heading: 'JUALAN',
      items: [
        { key: 'pembayaran', label: 'Pembayaran', icon: CreditCard },
        { key: 'pengiriman', label: 'Pengiriman & ongkir', icon: Truck },
        { key: 'barang', label: 'Barang di website', icon: Package, badge: visibleGoods.length },
        { key: 'voucher', label: 'Voucher', icon: Ticket },
        { key: 'paket', label: 'Paket', icon: Layers },
        { key: 'member', label: 'Tautkan member', icon: Users },
      ],
    },
    {
      heading: 'KONTEN',
      items: [
        { key: 'halaman', label: 'Halaman info', icon: FileText },
        { key: 'blog', label: 'Blog / artikel', icon: BookOpen },
        { key: 'seo', label: 'SEO & Google', icon: Search },
        { key: 'domain', label: 'Domain & SSL', icon: Link2 },
        { key: 'lainnya', label: 'Lainnya', icon: SlidersHorizontal },
      ],
    },
  ];

  const renderStorefront = () => {
    const headerBgColor = theme.id === 'rfd_brand' || theme.id === 'rfd_gold' ? '#126AB2' : theme.primary;
    const deepBgColor = theme.id === 'rfd_brand' || theme.id === 'rfd_gold' ? '#0B4575' : theme.dark;
    return (
      <AlfagiftStorefront
        store={store}
        branches={branches}
        categories={categories}
        visibleGoods={visibleGoods}
        cashAccounts={cashAccounts}
        displayConfig={displayConfig}
        primaryColor={headerBgColor}
        deepColor={deepBgColor}
        bannerTag={bannerTag}
        bannerHeadline={bannerHeadline}
        bannerSubtitle={bannerSubtitle}
        shippingFlatFee={shippingFlatFee}
        bankInfo={bankInfo}
        vouchers={vouchers}
        orders={orders}
        customers={customers}
        customerAccountRecords={customerAccountRecords}
        eReceiptRecords={eReceiptRecords}
        onSaveOrder={onSave}
        onRegisterCustomerAccount={onRegisterCustomerAccount}
        onClose={() => setStorefrontOpen(false)}
        onGoToDashboard={() => {
          setStorefrontOpen(false);
          setViewMode('dashboard');
        }}
      />
    );
  };

  /* =====================================================================
   * BUILDER VIEW ("Setup Website") — Video 2 (00:06–00:13)
   * ===================================================================== */
  if (viewMode === 'builder') {
    return (
      <div className="space-y-0 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        {/* Top Builder Header Bar */}
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setViewMode('dashboard')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Website Order
            </button>
            <span className="text-slate-300">|</span>
            <div>
              <div className="text-sm font-extrabold text-slate-900 leading-none">Setup Website</div>
              <div className="text-[10.5px] text-slate-400 mt-0.5">{store.name} · Toko Online</div>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg p-0.5 text-xs">
            {[
              { k: 'tampilan', l: 'Pengaturan', icon: SlidersHorizontal },
              { k: 'blog', l: 'Blog', icon: BookOpen },
              { k: 'barang', l: 'Barang', icon: Package },
              { k: 'ringkasan', l: 'Statistik', icon: Star },
            ].map((p) => (
              <button
                key={p.k}
                type="button"
                onClick={() => setBuilderSec(p.k as BuilderSection)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-semibold ${
                  builderSec === p.k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <p.icon className="w-3.5 h-3.5" /> {p.l}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-400 hidden sm:inline">
              {savingCfg ? 'Menyimpan...' : 'Semua tersimpan'}
            </span>
            <button
              type="button"
              onClick={() => setStorefrontOpen(true)}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Lihat website
            </button>
            <button
              type="button"
              disabled={savingCfg}
              onClick={() => void persistConfig(true)}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-bold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg disabled:opacity-60"
            >
              <Check className="w-3.5 h-3.5" /> Terbitkan
            </button>
          </div>
        </div>

        {/* 3-Column Builder Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[640px]">
          {/* Left Nav */}
          <aside className="lg:col-span-3 xl:col-span-2 border-r border-slate-200 bg-slate-50/50 p-3 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-slate-700">Kelengkapan</span>
                <span className="font-num font-extrabold text-[#126AB2]">{completenessPct}%</span>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-[#126AB2] rounded-full transition-all" style={{ width: `${completenessPct}%` }} />
              </div>
            </div>

            {builderNavGroups.map((grp, gi) => (
              <div key={gi} className="space-y-0.5">
                {grp.heading && (
                  <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {grp.heading}
                  </div>
                )}
                {grp.items.map((item) => {
                  const Icon = item.icon;
                  const active = builderSec === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setBuilderSec(item.key)}
                      className={`w-full px-2.5 py-2 rounded-lg text-xs flex items-center justify-between transition-colors ${
                        active ? 'bg-[#EDF5FC] text-[#126AB2] font-bold' : 'text-slate-600 hover:bg-slate-100 font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && (
                        <span className="px-1.5 py-0.5 rounded bg-[#EDF5FC] text-[#126AB2] text-[10px] font-num font-bold tabular-nums">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </aside>

          {/* Center Editor */}
          <div className="lg:col-span-5 xl:col-span-6 p-5 space-y-5 bg-[#F8FAFC] overflow-y-auto">
            {builderSec === 'ringkasan' && (
              <>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">Ringkasan</h2>
                  <p className="text-xs text-slate-500">Status pesanan online, identitas toko, dan kelengkapan website.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                      <ShoppingBag className="w-4 h-4 text-[#126AB2]" /> Pesanan dari website
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-slate-800">Terima pesanan</div>
                        <div className="text-[10.5px] text-slate-500 leading-relaxed">
                          Saat aktif, pelanggan bisa checkout. Pesanan masuk ke Website Order.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !storeOnline;
                          setStoreOnline(next);
                          void persistConfig(next);
                        }}
                        className={`w-10 h-5.5 rounded-full transition-colors relative shrink-0 ${
                          storeOnline ? 'bg-[#126AB2]' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 bg-white rounded-full shadow transition-transform absolute top-[3px] ${
                            storeOnline ? 'translate-x-[21px]' : 'translate-x-[3px]'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                        <Store className="w-4 h-4 text-[#126AB2]" /> Identitas toko
                      </div>
                      {onOpenSettings && (
                        <button type="button" onClick={onOpenSettings} className="text-[11px] font-semibold text-[#126AB2] hover:underline">
                          Setup Perusahaan
                        </button>
                      )}
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-slate-900">{store.name}</div>
                      <div className="text-[11px] text-slate-500">{store.address || 'Alamat toko belum diisi'}</div>
                    </div>
                    <div className="text-[10.5px] bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-2.5 py-1.5">
                      Isi telepon di Setup Perusahaan atau WhatsApp di bagian Kontak agar tombol chat muncul di website.
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-[#126AB2]" /> Kelengkapan website
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-num text-2xl font-extrabold text-[#126AB2]">{completenessPct}%</span>
                    <span className="text-[11px] text-slate-500">
                      {completedSteps} dari {checklist.length} langkah. Website yang lengkap lebih dipercaya pembeli.
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-[#126AB2] rounded-full transition-all" style={{ width: `${completenessPct}%` }} />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                    {checklist.map((c) => (
                      <div key={c.label} className="flex items-center gap-2">
                        {c.done ? (
                          <CheckCircle2 className="w-4 h-4 text-[#126AB2] shrink-0" />
                        ) : (
                          <span className="w-4 h-4 rounded-full border-2 border-slate-300 shrink-0" />
                        )}
                        <span className={c.done ? 'font-semibold text-slate-900' : 'text-slate-500'}>{c.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Barang tampil', val: visibleGoods.length, sub: `${visibleGoods.filter((p) => Boolean(p.imageUrl)).length} bergambar` },
                    { label: 'Artikel blog', val: blogPosts.length, sub: 'terbit' },
                    { label: 'Voucher aktif', val: vouchers.length, sub: 'aktif' },
                    { label: 'Pendaftar member', val: customerAccountRecords.length, sub: 'akun terhubung member' },
                  ].map((s) => (
                    <div key={s.label} className="bg-white border border-slate-200 rounded-xl p-3.5">
                      <div className="text-[11px] text-slate-500">{s.label}</div>
                      <div className="font-num text-xl font-extrabold text-slate-900 mt-0.5 tabular-nums">{s.val}</div>
                      <div className="text-[10px] text-slate-400">{s.sub}</div>
                    </div>
                  ))}
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-slate-900">Ambil dari website lama</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Salin teks halaman, blog, dan banner jika sebelumnya menggunakan katalog toko lain.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBuilderSec('domain')}
                    className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50 shrink-0"
                  >
                    <Globe className="w-3.5 h-3.5" /> Atur Domain
                  </button>
                </div>
              </>
            )}

            {builderSec === 'tampilan' && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">Tampilan &amp; Tema Warna</h3>
                  <p className="text-[11px] text-slate-500">Pilih warna utama website toko online {store.name}.</p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {WEB_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setThemeId(t.id)}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        themeId === t.id ? 'border-[#126AB2] ring-1 ring-[#126AB2] bg-[#EDF5FC]/40' : 'border-slate-200'
                      }`}
                    >
                      <div className="h-7 rounded-lg mb-2" style={{ backgroundColor: t.primary }} />
                      <div className="font-bold text-slate-800">{t.name}</div>
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => void persistConfig()} className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg">
                  Simpan Tampilan
                </button>
              </div>
            )}

            {builderSec === 'banner' && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
                <h3 className="text-sm font-extrabold text-slate-900">Banner Promo Beranda</h3>
                <div>
                  <label className="font-semibold text-slate-600">Label Atas</label>
                  <input value={bannerTag} onChange={(e) => setBannerTag(e.target.value)} className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Judul Utama</label>
                  <input value={bannerHeadline} onChange={(e) => setBannerHeadline(e.target.value)} className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Subjudul</label>
                  <textarea rows={3} value={bannerSubtitle} onChange={(e) => setBannerSubtitle(e.target.value)} className="mt-1 w-full p-3 border border-slate-200 rounded-lg" />
                </div>
                <button type="button" onClick={() => void persistConfig()} className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg">
                  Simpan Banner
                </button>
              </div>
            )}

            {builderSec === 'kontak' && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
                <h3 className="text-sm font-extrabold text-slate-900">Kontak &amp; Sosial Media</h3>
                <div>
                  <label className="font-semibold text-slate-600">Nomor WhatsApp Toko</label>
                  <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="6281234567890" className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Username Instagram</label>
                  <input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@rfdstore" className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
                <button type="button" onClick={() => void persistConfig()} className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg">
                  Simpan Kontak
                </button>
              </div>
            )}

            {builderSec === 'libur' && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
                <h3 className="text-sm font-extrabold text-slate-900">Libur / Tutup Otomatis</h3>
                <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input type="checkbox" checked={holidayMode} onChange={(e) => setHolidayMode(e.target.checked)} />
                  Aktifkan mode libur sementara
                </label>
                <textarea rows={3} value={holidayNote} onChange={(e) => setHolidayNote(e.target.value)} className="w-full p-3 border border-slate-200 rounded-lg" />
                <button type="button" onClick={() => void persistConfig()} className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg">
                  Simpan Pengaturan
                </button>
              </div>
            )}

            {builderSec === 'pembayaran' && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
                <h3 className="text-sm font-extrabold text-slate-900">Metode Pembayaran Online</h3>
                <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={qrisEnabled} onChange={(e) => setQrisEnabled(e.target.checked)} /> Terima QRIS</label>
                <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={codEnabled} onChange={(e) => setCodEnabled(e.target.checked)} /> Terima Bayar di Tempat / Kasir (COD)</label>
                <div>
                  <label className="font-semibold text-slate-600">Nomor Rekening Transfer Bank</label>
                  <input value={bankInfo} onChange={(e) => setBankInfo(e.target.value)} placeholder="BCA 1234567890 a/n RFD Store" className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
                <button type="button" onClick={() => void persistConfig()} className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg">
                  Simpan Pembayaran
                </button>
              </div>
            )}

            {builderSec === 'pengiriman' && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
                <h3 className="text-sm font-extrabold text-slate-900">Pengiriman &amp; Ongkos Kirim</h3>
                <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={pickupEnabled} onChange={(e) => setPickupEnabled(e.target.checked)} /> Ambil sendiri di toko (Gratis)</label>
                <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={courierEnabled} onChange={(e) => setCourierEnabled(e.target.checked)} /> Antar kurir toko</label>
                <div>
                  <label className="font-semibold text-slate-600">Tarif Ongkir Flat (Rp)</label>
                  <input type="number" value={shippingFlatFee} onChange={(e) => setShippingFlatFee(Number(e.target.value) || 0)} className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg font-num" />
                </div>
                <button type="button" onClick={() => void persistConfig()} className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg">
                  Simpan Pengiriman
                </button>
              </div>
            )}

            {builderSec === 'barang' && (() => {
              const withPhotoCount = visibleGoods.filter((p) => Boolean(p.imageUrl)).length;
              const missingPhotoCount = visibleGoods.length - withPhotoCount;
              const q = goodsSearch.trim().toLowerCase();
              const filteredGoods = goods.filter((p) => {
                if (!q) return true;
                return (
                  p.name.toLowerCase().includes(q) ||
                  p.sku.toLowerCase().includes(q) ||
                  (p.barcode || '').toLowerCase().includes(q)
                );
              });
              return (
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5 text-xs">
                  <input
                    ref={productUploadRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleManualProductPhoto(e.target.files?.[0])}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">Barang &amp; Foto Produk di Website</h3>
                      <p className="text-[11px] text-slate-500">
                        {visibleGoods.length} dari {goods.length} tampil · <strong className="text-[#126AB2]">{withPhotoCount} bergambar</strong> ({missingPhotoCount} belum ada foto)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void persistConfig()}
                      className="h-8 px-3 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg"
                    >
                      Simpan Pilihan
                    </button>
                  </div>

                  {/* AI Product Photo Finder Box */}
                  <div className="rounded-xl border border-blue-200 bg-[#EDF5FC]/70 p-3.5 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-start gap-2">
                        <Sparkles className="w-4 h-4 text-[#126AB2] shrink-0 mt-0.5" />
                        <div>
                          <div className="font-extrabold text-[#0B4575]">Cari &amp; Terapkan Foto Produk Otomatis (AI)</div>
                          <div className="text-[10.5px] text-slate-600">
                            AI mencarikan foto sesuai nama produk, mengompres otomatis, dan langsung menampilkannya di etalase Web Order pelanggan.
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {aiBatchRunning ? (
                          <button
                            type="button"
                            onClick={() => {
                              aiCancelRef.current = true;
                            }}
                            className="inline-flex items-center gap-1.5 h-8 px-3 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg whitespace-nowrap"
                          >
                            <X className="w-3.5 h-3.5" /> Hentikan
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!onUpdateProductImage || missingPhotoCount === 0}
                            onClick={() => void handleBatchAiPhotos()}
                            className="inline-flex items-center gap-1.5 h-8 px-3 bg-[#126AB2] hover:bg-[#0E5590] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold rounded-lg whitespace-nowrap"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            Isi Foto Kosong ({missingPhotoCount})
                          </button>
                        )}
                      </div>
                    </div>

                    {aiBatchProgress && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10.5px] font-semibold text-[#0B4575]">
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            Mencari ({aiBatchProgress.current}/{aiBatchProgress.total}): {aiBatchProgress.label}
                          </span>
                          <span className="shrink-0">✓ {aiBatchProgress.ok} · ✕ {aiBatchProgress.fail}</span>
                        </div>
                        <div className="h-1.5 bg-white/80 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#126AB2] transition-all"
                            style={{ width: `${Math.round((aiBatchProgress.current / aiBatchProgress.total) * 100)}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {aiPhotoMsg && !aiBatchRunning && (
                      <div className="text-[11px] font-semibold text-[#0B4575] bg-white/80 border border-blue-200 rounded-lg px-2.5 py-1.5">
                        {aiPhotoMsg}
                      </div>
                    )}
                  </div>

                  {/* Search box */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={goodsSearch}
                      onChange={(e) => setGoodsSearch(e.target.value)}
                      placeholder="Cari nama produk, SKU, atau barcode..."
                      className="w-full h-9 pl-8 pr-3 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>

                  <div className="max-h-[440px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {filteredGoods.map((p) => {
                      const shown = !hiddenIds.includes(p.id);
                      const isBusy = aiProductBusyId === p.id;
                      const errText = aiPhotoErrors[p.id];
                      return (
                        <div key={p.id} className="px-3 py-2.5 hover:bg-slate-50 space-y-1.5">
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <input
                                type="checkbox"
                                checked={shown}
                                title="Tampilkan di website"
                                onChange={() =>
                                  setHiddenIds((prev) => (shown ? [...prev, p.id] : prev.filter((id) => id !== p.id)))
                                }
                                className="accent-[#126AB2] shrink-0"
                              />
                              <div className="w-11 h-11 rounded-lg border border-slate-200 bg-white overflow-hidden flex items-center justify-center shrink-0">
                                {p.imageUrl ? (
                                  <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
                                ) : (
                                  <Package className="w-4 h-4 text-slate-300" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 truncate">{p.name}</div>
                                <div className="text-[10.5px] text-slate-400 font-num truncate">
                                  {formatRupiah(p.sellPrice)} · Stok {p.stock} {p.unitName}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={!onUpdateProductImage || isBusy || aiBatchRunning}
                                onClick={() => void fetchAndApplyAiPhoto(p)}
                                className="inline-flex items-center gap-1 h-7 px-2 rounded-md bg-[#EDF5FC] hover:bg-blue-100 text-[#126AB2] font-bold text-[10.5px] border border-blue-200 disabled:opacity-50"
                                title="Cari & terapkan foto dengan AI"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Sparkles className="w-3 h-3" />
                                )}
                                <span>{p.imageUrl ? 'Cari Ulang' : 'Cari AI'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={!onUpdateProductImage || isBusy || aiBatchRunning}
                                onClick={() => {
                                  setUploadTargetId(p.id);
                                  productUploadRef.current?.click();
                                }}
                                className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 disabled:opacity-50"
                                title="Upload foto manual"
                              >
                                <Upload className="w-3 h-3" />
                              </button>
                              {p.imageUrl && onUpdateProductImage && (
                                <button
                                  type="button"
                                  disabled={isBusy || aiBatchRunning}
                                  onClick={() => void onUpdateProductImage(p.id, '')}
                                  className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-white hover:bg-rose-50 border border-slate-200 text-slate-400 hover:text-rose-600 disabled:opacity-50"
                                  title="Hapus foto"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                          {errText && (
                            <div className="pl-6 text-[10.5px] text-rose-600 font-medium">{errText}</div>
                          )}
                        </div>
                      );
                    })}
                    {filteredGoods.length === 0 && (
                      <div className="p-6 text-center text-slate-400">Tidak ada barang cocok.</div>
                    )}
                  </div>
                </div>
              );
            })()}

            {builderSec === 'voucher' && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
                <h3 className="text-sm font-extrabold text-slate-900">Voucher Belanja Website</h3>
                <div className="flex gap-2">
                  <input value={newVoucherCode} onChange={(e) => setNewVoucherCode(e.target.value.toUpperCase())} placeholder="KODE PROMO" className="flex-1 h-9 px-3 border border-slate-200 rounded-lg font-num uppercase" />
                  <input type="number" value={newVoucherDisc} onChange={(e) => setNewVoucherDisc(Number(e.target.value) || 0)} className="w-28 h-9 px-3 border border-slate-200 rounded-lg font-num" />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newVoucherCode.trim()) return;
                      setVouchers((prev) => [...prev, { id: String(Date.now()), code: newVoucherCode.trim(), discount: newVoucherDisc }]);
                      setNewVoucherCode('');
                    }}
                    className="h-9 px-3 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg"
                  >
                    + Tambah
                  </button>
                </div>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {vouchers.map((v) => (
                    <div key={v.id} className="px-3 py-2 flex items-center justify-between">
                      <div>
                        <span className="font-num font-bold text-slate-900">{v.code}</span>
                        <span className="ml-2 text-[#126AB2] font-semibold">Potongan {formatRupiah(v.discount)}</span>
                      </div>
                      <button type="button" onClick={() => setVouchers((prev) => prev.filter((x) => x.id !== v.id))} className="text-slate-400 hover:text-red-600">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {vouchers.length === 0 && <div className="p-4 text-center text-slate-400">Belum ada voucher aktif.</div>}
                </div>
                <button type="button" onClick={() => void persistConfig()} className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg">Simpan Voucher</button>
              </div>
            )}

            {builderSec === 'blog' && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
                <h3 className="text-sm font-extrabold text-slate-900">Blog / Artikel Toko</h3>
                <div className="flex gap-2">
                  <input value={newBlogTitle} onChange={(e) => setNewBlogTitle(e.target.value)} placeholder="Judul artikel promo / tips..." className="flex-1 h-9 px-3 border border-slate-200 rounded-lg" />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newBlogTitle.trim()) return;
                      setBlogPosts((prev) => [...prev, { id: String(Date.now()), title: newBlogTitle.trim(), date: formatDate(new Date().toISOString()) }]);
                      setNewBlogTitle('');
                    }}
                    className="h-9 px-3 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg"
                  >
                    + Terbitkan
                  </button>
                </div>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {blogPosts.map((b) => (
                    <div key={b.id} className="px-3 py-2 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-slate-900">{b.title}</div>
                        <div className="text-[10px] text-slate-400">{b.date}</div>
                      </div>
                      <button type="button" onClick={() => setBlogPosts((prev) => prev.filter((x) => x.id !== b.id))} className="text-slate-400 hover:text-red-600">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {blogPosts.length === 0 && <div className="p-4 text-center text-slate-400">Belum ada artikel blog.</div>}
                </div>
                <button type="button" onClick={() => void persistConfig()} className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg">Simpan Blog</button>
              </div>
            )}

            {(builderSec === 'seo' || builderSec === 'domain') && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
                <h3 className="text-sm font-extrabold text-slate-900">
                  {builderSec === 'seo' ? 'SEO & Pencarian Google' : 'Domain & SSL'}
                </h3>
                <div>
                  <label className="font-semibold text-slate-600">Domain Kustom (mis. shop.rfdstore.com)</label>
                  <input value={customDomain} onChange={(e) => setCustomDomain(e.target.value)} placeholder={`rfdretail.net/${slug}`} className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg font-num" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Judul SEO</label>
                  <input value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Deskripsi SEO</label>
                  <textarea rows={3} value={seoDescription} onChange={(e) => setSeoDescription(e.target.value)} className="mt-1 w-full p-3 border border-slate-200 rounded-lg" />
                </div>
                <button type="button" onClick={() => void persistConfig()} className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg">Simpan</button>
              </div>
            )}

            {(builderSec === 'paket' || builderSec === 'member' || builderSec === 'halaman' || builderSec === 'lainnya') && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2 text-xs text-slate-600">
                <h3 className="text-sm font-extrabold text-slate-900 capitalize">Pengaturan {builderSec}</h3>
                <p>
                  Pengaturan <strong>{builderSec}</strong> terhubung otomatis dengan data Master &amp; Pelanggan di RFD Retail untuk toko <strong>{store.name}</strong>.
                </p>
                <button type="button" onClick={() => setStorefrontOpen(true)} className="mt-2 inline-flex items-center gap-1.5 h-8 px-3 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg">
                  <ExternalLink className="w-3.5 h-3.5" /> Pratinjau di Website
                </button>
              </div>
            )}
          </div>

          {/* Right Live Mobile Preview Frame */}
          <div className="lg:col-span-4 border-l border-slate-200 bg-white p-4 flex flex-col items-center">
            <div className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-500 mb-3">
              <span>Pratinjau langsung</span>
              <button type="button" onClick={() => setStorefrontOpen(true)} className="hover:text-slate-900" title="Buka layar penuh">
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="w-[270px] border-[7px] border-slate-900 rounded-[32px] overflow-hidden bg-white shadow-lg">
              <div className="px-3 py-2.5 text-white space-y-2" style={{ backgroundColor: '#126AB2' }}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <img src="/assets/rfd_store_white_tp.png" alt={store.name} className="h-4 w-auto object-contain" />
                    <div className="leading-tight">
                      <div className="text-[10.5px] font-extrabold">{store.name}</div>
                      <div className="text-[7px] uppercase text-[#FDD604] font-bold">TOKO ONLINE</div>
                    </div>
                  </div>
                  <ShoppingCart className="w-3.5 h-3.5" />
                </div>
                <div className="h-7 rounded-lg bg-white text-slate-400 text-[9.5px] px-2.5 flex items-center gap-1.5">
                  <Search className="w-3 h-3 text-[#126AB2]" /> Cari produk hemat...
                </div>
              </div>
              <div className="p-3 space-y-3 bg-[#F4F7FB]">
                <div className="rounded-xl p-3 text-white space-y-1 bg-[#126AB2]">
                  <div className="text-[11px] font-extrabold leading-tight">Selamat datang di {store.name}</div>
                  <div className="text-[8.5px] text-blue-100">Bayar QRIS / Transfer langsung di aplikasi.</div>
                </div>
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-800">
                  <span>Barang pilihan</span>
                  <span className="text-[#EC248C]">Lihat semua</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {visibleGoods.slice(0, 4).map((p) => (
                    <div key={p.id} className="bg-white border border-slate-200 rounded-lg p-1.5">
                      <div className="h-14 rounded bg-slate-100 mb-1 flex items-center justify-center text-[9px] text-slate-400 font-bold">
                        {p.unitName}
                      </div>
                      <div className="text-[9px] font-bold text-slate-800 line-clamp-2 leading-tight">{p.name}</div>
                      <div className="text-[9.5px] font-num font-extrabold mt-1 text-[#126AB2]">
                        {formatRupiah(p.sellPrice)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {storefrontOpen && renderStorefront()}
      </div>
    );
  }

  /* =====================================================================
   * DASHBOARD VIEW ("Website Order") — Solid RFD Royal Blue + Pink/Yellow CTAs
   * ===================================================================== */
  return (
    <div className="space-y-4">
      {/* Page Header Banner (Solid RFD Royal Blue, White Logo Without Background Box) */}
      <div className="rounded-2xl bg-[#126AB2] p-4 sm:p-5 text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <img
            src="/assets/rfd_store_white_tp.png"
            alt={store.name}
            className="h-9 sm:h-10 w-auto object-contain shrink-0"
          />
          <div className="hidden sm:block h-9 w-px bg-white/25" />
          <div>
            <h1 className="text-lg font-extrabold leading-tight">Website Order &amp; Pembayaran In-App</h1>
            <p className="text-xs text-blue-100 mt-0.5">
              Pembeli bayar QRIS / Transfer langsung di web — pesanan langsung masuk &amp; berbunyi di Kasir
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <PWAInstallPrompt storeName={store.name} variant="button" primaryColor={theme.primary} />
          <button
            type="button"
            onClick={() => setStorefrontOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-extrabold text-[#0B4575] bg-[#FDD604] hover:bg-[#eab308] rounded-lg shadow-xs whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Lihat Website
          </button>
          <button
            type="button"
            onClick={() => setQrModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-bold text-white bg-[#0B4575] hover:bg-[#08355C] rounded-lg whitespace-nowrap"
          >
            <QrCode className="w-3.5 h-3.5" /> Poster QR
          </button>
          <button
            type="button"
            onClick={() => {
              setBuilderSec('barang');
              setViewMode('builder');
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-bold text-white bg-white/15 hover:bg-white/25 border border-white/25 rounded-lg whitespace-nowrap"
          >
            <ImageIcon className="w-3.5 h-3.5" /> Foto Produk AI
          </button>
          <button
            type="button"
            onClick={() => setViewMode('builder')}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-extrabold text-white bg-[#EC248C] hover:bg-[#CE1A78] rounded-lg whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" /> Setup Website
          </button>
        </div>
      </div>

      {/* 4-Card Top Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3">
        {/* Card 1: Online Status + Controls */}
        <div className="xl:col-span-5 bg-white border border-blue-200/80 border-t-4 border-t-[#126AB2] rounded-xl p-4 space-y-2.5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#126AB2]">
              <span className={`w-2.5 h-2.5 rounded-full ${storeOnline ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
              {storeOnline ? 'Online · terima pesanan' : 'Offline · toko tutup'}
            </div>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="text-[11px] font-semibold text-slate-600 hover:text-[#126AB2] inline-flex items-center gap-1"
            >
              <Copy className="w-3 h-3" /> {copiedLink ? 'Disalin!' : 'Salin link'}
            </button>
          </div>
          <div className="font-num text-xs font-bold text-[#126AB2] truncate">{siteUrl}</div>
          <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
            <span className="font-semibold text-slate-700">Terima pesanan dari website</span>
            <button
              type="button"
              onClick={() => {
                const next = !storeOnline;
                setStoreOnline(next);
                void persistConfig(next);
              }}
              className={`w-9 h-5 rounded-full relative transition-colors ${storeOnline ? 'bg-[#126AB2]' : 'bg-slate-300'}`}
            >
              <span className={`block w-3.5 h-3.5 bg-white rounded-full absolute top-[3px] transition-transform ${storeOnline ? 'translate-x-[19px]' : 'translate-x-[3px]'}`} />
            </button>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
            <input type="checkbox" checked={notifyBrowser} onChange={(e) => setNotifyBrowser(e.target.checked)} className="accent-[#126AB2]" />
            Notifikasi suara &amp; alert otomatis ke Kasir
          </label>
          <div className="flex items-center gap-2 text-[11px] text-slate-600">
            <span>Stok &amp; pesanan dari:</span>
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="h-7 px-2 bg-slate-50 border border-slate-200 rounded-md font-semibold text-slate-800"
            >
              {branches.length === 0 ? (
                <option value="all">CABANG 1</option>
              ) : (
                branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Card 2 */}
        <div className="xl:col-span-2 bg-white border border-pink-200/80 border-t-4 border-t-[#EC248C] rounded-xl p-4 flex flex-col justify-between shadow-xs">
          <div className="flex items-center gap-2 text-xs text-slate-600 font-semibold">
            <ShoppingBag className="w-4 h-4 text-[#EC248C]" /> Pesanan baru
          </div>
          <div>
            <div className="font-num text-2xl font-extrabold text-[#EC248C] tabular-nums">{countBaru}</div>
            <div className="text-[11px] text-slate-500">menunggu diproses</div>
          </div>
        </div>

        {/* Card 3 */}
        <div className="xl:col-span-2 bg-white border border-amber-200/80 border-t-4 border-t-[#FDD604] rounded-xl p-4 flex flex-col justify-between shadow-xs">
          <div className="flex items-center gap-2 text-xs text-slate-600 font-semibold">
            <Truck className="w-4 h-4 text-[#126AB2]" /> Perlu dikirim
          </div>
          <div>
            <div className="font-num text-2xl font-extrabold text-[#126AB2] tabular-nums">{countDiproses}</div>
            <div className="text-[11px] text-slate-500">sudah diproses</div>
          </div>
        </div>

        {/* Card 4 */}
        <div className="xl:col-span-3 bg-[#EDF5FC] border border-blue-200/80 border-t-4 border-t-[#126AB2] rounded-xl p-4 flex flex-col justify-between shadow-xs">
          <div className="flex items-center gap-2 text-xs text-[#0D528C] font-semibold">
            <CreditCard className="w-4 h-4 text-[#126AB2]" /> Omzet web · 30 hari
          </div>
          <div>
            <div className="font-num text-2xl font-extrabold text-[#0D528C] tabular-nums">{formatRupiah(omzet30)}</div>
            <div className="text-[11px] text-slate-500">{orders.length} pesanan tercatat</div>
          </div>
        </div>
      </div>

      {/* Tabs + Main Panel */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 border-b border-slate-200 flex items-center gap-5 overflow-x-auto text-xs">
          {[
            { k: 'pesanan', l: `Pesanan`, count: orders.length },
            { k: 'statistik', l: 'Statistik' },
            { k: 'ulasan', l: 'Ulasan' },
            { k: 'pesan', l: 'Pesan otomatis' },
          ].map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setDashTab(t.k as typeof dashTab)}
              className={`py-3 border-b-2 font-semibold whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                dashTab === t.k ? 'border-[#126AB2] text-[#126AB2]' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>{t.l}</span>
              {typeof t.count === 'number' && t.count > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-pink-50 text-[#EC248C] text-[10px] font-num font-bold">{t.count}</span>
              )}
            </button>
          ))}
        </div>

        {dashTab === 'pesanan' && (
          <div className="p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 justify-between">
              <div className="relative max-w-md w-full">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchOrder}
                  onChange={(e) => setSearchOrder(e.target.value)}
                  placeholder="Cari nama, telepon, nomor nota, alamat"
                  className="w-full h-9 pl-8 pr-3 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:outline-none focus:border-[#126AB2]"
                />
              </div>
              <button
                type="button"
                onClick={() => setStorefrontOpen(true)}
                className="text-xs font-semibold text-[#126AB2] hover:underline inline-flex items-center gap-1 self-start"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Buat pesanan dari etalase web
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
              {[
                { k: 'baru', l: `Baru`, c: countBaru },
                { k: 'diproses', l: `Perlu diproses`, c: countDiproses },
                { k: 'dikirim', l: `Dikirim`, c: countDikirim },
                { k: 'ditolak', l: `Ditolak`, c: countDitolak },
                { k: 'semua', l: `Semua`, c: orders.length },
              ].map((s) => (
                <button
                  key={s.k}
                  type="button"
                  onClick={() => setStatusFilter(s.k as typeof statusFilter)}
                  className={`px-3 py-1 rounded-full border font-semibold transition-colors ${
                    statusFilter === s.k
                      ? 'bg-[#126AB2] text-white border-[#126AB2]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {s.l} {s.c}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {[
                { k: 'today', l: 'Hari ini' },
                { k: '7d', l: '7 hari' },
                { k: '30d', l: '30 hari' },
                { k: 'month', l: 'Bulan ini' },
              ].map((p) => (
                <button
                  key={p.k}
                  type="button"
                  onClick={() => setPeriodFilter(p.k as typeof periodFilter)}
                  className={`px-2.5 py-1 rounded-md border font-medium ${
                    periodFilter === p.k ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {p.l}
                </button>
              ))}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="py-16 text-center space-y-1.5 border border-dashed border-slate-200 rounded-xl">
                <ShoppingBag className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-xs font-bold text-slate-600">Tidak ada pesanan pada pilihan ini</div>
                <div className="text-[11px] text-slate-400">Semua pesanan sudah diproses. Mantap!</div>
              </div>
            ) : (
              <div className="overflow-x-auto border border-blue-200/70 rounded-xl">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#126AB2] text-[10.5px] font-bold uppercase text-white text-left">
                      <th className="px-3.5 py-2.5">No. Nota</th>
                      <th className="px-3.5 py-2.5">Tanggal</th>
                      <th className="px-3.5 py-2.5">Pembeli</th>
                      <th className="px-3.5 py-2.5">Pembayaran</th>
                      <th className="px-3.5 py-2.5">Ringkasan Item</th>
                      <th className="px-3.5 py-2.5">Status</th>
                      <th className="px-3.5 py-2.5 text-right">Total</th>
                      <th className="px-3.5 py-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders.map((o) => {
                      const parsed = parseWebsiteOrderPayload(o);
                      const payStatus = parsed?.paymentStatus;
                      const isPaid = payStatus === 'dibayar';
                      const isAwaitingAcc = payStatus === 'menunggu_acc';
                      const isRejected = payStatus === 'ditolak';
                      const isWaitPay = !isPaid && !isAwaitingAcc && (o.status === 'menunggu' && !isRejected);
                      const handleAcc = async () => {
                        if (!parsed) return;
                        const nextPayload = {
                          ...parsed,
                          paymentStatus: 'dibayar' as const,
                          verifiedBy: 'Kasir / Admin',
                          verifiedAt: new Date().toISOString(),
                          rejectReason: '',
                        };
                        await onSave(
                          {
                            ...o,
                            module: 'website_order',
                            status: 'diproses',
                            accountName: `${parsed.paymentMethod.toUpperCase()} · ACC LUNAS`,
                            note: `${(o.note || '').split(' · Menunggu ACC')[0]} · ACC Lunas`.slice(0, 480),
                            payloadJson: JSON.stringify(nextPayload),
                          },
                          o.id,
                        );
                        setProofPreviewOrder(null);
                      };
                      return (
                        <tr key={o.id} className={isAwaitingAcc ? 'bg-[#FFFBEB] hover:bg-[#FEF3C7]' : 'hover:bg-[#EDF5FC]/55'}>
                          <td className="px-3.5 py-2.5 font-num font-bold text-[#126AB2] whitespace-nowrap">{o.code}</td>
                          <td className="px-3.5 py-2.5 text-slate-500 whitespace-nowrap">{formatDate(o.date)}</td>
                          <td className="px-3.5 py-2.5">
                            <div className="font-semibold text-slate-900">{o.partnerName || '-'}</div>
                            <div className="text-[10.5px] text-slate-400 line-clamp-1">{o.note}</div>
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                                  isPaid
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : isAwaitingAcc
                                      ? 'bg-[#FFF7CC] text-[#785500] border border-[#FDE68A]'
                                      : isRejected
                                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                        : isWaitPay
                                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                          : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {parsed?.paymentMethod?.toUpperCase() || o.accountName || 'COD'}
                                {isPaid
                                  ? ' · ACC Lunas'
                                  : isAwaitingAcc
                                    ? ' · Menunggu ACC'
                                    : isRejected
                                      ? ' · Ditolak'
                                      : isWaitPay
                                        ? ' · Menunggu'
                                        : ''}
                              </span>
                              {(parsed?.paymentProofDataUrl || isAwaitingAcc) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectReasonDraft('');
                                    setProofPreviewOrder(o);
                                  }}
                                  className="px-2 py-0.5 rounded-md bg-[#EDF5FC] text-[#126AB2] font-bold text-[10px] hover:bg-blue-100"
                                >
                                  {parsed?.paymentProofDataUrl ? 'Lihat Bukti' : 'Cek ACC'}
                                </button>
                              )}
                            </div>
                            {parsed?.senderName && (isPaid || isAwaitingAcc) && (
                              <div className="text-[10px] text-slate-500 mt-0.5">a/n {parsed.senderName}</div>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-700">{o.title}</td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold capitalize ${
                                o.status === 'baru'
                                  ? 'bg-pink-50 text-[#EC248C] border border-pink-200'
                                  : o.status === 'menunggu'
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                    : 'bg-[#EDF5FC] text-[#126AB2]'
                              }`}
                            >
                              {o.status}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-num font-bold tabular-nums whitespace-nowrap">{formatRupiah(o.amount)}</td>
                          <td className="px-3.5 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                            {isAwaitingAcc && (
                              <button
                                type="button"
                                onClick={() => void handleAcc()}
                                className="px-2 py-1 rounded-md bg-emerald-600 text-white font-bold text-[10.5px] hover:bg-emerald-700"
                              >
                                ACC Bayar
                              </button>
                            )}
                            {onLoadToPos && o.status !== 'selesai' && o.status !== 'ditolak' && (
                              <button
                                type="button"
                                onClick={() => onLoadToPos(o)}
                                className="px-2 py-1 rounded-md bg-[#126AB2] text-white font-bold text-[10.5px] hover:bg-[#0D528C]"
                              >
                                Muat ke Kasir
                              </button>
                            )}
                            {(o.status === 'baru' || o.status === 'menunggu') && !isAwaitingAcc && (
                              <button
                                type="button"
                                onClick={() => void onSave({ ...o, module: 'website_order', status: 'diproses' }, o.id)}
                                className="text-[#EC248C] font-bold hover:underline"
                              >
                                Proses
                              </button>
                            )}
                            {o.status === 'diproses' && (
                              <button
                                type="button"
                                onClick={() => void onSave({ ...o, module: 'website_order', status: 'dikirim' }, o.id)}
                                className="text-[#126AB2] font-bold hover:underline"
                              >
                                Kirim
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {dashTab === 'statistik' && (
          <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-4 border border-slate-200 rounded-xl">
              <div className="text-slate-500">Total Pesanan Online</div>
              <div className="font-num text-2xl font-extrabold text-slate-900 mt-1">{orders.length}</div>
            </div>
            <div className="p-4 border border-slate-200 rounded-xl">
              <div className="text-slate-500">Total Omzet Web</div>
              <div className="font-num text-2xl font-extrabold text-[#126AB2] mt-1">{formatRupiah(omzet30)}</div>
            </div>
            <div className="p-4 border border-slate-200 rounded-xl">
              <div className="text-slate-500">Produk Tayang</div>
              <div className="font-num text-2xl font-extrabold text-[#EC248C] mt-1">{visibleGoods.length}</div>
            </div>
          </div>
        )}

        {dashTab === 'ulasan' && (
          <div className="p-10 text-center text-xs text-slate-500">
            <Headphones className="w-7 h-7 text-slate-300 mx-auto mb-2" />
            Ulasan pembeli asli akan muncul di sini setelah pesanan selesai diterima.
          </div>
        )}

        {dashTab === 'pesan' && (
          <div className="p-5 space-y-3 text-xs max-w-xl">
            <div className="font-bold text-slate-900">Template Pesan Otomatis WhatsApp</div>
            <textarea
              rows={4}
              value={autoMsgNewOrder}
              onChange={(e) => setAutoMsgNewOrder(e.target.value)}
              className="w-full p-3 border border-slate-200 rounded-lg"
            />
            <button type="button" onClick={() => void persistConfig()} className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-bold rounded-lg">
              Simpan Template Pesan
            </button>
          </div>
        )}
      </div>

      {/* Poster QR Toko Modal */}
      {qrModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl p-6 text-center space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-slate-500">Poster QR Toko Online</span>
              <button type="button" onClick={() => setQrModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div ref={qrPosterRef} className="print-area border-2 border-dashed border-[#126AB2]/30 rounded-xl p-5 space-y-3 bg-white">
              <img src={storeLogo} alt={store.name} className="h-9 w-auto mx-auto object-contain" />
              <div className="text-sm font-extrabold text-slate-900">Pesan Online {store.name}</div>
              <div className="w-44 h-44 mx-auto rounded-2xl bg-white border-2 border-[#126AB2] p-2.5 flex items-center justify-center shadow-xs">
                <QRCodeSVG value={installAppUrl} size={152} level="M" includeMargin={false} />
              </div>
              <div className="font-num text-[11px] font-bold text-[#126AB2] break-all">{installAppUrl}</div>
              <div className="text-[11px] text-slate-500">
                Scan QR dengan kamera Android / iPhone untuk buka &amp; instal aplikasi belanja {store.name}
              </div>
            </div>
            <button
              type="button"
              onClick={() => printElement(qrPosterRef.current, { title: `Poster QR — ${store.name}`, pageSize: 'A4 portrait', margin: '12mm' })}
              className="w-full h-9 bg-[#126AB2] hover:bg-[#0E5590] text-white text-xs font-bold rounded-lg"
            >
              Cetak Poster QR
            </button>
          </div>
        </div>
      )}

      {/* Proof Verification / ACC Modal */}
      {proofPreviewOrder && (() => {
        const parsed = parseWebsiteOrderPayload(proofPreviewOrder);
        if (!parsed) return null;
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
              <div className="px-5 py-3.5 bg-[#126AB2] text-white flex items-center justify-between">
                <div>
                  <div className="font-extrabold text-sm">Verifikasi Pembayaran {proofPreviewOrder.code}</div>
                  <div className="text-[11px] text-blue-100">
                    {parsed.paymentMethod.toUpperCase()} · {formatRupiah(proofPreviewOrder.amount)}
                  </div>
                </div>
                <button type="button" onClick={() => setProofPreviewOrder(null)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-2 gap-2 p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                  <div>
                    <div className="text-[10px] text-slate-500">Pembeli</div>
                    <div className="font-bold text-slate-900">{proofPreviewOrder.partnerName || '-'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Nama Pengirim</div>
                    <div className="font-bold text-slate-900">{parsed.senderName || '-'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Rekening / Tujuan</div>
                    <div className="font-semibold text-[#126AB2]">{parsed.paymentAccount || '-'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">No. Referensi</div>
                    <div className="font-num font-semibold text-slate-800">{parsed.paymentRef || '-'}</div>
                  </div>
                </div>

                {parsed.paymentProofDataUrl ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-100 p-2 flex items-center justify-center">
                    <img
                      src={parsed.paymentProofDataUrl}
                      alt="Bukti transfer pembeli"
                      className="max-h-64 w-auto object-contain rounded-lg"
                    />
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50 p-4 text-center text-amber-800">
                    Pembayaran {parsed.paymentMethod.toUpperCase()} tanpa lampiran foto bukti. Pastikan mutasi dana sudah masuk sebelum klik ACC.
                  </div>
                )}

                {parsed.paymentStatus === 'menunggu_acc' && (
                  <div className="space-y-2 pt-1">
                    <input
                      value={rejectReasonDraft}
                      onChange={(e) => setRejectReasonDraft(e.target.value)}
                      placeholder="Alasan penolakan (jika bukti belum valid / dana belum masuk)"
                      className="w-full h-9 px-3 border border-slate-200 rounded-xl"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const nextPayload = {
                            ...parsed,
                            paymentStatus: 'ditolak' as const,
                            verifiedBy: 'Kasir / Admin',
                            verifiedAt: new Date().toISOString(),
                            rejectReason: rejectReasonDraft.trim() || 'Dana belum masuk / bukti belum jelas.',
                          };
                          await onSave(
                            {
                              ...proofPreviewOrder,
                              module: 'website_order',
                              status: 'menunggu',
                              accountName: `${parsed.paymentMethod.toUpperCase()} · DITOLAK`,
                              note: `${(proofPreviewOrder.note || '').split(' · Menunggu ACC')[0]} · Ditolak: ${nextPayload.rejectReason}`.slice(0, 480),
                              payloadJson: JSON.stringify(nextPayload),
                            },
                            proofPreviewOrder.id,
                          );
                          setProofPreviewOrder(null);
                        }}
                        className="h-9 rounded-xl border border-rose-300 bg-rose-50 text-rose-700 font-bold hover:bg-rose-100"
                      >
                        Tolak Bukti
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const nextPayload = {
                            ...parsed,
                            paymentStatus: 'dibayar' as const,
                            verifiedBy: 'Kasir / Admin',
                            verifiedAt: new Date().toISOString(),
                            rejectReason: '',
                          };
                          await onSave(
                            {
                              ...proofPreviewOrder,
                              module: 'website_order',
                              status: 'diproses',
                              accountName: `${parsed.paymentMethod.toUpperCase()} · ACC LUNAS`,
                              note: `${(proofPreviewOrder.note || '').split(' · Menunggu ACC')[0]} · ACC Lunas`.slice(0, 480),
                              payloadJson: JSON.stringify(nextPayload),
                            },
                            proofPreviewOrder.id,
                          );
                          setProofPreviewOrder(null);
                        }}
                        className="h-9 rounded-xl bg-emerald-600 text-white font-extrabold hover:bg-emerald-700"
                      >
                        ACC — Dana Masuk
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {storefrontOpen && renderStorefront()}
    </div>
  );
}
