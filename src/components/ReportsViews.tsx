import { Download, Printer } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { downloadCsv, formatDateTime, formatNumber, formatRupiah } from '../lib/format';
import { printElement } from '../lib/printUtils';
import type {
  CashAccount,
  CashFlow,
  CashierShift,
  DebtPayment,
  Product,
  Purchase,
  ReturnRecord,
  Sale,
  StoreProfile,
} from '../types';

function ReportHeader({
  title,
  subtitle,
  startDate,
  endDate,
  onStartChange,
  onEndChange,
  onExport,
  onPrint,
}: {
  title: string;
  subtitle: string;
  startDate?: string;
  endDate?: string;
  onStartChange?: (v: string) => void;
  onEndChange?: (v: string) => void;
  onExport: () => void;
  onPrint?: () => void;
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
      <div>
        <h2 className="text-xl font-bold text-slate-900">{title}</h2>
        <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {onStartChange && onEndChange && (
          <>
            <input
              type="date"
              value={startDate}
              onChange={(e) => onStartChange(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            />
            <span className="text-xs text-slate-400">s/d</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => onEndChange(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            />
          </>
        )}
        <button
          type="button"
          onClick={onExport}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Ekspor CSV
        </button>
        <button
          type="button"
          onClick={() => (onPrint ? onPrint() : printElement(null, { title }))}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B5FD7] rounded-lg hover:bg-[#094DB0] whitespace-nowrap"
        >
          <Printer className="w-3.5 h-3.5" />
          Cetak / PDF
        </button>
      </div>
    </div>
  );
}

function defaultRange() {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 30);
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

function inRange(iso: string, start: string, end: string): boolean {
  if (!iso) return false;
  const d = iso.slice(0, 10);
  if (start && d < start) return false;
  if (end && d > end) return false;
  return true;
}

/* ------------------- Laporan Penjualan (Multi-Grouping) ------------------- */
export function ReportSalesView({
  sales,
  products,
  store,
}: {
  sales: Sale[];
  products: Product[];
  store: StoreProfile;
}) {
  const def = defaultRange();
  const [startDate, setStartDate] = useState(def.start);
  const [endDate, setEndDate] = useState(def.end);
  const [groupBy, setGroupBy] = useState<'faktur' | 'barang' | 'kasir' | 'cabang' | 'kategori' | 'sales' | 'metode'>('faktur');
  const printRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(
    () => sales.filter((s) => s.paymentStatus !== 'retur' && inRange(s.soldAt, startDate, endDate)),
    [sales, startDate, endDate],
  );

  const byMethod = useMemo(() => {
    const map: Record<string, number> = { tunai: 0, qris: 0, ewallet: 0, transfer: 0, piutang: 0 };
    filtered.forEach((s) => {
      map[s.paymentMethod] = (map[s.paymentMethod] || 0) + s.grandTotal;
    });
    return Object.entries(map).map(([name, total]) => ({ name: name.toUpperCase(), total }));
  }, [filtered]);

  const catMap = useMemo(() => {
    const m = new Map<string, string>();
    products.forEach((p) => m.set(p.id, p.categoryName || 'Tanpa Kategori'));
    return m;
  }, [products]);

  const groupedRows = useMemo(() => {
    if (groupBy === 'faktur') return [];
    const map = new Map<string, { label: string; sub?: string; count: number; total: number; commission: number }>();
    const bump = (key: string, label: string, count: number, total: number, commission = 0, sub?: string) => {
      const cur = map.get(key) || { label, sub, count: 0, total: 0, commission: 0 };
      cur.count += count;
      cur.total += total;
      cur.commission += commission;
      map.set(key, cur);
    };
    filtered.forEach((s) => {
      if (groupBy === 'barang') {
        s.items.forEach((it) => bump(it.productId, it.name, it.baseQty, it.subtotal, 0, it.sku));
      } else if (groupBy === 'kategori') {
        s.items.forEach((it) => {
          const cat = catMap.get(it.productId) || 'Tanpa Kategori';
          bump(cat, cat, it.baseQty, it.subtotal);
        });
      } else if (groupBy === 'kasir') {
        bump(s.cashierName || '-', s.cashierName || '-', 1, s.grandTotal);
      } else if (groupBy === 'cabang') {
        const lbl = s.branchName || s.branchId || 'Cabang Utama';
        bump(lbl, lbl, 1, s.grandTotal);
      } else if (groupBy === 'sales') {
        const lbl = s.salesRepName || 'Tanpa Sales';
        bump(lbl, lbl, 1, s.grandTotal, s.commissionAmount || 0);
      } else if (groupBy === 'metode') {
        bump(s.paymentMethod, s.paymentMethod.toUpperCase(), 1, s.grandTotal);
      }
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filtered, groupBy, catMap]);

  const totalOmzet = filtered.reduce((a, b) => a + b.grandTotal, 0);
  const totalDisc = filtered.reduce((a, b) => a + b.discountTotal, 0);
  const totalCommission = filtered.reduce((a, b) => a + (b.commissionAmount || 0), 0);

  return (
    <div className="space-y-5">
      <ReportHeader
        title="Laporan Penjualan"
        subtitle={`Rekap penjualan per faktur, barang, kasir, cabang, kategori, sales & metode bayar · ${store.name}`}
        startDate={startDate}
        endDate={endDate}
        onStartChange={setStartDate}
        onEndChange={setEndDate}
        onPrint={() => printElement(printRef.current, { title: `Laporan Penjualan — ${store.name}`, pageSize: 'A4 portrait', margin: '10mm' })}
        onExport={() =>
          downloadCsv(
            `laporan-penjualan-${groupBy}.csv`,
            groupBy === 'faktur'
              ? ['No Nota', 'Tanggal', 'Pelanggan', 'Kasir', 'Sales', 'Metode', 'Subtotal', 'Diskon', 'PPN', 'Total']
              : ['Kelompok', 'Qty/Nota', 'Total Omzet', 'Komisi'],
            groupBy === 'faktur'
              ? filtered.map((s) => [s.invoiceNo, s.soldAt, s.customerName, s.cashierName, s.salesRepName || '', s.paymentMethod, s.subtotal, s.discountTotal, s.taxAmount, s.grandTotal])
              : groupedRows.map((r) => [r.label, r.count, r.total, r.commission]),
          )
        }
      />

      {/* Grouping tabs */}
      <div className="flex flex-wrap items-center gap-1.5 no-print">
        {([
          ['faktur', 'Per Faktur'],
          ['barang', 'Per Barang'],
          ['kategori', 'Per Kategori'],
          ['kasir', 'Per Kasir'],
          ['cabang', 'Per Cabang'],
          ['sales', 'Per Sales'],
          ['metode', 'Metode Bayar'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setGroupBy(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              groupBy === key
                ? 'bg-[#0B5FD7] text-white border-[#0B5FD7]'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div ref={printRef} className="print-area space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Total Omzet Periode</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">{formatRupiah(totalOmzet)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Jumlah Transaksi</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">{formatNumber(filtered.length)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">{groupBy === 'sales' ? 'Total Komisi Sales' : 'Total Diskon Diberikan'}</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
              {formatRupiah(groupBy === 'sales' ? totalCommission : totalDisc)}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">Omzet per Metode Pembayaran</h3>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byMethod}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}rb`} width={48} />
                <Tooltip formatter={(v: unknown) => [formatRupiah(Number(v) || 0), 'Total']} />
                <Bar dataKey="total" fill="#0B5FD7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {groupBy === 'faktur' ? (
            <table className="w-full text-left text-[13px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">No. Nota</th>
                  <th className="px-4 py-3 font-semibold">Tanggal</th>
                  <th className="px-4 py-3 font-semibold">Pelanggan / Kasir</th>
                  <th className="px-4 py-3 font-semibold">Metode</th>
                  <th className="px-4 py-3 font-semibold text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold">{s.invoiceNo}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{formatDateTime(s.soldAt)}</td>
                    <td className="px-4 py-2.5">
                      <div>{s.customerName}</div>
                      <div className="text-[11px] text-slate-500">
                        {s.cashierName}{s.salesRepName ? ` · Sales: ${s.salesRepName}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 uppercase text-[11px]">{s.paymentMethod}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">{formatRupiah(s.grandTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-[13px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold capitalize">{groupBy}</th>
                  <th className="px-4 py-3 font-semibold text-right">{groupBy === 'barang' || groupBy === 'kategori' ? 'Qty Terjual' : 'Jml Nota'}</th>
                  {groupBy === 'sales' && <th className="px-4 py-3 font-semibold text-right">Komisi Sales</th>}
                  <th className="px-4 py-3 font-semibold text-right">Total Omzet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {groupedRows.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-10 text-center text-xs text-slate-500">Tidak ada data pada periode ini.</td></tr>
                ) : (
                  groupedRows.map((r) => (
                    <tr key={r.label + (r.sub || '')}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {r.label}
                        {r.sub && <span className="ml-2 font-mono text-[11px] text-slate-500">{r.sub}</span>}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(r.count)}</td>
                      {groupBy === 'sales' && <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700">{formatRupiah(r.commission)}</td>}
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">{formatRupiah(r.total)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------- Laporan Laba Rugi ------------------- */
export function ReportProfitView({
  sales,
  returns,
  cashFlows,
  store,
}: {
  sales: Sale[];
  returns: ReturnRecord[];
  cashFlows: CashFlow[];
  store: StoreProfile;
}) {
  const def = defaultRange();
  const [startDate, setStartDate] = useState(def.start);
  const [endDate, setEndDate] = useState(def.end);
  const printRef = useRef<HTMLDivElement>(null);

  const calc = useMemo(() => {
    const validSales = sales.filter((s) => inRange(s.soldAt, startDate, endDate) && s.paymentStatus !== 'retur');
    const grossRevenue = validSales.reduce((a, b) => a + b.subtotal, 0);
    const discounts = validSales.reduce((a, b) => a + b.discountTotal, 0);
    const saleReturns = returns
      .filter((r) => r.returnType === 'penjualan' && inRange(r.returnedAt, startDate, endDate))
      .reduce((a, b) => a + b.totalAmount, 0);
    const netRevenue = grossRevenue - discounts - saleReturns;
    const cogs = validSales.reduce((a, b) => a + b.costTotal, 0);
    const grossProfit = netRevenue - cogs;

    const expenseFlows = cashFlows.filter(
      (c) =>
        c.flowType === 'keluar' &&
        inRange(c.transactedAt, startDate, endDate) &&
        !['Pembelian Stok', 'Retur Penjualan', 'Pembayaran Hutang'].includes(c.category),
    );
    const opexByCat = new Map<string, number>();
    expenseFlows.forEach((e) => {
      opexByCat.set(e.category, (opexByCat.get(e.category) || 0) + e.amount);
    });
    const totalOpex = expenseFlows.reduce((a, b) => a + b.amount, 0);
    const otherIncome = cashFlows
      .filter(
        (c) =>
          c.flowType === 'masuk' &&
          inRange(c.transactedAt, startDate, endDate) &&
          !['Penjualan POS', 'DP Penjualan Kredit', 'Pelunasan Piutang', 'Retur Pembelian'].includes(c.category),
      )
      .reduce((a, b) => a + b.amount, 0);
    const netProfit = grossProfit - totalOpex + otherIncome;
    const marginPct = netRevenue > 0 ? ((netProfit / netRevenue) * 100).toFixed(1) : '0.0';

    return {
      grossRevenue,
      discounts,
      saleReturns,
      netRevenue,
      cogs,
      grossProfit,
      opexRows: Array.from(opexByCat.entries()),
      totalOpex,
      otherIncome,
      netProfit,
      marginPct,
    };
  }, [sales, returns, cashFlows, startDate, endDate]);

  return (
    <div className="space-y-5">
      <ReportHeader
        title="Laporan Laba Rugi (Akuntansi)"
        subtitle={`Perhitungan otomatis dari penjualan, HPP, retur & biaya operasional · ${store.name}`}
        startDate={startDate}
        endDate={endDate}
        onStartChange={setStartDate}
        onEndChange={setEndDate}
        onPrint={() => printElement(printRef.current, { title: `Laporan Laba Rugi — ${store.name}`, pageSize: 'A4 portrait', margin: '10mm' })}
        onExport={() =>
          downloadCsv(
            'laporan-laba-rugi.csv',
            ['Pos Akun', 'Nominal'],
            [
              ['Pendapatan Kotor Penjualan', calc.grossRevenue],
              ['Potongan / Diskon Penjualan', -calc.discounts],
              ['Retur Penjualan', -calc.saleReturns],
              ['Penjualan Bersih', calc.netRevenue],
              ['Harga Pokok Penjualan (HPP)', -calc.cogs],
              ['Laba Kotor', calc.grossProfit],
              ...calc.opexRows.map(([k, v]) => [k, -v] as [string, number]),
              ['Pendapatan Lain-lain', calc.otherIncome],
              ['Laba Bersih', calc.netProfit],
            ],
          )
        }
      />

      <div ref={printRef} className="print-area bg-white border border-slate-200 rounded-xl p-6 max-w-3xl">
        <div className="border-b border-slate-200 pb-4 mb-5">
          <div className="text-lg font-bold text-slate-900">{store.name}</div>
          <div className="text-xs text-slate-500">
            Laporan Laba Rugi · Periode {startDate} s/d {endDate}
          </div>
        </div>

        <div className="space-y-2.5 text-sm">
          <div className="font-semibold text-slate-900">Pendapatan Usaha</div>
          <div className="flex justify-between pl-4 text-slate-700">
            <span>Penjualan Kotor</span>
            <span className="font-mono tabular-nums">{formatRupiah(calc.grossRevenue)}</span>
          </div>
          <div className="flex justify-between pl-4 text-slate-600">
            <span>Potongan / Diskon</span>
            <span className="font-mono tabular-nums">({formatRupiah(calc.discounts)})</span>
          </div>
          <div className="flex justify-between pl-4 text-slate-600">
            <span>Retur Penjualan</span>
            <span className="font-mono tabular-nums">({formatRupiah(calc.saleReturns)})</span>
          </div>
          <div className="flex justify-between font-semibold border-t border-slate-100 pt-2">
            <span>Penjualan Bersih</span>
            <span className="font-mono tabular-nums">{formatRupiah(calc.netRevenue)}</span>
          </div>

          <div className="flex justify-between pt-2 text-slate-700">
            <span>Harga Pokok Penjualan (HPP)</span>
            <span className="font-mono tabular-nums">({formatRupiah(calc.cogs)})</span>
          </div>
          <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2.5">
            <span>Laba Kotor</span>
            <span className="font-mono tabular-nums">{formatRupiah(calc.grossProfit)}</span>
          </div>

          <div className="font-semibold text-slate-900 pt-4">Biaya Operasional</div>
          {calc.opexRows.length === 0 ? (
            <div className="pl-4 text-xs text-slate-500">Tidak ada biaya operasional tercatat pada periode ini.</div>
          ) : (
            calc.opexRows.map(([cat, amt]) => (
              <div key={cat} className="flex justify-between pl-4 text-slate-700">
                <span>{cat}</span>
                <span className="font-mono tabular-nums">({formatRupiah(amt)})</span>
              </div>
            ))
          )}
          <div className="flex justify-between font-semibold border-t border-slate-100 pt-2">
            <span>Total Biaya Operasional</span>
            <span className="font-mono tabular-nums">({formatRupiah(calc.totalOpex)})</span>
          </div>

          {calc.otherIncome > 0 && (
            <div className="flex justify-between pt-2 text-emerald-700">
              <span>Pendapatan Lain-lain</span>
              <span className="font-mono tabular-nums">+{formatRupiah(calc.otherIncome)}</span>
            </div>
          )}

          <div className="flex justify-between items-baseline border-t-2 border-slate-900 pt-4 mt-4">
            <div>
              <div className="text-base font-bold text-slate-900">Laba Bersih (Net Profit)</div>
              <div className="text-xs text-slate-500 tabular-nums">Margin Bersih: {calc.marginPct}%</div>
            </div>
            <div className={`text-2xl font-bold font-mono tabular-nums ${calc.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
              {formatRupiah(calc.netProfit)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------- Laporan Stok & Valuasi Aset ------------------- */
export function ReportStockView({ products, store }: { products: Product[]; store: StoreProfile }) {
  const printRef = useRef<HTMLDivElement>(null);
  const totalQty = products.reduce((a, b) => a + Math.max(0, b.stock), 0);
  const totalCostValue = products.reduce((a, b) => a + Math.max(0, b.stock) * b.purchasePrice, 0);
  const totalSellValue = products.reduce((a, b) => a + Math.max(0, b.stock) * b.sellPrice, 0);

  return (
    <div className="space-y-5">
      <ReportHeader
        title="Laporan Stok & Valuasi Aset"
        subtitle={`Nilai modal keseluruhan persediaan barang · ${store.name}`}
        onPrint={() => printElement(printRef.current, { title: `Laporan Stok — ${store.name}`, pageSize: 'A4 portrait', margin: '10mm' })}
        onExport={() =>
          downloadCsv(
            'laporan-stok-aset.csv',
            ['SKU', 'Nama Barang', 'Kategori', 'Stok', 'Satuan', 'Harga Beli', 'Nilai Modal', 'Harga Jual', 'Potensi Omzet'],
            products.map((p) => [p.sku, p.name, p.categoryName || '', p.stock, p.unitName, p.purchasePrice, Math.max(0, p.stock) * p.purchasePrice, p.sellPrice, Math.max(0, p.stock) * p.sellPrice]),
          )
        }
      />

      <div ref={printRef} className="print-area space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Total Unit Persediaan</div>
            <div className="text-2xl font-bold font-mono tabular-nums mt-1">{formatNumber(totalQty)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Valuasi Modal Aset</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">{formatRupiah(totalCostValue)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Potensi Omzet Penjualan</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#0B5FD7] mt-1">{formatRupiah(totalSellValue)}</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">SKU / Barang</th>
                <th className="px-4 py-3 font-semibold text-right">Stok</th>
                <th className="px-4 py-3 font-semibold text-right">HPP</th>
                <th className="px-4 py-3 font-semibold text-right">Nilai Modal</th>
                <th className="px-4 py-3 font-semibold text-right">Potensi Jual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-slate-900">{p.name}</div>
                    <div className="font-mono text-[11px] text-slate-500">{p.sku}</div>
                  </td>
                  <td className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${p.stock <= p.minStock ? 'text-amber-700' : ''}`}>
                    {formatNumber(p.stock)} {p.unitName}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{formatRupiah(p.purchasePrice)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">{formatRupiah(Math.max(0, p.stock) * p.purchasePrice)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#0B5FD7]">{formatRupiah(Math.max(0, p.stock) * p.sellPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ------------------- Analisis Barang Terlaris (ABC / Pareto) ------------------- */
export function ReportParetoView({ sales }: { sales: Sale[] }) {
  const printRef = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => {
    const map = new Map<string, { sku: string; name: string; qty: number; revenue: number }>();
    sales
      .filter((s) => s.paymentStatus !== 'retur')
      .forEach((s) => {
        s.items.forEach((it) => {
          const cur = map.get(it.productId) || { sku: it.sku, name: it.name, qty: 0, revenue: 0 };
          cur.qty += it.baseQty;
          cur.revenue += it.subtotal;
          map.set(it.productId, cur);
        });
      });
    const sorted = Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
    const total = sorted.reduce((a, b) => a + b.revenue, 0) || 1;
    let cum = 0;
    return sorted.map((r) => {
      const share = (r.revenue / total) * 100;
      cum += share;
      const cls = cum <= 80 ? 'A (Prioritas Utama)' : cum <= 95 ? 'B (Menengah)' : 'C (Lambat)';
      return { ...r, share, cum, cls };
    });
  }, [sales]);

  return (
    <div className="space-y-5">
      <ReportHeader
        title="Analisis Barang Terlaris (Pareto ABC)"
        subtitle="Kelas A menyumbang 80% omzet utama toko — prioritaskan ketersediaan stok"
        onPrint={() => printElement(printRef.current, { title: 'Analisis Barang Terlaris Pareto ABC', pageSize: 'A4 portrait', margin: '10mm' })}
        onExport={() =>
          downloadCsv(
            'analisis-pareto-abc.csv',
            ['SKU', 'Barang', 'Qty Terjual', 'Omzet', 'Kontribusi %', 'Kumulatif %', 'Kelas'],
            rows.map((r) => [r.sku, r.name, r.qty, r.revenue, r.share.toFixed(1), r.cum.toFixed(1), r.cls]),
          )
        }
      />

      <div ref={printRef} className="print-area bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">Barang</th>
              <th className="px-4 py-3 font-semibold text-right">Qty Terjual</th>
              <th className="px-4 py-3 font-semibold text-right">Omzet</th>
              <th className="px-4 py-3 font-semibold text-right">Porsi</th>
              <th className="px-4 py-3 font-semibold">Klasifikasi ABC</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-xs text-slate-500">Belum ada data penjualan.</td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.sku}>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{r.name}</div>
                    <div className="font-mono text-[11px] text-slate-500">{r.sku}</div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatNumber(r.qty)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">{formatRupiah(r.revenue)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">{r.share.toFixed(1)}%</td>
                  <td className={`px-4 py-3 text-xs font-semibold ${r.cls.startsWith('A') ? 'text-emerald-700' : r.cls.startsWith('B') ? 'text-[#0B5FD7]' : 'text-slate-500'}`}>
                    {r.cls}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ------------------- Laporan Arus Kas ------------------- */
export function ReportCashFlowView({ cashFlows }: { cashFlows: CashFlow[] }) {
  const printRef = useRef<HTMLDivElement>(null);
  const totalIn = cashFlows.filter((c) => c.flowType === 'masuk').reduce((a, b) => a + b.amount, 0);
  const totalOut = cashFlows.filter((c) => c.flowType === 'keluar').reduce((a, b) => a + b.amount, 0);

  return (
    <div className="space-y-5">
      <ReportHeader
        title="Laporan Arus Kas"
        subtitle="Seluruh kas masuk & kas keluar operasional toko"
        onPrint={() => printElement(printRef.current, { title: 'Laporan Arus Kas', pageSize: 'A4 portrait', margin: '10mm' })}
        onExport={() =>
          downloadCsv(
            'laporan-arus-kas.csv',
            ['Ref', 'Tanggal', 'Jenis', 'Akun', 'Kategori', 'Nominal', 'Keterangan'],
            cashFlows.map((c) => [c.refNo, c.transactedAt, c.flowType, c.accountName, c.category, c.amount, c.description || '']),
          )
        }
      />

      <div ref={printRef} className="print-area space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Total Kas Masuk</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">{formatRupiah(totalIn)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Total Kas Keluar</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-red-600 mt-1">{formatRupiah(totalOut)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Saldo Bersih Arus Kas</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">{formatRupiah(totalIn - totalOut)}</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Ref / Tanggal</th>
                <th className="px-4 py-3 font-semibold">Kategori</th>
                <th className="px-4 py-3 font-semibold">Akun</th>
                <th className="px-4 py-3 font-semibold text-right">Masuk</th>
                <th className="px-4 py-3 font-semibold text-right">Keluar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cashFlows.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-2.5">
                    <div className="font-mono text-xs font-semibold">{c.refNo}</div>
                    <div className="text-[11px] text-slate-500">{formatDateTime(c.transactedAt)}</div>
                  </td>
                  <td className="px-4 py-2.5">{c.category}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{c.accountName}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700">{c.flowType === 'masuk' ? formatRupiah(c.amount) : '-'}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-red-600">{c.flowType === 'keluar' ? formatRupiah(c.amount) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ------------------- Rekap Hutang & Piutang ------------------- */
export function ReportDebtsView({ sales, purchases }: { sales: Sale[]; purchases: Purchase[] }) {
  const printRef = useRef<HTMLDivElement>(null);
  const openPiutang = sales.filter((s) => s.paymentStatus === 'belum_lunas' && s.remainingAmount > 0);
  const openHutang = purchases.filter((p) => p.paymentStatus === 'belum_lunas' && p.remainingAmount > 0);

  return (
    <div className="space-y-5">
      <ReportHeader
        title="Rekap Hutang & Piutang"
        subtitle="Daftar tagihan pelanggan dan kewajiban supplier yang belum lunas"
        onPrint={() => printElement(printRef.current, { title: 'Rekap Hutang & Piutang', pageSize: 'A4 portrait', margin: '10mm' })}
        onExport={() =>
          downloadCsv(
            'rekap-hutang-piutang.csv',
            ['Jenis', 'No Nota', 'Pihak', 'Jatuh Tempo', 'Sisa Tagihan'],
            [
              ...openPiutang.map((s) => ['Piutang', s.invoiceNo, s.customerName, s.dueDate || '', s.remainingAmount]),
              ...openHutang.map((p) => ['Hutang', p.invoiceNo, p.supplierName, p.dueDate || '', p.remainingAmount]),
            ],
          )
        }
      />

      <div ref={printRef} className="print-area grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-sm text-slate-900">
            Piutang Pelanggan ({formatRupiah(openPiutang.reduce((a, b) => a + b.remainingAmount, 0))})
          </div>
          <table className="w-full text-left text-xs">
            <tbody className="divide-y divide-slate-100">
              {openPiutang.length === 0 ? (
                <tr><td className="px-5 py-8 text-center text-slate-500">Nihil</td></tr>
              ) : (
                openPiutang.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-medium">{s.customerName}<div className="font-mono text-[11px] text-slate-500">{s.invoiceNo}</div></td>
                    <td className="px-4 py-3 font-mono text-slate-500">{s.dueDate || '-'}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-amber-700">{formatRupiah(s.remainingAmount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-sm text-slate-900">
            Hutang Supplier ({formatRupiah(openHutang.reduce((a, b) => a + b.remainingAmount, 0))})
          </div>
          <table className="w-full text-left text-xs">
            <tbody className="divide-y divide-slate-100">
              {openHutang.length === 0 ? (
                <tr><td className="px-5 py-8 text-center text-slate-500">Nihil</td></tr>
              ) : (
                openHutang.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-medium">{p.supplierName}<div className="font-mono text-[11px] text-slate-500">{p.invoiceNo}</div></td>
                    <td className="px-4 py-3 font-mono text-slate-500">{p.dueDate || '-'}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-red-600">{formatRupiah(p.remainingAmount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ------------------- Laporan Pembelian ------------------- */
export function ReportPurchasesView({ purchases, store }: { purchases: Purchase[]; store: StoreProfile }) {
  const def = defaultRange();
  const [startDate, setStartDate] = useState(def.start);
  const [endDate, setEndDate] = useState(def.end);
  const [groupBy, setGroupBy] = useState<'faktur' | 'supplier' | 'barang'>('faktur');
  const printRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(
    () => purchases.filter((p) => inRange(p.purchasedAt, startDate, endDate)),
    [purchases, startDate, endDate],
  );
  const totalBuy = filtered.reduce((a, b) => a + b.grandTotal, 0);
  const totalUnpaid = filtered.reduce((a, b) => a + b.remainingAmount, 0);

  const grouped = useMemo(() => {
    if (groupBy === 'faktur') return [];
    const map = new Map<string, { label: string; count: number; total: number }>();
    filtered.forEach((p) => {
      if (groupBy === 'supplier') {
        const cur = map.get(p.supplierName) || { label: p.supplierName, count: 0, total: 0 };
        cur.count += 1;
        cur.total += p.grandTotal;
        map.set(p.supplierName, cur);
      } else {
        p.items.forEach((it) => {
          const cur = map.get(it.productId) || { label: it.name, count: 0, total: 0 };
          cur.count += it.qty;
          cur.total += it.subtotal;
          map.set(it.productId, cur);
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filtered, groupBy]);

  return (
    <div className="space-y-5">
      <ReportHeader
        title="Laporan Pembelian"
        subtitle={`Rekap belanja stok barang masuk per faktur, supplier & barang · ${store.name}`}
        startDate={startDate}
        endDate={endDate}
        onStartChange={setStartDate}
        onEndChange={setEndDate}
        onPrint={() => printElement(printRef.current, { title: `Laporan Pembelian — ${store.name}`, pageSize: 'A4 portrait', margin: '10mm' })}
        onExport={() =>
          downloadCsv(
            `laporan-pembelian-${groupBy}.csv`,
            groupBy === 'faktur'
              ? ['No Faktur', 'Tanggal', 'Supplier', 'Metode', 'Status', 'Total', 'Sisa Hutang']
              : ['Kelompok', 'Qty/Faktur', 'Total Pembelian'],
            groupBy === 'faktur'
              ? filtered.map((p) => [p.invoiceNo, p.purchasedAt, p.supplierName, p.paymentMethod, p.paymentStatus, p.grandTotal, p.remainingAmount])
              : grouped.map((r) => [r.label, r.count, r.total]),
          )
        }
      />

      <div className="flex items-center gap-1.5 no-print">
        {([
          ['faktur', 'Per Faktur'],
          ['supplier', 'Per Supplier'],
          ['barang', 'Per Barang'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setGroupBy(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${
              groupBy === key ? 'bg-[#0B5FD7] text-white border-[#0B5FD7]' : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div ref={printRef} className="print-area space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Total Pembelian</div>
            <div className="text-2xl font-bold font-mono tabular-nums mt-1">{formatRupiah(totalBuy)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Jumlah Faktur Beli</div>
            <div className="text-2xl font-bold font-mono tabular-nums mt-1">{formatNumber(filtered.length)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Sisa Hutang Supplier</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-red-600 mt-1">{formatRupiah(totalUnpaid)}</div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {groupBy === 'faktur' ? (
            <table className="w-full text-left text-[13px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">No. Faktur</th>
                  <th className="px-4 py-3 font-semibold">Tanggal</th>
                  <th className="px-4 py-3 font-semibold">Supplier</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-10 text-center text-xs text-slate-500">Belum ada pembelian pada periode ini.</td></tr>
                ) : (
                  filtered.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold">{p.invoiceNo}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{formatDateTime(p.purchasedAt)}</td>
                      <td className="px-4 py-2.5">{p.supplierName}</td>
                      <td className="px-4 py-2.5 text-xs capitalize">{p.paymentStatus.replace('_', ' ')}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">{formatRupiah(p.grandTotal)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-[13px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold capitalize">{groupBy}</th>
                  <th className="px-4 py-3 font-semibold text-right">{groupBy === 'barang' ? 'Qty Dibeli' : 'Jml Faktur'}</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Pembelian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {grouped.map((r) => (
                  <tr key={r.label}>
                    <td className="px-4 py-2.5 font-medium">{r.label}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(r.count)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold">{formatRupiah(r.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------- Laporan Kasir (Laci Kas & Shift) ------------------- */
export function ReportCashierView({ shifts, store }: { shifts: CashierShift[]; store: StoreProfile }) {
  const printRef = useRef<HTMLDivElement>(null);
  const closed = shifts.filter((s) => s.status === 'tutup');
  const totalCashSales = shifts.reduce((a, b) => a + b.cashSales, 0);
  const totalNonCash = shifts.reduce((a, b) => a + b.nonCashSales, 0);
  const totalVariance = closed.reduce((a, b) => a + (b.difference || 0), 0);

  return (
    <div className="space-y-5">
      <ReportHeader
        title="Laporan Kasir & Laci Kas"
        subtitle={`Rekap buka/tutup shift kasir, penerimaan tunai vs non-tunai & selisih kas · ${store.name}`}
        onPrint={() => printElement(printRef.current, { title: `Laporan Shift Kasir — ${store.name}`, pageSize: 'A4 landscape', margin: '8mm' })}
        onExport={() =>
          downloadCsv(
            'laporan-kasir-shift.csv',
            ['Kasir', 'Buka', 'Tutup', 'Modal Awal', 'Tunai', 'Non-Tunai', 'Seharusnya', 'Aktual', 'Selisih', 'Status'],
            shifts.map((s) => [s.cashierName, s.openedAt, s.closedAt || '', s.openingCash, s.cashSales, s.nonCashSales, s.expectedCash, s.actualCash ?? '', s.difference ?? '', s.status]),
          )
        }
      />

      <div ref={printRef} className="print-area space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Total Penjualan Tunai Shift</div>
            <div className="text-2xl font-bold font-mono tabular-nums mt-1">{formatRupiah(totalCashSales)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Total Non-Tunai (QRIS/E-Wallet/TF)</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#0B5FD7] mt-1">{formatRupiah(totalNonCash)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs text-slate-500">Akumulasi Selisih Laci</div>
            <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${totalVariance < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
              {formatRupiah(totalVariance)}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Kasir / Waktu Buka</th>
                  <th className="px-4 py-3 font-semibold text-right">Modal Awal</th>
                  <th className="px-4 py-3 font-semibold text-right">Tunai</th>
                  <th className="px-4 py-3 font-semibold text-right">Non-Tunai</th>
                  <th className="px-4 py-3 font-semibold text-right">Seharusnya</th>
                  <th className="px-4 py-3 font-semibold text-right">Kas Aktual</th>
                  <th className="px-4 py-3 font-semibold text-right">Selisih</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shifts.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-10 text-center text-xs text-slate-500">Belum ada riwayat shift kasir.</td></tr>
                ) : (
                  shifts.map((s) => (
                    <tr key={s.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900">{s.cashierName}</div>
                        <div className="text-[11px] text-slate-500">{formatDateTime(s.openedAt)}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatRupiah(s.openingCash)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatRupiah(s.cashSales)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatRupiah(s.nonCashSales)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium">{formatRupiah(s.expectedCash)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{s.actualCash !== undefined ? formatRupiah(s.actualCash) : '-'}</td>
                      <td className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${(s.difference || 0) < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                        {s.difference !== undefined ? formatRupiah(s.difference) : '-'}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-semibold capitalize">{s.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------- Laporan Neraca (Balance Sheet) ------------------- */
export function ReportBalanceSheetView({
  cashAccounts,
  cashFlows,
  products,
  sales,
  purchases,
  returns,
  store,
}: {
  cashAccounts: CashAccount[];
  cashFlows: CashFlow[];
  products: Product[];
  sales: Sale[];
  purchases: Purchase[];
  returns: ReturnRecord[];
  store: StoreProfile;
}) {
  const printRef = useRef<HTMLDivElement>(null);
  const sheet = useMemo(() => {
    const openingCash = cashAccounts
      .filter((a) => a.type === 'kas' || a.type === 'bank' || a.type === 'ewallet')
      .reduce((acc, a) => acc + a.balance, 0);
    const cfIn = cashFlows.filter((c) => c.flowType === 'masuk').reduce((acc, c) => acc + c.amount, 0);
    const cfOut = cashFlows.filter((c) => c.flowType === 'keluar').reduce((acc, c) => acc + c.amount, 0);
    const cashBalance = openingCash + cfIn - cfOut;

    const receivables = sales
      .filter((s) => s.paymentStatus === 'belum_lunas')
      .reduce((acc, s) => acc + s.remainingAmount, 0);
    const inventoryValue = products
      .filter((p) => !p.isService)
      .reduce((acc, p) => acc + Math.max(0, p.stock) * p.purchasePrice, 0);

    const totalAssets = cashBalance + receivables + inventoryValue;

    const payables = purchases
      .filter((p) => p.paymentStatus === 'belum_lunas')
      .reduce((acc, p) => acc + p.remainingAmount, 0);

    const netSales =
      sales.filter((s) => s.paymentStatus !== 'retur').reduce((acc, s) => acc + s.subtotal - s.discountTotal, 0) -
      returns.filter((r) => r.returnType === 'penjualan').reduce((acc, r) => acc + r.totalAmount, 0);
    const cogs = sales.filter((s) => s.paymentStatus !== 'retur').reduce((acc, s) => acc + s.costTotal, 0);
    const opex = cashFlows
      .filter((c) => c.flowType === 'keluar' && !['Pembelian Stok', 'Retur Penjualan', 'Pembayaran Hutang'].includes(c.category))
      .reduce((acc, c) => acc + c.amount, 0);
    const currentEarnings = netSales - cogs - opex;
    const ownerCapital = totalAssets - payables - currentEarnings;
    const totalLiabilitiesEquity = payables + ownerCapital + currentEarnings;

    return {
      cashBalance,
      receivables,
      inventoryValue,
      totalAssets,
      payables,
      ownerCapital,
      currentEarnings,
      totalLiabilitiesEquity,
    };
  }, [cashAccounts, cashFlows, products, sales, purchases, returns]);

  return (
    <div className="space-y-5">
      <ReportHeader
        title="Laporan Neraca (Balance Sheet)"
        subtitle={`Posisi keuangan otomatis: Aktiva (Harta) vs Pasiva (Kewajiban & Modal) · ${store.name}`}
        onPrint={() => printElement(printRef.current, { title: `Laporan Neraca — ${store.name}`, pageSize: 'A4 portrait', margin: '10mm' })}
        onExport={() =>
          downloadCsv(
            'laporan-neraca.csv',
            ['Pos Neraca', 'Kelompok', 'Nominal'],
            [
              ['Kas, Bank & E-Wallet', 'Aktiva', sheet.cashBalance],
              ['Piutang Pelanggan', 'Aktiva', sheet.receivables],
              ['Persediaan Barang Dagang', 'Aktiva', sheet.inventoryValue],
              ['TOTAL AKTIVA', 'Aktiva', sheet.totalAssets],
              ['Hutang Supplier', 'Pasiva', sheet.payables],
              ['Modal Disetor / Ditahan', 'Pasiva', sheet.ownerCapital],
              ['Laba / Rugi Tahun Berjalan', 'Pasiva', sheet.currentEarnings],
              ['TOTAL PASIVA', 'Pasiva', sheet.totalLiabilitiesEquity],
            ],
          )
        }
      />

      <div ref={printRef} className="print-area grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-sm">
          <div className="border-b border-slate-200 pb-3 font-bold text-slate-900">AKTIVA (Aset / Harta)</div>
          <div className="flex justify-between text-slate-700">
            <span>Kas, Bank &amp; E-Wallet</span>
            <span className="font-mono tabular-nums">{formatRupiah(sheet.cashBalance)}</span>
          </div>
          <div className="flex justify-between text-slate-700">
            <span>Piutang Usaha (Pelanggan)</span>
            <span className="font-mono tabular-nums">{formatRupiah(sheet.receivables)}</span>
          </div>
          <div className="flex justify-between text-slate-700">
            <span>Persediaan Barang Dagang (HPP)</span>
            <span className="font-mono tabular-nums">{formatRupiah(sheet.inventoryValue)}</span>
          </div>
          <div className="flex justify-between pt-3 border-t-2 border-slate-900 font-bold text-base">
            <span>Total Aktiva</span>
            <span className="font-mono tabular-nums text-[#0B5FD7]">{formatRupiah(sheet.totalAssets)}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-sm">
          <div className="border-b border-slate-200 pb-3 font-bold text-slate-900">PASIVA (Kewajiban &amp; Modal)</div>
          <div className="flex justify-between text-slate-700">
            <span>Hutang Usaha (Supplier)</span>
            <span className="font-mono tabular-nums text-red-600">{formatRupiah(sheet.payables)}</span>
          </div>
          <div className="flex justify-between text-slate-700">
            <span>Modal Pemilik (Saldo Awal &amp; Penyesuaian)</span>
            <span className="font-mono tabular-nums">{formatRupiah(sheet.ownerCapital)}</span>
          </div>
          <div className="flex justify-between text-slate-700">
            <span>Laba / (Rugi) Berjalan</span>
            <span className={`font-mono tabular-nums ${sheet.currentEarnings >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
              {formatRupiah(sheet.currentEarnings)}
            </span>
          </div>
          <div className="flex justify-between pt-3 border-t-2 border-slate-900 font-bold text-base">
            <span>Total Pasiva</span>
            <span className="font-mono tabular-nums text-[#0B5FD7]">{formatRupiah(sheet.totalLiabilitiesEquity)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------- Jurnal Umum & Buku Besar Otomatis ------------------- */
interface JournalLine {
  date: string;
  refNo: string;
  account: string;
  desc: string;
  debit: number;
  credit: number;
}

export function ReportJournalView({
  sales,
  purchases,
  returns,
  cashFlows,
  debtPayments,
  store,
}: {
  sales: Sale[];
  purchases: Purchase[];
  returns: ReturnRecord[];
  cashFlows: CashFlow[];
  debtPayments: DebtPayment[];
  store: StoreProfile;
}) {
  const [tab, setTab] = useState<'jurnal' | 'bukubesar'>('jurnal');
  const [selectedAccount, setSelectedAccount] = useState<string>('ALL');
  const printRef = useRef<HTMLDivElement>(null);

  const entries = useMemo<JournalLine[]>(() => {
    const out: JournalLine[] = [];

    sales
      .filter((s) => s.paymentStatus !== 'retur')
      .forEach((s) => {
        const cashAcct =
          s.paymentMethod === 'piutang'
            ? '1-102 Piutang Usaha'
            : s.paymentMethod === 'transfer'
              ? '1-103 Bank'
              : s.paymentMethod === 'qris' || s.paymentMethod === 'ewallet'
                ? '1-104 QRIS / E-Wallet'
                : '1-101 Kas Toko';
        out.push({ date: s.soldAt, refNo: s.invoiceNo, account: cashAcct, desc: `Penjualan ${s.customerName}`, debit: s.grandTotal, credit: 0 });
        out.push({ date: s.soldAt, refNo: s.invoiceNo, account: '4-101 Pendapatan Penjualan', desc: `Penjualan ${s.customerName}`, debit: 0, credit: s.grandTotal });
        if (s.costTotal > 0) {
          out.push({ date: s.soldAt, refNo: s.invoiceNo, account: '5-101 Harga Pokok Penjualan', desc: `HPP ${s.invoiceNo}`, debit: s.costTotal, credit: 0 });
          out.push({ date: s.soldAt, refNo: s.invoiceNo, account: '1-105 Persediaan Barang', desc: `HPP ${s.invoiceNo}`, debit: 0, credit: s.costTotal });
        }
      });

    purchases.forEach((p) => {
      const creditAcct =
        p.paymentMethod === 'hutang'
          ? '2-101 Hutang Usaha'
          : p.paymentMethod === 'transfer'
            ? '1-103 Bank'
            : '1-101 Kas Toko';
      out.push({ date: p.purchasedAt, refNo: p.invoiceNo, account: '1-105 Persediaan Barang', desc: `Pembelian ${p.supplierName}`, debit: p.grandTotal, credit: 0 });
      out.push({ date: p.purchasedAt, refNo: p.invoiceNo, account: creditAcct, desc: `Pembelian ${p.supplierName}`, debit: 0, credit: p.grandTotal });
    });

    debtPayments.forEach((dp) => {
      if (dp.debtType === 'piutang') {
        out.push({ date: dp.paidAt, refNo: dp.refNo, account: '1-101 Kas Toko', desc: `Pelunasan Piutang ${dp.partnerName}`, debit: dp.amount, credit: 0 });
        out.push({ date: dp.paidAt, refNo: dp.refNo, account: '1-102 Piutang Usaha', desc: `Pelunasan Piutang ${dp.partnerName}`, debit: 0, credit: dp.amount });
      } else {
        out.push({ date: dp.paidAt, refNo: dp.refNo, account: '2-101 Hutang Usaha', desc: `Bayar Hutang ${dp.partnerName}`, debit: dp.amount, credit: 0 });
        out.push({ date: dp.paidAt, refNo: dp.refNo, account: '1-101 Kas Toko', desc: `Bayar Hutang ${dp.partnerName}`, debit: 0, credit: dp.amount });
      }
    });

    returns.forEach((r) => {
      if (r.returnType === 'penjualan') {
        out.push({ date: r.returnedAt, refNo: r.returnNo, account: '4-102 Retur Penjualan', desc: `Retur ${r.partnerName}`, debit: r.totalAmount, credit: 0 });
        out.push({ date: r.returnedAt, refNo: r.returnNo, account: '1-101 Kas Toko', desc: `Retur ${r.partnerName}`, debit: 0, credit: r.totalAmount });
      }
    });

    cashFlows
      .filter((c) => !['Penjualan POS', 'DP Penjualan Kredit', 'Pembelian Stok', 'Pelunasan Piutang', 'Pembayaran Hutang', 'Retur Penjualan'].includes(c.category))
      .forEach((c) => {
        if (c.flowType === 'keluar') {
          out.push({ date: c.transactedAt, refNo: c.refNo, account: `5-200 ${c.category}`, desc: c.description || c.category, debit: c.amount, credit: 0 });
          out.push({ date: c.transactedAt, refNo: c.refNo, account: '1-101 Kas Toko', desc: c.description || c.category, debit: 0, credit: c.amount });
        } else {
          out.push({ date: c.transactedAt, refNo: c.refNo, account: '1-101 Kas Toko', desc: c.description || c.category, debit: c.amount, credit: 0 });
          out.push({ date: c.transactedAt, refNo: c.refNo, account: `4-200 ${c.category}`, desc: c.description || c.category, debit: 0, credit: c.amount });
        }
      });

    return out.sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [sales, purchases, returns, cashFlows, debtPayments]);

  const accounts = useMemo(() => Array.from(new Set(entries.map((e) => e.account))).sort(), [entries]);
  const filteredLines = selectedAccount === 'ALL' ? entries : entries.filter((e) => e.account === selectedAccount);
  const sumDebit = filteredLines.reduce((a, b) => a + b.debit, 0);
  const sumCredit = filteredLines.reduce((a, b) => a + b.credit, 0);

  return (
    <div className="space-y-5">
      <ReportHeader
        title="Jurnal Umum & Buku Besar"
        subtitle={`Pembukuan berpasangan (double-entry) otomatis dari seluruh transaksi · ${store.name}`}
        onPrint={() => printElement(printRef.current, { title: `Jurnal & Buku Besar — ${store.name}`, pageSize: 'A4 portrait', margin: '10mm' })}
        onExport={() =>
          downloadCsv(
            tab === 'jurnal' ? 'jurnal-umum.csv' : 'buku-besar.csv',
            ['Tanggal', 'Ref', 'Akun Perkiraan', 'Keterangan', 'Debit', 'Kredit'],
            filteredLines.map((l) => [l.date, l.refNo, l.account, l.desc, l.debit, l.credit]),
          )
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => { setTab('jurnal'); setSelectedAccount('ALL'); }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md ${tab === 'jurnal' ? 'bg-white text-[#0B5FD7] shadow-sm' : 'text-slate-600'}`}
          >
            Jurnal Umum
          </button>
          <button
            type="button"
            onClick={() => { setTab('bukubesar'); setSelectedAccount(accounts[0] || 'ALL'); }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md ${tab === 'bukubesar' ? 'bg-white text-[#0B5FD7] shadow-sm' : 'text-slate-600'}`}
          >
            Buku Besar per Akun
          </button>
        </div>

        {tab === 'bukubesar' && (
          <select
            value={selectedAccount}
            onChange={(e) => setSelectedAccount(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="ALL">Semua Akun</option>
            {accounts.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        )}
      </div>

      <div ref={printRef} className="print-area bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Tanggal / Ref</th>
                <th className="px-4 py-3 font-semibold">Akun Perkiraan</th>
                <th className="px-4 py-3 font-semibold">Keterangan</th>
                <th className="px-4 py-3 font-semibold text-right">Debit</th>
                <th className="px-4 py-3 font-semibold text-right">Kredit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLines.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-xs text-slate-500">Belum ada jurnal transaksi tercatat.</td></tr>
              ) : (
                filteredLines.slice(0, 200).map((l, idx) => (
                  <tr key={`${l.refNo}-${l.account}-${idx}`}>
                    <td className="px-4 py-2">
                      <div className="font-mono text-xs font-semibold">{l.refNo}</div>
                      <div className="text-[11px] text-slate-500">{formatDateTime(l.date)}</div>
                    </td>
                    <td className={`px-4 py-2 text-xs font-medium ${l.credit > 0 ? 'pl-8 text-slate-600' : 'text-slate-900'}`}>
                      {l.account}
                    </td>
                    <td className="px-4 py-2 text-xs text-slate-600">{l.desc}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">{l.debit > 0 ? formatRupiah(l.debit) : '-'}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">{l.credit > 0 ? formatRupiah(l.credit) : '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-bold text-xs">
              <tr>
                <td colSpan={3} className="px-4 py-3 text-right">Total Mutasi ({filteredLines.length} baris)</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{formatRupiah(sumDebit)}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{formatRupiah(sumCredit)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
