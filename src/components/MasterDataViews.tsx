import {
  CheckCircle2,
  CreditCard,
  Award,
  Pencil,
  Pin,
  Plus,
  Store,
  Trash2,
  Truck,
  Users,
  Wallet,
  X,
  AlertTriangle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { hashPassword, normalizeUsername } from '../lib/authCrypto';
import { downloadExcelTemplateXlsx, downloadExcelXlsx, parseExcelOrCsvFile } from '../lib/excelUtils';
import { clampStr, downloadCsv, formatNumber, formatRupiah } from '../lib/format';
import type { Branch, Category, Customer, Employee, EmployeeRole, Supplier, Unit } from '../types';
import { DataToolbar } from './DataToolbar';

/* ------------------- Kategori & Satuan ------------------- */
export function CategoriesUnitsView({
  categories,
  units,
  onSaveCategory,
  onDeleteCategory,
  onSaveUnit,
  onDeleteUnit,
}: {
  categories: Category[];
  units: Unit[];
  onSaveCategory: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onSaveUnit: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  onDeleteUnit: (id: string) => Promise<void>;
}) {
  const [tab, setTab] = useState<'cat' | 'unit'>('cat');
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [unitName, setUnitName] = useState('');
  const [unitShort, setUnitShort] = useState('');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Kategori &amp; Satuan Barang</h2>
          <p className="text-xs text-slate-500 mt-0.5">Kelompok produk dan jenis satuan untuk transaksi kasir</p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('cat')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${tab === 'cat' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            Kategori ({categories.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('unit')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${tab === 'unit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            Satuan ({units.length})
          </button>
        </div>
      </div>

      {tab === 'cat' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!catName.trim()) return;
              await onSaveCategory({ name: clampStr(catName, 80), description: clampStr(catDesc, 200) });
              setCatName('');
              setCatDesc('');
            }}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold text-slate-900">Tambah Kategori</h3>
            <input
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Nama kategori (mis. Sembako)"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FD7]"
            />
            <input
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Keterangan singkat (opsional)"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FD7]"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B5FD7] rounded-lg hover:bg-[#094DB0]"
            >
              <Plus className="w-3.5 h-3.5" />
              Simpan Kategori
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Nama Kategori</th>
                  <th className="px-4 py-2.5 font-semibold">Keterangan</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-xs text-slate-500">Belum ada kategori.</td>
                  </tr>
                ) : (
                  categories.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{c.name}</td>
                      <td className="px-4 py-3 text-slate-600">{c.description || '-'}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteCategory(c.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md"
                          aria-label={`Hapus ${c.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!unitName.trim() || !unitShort.trim()) return;
              await onSaveUnit({ name: clampStr(unitName, 60), shortName: clampStr(unitShort, 20) });
              setUnitName('');
              setUnitShort('');
            }}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold text-slate-900">Tambah Satuan</h3>
            <input
              required
              value={unitName}
              onChange={(e) => setUnitName(e.target.value)}
              placeholder="Nama satuan (mis. Karton)"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FD7]"
            />
            <input
              required
              value={unitShort}
              onChange={(e) => setUnitShort(e.target.value)}
              placeholder="Singkatan (mis. Krt)"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FD7]"
            />
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B5FD7] rounded-lg hover:bg-[#094DB0]"
            >
              <Plus className="w-3.5 h-3.5" />
              Simpan Satuan
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Nama Satuan</th>
                  <th className="px-4 py-2.5 font-semibold">Singkatan</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {units.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-8 text-center text-xs text-slate-500">Belum ada satuan.</td>
                  </tr>
                ) : (
                  units.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900">{u.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{u.shortName}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteUnit(u.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md"
                          aria-label={`Hapus ${u.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------- Pelanggan / Member ------------------- */
export function CustomersView({
  customers,
  onSave,
  onDelete,
}: {
  customers: Customer[];
  onSave: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [showFilterBar, setShowFilterBar] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | 'umum' | 'member' | 'grosir'>('all');
  const [debtFilter, setDebtFilter] = useState<'all' | 'piutang'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'code' | 'points' | 'piutang'>('name');
  const [editing, setEditing] = useState<Customer | null>(null);
  const [open, setOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [memberType, setMemberType] = useState<'umum' | 'member' | 'grosir'>('member');
  const [discountPercent, setDiscountPercent] = useState('0');
  const [points, setPoints] = useState('0');

  const kpis = useMemo(() => {
    const total = customers.length;
    const members = customers.filter((c) => c.memberType === 'member').length;
    const grosir = customers.filter((c) => c.memberType === 'grosir').length;
    const totalPoints = customers.reduce((a, b) => a + (b.points || 0), 0);
    const totalPiutang = customers.reduce((a, b) => a + (b.receivableBalance || 0), 0);
    const withDebt = customers.filter((c) => (c.receivableBalance || 0) > 0).length;
    return { total, members, grosir, totalPoints, totalPiutang, withDebt };
  }, [customers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = customers.filter((c) => {
      if (typeFilter !== 'all' && c.memberType !== typeFilter) return false;
      if (debtFilter === 'piutang' && (c.receivableBalance || 0) <= 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.address || '').toLowerCase().includes(q)
      );
    });
    list.sort((a, b) => {
      const pa = pinnedIds.includes(a.id) ? 0 : 1;
      const pb = pinnedIds.includes(b.id) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      if (sortBy === 'code') return a.code.localeCompare(b.code);
      if (sortBy === 'points') return b.points - a.points;
      if (sortBy === 'piutang') return b.receivableBalance - a.receivableBalance;
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [customers, search, typeFilter, debtFilter, sortBy, pinnedIds]);

  const selected = filtered.find((c) => c.id === selectedId) || null;
  const isSelectedPinned = selectedId ? pinnedIds.includes(selectedId) : false;

  const openNew = () => {
    setEditing(null);
    setCode(`PLG-${String(customers.length + 1).padStart(3, '0')}`);
    setName('');
    setPhone('');
    setAddress('');
    setMemberType('member');
    setDiscountPercent('2');
    setPoints('0');
    setOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setCode(c.code);
    setName(c.name);
    setPhone(c.phone || '');
    setAddress(c.address || '');
    setMemberType(c.memberType);
    setDiscountPercent(String(c.discountPercent));
    setPoints(String(c.points));
    setOpen(true);
  };

  const handleImportCsv = async (file: File) => {
    const rows = await parseExcelOrCsvFile(file);
    for (const cols of rows.slice(1, 101)) {
      const [cCode, cName, cPhone, cType, cDisc, cPoints, cAddr] = cols;
      if (!cName) continue;
      const parsedType: 'umum' | 'member' | 'grosir' =
        cType?.toLowerCase() === 'grosir' ? 'grosir' : cType?.toLowerCase() === 'umum' ? 'umum' : 'member';
      await onSave({
        code: clampStr(cCode || `PLG-${Date.now().toString().slice(-4)}`, 40),
        name: clampStr(cName, 120),
        phone: clampStr(cPhone || '', 40),
        address: clampStr(cAddr || '', 300),
        memberType: parsedType,
        discountPercent: Math.max(0, Math.min(100, Number(cDisc) || 0)),
        points: Math.max(0, Number(cPoints) || 0),
        receivableBalance: 0,
      });
    }
    setImportOpen(false);
  };

  const downloadCustomerTemplate = () => {
    downloadExcelTemplateXlsx(
      'template-pelanggan-rfd-store.xlsx',
      ['Kode', 'Nama', 'Telepon', 'Tipe', 'Diskon %', 'Poin', 'Alamat'],
      [
        ['PLG-101', 'Budi Santoso', '081234567890', 'member', 5, 120, 'Jl. Merdeka No. 10'],
        ['PLG-102', 'Toko Maju Jaya', '085611223344', 'grosir', 10, 50, 'Pasar Baru Blok C'],
      ],
    );
  };

  const typeBadge = (t: Customer['memberType']) => {
    if (t === 'member') return 'bg-blue-50 text-[#126AB2] border-blue-200';
    if (t === 'grosir') return 'bg-purple-50 text-purple-700 border-purple-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Tambah"
          addShortcut="F3"
          onAdd={openNew}
          canEdit={Boolean(selected)}
          onEdit={() => selected && openEdit(selected)}
          pinned={isSelectedPinned}
          onTogglePin={() => {
            if (!selectedId) return;
            setPinnedIds((prev) => (prev.includes(selectedId) ? prev.filter((id) => id !== selectedId) : [...prev, selectedId]));
          }}
          canDelete={Boolean(selected)}
          onDelete={() => selected && void onDelete(selected.id)}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari nama, kode, telepon, alamat..."
          filterActive={showFilterBar || typeFilter !== 'all' || debtFilter !== 'all'}
          onToggleFilter={() => setShowFilterBar((v) => !v)}
          sortOptions={[
            { key: 'name', label: 'Nama Pelanggan (A–Z)' },
            { key: 'code', label: 'Kode Pelanggan' },
            { key: 'points', label: 'Poin Tertinggi' },
            { key: 'piutang', label: 'Piutang Terbesar' },
          ]}
          sortBy={sortBy}
          onSortChange={(k) => setSortBy(k as typeof sortBy)}
          onExportExcel={() =>
            downloadExcelXlsx(
              'data-pelanggan-rfd-store.xlsx',
              ['Kode', 'Nama', 'Telepon', 'Tipe', 'Diskon %', 'Poin', 'Piutang', 'Alamat'],
              filtered.map((c) => [c.code, c.name, c.phone || '', c.memberType, c.discountPercent, c.points, c.receivableBalance, c.address || '']),
            )
          }
          onDownloadTemplate={downloadCustomerTemplate}
          onImportExcel={() => setImportOpen(true)}
        />

        {/* Icon-Badge KPI Strip matching Master Barang */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-x divide-y sm:divide-y-0 divide-slate-100 border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => { setTypeFilter('all'); setDebtFilter('all'); }}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${typeFilter === 'all' && debtFilter === 'all' ? 'hover:bg-slate-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Pelanggan</div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums leading-tight">{formatNumber(kpis.total)}</div>
              <div className="text-[10px] text-slate-400">data terdaftar</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter(typeFilter === 'member' ? 'all' : 'member')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${typeFilter === 'member' ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Member Aktif</div>
              <div className="text-lg font-extrabold text-indigo-600 tabular-nums leading-tight">{formatNumber(kpis.members)}</div>
              <div className="text-[10px] text-slate-400">diskon khusus</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter(typeFilter === 'grosir' ? 'all' : 'grosir')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${typeFilter === 'grosir' ? 'bg-purple-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Store className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Pelanggan Grosir</div>
              <div className="text-lg font-extrabold text-purple-700 tabular-nums leading-tight">{formatNumber(kpis.grosir)}</div>
              <div className="text-[10px] text-slate-400">harga grosir</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSortBy('points')}
            className="p-3.5 flex items-center gap-3 text-left hover:bg-slate-50/70 transition-colors"
          >
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Award className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Poin</div>
              <div className="text-lg font-extrabold text-emerald-700 tabular-nums leading-tight">{formatNumber(kpis.totalPoints)}</div>
              <div className="text-[10px] text-slate-400">poin loyalti aktif</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDebtFilter(debtFilter === 'piutang' ? 'all' : 'piutang')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${debtFilter === 'piutang' ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Piutang</div>
              <div className="text-base font-extrabold text-amber-700 tabular-nums leading-tight truncate">{formatRupiah(kpis.totalPiutang)}</div>
              <div className="text-[10px] text-slate-400">{kpis.withDebt} pelanggan belum lunas</div>
            </div>
          </button>
        </div>

        {/* Optional Filter Bar */}
        {showFilterBar && (
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600">Tipe:</span>
            {(['all', 'umum', 'member', 'grosir'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`h-7 px-2.5 rounded-lg border font-medium capitalize transition-colors ${
                  typeFilter === t ? 'bg-[#EDF5FC] border-[#126AB2] text-[#126AB2] font-semibold' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t === 'all' ? 'Semua' : t}
              </button>
            ))}
            <span className="font-semibold text-slate-600 ml-2">Status:</span>
            <button
              type="button"
              onClick={() => setDebtFilter(debtFilter === 'piutang' ? 'all' : 'piutang')}
              className={`h-7 px-2.5 rounded-lg border font-medium transition-colors ${
                debtFilter === 'piutang' ? 'bg-amber-50 border-amber-300 text-amber-800 font-semibold' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              Punya Piutang ({kpis.withDebt})
            </button>
            <button
              type="button"
              onClick={() => { setTypeFilter('all'); setDebtFilter('all'); setSearch(''); }}
              className="ml-auto h-7 px-2.5 text-[#126AB2] font-semibold hover:underline"
            >
              Reset Filter
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Nama &amp; Alamat</th>
                <th className="px-4 py-2.5">Telepon</th>
                <th className="px-4 py-2.5">Tipe</th>
                <th className="px-4 py-2.5 text-right">Diskon</th>
                <th className="px-4 py-2.5 text-right">Poin</th>
                <th className="px-4 py-2.5 text-right">Piutang</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-xs text-slate-500">Belum ada data pelanggan yang cocok.</td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const isPinned = pinnedIds.includes(c.id);
                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedId(c.id)}
                      className={`cursor-pointer transition-colors ${selectedId === c.id ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}
                    >
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-700 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          {isPinned && <Pin className="w-3 h-3 text-[#126AB2] shrink-0" />}
                          {c.code}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900">{c.name}</div>
                        {c.address && <div className="text-[11px] text-slate-400">{c.address}</div>}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-600 whitespace-nowrap">{c.phone || '-'}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-0.5 text-[10.5px] font-semibold capitalize rounded-full border ${typeBadge(c.memberType)}`}>
                          {c.memberType}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">{c.discountPercent}%</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#126AB2] font-bold whitespace-nowrap">
                        {formatNumber(c.points)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                        <span className={c.receivableBalance > 0 ? 'text-amber-700' : 'text-slate-500'}>
                          {formatRupiah(c.receivableBalance)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); openEdit(c); }}
                            className="p-1.5 text-slate-400 hover:text-[#126AB2]"
                            title="Edit pelanggan"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); void onDelete(c.id); }}
                            className="p-1.5 text-slate-400 hover:text-red-600"
                            title="Hapus pelanggan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSave(
                {
                  code: clampStr(code, 40),
                  name: clampStr(name, 120),
                  phone: clampStr(phone, 40),
                  address: clampStr(address, 300),
                  memberType,
                  discountPercent: Math.max(0, Math.min(100, Number(discountPercent) || 0)),
                  points: Math.max(0, Number(points) || 0),
                  receivableBalance: editing?.receivableBalance || 0,
                },
                editing?.id,
              );
              setOpen(false);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900">{editing ? 'Edit Pelanggan' : 'Tambah Pelanggan'}</h3>
              <button type="button" onClick={() => setOpen(false)}><X className="w-4 h-4 text-slate-400 hover:text-slate-600" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Kode *</label>
                  <input required value={code} onChange={(e) => setCode(e.target.value)} className="w-full h-8 px-2.5 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#126AB2]" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Tipe</label>
                  <select value={memberType} onChange={(e) => setMemberType(e.target.value as 'umum' | 'member' | 'grosir')} className="w-full h-8 px-2.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-[#126AB2]">
                    <option value="umum">Umum</option>
                    <option value="member">Member</option>
                    <option value="grosir">Grosir</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Nama Pelanggan *</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full h-8 px-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">No. Telepon / WhatsApp</label>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-8 px-2.5 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#126AB2]" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Alamat</label>
                <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full h-8 px-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Diskon Otomatis (%)</label>
                  <input type="number" min="0" max="100" value={discountPercent} onChange={(e) => setDiscountPercent(e.target.value)} className="w-full h-8 px-2.5 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#126AB2]" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Poin Member</label>
                  <input type="number" min="0" value={points} onChange={(e) => setPoints(e.target.value)} className="w-full h-8 px-2.5 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#126AB2]" />
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg">Simpan</button>
            </div>
          </form>
        </div>
      )}

      {importOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-5 space-y-3 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Import Pelanggan dari Excel / CSV</h3>
              <button type="button" onClick={() => setImportOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <p className="text-slate-500">
              Format kolom (maks. 100 baris): <code>Kode, Nama, Telepon, Tipe, Diskon %, Poin, Alamat</code>
            </p>
            <button
              type="button"
              onClick={downloadCustomerTemplate}
              className="w-full h-9 rounded-lg border border-blue-200 bg-blue-50 text-[#126AB2] font-bold hover:bg-blue-100 transition-colors"
            >
              Download Template Excel (.xlsx)
            </button>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportCsv(file);
              }}
              className="w-full border border-dashed border-slate-300 rounded-lg p-4 text-slate-600"
            />
            <div className="flex justify-end">
              <button type="button" onClick={() => setImportOpen(false)} className="h-8 px-3 border border-slate-200 rounded-lg">Tutup</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------- Supplier / Pemasok ------------------- */
export function SuppliersView({
  suppliers,
  onSave,
  onDelete,
}: {
  suppliers: Supplier[];
  onSave: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [showFilterBar, setShowFilterBar] = useState(false);
  const [debtFilter, setDebtFilter] = useState<'all' | 'hutang' | 'lunas'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'code' | 'hutang'>('name');
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  const kpis = useMemo(() => {
    const total = suppliers.length;
    const withDebt = suppliers.filter((s) => (s.payableBalance || 0) > 0).length;
    const lunas = total - withDebt;
    const totalHutang = suppliers.reduce((a, b) => a + (b.payableBalance || 0), 0);
    return { total, withDebt, lunas, totalHutang };
  }, [suppliers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = suppliers.filter((s) => {
      if (debtFilter === 'hutang' && (s.payableBalance || 0) <= 0) return false;
      if (debtFilter === 'lunas' && (s.payableBalance || 0) > 0) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q) ||
        (s.address || '').toLowerCase().includes(q)
      );
    });
    list.sort((a, b) => {
      const pa = pinnedIds.includes(a.id) ? 0 : 1;
      const pb = pinnedIds.includes(b.id) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      if (sortBy === 'code') return a.code.localeCompare(b.code);
      if (sortBy === 'hutang') return b.payableBalance - a.payableBalance;
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [suppliers, search, debtFilter, sortBy, pinnedIds]);

  const selected = filtered.find((s) => s.id === selectedId) || null;
  const isSelectedPinned = selectedId ? pinnedIds.includes(selectedId) : false;

  const openNew = () => {
    setEditing(null);
    setCode(`SUP-${String(suppliers.length + 1).padStart(3, '0')}`);
    setName('');
    setPhone('');
    setAddress('');
    setOpen(true);
  };

  const openEditSup = (s: Supplier) => {
    setEditing(s);
    setCode(s.code);
    setName(s.name);
    setPhone(s.phone || '');
    setAddress(s.address || '');
    setOpen(true);
  };

  const handleImportCsv = async (file: File) => {
    const rows = await parseExcelOrCsvFile(file);
    for (const cols of rows.slice(1, 101)) {
      const [sCode, sName, sPhone, sAddr] = cols;
      if (!sName) continue;
      await onSave({
        code: clampStr(sCode || `SUP-${Date.now().toString().slice(-4)}`, 40),
        name: clampStr(sName, 120),
        phone: clampStr(sPhone || '', 40),
        address: clampStr(sAddr || '', 300),
        payableBalance: 0,
      });
    }
    setImportOpen(false);
  };

  const downloadSupplierTemplate = () => {
    downloadExcelTemplateXlsx(
      'template-supplier-rfd-store.xlsx',
      ['Kode', 'Nama', 'Telepon', 'Alamat'],
      [
        ['SUP-101', 'PT Sumber Makmur', '0215550199', 'Kawasan Industri Jababeka'],
        ['SUP-102', 'CV Distributor Sembako', '081288990011', 'Jl. Raya Bekasi Km 22'],
      ],
    );
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Tambah"
          addShortcut="F3"
          onAdd={openNew}
          canEdit={Boolean(selected)}
          onEdit={() => selected && openEditSup(selected)}
          pinned={isSelectedPinned}
          onTogglePin={() => {
            if (!selectedId) return;
            setPinnedIds((prev) => (prev.includes(selectedId) ? prev.filter((id) => id !== selectedId) : [...prev, selectedId]));
          }}
          canDelete={Boolean(selected)}
          onDelete={() => selected && void onDelete(selected.id)}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari nama, kode, telepon, alamat..."
          filterActive={showFilterBar || debtFilter !== 'all'}
          onToggleFilter={() => setShowFilterBar((v) => !v)}
          sortOptions={[
            { key: 'name', label: 'Nama Supplier (A–Z)' },
            { key: 'code', label: 'Kode Supplier' },
            { key: 'hutang', label: 'Hutang Terbesar' },
          ]}
          sortBy={sortBy}
          onSortChange={(k) => setSortBy(k as typeof sortBy)}
          onExportExcel={() =>
            downloadExcelXlsx(
              'data-supplier-rfd-store.xlsx',
              ['Kode', 'Nama', 'Telepon', 'Alamat', 'Saldo Hutang'],
              filtered.map((s) => [s.code, s.name, s.phone || '', s.address || '', s.payableBalance]),
            )
          }
          onDownloadTemplate={downloadSupplierTemplate}
          onImportExcel={() => setImportOpen(true)}
        />

        {/* Icon-Badge KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setDebtFilter('all')}
            className="p-3.5 flex items-center gap-3 text-left hover:bg-slate-50/70 transition-colors"
          >
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Supplier</div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums leading-tight">{formatNumber(kpis.total)}</div>
              <div className="text-[10px] text-slate-400">pemasok aktif</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDebtFilter(debtFilter === 'hutang' ? 'all' : 'hutang')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${debtFilter === 'hutang' ? 'bg-red-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Punya Hutang</div>
              <div className="text-lg font-extrabold text-red-600 tabular-nums leading-tight">{formatNumber(kpis.withDebt)}</div>
              <div className="text-[10px] text-slate-400">perlu pelunasan</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDebtFilter(debtFilter === 'lunas' ? 'all' : 'lunas')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${debtFilter === 'lunas' ? 'bg-emerald-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Bebas Hutang</div>
              <div className="text-lg font-extrabold text-emerald-600 tabular-nums leading-tight">{formatNumber(kpis.lunas)}</div>
              <div className="text-[10px] text-slate-400">saldo hutang Rp 0</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSortBy('hutang')}
            className="p-3.5 flex items-center gap-3 text-left hover:bg-slate-50/70 transition-colors"
          >
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Saldo Hutang</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums leading-tight truncate">{formatRupiah(kpis.totalHutang)}</div>
              <div className="text-[10px] text-slate-400">kewajiban berjalan</div>
            </div>
          </button>
        </div>

        {/* Optional Filter Bar */}
        {showFilterBar && (
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600">Status Hutang:</span>
            {([
              { key: 'all', label: 'Semua' },
              { key: 'hutang', label: `Punya Hutang (${kpis.withDebt})` },
              { key: 'lunas', label: `Lunas (${kpis.lunas})` },
            ] as const).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setDebtFilter(opt.key)}
                className={`h-7 px-2.5 rounded-lg border font-medium transition-colors ${
                  debtFilter === opt.key ? 'bg-[#EDF5FC] border-[#126AB2] text-[#126AB2] font-semibold' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => { setDebtFilter('all'); setSearch(''); }}
              className="ml-auto h-7 px-2.5 text-[#126AB2] font-semibold hover:underline"
            >
              Reset Filter
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Nama Supplier &amp; Alamat</th>
                <th className="px-4 py-2.5">Telepon</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Saldo Hutang</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-xs text-slate-500">Belum ada data supplier yang cocok.</td></tr>
              ) : (
                filtered.map((s) => {
                  const isPinned = pinnedIds.includes(s.id);
                  const hasDebt = s.payableBalance > 0;
                  return (
                    <tr
                      key={s.id}
                      onClick={() => setSelectedId(s.id)}
                      className={`cursor-pointer transition-colors ${selectedId === s.id ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}
                    >
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-700 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          {isPinned && <Pin className="w-3 h-3 text-[#126AB2] shrink-0" />}
                          {s.code}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900">{s.name}</div>
                        {s.address && <div className="text-[11px] text-slate-400">{s.address}</div>}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-600 whitespace-nowrap">{s.phone || '-'}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-0.5 text-[10.5px] font-semibold rounded-full border ${
                          hasDebt ? 'bg-red-50 text-red-700 border-red-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}>
                          {hasDebt ? 'Ada Hutang' : 'Lunas'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold whitespace-nowrap">
                        <span className={hasDebt ? 'text-red-600' : 'text-slate-500'}>{formatRupiah(s.payableBalance)}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); openEditSup(s); }}
                            className="p-1.5 text-slate-400 hover:text-[#126AB2]"
                            title="Edit supplier"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); void onDelete(s.id); }}
                            className="p-1.5 text-slate-400 hover:text-red-600"
                            title="Hapus supplier"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSave(
                { code: clampStr(code, 40), name: clampStr(name, 120), phone: clampStr(phone, 40), address: clampStr(address, 300), payableBalance: editing?.payableBalance || 0 },
                editing?.id,
              );
              setOpen(false);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900">{editing ? 'Edit Supplier' : 'Tambah Supplier'}</h3>
              <button type="button" onClick={() => setOpen(false)}><X className="w-4 h-4 text-slate-400 hover:text-slate-600" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Kode Supplier *</label>
                <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="SUP-001" className="w-full h-8 px-2.5 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#126AB2]" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Nama Perusahaan / Pemasok *</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama supplier" className="w-full h-8 px-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">No. Telepon / WhatsApp</label>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08xxxxxxxxxx" className="w-full h-8 px-2.5 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#126AB2]" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Alamat</label>
                <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Alamat lengkap supplier" className="w-full h-8 px-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg">Simpan</button>
            </div>
          </form>
        </div>
      )}

      {importOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-5 space-y-3 shadow-xl text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Import Supplier dari Excel / CSV</h3>
              <button type="button" onClick={() => setImportOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <p className="text-slate-500">
              Format kolom (maks. 100 baris): <code>Kode, Nama, Telepon, Alamat</code>
            </p>
            <button
              type="button"
              onClick={downloadSupplierTemplate}
              className="w-full h-9 rounded-lg border border-blue-200 bg-blue-50 text-[#126AB2] font-bold hover:bg-blue-100 transition-colors"
            >
              Download Template Excel (.xlsx)
            </button>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportCsv(file);
              }}
              className="w-full border border-dashed border-slate-300 rounded-lg p-4 text-slate-600"
            />
            <div className="flex justify-end">
              <button type="button" onClick={() => setImportOpen(false)} className="h-8 px-3 border border-slate-200 rounded-lg">Tutup</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------- Cabang / Outlet ------------------- */
export function BranchesView({
  branches,
  onSave,
  onDelete,
}: {
  branches: Branch[];
  onSave: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Cabang &amp; Outlet</h2>
        <p className="text-xs text-slate-500 mt-0.5">Pantau banyak lokasi toko dari satu akun pusat</p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            await onSave({
              code: clampStr(code || `CB-${String(branches.length + 1).padStart(2, '0')}`, 32),
              name: clampStr(name, 120),
              address: clampStr(address, 300),
              phone: clampStr(phone, 40),
              isMain: branches.length === 0,
              status: 'aktif',
            });
            setCode(''); setName(''); setAddress(''); setPhone('');
          }}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit"
        >
          <h3 className="text-sm font-bold text-slate-900">Tambah Cabang Baru</h3>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Kode Cabang (mis. CB-03)" className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg" />
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama Cabang / Outlet" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Alamat Lengkap" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Telepon Outlet" className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg" />
          <button type="submit" className="w-full px-4 py-2 text-xs font-semibold text-white bg-[#0B5FD7] rounded-lg hover:bg-[#094DB0]">
            Simpan Cabang
          </button>
        </form>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left text-[13px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Kode</th>
                <th className="px-4 py-3 font-semibold">Nama Cabang</th>
                <th className="px-4 py-3 font-semibold">Telepon</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Hapus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {branches.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">Belum ada cabang tambahan.</td></tr>
              ) : (
                branches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs">{b.code}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {b.name} {b.isMain && <span className="text-[11px] text-[#0B5FD7] font-normal">· Utama</span>}
                      </div>
                      {b.address && <div className="text-[11px] text-slate-500">{b.address}</div>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{b.phone || '-'}</td>
                    <td className="px-4 py-3 text-xs font-medium text-emerald-700 capitalize">{b.status}</td>
                    <td className="px-4 py-3 text-right">
                      {!b.isMain && (
                        <button type="button" onClick={() => onDelete(b.id)} className="p-1.5 text-slate-400 hover:text-red-600">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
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

/* ------------------- Karyawan, User & Hak Akses ------------------- */
export function EmployeesView({
  employees,
  branches,
  activeEmployeeId,
  onSwitchOperator,
  onSave,
  onDelete,
}: {
  employees: Employee[];
  branches: Branch[];
  activeEmployeeId: string;
  onSwitchOperator: (emp: Employee) => void;
  onSave: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState<Employee | null>(null);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<EmployeeRole>('kasir');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('1234');
  const [branchId, setBranchId] = useState(branches[0]?.id || '');
  const [status, setStatus] = useState<'aktif' | 'nonaktif'>('aktif');
  const [formErr, setFormErr] = useState('');
  const [saving, setSaving] = useState(false);

  const roleInfo: Record<EmployeeRole, string> = {
    owner: 'Pemilik · Akses Penuh',
    admin: 'Admin · Transaksi, Stok & Laporan',
    kasir: 'Kasir · POS, Riwayat & Shift',
    gudang: 'Gudang · Stok, Opname & Pembelian',
  };

  const resetForm = () => {
    setEditing(null);
    setName('');
    setUsername('');
    setPassword('');
    setRole('kasir');
    setPhone('');
    setPin('1234');
    setBranchId(branches[0]?.id || '');
    setStatus('aktif');
    setFormErr('');
  };

  const startEdit = (emp: Employee) => {
    setEditing(emp);
    setName(emp.name);
    setUsername(emp.username || '');
    setPassword('');
    setRole(emp.role);
    setPhone(emp.phone || '');
    setPin(emp.pin || '1234');
    setBranchId(emp.branchId || '');
    setStatus(emp.status || 'aktif');
    setFormErr('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Manajemen User &amp; Karyawan</h2>
          <p className="text-xs text-slate-500 mt-0.5">Daftarkan user baru, ubah username/password, role akses, atau hapus user</p>
        </div>
        {editing && (
          <button type="button" onClick={resetForm} className="h-8 px-3 text-xs font-semibold border border-slate-200 rounded-lg bg-white hover:bg-slate-50">
            + Tambah User Baru
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setFormErr('');
            const cleanName = clampStr(name, 120);
            const cleanUser = normalizeUsername(username);
            if (!cleanName) {
              setFormErr('Nama lengkap wajib diisi.');
              return;
            }
            if (!cleanUser) {
              setFormErr('Username login wajib diisi (huruf/angka).');
              return;
            }
            const dup = employees.find((emp) => (emp.username || '').toLowerCase() === cleanUser && emp.id !== editing?.id);
            if (dup) {
              setFormErr(`Username "${cleanUser}" sudah digunakan oleh ${dup.name}.`);
              return;
            }
            if (!editing && password.length < 4) {
              setFormErr('Password awal minimal 4 karakter.');
              return;
            }
            if (editing && password && password.length < 4) {
              setFormErr('Password baru minimal 4 karakter.');
              return;
            }
            setSaving(true);
            try {
              const payload: Record<string, unknown> = {
                name: cleanName,
                username: clampStr(cleanUser, 60),
                role,
                phone: clampStr(phone, 40),
                pin: clampStr(pin, 10),
                branchId: clampStr(branchId, 128),
                status,
                permissions: editing?.permissions || [],
              };
              if (password) {
                payload.passwordHash = await hashPassword(password);
              } else if (editing?.passwordHash) {
                payload.passwordHash = editing.passwordHash;
              }
              await onSave(payload, editing?.id);
              resetForm();
            } finally {
              setSaving(false);
            }
          }}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 h-fit"
        >
          <h3 className="text-sm font-bold text-slate-900">
            {editing ? `Edit User: ${editing.name}` : 'Tambah User / Karyawan'}
          </h3>
          {formErr && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">{formErr}</div>
          )}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nama Lengkap *</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama Lengkap" className="w-full h-9 px-3 text-xs border border-slate-200 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Username *</label>
              <input required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="kasir1" className="w-full h-9 px-3 text-xs font-mono border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {editing ? 'Password Baru' : 'Password *'}
              </label>
              <input
                type="password"
                required={!editing}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={editing ? '(Opsional)' : 'Min 4 kar.'}
                className="w-full h-9 px-3 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Role / Jabatan</label>
              <select value={role} onChange={(e) => setRole(e.target.value as EmployeeRole)} className="w-full h-9 px-2.5 text-xs border border-slate-200 rounded-lg bg-white">
                <option value="kasir">Kasir</option>
                <option value="gudang">Staf Gudang</option>
                <option value="admin">Admin Toko</option>
                <option value="owner">Pemilik (Owner)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as 'aktif' | 'nonaktif')} className="w-full h-9 px-2.5 text-xs border border-slate-200 rounded-lg bg-white">
                <option value="aktif">Aktif</option>
                <option value="nonaktif">Nonaktif</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">No. Telepon</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08xxxxxxxxxx" className="w-full h-9 px-3 text-xs font-mono border border-slate-200 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">PIN Cepat</label>
              <input value={pin} onChange={(e) => setPin(e.target.value)} maxLength={6} placeholder="PIN" className="w-full h-9 px-3 text-xs font-mono border border-slate-200 rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Cabang</label>
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="w-full h-9 px-2.5 text-xs border border-slate-200 rounded-lg bg-white">
                <option value="">Semua Cabang</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            {editing && (
              <button type="button" onClick={resetForm} className="h-9 px-3 text-xs font-semibold border border-slate-200 rounded-lg hover:bg-slate-50">
                Batal
              </button>
            )}
            <button type="submit" disabled={saving} className="flex-1 h-9 px-4 text-xs font-semibold text-white bg-[#126AB2] rounded-lg hover:bg-[#0E5590] disabled:opacity-60">
              {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan User'}
            </button>
          </div>
        </form>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-left text-[12.5px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-bold">Nama &amp; Username</th>
                <th className="px-4 py-3 font-bold">Hak Akses</th>
                <th className="px-4 py-3 font-bold">Telepon</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">Belum ada user / karyawan terdaftar.</td></tr>
              ) : (
                employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <div>
                        {emp.name}
                        {activeEmployeeId === emp.id && <span className="ml-2 text-[11px] font-bold text-[#126AB2]">· Aktif</span>}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">@{emp.username || '-'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{roleInfo[emp.role]}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{emp.phone || '-'}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className={emp.status === 'nonaktif' ? 'text-red-600 font-semibold' : 'text-emerald-700 font-semibold'}>
                        {emp.status === 'nonaktif' ? 'Nonaktif' : 'Aktif'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSwitchOperator(emp)}
                          className="text-xs font-semibold text-[#126AB2] hover:underline whitespace-nowrap mr-1"
                        >
                          Pakai
                        </button>
                        <button type="button" onClick={() => startEdit(emp)} title="Edit User" className="p-1.5 text-slate-400 hover:text-[#126AB2]">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Hapus user "${emp.name}"?`)) void onDelete(emp.id);
                          }}
                          title="Hapus User"
                          className="p-1.5 text-slate-400 hover:text-red-600"
                        >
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
  );
}
