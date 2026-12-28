import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Clock,
  CreditCard,
  Package,
  Plus,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDateTime, formatNumber, formatRupiah } from '../lib/format';
import type {
  ActivityLog,
  Branch,
  CashAccount,
  CashFlow,
  Customer,
  ModuleRecord,
  NavSection,
  Product,
  Purchase,
  Sale,
  StoreProfile,
} from '../types';

type PeriodKey = 'kemarin' | 'hari_ini' | '7_hari' | 'bulan_ini' | 'bulan_lalu' | 'tahun_ini';
type ChartMetric = 'omzet' | 'laba_bersih' | 'laba_kotor' | 'transaksi' | 'rata_nota' | 'hari_aktif' | 'omzet_hari';

interface DashboardViewProps {
  store: StoreProfile;
  branches: Branch[];
  products: Product[];
  customers: Customer[];
  cashAccounts: CashAccount[];
  sales: Sale[];
  purchases: Purchase[];
  cashFlows: CashFlow[];
  moduleRecords: ModuleRecord[];
  activityLogs: ActivityLog[];
  branchFilter: string;
  onBranchChange?: (branchId: string) => void;
  onNavigate: (section: NavSection) => void;
  onSeedDemo: () => Promise<void>;
  seeding: boolean;
  onViewReceipt: (sale: Sale) => void;
  operatorName?: string;
}

const PERIOD_LABELS: Array<{ key: PeriodKey; label: string }> = [
  { key: 'kemarin', label: 'Kemarin' },
  { key: 'hari_ini', label: 'Hari ini' },
  { key: '7_hari', label: '7 hari' },
  { key: 'bulan_ini', label: 'Bulan ini' },
  { key: 'bulan_lalu', label: 'Bulan lalu' },
  { key: 'tahun_ini', label: 'Tahun ini' },
];

const METRIC_TABS: Array<{ key: ChartMetric; label: string }> = [
  { key: 'omzet', label: 'Omzet' },
  { key: 'laba_bersih', label: 'Laba bersih' },
  { key: 'laba_kotor', label: 'Laba kotor' },
  { key: 'transaksi', label: 'Transaksi' },
  { key: 'rata_nota', label: 'Rata-rata nota' },
  { key: 'hari_aktif', label: 'Hari aktif' },
  { key: 'omzet_hari', label: 'Omzet / hari' },
];

function getPeriodRange(period: PeriodKey): { start: Date; end: Date; prevStart: Date; prevEnd: Date } {
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

  if (period === 'hari_ini') {
    const start = startOfDay(now);
    const end = endOfDay(now);
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    return { start, end, prevStart: startOfDay(y), prevEnd: endOfDay(y) };
  }
  if (period === 'kemarin') {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    const y2 = new Date(now);
    y2.setDate(y2.getDate() - 2);
    return { start: startOfDay(y), end: endOfDay(y), prevStart: startOfDay(y2), prevEnd: endOfDay(y2) };
  }
  if (period === '7_hari') {
    const start = startOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
    const end = endOfDay(now);
    const prevStart = startOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13));
    const prevEnd = endOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7));
    return { start, end, prevStart, prevEnd };
  }
  if (period === 'bulan_lalu') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = endOfDay(new Date(now.getFullYear(), now.getMonth(), 0));
    const prevStart = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    const prevEnd = endOfDay(new Date(now.getFullYear(), now.getMonth() - 1, 0));
    return { start, end, prevStart, prevEnd };
  }
  if (period === 'tahun_ini') {
    const start = new Date(now.getFullYear(), 0, 1);
    const end = endOfDay(now);
    const prevStart = new Date(now.getFullYear() - 1, 0, 1);
    const prevEnd = endOfDay(new Date(now.getFullYear() - 1, 11, 31));
    return { start, end, prevStart, prevEnd };
  }
  // bulan_ini default
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = endOfDay(now);
  const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevEnd = endOfDay(new Date(now.getFullYear(), now.getMonth(), 0));
  return { start, end, prevStart, prevEnd };
}

function miniSpark(vals: number[], color = '#126AB2') {
  const safe = vals.length > 1 ? vals : [0, 0, 0, 0];
  const max = Math.max(...safe, 1);
  const w = 72;
  const h = 24;
  const pts = safe
    .map((v, i) => {
      const x = (i / Math.max(1, safe.length - 1)) * w;
      const y = h - (v / max) * (h - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 overflow-visible">
      <polyline fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" points={pts} />
    </svg>
  );
}

export function DashboardView({
  store,
  branches,
  products,
  customers,
  cashAccounts,
  sales,
  purchases,
  cashFlows,
  moduleRecords,
  activityLogs,
  branchFilter,
  onBranchChange,
  onNavigate,
  onSeedDemo,
  seeding,
  onViewReceipt,
  operatorName,
}: DashboardViewProps) {
  const [period, setPeriod] = useState<PeriodKey>('bulan_ini');
  const [metric, setMetric] = useState<ChartMetric>('omzet');
  const [showCompare, setShowCompare] = useState(true);

  const hourNow = new Date().getHours();
  const greeting =
    hourNow < 11 ? 'Selamat pagi' : hourNow < 15 ? 'Selamat siang' : hourNow < 18 ? 'Selamat sore' : 'Selamat malam';

  const dateLabel = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const { start, end, prevStart, prevEnd } = useMemo(() => getPeriodRange(period), [period]);

  const branchSales = useMemo(
    () => (branchFilter === 'all' ? sales : sales.filter((s) => s.branchId === branchFilter)),
    [sales, branchFilter],
  );

  const filteredSales = useMemo(
    () =>
      branchSales.filter((s) => {
        if (s.paymentStatus === 'retur') return false;
        const t = new Date(s.soldAt).getTime();
        return t >= start.getTime() && t <= end.getTime();
      }),
    [branchSales, start, end],
  );

  const prevSales = useMemo(
    () =>
      branchSales.filter((s) => {
        if (s.paymentStatus === 'retur') return false;
        const t = new Date(s.soldAt).getTime();
        return t >= prevStart.getTime() && t <= prevEnd.getTime();
      }),
    [branchSales, prevStart, prevEnd],
  );

  const filteredExpenses = useMemo(
    () =>
      cashFlows
        .filter((cf) => {
          if (cf.flowType !== 'keluar') return false;
          if (branchFilter !== 'all' && cf.branchId !== branchFilter) return false;
          if (cf.category === 'Pembelian Stok' || cf.category === 'Pembayaran Hutang' || cf.category === 'Retur Penjualan') {
            return false;
          }
          const t = new Date(cf.transactedAt).getTime();
          return t >= start.getTime() && t <= end.getTime();
        })
        .reduce((acc, cf) => acc + cf.amount, 0),
    [cashFlows, branchFilter, start, end],
  );

  // KPI computations
  const kpi = useMemo(() => {
    const omzet = filteredSales.reduce((a, s) => a + s.grandTotal, 0);
    const hpp = filteredSales.reduce((a, s) => a + s.costTotal, 0);
    const labaKotor = omzet - hpp;
    const labaBersih = labaKotor - filteredExpenses;
    const trx = filteredSales.length;
    const avgNota = trx > 0 ? omzet / trx : 0;
    const itemTerjual = filteredSales.reduce((a, s) => a + s.items.reduce((b, it) => b + it.qty, 0), 0);
    const uniqueCust = new Set(filteredSales.map((s) => s.customerId || s.customerName)).size;

    const prevOmzet = prevSales.reduce((a, s) => a + s.grandTotal, 0);
    const growth = prevOmzet > 0 ? ((omzet - prevOmzet) / prevOmzet) * 100 : omzet > 0 ? 100 : 0;
    const marginKotor = omzet > 0 ? (labaKotor / omzet) * 100 : 0;
    const marginBersih = omzet > 0 ? (labaBersih / omzet) * 100 : 0;
    return { omzet, hpp, labaKotor, labaBersih, trx, avgNota, itemTerjual, uniqueCust, prevOmzet, growth, marginKotor, marginBersih };
  }, [filteredSales, prevSales, filteredExpenses]);

  // Daily chart series
  const chartData = useMemo(() => {
    const map = new Map<string, { label: string; omzet: number; hpp: number; trx: number; prev: number }>();
    const dayMs = 86400000;
    const totalDays = Math.min(31, Math.max(7, Math.ceil((end.getTime() - start.getTime()) / dayMs)));
    for (let i = 0; i < totalDays; i++) {
      const d = new Date(start.getTime() + i * dayMs);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      map.set(key, {
        label: d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }),
        omzet: 0,
        hpp: 0,
        trx: 0,
        prev: 0,
      });
    }
    // Use real sales if available, fill prev comparison line from prevSales bucketed by day index
    filteredSales.forEach((s) => {
      const d = new Date(s.soldAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const row = map.get(key);
      if (row) {
        row.omzet += s.grandTotal;
        row.hpp += s.costTotal;
        row.trx += 1;
      }
    });
    const keys = Array.from(map.keys());
    prevSales.forEach((s, idx) => {
      const k = keys[idx % Math.max(1, keys.length)];
      if (k && map.has(k)) {
        map.get(k)!.prev += s.grandTotal;
      }
    });

    const expPerDay = filteredExpenses / Math.max(1, keys.length);
    return Array.from(map.values()).map((r) => {
      const labaKotor = r.omzet - r.hpp;
      const labaBersih = labaKotor - (r.trx > 0 ? expPerDay : 0);
      const avg = r.trx > 0 ? r.omzet / r.trx : 0;
      const value =
        metric === 'omzet'
          ? r.omzet
          : metric === 'laba_kotor'
            ? labaKotor
            : metric === 'laba_bersih'
              ? labaBersih
              : metric === 'transaksi'
                ? r.trx
                : metric === 'rata_nota'
                  ? avg
                  : metric === 'hari_aktif'
                    ? r.trx > 0
                      ? 1
                      : 0
                    : r.omzet;
      return {
        label: r.label,
        value: Math.round(value),
        prev: Math.round(metric === 'omzet' ? r.prev : r.prev * 0.12),
      };
    });
  }, [filteredSales, prevSales, start, end, metric, filteredExpenses]);

  const chartStats = useMemo(() => {
    const vals = chartData.map((d) => d.value);
    const total = vals.reduce((a, b) => a + b, 0);
    const max = vals.length ? Math.max(...vals) : 0;
    const min = vals.length ? Math.min(...vals) : 0;
    const avg = vals.length ? total / vals.length : 0;
    return { total, max, min, avg };
  }, [chartData]);

  // Top products ("Paling laku")
  const topProducts = useMemo(() => {
    const m = new Map<string, { name: string; qty: number; rev: number }>();
    filteredSales.forEach((s) =>
      s.items.forEach((it) => {
        const cur = m.get(it.productId) || { name: it.name, qty: 0, rev: 0 };
        cur.qty += it.qty;
        cur.rev += it.subtotal;
        m.set(it.productId, cur);
      }),
    );
    return Array.from(m.values())
      .sort((a, b) => b.rev - a.rev)
      .slice(0, 5);
  }, [filteredSales]);

  // Payment methods breakdown
  const paymentBreakdown = useMemo(() => {
    const buckets: Record<string, { label: string; color: string; amount: number; count: number }> = {
      tunai: { label: 'Tunai', color: '#126AB2', amount: 0, count: 0 },
      qris: { label: 'QRIS / E-Wallet', color: '#EC248C', amount: 0, count: 0 },
      transfer: { label: 'Transfer Bank', color: '#0EA5E9', amount: 0, count: 0 },
      piutang: { label: 'Kredit / Tempo', color: '#FDD604', amount: 0, count: 0 },
    };
    filteredSales.forEach((s) => {
      const k = s.paymentMethod === 'ewallet' ? 'qris' : s.paymentMethod;
      if (buckets[k]) {
        buckets[k].amount += s.grandTotal;
        buckets[k].count += 1;
      }
    });
    const total = Object.values(buckets).reduce((a, b) => a + b.amount, 0);
    return { items: Object.values(buckets), total };
  }, [filteredSales]);

  // Hourly heatmap ("Jam ramai")
  const hourlyMap = useMemo(() => {
    const hours = Array.from({ length: 15 }, (_, i) => i + 7); // 07:00 - 21:00
    const counts = new Map<number, number>();
    hours.forEach((h) => counts.set(h, 0));
    filteredSales.forEach((s) => {
      const h = new Date(s.soldAt).getHours();
      if (counts.has(h)) counts.set(h, (counts.get(h) || 0) + 1);
    });
    const max = Math.max(...Array.from(counts.values()), 1);
    const busiest = hours.reduce((best, h) => ((counts.get(h) || 0) > (counts.get(best) || 0) ? h : best), 9);
    return { hours, counts, max, busiest };
  }, [filteredSales]);

  // Attention alerts ("Perlu perhatian")
  const alerts = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const piutangLewat = sales.filter((s) => s.paymentStatus === 'belum_lunas' && s.remainingAmount > 0 && (!s.dueDate || s.dueDate <= today));
    const hutangLewat = purchases.filter((p) => p.paymentStatus === 'belum_lunas' && p.remainingAmount > 0 && (!p.dueDate || p.dueDate <= today));
    const stokMin = products.filter((p) => !p.isService && p.status === 'aktif' && p.stock <= p.minStock);
    const servisJalan = moduleRecords.filter((m) => m.module === 'servis' && m.status !== 'diambil');
    const giroPending = moduleRecords.filter((m) => (m.module === 'giro_in' || m.module === 'giro_out') && m.status === 'belum_cair');
    const gadaiAktif = moduleRecords.filter((m) => m.module === 'gadai' && m.status === 'aktif');
    return [
      { label: 'Piutang lewat jatuh tempo', count: piutangLewat.length, amount: piutangLewat.reduce((a, b) => a + b.remainingAmount, 0), tone: 'red' as const, nav: 'tx_terima_piutang' as NavSection, icon: CreditCard },
      { label: 'Hutang lewat jatuh tempo', count: hutangLewat.length, amount: hutangLewat.reduce((a, b) => a + b.remainingAmount, 0), tone: 'red' as const, nav: 'tx_bayar_hutang' as NavSection, icon: AlertTriangle },
      { label: 'Stok di bawah minimum', count: stokMin.length, amount: 0, tone: 'amber' as const, nav: 'master_products' as NavSection, icon: Package },
      { label: 'Servis sedang berjalan', count: servisJalan.length, amount: servisJalan.reduce((a, b) => a + b.amount, 0), tone: 'blue' as const, nav: 'tx_servis' as NavSection, icon: Wrench },
      { label: 'Giro belum cair', count: giroPending.length, amount: giroPending.reduce((a, b) => a + b.amount, 0), tone: 'amber' as const, nav: 'tx_giro_in' as NavSection, icon: Clock },
      { label: 'Gadai aktif berjalan', count: gadaiAktif.length, amount: gadaiAktif.reduce((a, b) => a + b.amount, 0), tone: 'slate' as const, nav: 'tx_gadai' as NavSection, icon: Building2 },
    ];
  }, [sales, purchases, products, moduleRecords]);

  // Top customers
  const topCustomers = useMemo(() => {
    const m = new Map<string, { name: string; trx: number; total: number }>();
    filteredSales.forEach((s) => {
      const k = s.customerName || 'Pelanggan Umum';
      const cur = m.get(k) || { name: k, trx: 0, total: 0 };
      cur.trx += 1;
      cur.total += s.grandTotal;
      m.set(k, cur);
    });
    return Array.from(m.values()).sort((a, b) => b.total - a.total).slice(0, 5);
  }, [filteredSales]);

  // Sales per branch
  const branchStats = useMemo(() => {
    const list = branches.length ? branches : [{ id: 'cab-pusat', name: store.name, code: 'CB-01', isMain: true, status: 'aktif' as const, ownerId: store.ownerId }];
    return list.map((b) => {
      const bs = filteredSales.filter((s) => s.branchId === b.id);
      return { id: b.id, name: b.name, trx: bs.length, total: bs.reduce((a, s) => a + s.grandTotal, 0) };
    });
  }, [branches, filteredSales, store]);

  const totalAttention = alerts.filter((a) => a.count > 0 && a.tone !== 'slate').length;
  const sparkSeries = chartData.slice(-7).map((d) => d.value);
  const liquidAccounts = cashAccounts.filter((a) => a.type !== 'biaya');
  const totalCash = liquidAccounts.reduce((a, b) => a + b.balance, 0);

  return (
    <div className="space-y-4">
      {/* Vibrant RFD Hero Welcome Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0B4575] via-[#126AB2] to-[#56A8E8] p-4 sm:p-5 text-white shadow-md flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 text-[10.5px] font-bold text-[#FDD604] uppercase tracking-wider">
            <span>{dateLabel}</span>
            <span>·</span>
            <span>RINGKASAN BISNIS {store.name.toUpperCase()}</span>
          </div>
          <h1 className="text-[22px] font-extrabold text-white tracking-tight mt-0.5">
            {greeting}, {operatorName || 'Owner'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-white/15 backdrop-blur-xs border border-white/25 rounded-xl p-0.5 overflow-x-auto max-w-full">
            {PERIOD_LABELS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPeriod(p.key)}
                className={`px-2.5 py-1 text-[11.5px] font-bold rounded-lg whitespace-nowrap transition-colors ${
                  period === p.key ? 'bg-[#FDD604] text-[#0B4575] shadow-2xs' : 'text-blue-50 hover:text-white hover:bg-white/10'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {branches.length > 0 && onBranchChange && (
            <select
              value={branchFilter}
              onChange={(e) => onBranchChange(e.target.value)}
              className="h-8 px-2.5 text-xs font-bold bg-white/15 border border-white/25 rounded-xl text-white focus:outline-none cursor-pointer"
            >
              <option value="all" className="text-slate-900">Semua cabang</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id} className="text-slate-900">
                  {b.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-extrabold text-[#0B4575] bg-[#FDD604] hover:bg-[#f0c800] rounded-xl whitespace-nowrap transition-colors shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            Penjualan baru
          </button>
        </div>
      </div>

      {/* First-time onboarding banner if store has no products */}
      {products.length === 0 && (
        <div className="bg-gradient-to-r from-[#DCECF9] to-[#F3F8FD] border border-[#126AB2]/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-[#126AB2] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-[#0B4575]">Mulai cepat dengan data contoh minimarket</div>
              <div className="text-xs text-slate-600">
                Isi otomatis barang, pelanggan, supplier, penjualan, PO, biaya, servis, giro, gadai, dan BRILink agar semua modul RFD Retail langsung terisi.
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void onSeedDemo()}
            className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0B4575] to-[#3B93DC] hover:brightness-105 rounded-xl whitespace-nowrap disabled:opacity-60 shadow-xs"
          >
            {seeding ? 'Mengisi data...' : 'Isi Data Contoh'}
          </button>
        </div>
      )}

      {/* Insight Ticker Bar */}
      <div className="bg-white border border-blue-200/80 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-600 shadow-2xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#126AB2]">
          <TrendingUp className="w-3.5 h-3.5 text-[#EC248C]" />
          Ringkasan:
        </span>
        <span>
          Omzet <strong className="font-num text-slate-900 tabular-nums">{formatRupiah(kpi.omzet)}</strong>
        </span>
        <span className="text-slate-300">·</span>
        <span>
          Margin kotor <strong className="text-emerald-700 tabular-nums">{kpi.marginKotor.toFixed(1)}%</strong>
        </span>
        <span className="text-slate-300">·</span>
        <span>
          Terlaris <strong className="text-slate-900">{topProducts[0]?.name || '-'}</strong>
        </span>
        <span className="text-slate-300">·</span>
        <span>
          Jam tersibuk <strong className="text-slate-900">{String(hourlyMap.busiest).padStart(2, '0')}:00</strong>
        </span>
        <span className="text-slate-300">·</span>
        <span className={totalAttention > 0 ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium'}>
          {totalAttention} hal perlu ditindaklanjuti
        </span>
      </div>

      {/* 7 KPI Cards Row matching video */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
        {[
          {
            label: 'Omzet',
            value: formatRupiah(kpi.omzet),
            sub: `${kpi.growth >= 0 ? '+' : ''}${kpi.growth.toFixed(1)}% vs periode lalu`,
            subColor: kpi.growth >= 0 ? 'text-emerald-600' : 'text-red-600',
            spark: sparkSeries,
            color: '#126AB2',
          },
          {
            label: 'Laba Kotor',
            value: formatRupiah(kpi.labaKotor),
            sub: `Margin ${kpi.marginKotor.toFixed(1)}%`,
            subColor: 'text-emerald-600',
            spark: sparkSeries.map((v) => v * 0.2),
            color: '#EC248C',
          },
          {
            label: 'Laba Bersih',
            value: formatRupiah(kpi.labaBersih),
            sub: `Margin ${kpi.marginBersih.toFixed(1)}%`,
            subColor: kpi.labaBersih >= 0 ? 'text-emerald-600' : 'text-red-600',
            spark: sparkSeries.map((v) => Math.max(0, v * 0.14)),
            color: kpi.labaBersih >= 0 ? '#059669' : '#DC2626',
          },
          {
            label: 'Transaksi',
            value: formatNumber(kpi.trx),
            sub: 'Nota penjualan sah',
            subColor: 'text-slate-500',
            spark: chartData.slice(-7).map((d) => (d.value > 0 ? 1 : 0)),
            color: '#126AB2',
          },
          {
            label: 'Rata-rata / Nota',
            value: formatRupiah(kpi.avgNota),
            sub: 'Nilai keranjang',
            subColor: 'text-slate-500',
            spark: sparkSeries,
            color: '#0EA5E9',
          },
          {
            label: 'Item Terjual',
            value: formatNumber(kpi.itemTerjual),
            sub: `${products.filter((p) => !p.isService).length} SKU aktif`,
            subColor: 'text-slate-500',
            spark: sparkSeries,
            color: '#EC248C',
          },
          {
            label: 'Pelanggan',
            value: formatNumber(kpi.uniqueCust),
            sub: `dari ${customers.length} terdaftar`,
            subColor: 'text-slate-500',
            spark: sparkSeries,
            color: '#EAB308',
          },
        ].map((card) => (
          <div
            key={card.label}
            style={{ borderTopColor: card.color }}
            className="bg-white border border-blue-200/75 border-t-4 rounded-xl p-3 flex flex-col justify-between gap-2 shadow-xs hover:shadow-md transition-shadow"
          >
            <div className="flex items-start justify-between gap-1">
              <div className="text-[11px] font-bold text-slate-600 leading-tight">{card.label}</div>
              {miniSpark(card.spark, card.color)}
            </div>
            <div>
              <div className="font-num text-[15px] font-extrabold text-[#0B4575] tabular-nums tracking-tight truncate">{card.value}</div>
              <div className={`text-[10.5px] font-semibold mt-0.5 truncate ${card.subColor}`}>{card.sub}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Main 2-Col Row: Tren omzet + Perlu perhatian */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 bg-white border border-blue-200/75 rounded-xl p-4 flex flex-col shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-blue-100">
            <div>
              <h2 className="text-sm font-extrabold text-[#0B4575]">Tren omzet</h2>
              <p className="text-[11px] text-slate-500">Perbandingan kinerja penjualan pada periode terpilih</p>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={showCompare}
                onChange={(e) => setShowCompare(e.target.checked)}
                className="rounded border-slate-300 text-[#126AB2]"
              />
              Perbandingan periode lalu
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1 py-2.5">
            {METRIC_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setMetric(t.key)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                  metric === t.key
                    ? 'bg-[#EDF5FC] text-[#126AB2] font-semibold'
                    : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="h-[220px] w-full mt-1">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="sidBlueGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#126AB2" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#126AB2" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 10, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                  tickFormatter={(v) => (v >= 1000000 ? `${(v / 1000000).toFixed(1)}jt` : v >= 1000 ? `${Math.round(v / 1000)}rb` : String(v))}
                />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                  formatter={(val: unknown) =>
                    metric === 'transaksi' || metric === 'hari_aktif'
                      ? formatNumber(Number(val))
                      : formatRupiah(Number(val))
                  }
                />
                <Area type="monotone" dataKey="value" name="Periode ini" stroke="#126AB2" strokeWidth={2.2} fill="url(#sidBlueGrad)" />
                {showCompare && (
                  <Line type="monotone" dataKey="prev" name="Periode lalu" stroke="#EC248C" strokeWidth={1.5} strokeDasharray="4 4" dot={false} />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 mt-2 border-t border-slate-100">
            {[
              { label: 'Total', val: metric === 'transaksi' || metric === 'hari_aktif' ? formatNumber(chartStats.total) : formatRupiah(chartStats.total) },
              { label: 'Tertinggi', val: metric === 'transaksi' || metric === 'hari_aktif' ? formatNumber(chartStats.max) : formatRupiah(chartStats.max) },
              { label: 'Rata-rata / hari', val: metric === 'transaksi' || metric === 'hari_aktif' ? chartStats.avg.toFixed(1) : formatRupiah(chartStats.avg) },
              { label: 'Terendah', val: metric === 'transaksi' || metric === 'hari_aktif' ? formatNumber(chartStats.min) : formatRupiah(chartStats.min) },
            ].map((s) => (
              <div key={s.label}>
                <div className="text-[10.5px] font-medium text-slate-400">{s.label}</div>
                <div className="text-xs font-bold text-slate-900 tabular-nums mt-0.5">{s.val}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Perlu Perhatian */}
        <div className="xl:col-span-4 bg-white border border-pink-200/80 border-t-4 border-t-[#EC248C] rounded-xl p-4 flex flex-col shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-pink-100">
            <div>
              <h2 className="text-sm font-extrabold text-[#0B4575]">Perlu perhatian</h2>
              <p className="text-[11px] text-slate-500">Klik item untuk langsung menindaklanjuti</p>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-pink-50 text-[#EC248C] border border-pink-200">
              {totalAttention} aktif
            </span>
          </div>

          <div className="divide-y divide-slate-100 mt-1 flex-1">
            {alerts.map((al) => {
              const Icon = al.icon;
              const badgeClass =
                al.count === 0
                  ? 'bg-emerald-50 text-emerald-700'
                  : al.tone === 'red'
                    ? 'bg-red-50 text-red-700'
                    : al.tone === 'amber'
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-[#EDF5FC] text-[#126AB2]';
              return (
                <button
                  key={al.label}
                  type="button"
                  onClick={() => onNavigate(al.nav)}
                  className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 px-1.5 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${badgeClass}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 truncate">{al.label}</div>
                      {al.amount > 0 && (
                        <div className="text-[10.5px] font-num text-slate-500 tabular-nums">{formatRupiah(al.amount)}</div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`font-num text-xs font-bold tabular-nums px-2 py-0.5 rounded ${badgeClass}`}>{al.count}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-300" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3-Col Row: Paling laku, Metode pembayaran, Jam ramai */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-blue-200/75 border-t-4 border-t-[#126AB2] rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-extrabold text-[#0B4575]">Paling laku</h3>
            <button type="button" onClick={() => onNavigate('report_analisis')} className="text-[11px] font-semibold text-[#126AB2] hover:underline">
              Analisis
            </button>
          </div>
          {topProducts.length === 0 ? (
            <div className="text-xs text-slate-400 py-8 text-center">Belum ada penjualan pada periode ini.</div>
          ) : (
            <div className="space-y-3">
              {topProducts.map((tp, idx) => {
                const pct = Math.max(8, Math.round((tp.rev / Math.max(1, topProducts[0].rev)) * 100));
                return (
                  <div key={tp.name}>
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-medium text-slate-800 truncate">
                        {idx + 1}. {tp.name}
                      </span>
                      <span className="font-num font-semibold text-slate-900 tabular-nums shrink-0">{formatRupiah(tp.rev)}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${idx === 0 ? 'bg-[#EC248C]' : 'bg-[#126AB2]'}`} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-[10px] text-slate-500 tabular-nums w-12 text-right">{tp.qty} pcs</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white border border-pink-200/75 border-t-4 border-t-[#EC248C] rounded-xl p-4 shadow-xs">
          <h3 className="text-xs font-extrabold text-[#0B4575] mb-3">Metode pembayaran</h3>
          <div className="h-3.5 w-full rounded-full overflow-hidden bg-slate-100 flex mb-4">
            {paymentBreakdown.total > 0 &&
              paymentBreakdown.items.map((it) => {
                const pct = (it.amount / paymentBreakdown.total) * 100;
                if (pct <= 0) return null;
                return <div key={it.label} style={{ width: `${pct}%`, backgroundColor: it.color }} title={`${it.label}: ${pct.toFixed(1)}%`} />;
              })}
          </div>
          <div className="space-y-2.5">
            {paymentBreakdown.items.map((it) => {
              const pct = paymentBreakdown.total > 0 ? (it.amount / paymentBreakdown.total) * 100 : 0;
              return (
                <div key={it.label} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: it.color }} />
                    <span className="text-slate-700 font-medium">{it.label}</span>
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="text-slate-900 font-semibold">{formatRupiah(it.amount)}</span>
                    <span className="text-[10.5px] text-slate-500 w-10 text-right">{pct.toFixed(0)}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-amber-200/80 border-t-4 border-t-[#FDD604] rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-extrabold text-[#0B4575]">Jam ramai</h3>
            <span className="text-[10.5px] font-semibold text-[#126AB2]">07:00 – 21:00</span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {hourlyMap.hours.map((h) => {
              const c = hourlyMap.counts.get(h) || 0;
              const ratio = c / hourlyMap.max;
              const bg =
                c === 0
                  ? 'bg-slate-50 text-slate-400 border-slate-100'
                  : ratio > 0.75
                    ? 'bg-[#126AB2] text-white border-[#126AB2]'
                    : ratio > 0.4
                      ? 'bg-[#126AB2]/20 text-[#0D528C] border-[#126AB2]/30'
                      : 'bg-[#EDF5FC] text-[#126AB2] border-[#126AB2]/20';
              return (
                <div
                  key={h}
                  className={`border rounded-lg py-2 text-center ${bg}`}
                  title={`${String(h).padStart(2, '0')}:00 — ${c} transaksi`}
                >
                  <div className="text-[10px] font-semibold tabular-nums">{String(h).padStart(2, '0')}</div>
                  <div className="text-[11px] font-bold tabular-nums">{c}</div>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 mt-3">
            Puncak kunjungan sekitar pukul <strong className="text-slate-800">{String(hourlyMap.busiest).padStart(2, '0')}:00</strong>.
          </p>
        </div>
      </div>

      {/* 3-Col Row: Cabang, Pelanggan teratas, Saldo kas & bank */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-blue-200/75 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-extrabold text-[#0B4575]">Penjualan per cabang</h3>
            <button type="button" onClick={() => onNavigate('settings_cabang')} className="text-[11px] font-semibold text-[#126AB2] hover:underline">
              Kelola cabang
            </button>
          </div>
          <div className="space-y-2.5">
            {branchStats.map((b) => (
              <div key={b.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 truncate">{b.name}</div>
                  <div className="text-[10.5px] text-slate-500">{b.trx} transaksi</div>
                </div>
                <div className="font-num font-bold text-slate-900 tabular-nums shrink-0">{formatRupiah(b.total)}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-blue-200/75 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-extrabold text-[#0B4575]">Pelanggan teratas</h3>
            <button type="button" onClick={() => onNavigate('master_customers')} className="text-[11px] font-semibold text-[#126AB2] hover:underline">
              Master pelanggan
            </button>
          </div>
          {topCustomers.length === 0 ? (
            <div className="text-xs text-slate-400 py-6 text-center">Belum ada transaksi pelanggan.</div>
          ) : (
            <div className="space-y-2">
              {topCustomers.map((c) => (
                <div key={c.name} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-full bg-[#EDF5FC] flex items-center justify-center shrink-0">
                      <Users className="w-3 h-3 text-[#126AB2]" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 truncate">{c.name}</div>
                      <div className="text-[10.5px] text-slate-500">{c.trx} nota</div>
                    </div>
                  </div>
                  <div className="font-num font-bold text-slate-900 tabular-nums">{formatRupiah(c.total)}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-gradient-to-br from-[#EDF5FC]/70 to-white border border-blue-200/80 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-extrabold text-[#0B4575]">Saldo kas & bank</h3>
            <button type="button" onClick={() => onNavigate('master_accounts')} className="text-[11px] font-semibold text-[#126AB2] hover:underline">
              Master kas
            </button>
          </div>
          <div className="space-y-2">
            {liquidAccounts.map((acc) => (
              <div key={acc.id} className="flex items-center justify-between text-xs py-1 border-b border-blue-100 last:border-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Wallet className="w-3.5 h-3.5 text-[#126AB2] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800 truncate">{acc.name}</div>
                    <div className="text-[10px] uppercase text-slate-400">{acc.type}</div>
                  </div>
                </div>
                <div className="font-num font-bold text-slate-900 tabular-nums">{formatRupiah(acc.balance)}</div>
              </div>
            ))}
            <div className="pt-2 px-2.5 py-2 rounded-lg bg-gradient-to-r from-[#0B4575] to-[#126AB2] flex items-center justify-between text-xs font-bold text-white">
              <span>Total Kas &amp; Bank</span>
              <span className="font-num text-[#FDD604] tabular-nums">{formatRupiah(totalCash)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom 2-Col Row: Transaksi terbaru (10 rows) + Aktivitas sistem */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 bg-white border border-blue-200/75 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-blue-100 bg-gradient-to-r from-[#EDF5FC] to-white flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-[#0B4575]">Transaksi terbaru</h3>
            <button type="button" onClick={() => onNavigate('tx_sales')} className="text-[11px] font-semibold text-[#126AB2] hover:underline">
              Lihat semua
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-gradient-to-r from-[#0B4575] to-[#126AB2] text-[10.5px] font-bold uppercase tracking-wide text-white text-left">
                  <th className="px-3 py-2.5">No. Nota</th>
                  <th className="px-3 py-2.5">Waktu</th>
                  <th className="px-3 py-2.5">Pelanggan</th>
                  <th className="px-3 py-2.5">Metode</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {branchSales.slice(0, 10).map((s) => (
                  <tr key={s.id} onClick={() => onViewReceipt(s)} className="hover:bg-[#EDF5FC]/60 cursor-pointer">
                    <td className="px-3 py-2 font-num font-semibold text-[#126AB2] whitespace-nowrap">{s.invoiceNo}</td>
                    <td className="px-3 py-2 text-slate-500 whitespace-nowrap">{formatDateTime(s.soldAt)}</td>
                    <td className="px-3 py-2 text-slate-800 font-medium truncate max-w-[160px]">{s.customerName}</td>
                    <td className="px-3 py-2 uppercase text-[10.5px] font-semibold text-slate-600">{s.paymentMethod}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10.5px] font-semibold ${
                          s.paymentStatus === 'lunas'
                            ? 'bg-emerald-50 text-emerald-700'
                            : s.paymentStatus === 'retur'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {s.paymentStatus === 'lunas' ? 'Lunas' : s.paymentStatus === 'retur' ? 'Retur' : 'Piutang'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-num font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatRupiah(s.grandTotal)}
                    </td>
                  </tr>
                ))}
                {branchSales.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                      Belum ada transaksi penjualan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-4 bg-white border border-blue-200/75 rounded-xl overflow-hidden flex flex-col shadow-xs">
          <div className="px-4 py-3 border-b border-blue-100 bg-gradient-to-r from-[#DCECF9] to-[#F3F8FD] flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-[#0B4575]">Aktivitas sistem</h3>
            <button type="button" onClick={() => onNavigate('bo_histori')} className="text-[11px] font-semibold text-[#126AB2] hover:underline">
              Histori
            </button>
          </div>
          <div className="divide-y divide-slate-100 flex-1 max-h-[340px] overflow-y-auto">
            {activityLogs.slice(0, 8).map((log) => (
              <div key={log.id} className="px-4 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">{log.module}</span>
                  <span className="text-[10px] text-slate-400 whitespace-nowrap">{formatDateTime(log.loggedAt)}</span>
                </div>
                <div className="text-[11.5px] text-slate-600 mt-0.5 leading-snug">{log.detail}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">Oleh: {log.userName}</div>
              </div>
            ))}
            {activityLogs.length === 0 && (
              <div className="px-4 py-8 text-center text-xs text-slate-400">Belum ada aktivitas tercatat.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
