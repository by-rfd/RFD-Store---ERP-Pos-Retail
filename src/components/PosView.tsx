import {
  Barcode,
  Banknote,
  Bell,
  Calculator,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  FileText,
  Gift,
  Globe,
  Info,
  Landmark,
  List,
  LogOut,
  Maximize2,
  Minimize2,
  Monitor,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  Smartphone,
  Tag,
  Trash2,
  UserCheck,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  broadcastCustomerDisplayState,
  CUSTOMER_DISPLAY_CHANNEL,
  DEFAULT_CUSTOMER_DISPLAY_CONFIG,
  pushLiveCustomerDisplayToFirestore,
  type CustomerDisplayConfig,
  type CustomerDisplayLiveState,
} from '../lib/customerDisplayConfig';
import {
  findMatchingMemberAccount,
  normalizePhone,
  parseCustomerAccount,
} from '../lib/customerAccountUtils';
import { evaluateCartPromos, parsePromoRules, roundToStep } from '../lib/erpUpgradeHelpers';
import { formatDateTime, formatNumber, formatRupiah, generateInvoiceNo, todayDateInput } from '../lib/format';
import {
  isPointCollectionActive,
  isPointRedeemActive,
  type PointSettingsConfig,
} from '../lib/pointAndGeneralConfig';
import { useStoreLogo } from '../lib/StoreLogoContext';
import { parseWebsiteOrderPayload } from '../lib/websiteOrderUtils';
import type {
  Branch,
  CashAccount,
  CashierShift,
  Category,
  Customer,
  HeldCart,
  ModuleKey,
  ModuleRecord,
  NavSection,
  Product,
  Sale,
  SaleItem,
  SalesRep,
  StoreProfile,
} from '../types';
import { CustomerDisplayScreen } from './CustomerDisplayScreen';

interface PosViewProps {
  uid?: string;
  store: StoreProfile;
  products: Product[];
  categories: Category[];
  customers: Customer[];
  salesReps: SalesRep[];
  branches: Branch[];
  activeBranchId: string;
  cashierName: string;
  activeShift?: CashierShift;
  cashAccounts?: CashAccount[];
  moduleRecords?: ModuleRecord[];
  displayConfig?: CustomerDisplayConfig;
  pointSettings?: PointSettingsConfig;
  isFullKasir?: boolean;
  onToggleFullKasir?: () => void;
  onOpenDisplaySettings?: () => void;
  onNavigate?: (section: NavSection) => void;
  lastSale?: Sale | null;
  onReprintLastSale?: (sale: Sale) => void;
  onlineOrders?: ModuleRecord[];
  customerAccounts?: ModuleRecord[];
  preloadedOnlineOrder?: ModuleRecord | null;
  onClearPreloadedOrder?: () => void;
  onUpdateOnlineOrderStatus?: (order: ModuleRecord, status: string) => Promise<void>;
  onVerifyOnlineOrderPayment?: (order: ModuleRecord, decision: 'acc' | 'tolak', reason?: string) => Promise<void>;
  onSendEReceipt?: (sale: Sale, targetCustomer?: Customer, targetAccountId?: string) => Promise<void>;
  onLogModuleRecord?: (data: {
    module: ModuleKey;
    code: string;
    title: string;
    partnerName?: string;
    status: string;
    amount: number;
    secondaryAmount?: number;
    date: string;
    note?: string;
    payloadJson?: string;
  }) => Promise<void>;
  onQuickAddCustomer?: (payload: {
    code: string;
    name: string;
    phone: string;
    memberType: 'umum' | 'member' | 'grosir';
    discountPercent: number;
  }) => Promise<void>;
  onCheckout: (params: {
    sale: Omit<Sale, 'id' | 'ownerId'>;
    customer?: Customer;
  }) => Promise<Sale>;
  onReceiptReady: (sale: Sale) => void;
}

type PosPaymentMethod = 'tunai' | 'debit' | 'qris' | 'transfer' | 'ewallet' | 'piutang';

export function PosView({
  uid,
  store,
  products = [],
  categories = [],
  customers = [],
  salesReps = [],
  branches = [],
  activeBranchId,
  cashierName,
  activeShift,
  cashAccounts = [],
  moduleRecords = [],
  displayConfig = DEFAULT_CUSTOMER_DISPLAY_CONFIG,
  pointSettings,
  isFullKasir = false,
  onToggleFullKasir,
  onOpenDisplaySettings,
  onNavigate,
  lastSale,
  onReprintLastSale,
  onlineOrders = [],
  customerAccounts = [],
  preloadedOnlineOrder,
  onClearPreloadedOrder,
  onUpdateOnlineOrderStatus,
  onVerifyOnlineOrderPayment,
  onSendEReceipt,
  onLogModuleRecord,
  onQuickAddCustomer,
  onCheckout,
  onReceiptReady,
}: PosViewProps) {
  const storeLogo = useStoreLogo();
  const [search, setSearch] = useState('');
  const [quickQty, setQuickQty] = useState<string>('1');
  const [quickCode, setQuickCode] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [selectedCartIdx, setSelectedCartIdx] = useState<number>(-1);
  const [customerId, setCustomerId] = useState<string>(() => {
    const umum = customers.find(
      (c) =>
        c.code.toUpperCase() === 'PLG-000' ||
        c.name.toUpperCase().startsWith('PELANGGAN UMUM') ||
        c.memberType === 'umum',
    );
    return umum?.id || '';
  });
  const [memberLookupQ, setMemberLookupQ] = useState('');
  const [salesRepId, setSalesRepId] = useState<string>('');
  const [selectedBranchId, setSelectedBranchId] = useState<string>(activeBranchId || branches[0]?.id || 'pusat');
  const [voucherCode, setVoucherCode] = useState('');
  const [taxMode, setTaxMode] = useState<'include' | 'exclude' | 'non'>(store?.taxEnabled ? 'exclude' : 'non');
  const [discountMode, setDiscountMode] = useState<'rp' | 'pct'>('rp');
  const [discountVal, setDiscountVal] = useState<string>('0');
  const [extraFee, setExtraFee] = useState<string>('0');
  const [roundingDiff, setRoundingDiff] = useState<string>('0');
  const [pointsToRedeem, setPointsToRedeem] = useState<number>(0);
  const [summaryTab, setSummaryTab] = useState<'rincian' | 'potongan'>('rincian');
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>('tunai');
  const [paidInput, setPaidInput] = useState<string>('');
  const [dueDate, setDueDate] = useState(todayDateInput());
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'err' | 'ok'; msg: string } | null>(null);
  const [heldCarts, setHeldCarts] = useState<HeldCart[]>([]);
  const [completedDisplaySnapshot, setCompletedDisplaySnapshot] = useState<CustomerDisplayLiveState | null>(null);
  const [activeOnlineOrder, setActiveOnlineOrder] = useState<ModuleRecord | null>(null);
  const [sendEReceiptOnPay, setSendEReceiptOnPay] = useState(true);

  // Modals
  const [showHeld, setShowHeld] = useState(false);
  const [showOnlineOrdersModal, setShowOnlineOrdersModal] = useState(false);
  const [proofPreviewOrder, setProofPreviewOrder] = useState<ModuleRecord | null>(null);
  const [rejectReasonDraft, setRejectReasonDraft] = useState('');
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showCustomerDisplay, setShowCustomerDisplay] = useState(false);
  const [showPointsModal, setShowPointsModal] = useState(false);
  const [showItemCatalogModal, setShowItemCatalogModal] = useState(false);
  const [showCustomerSearchModal, setShowCustomerSearchModal] = useState(false);
  const [customerSearchQ, setCustomerSearchQ] = useState('');
  const [showQuickAddCustModal, setShowQuickAddCustModal] = useState(false);
  const [newCustForm, setNewCustForm] = useState({
    name: '',
    phone: '',
    memberType: 'member' as 'umum' | 'member' | 'grosir',
    discountPercent: 2,
  });
  const [showPriceInfoModal, setShowPriceInfoModal] = useState(false);
  const [showSerialModal, setShowSerialModal] = useState(false);
  const [serialNoteDraft, setSerialNoteDraft] = useState('');
  const [showPriceCheckModal, setShowPriceCheckModal] = useState(false);
  const [priceCheckQuery, setPriceCheckQuery] = useState('');
  const [showCashDrawerModal, setShowCashDrawerModal] = useState(false);
  const [splitMode, setSplitMode] = useState(false);
  const [splitAmounts, setSplitAmounts] = useState({
    tunai: 0,
    debit: 0,
    qris: 0,
    transfer: 0,
    ewallet: 0,
    deposit: 0,
    piutang: 0,
    bankRef: '',
  });

  const [liveClock, setLiveClock] = useState(() => new Date());
  const [previewTxNo, setPreviewTxNo] = useState(
    () => `#RFD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-0042`,
  );
  const searchRef = useRef<HTMLInputElement>(null);
  const quickCodeRef = useRef<HTMLInputElement>(null);
  const memberLookupRef = useRef<HTMLInputElement>(null);
  const didInitUmumRef = useRef(false);

  const pendingOnlineOrders = useMemo(
    () => onlineOrders.filter((o) => o.status === 'baru' || o.status === 'menunggu' || o.status === 'diproses'),
    [onlineOrders],
  );
  const newOnlineOrdersCount = useMemo(
    () => onlineOrders.filter((o) => o.status === 'baru' || o.status === 'menunggu').length,
    [onlineOrders],
  );

  const loadOnlineOrderIntoCart = (order: ModuleRecord) => {
    const parsed = parseWebsiteOrderPayload(order);
    const itemsList = parsed?.items || [];
    const nextCart: SaleItem[] = itemsList.map((it) => {
      const prod = products.find((p) => p.id === it.productId || p.name.toLowerCase() === it.name.toLowerCase());
      const qty = Math.max(1, Number(it.qty) || 1);
      const unitPrice = Number(it.unitPrice) || prod?.sellPrice || 0;
      return {
        productId: prod?.id || it.productId,
        sku: prod?.sku || 'WEB',
        name: prod?.name || it.name,
        unitName: prod?.unitName || it.unitName || 'pcs',
        conversion: 1,
        qty,
        baseQty: qty,
        unitPrice,
        costPrice: prod?.purchasePrice || 0,
        discount: 0,
        subtotal: unitPrice * qty,
        isWholesale: false,
        isService: !!prod?.isService,
      };
    });

    if (nextCart.length === 0) {
      setFeedback({ type: 'err', msg: `Pesanan ${order.code} tidak memiliki daftar item yang dapat dimuat.` });
      return;
    }

    setCompletedDisplaySnapshot(null);
    setCart(nextCart);
    setSelectedCartIdx(0);
    setActiveOnlineOrder(order);

    const payMethod = parsed?.paymentMethod;
    if (payMethod === 'qris') setPaymentMethod('qris');
    else if (payMethod === 'transfer') setPaymentMethod('transfer');
    else setPaymentMethod('tunai');

    const isPaid = parsed?.paymentStatus === 'dibayar';
    const shippingFee = parsed?.shippingFee || 0;
    const disc = parsed?.discount || 0;
    setExtraFee(String(shippingFee));
    setDiscountMode('rp');
    setDiscountVal(String(disc));
    if (isPaid) {
      setPaidInput(String(order.amount));
    } else {
      setPaidInput('');
    }
    setNote(
      `[Web Order ${order.code}] ${order.partnerName || ''}${isPaid ? ` · LUNAS (${payMethod?.toUpperCase()})` : ''}`.trim(),
    );
    setShowOnlineOrdersModal(false);
    setFeedback({
      type: 'ok',
      msg: `Pesanan Web ${order.code} (${order.partnerName || 'Pembeli'}) dimuat ke kasir${isPaid ? ' — Pembayaran sudah LUNAS.' : '.'}`,
    });

    if (order.status === 'baru' && onUpdateOnlineOrderStatus) {
      void onUpdateOnlineOrderStatus(order, 'diproses');
    }
  };

  useEffect(() => {
    if (!preloadedOnlineOrder) return;
    loadOnlineOrderIntoCart(preloadedOnlineOrder);
    onClearPreloadedOrder?.();
  });

  useEffect(() => {
    const t = window.setInterval(() => setLiveClock(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const defaultUmumCustomer = useMemo(
    () =>
      customers.find(
        (c) =>
          c.code.toUpperCase() === 'PLG-000' ||
          c.name.toUpperCase().startsWith('PELANGGAN UMUM') ||
          c.memberType === 'umum',
      ),
    [customers],
  );

  const sortedCustomers = useMemo(() => {
    if (!defaultUmumCustomer) return customers;
    return [defaultUmumCustomer, ...customers.filter((c) => c.id !== defaultUmumCustomer.id)];
  }, [customers, defaultUmumCustomer]);

  useEffect(() => {
    if (didInitUmumRef.current) return;
    if (customers.length === 0) return;
    didInitUmumRef.current = true;
    if (!customerId && defaultUmumCustomer) {
      setCustomerId(defaultUmumCustomer.id);
    }
  }, [customerId, customers.length, defaultUmumCustomer]);

  useEffect(() => {
    setPointsToRedeem(0);
  }, [customerId]);

  const parsedMemberAccounts = useMemo(
    () =>
      customerAccounts
        .map((rec) => ({ rec, acc: parseCustomerAccount(rec) }))
        .filter((x): x is { rec: ModuleRecord; acc: NonNullable<typeof x.acc> } => x.acc !== null),
    [customerAccounts],
  );

  const customerMatchesQuery = (c: Customer, rawQuery: string) => {
    const q = rawQuery.trim().toLowerCase();
    if (!q) return true;
    const qPhone = normalizePhone(rawQuery);
    const cPhone = normalizePhone(c.phone);
    if (
      c.name.toLowerCase().includes(q) ||
      c.code.toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q) ||
      (qPhone.length >= 4 && cPhone.includes(qPhone))
    ) {
      return true;
    }
    const linked = parsedMemberAccounts.find(
      ({ acc }) =>
        (acc.customerId && acc.customerId === c.id) ||
        (acc.customerCode && acc.customerCode.toUpperCase() === c.code.toUpperCase()) ||
        (cPhone && normalizePhone(acc.phone) === cPhone),
    );
    if (linked) {
      return (
        linked.rec.code.toLowerCase().includes(q) ||
        linked.acc.name.toLowerCase().includes(q) ||
        normalizePhone(linked.acc.phone).includes(qPhone || q)
      );
    }
    return false;
  };

  const findCustomerByScanOrPhone = (rawQuery: string): Customer | undefined => {
    const q = rawQuery.trim().toLowerCase();
    if (!q) return undefined;
    const qPhone = normalizePhone(rawQuery);

    // 1. Exact customer code / barcode
    const exactCode = customers.find((c) => c.code.trim().toLowerCase() === q);
    if (exactCode) return exactCode;

    // 2. Exact member account code / barcode (AKN-...) or phone
    const exactEntry = parsedMemberAccounts.find(
      ({ rec, acc }) =>
        rec.code.trim().toLowerCase() === q ||
        (acc.customerCode && acc.customerCode.trim().toLowerCase() === q) ||
        (qPhone.length >= 6 && normalizePhone(acc.phone) === qPhone),
    );
    if (exactEntry) {
      const { acc: exactAcc } = exactEntry;
      const linked =
        customers.find((c) => exactAcc.customerId && c.id === exactAcc.customerId) ||
        customers.find(
          (c) => exactAcc.customerCode && c.code.toUpperCase() === exactAcc.customerCode.toUpperCase(),
        ) ||
        customers.find((c) => normalizePhone(c.phone) === normalizePhone(exactAcc.phone));
      if (linked) return linked;
    }

    // 3. Exact normalized phone on customer record
    if (qPhone.length >= 6) {
      const exactPhone = customers.find((c) => normalizePhone(c.phone) === qPhone);
      if (exactPhone) return exactPhone;
    }

    // 4. Fallback partial match (prefer named members)
    const filtered = sortedCustomers.filter((c) => customerMatchesQuery(c, rawQuery));
    return (
      filtered.find(
        (c) =>
          c.memberType !== 'umum' &&
          c.code.toUpperCase() !== 'PLG-000' &&
          !c.name.toUpperCase().startsWith('PELANGGAN UMUM'),
      ) || filtered[0]
    );
  };

  const handleMemberLookupSubmit = () => {
    const q = memberLookupQ.trim();
    if (!q) return;
    if (q.toLowerCase() === 'umum' || q.toLowerCase() === 'non-member' || q === '0') {
      setCustomerId(defaultUmumCustomer?.id || '');
      setMemberLookupQ('');
      setFeedback({ type: 'ok', msg: 'Pelanggan diset ke UMUM / Non-Member.' });
      return;
    }
    const matched = findCustomerByScanOrPhone(q);
    if (!matched) {
      setFeedback({ type: 'err', msg: `Member dengan barcode / no. HP "${q}" tidak ditemukan.` });
      return;
    }
    setCustomerId(matched.id);
    setMemberLookupQ('');
    setFeedback({
      type: 'ok',
      msg: `Pelanggan dipilih: ${matched.name} (${formatNumber(matched.points)} pt).`,
    });
  };

  const selectedCustomer = customers.find((c) => c.id === customerId);
  const selectedSalesRep = salesReps.find((sr) => sr.id === salesRepId);
  const activeBranch =
    branches.find((b) => b.id === selectedBranchId) ||
    branches.find((b) => b.id === activeBranchId) ||
    branches[0] || { id: 'pusat', name: 'PUSAT', code: 'UTM' };

  const isNamedMember = Boolean(
    selectedCustomer &&
      selectedCustomer.memberType !== 'umum' &&
      selectedCustomer.code.toUpperCase() !== 'PLG-000' &&
      !selectedCustomer.name.toUpperCase().startsWith('PELANGGAN UMUM'),
  );

  const activeProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (p.status !== 'aktif') return false;
      if (catFilter !== 'all' && p.categoryId !== catFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.multiUnits || []).some((m) => (m.barcode || '').toLowerCase().includes(q))
      );
    });
  }, [products, search, catFilter]);

  const computeItemPrice = (prod: Product, unitName: string, conversion: number, qty: number) => {
    if (conversion > 1) {
      const mu = (prod.multiUnits || []).find((m) => m.unitName === unitName);
      if (mu) return { price: mu.sellPrice, isWholesale: true };
    }
    if (prod.wholesalePrice && prod.wholesalePrice > 0 && prod.wholesaleMinQty && qty >= prod.wholesaleMinQty) {
      return { price: prod.wholesalePrice, isWholesale: true };
    }
    return { price: prod.sellPrice, isWholesale: false };
  };

  const addProductToCart = (
    prod: Product,
    addQty = 1,
    forcedUnit?: { unitName: string; conversion: number; price: number },
  ) => {
    setFeedback(null);
    setCompletedDisplaySnapshot(null);
    const qtyToAdd = Math.max(1, addQty);
    const unitName = forcedUnit?.unitName || prod.unitName;
    const conversion = forcedUnit?.conversion || 1;
    setCart((prev) => {
      const idx = prev.findIndex((it) => it.productId === prod.id && it.unitName === unitName);
      if (idx >= 0) {
        const copy = [...prev];
        const nextQty = copy[idx].qty + qtyToAdd;
        const { price, isWholesale } = computeItemPrice(prod, unitName, conversion, nextQty);
        const subtotal = Math.max(0, nextQty * price - copy[idx].discount);
        copy[idx] = {
          ...copy[idx],
          qty: nextQty,
          baseQty: nextQty * conversion,
          unitPrice: price,
          subtotal,
          isWholesale,
        };
        setSelectedCartIdx(idx);
        return copy;
      }
      const { price, isWholesale } = forcedUnit
        ? { price: forcedUnit.price, isWholesale: true }
        : computeItemPrice(prod, unitName, conversion, qtyToAdd);
      const nextCart = [
        ...prev,
        {
          productId: prod.id,
          sku: prod.sku,
          name: prod.name,
          unitName,
          conversion,
          qty: qtyToAdd,
          baseQty: qtyToAdd * conversion,
          unitPrice: price,
          costPrice: prod.purchasePrice * conversion,
          discount: 0,
          subtotal: price * qtyToAdd,
          isWholesale,
          isService: !!prod.isService,
        },
      ];
      setSelectedCartIdx(nextCart.length - 1);
      return nextCart;
    });
  };

  const addByCodeOrQuery = (rawQuery: string, qtyCount = 1) => {
    const code = rawQuery.trim().toLowerCase();
    if (!code) return false;
    for (const prod of products) {
      if (prod.status !== 'aktif') continue;
      if ((prod.barcode || '').toLowerCase() === code || prod.sku.toLowerCase() === code) {
        addProductToCart(prod, qtyCount);
        return true;
      }
      const matchedUnit = (prod.multiUnits || []).find((m) => (m.barcode || '').toLowerCase() === code);
      if (matchedUnit) {
        addProductToCart(prod, qtyCount, {
          unitName: matchedUnit.unitName,
          conversion: matchedUnit.conversion,
          price: matchedUnit.sellPrice,
        });
        return true;
      }
    }
    const partial = products.filter(
      (p) =>
        p.status === 'aktif' &&
        (p.name.toLowerCase().includes(code) ||
          p.sku.toLowerCase().includes(code) ||
          (p.barcode || '').toLowerCase().includes(code)),
    );
    if (partial.length === 1) {
      addProductToCart(partial[0], qtyCount);
      return true;
    }
    return false;
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const qty = Math.max(1, Number(quickQty) || 1);
    if (addByCodeOrQuery(search, qty)) {
      setSearch('');
      setQuickQty('1');
    } else if (activeProducts.length > 0) {
      addProductToCart(activeProducts[0], qty);
      setSearch('');
      setQuickQty('1');
    }
  };

  const handleQuickAddSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const qty = Math.max(1, Number(quickQty) || 1);
    const query = quickCode.trim() || search.trim();
    if (!query) {
      setShowItemCatalogModal(true);
      return;
    }
    if (addByCodeOrQuery(query, qty)) {
      setQuickCode('');
      setSearch('');
      setQuickQty('1');
    } else {
      setFeedback({ type: 'err', msg: `Kode/Nama barang "${query}" tidak ditemukan.` });
    }
  };

  const updateCartQty = (idx: number, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((_, i) => i !== idx));
      setSelectedCartIdx(-1);
      return;
    }
    setCart((prev) => {
      const copy = [...prev];
      const item = copy[idx];
      const prod = products.find((p) => p.id === item.productId);
      const { price, isWholesale } = prod
        ? computeItemPrice(prod, item.unitName, item.conversion, nextQty)
        : { price: item.unitPrice, isWholesale: item.isWholesale };
      copy[idx] = {
        ...item,
        qty: nextQty,
        baseQty: nextQty * item.conversion,
        unitPrice: price,
        subtotal: Math.max(0, nextQty * price - item.discount),
        isWholesale,
      };
      return copy;
    });
  };

  const updateCartUnit = (idx: number, newUnitName: string) => {
    setCart((prev) => {
      const copy = [...prev];
      const item = copy[idx];
      const prod = products.find((p) => p.id === item.productId);
      if (!prod) return prev;
      let conversion = 1;
      let price = prod.sellPrice;
      if (newUnitName !== prod.unitName) {
        const mu = (prod.multiUnits || []).find((m) => m.unitName === newUnitName);
        if (mu) {
          conversion = mu.conversion;
          price = mu.sellPrice;
        }
      }
      copy[idx] = {
        ...item,
        unitName: newUnitName,
        conversion,
        unitPrice: price,
        baseQty: item.qty * conversion,
        subtotal: Math.max(0, item.qty * price - item.discount),
      };
      return copy;
    });
  };

  const updateCartDiscountPct = (idx: number, pct: number) => {
    setCart((prev) => {
      const copy = [...prev];
      const item = copy[idx];
      const safePct = Math.max(0, Math.min(100, pct));
      const discRp = Math.round((item.qty * item.unitPrice * safePct) / 100);
      const subtotal = Math.max(0, item.qty * item.unitPrice - discRp);
      copy[idx] = { ...item, discount: discRp, subtotal };
      return copy;
    });
  };

  const pointRedeemValue = Math.max(
    1,
    Number(
      pointSettings && pointSettings.mode !== 'none'
        ? pointSettings.pointExchangeValue
        : displayConfig?.pointRedeemValue,
    ) || 100,
  );

  const promoRules = useMemo(() => parsePromoRules(moduleRecords), [moduleRecords]);
  const promoEval = useMemo(
    () => evaluateCartPromos(cart, products, promoRules, selectedCustomer),
    [cart, products, promoRules, selectedCustomer],
  );

  const totals = useMemo(() => {
    const subtotal = cart.reduce((a, b) => a + b.subtotal, 0);
    const itemDiscTotal = cart.reduce((a, b) => a + (b.discount || 0), 0);

    const memberDiscountPercent = selectedCustomer?.discountPercent || 0;
    const memberDisc = memberDiscountPercent > 0 ? Math.round((subtotal * memberDiscountPercent) / 100) : 0;

    let generalDisc = Number(discountVal) || 0;
    if (discountMode === 'pct') {
      generalDisc = Math.round((subtotal * generalDisc) / 100);
    }
    const voucherDisc = voucherCode.trim().toUpperCase().startsWith('RFD') ? Math.round(subtotal * 0.05) : 0;
    const promoDisc = promoEval.autoDiscountTotal || 0;

    const beforePoints = Math.max(0, subtotal - memberDisc - generalDisc - voucherDisc - promoDisc);
    const maxPtsAllowed = selectedCustomer
      ? Math.min(
          selectedCustomer.points,
          Math.floor(beforePoints / pointRedeemValue) + (beforePoints % pointRedeemValue > 0 ? 1 : 0),
        )
      : 0;
    const effectivePointsUsed = selectedCustomer
      ? Math.max(0, Math.min(pointsToRedeem, selectedCustomer.points, maxPtsAllowed))
      : 0;
    const pointsDisc = Math.min(beforePoints, effectivePointsUsed * pointRedeemValue);

    const discountTotal = itemDiscTotal + memberDisc + generalDisc + voucherDisc + promoDisc + pointsDisc;
    const afterDisc = Math.max(0, subtotal - memberDisc - generalDisc - voucherDisc - promoDisc - pointsDisc);
    const taxRate = store?.taxRate || 11;
    const taxAmount =
      taxMode === 'exclude'
        ? Math.round((afterDisc * taxRate) / 100)
        : taxMode === 'include'
          ? Math.round(afterDisc - afterDisc / (1 + taxRate / 100))
          : 0;
    const biayaLainNum = Math.max(0, Number(extraFee) || 0);
    const roundingNum = Number(roundingDiff) || 0;

    const baseGrand = taxMode === 'exclude' ? afterDisc + taxAmount : afterDisc;
    const grandTotal = Math.max(0, Math.round(baseGrand + biayaLainNum + roundingNum));

    const pointsEarned = (() => {
      if (pointSettings) {
        if (!isPointCollectionActive(pointSettings)) return 0;
        const eligibleCustomer = pointSettings.allowNonMember || isNamedMember;
        const divisor = Math.max(1, Number(pointSettings.amountPerPoint) || store?.pointsPerRupiah || 10000);
        return eligibleCustomer ? Math.floor(grandTotal / divisor) : 0;
      }
      return isNamedMember && (store?.pointsPerRupiah || 0) > 0
        ? Math.floor(grandTotal / store.pointsPerRupiah)
        : 0;
    })();

    return {
      subtotal,
      memberDisc,
      memberDiscountPercent,
      promoDisc,
      generalDisc: generalDisc + voucherDisc + promoDisc,
      pointsDisc,
      effectivePointsUsed,
      maxPtsAllowed,
      discountTotal,
      taxAmount,
      taxRate,
      biayaLainNum,
      roundingNum,
      grandTotal,
      pointsEarned,
    };
  }, [
    cart,
    discountMode,
    discountVal,
    voucherCode,
    promoEval.autoDiscountTotal,
    pointsToRedeem,
    selectedCustomer,
    store,
    taxMode,
    extraFee,
    roundingDiff,
    pointRedeemValue,
    pointSettings,
    isNamedMember,
  ]);

  const splitTotalPaidNonPiutang =
    splitAmounts.tunai +
    splitAmounts.debit +
    splitAmounts.qris +
    splitAmounts.transfer +
    splitAmounts.ewallet +
    splitAmounts.deposit;
  const splitTotalAll = splitTotalPaidNonPiutang + splitAmounts.piutang;
  const paidNum = splitMode ? splitTotalPaidNonPiutang : Number(paidInput) || 0;
  const changeAmount = splitMode
    ? Math.max(0, splitTotalAll - totals.grandTotal)
    : Math.max(0, paidNum - totals.grandTotal);
  const remainingAmount = splitMode
    ? Math.max(0, totals.grandTotal - splitTotalPaidNonPiutang)
    : Math.max(0, totals.grandTotal - paidNum);

  const quickAmounts = useMemo(() => {
    const g = totals.grandTotal;
    const list = [g];
    if (g <= 10000) list.push(10000, 20000, 50000);
    else if (g <= 50000) list.push(50000, 100000, 150000);
    else if (g <= 100000) list.push(100000, 150000, 200000);
    else {
      const round100 = Math.ceil(g / 100000) * 100000;
      list.push(round100, round100 + 50000, round100 + 100000);
    }
    return Array.from(new Set(list)).slice(0, 4).map((val) => ({
      label: formatRupiah(val),
      value: val,
    }));
  }, [totals.grandTotal]);

  const mappedPaymentMethod: CustomerDisplayLiveState['paymentMethod'] =
    paymentMethod === 'debit' ? 'transfer' : paymentMethod;

  // Live Customer Display Payload + Immediate BroadcastChannel & Firestore sync
  const liveDisplayState: CustomerDisplayLiveState = useMemo(() => {
    if (cart.length === 0 && completedDisplaySnapshot) {
      return completedDisplaySnapshot;
    }
    return {
      storeName: store?.name || 'RFD Store',
      invoicePreview: previewTxNo,
      cashierName: cashierName || 'Andi Pratama',
      branchName: activeBranch?.name || 'PUSAT',
      customerName: selectedCustomer
        ? selectedCustomer.name
        : displayConfig?.defaultCustomerLabel || 'Pelanggan Umum',
      customerMemberType: selectedCustomer?.memberType || 'umum',
      customerPoints: selectedCustomer?.points || 0,
      pointsUsed: totals.effectivePointsUsed,
      pointsEarned: totals.pointsEarned,
      paymentMethod: mappedPaymentMethod,
      items: cart.map((c) => ({
        name: c.name,
        qty: c.qty,
        unitName: c.unitName,
        unitPrice: c.unitPrice,
        subtotal: c.subtotal,
        discount: c.discount,
      })),
      subtotal: totals.subtotal,
      memberDiscountAmount: totals.memberDisc,
      memberDiscountPercent: totals.memberDiscountPercent,
      pointsDiscountAmount: totals.pointsDisc,
      generalDiscountAmount: totals.generalDisc,
      discountTotal: totals.discountTotal,
      taxEnabled: taxMode !== 'non',
      taxRate: totals.taxRate,
      taxAmount: totals.taxAmount,
      grandTotal: totals.grandTotal,
      paidAmount:
        paymentMethod === 'tunai' || paymentMethod === 'piutang'
          ? paidNum
          : totals.grandTotal,
      changeAmount: paymentMethod === 'tunai' ? changeAmount : 0,
      isCompleted: false,
      updatedAt: Date.now(),
    };
  }, [
    cart,
    completedDisplaySnapshot,
    store,
    previewTxNo,
    cashierName,
    activeBranch?.name,
    selectedCustomer,
    displayConfig?.defaultCustomerLabel,
    totals,
    mappedPaymentMethod,
    paymentMethod,
    taxMode,
    paidNum,
    changeAmount,
  ]);

  // Sync on every change + reply to REQUEST_SYNC from standalone display window
  useEffect(() => {
    broadcastCustomerDisplayState(liveDisplayState, displayConfig);
  }, [liveDisplayState, displayConfig]);

  useEffect(() => {
    if (!uid) return;
    const timer = window.setTimeout(() => {
      void pushLiveCustomerDisplayToFirestore(uid, liveDisplayState);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [uid, liveDisplayState]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const bc = new BroadcastChannel(CUSTOMER_DISPLAY_CHANNEL);
    bc.onmessage = (ev: MessageEvent<{ type?: string }>) => {
      if (ev.data?.type === 'REQUEST_SYNC') {
        broadcastCustomerDisplayState(liveDisplayState, displayConfig);
      }
    };
    return () => bc.close();
  }, [liveDisplayState, displayConfig]);

  const handleOpenPayment = () => {
    if (cart.length === 0) {
      setFeedback({ type: 'err', msg: 'Keranjang belanja masih kosong.' });
      return;
    }
    if (!paidInput || Number(paidInput) === 0) {
      setPaidInput(String(totals.grandTotal));
    }
    setShowPaymentModal(true);
  };

  // Keyboard shortcuts matching bottom hint & F-keys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'F5') {
        e.preventDefault();
        if (cart.length > 0) holdCurrentCart();
      } else if (e.key === 'F6') {
        e.preventDefault();
        setShowHeld((v) => !v);
      } else if (e.key === 'F8') {
        e.preventDefault();
        setShowCustomerDisplay((v) => !v);
      } else if (e.key === 'F11') {
        if (cart.length > 0 && showPaymentModal) {
          e.preventDefault();
          void handleSubmit();
        }
      } else if (e.key === 'F12') {
        e.preventDefault();
        if (selectedCartIdx >= 0) updateCartQty(selectedCartIdx, 0);
      } else if (e.key === 'End') {
        if (cart.length > 0) {
          e.preventDefault();
          if (showPaymentModal) {
            void handleSubmit();
          } else {
            handleOpenPayment();
          }
        }
      } else if (e.key === 'Escape') {
        if (showCustomerDisplay) setShowCustomerDisplay(false);
        else if (showOnlineOrdersModal) setShowOnlineOrdersModal(false);
        else if (showPointsModal) setShowPointsModal(false);
        else if (showPaymentModal) setShowPaymentModal(false);
        else if (showItemCatalogModal) setShowItemCatalogModal(false);
        else if (showCustomerSearchModal) setShowCustomerSearchModal(false);
        else if (showQuickAddCustModal) setShowQuickAddCustModal(false);
        else if (showPriceInfoModal) setShowPriceInfoModal(false);
        else if (showSerialModal) setShowSerialModal(false);
        else if (showHeld) setShowHeld(false);
        else if (isFullKasir && onToggleFullKasir) onToggleFullKasir();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleSubmit = async (alsoPrint = true) => {
    if (cart.length === 0) {
      setFeedback({ type: 'err', msg: 'Keranjang belanja masih kosong.' });
      return;
    }
    if (!splitMode && paymentMethod === 'tunai' && paidNum < totals.grandTotal) {
      setFeedback({ type: 'err', msg: 'Jumlah bayar tunai kurang dari total belanja.' });
      return;
    }
    if (!splitMode && paymentMethod === 'piutang' && !isNamedMember) {
      setFeedback({ type: 'err', msg: 'Transaksi piutang wajib memilih pelanggan member/terdaftar.' });
      return;
    }
    if (splitMode) {
      if (splitTotalAll < totals.grandTotal) {
        setFeedback({ type: 'err', msg: 'Total pembayaran split kurang dari total belanja.' });
        return;
      }
      if (splitAmounts.piutang > 0 && !isNamedMember) {
        setFeedback({ type: 'err', msg: 'Split bayar dengan porsi Piutang wajib memilih pelanggan member.' });
        return;
      }
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const invoiceNo = generateInvoiceNo('INV');
      const commissionAmount = selectedSalesRep
        ? Math.round((totals.grandTotal * (selectedSalesRep.commissionPercent || 0)) / 100)
        : 0;
      let storeMethod: Sale['paymentMethod'] =
        paymentMethod === 'debit' ? 'transfer' : paymentMethod;
      let splitSummaryNote = '';
      if (splitMode) {
        const parts: string[] = [];
        if (splitAmounts.tunai > 0) parts.push(`Tunai=${formatRupiah(splitAmounts.tunai)}`);
        if (splitAmounts.debit > 0) parts.push(`Debit=${formatRupiah(splitAmounts.debit)}`);
        if (splitAmounts.qris > 0) parts.push(`QRIS=${formatRupiah(splitAmounts.qris)}`);
        if (splitAmounts.transfer > 0) parts.push(`Transfer=${formatRupiah(splitAmounts.transfer)}`);
        if (splitAmounts.ewallet > 0) parts.push(`E-Wallet=${formatRupiah(splitAmounts.ewallet)}`);
        if (splitAmounts.deposit > 0) parts.push(`Deposit=${formatRupiah(splitAmounts.deposit)}`);
        if (splitAmounts.piutang > 0) parts.push(`Piutang=${formatRupiah(splitAmounts.piutang)}`);
        if (splitAmounts.bankRef.trim()) parts.push(`Ref:${splitAmounts.bankRef.trim()}`);
        splitSummaryNote = `[SPLIT: ${parts.join(', ')}]`;
        if (splitAmounts.piutang > 0) storeMethod = 'piutang';
        else if (splitAmounts.qris >= splitAmounts.tunai && splitAmounts.qris > 0) storeMethod = 'qris';
        else if (splitAmounts.transfer + splitAmounts.debit > splitAmounts.tunai) storeMethod = 'transfer';
        else if (splitAmounts.ewallet > splitAmounts.tunai) storeMethod = 'ewallet';
        else storeMethod = 'tunai';
      }

      const finalItems = [...cart];
      promoEval.freeGiftItems.forEach((gift) => {
        if (!finalItems.some((c) => c.productId === gift.productId && c.unitPrice === 0)) {
          finalItems.push(gift);
        }
      });

      const hasPiutang = splitMode ? splitAmounts.piutang > 0 : paymentMethod === 'piutang';
      const saleData: Omit<Sale, 'id' | 'ownerId'> = {
        invoiceNo,
        branchId: activeBranch.id,
        branchName: activeBranch.name,
        cashierName: cashierName || 'Admin',
        customerId: selectedCustomer?.id || '',
        customerName: selectedCustomer ? selectedCustomer.name : 'UMUM/CASH',
        salesRepId: selectedSalesRep?.id || '',
        salesRepName: selectedSalesRep ? selectedSalesRep.name : '',
        commissionAmount,
        soldAt: new Date().toISOString(),
        items: finalItems,
        subtotal: totals.subtotal,
        discountTotal: totals.discountTotal,
        taxAmount: totals.taxAmount,
        grandTotal: totals.grandTotal,
        costTotal: finalItems.reduce((a, b) => a + b.costPrice * b.baseQty, 0),
        paymentMethod: storeMethod,
        paymentStatus: hasPiutang ? 'belum_lunas' : 'lunas',
        paidAmount: splitMode
          ? splitTotalPaidNonPiutang
          : paymentMethod === 'piutang'
            ? paidNum
            : paymentMethod === 'tunai'
              ? paidNum
              : totals.grandTotal,
        remainingAmount: hasPiutang ? remainingAmount : 0,
        dueDate: hasPiutang ? dueDate : undefined,
        changeAmount: splitMode || paymentMethod === 'tunai' ? changeAmount : 0,
        pointsEarned: totals.pointsEarned,
        pointsUsed: totals.effectivePointsUsed,
        note: [
          !splitMode && paymentMethod === 'debit' ? '[Debit/Kartu]' : '',
          splitSummaryNote,
          promoEval.appliedLabels.length > 0 ? `[Promo: ${promoEval.appliedLabels.join('; ')}]` : '',
          note.trim(),
        ]
          .filter(Boolean)
          .join(' '),
      };

      const created = await onCheckout({
        sale: saleData,
        customer: selectedCustomer,
      });

      if (onLogModuleRecord && note.toLowerCase().includes('sn:')) {
        void onLogModuleRecord({
          module: 'serial_number',
          code: created.invoiceNo,
          title: finalItems.map((i) => i.name).join(', ').slice(0, 120),
          partnerName: created.customerName,
          status: 'terjual',
          amount: created.grandTotal,
          date: todayDateInput(),
          note: note.trim(),
        });
      }

      const completedSnap: CustomerDisplayLiveState = {
        storeName: store?.name || 'RFD Store',
        invoicePreview: created.invoiceNo,
        cashierName: cashierName || 'Admin',
        branchName: activeBranch?.name || 'PUSAT',
        customerName: selectedCustomer
          ? selectedCustomer.name
          : displayConfig?.defaultCustomerLabel || 'Pelanggan Umum',
        customerMemberType: selectedCustomer?.memberType || 'umum',
        customerPoints: Math.max(
          0,
          (selectedCustomer?.points || 0) - totals.effectivePointsUsed + totals.pointsEarned,
        ),
        pointsUsed: totals.effectivePointsUsed,
        pointsEarned: totals.pointsEarned,
        paymentMethod: mappedPaymentMethod,
        items: finalItems.map((c) => ({
          name: c.name,
          qty: c.qty,
          unitName: c.unitName,
          unitPrice: c.unitPrice,
          subtotal: c.subtotal,
          discount: c.discount,
        })),
        subtotal: totals.subtotal,
        memberDiscountAmount: totals.memberDisc,
        memberDiscountPercent: totals.memberDiscountPercent,
        pointsDiscountAmount: totals.pointsDisc,
        generalDiscountAmount: totals.generalDisc,
        discountTotal: totals.discountTotal,
        taxEnabled: taxMode !== 'non',
        taxRate: totals.taxRate,
        taxAmount: totals.taxAmount,
        grandTotal: created.grandTotal,
        paidAmount: created.paidAmount,
        changeAmount: created.changeAmount,
        isCompleted: true,
        updatedAt: Date.now(),
      };
      setCompletedDisplaySnapshot(completedSnap);
      broadcastCustomerDisplayState(completedSnap, displayConfig);
      if (uid) {
        void pushLiveCustomerDisplayToFirestore(uid, completedSnap);
      }

      if (alsoPrint) {
        onReceiptReady(created);
      }
      const matchedAcc = findMatchingMemberAccount(customerAccounts, selectedCustomer);
      if (sendEReceiptOnPay && onSendEReceipt && (matchedAcc || (selectedCustomer && selectedCustomer.memberType !== 'umum'))) {
        void onSendEReceipt(created, selectedCustomer, matchedAcc?.id);
      }
      if (activeOnlineOrder && onUpdateOnlineOrderStatus) {
        void onUpdateOnlineOrderStatus(activeOnlineOrder, 'selesai');
        setActiveOnlineOrder(null);
      }
      setCart([]);
      setSelectedCartIdx(-1);
      setNote('');
      setPaidInput('');
      setSplitMode(false);
      setSplitAmounts({ tunai: 0, debit: 0, qris: 0, transfer: 0, ewallet: 0, deposit: 0, piutang: 0, bankRef: '' });
      setDiscountVal('0');
      setExtraFee('0');
      setRoundingDiff('0');
      setVoucherCode('');
      setPointsToRedeem(0);
      setCustomerId(defaultUmumCustomer?.id || '');
      setMemberLookupQ('');
      setShowPaymentModal(false);
      setPreviewTxNo(
        `#RFD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(Math.floor(1000 + Math.random() * 9000))}`,
      );
      setFeedback({ type: 'ok', msg: `Transaksi ${created.invoiceNo} berhasil disimpan!` });
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Gagal memproses transaksi.' });
    } finally {
      setSubmitting(false);
    }
  };

  const holdCurrentCart = () => {
    if (cart.length === 0) return;
    const newHeld: HeldCart = {
      id: Math.random().toString(36).slice(2, 9),
      label: `Antrean #${heldCarts.length + 1} (${selectedCustomer?.name || 'UMUM'})`,
      savedAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      items: cart,
      customerId,
      discountValue: Number(discountVal) || 0,
      discountMode,
      note: note.trim(),
    };
    setHeldCarts((prev) => [...prev, newHeld]);
    setCart([]);
    setSelectedCartIdx(-1);
    setPointsToRedeem(0);
    setCompletedDisplaySnapshot(null);
    setFeedback({ type: 'ok', msg: 'Transaksi ditahan ke daftar Pending.' });
  };

  const restoreHeldCart = (hc: HeldCart) => {
    setCompletedDisplaySnapshot(null);
    setCart(hc.items);
    setCustomerId(hc.customerId);
    setDiscountVal(String(hc.discountValue));
    setDiscountMode(hc.discountMode);
    setNote(hc.note);
    setHeldCarts((prev) => prev.filter((x) => x.id !== hc.id));
    setShowHeld(false);
    setFeedback({ type: 'ok', msg: `Antrean ${hc.label} dipanggil kembali.` });
  };

  const resetTransaction = () => {
    setCompletedDisplaySnapshot(null);
    setCart([]);
    setSelectedCartIdx(-1);
    setDiscountVal('0');
    setExtraFee('0');
    setRoundingDiff('0');
    setVoucherCode('');
    setNote('');
    setPointsToRedeem(0);
    setCustomerId(defaultUmumCustomer?.id || '');
    setMemberLookupQ('');
    setFeedback(null);
    searchRef.current?.focus();
  };

  const selectedCartItem = selectedCartIdx >= 0 ? cart[selectedCartIdx] : cart[0];
  const selectedProdInfo = selectedCartItem
    ? products.find((p) => p.id === selectedCartItem.productId)
    : undefined;

  const formattedTopDate = useMemo(
    () =>
      liveClock.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    [liveClock],
  );
  const formattedTopTime = `${String(liveClock.getHours()).padStart(2, '0')}:${String(
    liveClock.getMinutes(),
  ).padStart(2, '0')}:${String(liveClock.getSeconds()).padStart(2, '0')} WIB`;
  const formattedInputTime = `${String(liveClock.getHours()).padStart(2, '0')}:${String(
    liveClock.getMinutes(),
  ).padStart(2, '0')}:${String(liveClock.getSeconds()).padStart(2, '0')}`;

  const tickerText = useMemo(() => {
    const msgs = (displayConfig?.tickerMessages || []).map((s) => s.trim()).filter(Boolean);
    if (msgs.length === 0) {
      return 'Ket : [Kode Item, PG DN/PG UP] : Detail/Header · [END] : Bayar · [F11] : Simpan · [F12] : Hapus · Selamat Berbelanja di RFD Store!';
    }
    return msgs.join('   •   ');
  }, [displayConfig?.tickerMessages]);

  const paymentMethodList: Array<{
    k: PosPaymentMethod;
    label: string;
    Icon: typeof Banknote;
  }> = [
    { k: 'tunai', label: 'Tunai', Icon: Banknote },
    { k: 'debit', label: 'Debit / Kartu', Icon: CreditCard },
    { k: 'qris', label: 'QRIS', Icon: QrCode },
    { k: 'transfer', label: 'Transfer Bank', Icon: Landmark },
    { k: 'ewallet', label: 'E-Wallet', Icon: Smartphone },
    { k: 'piutang', label: 'Piutang / Tempo', Icon: UserCheck },
  ];

  const activePayMeta =
    paymentMethodList.find((m) => m.k === paymentMethod) || paymentMethodList[0];

  return (
    <div className="flex flex-col h-full min-h-[calc(100vh-58px)] bg-gradient-to-br from-[#E4EFFB] via-[#EEF5FC] to-[#FCEEF6]/60 text-slate-900 select-none text-xs font-sans">
      {isFullKasir && (
        <div className="h-[3px] w-full bg-gradient-to-r from-[#126AB2] via-[#EC248C] to-[#FDD604] shrink-0 no-print" />
      )}
      {/* 1. TOP HEADER BAR WITH LIVE SECONDS CLOCK, DATE & ONLINE ORDER ALERT BUTTON */}
      <div className="bg-white/95 backdrop-blur-xs border-b border-blue-200/80 px-4 lg:px-5 py-2 flex flex-wrap items-center justify-between gap-3 no-print shrink-0 shadow-[0_2px_10px_-6px_rgba(18,106,178,0.2)]">
        <div className="flex flex-wrap items-center gap-3 lg:gap-4 min-w-0">
          {/* Animated Logo RFD Store */}
          <img
            src={storeLogo}
            alt={store?.name || 'RFD Store'}
            className="h-8 lg:h-9 w-auto object-contain rfd-logo-animated shrink-0"
          />

          <div className="hidden md:block h-7 w-px bg-slate-200" />
          <div className="hidden md:block text-[11.5px] font-bold text-[#0D4678]">
            RFD POS 5.0.10.14
          </div>

          <div className="hidden sm:block h-7 w-px bg-slate-200" />
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#126AB2] to-[#0B4575] text-white flex items-center justify-center shrink-0">
              <UserCheck className="w-3.5 h-3.5" />
            </div>
            <div className="leading-tight">
              <div className="text-[10px] text-slate-500">Kasir:</div>
              <div className="font-display font-bold text-slate-900 text-xs">
                {cashierName || 'Andi Pratama'}
              </div>
            </div>
          </div>

          <div className="hidden lg:block h-7 w-px bg-slate-200" />
          <div className="hidden lg:flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#EDF5FC] text-[#126AB2] border border-[#126AB2]/20 flex items-center justify-center shrink-0">
              <FileText className="w-3.5 h-3.5" />
            </div>
            <div className="leading-tight">
              <div className="text-[10px] text-slate-500">No. Transaksi:</div>
              <div className="font-num font-bold text-[#126AB2] text-xs tabular-nums">
                {previewTxNo}
              </div>
            </div>
          </div>

          <div className="hidden sm:block h-7 w-px bg-slate-200" />
          <div className="hidden sm:flex items-center gap-2.5 bg-gradient-to-r from-[#0B4575] to-[#126AB2] text-white px-3 py-1 rounded-xl border border-[#126AB2] shadow-2xs">
            <div className="w-6 h-6 rounded-lg bg-[#FDD604] text-[#0B4575] flex items-center justify-center shrink-0">
              <Calendar className="w-3.5 h-3.5" />
            </div>
            <div className="leading-tight">
              <div className="text-[10px] font-semibold text-blue-100">{formattedTopDate}</div>
              <div className="font-num font-black text-[#FDD604] text-xs tabular-nums tracking-tight">
                {formattedTopTime}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 ml-auto">
          <div className="hidden 2xl:flex flex-col items-end mr-2">
            <span className="font-display font-extrabold italic text-[#126AB2] text-sm leading-none">
              {displayConfig?.promoTagline || 'Belanja Hemat Setiap Hari'}
            </span>
            <span className="h-1 w-28 mt-0.5 rounded-full bg-gradient-to-r from-[#FDD604] via-[#EC248C] to-[#126AB2]" />
          </div>

          <button
            type="button"
            onClick={() => setShowOnlineOrdersModal(true)}
            className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-bold rounded-lg border transition-all whitespace-nowrap ${
              newOnlineOrdersCount > 0
                ? 'bg-gradient-to-r from-[#EC248C] to-[#D01775] text-white border-[#EC248C] shadow-sm animate-pulse'
                : 'bg-pink-50 text-[#EC248C] border-pink-200 hover:bg-pink-100'
            }`}
            title="Lihat & Muat Pesanan Online dari Website Order"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Pesanan Online</span>
            {pendingOnlineOrders.length > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full font-num text-[10px] ${
                  newOnlineOrdersCount > 0 ? 'bg-[#FDD604] text-[#0B4575]' : 'bg-[#EC248C] text-white'
                }`}
              >
                {pendingOnlineOrders.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowCustomerDisplay(true)}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-bold bg-[#126AB2] text-white rounded-lg hover:bg-[#0D528C] transition-colors shadow-2xs whitespace-nowrap"
            title="Buka Customer Display [F8]"
          >
            <Monitor className="w-3.5 h-3.5" /> Customer Display
          </button>

          {onOpenDisplaySettings && (
            <button
              type="button"
              onClick={onOpenDisplaySettings}
              className="inline-flex items-center justify-center w-8 h-8 text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors"
              title="Pengaturan Display Customer"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          )}

          {onToggleFullKasir && (
            <button
              type="button"
              onClick={onToggleFullKasir}
              className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-bold rounded-lg border transition-colors whitespace-nowrap ${
                isFullKasir
                  ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {isFullKasir ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              {isFullKasir ? 'Keluar Full' : 'Full Kasir'}
            </button>
          )}
        </div>
      </div>

      {/* 2. THREE TOP CARDS: DATA TRANSAKSI | INPUT BARANG | TOTAL BELANJA */}
      <div className="px-3 lg:px-4 pt-3 grid grid-cols-1 lg:grid-cols-12 gap-3 shrink-0">
        {/* Card 1: Data Transaksi (4 cols) */}
        <div className="lg:col-span-4 bg-white border border-blue-200/80 rounded-2xl overflow-hidden shadow-2xs">
          <div className="bg-gradient-to-r from-[#0D528C] to-[#126AB2] text-white px-3.5 py-2 flex items-center gap-2 font-display font-bold text-xs">
            <ClipboardList className="w-4 h-4" />
            <span>Data Transaksi</span>
          </div>
          <div className="p-3 space-y-2 text-[11.5px]">
            <div className="flex items-center gap-2">
              <span className="w-20 text-slate-600 font-semibold shrink-0">No. Transaksi</span>
              <span className="text-slate-400">:</span>
              <input
                type="text"
                value="Auto"
                disabled
                className="flex-1 h-7 px-2.5 bg-slate-100 border border-slate-200 rounded-lg font-num font-bold text-slate-700 text-[11px]"
              />
              <span className="h-7 px-2 bg-slate-100 border border-slate-200 rounded-lg font-num font-bold text-slate-600 flex items-center text-[10.5px]">
                {activeBranch.code || 'UTM'}
              </span>
              <span className="h-7 px-2 bg-slate-100 border border-slate-200 rounded-lg font-bold text-slate-600 flex items-center text-[10.5px] uppercase">
                ADMIN
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="w-20 text-slate-600 font-semibold shrink-0">Tanggal</span>
              <span className="text-slate-400">:</span>
              <input
                type="date"
                value={todayDateInput()}
                disabled
                className="flex-1 h-7 px-2 bg-slate-100 border border-slate-200 rounded-lg font-num font-semibold text-slate-700 text-[11px]"
              />
              <div className="h-7 px-2.5 bg-slate-100 border border-slate-200 rounded-lg font-num font-bold text-slate-700 flex items-center gap-1 text-[11px]">
                <Clock className="w-3 h-3 text-slate-400" />
                {formattedInputTime}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="w-20 text-slate-600 font-semibold shrink-0">Pelanggan</span>
              <span className="text-slate-400">:</span>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="flex-1 min-w-0 h-7 px-2 bg-white border border-slate-200 rounded-lg font-bold text-slate-900 text-[11px] focus:outline-none focus:border-[#126AB2]"
              >
                {!defaultUmumCustomer && (
                  <option value="">UMUM / Non-Member</option>
                )}
                {sortedCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.points} pt)
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setCustomerSearchQ('');
                  setShowCustomerSearchModal(true);
                }}
                title="Cari / scan barcode atau no. HP pelanggan"
                className="w-7 h-7 rounded-lg bg-[#126AB2] hover:bg-[#0D528C] text-white flex items-center justify-center shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowQuickAddCustModal(true)}
                title="Tambah pelanggan cepat"
                className="w-7 h-7 rounded-lg bg-[#EC248C] hover:bg-[#C81666] text-white flex items-center justify-center shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="w-20 text-slate-500 font-semibold shrink-0 text-[10.5px]">Scan Member</span>
              <span className="text-slate-400">:</span>
              <div className="relative flex-1 min-w-0">
                <Barcode className="w-3 h-3 text-[#126AB2] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={memberLookupRef}
                  type="text"
                  value={memberLookupQ}
                  onChange={(e) => setMemberLookupQ(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleMemberLookupSubmit();
                    }
                  }}
                  placeholder="Scan barcode / ketik no. HP member..."
                  className="w-full h-7 pl-7 pr-2 bg-[#F8FBFF] border border-[#126AB2]/30 rounded-lg font-num text-[11px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#126AB2] focus:bg-white"
                />
              </div>
              <button
                type="button"
                onClick={handleMemberLookupSubmit}
                title="Pilih member dari barcode atau no. HP"
                className="h-7 px-2 rounded-lg bg-[#0B4575] hover:bg-[#126AB2] text-white text-[10.5px] font-bold shrink-0"
              >
                OK
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="w-20 text-slate-600 font-semibold shrink-0">Sales</span>
              <span className="text-slate-400">:</span>
              <select
                value={salesRepId}
                onChange={(e) => setSalesRepId(e.target.value)}
                className="flex-1 min-w-0 h-7 px-2 bg-white border border-slate-200 rounded-lg text-slate-800 text-[11px] focus:outline-none focus:border-[#126AB2]"
              >
                <option value="">-</option>
                {salesReps.map((sr) => (
                  <option key={sr.id} value={sr.id}>
                    {sr.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Card 2: Input Barang (5 cols) */}
        <div className="lg:col-span-5 bg-white border border-blue-200/80 rounded-2xl overflow-hidden shadow-2xs flex flex-col">
          <div className="bg-gradient-to-r from-[#0D528C] to-[#126AB2] text-white px-3.5 py-2 flex items-center justify-between font-display font-bold text-xs">
            <div className="flex items-center gap-2">
              <Barcode className="w-4 h-4" />
              <span>Input Barang</span>
            </div>
            <span className="text-[10.5px] font-medium text-blue-100 font-num">
              {products.filter((p) => p.status === 'aktif').length} item aktif
            </span>
          </div>

          <div className="p-3 space-y-2.5 flex-1 flex flex-col justify-center">
            {/* Search + Daftar Item (F2) */}
            <div className="flex items-center gap-2 relative">
              <div className="flex-1 flex items-center relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3" />
                <input
                  ref={searchRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={handleBarcodeEnter}
                  placeholder="Scan barcode / ketik kode atau nama barang..."
                  className="w-full h-9 pl-9 pr-11 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-[#126AB2]"
                />
                <button
                  type="button"
                  onClick={() => handleQuickAddSubmit()}
                  className="absolute right-1 top-1 h-7 w-8 rounded-lg bg-[#126AB2] hover:bg-[#0D528C] text-white flex items-center justify-center"
                  title="Cari / Tambah"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowItemCatalogModal(true)}
                className="inline-flex items-center gap-1.5 h-9 px-3 bg-slate-50 hover:bg-[#EDF5FC] text-slate-800 border border-slate-300 rounded-xl font-bold text-xs whitespace-nowrap shrink-0"
              >
                <List className="w-3.5 h-3.5 text-[#126AB2]" />
                Daftar Item (F2)
              </button>

              {/* Live Autocomplete Dropdown */}
              {search.trim().length > 0 && activeProducts.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-2xl z-30 max-h-60 overflow-y-auto">
                  {activeProducts.slice(0, 10).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        addProductToCart(p, Math.max(1, Number(quickQty) || 1));
                        setSearch('');
                        setQuickQty('1');
                      }}
                      className="w-full px-3.5 py-2 text-left hover:bg-[#EDF5FC]/70 flex items-center justify-between border-b border-slate-100 last:border-0"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="font-bold text-slate-900 truncate">{p.name}</div>
                        <div className="text-[10.5px] font-num text-slate-500">
                          {p.sku} · Stok: {p.stock} {p.unitName}
                        </div>
                      </div>
                      <div className="font-num font-extrabold text-[#126AB2] shrink-0">
                        {formatRupiah(p.sellPrice)}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom Row: Jumlah + Kode Item + Tambah */}
            <form onSubmit={handleQuickAddSubmit} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <div className="flex items-center gap-1.5 shrink-0">
                <label className="font-semibold text-slate-600">Jumlah :</label>
                <input
                  type="number"
                  min={1}
                  value={quickQty}
                  onChange={(e) => setQuickQty(e.target.value)}
                  className="w-16 h-8 px-2 bg-white border border-slate-300 rounded-lg text-center font-num font-bold text-slate-900"
                />
              </div>
              <div className="flex-1 flex items-center gap-1.5 min-w-[140px]">
                <label className="font-semibold text-slate-600 whitespace-nowrap">Kode Item :</label>
                <input
                  ref={quickCodeRef}
                  type="text"
                  value={quickCode}
                  onChange={(e) => setQuickCode(e.target.value)}
                  placeholder="SKU / Barcode..."
                  className="flex-1 h-8 px-2.5 bg-slate-50 border border-slate-300 rounded-lg font-num text-xs focus:outline-none focus:bg-white focus:border-[#126AB2]"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 h-8 px-3.5 bg-[#126AB2] hover:bg-[#0D528C] text-white font-bold rounded-lg shadow-2xs whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah
              </button>
            </form>
          </div>
        </div>

        {/* Card 3: Total Belanja (3 cols) */}
        <div className="lg:col-span-3 bg-white border border-blue-200/80 rounded-2xl overflow-hidden shadow-2xs flex flex-col">
          <div className="bg-gradient-to-r from-[#0D528C] to-[#126AB2] text-white px-3.5 py-2 flex items-center justify-between font-display font-bold text-xs">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4" />
              <span>Total Belanja</span>
            </div>
            <span className="h-2 w-2 rounded-full bg-[#FDD604]" />
          </div>
          <div className="flex-1 bg-gradient-to-br from-[#EDF5FC] to-[#F7FAFE] px-4 py-3 flex flex-col items-end justify-center">
            <div className="text-3xl xl:text-[38px] font-num font-black tracking-tight text-[#0D528C] leading-none">
              {formatRupiah(totals.grandTotal)}
            </div>
            {(totals.effectivePointsUsed > 0 || totals.pointsEarned > 0) && (
              <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
                {totals.effectivePointsUsed > 0 && (
                  <span className="px-2 py-0.5 rounded bg-pink-100 text-[#EC248C] font-num font-bold text-[10.5px]">
                    Tukar -{totals.effectivePointsUsed} pt
                  </span>
                )}
                {totals.pointsEarned > 0 && (
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 font-num font-bold text-[10.5px]">
                    +{totals.pointsEarned} pt baru
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Incoming Website Order Inline Banner */}
      {newOnlineOrdersCount > 0 && !activeOnlineOrder && (
        <div className="px-3 lg:px-4 pt-2 shrink-0 no-print">
          <div className="bg-gradient-to-r from-[#0B4575] via-[#126AB2] to-[#EC248C] text-white px-4 py-2 rounded-xl flex flex-wrap items-center justify-between gap-2 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Globe className="w-4 h-4 text-[#FDD604] shrink-0" />
              <span>
                Ada {newOnlineOrdersCount} pesanan Website Order baru yang siap diproses kasir!
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowOnlineOrdersModal(true)}
              className="h-7 px-3 rounded-lg bg-[#FDD604] hover:bg-[#f0c800] text-[#0B4575] font-extrabold text-[11px] whitespace-nowrap"
            >
              Buka Pesanan Online
            </button>
          </div>
        </div>
      )}

      {activeOnlineOrder && (
        <div className="px-3 lg:px-4 pt-2 shrink-0 no-print">
          <div className="bg-[#EDF5FC] border border-[#126AB2]/40 text-[#0B4575] px-4 py-2 rounded-xl flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Globe className="w-4 h-4 text-[#EC248C]" />
              <span>
                Memproses Order Web <strong className="font-num">{activeOnlineOrder.code}</strong> —{' '}
                {activeOnlineOrder.partnerName || 'Pembeli'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveOnlineOrder(null)}
              className="text-[11px] font-bold text-slate-500 hover:text-slate-900"
            >
              Lepas tautan
            </button>
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div className="px-3 lg:px-4 pt-2 shrink-0">
          <div
            className={`text-xs px-4 py-2 rounded-xl border flex items-center justify-between ${
              feedback.type === 'err'
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
          >
            <span className="font-semibold">{feedback.msg}</span>
            <button type="button" onClick={() => setFeedback(null)}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 4. CART ITEMS TABLE MATCHING IMAGE 1 */}
      <div className="flex-1 min-h-[200px] px-3 lg:px-4 pt-2.5 flex flex-col">
        <div className="flex-1 bg-white border border-blue-200/80 rounded-2xl overflow-hidden shadow-2xs flex flex-col">
          <div className="flex-1 overflow-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 bg-gradient-to-r from-[#0D528C] via-[#126AB2] to-[#0D528C] text-white font-display font-bold text-[11.5px] z-10">
                <tr>
                  <th className="px-3 py-2.5 w-10">No</th>
                  <th className="px-3 py-2.5">Kode Item</th>
                  <th className="px-3 py-2.5">Nama Barang</th>
                  <th className="px-3 py-2.5">Keterangan</th>
                  <th className="px-3 py-2.5">Jenis</th>
                  <th className="px-3 py-2.5 text-center">Info</th>
                  <th className="px-3 py-2.5 text-right">Jumlah</th>
                  <th className="px-3 py-2.5">Satuan</th>
                  <th className="px-3 py-2.5 text-right">Harga</th>
                  <th className="px-3 py-2.5 text-right">Pot (%)</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                  <th className="px-3 py-2.5 w-10 text-center">#</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cart.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="px-6 py-14 text-center">
                      <div className="flex flex-col items-center justify-center text-slate-400 gap-2">
                        <ShoppingCart className="w-11 h-11 text-slate-300 stroke-[1.6]" />
                        <div className="font-display font-bold text-slate-700 text-sm">
                          Belum ada item dalam transaksi
                        </div>
                        <p className="text-xs text-slate-400">
                          Scan atau cari barang untuk menambah ke daftar belanja
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  cart.map((item, idx) => {
                    const prod = products.find((p) => p.id === item.productId);
                    const unitOptions = prod
                      ? [prod.unitName, ...(prod.multiUnits || []).map((m) => m.unitName)]
                      : [item.unitName];
                    const discPct =
                      item.qty * item.unitPrice > 0
                        ? Math.round((item.discount / (item.qty * item.unitPrice)) * 100)
                        : 0;
                    const isRowSelected = selectedCartIdx === idx;
                    return (
                      <tr
                        key={`${item.productId}-${item.unitName}`}
                        onClick={() => setSelectedCartIdx(idx)}
                        className={`cursor-pointer transition-colors ${
                          isRowSelected ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-3 py-2 font-num font-semibold text-slate-500">{idx + 1}</td>
                        <td className="px-3 py-2 font-num font-bold text-[#126AB2]">{item.sku}</td>
                        <td className="px-3 py-2 font-semibold text-slate-900">{item.name}</td>
                        <td className="px-3 py-2 text-slate-500">{prod?.rackLocation || '-'}</td>
                        <td className="px-3 py-2 text-slate-600">{item.isService ? 'Jasa' : 'Barang'}</td>
                        <td className="px-3 py-2 text-center">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              item.isWholesale
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {item.isWholesale ? 'Grosir' : 'Normal'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            min={1}
                            value={item.qty}
                            onChange={(e) => updateCartQty(idx, Number(e.target.value) || 0)}
                            className="w-16 h-7 px-2 text-right bg-slate-50 border border-slate-200 rounded-lg font-num font-bold text-slate-900"
                          />
                        </td>
                        <td className="px-3 py-2">
                          {unitOptions.length > 1 ? (
                            <select
                              value={item.unitName}
                              onChange={(e) => updateCartUnit(idx, e.target.value)}
                              className="h-7 px-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium"
                            >
                              {unitOptions.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          ) : (
                            item.unitName
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-num font-medium text-slate-700">
                          {formatRupiah(item.unitPrice)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={discPct || ''}
                            onChange={(e) => updateCartDiscountPct(idx, Number(e.target.value) || 0)}
                            placeholder="0"
                            className="w-14 h-7 px-1.5 text-right bg-slate-50 border border-slate-200 rounded-lg font-num text-xs"
                          />
                        </td>
                        <td className="px-3 py-2 text-right font-num font-extrabold text-[#126AB2]">
                          {formatRupiah(item.subtotal)}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateCartQty(idx, 0);
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded-lg"
                            title="Hapus item [F12]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

      {/* 5. DETAIL STRIP + SUMMARY PANEL */}
      <div className="px-3 lg:px-4 pt-2.5 space-y-2.5 shrink-0">
        {/* Strip Pill Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => searchRef.current?.focus()}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-[#126AB2] text-white font-bold text-xs shadow-2xs"
            >
              <ClipboardList className="w-3.5 h-3.5" /> Detail Item
            </button>
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={() => {
                if (selectedCartIdx >= 0) updateCartQty(selectedCartIdx, 0);
                else if (cart.length > 0) updateCartQty(cart.length - 1, 0);
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-45 font-semibold text-xs"
            >
              <Trash2 className="w-3.5 h-3.5" /> Hapus Detail
            </button>
            <button
              type="button"
              onClick={() => {
                setSerialNoteDraft(note);
                setShowSerialModal(true);
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs"
            >
              <Barcode className="w-3.5 h-3.5 text-slate-500" /> Data Serial
            </button>
            <button
              type="button"
              onClick={() => setShowPriceInfoModal(true)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs"
            >
              <Tag className="w-3.5 h-3.5 text-slate-500" /> Lihat Harga
            </button>
            <button
              type="button"
              onClick={() => {
                setPriceCheckQuery('');
                setShowPriceCheckModal(true);
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-[#EDF5FC] hover:text-[#126AB2] font-semibold text-xs"
            >
              <Search className="w-3.5 h-3.5 text-[#126AB2]" /> Cek Harga Cepat
            </button>
            <button
              type="button"
              onClick={() => setShowCashDrawerModal(true)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs"
            >
              <Wallet className="w-3.5 h-3.5 text-slate-500" /> Kas Laci Hari Ini
            </button>
            <button
              type="button"
              onClick={() => setShowPriceInfoModal(true)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" /> Sistem HJ
            </button>
          </div>

          <div className="inline-flex bg-white border border-slate-200 rounded-xl p-0.5">
            <button
              type="button"
              onClick={() => setSummaryTab('rincian')}
              className={`px-3 py-1 rounded-lg text-xs font-bold ${
                summaryTab === 'rincian' ? 'bg-[#126AB2] text-white' : 'text-slate-600'
              }`}
            >
              Rincian
            </button>
            <button
              type="button"
              onClick={() => setSummaryTab('potongan')}
              className={`px-3 py-1 rounded-lg text-xs font-bold ${
                summaryTab === 'potongan' ? 'bg-[#126AB2] text-white' : 'text-slate-600'
              }`}
            >
              Potongan
            </button>
          </div>
        </div>

        {/* Summary Grid Box */}
        <div className="bg-white border border-slate-200 rounded-2xl p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 text-[11.5px]">
          {/* Col 1: Voucher, PPN, Keluar dari, Keterangan (5 cols) */}
          <div className="lg:col-span-5 space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="w-20 text-slate-600 font-semibold shrink-0">Voucher</span>
              <span className="text-slate-400">:</span>
              <input
                type="text"
                value={voucherCode}
                onChange={(e) => setVoucherCode(e.target.value)}
                placeholder="Ketik kode voucher (mis. RFD5)..."
                className="flex-1 h-7 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-num"
              />
              <button
                type="button"
                onClick={() =>
                  setFeedback({
                    type: voucherCode.trim().toUpperCase().startsWith('RFD') ? 'ok' : 'err',
                    msg: voucherCode.trim().toUpperCase().startsWith('RFD')
                      ? 'Voucher RFD 5% diterapkan!'
                      : 'Gunakan kode awalan RFD untuk diskon voucher 5%.',
                  })
                }
                className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 hover:bg-[#EDF5FC] text-[#126AB2] flex items-center justify-center shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-1.5">
                <span className="w-20 text-slate-600 font-semibold shrink-0">PPN</span>
                <span className="text-slate-400">:</span>
                <select
                  value={taxMode}
                  onChange={(e) => setTaxMode(e.target.value as typeof taxMode)}
                  className="flex-1 h-7 px-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold"
                >
                  <option value="non">Non PPN</option>
                  <option value="include">Include</option>
                  <option value="exclude">Exclude ({store?.taxRate || 11}%)</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-600 font-semibold shrink-0">Keluar dari :</span>
                <select
                  value={selectedBranchId}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  className="flex-1 min-w-0 h-7 px-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code || b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="w-20 text-slate-600 font-semibold shrink-0">Keterangan</span>
              <span className="text-slate-400">:</span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Catatan transaksi / struk..."
                className="flex-1 h-7 px-2.5 bg-white border border-slate-200 rounded-lg text-xs"
              />
            </div>
          </div>

          {/* Col 2: Potongan, Pajak, Biaya Lain (3 cols) */}
          <div className="lg:col-span-3 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <span className="w-20 text-slate-600 font-semibold shrink-0">Potongan</span>
              <span className="text-slate-400">:</span>
              <input
                type="number"
                min={0}
                value={discountVal}
                onChange={(e) => setDiscountVal(e.target.value)}
                className="flex-1 min-w-0 h-7 px-2 bg-slate-50 border border-slate-200 rounded-lg font-num font-bold text-right"
              />
              <button
                type="button"
                onClick={() => setDiscountMode((m) => (m === 'rp' ? 'pct' : 'rp'))}
                className="h-7 px-2 rounded-lg bg-[#EDF5FC] border border-[#126AB2]/25 text-[#126AB2] font-bold text-[10.5px] shrink-0"
                title="Ganti Rp / %"
              >
                {discountMode === 'rp' ? 'Rp' : '%'}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="w-20 text-slate-600 font-semibold shrink-0">Pajak</span>
              <span className="text-slate-400">:</span>
              <input
                type="text"
                disabled
                value={formatNumber(totals.taxAmount)}
                className="flex-1 min-w-0 h-7 px-2 bg-slate-100 border border-slate-200 rounded-lg font-num font-bold text-right text-slate-700"
              />
              <span className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                <Pencil className="w-3 h-3" />
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="w-20 text-slate-600 font-semibold shrink-0">Biaya Lain</span>
              <span className="text-slate-400">:</span>
              <input
                type="number"
                min={0}
                value={extraFee}
                onChange={(e) => setExtraFee(e.target.value)}
                className="flex-1 min-w-0 h-7 px-2 bg-slate-50 border border-slate-200 rounded-lg font-num font-bold text-right"
              />
              <span className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                <Pencil className="w-3 h-3" />
              </span>
            </div>
          </div>

          {/* Col 3: Sub Total, Selisih Pembulatan, Ambil Poin + No. Poin (4 cols) */}
          <div className="lg:col-span-4 space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="w-28 text-slate-600 font-semibold shrink-0">Sub Total</span>
              <span className="text-slate-400">:</span>
              <input
                type="text"
                disabled
                value={formatNumber(totals.subtotal)}
                className="flex-1 h-7 px-2.5 bg-slate-100 border border-slate-200 rounded-lg font-num font-bold text-right text-slate-900"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="w-28 text-slate-600 font-semibold shrink-0">Pembulatan</span>
              <span className="text-slate-400">:</span>
              <input
                type="number"
                value={roundingDiff}
                onChange={(e) => setRoundingDiff(e.target.value)}
                className="flex-1 min-w-0 h-7 px-2 bg-rose-50 border border-rose-200 rounded-lg font-num font-bold text-right text-rose-700"
              />
              <button
                type="button"
                onClick={() => {
                  const base = totals.grandTotal - (Number(roundingDiff) || 0);
                  const { diff } = roundToStep(base, 100);
                  setRoundingDiff(String(diff));
                }}
                className="h-7 px-2 rounded-lg bg-slate-100 hover:bg-[#EDF5FC] border border-slate-200 text-[10px] font-bold text-[#126AB2] shrink-0"
                title="Bulatkan ke kelipatan Rp 100 terdekat"
              >
                ±100
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              {(!pointSettings || pointSettings.mode === 'none' || pointSettings.showRedeemButtonInPos) ? (
                <button
                  type="button"
                  disabled={Boolean(pointSettings && pointSettings.mode !== 'none' && !isPointRedeemActive(pointSettings))}
                  title={
                    pointSettings && pointSettings.mode !== 'none' && !isPointRedeemActive(pointSettings)
                      ? `Masa penukaran poin berlaku ${pointSettings.redeemStart} s/d ${pointSettings.redeemEnd}`
                      : 'Tukar poin pelanggan menjadi potongan'
                  }
                  onClick={() => setShowPointsModal(true)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-slate-100 hover:bg-pink-50 hover:text-[#EC248C] disabled:opacity-45 disabled:cursor-not-allowed border border-slate-200 hover:border-pink-200 font-bold text-slate-800 transition-colors whitespace-nowrap"
                >
                  <Gift className="w-3.5 h-3.5 text-[#EC248C]" />
                  Ambil Poin
                </button>
              ) : (
                <span className="text-[10.5px] text-slate-400 italic">
                  Tombol Ambil Poin disembunyikan di Pengaturan Poin
                </span>
              )}
              <div className="text-right font-num text-xs font-bold text-slate-700">
                No. Poin :{' '}
                <span className="text-[#126AB2]">
                  {selectedCustomer ? `${formatNumber(selectedCustomer.points)} pt` : '-'}
                </span>
                {totals.effectivePointsUsed > 0 && (
                  <span className="ml-1.5 text-[#EC248C]">
                    (-{totals.effectivePointsUsed} pt = -{formatRupiah(totals.pointsDisc)})
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Active Promo Rules & Tebus Murah Ribbon */}
          {(promoEval.appliedLabels.length > 0 || promoEval.eligibleTebusDeals.length > 0) && (
            <div className="lg:col-span-12 pt-2 mt-1 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[11px]">
              {promoEval.appliedLabels.map((lbl, i) => (
                <span key={i} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-pink-50 border border-pink-200 text-[#EC248C] font-bold">
                  <Gift className="w-3 h-3" /> {lbl}
                </span>
              ))}
              {promoEval.eligibleTebusDeals.map((deal) => {
                const tebusProd = products.find((p) => p.id === deal.tebusProductId);
                if (!tebusProd) return null;
                return (
                  <button
                    key={deal.id}
                    type="button"
                    onClick={() =>
                      addProductToCart(tebusProd, 1, {
                        unitName: tebusProd.unitName,
                        conversion: 1,
                        price: deal.tebusPrice,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FDD604]/30 border border-[#E5C000] text-[#0D4678] font-extrabold hover:bg-[#FDD604]/50"
                  >
                    + Tebus Murah: {tebusProd.name} ({formatRupiah(deal.tebusPrice)})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 6. BOTTOM ACTION BUTTONS ROW */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetTransaction}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white font-bold text-xs shadow-2xs whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> Tambah
            </button>
            <button
              type="button"
              disabled={cart.length === 0 || submitting}
              onClick={handleOpenPayment}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#126AB2] hover:bg-[#0D528C] disabled:opacity-45 text-white font-bold text-xs shadow-2xs whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" /> Simpan
            </button>
            <button
              type="button"
              onClick={resetTransaction}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-white font-bold text-xs shadow-2xs whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Batal
            </button>
            <button
              type="button"
              disabled={!lastSale}
              onClick={() => lastSale && onReprintLastSale?.(lastSale)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-45 text-slate-700 font-bold text-xs whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" /> Cetak
            </button>
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={handleOpenPayment}
              className="inline-flex items-center gap-1.5 h-9 px-5 rounded-xl bg-gradient-to-r from-[#0D528C] to-[#126AB2] hover:from-[#0A4170] hover:to-[#0D528C] disabled:opacity-45 text-white font-display font-extrabold text-xs shadow-sm whitespace-nowrap"
            >
              <Wallet className="w-4 h-4" /> Bayar (END)
            </button>
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={holdCurrentCart}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-amber-50 disabled:opacity-45 text-slate-700 font-bold text-xs whitespace-nowrap"
            >
              <PauseCircle className="w-3.5 h-3.5 text-amber-600" /> Pending (F5)
            </button>
            <button
              type="button"
              onClick={() => setShowHeld(true)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-[#EDF5FC] text-slate-700 font-bold text-xs whitespace-nowrap"
            >
              <PlayCircle className="w-3.5 h-3.5 text-[#126AB2]" /> Dft. Pending (F6)
              {heldCarts.length > 0 && (
                <span className="px-1.5 py-0.2 rounded bg-[#126AB2] text-white font-num text-[10px]">
                  {heldCarts.length}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isFullKasir && onToggleFullKasir) onToggleFullKasir();
              else if (onNavigate) onNavigate('dashboard');
            }}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-white border border-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-700 font-bold text-xs whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5 text-rose-500" /> Tutup
          </button>
        </div>
      </div>

      {/* 7. BOTTOM RUNNING TICKER BAR (Teks Berjalan di Tampilan Kasir) */}
      <footer className="mt-2.5 bg-gradient-to-r from-[#0B4575] via-[#126AB2] to-[#0D528C] text-white px-4 py-1.5 flex items-center gap-3 overflow-hidden shrink-0 no-print">
        <div className="inline-flex items-center gap-1.5 bg-white/15 px-2 py-0.5 rounded-md text-[10.5px] font-bold shrink-0">
          <Info className="w-3.5 h-3.5 text-[#FDD604]" />
          <span>INFO KASIR</span>
        </div>

        <div className="flex-1 overflow-hidden relative">
          <div
            className="animate-rfd-marquee text-[11.5px] font-medium text-blue-50"
            style={{ '--marquee-duration': `${Math.max(12, displayConfig?.tickerSpeedSeconds || 26)}s` } as CSSProperties}
          >
            <span className="pr-16">{tickerText}</span>
            <span className="pr-16" aria-hidden="true">
              {tickerText}
            </span>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-[11px] font-num font-bold text-blue-100 shrink-0 pl-2 border-l border-white/20">
          <span>RFD Store POS</span>
          <span className="opacity-60">|</span>
          <span>v5.0.10.14</span>
        </div>
      </footer>

      {/* ============================================================
       * PAYMENT MODAL MATCHING IMAGE 2 (RFD Blue + Yellow + Pink)
       * ============================================================ */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs">
          <div className="bg-white border-2 border-[#126AB2]/30 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl">
            {/* Deep Blue Modal Header */}
            <div className="bg-gradient-to-r from-[#0D528C] to-[#126AB2] px-6 py-3.5 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Wallet className="w-5 h-5" />
                <h3 className="text-base font-display font-bold tracking-tight">Pembayaran</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="p-1.5 text-white/80 hover:text-white rounded-xl hover:bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Bright Yellow Total Belanja Banner */}
              <div className="bg-[#FDD604] border-2 border-[#E5C000] rounded-2xl px-5 py-3 flex items-center justify-between shadow-2xs">
                <div className="flex items-center gap-3 text-[#0D4678]">
                  <ShoppingCart className="w-6 h-6 stroke-[2.2]" />
                  <span className="text-base lg:text-lg font-display font-extrabold">Total Belanja</span>
                  <span className="h-6 w-px bg-[#0D4678]/30 mx-1" />
                </div>
                <span className="text-3xl lg:text-4xl font-num font-black text-[#0D4678] tracking-tight">
                  {formatRupiah(totals.grandTotal)}
                </span>
              </div>

              {/* 2-Column Split: Left Metode Pembayaran | Right Jumlah Bayar & Kembalian */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
                {/* Left: Metode Pembayaran Stack + Split Payment Toggle */}
                <div className="sm:col-span-5 flex flex-col gap-2">
                  <div className="bg-gradient-to-r from-[#0D528C] to-[#126AB2] text-white rounded-xl px-3.5 py-2 flex items-center justify-between font-display font-bold text-xs">
                    <span className="inline-flex items-center gap-2">
                      <CreditCard className="w-4 h-4" /> Metode Pembayaran
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSplitMode((v) => {
                          const next = !v;
                          if (next) {
                            setSplitAmounts({
                              tunai: totals.grandTotal,
                              debit: 0,
                              qris: 0,
                              transfer: 0,
                              ewallet: 0,
                              deposit: 0,
                              piutang: 0,
                              bankRef: '',
                            });
                          }
                          return next;
                        });
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                        splitMode ? 'bg-[#FDD604] text-[#0D4678] border-[#FDD604]' : 'bg-white/15 text-white border-white/30'
                      }`}
                    >
                      {splitMode ? 'Mode Split ON' : '+ Split Bayar'}
                    </button>
                  </div>

                  {!splitMode ? (
                    <div className="space-y-1.5 flex-1">
                      {paymentMethodList.map(({ k, label, Icon }) => {
                        const active = paymentMethod === k;
                        return (
                          <button
                            key={k}
                            type="button"
                            onClick={() => {
                              setPaymentMethod(k);
                              if (k === 'piutang') {
                                setPaidInput('0');
                              } else if (k !== 'tunai') {
                                setPaidInput(String(totals.grandTotal));
                              }
                            }}
                            className={`w-full h-10 px-3.5 rounded-xl flex items-center gap-2.5 font-display font-bold text-xs transition-all border-2 ${
                              active
                                ? 'bg-[#126AB2] text-white border-[#FDD604] shadow-sm'
                                : 'bg-white text-[#0D4678] border-slate-200 hover:bg-[#EDF5FC]'
                            }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-2.5 space-y-1.5 flex-1">
                      {(
                        [
                          { k: 'tunai', label: 'Tunai' },
                          { k: 'qris', label: 'QRIS' },
                          { k: 'debit', label: 'Debit / EDC' },
                          { k: 'transfer', label: 'Transfer Bank' },
                          { k: 'ewallet', label: 'E-Wallet' },
                          { k: 'deposit', label: 'Saldo Deposit' },
                          { k: 'piutang', label: 'Piutang / Tempo' },
                        ] as const
                      ).map((row) => (
                        <div key={row.k} className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-700 w-24 shrink-0">{row.label}</span>
                          <input
                            type="number"
                            min={0}
                            value={splitAmounts[row.k] || ''}
                            onChange={(e) =>
                              setSplitAmounts((prev) => ({ ...prev, [row.k]: Math.max(0, Number(e.target.value) || 0) }))
                            }
                            placeholder="0"
                            className="flex-1 h-7 px-2 bg-white border border-slate-200 rounded-lg font-num font-bold text-right text-slate-900"
                          />
                        </div>
                      ))}
                      <input
                        value={splitAmounts.bankRef}
                        onChange={(e) => setSplitAmounts((prev) => ({ ...prev, bankRef: e.target.value }))}
                        placeholder="No. Ref Bank / EDC / Approval (opsional)"
                        className="w-full h-7 px-2 bg-white border border-slate-200 rounded-lg text-[11px]"
                      />
                    </div>
                  )}
                </div>

                {/* Right: Jumlah Bayar, Quick Chips / QRIS, Kembalian */}
                <div className="sm:col-span-7 flex flex-col justify-between gap-3">
                  <div className="space-y-2.5">
                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-display font-bold text-[#0D4678]">
                          {splitMode
                            ? 'Total Pembayaran Split :'
                            : paymentMethod === 'piutang'
                              ? 'Uang Muka / DP :'
                              : 'Jumlah Bayar :'}
                        </label>
                        {selectedCustomer && selectedCustomer.points > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPointsToRedeem((prev) =>
                                prev > 0 ? 0 : totals.maxPtsAllowed || selectedCustomer.points,
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-pink-50 text-[#EC248C] border border-pink-200 font-bold text-[10.5px]"
                          >
                            <Gift className="w-3 h-3" />
                            {totals.effectivePointsUsed > 0
                              ? `Batal Poin (-${totals.effectivePointsUsed} pt)`
                              : `Tukar Poin (${selectedCustomer.points} pt)`}
                          </button>
                        )}
                      </div>

                      <div className="flex items-center bg-[#EDF5FC] border border-[#126AB2]/25 rounded-xl px-3.5 h-12">
                        <span className="font-display font-extrabold text-lg text-[#0D4678] mr-2">Rp</span>
                        {splitMode ? (
                          <div className="w-full font-num text-2xl font-black text-right text-[#0D4678]">
                            {formatNumber(splitTotalAll)}
                          </div>
                        ) : (
                          <input
                            type="number"
                            min={0}
                            value={paidInput}
                            onChange={(e) => setPaidInput(e.target.value)}
                            placeholder="0"
                            autoFocus
                            className="w-full bg-transparent font-num text-2xl font-black text-right text-[#0D4678] focus:outline-none"
                          />
                        )}
                      </div>

                      {!splitMode && paymentMethod === 'tunai' && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {quickAmounts.map((qa) => (
                            <button
                              key={qa.label}
                              type="button"
                              onClick={() => setPaidInput(String(qa.value))}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#EDF5FC] text-[#0D4678] font-num font-bold text-[11px] border border-slate-200"
                            >
                              {qa.label}
                            </button>
                          ))}
                        </div>
                      )}

                      {(paymentMethod === 'qris' || (splitMode && splitAmounts.qris > 0)) && (
                        <div className="pt-1 flex items-center gap-3 bg-[#EDF5FC] border border-[#126AB2]/25 rounded-xl p-2.5">
                          <div className="p-1.5 bg-white rounded-lg border border-slate-200 shrink-0">
                            {displayConfig.qrisImageDataUrl ? (
                              <img
                                src={displayConfig.qrisImageDataUrl}
                                alt="QRIS Toko"
                                className="w-16 h-16 object-contain"
                              />
                            ) : (
                              <QRCodeSVG
                                value={displayConfig.qrisPayload?.trim() || `RFD-QRIS|RP${totals.grandTotal}`}
                                size={64}
                                level="M"
                              />
                            )}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            <div className="font-bold text-[#126AB2]">
                              {displayConfig.qrisCaption || 'Scan QRIS di Sini'}
                            </div>
                            <p className="mt-0.5">Kode QRIS juga tampil otomatis di layar pelanggan.</p>
                          </div>
                        </div>
                      )}

                      {(paymentMethod === 'piutang' || (splitMode && splitAmounts.piutang > 0)) && (
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] font-semibold text-slate-600">Jatuh Tempo:</span>
                          <input
                            type="date"
                            value={dueDate}
                            onChange={(e) => setDueDate(e.target.value)}
                            className="h-7 px-2 border border-slate-200 rounded-lg font-num text-xs"
                          />
                        </div>
                      )}
                    </div>

                    {/* Kembalian / Sisa Piutang Ice-Blue Box */}
                    <div className="bg-[#EDF5FC] border border-[#126AB2]/25 rounded-2xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-display font-bold text-[#0D4678] text-sm">
                          {paymentMethod === 'piutang' ? 'Sisa Piutang :' : 'Kembalian :'}
                        </span>
                        <span
                          className={`text-2xl font-num font-black ${
                            paymentMethod === 'piutang' ? 'text-amber-700' : 'text-[#15803D]'
                          }`}
                        >
                          {formatRupiah(paymentMethod === 'piutang' ? remainingAmount : changeAmount)}
                        </span>
                      </div>

                      <div className="pt-2 border-t border-[#126AB2]/20 flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-600">Metode :</span>
                        <span className="inline-flex items-center gap-1.5 font-display font-bold text-[#126AB2]">
                          <activePayMeta.Icon className="w-3.5 h-3.5" />
                          {activePayMeta.label}
                        </span>
                      </div>
                    </div>

                    {/* Kirim E-Receipt ke Akun Member Checkbox */}
                    {onSendEReceipt && (
                      <label className="flex items-center justify-between gap-2 bg-white border border-blue-200 rounded-xl px-3 py-2 cursor-pointer hover:bg-[#EDF5FC]/40">
                        <div className="min-w-0">
                          <div className="font-bold text-[#0D4678] text-[11.5px] flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-[#EC248C]" />
                            Kirim E-Receipt ke Akun Member
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {isNamedMember
                              ? `Struk digital langsung masuk ke akun ${selectedCustomer?.name}`
                              : 'Pilih pelanggan member terlebih dahulu atau kirim manual dari Struk'}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          disabled={!isNamedMember}
                          checked={isNamedMember && sendEReceiptOnPay}
                          onChange={(e) => setSendEReceiptOnPay(e.target.checked)}
                          className="w-4 h-4 accent-[#EC248C] shrink-0"
                        />
                      </label>
                    )}
                  </div>

                  {feedback && (
                    <div
                      className={`text-xs px-3 py-2 rounded-xl border ${
                        feedback.type === 'err'
                          ? 'bg-red-50 border-red-200 text-red-700'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      }`}
                    >
                      {feedback.msg}
                    </div>
                  )}

                  {/* Bottom Buttons: Cetak Struk | Simpan | Bayar (END) Pink RFD */}
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleSubmit(true)}
                      className="inline-flex items-center gap-1.5 h-10 px-3.5 bg-white border border-slate-300 hover:bg-slate-50 text-[#0D4678] font-bold rounded-xl whitespace-nowrap"
                    >
                      <Printer className="w-4 h-4" /> Cetak Struk
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleSubmit(false)}
                      className="inline-flex items-center gap-1.5 h-10 px-3.5 bg-white border border-slate-300 hover:bg-slate-50 text-[#0D4678] font-bold rounded-xl whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Simpan
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleSubmit(true)}
                      className="inline-flex items-center gap-2 h-10 px-5 bg-[#EC248C] hover:bg-[#CE1A78] disabled:opacity-50 text-white font-display font-extrabold rounded-xl shadow-md whitespace-nowrap"
                    >
                      <Wallet className="w-4 h-4" /> {submitting ? 'Memproses...' : 'Bayar (END)'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* POINTS REDEMPTION MODAL ("Ambil Poin") */}
      {showPointsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="bg-gradient-to-r from-[#126AB2] to-[#EC248C] px-6 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Gift className="w-5 h-5" />
                <div>
                  <h3 className="text-sm font-display font-bold">Penukaran Poin Pelanggan</h3>
                  <p className="text-[11px] text-white/80">Gunakan saldo poin member sebagai potongan belanja</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPointsModal(false)}
                className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div>
                <label className="font-semibold text-slate-600">Pilih Pelanggan Member</label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="mt-1 w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                >
                  {!defaultUmumCustomer && (
                    <option value="">UMUM / Non-Member — 0 poin</option>
                  )}
                  {sortedCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {formatNumber(c.points)} poin ({c.memberType.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-pink-50 border border-pink-200 rounded-2xl">
                  <div className="text-[11px] text-pink-700 font-medium">Saldo Poin Tersedia</div>
                  <div className="text-xl font-num font-black text-[#EC248C] mt-0.5">
                    {formatNumber(selectedCustomer?.points || 0)} pt
                  </div>
                </div>
                <div className="p-3 bg-[#EDF5FC] border border-[#126AB2]/25 rounded-2xl">
                  <div className="text-[11px] text-[#126AB2] font-medium">Nilai 1 Poin</div>
                  <div className="text-xl font-num font-black text-[#126AB2] mt-0.5">
                    {formatRupiah(pointRedeemValue)}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">Jumlah Poin yang Ditukar</label>
                  <span className="text-[11px] text-slate-500 font-num">
                    Maks: {formatNumber(selectedCustomer?.points || 0)} pt
                  </span>
                </div>
                <input
                  type="number"
                  min={0}
                  max={selectedCustomer?.points || 0}
                  value={pointsToRedeem}
                  onChange={(e) => {
                    const raw = Math.max(0, Number(e.target.value) || 0);
                    setPointsToRedeem(Math.min(raw, selectedCustomer?.points || 0));
                  }}
                  disabled={!selectedCustomer || selectedCustomer.points <= 0}
                  className="w-full h-11 px-3.5 bg-slate-50 border border-slate-300 rounded-xl font-num text-lg font-extrabold text-right text-[#EC248C]"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[0, 10, 25, 50, 100].map((v) => (
                    <button
                      key={v}
                      type="button"
                      disabled={v > (selectedCustomer?.points || 0)}
                      onClick={() => setPointsToRedeem(v)}
                      className={`px-3 py-1 rounded-lg font-num font-bold border ${
                        pointsToRedeem === v
                          ? 'bg-[#EC248C] text-white border-[#EC248C]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 disabled:opacity-40'
                      }`}
                    >
                      {v === 0 ? '0 pt' : `${v} pt`}
                    </button>
                  ))}
                  {selectedCustomer && selectedCustomer.points > 0 && (
                    <button
                      type="button"
                      onClick={() => setPointsToRedeem(totals.maxPtsAllowed || selectedCustomer.points)}
                      className="px-3 py-1 rounded-lg font-bold border border-pink-200 bg-pink-50 text-[#EC248C] hover:bg-pink-100"
                    >
                      Pakai Maksimal
                    </button>
                  )}
                </div>
              </div>

              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between">
                <span className="font-semibold text-emerald-900">Potongan Belanja</span>
                <span className="text-lg font-num font-black text-emerald-700">
                  -{formatRupiah(totals.pointsDisc)}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setPointsToRedeem(0);
                    setShowPointsModal(false);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setShowPointsModal(false)}
                  className="px-5 py-2 rounded-xl bg-[#126AB2] text-white font-bold hover:bg-[#0D528C]"
                >
                  Terapkan Poin
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DAFTAR ITEM (F2) CATALOG MODAL */}
      {showItemCatalogModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-4xl max-h-[85vh] overflow-hidden shadow-2xl flex flex-col">
            <div className="bg-gradient-to-r from-[#0D528C] to-[#126AB2] px-6 py-3.5 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-display font-bold text-sm">
                <List className="w-4 h-4" /> Daftar Item Barang &amp; Jasa
              </div>
              <button type="button" onClick={() => setShowItemCatalogModal(false)} className="p-1 hover:bg-white/15 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 border-b border-slate-200 flex flex-wrap gap-2 bg-slate-50">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama barang, SKU, atau barcode..."
                autoFocus
                className="flex-1 min-w-[200px] h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs"
              />
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-semibold"
              >
                <option value="all">Semua Kategori</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1 overflow-auto p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {activeProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    addProductToCart(p, Math.max(1, Number(quickQty) || 1));
                    setShowItemCatalogModal(false);
                  }}
                  className="text-left p-3 rounded-xl border border-slate-200 hover:border-[#126AB2] hover:bg-[#EDF5FC]/60 transition-colors flex flex-col justify-between gap-1.5"
                >
                  <div>
                    <div className="text-[10.5px] font-num text-slate-400">{p.sku}</div>
                    <div className="font-bold text-slate-900 text-xs">{p.name}</div>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                    <span className="font-num font-black text-[#126AB2]">{formatRupiah(p.sellPrice)}</span>
                    <span className="text-[10.5px] font-num text-slate-500">
                      {p.isService ? 'Jasa' : `Stok: ${p.stock} ${p.unitName}`}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CUSTOMER SEARCH MODAL */}
      {showCustomerSearchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="px-5 py-3 bg-[#126AB2] text-white flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Barcode className="w-4 h-4 text-[#FDD604]" />
                <h3 className="text-sm font-display font-bold">Pilih / Scan Pelanggan</h3>
              </div>
              <button type="button" onClick={() => setShowCustomerSearchModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-slate-100 space-y-1.5">
              <div className="relative">
                <Barcode className="w-4 h-4 text-[#126AB2] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={customerSearchQ}
                  onChange={(e) => setCustomerSearchQ(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const matched = findCustomerByScanOrPhone(customerSearchQ);
                      if (matched) {
                        setCustomerId(matched.id);
                        setCustomerSearchQ('');
                        setShowCustomerSearchModal(false);
                        setFeedback({
                          type: 'ok',
                          msg: `Pelanggan dipilih: ${matched.name} (${formatNumber(matched.points)} pt).`,
                        });
                      } else if (customerSearchQ.trim()) {
                        setFeedback({
                          type: 'err',
                          msg: `Member "${customerSearchQ.trim()}" tidak ditemukan.`,
                        });
                      }
                    }
                  }}
                  placeholder="Scan barcode member / ketik no. HP atau nama..."
                  autoFocus
                  className="w-full h-9 pl-9 pr-3 border border-slate-200 rounded-xl text-xs font-num focus:outline-none focus:border-[#126AB2]"
                />
              </div>
              <div className="text-[10.5px] text-slate-500 px-0.5">
                Tekan <span className="font-bold text-slate-700">Enter</span> setelah scan barcode member atau ketik nomor HP.
              </div>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              <button
                type="button"
                onClick={() => {
                  setCustomerId(defaultUmumCustomer?.id || '');
                  setCustomerSearchQ('');
                  setShowCustomerSearchModal(false);
                }}
                className="w-full px-4 py-2.5 text-left bg-slate-50 hover:bg-[#EDF5FC] flex items-center justify-between text-xs border-b border-slate-200"
              >
                <div>
                  <div className="font-bold text-slate-900">UMUM / Non-Member</div>
                  <div className="text-[10.5px] text-slate-500">
                    Transaksi pelanggan umum (tanpa poin)
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                  DEFAULT
                </span>
              </button>
              {sortedCustomers
                .filter((c) => c.id !== defaultUmumCustomer?.id && customerMatchesQuery(c, customerSearchQ))
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCustomerId(c.id);
                      setCustomerSearchQ('');
                      setShowCustomerSearchModal(false);
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-[#EDF5FC] flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{c.name}</div>
                      <div className="text-[10.5px] font-num text-slate-500">
                        {c.code} · {c.memberType.toUpperCase()} {c.phone ? `· ${c.phone}` : ''}
                      </div>
                    </div>
                    <span className="font-num font-bold text-[#EC248C]">{formatNumber(c.points)} pt</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* QUICK ADD CUSTOMER MODAL */}
      {showQuickAddCustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!onQuickAddCustomer || !newCustForm.name.trim()) return;
              await onQuickAddCustomer({
                code: generateInvoiceNo('PLG'),
                name: newCustForm.name.trim(),
                phone: newCustForm.phone.trim(),
                memberType: newCustForm.memberType,
                discountPercent: Number(newCustForm.discountPercent) || 0,
              });
              setNewCustForm({ name: '', phone: '', memberType: 'member', discountPercent: 2 });
              setShowQuickAddCustModal(false);
            }}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl text-xs"
          >
            <div className="px-5 py-3 bg-[#126AB2] text-white flex justify-between items-center">
              <h3 className="text-sm font-display font-bold">Tambah Pelanggan Cepat</h3>
              <button type="button" onClick={() => setShowQuickAddCustModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="font-semibold text-slate-600">Nama Pelanggan</label>
                <input
                  required
                  value={newCustForm.name}
                  onChange={(e) => setNewCustForm({ ...newCustForm, name: e.target.value })}
                  className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">No. HP / WhatsApp</label>
                <input
                  value={newCustForm.phone}
                  onChange={(e) => setNewCustForm({ ...newCustForm, phone: e.target.value })}
                  className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg font-num"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-600">Tipe Member</label>
                  <select
                    value={newCustForm.memberType}
                    onChange={(e) =>
                      setNewCustForm({ ...newCustForm, memberType: e.target.value as 'umum' | 'member' | 'grosir' })
                    }
                    className="mt-1 w-full h-9 px-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="member">Member</option>
                    <option value="grosir">Grosir</option>
                    <option value="umum">Umum</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Diskon (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={newCustForm.discountPercent}
                    onChange={(e) =>
                      setNewCustForm({ ...newCustForm, discountPercent: Number(e.target.value) })
                    }
                    className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg font-num"
                  />
                </div>
              </div>
            </div>
            <div className="px-4 py-3 border-t border-slate-100 flex justify-end gap-2">
              <button type="button" onClick={() => setShowQuickAddCustModal(false)} className="h-8 px-3 border border-slate-200 rounded-lg">
                Batal
              </button>
              <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-bold rounded-lg">
                Simpan Pelanggan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* LIHAT HARGA / SISTEM HJ MODAL */}
      {showPriceInfoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl text-xs">
            <div className="px-5 py-3 bg-[#126AB2] text-white flex justify-between items-center">
              <h3 className="text-sm font-display font-bold">Informasi Harga &amp; Multi-Satuan</h3>
              <button type="button" onClick={() => setShowPriceInfoModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              {selectedProdInfo ? (
                <>
                  <div className="font-bold text-slate-900 text-sm">{selectedProdInfo.name}</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                      <div className="text-[10.5px] text-slate-500">Harga Umum ({selectedProdInfo.unitName})</div>
                      <div className="font-num font-black text-[#126AB2] text-base">
                        {formatRupiah(selectedProdInfo.sellPrice)}
                      </div>
                    </div>
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl">
                      <div className="text-[10.5px] text-amber-700">
                        Grosir (Min {selectedProdInfo.wholesaleMinQty || 0})
                      </div>
                      <div className="font-num font-black text-amber-800 text-base">
                        {selectedProdInfo.wholesalePrice ? formatRupiah(selectedProdInfo.wholesalePrice) : '-'}
                      </div>
                    </div>
                  </div>
                  {(selectedProdInfo.multiUnits || []).length > 0 && (
                    <div className="space-y-1">
                      <div className="font-bold text-slate-600">Satuan Lainnya:</div>
                      {selectedProdInfo.multiUnits!.map((mu) => (
                        <div key={mu.unitName} className="flex justify-between p-2 bg-slate-50 rounded-lg border border-slate-100">
                          <span>{mu.unitName} (isi {mu.conversion})</span>
                          <span className="font-num font-bold">{formatRupiah(mu.sellPrice)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="py-6 text-center text-slate-400">
                  Pilih atau masukkan barang ke keranjang terlebih dahulu untuk melihat tingkat harga.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DATA SERIAL / CATATAN ITEM MODAL */}
      {showSerialModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl text-xs">
            <div className="px-5 py-3 bg-[#126AB2] text-white flex justify-between items-center">
              <h3 className="text-sm font-display font-bold">Data Serial / Catatan Item</h3>
              <button type="button" onClick={() => setShowSerialModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-slate-600">Masukkan nomor seri (IMEI/SN) atau catatan khusus yang akan tercetak pada nota &amp; tercatat di riwayat serial.</p>
              <textarea
                rows={3}
                value={serialNoteDraft}
                onChange={(e) => setSerialNoteDraft(e.target.value)}
                placeholder="Contoh: SN: 882910394 / Garansi 1 Tahun"
                className="w-full p-2.5 border border-slate-200 rounded-xl font-num text-xs"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowSerialModal(false)} className="h-8 px-3 border border-slate-200 rounded-lg">
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNote(serialNoteDraft);
                    setShowSerialModal(false);
                  }}
                  className="h-8 px-4 bg-[#126AB2] text-white font-bold rounded-lg"
                >
                  Simpan Serial
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CEK HARGA CEPAT MODAL (Adopted from App 2) */}
      {showPriceCheckModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl text-xs">
            <div className="px-5 py-3 bg-[#126AB2] text-white flex justify-between items-center">
              <h3 className="text-sm font-display font-bold">Cek Harga &amp; Stok Cepat</h3>
              <button type="button" onClick={() => setShowPriceCheckModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <input
                autoFocus
                value={priceCheckQuery}
                onChange={(e) => setPriceCheckQuery(e.target.value)}
                placeholder="Scan barcode atau ketik nama / SKU barang..."
                className="w-full h-9 px-3 border border-slate-200 rounded-xl font-num"
              />
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-xl">
                {products
                  .filter((p) => {
                    const q = priceCheckQuery.trim().toLowerCase();
                    return !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q);
                  })
                  .slice(0, 15)
                  .map((p) => (
                    <div key={p.id} className="p-3 flex items-center justify-between gap-3 hover:bg-slate-50">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{p.name}</div>
                        <div className="text-[10.5px] font-num text-slate-500">
                          {p.sku} {p.barcode ? `· ${p.barcode}` : ''} · Stok: {formatNumber(p.stock)} {p.unitName} · {p.rackLocation || '-'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-num font-black text-[#126AB2]">{formatRupiah(p.sellPrice)}</div>
                        {p.wholesalePrice ? (
                          <div className="text-[10px] font-num text-emerald-700">
                            Grosir ≥{p.wholesaleMinQty || 1}: {formatRupiah(p.wholesalePrice)}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KAS LACI HARI INI MODAL (Adopted from App 2) */}
      {showCashDrawerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl text-xs">
            <div className="px-5 py-3 bg-[#126AB2] text-white flex justify-between items-center">
              <h3 className="text-sm font-display font-bold">Ringkasan Kas Laci Hari Ini</h3>
              <button type="button" onClick={() => setShowCashDrawerModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              {activeShift ? (
                <div className="space-y-2">
                  <div className="flex justify-between p-2.5 bg-slate-50 rounded-xl">
                    <span className="text-slate-600">Kasir Shift Aktif</span>
                    <span className="font-bold text-slate-900">{activeShift.cashierName}</span>
                  </div>
                  <div className="flex justify-between p-2.5 bg-slate-50 rounded-xl">
                    <span className="text-slate-600">Modal Awal Laci</span>
                    <span className="font-num font-bold">{formatRupiah(activeShift.openingCash)}</span>
                  </div>
                  <div className="flex justify-between p-2.5 bg-emerald-50 rounded-xl">
                    <span className="text-emerald-800">Penjualan Tunai</span>
                    <span className="font-num font-bold text-emerald-700">{formatRupiah(activeShift.cashSales)}</span>
                  </div>
                  <div className="flex justify-between p-2.5 bg-blue-50 rounded-xl">
                    <span className="text-[#126AB2]">Non-Tunai (QRIS/Bank/E-Wallet)</span>
                    <span className="font-num font-bold text-[#126AB2]">{formatRupiah(activeShift.nonCashSales)}</span>
                  </div>
                  <div className="flex justify-between p-3 bg-[#EDF5FC] border border-[#126AB2]/25 rounded-xl font-bold">
                    <span className="text-[#0D4678]">Perkiraan Uang Laci Saat Ini</span>
                    <span className="font-num text-base font-black text-[#0D4678]">{formatRupiah(activeShift.expectedCash)}</span>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
                  Belum ada shift kasir yang dibuka. Saldo akun kas terdaftar:
                  <div className="mt-2 space-y-1">
                    {cashAccounts.map((ca) => (
                      <div key={ca.id} className="flex justify-between font-bold">
                        <span>{ca.name}</span>
                        <span className="font-num">{formatRupiah(ca.balance)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => {
                    setShowCashDrawerModal(false);
                    onNavigate('tx_shifts');
                  }}
                  className="w-full h-9 rounded-xl bg-[#126AB2] text-white font-bold hover:bg-[#0D528C]"
                >
                  Buka Halaman Tutup Kasir / Shift
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CUSTOMER DISPLAY MODAL (FULL SCREEN) */}
      {showCustomerDisplay && (
        <div className="fixed inset-0 z-50 w-screen h-screen bg-[#EDF3FC]">
          <CustomerDisplayScreen
            liveState={liveDisplayState}
            config={displayConfig}
            isModal={true}
            onClose={() => setShowCustomerDisplay(false)}
            onOpenSettings={
              onOpenDisplaySettings
                ? () => {
                    setShowCustomerDisplay(false);
                    onOpenDisplaySettings();
                  }
                : undefined
            }
          />
        </div>
      )}

      {/* PESANAN ONLINE (WEBSITE ORDER) MODAL */}
      {showOnlineOrdersModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-2xl max-h-[85vh] overflow-hidden shadow-2xl flex flex-col">
            <div className="px-6 py-4 bg-gradient-to-r from-[#0B4575] via-[#126AB2] to-[#EC248C] text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-2.5">
                <Globe className="w-5 h-5 text-[#FDD604]" />
                <div>
                  <h3 className="text-sm font-display font-bold">Pesanan Online Website Order</h3>
                  <p className="text-[11px] text-blue-100">
                    Cek status pembayaran QRIS / Transfer lalu muat langsung ke keranjang kasir
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowOnlineOrdersModal(false)}
                className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-3 space-y-2">
              {onlineOrders.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Belum ada pesanan masuk dari Website Order.
                </div>
              ) : (
                onlineOrders.slice(0, 25).map((ord) => {
                  const parsed = parseWebsiteOrderPayload(ord);
                  const payStatus = parsed?.paymentStatus;
                  const isPaid = payStatus === 'dibayar';
                  const isAwaitingAcc = payStatus === 'menunggu_acc';
                  const isRejected = payStatus === 'ditolak';
                  const isDone = ord.status === 'selesai' || ord.status === 'ditolak';
                  return (
                    <div
                      key={ord.id}
                      className={`p-3.5 rounded-2xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isAwaitingAcc
                          ? 'bg-[#FFFBEB] border-[#FDE68A]'
                          : ord.status === 'baru'
                            ? 'bg-pink-50/50 border-[#EC248C]/40'
                            : 'bg-white border-slate-200 hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-num font-extrabold text-[#126AB2]">{ord.code}</span>
                          <span className="text-[10.5px] text-slate-400">{formatDateTime(ord.date)}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                              ord.status === 'baru'
                                ? 'bg-[#EC248C] text-white'
                                : ord.status === 'menunggu'
                                  ? 'bg-amber-100 text-amber-800'
                                  : ord.status === 'selesai'
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-[#EDF5FC] text-[#126AB2]'
                            }`}
                          >
                            {ord.status}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              isPaid
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : isAwaitingAcc
                                  ? 'bg-[#FFF7CC] text-[#785500] border border-[#FDE68A]'
                                  : isRejected
                                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {isPaid && <CheckCircle2 className="w-3 h-3" />}
                            {parsed?.paymentMethod?.toUpperCase() || ord.accountName || 'WEB'} ·{' '}
                            {isPaid
                              ? 'ACC Lunas'
                              : isAwaitingAcc
                                ? 'Menunggu ACC Kasir'
                                : isRejected
                                  ? 'Bukti Ditolak'
                                  : payStatus === 'cod'
                                    ? 'COD'
                                    : 'Menunggu Bayar'}
                          </span>
                        </div>
                        <div className="font-bold text-slate-900 text-xs">
                          {ord.partnerName || 'Pembeli Web'}{' '}
                          {parsed?.senderName && (isPaid || isAwaitingAcc) ? (
                            <span className="font-normal text-slate-500">(a/n {parsed.senderName})</span>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-slate-600 line-clamp-1">{ord.title}</div>
                        {ord.note && <div className="text-[10.5px] text-slate-400 line-clamp-1">{ord.note}</div>}
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                        <div className="font-num text-sm font-black text-[#0D4678]">{formatRupiah(ord.amount)}</div>
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {(parsed?.paymentProofDataUrl || isAwaitingAcc) && (
                            <button
                              type="button"
                              onClick={() => {
                                setRejectReasonDraft('');
                                setProofPreviewOrder(ord);
                              }}
                              className="h-8 px-2.5 rounded-xl bg-[#EDF5FC] text-[#126AB2] border border-blue-200 font-bold text-[11px] whitespace-nowrap"
                            >
                              {parsed?.paymentProofDataUrl ? 'Lihat Bukti' : 'Cek ACC'}
                            </button>
                          )}
                          {isAwaitingAcc && onVerifyOnlineOrderPayment && (
                            <button
                              type="button"
                              onClick={() => void onVerifyOnlineOrderPayment(ord, 'acc')}
                              className="h-8 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] whitespace-nowrap"
                            >
                              ACC Bayar
                            </button>
                          )}
                          {!isDone && (
                            <button
                              type="button"
                              onClick={() => loadOnlineOrderIntoCart(ord)}
                              className="h-8 px-3 rounded-xl bg-[#126AB2] hover:bg-[#0D528C] text-white font-bold text-[11px] whitespace-nowrap"
                            >
                              Muat ke Kasir
                            </button>
                          )}
                          {ord.status !== 'selesai' && ord.status !== 'ditolak' && onUpdateOnlineOrderStatus && (
                            <button
                              type="button"
                              onClick={() => void onUpdateOnlineOrderStatus(ord, 'ditolak')}
                              className="h-8 px-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 font-bold text-[11px]"
                            >
                              Tolak
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* TRANSFER PROOF / ACC MODAL */}
      {proofPreviewOrder && (() => {
        const parsed = parseWebsiteOrderPayload(proofPreviewOrder);
        if (!parsed) return null;
        return (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/70 p-4">
            <div className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl text-xs">
              <div className="px-5 py-3 bg-[#126AB2] text-white flex items-center justify-between">
                <div>
                  <div className="font-display font-bold text-sm">Verifikasi Bukti — {proofPreviewOrder.code}</div>
                  <div className="text-[11px] text-blue-100">
                    {parsed.paymentMethod.toUpperCase()} · {formatRupiah(proofPreviewOrder.amount)}
                  </div>
                </div>
                <button type="button" onClick={() => setProofPreviewOrder(null)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <div className="text-[10px] text-slate-500">Pembeli</div>
                    <div className="font-bold text-slate-900">{proofPreviewOrder.partnerName || '-'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">Nama Pengirim</div>
                    <div className="font-bold text-slate-900">{parsed.senderName || '-'}</div>
                  </div>
                </div>
                {parsed.paymentProofDataUrl ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-100 p-2 flex items-center justify-center">
                    <img src={parsed.paymentProofDataUrl} alt="Bukti transfer" className="max-h-64 w-auto object-contain rounded-lg" />
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50 p-4 text-center text-amber-800">
                    Tidak ada lampiran gambar bukti. Cek mutasi QRIS / rekening sebelum ACC.
                  </div>
                )}
                {parsed.paymentStatus === 'menunggu_acc' && onVerifyOnlineOrderPayment && (
                  <div className="space-y-2">
                    <input
                      value={rejectReasonDraft}
                      onChange={(e) => setRejectReasonDraft(e.target.value)}
                      placeholder="Alasan penolakan (opsional jika ditolak)"
                      className="w-full h-9 px-3 border border-slate-200 rounded-xl"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await onVerifyOnlineOrderPayment(proofPreviewOrder, 'tolak', rejectReasonDraft.trim());
                          setProofPreviewOrder(null);
                        }}
                        className="h-9 rounded-xl border border-rose-300 bg-rose-50 text-rose-700 font-bold hover:bg-rose-100"
                      >
                        Tolak Bukti
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await onVerifyOnlineOrderPayment(proofPreviewOrder, 'acc');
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

      {/* HELD CARTS MODAL */}
      {showHeld && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
              <h3 className="text-sm font-display font-bold text-slate-900">Daftar Antrean Transaksi (Pending)</h3>
              <button
                type="button"
                onClick={() => setShowHeld(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {heldCarts.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">Tidak ada antrean tertunda.</div>
              ) : (
                heldCarts.map((hc) => (
                  <div key={hc.id} className="px-6 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/60">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{hc.label}</div>
                      <div className="text-xs text-slate-500 font-num">
                        {hc.savedAt} · {hc.items.length} item ·{' '}
                        {formatRupiah(hc.items.reduce((a, b) => a + b.subtotal, 0))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => restoreHeldCart(hc)}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#126AB2] rounded-xl hover:bg-[#0D528C] shadow-xs whitespace-nowrap"
                    >
                      Panggil
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
