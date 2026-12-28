import {
  Calendar,
  Compass,
  HelpCircle,
  List,
  MapPin,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  ScanFace,
  Settings2,
  Trash2,
  History,
  FileText,
  X,
  Clock,
  CheckCircle2,
  LayoutGrid,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useMemo, useState } from 'react';
import { clampStr, downloadCsv, formatNumber, todayDateInput } from '../lib/format';
import type { Attendance, Branch, Employee, ModuleKey, ModuleRecord } from '../types';

type ExtStatus = 'bekerja' | 'istirahat' | 'pulang' | 'telat' | 'belum_absen' | 'izin' | 'sakit' | 'cuti' | 'alfa';

interface AttendanceMeta {
  extStatus?: 'istirahat' | 'cuti' | 'alfa';
  breakAt?: string;
  shiftName?: string;
  noteText?: string;
}

interface ShiftSettings {
  shiftName: string;
  startTime: string;
  endTime: string;
  lateToleranceMin: number;
}

const DEFAULT_SHIFT: ShiftSettings = {
  shiftName: 'Shift Pagi',
  startTime: '08:00',
  endTime: '17:00',
  lateToleranceMin: 15,
};

function parseMeta(raw?: string): AttendanceMeta {
  if (!raw) return {};
  if (raw.startsWith('META:')) {
    try {
      return JSON.parse(raw.slice(5)) as AttendanceMeta;
    } catch {
      return { noteText: raw };
    }
  }
  return { noteText: raw };
}

function encodeMeta(meta: AttendanceMeta): string {
  const hasExt = Boolean(meta.extStatus || meta.breakAt || meta.shiftName);
  if (!hasExt) return clampStr(meta.noteText || '', 240);
  const str = `META:${JSON.stringify(meta)}`;
  if (str.length <= 240) return str;
  return `META:${JSON.stringify({ extStatus: meta.extStatus, breakAt: meta.breakAt, shiftName: meta.shiftName, noteText: clampStr(meta.noteText || '', 100) })}`;
}

function resolveDisplayStatus(rec?: Attendance): ExtStatus {
  if (!rec) return 'belum_absen';
  const meta = parseMeta(rec.note);
  if (meta.extStatus === 'cuti') return 'cuti';
  if (meta.extStatus === 'alfa') return 'alfa';
  if (rec.status === 'izin') return 'izin';
  if (rec.status === 'sakit') return 'sakit';
  if (rec.clockOut) return 'pulang';
  if (meta.extStatus === 'istirahat') return 'istirahat';
  if (rec.status === 'terlambat') return 'telat';
  return 'bekerja';
}

function calcWorkDuration(clockIn?: string, clockOut?: string): string {
  if (!clockIn || clockIn === '-' || !clockOut) return '—';
  const parseMin = (t: string) => {
    const m = t.match(/(\d{1,2})[:.](\d{2})/);
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  };
  const a = parseMin(clockIn);
  const b = parseMin(clockOut);
  if (a === null || b === null || b < a) return '—';
  const diff = b - a;
  const h = Math.floor(diff / 60);
  const min = diff % 60;
  return h > 0 ? `${h}j ${min}m` : `${min}m`;
}

const STATUS_STYLE: Record<ExtStatus, { label: string; pill: string; badge: string }> = {
  bekerja: { label: 'Bekerja', pill: 'bg-emerald-100 text-emerald-800 border-emerald-200', badge: 'bg-emerald-100 text-emerald-700' },
  istirahat: { label: 'Istirahat', pill: 'bg-amber-100 text-amber-800 border-amber-200', badge: 'bg-amber-100 text-amber-700' },
  pulang: { label: 'Pulang', pill: 'bg-blue-100 text-[#126AB2] border-blue-200', badge: 'bg-blue-100 text-[#126AB2]' },
  telat: { label: 'Telat', pill: 'bg-rose-100 text-rose-700 border-rose-200', badge: 'bg-rose-100 text-rose-700' },
  belum_absen: { label: 'Belum absen', pill: 'bg-slate-200/80 text-slate-700 border-slate-300', badge: 'bg-slate-200/80 text-slate-600' },
  izin: { label: 'Izin', pill: 'bg-purple-100 text-purple-700 border-purple-200', badge: 'bg-purple-100 text-purple-700' },
  sakit: { label: 'Sakit', pill: 'bg-violet-100 text-violet-700 border-violet-200', badge: 'bg-violet-100 text-violet-700' },
  cuti: { label: 'Cuti', pill: 'bg-indigo-100 text-indigo-700 border-indigo-200', badge: 'bg-indigo-100 text-indigo-700' },
  alfa: { label: 'Alfa', pill: 'bg-red-100 text-red-700 border-red-200', badge: 'bg-red-100 text-red-700' },
};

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

export function AttendanceProView({
  employees,
  attendance,
  branches,
  records,
  onSave,
  onDelete,
  onSaveModule,
  onRefresh,
  storeName = 'RFD Store',
}: {
  employees: Employee[];
  attendance: Attendance[];
  branches: Branch[];
  records: ModuleRecord[];
  onSave: (payload: Record<string, unknown>, id?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onSaveModule?: SaveModFn;
  onRefresh?: () => Promise<void>;
  storeName?: string;
}) {
  const [tab, setTab] = useState<'hari_ini' | 'peta' | 'kunjungan' | 'riwayat' | 'wajah' | 'izin' | 'pengaturan'>('hari_ini');
  const [date, setDate] = useState(todayDateInput());
  const [statusFilter, setStatusFilter] = useState<ExtStatus | 'all'>('all');
  const [helpOpen, setHelpOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [detailEmp, setDetailEmp] = useState<{ emp: Employee; rec?: Attendance } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Shift settings loaded from moduleRecords
  const shiftSettingRec = useMemo(
    () => records.find((r) => r.module === 'app_settings' && r.code === 'ABSENSI_SETTINGS'),
    [records],
  );
  const savedShift = useMemo<ShiftSettings>(() => {
    if (!shiftSettingRec?.payloadJson) return DEFAULT_SHIFT;
    try {
      return { ...DEFAULT_SHIFT, ...(JSON.parse(shiftSettingRec.payloadJson) as Partial<ShiftSettings>) };
    } catch {
      return DEFAULT_SHIFT;
    }
  }, [shiftSettingRec]);

  const [shiftDraft, setShiftDraft] = useState<ShiftSettings>(savedShift);

  // Manual attendance form state
  const [formEmpId, setFormEmpId] = useState('');
  const [formRecId, setFormRecId] = useState<string | undefined>(undefined);
  const [formStatus, setFormStatus] = useState<ExtStatus>('bekerja');
  const [formClockIn, setFormClockIn] = useState('08:00');
  const [formBreakAt, setFormBreakAt] = useState('');
  const [formClockOut, setFormClockOut] = useState('');
  const [formNote, setFormNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Visit log form (for Kunjungan tab)
  const visitRecords = useMemo(() => records.filter((r) => r.module === 'lainnya' && r.code.startsWith('KNJ-')), [records]);
  const [visitEmp, setVisitEmp] = useState(employees[0]?.name || '');
  const [visitTarget, setVisitTarget] = useState('');
  const [visitNote, setVisitNote] = useState('');

  const nowTime = () =>
    new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':');

  // Compute daily rows combining all employees + attendance records for selected date
  const dailyRows = useMemo(() => {
    const dayRecords = attendance.filter((a) => a.date === date);
    return employees.map((emp) => {
      const rec = dayRecords.find((a) => a.employeeId === emp.id);
      const disp = resolveDisplayStatus(rec);
      const meta = parseMeta(rec?.note);
      return { emp, rec, status: disp, meta };
    });
  }, [employees, attendance, date]);

  // Status counts for pill strip
  const counts = useMemo(() => {
    const map: Record<ExtStatus, number> = {
      bekerja: 0,
      istirahat: 0,
      pulang: 0,
      telat: 0,
      belum_absen: 0,
      izin: 0,
      sakit: 0,
      cuti: 0,
      alfa: 0,
    };
    dailyRows.forEach((r) => {
      map[r.status] += 1;
    });
    return map;
  }, [dailyRows]);

  // Discipline score per employee for current month (honest computed metric)
  const monthPrefix = date.slice(0, 7);
  const disciplineScores = useMemo(() => {
    const items = employees.map((emp) => {
      const recs = attendance.filter((a) => a.employeeId === emp.id && a.date.startsWith(monthPrefix));
      if (recs.length === 0) return { emp, score: 0, total: 0 };
      let pts = 0;
      recs.forEach((r) => {
        const st = resolveDisplayStatus(r);
        if (st === 'bekerja' || st === 'istirahat' || st === 'pulang') pts += 100;
        else if (st === 'telat') pts += 75;
        else if (st === 'izin' || st === 'sakit' || st === 'cuti') pts += 85;
        else if (st === 'alfa') pts += 0;
      });
      return { emp, score: Math.round(pts / recs.length), total: recs.length };
    });
    const avg = items.length > 0 ? Math.round(items.reduce((a, b) => a + b.score, 0) / items.length) : 0;
    const below70 = items.filter((i) => i.score < 70);
    return { items, avg, below70 };
  }, [employees, attendance, monthPrefix]);

  const filteredRows = useMemo(() => {
    if (statusFilter === 'all') return dailyRows;
    return dailyRows.filter((r) => r.status === statusFilter);
  }, [dailyRows, statusFilter]);

  const openManualModal = (emp?: Employee, rec?: Attendance) => {
    const targetEmp = emp || employees[0];
    setFormEmpId(targetEmp?.id || '');
    setFormRecId(rec?.id);
    if (rec) {
      const meta = parseMeta(rec.note);
      setFormStatus(resolveDisplayStatus(rec));
      setFormClockIn(rec.clockIn === '-' ? '' : rec.clockIn);
      setFormBreakAt(meta.breakAt || '');
      setFormClockOut(rec.clockOut || '');
      setFormNote(meta.noteText || '');
    } else {
      setFormStatus('bekerja');
      setFormClockIn(nowTime());
      setFormBreakAt('');
      setFormClockOut('');
      setFormNote('');
    }
    setManualOpen(true);
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === formEmpId) || employees[0];
    if (!emp) return;
    setSubmitting(true);
    try {
      let dbStatus: Attendance['status'] = 'hadir';
      let extStatus: AttendanceMeta['extStatus'];
      if (formStatus === 'telat') dbStatus = 'terlambat';
      else if (formStatus === 'izin') dbStatus = 'izin';
      else if (formStatus === 'sakit') dbStatus = 'sakit';
      else if (formStatus === 'istirahat') { dbStatus = 'hadir'; extStatus = 'istirahat'; }
      else if (formStatus === 'cuti') { dbStatus = 'izin'; extStatus = 'cuti'; }
      else if (formStatus === 'alfa') { dbStatus = 'izin'; extStatus = 'alfa'; }

      const isAbsent = formStatus === 'izin' || formStatus === 'sakit' || formStatus === 'cuti' || formStatus === 'alfa';
      await onSave(
        {
          employeeId: emp.id,
          employeeName: emp.name,
          date,
          clockIn: isAbsent ? '-' : formClockIn || nowTime(),
          clockOut: isAbsent ? '' : formClockOut,
          status: dbStatus,
          note: encodeMeta({
            extStatus,
            breakAt: formBreakAt || undefined,
            shiftName: savedShift.shiftName,
            noteText: formNote.trim() || undefined,
          }),
        },
        formRecId,
      );
      setManualOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const pills: ExtStatus[] = ['bekerja', 'istirahat', 'pulang', 'telat', 'belum_absen', 'izin', 'sakit', 'cuti', 'alfa'];

  return (
    <div className="space-y-4">
      {/* Header matching screenshot */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">Absensi Karyawan</h1>
            <button
              type="button"
              onClick={() => setHelpOpen((v) => !v)}
              className="text-slate-400 hover:text-[#126AB2]"
              title="Info absensi"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Masuk, istirahat, pulang &amp; posisi karyawan lapangan — tercatat otomatis dari kios QR, kartu, GPS &amp; HP
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="h-9 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5"
          >
            <Compass className="w-3.5 h-3.5" /> Pemandu
          </button>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="h-9 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5"
          >
            <QrCode className="w-3.5 h-3.5" /> Kios QR
          </button>
          <button
            type="button"
            onClick={() => openManualModal()}
            disabled={employees.length === 0}
            className="h-9 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Pencil className="w-3.5 h-3.5" /> Manual
          </button>
          <button
            type="button"
            onClick={async () => {
              if (!onRefresh) return;
              setRefreshing(true);
              try { await onRefresh(); } finally { setRefreshing(false); }
            }}
            className="h-9 w-9 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center justify-center text-slate-600"
            title="Segarkan data"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {helpOpen && (
        <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-4 py-3 text-xs text-slate-700 flex items-start justify-between gap-3">
          <div>
            <strong>Rumus Skor Disiplin:</strong> Hadir/Pulang = 100, Izin/Sakit/Cuti = 85, Telat = 75, Alfa = 0. Rata-rata dihitung dari catatan absensi bulan berjalan ({monthPrefix}). Gunakan tombol <strong>Manual</strong> untuk mencatat atau mengoreksi kehadiran karyawan.
          </div>
          <button type="button" onClick={() => setHelpOpen(false)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Underline Tabs matching screenshot */}
      <div className="border-b border-slate-200 flex items-center gap-1 overflow-x-auto">
        {([
          { k: 'hari_ini', l: 'Hari Ini', icon: LayoutGrid },
          { k: 'peta', l: 'Peta Lapangan', icon: MapPin },
          { k: 'kunjungan', l: 'Kunjungan', icon: Compass },
          { k: 'riwayat', l: 'Riwayat', icon: History },
          { k: 'wajah', l: 'Tinjau Wajah', icon: ScanFace },
          { k: 'izin', l: 'Izin & Cuti', icon: FileText },
          { k: 'pengaturan', l: 'Pengaturan', icon: Settings2 },
        ] as const).map((t) => {
          const Icon = t.icon;
          const active = tab === t.k;
          return (
            <button
              key={t.k}
              type="button"
              onClick={() => setTab(t.k)}
              className={`px-3.5 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 border-b-2 whitespace-nowrap transition-colors ${
                active ? 'border-[#126AB2] text-[#126AB2]' : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.l}
            </button>
          );
        })}
      </div>

      {/* HARI INI */}
      {tab === 'hari_ini' && (
        <div className="space-y-4">
          {/* 2 Compact Summary Cards */}
          <div className="flex flex-wrap gap-3">
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-3.5 min-w-[260px]">
              <div className="text-2xl font-extrabold text-red-600 tabular-nums">{disciplineScores.avg}</div>
              <div className="text-[11px] leading-snug">
                <div className="text-slate-400">Rata-rata skor disiplin</div>
                <div className="font-bold text-slate-900">{employees.length} karyawan</div>
                <div className="text-slate-400">bulan ini · arahkan untuk rumus</div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center gap-3.5 min-w-[260px]">
              <div className="text-2xl font-extrabold text-red-600 tabular-nums">{disciplineScores.below70.length}</div>
              <div className="text-[11px] leading-snug">
                <div className="text-slate-400">Skor di bawah 70</div>
                <div className="font-bold text-slate-900 truncate max-w-[240px]">
                  {disciplineScores.below70.length > 0 ? disciplineScores.below70.map((x) => x.emp.name).join(', ') : 'Tidak ada'}
                </div>
                <div className="text-slate-400">perlu pembinaan</div>
              </div>
            </div>
          </div>

          {/* Date Picker + Colored Status Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex items-center">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-8 px-3 text-xs font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
              />
            </div>

            {pills.map((st) => {
              const meta = STATUS_STYLE[st];
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(active ? 'all' : st)}
                  className={`h-8 px-3 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5 transition-all ${meta.pill} ${
                    active ? 'ring-2 ring-[#126AB2]/40' : 'hover:opacity-90'
                  }`}
                >
                  <span>{meta.label}</span>
                  <span className="font-extrabold tabular-nums">{counts[st]}</span>
                </button>
              );
            })}
            {statusFilter !== 'all' && (
              <button type="button" onClick={() => setStatusFilter('all')} className="text-xs font-semibold text-[#126AB2] hover:underline ml-1">
                Reset
              </button>
            )}
          </div>

          {/* Main Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500 tracking-wide">
                  <tr>
                    <th className="px-4 py-3">Karyawan</th>
                    <th className="px-4 py-3">Jadwal</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Masuk</th>
                    <th className="px-4 py-3">Istirahat</th>
                    <th className="px-4 py-3">Pulang</th>
                    <th className="px-4 py-3">Kerja</th>
                    <th className="px-4 py-3">Catatan</th>
                    <th className="px-4 py-3 text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                        {employees.length === 0 ? 'Tambahkan karyawan terlebih dulu di menu Master / Pengaturan.' : 'Tidak ada karyawan dengan status ini.'}
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map(({ emp, rec, status, meta }) => {
                      const st = STATUS_STYLE[status];
                      const branch = branches.find((b) => b.id === emp.branchId);
                      return (
                        <tr key={emp.id} className="hover:bg-blue-50/30 transition-colors">
                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-900">{emp.name}</div>
                            <div className="text-[11px] text-slate-400">{emp.role}{branch ? ` · ${branch.code}` : ''}</div>
                          </td>
                          <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                            {meta.shiftName || savedShift.shiftName} {savedShift.startTime}–{savedShift.endTime}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${st.badge}`}>
                              {st.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700 tabular-nums">{rec?.clockIn || '—'}</td>
                          <td className="px-4 py-3 font-mono text-slate-700 tabular-nums">{meta.breakAt || '—'}</td>
                          <td className="px-4 py-3 font-mono text-slate-700 tabular-nums">{rec?.clockOut || '—'}</td>
                          <td className="px-4 py-3 font-mono text-slate-700 tabular-nums">{calcWorkDuration(rec?.clockIn, rec?.clockOut)}</td>
                          <td className="px-4 py-3 text-slate-500 max-w-[180px] truncate">{meta.noteText || ''}</td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDetailEmp({ emp, rec })}
                                className="p-1.5 text-slate-400 hover:text-[#126AB2]"
                                title="Lihat detail"
                              >
                                <List className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openManualModal(emp, rec)}
                                className="p-1.5 text-slate-400 hover:text-[#126AB2]"
                                title="Catat / ubah absensi"
                              >
                                <Pencil className="w-3.5 h-3.5" />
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
        </div>
      )}

      {/* PETA LAPANGAN */}
      {tab === 'peta' && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
          <MapPin className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-slate-800">Peta Lapangan Belum Diaktifkan</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Pelacakan lokasi GPS karyawan lapangan memerlukan integrasi Google Maps &amp; izin lokasi pada perangkat karyawan. Data kunjungan manual dapat dicatat di tab <strong>Kunjungan</strong>.
          </p>
        </div>
      )}

      {/* KUNJUNGAN */}
      {tab === 'kunjungan' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          {onSaveModule && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!visitTarget.trim()) return;
                await onSaveModule({
                  module: 'lainnya',
                  code: `KNJ-${Date.now().toString().slice(-6)}`,
                  title: clampStr(visitTarget, 160),
                  partnerName: visitEmp || employees[0]?.name || 'Karyawan',
                  status: 'selesai',
                  amount: 0,
                  date: new Date().toISOString(),
                  note: clampStr(visitNote, 300),
                });
                setVisitTarget('');
                setVisitNote('');
              }}
              className="p-4 border-b border-slate-200 bg-slate-50/60 flex flex-wrap gap-2 items-end text-xs"
            >
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Karyawan</label>
                <select value={visitEmp} onChange={(e) => setVisitEmp(e.target.value)} className="h-8 px-2.5 bg-white border border-slate-200 rounded-lg">
                  {employees.map((e) => <option key={e.id} value={e.name}>{e.name}</option>)}
                </select>
              </div>
              <div className="flex-1 min-w-[180px]">
                <label className="block font-semibold text-slate-600 mb-1">Lokasi / Pelanggan Kunjungan</label>
                <input required value={visitTarget} onChange={(e) => setVisitTarget(e.target.value)} placeholder="mis. Toko Berkah Jaya" className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded-lg" />
              </div>
              <div className="flex-1 min-w-[160px]">
                <label className="block font-semibold text-slate-600 mb-1">Catatan</label>
                <input value={visitNote} onChange={(e) => setVisitNote(e.target.value)} placeholder="Hasil kunjungan" className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded-lg" />
              </div>
              <button type="submit" className="h-8 px-3.5 bg-[#126AB2] text-white font-semibold rounded-lg inline-flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Catat Kunjungan
              </button>
            </form>
          )}
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Tanggal</th>
                <th className="px-4 py-2.5">Karyawan</th>
                <th className="px-4 py-2.5">Tujuan Kunjungan</th>
                <th className="px-4 py-2.5">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visitRecords.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono text-slate-500">{v.date.slice(0, 10)}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{v.partnerName}</td>
                  <td className="px-4 py-2.5 font-medium text-[#126AB2]">{v.title}</td>
                  <td className="px-4 py-2.5 text-slate-500">{v.note || '—'}</td>
                </tr>
              ))}
              {visitRecords.length === 0 && (
                <tr><td colSpan={4} className="px-4 py-12 text-center text-slate-400">Belum ada catatan kunjungan lapangan.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* RIWAYAT */}
      {tab === 'riwayat' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/60">
            <div className="text-xs font-bold text-slate-700">Seluruh Riwayat Absensi ({attendance.length})</div>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'riwayat-absensi-rfd.csv',
                  ['Tanggal', 'Karyawan', 'Status', 'Masuk', 'Pulang', 'Catatan'],
                  attendance.map((a) => [a.date, a.employeeName, STATUS_STYLE[resolveDisplayStatus(a)].label, a.clockIn, a.clockOut || '-', parseMeta(a.note).noteText || '']),
                )
              }
              className="h-8 px-3 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              Export CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Tanggal</th>
                  <th className="px-4 py-2.5">Karyawan</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Masuk</th>
                  <th className="px-4 py-2.5">Pulang</th>
                  <th className="px-4 py-2.5">Kerja</th>
                  <th className="px-4 py-2.5">Catatan</th>
                  {onDelete && <th className="px-4 py-2.5 text-right">Hapus</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attendance.map((a) => {
                  const st = STATUS_STYLE[resolveDisplayStatus(a)];
                  return (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono">{a.date}</td>
                      <td className="px-4 py-2.5 font-semibold">{a.employeeName}</td>
                      <td className="px-4 py-2.5"><span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${st.badge}`}>{st.label}</span></td>
                      <td className="px-4 py-2.5 font-mono">{a.clockIn}</td>
                      <td className="px-4 py-2.5 font-mono">{a.clockOut || '—'}</td>
                      <td className="px-4 py-2.5 font-mono">{calcWorkDuration(a.clockIn, a.clockOut)}</td>
                      <td className="px-4 py-2.5 text-slate-500">{parseMeta(a.note).noteText || '—'}</td>
                      {onDelete && (
                        <td className="px-4 py-2.5 text-right">
                          <button type="button" onClick={() => void onDelete(a.id)} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                        </td>
                      )}
                    </tr>
                  );
                })}
                {attendance.length === 0 && <tr><td colSpan={onDelete ? 8 : 7} className="px-4 py-12 text-center text-slate-400">Belum ada riwayat absensi.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TINJAU WAJAH */}
      {tab === 'wajah' && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
          <ScanFace className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-slate-800">Tinjau Foto Wajah Absensi</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Belum ada foto selfie absensi yang dikirim. Fitur verifikasi wajah aktif ketika karyawan melakukan check-in melalui aplikasi HP atau kios kamera.
          </p>
        </div>
      )}

      {/* IZIN & CUTI */}
      {tab === 'izin' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
            <div className="text-xs font-bold text-slate-700">Daftar Izin, Sakit, Cuti &amp; Alfa</div>
            <button
              type="button"
              onClick={() => {
                setFormEmpId(employees[0]?.id || '');
                setFormRecId(undefined);
                setFormStatus('izin');
                setFormClockIn('-');
                setFormClockOut('');
                setFormBreakAt('');
                setFormNote('');
                setManualOpen(true);
              }}
              className="h-8 px-3 text-xs font-semibold text-white bg-[#126AB2] rounded-lg inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Catat Izin / Cuti
            </button>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10.5px] uppercase font-bold text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Tanggal</th>
                <th className="px-4 py-2.5">Karyawan</th>
                <th className="px-4 py-2.5">Jenis</th>
                <th className="px-4 py-2.5">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attendance
                .filter((a) => ['izin', 'sakit', 'cuti', 'alfa'].includes(resolveDisplayStatus(a)))
                .map((a) => {
                  const st = STATUS_STYLE[resolveDisplayStatus(a)];
                  return (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono">{a.date}</td>
                      <td className="px-4 py-2.5 font-semibold">{a.employeeName}</td>
                      <td className="px-4 py-2.5"><span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${st.badge}`}>{st.label}</span></td>
                      <td className="px-4 py-2.5 text-slate-500">{parseMeta(a.note).noteText || '—'}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {/* PENGATURAN */}
      {tab === 'pengaturan' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!onSaveModule) return;
            await onSaveModule(
              {
                module: 'app_settings',
                code: 'ABSENSI_SETTINGS',
                title: 'Pengaturan Shift Absensi',
                status: 'aktif',
                amount: shiftDraft.lateToleranceMin,
                date: todayDateInput(),
                payloadJson: JSON.stringify(shiftDraft),
              },
              shiftSettingRec?.id,
            );
          }}
          className="bg-white border border-slate-200 rounded-xl p-5 max-w-lg space-y-3 text-xs"
        >
          <div className="font-bold text-sm text-slate-900">Jadwal Shift Default</div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Nama Shift</label>
            <input value={shiftDraft.shiftName} onChange={(e) => setShiftDraft((p) => ({ ...p, shiftName: e.target.value }))} className="w-full h-9 px-3 border border-slate-200 rounded-lg" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Jam Masuk</label>
              <input type="time" value={shiftDraft.startTime} onChange={(e) => setShiftDraft((p) => ({ ...p, startTime: e.target.value }))} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Jam Pulang</label>
              <input type="time" value={shiftDraft.endTime} onChange={(e) => setShiftDraft((p) => ({ ...p, endTime: e.target.value }))} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Toleransi Telat (mnt)</label>
              <input type="number" min="0" value={shiftDraft.lateToleranceMin} onChange={(e) => setShiftDraft((p) => ({ ...p, lateToleranceMin: Number(e.target.value) || 0 }))} className="w-full h-9 px-2.5 border border-slate-200 rounded-lg font-mono" />
            </div>
          </div>
          <button type="submit" className="h-9 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-semibold rounded-lg">
            Simpan Pengaturan Shift
          </button>
        </form>
      )}

      {/* KIOS QR MODAL */}
      {qrOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 text-center space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-slate-900">Kios QR Absensi</div>
              <button type="button" onClick={() => setQrOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-4 bg-white border-2 border-slate-100 rounded-xl inline-block">
              <QRCodeSVG value={`RFD-ABSEN|${storeName}|${date}|${savedShift.shiftName}`} size={200} />
            </div>
            <div className="text-xs text-slate-600">
              <div className="font-bold text-slate-900">{storeName}</div>
              <div>{savedShift.shiftName} · {savedShift.startTime}–{savedShift.endTime}</div>
              <div className="text-slate-400 mt-1 font-mono">{date}</div>
            </div>
            <button type="button" onClick={() => { setQrOpen(false); openManualModal(); }} className="w-full h-9 bg-[#126AB2] text-white text-xs font-semibold rounded-lg">
              Catat Absensi Manual
            </button>
          </div>
        </div>
      )}

      {/* PEMANDU MODAL */}
      {guideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-3 text-xs shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Pemandu Absensi Karyawan</h3>
              <button type="button" onClick={() => setGuideOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <ul className="space-y-2 text-slate-600 list-disc pl-4">
              <li>Klik tombol <strong>Manual</strong> atau ikon pensil di baris karyawan untuk mencatat masuk, istirahat, pulang, izin, sakit, cuti, atau alfa.</li>
              <li>Klik pill status berwarna untuk menyaring karyawan dengan status tertentu.</li>
              <li>Data absensi di bulan berjalan otomatis dihitung ke dalam menu <strong>Gaji Karyawan</strong>.</li>
              <li>Atur jam shift dan toleransi telat pada tab <strong>Pengaturan</strong>.</li>
            </ul>
          </div>
        </div>
      )}

      {/* DETAIL DRAWER / MODAL */}
      {detailEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 space-y-3 text-xs shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{detailEmp.emp.name}</h3>
                <div className="text-[11px] text-slate-400">{detailEmp.emp.role} · {date}</div>
              </div>
              <button type="button" onClick={() => setDetailEmp(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            {detailEmp.rec ? (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
                <div className="flex justify-between"><span className="text-slate-500">Status</span><span className="font-bold">{STATUS_STYLE[resolveDisplayStatus(detailEmp.rec)].label}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Masuk</span><span className="font-mono font-semibold">{detailEmp.rec.clockIn}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Istirahat</span><span className="font-mono font-semibold">{parseMeta(detailEmp.rec.note).breakAt || '—'}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Pulang</span><span className="font-mono font-semibold">{detailEmp.rec.clockOut || '—'}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Lama Kerja</span><span className="font-mono font-semibold">{calcWorkDuration(detailEmp.rec.clockIn, detailEmp.rec.clockOut)}</span></div>
                <div className="pt-1 border-t border-slate-200 text-slate-600">{parseMeta(detailEmp.rec.note).noteText || 'Tidak ada catatan'}</div>
              </div>
            ) : (
              <div className="p-4 text-center text-slate-400 bg-slate-50 rounded-lg">Belum ada absensi pada tanggal ini.</div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDetailEmp(null)} className="h-8 px-3 border border-slate-200 rounded-lg">Tutup</button>
              <button
                type="button"
                onClick={() => {
                  const target = detailEmp;
                  setDetailEmp(null);
                  openManualModal(target.emp, target.rec);
                }}
                className="h-8 px-3 bg-[#126AB2] text-white font-semibold rounded-lg"
              >
                Edit / Catat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MANUAL ATTENDANCE MODAL */}
      {manualOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSaveManual} className="bg-white rounded-xl max-w-md w-full overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#126AB2]" /> Catat Absensi Manual
              </h3>
              <button type="button" onClick={() => setManualOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Karyawan</label>
                <select value={formEmpId} onChange={(e) => setFormEmpId(e.target.value)} className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg">
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.role})</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Status</label>
                <select value={formStatus} onChange={(e) => setFormStatus(e.target.value as ExtStatus)} className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg">
                  <option value="bekerja">Bekerja / Hadir</option>
                  <option value="istirahat">Istirahat</option>
                  <option value="pulang">Pulang</option>
                  <option value="telat">Telat</option>
                  <option value="izin">Izin</option>
                  <option value="sakit">Sakit</option>
                  <option value="cuti">Cuti</option>
                  <option value="alfa">Alfa</option>
                </select>
              </div>
              {!['izin', 'sakit', 'cuti', 'alfa'].includes(formStatus) && (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Masuk</label>
                    <input type="time" value={formClockIn} onChange={(e) => setFormClockIn(e.target.value)} className="w-full h-9 px-2 border border-slate-200 rounded-lg font-mono" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Istirahat</label>
                    <input type="time" value={formBreakAt} onChange={(e) => setFormBreakAt(e.target.value)} className="w-full h-9 px-2 border border-slate-200 rounded-lg font-mono" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Pulang</label>
                    <input type="time" value={formClockOut} onChange={(e) => setFormClockOut(e.target.value)} className="w-full h-9 px-2 border border-slate-200 rounded-lg font-mono" />
                  </div>
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Catatan</label>
                <input value={formNote} onChange={(e) => setFormNote(e.target.value)} placeholder="mis. lembur, surat dokter, dll." className="w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setManualOpen(false)} className="h-8 px-3.5 text-xs border border-slate-200 bg-white rounded-lg">Batal</button>
              <button type="submit" disabled={submitting} className="h-8 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg inline-flex items-center gap-1 disabled:opacity-50">
                <CheckCircle2 className="w-3.5 h-3.5" /> Simpan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
