import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  FolderCog,
  Landmark,
  Lock,
  Plus,
  Printer,
  Save,
  Search,
  Settings,
  Sliders,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  buildAllJournals,
  buildCoaList,
  buildWorksheetData,
  findUnbalancedJournals,
  loadAkuntanSettings,
  type AkuntanSettingsConfig,
  type CoaGroup,
} from '../lib/accountingEngine';
import { downloadExcelTemplateXlsx, downloadExcelXlsx, parseExcelOrCsvFile } from '../lib/excelUtils';
import { formatDate, formatNumber, formatRupiah, generateInvoiceNo, todayDateInput } from '../lib/format';
import { downloadElementPdf, printElement } from '../lib/printUtils';
import type { StoreBundle } from '../lib/storeService';
import type { ModuleKey } from '../types';
import { DataToolbar } from './DataToolbar';
import { FormalDocumentFrame, FormalStatementTable, FormalWorksheetTable } from './FinancialReportDocument';

export type AkuntanSectionKey =
  | 'akuntan_coa'
  | 'akuntan_kas_masuk'
  | 'akuntan_kas_keluar'
  | 'akuntan_kas_transfer'
  | 'akuntan_dep_pelanggan'
  | 'akuntan_dep_supplier'
  | 'akuntan_dep_saldo'
  | 'akuntan_jurnal'
  | 'akuntan_buku_besar'
  | 'akuntan_neraca_lajur'
  | 'akuntan_saldo_perkiraan'
  | 'akuntan_saldo_hutang'
  | 'akuntan_saldo_piutang'
  | 'akuntan_setting_perkiraan'
  | 'akuntan_setting_aruskas'
  | 'akuntan_kategori_aruskas'
  | 'akuntan_tutup_tahun';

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

interface AkuntanSuiteViewProps {
  section: AkuntanSectionKey;
  bundle: StoreBundle;
  activeBranchId: string;
  onSaveModule: SaveModFn;
  onDeleteModule: (id: string) => Promise<void>;
  onCrudSave: (colName: string, payload: Record<string, unknown>, id?: string, msg?: string) => Promise<void>;
  onCrudDelete: (colName: string, id: string, msg?: string) => Promise<void>;
}

const DEFAULT_ARUSKAS_CATEGORIES = [
  { code: 'AK-OP1', name: 'Penerimaan Penjualan Tunai', group: 'Operasional (Masuk)' },
  { code: 'AK-OP2', name: 'Pembelian Barang Dagang', group: 'Operasional (Keluar)' },
  { code: 'AK-OP3', name: 'Biaya Operasional & Gaji', group: 'Operasional (Keluar)' },
  { code: 'AK-INV1', name: 'Pembelian Inventaris / Aset', group: 'Investasi' },
  { code: 'AK-PND1', name: 'Setoran / Penarikan Modal Pemilik', group: 'Pendanaan' },
];

export function AkuntanSuiteView({
  section,
  bundle,
  activeBranchId,
  onSaveModule,
  onDeleteModule,
  onCrudSave,
  onCrudDelete,
}: AkuntanSuiteViewProps) {
  const coaList = useMemo(() => buildCoaList(bundle), [bundle]);
  const journals = useMemo(() => buildAllJournals(bundle, coaList), [bundle, coaList]);
  const settingsData = useMemo(() => loadAkuntanSettings(bundle.moduleRecords), [bundle.moduleRecords]);

  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<'all' | CoaGroup>('all');

  // COA Add/Edit & Import Modal
  const [coaModalOpen, setCoaModalOpen] = useState(false);
  const [coaImportOpen, setCoaImportOpen] = useState(false);
  const [editingCoaId, setEditingCoaId] = useState<string | undefined>(undefined);
  const [coaForm, setCoaForm] = useState<{ code: string; name: string; group: CoaGroup; opening: number; cashFlowCategory: string }>({
    code: '',
    name: '',
    group: 'Beban',
    opening: 0,
    cashFlowCategory: 'Biaya Operasional',
  });
  const [onlyUnbalanced, setOnlyUnbalanced] = useState(false);

  // Kas Masuk / Kas Keluar Modal
  const [cfModalOpen, setCfModalOpen] = useState(false);
  const [cfForm, setCfForm] = useState({
    refNo: generateInvoiceNo('KM'),
    accountName: bundle.cashAccounts[0]?.name || 'Kas Laci Toko',
    category: 'Operasional Toko',
    amount: 0,
    date: todayDateInput(),
    description: '',
  });

  // Kas Transfer Modal
  const [trModalOpen, setTrModalOpen] = useState(false);
  const [trForm, setTrForm] = useState({
    fromAcc: bundle.cashAccounts[0]?.name || 'Kas Laci Toko',
    toAcc: bundle.cashAccounts[1]?.name || 'Bank BCA Toko',
    amount: 0,
    adminFee: 0,
    date: todayDateInput(),
    note: '',
  });

  // Deposit Modals (Pelanggan / Supplier / Saldo)
  const [depModalOpen, setDepModalOpen] = useState(false);
  const [depForm, setDepForm] = useState({
    partner: '',
    accountName: bundle.cashAccounts[0]?.name || 'Kas Laci Toko',
    type: 'setor' as 'setor' | 'pakai',
    amount: 0,
    date: todayDateInput(),
    note: '',
  });

  // Manual Journal Modal
  const [jModalOpen, setJModalOpen] = useState(false);
  const [jForm, setJForm] = useState({
    code: generateInvoiceNo('JRN'),
    date: todayDateInput(),
    title: '',
    debitCode: '1101',
    creditCode: '3101',
    amount: 0,
    note: '',
  });

  // Buku Besar & Neraca Lajur state
  const [ledgerCode, setLedgerCode] = useState('1101');
  const [ledgerStart, setLedgerStart] = useState('');
  const [ledgerEnd, setLedgerEnd] = useState('');
  const ledgerPrintRef = useRef<HTMLDivElement>(null);
  const worksheetPrintRef = useRef<HTMLDivElement>(null);

  // Saldo Awal state
  const [saldoDrafts, setSaldoDrafts] = useState<Record<string, number>>({});
  const [debtInitModalOpen, setDebtInitModalOpen] = useState(false);
  const [debtInitForm, setDebtInitForm] = useState({ partner: '', code: '', amount: 0, dueDate: todayDateInput(), note: '' });

  // Settings form
  const [cfgForm, setCfgForm] = useState<AkuntanSettingsConfig>(settingsData.config);

  // Kategori Arus Kas modal
  const [catAkModalOpen, setCatAkModalOpen] = useState(false);
  const [catAkForm, setCatAkForm] = useState({ code: 'AK-01', name: '', group: 'Operasional (Masuk)' });

  // Tutup Tahun state
  const [closingYear, setClosingYear] = useState(String(new Date().getFullYear()));
  const [closingNote, setClosingNote] = useState('Penutupan Laba/Rugi Akhir Periode Tahun Buku');

  /* ==================== 1. DAFTAR PERKIRAAN (COA) ==================== */
  if (section === 'akuntan_coa') {
    const filtered = coaList.filter((a) => {
      if (groupFilter !== 'all' && a.group !== groupFilter) return false;
      const q = search.trim().toLowerCase();
      return !q || a.code.toLowerCase().includes(q) || a.name.toLowerCase().includes(q) || a.group.toLowerCase().includes(q);
    });

    const downloadCoaTemplate = () => {
      downloadExcelTemplateXlsx(
        'template-daftar-perkiraan-coa.xlsx',
        ['Kode Akun', 'Nama Perkiraan', 'Kelompok (Aset/Kewajiban/Ekuitas/Pendapatan/HPP/Beban)', 'Saldo Awal'],
        [
          ['1109', 'Kas Kecil Operasional', 'Aset', 2500000],
          ['6108', 'Beban Promosi & Iklan', 'Beban', 0],
        ],
      );
    };

    const handleImportCoa = async (file: File) => {
      const rows = await parseExcelOrCsvFile(file);
      for (const cols of rows.slice(1, 101)) {
        const [code, name, grpRaw, openRaw] = cols;
        if (!code || !name) continue;
        const validGrp: CoaGroup = (['Aset', 'Kewajiban', 'Ekuitas', 'Pendapatan', 'HPP', 'Beban'].find(
          (g) => g.toLowerCase() === (grpRaw || '').trim().toLowerCase(),
        ) || 'Beban') as CoaGroup;
        await onSaveModule({
          module: 'lainnya',
          code: code.slice(0, 40),
          title: name.slice(0, 180),
          partnerName: validGrp,
          status: 'akuntan_coa',
          amount: Number(String(openRaw || '0').replace(/[^0-9.-]/g, '')) || 0,
          date: todayDateInput(),
        });
      }
      setCoaImportOpen(false);
    };

    return (
      <div className="space-y-3">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h1 className="text-base font-bold text-slate-900">Daftar Perkiraan (Chart of Accounts)</h1>
              <p className="text-xs text-slate-500">Kode akun akuntansi standar RFD Store untuk jurnal, buku besar, neraca &amp; laba rugi</p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {(['all', 'Aset', 'Kewajiban', 'Ekuitas', 'Pendapatan', 'HPP', 'Beban'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroupFilter(g)}
                  className={`px-2.5 py-1 rounded-lg border font-semibold transition-colors ${
                    groupFilter === g ? 'bg-[#126AB2] text-white border-[#126AB2]' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {g === 'all' ? 'Semua' : g}
                </button>
              ))}
            </div>
          </div>

          <DataToolbar
            addLabel="Tambah Akun"
            onAdd={() => {
              setEditingCoaId(undefined);
              setCoaForm({ code: `61${String(coaList.length + 10).slice(-2)}`, name: '', group: 'Beban', opening: 0, cashFlowCategory: 'Biaya Operasional' });
              setCoaModalOpen(true);
            }}
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Cari kode atau nama perkiraan..."
            onExportExcel={() =>
              downloadExcelXlsx(
                'daftar-perkiraan-rfd-store.xlsx',
                ['Kode Akun', 'Nama Perkiraan', 'Kelompok', 'Saldo Normal', 'Kategori Arus Kas', 'Saldo Awal'],
                filtered.map((a) => [a.code, a.name, a.group, a.normalBalance, a.cashFlowCategory || '-', a.openingBalance]),
              )
            }
            onDownloadTemplate={downloadCoaTemplate}
            onImportExcel={() => setCoaImportOpen(true)}
          />

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                  <th className="px-4 py-2.5">Kode Akun</th>
                  <th className="px-4 py-2.5">Nama Perkiraan</th>
                  <th className="px-4 py-2.5">Kelompok</th>
                  <th className="px-4 py-2.5">Saldo Normal</th>
                  <th className="px-4 py-2.5">Arus Kas</th>
                  <th className="px-4 py-2.5 text-right">Saldo Awal</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((a) => (
                  <tr key={a.code} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-num tabular-nums font-bold text-[#126AB2]">{a.code}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{a.name}</td>
                    <td className="px-4 py-2.5">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10.5px]">{a.group}</span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{a.normalBalance}</td>
                    <td className="px-4 py-2.5 text-[11px] text-slate-500">{a.cashFlowCategory || '-'}</td>
                    <td className="px-4 py-2.5 text-right font-num tabular-nums font-semibold">{formatRupiah(a.openingBalance)}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCoaId(a.recordId);
                          setCoaForm({
                            code: a.code,
                            name: a.name,
                            group: a.group,
                            opening: a.openingBalance,
                            cashFlowCategory: a.cashFlowCategory || 'Operasional Penjualan',
                          });
                          setCoaModalOpen(true);
                        }}
                        className="p-1 text-slate-400 hover:text-[#126AB2]"
                        title="Edit akun"
                      >
                        <Edit3 className="w-3.5 h-3.5 inline" />
                      </button>
                      {a.recordId && (
                        <button
                          type="button"
                          onClick={() => void onDeleteModule(a.recordId!)}
                          className="p-1 text-slate-400 hover:text-red-600"
                          title="Hapus akun"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {coaModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onSaveModule(
                  {
                    module: 'lainnya',
                    code: coaForm.code.trim(),
                    title: coaForm.name.trim(),
                    partnerName: coaForm.group,
                    accountName: coaForm.cashFlowCategory,
                    status: 'akuntan_coa',
                    amount: Number(coaForm.opening) || 0,
                    date: todayDateInput(),
                    payloadJson: JSON.stringify({ cashFlowCategory: coaForm.cashFlowCategory }),
                  },
                  editingCoaId,
                );
                setCoaModalOpen(false);
              }}
              className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden text-xs"
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold">{editingCoaId ? 'Edit Perkiraan' : 'Tambah Perkiraan (COA)'}</h3>
                <button type="button" onClick={() => setCoaModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
              </div>
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-600">Kode Akun *</label>
                    <input required value={coaForm.code} onChange={(e) => setCoaForm({ ...coaForm, code: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-num tabular-nums" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Kelompok *</label>
                    <select value={coaForm.group} onChange={(e) => setCoaForm({ ...coaForm, group: e.target.value as CoaGroup })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                      {(['Aset', 'Kewajiban', 'Ekuitas', 'Pendapatan', 'HPP', 'Beban'] as CoaGroup[]).map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Nama Perkiraan *</label>
                  <input required value={coaForm.name} onChange={(e) => setCoaForm({ ...coaForm, name: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-600">Kategori Arus Kas</label>
                    <select value={coaForm.cashFlowCategory} onChange={(e) => setCoaForm({ ...coaForm, cashFlowCategory: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                      <option value="Operasional Penjualan">Operasional Penjualan</option>
                      <option value="Pembelian Persediaan">Pembelian Persediaan</option>
                      <option value="Biaya Operasional">Biaya Operasional</option>
                      <option value="Investasi Aset">Investasi Aset</option>
                      <option value="Pendanaan & Modal">Pendanaan &amp; Modal</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Saldo Awal (Rp)</label>
                    <input type="number" value={coaForm.opening} onChange={(e) => setCoaForm({ ...coaForm, opening: Number(e.target.value) })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-num tabular-nums" />
                  </div>
                </div>
              </div>
              <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                <button type="button" onClick={() => setCoaModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
                <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan Akun</button>
              </div>
            </form>
          </div>
        )}

        {coaImportOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-5 space-y-3 shadow-xl text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">Import Daftar Perkiraan dari Excel</h3>
                <button type="button" onClick={() => setCoaImportOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
              </div>
              <button
                type="button"
                onClick={downloadCoaTemplate}
                className="w-full h-9 rounded-lg border border-blue-200 bg-blue-50 text-[#126AB2] font-bold hover:bg-blue-100"
              >
                Download Template Excel (.xlsx)
              </button>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportCoa(f);
                }}
                className="block w-full border border-dashed border-slate-300 rounded-lg p-3"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ==================== 2 & 3. KAS MASUK / KAS KELUAR ==================== */
  if (section === 'akuntan_kas_masuk' || section === 'akuntan_kas_keluar') {
    const flowType: 'masuk' | 'keluar' = section === 'akuntan_kas_masuk' ? 'masuk' : 'keluar';
    const list = bundle.cashFlows
      .filter((c) => c.flowType === flowType)
      .filter((c) => {
        const q = search.trim().toLowerCase();
        return !q || c.refNo.toLowerCase().includes(q) || c.category.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q);
      });
    const total = list.reduce((a, b) => a + b.amount, 0);

    return (
      <div className="space-y-3">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${flowType === 'masuk' ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
                {flowType === 'masuk' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
              </span>
              <div>
                <h1 className="text-base font-bold text-slate-900">{flowType === 'masuk' ? 'Kas Masuk' : 'Kas Keluar'}</h1>
                <p className="text-xs text-slate-500">Pencatatan {flowType === 'masuk' ? 'penerimaan kas/bank di luar nota penjualan' : 'pengeluaran biaya & kas keluar'}</p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10.5px] text-slate-500">Total {flowType === 'masuk' ? 'Kas Masuk' : 'Kas Keluar'}</div>
              <div className={`text-base font-extrabold font-num tabular-nums ${flowType === 'masuk' ? 'text-emerald-600' : 'text-red-600'}`}>{formatRupiah(total)}</div>
            </div>
          </div>

          <DataToolbar
            addLabel={flowType === 'masuk' ? 'Catat Kas Masuk' : 'Catat Kas Keluar'}
            onAdd={() => {
              setCfForm({
                refNo: generateInvoiceNo(flowType === 'masuk' ? 'KM' : 'KK'),
                accountName: bundle.cashAccounts[0]?.name || 'Kas Laci Toko',
                category: flowType === 'masuk' ? 'Penerimaan Lain-Lain' : 'Biaya Operasional',
                amount: 0,
                date: todayDateInput(),
                description: '',
              });
              setCfModalOpen(true);
            }}
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Cari nomor bukti, kategori, keterangan..."
            onExportExcel={() =>
              downloadExcelXlsx(
                `akuntan-kas-${flowType}.xlsx`,
                ['No. Bukti', 'Tanggal', 'Akun Kas', 'Kategori', 'Keterangan', 'Nominal'],
                list.map((c) => [c.refNo, formatDate(c.transactedAt), c.accountName, c.category, c.description || '', c.amount]),
              )
            }
          />

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                  <th className="px-4 py-2.5">No. Bukti</th>
                  <th className="px-4 py-2.5">Tanggal</th>
                  <th className="px-4 py-2.5">Akun Kas / Bank</th>
                  <th className="px-4 py-2.5">Kategori</th>
                  <th className="px-4 py-2.5">Keterangan</th>
                  <th className="px-4 py-2.5 text-right">Nominal</th>
                  <th className="px-4 py-2.5 text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-num tabular-nums font-bold text-[#126AB2]">{c.refNo}</td>
                    <td className="px-4 py-2.5 text-slate-500">{formatDate(c.transactedAt)}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">{c.accountName}</td>
                    <td className="px-4 py-2.5">{c.category}</td>
                    <td className="px-4 py-2.5 text-slate-600">{c.description || '-'}</td>
                    <td className={`px-4 py-2.5 text-right font-num tabular-nums font-bold ${flowType === 'masuk' ? 'text-emerald-600' : 'text-red-600'}`}>
                      {formatRupiah(c.amount)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button type="button" onClick={() => void onCrudDelete('cashFlows', c.id, 'Catatan kas dihapus.')} className="text-slate-400 hover:text-red-600">
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
                {list.length === 0 && (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">Belum ada transaksi kas {flowType}.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {cfModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const acc = bundle.cashAccounts.find((a) => a.name === cfForm.accountName);
                await onCrudSave(
                  'cashFlows',
                  {
                    refNo: cfForm.refNo,
                    flowType,
                    accountId: acc?.id || '',
                    accountName: cfForm.accountName,
                    category: cfForm.category,
                    amount: Math.max(0, Number(cfForm.amount) || 0),
                    description: cfForm.description,
                    branchId: activeBranchId,
                    transactedAt: `${cfForm.date}T10:00:00.000Z`,
                  },
                  undefined,
                  `Kas ${flowType} dicatat.`,
                );
                setCfModalOpen(false);
              }}
              className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden text-xs"
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold">{flowType === 'masuk' ? 'Catat Kas Masuk' : 'Catat Kas Keluar'}</h3>
                <button type="button" onClick={() => setCfModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
              </div>
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-600">No. Bukti</label>
                    <input required value={cfForm.refNo} onChange={(e) => setCfForm({ ...cfForm, refNo: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-num tabular-nums" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Tanggal</label>
                    <input type="date" required value={cfForm.date} onChange={(e) => setCfForm({ ...cfForm, date: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Akun Kas / Bank</label>
                  <select value={cfForm.accountName} onChange={(e) => setCfForm({ ...cfForm, accountName: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    {bundle.cashAccounts.map((a) => <option key={a.id} value={a.name}>{a.name}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-600">Kategori</label>
                    <input required value={cfForm.category} onChange={(e) => setCfForm({ ...cfForm, category: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Nominal (Rp)</label>
                    <input type="number" min="1" required value={cfForm.amount} onChange={(e) => setCfForm({ ...cfForm, amount: Number(e.target.value) })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-num tabular-nums" />
                  </div>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Keterangan</label>
                  <input value={cfForm.description} onChange={(e) => setCfForm({ ...cfForm, description: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                <button type="button" onClick={() => setCfModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
                <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  /* ==================== 4. KAS TRANSFER ==================== */
  if (section === 'akuntan_kas_transfer') {
    const transfers = bundle.moduleRecords.filter((r) => r.module === 'mutasi_kas');
    const filtered = transfers.filter((t) => {
      const q = search.trim().toLowerCase();
      return !q || t.code.toLowerCase().includes(q) || t.title.toLowerCase().includes(q) || (t.accountName || '').toLowerCase().includes(q);
    });

    return (
      <div className="space-y-3">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h1 className="text-base font-bold text-slate-900">Kas Transfer (Mutasi Antar Akun Kas / Bank)</h1>
              <p className="text-xs text-slate-500">Pemindahan dana dari kas laci ke bank, setor tunai, atau pindah rekening</p>
            </div>
          </div>

          <DataToolbar
            addLabel="Tambah Transfer Kas"
            onAdd={() => {
              setTrForm({
                fromAcc: bundle.cashAccounts[0]?.name || 'Kas Laci Toko',
                toAcc: bundle.cashAccounts[1]?.name || 'Bank BCA Toko',
                amount: 0,
                adminFee: 0,
                date: todayDateInput(),
                note: '',
              });
              setTrModalOpen(true);
            }}
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Cari nomor bukti atau akun..."
            onExportExcel={() =>
              downloadExcelXlsx(
                'akuntan-kas-transfer.xlsx',
                ['No. Bukti', 'Tanggal', 'Dari → Ke', 'Nominal', 'Biaya Admin', 'Catatan'],
                filtered.map((t) => [t.code, formatDate(t.date), t.title, t.amount, t.secondaryAmount || 0, t.note || '']),
              )
            }
          />

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                  <th className="px-4 py-2.5">No. Bukti</th>
                  <th className="px-4 py-2.5">Tanggal</th>
                  <th className="px-4 py-2.5">Alur Mutasi</th>
                  <th className="px-4 py-2.5 text-right">Nominal Transfer</th>
                  <th className="px-4 py-2.5 text-right">Biaya Admin</th>
                  <th className="px-4 py-2.5">Keterangan</th>
                  <th className="px-4 py-2.5 text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-num tabular-nums font-bold text-[#126AB2]">{t.code}</td>
                    <td className="px-4 py-2.5 text-slate-500">{formatDate(t.date)}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{t.title}</td>
                    <td className="px-4 py-2.5 text-right font-num tabular-nums font-bold">{formatRupiah(t.amount)}</td>
                    <td className="px-4 py-2.5 text-right font-num tabular-nums text-slate-500">{formatRupiah(t.secondaryAmount || 0)}</td>
                    <td className="px-4 py-2.5 text-slate-600">{t.note || '-'}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button type="button" onClick={() => void onDeleteModule(t.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">Belum ada data kas transfer.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {trModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onSaveModule({
                  module: 'mutasi_kas',
                  code: generateInvoiceNo('KT'),
                  title: `${trForm.fromAcc} → ${trForm.toAcc}`,
                  partnerName: trForm.fromAcc,
                  accountName: trForm.toAcc,
                  status: 'selesai',
                  amount: Math.max(0, Number(trForm.amount) || 0),
                  secondaryAmount: Math.max(0, Number(trForm.adminFee) || 0),
                  date: trForm.date,
                  note: trForm.note,
                });
                setTrModalOpen(false);
              }}
              className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden text-xs"
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold">Transfer Kas Antar Akun</h3>
                <button type="button" onClick={() => setTrModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
              </div>
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-600">Dari Akun</label>
                    <select value={trForm.fromAcc} onChange={(e) => setTrForm({ ...trForm, fromAcc: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                      {bundle.cashAccounts.map((a) => <option key={a.id} value={a.name}>{a.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Ke Akun Tujuan</label>
                    <select value={trForm.toAcc} onChange={(e) => setTrForm({ ...trForm, toAcc: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                      {bundle.cashAccounts.map((a) => <option key={a.id} value={a.name}>{a.name}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="font-semibold text-slate-600">Tanggal</label>
                    <input type="date" value={trForm.date} onChange={(e) => setTrForm({ ...trForm, date: e.target.value })} className="mt-1 w-full h-9 px-2 border border-slate-200 rounded-lg" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Nominal (Rp)</label>
                    <input type="number" min="1" required value={trForm.amount} onChange={(e) => setTrForm({ ...trForm, amount: Number(e.target.value) })} className="mt-1 w-full h-9 px-2 border border-slate-200 rounded-lg font-num tabular-nums" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Admin (Rp)</label>
                    <input type="number" min="0" value={trForm.adminFee} onChange={(e) => setTrForm({ ...trForm, adminFee: Number(e.target.value) })} className="mt-1 w-full h-9 px-2 border border-slate-200 rounded-lg font-num tabular-nums" />
                  </div>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Keterangan</label>
                  <input value={trForm.note} onChange={(e) => setTrForm({ ...trForm, note: e.target.value })} placeholder="Setoran bank harian" className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                <button type="button" onClick={() => setTrModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
                <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan Transfer</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  /* ==================== 5, 6, 7. DEPOSIT PELANGGAN / SUPPLIER / SALDO ==================== */
  if (section === 'akuntan_dep_pelanggan' || section === 'akuntan_dep_supplier' || section === 'akuntan_dep_saldo') {
    const isCust = section === 'akuntan_dep_pelanggan';
    const isSup = section === 'akuntan_dep_supplier';
    const list = isCust
      ? bundle.moduleRecords.filter((r) => r.module === 'tabungan')
      : bundle.moduleRecords.filter(
          (r) => r.module === 'lainnya' && r.status === (isSup ? 'deposit_supplier' : 'deposit_saldo'),
        );

    const filtered = list.filter((r) => {
      const q = search.trim().toLowerCase();
      return !q || r.code.toLowerCase().includes(q) || (r.partnerName || '').toLowerCase().includes(q) || r.title.toLowerCase().includes(q);
    });

    const netBalance = filtered.reduce((acc, r) => acc + (r.note?.includes('[PAKAI]') ? -r.amount : r.amount), 0);
    const title = isCust ? 'Deposit Pelanggan' : isSup ? 'Deposit Ke Supplier' : 'Deposit Saldo';

    return (
      <div className="space-y-3">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h1 className="text-base font-bold text-slate-900">{title}</h1>
              <p className="text-xs text-slate-500">
                {isCust
                  ? 'Kelola uang muka / titipan deposit pelanggan sebelum transaksi nota'
                  : isSup
                    ? 'Catat uang muka pembelian / deposit ke pemasok'
                    : 'Rekap mutasi deposit saldo internal, PPOB & dompet operasional'}
              </p>
            </div>
            <div className="text-right">
              <div className="text-[10.5px] text-slate-500">Total Saldo Deposit</div>
              <div className="text-base font-extrabold font-num tabular-nums text-[#126AB2]">{formatRupiah(netBalance)}</div>
            </div>
          </div>

          <DataToolbar
            addLabel={`Tambah ${title}`}
            onAdd={() => {
              setDepForm({
                partner: isCust ? bundle.customers[0]?.name || '' : isSup ? bundle.suppliers[0]?.name || '' : 'Saldo Utama',
                accountName: bundle.cashAccounts[0]?.name || 'Kas Laci Toko',
                type: 'setor',
                amount: 0,
                date: todayDateInput(),
                note: '',
              });
              setDepModalOpen(true);
            }}
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Cari nama atau nomor bukti..."
            onExportExcel={() =>
              downloadExcelXlsx(
                `akuntan-${section}.xlsx`,
                ['No. Bukti', 'Tanggal', 'Pihak / Akun', 'Keterangan', 'Nominal'],
                filtered.map((r) => [r.code, formatDate(r.date), r.partnerName || r.title, r.note || '', r.amount]),
              )
            }
          />

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                  <th className="px-4 py-2.5">No. Bukti</th>
                  <th className="px-4 py-2.5">Tanggal</th>
                  <th className="px-4 py-2.5">{isCust ? 'Pelanggan' : isSup ? 'Supplier' : 'Akun Deposit'}</th>
                  <th className="px-4 py-2.5">Jenis</th>
                  <th className="px-4 py-2.5">Keterangan</th>
                  <th className="px-4 py-2.5 text-right">Nominal</th>
                  <th className="px-4 py-2.5 text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => {
                  const isUse = r.note?.includes('[PAKAI]');
                  return (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-num tabular-nums font-bold text-[#126AB2]">{r.code}</td>
                      <td className="px-4 py-2.5 text-slate-500">{formatDate(r.date)}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{r.partnerName || r.title}</td>
                      <td className="px-4 py-2.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${isUse ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>
                          {isUse ? 'Pakai / Tarik' : 'Setor'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{r.note || r.accountName || '-'}</td>
                      <td className={`px-4 py-2.5 text-right font-num tabular-nums font-bold ${isUse ? 'text-amber-700' : 'text-emerald-600'}`}>
                        {isUse ? '-' : '+'}{formatRupiah(r.amount)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button type="button" onClick={() => void onDeleteModule(r.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">Belum ada data {title.toLowerCase()}.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {depModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const tag = depForm.type === 'pakai' ? '[PAKAI]' : '[SETOR]';
                await onSaveModule({
                  module: isCust ? 'tabungan' : 'lainnya',
                  code: generateInvoiceNo(isCust ? 'DPG' : isSup ? 'DPS' : 'DSL'),
                  title: `${title} — ${depForm.partner || depForm.accountName}`,
                  partnerName: depForm.partner || depForm.accountName,
                  accountName: depForm.accountName,
                  status: isCust ? 'aktif' : isSup ? 'deposit_supplier' : 'deposit_saldo',
                  amount: Math.max(0, Number(depForm.amount) || 0),
                  date: depForm.date,
                  note: `${tag} ${depForm.note}`.trim(),
                });
                setDepModalOpen(false);
              }}
              className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden text-xs"
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold">Catat {title}</h3>
                <button type="button" onClick={() => setDepModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
              </div>
              <div className="p-4 space-y-3">
                <div>
                  <label className="font-semibold text-slate-600">{isCust ? 'Nama Pelanggan' : isSup ? 'Nama Supplier' : 'Nama Akun / Kantong Saldo'}</label>
                  <input required value={depForm.partner} onChange={(e) => setDepForm({ ...depForm, partner: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-600">Jenis Mutasi</label>
                    <select value={depForm.type} onChange={(e) => setDepForm({ ...depForm, type: e.target.value as 'setor' | 'pakai' })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                      <option value="setor">Setor Deposit (+)</option>
                      <option value="pakai">Pakai / Tarik (-)</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Akun Kas / Bank</label>
                    <select value={depForm.accountName} onChange={(e) => setDepForm({ ...depForm, accountName: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                      {bundle.cashAccounts.map((a) => <option key={a.id} value={a.name}>{a.name}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-600">Tanggal</label>
                    <input type="date" value={depForm.date} onChange={(e) => setDepForm({ ...depForm, date: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Nominal (Rp)</label>
                    <input type="number" min="1" required value={depForm.amount} onChange={(e) => setDepForm({ ...depForm, amount: Number(e.target.value) })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-num tabular-nums" />
                  </div>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Keterangan</label>
                  <input value={depForm.note} onChange={(e) => setDepForm({ ...depForm, note: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                <button type="button" onClick={() => setDepModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
                <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  /* ==================== 8. DAFTAR JURNAL ==================== */
  if (section === 'akuntan_jurnal') {
    const unbalancedIssues = findUnbalancedJournals(journals);
    const unbalancedNos = new Set(unbalancedIssues.map((u) => u.journalNo));
    const filtered = journals.filter((j) => {
      if (onlyUnbalanced && !unbalancedNos.has(j.journalNo)) return false;
      const q = search.trim().toLowerCase();
      return (
        !q ||
        j.journalNo.toLowerCase().includes(q) ||
        j.description.toLowerCase().includes(q) ||
        j.lines.some((l) => l.accountCode.toLowerCase().includes(q) || l.accountName.toLowerCase().includes(q))
      );
    });

    return (
      <div className="space-y-3">
        <div className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
          unbalancedIssues.length > 0 ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          <div className="font-semibold">
            {unbalancedIssues.length > 0
              ? `Analisa Jurnal Tidak Seimbang: ditemukan ${unbalancedIssues.length} entri dengan selisih Debit ≠ Kredit.`
              : `Audit Keseimbangan Jurnal: seluruh ${journals.length} entri jurnal 100% seimbang (Debit = Kredit).`}
          </div>
          {unbalancedIssues.length > 0 && (
            <button
              type="button"
              onClick={() => setOnlyUnbalanced((v) => !v)}
              className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold text-[11px]"
            >
              {onlyUnbalanced ? 'Tampilkan Semua Jurnal' : `Filter Hanya Selisih (${unbalancedIssues.length})`}
            </button>
          )}
        </div>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h1 className="text-base font-bold text-slate-900">Daftar Jurnal Umum (Double-Entry Journal)</h1>
              <p className="text-xs text-slate-500">Jurnal otomatis dari Penjualan, Pembelian, Perakitan, Konsinyasi, Tukar Tambah, Retur &amp; Jurnal Manual</p>
            </div>
            <div className="text-xs font-bold text-[#126AB2] tabular-nums">{formatNumber(filtered.length)} entri jurnal</div>
          </div>

          <DataToolbar
            addLabel="Buat Jurnal Manual"
            onAdd={() => {
              setJForm({
                code: generateInvoiceNo('JRN'),
                date: todayDateInput(),
                title: '',
                debitCode: coaList[0]?.code || '1101',
                creditCode: coaList.find((c) => c.code === '3101')?.code || '3101',
                amount: 0,
                note: '',
              });
              setJModalOpen(true);
            }}
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Cari no. jurnal, akun, atau uraian..."
            onExportExcel={() =>
              downloadExcelXlsx(
                'daftar-jurnal-rfd-store.xlsx',
                ['No. Jurnal', 'Tanggal', 'Sumber', 'Kode Akun', 'Nama Akun', 'Keterangan', 'Debit', 'Kredit'],
                filtered.flatMap((j) =>
                  j.lines.map((l) => [j.journalNo, formatDate(j.date), j.source, l.accountCode, l.accountName, j.description, l.debit, l.credit]),
                ),
              )
            }
          />

          <div className="divide-y divide-slate-200">
            {filtered.map((j) => (
              <div key={j.id} className="p-3.5 hover:bg-slate-50/60">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-num tabular-nums font-bold text-xs text-[#126AB2]">{j.journalNo}</span>
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-700">{j.source}</span>
                    <span className="text-xs font-semibold text-slate-900">{j.description}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{formatDate(j.date)}</span>
                    {j.isManual && j.recordId && (
                      <button type="button" onClick={() => void onDeleteModule(j.recordId!)} className="text-slate-400 hover:text-red-600" title="Hapus jurnal manual">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <table className="w-full text-[11.5px] border border-slate-100 rounded-lg overflow-hidden">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-1.5 text-left w-24">Kode</th>
                      <th className="px-3 py-1.5 text-left">Nama Perkiraan</th>
                      <th className="px-3 py-1.5 text-right w-36">Debit</th>
                      <th className="px-3 py-1.5 text-right w-36">Kredit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {j.lines.map((l, i) => (
                      <tr key={i}>
                        <td className="px-3 py-1.5 font-num tabular-nums text-slate-600">{l.accountCode}</td>
                        <td className={`px-3 py-1.5 font-medium ${l.credit > 0 ? 'pl-7 text-slate-600' : 'text-slate-900'}`}>{l.accountName}</td>
                        <td className="px-3 py-1.5 text-right font-num tabular-nums font-semibold text-slate-800">{l.debit > 0 ? formatRupiah(l.debit) : '-'}</td>
                        <td className="px-3 py-1.5 text-right font-num tabular-nums font-semibold text-slate-800">{l.credit > 0 ? formatRupiah(l.credit) : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
            {filtered.length === 0 && (
              <div className="p-12 text-center text-xs text-slate-400">Belum ada entri jurnal.</div>
            )}
          </div>
        </div>

        {jModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const dAcc = coaList.find((c) => c.code === jForm.debitCode);
                const cAcc = coaList.find((c) => c.code === jForm.creditCode);
                const amt = Math.max(1, Number(jForm.amount) || 0);
                const lines = [
                  { accountCode: jForm.debitCode, accountName: dAcc?.name || jForm.debitCode, debit: amt, credit: 0 },
                  { accountCode: jForm.creditCode, accountName: cAcc?.name || jForm.creditCode, debit: 0, credit: amt },
                ];
                await onSaveModule({
                  module: 'lainnya',
                  code: jForm.code,
                  title: jForm.title.trim() || 'Jurnal Penyesuaian Manual',
                  partnerName: jForm.debitCode,
                  accountName: jForm.creditCode,
                  status: 'akuntan_jurnal',
                  amount: amt,
                  date: jForm.date,
                  note: jForm.note,
                  payloadJson: JSON.stringify(lines),
                });
                setJModalOpen(false);
              }}
              className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden text-xs"
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold">Buat Jurnal Umum Manual</h3>
                <button type="button" onClick={() => setJModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
              </div>
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-600">No. Jurnal</label>
                    <input required value={jForm.code} onChange={(e) => setJForm({ ...jForm, code: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-num tabular-nums" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Tanggal</label>
                    <input type="date" required value={jForm.date} onChange={(e) => setJForm({ ...jForm, date: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Uraian / Keterangan Transaksi *</label>
                  <input required value={jForm.title} onChange={(e) => setJForm({ ...jForm, title: e.target.value })} placeholder="Setoran modal tambahan / Penyesuaian kas" className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Akun DEBIT (+)</label>
                  <select value={jForm.debitCode} onChange={(e) => setJForm({ ...jForm, debitCode: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    {coaList.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Akun KREDIT (-)</label>
                  <select value={jForm.creditCode} onChange={(e) => setJForm({ ...jForm, creditCode: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    {coaList.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Nominal (Rp)</label>
                  <input type="number" min="1" required value={jForm.amount} onChange={(e) => setJForm({ ...jForm, amount: Number(e.target.value) })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-num tabular-nums" />
                </div>
              </div>
              <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                <button type="button" onClick={() => setJModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
                <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Posting Jurnal</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  /* ==================== 9. BUKU BESAR (FORMAL DOCUMENT) ==================== */
  if (section === 'akuntan_buku_besar') {
    const isAll = ledgerCode === 'SEMUA';
    const targetAccounts = isAll ? coaList : [coaList.find((c) => c.code === ledgerCode) || coaList[0]];

    const refFromSource = (src: string) => {
      const s = src.toLowerCase();
      if (s.includes('penjualan') || s.includes('kas masuk')) return 'KSR';
      if (s.includes('pembelian') || s.includes('kas keluar')) return 'BKK';
      if (s.includes('mutasi')) return 'MUT';
      if (s.includes('retur')) return 'RTR';
      if (s.includes('opname')) return 'OPN';
      if (s.includes('hutang') || s.includes('piutang')) return 'HP';
      return 'JRN';
    };

    const renderLedgerForAccount = (acc: (typeof coaList)[0]) => {
      const openBal = acc?.openingBalance || 0;
      const matchedLines = journals
        .filter((j) => (!ledgerStart || j.date.slice(0, 10) >= ledgerStart) && (!ledgerEnd || j.date.slice(0, 10) <= ledgerEnd))
        .flatMap((j) =>
          j.lines
            .filter((l) => l.accountCode === acc?.code)
            .map((l) => ({
              date: j.date,
              journalNo: j.journalNo,
              desc: j.description,
              ref: refFromSource(j.source),
              debit: l.debit,
              credit: l.credit,
            })),
        )
        .sort((a, b) => a.date.localeCompare(b.date));

      let running = openBal;
      const rows = [
        { cells: ['-', '-', 'Saldo Awal', '-', 0, 0, openBal], tone: 'normal' as const },
        ...matchedLines.map((ln) => {
          running += acc?.normalBalance === 'Debit' ? ln.debit - ln.credit : ln.credit - ln.debit;
          return {
            cells: [formatDate(ln.date), ln.journalNo, ln.desc, ln.ref, ln.debit, ln.credit, running],
            tone: 'normal' as const,
          };
        }),
        {
          cells: [
            'Total Mutasi / Saldo Akhir',
            '',
            '',
            '',
            matchedLines.reduce((a, b) => a + b.debit, 0),
            matchedLines.reduce((a, b) => a + b.credit, 0),
            running,
          ],
          tone: 'total' as const,
        },
      ];
      return { acc, rows };
    };

    const ledgersData = targetAccounts.map(renderLedgerForAccount);
    const activeAcc = targetAccounts[0];

    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-700">Akun Perkiraan:</span>
            <select
              value={ledgerCode}
              onChange={(e) => setLedgerCode(e.target.value)}
              className="h-8 px-2.5 border border-slate-200 rounded-lg bg-white font-semibold"
            >
              <option value="SEMUA">Semua Akun (Full General Ledger)</option>
              {coaList.map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </select>
            <input type="date" value={ledgerStart} onChange={(e) => setLedgerStart(e.target.value)} className="h-8 px-2 border border-slate-200 rounded-lg" />
            <span className="text-slate-400">s/d</span>
            <input type="date" value={ledgerEnd} onChange={(e) => setLedgerEnd(e.target.value)} className="h-8 px-2 border border-slate-200 rounded-lg" />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadExcelXlsx(
                  `buku-besar-${isAll ? 'semua-akun' : activeAcc?.code || 'akun'}.xlsx`,
                  ['Kode Akun', 'Nama Akun', 'Tanggal', 'No. Transaksi', 'Keterangan', 'Ref', 'Debet', 'Kredit', 'Saldo'],
                  ledgersData.flatMap(({ acc, rows }) =>
                    rows.map((r) => [acc.code, acc.name, r.cells[0], r.cells[1], r.cells[2], r.cells[3], r.cells[4], r.cells[5], r.cells[6]]),
                  ),
                )
              }
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold border border-slate-200 rounded-lg bg-white hover:bg-slate-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Export Excel
            </button>
            <button
              type="button"
              onClick={() =>
                void downloadElementPdf(ledgerPrintRef.current, {
                  title: isAll ? 'Buku Besar Semua Akun' : `Buku Besar ${activeAcc?.code}`,
                  orientation: 'portrait',
                  marginMm: 10,
                })
              }
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-[#0B4575] hover:bg-[#08355A] rounded-lg"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Unduh PDF
            </button>
            <button
              type="button"
              onClick={() => printElement(ledgerPrintRef.current, { title: isAll ? 'Buku Besar Semua Akun' : `Buku Besar ${activeAcc?.code}`, pageSize: 'A4 portrait', margin: '10mm' })}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" /> Cetak A4
            </button>
          </div>
        </div>

        <div className="bg-slate-100/90 border border-slate-200 rounded-xl p-4 sm:p-6 overflow-x-auto print:bg-white print:border-0 print:p-0">
          <div ref={ledgerPrintRef} className="print-area">
            <FormalDocumentFrame
              store={bundle.profile || undefined}
              meta={{
                title: 'BUKU BESAR (GENERAL LEDGER)',
                periodLabel: ledgerStart || ledgerEnd ? `${ledgerStart || 'Awal'} s/d ${ledgerEnd || 'Sekarang'}` : 'PERIODE BERJALAN',
                sectionMetaLeft: !isAll ? <span>Nama Akun : {activeAcc?.name || '-'}</span> : undefined,
                sectionMetaRight: !isAll ? <span className="font-num tabular-nums">Kode Akun : {activeAcc?.code || '-'}</span> : undefined,
                sectionBanner: isAll ? 'REKAPITULASI BUKU BESAR SEMUA AKUN PERKIRAAN' : undefined,
                docNo: isAll ? 'LK-BB/ALL/2026' : `LK-BB/${activeAcc?.code || '000'}/2026`,
                docDate: formatDate(new Date().toISOString()),
                footerLabel: 'Buku Besar',
              }}
            >
              <div className="space-y-7">
                {ledgersData.map(({ acc, rows }) => (
                  <div key={acc.code} className="space-y-2">
                    {isAll && (
                      <div
                        data-pdf-avoid-break="heading"
                        className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-bold text-slate-950"
                      >
                        <span>Nama Akun : {acc.name}</span>
                        <span className="font-num tabular-nums">Kode Akun : {acc.code}</span>
                      </div>
                    )}
                    <FormalStatementTable
                      dashZero
                      columns={[
                        { label: 'Tanggal' },
                        { label: 'No. Transaksi' },
                        { label: 'Keterangan' },
                        { label: 'Ref' },
                        { label: 'Debet (Rp)', align: 'right' },
                        { label: 'Kredit (Rp)', align: 'right' },
                        { label: 'Saldo (Rp)', align: 'right' },
                      ]}
                      rows={rows}
                    />
                  </div>
                ))}
              </div>
            </FormalDocumentFrame>
          </div>
        </div>
      </div>
    );
  }

  /* ==================== 9B. NERACA LAJUR (WORKSHEET 12 KOLOM) ==================== */
  if (section === 'akuntan_neraca_lajur') {
    const filteredJournals = journals.filter(
      (j) => (!ledgerStart || j.date.slice(0, 10) >= ledgerStart) && (!ledgerEnd || j.date.slice(0, 10) <= ledgerEnd),
    );
    const worksheetSummary = buildWorksheetData(coaList, filteredJournals);

    return (
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-800">Periode Neraca Lajur:</span>
            <input type="date" value={ledgerStart} onChange={(e) => setLedgerStart(e.target.value)} className="h-8 px-2 border border-slate-200 rounded-lg font-num" />
            <span className="text-slate-400">s/d</span>
            <input type="date" value={ledgerEnd} onChange={(e) => setLedgerEnd(e.target.value)} className="h-8 px-2 border border-slate-200 rounded-lg font-num" />
            <span className="px-2.5 py-1 rounded-md bg-[#EDF5FC] text-[#126AB2] font-semibold font-num">
              {worksheetSummary.adjustingCount} Jurnal Penyesuaian (AJP)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setJForm({
                  code: generateInvoiceNo('AJP'),
                  date: todayDateInput(),
                  title: 'Penyesuaian Akhir Periode',
                  debitCode: coaList.find((c) => c.group === 'Beban')?.code || '6109',
                  creditCode: coaList[0]?.code || '1101',
                  amount: 0,
                  note: 'Jurnal Penyesuaian Neraca Lajur',
                });
                setJModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold border border-[#EC248C]/40 bg-[#EC248C]/5 text-[#EC248C] hover:bg-[#EC248C]/10 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" /> Buat Jurnal Penyesuaian (AJP)
            </button>
            <button
              type="button"
              onClick={() => {
                const { rows, subtotal, netProfit, balancing, balancedTotal } = worksheetSummary;
                downloadExcelXlsx(
                  'neraca-lajur-rfd-store.xlsx',
                  [
                    'Kode',
                    'Nama Akun',
                    'NS Debet',
                    'NS Kredit',
                    'AJP Debet',
                    'AJP Kredit',
                    'SP Debet',
                    'SP Kredit',
                    'LR Debet',
                    'LR Kredit',
                    'Neraca Debet',
                    'Neraca Kredit',
                  ],
                  [
                    ...rows.map((r) => [r.code, r.name, r.nsDebet, r.nsKredit, r.ajpDebet, r.ajpKredit, r.spDebet, r.spKredit, r.lrDebet, r.lrKredit, r.nerDebet, r.nerKredit]),
                    ['', 'JUMLAH MUTASI AKUN', subtotal.nsDebet, subtotal.nsKredit, subtotal.ajpDebet, subtotal.ajpKredit, subtotal.spDebet, subtotal.spKredit, subtotal.lrDebet, subtotal.lrKredit, subtotal.nerDebet, subtotal.nerKredit],
                    ['', netProfit >= 0 ? 'LABA BERSIH PERIODE' : 'RUGI BERSIH PERIODE', '', '', '', '', '', '', balancing.lrDebet, balancing.lrKredit, balancing.nerDebet, balancing.nerKredit],
                    ['', 'TOTAL SEIMBANG (BALANCED)', subtotal.nsDebet, subtotal.nsKredit, subtotal.ajpDebet, subtotal.ajpKredit, subtotal.spDebet, subtotal.spKredit, balancedTotal.lrDebet, balancedTotal.lrKredit, balancedTotal.nerDebet, balancedTotal.nerKredit],
                  ],
                );
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold border border-slate-200 rounded-lg bg-white hover:bg-slate-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Export Excel
            </button>
            <button
              type="button"
              onClick={() =>
                void downloadElementPdf(worksheetPrintRef.current, {
                  title: 'Neraca Lajur — RFD Store',
                  orientation: 'landscape',
                  marginMm: 7,
                })
              }
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-[#0B4575] hover:bg-[#08355A] rounded-lg"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Unduh PDF
            </button>
            <button
              type="button"
              onClick={() => printElement(worksheetPrintRef.current, { title: 'Neraca Lajur — RFD Store', pageSize: 'A4 landscape', margin: '7mm' })}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" /> Cetak A4
            </button>
          </div>
        </div>

        <div className="bg-slate-100/90 border border-slate-200 rounded-xl p-4 sm:p-6 overflow-x-auto print:bg-white print:border-0 print:p-0">
          <div ref={worksheetPrintRef} className="print-area">
            <FormalDocumentFrame
              store={bundle.profile || undefined}
              orientation="landscape"
              meta={{
                title: 'NERACA LAJUR (WORKSHEET 12 KOLOM)',
                periodLabel: ledgerStart || ledgerEnd ? `${ledgerStart || 'Awal'} s/d ${ledgerEnd || 'Sekarang'}` : 'PERIODE BERJALAN',
                sectionBanner: 'KERTAS KERJA NERACA LAJUR 12 KOLOM (NERACA SALDO · AJP · PENYESUAIAN · LABA RUGI · NERACA)',
                docNo: 'NL-RFD/2026',
                docDate: formatDate(new Date().toISOString()),
                footerLabel: 'Neraca Lajur Resmi Perusahaan',
              }}
            >
              <FormalWorksheetTable summary={worksheetSummary} />
            </FormalDocumentFrame>
          </div>
        </div>

        {jModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const dAcc = coaList.find((c) => c.code === jForm.debitCode);
                const cAcc = coaList.find((c) => c.code === jForm.creditCode);
                const amt = Math.max(1, Number(jForm.amount) || 0);
                const lines = [
                  { accountCode: jForm.debitCode, accountName: dAcc?.name || jForm.debitCode, debit: amt, credit: 0 },
                  { accountCode: jForm.creditCode, accountName: cAcc?.name || jForm.creditCode, debit: 0, credit: amt },
                ];
                await onSaveModule({
                  module: 'lainnya',
                  code: jForm.code,
                  title: jForm.title.trim() || 'Penyesuaian Akhir Periode',
                  partnerName: jForm.debitCode,
                  accountName: jForm.creditCode,
                  status: 'akuntan_jurnal',
                  amount: amt,
                  date: jForm.date,
                  note: jForm.note,
                  payloadJson: JSON.stringify(lines),
                });
                setJModalOpen(false);
              }}
              className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden text-xs"
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold">Buat Jurnal Penyesuaian (AJP)</h3>
                <button type="button" onClick={() => setJModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
              </div>
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-600">No. Jurnal AJP</label>
                    <input required value={jForm.code} onChange={(e) => setJForm({ ...jForm, code: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-num" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Tanggal</label>
                    <input type="date" required value={jForm.date} onChange={(e) => setJForm({ ...jForm, date: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-num" />
                  </div>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Uraian Penyesuaian *</label>
                  <input required value={jForm.title} onChange={(e) => setJForm({ ...jForm, title: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Akun DEBIT</label>
                  <select value={jForm.debitCode} onChange={(e) => setJForm({ ...jForm, debitCode: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    {coaList.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Akun KREDIT</label>
                  <select value={jForm.creditCode} onChange={(e) => setJForm({ ...jForm, creditCode: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                    {coaList.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Nominal Penyesuaian (Rp)</label>
                  <input type="number" min="1" required value={jForm.amount} onChange={(e) => setJForm({ ...jForm, amount: Number(e.target.value) })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-num" />
                </div>
              </div>
              <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                <button type="button" onClick={() => setJModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
                <button type="submit" className="h-8 px-4 bg-[#126AB2] hover:bg-[#0E5590] text-white font-semibold rounded-lg">Posting AJP</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  /* ==================== 10. SALDO AWAL PERKIRAAN ==================== */
  if (section === 'akuntan_saldo_perkiraan') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h1 className="text-base font-bold text-slate-900">Saldo Awal Perkiraan</h1>
            <p className="text-xs text-slate-500">Tetapkan saldo awal masing-masing akun COA sebelum transaksi berjalan</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              const entries = Object.entries(saldoDrafts);
              for (const [code, val] of entries) {
                const existingRec = bundle.moduleRecords.find(
                  (r) => r.module === 'lainnya' && r.status === 'akuntan_saldo_awal' && r.code === code,
                );
                const accName = coaList.find((c) => c.code === code)?.name || code;
                await onSaveModule(
                  {
                    module: 'lainnya',
                    code,
                    title: `Saldo Awal ${accName}`,
                    partnerName: code,
                    status: 'akuntan_saldo_awal',
                    amount: Number(val) || 0,
                    date: todayDateInput(),
                  },
                  existingRec?.id,
                );
              }
              setSaldoDrafts({});
            }}
            disabled={Object.keys(saldoDrafts).length === 0}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-bold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg disabled:opacity-45"
          >
            <Save className="w-3.5 h-3.5" /> Simpan Perubahan ({Object.keys(saldoDrafts).length})
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                <th className="px-4 py-2.5">Kode</th>
                <th className="px-4 py-2.5">Nama Perkiraan</th>
                <th className="px-4 py-2.5">Kelompok</th>
                <th className="px-4 py-2.5 text-right w-52">Saldo Awal (Rp)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {coaList.map((a) => {
                const val = saldoDrafts[a.code] ?? a.openingBalance;
                return (
                  <tr key={a.code} className="hover:bg-slate-50">
                    <td className="px-4 py-2 font-num tabular-nums font-bold text-[#126AB2]">{a.code}</td>
                    <td className="px-4 py-2 font-semibold text-slate-900">{a.name}</td>
                    <td className="px-4 py-2 text-slate-600">{a.group}</td>
                    <td className="px-4 py-2 text-right">
                      <input
                        type="number"
                        value={val}
                        onChange={(e) => setSaldoDrafts((prev) => ({ ...prev, [a.code]: Number(e.target.value) }))}
                        className="w-40 h-8 px-2.5 border border-slate-200 rounded-lg text-right font-num font-bold focus:outline-none focus:border-[#126AB2]"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  /* ==================== 11 & 12. SALDO AWAL HUTANG & PIUTANG ==================== */
  if (section === 'akuntan_saldo_hutang' || section === 'akuntan_saldo_piutang') {
    const isHutang = section === 'akuntan_saldo_hutang';
    const statusTag = isHutang ? 'saldo_awal_hutang' : 'saldo_awal_piutang';
    const list = bundle.moduleRecords.filter((r) => r.module === 'lainnya' && r.status === statusTag);
    const partnerBalTotal = isHutang
      ? bundle.suppliers.reduce((a, b) => a + (b.payableBalance || 0), 0)
      : bundle.customers.reduce((a, b) => a + (b.receivableBalance || 0), 0);
    const initTotal = list.reduce((a, b) => a + b.amount, 0);

    return (
      <div className="space-y-3">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h1 className="text-base font-bold text-slate-900">{isHutang ? 'Saldo Awal Hutang' : 'Saldo Awal Piutang'}</h1>
              <p className="text-xs text-slate-500">Catat saldo awal {isHutang ? 'hutang ke supplier' : 'piutang dari pelanggan'} saat migrasi sistem</p>
            </div>
            <div className="text-right">
              <div className="text-[10.5px] text-slate-500">Total Saldo Awal + Berjalan</div>
              <div className={`text-base font-extrabold font-num tabular-nums ${isHutang ? 'text-red-600' : 'text-amber-600'}`}>
                {formatRupiah(initTotal + partnerBalTotal)}
              </div>
            </div>
          </div>

          <DataToolbar
            addLabel={isHutang ? 'Tambah Saldo Awal Hutang' : 'Tambah Saldo Awal Piutang'}
            onAdd={() => {
              setDebtInitForm({
                partner: isHutang ? bundle.suppliers[0]?.name || '' : bundle.customers[0]?.name || '',
                code: generateInvoiceNo(isHutang ? 'SAH' : 'SAP'),
                amount: 0,
                dueDate: todayDateInput(),
                note: '',
              });
              setDebtInitModalOpen(true);
            }}
            search={search}
            onSearchChange={setSearch}
            onExportExcel={() =>
              downloadExcelXlsx(
                `akuntan-${section}.xlsx`,
                ['No. Bukti', 'Pihak', 'Jatuh Tempo', 'Nominal', 'Keterangan'],
                list.map((r) => [r.code, r.partnerName || '', r.dueDate || '', r.amount, r.note || '']),
              )
            }
          />

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                  <th className="px-4 py-2.5">No. Referensi</th>
                  <th className="px-4 py-2.5">{isHutang ? 'Supplier' : 'Pelanggan'}</th>
                  <th className="px-4 py-2.5">Jatuh Tempo</th>
                  <th className="px-4 py-2.5">Catatan</th>
                  <th className="px-4 py-2.5 text-right">Nominal Saldo Awal</th>
                  <th className="px-4 py-2.5 text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-num tabular-nums font-bold text-[#126AB2]">{r.code}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{r.partnerName}</td>
                    <td className="px-4 py-2.5 text-slate-500">{r.dueDate || '-'}</td>
                    <td className="px-4 py-2.5 text-slate-600">{r.note || '-'}</td>
                    <td className="px-4 py-2.5 text-right font-num tabular-nums font-bold">{formatRupiah(r.amount)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button type="button" onClick={() => void onDeleteModule(r.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                    </td>
                  </tr>
                ))}
                {list.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-400">Belum ada catatan {isHutang ? 'saldo awal hutang' : 'saldo awal piutang'}.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {debtInitModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onSaveModule({
                  module: 'lainnya',
                  code: debtInitForm.code,
                  title: `${isHutang ? 'Saldo Awal Hutang' : 'Saldo Awal Piutang'} — ${debtInitForm.partner}`,
                  partnerName: debtInitForm.partner,
                  status: statusTag,
                  amount: Math.max(0, Number(debtInitForm.amount) || 0),
                  date: todayDateInput(),
                  dueDate: debtInitForm.dueDate,
                  note: debtInitForm.note,
                });
                setDebtInitModalOpen(false);
              }}
              className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden text-xs"
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold">Tambah {isHutang ? 'Saldo Awal Hutang' : 'Saldo Awal Piutang'}</h3>
                <button type="button" onClick={() => setDebtInitModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
              </div>
              <div className="p-4 space-y-3">
                <div>
                  <label className="font-semibold text-slate-600">{isHutang ? 'Nama Supplier *' : 'Nama Pelanggan *'}</label>
                  <input required value={debtInitForm.partner} onChange={(e) => setDebtInitForm({ ...debtInitForm, partner: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-600">No. Bukti</label>
                    <input required value={debtInitForm.code} onChange={(e) => setDebtInitForm({ ...debtInitForm, code: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-num tabular-nums" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Jatuh Tempo</label>
                    <input type="date" value={debtInitForm.dueDate} onChange={(e) => setDebtInitForm({ ...debtInitForm, dueDate: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                  </div>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Nominal Saldo Awal (Rp)</label>
                  <input type="number" min="1" required value={debtInitForm.amount} onChange={(e) => setDebtInitForm({ ...debtInitForm, amount: Number(e.target.value) })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-num tabular-nums" />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Catatan</label>
                  <input value={debtInitForm.note} onChange={(e) => setDebtInitForm({ ...debtInitForm, note: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                <button type="button" onClick={() => setDebtInitModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
                <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  /* ==================== 13 & 14. SETTING PERKIRAAN & SETTING ARUS KAS ==================== */
  if (section === 'akuntan_setting_perkiraan' || section === 'akuntan_setting_aruskas') {
    const isPerkiraan = section === 'akuntan_setting_perkiraan';
    const saveSettings = async (e: React.FormEvent) => {
      e.preventDefault();
      await onSaveModule(
        {
          module: 'app_settings',
          code: 'AKUNTAN_SETTINGS',
          title: 'Pengaturan Akuntansi & Perkiraan',
          status: 'aktif',
          amount: 0,
          date: todayDateInput(),
          payloadJson: JSON.stringify(cfgForm),
        },
        settingsData.recordId,
      );
    };

    return (
      <form onSubmit={saveSettings} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 max-w-3xl shadow-xs">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <span className="w-9 h-9 rounded-lg bg-blue-50 text-[#126AB2] flex items-center justify-center">
            {isPerkiraan ? <Sliders className="w-4 h-4" /> : <Settings className="w-4 h-4" />}
          </span>
          <div>
            <h1 className="text-base font-bold text-slate-900">
              {isPerkiraan ? 'Setting Perkiraan (Default Mapping Akun)' : 'Setting Arus Kas'}
            </h1>
            <p className="text-xs text-slate-500">
              {isPerkiraan
                ? 'Tentukan akun otomatis yang diposting saat transaksi kasir, pembelian & pajak berjalan'
                : 'Konfigurasi metode laporan arus kas dan akun operasional default'}
            </p>
          </div>
        </div>

        {isPerkiraan ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            {(
              [
                ['salesAccount', 'Akun Pendapatan Penjualan'],
                ['hppAccount', 'Akun HPP (Harga Pokok)'],
                ['inventoryAccount', 'Akun Persediaan Barang'],
                ['cashAccount', 'Akun Kas Utama'],
                ['receivableAccount', 'Akun Piutang Usaha'],
                ['payableAccount', 'Akun Hutang Usaha'],
                ['taxAccount', 'Akun PPN Keluaran'],
                ['retainedEarningsAccount', 'Akun Laba Ditahan (Tutup Tahun)'],
              ] as Array<[keyof AkuntanSettingsConfig, string]>
            ).map(([field, label]) => (
              <div key={field}>
                <label className="font-semibold text-slate-700">{label}</label>
                <select
                  value={String(cfgForm[field])}
                  onChange={(e) => setCfgForm({ ...cfgForm, [field]: e.target.value })}
                  className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white"
                >
                  {coaList.map((c) => (
                    <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="font-semibold text-slate-700">Metode Pelaporan Arus Kas</label>
              <select
                value={cfgForm.cashFlowMethod}
                onChange={(e) => setCfgForm({ ...cfgForm, cashFlowMethod: e.target.value as 'Langsung' | 'Tidak Langsung' })}
                className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white"
              >
                <option value="Langsung">Metode Langsung (Direct Cash Flow)</option>
                <option value="Tidak Langsung">Metode Tidak Langsung (Indirect)</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700">Akun Kas Default Arus Kas</label>
              <select
                value={cfgForm.defaultOpAccount}
                onChange={(e) => setCfgForm({ ...cfgForm, defaultOpAccount: e.target.value })}
                className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white"
              >
                {bundle.cashAccounts.map((a) => (
                  <option key={a.id} value={a.name}>{a.name}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-slate-100 flex justify-end">
          <button type="submit" className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-bold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg">
            <Save className="w-3.5 h-3.5" /> Simpan Pengaturan
          </button>
        </div>
      </form>
    );
  }

  /* ==================== 15. KATEGORI ARUS KAS ==================== */
  if (section === 'akuntan_kategori_aruskas') {
    const custom = bundle.moduleRecords.filter((r) => r.module === 'lainnya' && r.status === 'kategori_aruskas');
    return (
      <div className="space-y-3">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h1 className="text-base font-bold text-slate-900">Kategori Arus Kas</h1>
              <p className="text-xs text-slate-500">Klasifikasi kategori kas masuk/keluar: Operasional, Investasi, Pendanaan</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCatAkForm({ code: `AK-${String(custom.length + 10).padStart(2, '0')}`, name: '', group: 'Operasional (Masuk)' });
                setCatAkModalOpen(true);
              }}
              className="inline-flex items-center gap-1 h-8 px-3 text-xs font-bold text-white bg-[#126AB2] rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Kategori
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
                  <th className="px-4 py-2.5">Kode</th>
                  <th className="px-4 py-2.5">Nama Kategori Arus Kas</th>
                  <th className="px-4 py-2.5">Aktivitas</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {DEFAULT_ARUSKAS_CATEGORIES.map((d) => (
                  <tr key={d.code} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-num tabular-nums font-bold text-slate-600">{d.code}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{d.name}</td>
                    <td className="px-4 py-2.5"><span className="px-2 py-0.5 rounded bg-slate-100 font-semibold text-[10.5px]">{d.group}</span></td>
                    <td className="px-4 py-2.5 text-right text-slate-400 text-[11px]">Bawaan</td>
                  </tr>
                ))}
                {custom.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-num tabular-nums font-bold text-[#126AB2]">{c.code}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{c.title}</td>
                    <td className="px-4 py-2.5"><span className="px-2 py-0.5 rounded bg-blue-50 text-[#126AB2] font-semibold text-[10.5px]">{c.partnerName}</span></td>
                    <td className="px-4 py-2.5 text-right">
                      <button type="button" onClick={() => void onDeleteModule(c.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {catAkModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onSaveModule({
                  module: 'lainnya',
                  code: catAkForm.code,
                  title: catAkForm.name,
                  partnerName: catAkForm.group,
                  status: 'kategori_aruskas',
                  amount: 0,
                  date: todayDateInput(),
                });
                setCatAkModalOpen(false);
              }}
              className="bg-white rounded-xl border border-slate-200 w-full max-w-md shadow-xl overflow-hidden text-xs"
            >
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold">Tambah Kategori Arus Kas</h3>
                <button type="button" onClick={() => setCatAkModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
              </div>
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-600">Kode</label>
                    <input required value={catAkForm.code} onChange={(e) => setCatAkForm({ ...catAkForm, code: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-num tabular-nums" />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600">Aktivitas</label>
                    <select value={catAkForm.group} onChange={(e) => setCatAkForm({ ...catAkForm, group: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg bg-white">
                      <option value="Operasional (Masuk)">Operasional (Masuk)</option>
                      <option value="Operasional (Keluar)">Operasional (Keluar)</option>
                      <option value="Investasi">Investasi</option>
                      <option value="Pendanaan">Pendanaan</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Nama Kategori *</label>
                  <input required value={catAkForm.name} onChange={(e) => setCatAkForm({ ...catAkForm, name: e.target.value })} className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div className="px-4 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
                <button type="button" onClick={() => setCatAkModalOpen(false)} className="h-8 px-3 border border-slate-200 bg-white rounded-lg">Batal</button>
                <button type="submit" className="h-8 px-4 bg-[#126AB2] text-white font-semibold rounded-lg">Simpan</button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  /* ==================== 16. PROSES TUTUP TAHUN ==================== */
  const closedHistory = bundle.moduleRecords.filter((r) => r.module === 'lainnya' && r.status === 'tutup_tahun');
  const yrSales = bundle.sales.filter((s) => s.paymentStatus !== 'retur' && s.soldAt.startsWith(closingYear));
  const yrRev = yrSales.reduce((a, b) => a + b.grandTotal, 0);
  const yrHpp = yrSales.reduce((a, b) => a + b.costTotal, 0);
  const yrExp = bundle.cashFlows
    .filter((c) => c.flowType === 'keluar' && c.transactedAt.startsWith(closingYear) && c.category !== 'Pembelian Stok')
    .reduce((a, b) => a + b.amount, 0);
  const yrNetProfit = yrRev - yrHpp - yrExp;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </span>
            <div>
              <h1 className="text-base font-bold text-slate-900">Proses Tutup Tahun Buku (Closing Period)</h1>
              <p className="text-xs text-slate-500">Hitung laba/rugi bersih tahun buku dan pindahkan ke Laba Ditahan</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600">Tahun Buku:</span>
            <input
              type="number"
              value={closingYear}
              onChange={(e) => setClosingYear(e.target.value)}
              className="w-24 h-8 px-2.5 border border-slate-200 rounded-lg font-num tabular-nums font-bold text-center"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="text-[11px] text-slate-500">Total Pendapatan ({closingYear})</div>
            <div className="text-base font-extrabold font-num tabular-nums text-[#126AB2] mt-0.5">{formatRupiah(yrRev)}</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="text-[11px] text-slate-500">Total HPP ({closingYear})</div>
            <div className="text-base font-extrabold font-num tabular-nums text-slate-800 mt-0.5">{formatRupiah(yrHpp)}</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
            <div className="text-[11px] text-slate-500">Beban Operasional ({closingYear})</div>
            <div className="text-base font-extrabold font-num tabular-nums text-red-600 mt-0.5">{formatRupiah(yrExp)}</div>
          </div>
          <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/60">
            <div className="text-[11px] text-emerald-700 font-semibold">Laba Bersih Tahun Buku</div>
            <div className={`text-base font-extrabold font-num tabular-nums mt-0.5 ${yrNetProfit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
              {formatRupiah(yrNetProfit)}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center pt-1">
          <input
            value={closingNote}
            onChange={(e) => setClosingNote(e.target.value)}
            placeholder="Catatan tutup tahun buku..."
            className="flex-1 h-9 px-3 text-xs border border-slate-200 rounded-lg"
          />
          <button
            type="button"
            onClick={() =>
              void onSaveModule({
                module: 'lainnya',
                code: `TT-${closingYear}`,
                title: `Tutup Tahun Buku ${closingYear}`,
                partnerName: closingYear,
                accountName: settingsData.config.retainedEarningsAccount,
                status: 'tutup_tahun',
                amount: yrNetProfit,
                secondaryAmount: yrRev,
                date: todayDateInput(),
                note: closingNote,
              })
            }
            className="inline-flex items-center justify-center gap-1.5 h-9 px-4 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg whitespace-nowrap"
          >
            <CheckCircle2 className="w-4 h-4" /> Eksekusi Tutup Tahun {closingYear}
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200 text-xs font-bold text-slate-800 uppercase tracking-wider">
          Riwayat Proses Tutup Tahun
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 text-[10.5px] font-bold uppercase text-slate-500 border-b border-slate-200 text-left">
              <th className="px-4 py-2.5">Kode</th>
              <th className="px-4 py-2.5">Tahun Buku</th>
              <th className="px-4 py-2.5">Tanggal Tutup</th>
              <th className="px-4 py-2.5">Akun Tujuan</th>
              <th className="px-4 py-2.5 text-right">Laba Ditahan</th>
              <th className="px-4 py-2.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {closedHistory.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="px-4 py-2.5 font-num tabular-nums font-bold text-[#126AB2]">{r.code}</td>
                <td className="px-4 py-2.5 font-semibold">{r.title}</td>
                <td className="px-4 py-2.5 text-slate-500">{formatDate(r.date)}</td>
                <td className="px-4 py-2.5 font-num tabular-nums">{r.accountName || '3102'}</td>
                <td className="px-4 py-2.5 text-right font-num tabular-nums font-bold text-emerald-600">{formatRupiah(r.amount)}</td>
                <td className="px-4 py-2.5 text-right">
                  <button type="button" onClick={() => void onDeleteModule(r.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                </td>
              </tr>
            ))}
            {closedHistory.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Belum ada proses tutup tahun yang dijalankan.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
