import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  FileSpreadsheet,
  Gift,
  LifeBuoy,
  MessageCircle,
  Package,
  Pencil,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Store,
  Ticket,
  Trash2,
  TrendingUp,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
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
import type {
  ActivityLog,
  CashAccount,
  Customer,
  Employee,
  ModuleKey,
  ModuleRecord,
  Product,
  StockMovement,
} from '../types';
import { DataToolbar } from './DataToolbar';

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

/* =====================================================================
 * 1. MUTASI KAS
 * ===================================================================== */
export function MutasiKasView({
  accounts,
  records,
  onSave,
  onDelete,
}: {
  accounts: CashAccount[];
  records: ModuleRecord[];
  onSave: SaveModFn;
  onDelete: (id: string) => Promise<void>;
}) {
  const list = useMemo(() => records.filter((r) => r.module === 'mutasi_kas'), [records]);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'amount_desc'>('newest');
  const [selectedId, setSelectedId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ModuleRecord | null>(null);

  const accountNames = useMemo(() => {
    const names = accounts.filter((a) => a.type !== 'biaya').map((a) => a.name);
    if (names.length === 0) return ['Kas Laci Toko', 'Bank BCA Toko'];
    if (names.length === 1) return [names[0], 'Transfer Bank'];
    return names;
  }, [accounts]);

  const [from, setFrom] = useState(accountNames[0]);
  const [to, setTo] = useState(accountNames[1] || accountNames[0]);
  const [amount, setAmount] = useState('500000');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const stats = useMemo(() => {
    const totalVolume = list.reduce((a, b) => a + b.amount, 0);
    const freq = new Map<string, number>();
    list.forEach((r) => {
      const k = r.partnerName || 'Kas';
      freq.set(k, (freq.get(k) || 0) + 1);
    });
    const topFrom = Array.from(freq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '-';
    return { count: list.length, totalVolume, topFrom };
  }, [list]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const res = list.filter((r) => {
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        (r.note || '').toLowerCase().includes(q)
      );
    });
    res.sort((a, b) => {
      if (sortBy === 'amount_desc') return b.amount - a.amount;
      return b.date.localeCompare(a.date);
    });
    return res;
  }, [list, search, sortBy]);

  const selected = filtered.find((r) => r.id === selectedId) || null;

  const openNew = () => {
    setEditing(null);
    setErr('');
    setFrom(accountNames[0]);
    setTo(accountNames[1] || accountNames[0]);
    setAmount('500000');
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (r: ModuleRecord) => {
    setEditing(r);
    setErr('');
    setFrom(r.partnerName || accountNames[0]);
    setTo(r.accountName || accountNames[1] || accountNames[0]);
    setAmount(String(r.amount));
    setNote(r.note || '');
    setModalOpen(true);
  };

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Mutasi Kas</h1>
        <p className="text-xs text-slate-500">Pemindahan saldo antar akun kas fisik, rekening bank, atau e-wallet</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Catat Mutasi"
          addShortcut="F3"
          onAdd={openNew}
          canEdit={Boolean(selected)}
          onEdit={() => selected && openEdit(selected)}
          canDelete={Boolean(selected)}
          onDelete={() => {
            if (!selected) return;
            void onDelete(selected.id);
            setSelectedId('');
          }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari kode, akun, catatan..."
          sortOptions={[
            { key: 'newest', label: 'Terbaru' },
            { key: 'amount_desc', label: 'Nominal Tertinggi' },
          ]}
          sortBy={sortBy}
          onSortChange={(k) => setSortBy(k as typeof sortBy)}
          onExportExcel={() =>
            downloadCsv(
              'mutasi-kas-rfd-store.csv',
              ['Kode', 'Tanggal', 'Dari Akun', 'Ke Akun', 'Nominal', 'Catatan'],
              filtered.map((r) => [r.code, formatDateTime(r.date), r.partnerName || '', r.accountName || '', r.amount, r.note || '']),
            )
          }
        />

        {/* Icon-Badge KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 border-b border-slate-200 bg-white">
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Total Mutasi</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums">{formatNumber(stats.count)}</div>
              <div className="text-[10px] text-slate-400">pemindahan saldo</div>
            </div>
          </div>
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Volume Mutasi</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums truncate">{formatRupiah(stats.totalVolume)}</div>
              <div className="text-[10px] text-slate-400">akumulasi nominal</div>
            </div>
          </div>
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Akun Asal Terbanyak</div>
              <div className="text-sm font-extrabold text-slate-900 truncate">{stats.topFrom}</div>
              <div className="text-[10px] text-slate-400">sumber utama mutasi</div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200">
                <th className="px-4 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Tanggal</th>
                <th className="px-4 py-2.5">Alur Mutasi</th>
                <th className="px-4 py-2.5">Catatan</th>
                <th className="px-4 py-2.5 text-right">Nominal</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-400">Belum ada mutasi kas yang cocok.</td></tr>
              ) : (
                filtered.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setSelectedId(r.id)}
                    className={`cursor-pointer transition-colors ${selectedId === r.id ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}
                  >
                    <td className="px-4 py-2.5 font-mono font-bold text-[#126AB2] whitespace-nowrap">{r.code}</td>
                    <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(r.date)}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{r.title}</td>
                    <td className="px-4 py-2.5 text-slate-500">{r.note || '-'}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-slate-900">{formatRupiah(r.amount)}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex gap-1">
                        <button type="button" onClick={(e) => { e.stopPropagation(); openEdit(r); }} className="p-1.5 text-slate-400 hover:text-[#126AB2]" title="Edit">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); void onDelete(r.id); }} className="p-1.5 text-slate-400 hover:text-red-600" title="Hapus">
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setErr('');
              const num = Number(amount) || 0;
              if (num <= 0) { setErr('Nominal harus lebih dari 0.'); return; }
              if (from === to) { setErr('Akun asal dan akun tujuan tidak boleh sama.'); return; }
              setSubmitting(true);
              try {
                await onSave(
                  {
                    module: 'mutasi_kas',
                    code: editing?.code || generateInvoiceNo('MK'),
                    title: `${from} → ${to}`,
                    partnerName: from,
                    status: 'selesai',
                    amount: num,
                    date: editing?.date || new Date().toISOString(),
                    accountName: to,
                    note: clampStr(note, 300),
                  },
                  editing?.id,
                );
                setModalOpen(false);
              } finally {
                setSubmitting(false);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{editing ? 'Edit Mutasi Kas' : 'Catat Mutasi Kas'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-400 hover:text-slate-600" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Dari Akun</label>
                  <select value={from} onChange={(e) => setFrom(e.target.value)} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    {accountNames.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Ke Akun</label>
                  <select value={to} onChange={(e) => setTo(e.target.value)} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    {accountNames.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Nominal (Rp) *</label>
                <input required type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2.5 font-mono text-sm border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Keterangan</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Setor tunai harian ke bank" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              {err && <div className="text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{err}</div>}
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" disabled={submitting} className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg disabled:opacity-50">
                Simpan Mutasi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 2. TABUNGAN PELANGGAN
 * ===================================================================== */
export function TabunganPelangganView({
  customers,
  records,
  onSave,
  onDelete,
}: {
  customers: Customer[];
  records: ModuleRecord[];
  onSave: SaveModFn;
  onDelete: (id: string) => Promise<void>;
}) {
  const list = useMemo(() => records.filter((r) => r.module === 'tabungan'), [records]);
  const [tab, setTab] = useState<'all' | 'setor' | 'ambil' | 'saldo'>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'amount_desc'>('newest');
  const [selectedId, setSelectedId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [partner, setPartner] = useState(customers[1]?.name || customers[0]?.name || '');
  const [tipe, setTipe] = useState<'setor' | 'ambil'>('setor');
  const [amount, setAmount] = useState('100000');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const stats = useMemo(() => {
    const setor = list.filter((r) => r.status === 'setor').reduce((a, b) => a + b.amount, 0);
    const ambil = list.filter((r) => r.status !== 'setor').reduce((a, b) => a + b.amount, 0);
    const byMember = new Map<string, number>();
    list.forEach((r) => {
      const name = r.partnerName || 'Pelanggan';
      byMember.set(name, (byMember.get(name) || 0) + (r.status === 'setor' ? r.amount : -r.amount));
    });
    const memberList = Array.from(byMember.entries()).sort((a, b) => b[1] - a[1]);
    return { saldo: setor - ambil, setor, ambil, memberCount: memberList.length, memberList };
  }, [list]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const res = list.filter((r) => {
      if ((tab === 'setor' || tab === 'ambil') && r.status !== tab) return false;
      if (!q) return true;
      return r.code.toLowerCase().includes(q) || (r.partnerName || '').toLowerCase().includes(q) || (r.note || '').toLowerCase().includes(q);
    });
    res.sort((a, b) => {
      if (sortBy === 'amount_desc') return b.amount - a.amount;
      return b.date.localeCompare(a.date);
    });
    return res;
  }, [list, tab, search, sortBy]);

  const selected = filtered.find((r) => r.id === selectedId) || null;

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Tabungan Pelanggan</h1>
        <p className="text-xs text-slate-500">Catat setoran, penarikan, dan saldo deposit tiap pelanggan toko</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Mutasi Tabungan"
          addShortcut="F3"
          onAdd={() => {
            setPartner(customers[1]?.name || customers[0]?.name || '');
            setTipe('setor');
            setAmount('100000');
            setNote('');
            setModalOpen(true);
          }}
          canDelete={Boolean(selected && tab !== 'saldo')}
          onDelete={() => {
            if (!selected) return;
            void onDelete(selected.id);
            setSelectedId('');
          }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari kode / nama pelanggan..."
          sortOptions={[
            { key: 'newest', label: 'Terbaru' },
            { key: 'amount_desc', label: 'Nominal Tertinggi' },
          ]}
          sortBy={sortBy}
          onSortChange={(k) => setSortBy(k as typeof sortBy)}
          onExportExcel={() =>
            downloadCsv(
              'tabungan-pelanggan-rfd-store.csv',
              ['Kode', 'Tanggal', 'Pelanggan', 'Jenis', 'Nominal', 'Catatan'],
              filtered.map((r) => [r.code, formatDate(r.date), r.partnerName || '', r.status, r.amount, r.note || '']),
            )
          }
        />

        {/* Icon-Badge KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200 bg-white">
          <button type="button" onClick={() => setTab('saldo')} className={`p-3.5 flex items-center gap-3 text-left transition-colors ${tab === 'saldo' ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Saldo Deposit</div>
              <div className="text-base font-extrabold text-[#126AB2] tabular-nums truncate">{formatRupiah(stats.saldo)}</div>
              <div className="text-[10px] text-slate-400">saldo mengendap</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab(tab === 'setor' ? 'all' : 'setor')} className={`p-3.5 flex items-center gap-3 text-left transition-colors ${tab === 'setor' ? 'bg-emerald-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Setoran</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums truncate">{formatRupiah(stats.setor)}</div>
              <div className="text-[10px] text-slate-400">deposit masuk</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab(tab === 'ambil' ? 'all' : 'ambil')} className={`p-3.5 flex items-center gap-3 text-left transition-colors ${tab === 'ambil' ? 'bg-red-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Penarikan</div>
              <div className="text-base font-extrabold text-red-600 tabular-nums truncate">{formatRupiah(stats.ambil)}</div>
              <div className="text-[10px] text-slate-400">saldo dipakai / tarik</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab('saldo')} className="p-3.5 flex items-center gap-3 text-left hover:bg-slate-50/70 transition-colors">
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Pelanggan Penabung</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums">{formatNumber(stats.memberCount)}</div>
              <div className="text-[10px] text-slate-400">akun aktif</div>
            </div>
          </button>
        </div>

        <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/60 flex items-center gap-1">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            {([
              { key: 'all', label: `Mutasi (${list.length})` },
              { key: 'setor', label: 'Setor' },
              { key: 'ambil', label: 'Ambil' },
              { key: 'saldo', label: `Saldo per Pelanggan (${stats.memberCount})` },
            ] as const).map((t) => (
              <button key={t.key} type="button" onClick={() => setTab(t.key)} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === t.key ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          {tab === 'saldo' ? (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200">
                  <th className="px-4 py-2.5">Pelanggan</th>
                  <th className="px-4 py-2.5 text-right">Saldo Deposit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.memberList.filter(([n]) => !search.trim() || n.toLowerCase().includes(search.toLowerCase())).map(([name, bal]) => (
                  <tr key={name} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{name}</td>
                    <td className={`px-4 py-2.5 text-right font-mono font-bold tabular-nums ${bal < 0 ? 'text-red-600' : 'text-[#126AB2]'}`}>{formatRupiah(bal)}</td>
                  </tr>
                ))}
                {stats.memberList.length === 0 && <tr><td colSpan={2} className="px-4 py-12 text-center text-slate-400">Belum ada saldo tabungan pelanggan.</td></tr>}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200">
                  <th className="px-4 py-2.5">Kode</th>
                  <th className="px-4 py-2.5">Tanggal</th>
                  <th className="px-4 py-2.5">Pelanggan</th>
                  <th className="px-4 py-2.5">Jenis</th>
                  <th className="px-4 py-2.5">Catatan</th>
                  <th className="px-4 py-2.5 text-right">Nominal</th>
                  <th className="px-4 py-2.5 text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-400">Belum ada mutasi tabungan.</td></tr>
                ) : (
                  filtered.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className={`cursor-pointer ${selectedId === r.id ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}
                    >
                      <td className="px-4 py-2.5 font-mono font-bold text-[#126AB2]">{r.code}</td>
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDate(r.date)}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{r.partnerName}</td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${r.status === 'setor' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                          {r.status === 'setor' ? 'Setor' : 'Ambil'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-500">{r.note || '-'}</td>
                      <td className={`px-4 py-2.5 text-right font-mono font-bold tabular-nums ${r.status === 'setor' ? 'text-emerald-700' : 'text-red-600'}`}>
                        {r.status === 'setor' ? '+' : '-'}{formatRupiah(r.amount)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button type="button" onClick={(e) => { e.stopPropagation(); void onDelete(r.id); }} className="p-1.5 text-slate-400 hover:text-red-600">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const num = Number(amount) || 0;
              if (!partner.trim() || num <= 0) return;
              setSubmitting(true);
              try {
                await onSave({
                  module: 'tabungan',
                  code: generateInvoiceNo('TAB'),
                  title: tipe === 'setor' ? 'Setoran Tabungan' : 'Penarikan Tabungan',
                  partnerName: clampStr(partner, 120),
                  status: tipe,
                  amount: num,
                  date: new Date().toISOString(),
                  accountName: 'Kas Laci Toko',
                  note: clampStr(note, 300),
                });
                setModalOpen(false);
              } finally {
                setSubmitting(false);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Catat Mutasi Tabungan</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-400 hover:text-slate-600" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button type="button" onClick={() => setTipe('setor')} className={`py-1.5 font-semibold rounded-md ${tipe === 'setor' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'}`}>Setoran (+)</button>
                <button type="button" onClick={() => setTipe('ambil')} className={`py-1.5 font-semibold rounded-md ${tipe === 'ambil' ? 'bg-white text-red-600 shadow-xs' : 'text-slate-600'}`}>Penarikan (-)</button>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Nama Pelanggan *</label>
                <input required value={partner} onChange={(e) => setPartner(e.target.value)} list="tab-cust" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                <datalist id="tab-cust">{customers.map((c) => <option key={c.id} value={c.name} />)}</datalist>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Nominal (Rp) *</label>
                <input required type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2.5 font-mono text-sm border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Catatan</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="mis. deposit belanja bulanan" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" disabled={submitting} className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg disabled:opacity-50">
                Simpan Mutasi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 3. VOUCHER BELANJA
 * ===================================================================== */
export function VoucherView({
  records,
  onSave,
  onDelete,
}: {
  records: ModuleRecord[];
  onSave: SaveModFn;
  onDelete: (id: string) => Promise<void>;
}) {
  const list = useMemo(() => records.filter((r) => r.module === 'voucher'), [records]);
  const [tab, setTab] = useState<'all' | 'aktif' | 'terpakai'>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ModuleRecord | null>(null);

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [partnerName, setPartnerName] = useState('Semua Member');
  const [amount, setAmount] = useState('50000');
  const [dueDate, setDueDate] = useState('2026-12-31');
  const [status, setStatus] = useState<'aktif' | 'terpakai' | 'nonaktif'>('aktif');

  const stats = useMemo(() => {
    const aktif = list.filter((r) => r.status === 'aktif').length;
    const terpakai = list.filter((r) => r.status !== 'aktif').length;
    const totalNilai = list.filter((r) => r.status === 'aktif').reduce((a, b) => a + b.amount, 0);
    return { total: list.length, aktif, terpakai, totalNilai };
  }, [list]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((r) => {
      if (tab === 'aktif' && r.status !== 'aktif') return false;
      if (tab === 'terpakai' && r.status === 'aktif') return false;
      if (!q) return true;
      return r.code.toLowerCase().includes(q) || r.title.toLowerCase().includes(q) || (r.partnerName || '').toLowerCase().includes(q);
    });
  }, [list, tab, search]);

  const selected = filtered.find((r) => r.id === selectedId) || null;

  const openNew = () => {
    setEditing(null);
    setCode('');
    setTitle('');
    setPartnerName('Semua Member');
    setAmount('50000');
    setDueDate('2026-12-31');
    setStatus('aktif');
    setModalOpen(true);
  };

  const openEdit = (r: ModuleRecord) => {
    setEditing(r);
    setCode(r.code);
    setTitle(r.title);
    setPartnerName(r.partnerName || 'Semua Member');
    setAmount(String(r.amount));
    setDueDate(r.dueDate || '2026-12-31');
    setStatus((r.status as 'aktif' | 'terpakai' | 'nonaktif') || 'aktif');
    setModalOpen(true);
  };

  const toggleStatus = (r: ModuleRecord) => {
    const nextStatus = r.status === 'aktif' ? 'terpakai' : 'aktif';
    void onSave(
      {
        module: 'voucher',
        code: r.code,
        title: r.title,
        partnerName: r.partnerName || 'Semua Member',
        status: nextStatus,
        amount: r.amount,
        secondaryAmount: nextStatus === 'aktif' ? r.amount : 0,
        date: r.date,
        dueDate: r.dueDate || '',
        note: r.note || '',
      },
      r.id,
    );
  };

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Voucher Belanja</h1>
        <p className="text-xs text-slate-500">Kelola kode voucher, masa berlaku, nominal saldo, dan status pakai</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Buat Voucher"
          addShortcut="F3"
          onAdd={openNew}
          canEdit={Boolean(selected)}
          onEdit={() => selected && openEdit(selected)}
          canDelete={Boolean(selected)}
          onDelete={() => {
            if (!selected) return;
            void onDelete(selected.id);
            setSelectedId('');
          }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari kode / nama voucher..."
          onExportExcel={() =>
            downloadCsv(
              'voucher-rfd-store.csv',
              ['Kode', 'Deskripsi', 'Penerima', 'Berlaku s/d', 'Status', 'Nominal'],
              filtered.map((r) => [r.code, r.title, r.partnerName || '', r.dueDate || '', r.status, r.amount]),
            )
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200 bg-white">
          <button type="button" onClick={() => setTab('all')} className={`p-3.5 flex items-center gap-3 text-left ${tab === 'all' ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Ticket className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Total Voucher</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums">{formatNumber(stats.total)}</div>
              <div className="text-[10px] text-slate-400">diterbitkan</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab(tab === 'aktif' ? 'all' : 'aktif')} className={`p-3.5 flex items-center gap-3 text-left ${tab === 'aktif' ? 'bg-emerald-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Voucher Aktif</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums">{formatNumber(stats.aktif)}</div>
              <div className="text-[10px] text-slate-400">siap digunakan</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab(tab === 'terpakai' ? 'all' : 'terpakai')} className={`p-3.5 flex items-center gap-3 text-left ${tab === 'terpakai' ? 'bg-slate-100' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Terpakai / Nonaktif</div>
              <div className="text-base font-extrabold text-slate-700 tabular-nums">{formatNumber(stats.terpakai)}</div>
              <div className="text-[10px] text-slate-400">sudah selesai</div>
            </div>
          </button>

          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Gift className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Nilai Aktif</div>
              <div className="text-base font-extrabold text-indigo-700 tabular-nums truncate">{formatRupiah(stats.totalNilai)}</div>
              <div className="text-[10px] text-slate-400">saldo voucher aktif</div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200">
                <th className="px-4 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Deskripsi</th>
                <th className="px-4 py-2.5">Berlaku s/d</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Saldo</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-400">Belum ada voucher yang cocok.</td></tr>
              ) : (
                filtered.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setSelectedId(r.id)}
                    className={`cursor-pointer ${selectedId === r.id ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}
                  >
                    <td className="px-4 py-2.5 font-mono font-bold text-[#126AB2]">{r.code}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{r.title}</div>
                      <div className="text-[10.5px] text-slate-400">{r.partnerName || 'Semua Member'}</div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-600">{r.dueDate || '-'}</td>
                    <td className="px-4 py-2.5">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${r.status === 'aktif' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{formatRupiah(r.amount)}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button type="button" onClick={(e) => { e.stopPropagation(); toggleStatus(r); }} className="h-7 px-2 text-[10.5px] font-semibold bg-white border border-slate-200 hover:bg-slate-100 rounded-md">
                          {r.status === 'aktif' ? 'Tandai Terpakai' : 'Aktifkan'}
                        </button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); openEdit(r); }} className="p-1.5 text-slate-400 hover:text-[#126AB2]"><Pencil className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); void onDelete(r.id); }} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!code.trim()) return;
              const val = Math.max(0, Number(amount) || 0);
              await onSave(
                {
                  module: 'voucher',
                  code: code.trim().toUpperCase(),
                  title: clampStr(title || `Voucher ${formatRupiah(val)}`, 160),
                  partnerName: clampStr(partnerName || 'Semua Member', 120),
                  status,
                  amount: val,
                  secondaryAmount: status === 'aktif' ? val : 0,
                  date: editing?.date || todayDateInput(),
                  dueDate,
                },
                editing?.id,
              );
              setModalOpen(false);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{editing ? 'Edit Voucher' : 'Buat Voucher Belanja'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-400 hover:text-slate-600" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Kode Voucher *</label>
                  <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="PROMO50" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg uppercase font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Status</label>
                  <select value={status} onChange={(e) => setStatus(e.target.value as 'aktif' | 'terpakai' | 'nonaktif')} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    <option value="aktif">Aktif</option>
                    <option value="terpakai">Terpakai</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Nama / Deskripsi</label>
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Promo Belanja Akhir Tahun" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Nilai (Rp)</label>
                  <input required type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Berlaku s/d</label>
                  <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Berlaku Untuk</label>
                <input value={partnerName} onChange={(e) => setPartnerName(e.target.value)} placeholder="Semua Member" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg">Simpan Voucher</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 4. KARYAWAN: KASBON, SELISIH KAS & INSENTIF, GAJI
 * ===================================================================== */
export function KasbonView({
  employees,
  records,
  onSave,
  onDelete,
}: {
  employees: Employee[];
  records: ModuleRecord[];
  onSave: SaveModFn;
  onDelete: (id: string) => Promise<void>;
}) {
  const list = useMemo(() => records.filter((r) => r.module === 'kasbon'), [records]);
  const [tab, setTab] = useState<'all' | 'belum_lunas' | 'lunas'>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ModuleRecord | null>(null);
  const [empName, setEmpName] = useState(employees[0]?.name || '');
  const [amount, setAmount] = useState('200000');
  const [note, setNote] = useState('');

  const stats = useMemo(() => {
    const belum = list.filter((r) => r.status !== 'lunas').reduce((a, b) => a + b.amount, 0);
    const lunas = list.filter((r) => r.status === 'lunas').reduce((a, b) => a + b.amount, 0);
    const empSet = new Set(list.filter((r) => r.status !== 'lunas').map((r) => r.partnerName));
    return { total: list.reduce((a, b) => a + b.amount, 0), belum, lunas, empCount: empSet.size };
  }, [list]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((r) => {
      if (tab === 'belum_lunas' && r.status === 'lunas') return false;
      if (tab === 'lunas' && r.status !== 'lunas') return false;
      if (!q) return true;
      return r.code.toLowerCase().includes(q) || (r.partnerName || '').toLowerCase().includes(q) || (r.note || '').toLowerCase().includes(q);
    });
  }, [list, tab, search]);

  const selected = filtered.find((r) => r.id === selectedId) || null;

  const openNew = () => {
    setEditing(null);
    setEmpName(employees[0]?.name || '');
    setAmount('200000');
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (r: ModuleRecord) => {
    setEditing(r);
    setEmpName(r.partnerName || '');
    setAmount(String(r.amount));
    setNote(r.note || '');
    setModalOpen(true);
  };

  const markPaid = (r: ModuleRecord) => {
    void onSave(
      {
        module: 'kasbon',
        code: r.code,
        title: r.title,
        partnerName: r.partnerName || '',
        status: 'lunas',
        amount: r.amount,
        secondaryAmount: 0,
        date: r.date,
        note: r.note || '',
      },
      r.id,
    );
  };

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Kasbon Karyawan</h1>
        <p className="text-xs text-slate-500">Pencatatan pinjaman karyawan dan status pelunasan potong gaji</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Catat Kasbon"
          addShortcut="F3"
          onAdd={openNew}
          canEdit={Boolean(selected)}
          onEdit={() => selected && openEdit(selected)}
          canDelete={Boolean(selected)}
          onDelete={() => {
            if (!selected) return;
            void onDelete(selected.id);
            setSelectedId('');
          }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari kode / nama karyawan..."
          onExportExcel={() =>
            downloadCsv(
              'kasbon-karyawan-rfd-store.csv',
              ['Kode', 'Karyawan', 'Tanggal', 'Status', 'Nominal', 'Catatan'],
              filtered.map((r) => [r.code, r.partnerName || '', r.date, r.status, r.amount, r.note || '']),
            )
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200 bg-white">
          <button type="button" onClick={() => setTab('all')} className={`p-3.5 flex items-center gap-3 text-left ${tab === 'all' ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0"><Wallet className="w-4 h-4" /></div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Kasbon</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums truncate">{formatRupiah(stats.total)}</div>
              <div className="text-[10px] text-slate-400">{list.length} catatan</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab(tab === 'belum_lunas' ? 'all' : 'belum_lunas')} className={`p-3.5 flex items-center gap-3 text-left ${tab === 'belum_lunas' ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0"><Clock className="w-4 h-4" /></div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Belum Lunas</div>
              <div className="text-base font-extrabold text-amber-700 tabular-nums truncate">{formatRupiah(stats.belum)}</div>
              <div className="text-[10px] text-slate-400">sisa pinjaman</div>
            </div>
          </button>

          <button type="button" onClick={() => setTab(tab === 'lunas' ? 'all' : 'lunas')} className={`p-3.5 flex items-center gap-3 text-left ${tab === 'lunas' ? 'bg-emerald-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><CheckCircle2 className="w-4 h-4" /></div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Sudah Lunas</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums truncate">{formatRupiah(stats.lunas)}</div>
              <div className="text-[10px] text-slate-400">sudah dibayar</div>
            </div>
          </button>

          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0"><Users className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Karyawan Aktif</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums">{formatNumber(stats.empCount)}</div>
              <div className="text-[10px] text-slate-400">punya kasbon</div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200">
                <th className="px-4 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Karyawan</th>
                <th className="px-4 py-2.5">Tanggal</th>
                <th className="px-4 py-2.5">Catatan</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Nominal</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-400">Belum ada data kasbon yang cocok.</td></tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} onClick={() => setSelectedId(r.id)} className={`cursor-pointer ${selectedId === r.id ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}>
                    <td className="px-4 py-2.5 font-mono font-bold text-[#126AB2]">{r.code}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{r.partnerName}</td>
                    <td className="px-4 py-2.5 text-slate-500">{r.date}</td>
                    <td className="px-4 py-2.5 text-slate-500">{r.note || '-'}</td>
                    <td className="px-4 py-2.5">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${r.status === 'lunas' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                        {r.status === 'lunas' ? 'Lunas' : 'Belum Lunas'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{formatRupiah(r.amount)}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {r.status !== 'lunas' && (
                          <button type="button" onClick={(e) => { e.stopPropagation(); markPaid(r); }} className="h-7 px-2 text-[10.5px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md">
                            Lunas
                          </button>
                        )}
                        <button type="button" onClick={(e) => { e.stopPropagation(); openEdit(r); }} className="p-1.5 text-slate-400 hover:text-[#126AB2]"><Pencil className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); void onDelete(r.id); }} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!empName.trim()) return;
              const num = Math.max(0, Number(amount) || 0);
              await onSave(
                {
                  module: 'kasbon',
                  code: editing?.code || generateInvoiceNo('KSB'),
                  title: 'Kasbon Karyawan',
                  partnerName: clampStr(empName, 120),
                  status: editing?.status || 'belum_lunas',
                  amount: num,
                  secondaryAmount: editing?.status === 'lunas' ? 0 : num,
                  date: editing?.date || todayDateInput(),
                  note: clampStr(note, 300),
                },
                editing?.id,
              );
              setModalOpen(false);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{editing ? 'Edit Kasbon' : 'Catat Kasbon Karyawan'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-400 hover:text-slate-600" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Nama Karyawan *</label>
                <input required value={empName} onChange={(e) => setEmpName(e.target.value)} list="ksb-emp" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                <datalist id="ksb-emp">{employees.map((e) => <option key={e.id} value={e.name} />)}</datalist>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Nominal Kasbon (Rp) *</label>
                <input required type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2.5 font-mono text-sm border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Keterangan</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Potong gaji 2x" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg">Simpan Kasbon</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function SelisihKasInsentifView({
  records,
  onSave,
  onDelete,
}: {
  records: ModuleRecord[];
  onSave: SaveModFn;
  onDelete?: (id: string) => Promise<void>;
}) {
  const [tab, setTab] = useState<'hitung' | 'insentif' | 'laporan' | 'setelan'>('hitung');
  const [systemCash, setSystemCash] = useState(0);
  const [actualCash, setActualCash] = useState(0);
  const [cashier, setCashier] = useState('');
  const [bonusRate, setBonusRate] = useState(1.5);
  const [search, setSearch] = useState('');
  const diff = actualCash - systemCash;
  const list = useMemo(() => records.filter((r) => r.module === 'selisih_kas'), [records]);

  const stats = useMemo(() => {
    const klir = list.filter((r) => r.status === 'klir').length;
    const lebih = list.filter((r) => r.status === 'lebih').length;
    const kurang = list.filter((r) => r.status === 'kurang').length;
    return { total: list.length, klir, lebih, kurang };
  }, [list]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((r) => !q || r.code.toLowerCase().includes(q) || (r.partnerName || '').toLowerCase().includes(q) || r.status.toLowerCase().includes(q));
  }, [list, search]);

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Selisih Kas &amp; Insentif</h1>
        <p className="text-xs text-slate-500">Audit kas fisik laci vs saldo sistem dan kalkulasi insentif kasir</p>
      </div>

      {/* KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0"><Wallet className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Total Hitung Kas</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums">{formatNumber(stats.total)}</div>
            </div>
          </div>
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><CheckCircle2 className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Klir / Sesuai</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums">{formatNumber(stats.klir)}</div>
            </div>
          </div>
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0"><TrendingUp className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Selisih Lebih</div>
              <div className="text-base font-extrabold text-indigo-700 tabular-nums">{formatNumber(stats.lebih)}</div>
            </div>
          </div>
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0"><AlertTriangle className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Selisih Kurang</div>
              <div className="text-base font-extrabold text-red-600 tabular-nums">{formatNumber(stats.kurang)}</div>
            </div>
          </div>
        </div>

        <div className="px-3.5 py-2.5 bg-slate-50/70 border-b border-slate-100 flex flex-wrap gap-1">
          {[
            { k: 'hitung', l: 'Hitung Kas' },
            { k: 'insentif', l: 'Insentif' },
            { k: 'laporan', l: `Laporan (${list.length})` },
            { k: 'setelan', l: 'Setelan' },
          ].map((t) => (
            <button key={t.k} type="button" onClick={() => setTab(t.k as typeof tab)} className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${tab === t.k ? 'bg-[#126AB2] text-white' : 'text-slate-600 hover:bg-slate-200/70'}`}>
              {t.l}
            </button>
          ))}
        </div>

        <div className="p-5">
          {tab === 'hitung' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!cashier.trim()) return;
                void onSave({
                  module: 'selisih_kas',
                  code: generateInvoiceNo('SK'),
                  title: `Hitung Kas ${cashier}`,
                  partnerName: clampStr(cashier, 120),
                  status: diff === 0 ? 'klir' : diff > 0 ? 'lebih' : 'kurang',
                  amount: diff,
                  secondaryAmount: actualCash,
                  date: new Date().toISOString(),
                  note: `Sistem ${formatRupiah(systemCash)} vs Fisik ${formatRupiah(actualCash)}`,
                });
              }}
              className="max-w-lg space-y-3 text-xs"
            >
              <div>
                <label className="font-semibold text-slate-600">Nama Kasir *</label>
                <input required value={cashier} onChange={(e) => setCashier(e.target.value)} placeholder="Nama kasir bertugas" className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-600">Saldo Kas Sistem</label>
                  <input type="number" value={systemCash} onChange={(e) => setSystemCash(Number(e.target.value))} className="mt-1 w-full h-9 px-3 font-mono border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Uang Fisik Dihitung</label>
                  <input type="number" value={actualCash} onChange={(e) => setActualCash(Number(e.target.value))} className="mt-1 w-full h-9 px-3 font-mono border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div className={`p-3 rounded-lg border font-bold flex items-center justify-between ${diff === 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : diff > 0 ? 'bg-blue-50 border-blue-200 text-[#126AB2]' : 'bg-red-50 border-red-200 text-red-700'}`}>
                <span>Selisih Kas ({diff === 0 ? 'Klir' : diff > 0 ? 'Lebih' : 'Kurang'})</span>
                <span className="font-mono tabular-nums">{diff > 0 ? '+' : ''}{formatRupiah(diff)}</span>
              </div>
              <button type="submit" className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-semibold rounded-lg">
                Simpan Hasil Hitung Kas
              </button>
            </form>
          )}

          {tab === 'insentif' && (
            <div className="text-xs text-slate-600 space-y-2 max-w-xl">
              <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-100">
                <div className="font-bold text-[#126AB2]">Skema Insentif Kasir Aktif</div>
                <p className="mt-1">
                  Insentif dihitung sebesar <strong>{bonusRate}%</strong> dari target penjualan bersih bagi kasir yang menjaga status hitung kas <strong>klir (selisih Rp 0)</strong>.
                </p>
              </div>
              <div className="text-slate-500">
                Ubah persentase default pada tab <strong>Setelan</strong>. Total audit klir saat ini: <strong>{stats.klir}</strong> dari <strong>{stats.total}</strong> sesi.
              </div>
            </div>
          )}

          {tab === 'laporan' && (
            <div className="space-y-3 -m-5">
              <DataToolbar
                search={search}
                onSearchChange={setSearch}
                searchPlaceholder="Cari kode / nama kasir..."
                onExportExcel={() =>
                  downloadCsv(
                    'selisih-kas-rfd-store.csv',
                    ['Kode', 'Tanggal', 'Kasir', 'Status', 'Selisih', 'Catatan'],
                    filtered.map((r) => [r.code, formatDateTime(r.date), r.partnerName || '', r.status, r.amount, r.note || '']),
                  )
                }
              />
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200">
                      <th className="px-4 py-2.5">Kode</th>
                      <th className="px-4 py-2.5">Tanggal</th>
                      <th className="px-4 py-2.5">Kasir</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Selisih</th>
                      {onDelete && <th className="px-4 py-2.5 text-right">Hapus</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono font-bold text-[#126AB2]">{r.code}</td>
                        <td className="px-4 py-2.5 text-slate-500">{formatDateTime(r.date)}</td>
                        <td className="px-4 py-2.5 font-semibold">{r.partnerName}</td>
                        <td className="px-4 py-2.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${r.status === 'klir' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : r.status === 'lebih' ? 'bg-blue-50 text-[#126AB2] border-blue-200' : 'bg-red-50 text-red-600 border-red-200'}`}>
                            {r.status}
                          </span>
                        </td>
                        <td className={`px-4 py-2.5 text-right font-mono font-bold tabular-nums ${r.amount < 0 ? 'text-red-600' : r.amount > 0 ? 'text-[#126AB2]' : 'text-emerald-700'}`}>
                          {r.amount > 0 ? '+' : ''}{formatRupiah(r.amount)}
                        </td>
                        {onDelete && (
                          <td className="px-4 py-2.5 text-right">
                            <button type="button" onClick={() => void onDelete(r.id)} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                          </td>
                        )}
                      </tr>
                    ))}
                    {filtered.length === 0 && <tr><td colSpan={onDelete ? 6 : 5} className="px-4 py-10 text-center text-slate-400">Belum ada riwayat hitung kas.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'setelan' && (
            <div className="max-w-sm text-xs space-y-2">
              <label className="font-semibold text-slate-700">Persentase Insentif Default (%)</label>
              <input type="number" step="0.1" min="0" value={bonusRate} onChange={(e) => setBonusRate(Number(e.target.value))} className="w-full h-9 px-3 border border-slate-200 rounded-lg font-mono" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function GajiKaryawanView({
  employees,
  records,
  onSave,
  onDelete,
}: {
  employees: Employee[];
  records: ModuleRecord[];
  onSave: SaveModFn;
  onDelete?: (id: string) => Promise<void>;
}) {
  const [tab, setTab] = useState<'periode' | 'pengaturan'>('periode');
  const [search, setSearch] = useState('');
  const [baseSalary, setBaseSalary] = useState<Record<string, number>>({});
  const gajiLogs = useMemo(() => records.filter((r) => r.module === 'gaji'), [records]);

  const getSalary = (emp: Employee) =>
    baseSalary[emp.id] ?? (emp.role === 'owner' ? 5000000 : emp.role === 'admin' ? 3500000 : 2800000);

  const stats = useMemo(() => {
    const paidTotal = gajiLogs.reduce((a, b) => a + b.amount, 0);
    const estMonth = employees.reduce((a, e) => a + getSalary(e), 0);
    const lastPeriod = gajiLogs[0]?.title || '-';
    return { empCount: employees.length, paidTotal, estMonth, lastPeriod };
  }, [employees, gajiLogs, baseSalary]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return gajiLogs.filter((r) => !q || r.code.toLowerCase().includes(q) || (r.partnerName || '').toLowerCase().includes(q) || r.title.toLowerCase().includes(q));
  }, [gajiLogs, search]);

  const payAll = async () => {
    const periodLabel = `Gaji ${new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}`;
    for (const emp of employees) {
      await onSave({
        module: 'gaji',
        code: generateInvoiceNo('GJ'),
        title: periodLabel,
        partnerName: emp.name,
        status: 'dibayar',
        amount: getSalary(emp),
        date: todayDateInput(),
        note: `Role: ${emp.role}`,
      });
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Gaji Karyawan</h1>
          <p className="text-xs text-slate-500">Perhitungan gaji bulanan &amp; riwayat pembayaran staf toko</p>
        </div>
        <button type="button" onClick={() => void payAll()} disabled={employees.length === 0} className="h-9 px-4 text-xs font-bold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg disabled:opacity-50">
          Proses Gaji Bulan Ini
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0"><Users className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Total Karyawan</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums">{formatNumber(stats.empCount)}</div>
            </div>
          </div>
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><Wallet className="w-4 h-4" /></div>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">Total Dibayar</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums truncate">{formatRupiah(stats.paidTotal)}</div>
            </div>
          </div>
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0"><TrendingUp className="w-4 h-4" /></div>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">Estimasi / Bulan</div>
              <div className="text-base font-extrabold text-indigo-700 tabular-nums truncate">{formatRupiah(stats.estMonth)}</div>
            </div>
          </div>
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0"><Clock className="w-4 h-4" /></div>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">Periode Terakhir</div>
              <div className="text-xs font-extrabold text-slate-900 truncate">{stats.lastPeriod}</div>
            </div>
          </div>
        </div>

        <DataToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari kode / nama karyawan / periode..."
          onExportExcel={() =>
            downloadCsv(
              'gaji-karyawan-rfd-store.csv',
              ['Kode', 'Karyawan', 'Periode', 'Tanggal', 'Status', 'Total Gaji'],
              filtered.map((r) => [r.code, r.partnerName || '', r.title, r.date, r.status, r.amount]),
            )
          }
        />

        <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/60 flex gap-1">
          <button type="button" onClick={() => setTab('periode')} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === 'periode' ? 'bg-[#126AB2] text-white' : 'text-slate-600'}`}>Gaji Periode ({gajiLogs.length})</button>
          <button type="button" onClick={() => setTab('pengaturan')} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === 'pengaturan' ? 'bg-[#126AB2] text-white' : 'text-slate-600'}`}>Pengaturan Gaji Pokok</button>
        </div>

        {tab === 'periode' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200">
                  <th className="px-4 py-2.5">Kode</th>
                  <th className="px-4 py-2.5">Karyawan</th>
                  <th className="px-4 py-2.5">Periode</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Total Gaji</th>
                  {onDelete && <th className="px-4 py-2.5 text-right">Hapus</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono font-bold text-[#126AB2]">{r.code}</td>
                    <td className="px-4 py-2.5 font-semibold">{r.partnerName}</td>
                    <td className="px-4 py-2.5">{r.title}</td>
                    <td className="px-4 py-2.5"><span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold uppercase">Dibayar</span></td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{formatRupiah(r.amount)}</td>
                    {onDelete && (
                      <td className="px-4 py-2.5 text-right">
                        <button type="button" onClick={() => void onDelete(r.id)} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                      </td>
                    )}
                  </tr>
                ))}
                {filtered.length === 0 && <tr><td colSpan={onDelete ? 6 : 5} className="px-4 py-12 text-center text-slate-400">Belum ada pembayaran gaji tercatat.</td></tr>}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-4 divide-y divide-slate-100 text-xs">
            {employees.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-4 py-2.5">
                <div>
                  <div className="font-semibold text-slate-900">{e.name}</div>
                  <div className="text-[10.5px] uppercase text-slate-400">{e.role}</div>
                </div>
                <input
                  type="number"
                  value={getSalary(e)}
                  onChange={(ev) => setBaseSalary((prev) => ({ ...prev, [e.id]: Number(ev.target.value) }))}
                  className="w-40 h-9 px-2.5 border border-slate-200 rounded-lg text-right font-mono font-semibold"
                />
              </div>
            ))}
            {employees.length === 0 && <div className="py-8 text-center text-slate-400">Tambahkan karyawan di menu Master / Pengaturan terlebih dulu.</div>}
          </div>
        )}
      </div>
    </div>
  );
}

/* =====================================================================
 * 5. ARUS STOK, SHOPEE CSV, MARKETPLACE, POINT MEMBER
 * ===================================================================== */
export function ArusStokView({ products, movements }: { products: Product[]; movements: StockMovement[] }) {
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'minus' | 'habis' | 'aman'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'saldo_desc' | 'akhir_asc'>('saldo_desc');

  const rows = useMemo(() => {
    return products
      .filter((p) => !p.isService)
      .map((p) => {
        const pm = movements.filter((m) => m.productId === p.id);
        const masuk = pm.filter((m) => m.qtyChange > 0).reduce((a, b) => a + b.qtyChange, 0);
        const keluar = pm.filter((m) => m.qtyChange < 0).reduce((a, b) => a + Math.abs(b.qtyChange), 0);
        const awal = Math.max(0, p.stock - masuk + keluar);
        return { p, awal, masuk, keluar, akhir: p.stock, saldo: p.stock * p.purchasePrice };
      });
  }, [products, movements]);

  const stats = useMemo(() => {
    const totalMasuk = rows.reduce((a, b) => a + b.masuk, 0);
    const totalKeluar = rows.reduce((a, b) => a + b.keluar, 0);
    const totalSaldo = rows.reduce((a, b) => a + b.saldo, 0);
    return { skuCount: rows.length, totalMasuk, totalKeluar, totalSaldo };
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const res = rows.filter((r) => {
      if (stockFilter === 'minus' && r.akhir >= 0) return false;
      if (stockFilter === 'habis' && r.akhir !== 0) return false;
      if (stockFilter === 'aman' && r.akhir <= 0) return false;
      if (!q) return true;
      return r.p.sku.toLowerCase().includes(q) || r.p.name.toLowerCase().includes(q);
    });
    res.sort((a, b) => {
      if (sortBy === 'name') return a.p.name.localeCompare(b.p.name);
      if (sortBy === 'akhir_asc') return a.akhir - b.akhir;
      return b.saldo - a.saldo;
    });
    return res;
  }, [rows, stockFilter, search, sortBy]);

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Arus Stok</h1>
        <p className="text-xs text-slate-500">Rekap stok Awal, Masuk, Keluar, Akhir, dan Nilai Saldo Persediaan (HPP)</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari SKU / nama barang..."
          sortOptions={[
            { key: 'saldo_desc', label: 'Nilai Saldo Tertinggi' },
            { key: 'akhir_asc', label: 'Stok Terendah' },
            { key: 'name', label: 'Nama Barang (A–Z)' },
          ]}
          sortBy={sortBy}
          onSortChange={(k) => setSortBy(k as typeof sortBy)}
          onExportExcel={() =>
            downloadCsv(
              'arus-stok-rfd-store.csv',
              ['SKU', 'Barang', 'Awal', 'Masuk', 'Keluar', 'Akhir', 'Nilai Saldo HPP'],
              filtered.map((r) => [r.p.sku, r.p.name, r.awal, r.masuk, r.keluar, r.akhir, r.saldo]),
            )
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <button type="button" onClick={() => setStockFilter('all')} className={`p-3.5 flex items-center gap-3 text-left ${stockFilter === 'all' ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0"><Package className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Total SKU Fisik</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums">{formatNumber(stats.skuCount)}</div>
            </div>
          </button>
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><ArrowDownLeft className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Total Masuk</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums">+{formatNumber(stats.totalMasuk)}</div>
            </div>
          </div>
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0"><ArrowUpRight className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Total Keluar</div>
              <div className="text-base font-extrabold text-red-600 tabular-nums">-{formatNumber(stats.totalKeluar)}</div>
            </div>
          </div>
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0"><Wallet className="w-4 h-4" /></div>
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">Nilai Persediaan HPP</div>
              <div className="text-base font-extrabold text-[#126AB2] tabular-nums truncate">{formatRupiah(stats.totalSaldo)}</div>
            </div>
          </div>
        </div>

        <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/60 flex flex-wrap gap-1">
          {([
            { k: 'all', l: 'Semua' },
            { k: 'aman', l: 'Stok Tersedia' },
            { k: 'habis', l: 'Stok Habis (0)' },
            { k: 'minus', l: 'Stok Minus' },
          ] as const).map((f) => (
            <button key={f.k} type="button" onClick={() => setStockFilter(f.k)} className={`px-3 py-1 text-xs font-semibold rounded-md ${stockFilter === f.k ? 'bg-[#126AB2] text-white' : 'text-slate-600 hover:bg-slate-200/70'}`}>
              {f.l}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200">
                <th className="px-3 py-2.5">SKU</th>
                <th className="px-3 py-2.5">Nama Barang</th>
                <th className="px-3 py-2.5 text-right">Awal</th>
                <th className="px-3 py-2.5 text-right">Masuk</th>
                <th className="px-3 py-2.5 text-right">Keluar</th>
                <th className="px-3 py-2.5 text-right">Akhir</th>
                <th className="px-3 py-2.5 text-right">Saldo (HPP)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => (
                <tr key={r.p.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-mono text-slate-600">{r.p.sku}</td>
                  <td className="px-3 py-2 font-semibold text-slate-900">{r.p.name}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{formatNumber(r.awal)}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-600">+{formatNumber(r.masuk)}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-red-600">-{formatNumber(r.keluar)}</td>
                  <td className={`px-3 py-2 text-right font-mono tabular-nums font-bold ${r.akhir < 0 ? 'text-red-600' : r.akhir === 0 ? 'text-amber-600' : 'text-slate-900'}`}>{formatNumber(r.akhir)}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-[#126AB2]">{formatRupiah(r.saldo)}</td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-400">Tidak ada barang yang cocok.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function StokShopeeView({ products }: { products: Product[] }) {
  const physicalProducts = useMemo(() => products.filter((p) => !p.isService), [products]);
  const [fileName, setFileName] = useState('');
  const [matchedSkus, setMatchedSkus] = useState<Product[]>([]);
  const [unmatchedCount, setUnmatchedCount] = useState(0);

  const handleFile = (file?: File) => {
    if (!file) return;
    setFileName(file.name);
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setMatchedSkus([]);
      setUnmatchedCount(0);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const skuMap = new Map(physicalProducts.map((p) => [p.sku.trim().toLowerCase(), p]));
      const tokens = text
        .split(/\r?\n/)
        .slice(1)
        .map((line) => line.split(/[;,]/)[0]?.replace(/"/g, '').trim().toLowerCase())
        .filter(Boolean);
      const found: Product[] = [];
      let unmatched = 0;
      const seen = new Set<string>();
      tokens.forEach((tk) => {
        if (seen.has(tk)) return;
        seen.add(tk);
        const match = skuMap.get(tk);
        if (match) found.push(match);
        else unmatched += 1;
      });
      setMatchedSkus(found);
      setUnmatchedCount(unmatched);
    };
    reader.readAsText(file);
  };

  const exportRows = matchedSkus.length > 0 ? matchedSkus : physicalProducts;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Stok ke Shopee</h1>
        <p className="text-xs text-slate-500">Cocokkan file CSV dari Shopee Seller Centre dengan stok terbaru di RFD Retail</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5 shadow-xs">
          <div className="text-[11px] font-bold text-[#126AB2]">LANGKAH 1</div>
          <div className="font-bold text-slate-900 text-sm">Upload CSV Shopee</div>
          <p className="text-slate-500">Pilih file CSV produk dari Shopee Seller Centre (kolom pertama berisi SKU).</p>
          <label className="mt-1 inline-flex items-center gap-1.5 h-9 px-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer font-semibold">
            <Upload className="w-3.5 h-3.5" /> Pilih File CSV
            <input type="file" accept=".csv" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
          </label>
          {fileName && <div className="text-emerald-700 font-semibold">File: {fileName}</div>}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5 shadow-xs">
          <div className="text-[11px] font-bold text-[#126AB2]">LANGKAH 2</div>
          <div className="font-bold text-slate-900 text-sm">Hasil Pencocokan SKU</div>
          <p className="text-slate-500">
            Total SKU fisik aktif di RFD Store: <strong>{formatNumber(physicalProducts.length)} SKU</strong>.
          </p>
          {fileName && (
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <div className="text-emerald-700 font-bold">Cocok: {matchedSkus.length} SKU</div>
              <div className="text-slate-500">Tidak ditemukan di toko: {unmatchedCount} baris</div>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5 shadow-xs">
          <div className="text-[11px] font-bold text-[#126AB2]">LANGKAH 3</div>
          <div className="font-bold text-slate-900 text-sm">Download Stok Terbaru</div>
          <p className="text-slate-500">
            Unduh CSV stok &amp; harga terbaru ({exportRows.length} SKU) siap di-upload kembali ke Shopee.
          </p>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'update-stok-shopee-rfd.csv',
                ['SKU', 'Nama Produk', 'Stok', 'Harga'],
                exportRows.map((p) => [p.sku, p.name, p.stock, p.sellPrice]),
              )
            }
            className="mt-1 inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#126AB2] hover:bg-[#0E5590] text-white rounded-lg font-semibold"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Download CSV Siap Upload
          </button>
        </div>
      </div>

      {matchedSkus.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700">
            Pratinjau SKU Cocok ({matchedSkus.length})
          </div>
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-white text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200">
                <th className="px-4 py-2">SKU</th>
                <th className="px-4 py-2">Nama Produk</th>
                <th className="px-4 py-2 text-right">Stok Terbaru</th>
                <th className="px-4 py-2 text-right">Harga Jual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matchedSkus.slice(0, 50).map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2 font-mono">{p.sku}</td>
                  <td className="px-4 py-2 font-semibold">{p.name}</td>
                  <td className="px-4 py-2 text-right font-mono font-bold">{formatNumber(p.stock)}</td>
                  <td className="px-4 py-2 text-right font-mono text-[#126AB2]">{formatRupiah(p.sellPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function MarketplaceConnectView() {
  const [guide, setGuide] = useState<string | null>(null);
  const channels = [
    {
      name: 'Shopee',
      color: 'bg-orange-50 text-orange-700 border-orange-200',
      desc: 'Sinkronisasi stok, harga, dan pesanan Shopee Reguler / Mall via Shopee Open Platform.',
      steps: 'Daftar di Shopee Open Platform, buat App Partner ID & Secret, lalu gunakan backend webhook untuk pembaruan stok otomatis.',
    },
    {
      name: 'TikTok Shop',
      color: 'bg-slate-900 text-white border-slate-900',
      desc: 'Kelola pesanan live streaming & katalog produk terpadu melalui TikTok Shop Partner API.',
      steps: 'Aktifkan akun di TikTok Shop Partner Center, hubungkan Shop Cipher, dan sinkronkan SKU menggunakan endpoint produk.',
    },
    {
      name: 'Tokopedia',
      color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      desc: 'Otomatisasi pembaruan stok multi-cabang dan pesanan Tokopedia Seller.',
      steps: 'Ajukan akses Open API di Tokopedia Developer Console, simpan kredensial aman di server, lalu aktifkan sync berkala.',
    },
  ];
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Marketplace Connect</h1>
        <p className="text-xs text-slate-500">Status integrasi API marketplace resmi untuk manajemen stok omnichannel</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {channels.map((c) => (
          <div key={c.name} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 shadow-xs">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold ${c.color}`}>
                  <Store className="w-3.5 h-3.5" /> {c.name}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                  Belum Terhubung
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-3">{c.desc}</p>
            </div>
            <button
              type="button"
              onClick={() => setGuide(guide === c.name ? null : c.name)}
              className="h-8 px-3 text-xs font-semibold text-[#126AB2] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg"
            >
              {guide === c.name ? 'Tutup Panduan' : 'Lihat Panduan Setup API'}
            </button>
          </div>
        ))}
      </div>
      {guide && (
        <div className="bg-white border border-blue-200 rounded-xl p-4 text-xs text-slate-700 space-y-1.5">
          <div className="font-bold text-[#126AB2]">Panduan Setup API — {guide}</div>
          <p>{channels.find((c) => c.name === guide)?.steps}</p>
          <p className="text-slate-500">Untuk saat ini, gunakan menu <strong>Stok ke Shopee</strong> agar Anda bisa langsung mengekspor CSV stok terbaru dari RFD Store.</p>
        </div>
      )}
    </div>
  );
}

export function PointMemberView({
  mode,
  customers,
  records,
  onSave,
  onDelete,
}: {
  mode: 'tukar' | 'transfer' | 'reset';
  customers: Customer[];
  records: ModuleRecord[];
  onSave: SaveModFn;
  onDelete?: (id: string) => Promise<void>;
}) {
  const [filterMode, setFilterMode] = useState<'all' | 'tukar' | 'transfer' | 'reset'>(mode);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [custId, setCustId] = useState(customers[1]?.id || customers[0]?.id || '');
  const [pts, setPts] = useState('10');
  const [note, setNote] = useState('');

  useEffect(() => {
    setFilterMode(mode);
  }, [mode]);

  const list = useMemo(() => records.filter((r) => r.module === 'point_tx'), [records]);
  const totalMemberPts = useMemo(() => customers.reduce((a, c) => a + c.points, 0), [customers]);
  const stats = useMemo(() => {
    const tukar = list.filter((r) => r.status === 'tukar').reduce((a, b) => a + b.amount, 0);
    const transfer = list.filter((r) => r.status === 'transfer').reduce((a, b) => a + b.amount, 0);
    const reset = list.filter((r) => r.status === 'reset').length;
    return { tukar, transfer, reset };
  }, [list]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((r) => {
      if (filterMode !== 'all' && r.status !== filterMode) return false;
      if (!q) return true;
      return r.code.toLowerCase().includes(q) || (r.partnerName || '').toLowerCase().includes(q) || (r.note || '').toLowerCase().includes(q);
    });
  }, [list, filterMode, search]);

  const titleMap = { tukar: 'Tukar Point Member', transfer: 'Transfer Point Antar Member', reset: 'Reset Point Member' };
  const cust = customers.find((c) => c.id === custId);

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-lg font-bold text-slate-900">{titleMap[mode]}</h1>
        <p className="text-xs text-slate-500">Catat penukaran hadiah, transfer saldo poin, atau reset periode poin member</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Proses Point"
          addShortcut="F3"
          onAdd={() => {
            setCustId(customers[1]?.id || customers[0]?.id || '');
            setPts('10');
            setNote('');
            setModalOpen(true);
          }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari kode / nama member..."
          onExportExcel={() =>
            downloadCsv(
              'point-member-rfd-store.csv',
              ['Kode', 'Tanggal', 'Member', 'Jenis', 'Point', 'Catatan'],
              filtered.map((r) => [r.code, formatDate(r.date), r.partnerName || '', r.status, r.amount, r.note || '']),
            )
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200">
          <button type="button" onClick={() => setFilterMode('all')} className={`p-3.5 flex items-center gap-3 text-left ${filterMode === 'all' ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0"><Gift className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Total Point Member</div>
              <div className="text-base font-extrabold text-[#126AB2] tabular-nums">{formatNumber(totalMemberPts)} pt</div>
            </div>
          </button>
          <button type="button" onClick={() => setFilterMode('tukar')} className={`p-3.5 flex items-center gap-3 text-left ${filterMode === 'tukar' ? 'bg-emerald-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><CheckCircle2 className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Point Ditukar</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums">{formatNumber(stats.tukar)} pt</div>
            </div>
          </button>
          <button type="button" onClick={() => setFilterMode('transfer')} className={`p-3.5 flex items-center gap-3 text-left ${filterMode === 'transfer' ? 'bg-indigo-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0"><ArrowLeftRight className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Ditransfer</div>
              <div className="text-base font-extrabold text-indigo-700 tabular-nums">{formatNumber(stats.transfer)} pt</div>
            </div>
          </button>
          <button type="button" onClick={() => setFilterMode('reset')} className={`p-3.5 flex items-center gap-3 text-left ${filterMode === 'reset' ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0"><RotateCcw className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Riwayat Reset</div>
              <div className="text-base font-extrabold text-amber-700 tabular-nums">{formatNumber(stats.reset)}x</div>
            </div>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200">
                <th className="px-4 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Tanggal</th>
                <th className="px-4 py-2.5">Member</th>
                <th className="px-4 py-2.5">Tipe</th>
                <th className="px-4 py-2.5">Catatan</th>
                <th className="px-4 py-2.5 text-right">Point</th>
                {onDelete && <th className="px-4 py-2.5 text-right">Hapus</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono font-bold text-[#126AB2]">{r.code}</td>
                  <td className="px-4 py-2.5 text-slate-500">{formatDate(r.date)}</td>
                  <td className="px-4 py-2.5 font-semibold">{r.partnerName}</td>
                  <td className="px-4 py-2.5"><span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#126AB2] border border-blue-200 uppercase text-[10px] font-bold">{r.status}</span></td>
                  <td className="px-4 py-2.5 text-slate-500">{r.note || '-'}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{formatNumber(r.amount)} pt</td>
                  {onDelete && (
                    <td className="px-4 py-2.5 text-right">
                      <button type="button" onClick={() => void onDelete(r.id)} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    </td>
                  )}
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={onDelete ? 7 : 6} className="px-4 py-12 text-center text-slate-400">Belum ada transaksi poin yang cocok.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSave({
                module: 'point_tx',
                code: generateInvoiceNo('PNT'),
                title: titleMap[mode],
                partnerName: cust?.name || 'Member',
                status: mode,
                amount: Math.max(0, Number(pts) || 0),
                date: new Date().toISOString(),
                note: clampStr(note, 300),
              });
              setModalOpen(false);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{titleMap[mode]}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-400 hover:text-slate-600" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Pilih Member</label>
                <select value={custId} onChange={(e) => setCustId(e.target.value)} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.points} pt)</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Jumlah Point</label>
                <input required type="number" min="0" value={pts} onChange={(e) => setPts(e.target.value)} className="w-full h-9 px-2.5 font-mono border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Keterangan / Hadiah</label>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Voucher / Merchandise / Tujuan transfer" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg inline-flex items-center gap-1.5">
                <Gift className="w-3.5 h-3.5" /> Proses Point
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* =====================================================================
 * 6. SYSTEM: CHAT, HISTORI/LOG, DATABASE, TIKET BANTUAN
 * ===================================================================== */
export function ChatInboxView({ customers }: { customers: Customer[] }) {
  const [search, setSearch] = useState('');
  const [activeId, setActiveId] = useState(customers[1]?.id || customers[0]?.id || '');
  const [draft, setDraft] = useState('');
  const [msgsByCust, setMsgsByCust] = useState<Record<string, Array<{ from: 'me'; text: string; time: string }>>>({});

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => !q || c.name.toLowerCase().includes(q) || (c.phone || '').includes(q));
  }, [customers, search]);

  const activeCust = customers.find((c) => c.id === activeId) || filteredCustomers[0] || null;
  const activeMsgs = activeCust ? msgsByCust[activeCust.id] || [] : [];
  const waHref = (phone?: string, text?: string) => {
    const clean = (phone || '').replace(/\D/g, '');
    if (!clean) return '';
    const intl = clean.startsWith('0') ? `62${clean.slice(1)}` : clean;
    const query = text ? `?text=${encodeURIComponent(text)}` : '';
    return `https://wa.me/${intl}${query}`;
  };

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Chat Pelanggan (WhatsApp)</h1>
        <p className="text-xs text-slate-500">Pilih pelanggan untuk menyiapkan draf balasan dan buka langsung di WhatsApp</p>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[540px] shadow-xs">
        <div className="md:col-span-4 border-r border-slate-200 flex flex-col">
          <div className="p-3 border-b border-slate-100 space-y-2">
            <div className="text-xs font-bold flex items-center gap-2 text-slate-800">
              <MessageCircle className="w-4 h-4 text-emerald-600" /> Daftar Kontak ({filteredCustomers.length})
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama / nomor WA..." className="w-full h-8 pl-8 pr-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]" />
            </div>
          </div>
          <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
            {filteredCustomers.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveId(c.id)}
                className={`w-full text-left px-3 py-2.5 text-xs transition-colors ${activeCust?.id === c.id ? 'bg-[#EDF5FC] border-l-2 border-[#126AB2]' : 'hover:bg-slate-50'}`}
              >
                <div className="font-semibold text-slate-900">{c.name}</div>
                <div className="text-[10.5px] text-slate-400 truncate font-mono">{c.phone || 'Belum ada nomor WA'}</div>
              </button>
            ))}
            {filteredCustomers.length === 0 && <div className="p-6 text-center text-xs text-slate-400">Kontak tidak ditemukan.</div>}
          </div>
        </div>
        <div className="md:col-span-8 flex flex-col">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-900">{activeCust?.name || 'Pilih Kontak'}</div>
              <div className="text-[10.5px] text-slate-400 font-mono">{activeCust?.phone || 'Nomor WhatsApp belum tercatat'}</div>
            </div>
            {activeCust?.phone && (
              <a
                href={waHref(activeCust.phone, draft)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Buka WhatsApp
              </a>
            )}
          </div>
          <div className="flex-1 p-4 space-y-2.5 overflow-y-auto bg-slate-50/60">
            {activeMsgs.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center px-6">
                Tulis draf pesan di bawah untuk dicatat atau langsung dikirim melalui tombol Buka WhatsApp.
              </div>
            ) : (
              activeMsgs.map((m, idx) => (
                <div key={idx} className="flex justify-end">
                  <div className="max-w-[75%] rounded-xl px-3 py-2 text-xs bg-[#126AB2] text-white">
                    <div>{m.text}</div>
                    <div className="text-[9.5px] mt-1 text-blue-100">{m.time}</div>
                  </div>
                </div>
              ))
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!activeCust || !draft.trim()) return;
              setMsgsByCust((prev) => ({
                ...prev,
                [activeCust.id]: [
                  ...(prev[activeCust.id] || []),
                  { from: 'me', text: draft.trim(), time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) },
                ],
              }));
              setDraft('');
            }}
            className="p-3 border-t border-slate-200 flex gap-2"
          >
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Tulis pesan untuk pelanggan..." className="flex-1 h-9 px-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]" />
            <button type="submit" disabled={!activeCust} className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold disabled:opacity-50">
              <Send className="w-3.5 h-3.5" /> Simpan Draf
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export function HistoriProgramView({
  mode = 'histori',
  logs,
}: {
  mode?: 'histori' | 'log';
  logs: ActivityLog[];
}) {
  const [tab, setTab] = useState<'aktivitas' | 'user' | 'hari'>('aktivitas');
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('all');

  const modules = useMemo(() => Array.from(new Set(logs.map((l) => l.module))).sort(), [logs]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (moduleFilter !== 'all' && l.module !== moduleFilter) return false;
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.module.toLowerCase().includes(q) ||
        l.detail.toLowerCase().includes(q) ||
        l.userName.toLowerCase().includes(q)
      );
    });
  }, [logs, moduleFilter, search]);

  const byUser = useMemo(() => {
    const m = new Map<string, number>();
    filtered.forEach((l) => m.set(l.userName, (m.get(l.userName) || 0) + 1));
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [filtered]);

  const byDay = useMemo(() => {
    const m = new Map<string, number>();
    filtered.forEach((l) => {
      const k = l.loggedAt.slice(0, 10);
      m.set(k, (m.get(k) || 0) + 1);
    });
    return Array.from(m.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-lg font-bold text-slate-900">
          {mode === 'log' ? 'Log File & Audit Sistem' : 'Histori Program & Aktivitas'}
        </h1>
        <p className="text-xs text-slate-500">Audit trail nyata dari setiap perubahan data yang dilakukan user di RFD Retail</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 border-b border-slate-200">
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0"><Activity className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Total Log Tercatat</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums">{formatNumber(logs.length)}</div>
            </div>
          </div>
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0"><Users className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">User Aktif</div>
              <div className="text-base font-extrabold text-indigo-700 tabular-nums">{formatNumber(byUser.length)}</div>
            </div>
          </div>
          <div className="p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><Clock className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Modul Tercatat</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums">{formatNumber(modules.length)}</div>
            </div>
          </div>
        </div>

        <DataToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari aksi, modul, detail, user..."
          onExportExcel={() =>
            downloadCsv(
              `${mode === 'log' ? 'log-file' : 'histori-program'}-rfd-store.csv`,
              ['Waktu', 'Aksi', 'Modul', 'Detail', 'User'],
              filtered.map((l) => [formatDateTime(l.loggedAt), l.action, l.module, l.detail, l.userName]),
            )
          }
        />

        <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            <button type="button" onClick={() => setTab('aktivitas')} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === 'aktivitas' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>Histori Aktivitas</button>
            <button type="button" onClick={() => setTab('user')} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === 'user' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>Per User</button>
            <button type="button" onClick={() => setTab('hari')} className={`px-3 py-1 text-xs font-semibold rounded-md ${tab === 'hari' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-600'}`}>Per Hari</button>
          </div>
          {modules.length > 0 && (
            <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className="h-7 px-2 bg-white border border-slate-200 rounded-lg text-xs">
              <option value="all">Semua Modul</option>
              {modules.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          )}
        </div>

        <div className="overflow-x-auto">
          {tab === 'aktivitas' && (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200">
                  <th className="px-4 py-2.5">Waktu</th>
                  <th className="px-4 py-2.5">Aksi</th>
                  <th className="px-4 py-2.5">Modul</th>
                  <th className="px-4 py-2.5">Detail</th>
                  <th className="px-4 py-2.5">User</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{formatDateTime(l.loggedAt)}</td>
                    <td className="px-4 py-2 font-mono text-[10.5px] font-bold text-[#126AB2]">{l.action}</td>
                    <td className="px-4 py-2 font-semibold">{l.module}</td>
                    <td className="px-4 py-2 text-slate-700">{l.detail}</td>
                    <td className="px-4 py-2 text-slate-500">{l.userName}</td>
                  </tr>
                ))}
                {filtered.length === 0 && <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-400">Belum ada log aktivitas yang cocok.</td></tr>}
              </tbody>
            </table>
          )}
          {tab === 'user' && (
            <div className="divide-y divide-slate-100 text-xs">
              {byUser.map(([user, count]) => (
                <div key={user} className="px-4 py-3 flex justify-between hover:bg-slate-50">
                  <span className="font-semibold">{user}</span>
                  <span className="font-bold text-[#126AB2] tabular-nums">{count} aktivitas</span>
                </div>
              ))}
              {byUser.length === 0 && <div className="px-4 py-10 text-center text-slate-400">Belum ada data.</div>}
            </div>
          )}
          {tab === 'hari' && (
            <div className="divide-y divide-slate-100 text-xs">
              {byDay.map(([day, count]) => (
                <div key={day} className="px-4 py-3 flex justify-between hover:bg-slate-50">
                  <span className="font-mono font-semibold">{day}</span>
                  <span className="font-bold text-[#126AB2] tabular-nums">{count} aktivitas</span>
                </div>
              ))}
              {byDay.length === 0 && <div className="px-4 py-10 text-center text-slate-400">Belum ada data.</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function DatabaseInfoView({
  counts,
  onOpenBackupTools,
}: {
  counts: Array<{ name: string; count: number; desc: string }>;
  onOpenBackupTools?: () => void;
}) {
  const [search, setSearch] = useState('');
  const totalDocs = counts.reduce((a, b) => a + b.count, 0);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return counts.filter((c) => !q || c.name.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q));
  }, [counts, search]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Ringkasan Database Cloud Firestore</h1>
          <p className="text-xs text-slate-500">Jumlah dokumen nyata per koleksi yang dimuat untuk toko Anda</p>
        </div>
        {onOpenBackupTools && (
          <button
            type="button"
            onClick={onOpenBackupTools}
            className="h-8 px-3.5 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Backup JSON &amp; Import/Export Excel
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 border-b border-slate-200">
          <div className="p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0"><Database className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Total Koleksi</div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums">{counts.length}</div>
            </div>
          </div>
          <div className="p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><Activity className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Total Dokumen</div>
              <div className="text-lg font-extrabold text-[#126AB2] tabular-nums">{formatNumber(totalDocs)}</div>
            </div>
          </div>
          <div className="p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0"><ShieldCheck className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Penyimpanan</div>
              <div className="text-sm font-extrabold text-slate-900">Cloud Firestore</div>
            </div>
          </div>
        </div>

        <DataToolbar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari nama koleksi..."
          onExportExcel={() =>
            downloadCsv(
              'ringkasan-database-rfd-store.csv',
              ['Koleksi', 'Deskripsi', 'Jumlah Dokumen'],
              filtered.map((c) => [c.name, c.desc, c.count]),
            )
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200">
                <th className="px-4 py-2.5">Koleksi</th>
                <th className="px-4 py-2.5">Deskripsi</th>
                <th className="px-4 py-2.5 text-right">Jumlah Dokumen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => (
                <tr key={c.name} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono font-semibold text-slate-800">{c.name}</td>
                  <td className="px-4 py-2.5 text-slate-500">{c.desc}</td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-[#126AB2]">{formatNumber(c.count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function TiketBantuanView({
  operatorName,
  records,
  onSave,
  onDelete,
}: {
  operatorName: string;
  records: ModuleRecord[];
  onSave: SaveModFn;
  onDelete: (id: string) => Promise<void>;
}) {
  const list = useMemo(() => records.filter((r) => r.module === 'tiket'), [records]);
  const [tab, setTab] = useState<'all' | 'terbuka' | 'selesai'>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');

  const stats = useMemo(() => {
    const terbuka = list.filter((r) => r.status !== 'selesai').length;
    const selesai = list.filter((r) => r.status === 'selesai').length;
    return { total: list.length, terbuka, selesai };
  }, [list]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((r) => {
      if (tab === 'terbuka' && r.status === 'selesai') return false;
      if (tab === 'selesai' && r.status !== 'selesai') return false;
      if (!q) return true;
      return r.code.toLowerCase().includes(q) || r.title.toLowerCase().includes(q) || (r.note || '').toLowerCase().includes(q);
    });
  }, [list, tab, search]);

  const selected = filtered.find((r) => r.id === selectedId) || null;

  const toggleResolved = (r: ModuleRecord) => {
    const nextStatus = r.status === 'selesai' ? 'terbuka' : 'selesai';
    void onSave(
      {
        module: 'tiket',
        code: r.code,
        title: r.title,
        partnerName: r.partnerName || operatorName,
        status: nextStatus,
        amount: 0,
        date: r.date,
        note: r.note || '',
      },
      r.id,
    );
  };

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Tiket Bantuan</h1>
        <p className="text-xs text-slate-500">Catat pertanyaan, permintaan fitur, atau laporan kendala operasional toko</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Buat Tiket"
          addShortcut="F3"
          onAdd={() => { setTitle(''); setNote(''); setModalOpen(true); }}
          canDelete={Boolean(selected)}
          onDelete={() => {
            if (!selected) return;
            void onDelete(selected.id);
            setSelectedId('');
          }}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari kode / subjek tiket..."
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 border-b border-slate-200">
          <button type="button" onClick={() => setTab('all')} className={`p-3.5 flex items-center gap-3 text-left ${tab === 'all' ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0"><LifeBuoy className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Total Tiket</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums">{formatNumber(stats.total)}</div>
            </div>
          </button>
          <button type="button" onClick={() => setTab(tab === 'terbuka' ? 'all' : 'terbuka')} className={`p-3.5 flex items-center gap-3 text-left ${tab === 'terbuka' ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0"><Clock className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Terbuka</div>
              <div className="text-base font-extrabold text-amber-700 tabular-nums">{formatNumber(stats.terbuka)}</div>
            </div>
          </button>
          <button type="button" onClick={() => setTab(tab === 'selesai' ? 'all' : 'selesai')} className={`p-3.5 flex items-center gap-3 text-left ${tab === 'selesai' ? 'bg-emerald-50/70' : 'hover:bg-slate-50/70'}`}>
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0"><CheckCircle2 className="w-4 h-4" /></div>
            <div>
              <div className="text-[11px] text-slate-500">Selesai</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums">{formatNumber(stats.selesai)}</div>
            </div>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200">
                <th className="px-4 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Tanggal</th>
                <th className="px-4 py-2.5">Subjek &amp; Uraian</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => (
                <tr key={r.id} onClick={() => setSelectedId(r.id)} className={`cursor-pointer ${selectedId === r.id ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}>
                  <td className="px-4 py-2.5 font-mono font-bold text-[#126AB2] whitespace-nowrap">{r.code}</td>
                  <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDate(r.date)}</td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900">{r.title}</div>
                    <div className="text-[10.5px] text-slate-500">{r.note || '-'}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${r.status === 'selesai' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button type="button" onClick={(e) => { e.stopPropagation(); toggleResolved(r); }} className="h-7 px-2 text-[10.5px] font-semibold bg-white border border-slate-200 hover:bg-slate-100 rounded-md">
                        {r.status === 'selesai' ? 'Buka Lagi' : 'Tandai Selesai'}
                      </button>
                      <button type="button" onClick={(e) => { e.stopPropagation(); void onDelete(r.id); }} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-400">Belum ada tiket bantuan.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!title.trim()) return;
              await onSave({
                module: 'tiket',
                code: generateInvoiceNo('TKT'),
                title: clampStr(title, 180),
                partnerName: operatorName,
                status: 'terbuka',
                amount: 0,
                date: new Date().toISOString(),
                note: clampStr(note, 450),
              });
              setModalOpen(false);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Buat Tiket Bantuan Baru</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-400 hover:text-slate-600" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Subjek / Judul Kendala *</label>
                <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="mis. Printer struk Bluetooth putus" className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Uraian Kendala</label>
                <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Jelaskan kronologi atau kebutuhan..." className="w-full px-2.5 py-2 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg inline-flex items-center gap-1.5">
                <LifeBuoy className="w-3.5 h-3.5" /> Kirim Tiket
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
