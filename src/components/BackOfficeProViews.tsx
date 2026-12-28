import {
  ArrowLeftRight,
  ArrowUpDown,
  Ban,
  BarChart3,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  FileSpreadsheet,
  Gift,
  Grid3x3,
  HandCoins,
  HelpCircle,
  Hourglass,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  SlidersHorizontal,
  Store,
  Trash2,
  TrendingDown,
  TrendingUp,
  Undo2,
  UserMinus,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  clampStr,
  downloadCsv,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRupiah,
  generateInvoiceNo,
  todayDateInput,
} from '../lib/format';
import { printElement } from '../lib/printUtils';
import type {
  Attendance,
  Branch,
  CashAccount,
  Category,
  Employee,
  ModuleKey,
  ModuleRecord,
  Product,
  StockMovement,
} from '../types';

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

function fmtIdr(val: number): string {
  const n = Math.round(val || 0);
  const abs = Math.abs(n).toLocaleString('id-ID');
  return `${n < 0 ? '-' : ''}IDR ${abs}`;
}

function fmtShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function fmtTime(iso: string): string {
  if (!iso.includes('T')) return '00:00';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '00:00';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':');
}

function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthBounds(ym: string): { start: string; end: string; days: number } {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return {
    start: `01/${String(m).padStart(2, '0')}/${y}`,
    end: `${String(last).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`,
    days: last,
  };
}

/* =====================================================================
 * 1. KASBON KARYAWAN (Matches Screenshot_2026-12-26_110503_08ecefeb.png)
 * ===================================================================== */
export function KasbonProView({
  employees,
  accounts,
  branches,
  records,
  operatorName,
  onSave,
  onDelete,
}: {
  employees: Employee[];
  accounts: CashAccount[];
  branches: Branch[];
  records: ModuleRecord[];
  operatorName: string;
  onSave: SaveModFn;
  onDelete: (id: string) => Promise<void>;
}) {
  const list = useMemo(() => records.filter((r) => r.module === 'kasbon'), [records]);
  const [periodFilter, setPeriodFilter] = useState<'all' | 'this_month' | 'last_month'>('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'amount_desc' | 'name'>('newest');
  const [sortOpen, setSortOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [selectedId, setSelectedId] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ModuleRecord | null>(null);
  const [txType, setTxType] = useState<'kasbon' | 'pengembalian'>('kasbon');
  const [empName, setEmpName] = useState(employees[0]?.name || '');
  const [accountLabel, setAccountLabel] = useState('');
  const [branchId, setBranchId] = useState(branches[0]?.id || '');
  const [amount, setAmount] = useState('100000');
  const [note, setNote] = useState('');

  const accountOptions = useMemo(() => {
    const opts = accounts.filter((a) => a.type !== 'biaya').map((a) => ({
      code: a.code,
      label: `${a.code} · ${a.name.toUpperCase()}`,
    }));
    if (opts.length === 0) return [{ code: 'KT', label: 'C001.KT · KAS TOKO' }];
    return opts;
  }, [accounts]);

  const nowYm = todayDateInput().slice(0, 7);
  const lastYm = shiftMonth(nowYm, -1);

  const isRepayment = (r: ModuleRecord) => r.status === 'pengembalian' || r.status === 'lunas';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const res = list.filter((r) => {
      if (periodFilter === 'this_month' && !r.date.startsWith(nowYm)) return false;
      if (periodFilter === 'last_month' && !r.date.startsWith(lastYm)) return false;
      if (branchFilter !== 'all' && r.branchId !== branchFilter) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        (r.partnerName || '').toLowerCase().includes(q) ||
        (r.note || '').toLowerCase().includes(q) ||
        (r.accountName || '').toLowerCase().includes(q)
      );
    });
    res.sort((a, b) => {
      if (sortBy === 'amount_desc') return b.amount - a.amount;
      if (sortBy === 'name') return (a.partnerName || '').localeCompare(b.partnerName || '');
      return b.date.localeCompare(a.date);
    });
    return res;
  }, [list, periodFilter, branchFilter, search, sortBy, nowYm, lastYm]);

  const stats = useMemo(() => {
    const givenRows = filtered.filter((r) => !isRepayment(r));
    const returnRows = filtered.filter((r) => isRepayment(r));
    const givenTotal = givenRows.reduce((a, b) => a + b.amount, 0);
    const returnTotal = returnRows.reduce((a, b) => a + b.amount, 0);
    const balanceByEmp = new Map<string, number>();
    const maxByEmp = new Map<string, { amount: number; count: number }>();

    givenRows.forEach((r) => {
      const k = r.partnerName || 'Karyawan';
      balanceByEmp.set(k, (balanceByEmp.get(k) || 0) + r.amount);
      const prev = maxByEmp.get(k) || { amount: 0, count: 0 };
      maxByEmp.set(k, { amount: prev.amount + r.amount, count: prev.count + 1 });
    });
    returnRows.forEach((r) => {
      const k = r.partnerName || 'Karyawan';
      balanceByEmp.set(k, (balanceByEmp.get(k) || 0) - r.amount);
    });

    const unpaidEmpCount = Array.from(balanceByEmp.values()).filter((v) => v > 0).length;
    const top = Array.from(maxByEmp.entries()).sort((a, b) => b[1].amount - a[1].amount)[0];

    return {
      givenTotal,
      givenCount: givenRows.length,
      returnTotal,
      returnCount: returnRows.length,
      saldo: Math.max(0, givenTotal - returnTotal),
      unpaidEmpCount,
      topName: top?.[0] || '-',
      topAmount: top?.[1].amount || 0,
      topCount: top?.[1].count || 0,
    };
  }, [filtered]);

  const openNew = (type: 'kasbon' | 'pengembalian' = 'kasbon') => {
    setEditing(null);
    setTxType(type);
    setEmpName(employees[0]?.name || '');
    setAccountLabel(accountOptions[0].label);
    setBranchId(branches[0]?.id || 'cab-utama');
    setAmount('100000');
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (r: ModuleRecord) => {
    setEditing(r);
    setTxType(isRepayment(r) ? 'pengembalian' : 'kasbon');
    setEmpName(r.partnerName || '');
    setAccountLabel(r.accountName || accountOptions[0].label);
    setBranchId(r.branchId || branches[0]?.id || 'cab-utama');
    setAmount(String(r.amount));
    setNote(r.note || '');
    setModalOpen(true);
  };

  const branchCode = (id?: string) => branches.find((b) => b.id === id)?.code || 'C001';

  const exportCsv = () =>
    downloadCsv(
      'kasbon-karyawan-rfd.csv',
      ['Jenis', 'Tanggal', 'Jam', 'Kode', 'Karyawan', 'Keterangan', 'Kas', 'Jumlah', 'Operator', 'Cabang'],
      filtered.map((r) => [
        isRepayment(r) ? 'Pengembalian' : 'Kasbon',
        fmtShortDate(r.date),
        fmtTime(r.date),
        r.code,
        r.partnerName || '',
        r.note || '',
        r.accountName || '',
        r.amount,
        operatorName,
        branchCode(r.branchId),
      ]),
    );

  return (
    <div className="space-y-3">
      {/* Header matching screenshot */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">Kasbon Karyawan</h1>
            <button type="button" onClick={() => setHelpOpen((v) => !v)} className="text-slate-400 hover:text-[#126AB2]">
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">Pinjaman kas karyawan &amp; pengembaliannya</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openNew('kasbon')}
            className="h-9 px-3.5 text-xs font-bold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg inline-flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Tambah</span>
            <span className="ml-0.5 px-1.5 py-0.5 text-[10px] bg-white/20 border border-white/25 rounded leading-none">F3</span>
          </button>

          {searchOpen ? (
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5" />
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode / karyawan..."
                className="h-9 pl-8 pr-7 w-48 text-xs bg-white border border-[#126AB2] rounded-lg focus:outline-none"
              />
              <button type="button" onClick={() => { setSearch(''); setSearchOpen(false); }} className="absolute right-2 text-slate-400 hover:text-slate-600">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setSearchOpen(true)} className="h-9 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5" /> Cari
            </button>
          )}

          <div className="relative">
            <button type="button" onClick={() => setSortOpen((v) => !v)} className="h-9 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5">
              <ArrowUpDown className="w-3.5 h-3.5" /> Sort
            </button>
            {sortOpen && (
              <div className="absolute right-0 top-10 z-30 w-44 bg-white border border-slate-200 rounded-xl shadow-lg py-1 text-xs">
                {[
                  { k: 'newest', l: 'Terbaru' },
                  { k: 'amount_desc', l: 'Jumlah Tertinggi' },
                  { k: 'name', l: 'Karyawan (A–Z)' },
                ].map((o) => (
                  <button
                    key={o.k}
                    type="button"
                    onClick={() => { setSortBy(o.k as typeof sortBy); setSortOpen(false); }}
                    className={`w-full text-left px-3 py-2 hover:bg-slate-50 ${sortBy === o.k ? 'font-bold text-[#126AB2]' : 'text-slate-700'}`}
                  >
                    {o.l}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button type="button" onClick={() => setCompact((v) => !v)} title="Ubah kerapatan tabel" className={`h-9 w-9 border rounded-lg flex items-center justify-center ${compact ? 'bg-blue-50 border-[#126AB2] text-[#126AB2]' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
            <Grid3x3 className="w-4 h-4" />
          </button>

          <button type="button" onClick={exportCsv} title="Export CSV" className="h-9 w-9 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center justify-center text-slate-600">
            <Download className="w-4 h-4" />
          </button>
        </div>
      </div>

      {helpOpen && (
        <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-4 py-2.5 text-xs text-slate-700 flex justify-between items-center">
          <span>Catat pinjaman kas (<strong>Kasbon</strong>) dan cicilan/potong gaji (<strong>Pengembalian</strong>). Saldo kasbon otomatis terhubung ke perhitungan <strong>Gaji Karyawan</strong>.</span>
          <button type="button" onClick={() => setHelpOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
        </div>
      )}

      {/* Ringkasan Filter Pills */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-slate-600 font-semibold inline-flex items-center gap-1.5 mr-1">
          <BarChart3 className="w-3.5 h-3.5 text-slate-400" /> Ringkasan ·
        </span>
        <select
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value as typeof periodFilter)}
          className="h-7 px-3 rounded-full text-[11.5px] font-semibold bg-blue-50 text-[#126AB2] border border-blue-200 focus:outline-none"
        >
          <option value="all">Semua periode</option>
          <option value="this_month">Bulan ini</option>
          <option value="last_month">Bulan lalu</option>
        </select>
        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="h-7 px-3 rounded-full text-[11.5px] font-semibold bg-blue-50 text-[#126AB2] border border-blue-200 focus:outline-none"
        >
          <option value="all">Semua cabang</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>Cabang {b.name}</option>
          ))}
        </select>
      </div>

      {/* Main Card: 4 Icon-Badge KPIs + Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 border-b border-slate-200">
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <HandCoins className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">Kasbon Diberikan</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums truncate">{fmtIdr(stats.givenTotal)}</div>
              <div className="text-[10.5px] text-slate-400">{stats.givenCount} transaksi kasbon</div>
            </div>
          </div>

          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">Pengembalian</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums truncate">{fmtIdr(stats.returnTotal)}</div>
              <div className="text-[10.5px] text-slate-400">{stats.returnCount} pengembalian</div>
            </div>
          </div>

          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <HandCoins className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">Saldo Kasbon</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums truncate">{fmtIdr(stats.saldo)}</div>
              <div className="text-[10.5px] text-slate-400">{stats.unpaidEmpCount} karyawan belum lunas</div>
            </div>
          </div>

          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">Kasbon Terbesar</div>
              <div className="text-sm font-extrabold text-slate-900 truncate">{stats.topName}</div>
              <div className="text-[10.5px] text-slate-400">{fmtIdr(stats.topAmount)} · {stats.topCount}x</div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">Jenis</th>
                <th className="px-3.5 py-2.5">Tanggal</th>
                <th className="px-3.5 py-2.5">Jam</th>
                <th className="px-3.5 py-2.5">Kode</th>
                <th className="px-3.5 py-2.5">Karyawan</th>
                <th className="px-3.5 py-2.5">Keterangan</th>
                <th className="px-3.5 py-2.5">Kas</th>
                <th className="px-3.5 py-2.5 text-right">Jumlah</th>
                <th className="px-3.5 py-2.5">Operator</th>
                <th className="px-3.5 py-2.5">Cabang</th>
                <th className="px-3.5 py-2.5 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={11} className="px-4 py-12 text-center text-slate-400">Belum ada data kasbon pada filter ini.</td></tr>
              ) : (
                filtered.map((r) => {
                  const ret = isRepayment(r);
                  const py = compact ? 'py-1.5' : 'py-2.5';
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className={`cursor-pointer transition-colors ${selectedId === r.id ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}
                    >
                      <td className={`px-3.5 ${py} whitespace-nowrap`}>
                        {ret ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700">
                            <RotateCcw className="w-3 h-3" /> Pengembalian
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700">
                            <HandCoins className="w-3 h-3" /> Kasbon
                          </span>
                        )}
                      </td>
                      <td className={`px-3.5 ${py} font-mono text-slate-700 whitespace-nowrap`}>{fmtShortDate(r.date)}</td>
                      <td className={`px-3.5 ${py} font-mono text-slate-500 whitespace-nowrap`}>{fmtTime(r.date)}</td>
                      <td className={`px-3.5 ${py} whitespace-nowrap`}>
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-800">
                          <Store className="w-3 h-3 text-[#126AB2]" /> {r.code}
                        </span>
                      </td>
                      <td className={`px-3.5 ${py} font-semibold text-slate-900 whitespace-nowrap`}>{r.partnerName || '-'}</td>
                      <td className={`px-3.5 ${py} text-slate-500 max-w-[200px] truncate`}>{r.note || '-'}</td>
                      <td className={`px-3.5 ${py} text-slate-700 whitespace-nowrap`}>{r.accountName || accountOptions[0].label}</td>
                      <td className={`px-3.5 ${py} text-right font-mono font-bold tabular-nums text-slate-900 whitespace-nowrap`}>{fmtIdr(r.amount)}</td>
                      <td className={`px-3.5 ${py} text-slate-600 whitespace-nowrap`}>{operatorName}</td>
                      <td className={`px-3.5 ${py} font-mono text-slate-600 whitespace-nowrap`}>{branchCode(r.branchId)}</td>
                      <td className={`px-3.5 ${py} text-right whitespace-nowrap`}>
                        <div className="inline-flex gap-1">
                          <button type="button" onClick={(e) => { e.stopPropagation(); openEdit(r); }} className="p-1 text-slate-400 hover:text-[#126AB2]"><Pencil className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={(e) => { e.stopPropagation(); void onDelete(r.id); }} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!empName.trim()) return;
              const num = Math.max(0, Number(amount) || 0);
              const prefix = txType === 'pengembalian' ? 'GJB' : 'BON';
              await onSave(
                {
                  module: 'kasbon',
                  code: editing?.code || generateInvoiceNo(prefix),
                  title: txType === 'pengembalian' ? 'Pengembalian Kasbon' : 'Kasbon Karyawan',
                  partnerName: clampStr(empName, 120),
                  status: txType,
                  amount: num,
                  secondaryAmount: txType === 'pengembalian' ? 0 : num,
                  date: editing?.date || new Date().toISOString(),
                  branchId,
                  accountName: accountLabel || accountOptions[0].label,
                  note: clampStr(note, 300),
                },
                editing?.id,
              );
              setModalOpen(false);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{editing ? 'Edit Catatan Kasbon' : 'Tambah Kasbon / Pengembalian'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button type="button" onClick={() => setTxType('kasbon')} className={`py-1.5 font-semibold rounded-md ${txType === 'kasbon' ? 'bg-white text-rose-700 shadow-xs' : 'text-slate-600'}`}>Kasbon (+)</button>
                <button type="button" onClick={() => setTxType('pengembalian')} className={`py-1.5 font-semibold rounded-md ${txType === 'pengembalian' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'}`}>Pengembalian (-)</button>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Karyawan *</label>
                <input required value={empName} onChange={(e) => setEmpName(e.target.value)} list="ksb-pro-emp" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                <datalist id="ksb-pro-emp">{employees.map((e) => <option key={e.id} value={e.name} />)}</datalist>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Akun Kas</label>
                  <select value={accountLabel} onChange={(e) => setAccountLabel(e.target.value)} className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg">
                    {accountOptions.map((o) => <option key={o.label} value={o.label}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Cabang</label>
                  <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg">
                    {branches.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.name}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Jumlah (Rp) *</label>
                <input required type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2.5 font-mono text-sm border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Keterangan</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="mis. Potong gaji bulan depan" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg">Simpan</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 2. SELISIH KAS & INSENTIF (Matches Screenshot_2026-12-26_110511_8c5dc1ef.png)
 * ===================================================================== */
export function SelisihKasInsentifProView({
  employees,
  accounts,
  branches,
  records,
  onSave,
  onDelete,
  onRefresh,
}: {
  employees: Employee[];
  accounts: CashAccount[];
  branches: Branch[];
  records: ModuleRecord[];
  onSave: SaveModFn;
  onDelete?: (id: string) => Promise<void>;
  onRefresh?: () => Promise<void>;
}) {
  const [tab, setTab] = useState<'hitung' | 'insentif' | 'laporan' | 'setelan'>('hitung');
  const [month, setMonth] = useState(todayDateInput().slice(0, 7));
  const [statusFilter, setStatusFilter] = useState<'all' | 'menunggu' | 'disetujui' | 'batal'>('all');
  const [helpOpen, setHelpOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Modal Hitung Kas
  const [hitungOpen, setHitungOpen] = useState(false);
  const [selectedAccId, setSelectedAccId] = useState(accounts[0]?.id || '');
  const [cashierName, setCashierName] = useState(employees[0]?.name || '');
  const [systemCash, setSystemCash] = useState('0');
  const [actualCash, setActualCash] = useState('0');
  const [treatment, setTreatment] = useState<'beban_karyawan' | 'beban_toko' | 'pendapatan_lain'>('beban_karyawan');
  const [hitungStatus, setHitungStatus] = useState<'menunggu' | 'disetujui'>('disetujui');
  const [note, setNote] = useState('');

  // Insentif form
  const [insOpen, setInsOpen] = useState(false);
  const [insEmp, setInsEmp] = useState(employees[0]?.name || '');
  const [insAmount, setInsAmount] = useState('100000');
  const [insNote, setInsNote] = useState('');

  // Settings
  const setRec = useMemo(() => records.find((r) => r.module === 'app_settings' && r.code === 'SELISIH_SETTINGS'), [records]);
  const [bonusRate, setBonusRate] = useState(() => {
    try {
      return Number((JSON.parse(setRec?.payloadJson || '{}') as { bonusRate?: number }).bonusRate ?? 1.5);
    } catch { return 1.5; }
  });

  const allKasRecords = useMemo(
    () => records.filter((r) => r.module === 'selisih_kas' && !r.code.startsWith('INS-')),
    [records],
  );
  const monthKas = useMemo(() => allKasRecords.filter((r) => r.date.startsWith(month)), [allKasRecords, month]);
  const monthInsentif = useMemo(
    () => records.filter((r) => r.module === 'selisih_kas' && r.code.startsWith('INS-') && r.date.startsWith(month)),
    [records, month],
  );

  const normalizeStatus = (s: string): 'menunggu' | 'disetujui' | 'batal' => {
    if (s === 'menunggu') return 'menunggu';
    if (s === 'batal') return 'batal';
    return 'disetujui';
  };

  const tabCounts = useMemo(() => ({
    all: monthKas.length,
    menunggu: monthKas.filter((r) => normalizeStatus(r.status) === 'menunggu').length,
    disetujui: monthKas.filter((r) => normalizeStatus(r.status) === 'disetujui').length,
    batal: monthKas.filter((r) => normalizeStatus(r.status) === 'batal').length,
  }), [monthKas]);

  const filteredKas = useMemo(() => {
    if (statusFilter === 'all') return monthKas;
    return monthKas.filter((r) => normalizeStatus(r.status) === statusFilter);
  }, [monthKas, statusFilter]);

  const kpis = useMemo(() => {
    const active = monthKas.filter((r) => normalizeStatus(r.status) !== 'batal');
    const kurang = active.filter((r) => r.amount < 0).reduce((a, b) => a + Math.abs(b.amount), 0);
    const lebih = active.filter((r) => r.amount > 0).reduce((a, b) => a + b.amount, 0);
    return {
      count: monthKas.length,
      kurang,
      lebih,
      bersih: lebih - kurang,
      menunggu: tabCounts.menunggu,
    };
  }, [monthKas, tabCounts.menunggu]);

  const parseTreatment = (r: ModuleRecord) => {
    if (!r.payloadJson) return { treatment: 'beban_karyawan', systemCash: r.secondaryAmount || 0, actualCash: (r.secondaryAmount || 0) + r.amount };
    try {
      return JSON.parse(r.payloadJson) as { treatment?: string; systemCash?: number; actualCash?: number };
    } catch {
      return { treatment: 'beban_karyawan', systemCash: r.secondaryAmount || 0, actualCash: (r.secondaryAmount || 0) + r.amount };
    }
  };

  const diffPreview = (Number(actualCash) || 0) - (Number(systemCash) || 0);
  const openHitung = () => {
    const firstAcc = accounts.find((a) => a.type !== 'biaya') || accounts[0];
    setSelectedAccId(firstAcc?.id || '');
    setCashierName(employees[0]?.name || '');
    setSystemCash(String(firstAcc?.balance ?? 0));
    setActualCash(String(firstAcc?.balance ?? 0));
    setTreatment('beban_karyawan');
    setHitungStatus('disetujui');
    setNote('');
    setHitungOpen(true);
  };

  const updateRowStatus = (r: ModuleRecord, nextStatus: 'disetujui' | 'batal') => {
    void onSave(
      {
        module: 'selisih_kas',
        code: r.code,
        title: r.title,
        partnerName: r.partnerName || '',
        status: nextStatus,
        amount: r.amount,
        secondaryAmount: r.secondaryAmount || 0,
        date: r.date,
        branchId: r.branchId,
        accountName: r.accountName,
        note: r.note,
        payloadJson: r.payloadJson,
      },
      r.id,
    );
  };

  const empSummary = useMemo(() => {
    const map = new Map<string, { potongan: number; insentif: number }>();
    monthKas.forEach((r) => {
      if (normalizeStatus(r.status) !== 'disetujui') return;
      const meta = parseTreatment(r);
      if (meta.treatment === 'beban_karyawan' && r.amount < 0) {
        const k = r.partnerName || 'Kasir';
        const prev = map.get(k) || { potongan: 0, insentif: 0 };
        map.set(k, { ...prev, potongan: prev.potongan + Math.abs(r.amount) });
      }
    });
    monthInsentif.forEach((r) => {
      const k = r.partnerName || 'Kasir';
      const prev = map.get(k) || { potongan: 0, insentif: 0 };
      map.set(k, { ...prev, insentif: prev.insentif + r.amount });
    });
    return Array.from(map.entries());
  }, [monthKas, monthInsentif]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">Selisih Kas &amp; Insentif</h1>
            <button type="button" onClick={() => setHelpOpen((v) => !v)} className="text-slate-400 hover:text-[#126AB2]">
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Cocokkan uang fisik dengan sistem, atur siapa yang menanggung selisih, catat insentif karyawan — otomatis masuk Gaji Karyawan
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            if (!onRefresh) return;
            setRefreshing(true);
            try { await onRefresh(); } finally { setRefreshing(false); }
          }}
          className="h-9 w-9 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center justify-center text-slate-600"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {helpOpen && (
        <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-4 py-2.5 text-xs text-slate-700 flex justify-between items-center">
          <span>Selisih kurang yang ditanggung <strong>Beban karyawan</strong> dan berstatus <strong>Disetujui</strong> akan otomatis memotong gaji bulan terkait.</span>
          <button type="button" onClick={() => setHelpOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
        </div>
      )}

      {/* Underline Tabs */}
      <div className="border-b border-slate-200 flex items-center gap-1 overflow-x-auto">
        {([
          { k: 'hitung', l: 'Hitung Kas', icon: Scale },
          { k: 'insentif', l: 'Insentif', icon: Gift },
          { k: 'laporan', l: 'Laporan', icon: BarChart3 },
          { k: 'setelan', l: 'Setelan', icon: SlidersHorizontal },
        ] as const).map((t) => {
          const Icon = t.icon;
          const active = tab === t.k;
          return (
            <button
              key={t.k}
              type="button"
              onClick={() => setTab(t.k)}
              className={`px-3.5 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 border-b-2 whitespace-nowrap ${
                active ? 'border-[#126AB2] text-[#126AB2]' : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.l}
            </button>
          );
        })}
      </div>

      {/* HITUNG KAS TAB */}
      {tab === 'hitung' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Month stepper */}
              <div className="h-9 bg-white border border-slate-200 rounded-lg inline-flex items-center px-1 gap-1 text-xs font-semibold">
                <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} className="w-7 h-7 flex items-center justify-center rounded hover:bg-slate-100 text-slate-500">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 min-w-[110px] text-center">{monthLabel(month)}</span>
                <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} className="w-7 h-7 flex items-center justify-center rounded hover:bg-slate-100 text-slate-500">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Segmented status pills */}
              <div className="p-1 bg-slate-100 border border-slate-200/80 rounded-full inline-flex items-center gap-0.5 text-xs">
                {([
                  { k: 'all', l: 'Semua', c: tabCounts.all },
                  { k: 'menunggu', l: 'Menunggu', c: tabCounts.menunggu },
                  { k: 'disetujui', l: 'Disetujui', c: tabCounts.disetujui },
                  { k: 'batal', l: 'Batal', c: tabCounts.batal },
                ] as const).map((s) => (
                  <button
                    key={s.k}
                    type="button"
                    onClick={() => setStatusFilter(s.k)}
                    className={`px-3 py-1 rounded-full font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      statusFilter === s.k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>{s.l}</span>
                    <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-slate-200/70 text-slate-600 tabular-nums leading-none">{s.c}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={openHitung}
              className="h-9 px-4 text-xs font-bold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg inline-flex items-center gap-1.5 shadow-xs"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Hitung kas</span>
              <span className="ml-0.5 px-1.5 py-0.5 text-[10px] bg-white/20 border border-white/25 rounded leading-none">F3</span>
            </button>
          </div>

          {/* 5 KPI Cards matching screenshot */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-3.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-[#126AB2] flex items-center justify-center shrink-0"><Calculator className="w-5 h-5" /></div>
              <div>
                <div className="text-[11px] text-slate-500">Hitung kas</div>
                <div className="text-lg font-extrabold text-slate-900 tabular-nums">{kpis.count}</div>
              </div>
            </div>

            <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-3.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0"><TrendingDown className="w-5 h-5" /></div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500">Total kurang</div>
                <div className="text-base font-extrabold text-rose-600 tabular-nums truncate">{formatRupiah(kpis.kurang)}</div>
              </div>
            </div>

            <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-3.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0"><TrendingUp className="w-5 h-5" /></div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500">Total lebih</div>
                <div className="text-base font-extrabold text-emerald-700 tabular-nums truncate">{formatRupiah(kpis.lebih)}</div>
              </div>
            </div>

            <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-3.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0"><Scale className="w-5 h-5" /></div>
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500">Bersih</div>
                <div className={`text-base font-extrabold tabular-nums truncate ${kpis.bersih < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                  {kpis.bersih < 0 ? `-${formatRupiah(Math.abs(kpis.bersih))}` : formatRupiah(kpis.bersih)}
                </div>
              </div>
            </div>

            <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-3.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0"><Hourglass className="w-5 h-5" /></div>
              <div>
                <div className="text-[11px] text-slate-500 leading-tight">Menunggu persetujuan</div>
                <div className="text-lg font-extrabold text-slate-900 tabular-nums">{kpis.menunggu}</div>
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Tanggal / kode</th>
                    <th className="px-4 py-3">Kas / kasir</th>
                    <th className="px-4 py-3 text-right">Seharusnya</th>
                    <th className="px-4 py-3 text-right">Fisik</th>
                    <th className="px-4 py-3 text-right">Selisih</th>
                    <th className="px-4 py-3">Perlakuan</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredKas.length === 0 ? (
                    <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-400">Belum ada hasil hitung kas di bulan ini.</td></tr>
                  ) : (
                    filteredKas.map((r) => {
                      const meta = parseTreatment(r);
                      const st = normalizeStatus(r.status);
                      const brCode = branches.find((b) => b.id === r.branchId)?.code || 'C001';
                      const treatLabel = meta.treatment === 'beban_toko' ? 'Beban toko' : meta.treatment === 'pendapatan_lain' ? 'Pendapatan lain' : 'Beban karyawan';
                      return (
                        <tr key={r.id} className="hover:bg-blue-50/30">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-900">{fmtShortDate(r.date)} <span className="font-normal text-slate-400">{fmtTime(r.date)}</span></div>
                            <div className="text-[11px] font-mono text-slate-400">{r.code} · {brCode}</div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-900">{r.accountName || 'KAS TOKO'}</div>
                            <div className="text-[11px] text-slate-400">{r.partnerName || '-'}</div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{formatNumber(meta.systemCash || 0)}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">{formatNumber(meta.actualCash || 0)}</td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold tabular-nums ${
                              r.amount < 0 ? 'bg-rose-100 text-rose-700' : r.amount > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                            }`}>
                              {r.amount > 0 ? '+' : ''}{formatNumber(r.amount)}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1 font-medium text-slate-800">
                              <UserMinus className="w-3.5 h-3.5 text-slate-400" /> {treatLabel}
                            </div>
                            <div className="text-[11px] text-slate-400">{r.partnerName} {formatRupiah(Math.abs(r.amount))}</div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              st === 'disetujui' ? 'bg-emerald-100 text-emerald-700' : st === 'menunggu' ? 'bg-amber-100 text-amber-700' : 'bg-slate-200 text-slate-600'
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${st === 'disetujui' ? 'bg-emerald-600' : st === 'menunggu' ? 'bg-amber-500' : 'bg-slate-500'}`} />
                              {st === 'disetujui' ? 'Disetujui' : st === 'menunggu' ? 'Menunggu' : 'Batal'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {st === 'menunggu' && (
                                <button type="button" onClick={() => updateRowStatus(r, 'disetujui')} className="p-1 text-emerald-600 hover:bg-emerald-50 rounded" title="Setujui">
                                  <CheckCircle2 className="w-4 h-4" />
                                </button>
                              )}
                              {st !== 'batal' && (
                                <button type="button" onClick={() => updateRowStatus(r, 'batal')} className="p-1 text-slate-400 hover:text-rose-600 rounded" title="Batalkan">
                                  <Ban className="w-4 h-4" />
                                </button>
                              )}
                              {onDelete && (
                                <button type="button" onClick={() => void onDelete(r.id)} className="p-1 text-slate-400 hover:text-red-600 rounded" title="Hapus">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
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
      )}

      {/* INSENTIF TAB */}
      {tab === 'insentif' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
            <div className="text-xs font-bold text-slate-700">Insentif Karyawan · {monthLabel(month)}</div>
            <button type="button" onClick={() => { setInsEmp(employees[0]?.name || ''); setInsAmount('100000'); setInsNote(''); setInsOpen(true); }} className="h-8 px-3 text-xs font-semibold text-white bg-[#126AB2] rounded-lg inline-flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Catat Insentif
            </button>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Karyawan</th>
                <th className="px-4 py-2.5">Keterangan</th>
                <th className="px-4 py-2.5 text-right">Nominal</th>
                {onDelete && <th className="px-4 py-2.5 text-right">Hapus</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {monthInsentif.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2.5 font-mono font-semibold text-[#126AB2]">{r.code}</td>
                  <td className="px-4 py-2.5 font-semibold">{r.partnerName}</td>
                  <td className="px-4 py-2.5 text-slate-500">{r.note || r.title}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-700">{formatRupiah(r.amount)}</td>
                  {onDelete && (
                    <td className="px-4 py-2.5 text-right"><button type="button" onClick={() => void onDelete(r.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button></td>
                  )}
                </tr>
              ))}
              {monthInsentif.length === 0 && <tr><td colSpan={onDelete ? 5 : 4} className="px-4 py-12 text-center text-slate-400">Belum ada insentif di bulan ini.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* LAPORAN TAB */}
      {tab === 'laporan' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
            <div className="text-xs font-bold text-slate-700">Rekap Selisih &amp; Insentif per Karyawan · {monthLabel(month)}</div>
            <button
              type="button"
              onClick={() => downloadCsv(`laporan-selisih-insentif-${month}.csv`, ['Karyawan', 'Potongan Selisih', 'Insentif', 'Dampak Bersih'], empSummary.map(([k, v]) => [k, v.potongan, v.insentif, v.insentif - v.potongan]))}
              className="h-8 px-3 text-xs font-semibold bg-white border border-slate-200 rounded-lg"
            >
              Export CSV
            </button>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Karyawan</th>
                <th className="px-4 py-2.5 text-right">Beban Selisih (Potongan)</th>
                <th className="px-4 py-2.5 text-right">Insentif (+)</th>
                <th className="px-4 py-2.5 text-right">Bersih ke Gaji</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {empSummary.map(([name, val]) => (
                <tr key={name}>
                  <td className="px-4 py-2.5 font-semibold">{name}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-rose-600">{formatRupiah(val.potongan)}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-emerald-700">{formatRupiah(val.insentif)}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">{formatRupiah(val.insentif - val.potongan)}</td>
                </tr>
              ))}
              {empSummary.length === 0 && <tr><td colSpan={4} className="px-4 py-12 text-center text-slate-400">Belum ada rekap bulan ini.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* SETELAN TAB */}
      {tab === 'setelan' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onSave(
              {
                module: 'app_settings',
                code: 'SELISIH_SETTINGS',
                title: 'Setelan Selisih Kas & Insentif',
                status: 'aktif',
                amount: bonusRate,
                date: todayDateInput(),
                payloadJson: JSON.stringify({ bonusRate }),
              },
              setRec?.id,
            );
          }}
          className="bg-white border border-slate-200 rounded-xl p-5 max-w-md space-y-3 text-xs"
        >
          <div className="font-bold text-sm text-slate-900">Setelan Insentif Default</div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Persentase Insentif Target (%)</label>
            <input type="number" step="0.1" min="0" value={bonusRate} onChange={(e) => setBonusRate(Number(e.target.value))} className="w-full h-9 px-3 border border-slate-200 rounded-lg font-mono" />
          </div>
          <button type="submit" className="h-9 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan Setelan</button>
        </form>
      )}

      {/* MODAL HITUNG KAS */}
      {hitungOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const acc = accounts.find((a) => a.id === selectedAccId);
              const sys = Number(systemCash) || 0;
              const act = Number(actualCash) || 0;
              const diff = act - sys;
              await onSave({
                module: 'selisih_kas',
                code: generateInvoiceNo('SK'),
                title: `Hitung Kas ${acc?.name || 'Kas Toko'}`,
                partnerName: cashierName || employees[0]?.name || 'Kasir',
                status: hitungStatus,
                amount: diff,
                secondaryAmount: sys,
                date: `${month}-${todayDateInput().slice(8, 10)}T${new Date().toTimeString().slice(0, 5)}:00`,
                branchId: branches[0]?.id || 'cab-utama',
                accountName: acc ? `${acc.code} · ${acc.name.toUpperCase()}` : 'C001.KT',
                note: clampStr(note, 300),
                payloadJson: JSON.stringify({ treatment, systemCash: sys, actualCash: act }),
              });
              setHitungOpen(false);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Hitung Kas Fisik</h3>
              <button type="button" onClick={() => setHitungOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Akun Kas</label>
                  <select
                    value={selectedAccId}
                    onChange={(e) => {
                      setSelectedAccId(e.target.value);
                      const a = accounts.find((x) => x.id === e.target.value);
                      if (a) setSystemCash(String(a.balance));
                    }}
                    className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg"
                  >
                    {accounts.filter((a) => a.type !== 'biaya').map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Kasir</label>
                  <input value={cashierName} onChange={(e) => setCashierName(e.target.value)} list="sk-emp" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                  <datalist id="sk-emp">{employees.map((e) => <option key={e.id} value={e.name} />)}</datalist>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Seharusnya (Sistem)</label>
                  <input type="number" value={systemCash} onChange={(e) => setSystemCash(e.target.value)} className="w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Uang Fisik</label>
                  <input type="number" value={actualCash} onChange={(e) => setActualCash(e.target.value)} className="w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div className={`p-3 rounded-lg font-bold flex justify-between border ${diffPreview < 0 ? 'bg-rose-50 border-rose-200 text-rose-700' : diffPreview > 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-700'}`}>
                <span>Selisih</span>
                <span className="font-mono">{diffPreview > 0 ? '+' : ''}{formatRupiah(diffPreview)}</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Perlakuan</label>
                  <select value={treatment} onChange={(e) => setTreatment(e.target.value as typeof treatment)} className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg">
                    <option value="beban_karyawan">Beban karyawan</option>
                    <option value="beban_toko">Beban toko</option>
                    <option value="pendapatan_lain">Pendapatan lain</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Status</label>
                  <select value={hitungStatus} onChange={(e) => setHitungStatus(e.target.value as typeof hitungStatus)} className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg">
                    <option value="disetujui">Disetujui</option>
                    <option value="menunggu">Menunggu</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Catatan</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setHitungOpen(false)} className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] rounded-lg">Simpan Hitung Kas</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL INSENTIF */}
      {insOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSave({
                module: 'selisih_kas',
                code: generateInvoiceNo('INS'),
                title: 'Insentif Karyawan',
                partnerName: insEmp || employees[0]?.name || 'Karyawan',
                status: 'disetujui',
                amount: Math.max(0, Number(insAmount) || 0),
                date: `${month}-${todayDateInput().slice(8, 10)}T12:00:00`,
                note: clampStr(insNote, 300),
              });
              setInsOpen(false);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-sm shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Catat Insentif Karyawan</h3>
              <button type="button" onClick={() => setInsOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Karyawan</label>
                <input required value={insEmp} onChange={(e) => setInsEmp(e.target.value)} list="ins-emp" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                <datalist id="ins-emp">{employees.map((e) => <option key={e.id} value={e.name} />)}</datalist>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Nominal Insentif (Rp)</label>
                <input required type="number" min="1" value={insAmount} onChange={(e) => setInsAmount(e.target.value)} className="w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Keterangan</label>
                <input value={insNote} onChange={(e) => setInsNote(e.target.value)} placeholder="Bonus target penjualan" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setInsOpen(false)} className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] rounded-lg">Simpan Insentif</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 3. GAJI KARYAWAN (Matches Screenshot_2026-12-26_110524_30e1daa8.png)
 * ===================================================================== */
interface SlipPayload {
  period: string;
  employeeId: string;
  scheme: 'Harian' | 'Bulanan';
  branchCode: string;
  hadir: number;
  hk: number;
  telat: number;
  alfa: number;
  izinSakitCuti: number;
  lembur: number;
  pendapatan: number;
  potongan: number;
  kasbon: number;
}

interface EmpSalarySetting {
  scheme: 'Harian' | 'Bulanan';
  baseSalary: number;
}

export function GajiKaryawanProView({
  employees,
  attendance,
  branches,
  records,
  storeName = 'RFD Store',
  onSave,
  onDelete,
  onRefresh,
}: {
  employees: Employee[];
  attendance: Attendance[];
  branches: Branch[];
  records: ModuleRecord[];
  storeName?: string;
  onSave: SaveModFn;
  onDelete?: (id: string) => Promise<void>;
  onRefresh?: () => Promise<void>;
}) {
  const [tab, setTab] = useState<'periode' | 'pengaturan'>('periode');
  const [month, setMonth] = useState(todayDateInput().slice(0, 7));
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [helpOpen, setHelpOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [editSlip, setEditSlip] = useState<{ rec: ModuleRecord; payload: SlipPayload } | null>(null);
  const [printSlip, setPrintSlip] = useState<{ rec: ModuleRecord; payload: SlipPayload } | null>(null);
  const slipPrintRef = useRef<HTMLDivElement>(null);

  const salarySettingRec = useMemo(() => records.find((r) => r.module === 'app_settings' && r.code === 'GAJI_SETTINGS'), [records]);
  const [salaryMap, setSalaryMap] = useState<Record<string, EmpSalarySetting>>(() => {
    try {
      return JSON.parse(salarySettingRec?.payloadJson || '{}') as Record<string, EmpSalarySetting>;
    } catch {
      return {};
    }
  });

  const getSetting = (emp: Employee): EmpSalarySetting =>
    salaryMap[emp.id] || {
      scheme: 'Harian',
      baseSalary: emp.role === 'owner' ? 0 : emp.role === 'admin' ? 0 : 0,
    };

  const bounds = monthBounds(month);
  const slips = useMemo(
    () => records.filter((r) => r.module === 'gaji' && (r.date.startsWith(month) || r.payloadJson?.includes(`"period":"${month}"`))),
    [records, month],
  );

  const parseSlip = (r: ModuleRecord): SlipPayload => {
    const def: SlipPayload = {
      period: month,
      employeeId: '',
      scheme: 'Harian',
      branchCode: branches[0]?.code || 'C001',
      hadir: 0,
      hk: bounds.days,
      telat: 0,
      alfa: 0,
      izinSakitCuti: 0,
      lembur: 0,
      pendapatan: r.amount,
      potongan: 0,
      kasbon: 0,
    };
    if (!r.payloadJson) return def;
    try {
      return { ...def, ...(JSON.parse(r.payloadJson) as Partial<SlipPayload>) };
    } catch {
      return def;
    }
  };

  const slipStatus = (s: string): 'draf' | 'disetujui' | 'dibayar' => {
    if (s === 'dibayar') return 'dibayar';
    if (s === 'disetujui') return 'disetujui';
    return 'draf';
  };

  const totals = useMemo(() => {
    let pendapatan = 0;
    let potongan = 0;
    let kasbon = 0;
    let diterima = 0;
    let draf = 0;
    let setuju = 0;
    let bayar = 0;
    slips.forEach((r) => {
      const p = parseSlip(r);
      pendapatan += p.pendapatan;
      potongan += p.potongan;
      kasbon += p.kasbon;
      diterima += r.amount;
      const st = slipStatus(r.status);
      if (st === 'draf') draf += 1;
      else if (st === 'disetujui') setuju += 1;
      else bayar += 1;
    });
    return { count: slips.length, pendapatan, potongan, kasbon, diterima, draf, setuju, bayar };
  }, [slips]);

  const computeAndCreate = async () => {
    for (const emp of employees) {
      const existing = slips.find((s) => s.partnerName === emp.name);
      if (existing && slipStatus(existing.status) === 'dibayar') continue;

      const empAtt = attendance.filter((a) => a.employeeId === emp.id && a.date.startsWith(month));
      const hadir = empAtt.filter((a) => a.status === 'hadir' || a.status === 'terlambat').length;
      const telat = empAtt.filter((a) => a.status === 'terlambat').length;
      const izinSakitCuti = empAtt.filter((a) => a.status === 'izin' || a.status === 'sakit').length;
      const alfa = empAtt.filter((a) => (a.note || '').includes('"extStatus":"alfa"')).length;

      const setting = getSetting(emp);
      const base = setting.scheme === 'Harian' ? setting.baseSalary * hadir : setting.baseSalary;

      // Auto pull insentif & selisih beban karyawan
      const insentif = records
        .filter((r) => r.module === 'selisih_kas' && r.code.startsWith('INS-') && r.date.startsWith(month) && r.partnerName === emp.name)
        .reduce((a, b) => a + b.amount, 0);

      const selisihPot = records
        .filter((r) => r.module === 'selisih_kas' && !r.code.startsWith('INS-') && r.status === 'disetujui' && r.date.startsWith(month) && r.partnerName === emp.name && r.amount < 0)
        .reduce((a, b) => a + Math.abs(b.amount), 0);

      // Auto pull unpaid kasbon balance
      const ksGiven = records
        .filter((r) => r.module === 'kasbon' && r.partnerName === emp.name && r.status !== 'pengembalian' && r.status !== 'lunas')
        .reduce((a, b) => a + b.amount, 0);
      const ksRet = records
        .filter((r) => r.module === 'kasbon' && r.partnerName === emp.name && (r.status === 'pengembalian' || r.status === 'lunas'))
        .reduce((a, b) => a + b.amount, 0);
      const kasbon = Math.max(0, ksGiven - ksRet);

      const pendapatan = base + insentif;
      const potongan = selisihPot;
      const diterima = Math.max(0, pendapatan - potongan - kasbon);
      const brCode = branches.find((b) => b.id === emp.branchId)?.code || 'C001';

      const payload: SlipPayload = {
        period: month,
        employeeId: emp.id,
        scheme: setting.scheme,
        branchCode: brCode,
        hadir,
        hk: bounds.days,
        telat,
        alfa,
        izinSakitCuti,
        lembur: 0,
        pendapatan,
        potongan,
        kasbon,
      };

      await onSave(
        {
          module: 'gaji',
          code: existing?.code || `GJ${month.replace('-', '').slice(2)}-${String(employees.indexOf(emp) + 1).padStart(3, '0')}`,
          title: `Gaji ${monthLabel(month)}`,
          partnerName: emp.name,
          status: existing?.status || 'draf',
          amount: diterima,
          date: `${month}-01`,
          note: `${emp.role} · ${setting.scheme} · ${brCode}`,
          payloadJson: JSON.stringify(payload),
        },
        existing?.id,
      );
    }
  };

  const bulkUpdateStatus = async (next: 'draf' | 'disetujui' | 'dibayar') => {
    const targets = slips.filter((s) => selectedIds.includes(s.id));
    for (const r of targets) {
      await onSave(
        {
          module: 'gaji',
          code: r.code,
          title: r.title,
          partnerName: r.partnerName,
          status: next,
          amount: r.amount,
          date: r.date,
          note: r.note,
          payloadJson: r.payloadJson,
        },
        r.id,
      );
    }
    setSelectedIds([]);
  };

  const bulkDeleteDraft = async () => {
    if (!onDelete) return;
    const targets = slips.filter((s) => selectedIds.includes(s.id) && slipStatus(s.status) === 'draf');
    for (const r of targets) await onDelete(r.id);
    setSelectedIds([]);
  };

  const allChecked = slips.length > 0 && selectedIds.length === slips.length;

  const triggerPrintSlip = (rec: ModuleRecord, payload: SlipPayload) => {
    setPrintSlip({ rec, payload });
    window.setTimeout(() => {
      printElement(slipPrintRef.current, { title: `Slip Gaji ${rec.partnerName}`, pageSize: 'A5 portrait', margin: '10mm' });
    }, 80);
  };

  const shareWa = (rec: ModuleRecord, payload: SlipPayload) => {
    const emp = employees.find((e) => e.name === rec.partnerName);
    const phone = (emp?.phone || '').replace(/\D/g, '');
    const intl = phone.startsWith('0') ? `62${phone.slice(1)}` : phone;
    const msg = `Slip Gaji ${storeName}\nPeriode: ${monthLabel(month)}\nKaryawan: ${rec.partnerName}\nHadir: ${payload.hadir}/${payload.hk}\nPendapatan: ${formatRupiah(payload.pendapatan)}\nPotongan: ${formatRupiah(payload.potongan)}\nKasbon: ${formatRupiah(payload.kasbon)}\nDiterima: ${formatRupiah(rec.amount)}`;
    return intl ? `https://wa.me/${intl}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">Gaji Karyawan</h1>
            <button type="button" onClick={() => setHelpOpen((v) => !v)} className="text-slate-400 hover:text-[#126AB2]"><HelpCircle className="w-4 h-4" /></button>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">Gaji otomatis dari absensi: hitung, setujui, bayar dari kas, potong kasbon &amp; cetak slip</p>
        </div>
        <button
          type="button"
          onClick={async () => {
            if (!onRefresh) return;
            setRefreshing(true);
            try { await onRefresh(); } finally { setRefreshing(false); }
          }}
          className="h-9 w-9 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center justify-center text-slate-600"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {helpOpen && (
        <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-4 py-2.5 text-xs text-slate-700 flex justify-between items-center">
          <span>Klik <strong>Hitung</strong> untuk menyusun draf slip gaji otomatis dari absensi, insentif, selisih kas disetujui, dan saldo kasbon aktif.</span>
          <button type="button" onClick={() => setHelpOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
        </div>
      )}

      {/* Underline tabs */}
      <div className="border-b border-slate-200 flex items-center gap-1">
        <button type="button" onClick={() => setTab('periode')} className={`px-3.5 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 border-b-2 ${tab === 'periode' ? 'border-[#126AB2] text-[#126AB2]' : 'border-transparent text-slate-600'}`}>
          <FileSpreadsheet className="w-3.5 h-3.5" /> Gaji Periode
        </button>
        <button type="button" onClick={() => setTab('pengaturan')} className={`px-3.5 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 border-b-2 ${tab === 'pengaturan' ? 'border-[#126AB2] text-[#126AB2]' : 'border-transparent text-slate-600'}`}>
          <SlidersHorizontal className="w-3.5 h-3.5" /> Pengaturan
        </button>
      </div>

      {tab === 'periode' ? (
        <div className="space-y-4">
          {/* Period picker + Hitung button */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="font-semibold text-slate-700">Periode</span>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="h-9 px-3 bg-white border border-slate-200 rounded-lg font-semibold text-slate-800 focus:outline-none focus:border-[#126AB2]"
              />
              <span className="text-slate-400">{bounds.start} s/d {bounds.end}</span>
            </div>
            <button type="button" onClick={() => void computeAndCreate()} disabled={employees.length === 0} className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5 shadow-xs disabled:opacity-50">
              <Calculator className="w-3.5 h-3.5" /> Hitung
            </button>
          </div>

          {/* 6 Compact KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-3">
              <div className="text-[10px] font-bold uppercase text-slate-400">Karyawan</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">{totals.count}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-3">
              <div className="text-[10px] font-bold uppercase text-slate-400">Pendapatan</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5 truncate">{formatRupiah(totals.pendapatan)}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-3">
              <div className="text-[10px] font-bold uppercase text-slate-400">Potongan</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5 truncate">{formatRupiah(totals.potongan)}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-3">
              <div className="text-[10px] font-bold uppercase text-slate-400">Potong Kasbon</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5 truncate">{formatRupiah(totals.kasbon)}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-3">
              <div className="text-[10px] font-bold uppercase text-slate-400">Total Diterima</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5 truncate">{formatRupiah(totals.diterima)}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-3">
              <div className="text-[10px] font-bold uppercase text-slate-400">Draf · Setuju · Bayar</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">{totals.draf} · {totals.setuju} · {totals.bayar}</div>
            </div>
          </div>

          {/* Bulk Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-2 text-slate-700 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={allChecked}
                onChange={(e) => setSelectedIds(e.target.checked ? slips.map((s) => s.id) : [])}
                className="rounded border-slate-300"
              />
              <span>pilih semua</span>
              <span className="font-normal text-slate-400">{selectedIds.length > 0 ? `${selectedIds.length} slip dipilih` : 'pilih slip untuk aksi bersama'}</span>
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" disabled={selectedIds.length === 0} onClick={() => void bulkUpdateStatus('disetujui')} className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 disabled:opacity-45">
                <CheckCircle2 className="w-3.5 h-3.5" /> Setujui
              </button>
              <button type="button" disabled={selectedIds.length === 0} onClick={() => void bulkUpdateStatus('draf')} className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 disabled:opacity-45">
                <Undo2 className="w-3.5 h-3.5" /> Kembalikan draf
              </button>
              <button type="button" disabled={selectedIds.length === 0} onClick={() => void bulkUpdateStatus('dibayar')} className="h-8 px-3 bg-[#126AB2] hover:bg-[#0E5590] text-white rounded-lg font-semibold inline-flex items-center gap-1 disabled:opacity-45">
                <HandCoins className="w-3.5 h-3.5" /> Bayar
              </button>
              <button type="button" disabled={selectedIds.length === 0} onClick={() => void bulkUpdateStatus('disetujui')} className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 disabled:opacity-45">
                <Ban className="w-3.5 h-3.5" /> Batal bayar
              </button>
              <button type="button" disabled={selectedIds.length === 0 || !onDelete} onClick={() => void bulkDeleteDraft()} className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg font-semibold text-slate-700 hover:bg-red-50 hover:text-red-600 inline-flex items-center gap-1 disabled:opacity-45">
                <Trash2 className="w-3.5 h-3.5" /> Hapus draf
              </button>
              <button
                type="button"
                disabled={slips.length === 0}
                onClick={() => {
                  const first = slips.find((s) => selectedIds.includes(s.id)) || slips[0];
                  if (first) triggerPrintSlip(first, parseSlip(first));
                }}
                className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 disabled:opacity-45"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak slip
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    `rekap-gaji-${month}.csv`,
                    ['Karyawan', 'Status', 'Hadir', 'Telat', 'Alfa', 'Izin/Sakit/Cuti', 'Lembur', 'Pendapatan', 'Potongan', 'Kasbon', 'Diterima'],
                    slips.map((r) => {
                      const p = parseSlip(r);
                      return [r.partnerName || '', r.status, `${p.hadir}/${p.hk}`, p.telat, p.alfa, p.izinSakitCuti, p.lembur, p.pendapatan, p.potongan, p.kasbon, r.amount];
                    }),
                  )
                }
                className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" /> Rekap CSV
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 w-8"></th>
                    <th className="px-3 py-2.5">Karyawan</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-center">Hadir / HK</th>
                    <th className="px-3 py-2.5 text-center">Telat</th>
                    <th className="px-3 py-2.5 text-center">Alfa</th>
                    <th className="px-3 py-2.5 text-center">Izin/Sakit/Cuti</th>
                    <th className="px-3 py-2.5 text-center">Lembur</th>
                    <th className="px-3 py-2.5 text-right">Pendapatan</th>
                    <th className="px-3 py-2.5 text-right">Potongan</th>
                    <th className="px-3 py-2.5 text-right">Kasbon</th>
                    <th className="px-3 py-2.5 text-right">Diterima</th>
                    <th className="px-3 py-2.5 text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {slips.length === 0 ? (
                    <tr><td colSpan={13} className="px-4 py-12 text-center text-slate-400">Belum ada slip gaji untuk {monthLabel(month)}. Klik tombol <strong>Hitung</strong> untuk menyusun otomatis.</td></tr>
                  ) : (
                    slips.map((r) => {
                      const p = parseSlip(r);
                      const st = slipStatus(r.status);
                      const checked = selectedIds.includes(r.id);
                      return (
                        <tr key={r.id} className={checked ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}>
                          <td className="px-3 py-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedIds((prev) => (e.target.checked ? [...prev, r.id] : prev.filter((id) => id !== r.id)))
                              }
                            />
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <div className="font-bold text-slate-900">{r.partnerName}</div>
                            <div className="text-[11px] text-slate-400">{r.note || `${p.scheme} · ${p.branchCode}`}</div>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              st === 'dibayar' ? 'bg-emerald-100 text-emerald-700' : st === 'disetujui' ? 'bg-blue-100 text-[#126AB2]' : 'bg-slate-200/80 text-slate-600'
                            }`}>
                              {st === 'dibayar' ? 'Dibayar' : st === 'disetujui' ? 'Disetujui' : 'Draf'}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center font-mono tabular-nums">{p.hadir} / {p.hk}</td>
                          <td className="px-3 py-3 text-center font-mono tabular-nums text-slate-500">{p.telat || '—'}</td>
                          <td className="px-3 py-3 text-center font-mono tabular-nums text-slate-700">{p.alfa || '—'}</td>
                          <td className="px-3 py-3 text-center font-mono tabular-nums text-slate-500">{p.izinSakitCuti || '—'}</td>
                          <td className="px-3 py-3 text-center font-mono tabular-nums text-slate-500">{p.lembur || '—'}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">{formatNumber(p.pendapatan)}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">{formatNumber(p.potongan)}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">{p.kasbon ? formatNumber(p.kasbon) : '—'}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums font-bold text-slate-900">{formatNumber(r.amount)}</td>
                          <td className="px-3 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button type="button" onClick={() => setEditSlip({ rec: r, payload: p })} className="p-1 text-slate-400 hover:text-[#126AB2]" title="Edit slip"><Pencil className="w-3.5 h-3.5" /></button>
                              <button type="button" onClick={() => triggerPrintSlip(r, p)} className="p-1 text-slate-400 hover:text-slate-700" title="Cetak slip"><Printer className="w-3.5 h-3.5" /></button>
                              <a href={shareWa(r, p)} target="_blank" rel="noopener noreferrer" className="p-1 text-slate-400 hover:text-emerald-600" title="Kirim WhatsApp"><MessageCircle className="w-3.5 h-3.5" /></a>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {slips.length > 0 && (
                  <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                    <tr>
                      <td colSpan={8} className="px-3 py-2.5">Total {totals.count} karyawan</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatNumber(totals.pendapatan)}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatNumber(totals.potongan)}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatNumber(totals.kasbon)}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatNumber(totals.diterima)}</td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs max-w-2xl">
          <div className="font-bold text-sm text-slate-900">Skema &amp; Gaji Pokok Karyawan</div>
          <div className="divide-y divide-slate-100">
            {employees.map((e) => {
              const cfg = getSetting(e);
              return (
                <div key={e.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-900">{e.name}</div>
                    <div className="text-[11px] uppercase text-slate-400">{e.role}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={cfg.scheme}
                      onChange={(ev) =>
                        setSalaryMap((prev) => ({
                          ...prev,
                          [e.id]: { ...cfg, scheme: ev.target.value as 'Harian' | 'Bulanan' },
                        }))
                      }
                      className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="Harian">Harian</option>
                      <option value="Bulanan">Bulanan</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      value={cfg.baseSalary}
                      onChange={(ev) =>
                        setSalaryMap((prev) => ({
                          ...prev,
                          [e.id]: { ...cfg, baseSalary: Number(ev.target.value) || 0 },
                        }))
                      }
                      placeholder="Nominal Rp"
                      className="w-36 h-8 px-2.5 border border-slate-200 rounded-lg font-mono text-right font-semibold"
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() =>
              void onSave(
                {
                  module: 'app_settings',
                  code: 'GAJI_SETTINGS',
                  title: 'Pengaturan Gaji Karyawan',
                  status: 'aktif',
                  amount: employees.length,
                  date: todayDateInput(),
                  payloadJson: JSON.stringify(salaryMap).slice(0, 7800),
                },
                salarySettingRec?.id,
              )
            }
            className="h-9 px-4 bg-[#126AB2] text-white font-semibold rounded-lg"
          >
            Simpan Pengaturan Gaji
          </button>
        </div>
      )}

      {/* Edit Slip Modal */}
      {editSlip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const nextAmt = Math.max(0, editSlip.payload.pendapatan - editSlip.payload.potongan - editSlip.payload.kasbon);
              await onSave(
                {
                  module: 'gaji',
                  code: editSlip.rec.code,
                  title: editSlip.rec.title,
                  partnerName: editSlip.rec.partnerName,
                  status: editSlip.rec.status,
                  amount: nextAmt,
                  date: editSlip.rec.date,
                  note: editSlip.rec.note,
                  payloadJson: JSON.stringify(editSlip.payload),
                },
                editSlip.rec.id,
              );
              setEditSlip(null);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-sm shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Edit Slip — {editSlip.rec.partnerName}</h3>
              <button type="button" onClick={() => setEditSlip(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Pendapatan (Rp)</label>
                <input type="number" value={editSlip.payload.pendapatan} onChange={(e) => setEditSlip({ ...editSlip, payload: { ...editSlip.payload, pendapatan: Number(e.target.value) || 0 } })} className="w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Potongan (Rp)</label>
                <input type="number" value={editSlip.payload.potongan} onChange={(e) => setEditSlip({ ...editSlip, payload: { ...editSlip.payload, potongan: Number(e.target.value) || 0 } })} className="w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Potong Kasbon (Rp)</label>
                <input type="number" value={editSlip.payload.kasbon} onChange={(e) => setEditSlip({ ...editSlip, payload: { ...editSlip.payload, kasbon: Number(e.target.value) || 0 } })} className="w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
              </div>
              <div className="p-3 bg-blue-50 rounded-lg flex justify-between font-bold text-[#126AB2]">
                <span>Total Diterima</span>
                <span className="font-mono">{formatRupiah(Math.max(0, editSlip.payload.pendapatan - editSlip.payload.potongan - editSlip.payload.kasbon))}</span>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setEditSlip(null)} className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] rounded-lg">Simpan</button>
            </div>
          </form>
        </div>
      )}

      {/* Hidden Printable Slip */}
      <div className="hidden">
        {printSlip && (
          <div ref={slipPrintRef} className="p-6 text-slate-900 font-sans text-xs space-y-4">
            <div className="border-b-2 border-slate-900 pb-3 flex justify-between items-start">
              <div>
                <div className="text-base font-extrabold">{storeName}</div>
                <div className="text-slate-500">SLIP GAJI KARYAWAN</div>
              </div>
              <div className="text-right font-mono">
                <div>{printSlip.rec.code}</div>
                <div>{monthLabel(month)}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><strong>Nama:</strong> {printSlip.rec.partnerName}</div>
              <div><strong>Hadir / HK:</strong> {printSlip.payload.hadir} / {printSlip.payload.hk}</div>
              <div><strong>Status:</strong> {printSlip.rec.status.toUpperCase()}</div>
              <div><strong>Telat / Alfa:</strong> {printSlip.payload.telat} / {printSlip.payload.alfa}</div>
            </div>
            <table className="w-full border border-slate-300 border-collapse">
              <tbody>
                <tr className="border-b border-slate-200"><td className="p-2">Pendapatan</td><td className="p-2 text-right font-mono">{formatRupiah(printSlip.payload.pendapatan)}</td></tr>
                <tr className="border-b border-slate-200"><td className="p-2">Potongan</td><td className="p-2 text-right font-mono text-rose-600">-{formatRupiah(printSlip.payload.potongan)}</td></tr>
                <tr className="border-b border-slate-200"><td className="p-2">Potong Kasbon</td><td className="p-2 text-right font-mono text-rose-600">-{formatRupiah(printSlip.payload.kasbon)}</td></tr>
                <tr className="bg-slate-100 font-bold"><td className="p-2">Total Diterima</td><td className="p-2 text-right font-mono">{formatRupiah(printSlip.rec.amount)}</td></tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* =====================================================================
 * 4. ARUS STOK (Matches Screenshot_2026-12-26_110532_d573f82d.png)
 * ===================================================================== */
export function ArusStokProView({
  products,
  movements,
  categories,
  branches,
  onRefresh,
}: {
  products: Product[];
  movements: StockMovement[];
  categories: Category[];
  branches: Branch[];
  onRefresh?: () => Promise<void>;
}) {
  const today = todayDateInput();
  const firstOfMonth = `${today.slice(0, 7)}-01`;
  const [tab, setTab] = useState<'arus' | 'detail' | 'histori'>('arus');
  const [startDate, setStartDate] = useState(firstOfMonth);
  const [endDate, setEndDate] = useState(today);
  const [branchFilter, setBranchFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedProdId, setSelectedProdId] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [pageSize, setPageSize] = useState(15);
  const [page, setPage] = useState(1);
  const [helpOpen, setHelpOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const physicalProducts = useMemo(() => products.filter((p) => !p.isService), [products]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = physicalProducts
      .filter((p) => {
        if (branchFilter !== 'all' && p.branchId && p.branchId !== branchFilter) return false;
        if (catFilter !== 'all' && p.categoryName !== catFilter && p.categoryId !== catFilter) return false;
        if (!q) return true;
        return p.sku.toLowerCase().includes(q) || p.name.toLowerCase().includes(q);
      })
      .map((p) => {
        const pm = movements.filter((m) => {
          if (m.productId !== p.id) return false;
          const d = m.movedAt.slice(0, 10);
          if (startDate && d < startDate) return false;
          if (endDate && d > endDate) return false;
          if (branchFilter !== 'all' && m.branchId && m.branchId !== branchFilter) return false;
          return true;
        });
        const masuk = pm.filter((m) => m.qtyChange > 0).reduce((a, b) => a + b.qtyChange, 0);
        const keluar = pm.filter((m) => m.qtyChange < 0).reduce((a, b) => a + Math.abs(b.qtyChange), 0);
        const awal = p.stock - masuk + keluar;
        const akhir = p.stock;
        const hpp = p.purchasePrice || 0;
        const saldoAwal = awal * hpp;
        const saldoMasuk = masuk * hpp;
        const saldoKeluar = keluar * hpp;
        const saldoAkhir = akhir * hpp;
        const ok = awal + masuk - keluar === akhir;
        return { p, awal, masuk, keluar, akhir, saldoAwal, saldoMasuk, saldoKeluar, saldoAkhir, ok };
      });
    list.sort((a, b) => (sortAsc ? a.p.name.localeCompare(b.p.name) : b.p.name.localeCompare(a.p.name)));
    return list;
  }, [physicalProducts, movements, branchFilter, catFilter, search, startDate, endDate, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((m) => {
      const d = m.movedAt.slice(0, 10);
      if (startDate && d < startDate) return false;
      if (endDate && d > endDate) return false;
      if (branchFilter !== 'all' && m.branchId && m.branchId !== branchFilter) return false;
      if (selectedProdId && m.productId !== selectedProdId) return false;
      if (!q) return true;
      return m.productName.toLowerCase().includes(q) || m.refNo.toLowerCase().includes(q) || (m.reason || '').toLowerCase().includes(q);
    });
  }, [movements, startDate, endDate, branchFilter, selectedProdId, search]);

  const catNames = useMemo(() => {
    const set = new Set<string>(categories.map((c) => c.name));
    physicalProducts.forEach((p) => { if (p.categoryName) set.add(p.categoryName); });
    return Array.from(set).sort();
  }, [categories, physicalProducts]);

  return (
    <div className="space-y-3">
      {/* Header matching screenshot */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Arus Stok</h1>
          <p className="text-xs text-slate-500 mt-0.5">Stok &amp; saldo awal, masuk, keluar, akhir per barang · detail transaksi · histori stok</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setHelpOpen((v) => !v)} className="h-9 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5" /> Bantuan
          </button>
          <select
            value={tab}
            onChange={(e) => setTab(e.target.value as typeof tab)}
            className="h-9 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg"
          >
            <option value="arus">Arus Stok</option>
            <option value="detail">Detail Transaksi</option>
            <option value="histori">Histori Stok</option>
          </select>
        </div>
      </div>

      {helpOpen && (
        <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-4 py-2.5 text-xs text-slate-700 flex justify-between items-center">
          <span>Klik <strong>nama barang berwarna biru</strong> untuk melihat rincian mutasi transaksi barang tersebut pada tab <strong>Detail</strong>.</span>
          <button type="button" onClick={() => setHelpOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
        </div>
      )}

      {/* Filter Row matching screenshot */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="p-0.5 bg-slate-100 border border-slate-200 rounded-lg inline-flex text-xs">
          <button type="button" onClick={() => { setTab('arus'); setSelectedProdId(null); }} className={`px-3 py-1.5 rounded-md font-semibold ${tab === 'arus' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>Arus stok</button>
          <button type="button" onClick={() => setTab('detail')} className={`px-3 py-1.5 rounded-md font-semibold ${tab === 'detail' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>Detail</button>
          <button type="button" onClick={() => { setTab('histori'); setSelectedProdId(null); }} className={`px-3 py-1.5 rounded-md font-semibold ${tab === 'histori' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>Histori</button>
        </div>

        <input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1); }} className="h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg" />
        <span className="text-xs text-slate-400">s/d</span>
        <input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1); }} className="h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg" />

        <select value={branchFilter} onChange={(e) => { setBranchFilter(e.target.value); setPage(1); }} className="h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg font-medium">
          <option value="all">TOKO</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>

        <select value={catFilter} onChange={(e) => { setCatFilter(e.target.value); setPage(1); }} className="h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg font-medium">
          <option value="all">Semua kategori</option>
          {catNames.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>

        <input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder="Cari kode / nama barang"
          className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg w-48 focus:outline-none focus:border-[#126AB2]"
        />

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `arus-stok-${startDate}-${endDate}.csv`,
                ['Kode', 'Nama Barang', 'Unit', 'Stok Awal', 'Stok Masuk', 'Stok Keluar', 'Stok Akhir', 'Saldo Awal', 'Saldo Masuk', 'Saldo Keluar', 'Saldo Akhir'],
                rows.map((r) => [r.p.sku, r.p.name, r.p.unitName, r.awal, r.masuk, r.keluar, r.akhir, r.saldoAwal, r.saldoMasuk, r.saldoKeluar, r.saldoAkhir]),
              )
            }
            className="h-9 px-3 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={async () => {
              if (!onRefresh) return;
              setRefreshing(true);
              try { await onRefresh(); } finally { setRefreshing(false); }
            }}
            className="h-9 w-9 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center justify-center text-slate-600"
            title="Segarkan"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setStartDate(firstOfMonth);
              setEndDate(today);
              setBranchFilter('all');
              setCatFilter('all');
              setSearch('');
              setSelectedProdId(null);
              setPage(1);
            }}
            className="h-9 w-9 bg-orange-500 hover:bg-orange-600 text-white rounded-lg flex items-center justify-center"
            title="Reset filter"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        {tab === 'arus' ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-50/90 text-[10.5px] font-bold uppercase text-slate-600">
                  <tr className="border-b border-slate-200">
                    <th rowSpan={2} className="px-3 py-2 text-left border-r border-slate-200">Kode</th>
                    <th rowSpan={2} className="px-3 py-2 text-left border-r border-slate-200">
                      <button type="button" onClick={() => setSortAsc((v) => !v)} className="inline-flex items-center gap-1 uppercase font-bold">
                        Nama Barang {sortAsc ? '▲' : '▼'}
                      </button>
                    </th>
                    <th rowSpan={2} className="px-3 py-2 text-left border-r border-slate-200">Unit</th>
                    <th colSpan={4} className="px-3 py-1.5 text-center border-r border-slate-200 border-b">Stok</th>
                    <th colSpan={4} className="px-3 py-1.5 text-center border-r border-slate-200 border-b">Saldo</th>
                    <th rowSpan={2} className="px-3 py-2 text-center">Cek</th>
                  </tr>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="px-3 py-1.5 text-right">Awal</th>
                    <th className="px-3 py-1.5 text-right">Masuk</th>
                    <th className="px-3 py-1.5 text-right">Keluar</th>
                    <th className="px-3 py-1.5 text-right border-r border-slate-200">Akhir</th>
                    <th className="px-3 py-1.5 text-right">Awal</th>
                    <th className="px-3 py-1.5 text-right">Masuk</th>
                    <th className="px-3 py-1.5 text-right">Keluar</th>
                    <th className="px-3 py-1.5 text-right border-r border-slate-200">Akhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedRows.length === 0 ? (
                    <tr><td colSpan={12} className="px-4 py-12 text-center text-slate-400">Tidak ada barang yang cocok.</td></tr>
                  ) : (
                    pagedRows.map((r) => (
                      <tr key={r.p.id} className="hover:bg-blue-50/40">
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-700 border-r border-slate-100 whitespace-nowrap">{r.p.sku}</td>
                        <td className="px-3 py-2 border-r border-slate-100 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => { setSelectedProdId(r.p.id); setTab('detail'); }}
                            className="font-bold text-[#126AB2] hover:underline text-left"
                          >
                            {r.p.name}
                          </button>
                        </td>
                        <td className="px-3 py-2 text-slate-600 border-r border-slate-100 whitespace-nowrap">{r.p.unitName}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-400">{formatNumber(r.awal)}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800">{formatNumber(r.masuk)}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800">{formatNumber(r.keluar)}</td>
                        <td className={`px-3 py-2 text-right font-mono tabular-nums font-bold border-r border-slate-100 ${r.akhir < 0 ? 'text-rose-600' : 'text-slate-900'}`}>{formatNumber(r.akhir)}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-400">{formatNumber(r.saldoAwal)}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800">{formatNumber(r.saldoMasuk)}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800">{formatNumber(r.saldoKeluar)}</td>
                        <td className={`px-3 py-2 text-right font-mono tabular-nums font-semibold border-r border-slate-100 ${r.saldoAkhir < 0 ? 'text-rose-600' : 'text-slate-900'}`}>{formatNumber(r.saldoAkhir)}</td>
                        <td className="px-3 py-2 text-center">
                          {r.ok && <Check className="w-4 h-4 text-emerald-500 inline" />}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer matching screenshot */}
            <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <div>{formatNumber(rows.length)} barang</div>
              <div className="flex items-center gap-2">
                <span>Baris</span>
                <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} className="h-7 px-2 bg-white border border-slate-200 rounded-md">
                  <option value={15}>15</option>
                  <option value={30}>30</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
                <div className="inline-flex items-center gap-1 ml-2">
                  <button type="button" disabled={safePage <= 1} onClick={() => setPage(1)} className="w-7 h-7 bg-white border border-slate-200 rounded flex items-center justify-center disabled:opacity-40"><ChevronsLeft className="w-3.5 h-3.5" /></button>
                  <button type="button" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)} className="w-7 h-7 bg-white border border-slate-200 rounded flex items-center justify-center disabled:opacity-40"><ChevronLeft className="w-3.5 h-3.5" /></button>
                  <span className="px-2 font-mono">{safePage} / {totalPages}</span>
                  <button type="button" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)} className="w-7 h-7 bg-white border border-slate-200 rounded flex items-center justify-center disabled:opacity-40"><ChevronRight className="w-3.5 h-3.5" /></button>
                  <button type="button" disabled={safePage >= totalPages} onClick={() => setPage(totalPages)} className="w-7 h-7 bg-white border border-slate-200 rounded flex items-center justify-center disabled:opacity-40"><ChevronsRight className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div>
            {selectedProdId && (
              <div className="px-4 py-2 border-b border-slate-200 bg-blue-50/70 text-xs flex items-center justify-between">
                <span>Menampilkan detail untuk: <strong>{products.find((p) => p.id === selectedProdId)?.name}</strong></span>
                <button type="button" onClick={() => setSelectedProdId(null)} className="text-[#126AB2] font-semibold hover:underline">Tampilkan semua</button>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Tanggal / Ref</th>
                    <th className="px-4 py-2.5">Barang</th>
                    <th className="px-4 py-2.5">Jenis</th>
                    <th className="px-4 py-2.5">Keterangan</th>
                    <th className="px-4 py-2.5 text-right">Perubahan</th>
                    <th className="px-4 py-2.5 text-right">Stok Akhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMovements.slice(0, 150).map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#126AB2]">{m.refNo}</div>
                        <div className="text-[10.5px] text-slate-400">{formatDateTime(m.movedAt)}</div>
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{m.productName}</td>
                      <td className="px-4 py-2.5 uppercase text-[10.5px] font-bold text-slate-600">{m.movementType}</td>
                      <td className="px-4 py-2.5 text-slate-500">{m.reason || '-'}</td>
                      <td className={`px-4 py-2.5 text-right font-mono font-bold ${m.qtyChange >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>{m.qtyChange >= 0 ? '+' : ''}{formatNumber(m.qtyChange)}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold">{formatNumber(m.stockAfter)}</td>
                    </tr>
                  ))}
                  {filteredMovements.length === 0 && (
                    <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-400">Belum ada pergerakan stok pada rentang tanggal ini.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
