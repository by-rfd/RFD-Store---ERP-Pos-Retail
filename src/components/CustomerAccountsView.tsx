import {
  Award,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Phone,
  Receipt,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  computeMemberTier,
  normalizePhone,
  parseCustomerAccount,
  parseEReceipt,
  type CustomerAccountPayload,
  type EReceiptPayload,
} from '../lib/customerAccountUtils';
import { downloadExcelXlsx } from '../lib/excelUtils';
import { formatDate, formatNumber, formatRupiah } from '../lib/format';
import type { Customer, ModuleRecord, Sale, StoreProfile } from '../types';
import { DataToolbar } from './DataToolbar';

interface EnrichedCustomerAccount {
  record: ModuleRecord;
  account: CustomerAccountPayload;
  linkedCustomer?: Customer;
  points: number;
  tier: 'NEWBIE' | 'SILVER' | 'GOLD' | 'PLATINUM';
  onlineOrderCount: number;
  eReceiptCount: number;
  memberEReceipts: Array<{ record: ModuleRecord; receipt: EReceiptPayload }>;
}

interface CustomerAccountsViewProps {
  store: StoreProfile;
  records: ModuleRecord[];
  customers: Customer[];
  sales: Sale[];
  onSaveAccount: (params: {
    id?: string;
    customerId?: string;
    name: string;
    phone: string;
    email?: string;
    address?: string;
    pin: string;
    status: 'aktif' | 'nonaktif';
    stars?: number;
    stamps?: number;
    tier?: 'NEWBIE' | 'SILVER' | 'GOLD' | 'PLATINUM';
  }) => Promise<void>;
  onDeleteAccount: (id: string) => Promise<void>;
  onSendEReceipt: (sale: Sale, targetCustomer?: Customer, targetAccountId?: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}

export function CustomerAccountsView({
  store,
  records,
  customers,
  sales,
  onSaveAccount,
  onDeleteAccount,
  onSendEReceipt,
  onRefresh,
}: CustomerAccountsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'aktif' | 'nonaktif'>('all');
  const [selectedId, setSelectedId] = useState('');
  const [showPinMap, setShowPinMap] = useState<Record<string, boolean>>({});

  // Create/Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<EnrichedCustomerAccount | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    customerId: '',
    name: '',
    phone: '',
    email: '',
    address: '',
    pin: '123456',
    status: 'aktif' as 'aktif' | 'nonaktif',
    stars: '0',
    stamps: '0',
    tier: 'NEWBIE' as 'NEWBIE' | 'SILVER' | 'GOLD' | 'PLATINUM',
  });

  // E-Receipt Drawer/Modal
  const [receiptsModalEntry, setReceiptsModalEntry] = useState<EnrichedCustomerAccount | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<EReceiptPayload | null>(null);
  const [sendingSaleId, setSendingSaleId] = useState('');

  const allEReceipts = useMemo(
    () =>
      records
        .filter((r) => r.module === 'e_receipt')
        .map((r) => ({ record: r, receipt: parseEReceipt(r) }))
        .filter((x): x is { record: ModuleRecord; receipt: EReceiptPayload } => x.receipt !== null)
        .sort((a, b) => (b.receipt.soldAt || '').localeCompare(a.receipt.soldAt || '')),
    [records],
  );

  const onlineOrders = useMemo(
    () => records.filter((r) => r.module === 'website_order'),
    [records],
  );

  const enrichedAccounts = useMemo<EnrichedCustomerAccount[]>(() => {
    const out: EnrichedCustomerAccount[] = [];
    for (const rec of records) {
      if (rec.module !== 'customer_account') continue;
      const acc = parseCustomerAccount(rec);
      if (!acc) continue;
      const phoneNorm = normalizePhone(acc.phone);
      const linkedCustomer =
        customers.find((c) => acc.customerId && c.id === acc.customerId) ||
        customers.find((c) => phoneNorm && normalizePhone(c.phone) === phoneNorm) ||
        customers.find((c) => acc.customerCode && c.code === acc.customerCode);

      const memberEReceipts = allEReceipts.filter(({ receipt }) => {
        if (receipt.accountId && receipt.accountId === rec.id) return true;
        if (linkedCustomer && receipt.customerId && receipt.customerId === linkedCustomer.id) return true;
        if (phoneNorm && normalizePhone(receipt.customerPhone) === phoneNorm) return true;
        return false;
      });

      const memberOnlineOrders = onlineOrders.filter((o) => {
        if (phoneNorm && (o.note || '').replace(/[^0-9]/g, '').includes(phoneNorm.slice(1))) return true;
        if (o.partnerName && o.partnerName.toLowerCase() === acc.name.toLowerCase()) return true;
        return false;
      });

      const points = linkedCustomer?.points ?? 0;
      const tier = computeMemberTier(points, memberOnlineOrders.length + memberEReceipts.length);
      out.push({
        record: rec,
        account: acc,
        linkedCustomer,
        points,
        tier: acc.tier !== 'NEWBIE' ? acc.tier : tier,
        onlineOrderCount: memberOnlineOrders.length,
        eReceiptCount: memberEReceipts.length,
        memberEReceipts,
      });
    }
    return out.sort((a, b) => (b.account.joinedAt || '').localeCompare(a.account.joinedAt || ''));
  }, [records, customers, allEReceipts, onlineOrders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedAccounts.filter((entry) => {
      if (statusFilter !== 'all' && entry.account.status !== statusFilter) return false;
      if (!q) return true;
      return (
        entry.account.name.toLowerCase().includes(q) ||
        entry.account.phone.toLowerCase().includes(q) ||
        entry.record.code.toLowerCase().includes(q) ||
        (entry.linkedCustomer?.code || '').toLowerCase().includes(q)
      );
    });
  }, [enrichedAccounts, search, statusFilter]);

  const selected = filtered.find((e) => e.record.id === selectedId) || null;

  const kpis = useMemo(() => {
    const total = enrichedAccounts.length;
    const active = enrichedAccounts.filter((e) => e.account.status === 'aktif').length;
    const totalPoints = enrichedAccounts.reduce((a, b) => a + b.points, 0);
    const totalEReceipts = allEReceipts.length;
    return { total, active, totalPoints, totalEReceipts };
  }, [enrichedAccounts, allEReceipts]);

  const openNew = () => {
    setEditingEntry(null);
    setForm({
      customerId: '',
      name: '',
      phone: '',
      email: '',
      address: '',
      pin: '123456',
      status: 'aktif',
      stars: '0',
      stamps: '0',
      tier: 'NEWBIE',
    });
    setFormOpen(true);
  };

  const openEdit = (entry: EnrichedCustomerAccount) => {
    setEditingEntry(entry);
    setForm({
      customerId: entry.linkedCustomer?.id || entry.account.customerId || '',
      name: entry.account.name,
      phone: entry.account.phone,
      email: entry.account.email || '',
      address: entry.account.address || entry.linkedCustomer?.address || '',
      pin: entry.account.pin || '123456',
      status: entry.account.status,
      stars: String(entry.account.stars || 0),
      stamps: String(entry.account.stamps || 0),
      tier: entry.tier,
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) return;
    setSaving(true);
    try {
      await onSaveAccount({
        id: editingEntry?.record.id,
        customerId: form.customerId || undefined,
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        pin: form.pin.trim() || '123456',
        status: form.status,
        stars: Math.max(0, Number(form.stars) || 0),
        stamps: Math.max(0, Number(form.stamps) || 0),
        tier: form.tier,
      });
      setFormOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = () => {
    downloadExcelXlsx(
      'akun-pelanggan-rfd-store',
      ['Kode Akun', 'Kode Member', 'Nama', 'No. HP', 'Email', 'Tier', 'R-Poin', 'Order Web', 'E-Receipt', 'Status', 'Tgl Daftar'],
      filtered.map((e) => [
        e.record.code,
        e.linkedCustomer?.code || e.account.customerCode || '-',
        e.account.name,
        e.account.phone,
        e.account.email || '-',
        e.tier,
        e.points,
        e.onlineOrderCount,
        e.eReceiptCount,
        e.account.status,
        formatDate(e.account.joinedAt),
      ]),
      'Akun Pelanggan',
    );
  };

  const unlinkedSalesForEntry = useMemo(() => {
    if (!receiptsModalEntry) return [];
    const existingInv = new Set(receiptsModalEntry.memberEReceipts.map((x) => x.receipt.invoiceNo));
    return sales
      .filter((s) => {
        if (existingInv.has(s.invoiceNo)) return false;
        if (receiptsModalEntry.linkedCustomer && s.customerId === receiptsModalEntry.linkedCustomer.id) return true;
        return s.customerName.toLowerCase() === receiptsModalEntry.account.name.toLowerCase();
      })
      .slice(0, 10);
  }, [receiptsModalEntry, sales]);

  const tierBadgeClass = (tier: string) => {
    if (tier === 'PLATINUM') return 'bg-slate-900 text-[#FDD604] border-slate-700';
    if (tier === 'GOLD') return 'bg-[#FFF7CC] text-[#92400E] border-amber-300';
    if (tier === 'SILVER') return 'bg-[#EDF5FC] text-[#126AB2] border-blue-200';
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <DataToolbar
          addLabel="Tambah Akun"
          addShortcut="F3"
          onAdd={openNew}
          canEdit={Boolean(selected)}
          onEdit={selected ? () => openEdit(selected) : undefined}
          canDelete={Boolean(selected)}
          onDelete={selected ? () => void onDeleteAccount(selected.record.id) : undefined}
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari nama, no HP, atau kode member..."
          onExportExcel={handleExportExcel}
        />

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 p-3 bg-[#F4F7FB] border-b border-slate-200">
          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>Total Akun Member</span>
              <UserCheck className="w-4 h-4 text-[#126AB2]" />
            </div>
            <div className="text-xl font-num font-black text-slate-900 mt-1">{formatNumber(kpis.total)}</div>
            <div className="text-[10.5px] text-slate-500">Terhubung otomatis ke Master Member</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>Akun Aktif</span>
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-xl font-num font-black text-emerald-700 mt-1">{formatNumber(kpis.active)}</div>
            <div className="text-[10.5px] text-slate-500">Siap belanja &amp; terima E-Receipt</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>Total R-Poin Member</span>
              <Award className="w-4 h-4 text-[#EC248C]" />
            </div>
            <div className="text-xl font-num font-black text-[#EC248C] mt-1">{formatNumber(kpis.totalPoints)}</div>
            <div className="text-[10.5px] text-slate-500">Sinkron real-time dengan Kasir POS</div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>E-Receipt Terkirim</span>
              <Receipt className="w-4 h-4 text-[#126AB2]" />
            </div>
            <div className="text-xl font-num font-black text-[#126AB2] mt-1">{formatNumber(kpis.totalEReceipts)}</div>
            <div className="text-[10.5px] text-slate-500">Retensi riwayat struk 90 hari</div>
          </div>
        </div>

        {/* Status Filter Strip */}
        <div className="px-3.5 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            {(['all', 'aktif', 'nonaktif'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded-lg font-bold capitalize border transition-colors ${
                  statusFilter === st
                    ? 'bg-[#126AB2] text-white border-[#126AB2]'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {st === 'all' ? 'Semua Akun' : st}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-slate-500">
              Menampilkan <strong className="font-num text-slate-800">{filtered.length}</strong> akun pelanggan
            </span>
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-[#EDF5FC] text-[#126AB2] font-semibold text-[11px]"
            >
              <RefreshCw className="w-3 h-3" /> Segarkan
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#EDF5FC] border-b border-blue-200/80 text-[11px] font-bold text-[#0B4575] uppercase tracking-wider">
              <tr>
                <th className="px-3.5 py-2.5">Kode Akun / Member</th>
                <th className="px-3.5 py-2.5">Nama Pelanggan</th>
                <th className="px-3.5 py-2.5">No. HP / WhatsApp</th>
                <th className="px-3.5 py-2.5">Level &amp; Star</th>
                <th className="px-3.5 py-2.5 text-right">R-Poin</th>
                <th className="px-3.5 py-2.5 text-center">Order / E-Receipt</th>
                <th className="px-3.5 py-2.5">PIN</th>
                <th className="px-3.5 py-2.5">Status</th>
                <th className="px-3.5 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                    <Users className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    <div>Belum ada Akun Pelanggan terdaftar.</div>
                    <div className="text-[11px] mt-0.5">
                      Klik &ldquo;Tambah Akun&rdquo; atau biarkan pembeli mendaftar langsung di Website Order.
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((entry) => {
                  const isSel = entry.record.id === selectedId;
                  const pinShown = !!showPinMap[entry.record.id];
                  return (
                    <tr
                      key={entry.record.id}
                      onClick={() => setSelectedId(entry.record.id)}
                      className={`cursor-pointer transition-colors ${
                        isSel ? 'bg-[#EDF5FC]/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <div className="font-num font-bold text-[#126AB2]">{entry.record.code}</div>
                        <div className="text-[10.5px] font-num text-slate-500">
                          {entry.linkedCustomer?.code || entry.account.customerCode || 'Belum tertaut'}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-bold text-slate-900">{entry.account.name}</div>
                        <div className="text-[10.5px] text-slate-500 truncate max-w-[200px]">
                          {entry.account.email || entry.account.address || `Gabung ${formatDate(entry.account.joinedAt)}`}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 font-num font-semibold text-slate-700 whitespace-nowrap">
                        {entry.account.phone || '-'}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${tierBadgeClass(entry.tier)}`}>
                          <Sparkles className="w-2.5 h-2.5" /> {entry.tier}
                        </span>
                        <div className="text-[10.5px] text-slate-500 mt-0.5 font-num">
                          <Star className="w-3 h-3 inline text-amber-500 mr-0.5" />
                          {entry.account.stars} Star · {entry.account.stamps} Stamp
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-num font-black text-[#EC248C] whitespace-nowrap">
                        {formatNumber(entry.points)} pt
                      </td>
                      <td className="px-3.5 py-2.5 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setReceiptsModalEntry(entry);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EDF5FC] hover:bg-blue-100 text-[#126AB2] font-bold text-[11px] border border-blue-200/70"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span className="font-num">{entry.eReceiptCount} E-Receipt</span>
                          <span className="text-slate-400">·</span>
                          <span className="font-num text-slate-700">{entry.onlineOrderCount} Web</span>
                        </button>
                      </td>
                      <td className="px-3.5 py-2.5 font-num whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <span>{pinShown ? entry.account.pin : '••••••'}</span>
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setShowPinMap((prev) => ({ ...prev, [entry.record.id]: !prev[entry.record.id] }));
                            }}
                            className="p-0.5 text-slate-400 hover:text-[#126AB2]"
                            title="Lihat/Sembunyikan PIN"
                          >
                            {pinShown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            entry.account.status === 'aktif'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border border-slate-200'
                          }`}
                        >
                          {entry.account.status}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            openEdit(entry);
                          }}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-[#EDF5FC] text-[#126AB2] font-bold text-[11px]"
                        >
                          Kelola
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah / Edit Akun Pelanggan */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl text-xs"
          >
            <div className="px-5 py-3.5 bg-[#126AB2] text-white flex items-center justify-between">
              <div className="font-bold text-sm flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#FDD604]" />
                {editingEntry ? 'Kelola Akun Pelanggan' : 'Buat Akun Pelanggan & Member'}
              </div>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1 hover:bg-white/15 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 max-h-[75vh] overflow-y-auto">
              {!editingEntry && customers.length > 0 && (
                <div>
                  <label className="font-semibold text-slate-600">Tautkan ke Pelanggan Existing (opsional)</label>
                  <select
                    value={form.customerId}
                    onChange={(e) => {
                      const cid = e.target.value;
                      const c = customers.find((x) => x.id === cid);
                      setForm((prev) => ({
                        ...prev,
                        customerId: cid,
                        name: c ? c.name : prev.name,
                        phone: c?.phone || prev.phone,
                        address: c?.address || prev.address,
                      }));
                    }}
                    className="mt-1 w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="">-- Buat Member Baru Otomatis --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.name} ({c.phone || 'Tanpa HP'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-600">Nama Lengkap *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Nama pembeli / member"
                    className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">No. HP / WhatsApp *</label>
                  <div className="relative mt-1">
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      required
                      value={form.phone}
                      onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="08xxxxxxxxxx"
                      className="w-full h-9 pl-8 pr-3 border border-slate-200 rounded-lg font-num"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-600">Email (opsional)</label>
                  <div className="relative mt-1">
                    <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                      placeholder="email@contoh.com"
                      className="w-full h-9 pl-8 pr-3 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">PIN Login Pelanggan (4-6 digit) *</label>
                  <div className="relative mt-1">
                    <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      required
                      value={form.pin}
                      onChange={(e) => setForm((p) => ({ ...p, pin: e.target.value }))}
                      placeholder="123456"
                      maxLength={10}
                      className="w-full h-9 pl-8 pr-3 border border-slate-200 rounded-lg font-num font-bold"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-600">Alamat Pengiriman</label>
                <input
                  value={form.address}
                  onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Alamat lengkap pelanggan"
                  className="mt-1 w-full h-9 px-3 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <div>
                  <label className="font-semibold text-slate-600">Level Member</label>
                  <select
                    value={form.tier}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, tier: e.target.value as 'NEWBIE' | 'SILVER' | 'GOLD' | 'PLATINUM' }))
                    }
                    className="mt-1 w-full h-9 px-2 border border-slate-200 rounded-lg font-bold"
                  >
                    <option value="NEWBIE">NEWBIE</option>
                    <option value="SILVER">SILVER</option>
                    <option value="GOLD">GOLD</option>
                    <option value="PLATINUM">PLATINUM</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-600">RFD Star</label>
                  <input
                    type="number"
                    min={0}
                    value={form.stars}
                    onChange={(e) => setForm((p) => ({ ...p, stars: e.target.value }))}
                    className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-num text-right"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Stamp</label>
                  <input
                    type="number"
                    min={0}
                    value={form.stamps}
                    onChange={(e) => setForm((p) => ({ ...p, stamps: e.target.value }))}
                    className="mt-1 w-full h-9 px-2.5 border border-slate-200 rounded-lg font-num text-right"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as 'aktif' | 'nonaktif' }))}
                    className="mt-1 w-full h-9 px-2 border border-slate-200 rounded-lg font-bold"
                  >
                    <option value="aktif">Aktif</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 font-semibold hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[#126AB2] hover:bg-[#0D528C] text-white font-bold disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : 'Simpan Akun Member'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal E-Receipt Member & Kirim Struk Digital */}
      {receiptsModalEntry && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-3.5 bg-[#126AB2] text-white flex items-center justify-between">
              <div>
                <div className="font-bold text-sm flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#FDD604]" /> E-Receipt Member — {receiptsModalEntry.account.name}
                </div>
                <div className="text-[11px] text-blue-100">
                  {receiptsModalEntry.account.phone} · {receiptsModalEntry.linkedCustomer?.code || receiptsModalEntry.record.code}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReceiptsModalEntry(null);
                  setPreviewReceipt(null);
                }}
                className="p-1 hover:bg-white/15 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {previewReceipt ? (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setPreviewReceipt(null)}
                    className="text-xs font-bold text-[#126AB2] hover:underline"
                  >
                    ← Kembali ke Daftar E-Receipt
                  </button>
                  <div className="max-w-sm mx-auto bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 font-mono text-[11px]">
                    <div className="text-center border-b border-dashed border-slate-300 pb-2.5">
                      <div className="font-sans font-extrabold text-sm text-[#0B4575]">{previewReceipt.storeName}</div>
                      <div className="text-[10.5px] text-slate-500">{previewReceipt.branchName}</div>
                      <div className="text-[10px] text-slate-400 mt-1">{previewReceipt.invoiceNo} · {formatDate(previewReceipt.soldAt)}</div>
                    </div>
                    <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-2.5">
                      {previewReceipt.items.map((it, idx) => (
                        <div key={idx} className="flex justify-between gap-2">
                          <div>
                            <div className="font-sans font-bold text-slate-800">{it.name}</div>
                            <div className="text-[10px] text-slate-500">
                              {it.qty} {it.unitName} × {formatRupiah(it.unitPrice)}
                            </div>
                          </div>
                          <div className="font-bold text-slate-900">{formatRupiah(it.subtotal)}</div>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-1 text-[11px]">
                      <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span>{formatRupiah(previewReceipt.subtotal)}</span>
                      </div>
                      {previewReceipt.discountTotal > 0 && (
                        <div className="flex justify-between text-[#EC248C]">
                          <span>Diskon</span>
                          <span>-{formatRupiah(previewReceipt.discountTotal)}</span>
                        </div>
                      )}
                      <div className="flex justify-between font-bold text-sm text-[#126AB2] pt-1 border-t border-slate-200">
                        <span>TOTAL</span>
                        <span>{formatRupiah(previewReceipt.grandTotal)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Bayar ({previewReceipt.paymentMethod})</span>
                        <span>{formatRupiah(previewReceipt.paidAmount)}</span>
                      </div>
                      {previewReceipt.pointsEarned > 0 && (
                        <div className="flex justify-between text-emerald-700 font-bold">
                          <span>R-Poin Didapat</span>
                          <span>+{previewReceipt.pointsEarned} pt</span>
                        </div>
                      )}
                    </div>
                    <div className="text-center text-[10px] text-slate-500 border-t border-dashed border-slate-300 pt-2">
                      {previewReceipt.footer || `Terima kasih telah berbelanja di ${store.name}`}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <h4 className="font-bold text-slate-900 mb-2">
                      E-Receipt Terkirim ({receiptsModalEntry.memberEReceipts.length})
                    </h4>
                    {receiptsModalEntry.memberEReceipts.length === 0 ? (
                      <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-slate-400">
                        Belum ada E-Receipt yang dikirim ke akun member ini.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {receiptsModalEntry.memberEReceipts.map(({ record, receipt }) => (
                          <div
                            key={record.id}
                            onClick={() => setPreviewReceipt(receipt)}
                            className="p-3 rounded-xl border border-slate-200 hover:border-[#126AB2] hover:bg-[#EDF5FC]/40 cursor-pointer flex items-center justify-between gap-3"
                          >
                            <div>
                              <div className="font-num font-bold text-[#126AB2]">{receipt.invoiceNo}</div>
                              <div className="text-[11px] text-slate-500">
                                {receipt.branchName} · {formatDate(receipt.soldAt)} · {receipt.paymentMethod}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-num font-extrabold text-slate-900">
                                {formatRupiah(receipt.grandTotal)}
                              </div>
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600">
                                <CheckCircle2 className="w-3 h-3" /> Lihat Struk
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {unlinkedSalesForEntry.length > 0 && (
                    <div className="pt-3 border-t border-slate-200">
                      <h4 className="font-bold text-slate-900 mb-2">
                        Nota Kasir yang Belum Dikirim sebagai E-Receipt
                      </h4>
                      <div className="space-y-2">
                        {unlinkedSalesForEntry.map((s) => (
                          <div
                            key={s.id}
                            className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3"
                          >
                            <div>
                              <div className="font-num font-bold text-slate-800">{s.invoiceNo}</div>
                              <div className="text-[11px] text-slate-500">
                                {formatDate(s.soldAt)} · {s.items.length} item · {formatRupiah(s.grandTotal)}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={sendingSaleId === s.id}
                              onClick={async () => {
                                setSendingSaleId(s.id);
                                try {
                                  await onSendEReceipt(s, receiptsModalEntry.linkedCustomer, receiptsModalEntry.record.id);
                                } finally {
                                  setSendingSaleId('');
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EC248C] hover:bg-[#CE1A78] text-white font-bold text-[11px] disabled:opacity-50"
                            >
                              <Send className="w-3 h-3" />
                              {sendingSaleId === s.id ? 'Mengirim...' : 'Kirim E-Receipt'}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
