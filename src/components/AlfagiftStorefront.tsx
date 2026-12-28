import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Flame,
  Gift,
  Headphones,
  Heart,
  Home,
  Image as ImageIcon,
  KeyRound,
  Landmark,
  Layers,
  LayoutGrid,
  LogOut,
  Mail,
  MapPin,
  Package,
  Percent,
  Phone,
  Printer,
  QrCode,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  Tag,
  Ticket,
  Truck,
  Upload,
  User,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  computeMemberTier,
  isWithinDays,
  normalizePhone,
  parseCustomerAccount,
  parseEReceipt,
  type CustomerAccountPayload,
  type EReceiptPayload,
} from '../lib/customerAccountUtils';
import type { CustomerDisplayConfig } from '../lib/customerDisplayConfig';
import { formatDate, formatDateTime, formatNumber, formatRupiah, generateInvoiceNo } from '../lib/format';
import { printElement } from '../lib/printUtils';
import { useStoreLogo } from '../lib/StoreLogoContext';
import {
  compressImageToDataUrl,
  getStoreTransferDestinations,
  parseWebsiteOrderPayload,
  type WebsiteOrderPayload,
} from '../lib/websiteOrderUtils';
import type { Branch, CashAccount, Category, Customer, ModuleKey, ModuleRecord, Product, StoreProfile } from '../types';
import { OfflineIndicator, PWAInstallPrompt } from './PWAInstallBanner';

export type AlfagiftBottomTab = 'beranda' | 'belanja' | 'promo' | 'pesanan' | 'akun';

export interface SaveWebsiteOrderFn {
  (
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
  ): Promise<string | void>;
}

export interface RegisterCustomerAccountFn {
  (params: {
    id?: string;
    customerId?: string;
    name: string;
    phone: string;
    email?: string;
    address?: string;
    pin: string;
    status: 'aktif' | 'nonaktif';
    stars?: number;
    stamps?: number;
    tier?: 'NEWBIE' | 'SILVER' | 'GOLD' | 'PLATINUM';
  }): Promise<{
    accountId: string;
    accountCode: string;
    customerId: string;
    customerCode: string;
    name: string;
    phone: string;
  } | void>;
}

interface AlfagiftStorefrontProps {
  store: StoreProfile;
  branches: Branch[];
  categories: Category[];
  visibleGoods: Product[];
  cashAccounts: CashAccount[];
  displayConfig?: CustomerDisplayConfig;
  primaryColor: string;
  deepColor: string;
  bannerTag: string;
  bannerHeadline: string;
  bannerSubtitle: string;
  shippingFlatFee: number;
  bankInfo: string;
  vouchers: Array<{ id: string; code: string; discount: number }>;
  orders: ModuleRecord[];
  customers: Customer[];
  customerAccountRecords: ModuleRecord[];
  eReceiptRecords: ModuleRecord[];
  onSaveOrder: SaveWebsiteOrderFn;
  onRegisterCustomerAccount?: RegisterCustomerAccountFn;
  onClose: () => void;
  onGoToDashboard: () => void;
}

const CAT_COLORS = ['bg-[#126AB2]', 'bg-[#EC248C]', 'bg-[#0D528C]', 'bg-[#1B84D6]', 'bg-[#C81B75]', 'bg-[#0B4A7D]'];
const CAT_SOFT_COLORS = [
  'bg-[#EDF5FC] text-[#126AB2]',
  'bg-pink-50 text-[#EC248C]',
  'bg-amber-50 text-amber-700',
  'bg-emerald-50 text-emerald-700',
  'bg-sky-50 text-sky-700',
  'bg-indigo-50 text-indigo-700',
];

export function AlfagiftStorefront({
  store,
  branches,
  categories,
  visibleGoods,
  cashAccounts,
  displayConfig,
  primaryColor,
  deepColor,
  bannerTag,
  bannerHeadline,
  bannerSubtitle,
  shippingFlatFee,
  bankInfo,
  vouchers,
  orders,
  customers,
  customerAccountRecords,
  eReceiptRecords,
  onSaveOrder,
  onRegisterCustomerAccount,
  onClose,
  onGoToDashboard,
}: AlfagiftStorefrontProps) {
  const storeLogo = useStoreLogo();
  const sessionKey = `rfd_web_member_${store.id || 'default'}`;

  // Bottom 5-tab Alfagift nav + subpage states
  const [bottomTab, setBottomTab] = useState<AlfagiftBottomTab>('beranda');
  const [catalogMode, setCatalogMode] = useState(false);
  const [infoTitle, setInfoTitle] = useState('');

  // Beranda quick tab & carousel
  const [sfQuickTab, setSfQuickTab] = useState<'untukmu' | 'online' | 'promo' | 'voucher' | 'favorit'>('untukmu');
  const [sfSlide, setSfSlide] = useState(0);

  // Belanja tab state
  const [belanjaSubTab, setBelanjaSubTab] = useState<'rutin' | 'favorit'>('rutin');
  const [belanjaSearchOpen, setBelanjaSearchOpen] = useState(false);

  // Promo tab state
  const [promoBannerSlide, setPromoBannerSlide] = useState(0);
  const [promoBannerPaused, setPromoBannerPaused] = useState(false);
  const [promoSubTab, setPromoSubTab] = useState<'harga_spesial' | 'gratis_produk' | 'paket' | 'tebus_murah'>('harga_spesial');
  const [promoSearchOpen, setPromoSearchOpen] = useState(false);

  // Pesanan tab state
  const [pesananSubTab, setPesananSubTab] = useState<'aplikasi' | 'toko'>('aplikasi');
  const [tokoDateFilter, setTokoDateFilter] = useState<'all' | '30d' | '7d'>('all');
  const [selectedEReceipt, setSelectedEReceipt] = useState<EReceiptPayload | null>(null);
  const [csModalOpen, setCsModalOpen] = useState(false);
  const eReceiptPrintRef = useRef<HTMLDivElement>(null);

  // Shared Storefront Catalog & Wishlist & Branch
  const [sfBranchId, setSfBranchId] = useState(branches[0]?.id || 'cab-1');
  const [sfBranchModal, setSfBranchModal] = useState(false);
  const [sfCategory, setSfCategory] = useState('semua');
  const [sfSearch, setSfSearch] = useState('');
  const [sfOnlyInStock, setSfOnlyInStock] = useState(false);
  const [sfSort, setSfSort] = useState<'terkait' | 'termurah' | 'termahal'>('terkait');
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [copiedVoucher, setCopiedVoucher] = useState('');

  // Member Auth & Session
  const [activeAccountId, setActiveAccountId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(sessionKey) || '';
    } catch {
      return '';
    }
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'daftar' | 'masuk'>('daftar');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [regForm, setRegForm] = useState({ name: '', phone: '', address: '', email: '', pin: '' });
  const [loginForm, setLoginForm] = useState({ phone: '', pin: '' });

  // Akun Sub-Modals
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({ name: '', phone: '', address: '', email: '', pin: '' });
  const [tierModalOpen, setTierModalOpen] = useState(false);
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [ratingScore, setRatingScore] = useState(5);
  const [ratingNote, setRatingNote] = useState('');
  const [ratingSubmitted, setRatingSubmitted] = useState(false);
  const [permModalOpen, setPermModalOpen] = useState(false);
  const [notifSettings, setNotifSettings] = useState({ eReceipt: true, promo: true, orderLive: true });

  // Cart & Checkout & In-App QRIS/Transfer Payment
  const [cart, setCart] = useState<Array<{ product: Product; qty: number }>>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [deliveryType, setDeliveryType] = useState<'antar' | 'ambil'>('antar');
  const [payMethod, setPayMethod] = useState<'qris' | 'transfer' | 'cod'>('qris');
  const [buyerAddrOverride, setBuyerAddrOverride] = useState('');
  const [orderSuccessNo, setOrderSuccessNo] = useState('');
  const [orderSuccessMode, setOrderSuccessMode] = useState<'paid' | 'awaiting_acc' | 'cod' | 'pending'>('awaiting_acc');
  const [paymentSession, setPaymentSession] = useState<{
    orderId?: string;
    code: string;
    title: string;
    partnerName: string;
    branchId?: string;
    note: string;
    amount: number;
    shippingFee: number;
    method: 'qris' | 'transfer';
    payload: WebsiteOrderPayload;
  } | null>(null);
  const [selectedTransferIdx, setSelectedTransferIdx] = useState(0);
  const [senderNameInput, setSenderNameInput] = useState('');
  const [paymentRefInput, setPaymentRefInput] = useState('');
  const [paymentProofDataUrl, setPaymentProofDataUrl] = useState('');
  const [paymentProofError, setPaymentProofError] = useState('');
  const [previewProofUrl, setPreviewProofUrl] = useState('');
  const [confirmingPay, setConfirmingPay] = useState(false);
  const [copiedPayField, setCopiedPayField] = useState<'acc' | 'amt' | null>(null);
  const [payCountdownSec, setPayCountdownSec] = useState(900);

  useEffect(() => {
    if (!paymentSession) return;
    const t = window.setInterval(() => {
      setPayCountdownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [paymentSession]);

  const promoBannerCount = 3;
  useEffect(() => {
    if (bottomTab !== 'promo' || promoBannerPaused) return;
    const t = window.setInterval(() => {
      setPromoBannerSlide((prev) => (prev + 1) % promoBannerCount);
    }, 3500);
    return () => window.clearInterval(t);
  }, [bottomTab, promoBannerPaused]);

  const parsedAccounts = useMemo(() => {
    return customerAccountRecords
      .filter((r) => r.module === 'customer_account')
      .map((rec) => ({ rec, acc: parseCustomerAccount(rec) }))
      .filter((x): x is { rec: ModuleRecord; acc: CustomerAccountPayload } => x.acc !== null);
  }, [customerAccountRecords]);

  const activeAccountEntry = useMemo(
    () => parsedAccounts.find((x) => x.rec.id === activeAccountId) || null,
    [parsedAccounts, activeAccountId],
  );

  const activeCustomer = useMemo(() => {
    if (!activeAccountEntry) return undefined;
    const phoneNorm = normalizePhone(activeAccountEntry.acc.phone);
    return (
      customers.find((c) => activeAccountEntry.acc.customerId && c.id === activeAccountEntry.acc.customerId) ||
      customers.find((c) => phoneNorm && normalizePhone(c.phone) === phoneNorm) ||
      customers.find((c) => activeAccountEntry.acc.customerCode && c.code === activeAccountEntry.acc.customerCode)
    );
  }, [activeAccountEntry, customers]);

  const activeMemberPhoneNorm = normalizePhone(activeAccountEntry?.acc.phone || activeCustomer?.phone);
  const activeMemberPoints = activeCustomer?.points ?? 0;

  // Orders belonging to signed-in member
  const memberOrders = useMemo(() => {
    if (!activeAccountEntry) return [];
    const accName = activeAccountEntry.acc.name.toLowerCase();
    return orders.filter((o) => {
      const p = parseWebsiteOrderPayload(o);
      if (activeMemberPhoneNorm && normalizePhone(p?.buyerPhone) === activeMemberPhoneNorm) return true;
      if (o.partnerName && o.partnerName.toLowerCase() === accName) return true;
      return false;
    });
  }, [orders, activeAccountEntry, activeMemberPhoneNorm]);

  // E-Receipts belonging to signed-in member (within 90 days)
  const memberEReceipts = useMemo(() => {
    if (!activeAccountEntry) return [];
    return eReceiptRecords
      .filter((r) => r.module === 'e_receipt')
      .map((r) => ({ rec: r, receipt: parseEReceipt(r) }))
      .filter((x): x is { rec: ModuleRecord; receipt: EReceiptPayload } => x.receipt !== null)
      .filter(({ receipt }) => {
        if (!isWithinDays(receipt.soldAt, 90)) return false;
        if (tokoDateFilter === '7d' && !isWithinDays(receipt.soldAt, 7)) return false;
        if (tokoDateFilter === '30d' && !isWithinDays(receipt.soldAt, 30)) return false;
        if (receipt.accountId && receipt.accountId === activeAccountEntry.rec.id) return true;
        if (activeCustomer && receipt.customerId && receipt.customerId === activeCustomer.id) return true;
        if (activeMemberPhoneNorm && normalizePhone(receipt.customerPhone) === activeMemberPhoneNorm) return true;
        return false;
      })
      .sort((a, b) => (b.receipt.soldAt || '').localeCompare(a.receipt.soldAt || ''));
  }, [eReceiptRecords, activeAccountEntry, activeCustomer, activeMemberPhoneNorm, tokoDateFilter]);

  const activeTier = useMemo(() => {
    if (!activeAccountEntry) return 'NEWBIE';
    if (activeAccountEntry.acc.tier !== 'NEWBIE') return activeAccountEntry.acc.tier;
    return computeMemberTier(activeMemberPoints, memberOrders.length + memberEReceipts.length);
  }, [activeAccountEntry, activeMemberPoints, memberOrders.length, memberEReceipts.length]);

  const persistSessionId = (id: string) => {
    setActiveAccountId(id);
    try {
      if (id) window.localStorage.setItem(sessionKey, id);
      else window.localStorage.removeItem(sessionKey);
    } catch {
      // ignore storage errors
    }
  };

  const transferDestinations = useMemo(
    () => getStoreTransferDestinations(cashAccounts, bankInfo),
    [cashAccounts, bankInfo],
  );
  const activeBranchObj = branches.find((b) => b.id === sfBranchId) || branches[0];

  const getCartCount = (productId: string) => cart.find((c) => c.product.id === productId)?.qty || 0;

  const addToCart = (product: Product) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  const toggleWishlist = (productId: string) => {
    setWishlistIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId],
    );
  };

  const handleCopyVoucher = (code: string) => {
    try {
      void navigator.clipboard?.writeText(code);
    } catch {
      // ignore
    }
    setCopiedVoucher(code);
    window.setTimeout(() => setCopiedVoucher(''), 1800);
  };

  const cartSubtotal = cart.reduce((s, i) => s + i.product.sellPrice * i.qty, 0);
  const cartQty = cart.reduce((s, i) => s + i.qty, 0);
  const cartShipping = deliveryType === 'antar' && cart.length > 0 ? shippingFlatFee : 0;
  const cartTotal = cartSubtotal + cartShipping;

  const sfFilteredProducts = useMemo(() => {
    const q = sfSearch.trim().toLowerCase();
    const list = visibleGoods.filter((p) => {
      if (sfCategory !== 'semua' && (p.categoryName || '').toLowerCase() !== sfCategory.toLowerCase()) return false;
      if ((sfOnlyInStock || sfQuickTab === 'online') && p.stock <= 0) return false;
      if (sfQuickTab === 'favorit' && !wishlistIds.includes(p.id)) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) return false;
      return true;
    });
    if (sfSort === 'termurah' || sfQuickTab === 'promo') return [...list].sort((a, b) => a.sellPrice - b.sellPrice);
    if (sfSort === 'termahal') return [...list].sort((a, b) => b.sellPrice - a.sellPrice);
    return list;
  }, [visibleGoods, sfCategory, sfOnlyInStock, sfQuickTab, wishlistIds, sfSearch, sfSort]);

  const sfHomeProducts = useMemo(() => {
    if (sfQuickTab === 'favorit') return visibleGoods.filter((p) => wishlistIds.includes(p.id));
    if (sfQuickTab === 'online') return visibleGoods.filter((p) => p.stock > 0);
    if (sfQuickTab === 'promo') return [...visibleGoods].sort((a, b) => a.sellPrice - b.sellPrice);
    return visibleGoods;
  }, [visibleGoods, sfQuickTab, wishlistIds]);

  const promoFilteredProducts = useMemo(() => {
    const q = sfSearch.trim().toLowerCase();
    const base = visibleGoods.filter((p) => !q || p.name.toLowerCase().includes(q));
    if (promoSubTab === 'harga_spesial') {
      return [...base].sort((a, b) => a.sellPrice - b.sellPrice).slice(0, 12);
    }
    if (promoSubTab === 'paket') {
      return base.filter((p) => (p.wholesalePrice && p.wholesalePrice > 0) || (p.wholesaleMinQty && p.wholesaleMinQty > 1)).slice(0, 12);
    }
    if (promoSubTab === 'tebus_murah') {
      return base.filter((p) => p.sellPrice > 0 && p.sellPrice <= 25000).slice(0, 12);
    }
    // gratis_produk -> empty state unless freebie product exists (price == 0)
    return base.filter((p) => p.sellPrice === 0);
  }, [visibleGoods, promoSubTab, sfSearch]);

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRegisterCustomerAccount) return;
    if (!regForm.name.trim() || !regForm.phone.trim() || !regForm.pin.trim()) {
      setAuthError('Nama, No. HP, dan PIN wajib diisi.');
      return;
    }
    const existingPhone = parsedAccounts.find(
      (x) => normalizePhone(x.acc.phone) === normalizePhone(regForm.phone),
    );
    if (existingPhone) {
      setAuthError('Nomor HP sudah terdaftar. Silakan pindah ke tab Masuk Akun.');
      return;
    }
    setAuthLoading(true);
    setAuthError('');
    try {
      const created = await onRegisterCustomerAccount({
        name: regForm.name.trim(),
        phone: regForm.phone.trim(),
        address: regForm.address.trim(),
        email: regForm.email.trim(),
        pin: regForm.pin.trim(),
        status: 'aktif',
      });
      if (created?.accountId) {
        persistSessionId(created.accountId);
        setAuthModalOpen(false);
        setRegForm({ name: '', phone: '', address: '', email: '', pin: '' });
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal mendaftarkan akun member.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetPhone = normalizePhone(loginForm.phone);
    const match = parsedAccounts.find(
      (x) => normalizePhone(x.acc.phone) === targetPhone && x.acc.pin === loginForm.pin.trim(),
    );
    if (!match) {
      setAuthError('No. HP atau PIN tidak cocok. Periksa kembali atau daftar akun baru.');
      return;
    }
    if (match.acc.status !== 'aktif') {
      setAuthError('Akun ini sedang dinonaktifkan oleh toko. Hubungi kasir RFD Store.');
      return;
    }
    setAuthError('');
    persistSessionId(match.rec.id);
    setAuthModalOpen(false);
    setLoginForm({ phone: '', pin: '' });
  };

  const handleSaveProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRegisterCustomerAccount || !activeAccountEntry) return;
    setAuthLoading(true);
    try {
      await onRegisterCustomerAccount({
        id: activeAccountEntry.rec.id,
        customerId: activeCustomer?.id || activeAccountEntry.acc.customerId,
        name: profileForm.name.trim(),
        phone: profileForm.phone.trim(),
        address: profileForm.address.trim(),
        email: profileForm.email.trim(),
        pin: profileForm.pin.trim() || activeAccountEntry.acc.pin,
        status: activeAccountEntry.acc.status,
        stars: activeAccountEntry.acc.stars,
        stamps: activeAccountEntry.acc.stamps,
        tier: activeTier,
      });
      setEditProfileOpen(false);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCheckoutStorefront = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    // Enforce member login/registration before submitting order
    if (!activeAccountEntry) {
      setAuthMode('daftar');
      setAuthError('Silakan daftar atau masuk akun member RFD terlebih dahulu untuk memesan.');
      setAuthModalOpen(true);
      return;
    }

    const code = generateInvoiceNo('WEB');
    const summary = cart.map((i) => `${i.product.name} x${i.qty}`).join(', ');
    const targetBranch = sfBranchId !== 'all' ? sfBranchId : branches[0]?.id;
    const cleanName = activeAccountEntry.acc.name;
    const cleanPhone = activeAccountEntry.acc.phone;
    const cleanAddr = buyerAddrOverride.trim() || activeAccountEntry.acc.address || activeCustomer?.address || '-';
    const orderNote = `${deliveryType === 'antar' ? 'Antar Kurir' : 'Ambil di Toko'} · ${cleanPhone} · ${cleanAddr} · Member ${activeCustomer?.code || activeAccountEntry.acc.customerCode}`;

    const payload: WebsiteOrderPayload = {
      items: cart.map((i) => ({
        productId: i.product.id,
        sku: i.product.sku,
        name: i.product.name,
        unitName: i.product.unitName,
        qty: i.qty,
        unitPrice: i.product.sellPrice,
        costPrice: i.product.purchasePrice || 0,
        subtotal: i.product.sellPrice * i.qty,
        isService: !!i.product.isService,
      })),
      deliveryType,
      buyerPhone: cleanPhone,
      buyerAddr: cleanAddr,
      paymentMethod: payMethod,
      paymentStatus: payMethod === 'cod' ? 'cod' : 'menunggu',
      subtotal: cartSubtotal,
      shippingFee: cartShipping,
    };

    const createdId = await onSaveOrder({
      module: 'website_order',
      code,
      title: summary.slice(0, 140),
      partnerName: cleanName,
      status: payMethod === 'cod' ? 'baru' : 'menunggu',
      amount: cartTotal,
      secondaryAmount: cartShipping,
      date: new Date().toISOString(),
      branchId: targetBranch,
      accountName: payMethod === 'qris' ? 'QRIS' : payMethod === 'transfer' ? 'TRANSFER' : 'COD',
      note: orderNote,
      payloadJson: JSON.stringify(payload),
    });

    setCart([]);

    if (payMethod === 'cod') {
      setOrderSuccessMode('cod');
      setOrderSuccessNo(code);
      setPaymentSession(null);
    } else {
      setOrderSuccessNo('');
      setPayCountdownSec(900);
      setSenderNameInput(cleanName);
      setPaymentRefInput('');
      setPaymentSession({
        orderId: typeof createdId === 'string' ? createdId : undefined,
        code,
        title: summary.slice(0, 140),
        partnerName: cleanName,
        branchId: targetBranch,
        note: orderNote,
        amount: cartTotal,
        shippingFee: cartShipping,
        method: payMethod,
        payload,
      });
    }
  };

  const handleOpenPendingOrderPayment = (order: ModuleRecord) => {
    const parsed = parseWebsiteOrderPayload(order);
    const method: 'qris' | 'transfer' = parsed?.paymentMethod === 'qris' ? 'qris' : 'transfer';
    setOrderSuccessNo('');
    setPayCountdownSec(900);
    setSenderNameInput(parsed?.senderName || order.partnerName || activeAccountEntry?.acc.name || '');
    setPaymentRefInput(parsed?.paymentRef || '');
    setPaymentProofDataUrl(parsed?.paymentStatus === 'ditolak' ? '' : parsed?.paymentProofDataUrl || '');
    setPaymentProofError('');
    setPaymentSession({
      orderId: order.id,
      code: order.code,
      title: order.title,
      partnerName: order.partnerName || 'Pembeli Online',
      branchId: order.branchId,
      note: order.note || '-',
      amount: order.amount,
      shippingFee: order.secondaryAmount || 0,
      method,
      payload: parsed || {
        items: [],
        deliveryType: 'antar',
        buyerPhone: '',
        buyerAddr: '',
        paymentMethod: method,
        paymentStatus: 'menunggu',
      },
    });
    setCartOpen(true);
  };

  const handleCopyPayField = (val: string, field: 'acc' | 'amt') => {
    try {
      void navigator.clipboard?.writeText(val);
    } catch {
      // ignore
    }
    setCopiedPayField(field);
    window.setTimeout(() => setCopiedPayField(null), 1800);
  };

  const handleProofFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPaymentProofError('');
    if (!file.type.startsWith('image/')) {
      setPaymentProofError('File bukti transfer harus berupa gambar (JPG / PNG / WebP).');
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file, 900, 0.72);
      if (compressed.length > 220000) {
        const smaller = await compressImageToDataUrl(file, 640, 0.58);
        setPaymentProofDataUrl(smaller);
      } else {
        setPaymentProofDataUrl(compressed);
      }
    } catch (err) {
      setPaymentProofError(err instanceof Error ? err.message : 'Gagal memuat bukti transfer.');
    }
  };

  const handleConfirmInAppPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentSession) return;
    if (paymentSession.method === 'transfer' && !paymentProofDataUrl) {
      setPaymentProofError('Wajib upload foto / screenshot bukti transfer sebelum mengirim konfirmasi.');
      return;
    }
    setPaymentProofError('');
    setConfirmingPay(true);
    try {
      const activeDest = transferDestinations[selectedTransferIdx] || transferDestinations[0];
      const accountLabel =
        paymentSession.method === 'qris'
          ? 'QRIS RFD Store'
          : activeDest
            ? `${activeDest.label}${activeDest.accountNumber && activeDest.accountNumber !== activeDest.label ? ` (${activeDest.accountNumber})` : ''}`
            : 'Transfer Bank';

      const targetId = paymentSession.orderId || orders.find((o) => o.code === paymentSession.code)?.id;

      const updatedPayload: WebsiteOrderPayload = {
        ...paymentSession.payload,
        paymentMethod: paymentSession.method,
        paymentStatus: 'menunggu_acc',
        paymentAccount: accountLabel,
        senderName: senderNameInput.trim() || paymentSession.partnerName,
        paymentRef: paymentRefInput.trim() || `${paymentSession.method.toUpperCase()}-${paymentSession.code}`,
        paymentProofDataUrl: paymentProofDataUrl || '',
        paidAt: new Date().toISOString(),
        rejectReason: '',
      };

      const cleanBaseNote = (paymentSession.note || '').split(' · Menunggu ACC')[0].split(' · Ditolak')[0];
      await onSaveOrder(
        {
          module: 'website_order',
          code: paymentSession.code,
          title: paymentSession.title,
          partnerName: paymentSession.partnerName,
          status: 'baru',
          amount: paymentSession.amount,
          secondaryAmount: paymentSession.shippingFee,
          date: new Date().toISOString(),
          branchId: paymentSession.branchId,
          accountName: `${paymentSession.method.toUpperCase()} · MENUNGGU ACC`,
          note: `${cleanBaseNote} · Menunggu ACC Kasir (${accountLabel}${senderNameInput.trim() ? ` a/n ${senderNameInput.trim()}` : ''})`.slice(0, 480),
          payloadJson: JSON.stringify(updatedPayload),
        },
        targetId,
      );

      setOrderSuccessMode('awaiting_acc');
      setOrderSuccessNo(paymentSession.code);
      setPaymentProofDataUrl('');
      setPaymentSession(null);
    } finally {
      setConfirmingPay(false);
    }
  };

  const openAuthGate = (mode: 'daftar' | 'masuk' = 'daftar') => {
    setAuthMode(mode);
    setAuthError('');
    setAuthModalOpen(true);
  };

  const formatShortReceiptDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const dateStr = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
    const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} WIB`;
    return `${dateStr} - ${timeStr}`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#F4F7FB] overflow-y-auto flex flex-col pb-24 md:pb-0">
      {/* Owner Preview Bar */}
      <div className="bg-[#082E50] text-white text-[11px] px-3 sm:px-5 h-8 flex items-center justify-between shrink-0">
        <span className="truncate font-medium">
          Aplikasi Order Resmi · {store.name}
          {activeAccountEntry && (
            <span className="ml-2 text-[#FDD604] font-bold">
              · Member: {activeAccountEntry.acc.name} ({activeCustomer?.code || activeAccountEntry.acc.customerCode})
            </span>
          )}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-[#EC248C] hover:bg-[#CE1A78] rounded text-[11px] font-bold shrink-0"
        >
          <X className="w-3.5 h-3.5" /> Tutup Pratinjau
        </button>
      </div>

      {/* DESKTOP 5-TAB NAVIGATION BAR (Mirrors Alfagift mobile tabs on large screens) */}
      <div className="hidden md:block bg-white border-b border-slate-200 shrink-0 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-7xl mx-auto px-5 h-13 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {[
              { key: 'beranda', label: 'Beranda', icon: Home },
              { key: 'belanja', label: 'Belanja', icon: ShoppingBag },
              { key: 'promo', label: 'Promo', icon: Percent },
              { key: 'pesanan', label: 'Pesanan', icon: Receipt, count: memberOrders.length + memberEReceipts.length },
              { key: 'akun', label: 'Akun', icon: User },
            ].map((t) => {
              const Icon = t.icon;
              const isAct = bottomTab === t.key && !catalogMode && !infoTitle;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setCatalogMode(false);
                    setInfoTitle('');
                    setBottomTab(t.key as AlfagiftBottomTab);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-colors ${
                    isAct ? 'bg-[#126AB2] text-white' : 'text-slate-600 hover:bg-[#EDF5FC] hover:text-[#126AB2]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{t.label}</span>
                  {typeof t.count === 'number' && t.count > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-num ${
                        isAct ? 'bg-[#FDD604] text-[#0B4575]' : 'bg-pink-100 text-[#EC248C]'
                      }`}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSfBranchModal(true)}
              className="h-9 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5 text-[#EC248C]" />
              {activeBranchObj?.name || store.name}
            </button>
            <button
              type="button"
              onClick={() => {
                setOrderSuccessNo('');
                setCartOpen(true);
              }}
              className="h-9 px-3.5 rounded-xl bg-[#EC248C] hover:bg-[#CE1A78] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <ShoppingCart className="w-4 h-4" />
              Keranjang
              {cartQty > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#FDD604] text-[#0B4575] font-num text-[10px]">
                  {cartQty}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* =====================================================================
       * CATALOG OVERLAY ("Lihat Semua" Products / Categories)
       * ===================================================================== */}
      {catalogMode ? (
        <div className="flex-1 flex flex-col">
          <header style={{ backgroundColor: primaryColor }} className="text-white px-4 py-3.5 shrink-0">
            <div className="max-w-7xl mx-auto flex items-center gap-3">
              <button
                type="button"
                onClick={() => setCatalogMode(false)}
                className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="flex-1">
                <h1 className="text-base font-extrabold">Katalog Semua Produk</h1>
                <p className="text-[11px] text-blue-100 font-num">{sfFilteredProducts.length} barang tersedia</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOrderSuccessNo('');
                  setCartOpen(true);
                }}
                className="relative p-2 rounded-xl bg-white/15 hover:bg-white/25"
              >
                <ShoppingCart className="w-5 h-5" />
                {cartQty > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#EC248C] text-[10px] font-num font-black flex items-center justify-center">
                    {cartQty}
                  </span>
                )}
              </button>
            </div>
          </header>

          <div className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-5 py-4 space-y-4">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="flex-1 flex items-center bg-white border border-slate-200 rounded-xl px-3 h-10">
                <Search className="w-4 h-4 text-slate-400 mr-2 shrink-0" />
                <input
                  type="text"
                  value={sfSearch}
                  onChange={(e) => setSfSearch(e.target.value)}
                  placeholder="Cari nama barang atau SKU..."
                  className="flex-1 text-xs focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setSfOnlyInStock((v) => !v)}
                  className={`px-3 h-10 rounded-xl border font-bold ${
                    sfOnlyInStock ? 'border-[#126AB2] bg-[#EDF5FC] text-[#126AB2]' : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  Stok Tersedia
                </button>
                <select
                  value={sfSort}
                  onChange={(e) => setSfSort(e.target.value as typeof sfSort)}
                  className="h-10 px-3 bg-white border border-slate-200 rounded-xl font-semibold text-slate-700"
                >
                  <option value="terkait">Urut: Terkait</option>
                  <option value="termurah">Harga: Terendah</option>
                  <option value="termahal">Harga: Tertinggi</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSfCategory('semua')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                  sfCategory === 'semua' ? 'bg-[#126AB2] text-white border-[#126AB2]' : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                Semua
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSfCategory(c.name)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                    sfCategory === c.name ? 'bg-[#126AB2] text-white border-[#126AB2]' : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
              {sfFilteredProducts.map((p) => {
                const isFav = wishlistIds.includes(p.id);
                const inCartQty = getCartCount(p.id);
                return (
                  <div key={p.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col hover:shadow-md transition-shadow">
                    <div className="relative h-36 bg-slate-50 flex items-center justify-center">
                      {p.imageUrl ? (
                        <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
                      ) : (
                        <Package className="w-9 h-9 text-slate-300" />
                      )}
                      {p.stock <= 0 && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-slate-900 text-white text-[9.5px] font-bold">
                          HABIS
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleWishlist(p.id)}
                        className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white shadow-2xs flex items-center justify-center text-slate-400 hover:text-[#EC248C]"
                      >
                        <Heart className={`w-4 h-4 ${isFav ? 'text-[#EC248C] fill-[#EC248C]' : ''}`} />
                      </button>
                    </div>
                    <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-400">{p.categoryName || store.name}</div>
                        <div className="text-xs font-bold text-slate-900 line-clamp-2 mt-0.5">{p.name}</div>
                        <div className="text-sm font-num font-black mt-1 text-[#126AB2]">{formatRupiah(p.sellPrice)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => addToCart(p)}
                        className="w-full h-9 rounded-xl text-[11.5px] font-extrabold text-white bg-[#EC248C] hover:bg-[#CE1A78] transition-colors"
                      >
                        {inCartQty > 0 ? `+ Keranjang (${inCartQty})` : '+ Keranjang'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : infoTitle ? (
        <div className="flex-1 max-w-2xl w-full mx-auto px-4 py-8">
          <div className="bg-white border border-blue-200 rounded-2xl p-6 space-y-3 text-xs text-slate-600 shadow-xs">
            <h2 className="text-lg font-extrabold text-[#0B4575]">{infoTitle}</h2>
            <p>
              Belanja resmi di <strong>{store.name}</strong> dengan akun member RFD untuk menikmati R-Poin di setiap transaksi, pembayaran QRIS &amp; Transfer langsung di aplikasi, serta E-Receipt otomatis yang tersimpan hingga 90 hari.
            </p>
            <button
              type="button"
              onClick={() => setInfoTitle('')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#126AB2] text-white font-bold"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Kembali
            </button>
          </div>
        </div>
      ) : bottomTab === 'beranda' ? (
        /* =====================================================================
         * TAB 1: BERANDA (Solid #126AB2 Alfagift-Style Home + RFD Logo + Member Card)
         * ===================================================================== */
        <>
          <header style={{ backgroundColor: primaryColor }} className="text-white shadow-sm shrink-0">
            <div className="max-w-7xl mx-auto px-3.5 sm:px-5 pt-3 pb-4 space-y-3">
              {/* Row 1: White Transparent Logo (No background) + Branch + Notification/Cart */}
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                  <img
                    src="/assets/rfd_store_white_tp.png"
                    alt={store.name}
                    className="h-7 sm:h-9 w-auto object-contain shrink-0"
                  />
                  <div className="h-6 w-px bg-white/25 hidden sm:block" />
                  <button
                    type="button"
                    onClick={() => setSfBranchModal(true)}
                    className="min-w-0 text-left group"
                  >
                    <div className="flex items-center gap-1 text-xs sm:text-sm font-extrabold tracking-tight text-white">
                      <span className="truncate">{activeBranchObj?.name || store.name}</span>
                      <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#FDD604]" />
                    </div>
                    <div className="text-[10.5px] sm:text-[11px] text-blue-100 truncate max-w-[175px] sm:max-w-xs">
                      {store.address || 'Outlet Resmi RFD Store'}
                    </div>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setPesananSubTab('toko');
                      setBottomTab('pesanan');
                    }}
                    title="E-Receipt & Pesanan"
                    className="relative min-w-[40px] min-h-[40px] rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"
                  >
                    <Bell className="w-5 h-5 text-white" />
                    {(memberOrders.length + memberEReceipts.length) > 0 && (
                      <span className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#FDD604] text-[#0B4575] font-num text-[10px] font-black flex items-center justify-center">
                        {memberOrders.length + memberEReceipts.length}
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* Row 2: Search + QRIS Scan + Favorit */}
              <div className="flex items-center gap-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setCatalogMode(true);
                  }}
                  className="flex-1 flex items-center bg-white rounded-xl overflow-hidden shadow-xs h-10 sm:h-11"
                >
                  <button type="submit" className="pl-3 pr-2 h-full text-[#126AB2] flex items-center justify-center shrink-0">
                    <Search className="w-4 h-4" />
                  </button>
                  <input
                    type="text"
                    value={sfSearch}
                    onChange={(e) => setSfSearch(e.target.value)}
                    placeholder={`Cari produk hemat di ${store.name}...`}
                    className="flex-1 h-full pr-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                </form>

                <button
                  type="button"
                  onClick={() => {
                    setPesananSubTab('aplikasi');
                    setBottomTab('pesanan');
                  }}
                  title="Cek & Bayar Pesanan"
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center shrink-0"
                >
                  <QrCode className="w-5 h-5 text-white" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBelanjaSubTab('favorit');
                    setBottomTab('belanja');
                  }}
                  title="Belanja Favorit"
                  className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center shrink-0"
                >
                  <Heart className={`w-5 h-5 ${wishlistIds.length > 0 ? 'text-[#FDD604] fill-[#FDD604]' : 'text-white'}`} />
                </button>
              </div>

              {/* Row 3: Floating Member Card */}
              <div className="rounded-2xl overflow-hidden shadow-md border border-white/20 bg-white text-slate-900">
                <div
                  style={{ backgroundColor: deepColor }}
                  className="px-3.5 sm:px-4 py-2 text-white flex items-center justify-between gap-2 text-xs"
                >
                  <div className="font-bold truncate">
                    Hai, {activeAccountEntry ? activeAccountEntry.acc.name : 'Masuk / Daftar Member'}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeAccountEntry) setBottomTab('akun');
                      else openAuthGate('daftar');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#FDD604] hover:underline shrink-0"
                  >
                    <Gift className="w-3.5 h-3.5" />
                    {activeAccountEntry ? `${activeTier} Member` : 'Daftar Member'}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-4 divide-x divide-slate-100 py-2.5 px-1 sm:px-3 text-center sm:text-left">
                  <button
                    type="button"
                    onClick={() => {
                      setPesananSubTab('aplikasi');
                      setBottomTab('pesanan');
                    }}
                    className="px-1.5 sm:px-2.5 py-0.5 hover:bg-slate-50 rounded-lg flex flex-col sm:flex-row items-center gap-1 sm:gap-2"
                  >
                    <div className="w-7 h-7 rounded-lg bg-[#EDF5FC] text-[#126AB2] flex items-center justify-center shrink-0">
                      <Wallet className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-500 font-medium truncate">RFD Pay</div>
                      <div className="text-[11px] font-extrabold text-[#126AB2] truncate">QRIS / Bank</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => (activeAccountEntry ? setBottomTab('akun') : openAuthGate('daftar'))}
                    className="px-1.5 sm:px-2.5 py-0.5 hover:bg-slate-50 rounded-lg flex flex-col sm:flex-row items-center gap-1 sm:gap-2"
                  >
                    <div className="w-7 h-7 rounded-lg bg-[#FFF7CC] text-[#B45309] flex items-center justify-center shrink-0">
                      <Award className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-500 font-medium truncate">R-Poin</div>
                      <div className="text-[11px] font-num font-extrabold text-slate-900 truncate">
                        {formatNumber(activeMemberPoints)}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSfQuickTab('voucher')}
                    className="px-1.5 sm:px-2.5 py-0.5 hover:bg-slate-50 rounded-lg flex flex-col sm:flex-row items-center gap-1 sm:gap-2"
                  >
                    <div className="w-7 h-7 rounded-lg bg-pink-50 text-[#EC248C] flex items-center justify-center shrink-0">
                      <Ticket className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-500 font-medium truncate">Voucher</div>
                      <div className="text-[11px] font-num font-extrabold text-[#EC248C] truncate">
                        {vouchers.length} Promo
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPesananSubTab('toko');
                      setBottomTab('pesanan');
                    }}
                    className="px-1.5 sm:px-2.5 py-0.5 hover:bg-slate-50 rounded-lg flex flex-col sm:flex-row items-center gap-1 sm:gap-2"
                  >
                    <div className="w-7 h-7 rounded-lg bg-[#EDF5FC] text-[#126AB2] flex items-center justify-center shrink-0">
                      <Receipt className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-500 font-medium truncate">E-Receipt</div>
                      <div className="text-[11px] font-num font-extrabold text-slate-900 truncate">
                        {memberEReceipts.length} Struk
                      </div>
                    </div>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => (activeAccountEntry ? (setPesananSubTab('toko'), setBottomTab('pesanan')) : openAuthGate('daftar'))}
                  className="w-full bg-[#FFF7CC] hover:bg-[#FEF08A] text-[#785500] px-3.5 py-1.5 text-[11px] font-bold flex items-center justify-between border-t border-[#FDE68A]"
                >
                  <span className="truncate">
                    {activeAccountEntry
                      ? `Kode Member ${activeCustomer?.code || activeAccountEntry.acc.customerCode} · E-Receipt toko tersedia 90 hari`
                      : 'Daftar akun pembeli sekarang — otomatis jadi Member & dapat E-Receipt!'}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 ml-2" />
                </button>
              </div>

              <PWAInstallPrompt
                storeName={store.name}
                variant="banner"
                primaryColor={primaryColor}
              />
            </div>
          </header>

          {/* Horizontal Quick Tabs */}
          <nav className="bg-white border-b border-slate-200 shrink-0">
            <div className="max-w-7xl mx-auto px-3 sm:px-5 flex items-center gap-1 sm:gap-3 overflow-x-auto no-scrollbar">
              {[
                { key: 'untukmu', label: 'Untukmu', icon: Sparkles, color: '#126AB2' },
                { key: 'online', label: 'Produk Online', icon: Package, color: '#126AB2' },
                { key: 'promo', label: 'Harga Hemat', icon: Flame, color: '#EC248C' },
                { key: 'voucher', label: 'Voucher', icon: Ticket, color: '#B45309' },
                { key: 'favorit', label: 'Favoritku', icon: Heart, color: '#EC248C' },
              ].map((t) => {
                const active = sfQuickTab === t.key;
                const Icon = t.icon;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setSfQuickTab(t.key as typeof sfQuickTab)}
                    className={`min-h-[42px] px-3 py-2 flex items-center gap-1.5 text-xs font-bold whitespace-nowrap border-b-2 transition-colors ${
                      active
                        ? 'border-[#126AB2] text-[#126AB2] bg-[#EDF5FC]/60'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: active ? t.color : undefined }} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Delivery Banner */}
          <div className="bg-white border-b border-slate-200/80 shrink-0">
            <div className="max-w-7xl mx-auto px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold text-[#126AB2]">
                  Bebas Ongkir, Voucher Berlimpah, Poin Terus Bertambah
                </div>
                <div className="text-[11px] text-slate-500">
                  Bayar instan QRIS / Transfer · Struk digital E-Receipt masuk ke menu Pesanan
                </div>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#EDF5FC] text-[#126AB2] flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5" />
              </div>
            </div>
          </div>

          <div className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-5 py-4 sm:py-6 space-y-6">
            {/* Solid Hero Banner Carousel */}
            <div className="space-y-2">
              <div className="relative rounded-2xl overflow-hidden shadow-sm">
                {sfSlide === 0 ? (
                  <div
                    style={{ backgroundColor: primaryColor }}
                    className="p-6 sm:p-9 text-white flex flex-col lg:flex-row items-center justify-between gap-5 min-h-[200px]"
                  >
                    <div className="max-w-xl space-y-2.5">
                      <span className="inline-block px-2.5 py-1 rounded-md bg-[#FDD604] text-[#0B4575] text-[10px] font-black tracking-widest uppercase">
                        {bannerTag}
                      </span>
                      <h2 className="text-xl sm:text-3xl font-extrabold leading-tight">{bannerHeadline}</h2>
                      <p className="text-xs sm:text-sm text-blue-50">{bannerSubtitle}</p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setBottomTab('belanja')}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-[#EC248C] hover:bg-[#CE1A78] text-white rounded-xl text-xs font-extrabold"
                        >
                          Mulai Belanja <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        {!activeAccountEntry && (
                          <button
                            type="button"
                            onClick={() => openAuthGate('daftar')}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#FDD604] hover:bg-[#eab308] text-[#0B4575] rounded-xl text-xs font-extrabold"
                          >
                            <UserPlus className="w-3.5 h-3.5" /> Daftar Member
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="hidden md:flex items-center gap-3 shrink-0">
                      {visibleGoods.slice(0, 2).map((p, idx) => (
                        <div
                          key={p.id}
                          className={`w-36 bg-white text-slate-900 rounded-2xl p-2.5 shadow-lg ${
                            idx === 0 ? '-rotate-3' : 'rotate-3 translate-y-2'
                          }`}
                        >
                          <div className="h-20 rounded-xl bg-slate-100 flex items-center justify-center mb-1.5 overflow-hidden">
                            {p.imageUrl ? <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" /> : <Package className="w-7 h-7 text-slate-300" />}
                          </div>
                          <div className="text-[11px] font-bold line-clamp-1">{p.name}</div>
                          <div className="text-xs font-num font-extrabold text-[#126AB2]">{formatRupiah(p.sellPrice)}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div
                    style={{ backgroundColor: deepColor }}
                    className="p-6 sm:p-9 text-white flex flex-col lg:flex-row items-center justify-between gap-5 min-h-[200px]"
                  >
                    <div className="max-w-xl space-y-2.5">
                      <span className="inline-block px-2.5 py-1 rounded-md bg-[#EC248C] text-white text-[10px] font-black tracking-widest uppercase">
                        E-RECEIPT DIGITAL
                      </span>
                      <h2 className="text-xl sm:text-3xl font-extrabold leading-tight">
                        Belanja di Toko atau Online, Struk Tersimpan Otomatis 90 Hari
                      </h2>
                      <p className="text-xs sm:text-sm text-blue-100">
                        Cukup berikan nama/nomor member saat belanja di kasir RFD Store untuk menerima E-Receipt langsung ke akun Anda.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setPesananSubTab('toko');
                          setBottomTab('pesanan');
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold text-[#0B4575] bg-[#FDD604]"
                      >
                        Lihat E-Receipt Saya <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <Receipt className="hidden md:block w-24 h-24 text-[#FDD604] shrink-0" />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setSfSlide((s) => (s === 0 ? 1 : 0))}
                  className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white text-[#126AB2] items-center justify-center shadow"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSfSlide((s) => (s === 0 ? 1 : 0))}
                  className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white text-[#126AB2] items-center justify-center shadow"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5">
                  {[0, 1].map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSfSlide(idx)}
                      className={`h-2 rounded-full transition-all ${sfSlide === idx ? 'w-6 bg-[#126AB2]' : 'w-2 bg-slate-300'}`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setBottomTab('promo')}
                  className="text-xs font-extrabold text-[#126AB2] hover:underline"
                >
                  Lihat semua promo →
                </button>
              </div>
            </div>

            {/* 5-Tile Quick Deals */}
            <div className="grid grid-flow-col auto-cols-[88px] sm:grid-flow-row sm:grid-cols-5 gap-2.5 sm:gap-3.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setBottomTab('promo')}
                className="bg-white border border-slate-200 hover:border-[#EC248C] rounded-2xl p-3 flex flex-col items-center gap-2 text-center shadow-2xs"
              >
                <span className="px-2 py-0.5 rounded-full bg-[#EC248C] text-white text-[9px] font-black uppercase">Termurah</span>
                <div className="w-10 h-10 rounded-xl bg-pink-50 text-[#EC248C] flex items-center justify-center">
                  <Percent className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold text-slate-800 leading-tight">Harga Super</span>
              </button>

              <button
                type="button"
                onClick={() => setBottomTab('belanja')}
                className="bg-white border border-slate-200 hover:border-[#126AB2] rounded-2xl p-3 flex flex-col items-center gap-2 text-center shadow-2xs"
              >
                <span className="px-2 py-0.5 rounded-full bg-[#FDD604] text-[#0B4575] text-[9px] font-black uppercase">Katalog</span>
                <div className="w-10 h-10 rounded-xl bg-[#EDF5FC] text-[#126AB2] flex items-center justify-center">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold text-slate-800 leading-tight">Daftar Belanja</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPesananSubTab('toko');
                  setBottomTab('pesanan');
                }}
                className="bg-white border border-slate-200 hover:border-[#126AB2] rounded-2xl p-3 flex flex-col items-center gap-2 text-center shadow-2xs"
              >
                <span className="px-2 py-0.5 rounded-full bg-[#126AB2] text-white text-[9px] font-black uppercase">Digital</span>
                <div className="w-10 h-10 rounded-xl bg-[#EDF5FC] text-[#126AB2] flex items-center justify-center">
                  <Receipt className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold text-slate-800 leading-tight">E-Receipt</span>
              </button>

              <button
                type="button"
                onClick={() => setCatalogMode(true)}
                className="bg-white border border-slate-200 hover:border-[#126AB2] rounded-2xl p-3 flex flex-col items-center gap-2 text-center shadow-2xs"
              >
                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-black uppercase">Ready</span>
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Package className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold text-slate-800 leading-tight">Semua Produk</span>
              </button>

              <button
                type="button"
                onClick={() => setSfQuickTab('voucher')}
                className="bg-white border border-slate-200 hover:border-[#EC248C] rounded-2xl p-3 flex flex-col items-center gap-2 text-center shadow-2xs"
              >
                <span className="px-2 py-0.5 rounded-full bg-[#0B4575] text-[#FDD604] text-[9px] font-black uppercase">Hemat</span>
                <div className="w-10 h-10 rounded-xl bg-[#FFF7CC] text-[#B45309] flex items-center justify-center">
                  <Ticket className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold text-slate-800 leading-tight">Voucher RFD</span>
              </button>
            </div>

            {sfQuickTab === 'voucher' && (
              <div className="bg-white border border-blue-200 rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[#0B4575] flex items-center gap-2">
                    <Ticket className="w-4 h-4 text-[#EC248C]" /> Voucher Belanja {store.name}
                  </h3>
                  <span className="text-[11px] text-slate-500">{vouchers.length} voucher aktif</span>
                </div>
                {vouchers.length === 0 ? (
                  <div className="py-5 text-center text-xs text-slate-400">Belum ada voucher promo aktif saat ini.</div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {vouchers.map((v) => (
                      <div key={v.id} className="p-3.5 rounded-xl border border-dashed border-[#126AB2] bg-[#EDF5FC]/60 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-num font-black text-sm text-[#126AB2]">{v.code}</div>
                          <div className="text-xs font-bold text-[#EC248C] mt-0.5">Potongan {formatRupiah(v.discount)}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyVoucher(v.code)}
                          className="px-3 py-1.5 rounded-lg bg-[#FDD604] text-[#0B4575] text-[11px] font-extrabold"
                        >
                          {copiedVoucher === v.code ? 'Disalin!' : 'Salin'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Product Grid */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b-2 border-[#126AB2] pb-2">
                <span className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-[#126AB2]">
                  {sfQuickTab === 'favorit'
                    ? 'Produk Favorit Anda'
                    : sfQuickTab === 'promo'
                      ? 'Harga Hemat Pilihan'
                      : sfQuickTab === 'online'
                        ? 'Stok Siap Kirim'
                        : 'Rekomendasi Untuk Anda'}
                </span>
                <button
                  type="button"
                  onClick={() => setCatalogMode(true)}
                  className="text-xs font-bold text-[#EC248C] hover:underline"
                >
                  Lihat Semua ({visibleGoods.length}) →
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                {sfHomeProducts.slice(0, 15).map((p) => {
                  const isFav = wishlistIds.includes(p.id);
                  const inCartQty = getCartCount(p.id);
                  return (
                    <div key={p.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col hover:shadow-md transition-all">
                      <div className="relative h-36 bg-slate-50 flex items-center justify-center overflow-hidden">
                        {p.imageUrl ? (
                          <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
                        ) : (
                          <Package className="w-10 h-10 text-slate-300" />
                        )}
                        <button
                          type="button"
                          onClick={() => toggleWishlist(p.id)}
                          className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white shadow-2xs flex items-center justify-center text-slate-400 hover:text-[#EC248C]"
                        >
                          <Heart className={`w-4 h-4 ${isFav ? 'text-[#EC248C] fill-[#EC248C]' : ''}`} />
                        </button>
                      </div>
                      <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <div className="text-[10px] font-bold uppercase text-slate-400">{p.categoryName || store.name}</div>
                          <div className="text-xs font-bold text-slate-900 line-clamp-2 mt-0.5">{p.name}</div>
                          <div className="text-sm font-num font-black mt-1 text-[#126AB2]">{formatRupiah(p.sellPrice)}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => addToCart(p)}
                          className="w-full h-9 rounded-xl text-[11.5px] font-extrabold text-white bg-[#EC248C] hover:bg-[#CE1A78]"
                        >
                          {inCartQty > 0 ? `+ Keranjang (${inCartQty})` : '+ Keranjang'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      ) : bottomTab === 'belanja' ? (
        /* =====================================================================
         * TAB 2: BELANJA (Exact Match image_f1a1fd1c.png — "Daftar Belanja")
         * ===================================================================== */
        <>
          <header style={{ backgroundColor: primaryColor }} className="text-white px-4 py-3.5 shrink-0">
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img src="/assets/rfd_store_white_tp.png" alt={store.name} className="h-6 w-auto object-contain hidden sm:block" />
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight">Daftar Belanja</h1>
              </div>
              <button
                type="button"
                onClick={() => setBelanjaSearchOpen((v) => !v)}
                className="p-2 rounded-xl hover:bg-white/15"
                aria-label="Cari produk"
              >
                <Search className="w-5 h-5" />
              </button>
            </div>
            {belanjaSearchOpen && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setCatalogMode(true);
                }}
                className="max-w-7xl mx-auto mt-2.5 flex items-center bg-white rounded-xl h-10 px-3"
              >
                <Search className="w-4 h-4 text-[#126AB2] mr-2 shrink-0" />
                <input
                  type="text"
                  value={sfSearch}
                  onChange={(e) => setSfSearch(e.target.value)}
                  placeholder="Cari produk kebutuhan Anda..."
                  className="flex-1 text-xs text-slate-900 focus:outline-none"
                  autoFocus
                />
                {sfSearch && (
                  <button type="button" onClick={() => setSfSearch('')} className="text-slate-400">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </form>
            )}
          </header>

          {/* 2 Sub-tabs: Belanja Rutin | Belanja Favorit */}
          <div className="bg-white border-b border-slate-200 shrink-0">
            <div className="max-w-7xl mx-auto grid grid-cols-2">
              <button
                type="button"
                onClick={() => setBelanjaSubTab('rutin')}
                className={`h-12 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold border-b-2 transition-colors ${
                  belanjaSubTab === 'rutin'
                    ? 'border-[#126AB2] text-[#126AB2]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Layers className="w-4 h-4" /> Belanja Rutin
              </button>
              <button
                type="button"
                onClick={() => setBelanjaSubTab('favorit')}
                className={`h-12 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold border-b-2 transition-colors ${
                  belanjaSubTab === 'favorit'
                    ? 'border-[#126AB2] text-[#126AB2]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Heart className="w-4 h-4" /> Belanja Favorit ({wishlistIds.length})
              </button>
            </div>
          </div>

          <div className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-5 py-4 space-y-6">
            {/* Rekomendasi Untuk Kamu / Favorit Horizontal Strip */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  {belanjaSubTab === 'favorit' ? 'Produk Favorit Kamu' : 'Rekomendasi Untuk Kamu'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setSfCategory('semua');
                    setCatalogMode(true);
                  }}
                  className="text-xs font-extrabold text-[#126AB2] hover:underline"
                >
                  Lihat Semua
                </button>
              </div>

              {(() => {
                const list =
                  belanjaSubTab === 'favorit'
                    ? visibleGoods.filter((p) => wishlistIds.includes(p.id))
                    : visibleGoods.filter((p) => !sfSearch.trim() || p.name.toLowerCase().includes(sfSearch.trim().toLowerCase()));

                if (list.length === 0) {
                  return (
                    <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-8 text-center space-y-2.5 text-xs">
                      <Heart className="w-9 h-9 mx-auto text-[#EC248C]/40" />
                      <div className="font-bold text-slate-800">
                        {belanjaSubTab === 'favorit' ? 'Daftar Belanja Favorit masih kosong' : 'Produk belum tersedia'}
                      </div>
                      <p className="text-slate-500">
                        Tekan ikon hati pada produk untuk memasukkannya ke daftar Belanja Favorit.
                      </p>
                      <button
                        type="button"
                        onClick={() => setBelanjaSubTab('rutin')}
                        className="px-4 py-2 rounded-xl bg-[#EC248C] text-white font-bold"
                      >
                        Lihat Rekomendasi
                      </button>
                    </div>
                  );
                }

                return (
                  <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
                    {list.slice(0, 12).map((p, idx) => {
                      const inCartQty = getCartCount(p.id);
                      const isFav = wishlistIds.includes(p.id);
                      return (
                        <div
                          key={p.id}
                          className="w-[156px] sm:w-[180px] shrink-0 snap-start bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col shadow-2xs"
                        >
                          <div className="relative h-32 bg-slate-50 flex items-center justify-center">
                            {p.imageUrl ? (
                              <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
                            ) : (
                              <Package className="w-9 h-9 text-slate-300" />
                            )}
                            <button
                              type="button"
                              onClick={() => toggleWishlist(p.id)}
                              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-white shadow-2xs flex items-center justify-center text-slate-400 hover:text-[#EC248C]"
                            >
                              <Heart className={`w-3.5 h-3.5 ${isFav ? 'text-[#EC248C] fill-[#EC248C]' : ''}`} />
                            </button>
                            <div
                              className={`absolute bottom-0 left-2 right-2 text-center text-[10px] font-extrabold text-white py-0.5 rounded-t-lg truncate px-2 ${
                                idx % 2 === 0 ? 'bg-[#126AB2]' : 'bg-[#EC248C]'
                              }`}
                            >
                              {p.categoryName || 'Produk Pilihan'}
                            </div>
                          </div>

                          <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                            <div>
                              <div className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug min-h-[32px]">
                                {p.name}
                              </div>
                              <div className="text-sm font-num font-black text-slate-900 mt-1">
                                {formatRupiah(p.sellPrice)}
                              </div>
                              <div className="flex items-center gap-1 text-[10px] text-amber-700 font-bold mt-1">
                                <Sparkles className="w-3 h-3 text-[#FDD604] fill-[#FDD604]" /> Pengiriman Instan
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => addToCart(p)}
                              className="w-full h-8 rounded-xl border border-[#EC248C] text-[#EC248C] hover:bg-[#EC248C] hover:text-white font-extrabold text-[11px] transition-colors"
                            >
                              {inCartQty > 0 ? `+ Keranjang (${inCartQty})` : '+ Keranjang'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {/* Belanja Berdasarkan Kategori */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">Belanja Berdasarkan Kategori</h2>
                <button
                  type="button"
                  onClick={() => {
                    setSfCategory('semua');
                    setCatalogMode(true);
                  }}
                  className="text-xs font-extrabold text-[#126AB2] hover:underline"
                >
                  Lihat Semua
                </button>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-2.5 sm:gap-3.5">
                {categories.map((cat, idx) => {
                  const count = visibleGoods.filter((g) => (g.categoryName || '').toLowerCase() === cat.name.toLowerCase()).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSfCategory(cat.name);
                        setCatalogMode(true);
                      }}
                      className="flex flex-col items-center gap-1.5 text-center group"
                    >
                      <div className={`w-full aspect-square rounded-2xl ${CAT_SOFT_COLORS[idx % CAT_SOFT_COLORS.length]} border border-slate-200/70 flex flex-col items-center justify-center p-2 group-hover:border-[#126AB2] transition-colors`}>
                        <div className={`w-10 h-10 rounded-xl ${CAT_COLORS[idx % CAT_COLORS.length]} text-white flex items-center justify-center shadow-2xs`}>
                          <Tag className="w-5 h-5" />
                        </div>
                        <span className="mt-1 text-[9.5px] font-num font-bold opacity-75">{count} item</span>
                      </div>
                      <span className="text-[11px] font-bold text-slate-800 line-clamp-2 leading-tight">
                        {cat.name}
                      </span>
                    </button>
                  );
                })}
                {categories.length === 0 && (
                  <div className="col-span-full py-6 text-center text-xs text-slate-400 bg-white rounded-xl border border-slate-200">
                    Belum ada kategori produk.
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      ) : bottomTab === 'promo' ? (
        /* =====================================================================
         * TAB 3: PROMO (Exact Match image_68fcd936.png — "Promo" + 4 Sub-tabs + Empty State)
         * ===================================================================== */
        <>
          <header style={{ backgroundColor: primaryColor }} className="text-white px-4 py-3.5 shrink-0">
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img src="/assets/rfd_store_white_tp.png" alt={store.name} className="h-6 w-auto object-contain hidden sm:block" />
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight">Promo</h1>
              </div>
              <button
                type="button"
                onClick={() => setPromoSearchOpen((v) => !v)}
                className="p-2 rounded-xl hover:bg-white/15"
                aria-label="Cari promo"
              >
                <Search className="w-5 h-5" />
              </button>
            </div>
            {promoSearchOpen && (
              <div className="max-w-7xl mx-auto mt-2.5 flex items-center bg-white rounded-xl h-10 px-3">
                <Search className="w-4 h-4 text-[#126AB2] mr-2 shrink-0" />
                <input
                  type="text"
                  value={sfSearch}
                  onChange={(e) => setSfSearch(e.target.value)}
                  placeholder="Cari barang promo RFD Store..."
                  className="flex-1 text-xs text-slate-900 focus:outline-none"
                  autoFocus
                />
              </div>
            )}
          </header>

          <div className="bg-white border-b border-slate-200 py-3.5 shrink-0">
            <div
              className="max-w-7xl mx-auto px-3.5 sm:px-5 space-y-2.5"
              onMouseEnter={() => setPromoBannerPaused(true)}
              onMouseLeave={() => setPromoBannerPaused(false)}
            >
              <div className="relative overflow-hidden rounded-2xl">
                <div
                  className="flex transition-transform duration-500 ease-out"
                  style={{ transform: `translateX(-${promoBannerSlide * 100}%)` }}
                >
                  {[
                    {
                      bg: '#126AB2',
                      badge: 'PROMO MINGGUAN',
                      title: `Pesta Untung ${store.name}`,
                      subtitle: 'Bebas Ongkir · R-Poin Berlimpah setiap belanja',
                      subColor: 'text-blue-100',
                      Icon: Percent,
                    },
                    {
                      bg: '#EC248C',
                      badge: 'BIG SALE MEMBER',
                      title: 'Harga Spesial Member',
                      subtitle: 'Extra Diskon + Voucher Potongan Langsung',
                      subColor: 'text-pink-100',
                      Icon: Ticket,
                    },
                    {
                      bg: '#0B4575',
                      badge: 'TEBUS MURAH & R-POIN',
                      title: 'Tukar Poin Jadi Lebih Hemat',
                      subtitle: 'Paket sembako & kebutuhan harian spesial akhir pekan',
                      subColor: 'text-blue-100',
                      Icon: Gift,
                    },
                  ].map((slide, idx) => {
                    const SlideIcon = slide.Icon;
                    return (
                      <div
                        key={idx}
                        style={{ backgroundColor: slide.bg }}
                        className="w-full shrink-0 p-5 sm:p-6 text-white flex items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <span className="inline-block px-2 py-0.5 rounded bg-[#FDD604] text-[#0B4575] text-[9.5px] font-black uppercase">
                            {slide.badge}
                          </span>
                          <div className="text-lg sm:text-2xl font-black leading-tight">
                            {slide.title}
                          </div>
                          <div className={`text-xs sm:text-sm ${slide.subColor}`}>
                            {slide.subtitle}
                          </div>
                        </div>
                        <SlideIcon className="w-14 h-14 sm:w-20 sm:h-20 text-[#FDD604] shrink-0" />
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setPromoBannerSlide((prev) => (prev - 1 + promoBannerCount) % promoBannerCount)
                  }
                  aria-label="Banner sebelumnya"
                  className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full bg-white/90 text-[#0B4575] hover:bg-white shadow absolute left-2.5 top-1/2 -translate-y-1/2"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPromoBannerSlide((prev) => (prev + 1) % promoBannerCount)}
                  aria-label="Banner berikutnya"
                  className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full bg-white/90 text-[#0B4575] hover:bg-white shadow absolute right-2.5 top-1/2 -translate-y-1/2"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5">
                  {[0, 1, 2].map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPromoBannerSlide(idx)}
                      aria-label={`Lihat banner promo ${idx + 1}`}
                      className={`h-2 rounded-full transition-all ${promoBannerSlide === idx ? 'w-6 bg-[#126AB2]' : 'w-2 bg-slate-300 hover:bg-slate-400'}`}
                    />
                  ))}
                </div>
                <span className="text-[10.5px] font-bold font-num text-slate-500">
                  {promoBannerSlide + 1} / {promoBannerCount}
                </span>
              </div>
            </div>

            {/* 4 Icon Sub-Tabs: Harga Spesial | Gratis Produk | Paket | Tebus Murah */}
            <div className="max-w-7xl mx-auto px-3 sm:px-5 mt-2 flex items-center gap-2 sm:gap-5 overflow-x-auto no-scrollbar border-t border-slate-100 pt-2">
              {[
                { key: 'harga_spesial', label: 'Harga Spesial', icon: Tag },
                { key: 'gratis_produk', label: 'Gratis Produk', icon: Gift },
                { key: 'paket', label: 'Paket', icon: Package },
                { key: 'tebus_murah', label: 'Tebus Murah', icon: Percent },
              ].map((t) => {
                const Icon = t.icon;
                const active = promoSubTab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setPromoSubTab(t.key as typeof promoSubTab)}
                    className={`pb-2.5 px-2.5 flex items-center gap-1.5 text-xs font-bold whitespace-nowrap border-b-2 transition-colors ${
                      active
                        ? 'border-[#126AB2] text-[#126AB2]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-[#EC248C]' : ''}`} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-5 py-5">
            {promoFilteredProducts.length === 0 ? (
              /* Friendly RFD-branded Empty State Illustration matching image_68fcd936.png */
              <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4 shadow-2xs my-4">
                <div className="w-36 h-28 mx-auto rounded-2xl bg-[#EDF5FC] flex items-center justify-center relative">
                  <div className="w-16 h-16 rounded-2xl bg-[#FDD604] flex items-center justify-center shadow-sm">
                    <ShoppingBag className="w-8 h-8 text-[#126AB2]" />
                  </div>
                  <span className="absolute top-3 left-5 px-2 py-0.5 rounded-lg bg-[#126AB2] text-white text-[9px] font-black -rotate-12">
                    PROMO
                  </span>
                  <span className="absolute bottom-3 right-5 px-2 py-0.5 rounded-lg bg-[#EC248C] text-white text-[9px] font-black rotate-12">
                    RFD
                  </span>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-extrabold text-slate-900">Promo tidak tersedia</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Yah, sayang banget promo di kategori ini belum tersedia. Biar gak ketinggalan lagi, cek promo Harga Spesial atau Tebus Murah di {store.name}!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPromoSubTab('harga_spesial')}
                  className="px-5 py-2.5 rounded-xl bg-[#126AB2] hover:bg-[#0D528C] text-white text-xs font-extrabold"
                >
                  Lihat Harga Spesial
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                {promoFilteredProducts.map((p) => {
                  const inCartQty = getCartCount(p.id);
                  return (
                    <div key={p.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
                      <div className="relative h-36 bg-slate-50 flex items-center justify-center">
                        {p.imageUrl ? <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" /> : <Package className="w-9 h-9 text-slate-300" />}
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#EC248C] text-white text-[9.5px] font-black uppercase">
                          {promoSubTab === 'paket' ? 'Grosir' : promoSubTab === 'tebus_murah' ? 'Hemat' : 'Spesial'}
                        </span>
                      </div>
                      <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900 line-clamp-2">{p.name}</div>
                          <div className="text-sm font-num font-black text-[#EC248C] mt-1">{formatRupiah(p.sellPrice)}</div>
                          {p.wholesalePrice && p.wholesalePrice > 0 && (
                            <div className="text-[10.5px] font-num font-semibold text-[#126AB2]">
                              Grosir ≥{p.wholesaleMinQty || 5}: {formatRupiah(p.wholesalePrice)}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => addToCart(p)}
                          className="w-full h-9 rounded-xl text-[11.5px] font-extrabold text-white bg-[#EC248C] hover:bg-[#CE1A78]"
                        >
                          {inCartQty > 0 ? `+ Keranjang (${inCartQty})` : '+ Keranjang'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      ) : bottomTab === 'pesanan' ? (
        /* =====================================================================
         * TAB 4: PESANAN (Exact Match image_8f834b35.png & image_529d7cfc.png — "Riwayat Pesanan")
         * ===================================================================== */
        <>
          <header style={{ backgroundColor: primaryColor }} className="text-white px-4 py-3.5 shrink-0">
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img src="/assets/rfd_store_white_tp.png" alt={store.name} className="h-6 w-auto object-contain hidden sm:block" />
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight">Riwayat Pesanan</h1>
              </div>
              {activeAccountEntry && (
                <span className="text-[11px] font-bold bg-white/15 px-2.5 py-1 rounded-lg">
                  {activeCustomer?.code || activeAccountEntry.acc.customerCode}
                </span>
              )}
            </div>
          </header>

          {/* 2-Tab Bar: Transaksi di Aplikasi | Transaksi di Toko */}
          <div className="bg-white border-b border-slate-200 shrink-0">
            <div className="max-w-7xl mx-auto grid grid-cols-2">
              <button
                type="button"
                onClick={() => setPesananSubTab('aplikasi')}
                className={`h-12 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold border-b-2 transition-colors ${
                  pesananSubTab === 'aplikasi'
                    ? 'border-[#126AB2] text-[#126AB2]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <ShoppingBag className="w-4 h-4" /> Transaksi di Aplikasi
              </button>
              <button
                type="button"
                onClick={() => setPesananSubTab('toko')}
                className={`h-12 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold border-b-2 transition-colors ${
                  pesananSubTab === 'toko'
                    ? 'border-[#126AB2] text-[#126AB2]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Store className="w-4 h-4" /> Transaksi di Toko ({memberEReceipts.length})
              </button>
            </div>
          </div>

          <div className="flex-1 max-w-3xl w-full mx-auto px-3.5 sm:px-5 py-4 space-y-3.5">
            {!activeAccountEntry ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3 shadow-2xs my-4">
                <div className="w-14 h-14 rounded-2xl bg-[#EDF5FC] text-[#126AB2] mx-auto flex items-center justify-center">
                  <Receipt className="w-7 h-7" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">Masuk Akun Member Dulu</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                  Daftar atau masuk ke akun member RFD Store untuk melihat riwayat pesanan aplikasi dan E-Receipt transaksi toko Anda.
                </p>
                <button
                  type="button"
                  onClick={() => openAuthGate('daftar')}
                  className="px-5 py-2.5 rounded-xl bg-[#EC248C] hover:bg-[#CE1A78] text-white text-xs font-extrabold"
                >
                  Daftar / Masuk Akun Member
                </button>
              </div>
            ) : pesananSubTab === 'aplikasi' ? (
              memberOrders.length === 0 ? (
                /* Empty state matching image_8f834b35.png */
                <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4 shadow-2xs my-4">
                  <div className="w-40 h-28 mx-auto rounded-2xl bg-[#EDF5FC] flex items-center justify-center relative">
                    <div className="w-14 h-14 rounded-2xl bg-[#126AB2] text-white flex items-center justify-center shadow">
                      <ShoppingCart className="w-7 h-7" />
                    </div>
                    <div className="absolute right-6 bottom-3 w-10 h-10 rounded-xl bg-[#FDD604] text-[#0B4575] flex items-center justify-center shadow-2xs">
                      <ShoppingBag className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-extrabold text-slate-900">Belum ada transaksi</h3>
                    <p className="text-xs text-slate-500">Tunggu apa lagi, belanja sekarang</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBottomTab('belanja')}
                    className="px-6 py-2.5 rounded-xl bg-[#EC248C] hover:bg-[#CE1A78] text-white text-xs font-extrabold"
                  >
                    Yuk, Belanja
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {memberOrders.map((o) => {
                    const parsed = parseWebsiteOrderPayload(o);
                    const payStatus = parsed?.paymentStatus;
                    const isPaid = payStatus === 'dibayar';
                    const isAwaitingAcc = payStatus === 'menunggu_acc';
                    const isRejected = payStatus === 'ditolak';
                    const isWaitingPay = !isPaid && !isAwaitingAcc && (o.status === 'menunggu' || isRejected || payStatus === 'menunggu');
                    return (
                      <div key={o.id} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 shadow-2xs text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-num font-extrabold text-[#126AB2]">{o.code}</div>
                            <div className="text-[11px] text-slate-500">{formatDateTime(o.date)}</div>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold uppercase ${
                              isRejected
                                ? 'bg-rose-100 text-rose-700'
                                : isAwaitingAcc
                                  ? 'bg-[#FFF7CC] text-[#785500] border border-[#FDE68A]'
                                  : isWaitingPay
                                    ? 'bg-amber-100 text-amber-800'
                                    : o.status === 'baru'
                                      ? 'bg-pink-100 text-[#EC248C]'
                                      : o.status === 'selesai' || o.status === 'dikirim'
                                        ? 'bg-emerald-100 text-emerald-700'
                                        : 'bg-[#EDF5FC] text-[#126AB2]'
                            }`}
                          >
                            {isRejected
                              ? 'Bukti Ditolak'
                              : isAwaitingAcc
                                ? 'Menunggu ACC Kasir'
                                : isWaitingPay
                                  ? 'Menunggu Bayar'
                                  : o.status}
                          </span>
                        </div>
                        <div className="text-slate-700 font-medium">{o.title}</div>
                        {isRejected && parsed?.rejectReason && (
                          <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                            Alasan ditolak: <strong>{parsed.rejectReason}</strong>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <div className="flex items-center gap-2">
                            <span className="font-num font-black text-slate-900 text-sm">{formatRupiah(o.amount)}</span>
                            <span className="text-[10.5px] text-slate-500">
                              {parsed?.paymentMethod?.toUpperCase() || o.accountName || 'COD'}
                              {isPaid
                                ? ' · ACC Lunas'
                                : isAwaitingAcc
                                  ? ' · Dicek Kasir'
                                  : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {parsed?.paymentProofDataUrl && (
                              <button
                                type="button"
                                onClick={() => setPreviewProofUrl(parsed.paymentProofDataUrl || '')}
                                className="px-2.5 py-1.5 rounded-xl bg-[#EDF5FC] text-[#126AB2] font-bold text-[11px] flex items-center gap-1"
                              >
                                <ImageIcon className="w-3.5 h-3.5" /> Bukti
                              </button>
                            )}
                            {isWaitingPay && (
                              <button
                                type="button"
                                onClick={() => handleOpenPendingOrderPayment(o)}
                                className="px-3.5 py-1.5 rounded-xl bg-[#EC248C] hover:bg-[#CE1A78] text-white font-bold text-[11px]"
                              >
                                {isRejected ? 'Upload Ulang' : 'Bayar Sekarang'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              /* TRANSAKSI DI TOKO — Exact Match image_529d7cfc.png (E-Receipt History + 90-day strip + CS Card) */
              <div className="space-y-3">
                <div>
                  <select
                    value={tokoDateFilter}
                    onChange={(e) => setTokoDateFilter(e.target.value as typeof tokoDateFilter)}
                    className="h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 shadow-2xs"
                  >
                    <option value="all">Semua Tanggal (90 Hari)</option>
                    <option value="30d">30 Hari Terakhir</option>
                    <option value="7d">7 Hari Terakhir</option>
                  </select>
                </div>

                {/* CS + 90-day E-receipt Banner matching screenshot */}
                <div className="rounded-2xl overflow-hidden border border-[#126AB2]/30 bg-white shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setCsModalOpen(true)}
                    className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-full bg-[#EDF5FC] text-[#126AB2] flex items-center justify-center shrink-0">
                        <Headphones className="w-5 h-5" />
                      </div>
                      <div className="text-xs font-semibold text-slate-800 leading-snug">
                        Belum terima e-receipt? Klik di sini untuk terhubung dengan Customer Service
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                  <div className="bg-[#EDF5FC] border-t border-[#126AB2]/20 px-3.5 py-2 text-[11px] font-bold text-[#0B4575]">
                    E-receipt tersedia selama 90 hari sejak tanggal cetak
                  </div>
                </div>

                {/* E-Receipt Cards List */}
                {memberEReceipts.length === 0 ? (
                  <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-8 text-center space-y-2 text-xs">
                    <Receipt className="w-9 h-9 mx-auto text-slate-300" />
                    <div className="font-bold text-slate-700">Belum ada E-Receipt transaksi di toko</div>
                    <p className="text-slate-500 max-w-sm mx-auto">
                      Saat kasir RFD Store memilih nama Anda dan menekan &ldquo;Kirim E-Receipt&rdquo;, struk digital akan langsung muncul di sini.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {memberEReceipts.map(({ rec, receipt }) => (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => setSelectedEReceipt(receipt)}
                        className="w-full text-left bg-white border border-slate-200 hover:border-[#126AB2] rounded-2xl p-4 flex items-center justify-between gap-3 shadow-2xs transition-colors"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 flex items-center justify-center shrink-0">
                            <Receipt className="w-5 h-5" />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="text-[11px] text-slate-500 font-medium">
                              {formatShortReceiptDate(receipt.soldAt)}
                            </div>
                            <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                              {receipt.branchCode ? `${receipt.branchCode} - ` : ''}{receipt.branchName}
                            </div>
                            <div className="text-[11px] font-num text-slate-500">
                              {receipt.invoiceNo} · <span className="font-bold text-[#126AB2]">{formatRupiah(receipt.grandTotal)}</span>
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      ) : (
        /* =====================================================================
         * TAB 5: AKUN (Exact Match image_e6805075.png — Member Tier, Loyalty Tiles, Shopping Mission, Settings)
         * ===================================================================== */
        <>
          <header style={{ backgroundColor: primaryColor }} className="text-white px-4 py-3.5 shrink-0">
            <div className="max-w-7xl mx-auto flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img src="/assets/rfd_store_white_tp.png" alt={store.name} className="h-6 w-auto object-contain hidden sm:block" />
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight">Akun</h1>
              </div>
              {activeAccountEntry && (
                <button
                  type="button"
                  onClick={() => persistSessionId('')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold"
                >
                  <LogOut className="w-3.5 h-3.5" /> Keluar
                </button>
              )}
            </div>
          </header>

          <div className="flex-1 max-w-2xl w-full mx-auto px-3.5 sm:px-5 py-4 space-y-4">
            {!activeAccountEntry ? (
              /* Registration / Login Card inside Akun Tab */
              <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
                <div style={{ backgroundColor: deepColor }} className="p-5 text-white space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FDD604] text-[#0B4575] text-[10px] font-black uppercase">
                    <Sparkles className="w-3 h-3" /> Member Resmi {store.name}
                  </div>
                  <h2 className="text-lg font-extrabold">Buat Akun Member &amp; Terima E-Receipt</h2>
                  <p className="text-xs text-blue-100">
                    Pembeli yang mendaftar otomatis tercatat sebagai Member di {store.name}, mendapat R-Poin, serta struk digital E-Receipt di setiap belanja kasir.
                  </p>
                </div>

                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('daftar');
                        setAuthError('');
                      }}
                      className={`py-2 rounded-lg transition-colors ${
                        authMode === 'daftar' ? 'bg-white text-[#126AB2] shadow-2xs' : 'text-slate-500'
                      }`}
                    >
                      Daftar Akun Member
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('masuk');
                        setAuthError('');
                      }}
                      className={`py-2 rounded-lg transition-colors ${
                        authMode === 'masuk' ? 'bg-white text-[#126AB2] shadow-2xs' : 'text-slate-500'
                      }`}
                    >
                      Masuk Akun
                    </button>
                  </div>

                  {authError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                      {authError}
                    </div>
                  )}

                  {authMode === 'daftar' ? (
                    <form onSubmit={handleRegisterSubmit} className="space-y-3 text-xs">
                      <div>
                        <label className="font-semibold text-slate-600">Nama Lengkap *</label>
                        <input
                          required
                          value={regForm.name}
                          onChange={(e) => setRegForm((p) => ({ ...p, name: e.target.value }))}
                          placeholder="Nama lengkap Anda"
                          className="mt-1 w-full h-10 px-3 border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-600">No. HP / WhatsApp *</label>
                        <input
                          required
                          value={regForm.phone}
                          onChange={(e) => setRegForm((p) => ({ ...p, phone: e.target.value }))}
                          placeholder="08xxxxxxxxxx"
                          className="mt-1 w-full h-10 px-3 border border-slate-200 rounded-xl font-num"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-600">Alamat Lengkap</label>
                        <input
                          value={regForm.address}
                          onChange={(e) => setRegForm((p) => ({ ...p, address: e.target.value }))}
                          placeholder="Alamat pengantaran"
                          className="mt-1 w-full h-10 px-3 border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="font-semibold text-slate-600">Email (opsional)</label>
                          <input
                            type="email"
                            value={regForm.email}
                            onChange={(e) => setRegForm((p) => ({ ...p, email: e.target.value }))}
                            placeholder="nama@email.com"
                            className="mt-1 w-full h-10 px-3 border border-slate-200 rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="font-semibold text-slate-600">Buat PIN (4-6 angka) *</label>
                          <input
                            required
                            type="password"
                            maxLength={10}
                            value={regForm.pin}
                            onChange={(e) => setRegForm((p) => ({ ...p, pin: e.target.value }))}
                            placeholder="Contoh: 123456"
                            className="mt-1 w-full h-10 px-3 border border-slate-200 rounded-xl font-num"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={authLoading}
                        className="w-full h-11 rounded-xl bg-[#EC248C] hover:bg-[#CE1A78] text-white font-extrabold text-xs"
                      >
                        {authLoading ? 'Mendaftarkan Member...' : 'Daftar & Aktifkan Member Otomatis'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleLoginSubmit} className="space-y-3 text-xs">
                      <div>
                        <label className="font-semibold text-slate-600">No. HP Terdaftar *</label>
                        <input
                          required
                          value={loginForm.phone}
                          onChange={(e) => setLoginForm((p) => ({ ...p, phone: e.target.value }))}
                          placeholder="08xxxxxxxxxx"
                          className="mt-1 w-full h-10 px-3 border border-slate-200 rounded-xl font-num"
                        />
                      </div>
                      <div>
                        <label className="font-semibold text-slate-600">PIN Akun *</label>
                        <input
                          required
                          type="password"
                          value={loginForm.pin}
                          onChange={(e) => setLoginForm((p) => ({ ...p, pin: e.target.value }))}
                          placeholder="Masukkan PIN"
                          className="mt-1 w-full h-10 px-3 border border-slate-200 rounded-xl font-num"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full h-11 rounded-xl bg-[#126AB2] hover:bg-[#0D528C] text-white font-extrabold text-xs"
                      >
                        Masuk ke Akun Member
                      </button>
                    </form>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs text-xs">
                  <PWAInstallPrompt
                    storeName={store.name}
                    variant="menuRow"
                    primaryColor={primaryColor}
                  />
                </div>
              </div>
            ) : (
              /* Signed-In Member Profile Matching image_e6805075.png */
              <>
                <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 space-y-4 shadow-sm">
                  {/* Profile Header */}
                  <button
                    type="button"
                    onClick={() => {
                      setProfileForm({
                        name: activeAccountEntry.acc.name,
                        phone: activeAccountEntry.acc.phone,
                        address: activeAccountEntry.acc.address || '',
                        email: activeAccountEntry.acc.email || '',
                        pin: activeAccountEntry.acc.pin,
                      });
                      setEditProfileOpen(true);
                    }}
                    className="w-full flex items-center justify-between gap-3 text-left"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-14 h-14 rounded-full bg-[#EDF5FC] border border-blue-200 flex items-center justify-center text-[#126AB2] shrink-0">
                        <User className="w-7 h-7" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-black text-slate-900 uppercase truncate">
                          {activeAccountEntry.acc.name}
                        </div>
                        <div className="text-xs font-num text-slate-600">{activeAccountEntry.acc.phone}</div>
                        <div className="text-[11px] font-num font-bold text-[#126AB2]">
                          Member {activeCustomer?.code || activeAccountEntry.acc.customerCode}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
                  </button>

                  {/* Solid Tier Banner (NEWBIE / SILVER / GOLD / PLATINUM) */}
                  <div
                    onClick={() => setTierModalOpen(true)}
                    style={{ backgroundColor: deepColor }}
                    className="rounded-2xl p-4 text-white flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-[#FDD604] text-[#0B4575] flex items-center justify-center shrink-0">
                        <Gift className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="text-sm font-black tracking-wide uppercase">{activeTier}</div>
                        <div className="text-[11px] text-blue-100">
                          Anggota sejak {formatDate(activeAccountEntry.acc.joinedAt)}
                        </div>
                      </div>
                    </div>
                    <div className="w-8 h-8 rounded-full bg-white text-[#126AB2] flex items-center justify-center shrink-0">
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </div>

                  {/* 4 Loyalty Tiles: R-Poin | RFD Star | Stamp | Voucher */}
                  <div className="grid grid-cols-4 gap-2 pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => setTierModalOpen(true)}
                      className="p-2 rounded-xl hover:bg-slate-50 flex flex-col items-center gap-1"
                    >
                      <div className="w-8 h-8 rounded-full bg-[#FFF7CC] text-[#B45309] flex items-center justify-center">
                        <Award className="w-4 h-4" />
                      </div>
                      <div className="text-xs font-num font-black text-slate-900">{formatNumber(activeMemberPoints)}</div>
                      <div className="text-[11px] font-bold text-[#126AB2]">R-Poin</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTierModalOpen(true)}
                      className="p-2 rounded-xl hover:bg-slate-50 flex flex-col items-center gap-1"
                    >
                      <div className="w-8 h-8 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center">
                        <Star className="w-4 h-4" />
                      </div>
                      <div className="text-xs font-num font-black text-slate-900">{activeAccountEntry.acc.stars}</div>
                      <div className="text-[11px] font-bold text-[#126AB2]">RFD Star</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTierModalOpen(true)}
                      className="p-2 rounded-xl hover:bg-slate-50 flex flex-col items-center gap-1"
                    >
                      <div className="w-8 h-8 rounded-full bg-pink-50 text-[#EC248C] flex items-center justify-center">
                        <Tag className="w-4 h-4" />
                      </div>
                      <div className="text-xs font-num font-black text-slate-900">{activeAccountEntry.acc.stamps}</div>
                      <div className="text-[11px] font-bold text-[#126AB2]">Stamp</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSfQuickTab('voucher');
                        setBottomTab('beranda');
                      }}
                      className="p-2 rounded-xl hover:bg-slate-50 flex flex-col items-center gap-1"
                    >
                      <div className="w-8 h-8 rounded-full bg-[#EDF5FC] text-[#126AB2] flex items-center justify-center">
                        <Ticket className="w-4 h-4" />
                      </div>
                      <div className="text-xs font-num font-black text-slate-900">{vouchers.length}</div>
                      <div className="text-[11px] font-bold text-[#126AB2]">Voucher</div>
                    </button>
                  </div>
                </div>

                {/* SHOPPING MISSION Card (Solid #EC248C matching image_e6805075.png structure) */}
                <div style={{ backgroundColor: '#EC248C' }} className="rounded-3xl p-4 sm:p-5 text-white space-y-3 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-base font-black tracking-wide italic uppercase">
                        SHOPPING <span className="text-[#FDD604]">MISSION</span>
                      </div>
                      <div className="text-[11px] text-pink-100">Selesaikan misi &amp; dapatkan hadiah R-Poinnya</div>
                    </div>
                    <Award className="w-8 h-8 text-[#FDD604]" />
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 text-slate-900">
                    <div className="bg-white rounded-2xl p-3 space-y-1">
                      <div className="text-xs font-extrabold flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-[#126AB2]" /> Harian
                      </div>
                      <div className="text-[11px] font-num font-bold text-slate-700">
                        {memberOrders.length > 0 || memberEReceipts.length > 0 ? '1/1 Selesai' : '0/1 Belanja'}
                      </div>
                      <div className="text-[10px] text-slate-500">Bonus +10 Poin</div>
                    </div>

                    <div className="bg-white rounded-2xl p-3 space-y-1">
                      <div className="text-xs font-extrabold flex items-center gap-1">
                        <Award className="w-3.5 h-3.5 text-[#B45309]" /> Bertingkat
                      </div>
                      <div className="text-[11px] font-num font-bold text-slate-700">
                        {Math.min(7, memberOrders.length + memberEReceipts.length)}/7 Misi
                      </div>
                      <div className="text-[10px] font-bold text-[#EC248C]">Aktif minggu ini</div>
                    </div>

                    <div className="bg-white rounded-2xl p-3 space-y-1">
                      <div className="text-xs font-extrabold flex items-center gap-1">
                        <Gift className="w-3.5 h-3.5 text-[#EC248C]" /> Eksklusif
                      </div>
                      <div className="text-[11px] font-bold text-slate-700">
                        {vouchers.length > 0 ? `${vouchers.length} Promo` : 'Tier ' + activeTier}
                      </div>
                      <div className="text-[10px] text-slate-500">Khusus Member</div>
                    </div>
                  </div>
                </div>

                {/* Settings Rows matching image_e6805075.png */}
                <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden shadow-2xs text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileForm({
                        name: activeAccountEntry.acc.name,
                        phone: activeAccountEntry.acc.phone,
                        address: activeAccountEntry.acc.address || '',
                        email: activeAccountEntry.acc.email || '',
                        pin: activeAccountEntry.acc.pin,
                      });
                      setEditProfileOpen(true);
                    }}
                    className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 text-left"
                  >
                    <div className="flex items-center gap-3">
                      <Settings className="w-5 h-5 text-[#126AB2]" />
                      <div>
                        <div className="font-bold text-slate-900">Pengaturan Akun</div>
                        <div className="text-[11px] text-slate-500">Ubah profil, alamat &amp; PIN member</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRatingSubmitted(false);
                      setRatingModalOpen(true);
                    }}
                    className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 text-left"
                  >
                    <div className="flex items-center gap-3">
                      <Sparkles className="w-5 h-5 text-[#126AB2]" />
                      <div>
                        <div className="font-bold text-slate-900">Rating &amp; Ulasan</div>
                        <div className="text-[11px] text-slate-500">Beri penilaian layanan {store.name}</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setPermModalOpen(true)}
                    className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 text-left"
                  >
                    <div className="flex items-center gap-3">
                      <Bell className="w-5 h-5 text-[#126AB2]" />
                      <div>
                        <div className="font-bold text-slate-900">Perizinan Aplikasi</div>
                        <div className="text-[11px] text-slate-500">Notifikasi E-Receipt &amp; status pesanan</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>

                  <PWAInstallPrompt
                    storeName={store.name}
                    variant="menuRow"
                    primaryColor={primaryColor}
                  />
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* =====================================================================
       * FIXED MOBILE 5-TAB BAR (Beranda | Belanja | Promo | Pesanan | Akun)
       * ===================================================================== */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-40">
        {cartQty > 0 && (
          <div className="bg-[#0B4575] text-white px-3.5 py-2 flex items-center justify-between gap-2 shadow-lg">
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[#FDD604] truncate">
                {cartQty} item di keranjang
              </div>
              <div className="text-xs font-num font-extrabold text-white">{formatRupiah(cartTotal)}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setOrderSuccessNo('');
                setCartOpen(true);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#FDD604] text-[#0B4575] text-xs font-black shrink-0"
            >
              Checkout →
            </button>
          </div>
        )}

        <div className="bg-white border-t border-slate-200 grid grid-cols-5 h-14 items-center px-1">
          {[
            { key: 'beranda', label: 'Beranda', icon: Home },
            { key: 'belanja', label: 'Belanja', icon: ShoppingBag },
            { key: 'promo', label: 'Promo', icon: Percent },
            { key: 'pesanan', label: 'Pesanan', icon: Receipt, badge: memberEReceipts.length + memberOrders.length },
            { key: 'akun', label: 'Akun', icon: User },
          ].map((nav) => {
            const NavIcon = nav.icon;
            const active = bottomTab === nav.key && !catalogMode && !infoTitle;
            return (
              <button
                key={nav.key}
                type="button"
                onClick={() => {
                  setCatalogMode(false);
                  setInfoTitle('');
                  setBottomTab(nav.key as AlfagiftBottomTab);
                }}
                className={`relative h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold border-t-2 transition-colors ${
                  active ? 'border-[#EC248C] text-[#EC248C]' : 'border-transparent text-slate-500'
                }`}
              >
                <div className="relative">
                  <NavIcon className="w-5 h-5" />
                  {typeof nav.badge === 'number' && nav.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#126AB2] text-white font-num text-[9px] font-black flex items-center justify-center">
                      {nav.badge}
                    </span>
                  )}
                </div>
                <span>{nav.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
       * MODALS: BRANCH, CART/CHECKOUT/PAYMENT, AUTH, E-RECEIPT VIEWER, AKUN
       * ===================================================================== */}
      {sfBranchModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Pilih Cabang Toko</h3>
                <p className="text-xs text-slate-500 mt-0.5">Pesanan &amp; E-Receipt mengikuti cabang pilihan</p>
              </div>
              <button type="button" onClick={() => setSfBranchModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              {(branches.length > 0 ? branches : [{ id: 'cab-1', name: store.name, code: 'PUSAT' } as Branch]).map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setSfBranchId(b.id);
                    setSfBranchModal(false);
                  }}
                  className={`w-full text-left p-3.5 rounded-xl border ${
                    sfBranchId === b.id ? 'border-[#126AB2] bg-[#EDF5FC]/60' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-bold text-slate-900">{b.name}</div>
                  <div className="text-[11px] text-slate-500">{b.address || `${visibleGoods.length} barang tersedia`}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Auth Gate Modal */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl">
            <div style={{ backgroundColor: primaryColor }} className="px-5 py-4 text-white flex items-center justify-between">
              <div className="font-extrabold text-sm flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#FDD604]" /> Akun Member {store.name}
              </div>
              <button type="button" onClick={() => setAuthModalOpen(false)} className="p-1 hover:bg-white/15 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('daftar');
                    setAuthError('');
                  }}
                  className={`py-2 rounded-lg ${authMode === 'daftar' ? 'bg-white text-[#126AB2] shadow-2xs' : 'text-slate-500'}`}
                >
                  Daftar Member Baru
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('masuk');
                    setAuthError('');
                  }}
                  className={`py-2 rounded-lg ${authMode === 'masuk' ? 'bg-white text-[#126AB2] shadow-2xs' : 'text-slate-500'}`}
                >
                  Masuk Akun
                </button>
              </div>
              {authError && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-medium">{authError}</div>
              )}
              {authMode === 'daftar' ? (
                <form onSubmit={handleRegisterSubmit} className="space-y-2.5">
                  <input required value={regForm.name} onChange={(e) => setRegForm((p) => ({ ...p, name: e.target.value }))} placeholder="Nama lengkap *" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
                  <input required value={regForm.phone} onChange={(e) => setRegForm((p) => ({ ...p, phone: e.target.value }))} placeholder="No. HP / WhatsApp *" className="w-full h-9 px-3 border border-slate-200 rounded-xl font-num" />
                  <input value={regForm.address} onChange={(e) => setRegForm((p) => ({ ...p, address: e.target.value }))} placeholder="Alamat pengantaran" className="w-full h-9 px-3 border border-slate-200 rounded-xl" />
                  <input required type="password" maxLength={10} value={regForm.pin} onChange={(e) => setRegForm((p) => ({ ...p, pin: e.target.value }))} placeholder="Buat PIN Login (4-6 angka) *" className="w-full h-9 px-3 border border-slate-200 rounded-xl font-num" />
                  <button type="submit" disabled={authLoading} className="w-full h-10 rounded-xl bg-[#EC248C] hover:bg-[#CE1A78] text-white font-extrabold">
                    {authLoading ? 'Menyimpan...' : 'Daftar & Jadi Member Otomatis'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLoginSubmit} className="space-y-2.5">
                  <input required value={loginForm.phone} onChange={(e) => setLoginForm((p) => ({ ...p, phone: e.target.value }))} placeholder="No. HP terdaftar *" className="w-full h-9 px-3 border border-slate-200 rounded-xl font-num" />
                  <input required type="password" value={loginForm.pin} onChange={(e) => setLoginForm((p) => ({ ...p, pin: e.target.value }))} placeholder="PIN Akun *" className="w-full h-9 px-3 border border-slate-200 rounded-xl font-num" />
                  <button type="submit" className="w-full h-10 rounded-xl bg-[#126AB2] hover:bg-[#0D528C] text-white font-extrabold">
                    Masuk Sekarang
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Shopping Cart & In-App QRIS / Transfer Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex justify-end backdrop-blur-xs">
          <div className="bg-white w-full max-w-md h-full flex flex-col shadow-2xl">
            <div className="px-5 py-4 bg-[#126AB2] text-white flex items-center justify-between shrink-0">
              <h3 className="text-sm font-extrabold flex items-center gap-2">
                {paymentSession ? (
                  <>
                    <Wallet className="w-4 h-4 text-[#FDD604]" /> Pembayaran ({paymentSession.code})
                  </>
                ) : (
                  <>
                    <ShoppingCart className="w-4 h-4 text-[#FDD604]" /> Keranjang ({cartQty})
                  </>
                )}
              </h3>
              <button type="button" onClick={() => setCartOpen(false)} className="p-1 hover:bg-white/15 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            {paymentSession ? (
              <form onSubmit={handleConfirmInAppPayment} className="flex-1 flex flex-col min-h-0">
                <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
                  <div className="rounded-2xl bg-[#0D528C] text-white p-4 space-y-2 shadow-sm">
                    <div className="flex items-center justify-between text-[11px] text-blue-100">
                      <span>Batas waktu bayar</span>
                      <span className="font-num font-bold bg-[#FDD604] text-[#0D528C] px-2 py-0.5 rounded-md tabular-nums">
                        {String(Math.floor(payCountdownSec / 60)).padStart(2, '0')}:
                        {String(payCountdownSec % 60).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] text-blue-100">Total Tagihan</div>
                        <div className="text-2xl font-num font-black tabular-nums">{formatRupiah(paymentSession.amount)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyPayField(String(paymentSession.amount), 'amt')}
                        className="px-2.5 py-1.5 rounded-lg bg-white/15 text-[11px] font-bold flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" /> {copiedPayField === 'amt' ? 'Disalin!' : 'Salin'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentSession((prev) => (prev ? { ...prev, method: 'qris' } : prev))}
                      className={`h-9 rounded-xl border-2 font-bold flex items-center justify-center gap-1.5 ${
                        paymentSession.method === 'qris' ? 'border-[#EC248C] bg-pink-50 text-[#EC248C]' : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      <QrCode className="w-4 h-4" /> QRIS Instan
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentSession((prev) => (prev ? { ...prev, method: 'transfer' } : prev))}
                      className={`h-9 rounded-xl border-2 font-bold flex items-center justify-center gap-1.5 ${
                        paymentSession.method === 'transfer' ? 'border-[#126AB2] bg-[#EDF5FC] text-[#126AB2]' : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      <Landmark className="w-4 h-4" /> Transfer Bank
                    </button>
                  </div>

                  {paymentSession.method === 'qris' ? (
                    <div className="border border-blue-200 bg-[#F4F8FE] rounded-2xl p-4 text-center space-y-2">
                      <div className="text-xs font-extrabold text-[#0D528C]">Scan QRIS Resmi {store.name}</div>
                      <div className="inline-flex p-3 bg-white rounded-2xl border-2 border-[#126AB2]/25">
                        {displayConfig?.qrisImageDataUrl ? (
                          <img src={displayConfig.qrisImageDataUrl} alt="QRIS RFD Store" className="w-44 h-44 object-contain" />
                        ) : (
                          <QRCodeSVG value={displayConfig?.qrisPayload?.trim() || `RFD-QRIS|ORDER:${paymentSession.code}|RP${paymentSession.amount}`} size={176} level="M" />
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {transferDestinations.map((dest, idx) => (
                        <div
                          key={dest.id}
                          onClick={() => setSelectedTransferIdx(idx)}
                          className={`p-3 rounded-xl border-2 cursor-pointer flex items-center justify-between gap-2 ${
                            selectedTransferIdx === idx ? 'border-[#126AB2] bg-[#EDF5FC]' : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-extrabold text-slate-900 truncate">{dest.label}</div>
                            {dest.accountNumber && dest.accountNumber !== dest.label && (
                              <div className="font-num font-bold text-[#126AB2] text-sm">{dest.accountNumber}</div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setSelectedTransferIdx(idx);
                              handleCopyPayField(dest.accountNumber || dest.label, 'acc');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[#126AB2] font-bold text-[11px]"
                          >
                            {copiedPayField === 'acc' && selectedTransferIdx === idx ? 'Disalin!' : 'Salin'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="text-[11px] font-bold text-slate-700">
                      {paymentSession.method === 'transfer'
                        ? 'Data Pengirim & Upload Bukti Transfer (Wajib)'
                        : 'Konfirmasi Pembayaran QRIS (Akan di-ACC Kasir)'}
                    </div>
                    <input
                      required
                      value={senderNameInput}
                      onChange={(e) => setSenderNameInput(e.target.value)}
                      placeholder="Nama pengirim / akun e-wallet *"
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      value={paymentRefInput}
                      onChange={(e) => setPaymentRefInput(e.target.value)}
                      placeholder="No. referensi / catatan (opsional)"
                      className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg font-num"
                    />

                    {/* Proof upload (Required for Transfer, Optional for QRIS) */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                        <Upload className="w-3.5 h-3.5 text-[#126AB2]" />
                        <span>
                          Foto / Screenshot Bukti Pembayaran{' '}
                          {paymentSession.method === 'transfer' ? (
                            <span className="text-[#EC248C]">*Wajib</span>
                          ) : (
                            <span className="text-slate-400">(opsional)</span>
                          )}
                        </span>
                      </label>

                      {paymentProofDataUrl ? (
                        <div className="relative rounded-xl border border-emerald-300 bg-white p-2 flex items-center gap-3">
                          <img
                            src={paymentProofDataUrl}
                            alt="Bukti transfer"
                            className="w-16 h-16 object-cover rounded-lg border border-slate-200 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="text-[11px] font-bold text-emerald-700">Bukti terlampir</div>
                            <div className="text-[10.5px] text-slate-500">Siap diperiksa &amp; di-ACC kasir</div>
                            <button
                              type="button"
                              onClick={() => setPreviewProofUrl(paymentProofDataUrl)}
                              className="text-[10.5px] font-bold text-[#126AB2] hover:underline mt-0.5"
                            >
                              Lihat penuh
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => setPaymentProofDataUrl('')}
                            className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100"
                            aria-label="Hapus bukti transfer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center gap-1 border-2 border-dashed border-[#126AB2]/40 bg-white hover:bg-[#EDF5FC]/60 rounded-xl p-3 cursor-pointer text-center">
                          <Upload className="w-5 h-5 text-[#126AB2]" />
                          <span className="text-[11px] font-bold text-[#126AB2]">
                            Pilih / Foto Bukti {paymentSession.method === 'transfer' ? 'Transfer' : 'QRIS'}
                          </span>
                          <span className="text-[10px] text-slate-400">JPG / PNG — otomatis dikompres</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleProofFileChange(e)}
                            className="hidden"
                          />
                        </label>
                      )}

                      {paymentProofError && (
                        <div className="flex items-start gap-1.5 p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{paymentProofError}</span>
                        </div>
                      )}
                    </div>

                    <div className="p-2.5 rounded-lg bg-[#FFF7CC] border border-[#FDE68A] text-[#785500] text-[10.5px] flex items-start gap-1.5">
                      <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        Setelah dikirim, status pembayaran menjadi <strong>Menunggu ACC Kasir</strong> hingga kasir memverifikasi dana sudah masuk.
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-2">
                  <button
                    type="submit"
                    disabled={confirmingPay || (paymentSession.method === 'transfer' && !paymentProofDataUrl)}
                    className="w-full h-10 rounded-xl text-xs font-extrabold text-white bg-[#EC248C] hover:bg-[#CE1A78] disabled:opacity-50"
                  >
                    {confirmingPay ? 'Mengirim ke Kasir...' : 'Kirim Konfirmasi (Menunggu ACC Kasir)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const code = paymentSession.code;
                      setPaymentSession(null);
                      setOrderSuccessMode('pending');
                      setOrderSuccessNo(code);
                    }}
                    className="w-full h-8 rounded-lg text-[11px] font-semibold text-slate-600"
                  >
                    Bayar Nanti di Tab Pesanan
                  </button>
                </div>
              </form>
            ) : orderSuccessNo ? (
              <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-3.5">
                <div
                  className={`w-14 h-14 rounded-2xl border flex items-center justify-center ${
                    orderSuccessMode === 'awaiting_acc'
                      ? 'bg-[#FFF7CC] border-[#FDE68A]'
                      : 'bg-emerald-50 border-emerald-200'
                  }`}
                >
                  {orderSuccessMode === 'awaiting_acc' ? (
                    <Clock className="w-8 h-8 text-[#B45309]" />
                  ) : (
                    <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                  )}
                </div>
                <div className="text-base font-extrabold text-slate-900">
                  {orderSuccessMode === 'awaiting_acc'
                    ? 'Menunggu ACC Kasir'
                    : orderSuccessMode === 'paid'
                      ? 'Pembayaran Terkonfirmasi!'
                      : orderSuccessMode === 'cod'
                        ? 'Pesanan COD Berhasil!'
                        : 'Pesanan Menunggu Pembayaran'}
                </div>
                <p className="text-xs text-slate-600">
                  {orderSuccessMode === 'awaiting_acc' ? (
                    <>
                      Konfirmasi pembayaran pesanan <strong className="font-num text-[#126AB2]">{orderSuccessNo}</strong> sudah terkirim ke kasir. Pesanan akan diproses setelah kasir meng-ACC bahwa dana sudah masuk.
                    </>
                  ) : (
                    <>
                      Nomor pesanan <strong className="font-num text-[#126AB2]">{orderSuccessNo}</strong> tercatat atas nama member{' '}
                      <strong>{activeAccountEntry?.acc.name}</strong>.
                    </>
                  )}
                </p>
                <div className="flex flex-col w-full gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      setPesananSubTab('aplikasi');
                      setBottomTab('pesanan');
                    }}
                    className="w-full py-2.5 text-xs font-extrabold text-white rounded-xl bg-[#EC248C]"
                  >
                    Lihat di Tab Pesanan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOrderSuccessNo('');
                      setCartOpen(false);
                      onGoToDashboard();
                    }}
                    className="w-full py-2 text-xs font-bold text-[#126AB2] bg-[#EDF5FC] rounded-xl"
                  >
                    Lihat Dashboard Website Order
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCheckoutStorefront} className="flex-1 flex flex-col min-h-0">
                <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
                  {cart.length === 0 ? (
                    <div className="py-12 text-center text-slate-400">Keranjang masih kosong.</div>
                  ) : (
                    cart.map((item) => (
                      <div key={item.product.id} className="flex items-center justify-between gap-2 p-2.5 border border-slate-200 rounded-lg">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{item.product.name}</div>
                          <div className="text-[11px] font-num font-bold text-[#126AB2]">{formatRupiah(item.product.sellPrice)}</div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setCart((prev) => prev.map((c) => (c.product.id === item.product.id ? { ...c, qty: c.qty - 1 } : c)).filter((c) => c.qty > 0))}
                            className="w-6 h-6 border border-slate-200 rounded font-bold"
                          >
                            -
                          </button>
                          <span className="w-6 text-center font-num font-bold">{item.qty}</span>
                          <button type="button" onClick={() => addToCart(item.product)} className="w-6 h-6 border border-slate-200 rounded font-bold">+</button>
                        </div>
                      </div>
                    ))
                  )}

                  {cart.length > 0 && (
                    <div className="pt-3 border-t border-slate-200 space-y-2.5">
                      {activeAccountEntry ? (
                        <div className="p-3 rounded-xl bg-[#EDF5FC] border border-blue-200 space-y-0.5">
                          <div className="text-[11px] font-bold text-[#126AB2]">Akun Member Terhubung</div>
                          <div className="font-extrabold text-slate-900">{activeAccountEntry.acc.name} ({activeCustomer?.code || activeAccountEntry.acc.customerCode})</div>
                          <div className="text-[11px] font-num text-slate-600">{activeAccountEntry.acc.phone} · R-Poin {formatNumber(activeMemberPoints)}</div>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                          <div className="font-bold text-amber-900">Wajib Daftar / Masuk Akun Member</div>
                          <p className="text-[11px] text-amber-800">Pembeli wajib punya akun agar poin &amp; E-Receipt tersimpan otomatis sebagai member.</p>
                          <button
                            type="button"
                            onClick={() => openAuthGate('daftar')}
                            className="w-full h-8 rounded-lg bg-[#126AB2] text-white font-bold"
                          >
                            Daftar / Masuk Member Sekarang
                          </button>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => setDeliveryType('antar')} className={`h-8 rounded-lg border font-semibold ${deliveryType === 'antar' ? 'bg-[#126AB2] text-white border-[#126AB2]' : 'border-slate-200'}`}>
                          Diantar ({formatRupiah(shippingFlatFee)})
                        </button>
                        <button type="button" onClick={() => setDeliveryType('ambil')} className={`h-8 rounded-lg border font-semibold ${deliveryType === 'ambil' ? 'bg-[#126AB2] text-white border-[#126AB2]' : 'border-slate-200'}`}>
                          Ambil di Toko (Gratis)
                        </button>
                      </div>
                      {deliveryType === 'antar' && (
                        <input
                          value={buyerAddrOverride}
                          onChange={(e) => setBuyerAddrOverride(e.target.value)}
                          placeholder={activeAccountEntry?.acc.address || 'Alamat pengantaran'}
                          className="w-full h-9 px-3 border border-slate-200 rounded-lg"
                        />
                      )}

                      <div className="grid grid-cols-3 gap-1.5 pt-1">
                        {[
                          { k: 'qris', label: 'QRIS', icon: QrCode },
                          { k: 'transfer', label: 'Transfer', icon: Landmark },
                          { k: 'cod', label: 'COD / Kasir', icon: Wallet },
                        ].map((m) => (
                          <button
                            key={m.k}
                            type="button"
                            onClick={() => setPayMethod(m.k as typeof payMethod)}
                            className={`p-2 rounded-xl border-2 text-center font-bold ${
                              payMethod === m.k ? 'border-[#EC248C] bg-pink-50 text-[#EC248C]' : 'border-slate-200 text-slate-600'
                            }`}
                          >
                            <m.icon className="w-4 h-4 mx-auto mb-1" />
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {cart.length > 0 && (
                  <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-2.5">
                    <div className="flex justify-between text-xs text-slate-600">
                      <span>Subtotal + Ongkir</span>
                      <span className="font-num font-bold">{formatRupiah(cartSubtotal)} + {formatRupiah(cartShipping)}</span>
                    </div>
                    <div className="flex justify-between text-sm font-extrabold text-slate-900 border-t border-slate-200 pt-2">
                      <span>Total Bayar</span>
                      <span className="font-num text-[#126AB2]">{formatRupiah(cartTotal)}</span>
                    </div>
                    <button type="submit" className="w-full h-10 rounded-xl text-xs font-extrabold text-white bg-[#EC248C] hover:bg-[#CE1A78]">
                      {activeAccountEntry ? (payMethod === 'cod' ? 'Buat Pesanan COD' : `Lanjut Bayar (${payMethod.toUpperCase()})`) : 'Daftar / Masuk untuk Checkout'}
                    </button>
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      )}

      {/* E-RECEIPT DETAIL VIEWER MODAL */}
      {selectedEReceipt && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-3xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div style={{ backgroundColor: primaryColor }} className="px-5 py-3.5 text-white flex items-center justify-between">
              <div className="font-extrabold text-sm flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#FDD604]" /> E-Receipt Resmi
              </div>
              <button type="button" onClick={() => setSelectedEReceipt(null)} className="p-1 hover:bg-white/15 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 bg-slate-50">
              <div ref={eReceiptPrintRef} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 text-xs shadow-2xs">
                <div className="text-center border-b border-dashed border-slate-200 pb-3 space-y-1">
                  <img src={storeLogo} alt={selectedEReceipt.storeName} className="h-7 w-auto mx-auto object-contain" />
                  <div className="font-extrabold text-slate-900">{selectedEReceipt.branchName}</div>
                  <div className="text-[11px] text-slate-500">{selectedEReceipt.storeAddress || store.address}</div>
                  <div className="text-[11px] font-num text-[#126AB2] font-bold pt-1">
                    {selectedEReceipt.invoiceNo} · {formatShortReceiptDate(selectedEReceipt.soldAt)}
                  </div>
                  <div className="text-[10.5px] text-slate-500">
                    Kasir: {selectedEReceipt.cashierName} · Member: {selectedEReceipt.customerName}
                  </div>
                </div>

                <div className="space-y-2 border-b border-dashed border-slate-200 pb-3">
                  {selectedEReceipt.items.map((it, idx) => (
                    <div key={idx} className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900">{it.name}</div>
                        <div className="text-[11px] font-num text-slate-500">
                          {it.qty} {it.unitName} × {formatRupiah(it.unitPrice)}
                        </div>
                      </div>
                      <div className="font-num font-bold text-slate-900">{formatRupiah(it.subtotal)}</div>
                    </div>
                  ))}
                </div>

                <div className="space-y-1 font-num text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span className="font-sans">Subtotal</span>
                    <span>{formatRupiah(selectedEReceipt.subtotal)}</span>
                  </div>
                  {selectedEReceipt.discountTotal > 0 && (
                    <div className="flex justify-between text-[#EC248C]">
                      <span className="font-sans">Diskon / Poin</span>
                      <span>-{formatRupiah(selectedEReceipt.discountTotal)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-black text-sm text-[#126AB2] pt-1.5 border-t border-slate-100">
                    <span className="font-sans">Total Belanja</span>
                    <span>{formatRupiah(selectedEReceipt.grandTotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span className="font-sans">Bayar ({selectedEReceipt.paymentMethod})</span>
                    <span>{formatRupiah(selectedEReceipt.paidAmount)}</span>
                  </div>
                  {selectedEReceipt.changeAmount > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span className="font-sans">Kembali</span>
                      <span>{formatRupiah(selectedEReceipt.changeAmount)}</span>
                    </div>
                  )}
                  {selectedEReceipt.pointsEarned > 0 && (
                    <div className="flex justify-between text-emerald-700 font-bold pt-1">
                      <span className="font-sans">R-Poin Didapat</span>
                      <span>+{selectedEReceipt.pointsEarned} pt</span>
                    </div>
                  )}
                </div>

                <div className="text-center text-[10.5px] text-slate-500 border-t border-dashed border-slate-200 pt-2.5">
                  {selectedEReceipt.footer || `Terima kasih telah berbelanja di ${store.name}!`}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 bg-white flex gap-2">
              <button
                type="button"
                onClick={() => printElement(eReceiptPrintRef.current, { title: `E-Receipt ${selectedEReceipt.invoiceNo}` })}
                className="flex-1 h-10 rounded-xl bg-[#126AB2] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Cetak / Simpan PDF
              </button>
              <button
                type="button"
                onClick={() => setSelectedEReceipt(null)}
                className="px-4 h-10 rounded-xl border border-slate-200 font-bold text-xs text-slate-700"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customer Service Modal (Pesanan -> Belum terima e-receipt?) */}
      {csModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="font-extrabold text-sm text-[#126AB2] flex items-center gap-2">
                <Headphones className="w-4 h-4" /> Bantuan E-Receipt
              </div>
              <button type="button" onClick={() => setCsModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <p className="text-slate-600 leading-relaxed">
              Pastikan saat berbelanja di kasir <strong>{store.name}</strong> Anda menyebutkan nama/nomor HP member ({activeAccountEntry?.acc.phone || '-'}) dan meminta kasir menekan <strong>Kirim E-Receipt</strong>.
            </p>
            <div className="p-3 rounded-xl bg-[#EDF5FC] text-[#0B4575] space-y-1">
              <div className="font-bold">Kontak Outlet Resmi:</div>
              <div>{store.name} — {store.phone || '-'}</div>
            </div>
            <button type="button" onClick={() => setCsModalOpen(false)} className="w-full h-9 rounded-xl bg-[#126AB2] text-white font-bold">Mengerti</button>
          </div>
        </div>
      )}

      {/* Edit Profile Modal (Pengaturan Akun) */}
      {editProfileOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <form onSubmit={handleSaveProfileUpdate} className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl text-xs">
            <div className="px-5 py-3.5 bg-[#126AB2] text-white flex items-center justify-between">
              <span className="font-bold text-sm">Pengaturan Akun Member</span>
              <button type="button" onClick={() => setEditProfileOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="font-semibold text-slate-600">Nama Lengkap</label>
                <input required value={profileForm.name} onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))} className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">No. HP / WhatsApp</label>
                <div className="relative mt-1">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input required value={profileForm.phone} onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))} className="w-full h-9 pl-8 pr-3 border border-slate-200 rounded-lg font-num" />
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Email</label>
                <div className="relative mt-1">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input type="email" value={profileForm.email} onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))} className="w-full h-9 pl-8 pr-3 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Alamat Pengiriman</label>
                <input value={profileForm.address} onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))} className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-semibold text-slate-600">PIN Login</label>
                <div className="relative mt-1">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input required value={profileForm.pin} onChange={(e) => setProfileForm((p) => ({ ...p, pin: e.target.value }))} className="w-full h-9 pl-8 pr-3 border border-slate-200 rounded-lg font-num" />
                </div>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button type="button" onClick={() => setEditProfileOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 font-semibold">Batal</button>
              <button type="submit" disabled={authLoading} className="px-5 py-2 rounded-lg bg-[#126AB2] text-white font-bold">
                {authLoading ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Member Tier Benefit Modal */}
      {tierModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-3 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-sm text-[#126AB2]">Level Member: {activeTier}</span>
              <button type="button" onClick={() => setTierModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-2">
              {[
                { name: 'NEWBIE', desc: 'Diskon Member & E-Receipt Otomatis (0 - 299 Poin)' },
                { name: 'SILVER', desc: 'Prioritas Kirim & Bonus Misi Mingguan (300+ Poin)' },
                { name: 'GOLD', desc: 'Voucher Eksklusif & Extra R-Poin (1.000+ Poin)' },
                { name: 'PLATINUM', desc: 'Benefit Maksimal & Cashback Spesial (2.500+ Poin)' },
              ].map((lvl) => (
                <div key={lvl.name} className={`p-3 rounded-xl border ${activeTier === lvl.name ? 'border-[#126AB2] bg-[#EDF5FC]' : 'border-slate-200'}`}>
                  <div className="font-extrabold text-slate-900 flex items-center justify-between">
                    <span>{lvl.name}</span>
                    {activeTier === lvl.name && <Check className="w-4 h-4 text-[#126AB2]" />}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">{lvl.desc}</div>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setTierModalOpen(false)} className="w-full h-9 rounded-xl bg-[#126AB2] text-white font-bold">Tutup</button>
          </div>
        </div>
      )}

      {/* Rating & Ulasan Modal */}
      {ratingModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-sm text-[#126AB2]">Rating &amp; Ulasan {store.name}</span>
              <button type="button" onClick={() => setRatingModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            {ratingSubmitted ? (
              <div className="py-4 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <div className="font-bold text-slate-900">Terima kasih atas ulasan Anda!</div>
              </div>
            ) : (
              <>
                <div className="flex justify-center gap-2 py-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" onClick={() => setRatingScore(n)}>
                      <Star className={`w-7 h-7 ${n <= ratingScore ? 'text-[#FDD604] fill-[#FDD604]' : 'text-slate-300'}`} />
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  value={ratingNote}
                  onChange={(e) => setRatingNote(e.target.value)}
                  placeholder="Tulis pengalaman belanja Anda di RFD Store..."
                  className="w-full p-2.5 border border-slate-200 rounded-xl"
                />
                <button
                  type="button"
                  onClick={() => setRatingSubmitted(true)}
                  className="w-full h-9 rounded-xl bg-[#EC248C] text-white font-bold"
                >
                  Kirim Ulasan
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Perizinan Aplikasi Modal */}
      {permModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-sm text-[#126AB2] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" /> Perizinan &amp; Notifikasi
              </span>
              <button type="button" onClick={() => setPermModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            {[
              { k: 'eReceipt', label: 'Terima E-Receipt Otomatis dari Kasir' },
              { k: 'orderLive', label: 'Notifikasi Status Pesanan Online' },
              { k: 'promo', label: 'Info Promo & Voucher Member' },
            ].map((item) => (
              <label key={item.k} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <span className="font-semibold text-slate-800">{item.label}</span>
                <input
                  type="checkbox"
                  checked={notifSettings[item.k as keyof typeof notifSettings]}
                  onChange={(e) => setNotifSettings((prev) => ({ ...prev, [item.k]: e.target.checked }))}
                  className="w-4 h-4 accent-[#126AB2]"
                />
              </label>
            ))}
            <button type="button" onClick={() => setPermModalOpen(false)} className="w-full h-9 rounded-xl bg-[#126AB2] text-white font-bold">Simpan</button>
          </div>
        </div>
      )}

      {previewProofUrl && (
        <div
          className="fixed inset-0 z-[95] bg-slate-900/80 flex items-center justify-center p-4"
          onClick={() => setPreviewProofUrl('')}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#126AB2] text-white flex items-center justify-between">
              <span className="text-xs font-extrabold">Bukti Pembayaran</span>
              <button type="button" onClick={() => setPreviewProofUrl('')}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-slate-100 flex items-center justify-center">
              <img
                src={previewProofUrl}
                alt="Bukti Pembayaran"
                className="max-h-[70vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
