import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { clampStr, generateDocId, generateInvoiceNo, todayDateInput } from './format';
import {
  enqueueOfflineOp,
  flushOfflineQueue,
  isTransientFirestoreError,
  loadLocalBundleSnapshot,
  saveLocalBundleSnapshot,
  type OfflineQueueItem,
} from './offlineQueue';
import type {
  ActivityLog,
  Attendance,
  Branch,
  BranchTransfer,
  CashAccount,
  CashFlow,
  CashierShift,
  Category,
  Customer,
  DebtPayment,
  Employee,
  ModuleKey,
  ModuleRecord,
  Product,
  Purchase,
  PurchaseOrder,
  ReturnRecord,
  Sale,
  SalesRep,
  StockMovement,
  StoreProfile,
  Supplier,
  Unit,
} from '../types';

export interface StoreBundle {
  profile: StoreProfile | null;
  branches: Branch[];
  categories: Category[];
  units: Unit[];
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  salesReps: SalesRep[];
  employees: Employee[];
  attendance: Attendance[];
  cashAccounts: CashAccount[];
  sales: Sale[];
  purchaseOrders: PurchaseOrder[];
  purchases: Purchase[];
  returns: ReturnRecord[];
  cashFlows: CashFlow[];
  debtPayments: DebtPayment[];
  branchTransfers: BranchTransfer[];
  stockMovements: StockMovement[];
  shifts: CashierShift[];
  moduleRecords: ModuleRecord[];
  activityLogs: ActivityLog[];
}

function storeCol(uid: string, name: string) {
  return collection(db, 'stores', uid, name);
}

function storeDoc(uid: string, name: string, id: string) {
  return doc(db, 'stores', uid, name, id);
}

async function fetchList<T>(uid: string, colName: string, maxItems = 200, orderField?: string): Promise<T[]> {
  const path = `stores/${uid}/${colName}`;
  try {
    const constraints = [where('ownerId', '==', uid), limit(maxItems)];
    const q = orderField
      ? query(storeCol(uid, colName), where('ownerId', '==', uid), orderBy(orderField, 'desc'), limit(maxItems))
      : query(storeCol(uid, colName), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Omit<T, 'id'>), id: d.id }) as T);
  } catch (err) {
    // Fallback without orderBy if index isn't ready
    if (orderField) {
      try {
        const q = query(storeCol(uid, colName), where('ownerId', '==', uid), limit(maxItems));
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({ ...(d.data() as Omit<T, 'id'>), id: d.id }) as T);
      } catch (inner) {
        handleFirestoreError(inner, OperationType.LIST, path);
      }
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function loadStoreBundle(uid: string): Promise<StoreBundle> {
  const profilePath = `stores/${uid}`;
  let profile: StoreProfile | null = null;
  try {
    const snap = await getDoc(doc(db, 'stores', uid));
    if (snap.exists()) {
      profile = { ...(snap.data() as Omit<StoreProfile, 'id'>), id: snap.id };
    }
  } catch (err) {
    if (isTransientFirestoreError(err)) {
      const cached = loadLocalBundleSnapshot<StoreBundle>(uid);
      if (cached) return cached;
    }
    handleFirestoreError(err, OperationType.GET, profilePath);
  }

  if (!profile) {
    const defaultProfile = {
      ownerId: uid,
      name: 'RFD Store',
      tagline: 'RFD Retail — Minimarket & Grosir Kebutuhan Harian',
      address: 'Jl. Merdeka No. 12, Indonesia',
      phone: '0812-3456-7890',
      receiptFooter: 'Terima kasih telah berbelanja di RFD Store. Barang yang sudah dibeli dapat ditukar maks. 3 hari.',
      taxEnabled: false,
      taxRate: 11,
      pointsPerRupiah: 10000,
      paperSize: '58mm' as const,
      demoSeeded: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'stores', uid), defaultProfile);
      profile = {
        id: uid,
        ownerId: uid,
        name: defaultProfile.name,
        tagline: defaultProfile.tagline,
        address: defaultProfile.address,
        phone: defaultProfile.phone,
        receiptFooter: defaultProfile.receiptFooter,
        taxEnabled: defaultProfile.taxEnabled,
        taxRate: defaultProfile.taxRate,
        pointsPerRupiah: defaultProfile.pointsPerRupiah,
        paperSize: defaultProfile.paperSize,
        demoSeeded: false,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, profilePath);
    }
  }

  const [
    branches,
    categories,
    units,
    products,
    customers,
    suppliers,
    salesReps,
    employees,
    attendance,
    cashAccounts,
    sales,
    purchaseOrders,
    purchases,
    returns,
    cashFlows,
    debtPayments,
    branchTransfers,
    stockMovements,
    shifts,
    moduleRecords,
    activityLogs,
  ] = await Promise.all([
    fetchList<Branch>(uid, 'branches', 40),
    fetchList<Category>(uid, 'categories', 80),
    fetchList<Unit>(uid, 'units', 60),
    fetchList<Product>(uid, 'products', 250),
    fetchList<Customer>(uid, 'customers', 200),
    fetchList<Supplier>(uid, 'suppliers', 100),
    fetchList<SalesRep>(uid, 'salesReps', 60),
    fetchList<Employee>(uid, 'employees', 60),
    fetchList<Attendance>(uid, 'attendance', 80),
    fetchList<CashAccount>(uid, 'cashAccounts', 40),
    fetchList<Sale>(uid, 'sales', 200),
    fetchList<PurchaseOrder>(uid, 'purchaseOrders', 80),
    fetchList<Purchase>(uid, 'purchases', 120),
    fetchList<ReturnRecord>(uid, 'returns', 80),
    fetchList<CashFlow>(uid, 'cashFlows', 150),
    fetchList<DebtPayment>(uid, 'debtPayments', 80),
    fetchList<BranchTransfer>(uid, 'branchTransfers', 60),
    fetchList<StockMovement>(uid, 'stockMovements', 100),
    fetchList<CashierShift>(uid, 'shifts', 60),
    fetchList<ModuleRecord>(uid, 'moduleRecords', 250),
    fetchList<ActivityLog>(uid, 'activityLogs', 50),
  ]);

  const sortByStr = <T,>(list: T[], getter: (x: T) => string) =>
    [...list].sort((a, b) => getter(b).localeCompare(getter(a)));

  const resultBundle = {
    profile,
    branches,
    categories,
    units,
    products: [...products].sort((a, b) => a.name.localeCompare(b.name)),
    customers: [...customers].sort((a, b) => a.name.localeCompare(b.name)),
    suppliers: [...suppliers].sort((a, b) => a.name.localeCompare(b.name)),
    salesReps: [...salesReps].sort((a, b) => a.name.localeCompare(b.name)),
    employees,
    attendance: sortByStr(attendance, (x) => `${x.date} ${x.clockIn}`),
    cashAccounts,
    sales: sortByStr(sales, (x) => x.soldAt),
    purchaseOrders: sortByStr(purchaseOrders, (x) => x.orderedAt),
    purchases: sortByStr(purchases, (x) => x.purchasedAt),
    returns: sortByStr(returns, (x) => x.returnedAt),
    cashFlows: sortByStr(cashFlows, (x) => x.transactedAt),
    debtPayments: sortByStr(debtPayments, (x) => x.paidAt),
    branchTransfers: sortByStr(branchTransfers, (x) => x.transferredAt),
    stockMovements: sortByStr(stockMovements, (x) => x.movedAt),
    shifts: sortByStr(shifts, (x) => x.openedAt),
    moduleRecords: sortByStr(moduleRecords, (x) => x.date),
    activityLogs: sortByStr(activityLogs, (x) => x.loggedAt),
  };
  saveLocalBundleSnapshot(uid, resultBundle);
  return resultBundle;
}

const DEFAULT_COLLECTION_LIMITS: Record<keyof Omit<StoreBundle, 'profile'>, number> = {
  branches: 40,
  categories: 80,
  units: 60,
  products: 250,
  customers: 200,
  suppliers: 100,
  salesReps: 60,
  employees: 60,
  attendance: 80,
  cashAccounts: 40,
  sales: 200,
  purchaseOrders: 80,
  purchases: 120,
  returns: 80,
  cashFlows: 150,
  debtPayments: 80,
  branchTransfers: 60,
  stockMovements: 100,
  shifts: 60,
  moduleRecords: 250,
  activityLogs: 50,
};

export async function refreshStoreCollection<K extends keyof Omit<StoreBundle, 'profile'>>(
  uid: string,
  colKey: K,
  maxItems?: number,
): Promise<StoreBundle[K]> {
  const limitCount = maxItems ?? DEFAULT_COLLECTION_LIMITS[colKey] ?? 100;
  const rows = await fetchList<Record<string, unknown>>(uid, colKey, limitCount);
  const sortByStr = (list: Record<string, unknown>[], getter: (x: Record<string, unknown>) => string) =>
    [...list].sort((a, b) => getter(b).localeCompare(getter(a)));

  if (colKey === 'products' || colKey === 'customers' || colKey === 'suppliers' || colKey === 'salesReps') {
    return ([...rows].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')))) as unknown as StoreBundle[K];
  }
  if (colKey === 'sales') return sortByStr(rows, (x) => String(x.soldAt || '')) as unknown as StoreBundle[K];
  if (colKey === 'purchases') return sortByStr(rows, (x) => String(x.purchasedAt || '')) as unknown as StoreBundle[K];
  if (colKey === 'purchaseOrders') return sortByStr(rows, (x) => String(x.orderedAt || '')) as unknown as StoreBundle[K];
  if (colKey === 'returns') return sortByStr(rows, (x) => String(x.returnedAt || '')) as unknown as StoreBundle[K];
  if (colKey === 'cashFlows') return sortByStr(rows, (x) => String(x.transactedAt || '')) as unknown as StoreBundle[K];
  if (colKey === 'debtPayments') return sortByStr(rows, (x) => String(x.paidAt || '')) as unknown as StoreBundle[K];
  if (colKey === 'branchTransfers') return sortByStr(rows, (x) => String(x.transferredAt || '')) as unknown as StoreBundle[K];
  if (colKey === 'stockMovements') return sortByStr(rows, (x) => String(x.movedAt || '')) as unknown as StoreBundle[K];
  if (colKey === 'shifts') return sortByStr(rows, (x) => String(x.openedAt || '')) as unknown as StoreBundle[K];
  if (colKey === 'moduleRecords') return sortByStr(rows, (x) => String(x.date || '')) as unknown as StoreBundle[K];
  if (colKey === 'activityLogs') return sortByStr(rows, (x) => String(x.loggedAt || '')) as unknown as StoreBundle[K];
  if (colKey === 'attendance') return sortByStr(rows, (x) => `${String(x.date || '')} ${String(x.clockIn || '')}`) as unknown as StoreBundle[K];
  return rows as unknown as StoreBundle[K];
}

export async function saveStoreProfile(
  uid: string,
  data: Omit<StoreProfile, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  options?: { skipQueue?: boolean },
): Promise<void> {
  const path = `stores/${uid}`;
  const runOnline = async () => {
    await updateDoc(doc(db, 'stores', uid), {
      name: clampStr(data.name, 120) || 'Toko Saya',
      tagline: clampStr(data.tagline, 160),
      address: clampStr(data.address, 300),
      phone: clampStr(data.phone, 40),
      receiptFooter: clampStr(data.receiptFooter, 240),
      taxEnabled: Boolean(data.taxEnabled),
      taxRate: Math.max(0, Math.min(100, Number(data.taxRate) || 0)),
      pointsPerRupiah: Math.max(0, Number(data.pointsPerRupiah) || 10000),
      paperSize: data.paperSize === '80mm' ? '80mm' : '58mm',
      ...(typeof data.demoSeeded === 'boolean' ? { demoSeeded: data.demoSeeded } : {}),
      updatedAt: serverTimestamp(),
    });
  };
  if (!options?.skipQueue && typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueOfflineOp(uid, { kind: 'saveProfile', label: 'Profil Toko', payload: { data } });
    return;
  }
  try {
    await runOnline();
  } catch (err) {
    if (!options?.skipQueue && isTransientFirestoreError(err)) {
      enqueueOfflineOp(uid, { kind: 'saveProfile', label: 'Profil Toko', payload: { data } });
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// Generic CRUD helpers for master tables
export async function upsertEntity<T extends { id?: string }>(
  uid: string,
  colName: string,
  payload: Record<string, unknown>,
  existingId?: string,
  options?: { skipQueue?: boolean; fixedId?: string; forceCreate?: boolean },
): Promise<string> {
  const id = existingId || options?.fixedId || generateDocId(colName.slice(0, 4));
  const path = `stores/${uid}/${colName}/${id}`;
  const isUpdate = Boolean(existingId) && !options?.forceCreate;
  const runOnline = async () => {
    if (isUpdate) {
      await updateDoc(storeDoc(uid, colName, id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(storeDoc(uid, colName, id), {
        ...payload,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  };
  if (!options?.skipQueue && typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueOfflineOp(uid, {
      kind: 'upsert',
      label: `${isUpdate ? 'Ubah' : 'Tambah'} ${colName}`,
      payload: { colName, payload, id, isUpdate },
    });
    return id;
  }
  try {
    await runOnline();
    return id;
  } catch (err) {
    if (!options?.skipQueue && isTransientFirestoreError(err)) {
      enqueueOfflineOp(uid, {
        kind: 'upsert',
        label: `${isUpdate ? 'Ubah' : 'Tambah'} ${colName}`,
        payload: { colName, payload, id, isUpdate },
      });
      return id;
    }
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeEntity(
  uid: string,
  colName: string,
  id: string,
  options?: { skipQueue?: boolean },
): Promise<void> {
  const path = `stores/${uid}/${colName}/${id}`;
  if (!options?.skipQueue && typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueOfflineOp(uid, {
      kind: 'delete',
      label: `Hapus ${colName}`,
      payload: { colName, id },
    });
    return;
  }
  try {
    await deleteDoc(storeDoc(uid, colName, id));
  } catch (err) {
    if (!options?.skipQueue && isTransientFirestoreError(err)) {
      enqueueOfflineOp(uid, {
        kind: 'delete',
        label: `Hapus ${colName}`,
        payload: { colName, id },
      });
      return;
    }
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Generic module record persistence for RFD Retail extended modules
export async function saveModuleRecord(
  uid: string,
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
  existingId?: string,
  options?: { skipQueue?: boolean; fixedId?: string; forceCreate?: boolean },
): Promise<string> {
  const id = existingId || options?.fixedId || generateDocId(data.module.slice(0, 4));
  const path = `stores/${uid}/moduleRecords/${id}`;
  const isUpdate = Boolean(existingId) && !options?.forceCreate;
  const cleanPayload = {
    code: clampStr(data.code, 64) || id.toUpperCase().slice(0, 12),
    title: clampStr(data.title, 200) || '-',
    partnerName: clampStr(data.partnerName, 160),
    status: clampStr(data.status, 48) || 'aktif',
    amount: Number.isFinite(Number(data.amount)) ? Number(data.amount) : 0,
    secondaryAmount: Number.isFinite(Number(data.secondaryAmount)) ? Number(data.secondaryAmount) : 0,
    date: clampStr(data.date, 40) || new Date().toISOString(),
    dueDate: clampStr(data.dueDate, 40),
    branchId: clampStr(data.branchId, 128),
    accountName: clampStr(data.accountName, 120),
    note: clampStr(data.note, 500),
    payloadJson: (data.payloadJson || '').slice(0, 250000),
  };
  if (!options?.skipQueue && typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueOfflineOp(uid, {
      kind: 'saveModule',
      label: `Simpan ${data.code || data.module}`,
      payload: { data, id, isUpdate },
    });
    return id;
  }
  try {
    if (isUpdate) {
      await updateDoc(storeDoc(uid, 'moduleRecords', id), {
        ...cleanPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(storeDoc(uid, 'moduleRecords', id), {
        ...cleanPayload,
        module: data.module,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    if (!options?.skipQueue && isTransientFirestoreError(err)) {
      enqueueOfflineOp(uid, {
        kind: 'saveModule',
        label: `Simpan ${data.code || data.module}`,
        payload: { data, id, isUpdate },
      });
      return id;
    }
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteModuleRecord(uid: string, id: string, options?: { skipQueue?: boolean }): Promise<void> {
  return removeEntity(uid, 'moduleRecords', id, options);
}

export async function logActivity(
  uid: string,
  entry: { action: string; module: string; detail: string; userName: string; refNo?: string },
): Promise<void> {
  const id = generateDocId('log');
  try {
    await setDoc(storeDoc(uid, 'activityLogs', id), {
      ownerId: uid,
      action: clampStr(entry.action, 60) || 'UPDATE',
      module: clampStr(entry.module, 60) || 'Sistem',
      detail: clampStr(entry.detail, 300) || '-',
      userName: clampStr(entry.userName, 120) || 'Owner',
      refNo: clampStr(entry.refNo, 64),
      loggedAt: new Date().toISOString(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log write
  }
}

// Atomic Sale Checkout
export async function createSaleAtomic(params: {
  uid: string;
  sale: Omit<Sale, 'id' | 'ownerId'>;
  products: Product[];
  customer?: Customer;
  activeShift?: CashierShift;
  skipQueue?: boolean;
  saleId?: string;
}): Promise<Sale> {
  const { uid, sale, products, customer, activeShift } = params;
  const saleId = params.saleId || generateDocId('sale');
  const batch = writeBatch(db);

  batch.set(storeDoc(uid, 'sales', saleId), {
    ownerId: uid,
    invoiceNo: clampStr(sale.invoiceNo, 60),
    branchId: clampStr(sale.branchId, 128),
    branchName: clampStr(sale.branchName, 120),
    customerId: clampStr(sale.customerId, 128),
    customerName: clampStr(sale.customerName, 120),
    cashierName: clampStr(sale.cashierName, 120),
    salesRepId: clampStr(sale.salesRepId, 128),
    salesRepName: clampStr(sale.salesRepName, 120),
    commissionAmount: Math.max(0, Number(sale.commissionAmount || 0)),
    items: sale.items.slice(0, 50),
    subtotal: Math.max(0, Number(sale.subtotal)),
    discountTotal: Math.max(0, Number(sale.discountTotal)),
    taxAmount: Math.max(0, Number(sale.taxAmount)),
    grandTotal: Math.max(0, Number(sale.grandTotal)),
    costTotal: Math.max(0, Number(sale.costTotal)),
    paidAmount: Math.max(0, Number(sale.paidAmount)),
    changeAmount: Math.max(0, Number(sale.changeAmount)),
    remainingAmount: Math.max(0, Number(sale.remainingAmount)),
    paymentMethod: sale.paymentMethod,
    paymentStatus: sale.paymentStatus,
    dueDate: clampStr(sale.dueDate, 30),
    pointsEarned: Math.max(0, Number(sale.pointsEarned || 0)),
    pointsUsed: Math.max(0, Number(sale.pointsUsed || 0)),
    note: clampStr(sale.note, 300),
    soldAt: sale.soldAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Deduct stock + log movement (skip service items!)
  const stockAccumulator = new Map<string, number>();
  for (const item of sale.items) {
    if (item.isService) continue;
    stockAccumulator.set(item.productId, (stockAccumulator.get(item.productId) || 0) + item.baseQty);
  }
  stockAccumulator.forEach((totalDeduct, productId) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod || prod.isService) return;
    const afterStock = prod.stock - totalDeduct;
    batch.update(storeDoc(uid, 'products', productId), {
      stock: afterStock,
      updatedAt: serverTimestamp(),
    });
    const movId = generateDocId('mov');
    batch.set(storeDoc(uid, 'stockMovements', movId), {
      ownerId: uid,
      refNo: clampStr(sale.invoiceNo, 60),
      movementType: 'keluar',
      productId,
      productName: clampStr(prod.name, 160),
      branchId: clampStr(sale.branchId, 128),
      qtyChange: -totalDeduct,
      stockBefore: prod.stock,
      stockAfter: afterStock,
      reason: `Penjualan ${sale.invoiceNo}`,
      operatorName: clampStr(sale.cashierName, 120),
      movedAt: sale.soldAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  // Update customer points & receivable
  if (customer) {
    const nextPoints = Math.max(0, customer.points - (sale.pointsUsed || 0) + (sale.pointsEarned || 0));
    const nextReceivable = Math.max(0, customer.receivableBalance + sale.remainingAmount);
    batch.update(storeDoc(uid, 'customers', customer.id), {
      points: nextPoints,
      receivableBalance: nextReceivable,
      updatedAt: serverTimestamp(),
    });
  }

  // Record cash inflow for paid portion (non-credit)
  const effectivePaid = Math.max(0, Math.min(sale.grandTotal, sale.paidAmount));
  if (effectivePaid > 0 && sale.paymentMethod !== 'piutang') {
    const cfId = generateDocId('cf');
    batch.set(storeDoc(uid, 'cashFlows', cfId), {
      ownerId: uid,
      refNo: clampStr(sale.invoiceNo, 60),
      flowType: 'masuk',
      accountId: '',
      accountName:
        sale.paymentMethod === 'tunai'
          ? 'Kas Laci Toko'
          : sale.paymentMethod === 'qris' || sale.paymentMethod === 'ewallet'
            ? 'QRIS / E-Wallet'
            : 'Transfer Bank',
      category: 'Penjualan POS',
      amount: effectivePaid,
      description: `Penjualan ${sale.invoiceNo} - ${sale.customerName}`,
      branchId: clampStr(sale.branchId, 128),
      transactedAt: sale.soldAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else if (effectivePaid > 0 && sale.paymentMethod === 'piutang') {
    const cfId = generateDocId('cf');
    batch.set(storeDoc(uid, 'cashFlows', cfId), {
      ownerId: uid,
      refNo: clampStr(sale.invoiceNo, 60),
      flowType: 'masuk',
      accountId: '',
      accountName: 'Kas Laci Toko',
      category: 'DP Penjualan Kredit',
      amount: effectivePaid,
      description: `DP Piutang ${sale.invoiceNo} - ${sale.customerName}`,
      branchId: clampStr(sale.branchId, 128),
      transactedAt: sale.soldAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Update active cashier shift totals
  if (activeShift && activeShift.status === 'buka') {
    const addCash = sale.paymentMethod === 'tunai' ? effectivePaid : sale.paymentMethod === 'piutang' ? effectivePaid : 0;
    const addNonCash =
      sale.paymentMethod === 'transfer' || sale.paymentMethod === 'qris' || sale.paymentMethod === 'ewallet'
        ? effectivePaid
        : 0;
    const nextCashSales = activeShift.cashSales + addCash;
    const nextNonCashSales = activeShift.nonCashSales + addNonCash;
    batch.update(storeDoc(uid, 'shifts', activeShift.id), {
      cashSales: nextCashSales,
      nonCashSales: nextNonCashSales,
      expectedCash: activeShift.openingCash + nextCashSales + activeShift.cashIn - activeShift.cashOut,
      updatedAt: serverTimestamp(),
    });
  }

  if (!params.skipQueue && typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueOfflineOp(uid, {
      kind: 'saleAtomic',
      label: `Penjualan ${sale.invoiceNo}`,
      payload: { ...params, saleId },
    });
    return { ...sale, id: saleId, ownerId: uid };
  }
  try {
    await batch.commit();
    return { ...sale, id: saleId, ownerId: uid };
  } catch (err) {
    if (!params.skipQueue && isTransientFirestoreError(err)) {
      enqueueOfflineOp(uid, {
        kind: 'saleAtomic',
        label: `Penjualan ${sale.invoiceNo}`,
        payload: { ...params, saleId },
      });
      return { ...sale, id: saleId, ownerId: uid };
    }
    handleFirestoreError(err, OperationType.WRITE, `stores/${uid}/sales/${saleId}`);
  }
}

// Atomic Purchase Entry
export async function createPurchaseAtomic(params: {
  uid: string;
  purchase: Omit<Purchase, 'id' | 'ownerId'>;
  products: Product[];
  supplier?: Supplier;
  poId?: string;
  operatorName?: string;
  skipQueue?: boolean;
  purchaseId?: string;
}): Promise<Purchase> {
  const { uid, purchase, products, supplier, poId, operatorName } = params;
  const purchaseId = params.purchaseId || generateDocId('pur');
  const batch = writeBatch(db);

  batch.set(storeDoc(uid, 'purchases', purchaseId), {
    ownerId: uid,
    invoiceNo: clampStr(purchase.invoiceNo, 60),
    branchId: clampStr(purchase.branchId, 128),
    deptCode: clampStr(purchase.deptCode || 'UTM', 20),
    poNo: clampStr(purchase.poNo || '', 60),
    supplierId: clampStr(purchase.supplierId, 128),
    supplierName: clampStr(purchase.supplierName, 120),
    items: purchase.items.slice(0, 50),
    subtotal: Math.max(0, Number(purchase.subtotal)),
    discountPct: Math.max(0, Math.min(100, Number(purchase.discountPct || 0))),
    discountTotal: Math.max(0, Number(purchase.discountTotal)),
    ppnMode: purchase.ppnMode === 'include' || purchase.ppnMode === 'exclude' ? purchase.ppnMode : 'non',
    taxAmount: Math.max(0, Number(purchase.taxAmount || 0)),
    otherFee: Math.max(0, Number(purchase.otherFee || 0)),
    dpPo: Math.max(0, Number(purchase.dpPo || 0)),
    depositUsed: Math.max(0, Number(purchase.depositUsed || 0)),
    grandTotal: Math.max(0, Number(purchase.grandTotal)),
    paidAmount: Math.max(0, Number(purchase.paidAmount)),
    remainingAmount: Math.max(0, Number(purchase.remainingAmount)),
    paymentMethod: purchase.paymentMethod,
    paymentStatus: purchase.paymentStatus,
    dueDate: clampStr(purchase.dueDate, 30),
    note: clampStr(purchase.note, 300),
    purchasedAt: purchase.purchasedAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (poId) {
    batch.update(storeDoc(uid, 'purchaseOrders', poId), {
      status: 'diterima',
      updatedAt: serverTimestamp(),
    });
  }

  // Increase stock + update HPP + log movement
  for (const item of purchase.items) {
    const prod = products.find((p) => p.id === item.productId);
    if (!prod) continue;
    const afterStock = prod.stock + item.qty;
    batch.update(storeDoc(uid, 'products', item.productId), {
      stock: afterStock,
      purchasePrice: item.costPrice > 0 ? item.costPrice : prod.purchasePrice,
      updatedAt: serverTimestamp(),
    });
    const movId = generateDocId('mov');
    batch.set(storeDoc(uid, 'stockMovements', movId), {
      ownerId: uid,
      refNo: clampStr(purchase.invoiceNo, 60),
      movementType: 'masuk',
      productId: item.productId,
      productName: clampStr(prod.name, 160),
      branchId: clampStr(purchase.branchId, 128),
      qtyChange: item.qty,
      stockBefore: prod.stock,
      stockAfter: afterStock,
      reason: `Pembelian ${purchase.invoiceNo}`,
      operatorName: clampStr(operatorName || 'Admin', 120),
      movedAt: purchase.purchasedAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (supplier && purchase.remainingAmount > 0) {
    batch.update(storeDoc(uid, 'suppliers', supplier.id), {
      payableBalance: Math.max(0, supplier.payableBalance + purchase.remainingAmount),
      updatedAt: serverTimestamp(),
    });
  }

  if (purchase.paidAmount > 0) {
    const cfId = generateDocId('cf');
    batch.set(storeDoc(uid, 'cashFlows', cfId), {
      ownerId: uid,
      refNo: clampStr(purchase.invoiceNo, 60),
      flowType: 'keluar',
      accountId: '',
      accountName: purchase.paymentMethod === 'transfer' ? 'Transfer Bank' : 'Kas Laci Toko',
      category: 'Pembelian Stok',
      amount: purchase.paidAmount,
      description: `Pembelian ${purchase.invoiceNo} - ${purchase.supplierName}`,
      branchId: clampStr(purchase.branchId, 128),
      transactedAt: purchase.purchasedAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (!params.skipQueue && typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueOfflineOp(uid, {
      kind: 'purchaseAtomic',
      label: `Pembelian ${purchase.invoiceNo}`,
      payload: { ...params, purchaseId },
    });
    return { ...purchase, id: purchaseId, ownerId: uid };
  }
  try {
    await batch.commit();
    return { ...purchase, id: purchaseId, ownerId: uid };
  } catch (err) {
    if (!params.skipQueue && isTransientFirestoreError(err)) {
      enqueueOfflineOp(uid, {
        kind: 'purchaseAtomic',
        label: `Pembelian ${purchase.invoiceNo}`,
        payload: { ...params, purchaseId },
      });
      return { ...purchase, id: purchaseId, ownerId: uid };
    }
    handleFirestoreError(err, OperationType.WRITE, `stores/${uid}/purchases/${purchaseId}`);
  }
}

// Atomic Return Record
export async function createReturnAtomic(params: {
  uid: string;
  record: Omit<ReturnRecord, 'id' | 'ownerId'>;
  products: Product[];
  skipQueue?: boolean;
  retId?: string;
}): Promise<ReturnRecord> {
  const { uid, record, products } = params;
  const retId = params.retId || generateDocId('ret');
  const batch = writeBatch(db);

  batch.set(storeDoc(uid, 'returns', retId), {
    ownerId: uid,
    returnNo: clampStr(record.returnNo, 60),
    returnType: record.returnType,
    refInvoiceNo: clampStr(record.refInvoiceNo, 60),
    refId: clampStr(record.refId, 128),
    partnerName: clampStr(record.partnerName, 120),
    branchId: clampStr(record.branchId, 128),
    items: record.items.slice(0, 50),
    totalAmount: Math.max(0, Number(record.totalAmount)),
    reason: clampStr(record.reason, 300),
    refundMethod: record.refundMethod,
    returnedAt: record.returnedAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const item of record.items) {
    const prod = products.find((p) => p.id === item.productId);
    if (!prod) continue;
    const delta = record.returnType === 'penjualan' ? item.qty : -item.qty;
    const afterStock = Math.max(0, prod.stock + delta);
    batch.update(storeDoc(uid, 'products', item.productId), {
      stock: afterStock,
      updatedAt: serverTimestamp(),
    });
    const movId = generateDocId('mov');
    batch.set(storeDoc(uid, 'stockMovements', movId), {
      ownerId: uid,
      refNo: clampStr(record.returnNo, 60),
      movementType: 'retur',
      productId: item.productId,
      productName: clampStr(prod.name, 160),
      branchId: clampStr(record.branchId, 128),
      qtyChange: delta,
      stockBefore: prod.stock,
      stockAfter: afterStock,
      reason: `Retur ${record.returnType}: ${record.reason || record.refInvoiceNo || ''}`.slice(0, 240),
      operatorName: 'Admin',
      movedAt: record.returnedAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (record.refundMethod !== 'potong_saldo' && record.totalAmount > 0) {
    const cfId = generateDocId('cf');
    batch.set(storeDoc(uid, 'cashFlows', cfId), {
      ownerId: uid,
      refNo: clampStr(record.returnNo, 60),
      flowType: record.returnType === 'penjualan' ? 'keluar' : 'masuk',
      accountId: '',
      accountName: record.refundMethod === 'transfer' ? 'Transfer Bank' : 'Kas Laci Toko',
      category: record.returnType === 'penjualan' ? 'Retur Penjualan' : 'Retur Pembelian',
      amount: record.totalAmount,
      description: `Retur ${record.returnNo} - ${record.partnerName}`,
      branchId: clampStr(record.branchId, 128),
      transactedAt: record.returnedAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  if (record.refId) {
    if (record.returnType === 'penjualan') {
      batch.update(storeDoc(uid, 'sales', record.refId), {
        paymentStatus: 'retur',
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(storeDoc(uid, 'purchases', record.refId), {
        paymentStatus: 'retur',
        updatedAt: serverTimestamp(),
      });
    }
  }

  if (!params.skipQueue && typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueOfflineOp(uid, {
      kind: 'returnAtomic',
      label: `Retur ${record.returnNo}`,
      payload: { ...params, retId },
    });
    return { ...record, id: retId, ownerId: uid };
  }
  try {
    await batch.commit();
    return { ...record, id: retId, ownerId: uid };
  } catch (err) {
    if (!params.skipQueue && isTransientFirestoreError(err)) {
      enqueueOfflineOp(uid, {
        kind: 'returnAtomic',
        label: `Retur ${record.returnNo}`,
        payload: { ...params, retId },
      });
      return { ...record, id: retId, ownerId: uid };
    }
    handleFirestoreError(err, OperationType.WRITE, `stores/${uid}/returns/${retId}`);
  }
}

// Atomic Debt Payment (Hutang / Piutang)
export async function recordDebtPaymentAtomic(params: {
  uid: string;
  debtType: 'piutang' | 'hutang';
  refDocId: string;
  refInvoiceNo: string;
  partnerId?: string;
  partnerName: string;
  currentPaid: number;
  currentRemaining: number;
  partnerBalance?: number;
  amount: number;
  paymentMethod: 'tunai' | 'transfer' | 'qris';
  branchId: string;
  note?: string;
  skipQueue?: boolean;
  payId?: string;
  refNo?: string;
  paidAt?: string;
}): Promise<DebtPayment> {
  const {
    uid,
    debtType,
    refDocId,
    refInvoiceNo,
    partnerId,
    partnerName,
    currentPaid,
    currentRemaining,
    partnerBalance,
    amount,
    paymentMethod,
    branchId,
    note,
  } = params;

  const payId = params.payId || generateDocId('pay');
  const refNo = params.refNo || generateInvoiceNo(debtType === 'piutang' ? 'BYR-PT' : 'BYR-HT');
  const paidAt = params.paidAt || new Date().toISOString();
  const safeAmt = Math.min(Math.max(0, amount), Math.max(0, currentRemaining));
  const nextRemaining = Math.max(0, currentRemaining - safeAmt);
  const nextPaid = currentPaid + safeAmt;
  const batch = writeBatch(db);

  const paymentDoc: Omit<DebtPayment, 'id' | 'ownerId'> = {
    refNo,
    debtType,
    refDocId,
    refInvoiceNo,
    partnerId: partnerId || '',
    partnerName,
    amount: safeAmt,
    paymentMethod,
    note: clampStr(note, 240),
    paidAt,
  };

  batch.set(storeDoc(uid, 'debtPayments', payId), {
    ...paymentDoc,
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (debtType === 'piutang') {
    batch.update(storeDoc(uid, 'sales', refDocId), {
      paidAmount: nextPaid,
      remainingAmount: nextRemaining,
      paymentStatus: nextRemaining <= 0 ? 'lunas' : 'belum_lunas',
      updatedAt: serverTimestamp(),
    });
    if (partnerId && typeof partnerBalance === 'number') {
      batch.update(storeDoc(uid, 'customers', partnerId), {
        receivableBalance: Math.max(0, partnerBalance - safeAmt),
        updatedAt: serverTimestamp(),
      });
    }
  } else {
    batch.update(storeDoc(uid, 'purchases', refDocId), {
      paidAmount: nextPaid,
      remainingAmount: nextRemaining,
      paymentStatus: nextRemaining <= 0 ? 'lunas' : 'belum_lunas',
      updatedAt: serverTimestamp(),
    });
    if (partnerId && typeof partnerBalance === 'number') {
      batch.update(storeDoc(uid, 'suppliers', partnerId), {
        payableBalance: Math.max(0, partnerBalance - safeAmt),
        updatedAt: serverTimestamp(),
      });
    }
  }

  const cfId = generateDocId('cf');
  batch.set(storeDoc(uid, 'cashFlows', cfId), {
    ownerId: uid,
    refNo,
    flowType: debtType === 'piutang' ? 'masuk' : 'keluar',
    accountId: '',
    accountName: paymentMethod === 'tunai' ? 'Kas Laci Toko' : paymentMethod === 'qris' ? 'QRIS / E-Wallet' : 'Transfer Bank',
    category: debtType === 'piutang' ? 'Pelunasan Piutang' : 'Pembayaran Hutang',
    amount: safeAmt,
    description: `${debtType === 'piutang' ? 'Terima piutang' : 'Bayar hutang'} ${refInvoiceNo} - ${partnerName}`,
    branchId: clampStr(branchId, 128),
    transactedAt: paidAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (!params.skipQueue && typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueOfflineOp(uid, {
      kind: 'debtPaymentAtomic',
      label: `Bayar ${debtType === 'piutang' ? 'Piutang' : 'Hutang'} ${refInvoiceNo}`,
      payload: { ...params, payId, refNo, paidAt },
    });
    return { ...paymentDoc, id: payId, ownerId: uid };
  }
  try {
    await batch.commit();
    return { ...paymentDoc, id: payId, ownerId: uid };
  } catch (err) {
    if (!params.skipQueue && isTransientFirestoreError(err)) {
      enqueueOfflineOp(uid, {
        kind: 'debtPaymentAtomic',
        label: `Bayar ${debtType === 'piutang' ? 'Piutang' : 'Hutang'} ${refInvoiceNo}`,
        payload: { ...params, payId, refNo, paidAt },
      });
      return { ...paymentDoc, id: payId, ownerId: uid };
    }
    handleFirestoreError(err, OperationType.WRITE, `stores/${uid}/debtPayments/${payId}`);
  }
}

// Stock Opname / Pemakaian Barang / Penyesuaian
export async function adjustStockAtomic(params: {
  uid: string;
  product: Product;
  movementType: 'opname' | 'pemakaian' | 'masuk' | 'keluar';
  qtyInput: number; // for opname: actual stock count; for others: positive delta
  branchId: string;
  reason: string;
  operatorName: string;
  skipQueue?: boolean;
  movId?: string;
  refNo?: string;
  movedAt?: string;
}): Promise<{ nextStock: number; movement: StockMovement }> {
  const { uid, product, movementType, qtyInput, branchId, reason, operatorName } = params;
  const movId = params.movId || generateDocId('mov');
  const refNo = params.refNo || generateInvoiceNo(movementType === 'opname' ? 'OPN' : 'STK');
  const movedAt = params.movedAt || new Date().toISOString();
  const nextStock =
    movementType === 'opname'
      ? Math.max(0, qtyInput)
      : movementType === 'masuk'
        ? product.stock + Math.abs(qtyInput)
        : Math.max(0, product.stock - Math.abs(qtyInput));
  const qtyChange = nextStock - product.stock;

  const batch = writeBatch(db);
  batch.update(storeDoc(uid, 'products', product.id), {
    stock: nextStock,
    updatedAt: serverTimestamp(),
  });
  const mov: Omit<StockMovement, 'id' | 'ownerId'> = {
    refNo,
    movementType,
    productId: product.id,
    productName: product.name,
    branchId,
    qtyChange,
    stockBefore: product.stock,
    stockAfter: nextStock,
    reason: clampStr(reason, 240),
    operatorName: clampStr(operatorName, 120),
    movedAt,
  };
  batch.set(storeDoc(uid, 'stockMovements', movId), {
    ...mov,
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (!params.skipQueue && typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueOfflineOp(uid, {
      kind: 'adjustStockAtomic',
      label: `Stok ${product.name}`,
      payload: { ...params, movId, refNo, movedAt },
    });
    return { nextStock, movement: { ...mov, id: movId, ownerId: uid } };
  }
  try {
    await batch.commit();
    return { nextStock, movement: { ...mov, id: movId, ownerId: uid } };
  } catch (err) {
    if (!params.skipQueue && isTransientFirestoreError(err)) {
      enqueueOfflineOp(uid, {
        kind: 'adjustStockAtomic',
        label: `Stok ${product.name}`,
        payload: { ...params, movId, refNo, movedAt },
      });
      return { nextStock, movement: { ...mov, id: movId, ownerId: uid } };
    }
    handleFirestoreError(err, OperationType.WRITE, `stores/${uid}/stockMovements/${movId}`);
  }
}

export async function convertPoToPurchaseAtomic(params: {
  uid: string;
  po: PurchaseOrder;
  paymentMethod: 'tunai' | 'transfer' | 'hutang';
  paidAmount: number;
  dueDate?: string;
  products: Product[];
  suppliers: Supplier[];
  skipQueue?: boolean;
  purchaseId?: string;
  invoiceNo?: string;
  purchasedAt?: string;
}): Promise<Purchase> {
  const { uid, po, paymentMethod, paidAmount, dueDate, products, suppliers } = params;
  const purchaseId = params.purchaseId || generateDocId('pur');
  const invoiceNo = params.invoiceNo || generateInvoiceNo('PB');
  const purchasedAt = params.purchasedAt || new Date().toISOString();
  const grandTotal = Math.max(0, po.subtotal);
  const safePaid = paymentMethod === 'hutang' ? Math.max(0, Math.min(grandTotal, paidAmount)) : grandTotal;
  const remainingAmount = Math.max(0, grandTotal - safePaid);
  const paymentStatus: 'lunas' | 'belum_lunas' = remainingAmount > 0 ? 'belum_lunas' : 'lunas';

  const batch = writeBatch(db);

  batch.update(storeDoc(uid, 'purchaseOrders', po.id), {
    status: 'diterima',
    updatedAt: serverTimestamp(),
  });

  batch.set(storeDoc(uid, 'purchases', purchaseId), {
    ownerId: uid,
    invoiceNo,
    branchId: clampStr(po.branchId, 128),
    supplierId: clampStr(po.supplierId || '', 128),
    supplierName: clampStr(po.supplierName, 120),
    items: po.items.slice(0, 50),
    subtotal: grandTotal,
    discountTotal: 0,
    grandTotal,
    paidAmount: safePaid,
    remainingAmount,
    paymentMethod,
    paymentStatus,
    dueDate: clampStr(dueDate || '', 30),
    note: clampStr(`Konversi dari ${po.poNo}${po.note ? ' · ' + po.note : ''}`, 300),
    purchasedAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  po.items.forEach((it) => {
    const prod = products.find((p) => p.id === it.productId);
    if (prod && !prod.isService) {
      const nextStock = prod.stock + Math.max(0, it.qty);
      batch.update(storeDoc(uid, 'products', prod.id), {
        stock: nextStock,
        purchasePrice: it.costPrice > 0 ? it.costPrice : prod.purchasePrice,
        updatedAt: serverTimestamp(),
      });
      const movId = generateDocId('mov');
      batch.set(storeDoc(uid, 'stockMovements', movId), {
        ownerId: uid,
        refNo: invoiceNo,
        movementType: 'masuk',
        productId: prod.id,
        productName: clampStr(prod.name, 160),
        branchId: clampStr(po.branchId, 128),
        qtyChange: Math.max(0, it.qty),
        stockBefore: prod.stock,
        stockAfter: nextStock,
        reason: clampStr(`Terima PO ${po.poNo} (${po.supplierName})`, 240),
        operatorName: 'Admin Pembelian',
        movedAt: purchasedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  });

  const supplier = suppliers.find((s) => s.id === po.supplierId);
  if (supplier && remainingAmount > 0) {
    batch.update(storeDoc(uid, 'suppliers', supplier.id), {
      payableBalance: supplier.payableBalance + remainingAmount,
      updatedAt: serverTimestamp(),
    });
  }

  if (safePaid > 0) {
    const cfId = generateDocId('cf');
    batch.set(storeDoc(uid, 'cashFlows', cfId), {
      ownerId: uid,
      refNo: invoiceNo,
      flowType: 'keluar',
      accountId: '',
      accountName: paymentMethod === 'transfer' ? 'Transfer Bank' : 'Kas Laci Toko',
      category: 'Pembelian Stok',
      amount: safePaid,
      description: clampStr(`Penerimaan PO ${po.poNo} - ${po.supplierName}`, 300),
      branchId: clampStr(po.branchId, 128),
      transactedAt: purchasedAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const poResult: Purchase = {
    id: purchaseId,
    ownerId: uid,
    invoiceNo,
    branchId: po.branchId,
    supplierId: po.supplierId,
    supplierName: po.supplierName,
    items: po.items,
    subtotal: grandTotal,
    discountTotal: 0,
    grandTotal,
    paidAmount: safePaid,
    remainingAmount,
    paymentMethod,
    paymentStatus,
    dueDate,
    note: `Konversi dari ${po.poNo}`,
    purchasedAt,
  };
  if (!params.skipQueue && typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueOfflineOp(uid, {
      kind: 'convertPoToPurchaseAtomic',
      label: `Terima PO ${po.poNo}`,
      payload: { ...params, purchaseId, invoiceNo, purchasedAt },
    });
    return poResult;
  }
  try {
    await batch.commit();
    return poResult;
  } catch (err) {
    if (!params.skipQueue && isTransientFirestoreError(err)) {
      enqueueOfflineOp(uid, {
        kind: 'convertPoToPurchaseAtomic',
        label: `Terima PO ${po.poNo}`,
        payload: { ...params, purchaseId, invoiceNo, purchasedAt },
      });
      return poResult;
    }
    handleFirestoreError(err, OperationType.WRITE, `stores/${uid}/purchases/${purchaseId}`);
  }
}

export async function createBranchTransferAtomic(params: {
  uid: string;
  transfer: Omit<BranchTransfer, 'id' | 'ownerId'>;
  product: Product;
  operatorName: string;
  skipQueue?: boolean;
  transferId?: string;
  movId?: string;
}): Promise<BranchTransfer> {
  const { uid, transfer, product, operatorName } = params;
  const transferId = params.transferId || generateDocId('trf');
  const movId = params.movId || generateDocId('mov');
  const batch = writeBatch(db);

  batch.set(storeDoc(uid, 'branchTransfers', transferId), {
    ownerId: uid,
    transferNo: clampStr(transfer.transferNo, 60),
    fromBranchId: clampStr(transfer.fromBranchId, 128),
    fromBranchName: clampStr(transfer.fromBranchName, 120),
    toBranchId: clampStr(transfer.toBranchId, 128),
    toBranchName: clampStr(transfer.toBranchName, 120),
    productId: clampStr(transfer.productId, 128),
    productName: clampStr(transfer.productName, 160),
    qty: Math.max(1, transfer.qty),
    unitName: clampStr(transfer.unitName, 30),
    status: transfer.status,
    note: clampStr(transfer.note || '', 300),
    transferredAt: transfer.transferredAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Record audit log in stockMovements (total chain stock unchanged until received/adjusted)
  batch.set(storeDoc(uid, 'stockMovements', movId), {
    ownerId: uid,
    refNo: clampStr(transfer.transferNo, 60),
    movementType: 'keluar',
    productId: product.id,
    productName: clampStr(product.name, 160),
    branchId: clampStr(transfer.fromBranchId, 128),
    qtyChange: 0,
    stockBefore: product.stock,
    stockAfter: product.stock,
    reason: clampStr(
      `Mutasi ${transfer.qty} ${transfer.unitName}: ${transfer.fromBranchName} -> ${transfer.toBranchName}`,
      240,
    ),
    operatorName: clampStr(operatorName, 120),
    movedAt: transfer.transferredAt,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (!params.skipQueue && typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueOfflineOp(uid, {
      kind: 'createBranchTransferAtomic',
      label: `Mutasi ${transfer.transferNo}`,
      payload: { ...params, transferId, movId },
    });
    return { ...transfer, id: transferId, ownerId: uid };
  }
  try {
    await batch.commit();
    return { ...transfer, id: transferId, ownerId: uid };
  } catch (err) {
    if (!params.skipQueue && isTransientFirestoreError(err)) {
      enqueueOfflineOp(uid, {
        kind: 'createBranchTransferAtomic',
        label: `Mutasi ${transfer.transferNo}`,
        payload: { ...params, transferId, movId },
      });
      return { ...transfer, id: transferId, ownerId: uid };
    }
    handleFirestoreError(err, OperationType.WRITE, `stores/${uid}/branchTransfers/${transferId}`);
  }
}

// One-click sample Indonesian minimarket seed (explicit user action, safe/idempotent after reset)
export async function seedIndonesianRetailDemo(uid: string): Promise<void> {
  const seedCols = [
    'branches',
    'categories',
    'units',
    'products',
    'salesReps',
    'customers',
    'suppliers',
    'employees',
    'cashAccounts',
    'sales',
    'purchases',
    'cashFlows',
    'purchaseOrders',
    'moduleRecords',
    'activityLogs',
  ] as const;

  // Read existing doc IDs in parallel so batch.set NEVER triggers an illegal UPDATE
  // that modifies immutable `createdAt` or overwrites custom employee logins/branches.
  const existingMap: Record<string, Set<string>> = {};
  await Promise.all(
    seedCols.map(async (colName) => {
      try {
        const snap = await getDocs(query(storeCol(uid, colName), where('ownerId', '==', uid), limit(250)));
        existingMap[colName] = new Set(snap.docs.map((d) => d.id));
      } catch {
        existingMap[colName] = new Set();
      }
    }),
  );

  const batch = writeBatch(db);
  const safeSet = (colName: (typeof seedCols)[number], id: string, data: Record<string, unknown>) => {
    if (existingMap[colName]?.has(id)) return;
    // Never write an `id` field inside the Firestore document body; firestore.rules rejects unknown keys via hasOnly().
    const { id: _ignored, ...cleanData } = data;
    void _ignored;
    batch.set(storeDoc(uid, colName, id), cleanData);
  };

  // Preserve custom store identity fields if the owner already customized them
  const storeRef = doc(db, 'stores', uid);
  const storeSnap = await getDoc(storeRef);
  if (storeSnap.exists()) {
    const curProfile = storeSnap.data() as Record<string, unknown>;
    const hasCustomName = typeof curProfile.name === 'string' && curProfile.name.trim().length > 0;
    batch.update(storeRef, {
      ...(hasCustomName ? {} : { name: 'RFD Store' }),
      ...(typeof curProfile.tagline === 'string' && curProfile.tagline.trim()
        ? {}
        : { tagline: 'RFD Retail — Grosir & Eceran Kebutuhan Pokok' }),
      ...(typeof curProfile.address === 'string' && curProfile.address.trim()
        ? {}
        : { address: 'Jl. Diponegoro No. 48, Surabaya' }),
      ...(typeof curProfile.phone === 'string' && curProfile.phone.trim()
        ? {}
        : { phone: '0813-8899-4411' }),
      ...(typeof curProfile.receiptFooter === 'string' && curProfile.receiptFooter.trim()
        ? {}
        : { receiptFooter: 'Terima kasih telah berbelanja di RFD Store! Simpan struk ini sebagai bukti penukaran.' }),
      demoSeeded: true,
      updatedAt: serverTimestamp(),
    });
  }

  const branches = [
    { id: 'cab-pusat', code: 'CB-01', name: 'Cabang Pusat (Diponegoro)', address: 'Jl. Diponegoro No. 48', phone: '031-5678901', isMain: true, status: 'aktif' },
    { id: 'cab-timur', code: 'CB-02', name: 'Cabang Timur (Kertajaya)', address: 'Jl. Kertajaya No. 112', phone: '031-5998877', isMain: false, status: 'aktif' },
  ];
  branches.forEach((b) => {
    safeSet('branches', b.id, {
      ownerId: uid,
      code: b.code,
      name: b.name,
      address: b.address,
      phone: b.phone,
      isMain: b.isMain,
      status: b.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const categories = [
    { id: 'cat-sembako', name: 'Sembako', description: 'Beras, minyak, gula, tepung' },
    { id: 'cat-mie', name: 'Mie & Makanan Instan', description: 'Mie instan, sarden, bumbu' },
    { id: 'cat-minuman', name: 'Minuman', description: 'Air mineral, teh, kopi, susu' },
    { id: 'cat-mandi', name: 'Sabun & Kebersihan', description: 'Sabun mandi, deterjen, sampo' },
    { id: 'cat-snack', name: 'Snack & Biskuit', description: 'Makanan ringan & wafer' },
  ];
  categories.forEach((c) => {
    safeSet('categories', c.id, {
      ownerId: uid,
      name: c.name,
      description: c.description,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const units = [
    { id: 'u-pcs', name: 'Pieces', shortName: 'Pcs' },
    { id: 'u-pack', name: 'Pack', shortName: 'Pack' },
    { id: 'u-dus', name: 'Dus / Karton', shortName: 'Dus' },
    { id: 'u-btl', name: 'Botol', shortName: 'Btl' },
    { id: 'u-sak', name: 'Sak / Karung', shortName: 'Sak' },
    { id: 'u-kg', name: 'Kilogram', shortName: 'Kg' },
  ];
  units.forEach((u) => {
    safeSet('units', u.id, {
      ownerId: uid,
      name: u.name,
      shortName: u.shortName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const products = [
    {
      id: 'prd-indomie',
      sku: 'BRG-001',
      barcode: '8992761111011',
      name: 'Indomie Goreng Spesial 85g',
      categoryId: 'cat-mie',
      categoryName: 'Mie & Makanan Instan',
      unitName: 'Pcs',
      purchasePrice: 2800,
      sellPrice: 3500,
      wholesalePrice: 3200,
      wholesaleMinQty: 10,
      multiUnits: [{ unitName: 'Dus', conversion: 40, sellPrice: 118000, barcode: '8992761111400' }],
      stock: 185,
      minStock: 40,
      branchId: 'cab-pusat',
      status: 'aktif',
    },
    {
      id: 'prd-aqua',
      sku: 'BRG-002',
      barcode: '8886008101053',
      name: 'Aqua Air Mineral 600ml',
      categoryId: 'cat-minuman',
      categoryName: 'Minuman',
      unitName: 'Btl',
      purchasePrice: 2400,
      sellPrice: 3500,
      wholesalePrice: 3000,
      wholesaleMinQty: 12,
      multiUnits: [{ unitName: 'Dus', conversion: 24, sellPrice: 64000, barcode: '8886008101244' }],
      stock: 96,
      minStock: 24,
      branchId: 'cab-pusat',
      status: 'aktif',
    },
    {
      id: 'prd-bimoli',
      sku: 'BRG-003',
      barcode: '8992696404411',
      name: 'Minyak Goreng Bimoli Pouch 2L',
      categoryId: 'cat-sembako',
      categoryName: 'Sembako',
      unitName: 'Pcs',
      purchasePrice: 34000,
      sellPrice: 38500,
      wholesalePrice: 37000,
      wholesaleMinQty: 6,
      multiUnits: [{ unitName: 'Dus', conversion: 6, sellPrice: 218000, barcode: '8992696404466' }],
      stock: 28,
      minStock: 10,
      branchId: 'cab-pusat',
      status: 'aktif',
    },
    {
      id: 'prd-beras',
      sku: 'BRG-004',
      barcode: '8991002101005',
      name: 'Beras Setra Ramos 5 Kg',
      categoryId: 'cat-sembako',
      categoryName: 'Sembako',
      unitName: 'Sak',
      purchasePrice: 68000,
      sellPrice: 76000,
      wholesalePrice: 73500,
      wholesaleMinQty: 4,
      multiUnits: [],
      stock: 14,
      minStock: 15,
      branchId: 'cab-pusat',
      status: 'aktif',
    },
    {
      id: 'prd-gulaku',
      sku: 'BRG-005',
      barcode: '8991906101018',
      name: 'Gulaku Tebu Kuning 1 Kg',
      categoryId: 'cat-sembako',
      categoryName: 'Sembako',
      unitName: 'Kg',
      purchasePrice: 15500,
      sellPrice: 18500,
      wholesalePrice: 17500,
      wholesaleMinQty: 5,
      multiUnits: [],
      stock: 42,
      minStock: 15,
      branchId: 'cab-pusat',
      status: 'aktif',
    },
    {
      id: 'prd-kapalapi',
      sku: 'BRG-006',
      barcode: '8991002103313',
      name: 'Kopi Kapal Api Spesial Mix 10s',
      categoryId: 'cat-minuman',
      categoryName: 'Minuman',
      unitName: 'Pack',
      purchasePrice: 14000,
      sellPrice: 17000,
      wholesalePrice: 15800,
      wholesaleMinQty: 5,
      multiUnits: [{ unitName: 'Dus', conversion: 12, sellPrice: 186000, barcode: '' }],
      stock: 9,
      minStock: 12,
      branchId: 'cab-pusat',
      status: 'aktif',
    },
    {
      id: 'prd-lifebuoy',
      sku: 'BRG-007',
      barcode: '8999999043211',
      name: 'Sabun Cair Lifebuoy Total 450ml',
      categoryId: 'cat-mandi',
      categoryName: 'Sabun & Kebersihan',
      unitName: 'Pcs',
      purchasePrice: 18500,
      sellPrice: 23000,
      wholesalePrice: 21500,
      wholesaleMinQty: 6,
      multiUnits: [],
      stock: 32,
      minStock: 10,
      branchId: 'cab-pusat',
      status: 'aktif',
    },
    {
      id: 'prd-rinso',
      sku: 'BRG-008',
      barcode: '8999999051025',
      name: 'Rinso Molto Anti Noda 770g',
      categoryId: 'cat-mandi',
      categoryName: 'Sabun & Kebersihan',
      unitName: 'Pcs',
      purchasePrice: 21000,
      sellPrice: 25500,
      wholesalePrice: 24000,
      wholesaleMinQty: 4,
      multiUnits: [],
      stock: 6,
      minStock: 10,
      branchId: 'cab-pusat',
      status: 'aktif',
    },
    {
      id: 'prd-tehbotol',
      sku: 'BRG-009',
      barcode: '8996006851011',
      name: 'Teh Botol Sosro Kotak 250ml',
      categoryId: 'cat-minuman',
      categoryName: 'Minuman',
      unitName: 'Pcs',
      purchasePrice: 3100,
      sellPrice: 4000,
      wholesalePrice: 3600,
      wholesaleMinQty: 12,
      multiUnits: [{ unitName: 'Dus', conversion: 24, sellPrice: 82000, barcode: '' }],
      stock: 72,
      minStock: 24,
      branchId: 'cab-pusat',
      status: 'aktif',
    },
    {
      id: 'prd-chitato',
      sku: 'BRG-010',
      barcode: '8992761124059',
      name: 'Chitato Sapi Panggang 68g',
      categoryId: 'cat-snack',
      categoryName: 'Snack & Biskuit',
      unitName: 'Pcs',
      purchasePrice: 9200,
      sellPrice: 12000,
      wholesalePrice: 10800,
      wholesaleMinQty: 6,
      multiUnits: [],
      stock: 25,
      minStock: 10,
      branchId: 'cab-pusat',
      status: 'aktif',
    },
  ];
  const rackMap: Record<string, string> = {
    'prd-indomie': 'Rak A1',
    'prd-aqua': 'Rak B1',
    'prd-bimoli': 'Rak A2',
    'prd-beras': 'Gudang A',
    'prd-gulaku': 'Rak A2',
    'prd-kapalapi': 'Rak B2',
    'prd-lifebuoy': 'Rak C1',
    'prd-rinso': 'Rak C2',
    'prd-tehbotol': 'Rak B1',
    'prd-chitato': 'Rak D1',
  };
  products.forEach(({ id, ...p }) => {
    safeSet('products', id, {
      ...p,
      rackLocation: rackMap[id] || 'Rak A1',
      isService: false,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  // Sample Services (Jasa)
  const services = [
    {
      id: 'srv-antar',
      sku: 'JAS-001',
      barcode: 'JAS001',
      name: 'Jasa Antar Belanja (Dalam Kota)',
      categoryId: 'cat-sembako',
      categoryName: 'Jasa Layanan',
      unitName: 'Trip',
      purchasePrice: 0,
      sellPrice: 10000,
      wholesalePrice: 0,
      wholesaleMinQty: 0,
      multiUnits: [],
      stock: 0,
      minStock: 0,
      branchId: 'cab-pusat',
      rackLocation: '-',
      isService: true,
      status: 'aktif',
    },
    {
      id: 'srv-packing',
      sku: 'JAS-002',
      barcode: 'JAS002',
      name: 'Jasa Packing Parcel & Kardus',
      categoryId: 'cat-sembako',
      categoryName: 'Jasa Layanan',
      unitName: 'Paket',
      purchasePrice: 2000,
      sellPrice: 15000,
      wholesalePrice: 0,
      wholesaleMinQty: 0,
      multiUnits: [],
      stock: 0,
      minStock: 0,
      branchId: 'cab-pusat',
      rackLocation: '-',
      isService: true,
      status: 'aktif',
    },
  ];
  services.forEach(({ id, ...sv }) => {
    safeSet('products', id, {
      ...sv,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  // Sample Sales Reps
  const salesRepsSeed = [
    { id: 'sls-andi', code: 'SLS-01', name: 'Andi Saputra', phone: '081277001122', commissionPercent: 2.5, status: 'aktif' },
    { id: 'sls-rina', code: 'SLS-02', name: 'Rina Wijaya', phone: '081388002233', commissionPercent: 3, status: 'aktif' },
  ];
  salesRepsSeed.forEach(({ id, ...sr }) => {
    safeSet('salesReps', id, {
      ...sr,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const customers = [
    { id: 'cust-umum', code: 'PLG-000', name: 'Pelanggan Umum', phone: '', address: '', memberType: 'umum', discountPercent: 0, points: 0, receivableBalance: 0 },
    { id: 'cust-siti', code: 'PLG-001', name: 'Bu Siti Rahma', phone: '081234561122', address: 'Jl. Dharmawangsa 14', memberType: 'member', discountPercent: 2, points: 84, receivableBalance: 0 },
    { id: 'cust-budi', code: 'PLG-002', name: 'Warung Pak Budi', phone: '081355447788', address: 'Jl. Ngagel Jaya 9', memberType: 'grosir', discountPercent: 3, points: 215, receivableBalance: 148000 },
  ];
  customers.forEach(({ id, ...c }) => {
    safeSet('customers', id, {
      ...c,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const suppliers = [
    { id: 'sup-indofood', code: 'SUP-001', name: 'PT Indofood Distribusi', phone: '031-8432100', address: 'Kawasan Rungkut Industri', payableBalance: 0 },
    { id: 'sup-sumber', code: 'SUP-002', name: 'CV Sumber Pangan Makmur', phone: '031-7329988', address: 'Jl. Margomulyo No. 22', payableBalance: 450000 },
  ];
  suppliers.forEach(({ id, ...s }) => {
    safeSet('suppliers', id, {
      ...s,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const employees = [
    { id: 'emp-owner', name: 'Hendra Wijaya', role: 'owner', phone: '081388994411', pin: '1234', branchId: 'cab-pusat', status: 'aktif' },
    { id: 'emp-kasir1', name: 'Dewi Lestari', role: 'kasir', phone: '085611223344', pin: '1111', branchId: 'cab-pusat', status: 'aktif' },
    { id: 'emp-gudang1', name: 'Rizky Pratama', role: 'gudang', phone: '082199887766', pin: '2222', branchId: 'cab-pusat', status: 'aktif' },
  ];
  employees.forEach(({ id, ...e }) => {
    safeSet('employees', id, {
      ...e,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const accounts = [
    { id: 'acc-kas', code: '1-101', name: 'Kas Laci Toko', type: 'kas', balance: 2450000 },
    { id: 'acc-bca', code: '1-102', name: 'Bank BCA Toko', type: 'bank', balance: 14800000 },
    { id: 'acc-qris', code: '1-103', name: 'QRIS / E-Wallet', type: 'ewallet', balance: 1920000 },
    { id: 'acc-listrik', code: '5-101', name: 'Biaya Listrik & Air', type: 'biaya', balance: 0 },
    { id: 'acc-gaji', code: '5-102', name: 'Biaya Gaji Karyawan', type: 'biaya', balance: 0 },
  ];
  accounts.forEach(({ id, ...a }) => {
    safeSet('cashAccounts', id, {
      ...a,
      ownerId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const daysAgoIso = (days: number, hour = 10) => {
    const d = new Date();
    d.setDate(d.getDate() - days);
    d.setHours(hour, 15, 0, 0);
    return d.toISOString();
  };

  // Sample sales for rich dashboard charts, Pareto ABC, and Laporan Laba Rugi
  const seedSales = [
    {
      id: 'sale-d1',
      invoiceNo: 'PJ-260301-1001',
      branchId: 'cab-pusat',
      branchName: 'Cabang Pusat (Diponegoro)',
      customerId: 'cust-siti',
      customerName: 'Bu Siti Rahma',
      cashierName: 'Dewi Lestari',
      items: [
        { productId: 'prd-beras', sku: 'BRG-004', name: 'Beras Setra Ramos 5 Kg', unitName: 'Sak', conversion: 1, qty: 2, baseQty: 2, unitPrice: 76000, costPrice: 68000, discount: 0, subtotal: 152000 },
        { productId: 'prd-bimoli', sku: 'BRG-003', name: 'Minyak Goreng Bimoli Pouch 2L', unitName: 'Pcs', conversion: 1, qty: 3, baseQty: 3, unitPrice: 38500, costPrice: 34000, discount: 0, subtotal: 115500 },
      ],
      subtotal: 267500, discountTotal: 5350, taxAmount: 0, grandTotal: 262150, costTotal: 238000,
      paidAmount: 300000, changeAmount: 37850, remainingAmount: 0,
      paymentMethod: 'tunai', paymentStatus: 'lunas', pointsEarned: 26, pointsUsed: 0, soldAt: daysAgoIso(5, 11),
    },
    {
      id: 'sale-d2',
      invoiceNo: 'PJ-260302-1002',
      branchId: 'cab-pusat',
      branchName: 'Cabang Pusat (Diponegoro)',
      customerId: 'cust-budi',
      customerName: 'Warung Pak Budi',
      cashierName: 'Dewi Lestari',
      items: [
        { productId: 'prd-indomie', sku: 'BRG-001', name: 'Indomie Goreng Spesial 85g', unitName: 'Dus', conversion: 40, qty: 2, baseQty: 80, unitPrice: 118000, costPrice: 112000, discount: 0, subtotal: 236000, isWholesale: true },
        { productId: 'prd-aqua', sku: 'BRG-002', name: 'Aqua Air Mineral 600ml', unitName: 'Dus', conversion: 24, qty: 1, baseQty: 24, unitPrice: 64000, costPrice: 57600, discount: 0, subtotal: 64000, isWholesale: true },
      ],
      subtotal: 300000, discountTotal: 0, taxAmount: 0, grandTotal: 300000, costTotal: 281600,
      paidAmount: 152000, changeAmount: 0, remainingAmount: 148000,
      paymentMethod: 'piutang', paymentStatus: 'belum_lunas', dueDate: todayDateInput(), pointsEarned: 30, pointsUsed: 0, soldAt: daysAgoIso(3, 14),
    },
    {
      id: 'sale-d3',
      invoiceNo: 'PJ-260303-1003',
      branchId: 'cab-pusat',
      branchName: 'Cabang Pusat (Diponegoro)',
      customerId: 'cust-umum',
      customerName: 'Pelanggan Umum',
      cashierName: 'Hendra Wijaya',
      items: [
        { productId: 'prd-kapalapi', sku: 'BRG-006', name: 'Kopi Kapal Api Spesial Mix 10s', unitName: 'Pack', conversion: 1, qty: 6, baseQty: 6, unitPrice: 15800, costPrice: 14000, discount: 0, subtotal: 94800, isWholesale: true },
        { productId: 'prd-gulaku', sku: 'BRG-005', name: 'Gulaku Tebu Kuning 1 Kg', unitName: 'Kg', conversion: 1, qty: 5, baseQty: 5, unitPrice: 17500, costPrice: 15500, discount: 0, subtotal: 87500, isWholesale: true },
        { productId: 'prd-lifebuoy', sku: 'BRG-007', name: 'Sabun Cair Lifebuoy Total 450ml', unitName: 'Pcs', conversion: 1, qty: 2, baseQty: 2, unitPrice: 23000, costPrice: 18500, discount: 0, subtotal: 46000 },
      ],
      subtotal: 228300, discountTotal: 0, taxAmount: 0, grandTotal: 228300, costTotal: 198500,
      paidAmount: 228300, changeAmount: 0, remainingAmount: 0,
      paymentMethod: 'qris', paymentStatus: 'lunas', pointsEarned: 0, pointsUsed: 0, soldAt: daysAgoIso(2, 16),
    },
    {
      id: 'sale-d4',
      invoiceNo: 'PJ-260304-1004',
      branchId: 'cab-pusat',
      branchName: 'Cabang Pusat (Diponegoro)',
      customerId: 'cust-siti',
      customerName: 'Bu Siti Rahma',
      cashierName: 'Dewi Lestari',
      items: [
        { productId: 'prd-rinso', sku: 'BRG-008', name: 'Rinso Molto Anti Noda 770g', unitName: 'Pcs', conversion: 1, qty: 3, baseQty: 3, unitPrice: 25500, costPrice: 21000, discount: 0, subtotal: 76500 },
        { productId: 'prd-tehbotol', sku: 'BRG-009', name: 'Teh Botol Sosro Kotak 250ml', unitName: 'Pcs', conversion: 1, qty: 12, baseQty: 12, unitPrice: 3600, costPrice: 3100, discount: 0, subtotal: 43200, isWholesale: true },
        { productId: 'prd-chitato', sku: 'BRG-010', name: 'Chitato Sapi Panggang 68g', unitName: 'Pcs', conversion: 1, qty: 4, baseQty: 4, unitPrice: 12000, costPrice: 9200, discount: 0, subtotal: 48000 },
      ],
      subtotal: 167700, discountTotal: 3354, taxAmount: 0, grandTotal: 164346, costTotal: 137000,
      paidAmount: 164346, changeAmount: 0, remainingAmount: 0,
      paymentMethod: 'transfer', paymentStatus: 'lunas', pointsEarned: 16, pointsUsed: 0, soldAt: daysAgoIso(1, 13),
    },
    {
      id: 'sale-d5',
      invoiceNo: 'PJ-260305-1005',
      branchId: 'cab-pusat',
      branchName: 'Cabang Pusat (Diponegoro)',
      customerId: 'cust-umum',
      customerName: 'Pelanggan Umum',
      cashierName: 'Dewi Lestari',
      items: [
        { productId: 'prd-indomie', sku: 'BRG-001', name: 'Indomie Goreng Spesial 85g', unitName: 'Pcs', conversion: 1, qty: 15, baseQty: 15, unitPrice: 3200, costPrice: 2800, discount: 0, subtotal: 48000, isWholesale: true },
        { productId: 'prd-bimoli', sku: 'BRG-003', name: 'Minyak Goreng Bimoli Pouch 2L', unitName: 'Pcs', conversion: 1, qty: 2, baseQty: 2, unitPrice: 38500, costPrice: 34000, discount: 0, subtotal: 77000 },
        { productId: 'prd-aqua', sku: 'BRG-002', name: 'Aqua Air Mineral 600ml', unitName: 'Btl', conversion: 1, qty: 10, baseQty: 10, unitPrice: 3500, costPrice: 2400, discount: 0, subtotal: 35000 },
      ],
      subtotal: 160000, discountTotal: 0, taxAmount: 0, grandTotal: 160000, costTotal: 134000,
      paidAmount: 200000, changeAmount: 40000, remainingAmount: 0,
      paymentMethod: 'tunai', paymentStatus: 'lunas', pointsEarned: 0, pointsUsed: 0, soldAt: daysAgoIso(0, 9),
    },
  ];
  seedSales.forEach(({ id, ...s }) => {
    safeSet('sales', id, {
      ...s,
      ownerId: uid,
      dueDate: s.dueDate || '',
      note: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  // Sample Purchase with Hutang
  safeSet('purchases', 'pur-d1', {
    ownerId: uid,
    invoiceNo: 'PB-260301-2001',
    branchId: 'cab-pusat',
    supplierId: 'sup-sumber',
    supplierName: 'CV Sumber Pangan Makmur',
    items: [
      { productId: 'prd-beras', sku: 'BRG-004', name: 'Beras Setra Ramos 5 Kg', unitName: 'Sak', qty: 10, costPrice: 68000, subtotal: 680000 },
      { productId: 'prd-gulaku', sku: 'BRG-005', name: 'Gulaku Tebu Kuning 1 Kg', unitName: 'Kg', qty: 20, costPrice: 15500, subtotal: 310000 },
    ],
    subtotal: 990000,
    discountTotal: 0,
    grandTotal: 990000,
    paidAmount: 540000,
    remainingAmount: 450000,
    paymentMethod: 'hutang',
    paymentStatus: 'belum_lunas',
    dueDate: todayDateInput(),
    note: 'Tempo 14 hari dari CV Sumber Pangan',
    purchasedAt: daysAgoIso(4, 9),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Sample operational cash flows
  safeSet('cashFlows', 'cf-d1', {
    ownerId: uid,
    refNo: 'KK-260302-001',
    flowType: 'keluar',
    accountId: 'acc-listrik',
    accountName: 'Kas Laci Toko',
    category: 'Biaya Listrik & Air',
    amount: 120000,
    description: 'Token listrik PLN toko bulan berjalan',
    branchId: 'cab-pusat',
    transactedAt: daysAgoIso(2, 10),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Sample Purchase Order (PO)
  safeSet('purchaseOrders', 'po-d1', {
    ownerId: uid,
    poNo: 'PO-260306-001',
    branchId: 'cab-pusat',
    supplierId: 'sup-sumber',
    supplierName: 'CV Sumber Pangan Makmur',
    items: [
      { productId: 'prd-rinso', sku: 'BRG-008', name: 'Rinso Molto Anti Noda 770g', unitName: 'Pcs', qty: 24, costPrice: 21000, subtotal: 504000 },
      { productId: 'prd-kapalapi', sku: 'BRG-006', name: 'Kopi Kapal Api Spesial Mix 10s', unitName: 'Pack', qty: 20, costPrice: 14000, subtotal: 280000 },
    ],
    subtotal: 784000,
    expectedDate: todayDateInput(),
    status: 'dipesan',
    note: 'Restock mingguan barang menipis',
    orderedAt: daysAgoIso(1, 10),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Seed RFD Retail module records (Biaya, Lainnya, Servis, Giro, Gadai, BRILink, Tabungan, Voucher, Kasbon, Gaji, Selisih Kas, Tiket)
  const modSeeds: Array<{
    id: string;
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
  }> = [
    { id: 'by-listrik', module: 'biaya', code: 'BY-LISTRIK', title: 'Listrik, Air & Internet', status: 'aktif', amount: 1500000, secondaryAmount: 120000, date: daysAgoIso(0, 8), accountName: 'Kas Laci Toko', note: 'Anggaran utilitas bulanan' },
    { id: 'by-gaji', module: 'biaya', code: 'BY-GAJI', title: 'Gaji & Tunjangan Karyawan', status: 'aktif', amount: 9500000, secondaryAmount: 8200000, date: daysAgoIso(0, 8), accountName: 'Bank BCA Toko', note: 'Gaji tetap & uang makan' },
    { id: 'by-sewa', module: 'biaya', code: 'BY-SEWA', title: 'Sewa Tempat & Kebersihan', status: 'aktif', amount: 3000000, secondaryAmount: 3000000, date: daysAgoIso(0, 8), accountName: 'Bank BCA Toko', note: 'Kontrak ruko bulanan' },
    { id: 'by-trans', module: 'biaya', code: 'BY-TRANSPORT', title: 'Bensin & Pengiriman', status: 'aktif', amount: 800000, secondaryAmount: 310000, date: daysAgoIso(0, 8), accountName: 'Kas Laci Toko', note: 'Armada antar pesanan' },
    { id: 'ln-rak-a1', module: 'lainnya', code: 'RK-A1', title: 'Rak A1 (Sembako Depan)', partnerName: 'rak', status: 'aktif', amount: 0, date: daysAgoIso(10, 9), note: 'Lorong utama kiri' },
    { id: 'ln-rak-b1', module: 'lainnya', code: 'RK-B1', title: 'Rak B1 (Chiller Minuman)', partnerName: 'rak', status: 'aktif', amount: 0, date: daysAgoIso(10, 9), note: 'Area dingin' },
    { id: 'ln-krm-1', module: 'lainnya', code: 'KRM-01', title: 'Kurir Toko Internal', partnerName: 'pengiriman', status: 'aktif', amount: 10000, date: daysAgoIso(10, 9), note: 'Radius maks. 5 km' },
    { id: 'ln-grp-1', module: 'lainnya', code: 'GRP-G1', title: 'Grosir / Reseller', partnerName: 'group_harga', status: 'aktif', amount: 5, date: daysAgoIso(10, 9), note: 'Diskon default 5%' },
    { id: 'ln-agn-1', module: 'lainnya', code: 'AGN-01', title: 'Agen Express Surabaya', partnerName: 'agen', status: 'aktif', amount: 2, date: daysAgoIso(10, 9), note: 'Komisi 2% per nota' },
    { id: 'srv-1', module: 'servis', code: 'SRV-260301', title: 'Printer Thermal Epson TM-T82', partnerName: 'Toko Sinar Makmur', status: 'sedang_diservis', amount: 250000, secondaryAmount: 100000, date: daysAgoIso(2, 10), dueDate: todayDateInput(), note: 'Head print buram · Teknisi: Rizky', payloadJson: JSON.stringify({ phone: '081234560011', serial: 'EPN-88291', jasa: 150000, part: 100000, diskon: 0, teknisi: 'Rizky' }) },
    { id: 'srv-2', module: 'servis', code: 'SRV-260302', title: 'Timbangan Digital 30Kg', partnerName: 'Warung Bu Ani', status: 'siap_diambil', amount: 175000, secondaryAmount: 0, date: daysAgoIso(4, 14), dueDate: todayDateInput(), note: 'Kalibrasi & ganti baterai', payloadJson: JSON.stringify({ phone: '081355667788', serial: 'TD-1102', jasa: 100000, part: 75000, diskon: 0, teknisi: 'Hendra' }) },
    { id: 'giro-in-1', module: 'giro_in', code: 'BG-IN-001', title: 'BCA - 88219012', partnerName: 'Warung Pak Budi', status: 'belum_cair', amount: 1250000, date: daysAgoIso(3, 10), dueDate: todayDateInput(), accountName: 'Bank BCA Toko', note: 'Pembayaran piutang grosir' },
    { id: 'giro-out-1', module: 'giro_out', code: 'BG-OUT-001', title: 'BCA - 77100231', partnerName: 'CV Sumber Pangan Makmur', status: 'belum_cair', amount: 980000, date: daysAgoIso(5, 10), dueDate: todayDateInput(), accountName: 'Bank BCA Toko', note: 'Pelunasan PO beras' },
    { id: 'gad-1', module: 'gadai', code: 'GD-260301', title: 'Samsung Galaxy A54 5G', partnerName: 'Dian Prasetyo', status: 'aktif', amount: 2200000, secondaryAmount: 110000, date: daysAgoIso(12, 11), dueDate: todayDateInput(), note: 'Bunga 5%/bulan · Unit + dus lengkap' },
    { id: 'brl-1', module: 'brilink', code: 'BRL-001', title: 'Transfer BRI ke BCA', partnerName: 'Pelanggan Umum', status: 'selesai', amount: 500000, secondaryAmount: 10000, date: daysAgoIso(0, 10), accountName: 'Bank BCA Toko', note: 'Adm Bank Rp 6.500 · Fee Toko Rp 3.500', payloadJson: JSON.stringify({ bank: 'BRI', tipe: 'transfer', jalur: 'antar_bank', admBank: 6500, feeToko: 3500 }) },
    { id: 'tab-1', module: 'tabungan', code: 'TAB-001', title: 'Setoran Tabungan Lebaran', partnerName: 'Bu Siti Rahma', status: 'setor', amount: 350000, date: daysAgoIso(3, 15), accountName: 'Kas Laci Toko', note: 'Setoran rutin mingguan' },
    { id: 'vch-1', module: 'voucher', code: 'BERKAH50', title: 'Voucher Belanja Rp 50.000', partnerName: 'Semua Member', status: 'aktif', amount: 50000, secondaryAmount: 50000, date: daysAgoIso(1, 9), dueDate: '2026-12-31', note: 'Min. belanja Rp 200.000' },
    { id: 'ksb-1', module: 'kasbon', code: 'KSB-001', title: 'Kasbon Harian', partnerName: 'Dewi Lestari', status: 'belum_lunas', amount: 300000, secondaryAmount: 100000, date: daysAgoIso(6, 12), accountName: 'Kas Laci Toko', note: 'Cicilan potong gaji 3x' },
    { id: 'tkt-1', module: 'tiket', code: 'TKT-001', title: 'Pertanyaan setting printer thermal 58mm', partnerName: 'Hendra Wijaya', status: 'diproses', amount: 0, date: daysAgoIso(1, 16), note: 'Mohon panduan ukuran kertas otomatis pada cetak struk.' },
  ];
  modSeeds.forEach((m) => {
    safeSet('moduleRecords', m.id, {
      ownerId: uid,
      module: m.module,
      code: m.code,
      title: m.title,
      partnerName: m.partnerName || '',
      status: m.status,
      amount: m.amount,
      secondaryAmount: m.secondaryAmount ?? 0,
      date: m.date,
      dueDate: m.dueDate || '',
      branchId: m.branchId || 'cab-pusat',
      accountName: m.accountName || '',
      note: m.note || '',
      payloadJson: m.payloadJson || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  // Seed real activity logs
  const actSeeds = [
    { id: 'act-1', action: 'PENJUALAN', module: 'Penjualan', detail: 'Menyimpan nota PJ-260305-1005 senilai Rp 160.000 (Tunai)', userName: 'Dewi Lestari', refNo: 'PJ-260305-1005', loggedAt: daysAgoIso(0, 9) },
    { id: 'act-2', action: 'BRILINK', module: 'BRILink', detail: 'Transfer antar bank Rp 500.000 (Fee toko Rp 3.500)', userName: 'Hendra Wijaya', refNo: 'BRL-001', loggedAt: daysAgoIso(0, 10) },
    { id: 'act-3', action: 'PO_BARU', module: 'Purchase Order', detail: 'Membuat PO-260306-001 ke CV Sumber Pangan Makmur', userName: 'Hendra Wijaya', refNo: 'PO-260306-001', loggedAt: daysAgoIso(1, 10) },
    { id: 'act-4', action: 'SERVIS', module: 'Servis Barang', detail: 'Unit masuk Printer Thermal Epson TM-T82 (SRV-260301)', userName: 'Rizky Pratama', refNo: 'SRV-260301', loggedAt: daysAgoIso(2, 10) },
    { id: 'act-5', action: 'BIAYA', module: 'Pengeluaran', detail: 'Token listrik PLN toko Rp 120.000 dicatat ke kas keluar', userName: 'Hendra Wijaya', refNo: 'KK-260302-001', loggedAt: daysAgoIso(2, 10) },
  ];
  actSeeds.forEach((a) => {
    safeSet('activityLogs', a.id, {
      ownerId: uid,
      action: a.action,
      module: a.module,
      detail: a.detail,
      userName: a.userName,
      refNo: a.refNo,
      loggedAt: a.loggedAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `stores/${uid}/seed`);
  }
}

export interface ClearStoreDataResult {
  deletedCount: number;
  collectionsProcessed: number;
}

const RESET_COLLECTIONS = [
  'purchaseOrders',
  'branchTransfers',
  'attendance',
  'cashFlows',
  'products',
  'customers',
  'suppliers',
  'salesReps',
  'categories',
  'units',
  'cashAccounts',
  'branches',
  'moduleRecords',
] as const;

/**
 * Deletes master/operational data in batches (preserving locked immutable financial/audit
 * ledgers: sales, purchases, returns, debtPayments, stockMovements, shifts, activityLogs).
 * Always preserves employee login accounts and `app_settings` records (store logo, owner
 * delete security key, printer, receipt/invoice designer, point settings, display config).
 * Resets `demoSeeded` back to `false` so the Dashboard seed button can be used again.
 */
export async function clearAllStoreData(
  uid: string,
  options?: { keepSettings?: boolean; keepBranches?: boolean },
  onProgress?: (label: string, step: number, total: number) => void,
): Promise<ClearStoreDataResult> {
  const keepSettings = options?.keepSettings ?? true;
  const keepBranches = options?.keepBranches ?? false;
  const targets = RESET_COLLECTIONS.filter((c) => !(keepBranches && c === 'branches'));

  let deletedCount = 0;

  for (let i = 0; i < targets.length; i += 1) {
    const colName = targets[i];
    onProgress?.(`Membersihkan ${colName}...`, i + 1, targets.length);

    try {
      let hasMore = true;
      while (hasMore) {
        const snap = await getDocs(
          query(storeCol(uid, colName), where('ownerId', '==', uid), limit(350)),
        );
        if (snap.empty) {
          hasMore = false;
          break;
        }

        const toDelete = snap.docs.filter((d) => {
          if (colName === 'moduleRecords' && keepSettings) {
            const mod = d.data()?.module;
            return mod !== 'app_settings';
          }
          return true;
        });

        if (toDelete.length === 0) {
          // Only preserved settings docs remained in this batch
          hasMore = false;
          break;
        }

        const batch = writeBatch(db);
        toDelete.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        deletedCount += toDelete.length;

        if (snap.size < 350 || toDelete.length < snap.size) {
          hasMore = false;
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `stores/${uid}/${colName}`);
    }
  }

  try {
    await updateDoc(doc(db, 'stores', uid), {
      demoSeeded: false,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `stores/${uid}`);
  }

  return { deletedCount, collectionsProcessed: targets.length };
}

/**
 * Replays queued local operations to Firestore in FIFO order when connectivity resumes.
 */
export async function syncPendingOfflineOps(
  uid: string,
): Promise<{ synced: number; remaining: number; failedError?: string }> {
  return flushOfflineQueue(uid, async (item: OfflineQueueItem) => {
    const p = item.payload;
    switch (item.kind) {
      case 'saveProfile':
        await saveStoreProfile(
          uid,
          p.data as Omit<StoreProfile, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
          { skipQueue: true },
        );
        return;
      case 'upsert':
        await upsertEntity(
          uid,
          String(p.colName),
          (p.payload || {}) as Record<string, unknown>,
          p.isUpdate ? String(p.id) : undefined,
          { skipQueue: true, fixedId: String(p.id), forceCreate: !p.isUpdate },
        );
        return;
      case 'delete':
        await removeEntity(uid, String(p.colName), String(p.id), { skipQueue: true });
        return;
      case 'saveModule':
        await saveModuleRecord(
          uid,
          p.data as Parameters<typeof saveModuleRecord>[1],
          p.isUpdate ? String(p.id) : undefined,
          { skipQueue: true, fixedId: String(p.id), forceCreate: !p.isUpdate },
        );
        return;
      case 'deleteModule':
        await deleteModuleRecord(uid, String(p.id), { skipQueue: true });
        return;
      case 'saleAtomic':
        await createSaleAtomic({ ...(p as Parameters<typeof createSaleAtomic>[0]), skipQueue: true });
        return;
      case 'purchaseAtomic':
        await createPurchaseAtomic({ ...(p as Parameters<typeof createPurchaseAtomic>[0]), skipQueue: true });
        return;
      case 'returnAtomic':
        await createReturnAtomic({ ...(p as Parameters<typeof createReturnAtomic>[0]), skipQueue: true });
        return;
      case 'debtPaymentAtomic':
        await recordDebtPaymentAtomic({ ...(p as Parameters<typeof recordDebtPaymentAtomic>[0]), skipQueue: true });
        return;
      case 'adjustStockAtomic':
        await adjustStockAtomic({ ...(p as Parameters<typeof adjustStockAtomic>[0]), skipQueue: true });
        return;
      case 'convertPoToPurchaseAtomic':
        await convertPoToPurchaseAtomic({ ...(p as Parameters<typeof convertPoToPurchaseAtomic>[0]), skipQueue: true });
        return;
      case 'createBranchTransferAtomic':
        await createBranchTransferAtomic({ ...(p as Parameters<typeof createBranchTransferAtomic>[0]), skipQueue: true });
        return;
    }
  });
}

