export function formatRupiah(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('id-ID').format(safe);
}

export function formatDateTime(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function todayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function generateInvoiceNo(prefix: string): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `${prefix}-${y}${m}${d}-${rand}`;
}

export function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

import { downloadExcelXlsx } from './excelUtils';

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  downloadExcelXlsx(filename, headers, rows);
}

export function buildWhatsAppReceiptUrl(params: {
  phone?: string;
  storeName: string;
  invoiceNo: string;
  soldAt: string;
  customerName: string;
  items: { name: string; qty: number; unitName: string; subtotal: number }[];
  subtotal: number;
  discountTotal: number;
  taxAmount: number;
  grandTotal: number;
  paidAmount: number;
  changeAmount: number;
  paymentMethod: string;
  footer?: string;
}): string {
  const lines = [
    `*${params.storeName}*`,
    `No. Nota: ${params.invoiceNo}`,
    `Tanggal: ${formatDateTime(params.soldAt)}`,
    `Pelanggan: ${params.customerName}`,
    '------------------------------',
    ...params.items.map(
      (it) => `${it.name}\n  ${it.qty} ${it.unitName} x ${formatRupiah(it.subtotal / Math.max(it.qty, 1))} = ${formatRupiah(it.subtotal)}`,
    ),
    '------------------------------',
    `Subtotal: ${formatRupiah(params.subtotal)}`,
    ...(params.discountTotal > 0 ? [`Diskon: -${formatRupiah(params.discountTotal)}`] : []),
    ...(params.taxAmount > 0 ? [`PPN: ${formatRupiah(params.taxAmount)}`] : []),
    `*Total: ${formatRupiah(params.grandTotal)}*`,
    `Bayar (${params.paymentMethod.toUpperCase()}): ${formatRupiah(params.paidAmount)}`,
    ...(params.changeAmount > 0 ? [`Kembali: ${formatRupiah(params.changeAmount)}`] : []),
    '',
    params.footer || 'Terima kasih telah berbelanja!',
  ];
  const digits = (params.phone || '').replace(/\D/g, '');
  const normalizedPhone = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  const text = encodeURIComponent(lines.join('\n'));
  return normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${text}`
    : `https://wa.me/?text=${text}`;
}
