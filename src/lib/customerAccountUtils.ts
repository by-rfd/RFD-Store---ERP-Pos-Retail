import type { Customer, ModuleKey, ModuleRecord, Sale } from '../types';

export interface CustomerAccountPayload {
  customerId: string;
  customerCode: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  pin: string;
  tier: 'NEWBIE' | 'SILVER' | 'GOLD' | 'PLATINUM';
  stars: number;
  stamps: number;
  joinedAt: string;
  status: 'aktif' | 'nonaktif';
}

export interface EReceiptItemPayload {
  name: string;
  qty: number;
  unitName: string;
  unitPrice: number;
  discount: number;
  subtotal: number;
}

export interface EReceiptPayload {
  invoiceNo: string;
  saleId?: string;
  storeName: string;
  storeAddress?: string;
  branchId?: string;
  branchCode?: string;
  branchName: string;
  cashierName: string;
  customerId?: string;
  customerCode?: string;
  customerName: string;
  customerPhone?: string;
  accountId?: string;
  items: EReceiptItemPayload[];
  subtotal: number;
  discountTotal: number;
  taxAmount: number;
  pointsUsed: number;
  pointsEarned: number;
  grandTotal: number;
  paidAmount: number;
  changeAmount: number;
  paymentMethod: string;
  soldAt: string;
  sentAt: string;
  note?: string;
  footer?: string;
}

export function normalizePhone(raw?: string): string {
  if (!raw) return '';
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.startsWith('62')) return `0${digits.slice(2)}`;
  return digits;
}

export function generateMemberAccountCode(existingCount = 0): string {
  const num = String(existingCount + 1).padStart(3, '0');
  const suffix = String(Math.floor(100 + Math.random() * 900));
  return `AKN-${num}${suffix}`;
}

export function generateMemberCustomerCode(existingCount = 0): string {
  const num = String(existingCount + 1).padStart(3, '0');
  return `MBR-${num}`;
}

export function parseCustomerAccount(record: ModuleRecord): CustomerAccountPayload | null {
  if (record.module !== 'customer_account') return null;
  let parsed: Partial<CustomerAccountPayload> = {};
  if (record.payloadJson) {
    try {
      parsed = JSON.parse(record.payloadJson) as Partial<CustomerAccountPayload>;
    } catch {
      parsed = {};
    }
  }
  return {
    customerId: parsed.customerId || '',
    customerCode: parsed.customerCode || record.code || '',
    name: parsed.name || record.title || 'Pelanggan RFD',
    phone: parsed.phone || record.partnerName || '',
    email: parsed.email || '',
    address: parsed.address || record.note || '',
    pin: parsed.pin || '123456',
    tier:
      parsed.tier === 'PLATINUM' || parsed.tier === 'GOLD' || parsed.tier === 'SILVER'
        ? parsed.tier
        : 'NEWBIE',
    stars: Number(parsed.stars ?? record.secondaryAmount ?? 0),
    stamps: Number(parsed.stamps ?? 0),
    joinedAt: parsed.joinedAt || record.date || new Date().toISOString(),
    status: parsed.status === 'nonaktif' || record.status === 'nonaktif' ? 'nonaktif' : 'aktif',
  };
}

export function parseEReceipt(record: ModuleRecord): EReceiptPayload | null {
  if (record.module !== 'e_receipt') return null;
  if (!record.payloadJson) return null;
  try {
    const p = JSON.parse(record.payloadJson) as Partial<EReceiptPayload>;
    if (!p || typeof p !== 'object') return null;
    return {
      invoiceNo: p.invoiceNo || record.code,
      saleId: p.saleId || '',
      storeName: p.storeName || 'RFD Store',
      storeAddress: p.storeAddress || '',
      branchId: p.branchId || record.branchId || '',
      branchCode: p.branchCode || '',
      branchName: p.branchName || record.partnerName || 'PUSAT',
      cashierName: p.cashierName || record.accountName || 'Kasir',
      customerId: p.customerId || '',
      customerCode: p.customerCode || '',
      customerName: p.customerName || record.title || 'Pelanggan Member',
      customerPhone: p.customerPhone || '',
      accountId: p.accountId || '',
      items: Array.isArray(p.items) ? p.items : [],
      subtotal: Number(p.subtotal || record.amount || 0),
      discountTotal: Number(p.discountTotal || 0),
      taxAmount: Number(p.taxAmount || 0),
      pointsUsed: Number(p.pointsUsed || 0),
      pointsEarned: Number(p.pointsEarned || record.secondaryAmount || 0),
      grandTotal: Number(p.grandTotal ?? record.amount ?? 0),
      paidAmount: Number(p.paidAmount ?? record.amount ?? 0),
      changeAmount: Number(p.changeAmount || 0),
      paymentMethod: p.paymentMethod || 'TUNAI',
      soldAt: p.soldAt || record.date,
      sentAt: p.sentAt || record.date,
      note: p.note || record.note || '',
      footer: p.footer || '',
    };
  } catch {
    return null;
  }
}

export function isWithinDays(isoDate: string, maxDays: number): boolean {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return false;
  const diffDays = (Date.now() - ts) / (1000 * 60 * 60 * 24);
  return diffDays <= maxDays;
}

export function buildEReceiptModulePayload(params: {
  sale: Sale;
  storeName: string;
  storeAddress?: string;
  branchCode?: string;
  branchName?: string;
  customer?: Customer;
  accountId?: string;
  footer?: string;
}): {
  module: ModuleKey;
  code: string;
  title: string;
  partnerName: string;
  status: string;
  amount: number;
  secondaryAmount: number;
  date: string;
  branchId: string;
  accountName: string;
  note: string;
  payloadJson: string;
} {
  const { sale, storeName, storeAddress, branchCode, branchName, customer, accountId, footer } = params;
  const resolvedBranch = branchName || sale.branchName || 'RFD STORE PUSAT';
  const payload: EReceiptPayload = {
    invoiceNo: sale.invoiceNo,
    saleId: sale.id,
    storeName,
    storeAddress: storeAddress || '',
    branchId: sale.branchId,
    branchCode: branchCode || '',
    branchName: resolvedBranch,
    cashierName: sale.cashierName || 'Kasir',
    customerId: customer?.id || sale.customerId || '',
    customerCode: customer?.code || '',
    customerName: customer?.name || sale.customerName || 'Member RFD',
    customerPhone: customer?.phone || '',
    accountId: accountId || '',
    items: (sale.items || []).map((it) => ({
      name: it.name,
      qty: it.qty,
      unitName: it.unitName,
      unitPrice: it.unitPrice,
      discount: it.discount,
      subtotal: it.subtotal,
    })),
    subtotal: sale.subtotal,
    discountTotal: sale.discountTotal,
    taxAmount: sale.taxAmount,
    pointsUsed: sale.pointsUsed || 0,
    pointsEarned: sale.pointsEarned || 0,
    grandTotal: sale.grandTotal,
    paidAmount: sale.paidAmount,
    changeAmount: sale.changeAmount,
    paymentMethod: (sale.paymentMethod || 'tunai').toUpperCase(),
    soldAt: sale.soldAt,
    sentAt: new Date().toISOString(),
    note: sale.note || '',
    footer: footer || 'Terima kasih telah berbelanja di RFD Store!',
  };

  let payloadJson = JSON.stringify(payload);
  // Keep strictly within Firestore 8000 char guard
  if (payloadJson.length > 7600 && payload.items.length > 15) {
    payload.items = payload.items.slice(0, 15);
    payloadJson = JSON.stringify(payload);
  }

  return {
    module: 'e_receipt',
    code: sale.invoiceNo,
    title: customer?.name || sale.customerName || 'Member RFD',
    partnerName: branchCode ? `${branchCode} - ${resolvedBranch}` : resolvedBranch,
    status: 'terkirim',
    amount: sale.grandTotal,
    secondaryAmount: sale.pointsEarned || 0,
    date: sale.soldAt || new Date().toISOString(),
    branchId: sale.branchId,
    accountName: customer?.phone || customer?.code || sale.customerId || '',
    note: `E-Receipt ${sale.invoiceNo} · ${payload.paymentMethod}`,
    payloadJson,
  };
}

export function computeMemberTier(points: number, ordersCount: number): 'NEWBIE' | 'SILVER' | 'GOLD' | 'PLATINUM' {
  if (points >= 2500 || ordersCount >= 30) return 'PLATINUM';
  if (points >= 1000 || ordersCount >= 15) return 'GOLD';
  if (points >= 300 || ordersCount >= 5) return 'SILVER';
  return 'NEWBIE';
}

export function findMatchingMemberAccount(
  accounts: ModuleRecord[],
  customer?: Pick<Customer, 'id' | 'phone' | 'code' | 'name'> | null,
): ModuleRecord | undefined {
  if (!customer) return undefined;
  const targetPhone = normalizePhone(customer.phone);
  return accounts.find((rec) => {
    if (rec.module !== 'customer_account') return false;
    const acc = parseCustomerAccount(rec);
    if (!acc) return false;
    if (acc.customerId && customer.id && acc.customerId === customer.id) return true;
    if (targetPhone && normalizePhone(acc.phone) === targetPhone) return true;
    if (acc.customerCode && customer.code && acc.customerCode === customer.code) return true;
    return false;
  });
}
