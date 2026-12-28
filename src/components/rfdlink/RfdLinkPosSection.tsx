import {
  AlertTriangle,
  Banknote,
  Barcode,
  Bluetooth,
  Building2,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Droplets,
  FileText,
  Gamepad2,
  Gift,
  Globe,
  HeartPulse,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  Package,
  Pencil,
  PhoneCall,
  Plus,
  Power,
  Printer,
  QrCode,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Star,
  Trash2,
  TrendingUp,
  Tv,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { formatDateTime, formatNumber, formatRupiah, generateInvoiceNo } from '../../lib/format';
import {
  RFDLINK_DEFAULT_PPOB_CATALOG,
  getBestWholesalePrice,
  parsePpobMeta,
  parseRfdLinkPayload,
  type RfdLinkCounterProduct,
  type RfdLinkCounterSaleItem,
  type RfdLinkCounterSalePayload,
  type RfdLinkCustomerDebtPayload,
  type RfdLinkCustomerPointPayload,
  type RfdLinkSettingsPayload,
  type RfdLinkWholesaleTier,
} from '../../lib/rfdlinkTypes';
import type { ModuleKey, ModuleRecord } from '../../types';
import {
  ThermalReceiptPreview,
  formatPlnTokenDisplay,
  printThermalBluetooth,
  printThermalUsbBrowser,
  type ThermalReceiptData,
} from './RfdLinkThermalPrint';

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

type PaymentMethodKey = 'tunai' | 'transfer' | 'qris' | 'ewallet' | 'piutang';

interface RfdLinkPosSectionProps {
  records: ModuleRecord[];
  konterDrawerBalance: number;
  operatorName: string;
  storeName: string;
  settings: RfdLinkSettingsPayload;
  onSaveModule: SaveModFn;
  onDeleteModule: (id: string) => Promise<void>;
  onOpenPpobCatalog: () => void;
  onOpenCustomers: () => void;
  onOpenSettings: () => void;
  onExit: () => void;
  onWriteAudit: (params: {
    action: 'TAMBAH' | 'UBAH' | 'HAPUS' | 'POS';
    targetKind: string;
    refCode: string;
    beforeValue: number;
    afterValue: number;
    reason: string;
  }) => Promise<void>;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

interface CartRow {
  rowKey: string;
  itemType: 'konter' | 'ppob';
  productId: string;
  qty: number;
  targetNumber?: string;
  tokenNumber?: string;
  manualName?: string;
  manualPrice?: number;
  manualCost?: number;
  manualCategory?: string;
}

interface PosPpobItem {
  id: string;
  rec?: ModuleRecord;
  code: string;
  name: string;
  category: string;
  costPrice: number;
  sellPrice: number;
  unlimitedStock: boolean;
  stock: number;
  isCustom: boolean;
}

interface FavoriteTileDef {
  id: string;
  label: string;
  category: string;
  icon: ComponentType<{ className?: string }>;
  iconColor: string;
  matchKeywords: string[];
  defaultCost: number;
  defaultSell: number;
}

const FAVORITE_TILES: FavoriteTileDef[] = [
  { id: 'pln_token', label: 'PLN Token', category: 'Token PLN', icon: Zap, iconColor: 'text-red-500', matchKeywords: ['pln', 'token'], defaultCost: 50300, defaultSell: 52500 },
  { id: 'pdam', label: 'PDAM', category: 'PDAM', icon: Droplets, iconColor: 'text-sky-500', matchKeywords: ['pdam', 'air'], defaultCost: 50000, defaultSell: 53000 },
  { id: 'bpjs_kes', label: 'BPJS Kesehatan', category: 'BPJS', icon: HeartPulse, iconColor: 'text-emerald-500', matchKeywords: ['bpjs', 'kesehatan'], defaultCost: 35000, defaultSell: 37500 },
  { id: 'bpjs_tk', label: 'BPJS Ketenagakerjaan', category: 'BPJS', icon: ShieldCheck, iconColor: 'text-green-600', matchKeywords: ['ketenagakerjaan', 'bpjs'], defaultCost: 36800, defaultSell: 39500 },
  { id: 'tv', label: 'TV Berlangganan', category: 'TV', icon: Tv, iconColor: 'text-blue-600', matchKeywords: ['tv', 'kabel', 'transvision', 'nex'], defaultCost: 50000, defaultSell: 53000 },
  { id: 'fif', label: 'Angsuran FIF', category: 'Angsuran', icon: Car, iconColor: 'text-blue-500', matchKeywords: ['fif', 'angsuran'], defaultCost: 100000, defaultSell: 103000 },
  { id: 'adira', label: 'Angsuran Adira', category: 'Angsuran', icon: Car, iconColor: 'text-red-500', matchKeywords: ['adira'], defaultCost: 100000, defaultSell: 103000 },
  { id: 'indihome', label: 'Internet IndiHome', category: 'Internet', icon: Globe, iconColor: 'text-indigo-500', matchKeywords: ['indihome', 'wifi', 'internet'], defaultCost: 150000, defaultSell: 153000 },
  { id: 'pbb', label: 'PBB', category: 'PBB', icon: CheckCircle2, iconColor: 'text-emerald-600', matchKeywords: ['pbb', 'pajak'], defaultCost: 100000, defaultSell: 103500 },
  { id: 'tsel_data', label: 'Telkomsel Paket Data', category: 'Paket Data', icon: Smartphone, iconColor: 'text-orange-500', matchKeywords: ['telkomsel', 'omg', 'data'], defaultCost: 44000, defaultSell: 48000 },
  { id: 'voucher_game', label: 'Voucher Game', category: 'Games', icon: Gamepad2, iconColor: 'text-rose-500', matchKeywords: ['game', 'mobile legends', 'ff', 'diamond'], defaultCost: 20500, defaultSell: 23000 },
  { id: 'ewallet', label: 'E-Wallet', category: 'E-Money', icon: Wallet, iconColor: 'text-blue-600', matchKeywords: ['dana', 'gopay', 'ovo', 'shopeepay', 'e-money', 'wallet'], defaultCost: 50600, defaultSell: 53000 },
  { id: 'pulsa_all', label: 'Pulsa All Operator', category: 'Pulsa', icon: PhoneCall, iconColor: 'text-green-600', matchKeywords: ['pulsa', 'telkomsel', 'indosat', 'xl'], defaultCost: 10250, defaultSell: 12000 },
  { id: 'gplay', label: 'Voucher Google Play', category: 'Voucher', icon: Gift, iconColor: 'text-amber-500', matchKeywords: ['google', 'voucher'], defaultCost: 20000, defaultSell: 22500 },
  { id: 'token_listrik', label: 'Token Listrik', category: 'Token PLN', icon: LayoutGrid, iconColor: 'text-violet-600', matchKeywords: ['token', 'pln'], defaultCost: 20300, defaultSell: 22500 },
];

const EMPTY_PROD_FORM = {
  sku: '',
  barcode: '',
  name: '',
  unitName: 'pcs',
  costPrice: '',
  sellPrice: '',
  stock: '',
  minStock: '5',
};

const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTHS_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatLiveHeaderClock(d: Date): { dateStr: string; timeStr: string } {
  const dateStr = `${DAYS_ID[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')} ${MONTHS_SHORT_ID[d.getMonth()]} ${d.getFullYear()}`;
  const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
  return { dateStr, timeStr };
}

function isPlnTokenItem(name?: string, category?: string): boolean {
  const hay = `${name || ''} ${category || ''}`.toLowerCase();
  return (hay.includes('pln') && hay.includes('token')) || hay.includes('token listrik') || hay.includes('token pln');
}

export function RfdLinkPosSection({
  records,
  konterDrawerBalance,
  operatorName,
  storeName,
  settings,
  onSaveModule,
  onDeleteModule,
  onOpenPpobCatalog,
  onOpenCustomers,
  onOpenSettings,
  onExit,
  onWriteAudit,
  onNotify,
}: RfdLinkPosSectionProps) {
  const [navView, setNavView] = useState<'beranda' | 'riwayat' | 'stok'>('beranda');
  const [categoryTab, setCategoryTab] = useState<'favorit' | 'ppob' | 'pulsa' | 'voucher' | 'konter' | 'lainnya'>('favorit');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [search, setSearch] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Live clock with seconds
  const [nowClock, setNowClock] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const { dateStr, timeStr } = formatLiveHeaderClock(nowClock);

  // Cart & payment state
  const [cart, setCart] = useState<CartRow[]>([]);
  const [discount, setDiscount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethodKey>('tunai');
  const [paidInput, setPaidInput] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [payConfirmOpen, setPayConfirmOpen] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);

  // Quick PPOB service picker modal (when clicking Favorite tile)
  const [serviceModal, setServiceModal] = useState<{
    tile: FavoriteTileDef;
    options: PosPpobItem[];
  } | null>(null);
  const [serviceTargetNo, setServiceTargetNo] = useState('');
  const [serviceTokenNo, setServiceTokenNo] = useState('');
  const [serviceManualSell, setServiceManualSell] = useState('');
  const [serviceManualCost, setServiceManualCost] = useState('');

  // Stock & wholesale modal
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editingProd, setEditingProd] = useState<ModuleRecord | null>(null);
  const [prodForm, setProdForm] = useState(EMPTY_PROD_FORM);
  const [tiers, setTiers] = useState<Array<{ minQty: string; price: string }>>([]);
  const [prodError, setProdError] = useState('');
  const [savingProd, setSavingProd] = useState(false);

  // Confirm deletes
  const [confirmDeleteProd, setConfirmDeleteProd] = useState<ModuleRecord | null>(null);
  const [confirmDeleteSale, setConfirmDeleteSale] = useState<{ rec: ModuleRecord; data: RfdLinkCounterSalePayload } | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Receipt modal
  const [activeReceipt, setActiveReceipt] = useState<ThermalReceiptData | null>(null);
  const [btStatus, setBtStatus] = useState('');
  const receiptRef = useRef<HTMLDivElement>(null);

  // Konter products
  const products = useMemo(() => {
    return records
      .filter((r) => r.module === 'brilink')
      .map((rec) => {
        const payload = parseRfdLinkPayload<RfdLinkCounterProduct>(rec);
        if (payload?.kind !== 'produk_konter') return null;
        return { rec, data: payload as RfdLinkCounterProduct & { kind: 'produk_konter' } };
      })
      .filter((x): x is { rec: ModuleRecord; data: RfdLinkCounterProduct & { kind: 'produk_konter' } } => x !== null);
  }, [records]);

  // PPOB catalog products
  const ppobProducts = useMemo<PosPpobItem[]>(() => {
    const customRecs = records.filter((r) => r.module === 'ppob' && r.status === 'katalog');
    const customCodes = new Set(customRecs.map((c) => c.code.toUpperCase()));
    const fromCustom: PosPpobItem[] = customRecs.map((rec) => {
      const meta = parsePpobMeta(rec);
      return {
        id: rec.id,
        rec,
        code: rec.code,
        name: rec.title,
        category: rec.partnerName || 'PPOB',
        costPrice: Number(rec.amount || 0),
        sellPrice: Number(rec.secondaryAmount && rec.secondaryAmount > 0 ? rec.secondaryAmount : rec.amount + 2000),
        unlimitedStock: Boolean(meta.unlimitedStock),
        stock: Number(meta.stock ?? 0),
        isCustom: true,
      };
    });
    const fromDefault: PosPpobItem[] = RFDLINK_DEFAULT_PPOB_CATALOG.filter(
      (d) => !customCodes.has(d.code.toUpperCase()),
    ).map((d) => ({
      id: `def-${d.code}`,
      code: d.code,
      name: d.name,
      category: d.category,
      costPrice: d.cost,
      sellPrice: d.sellPrice,
      unlimitedStock: true,
      stock: 9999,
      isCustom: false,
    }));
    return [...fromCustom, ...fromDefault];
  }, [records]);

  const sales = useMemo(() => {
    return records
      .filter((r) => r.module === 'brilink')
      .map((rec) => {
        const payload = parseRfdLinkPayload<RfdLinkCounterSalePayload>(rec);
        if (payload?.kind !== 'sale_konter') return null;
        return { rec, data: payload };
      })
      .filter((x): x is { rec: ModuleRecord; data: RfdLinkCounterSalePayload } => Boolean(x))
      .sort((a, b) => b.rec.date.localeCompare(a.rec.date));
  }, [records]);

  const customerPointRecords = useMemo(() => {
    return records
      .filter((r) => r.module === 'brilink')
      .map((rec) => {
        const payload = parseRfdLinkPayload<RfdLinkCustomerPointPayload>(rec);
        if (payload?.kind !== 'poin_pelanggan') return null;
        return { rec, data: payload };
      })
      .filter((x): x is { rec: ModuleRecord; data: RfdLinkCustomerPointPayload } => Boolean(x));
  }, [records]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayStats = useMemo(() => {
    const todaySales = sales.filter((s) => s.rec.date.slice(0, 10) === todayStr);
    const omset = todaySales.reduce((a, b) => a + b.data.grandTotal, 0);
    const profit = todaySales.reduce((a, b) => a + b.data.profit, 0);
    return { count: todaySales.length, omset, profit };
  }, [sales, todayStr]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      ({ data }) =>
        data.name.toLowerCase().includes(q) ||
        data.sku.toLowerCase().includes(q) ||
        (data.barcode || '').toLowerCase().includes(q),
    );
  }, [products, search]);

  const filteredPpobByTab = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ppobProducts.filter((p) => {
      const cat = p.category.toLowerCase();
      if (categoryTab === 'pulsa' && !cat.includes('pulsa') && !cat.includes('data')) return false;
      if (categoryTab === 'voucher' && !cat.includes('voucher') && !cat.includes('game')) return false;
      if (categoryTab === 'lainnya' && (cat.includes('pulsa') || cat.includes('data') || cat.includes('voucher') || cat.includes('game'))) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.code.toLowerCase().includes(q) && !cat.includes(q)) return false;
      return true;
    });
  }, [ppobProducts, categoryTab, search]);

  const addKonterToCart = (productId: string) => {
    const target = products.find((p) => p.rec.id === productId);
    if (!target) return;
    if (target.data.stock <= 0) {
      onNotify(`Stok "${target.data.name}" habis.`, 'err');
      return;
    }
    const rowKey = `konter:${productId}`;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.rowKey === rowKey);
      if (idx >= 0) {
        const nextQty = prev[idx].qty + 1;
        if (nextQty > target.data.stock) {
          onNotify(`Maksimal stok tersedia ${target.data.stock} ${target.data.unitName}.`, 'err');
          return prev;
        }
        const clone = [...prev];
        clone[idx] = { ...clone[idx], qty: nextQty };
        return clone;
      }
      return [...prev, { rowKey, itemType: 'konter', productId, qty: 1 }];
    });
  };

  const addPpobToCart = (ppobId: string, targetNumber = '', tokenNumber = '') => {
    const target = ppobProducts.find((p) => p.id === ppobId);
    if (!target) return;
    if (!target.unlimitedStock && target.stock <= 0) {
      onNotify(`Stok PPOB "${target.name}" habis.`, 'err');
      return;
    }
    const rowKey = `ppob:${ppobId}:${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setCart((prev) => [
      ...prev,
      { rowKey, itemType: 'ppob', productId: ppobId, qty: 1, targetNumber, tokenNumber },
    ]);
  };

  const addManualPpobToCart = (opts: {
    name: string;
    category: string;
    costPrice: number;
    sellPrice: number;
    targetNumber: string;
    tokenNumber?: string;
  }) => {
    const rowKey = `manual-ppob:${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setCart((prev) => [
      ...prev,
      {
        rowKey,
        itemType: 'ppob',
        productId: rowKey,
        qty: 1,
        targetNumber: opts.targetNumber,
        tokenNumber: opts.tokenNumber || '',
        manualName: opts.name,
        manualPrice: opts.sellPrice,
        manualCost: opts.costPrice,
        manualCategory: opts.category,
      },
    ]);
  };

  const openFavoriteTile = (tile: FavoriteTileDef) => {
    const matched = ppobProducts.filter((p) => {
      const hay = `${p.name} ${p.category} ${p.code}`.toLowerCase();
      return tile.matchKeywords.some((kw) => hay.includes(kw));
    });
    setServiceTargetNo('');
    setServiceTokenNo('');
    setServiceManualCost(String(tile.defaultCost));
    setServiceManualSell(String(tile.defaultSell));
    setServiceModal({ tile, options: matched });
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const q = search.trim().toLowerCase();
    if (!q) return;
    const exactKonter = products.find(
      ({ data }) =>
        (data.barcode && data.barcode.toLowerCase() === q) ||
        data.sku.toLowerCase() === q ||
        data.name.toLowerCase() === q,
    );
    if (exactKonter) {
      addKonterToCart(exactKonter.rec.id);
      setSearch('');
      return;
    }
    const exactPpob = ppobProducts.find((p) => p.code.toLowerCase() === q || p.name.toLowerCase() === q);
    if (exactPpob) {
      addPpobToCart(exactPpob.id);
      setSearch('');
    }
  };

  const updateCartQty = (rowKey: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((c) => c.rowKey !== rowKey));
      return;
    }
    const row = cart.find((c) => c.rowKey === rowKey);
    if (!row) return;
    if (row.itemType === 'konter') {
      const target = products.find((p) => p.rec.id === row.productId);
      if (target && nextQty > target.data.stock) {
        onNotify(`Stok hanya tersisa ${target.data.stock} ${target.data.unitName}.`, 'err');
        return;
      }
    } else if (!row.manualName) {
      const target = ppobProducts.find((p) => p.id === row.productId);
      if (target && !target.unlimitedStock && nextQty > target.stock) {
        onNotify(`Stok PPOB hanya tersisa ${target.stock}.`, 'err');
        return;
      }
    }
    setCart((prev) => prev.map((c) => (c.rowKey === rowKey ? { ...c, qty: nextQty } : c)));
  };

  const updateCartTargetNo = (rowKey: string, val: string) => {
    setCart((prev) => prev.map((c) => (c.rowKey === rowKey ? { ...c, targetNumber: val } : c)));
  };

  const updateCartTokenNo = (rowKey: string, val: string) => {
    setCart((prev) => prev.map((c) => (c.rowKey === rowKey ? { ...c, tokenNumber: val } : c)));
  };

  const cartDetails = useMemo(() => {
    const items: Array<RfdLinkCounterSaleItem & { rowKey: string; maxStock: number }> = [];
    for (const row of cart) {
      if (row.itemType === 'konter') {
        const found = products.find((p) => p.rec.id === row.productId);
        if (!found) continue;
        const pricing = getBestWholesalePrice(found.data, row.qty);
        items.push({
          rowKey: row.rowKey,
          itemType: 'konter',
          productId: found.rec.id,
          sku: found.data.sku,
          name: found.data.name,
          unitName: found.data.unitName,
          qty: row.qty,
          costPrice: found.data.costPrice,
          unitPrice: pricing.unitPrice,
          appliedTierLabel: pricing.appliedTierLabel,
          subtotal: pricing.unitPrice * row.qty,
          maxStock: found.data.stock,
        });
      } else if (row.manualName) {
        const unitPrice = Number(row.manualPrice || 0);
        const costPrice = Number(row.manualCost || 0);
        items.push({
          rowKey: row.rowKey,
          itemType: 'ppob',
          productId: row.productId,
          sku: 'PPOB-LOKET',
          name: row.manualName,
          unitName: 'trx',
          qty: row.qty,
          costPrice,
          unitPrice,
          category: row.manualCategory || 'PPOB',
          targetNumber: row.targetNumber || '',
          tokenNumber: row.tokenNumber || '',
          subtotal: unitPrice * row.qty,
          maxStock: 99,
        });
      } else {
        const found = ppobProducts.find((p) => p.id === row.productId);
        if (!found) continue;
        items.push({
          rowKey: row.rowKey,
          itemType: 'ppob',
          productId: found.id,
          sku: found.code,
          name: found.name,
          unitName: 'trx',
          qty: row.qty,
          costPrice: found.costPrice,
          unitPrice: found.sellPrice,
          category: found.category,
          targetNumber: row.targetNumber || '',
          tokenNumber: row.tokenNumber || '',
          subtotal: found.sellPrice * row.qty,
          maxStock: found.unlimitedStock ? 999 : found.stock,
        });
      }
    }
    const subtotal = items.reduce((a, b) => a + b.subtotal, 0);
    const costTotal = items.reduce((a, b) => a + b.costPrice * b.qty, 0);
    const grandTotal = Math.max(0, subtotal - discount);
    const profit = grandTotal - costTotal;
    return { items, subtotal, costTotal, grandTotal, profit };
  }, [cart, products, ppobProducts, discount]);

  const paidNum = payMethod === 'tunai' ? Number(paidInput || cartDetails.grandTotal) : cartDetails.grandTotal;
  const changeAmount = Math.max(0, paidNum - cartDetails.grandTotal);

  const buildReceiptFromSale = (params: {
    refNo: string;
    date: string;
    items: RfdLinkCounterSaleItem[];
    discount: number;
    grandTotal: number;
    paidAmount: number;
    changeAmount: number;
    paymentMethod: PaymentMethodKey;
    operatorName: string;
    customerName?: string;
    customerPhone?: string;
    pointsEarned?: number;
    pointBalance?: number;
  }): ThermalReceiptData => {
    const isCash = params.paymentMethod === 'tunai';
    const plnTokens = params.items
      .filter((it) => isPlnTokenItem(it.name, it.category) && (it.tokenNumber || '').trim())
      .map((it) => ({
        label: it.name,
        meterNo: it.targetNumber?.trim() || undefined,
        token: it.tokenNumber!.trim(),
      }));

    return {
      header: settings.storeHeader || storeName || 'RFD STORE',
      address: settings.storeAddress || 'Dusun Cimanglid Desa Kramat Jaya',
      phone: settings.storePhone || '0812-1402-2859',
      website: 'WWW.rfd.biz.id',
      title: 'STRUK KONTER & PPOB',
      refNo: params.refNo,
      date: params.date,
      drawerLabel: 'Laci Konter & PPOB',
      operator: params.operatorName,
      customerName: params.customerName || 'Umum',
      items: params.items.map((it) => ({
        name: it.name,
        qty: it.qty,
        unitName: it.unitName,
        unitPrice: it.unitPrice,
        subtotal: it.subtotal,
        targetNumber: it.targetNumber,
        tokenNumber: it.tokenNumber,
        isPlnToken: isPlnTokenItem(it.name, it.category),
      })),
      lines: [
        ...params.items.map((it) => ({
          label: `${it.name} (${it.qty}x ${formatNumber(it.unitPrice)})`,
          value: formatNumber(it.subtotal),
        })),
      ],
      discount: params.discount,
      cashPaid: isCash ? params.paidAmount : 0,
      nonCashPaid: !isCash && params.paymentMethod !== 'piutang' ? params.paidAmount : 0,
      changeAmount: params.changeAmount,
      paymentMethod: params.paymentMethod,
      plnTokens,
      showPoints: false,
      pointsEarned: 0,
      pointBalance: 0,
      showBarcode: true,
      totalLabel: 'TOTAL BAYAR',
      totalValue: params.grandTotal,
      footer: settings.receiptFooter || 'Barang yang sudah dibeli\ntidak dapat ditukar kembali',
      paperSize: settings.paperSize,
    };
  };

  const openSaleReceipt = (rec: ModuleRecord, data: RfdLinkCounterSalePayload) => {
    setBtStatus('');
    setActiveReceipt(
      buildReceiptFromSale({
        refNo: rec.code,
        date: rec.date,
        items: data.items,
        discount: data.discount,
        grandTotal: data.grandTotal,
        paidAmount: data.paidAmount,
        changeAmount: data.changeAmount,
        paymentMethod: data.paymentMethod,
        operatorName: data.operatorName,
        customerName: data.customerName,
        customerPhone: data.customerPhone,
        pointsEarned: data.customerName || data.customerPhone ? 1 : 0,
      }),
    );
  };

  const openPayDialog = () => {
    if (cartDetails.items.length === 0) {
      onNotify('Keranjang belanja masih kosong.', 'err');
      return;
    }
    const missingTarget = cartDetails.items.find(
      (it) => it.itemType === 'ppob' && !(it.targetNumber || '').trim(),
    );
    if (missingTarget) {
      onNotify(`Masukkan No. HP / ID Pelanggan untuk "${missingTarget.name}".`, 'err');
      return;
    }
    setPaidInput(String(cartDetails.grandTotal));
    setPayConfirmOpen(true);
  };

  // Keyboard shortcuts F9 (Bayar Sekarang) & F10 (Cetak Struk terakhir)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F9') {
        e.preventDefault();
        openPayDialog();
      } else if (e.key === 'F10') {
        e.preventDefault();
        const latest = sales[0];
        if (latest) openSaleReceipt(latest.rec, latest.data);
        else onNotify('Belum ada transaksi untuk dicetak.', 'err');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleCheckout = async () => {
    if (cartDetails.items.length === 0) return;
    if (payMethod === 'tunai' && paidNum < cartDetails.grandTotal) {
      onNotify('Nominal uang bayar kurang dari total belanja.', 'err');
      return;
    }
    if (payMethod === 'piutang' && !customerName.trim()) {
      onNotify('Isi nama pelanggan untuk transaksi Piutang.', 'err');
      return;
    }
    setCheckingOut(true);
    try {
      const invCode = generateInvoiceNo('RLK');
      const nowIso = new Date().toISOString();
      const hasPpob = cartDetails.items.some((i) => i.itemType === 'ppob');
      const hasKonter = cartDetails.items.some((i) => i.itemType !== 'ppob');
      const saleTitle =
        hasPpob && hasKonter
          ? `Konter & PPOB (${cartDetails.items.length} item)`
          : hasPpob
          ? `PPOB (${cartDetails.items.length} item)`
          : `Barang Konter (${cartDetails.items.length} item)`;

      const salePayload: RfdLinkCounterSalePayload = {
        kind: 'sale_konter',
        drawer: 'konter',
        items: cartDetails.items.map((it) => ({
          productId: it.productId,
          itemType: it.itemType,
          sku: it.sku,
          name: it.name,
          unitName: it.unitName,
          qty: it.qty,
          costPrice: it.costPrice,
          unitPrice: it.unitPrice,
          appliedTierLabel: it.appliedTierLabel,
          targetNumber: it.targetNumber?.trim() || undefined,
          tokenNumber: it.tokenNumber?.trim() ? formatPlnTokenDisplay(it.tokenNumber) : undefined,
          category: it.category,
          subtotal: it.subtotal,
        })),
        subtotal: cartDetails.subtotal,
        discount,
        grandTotal: cartDetails.grandTotal,
        costTotal: cartDetails.costTotal,
        profit: cartDetails.profit,
        paidAmount: payMethod === 'piutang' ? 0 : paidNum,
        changeAmount: payMethod === 'piutang' ? 0 : changeAmount,
        paymentMethod: payMethod,
        operatorName,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
      };

      await onSaveModule({
        module: 'brilink',
        code: invCode,
        title: saleTitle,
        partnerName: customerName.trim() || 'Umum / Walk-in',
        status: payMethod === 'piutang' ? 'belum_lunas' : 'lunas',
        amount: cartDetails.grandTotal,
        secondaryAmount: cartDetails.profit,
        date: nowIso,
        accountName: payMethod === 'tunai' ? 'Laci Konter & PPOB' : payMethod.toUpperCase(),
        note: `Laci Konter & PPOB · Laba ${formatRupiah(cartDetails.profit)} · ${payMethod.toUpperCase()}`.slice(0, 480),
        payloadJson: JSON.stringify(salePayload),
      });

      // Record piutang if selected
      if (payMethod === 'piutang') {
        const debtPayload: RfdLinkCustomerDebtPayload = {
          kind: 'hutang_pelanggan',
          phone: customerPhone.trim(),
          adminLoket: 0,
          principal: cartDetails.grandTotal,
          paidAmount: 0,
          payments: [],
          drawer: 'konter',
        };
        await onSaveModule({
          module: 'brilink',
          code: generateInvoiceNo('HTG'),
          title: customerName.trim(),
          partnerName: customerPhone.trim(),
          status: 'belum_lunas',
          amount: cartDetails.grandTotal,
          date: nowIso,
          accountName: 'Laci Konter & PPOB',
          note: `Piutang dari POS ${invCode}`.slice(0, 480),
          payloadJson: JSON.stringify(debtPayload),
        });
      }

      // Decrement stocks & record PPOB history
      for (const it of cartDetails.items) {
        if (it.itemType === 'ppob') {
          const ppobRec = records.find((r) => r.module === 'ppob' && r.status === 'katalog' && r.id === it.productId);
          if (ppobRec) {
            const meta = parsePpobMeta(ppobRec);
            if (!meta.unlimitedStock && typeof meta.stock === 'number') {
              const nextStock = Math.max(0, meta.stock - it.qty);
              await onSaveModule(
                {
                  module: 'ppob',
                  code: ppobRec.code,
                  title: ppobRec.title,
                  partnerName: ppobRec.partnerName,
                  status: 'katalog',
                  amount: ppobRec.amount,
                  secondaryAmount: ppobRec.secondaryAmount,
                  date: ppobRec.date,
                  accountName: 'Katalog PPOB',
                  note: `Stok: ${nextStock}`,
                  payloadJson: JSON.stringify({ ...meta, stock: nextStock }),
                },
                ppobRec.id,
              );
            }
          }
          await onSaveModule({
            module: 'ppob',
            code: generateInvoiceNo('PPOB'),
            title: `${it.name} — ${it.targetNumber || '-'}`,
            partnerName: it.targetNumber || '-',
            status: 'berhasil',
            amount: it.subtotal,
            secondaryAmount: Math.max(0, it.subtotal - it.costPrice * it.qty),
            date: nowIso,
            accountName: 'Laci Konter & PPOB',
            note: `Ref POS: ${invCode} · Kategori: ${it.category || 'PPOB'}${it.tokenNumber?.trim() ? ` · Token: ${formatPlnTokenDisplay(it.tokenNumber)}` : ''}`.slice(0, 480),
          });
        } else {
          const prod = products.find((p) => p.rec.id === it.productId);
          if (!prod) continue;
          const nextStock = Math.max(0, prod.data.stock - it.qty);
          await onSaveModule(
            {
              module: 'brilink',
              code: prod.rec.code,
              title: prod.rec.title,
              partnerName: prod.rec.partnerName,
              status: nextStock <= prod.data.minStock ? 'menipis' : 'aktif',
              amount: prod.rec.amount,
              secondaryAmount: prod.rec.secondaryAmount,
              date: prod.rec.date,
              accountName: 'Laci Konter & PPOB',
              note: `Stok ${nextStock} ${prod.data.unitName} · Grosir ${(prod.data.wholesaleTiers || []).length} tier`.slice(0, 480),
              payloadJson: JSON.stringify({ ...prod.data, stock: nextStock }),
            },
            prod.rec.id,
          );
        }
      }

      // Optional CRM +1 point
      const cleanName = customerName.trim();
      const cleanPhone = customerPhone.trim();
      if (cleanPhone || cleanName) {
        const existing = customerPointRecords.find(
          (c) =>
            (cleanPhone && c.data.phone.replace(/\D/g, '') === cleanPhone.replace(/\D/g, '')) ||
            (cleanName && c.rec.title.toLowerCase() === cleanName.toLowerCase()),
        );
        if (existing) {
          const nextPt: RfdLinkCustomerPointPayload = {
            ...existing.data,
            points: existing.data.points + 1,
            totalTx: existing.data.totalTx + 1,
          };
          await onSaveModule(
            {
              module: 'brilink',
              code: existing.rec.code,
              title: existing.rec.title,
              partnerName: existing.data.phone,
              status: 'aktif',
              amount: nextPt.points,
              secondaryAmount: nextPt.totalTx,
              date: nowIso,
              accountName: 'CRM Poin',
              note: `Poin pelanggan: ${nextPt.points} (+1 dari ${invCode})`.slice(0, 480),
              payloadJson: JSON.stringify(nextPt),
            },
            existing.rec.id,
          );
        } else {
          const nextPt: RfdLinkCustomerPointPayload = {
            kind: 'poin_pelanggan',
            phone: cleanPhone || '-',
            points: 1,
            totalTx: 1,
            redeemedRewards: [],
          };
          await onSaveModule({
            module: 'brilink',
            code: generateInvoiceNo('PNT'),
            title: cleanName || cleanPhone,
            partnerName: cleanPhone || '-',
            status: 'aktif',
            amount: 1,
            secondaryAmount: 1,
            date: nowIso,
            accountName: 'CRM Poin',
            note: `Member baru dari POS ${invCode}`.slice(0, 480),
            payloadJson: JSON.stringify(nextPt),
          });
        }
      }

      await onWriteAudit({
        action: 'POS',
        targetKind: 'sale_konter',
        refCode: invCode,
        beforeValue: konterDrawerBalance,
        afterValue: payMethod === 'tunai' ? konterDrawerBalance + cartDetails.grandTotal : konterDrawerBalance,
        reason: `POS ${saleTitle} (${payMethod.toUpperCase()}) · Laba ${formatRupiah(cartDetails.profit)}`,
      });

      const nextPointBalance =
        cleanPhone || cleanName
          ? (customerPointRecords.find(
              (c) =>
                (cleanPhone && c.data.phone.replace(/\D/g, '') === cleanPhone.replace(/\D/g, '')) ||
                (cleanName && c.rec.title.toLowerCase() === cleanName.toLowerCase()),
            )?.data.points || 0) + 1
          : 0;

      setPayConfirmOpen(false);
      setActiveReceipt(
        buildReceiptFromSale({
          refNo: invCode,
          date: nowIso,
          items: salePayload.items,
          discount,
          grandTotal: cartDetails.grandTotal,
          paidAmount: payMethod === 'piutang' ? 0 : paidNum,
          changeAmount: payMethod === 'piutang' ? 0 : changeAmount,
          paymentMethod: payMethod,
          operatorName,
          customerName: cleanName || undefined,
          customerPhone: cleanPhone || undefined,
          pointsEarned: cleanPhone || cleanName ? 1 : 0,
          pointBalance: nextPointBalance,
        }),
      );
      setBtStatus('');
      setCart([]);
      setDiscount(0);
      setPaidInput('');
      setCustomerName('');
      setCustomerPhone('');
      setPayMethod('tunai');
      onNotify(`Transaksi ${invCode} berhasil disimpan.`);
    } finally {
      setCheckingOut(false);
    }
  };

  // --- Product CRUD handlers ---
  const openAddProduct = () => {
    setEditingProd(null);
    setProdForm({ ...EMPTY_PROD_FORM, sku: `KTR-${String(products.length + 1).padStart(3, '0')}` });
    setTiers([{ minQty: '10', price: '' }, { minQty: '20', price: '' }]);
    setProdError('');
    setProdModalOpen(true);
  };

  const openEditProduct = (rec: ModuleRecord, data: RfdLinkCounterProduct) => {
    setEditingProd(rec);
    setProdForm({
      sku: data.sku,
      barcode: data.barcode || '',
      name: data.name,
      unitName: data.unitName || 'pcs',
      costPrice: String(data.costPrice),
      sellPrice: String(data.sellPrice),
      stock: String(data.stock),
      minStock: String(data.minStock ?? 5),
    });
    setTiers((data.wholesaleTiers || []).map((t) => ({ minQty: String(t.minQty), price: String(t.price) })));
    setProdError('');
    setProdModalOpen(true);
  };

  const handleSaveProduct = async () => {
    setProdError('');
    const sku = prodForm.sku.trim().toUpperCase();
    const name = prodForm.name.trim();
    const costPrice = Number(prodForm.costPrice);
    const sellPrice = Number(prodForm.sellPrice);
    const stock = Number(prodForm.stock);
    const minStock = Math.max(0, Number(prodForm.minStock || 0));

    if (!sku || !name) return setProdError('SKU dan nama barang konter wajib diisi.');
    if (!Number.isFinite(costPrice) || costPrice <= 0) return setProdError('Harga modal harus lebih dari 0.');
    if (!Number.isFinite(sellPrice) || sellPrice <= costPrice) return setProdError(`Harga jual (${formatRupiah(sellPrice || 0)}) harus di atas modal (${formatRupiah(costPrice)}).`);
    if (!Number.isFinite(stock) || stock < 0) return setProdError('Stok tidak boleh negatif.');

    const parsedTiers: RfdLinkWholesaleTier[] = [];
    for (const t of tiers) {
      if (!t.minQty.trim() && !t.price.trim()) continue;
      const mq = Math.floor(Number(t.minQty));
      const pr = Number(t.price);
      if (!Number.isFinite(mq) || mq < 2) return setProdError('Minimal qty grosir minimal 2.');
      if (!Number.isFinite(pr) || pr <= costPrice) return setProdError(`Harga grosir tier ≥${mq} (${formatRupiah(pr || 0)}) tidak boleh sama atau di bawah modal (${formatRupiah(costPrice)}).`);
      if (pr >= sellPrice) return setProdError(`Harga grosir tier ≥${mq} harus di bawah harga ecer (${formatRupiah(sellPrice)}).`);
      parsedTiers.push({ minQty: mq, price: pr });
    }
    parsedTiers.sort((a, b) => a.minQty - b.minQty);

    const payload: RfdLinkCounterProduct & { kind: 'produk_konter' } = {
      kind: 'produk_konter',
      sku,
      barcode: prodForm.barcode.trim() || sku,
      name,
      unitName: prodForm.unitName.trim() || 'pcs',
      costPrice,
      sellPrice,
      stock: Math.floor(stock),
      minStock,
      wholesaleTiers: parsedTiers,
    };

    setSavingProd(true);
    try {
      await onSaveModule(
        {
          module: 'brilink',
          code: sku,
          title: name,
          partnerName: 'Konter',
          status: payload.stock <= payload.minStock ? 'menipis' : 'aktif',
          amount: sellPrice,
          secondaryAmount: costPrice,
          date: editingProd?.date || new Date().toISOString(),
          accountName: 'Laci Konter & PPOB',
          note: `Stok ${payload.stock} ${payload.unitName} · Grosir ${parsedTiers.length} tier`.slice(0, 480),
          payloadJson: JSON.stringify(payload),
        },
        editingProd?.id,
      );
      await onWriteAudit({
        action: editingProd ? 'UBAH' : 'TAMBAH',
        targetKind: 'produk_konter',
        refCode: sku,
        beforeValue: editingProd ? editingProd.amount : 0,
        afterValue: sellPrice,
        reason: `${editingProd ? 'Edit' : 'Tambah'} barang konter ${name}`,
      });
      setProdModalOpen(false);
    } finally {
      setSavingProd(false);
    }
  };

  const handleDeleteProduct = async () => {
    if (!confirmDeleteProd) return;
    setDeletingBusy(true);
    try {
      await onDeleteModule(confirmDeleteProd.id);
      await onWriteAudit({
        action: 'HAPUS',
        targetKind: 'produk_konter',
        refCode: confirmDeleteProd.code,
        beforeValue: confirmDeleteProd.amount,
        afterValue: 0,
        reason: `Hapus barang konter ${confirmDeleteProd.title}`,
      });
      setConfirmDeleteProd(null);
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleDeleteSale = async () => {
    if (!confirmDeleteSale) return;
    setDeletingBusy(true);
    try {
      const { rec, data } = confirmDeleteSale;
      for (const it of data.items || []) {
        if (it.itemType === 'ppob') {
          const ppobRec = records.find((r) => r.module === 'ppob' && r.status === 'katalog' && r.id === it.productId);
          if (ppobRec) {
            const meta = parsePpobMeta(ppobRec);
            if (!meta.unlimitedStock && typeof meta.stock === 'number') {
              const nextStock = meta.stock + it.qty;
              await onSaveModule(
                {
                  module: 'ppob',
                  code: ppobRec.code,
                  title: ppobRec.title,
                  partnerName: ppobRec.partnerName,
                  status: 'katalog',
                  amount: ppobRec.amount,
                  secondaryAmount: ppobRec.secondaryAmount,
                  date: ppobRec.date,
                  accountName: 'Katalog PPOB',
                  note: `Stok: ${nextStock}`,
                  payloadJson: JSON.stringify({ ...meta, stock: nextStock }),
                },
                ppobRec.id,
              );
            }
          }
          continue;
        }
        const prod = products.find((p) => p.rec.id === it.productId);
        if (prod) {
          const nextStock = prod.data.stock + it.qty;
          await onSaveModule(
            {
              module: 'brilink',
              code: prod.rec.code,
              title: prod.rec.title,
              partnerName: prod.rec.partnerName,
              status: nextStock <= prod.data.minStock ? 'menipis' : 'aktif',
              amount: prod.rec.amount,
              secondaryAmount: prod.rec.secondaryAmount,
              date: prod.rec.date,
              accountName: 'Laci Konter & PPOB',
              note: `Stok ${nextStock} ${prod.data.unitName} (retur hapus ${rec.code})`.slice(0, 480),
              payloadJson: JSON.stringify({ ...prod.data, stock: nextStock }),
            },
            prod.rec.id,
          );
        }
      }
      await onDeleteModule(rec.id);
      await onWriteAudit({
        action: 'HAPUS',
        targetKind: 'sale_konter',
        refCode: rec.code,
        beforeValue: data.grandTotal,
        afterValue: 0,
        reason: `Hapus nota POS ${rec.code} (stok dikembalikan)`,
      });
      setConfirmDeleteSale(null);
    } finally {
      setDeletingBusy(false);
    }
  };

  // Left navy sidebar content matching reference screenshot
  const sideNavItems = [
    { id: 'beranda', label: 'Beranda', icon: Home, onClick: () => { setNavView('beranda'); setMobileMenuOpen(false); } },
    { id: 'riwayat', label: 'Transaksi', icon: ShoppingCart, onClick: () => { setNavView('riwayat'); setMobileMenuOpen(false); } },
    { id: 'laporan', label: 'Laporan', icon: FileText, onClick: () => { setNavView('riwayat'); setMobileMenuOpen(false); } },
    { id: 'stok', label: 'Stok Barang', icon: Package, onClick: () => { setNavView('stok'); setMobileMenuOpen(false); } },
    { id: 'pelanggan', label: 'Pelanggan', icon: Users, onClick: () => { setMobileMenuOpen(false); onOpenCustomers(); } },
    { id: 'pengaturan', label: 'Pengaturan', icon: Settings, onClick: () => { setMobileMenuOpen(false); onOpenSettings(); } },
  ];

  const sidebarContent = (
    <div className="w-[186px] h-full flex flex-col justify-between bg-[#0A3472] text-white p-2.5 select-none">
      <div className="space-y-1.5 pt-2">
        {sideNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === navView;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-bold transition-all ${
                isActive
                  ? 'bg-[#1778E5] text-white shadow-[0_4px_14px_rgba(23,120,229,0.5)]'
                  : 'text-blue-100 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => { setMobileMenuOpen(false); onExit(); }}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-bold transition-all bg-red-500/20 text-red-100 hover:bg-red-500 hover:text-white border border-red-400/30 mt-2"
        >
          <LogOut className="w-5 h-5 shrink-0" />
          <span>Keluar Kasir</span>
        </button>
      </div>

      {/* Promo bottom card matching screenshot */}
      <div className="rounded-2xl bg-[#0D4FA8] border border-white/15 p-3.5 text-center space-y-2 shadow-lg">
        <div className="text-xs font-black tracking-tight text-white">RFD Konter</div>
        <div className="text-sm font-extrabold leading-tight text-[#FDD604]">
          Selalu Ada<br />Untuk Anda !
        </div>
        <div className="mx-auto w-14 h-14 rounded-xl bg-white/15 flex items-center justify-center ring-2 ring-[#FDD604]/50">
          <CheckCircle2 className="w-8 h-8 text-emerald-300" />
        </div>
        <button
          type="button"
          onClick={onOpenPpobCatalog}
          className="w-full py-1.5 rounded-lg bg-[#FDD604] text-[#0D1F3C] text-[10.5px] font-black hover:brightness-95"
        >
          Katalog PPOB
        </button>
      </div>
    </div>
  );

  const showCatalogGrid = search.trim().length > 0 || categoryTab !== 'favorit';

  return (
    <div className="min-h-screen flex flex-col bg-[#EAF2FB] text-slate-900">
      {/* ===== TOP HEADER BAR MATCHING REFERENCE ===== */}
      <header className="h-[64px] bg-white border-b border-blue-200/80 px-3 lg:px-5 flex items-center justify-between gap-3 shrink-0 shadow-[0_2px_10px_-6px_rgba(18,106,178,0.28)]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-1.5 rounded-lg text-[#0A3472] hover:bg-blue-50"
            aria-label="Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-[#126AB2] flex items-center justify-center text-white shadow-sm">
              <ShoppingCart className="w-6 h-6" />
            </div>
            <div className="leading-tight">
              <div className="text-lg font-black tracking-tight text-[#0A3472]">RFD Konter</div>
              <div className="text-[10px] font-bold text-slate-500">Pulsa · PPOB · Store</div>
            </div>
          </div>

          <div className="hidden xl:flex flex-col border-l border-slate-200 pl-4 ml-1">
            <span className="text-[15px] font-extrabold italic text-[#126AB2] tracking-tight">
              Transaksi Mudah, Bisnis Makin Untung
            </span>
            <span className="h-1 w-48 rounded-full bg-[#FDD604] mt-0.5" />
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="hidden sm:flex items-center gap-2 text-[#0A3472]">
            <Calendar className="w-5 h-5 text-[#126AB2]" />
            <div className="leading-tight">
              <div className="text-[10.5px] font-semibold text-slate-500">{dateStr}</div>
              <div className="text-base font-black font-num tabular-nums tracking-tight">{timeStr}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 pl-3 border-l border-slate-200">
            <div className="w-9 h-9 rounded-full bg-[#0A3472] text-white flex items-center justify-center font-black text-xs">
              {operatorName.slice(0, 1).toUpperCase()}
            </div>
            <div className="hidden md:block leading-tight">
              <div className="text-xs font-extrabold text-[#0A3472] max-w-[110px] truncate">{operatorName}</div>
              <div className="text-[10px] font-bold text-[#126AB2]">Laci Konter &amp; PPOB</div>
            </div>
            <button
              type="button"
              onClick={onExit}
              className="ml-1 h-9 px-3 rounded-xl bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors shrink-0"
              title="Keluar dari Kasir PPOB"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* ===== BODY (SIDEBAR + MAIN) ===== */}
      <div className="flex-1 flex min-h-0">
        <aside className="hidden lg:block shrink-0">{sidebarContent}</aside>

        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileMenuOpen(false)} />
            <div className="relative z-10 h-full">{sidebarContent}</div>
          </div>
        )}

        <main className="flex-1 min-w-0 p-3 lg:p-4 overflow-y-auto">
          {/* ====== BERANDA (MAIN POS LAYOUT MATCHING SCREENSHOT) ====== */}
          {navView === 'beranda' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 max-w-[1520px] mx-auto">
              {/* LEFT / CENTER COLUMN */}
              <div className="xl:col-span-8 flex flex-col gap-3 min-w-0">
                {/* Operator Promo Banner */}
                <div className="rounded-2xl bg-[#1572D1] px-4 py-3 text-white flex flex-wrap items-center justify-between gap-3 shadow-sm border border-blue-400/30">
                  <div className="flex items-center gap-2 flex-wrap">
                    {[
                      { label: 'Telkomsel', bg: 'bg-white text-red-600' },
                      { label: 'Indosat', bg: 'bg-white text-amber-600' },
                      { label: 'XL', bg: 'bg-white text-blue-700' },
                      { label: 'Tri 3', bg: 'bg-white text-slate-900' },
                    ].map((op) => (
                      <span
                        key={op.label}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black shadow-xs ${op.bg}`}
                      >
                        {op.label}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="leading-tight text-right sm:text-left">
                      <div className="text-sm sm:text-base font-black tracking-tight">
                        Isi Pulsa &amp; Paket Data
                      </div>
                      <div className="text-xs font-extrabold text-[#FDD604]">
                        Lebih Mudah &amp; Cepat
                      </div>
                    </div>
                    <Zap className="w-8 h-8 text-[#FDD604] fill-[#FDD604] shrink-0" />
                    <div className="hidden sm:flex items-center gap-1.5 bg-white text-[#0A3472] px-3 py-1.5 rounded-xl font-extrabold text-[11px] shadow-sm">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      Transaksi Berhasil!
                    </div>
                  </div>
                </div>

                {/* Search + Scan Barcode */}
                <div className="flex gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#126AB2] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      onKeyDown={handleBarcodeEnter}
                      placeholder="Cari produk / layanan..."
                      className="w-full h-11 pl-10 pr-9 bg-white border border-blue-200/90 rounded-xl text-sm font-medium text-slate-800 shadow-xs focus:outline-none focus:border-[#126AB2] focus:ring-2 focus:ring-[#126AB2]/20"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      searchInputRef.current?.focus();
                      setCategoryTab('konter');
                      onNotify('Arahkan scanner barcode lalu tekan Enter.');
                    }}
                    className="h-11 px-4 rounded-xl bg-[#126AB2] hover:bg-[#0D5796] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shrink-0 shadow-sm"
                  >
                    <Barcode className="w-5 h-5" />
                    <span className="hidden sm:inline">Scan Barcode</span>
                  </button>
                </div>

                {/* Category Pill Tabs */}
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'favorit' as const, label: 'Favorit', star: true },
                    { id: 'ppob' as const, label: 'PPOB' },
                    { id: 'pulsa' as const, label: 'Pulsa & Data' },
                    { id: 'voucher' as const, label: 'Voucher' },
                    { id: 'konter' as const, label: 'Barang Konter' },
                    { id: 'lainnya' as const, label: 'Lainnya' },
                  ].map((tab) => {
                    const active = categoryTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCategoryTab(tab.id)}
                        className={`h-9 px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-all border ${
                          active
                            ? 'bg-[#126AB2] text-white border-[#126AB2] shadow-sm'
                            : 'bg-white text-[#0A3472] border-blue-200/80 hover:bg-blue-50'
                        }`}
                      >
                        {tab.star && <Star className={`w-3.5 h-3.5 ${active ? 'fill-white text-white' : 'text-[#126AB2]'}`} />}
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* === 5-COLUMN SERVICE / PRODUCT GRID === */}
                {!showCatalogGrid ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                    {FAVORITE_TILES.map((tile) => {
                      const Icon = tile.icon;
                      return (
                        <button
                          key={tile.id}
                          type="button"
                          onClick={() => openFavoriteTile(tile)}
                          className="bg-white rounded-2xl border border-blue-100 hover:border-[#126AB2] hover:shadow-md shadow-[0_2px_8px_rgba(18,106,178,0.08)] p-3.5 flex flex-col items-center justify-center gap-2 min-h-[104px] transition-all active:scale-[0.98]"
                        >
                          <Icon className={`w-9 h-9 ${tile.iconColor}`} />
                          <span className="text-[11.5px] font-extrabold text-[#0A3472] text-center leading-tight">
                            {tile.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
                    {(categoryTab === 'konter' || search.trim().length > 0) &&
                      filteredProducts.map(({ rec, data }) => (
                        <button
                          key={`k-${rec.id}`}
                          type="button"
                          onClick={() => addKonterToCart(rec.id)}
                          className="bg-white rounded-2xl border border-blue-100 hover:border-[#126AB2] hover:shadow-md p-3 text-left flex flex-col justify-between gap-2"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[9.5px] font-black text-[#126AB2] bg-blue-50 px-1.5 py-0.5 rounded">
                                KONTER
                              </span>
                              <span className={`text-[9.5px] font-bold font-num px-1.5 py-0.5 rounded ${data.stock <= 0 ? 'bg-red-100 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
                                {data.stock} {data.unitName}
                              </span>
                            </div>
                            <div className="mt-1.5 text-xs font-extrabold text-[#0A3472] line-clamp-2">{data.name}</div>
                          </div>
                          <div>
                            <div className="text-sm font-black text-[#126AB2] font-num tabular-nums">
                              {formatRupiah(data.sellPrice)}
                            </div>
                            {(data.wholesaleTiers || []).length > 0 && (
                              <div className="mt-0.5 text-[9.5px] font-bold text-amber-700 bg-[#FDD604]/40 px-1.5 py-0.5 rounded inline-block font-num">
                                Grosir ≥{data.wholesaleTiers[0].minQty}: {formatNumber(data.wholesaleTiers[0].price)}
                              </div>
                            )}
                          </div>
                        </button>
                      ))}

                    {categoryTab !== 'konter' &&
                      filteredPpobByTab.map((p) => (
                        <button
                          key={`p-${p.id}`}
                          type="button"
                          onClick={() => addPpobToCart(p.id)}
                          className="bg-white rounded-2xl border border-pink-100 hover:border-[#EC248C] hover:shadow-md p-3 text-left flex flex-col justify-between gap-2"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[9.5px] font-black text-[#EC248C] bg-pink-50 px-1.5 py-0.5 rounded">
                                PPOB
                              </span>
                              <span className="text-[9.5px] font-bold font-num px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                {p.unlimitedStock ? '∞' : `Stok ${p.stock}`}
                              </span>
                            </div>
                            <div className="mt-1.5 text-xs font-extrabold text-[#0A3472] line-clamp-2">{p.name}</div>
                            <div className="text-[10px] text-slate-500">{p.category}</div>
                          </div>
                          <div className="text-sm font-black text-[#EC248C] font-num tabular-nums">
                            {formatRupiah(p.sellPrice)}
                          </div>
                        </button>
                      ))}

                    {((categoryTab === 'konter' && filteredProducts.length === 0) ||
                      (categoryTab !== 'konter' && filteredPpobByTab.length === 0 && (search.trim().length === 0 || filteredProducts.length === 0))) && (
                      <div className="col-span-full bg-white rounded-2xl border border-dashed border-blue-200 p-10 text-center text-xs text-slate-500">
                        Tidak ada produk ditemukan. Tambah barang konter di <b>Stok Barang</b> atau produk PPOB di <b>Katalog PPOB</b>.
                      </div>
                    )}
                  </div>
                )}

                {/* Bottom 5 Quick-Action Tiles matching reference */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setNavView('riwayat')}
                    className="bg-white rounded-2xl border border-blue-100 hover:border-[#126AB2] p-3 flex flex-col items-center gap-1.5 shadow-xs"
                  >
                    <TrendingUp className="w-7 h-7 text-[#126AB2]" />
                    <span className="text-[11px] font-extrabold text-[#0A3472] text-center leading-tight">
                      Laporan Penjualan
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNavView('stok')}
                    className="bg-white rounded-2xl border border-blue-100 hover:border-[#126AB2] p-3 flex flex-col items-center gap-1.5 shadow-xs"
                  >
                    <Package className="w-7 h-7 text-amber-500" />
                    <span className="text-[11px] font-extrabold text-[#0A3472] text-center leading-tight">
                      Stok Barang
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenCustomers}
                    className="bg-white rounded-2xl border border-blue-100 hover:border-[#126AB2] p-3 flex flex-col items-center gap-1.5 shadow-xs"
                  >
                    <Users className="w-7 h-7 text-[#126AB2]" />
                    <span className="text-[11px] font-extrabold text-[#0A3472] text-center leading-tight">
                      Pelanggan
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const latest = sales[0];
                      if (latest) openSaleReceipt(latest.rec, latest.data);
                      else onNotify('Belum ada transaksi untuk dicetak.', 'err');
                    }}
                    className="bg-white rounded-2xl border border-blue-100 hover:border-[#126AB2] p-3 flex flex-col items-center gap-1.5 shadow-xs"
                  >
                    <Printer className="w-7 h-7 text-[#126AB2]" />
                    <span className="text-[11px] font-extrabold text-[#0A3472] text-center leading-tight">
                      Cetak Struk (F10)
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onExit}
                    className="bg-white rounded-2xl border border-red-100 hover:border-red-400 hover:bg-red-50/40 p-3 flex flex-col items-center gap-1.5 shadow-xs"
                  >
                    <Power className="w-7 h-7 text-red-500" />
                    <span className="text-[11px] font-extrabold text-red-600 text-center leading-tight">
                      Keluar
                    </span>
                  </button>
                </div>
              </div>

              {/* RIGHT COLUMN: KERANJANG BELANJA & PEMBAYARAN */}
              <div className="xl:col-span-4 flex flex-col gap-3 min-w-0">
                {/* Keranjang Belanja Card */}
                <div className="bg-white rounded-2xl border border-blue-200/80 shadow-sm overflow-hidden flex flex-col">
                  <div className="px-4 py-2.5 bg-[#126AB2] text-white flex items-center justify-between">
                    <div className="flex items-center gap-2 font-extrabold text-sm">
                      <ShoppingCart className="w-4 h-4" />
                      Keranjang Belanja
                    </div>
                    <button
                      type="button"
                      onClick={() => setCart([])}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Hapus
                    </button>
                  </div>

                  <div className="overflow-x-auto max-h-[250px] min-h-[165px]">
                    <table className="w-full text-[11.5px]">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[#0A3472] sticky top-0">
                        <tr>
                          <th className="px-2 py-2 text-center font-bold w-8">No</th>
                          <th className="px-2 py-2 text-left font-bold">Nama Produk / Layanan</th>
                          <th className="px-2 py-2 text-right font-bold">Harga</th>
                          <th className="px-2 py-2 text-center font-bold w-14">Qty</th>
                          <th className="px-2 py-2 text-right font-bold">Subtotal</th>
                          <th className="px-1.5 py-2 w-7" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {cartDetails.items.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-10 text-center text-slate-400 text-xs">
                              Pilih layanan atau scan barcode barang konter untuk mulai transaksi.
                            </td>
                          </tr>
                        ) : (
                          cartDetails.items.map((it, idx) => (
                            <tr key={it.rowKey} className="hover:bg-blue-50/30">
                              <td className="px-2 py-2 text-center font-num text-slate-500 align-top">{idx + 1}</td>
                              <td className="px-2 py-2 align-top">
                                <div className="font-bold text-[#0A3472] leading-snug">{it.name}</div>
                                {it.appliedTierLabel && (
                                  <span className="inline-block mt-0.5 text-[9.5px] font-bold bg-[#FDD604] text-[#0D1F3C] px-1.5 rounded">
                                    {it.appliedTierLabel}
                                  </span>
                                )}
                                {it.itemType === 'ppob' && (
                                  <div className="mt-1 space-y-1">
                                    <input
                                      type="text"
                                      value={it.targetNumber || ''}
                                      onChange={(e) => updateCartTargetNo(it.rowKey, e.target.value)}
                                      placeholder={
                                        isPlnTokenItem(it.name, it.category)
                                          ? 'No. Meter / ID Pelanggan *'
                                          : 'No. HP / ID Pelanggan *'
                                      }
                                      className="w-full h-7 px-2 bg-pink-50 border border-pink-300 rounded text-[10.5px] font-num font-bold focus:outline-none focus:border-[#EC248C]"
                                    />
                                    {isPlnTokenItem(it.name, it.category) && (
                                      <input
                                        type="text"
                                        value={it.tokenNumber || ''}
                                        onChange={(e) => updateCartTokenNo(it.rowKey, e.target.value)}
                                        placeholder="No. Token PLN (20 digit)"
                                        className="w-full h-7 px-2 bg-amber-50 border border-amber-400 rounded text-[10.5px] font-num font-black tracking-wide text-slate-900 placeholder:font-semibold placeholder:tracking-normal focus:outline-none focus:border-amber-600"
                                      />
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="px-2 py-2 text-right font-num whitespace-nowrap align-top">
                                {formatRupiah(it.unitPrice)}
                              </td>
                              <td className="px-1 py-2 text-center align-top">
                                <input
                                  type="number"
                                  min={1}
                                  max={it.maxStock}
                                  value={it.qty}
                                  onChange={(e) => updateCartQty(it.rowKey, Number(e.target.value || 1))}
                                  className="w-11 h-7 text-center border border-slate-200 rounded font-num font-bold text-[11px]"
                                />
                              </td>
                              <td className="px-2 py-2 text-right font-num font-extrabold text-[#0A3472] whitespace-nowrap align-top">
                                {formatRupiah(it.subtotal)}
                              </td>
                              <td className="px-1.5 py-2 text-center align-top">
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(it.rowKey, 0)}
                                  className="w-5 h-5 rounded-full bg-red-500 text-white flex items-center justify-center hover:bg-red-600"
                                  aria-label="Hapus baris"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Total Belanja bar */}
                  <div className="px-4 py-3 bg-[#EDF4FC] border-t border-blue-200/80 flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-[#0A3472]">Total Belanja :</span>
                    <span className="text-2xl font-black text-[#126AB2] font-num tabular-nums">
                      {formatRupiah(cartDetails.grandTotal)}
                    </span>
                  </div>
                </div>

                {/* Pembayaran Card (3×2 grid matching screenshot) */}
                <div className="bg-white rounded-2xl border border-blue-200/80 shadow-sm overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#126AB2] text-white flex items-center justify-between">
                    <div className="flex items-center gap-2 font-extrabold text-sm">
                      <CreditCard className="w-4 h-4" />
                      Pembayaran
                    </div>
                    {customerName && (
                      <span className="text-[10.5px] font-bold bg-[#FDD604] text-[#0D1F3C] px-2 py-0.5 rounded truncate max-w-[140px]">
                        Member: {customerName}
                      </span>
                    )}
                  </div>
                  <div className="p-3 grid grid-cols-3 gap-2">
                    {[
                      { id: 'tunai' as const, label: 'Tunai', icon: Banknote, color: 'text-emerald-600' },
                      { id: 'transfer' as const, label: 'Transfer Bank', icon: Building2, color: 'text-blue-600' },
                      { id: 'qris' as const, label: 'QRIS', icon: QrCode, color: 'text-slate-900' },
                      { id: 'ewallet' as const, label: 'E-Wallet', icon: Wallet, color: 'text-violet-600' },
                      { id: 'piutang' as const, label: 'Piutang', icon: Clock, color: 'text-amber-500' },
                    ].map((pm) => {
                      const Icon = pm.icon;
                      const active = payMethod === pm.id;
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => setPayMethod(pm.id)}
                          className={`rounded-xl p-2.5 border flex flex-col items-center justify-center gap-1 transition-all ${
                            active
                              ? 'bg-blue-50 border-[#126AB2] ring-2 ring-[#126AB2]/30 shadow-xs'
                              : 'bg-slate-50/70 border-slate-200 hover:bg-white'
                          }`}
                        >
                          <Icon className={`w-6 h-6 ${pm.color}`} />
                          <span className="text-[10.5px] font-extrabold text-[#0A3472] leading-tight text-center">
                            {pm.label}
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setMemberModalOpen(true)}
                      className={`rounded-xl p-2.5 border flex flex-col items-center justify-center gap-1 transition-all ${
                        customerName || customerPhone
                          ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-200'
                          : 'bg-slate-50/70 border-slate-200 hover:bg-white'
                      }`}
                    >
                      <Users className="w-6 h-6 text-emerald-600" />
                      <span className="text-[10.5px] font-extrabold text-[#0A3472] leading-tight text-center">
                        Member
                      </span>
                    </button>
                  </div>
                </div>

                {/* BIG GREEN BAYAR SEKARANG (F9) */}
                <button
                  type="button"
                  disabled={checkingOut || cartDetails.items.length === 0}
                  onClick={openPayDialog}
                  className="w-full h-16 rounded-2xl bg-[#11A33B] hover:bg-[#0D8A32] text-white font-black text-xl tracking-tight shadow-[0_6px_18px_rgba(17,163,59,0.35)] flex items-center justify-center gap-3 transition-all active:scale-[0.99] disabled:opacity-50"
                >
                  <Check className="w-7 h-7 stroke-[3]" />
                  <span>{checkingOut ? 'Memproses...' : 'Bayar Sekarang (F9)'}</span>
                </button>
              </div>
            </div>
          )}

          {/* ====== VIEW: STOK BARANG KONTER & GROSIR ====== */}
          {navView === 'stok' && (
            <div className="space-y-3 max-w-[1440px] mx-auto">
              <div className="bg-white rounded-2xl border border-blue-200/80 p-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-black text-[#0A3472]">Stok Barang Konter &amp; Harga Grosir</h2>
                  <p className="text-xs text-slate-500">Harga grosir bertingkat otomatis aktif di keranjang &amp; otomatis menolak harga ≤ modal.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari barang..."
                    className="h-9 px-3 border border-slate-200 rounded-xl text-xs"
                  />
                  <button
                    type="button"
                    onClick={onOpenPpobCatalog}
                    className="h-9 px-3.5 rounded-xl bg-pink-50 text-[#EC248C] border border-pink-200 text-xs font-extrabold"
                  >
                    Atur Stok PPOB
                  </button>
                  <button
                    type="button"
                    onClick={openAddProduct}
                    className="h-9 px-3.5 rounded-xl bg-[#126AB2] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Tambah Barang
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-blue-200/80 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#0A3472] text-white">
                      <tr>
                        <th className="px-3 py-2.5 text-left font-bold">SKU / Barcode</th>
                        <th className="px-3 py-2.5 text-left font-bold">Nama Barang</th>
                        <th className="px-3 py-2.5 text-right font-bold">Modal</th>
                        <th className="px-3 py-2.5 text-right font-bold">Ecer</th>
                        <th className="px-3 py-2.5 text-left font-bold">Grosir Bertingkat</th>
                        <th className="px-3 py-2.5 text-right font-bold">Stok</th>
                        <th className="px-3 py-2.5 text-center font-bold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredProducts.length === 0 ? (
                        <tr><td colSpan={7} className="py-10 text-center text-slate-400">Belum ada data barang konter.</td></tr>
                      ) : (
                        filteredProducts.map(({ rec, data }) => (
                          <tr key={rec.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2.5 font-num font-bold text-[#126AB2]">
                              <div>{data.sku}</div>
                              <div className="text-[10px] font-normal text-slate-400">{data.barcode || '-'}</div>
                            </td>
                            <td className="px-3 py-2.5 font-bold text-slate-900">{data.name}</td>
                            <td className="px-3 py-2.5 text-right font-num">{formatRupiah(data.costPrice)}</td>
                            <td className="px-3 py-2.5 text-right font-num font-bold">{formatRupiah(data.sellPrice)}</td>
                            <td className="px-3 py-2.5">
                              {(data.wholesaleTiers || []).length === 0 ? (
                                <span className="text-slate-400">-</span>
                              ) : (
                                <div className="flex flex-wrap gap-1">
                                  {data.wholesaleTiers.map((t, i) => (
                                    <span key={i} className="text-[10px] font-bold bg-[#FDD604]/45 text-[#0D1F3C] px-1.5 py-0.5 rounded font-num">
                                      ≥{t.minQty}: {formatRupiah(t.price)}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right font-num font-bold">
                              <span className={`px-2 py-0.5 rounded text-[10.5px] ${data.stock <= data.minStock ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}>
                                {data.stock} {data.unitName}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-center whitespace-nowrap">
                              <div className="inline-flex gap-1">
                                <button type="button" onClick={() => openEditProduct(rec, data)} className="p-1.5 rounded bg-blue-50 text-[#126AB2] hover:bg-blue-100" title="Edit">
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button type="button" onClick={() => setConfirmDeleteProd(rec)} className="p-1.5 rounded bg-red-50 text-red-600 hover:bg-red-100" title="Hapus">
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
              </div>
            </div>
          )}

          {/* ====== VIEW: TRANSAKSI / LAPORAN PENJUALAN ====== */}
          {navView === 'riwayat' && (
            <div className="space-y-3 max-w-[1440px] mx-auto">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="rounded-2xl bg-[#126AB2] text-white p-4">
                  <div className="text-[11px] font-bold uppercase text-blue-100">Laci Konter &amp; PPOB</div>
                  <div className="text-2xl font-black font-num mt-0.5">{formatRupiah(konterDrawerBalance)}</div>
                </div>
                <div className="rounded-2xl bg-white border border-blue-200/80 p-4">
                  <div className="text-[11px] font-bold uppercase text-slate-500">Omset Hari Ini ({todayStats.count} trx)</div>
                  <div className="text-2xl font-black text-[#0A3472] font-num mt-0.5">{formatRupiah(todayStats.omset)}</div>
                </div>
                <div className="rounded-2xl bg-emerald-600 text-white p-4">
                  <div className="text-[11px] font-bold uppercase text-emerald-100">Laba Hari Ini</div>
                  <div className="text-2xl font-black font-num mt-0.5">{formatRupiah(todayStats.profit)}</div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-blue-200/80 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <h2 className="text-sm font-black text-[#0A3472]">Riwayat Transaksi Konter &amp; PPOB</h2>
                  <button type="button" onClick={() => setNavView('beranda')} className="px-3 py-1.5 rounded-lg bg-[#126AB2] text-white text-xs font-bold">
                    + Transaksi Baru
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#0A3472] text-white">
                      <tr>
                        <th className="px-3 py-2.5 text-left font-bold">No Nota</th>
                        <th className="px-3 py-2.5 text-left font-bold">Waktu</th>
                        <th className="px-3 py-2.5 text-left font-bold">Jenis / Pelanggan</th>
                        <th className="px-3 py-2.5 text-left font-bold">Metode</th>
                        <th className="px-3 py-2.5 text-right font-bold">Total</th>
                        <th className="px-3 py-2.5 text-right font-bold">Laba</th>
                        <th className="px-3 py-2.5 text-center font-bold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sales.length === 0 ? (
                        <tr><td colSpan={7} className="py-10 text-center text-slate-400">Belum ada riwayat transaksi.</td></tr>
                      ) : (
                        sales.map(({ rec, data }) => (
                          <tr key={rec.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2.5 font-num font-bold text-[#126AB2]">{rec.code}</td>
                            <td className="px-3 py-2.5 text-slate-600">{formatDateTime(rec.date)}</td>
                            <td className="px-3 py-2.5">
                              <div className="font-bold text-slate-900">{rec.title}</div>
                              <div className="text-[10.5px] text-slate-500">{data.customerName || 'Umum'}</div>
                            </td>
                            <td className="px-3 py-2.5 uppercase font-bold text-[10.5px]">{data.paymentMethod}</td>
                            <td className="px-3 py-2.5 text-right font-num font-bold">{formatRupiah(data.grandTotal)}</td>
                            <td className="px-3 py-2.5 text-right font-num font-bold text-emerald-700">{formatRupiah(data.profit)}</td>
                            <td className="px-3 py-2.5 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button type="button" onClick={() => openSaleReceipt(rec, data)} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-50 text-[#126AB2] font-bold">
                                  <Printer className="w-3 h-3" /> Struk
                                </button>
                                <button type="button" onClick={() => setConfirmDeleteSale({ rec, data })} className="p-1.5 rounded bg-red-50 text-red-600 hover:bg-red-100" title="Hapus & kembalikan stok">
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
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ===== BOTTOM STATUS BAR MATCHING REFERENCE ===== */}
      <footer className="h-9 bg-[#DCE9F8] border-t border-blue-200 px-4 flex items-center justify-between text-[11px] font-bold text-[#0A3472] shrink-0">
        <div className="flex items-center gap-3 overflow-hidden whitespace-nowrap">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Online
          </span>
          <span className="text-blue-300">|</span>
          <span>Toko : RFD Konter</span>
          <span className="text-blue-300">|</span>
          <span>Kasir : {operatorName}</span>
          <span className="hidden md:inline text-blue-300">|</span>
          <span className="hidden md:inline font-num text-[#126AB2]">
            Laci Konter &amp; PPOB : {formatRupiah(konterDrawerBalance)}
          </span>
        </div>
        <div className="hidden sm:block italic text-[#126AB2] font-extrabold">
          RFD Konter - Solusi Transaksi Digital Anda
        </div>
      </footer>

      {/* ===== MODAL: FAVORITE SERVICE PICKER ===== */}
      {serviceModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md max-h-[88vh] overflow-y-auto shadow-2xl text-xs">
            <div className="px-5 py-3.5 bg-[#0A3472] text-white flex items-center justify-between">
              <span className="text-sm font-extrabold">{serviceModal.tile.label}</span>
              <button type="button" onClick={() => setServiceModal(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="font-bold text-slate-600">
                  {isPlnTokenItem(serviceModal.tile.label, serviceModal.tile.category)
                    ? 'No. Meter / ID Pelanggan PLN *'
                    : 'No. HP / ID Pelanggan / No. Meter *'}
                </label>
                <input
                  autoFocus
                  value={serviceTargetNo}
                  onChange={(e) => setServiceTargetNo(e.target.value)}
                  placeholder={
                    isPlnTokenItem(serviceModal.tile.label, serviceModal.tile.category)
                      ? 'Contoh: 541234567890'
                      : 'Contoh: 081234567890 / 541234567890'
                  }
                  className="w-full h-10 mt-1 px-3 border border-blue-200 rounded-xl font-num font-bold text-sm focus:outline-none focus:border-[#126AB2]"
                />
              </div>

              {isPlnTokenItem(serviceModal.tile.label, serviceModal.tile.category) && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300">
                  <label className="font-extrabold text-amber-900 text-[11px] flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-600" />
                    No. Token PLN (Dicetak Besar &amp; Tebal di Struk)
                  </label>
                  <input
                    value={serviceTokenNo}
                    onChange={(e) => setServiceTokenNo(e.target.value)}
                    placeholder="Contoh: 1234 5678 9012 3456 7890"
                    className="w-full h-10 mt-1 px-3 bg-white border border-amber-400 rounded-lg font-num font-black text-sm tracking-wider text-slate-900 placeholder:font-medium placeholder:tracking-normal focus:outline-none focus:border-amber-600"
                  />
                  <div className="text-[10px] text-amber-800/80 mt-1">
                    Bisa diisi sekarang atau nanti di keranjang / saat konfirmasi bayar.
                  </div>
                </div>
              )}

              {serviceModal.options.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-extrabold text-[#0A3472]">Pilih dari Katalog PPOB:</div>
                  <div className="grid grid-cols-1 gap-1.5 max-h-[200px] overflow-y-auto">
                    {serviceModal.options.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          addPpobToCart(opt.id, serviceTargetNo.trim(), serviceTokenNo.trim());
                          setServiceModal(null);
                        }}
                        className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 hover:border-[#126AB2] hover:bg-blue-50 text-left"
                      >
                        <div>
                          <div className="font-bold text-[#0A3472]">{opt.name}</div>
                          <div className="text-[10px] text-slate-500">{opt.code} · {opt.unlimitedStock ? 'Unlimited' : `Stok ${opt.stock}`}</div>
                        </div>
                        <div className="font-num font-black text-[#126AB2]">{formatRupiah(opt.sellPrice)}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 space-y-2">
                <div className="font-extrabold text-[#0A3472]">Atau Input Nominal Manual:</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10.5px] font-bold text-slate-500">Modal (Rp)</label>
                    <input type="number" min={0} value={serviceManualCost} onChange={(e) => setServiceManualCost(e.target.value)} className="w-full h-9 mt-0.5 px-2.5 border rounded-lg font-num" />
                  </div>
                  <div>
                    <label className="text-[10.5px] font-bold text-slate-500">Harga Jual (Rp)</label>
                    <input type="number" min={0} value={serviceManualSell} onChange={(e) => setServiceManualSell(e.target.value)} className="w-full h-9 mt-0.5 px-2.5 border rounded-lg font-num font-bold" />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const sell = Number(serviceManualSell || 0);
                    const cost = Number(serviceManualCost || 0);
                    if (sell <= 0) return;
                    addManualPpobToCart({
                      name: serviceModal.tile.label,
                      category: serviceModal.tile.category,
                      costPrice: cost,
                      sellPrice: sell,
                      targetNumber: serviceTargetNo.trim(),
                      tokenNumber: serviceTokenNo.trim(),
                    });
                    setServiceModal(null);
                  }}
                  className="w-full h-9 rounded-xl bg-[#126AB2] text-white font-extrabold"
                >
                  Masukkan ke Keranjang
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL: MEMBER ===== */}
      {memberModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3 text-xs shadow-xl">
            <div className="text-sm font-extrabold text-[#0A3472]">Data Member (+1 Poin)</div>
            <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nama pelanggan" className="w-full h-9 px-3 border rounded-xl" />
            <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="No HP / WA pelanggan" className="w-full h-9 px-3 border rounded-xl font-num" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => { setCustomerName(''); setCustomerPhone(''); setMemberModalOpen(false); }} className="px-3 py-1.5 rounded-lg border font-bold">Reset</button>
              <button type="button" onClick={() => setMemberModalOpen(false)} className="px-4 py-1.5 rounded-lg bg-[#126AB2] text-white font-bold">Simpan</button>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL: KONFIRMASI PEMBAYARAN (F9) ===== */}
      {payConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-3.5 bg-[#0A3472] text-white flex items-center justify-between">
              <span className="text-sm font-extrabold">Konfirmasi Pembayaran — {payMethod.toUpperCase()}</span>
              <button type="button" onClick={() => setPayConfirmOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div className="rounded-xl bg-[#EDF4FC] p-3.5 flex items-center justify-between">
                <span className="font-bold text-[#0A3472]">Total Belanja</span>
                <span className="text-2xl font-black text-[#126AB2] font-num">{formatRupiah(cartDetails.grandTotal)}</span>
              </div>

              {cartDetails.items.some((it) => isPlnTokenItem(it.name, it.category)) && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
                  <div className="font-extrabold text-amber-900 flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-amber-600" />
                    No. Token PLN (Cetak Besar &amp; Tebal di Struk)
                  </div>
                  {cartDetails.items
                    .filter((it) => isPlnTokenItem(it.name, it.category))
                    .map((it) => (
                      <div key={it.rowKey} className="space-y-1">
                        <div className="text-[10.5px] font-bold text-amber-800">
                          {it.name} {it.targetNumber ? `(${it.targetNumber})` : ''}
                        </div>
                        <input
                          type="text"
                          value={it.tokenNumber || ''}
                          onChange={(e) => updateCartTokenNo(it.rowKey, e.target.value)}
                          placeholder="Masukkan 20 digit No. Token PLN"
                          className="w-full h-10 px-3 bg-white border border-amber-400 rounded-lg font-num font-black text-sm tracking-wider text-slate-900 placeholder:font-medium placeholder:tracking-normal focus:outline-none focus:border-amber-600"
                        />
                      </div>
                    ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-slate-600">Diskon (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={discount || ''}
                    onChange={(e) => setDiscount(Math.max(0, Number(e.target.value || 0)))}
                    placeholder="0"
                    className="w-full h-9 mt-1 px-3 border rounded-xl font-num"
                  />
                </div>
                {payMethod === 'tunai' && (
                  <div>
                    <label className="font-bold text-slate-600">Uang Diterima (Rp)</label>
                    <input
                      type="number"
                      min={0}
                      value={paidInput}
                      onChange={(e) => setPaidInput(e.target.value)}
                      className="w-full h-9 mt-1 px-3 border border-[#126AB2] rounded-xl font-num font-bold"
                    />
                  </div>
                )}
              </div>

              {payMethod === 'tunai' && (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'Uang Pas', val: cartDetails.grandTotal },
                      { label: '50.000', val: 50000 },
                      { label: '100.000', val: 100000 },
                      { label: '200.000', val: 200000 },
                    ].map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        onClick={() => setPaidInput(String(q.val))}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-[#0A3472] font-bold font-num"
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex justify-between items-center p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <span className="font-bold text-emerald-800">Kembalian</span>
                    <span className="text-lg font-black text-emerald-700 font-num">{formatRupiah(changeAmount)}</span>
                  </div>
                </>
              )}

              {payMethod === 'piutang' && (
                <div className="space-y-2 p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="font-bold text-amber-800">Data Pelanggan Wajib (Masuk Hutang Pelanggan)</div>
                  <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nama pelanggan *" className="w-full h-9 px-3 bg-white border rounded-lg" />
                  <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="No WhatsApp" className="w-full h-9 px-3 bg-white border rounded-lg font-num" />
                </div>
              )}

              <button
                type="button"
                disabled={checkingOut}
                onClick={() => void handleCheckout()}
                className="w-full h-11 rounded-xl bg-[#11A33B] hover:bg-[#0D8A32] text-white font-black text-sm disabled:opacity-50"
              >
                {checkingOut ? 'Memproses...' : 'Selesaikan & Cetak Struk'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL: TAMBAH / EDIT BARANG KONTER ===== */}
      {prodModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-3.5 bg-[#0A3472] text-white flex items-center justify-between">
              <span className="text-sm font-extrabold">{editingProd ? 'Edit Barang Konter' : 'Tambah Barang Konter'}</span>
              <button type="button" onClick={() => setProdModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              {prodError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-bold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{prodError}</span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div><label className="font-bold text-slate-600">SKU *</label><input value={prodForm.sku} onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })} className="w-full h-9 mt-1 px-3 border rounded-lg font-num" /></div>
                <div><label className="font-bold text-slate-600">Barcode</label><input value={prodForm.barcode} onChange={(e) => setProdForm({ ...prodForm, barcode: e.target.value })} className="w-full h-9 mt-1 px-3 border rounded-lg font-num" /></div>
              </div>
              <div><label className="font-bold text-slate-600">Nama Barang *</label><input value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} className="w-full h-9 mt-1 px-3 border rounded-lg" /></div>
              <div className="grid grid-cols-3 gap-3">
                <div><label className="font-bold text-slate-600">Modal *</label><input type="number" min={0} value={prodForm.costPrice} onChange={(e) => setProdForm({ ...prodForm, costPrice: e.target.value })} className="w-full h-9 mt-1 px-3 border rounded-lg font-num" /></div>
                <div><label className="font-bold text-slate-600">Ecer *</label><input type="number" min={0} value={prodForm.sellPrice} onChange={(e) => setProdForm({ ...prodForm, sellPrice: e.target.value })} className="w-full h-9 mt-1 px-3 border rounded-lg font-num" /></div>
                <div><label className="font-bold text-slate-600">Satuan</label><input value={prodForm.unitName} onChange={(e) => setProdForm({ ...prodForm, unitName: e.target.value })} className="w-full h-9 mt-1 px-3 border rounded-lg" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="font-bold text-slate-600">Stok *</label><input type="number" min={0} value={prodForm.stock} onChange={(e) => setProdForm({ ...prodForm, stock: e.target.value })} className="w-full h-9 mt-1 px-3 border rounded-lg font-num" /></div>
                <div><label className="font-bold text-slate-600">Stok Min</label><input type="number" min={0} value={prodForm.minStock} onChange={(e) => setProdForm({ ...prodForm, minStock: e.target.value })} className="w-full h-9 mt-1 px-3 border rounded-lg font-num" /></div>
              </div>
              <div className="border-t pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-[#0A3472]">Harga Grosir Bertingkat</span>
                  <button type="button" onClick={() => setTiers((p) => [...p, { minQty: '', price: '' }])} className="px-2 py-1 rounded bg-blue-50 text-[#126AB2] font-bold">+ Tier</button>
                </div>
                {tiers.map((t, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2 items-center">
                    <input type="number" placeholder="Min qty" value={t.minQty} onChange={(e) => setTiers((p) => p.map((x, idx) => (idx === i ? { ...x, minQty: e.target.value } : x)))} className="col-span-5 h-8 px-2 border rounded-lg font-num" />
                    <input type="number" placeholder="Harga grosir" value={t.price} onChange={(e) => setTiers((p) => p.map((x, idx) => (idx === i ? { ...x, price: e.target.value } : x)))} className="col-span-6 h-8 px-2 border rounded-lg font-num" />
                    <button type="button" onClick={() => setTiers((p) => p.filter((_, idx) => idx !== i))} className="col-span-1 text-red-500 flex justify-center"><X className="w-4 h-4" /></button>
                  </div>
                ))}
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t flex justify-end gap-2">
              <button type="button" onClick={() => setProdModalOpen(false)} className="px-4 py-2 rounded-lg border text-xs font-bold">Batal</button>
              <button type="button" disabled={savingProd} onClick={() => void handleSaveProduct()} className="px-4 py-2 rounded-lg bg-[#126AB2] text-white text-xs font-bold disabled:opacity-50">{savingProd ? 'Menyimpan...' : 'Simpan'}</button>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL: DELETE CONFIRMATIONS ===== */}
      {confirmDeleteProd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-xl">
            <div className="text-sm font-extrabold">Hapus Barang Konter?</div>
            <p className="text-xs text-slate-600">Barang <b>{confirmDeleteProd.title}</b> akan dihapus.</p>
            <div className="flex justify-end gap-2">
              <button type="button" disabled={deletingBusy} onClick={() => setConfirmDeleteProd(null)} className="px-3 py-1.5 rounded-lg border text-xs font-bold">Batal</button>
              <button type="button" disabled={deletingBusy} onClick={() => void handleDeleteProduct()} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold">{deletingBusy ? 'Menghapus...' : 'Hapus'}</button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteSale && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-xl">
            <div className="text-sm font-extrabold">Hapus Transaksi POS?</div>
            <p className="text-xs text-slate-600">Nota <b>{confirmDeleteSale.rec.code}</b> akan dihapus &amp; stok dikembalikan otomatis.</p>
            <div className="flex justify-end gap-2">
              <button type="button" disabled={deletingBusy} onClick={() => setConfirmDeleteSale(null)} className="px-3 py-1.5 rounded-lg border text-xs font-bold">Batal</button>
              <button type="button" disabled={deletingBusy} onClick={() => void handleDeleteSale()} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold">{deletingBusy ? 'Menghapus...' : 'Hapus'}</button>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL: CETAK STRUK THERMAL ===== */}
      {activeReceipt && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-4 py-3 bg-[#0A3472] text-white flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase">Struk Thermal ({activeReceipt.paperSize})</span>
              <button type="button" onClick={() => setActiveReceipt(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 bg-slate-100">
              <div ref={receiptRef}><ThermalReceiptPreview data={activeReceipt} /></div>
              {btStatus && <div className="mt-3 p-2.5 rounded-lg bg-blue-50 border text-[11px]">{btStatus}</div>}
            </div>
            <div className="p-4 flex justify-end gap-2 border-t">
              <button
                type="button"
                onClick={async () => {
                  const res = await printThermalBluetooth(activeReceipt);
                  setBtStatus(res.msg);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#126AB2] text-white text-xs font-bold"
              >
                <Bluetooth className="w-3.5 h-3.5" /> Bluetooth
              </button>
              <button type="button" onClick={() => printThermalUsbBrowser(receiptRef.current, activeReceipt)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#EC248C] text-white text-xs font-bold">
                <Printer className="w-3.5 h-3.5" /> USB / Browser
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
