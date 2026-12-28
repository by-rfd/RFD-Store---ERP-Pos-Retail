import { createElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import type { Customer, ModuleRecord, Product, SaleItem } from '../types';

export type PromoRuleType = 'discount' | 'buy_x_get_y' | 'tebus_murah';

export interface PromoRule {
  id: string;
  code: string;
  name: string;
  promoType: PromoRuleType;
  active: boolean;
  startDate: string;
  endDate: string;
  targetScope: 'all' | 'category' | 'products';
  targetCategory?: string;
  targetProductIds?: string[];
  customerGroup?: string;
  discountPercent: number;
  discountAmount: number;
  buyQty: number;
  freeProductId?: string;
  freeProductName?: string;
  freeQty: number;
  minSpend: number;
  tebusProductId?: string;
  tebusProductName?: string;
  tebusPrice: number;
  priority: number;
}

export interface NumberingConfig {
  po: string;
  purchase: string;
  purchase_return: string;
  so: string;
  sale: string;
  pos: string;
  sale_return: string;
  trade_in: string;
  assembly: string;
  transfer: string;
  opname: string;
  cash: string;
  customer: string;
  supplier: string;
  sales: string;
  digits: number;
  includeDate: boolean;
}

export const DEFAULT_NUMBERING_CONFIG: NumberingConfig = {
  po: 'PO',
  purchase: 'BL',
  purchase_return: 'RB',
  so: 'SO',
  sale: 'JL',
  pos: 'KSR',
  sale_return: 'RJ',
  trade_in: 'TT',
  assembly: 'RKT',
  transfer: 'TRF',
  opname: 'OPN',
  cash: 'KAS',
  customer: 'PLG',
  supplier: 'SUP',
  sales: 'SLS',
  digits: 4,
  includeDate: true,
};

export function loadNumberingConfig(records: ModuleRecord[]): {
  config: NumberingConfig;
  recordId?: string;
} {
  const rec = records.find((r) => r.module === 'numbering_cfg' && r.code === 'NUMBERING_CFG');
  if (!rec?.payloadJson) return { config: DEFAULT_NUMBERING_CONFIG, recordId: rec?.id };
  try {
    return {
      config: { ...DEFAULT_NUMBERING_CONFIG, ...(JSON.parse(rec.payloadJson) as Partial<NumberingConfig>) },
      recordId: rec.id,
    };
  } catch {
    return { config: DEFAULT_NUMBERING_CONFIG, recordId: rec.id };
  }
}

export function formatAutoRefNo(prefix: string, seq: number, cfg?: NumberingConfig): string {
  const d = new Date();
  const yymm = `${String(d.getFullYear()).slice(-2)}${String(d.getMonth() + 1).padStart(2, '0')}`;
  const padLen = Math.max(3, Math.min(6, cfg?.digits || 4));
  const num = String(Math.max(1, seq)).padStart(padLen, '0');
  return cfg?.includeDate === false ? `${prefix}-${num}` : `${prefix}-${yymm}-${num}`;
}

export function parsePromoRules(records: ModuleRecord[]): PromoRule[] {
  return records
    .filter((r) => r.module === 'promo_rule')
    .map((r) => {
      let extra: Partial<PromoRule> = {};
      if (r.payloadJson) {
        try {
          extra = JSON.parse(r.payloadJson) as Partial<PromoRule>;
        } catch {
          extra = {};
        }
      }
      return {
        id: r.id,
        code: r.code,
        name: r.title,
        promoType: (extra.promoType || 'discount') as PromoRuleType,
        active: r.status === 'aktif',
        startDate: r.date ? r.date.slice(0, 10) : '',
        endDate: r.dueDate ? r.dueDate.slice(0, 10) : '',
        targetScope: extra.targetScope || 'all',
        targetCategory: extra.targetCategory || '',
        targetProductIds: extra.targetProductIds || [],
        customerGroup: extra.customerGroup || '',
        discountPercent: Number(extra.discountPercent ?? r.amount ?? 0),
        discountAmount: Number(extra.discountAmount ?? r.secondaryAmount ?? 0),
        buyQty: Math.max(1, Number(extra.buyQty || 1)),
        freeProductId: extra.freeProductId || '',
        freeProductName: extra.freeProductName || '',
        freeQty: Math.max(1, Number(extra.freeQty || 1)),
        minSpend: Number(extra.minSpend || 0),
        tebusProductId: extra.tebusProductId || '',
        tebusProductName: extra.tebusProductName || '',
        tebusPrice: Number(extra.tebusPrice || 0),
        priority: Number(extra.priority || 10),
      };
    })
    .sort((a, b) => a.priority - b.priority);
}

export interface PromoEvaluationResult {
  autoDiscountTotal: number;
  appliedLabels: string[];
  freeGiftItems: SaleItem[];
  eligibleTebusDeals: PromoRule[];
}

export function evaluateCartPromos(
  cart: SaleItem[],
  products: Product[],
  rules: PromoRule[],
  customer?: Customer,
  todayStr?: string,
): PromoEvaluationResult {
  const today = todayStr || new Date().toISOString().slice(0, 10);
  const activeRules = rules.filter((r) => {
    if (!r.active) return false;
    if (r.startDate && today < r.startDate) return false;
    if (r.endDate && today > r.endDate) return false;
    if (r.customerGroup && customer?.memberType !== r.customerGroup) return false;
    return true;
  });

  let autoDiscountTotal = 0;
  const appliedLabels: string[] = [];
  const freeGiftItems: SaleItem[] = [];
  const eligibleTebusDeals: PromoRule[] = [];

  const cartGross = cart.reduce((a, b) => a + b.subtotal, 0);

  activeRules.forEach((rule) => {
    if (rule.promoType === 'discount') {
      let ruleDisc = 0;
      cart.forEach((item) => {
        const prod = products.find((p) => p.id === item.productId);
        const matchesScope =
          rule.targetScope === 'all' ||
          (rule.targetScope === 'category' && prod?.categoryName === rule.targetCategory) ||
          (rule.targetScope === 'products' && rule.targetProductIds?.includes(item.productId));
        if (!matchesScope) return;
        const pctDisc = rule.discountPercent > 0 ? Math.round((item.subtotal * rule.discountPercent) / 100) : 0;
        const flatDisc = rule.discountAmount > 0 ? rule.discountAmount * item.qty : 0;
        ruleDisc += Math.min(item.subtotal, pctDisc + flatDisc);
      });
      if (ruleDisc > 0) {
        autoDiscountTotal += ruleDisc;
        appliedLabels.push(`${rule.name} (-Rp ${ruleDisc.toLocaleString('id-ID')})`);
      }
    } else if (rule.promoType === 'buy_x_get_y') {
      let eligibleCount = 0;
      cart.forEach((item) => {
        const prod = products.find((p) => p.id === item.productId);
        const matchesScope =
          rule.targetScope === 'all' ||
          (rule.targetScope === 'category' && prod?.categoryName === rule.targetCategory) ||
          (rule.targetScope === 'products' && rule.targetProductIds?.includes(item.productId));
        if (matchesScope) eligibleCount += item.qty;
      });
      const bundles = Math.floor(eligibleCount / Math.max(1, rule.buyQty));
      if (bundles > 0 && rule.freeProductId) {
        const freeProd = products.find((p) => p.id === rule.freeProductId);
        if (freeProd) {
          const giftQty = bundles * Math.max(1, rule.freeQty);
          freeGiftItems.push({
            productId: freeProd.id,
            sku: freeProd.sku,
            name: `${freeProd.name} [BONUS PROMO]`,
            unitName: freeProd.unitName,
            conversion: 1,
            qty: giftQty,
            baseQty: giftQty,
            unitPrice: 0,
            costPrice: freeProd.purchasePrice || 0,
            discount: 0,
            subtotal: 0,
          });
          appliedLabels.push(`${rule.name} (+${giftQty} ${freeProd.unitName} gratis)`);
        }
      }
    } else if (rule.promoType === 'tebus_murah') {
      if (cartGross >= rule.minSpend && rule.tebusProductId) {
        eligibleTebusDeals.push(rule);
      }
    }
  });

  return {
    autoDiscountTotal,
    appliedLabels,
    freeGiftItems,
    eligibleTebusDeals,
  };
}

/** Encode HPP / modal into secret price cipher letters for shelf tags (App 2 ShelfPriceTag) */
export function encodeBarcodeCipher(price: number): string {
  const map: Record<string, string> = {
    '1': 'R',
    '2': 'F',
    '3': 'D',
    '4': 'S',
    '5': 'T',
    '6': 'O',
    '7': 'E',
    '8': 'P',
    '9': 'K',
    '0': 'X',
  };
  const digits = String(Math.max(0, Math.round(price)));
  return digits
    .split('')
    .map((ch) => map[ch] || ch)
    .join('');
}

export function getTodayCompactDateCode(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}${mm}${yy}`;
}

export function roundToStep(amount: number, step = 100): { rounded: number; diff: number } {
  if (step <= 1) return { rounded: Math.round(amount), diff: 0 };
  const rounded = Math.round(amount / step) * step;
  return { rounded, diff: rounded - amount };
}

export function exportMultiSheetExcel(
  sheets: Array<{ name: string; rows: Record<string, unknown>[] }>,
  filename: string,
): void {
  const wb = XLSX.utils.book_new();
  sheets.forEach((s) => {
    const safeRows = s.rows.length > 0 ? s.rows : [{ Info: 'Tidak ada data' }];
    const ws = XLSX.utils.json_to_sheet(safeRows);
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  });
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function triggerPortalPrint(entryId?: string): void {
  if (typeof document === 'undefined') return;
  const portal = document.getElementById('print-portal');
  if (portal && entryId) {
    portal.querySelectorAll<HTMLElement>('.rfd-print-entry').forEach((el) => {
      el.dataset.printActive = el.dataset.printId === entryId ? 'true' : 'false';
    });
  }
  document.body.classList.add('has-print-portal');
  window.setTimeout(() => {
    window.print();
    window.setTimeout(() => {
      document.body.classList.remove('has-print-portal');
    }, 300);
  }, 80);
}

export function PrintPortal({ id, children }: { id: string; children: ReactNode }) {
  if (typeof document === 'undefined') return null;
  const root = document.getElementById('print-portal');
  if (!root) return null;
  return createPortal(
    createElement(
      'div',
      {
        className: 'rfd-print-entry',
        'data-print-id': id,
        'data-print-active': 'true',
      },
      children,
    ),
    root,
  );
}
