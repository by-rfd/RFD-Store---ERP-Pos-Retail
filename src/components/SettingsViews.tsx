import { AlertCircle, Banknote, Building2, CheckCircle2, Clock, Pencil, Pin, Plus, Receipt, Smartphone, Trash2, Users, Wallet, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { clampStr, downloadCsv, formatNumber, formatRupiah, todayDateInput } from '../lib/format';
import type { Attendance, CashAccount, Employee, StoreProfile } from '../types';
import { DataToolbar } from './DataToolbar';

/* ------------------- Profil Toko & Pengaturan Struk ------------------- */
export function StoreSettingsView({
  store,
  onSave,
}: {
  store: StoreProfile;
  onSave: (data: Omit<StoreProfile, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
}) {
  const [name, setName] = useState(store.name);
  const [tagline, setTagline] = useState(store.tagline || '');
  const [address, setAddress] = useState(store.address || '');
  const [phone, setPhone] = useState(store.phone || '');
  const [receiptFooter, setReceiptFooter] = useState(store.receiptFooter || '');
  const [taxEnabled, setTaxEnabled] = useState(store.taxEnabled);
  const [taxRate, setTaxRate] = useState(String(store.taxRate));
  const [pointsPerRupiah, setPointsPerRupiah] = useState(String(store.pointsPerRupiah));
  const [paperSize, setPaperSize] = useState<'58mm' | '80mm'>(store.paperSize);
  const [saving, setSaving] = useState(false);

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Profil Toko &amp; Pengaturan Struk</h2>
        <p className="text-xs text-slate-500 mt-0.5">Identitas toko yang tercetak di struk kasir, nota WhatsApp, dan laporan PDF</p>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await onSave({
              name,
              tagline,
              address,
              phone,
              receiptFooter,
              taxEnabled,
              taxRate: Number(taxRate) || 0,
              pointsPerRupiah: Number(pointsPerRupiah) || 10000,
              paperSize,
              demoSeeded: store.demoSeeded,
            });
          } finally {
            setSaving(false);
          }
        }}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-sm"
      >
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Nama Toko / Usaha *</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Slogan / Keterangan Usaha</label>
          <input value={tagline} onChange={(e) => setTagline(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">No. Telepon / WhatsApp Toko</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Ukuran Kertas Struk Thermal</label>
            <select value={paperSize} onChange={(e) => setPaperSize(e.target.value as '58mm' | '80mm')} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="58mm">58mm (Printer Bluetooth Mini)</option>
              <option value="80mm">80mm (Printer Kasir Standar)</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Toko</label>
          <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Pesan Footer Struk</label>
          <textarea rows={2} value={receiptFooter} onChange={(e) => setReceiptFooter(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
        </div>

        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-800 mb-2 cursor-pointer">
              <input type="checkbox" checked={taxEnabled} onChange={(e) => setTaxEnabled(e.target.checked)} />
              Aktifkan Pajak (PPN) di Kasir
            </label>
            <input
              type="number"
              min="0"
              max="100"
              disabled={!taxEnabled}
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
              className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-2">1 Poin Member setiap belanja (Rp)</label>
            <input
              type="number"
              min="1000"
              value={pointsPerRupiah}
              onChange={(e) => setPointsPerRupiah(e.target.value)}
              className="w-full px-3 py-2 font-mono text-xs border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0B5FD7] rounded-lg hover:bg-[#094DB0] disabled:opacity-60"
          >
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ------------------- Absensi Karyawan ------------------- */
export function AttendanceView({
  employees,
  attendance,
  onSave,
  onDelete,
}: {
  employees: Employee[];
  attendance: Attendance[];
  onSave: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [showFilter, setShowFilter] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'hadir' | 'terlambat' | 'izin' | 'sakit' | 'belum_pulang'>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'name'>('newest');
  const [selectedId, setSelectedId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState(employees[0]?.id || '');
  const [status, setStatus] = useState<'hadir' | 'izin' | 'sakit' | 'terlambat'>('hadir');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const nowTime = () =>
    new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false });

  const stats = useMemo(() => {
    const hadir = attendance.filter((a) => a.status === 'hadir').length;
    const terlambat = attendance.filter((a) => a.status === 'terlambat').length;
    const izinSakit = attendance.filter((a) => a.status === 'izin' || a.status === 'sakit').length;
    const belumPulang = attendance.filter((a) => !a.clockOut && (a.status === 'hadir' || a.status === 'terlambat')).length;
    return { hadir, terlambat, izinSakit, belumPulang };
  }, [attendance]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = attendance.filter((a) => {
      if (statusFilter === 'belum_pulang') {
        if (a.clockOut || a.status === 'izin' || a.status === 'sakit') return false;
      } else if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (dateFilter && a.date !== dateFilter) return false;
      if (!q) return true;
      return a.employeeName.toLowerCase().includes(q) || (a.note || '').toLowerCase().includes(q) || a.date.includes(q);
    });
    list.sort((a, b) => {
      if (sortBy === 'name') return a.employeeName.localeCompare(b.employeeName);
      return `${b.date} ${b.clockIn}`.localeCompare(`${a.date} ${a.clockIn}`);
    });
    return list;
  }, [attendance, statusFilter, dateFilter, search, sortBy]);

  const selected = filtered.find((a) => a.id === selectedId) || null;

  const statusBadge = (s: Attendance['status']) => {
    if (s === 'hadir') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (s === 'terlambat') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (s === 'izin') return 'bg-blue-50 text-[#126AB2] border-blue-200';
    return 'bg-red-50 text-red-600 border-red-200';
  };

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Absensi Karyawan</h2>
        <p className="text-xs text-slate-500 mt-0.5">Pencatatan jam masuk, jam pulang, izin, dan sakit harian staf toko</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Catat Kehadiran"
          addShortcut="F3"
          onAdd={() => {
            setEmployeeId(employees[0]?.id || '');
            setStatus('hadir');
            setNote('');
            setModalOpen(true);
          }}
          canDelete={Boolean(selected && onDelete)}
          onDelete={
            onDelete
              ? () => {
                  if (!selected) return;
                  void onDelete(selected.id);
                  setSelectedId('');
                }
              : undefined
          }
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari nama karyawan / tanggal..."
          filterActive={showFilter || statusFilter !== 'all' || Boolean(dateFilter)}
          onToggleFilter={() => setShowFilter((v) => !v)}
          sortOptions={[
            { key: 'newest', label: 'Terbaru' },
            { key: 'name', label: 'Nama Karyawan (A–Z)' },
          ]}
          sortBy={sortBy}
          onSortChange={(k) => setSortBy(k as typeof sortBy)}
          onExportExcel={() =>
            downloadCsv(
              'absensi-karyawan-rfd-store.csv',
              ['Tanggal', 'Karyawan', 'Jam Masuk', 'Jam Pulang', 'Status', 'Catatan'],
              filtered.map((a) => [a.date, a.employeeName, a.clockIn, a.clockOut || '-', a.status, a.note || '']),
            )
          }
        />

        {/* Icon-Badge KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-slate-100 border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'hadir' ? 'all' : 'hadir')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${statusFilter === 'hadir' ? 'bg-emerald-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Hadir</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums">{formatNumber(stats.hadir)}</div>
              <div className="text-[10px] text-slate-400">tepat waktu</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'terlambat' ? 'all' : 'terlambat')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${statusFilter === 'terlambat' ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Terlambat</div>
              <div className="text-base font-extrabold text-amber-700 tabular-nums">{formatNumber(stats.terlambat)}</div>
              <div className="text-[10px] text-slate-400">catatan telat</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'izin' ? 'all' : 'izin')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${statusFilter === 'izin' || statusFilter === 'sakit' ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <AlertCircle className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Izin / Sakit</div>
              <div className="text-base font-extrabold text-[#126AB2] tabular-nums">{formatNumber(stats.izinSakit)}</div>
              <div className="text-[10px] text-slate-400">tidak hadir</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'belum_pulang' ? 'all' : 'belum_pulang')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${statusFilter === 'belum_pulang' ? 'bg-indigo-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">Belum Pulang</div>
              <div className="text-base font-extrabold text-indigo-700 tabular-nums">{formatNumber(stats.belumPulang)}</div>
              <div className="text-[10px] text-slate-400">sedang bertugas</div>
            </div>
          </button>
        </div>

        {showFilter && (
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600">Status:</span>
            {([
              { key: 'all', label: 'Semua' },
              { key: 'hadir', label: 'Hadir' },
              { key: 'terlambat', label: 'Terlambat' },
              { key: 'izin', label: 'Izin' },
              { key: 'sakit', label: 'Sakit' },
              { key: 'belum_pulang', label: 'Belum Pulang' },
            ] as const).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`h-7 px-2.5 rounded-lg border font-medium ${
                  statusFilter === opt.key ? 'bg-[#EDF5FC] border-[#126AB2] text-[#126AB2] font-semibold' : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                {opt.label}
              </button>
            ))}
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="h-7 px-2 bg-white border border-slate-200 rounded-lg text-xs"
            />
            {(statusFilter !== 'all' || dateFilter || search) && (
              <button
                type="button"
                onClick={() => { setStatusFilter('all'); setDateFilter(''); setSearch(''); }}
                className="ml-auto text-[#126AB2] font-semibold hover:underline"
              >
                Reset Filter
              </button>
            )}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Tanggal</th>
                <th className="px-4 py-2.5">Karyawan</th>
                <th className="px-4 py-2.5">Masuk / Pulang</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Catatan</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-xs text-slate-400">Belum ada data absensi yang cocok.</td></tr>
              ) : (
                filtered.map((a) => (
                  <tr
                    key={a.id}
                    onClick={() => setSelectedId(a.id)}
                    className={`cursor-pointer transition-colors ${selectedId === a.id ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}
                  >
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-700 whitespace-nowrap">{a.date}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{a.employeeName}</td>
                    <td className="px-4 py-2.5 font-mono text-xs tabular-nums whitespace-nowrap">
                      <span className="text-emerald-700 font-semibold">{a.clockIn}</span>
                      <span className="text-slate-400 mx-1">/</span>
                      <span className={a.clockOut ? 'text-slate-700' : 'text-amber-600'}>{a.clockOut || 'Belum'}</span>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusBadge(a.status)}`}>
                        {a.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{a.note || '-'}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {!a.clockOut && (a.status === 'hadir' || a.status === 'terlambat') && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void onSave(
                                {
                                  employeeId: a.employeeId,
                                  employeeName: a.employeeName,
                                  date: a.date,
                                  clockIn: a.clockIn,
                                  clockOut: nowTime(),
                                  status: a.status,
                                  note: a.note || '',
                                },
                                a.id,
                              );
                            }}
                            className="h-7 px-2.5 text-[11px] font-semibold text-[#126AB2] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md"
                          >
                            Absen Pulang
                          </button>
                        )}
                        {onDelete && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void onDelete(a.id);
                            }}
                            className="p-1 text-slate-400 hover:text-red-600"
                            title="Hapus absensi"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Attendance Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const emp = employees.find((x) => x.id === employeeId) || employees[0];
              if (!emp) return;
              setSubmitting(true);
              try {
                await onSave({
                  employeeId: emp.id,
                  employeeName: emp.name,
                  date: todayDateInput(),
                  clockIn: nowTime(),
                  clockOut: '',
                  status,
                  note: clampStr(note, 240),
                });
                setModalOpen(false);
              } finally {
                setSubmitting(false);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Catat Kehadiran Karyawan</h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400 hover:text-slate-600" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Karyawan *</label>
                <select
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
                >
                  {employees.length === 0 && <option value="">Tambahkan karyawan terlebih dulu</option>}
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.name} ({e.role})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Status Kehadiran</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'hadir' | 'izin' | 'sakit' | 'terlambat')}
                  className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
                >
                  <option value="hadir">Hadir</option>
                  <option value="terlambat">Terlambat</option>
                  <option value="izin">Izin</option>
                  <option value="sakit">Sakit</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Catatan (opsional)</label>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="mis. shift pagi, surat dokter"
                  className="w-full h-9 px-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg">
                Batal
              </button>
              <button
                type="submit"
                disabled={employees.length === 0 || submitting}
                className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg disabled:opacity-50"
              >
                Absen Masuk Sekarang
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/* ------------------- Akun Kas & Pos Biaya ------------------- */
export function CashAccountsView({
  accounts,
  onSave,
  onDelete,
}: {
  accounts: CashAccount[];
  onSave: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [showFilterBar, setShowFilterBar] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | 'kas' | 'bank' | 'ewallet' | 'biaya'>('all');
  const [sortBy, setSortBy] = useState<'code' | 'name' | 'balance_desc'>('code');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CashAccount | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<'kas' | 'bank' | 'ewallet' | 'biaya'>('kas');
  const [balance, setBalance] = useState('0');

  const kpis = useMemo(() => {
    const kasTotal = accounts.filter((a) => a.type === 'kas').reduce((s, a) => s + a.balance, 0);
    const bankTotal = accounts.filter((a) => a.type === 'bank').reduce((s, a) => s + a.balance, 0);
    const ewalletTotal = accounts.filter((a) => a.type === 'ewallet').reduce((s, a) => s + a.balance, 0);
    const liquidTotal = kasTotal + bankTotal + ewalletTotal;
    return { liquidTotal, kasTotal, bankTotal, ewalletTotal, totalAkun: accounts.length };
  }, [accounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = accounts.filter((a) => {
      if (typeFilter !== 'all' && a.type !== typeFilter) return false;
      if (!q) return true;
      return a.name.toLowerCase().includes(q) || a.code.toLowerCase().includes(q) || a.type.toLowerCase().includes(q);
    });
    list.sort((a, b) => {
      const pa = pinnedIds.includes(a.id) ? 0 : 1;
      const pb = pinnedIds.includes(b.id) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'balance_desc') return b.balance - a.balance;
      return a.code.localeCompare(b.code);
    });
    return list;
  }, [accounts, search, typeFilter, sortBy, pinnedIds]);

  const selected = filtered.find((a) => a.id === selectedId) || null;
  const isSelectedPinned = selectedId ? pinnedIds.includes(selectedId) : false;

  const openNew = () => {
    setEditing(null);
    setCode(`1-${101 + accounts.length}`);
    setName('');
    setType('kas');
    setBalance('0');
    setModalOpen(true);
  };

  const openEdit = (a: CashAccount) => {
    setEditing(a);
    setCode(a.code);
    setName(a.name);
    setType(a.type);
    setBalance(String(a.balance));
    setModalOpen(true);
  };

  const typeMeta = (t: CashAccount['type']) => {
    if (t === 'kas') return { label: 'Kas Tunai', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    if (t === 'bank') return { label: 'Rekening Bank', cls: 'bg-blue-50 text-[#126AB2] border-blue-200' };
    if (t === 'ewallet') return { label: 'E-Wallet / QRIS', cls: 'bg-purple-50 text-purple-700 border-purple-200' };
    return { label: 'Pos Biaya', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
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
          searchPlaceholder="Cari kode / nama akun kas..."
          filterActive={showFilterBar || typeFilter !== 'all'}
          onToggleFilter={() => setShowFilterBar((v) => !v)}
          sortOptions={[
            { key: 'code', label: 'Kode Akun' },
            { key: 'name', label: 'Nama Akun (A–Z)' },
            { key: 'balance_desc', label: 'Saldo Tertinggi' },
          ]}
          sortBy={sortBy}
          onSortChange={(k) => setSortBy(k as typeof sortBy)}
          onExportExcel={() =>
            downloadCsv(
              'data-kas-rfd-store.csv',
              ['Kode', 'Nama Akun', 'Jenis', 'Saldo'],
              filtered.map((a) => [a.code, a.name, typeMeta(a.type).label, a.balance]),
            )
          }
        />

        {/* Icon-Badge KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-x divide-y sm:divide-y-0 divide-slate-100 border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className="p-3.5 flex items-center gap-3 text-left hover:bg-slate-50/70 transition-colors"
          >
            <div className="w-9 h-9 rounded-full bg-blue-50 text-[#126AB2] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Kas &amp; Bank</div>
              <div className="text-base font-extrabold text-slate-900 tabular-nums leading-tight truncate">{formatRupiah(kpis.liquidTotal)}</div>
              <div className="text-[10px] text-slate-400">likuid tersedia</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter(typeFilter === 'kas' ? 'all' : 'kas')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${typeFilter === 'kas' ? 'bg-emerald-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Banknote className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Kas Tunai</div>
              <div className="text-base font-extrabold text-emerald-700 tabular-nums leading-tight truncate">{formatRupiah(kpis.kasTotal)}</div>
              <div className="text-[10px] text-slate-400">{accounts.filter((a) => a.type === 'kas').length} akun</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter(typeFilter === 'bank' ? 'all' : 'bank')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${typeFilter === 'bank' ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Rekening Bank</div>
              <div className="text-base font-extrabold text-indigo-700 tabular-nums leading-tight truncate">{formatRupiah(kpis.bankTotal)}</div>
              <div className="text-[10px] text-slate-400">{accounts.filter((a) => a.type === 'bank').length} rekening</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter(typeFilter === 'ewallet' ? 'all' : 'ewallet')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${typeFilter === 'ewallet' ? 'bg-purple-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">E-Wallet / QRIS</div>
              <div className="text-base font-extrabold text-purple-700 tabular-nums leading-tight truncate">{formatRupiah(kpis.ewalletTotal)}</div>
              <div className="text-[10px] text-slate-400">{accounts.filter((a) => a.type === 'ewallet').length} dompet</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter(typeFilter === 'biaya' ? 'all' : 'biaya')}
            className={`p-3.5 flex items-center gap-3 text-left transition-colors ${typeFilter === 'biaya' ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}`}
          >
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500">Total Akun</div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums leading-tight">{formatNumber(kpis.totalAkun)}</div>
              <div className="text-[10px] text-slate-400">{accounts.filter((a) => a.type === 'biaya').length} pos biaya</div>
            </div>
          </button>
        </div>

        {/* Optional Filter Bar */}
        {showFilterBar && (
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600">Jenis Akun:</span>
            {([
              { key: 'all', label: 'Semua' },
              { key: 'kas', label: 'Kas Tunai' },
              { key: 'bank', label: 'Rekening Bank' },
              { key: 'ewallet', label: 'E-Wallet / QRIS' },
              { key: 'biaya', label: 'Pos Biaya' },
            ] as const).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTypeFilter(opt.key)}
                className={`h-7 px-2.5 rounded-lg border font-medium transition-colors ${
                  typeFilter === opt.key ? 'bg-[#EDF5FC] border-[#126AB2] text-[#126AB2] font-semibold' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => { setTypeFilter('all'); setSearch(''); }}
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
                <th className="px-4 py-2.5">Nama Akun</th>
                <th className="px-4 py-2.5">Jenis</th>
                <th className="px-4 py-2.5 text-right">Saldo</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-xs text-slate-500">Belum ada akun kas yang cocok.</td>
                </tr>
              ) : (
                filtered.map((a) => {
                  const meta = typeMeta(a.type);
                  const isPinned = pinnedIds.includes(a.id);
                  return (
                    <tr
                      key={a.id}
                      onClick={() => setSelectedId(a.id)}
                      className={`cursor-pointer transition-colors ${selectedId === a.id ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'}`}
                    >
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-700 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          {isPinned && <Pin className="w-3 h-3 text-[#126AB2] shrink-0" />}
                          {a.code}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{a.name}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-0.5 text-[10.5px] font-semibold rounded-full border ${meta.cls}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className={`px-4 py-2.5 text-right font-mono tabular-nums font-bold whitespace-nowrap ${a.balance < 0 ? 'text-red-600' : 'text-slate-900'}`}>
                        {formatRupiah(a.balance)}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); openEdit(a); }}
                            className="p-1.5 text-slate-400 hover:text-[#126AB2]"
                            title="Edit akun"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); void onDelete(a.id); }}
                            className="p-1.5 text-slate-400 hover:text-red-600"
                            title="Hapus akun"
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!name.trim()) return;
              await onSave(
                {
                  code: clampStr(code || `1-${101 + accounts.length}`, 30),
                  name: clampStr(name, 100),
                  type,
                  balance: Number(balance) || 0,
                },
                editing?.id,
              );
              setModalOpen(false);
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{editing ? 'Edit Akun Kas' : 'Tambah Akun Kas'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-400 hover:text-slate-600" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Kode Akun *</label>
                  <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="1-101" className="w-full h-8 px-2.5 font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]" />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Jenis Akun</label>
                  <select value={type} onChange={(e) => setType(e.target.value as 'kas' | 'bank' | 'ewallet' | 'biaya')} className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]">
                    <option value="kas">Kas Tunai</option>
                    <option value="bank">Rekening Bank</option>
                    <option value="ewallet">E-Wallet / QRIS</option>
                    <option value="biaya">Pos Biaya Operasional</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Nama Akun *</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="mis. Kas Laci / Bank Mandiri" className="w-full h-8 px-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]" />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">{editing ? 'Saldo Saat Ini' : 'Saldo Awal'}</label>
                <input type="number" value={balance} onChange={(e) => setBalance(e.target.value)} className="w-full h-8 px-2.5 font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]" />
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
