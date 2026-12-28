import { Download, Package, Printer } from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { buildAllJournals, buildCoaList, buildWorksheetData, findUnbalancedJournals } from '../lib/accountingEngine';
import { downloadExcelXlsx } from '../lib/excelUtils';
import { downloadCsv, formatDate, formatNumber, formatRupiah } from '../lib/format';
import { downloadElementPdf, printElement, type PrintDesignConfig } from '../lib/printUtils';
import type { StoreBundle } from '../lib/storeService';
import {
  FormalBalanceSheetBody,
  FormalDocumentFrame,
  FormalStatementTable,
  FormalWorksheetTable,
  type FinancialLineItem,
} from './FinancialReportDocument';

export type ReportSuiteKey =
  | 'master'
  | 'penjualan'
  | 'pembelian'
  | 'hutang'
  | 'piutang'
  | 'giro'
  | 'gadai'
  | 'absensi'
  | 'servis'
  | 'stok'
  | 'persediaan'
  | 'labarugi'
  | 'laba_kotor'
  | 'pengeluaran'
  | 'kas'
  | 'point'
  | 'pajak'
  | 'keuangan'
  | 'analisis';

const REPORT_META: Record<ReportSuiteKey, { title: string; subtitle: string; tabs: string[] }> = {
  master: {
    title: 'Laporan Master',
    subtitle: 'Daftar item (harga pokok, harga jual, tanpa harga, bergambar), item lengkap, supplier, pelanggan & sales',
    tabs: ['Daftar Item', 'Daftar Item Lengkap', 'Daftar Supplier', 'Daftar Pelanggan', 'Daftar Sales'],
  },
  penjualan: { title: 'Laporan Penjualan', subtitle: 'Rekap omzet harian, laba kotor, transaksi per pelanggan, barang & metode bayar', tabs: ['Rekap Harian', 'Periode', 'Pelanggan', 'Barang', 'Omset & Laba'] },
  pembelian: { title: 'Laporan Pembelian', subtitle: 'Riwayat faktur supplier, barang masuk, ringkasan supplier & umur hutang', tabs: ['Periode', 'Supplier', 'Barang', 'Umur Hutang'] },
  hutang: { title: 'Laporan Hutang', subtitle: 'Saldo hutang per supplier, analisa umur hutang & riwayat pembayaran', tabs: ['Saldo per Supplier', 'Umur Hutang', 'Daftar Pembayaran'] },
  piutang: { title: 'Laporan Piutang', subtitle: 'Saldo piutang per pelanggan, analisa umur piutang & riwayat penerimaan', tabs: ['Saldo per Pelanggan', 'Umur Piutang', 'Daftar Penerimaan'] },
  giro: { title: 'Laporan Giro', subtitle: 'Posisi giro masuk vs keluar, belum cair & sudah cair', tabs: ['Posisi Giro', 'Belum Cair', 'Sudah Cair'] },
  gadai: { title: 'Laporan Gadai', subtitle: 'Posisi gadai berjalan, jatuh tempo & pendapatan bunga', tabs: ['Gadai Berjalan', 'Jatuh Tempo', 'Pendapatan Gadai'] },
  absensi: { title: 'Laporan Absensi', subtitle: 'Rekap kehadiran karyawan, izin, sakit & log harian', tabs: ['Rekap Karyawan', 'Absensi Harian'] },
  servis: { title: 'Laporan Servis', subtitle: 'Ringkasan servis, antrian unit aktif & pendapatan jasa servis', tabs: ['Ringkasan Servis', 'Antrian Unit', 'Pendapatan'] },
  stok: { title: 'Laporan Stok', subtitle: 'Valuasi persediaan, stok di bawah minimum, item tidak laku, serial/IMEI & kartu mutasi stok', tabs: ['Posisi & Nilai', 'Di Bawah Minimum', 'Kartu Stok', 'Item Tidak Laku', 'Item Serial & History'] },
  persediaan: {
    title: 'Laporan Persediaan',
    subtitle: 'Laporan item masuk, item keluar, stok opname, transfer cabang, tidak laku & stok minimum',
    tabs: ['Item Masuk', 'Item Keluar', 'Opname', 'Transfer', 'Tidak Laku', 'Stok Minimum'],
  },
  labarugi: { title: 'Laporan Labarugi', subtitle: 'Laba bersih akuntansi, akumulasi YTD, margin per barang & penjualan di bawah HPP', tabs: ['Ringkasan Laba Bersih', 'Laba Rugi YTD', 'Laba per Barang', 'Di Bawah HPP'] },
  laba_kotor: {
    title: 'Laporan Laba Kotor Jual',
    subtitle: 'Analisa laba jual rekap faktur, laba jual kotor harian & laba kotor jual per bulan',
    tabs: ['Laba Jual Rekap', 'Laba Jual Kotor Harian', 'Laba Kotor Jual per Bulan'],
  },
  pengeluaran: { title: 'Laporan Pengeluaran', subtitle: 'Ikhtisar per kategori, rincian biaya & anggaran vs realisasi', tabs: ['Ikhtisar', 'Rincian', 'Anggaran vs Realisasi'] },
  kas: {
    title: 'Laporan Kas',
    subtitle: 'Rekap kas masuk / pemasukan, kas keluar / pengeluaran & transfer / mutasi kas antar akun',
    tabs: ['Kas Masuk / Pemasukan', 'Kas Keluar / Pengeluaran', 'Transfer / Mutasi Kas'],
  },
  point: { title: 'Laporan Point Member', subtitle: 'Saldo poin pelanggan, perolehan & riwayat mutasi penukaran', tabs: ['Saldo Point', 'Mutasi Point'] },
  pajak: { title: 'Laporan Pajak (PPN)', subtitle: 'Rekap SPT Masa PPN, faktur keluaran, faktur masukan & ekspor e-Faktur CSV/XML', tabs: ['Rekap SPT Masa', 'Faktur Keluaran', 'Faktur Masukan'] },
  keuangan: { title: 'Laporan Keuangan', subtitle: 'Neraca, Neraca Lajur (Worksheet), Buku Besar, Laba Rugi, Arus Kas Langsung/Tidak Langsung & Cek Jurnal', tabs: ['Neraca', 'Neraca Lajur', 'Buku Besar', 'Laba Rugi', 'Arus Kas', 'Arus Kas Tidak Langsung', 'Neraca Saldo', 'Buku Kas & Bank', 'Jurnal Tidak Seimbang'] },
  analisis: { title: 'Analisis Bisnis', subtitle: 'ABC / Pareto barang, segmentasi RFM pelanggan & saran restock PO', tabs: ['ABC / Pareto', 'Segmentasi RFM', 'Saran PO'] },
};

function isNumericHeader(label: string): boolean {
  return /(qty|jml|jumlah|total|omzet|hpp|laba|nominal|saldo|harga|nilai|diskon|komisi|margin|dpp|ppn|selisih|debit|kredit|biaya|pinjaman|bunga|stok|min|poin|point|porsi|kontribusi|frekuensi|belanja|pembayaran|anggaran|realisasi|sisa|terbayar|rata|order)/i.test(
    label,
  );
}

function computeAgingLabel(dueDate?: string): string {
  if (!dueDate) return 'Tanpa Jatuh Tempo';
  const due = new Date(dueDate).getTime();
  if (Number.isNaN(due)) return dueDate;
  const diffDays = Math.floor((Date.now() - due) / 86400000);
  if (diffDays <= 0) return `Belum Jatuh Tempo (${Math.abs(diffDays)} hr lagi)`;
  if (diffDays <= 7) return `Lewat ${diffDays} hr (1-7 hr)`;
  if (diffDays <= 30) return `Lewat ${diffDays} hr (8-30 hr)`;
  return `Lewat ${diffDays} hr (>30 hr)`;
}

export function ReportsSuiteView({
  reportKey,
  bundle,
  design,
}: {
  reportKey: ReportSuiteKey;
  bundle: StoreBundle;
  design?: PrintDesignConfig;
}) {
  const meta = REPORT_META[reportKey];
  const [tabIdx, setTabIdx] = useState(0);
  const [period, setPeriod] = useState<'hari_ini' | '7_hari' | 'bulan_ini' | 'tahun_ini' | 'semua'>('bulan_ini');
  const [masterItemVariant, setMasterItemVariant] = useState<'hpp' | 'jual' | 'tanpa_harga' | 'bergambar'>('jual');

  const safeTab = meta.tabs[tabIdx] ? tabIdx : 0;
  const activeTab = meta.tabs[safeTab];

  const filterByPeriod = (iso?: string) => {
    if (period === 'semua' || !iso) return true;
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) return true;
    const now = new Date();
    const start = new Date(now);
    if (period === 'hari_ini') start.setHours(0, 0, 0, 0);
    if (period === '7_hari') start.setDate(now.getDate() - 7);
    if (period === 'bulan_ini') {
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
    }
    if (period === 'tahun_ini') {
      start.setMonth(0);
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
    }
    return t >= start.getTime();
  };

  const sales = useMemo(() => bundle.sales.filter((s) => s.paymentStatus !== 'retur' && filterByPeriod(s.soldAt)), [bundle.sales, period]);
  const purchases = useMemo(() => bundle.purchases.filter((p) => filterByPeriod(p.purchasedAt)), [bundle.purchases, period]);
  const cashFlows = useMemo(() => bundle.cashFlows.filter((c) => filterByPeriod(c.transactedAt)), [bundle.cashFlows, period]);

  const omzet = sales.reduce((a, b) => a + b.grandTotal, 0);
  const hpp = sales.reduce((a, b) => a + b.costTotal, 0);
  const biayaOps = cashFlows.filter((c) => c.flowType === 'keluar' && c.category !== 'Pembelian Stok').reduce((a, b) => a + b.amount, 0);
  const totalHutang = bundle.purchases.filter((p) => p.remainingAmount > 0).reduce((a, b) => a + b.remainingAmount, 0);
  const totalPiutang = bundle.sales.filter((s) => s.remainingAmount > 0).reduce((a, b) => a + b.remainingAmount, 0);
  const totalKas = bundle.cashAccounts.filter((a) => a.type !== 'biaya').reduce((a, b) => a + b.balance, 0);
  const totalNilaiStok = bundle.products.filter((p) => !p.isService).reduce((a, b) => a + Math.max(0, b.stock) * b.purchasePrice, 0);

  // Build table headers & rows dynamically per report + tab
  const tableData = useMemo((): {
    headers: string[];
    rows: (string | number)[][];
    displayRows?: ReactNode[][];
    kpis: Array<{ label: string; value: string; tone?: string }>;
  } => {
    if (reportKey === 'master') {
      const goods = bundle.products.filter((p) => !p.isService);
      const baseKpis = [
        { label: 'Total Item / Jasa', value: formatNumber(bundle.products.length), tone: 'text-[#126AB2]' },
        { label: 'Total Supplier', value: formatNumber(bundle.suppliers.length) },
        { label: 'Total Pelanggan', value: formatNumber(bundle.customers.length) },
        { label: 'Total Salesman', value: formatNumber(bundle.salesReps.length) },
      ];

      if (activeTab === 'Daftar Item') {
        if (masterItemVariant === 'hpp') {
          return {
            kpis: baseKpis,
            headers: ['Kode SKU', 'Nama Barang', 'Kategori', 'Satuan', 'Stok', 'Harga Pokok (HPP)', 'Nilai Modal'],
            rows: goods.map((p) => [
              p.sku,
              p.name,
              p.categoryName || '-',
              p.unitName,
              formatNumber(p.stock),
              formatRupiah(p.purchasePrice),
              formatRupiah(Math.max(0, p.stock) * p.purchasePrice),
            ]),
          };
        }
        if (masterItemVariant === 'tanpa_harga') {
          return {
            kpis: baseKpis,
            headers: ['Kode SKU', 'Barcode', 'Nama Barang', 'Kategori', 'Satuan', 'Stok', 'Lokasi Rak'],
            rows: goods.map((p) => [
              p.sku,
              p.barcode || '-',
              p.name,
              p.categoryName || '-',
              p.unitName,
              formatNumber(p.stock),
              p.rackLocation || '-',
            ]),
          };
        }
        if (masterItemVariant === 'bergambar') {
          return {
            kpis: baseKpis,
            headers: ['Foto', 'Kode SKU', 'Nama Barang', 'Kategori', 'Stok', 'Harga Beli', 'Harga Jual'],
            rows: goods.map((p) => [
              p.imageUrl ? 'Ada Gambar' : 'Tanpa Foto',
              p.sku,
              p.name,
              p.categoryName || '-',
              `${formatNumber(p.stock)} ${p.unitName}`,
              formatRupiah(p.purchasePrice),
              formatRupiah(p.sellPrice),
            ]),
            displayRows: goods.map((p) => [
              p.imageUrl ? (
                <img
                  src={p.imageUrl}
                  alt={p.name}
                  className="w-10 h-10 object-cover rounded border border-slate-200 bg-white"
                />
              ) : (
                <div className="w-10 h-10 rounded border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-300">
                  <Package className="w-4 h-4" />
                </div>
              ),
              p.sku,
              p.name,
              p.categoryName || '-',
              `${formatNumber(p.stock)} ${p.unitName}`,
              formatRupiah(p.purchasePrice),
              formatRupiah(p.sellPrice),
            ]),
          };
        }
        return {
          kpis: baseKpis,
          headers: ['Kode SKU', 'Nama Barang', 'Kategori', 'Satuan', 'Stok', 'Harga Jual', 'Harga Grosir'],
          rows: bundle.products.map((p) => [
            p.sku,
            p.name,
            p.categoryName || '-',
            p.unitName,
            p.isService ? 'JASA' : formatNumber(p.stock),
            formatRupiah(p.sellPrice),
            formatRupiah(p.wholesalePrice || p.sellPrice),
          ]),
        };
      }

      if (activeTab === 'Daftar Item Lengkap') {
        return {
          kpis: baseKpis,
          headers: ['Kode SKU', 'Barcode', 'Nama Barang', 'Kategori', 'Satuan', 'Stok', 'Stok Min', 'Harga Beli', 'Harga Jual', 'Harga Grosir', 'Rak', 'Status'],
          rows: bundle.products.map((p) => [
            p.sku,
            p.barcode || '-',
            p.name,
            p.categoryName || '-',
            p.unitName,
            p.isService ? 'JASA' : formatNumber(p.stock),
            formatNumber(p.minStock),
            formatRupiah(p.purchasePrice),
            formatRupiah(p.sellPrice),
            formatRupiah(p.wholesalePrice || 0),
            p.rackLocation || '-',
            p.status.toUpperCase(),
          ]),
        };
      }

      if (activeTab === 'Daftar Supplier') {
        return {
          kpis: [
            { label: 'Total Supplier', value: formatNumber(bundle.suppliers.length), tone: 'text-[#126AB2]' },
            { label: 'Total Hutang Supplier', value: formatRupiah(bundle.suppliers.reduce((a, b) => a + (b.payableBalance || 0), 0)), tone: 'text-red-600' },
          ],
          headers: ['Kode', 'Nama Supplier', 'Telepon', 'Alamat', 'Saldo Hutang'],
          rows: bundle.suppliers.map((s) => [s.code, s.name, s.phone || '-', s.address || '-', formatRupiah(s.payableBalance || 0)]),
        };
      }

      if (activeTab === 'Daftar Pelanggan') {
        return {
          kpis: [
            { label: 'Total Pelanggan', value: formatNumber(bundle.customers.length), tone: 'text-[#126AB2]' },
            { label: 'Pelanggan Member/Grosir', value: formatNumber(bundle.customers.filter((c) => c.memberType !== 'umum').length) },
            { label: 'Total Piutang', value: formatRupiah(bundle.customers.reduce((a, b) => a + (b.receivableBalance || 0), 0)), tone: 'text-amber-600' },
          ],
          headers: ['Kode', 'Nama Pelanggan', 'Telepon', 'Alamat', 'Tipe Member', 'Diskon', 'Poin', 'Piutang'],
          rows: bundle.customers.map((c) => [
            c.code,
            c.name,
            c.phone || '-',
            c.address || '-',
            c.memberType.toUpperCase(),
            `${c.discountPercent || 0}%`,
            formatNumber(c.points || 0),
            formatRupiah(c.receivableBalance || 0),
          ]),
        };
      }

      return {
        kpis: [
          { label: 'Total Sales', value: formatNumber(bundle.salesReps.length), tone: 'text-[#126AB2]' },
          { label: 'Omzet via Sales', value: formatRupiah(sales.filter((s) => s.salesRepId).reduce((a, b) => a + b.grandTotal, 0)), tone: 'text-emerald-600' },
        ],
        headers: ['Kode', 'Nama Sales', 'Telepon', 'Komisi (%)', 'Jml Nota', 'Total Omzet'],
        rows: bundle.salesReps.map((sr) => {
          const matched = sales.filter((s) => s.salesRepId === sr.id);
          return [
            sr.code,
            sr.name,
            sr.phone || '-',
            `${sr.commissionPercent || 0}%`,
            formatNumber(matched.length),
            formatRupiah(matched.reduce((a, b) => a + b.grandTotal, 0)),
          ];
        }),
      };
    }

    if (reportKey === 'kas') {
      const cashIn = cashFlows.filter((c) => c.flowType === 'masuk');
      const cashOut = cashFlows.filter((c) => c.flowType === 'keluar');
      const mutasi = bundle.moduleRecords.filter((r) => r.module === 'mutasi_kas' && filterByPeriod(r.date));
      const totalIn = cashIn.reduce((a, b) => a + b.amount, 0);
      const totalOut = cashOut.reduce((a, b) => a + b.amount, 0);
      const totalMut = mutasi.reduce((a, b) => a + b.amount, 0);

      const baseKpis = [
        { label: 'Total Kas Masuk', value: formatRupiah(totalIn), tone: 'text-emerald-600' },
        { label: 'Total Kas Keluar', value: formatRupiah(totalOut), tone: 'text-red-600' },
        { label: 'Total Transfer / Mutasi', value: formatRupiah(totalMut), tone: 'text-[#126AB2]' },
        { label: 'Saldo Kas & Bank Aktif', value: formatRupiah(totalKas) },
      ];

      if (activeTab === 'Kas Keluar / Pengeluaran') {
        return {
          kpis: baseKpis,
          headers: ['No. Ref', 'Tanggal', 'Akun Kas', 'Kategori', 'Keterangan', 'Nominal Keluar'],
          rows: cashOut.map((c) => [c.refNo, formatDate(c.transactedAt), c.accountName, c.category, c.description || '-', formatRupiah(c.amount)]),
        };
      }

      if (activeTab === 'Transfer / Mutasi Kas') {
        return {
          kpis: baseKpis,
          headers: ['No. Bukti', 'Tanggal', 'Dari Akun', 'Ke Akun', 'Keterangan', 'Nominal Transfer', 'Status'],
          rows: mutasi.map((m) => {
            let fromAcc = m.accountName || '-';
            let toAcc = m.partnerName || '-';
            if (m.payloadJson) {
              try {
                const parsed = JSON.parse(m.payloadJson) as { fromAccountName?: string; toAccountName?: string };
                if (parsed.fromAccountName) fromAcc = parsed.fromAccountName;
                if (parsed.toAccountName) toAcc = parsed.toAccountName;
              } catch {
                // fallback
              }
            }
            return [m.code, formatDate(m.date), fromAcc, toAcc, m.note || m.title, formatRupiah(m.amount), m.status.toUpperCase()];
          }),
        };
      }

      return {
        kpis: baseKpis,
        headers: ['No. Ref', 'Tanggal', 'Akun Kas', 'Kategori', 'Keterangan', 'Nominal Masuk'],
        rows: cashIn.map((c) => [c.refNo, formatDate(c.transactedAt), c.accountName, c.category, c.description || '-', formatRupiah(c.amount)]),
      };
    }

    if (reportKey === 'laba_kotor') {
      const gross = omzet - hpp;
      const overallMargin = omzet > 0 ? ((gross / omzet) * 100).toFixed(1) : '0.0';
      const baseKpis = [
        { label: 'Total Omzet Jual', value: formatRupiah(omzet), tone: 'text-[#126AB2]' },
        { label: 'Total HPP', value: formatRupiah(hpp) },
        { label: 'Total Laba Kotor', value: formatRupiah(gross), tone: gross >= 0 ? 'text-emerald-600' : 'text-red-600' },
        { label: 'Margin Laba Kotor', value: `${overallMargin}%` },
      ];

      if (activeTab === 'Laba Jual Kotor Harian') {
        const byDay = Array.from(
          sales.reduce((m, s) => {
            const key = (s.soldAt || '').slice(0, 10) || '-';
            const cur = m.get(key) || { nota: 0, qty: 0, rev: 0, cost: 0 };
            const qtySum = s.items.reduce((q, it) => q + it.qty, 0);
            m.set(key, { nota: cur.nota + 1, qty: cur.qty + qtySum, rev: cur.rev + s.grandTotal, cost: cur.cost + s.costTotal });
            return m;
          }, new Map<string, { nota: number; qty: number; rev: number; cost: number }>()),
        ).sort((a, b) => b[0].localeCompare(a[0]));

        return {
          kpis: baseKpis,
          headers: ['Tanggal', 'Jml Nota', 'Qty Terjual', 'Total Omzet', 'Total HPP', 'Laba Kotor', 'Margin (%)'],
          rows: byDay.map(([d, v]) => {
            const lk = v.rev - v.cost;
            const mg = v.rev > 0 ? (lk / v.rev) * 100 : 0;
            return [formatDate(d), formatNumber(v.nota), formatNumber(v.qty), formatRupiah(v.rev), formatRupiah(v.cost), formatRupiah(lk), `${mg.toFixed(1)}%`];
          }),
        };
      }

      if (activeTab === 'Laba Kotor Jual per Bulan') {
        const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        const byMonth = Array.from(
          sales.reduce((m, s) => {
            const ym = (s.soldAt || '').slice(0, 7) || '-';
            const cur = m.get(ym) || { nota: 0, qty: 0, rev: 0, cost: 0 };
            const qtySum = s.items.reduce((q, it) => q + it.qty, 0);
            m.set(ym, { nota: cur.nota + 1, qty: cur.qty + qtySum, rev: cur.rev + s.grandTotal, cost: cur.cost + s.costTotal });
            return m;
          }, new Map<string, { nota: number; qty: number; rev: number; cost: number }>()),
        ).sort((a, b) => b[0].localeCompare(a[0]));

        return {
          kpis: baseKpis,
          headers: ['Bulan', 'Jml Nota', 'Qty Terjual', 'Total Omzet', 'Total HPP', 'Laba Kotor', 'Margin (%)'],
          rows: byMonth.map(([ym, v]) => {
            const [yStr, mStr] = ym.split('-');
            const mIdx = Math.max(0, (Number(mStr) || 1) - 1);
            const label = yStr && mStr ? `${monthNames[mIdx] || mStr} ${yStr}` : ym;
            const lk = v.rev - v.cost;
            const mg = v.rev > 0 ? (lk / v.rev) * 100 : 0;
            return [label, formatNumber(v.nota), formatNumber(v.qty), formatRupiah(v.rev), formatRupiah(v.cost), formatRupiah(lk), `${mg.toFixed(1)}%`];
          }),
        };
      }

      return {
        kpis: baseKpis,
        headers: ['No. Nota', 'Tanggal', 'Pelanggan', 'Qty Item', 'Omzet', 'Total HPP', 'Laba Kotor', 'Margin (%)'],
        rows: sales.map((s) => {
          const qtySum = s.items.reduce((q, it) => q + it.qty, 0);
          const lk = s.grandTotal - s.costTotal;
          const mg = s.grandTotal > 0 ? (lk / s.grandTotal) * 100 : 0;
          return [s.invoiceNo, formatDate(s.soldAt), s.customerName, formatNumber(qtySum), formatRupiah(s.grandTotal), formatRupiah(s.costTotal), formatRupiah(lk), `${mg.toFixed(1)}%`];
        }),
      };
    }

    if (reportKey === 'persediaan') {
      const goods = bundle.products.filter((p) => !p.isService);
      const periodMoves = bundle.stockMovements.filter((m) => filterByPeriod(m.movedAt));
      const inMoves = periodMoves.filter((m) => m.movementType === 'masuk');
      const outMoves = periodMoves.filter((m) => m.movementType === 'keluar');
      const opnameMoves = periodMoves.filter((m) => m.movementType === 'opname');
      const transfers = bundle.branchTransfers.filter((t) => filterByPeriod(t.transferredAt));
      const soldIds = new Set<string>();
      sales.forEach((s) => s.items.forEach((it) => soldIds.add(it.productId)));
      const deadStock = goods.filter((p) => !soldIds.has(p.id));
      const minStockItems = goods.filter((p) => p.stock <= p.minStock);

      const baseKpis = [
        { label: 'Item Masuk / Keluar', value: `${formatNumber(inMoves.length)} / ${formatNumber(outMoves.length)}`, tone: 'text-[#126AB2]' },
        { label: 'Stok Opname & Transfer', value: `${formatNumber(opnameMoves.length)} / ${formatNumber(transfers.length)}` },
        { label: 'Item Tidak Laku', value: formatNumber(deadStock.length), tone: 'text-amber-600' },
        { label: 'Stok <= Minimum', value: formatNumber(minStockItems.length), tone: 'text-red-600' },
      ];

      if (activeTab === 'Transfer') {
        return {
          kpis: baseKpis,
          headers: ['No. Transfer', 'Tanggal', 'Cabang Asal', 'Cabang Tujuan', 'Nama Barang', 'Qty', 'Catatan', 'Status'],
          rows: transfers.map((t) => [
            t.transferNo,
            formatDate(t.transferredAt),
            t.fromBranchName,
            t.toBranchName,
            t.productName,
            `${formatNumber(t.qty)} ${t.unitName}`,
            t.note || '-',
            t.status.toUpperCase(),
          ]),
        };
      }

      if (activeTab === 'Tidak Laku') {
        return {
          kpis: baseKpis,
          headers: ['Kode SKU', 'Nama Barang', 'Kategori', 'Satuan', 'Stok Tersedia', 'HPP', 'Nilai Modal Tertahan'],
          rows: deadStock.map((p) => [
            p.sku,
            p.name,
            p.categoryName || '-',
            p.unitName,
            formatNumber(p.stock),
            formatRupiah(p.purchasePrice),
            formatRupiah(Math.max(0, p.stock) * p.purchasePrice),
          ]),
        };
      }

      if (activeTab === 'Stok Minimum') {
        return {
          kpis: baseKpis,
          headers: ['Kode SKU', 'Nama Barang', 'Kategori', 'Rak', 'Stok Saat Ini', 'Stok Minimum', 'Selisih Kurang'],
          rows: minStockItems.map((p) => [
            p.sku,
            p.name,
            p.categoryName || '-',
            p.rackLocation || '-',
            formatNumber(p.stock),
            formatNumber(p.minStock),
            formatNumber(Math.max(0, p.minStock - p.stock)),
          ]),
        };
      }

      const listMoves =
        activeTab === 'Item Masuk'
          ? inMoves
          : activeTab === 'Item Keluar'
            ? outMoves
            : opnameMoves;

      return {
        kpis: baseKpis,
        headers: ['Tanggal', 'No. Referensi', 'Nama Barang', 'Qty Perubahan', 'Stok Awal', 'Stok Akhir', 'Keterangan', 'Operator'],
        rows: listMoves.map((m) => [
          formatDate(m.movedAt),
          m.refNo,
          m.productName,
          `${m.qtyChange > 0 ? '+' : ''}${formatNumber(m.qtyChange)}`,
          formatNumber(m.stockBefore),
          formatNumber(m.stockAfter),
          m.reason || '-',
          m.operatorName || '-',
        ]),
      };
    }

    if (reportKey === 'penjualan') {
      const baseKpis = [
        { label: 'Total Omzet', value: formatRupiah(omzet), tone: 'text-[#126AB2]' },
        { label: 'Total Nota', value: formatNumber(sales.length) },
        { label: 'Laba Kotor', value: formatRupiah(omzet - hpp), tone: 'text-emerald-600' },
        { label: 'Rata-rata / Nota', value: formatRupiah(sales.length ? omzet / sales.length : 0) },
      ];

      if (activeTab === 'Rekap Harian') {
        const byDay = Array.from(
          sales.reduce((m, s) => {
            const key = (s.soldAt || '').slice(0, 10) || '-';
            const cur = m.get(key) || { nota: 0, qty: 0, rev: 0, cost: 0 };
            const qtySum = s.items.reduce((q, it) => q + it.qty, 0);
            m.set(key, {
              nota: cur.nota + 1,
              qty: cur.qty + qtySum,
              rev: cur.rev + s.grandTotal,
              cost: cur.cost + s.costTotal,
            });
            return m;
          }, new Map<string, { nota: number; qty: number; rev: number; cost: number }>()),
        ).sort((a, b) => b[0].localeCompare(a[0]));

        return {
          kpis: baseKpis,
          headers: ['Tanggal', 'Jumlah Nota', 'Item Terjual', 'Total Omzet', 'Total HPP', 'Laba Kotor'],
          rows: byDay.map(([d, v]) => [formatDate(d), formatNumber(v.nota), formatNumber(v.qty), formatRupiah(v.rev), formatRupiah(v.cost), formatRupiah(v.rev - v.cost)]),
        };
      }

      if (activeTab === 'Pelanggan') {
        const byCust = Array.from(
          sales.reduce((m, s) => {
            const k = s.customerName || 'Umum';
            const cur = m.get(k) || { trx: 0, tot: 0, profit: 0 };
            m.set(k, { trx: cur.trx + 1, tot: cur.tot + s.grandTotal, profit: cur.profit + (s.grandTotal - s.costTotal) });
            return m;
          }, new Map<string, { trx: number; tot: number; profit: number }>()),
        ).sort((a, b) => b[1].tot - a[1].tot);
        return {
          kpis: baseKpis,
          headers: ['Pelanggan', 'Jumlah Nota', 'Total Belanja', 'Kontribusi Laba'],
          rows: byCust.map(([k, v]) => [k, formatNumber(v.trx), formatRupiah(v.tot), formatRupiah(v.profit)]),
        };
      }

      if (activeTab === 'Barang') {
        const byProd = Array.from(
          sales.reduce((m, s) => {
            s.items.forEach((it) => {
              const cur = m.get(it.name) || { qty: 0, rev: 0, cost: 0 };
              m.set(it.name, { qty: cur.qty + it.qty, rev: cur.rev + it.subtotal, cost: cur.cost + it.costPrice * it.qty });
            });
            return m;
          }, new Map<string, { qty: number; rev: number; cost: number }>()),
        ).sort((a, b) => b[1].rev - a[1].rev);
        return {
          kpis: baseKpis,
          headers: ['Nama Barang', 'Qty Terjual', 'Omzet', 'Total HPP', 'Laba Kotor'],
          rows: byProd.map(([k, v]) => [k, formatNumber(v.qty), formatRupiah(v.rev), formatRupiah(v.cost), formatRupiah(v.rev - v.cost)]),
        };
      }

      if (activeTab === 'Omset & Laba') {
        const byPay = Array.from(
          sales.reduce((m, s) => {
            const k = s.paymentMethod.toUpperCase();
            const cur = m.get(k) || { nota: 0, rev: 0, cost: 0 };
            m.set(k, { nota: cur.nota + 1, rev: cur.rev + s.grandTotal, cost: cur.cost + s.costTotal });
            return m;
          }, new Map<string, { nota: number; rev: number; cost: number }>()),
        ).sort((a, b) => b[1].rev - a[1].rev);
        return {
          kpis: baseKpis,
          headers: ['Metode Pembayaran', 'Jumlah Nota', 'Omzet', 'Total HPP', 'Laba Kotor', 'Margin (%)'],
          rows: byPay.map(([k, v]) => {
            const profit = v.rev - v.cost;
            const margin = v.rev > 0 ? (profit / v.rev) * 100 : 0;
            return [k, formatNumber(v.nota), formatRupiah(v.rev), formatRupiah(v.cost), formatRupiah(profit), `${margin.toFixed(1)}%`];
          }),
        };
      }

      return {
        kpis: baseKpis,
        headers: ['No. Nota', 'Tanggal', 'Pelanggan', 'Kasir', 'Metode', 'Total', 'Laba Kotor'],
        rows: sales.map((s) => [s.invoiceNo, formatDate(s.soldAt), s.customerName, s.cashierName || '-', s.paymentMethod.toUpperCase(), formatRupiah(s.grandTotal), formatRupiah(s.grandTotal - s.costTotal)]),
      };
    }

    if (reportKey === 'pembelian') {
      const totPur = purchases.reduce((a, b) => a + b.grandTotal, 0);
      const baseKpis = [
        { label: 'Total Pembelian', value: formatRupiah(totPur), tone: 'text-[#126AB2]' },
        { label: 'Jumlah Faktur', value: formatNumber(purchases.length) },
        { label: 'Sisa Hutang Aktif', value: formatRupiah(totalHutang), tone: 'text-amber-600' },
      ];

      if (activeTab === 'Supplier') {
        const bySup = Array.from(
          purchases.reduce((m, p) => {
            const k = p.supplierName || 'Umum';
            const cur = m.get(k) || { trx: 0, tot: 0, paid: 0, rem: 0 };
            m.set(k, { trx: cur.trx + 1, tot: cur.tot + p.grandTotal, paid: cur.paid + p.paidAmount, rem: cur.rem + p.remainingAmount });
            return m;
          }, new Map<string, { trx: number; tot: number; paid: number; rem: number }>()),
        ).sort((a, b) => b[1].tot - a[1].tot);
        return {
          kpis: baseKpis,
          headers: ['Supplier', 'Jumlah Faktur', 'Total Pembelian', 'Sudah Dibayar', 'Sisa Hutang'],
          rows: bySup.map(([k, v]) => [k, formatNumber(v.trx), formatRupiah(v.tot), formatRupiah(v.paid), formatRupiah(v.rem)]),
        };
      }

      if (activeTab === 'Barang') {
        const byItem = Array.from(
          purchases.reduce((m, p) => {
            p.items.forEach((it) => {
              const cur = m.get(it.name) || { qty: 0, tot: 0 };
              m.set(it.name, { qty: cur.qty + it.qty, tot: cur.tot + it.subtotal });
            });
            return m;
          }, new Map<string, { qty: number; tot: number }>()),
        ).sort((a, b) => b[1].tot - a[1].tot);
        return {
          kpis: baseKpis,
          headers: ['Nama Barang', 'Qty Dibeli', 'Total Pembelian', 'Rata Harga Beli'],
          rows: byItem.map(([k, v]) => [k, formatNumber(v.qty), formatRupiah(v.tot), formatRupiah(v.qty ? v.tot / v.qty : 0)]),
        };
      }

      if (activeTab === 'Umur Hutang') {
        const activeHutang = bundle.purchases.filter((p) => p.remainingAmount > 0);
        return {
          kpis: baseKpis,
          headers: ['No. Faktur', 'Supplier', 'Tanggal Beli', 'Jatuh Tempo', 'Analisa Umur', 'Sisa Hutang'],
          rows: activeHutang.map((p) => [p.invoiceNo, p.supplierName, formatDate(p.purchasedAt), p.dueDate || '-', computeAgingLabel(p.dueDate), formatRupiah(p.remainingAmount)]),
        };
      }

      return {
        kpis: baseKpis,
        headers: ['No. Faktur', 'Tanggal', 'Supplier', 'Metode', 'Status', 'Total', 'Sisa Hutang'],
        rows: purchases.map((p) => [p.invoiceNo, formatDate(p.purchasedAt), p.supplierName, p.paymentMethod.toUpperCase(), p.paymentStatus.toUpperCase(), formatRupiah(p.grandTotal), formatRupiah(p.remainingAmount)]),
      };
    }

    if (reportKey === 'hutang') {
      const list = bundle.purchases.filter((p) => p.remainingAmount > 0);
      const payments = bundle.debtPayments.filter((d) => d.debtType === 'hutang' && filterByPeriod(d.paidAt));
      const baseKpis = [
        { label: 'Total Hutang Aktif', value: formatRupiah(totalHutang), tone: 'text-red-600' },
        { label: 'Faktur Belum Lunas', value: formatNumber(list.length) },
        { label: 'Pembayaran Periode Ini', value: formatRupiah(payments.reduce((a, b) => a + b.amount, 0)), tone: 'text-emerald-600' },
      ];

      if (activeTab === 'Daftar Pembayaran') {
        return {
          kpis: baseKpis,
          headers: ['No. Bukti', 'Tanggal Bayar', 'No. Faktur', 'Supplier', 'Metode', 'Nominal Dibayar'],
          rows: payments.map((d) => [d.refNo, formatDate(d.paidAt), d.refInvoiceNo || '-', d.partnerName, d.paymentMethod.toUpperCase(), formatRupiah(d.amount)]),
        };
      }

      if (activeTab === 'Umur Hutang') {
        return {
          kpis: baseKpis,
          headers: ['No. Faktur', 'Supplier', 'Jatuh Tempo', 'Umur Hutang', 'Total Faktur', 'Sisa Hutang'],
          rows: list.map((p) => [p.invoiceNo, p.supplierName, p.dueDate || '-', computeAgingLabel(p.dueDate), formatRupiah(p.grandTotal), formatRupiah(p.remainingAmount)]),
        };
      }

      const bySup = Array.from(
        list.reduce((m, p) => {
          const cur = m.get(p.supplierName) || { trx: 0, tot: 0, paid: 0, rem: 0 };
          m.set(p.supplierName, { trx: cur.trx + 1, tot: cur.tot + p.grandTotal, paid: cur.paid + p.paidAmount, rem: cur.rem + p.remainingAmount });
          return m;
        }, new Map<string, { trx: number; tot: number; paid: number; rem: number }>()),
      ).sort((a, b) => b[1].rem - a[1].rem);
      return {
        kpis: baseKpis,
        headers: ['Supplier', 'Faktur Aktif', 'Total Faktur', 'Sudah Dibayar', 'Sisa Hutang'],
        rows: bySup.map(([k, v]) => [k, formatNumber(v.trx), formatRupiah(v.tot), formatRupiah(v.paid), formatRupiah(v.rem)]),
      };
    }

    if (reportKey === 'piutang') {
      const list = bundle.sales.filter((s) => s.remainingAmount > 0);
      const receipts = bundle.debtPayments.filter((d) => d.debtType === 'piutang' && filterByPeriod(d.paidAt));
      const baseKpis = [
        { label: 'Total Piutang Aktif', value: formatRupiah(totalPiutang), tone: 'text-amber-600' },
        { label: 'Nota Belum Lunas', value: formatNumber(list.length) },
        { label: 'Penerimaan Periode Ini', value: formatRupiah(receipts.reduce((a, b) => a + b.amount, 0)), tone: 'text-emerald-600' },
      ];

      if (activeTab === 'Daftar Penerimaan') {
        return {
          kpis: baseKpis,
          headers: ['No. Bukti', 'Tanggal Terima', 'No. Nota', 'Pelanggan', 'Metode', 'Nominal Diterima'],
          rows: receipts.map((d) => [d.refNo, formatDate(d.paidAt), d.refInvoiceNo || '-', d.partnerName, d.paymentMethod.toUpperCase(), formatRupiah(d.amount)]),
        };
      }

      if (activeTab === 'Umur Piutang') {
        return {
          kpis: baseKpis,
          headers: ['No. Nota', 'Pelanggan', 'Jatuh Tempo', 'Umur Piutang', 'Total Nota', 'Sisa Piutang'],
          rows: list.map((s) => [s.invoiceNo, s.customerName, s.dueDate || '-', computeAgingLabel(s.dueDate), formatRupiah(s.grandTotal), formatRupiah(s.remainingAmount)]),
        };
      }

      const byCust = Array.from(
        list.reduce((m, s) => {
          const cur = m.get(s.customerName) || { trx: 0, tot: 0, paid: 0, rem: 0 };
          m.set(s.customerName, { trx: cur.trx + 1, tot: cur.tot + s.grandTotal, paid: cur.paid + s.paidAmount, rem: cur.rem + s.remainingAmount });
          return m;
        }, new Map<string, { trx: number; tot: number; paid: number; rem: number }>()),
      ).sort((a, b) => b[1].rem - a[1].rem);
      return {
        kpis: baseKpis,
        headers: ['Pelanggan', 'Nota Aktif', 'Total Nota', 'Sudah Dibayar', 'Sisa Piutang'],
        rows: byCust.map(([k, v]) => [k, formatNumber(v.trx), formatRupiah(v.tot), formatRupiah(v.paid), formatRupiah(v.rem)]),
      };
    }

    if (reportKey === 'giro') {
      const all = bundle.moduleRecords.filter((m) => (m.module === 'giro_in' || m.module === 'giro_out') && filterByPeriod(m.date));
      const filtered = activeTab === 'Belum Cair' ? all.filter((m) => m.status === 'belum_cair') : activeTab === 'Sudah Cair' ? all.filter((m) => m.status === 'cair') : all;
      return {
        kpis: [
          { label: 'Giro Masuk', value: formatRupiah(all.filter((g) => g.module === 'giro_in').reduce((a, b) => a + b.amount, 0)), tone: 'text-emerald-600' },
          { label: 'Giro Keluar', value: formatRupiah(all.filter((g) => g.module === 'giro_out').reduce((a, b) => a + b.amount, 0)), tone: 'text-red-600' },
          { label: 'Belum Cair', value: formatNumber(all.filter((g) => g.status === 'belum_cair').length), tone: 'text-amber-600' },
        ],
        headers: ['Kode', 'Jenis', 'Bank / No. Giro', 'Relasi', 'Jatuh Tempo', 'Status', 'Nominal'],
        rows: filtered.map((g) => [g.code, g.module === 'giro_in' ? 'MASUK' : 'KELUAR', g.title, g.partnerName || '-', g.dueDate || '-', g.status.replace('_', ' ').toUpperCase(), formatRupiah(g.amount)]),
      };
    }

    if (reportKey === 'gadai') {
      const all = bundle.moduleRecords.filter((m) => m.module === 'gadai' && filterByPeriod(m.date));
      const activeList = all.filter((g) => g.status !== 'lunas' && g.status !== 'tebus');
      const todayIso = new Date().toISOString().slice(0, 10);
      const dueList = activeList.filter((g) => !g.dueDate || g.dueDate <= todayIso);
      const rowsList = activeTab === 'Jatuh Tempo' ? dueList : activeTab === 'Pendapatan Gadai' ? all : activeList;

      return {
        kpis: [
          { label: 'Total Pinjaman', value: formatRupiah(all.reduce((a, b) => a + b.amount, 0)), tone: 'text-[#126AB2]' },
          { label: 'Pendapatan Bunga', value: formatRupiah(all.reduce((a, b) => a + (b.secondaryAmount || 0), 0)), tone: 'text-emerald-600' },
          { label: 'Jatuh Tempo', value: formatNumber(dueList.length), tone: 'text-amber-600' },
        ],
        headers: ['Kode', 'Barang Jaminan', 'Nasabah', 'Jatuh Tempo', 'Status', 'Pinjaman', 'Bunga'],
        rows: rowsList.map((g) => [g.code, g.title, g.partnerName || '-', g.dueDate || '-', g.status.toUpperCase(), formatRupiah(g.amount), formatRupiah(g.secondaryAmount || 0)]),
      };
    }

    if (reportKey === 'absensi') {
      const attList = bundle.attendance.filter((a) => filterByPeriod(a.date));
      const baseKpis = [
        { label: 'Total Catatan', value: formatNumber(attList.length) },
        { label: 'Hadir Tepat Waktu', value: formatNumber(attList.filter((a) => a.status === 'hadir').length), tone: 'text-emerald-600' },
        { label: 'Terlambat / Izin / Sakit', value: formatNumber(attList.filter((a) => a.status !== 'hadir').length), tone: 'text-amber-600' },
      ];

      if (activeTab === 'Rekap Karyawan') {
        const byEmp = Array.from(
          attList.reduce((m, a) => {
            const cur = m.get(a.employeeName) || { hadir: 0, terlambat: 0, izin: 0, sakit: 0, total: 0 };
            cur[a.status] += 1;
            cur.total += 1;
            m.set(a.employeeName, cur);
            return m;
          }, new Map<string, { hadir: number; terlambat: number; izin: number; sakit: number; total: number }>()),
        );
        return {
          kpis: baseKpis,
          headers: ['Nama Karyawan', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Total Hari'],
          rows: byEmp.map(([name, v]) => [name, formatNumber(v.hadir), formatNumber(v.terlambat), formatNumber(v.izin), formatNumber(v.sakit), formatNumber(v.total)]),
        };
      }

      return {
        kpis: baseKpis,
        headers: ['Tanggal', 'Karyawan', 'Masuk', 'Pulang', 'Status', 'Catatan'],
        rows: attList.map((a) => [a.date, a.employeeName, a.clockIn, a.clockOut || '-', a.status.toUpperCase(), a.note || '-']),
      };
    }

    if (reportKey === 'servis') {
      const all = bundle.moduleRecords.filter((m) => m.module === 'servis' && filterByPeriod(m.date));
      const queue = all.filter((s) => s.status !== 'diambil' && s.status !== 'selesai');
      const paidList = all.filter((s) => s.status === 'selesai' || s.status === 'diambil' || s.amount > 0);
      const rowsList = activeTab === 'Antrian Unit' ? queue : activeTab === 'Pendapatan' ? paidList : all;

      return {
        kpis: [
          { label: 'Total Unit Servis', value: formatNumber(all.length) },
          { label: 'Dalam Antrian', value: formatNumber(queue.length), tone: 'text-amber-600' },
          { label: 'Pendapatan Servis', value: formatRupiah(all.reduce((a, b) => a + b.amount, 0)), tone: 'text-[#126AB2]' },
        ],
        headers: activeTab === 'Pendapatan'
          ? ['No. Servis', 'Tanggal', 'Pelanggan', 'Unit', 'Status', 'Total Biaya', 'Terbayar']
          : ['No. Servis', 'Tanggal', 'Pelanggan', 'Unit', 'Status', 'Total', 'Sisa'],
        rows: rowsList.map((s) => [
          s.code,
          formatDate(s.date),
          s.partnerName || '-',
          s.title,
          s.status.toUpperCase(),
          formatRupiah(s.amount),
          formatRupiah(activeTab === 'Pendapatan' ? Math.max(0, s.amount - (s.secondaryAmount || 0)) : (s.secondaryAmount || 0)),
        ]),
      };
    }

    if (reportKey === 'stok') {
      const goods = bundle.products.filter((p) => !p.isService);
      const baseKpis = [
        { label: 'Total SKU', value: formatNumber(goods.length) },
        { label: 'Valuasi Stok (HPP)', value: formatRupiah(totalNilaiStok), tone: 'text-[#126AB2]' },
        { label: 'Perlu Restock', value: formatNumber(goods.filter((p) => p.stock <= p.minStock).length), tone: 'text-amber-600' },
      ];

      if (activeTab === 'Kartu Stok') {
        const moves = bundle.stockMovements.filter((m) => filterByPeriod(m.movedAt));
        return {
          kpis: baseKpis,
          headers: ['Tanggal', 'No. Ref', 'Nama Barang', 'Jenis', 'Qty Perubahan', 'Stok Awal', 'Stok Akhir', 'Operator'],
          rows: moves.map((m) => [
            formatDate(m.movedAt),
            m.refNo,
            m.productName,
            m.movementType.toUpperCase(),
            `${m.qtyChange > 0 ? '+' : ''}${formatNumber(m.qtyChange)}`,
            formatNumber(m.stockBefore),
            formatNumber(m.stockAfter),
            m.operatorName || '-',
          ]),
        };
      }

      if (activeTab === 'Item Tidak Laku') {
        const soldIds = new Set<string>();
        sales.forEach((s) => s.items.forEach((it) => soldIds.add(it.productId)));
        const dead = goods.filter((p) => !soldIds.has(p.id));
        return {
          kpis: [
            { label: 'Item Tidak Terjual', value: formatNumber(dead.length), tone: 'text-amber-600' },
            { label: 'Total Unit Tertahan', value: formatNumber(dead.reduce((a, b) => a + Math.max(0, b.stock), 0)) },
            { label: 'Nilai Modal Tertahan', value: formatRupiah(dead.reduce((a, b) => a + Math.max(0, b.stock) * b.purchasePrice, 0)), tone: 'text-red-600' },
          ],
          headers: ['Kode SKU', 'Nama Barang', 'Kategori', 'Stok Tersedia', 'HPP / Unit', 'Nilai Modal Tertahan'],
          rows: dead.map((p) => [p.sku, p.name, p.categoryName || '-', formatNumber(p.stock), formatRupiah(p.purchasePrice), formatRupiah(Math.max(0, p.stock) * p.purchasePrice)]),
        };
      }

      if (activeTab === 'Item Serial & History') {
        const serials = bundle.moduleRecords.filter((r) => r.module === 'serial_number' && filterByPeriod(r.date));
        return {
          kpis: [
            { label: 'Total Nomor Serial', value: formatNumber(serials.length) },
            { label: 'Tersedia', value: formatNumber(serials.filter((s) => s.status === 'tersedia').length), tone: 'text-emerald-600' },
            { label: 'Terjual / Keluar', value: formatNumber(serials.filter((s) => s.status === 'terjual').length), tone: 'text-[#126AB2]' },
          ],
          headers: ['Serial / IMEI', 'Nama Barang', 'Status', 'Partner / Referensi', 'Tanggal', 'Nilai'],
          rows: serials.map((s) => [s.code, s.title, s.status.toUpperCase(), s.partnerName || s.note || '-', formatDate(s.date), formatRupiah(s.amount)]),
        };
      }

      const list = activeTab === 'Di Bawah Minimum' ? goods.filter((p) => p.stock <= p.minStock) : goods;
      return {
        kpis: baseKpis,
        headers: ['Kode', 'Nama Barang', 'Kategori', 'Rak', 'Stok', 'Min', 'HPP', 'Nilai Aset'],
        rows: list.map((p) => [p.sku, p.name, p.categoryName || '-', p.rackLocation || '-', formatNumber(p.stock), formatNumber(p.minStock), formatRupiah(p.purchasePrice), formatRupiah(Math.max(0, p.stock) * p.purchasePrice)]),
      };
    }

    if (reportKey === 'labarugi') {
      const gross = omzet - hpp;
      const net = gross - biayaOps;
      const baseKpis = [
        { label: 'Omzet Penjualan', value: formatRupiah(omzet), tone: 'text-[#126AB2]' },
        { label: 'HPP', value: formatRupiah(hpp) },
        { label: 'Laba Kotor', value: formatRupiah(gross), tone: 'text-emerald-600' },
        { label: 'Laba Bersih', value: formatRupiah(net), tone: net >= 0 ? 'text-emerald-700' : 'text-red-600' },
      ];

      if (activeTab === 'Laba Rugi YTD') {
        const curYear = new Date().getFullYear();
        const curMonth = new Date().getMonth();
        const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        let cumNet = 0;
        const ytdRows: (string | number)[][] = [];
        for (let m = 0; m <= curMonth; m++) {
          const prefix = `${curYear}-${String(m + 1).padStart(2, '0')}`;
          const mSales = bundle.sales.filter((s) => s.paymentStatus !== 'retur' && (s.soldAt || '').startsWith(prefix));
          const mRev = mSales.reduce((a, b) => a + b.grandTotal, 0);
          const mHpp = mSales.reduce((a, b) => a + b.costTotal, 0);
          const mOps = bundle.cashFlows
            .filter((c) => c.flowType === 'keluar' && c.category !== 'Pembelian Stok' && (c.transactedAt || '').startsWith(prefix))
            .reduce((a, b) => a + b.amount, 0);
          const mNet = mRev - mHpp - mOps;
          cumNet += mNet;
          ytdRows.push([`${monthNames[m]} ${curYear}`, formatRupiah(mRev), formatRupiah(mHpp), formatRupiah(mRev - mHpp), formatRupiah(mOps), formatRupiah(mNet), formatRupiah(cumNet)]);
        }
        return {
          kpis: baseKpis,
          headers: ['Bulan', 'Omzet', 'HPP', 'Laba Kotor', 'Biaya Ops', 'Laba Bersih Bulan', 'Akumulasi YTD'],
          rows: ytdRows,
        };
      }

      if (activeTab === 'Laba per Barang') {
        const byProd = Array.from(
          sales.reduce((m, s) => {
            s.items.forEach((it) => {
              const cur = m.get(it.name) || { qty: 0, rev: 0, cost: 0 };
              m.set(it.name, { qty: cur.qty + it.qty, rev: cur.rev + it.subtotal, cost: cur.cost + it.costPrice * it.qty });
            });
            return m;
          }, new Map<string, { qty: number; rev: number; cost: number }>()),
        ).sort((a, b) => (b[1].rev - b[1].cost) - (a[1].rev - a[1].cost));

        return {
          kpis: baseKpis,
          headers: ['Nama Barang', 'Qty Terjual', 'Omzet', 'Total HPP', 'Laba Kotor', 'Margin (%)'],
          rows: byProd.map(([name, v]) => {
            const prof = v.rev - v.cost;
            const mgn = v.rev > 0 ? (prof / v.rev) * 100 : 0;
            return [name, formatNumber(v.qty), formatRupiah(v.rev), formatRupiah(v.cost), formatRupiah(prof), `${mgn.toFixed(1)}%`];
          }),
        };
      }

      if (activeTab === 'Di Bawah HPP') {
        return {
          kpis: baseKpis,
          headers: ['No. Nota', 'Barang', 'Qty', 'Harga Jual', 'HPP', 'Selisih / Unit'],
          rows: sales.flatMap((s) =>
            s.items
              .filter((it) => it.unitPrice < it.costPrice)
              .map((it) => [s.invoiceNo, it.name, formatNumber(it.qty), formatRupiah(it.unitPrice), formatRupiah(it.costPrice), formatRupiah(it.unitPrice - it.costPrice)]),
          ),
        };
      }

      return {
        kpis: baseKpis,
        headers: ['Komponen', 'Nilai'],
        rows: [
          ['Pendapatan Penjualan Bersih', formatRupiah(omzet)],
          ['Harga Pokok Penjualan (HPP)', `- ${formatRupiah(hpp)}`],
          ['Laba Kotor', formatRupiah(gross)],
          ['Beban Operasional', `- ${formatRupiah(biayaOps)}`],
          ['Laba Bersih Periode', formatRupiah(net)],
        ],
      };
    }

    if (reportKey === 'pengeluaran') {
      const biayaList = bundle.moduleRecords.filter((m) => m.module === 'biaya');
      const exp = cashFlows.filter((c) => c.flowType === 'keluar');
      const totalExp = exp.reduce((a, b) => a + b.amount, 0);
      const baseKpis = [
        { label: 'Total Kas Keluar', value: formatRupiah(totalExp), tone: 'text-red-600' },
        { label: 'Biaya Operasional', value: formatRupiah(biayaOps) },
        { label: 'Jumlah Transaksi', value: formatNumber(exp.length) },
      ];

      if (activeTab === 'Ikhtisar') {
        const byCat = Array.from(
          exp.reduce((m, c) => {
            const k = c.category || 'Lainnya';
            const cur = m.get(k) || { trx: 0, tot: 0 };
            m.set(k, { trx: cur.trx + 1, tot: cur.tot + c.amount });
            return m;
          }, new Map<string, { trx: number; tot: number }>()),
        ).sort((a, b) => b[1].tot - a[1].tot);
        return {
          kpis: baseKpis,
          headers: ['Kategori Pengeluaran', 'Jumlah Transaksi', 'Total Nominal', 'Porsi (%)'],
          rows: byCat.map(([cat, v]) => [cat, formatNumber(v.trx), formatRupiah(v.tot), `${totalExp > 0 ? ((v.tot / totalExp) * 100).toFixed(1) : '0.0'}%`]),
        };
      }

      if (activeTab === 'Anggaran vs Realisasi') {
        return {
          kpis: baseKpis,
          headers: ['Kode', 'Pos Biaya', 'Anggaran', 'Realisasi', 'Selisih'],
          rows: biayaList.map((b) => [b.code, b.title, formatRupiah(b.amount), formatRupiah(b.secondaryAmount || 0), formatRupiah(b.amount - (b.secondaryAmount || 0))]),
        };
      }

      return {
        kpis: baseKpis,
        headers: ['No. Ref', 'Tanggal', 'Kategori', 'Akun Kas', 'Keterangan', 'Nominal'],
        rows: exp.map((c) => [c.refNo, formatDate(c.transactedAt), c.category, c.accountName, c.description || '-', formatRupiah(c.amount)]),
      };
    }

    if (reportKey === 'point') {
      const baseKpis = [
        { label: 'Total Saldo Point', value: `${formatNumber(bundle.customers.reduce((a, b) => a + b.points, 0))} pt`, tone: 'text-[#126AB2]' },
        { label: 'Jumlah Member', value: formatNumber(bundle.customers.filter((c) => c.memberType !== 'umum').length) },
      ];

      if (activeTab === 'Mutasi Point') {
        const modTx = bundle.moduleRecords
          .filter((m) => m.module === 'point_tx' && filterByPeriod(m.date))
          .map((m) => [
            formatDate(m.date),
            m.code,
            m.partnerName || '-',
            m.status.toUpperCase(),
            `${m.status === 'tukar' ? '-' : '+'}${formatNumber(m.amount)} pt`,
            m.note || m.title,
          ]);
        const saleTx = sales
          .filter((s) => (s.pointsEarned || 0) > 0 || (s.pointsUsed || 0) > 0)
          .flatMap((s) => {
            const list: (string | number)[][] = [];
            if ((s.pointsEarned || 0) > 0) {
              list.push([formatDate(s.soldAt), s.invoiceNo, s.customerName, 'PEROLEHAN KASIR', `+${formatNumber(s.pointsEarned || 0)} pt`, 'Bonus poin transaksi POS']);
            }
            if ((s.pointsUsed || 0) > 0) {
              list.push([formatDate(s.soldAt), s.invoiceNo, s.customerName, 'TUKAR POINT KASIR', `-${formatNumber(s.pointsUsed || 0)} pt`, 'Penukaran potongan kasir']);
            }
            return list;
          });
        return {
          kpis: baseKpis,
          headers: ['Tanggal', 'No. Referensi', 'Pelanggan', 'Jenis Mutasi', 'Perubahan Point', 'Keterangan'],
          rows: [...modTx, ...saleTx],
        };
      }

      return {
        kpis: baseKpis,
        headers: ['Kode', 'Pelanggan', 'Tipe Member', 'Saldo Point'],
        rows: bundle.customers.map((c) => [c.code, c.name, c.memberType.toUpperCase(), `${formatNumber(c.points)} pt`]),
      };
    }

    if (reportKey === 'pajak') {
      const ppnOut = sales.reduce((a, b) => a + b.taxAmount, 0);
      const rate = bundle.profile?.taxEnabled ? bundle.profile.taxRate / 100 : 0.11;
      const ppnIn = Math.round(purchases.reduce((a, b) => a + b.grandTotal, 0) * (rate / (1 + rate)));
      const dppOut = sales.reduce((a, b) => a + (b.grandTotal - b.taxAmount), 0);
      const dppIn = purchases.reduce((a, b) => a + b.grandTotal, 0) - ppnIn;
      const baseKpis = [
        { label: 'PPN Keluaran', value: formatRupiah(ppnOut), tone: 'text-[#126AB2]' },
        { label: 'Estimasi PPN Masukan', value: formatRupiah(ppnIn) },
        { label: 'PPN Kurang / (Lebih) Bayar', value: formatRupiah(ppnOut - ppnIn), tone: ppnOut - ppnIn > 0 ? 'text-amber-700' : 'text-emerald-600' },
      ];

      if (activeTab === 'Rekap SPT Masa') {
        return {
          kpis: baseKpis,
          headers: ['Komponen Pajak (PPN)', 'Jumlah Transaksi', 'DPP (Dasar Pengenaan)', 'Nominal PPN'],
          rows: [
            ['Pajak Keluaran (Penjualan)', formatNumber(sales.length), formatRupiah(dppOut), formatRupiah(ppnOut)],
            ['Pajak Masukan (Pembelian)', formatNumber(purchases.length), formatRupiah(dppIn), formatRupiah(ppnIn)],
            ['Selisih PPN Kurang / (Lebih) Bayar', '-', formatRupiah(dppOut - dppIn), formatRupiah(ppnOut - ppnIn)],
          ],
        };
      }

      if (activeTab === 'Faktur Masukan') {
        return {
          kpis: baseKpis,
          headers: ['No. Faktur', 'Tanggal', 'Supplier', 'DPP Pembelian', 'Estimasi PPN Masukan', 'Total Faktur'],
          rows: purchases.map((p) => {
            const pVat = Math.round(p.grandTotal * (rate / (1 + rate)));
            return [p.invoiceNo, formatDate(p.purchasedAt), p.supplierName, formatRupiah(p.grandTotal - pVat), formatRupiah(pVat), formatRupiah(p.grandTotal)];
          }),
        };
      }

      return {
        kpis: baseKpis,
        headers: ['No. Faktur', 'Tanggal', 'Pelanggan', 'DPP', 'PPN Keluaran', 'Grand Total'],
        rows: sales.map((s) => [s.invoiceNo, formatDate(s.soldAt), s.customerName, formatRupiah(s.grandTotal - s.taxAmount), formatRupiah(s.taxAmount), formatRupiah(s.grandTotal)]),
      };
    }

    if (reportKey === 'keuangan') {
      const asetTotal = totalKas + totalNilaiStok + totalPiutang;
      const modal = asetTotal - totalHutang;
      if (activeTab === 'Jurnal Tidak Seimbang') {
        const allJ = buildAllJournals(bundle, buildCoaList(bundle));
        const unbalanced = findUnbalancedJournals(allJ);
        return {
          kpis: [
            { label: 'Total Jurnal Diperiksa', value: formatNumber(allJ.length) },
            { label: 'Jurnal Tidak Seimbang', value: formatNumber(unbalanced.length), tone: unbalanced.length > 0 ? 'text-red-600' : 'text-emerald-600' },
            { label: 'Total Selisih', value: formatRupiah(unbalanced.reduce((a, b) => a + Math.abs(b.diff), 0)), tone: unbalanced.length > 0 ? 'text-red-600' : 'text-emerald-600' },
          ],
          headers: ['No. Jurnal', 'Tanggal', 'Sumber', 'Keterangan', 'Total Debit', 'Total Kredit', 'Selisih'],
          rows: unbalanced.map((u) => [u.journalNo, formatDate(u.date), u.source, u.description, formatRupiah(u.totalDebit), formatRupiah(u.totalCredit), formatRupiah(u.diff)]),
        };
      }
      return {
        kpis: [
          { label: 'Total Aset', value: formatRupiah(asetTotal), tone: 'text-[#126AB2]' },
          { label: 'Total Kewajiban (Hutang)', value: formatRupiah(totalHutang), tone: 'text-red-600' },
          { label: 'Ekuitas / Modal Bersih', value: formatRupiah(modal), tone: 'text-emerald-600' },
        ],
        headers: ['Pos Keuangan', 'Saldo'],
        rows: [['TOTAL AKTIVA', formatRupiah(asetTotal)]],
      };
    }

    // analisis (ABC / Pareto / Segmentasi RFM / Saran PO)
    const prodRev = Array.from(
      sales.reduce((m, s) => {
        s.items.forEach((it) => {
          const cur = m.get(it.name) || { qty: 0, rev: 0 };
          m.set(it.name, { qty: cur.qty + it.qty, rev: cur.rev + it.subtotal });
        });
        return m;
      }, new Map<string, { qty: number; rev: number }>()),
    ).sort((a, b) => b[1].rev - a[1].rev);
    const totalRev = prodRev.reduce((a, b) => a + b[1].rev, 0) || 1;
    let cum = 0;

    const baseKpis = [
      { label: 'Omzet Analisis', value: formatRupiah(omzet), tone: 'text-[#126AB2]' },
      { label: 'Produk Terjual', value: formatNumber(prodRev.length) },
      { label: 'Saran Restock', value: formatNumber(bundle.products.filter((p) => !p.isService && p.stock <= p.minStock).length), tone: 'text-amber-600' },
    ];

    if (activeTab === 'Segmentasi RFM') {
      const rfmList = Array.from(
        sales.reduce((m, s) => {
          const k = s.customerName || 'Umum';
          const cur = m.get(k) || { freq: 0, mon: 0, last: s.soldAt || '' };
          m.set(k, {
            freq: cur.freq + 1,
            mon: cur.mon + s.grandTotal,
            last: s.soldAt > cur.last ? s.soldAt : cur.last,
          });
          return m;
        }, new Map<string, { freq: number; mon: number; last: string }>()),
      ).sort((a, b) => b[1].mon - a[1].mon);

      return {
        kpis: baseKpis,
        headers: ['Pelanggan', 'Frekuensi (F)', 'Total Belanja (M)', 'Transaksi Terakhir (R)', 'Segmen RFM'],
        rows: rfmList.map(([name, v]) => {
          const seg = v.freq >= 5 || v.mon >= 1000000 ? 'VIP / Loyal' : v.freq >= 2 ? 'Potensial' : 'Pelanggan Baru';
          return [name, `${formatNumber(v.freq)}x`, formatRupiah(v.mon), formatDate(v.last), seg];
        }),
      };
    }

    if (activeTab === 'Saran PO') {
      return {
        kpis: baseKpis,
        headers: ['SKU', 'Nama Barang', 'Stok Saat Ini', 'Stok Min', 'Saran Order PO'],
        rows: bundle.products
          .filter((p) => !p.isService && p.stock <= p.minStock)
          .map((p) => [p.sku, p.name, formatNumber(p.stock), formatNumber(p.minStock), formatNumber(Math.max(10, p.minStock * 2 - p.stock))]),
      };
    }

    return {
      kpis: baseKpis,
      headers: ['Barang', 'Qty', 'Omzet', 'Kontribusi', 'Kelas ABC'],
      rows: prodRev.map(([name, val]) => {
        const share = (val.rev / totalRev) * 100;
        cum += share;
        const cls = cum <= 80 ? 'A' : cum <= 95 ? 'B' : 'C';
        return [name, formatNumber(val.qty), formatRupiah(val.rev), `${share.toFixed(1)}%`, `Kelas ${cls}`];
      }),
    };
  }, [reportKey, activeTab, masterItemVariant, sales, purchases, cashFlows, bundle, omzet, hpp, biayaOps, totalKas, totalHutang, totalPiutang, totalNilaiStok, period]);

  const coaList = useMemo(() => buildCoaList(bundle), [bundle]);
  const journals = useMemo(() => buildAllJournals(bundle, coaList), [bundle, coaList]);
  const periodJournals = useMemo(() => journals.filter((j) => filterByPeriod(j.date)), [journals, period]);
  const worksheetSummary = useMemo(() => buildWorksheetData(coaList, periodJournals), [coaList, periodJournals]);
  const [ledgerAccountCode, setLedgerAccountCode] = useState('SEMUA');
  const [pdfBusy, setPdfBusy] = useState(false);

  const periodLabelText = useMemo(() => {
    const now = new Date();
    const monthStr = now.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }).toUpperCase();
    if (period === 'hari_ini') return `PER ${formatDate(now.toISOString()).toUpperCase()}`;
    if (period === '7_hari') return '7 HARI TERAKHIR';
    if (period === 'bulan_ini') return `BULAN ${monthStr}`;
    if (period === 'tahun_ini') return `TAHUN ${now.getFullYear()}`;
    return 'SEMUA PERIODE';
  }, [period]);

  const formalFinanceData = useMemo(() => {
    const cashRows = bundle.cashAccounts.filter((a) => a.type !== 'biaya');
    const kasTotal = cashRows.reduce((a, b) => a + b.balance, 0);
    const depSup = Math.max(
      0,
      bundle.moduleRecords
        .filter((r) => r.module === 'lainnya' && r.status === 'deposit_supplier')
        .reduce((a, b) => a + (b.note?.includes('[PAKAI]') ? -b.amount : b.amount), 0),
    );
    const depCust = Math.max(
      0,
      bundle.moduleRecords
        .filter((r) => r.module === 'tabungan')
        .reduce((a, b) => a + (b.note?.includes('[PAKAI]') ? -b.amount : b.amount), 0),
    );

    const equipAcc = coaList.find((c) => c.code === '1201');
    const equipMov = periodJournals
      .flatMap((j) => j.lines)
      .filter((l) => l.accountCode === '1201')
      .reduce((a, b) => a + b.debit - b.credit, 0);
    const peralatanTetap = (equipAcc?.openingBalance || 0) + equipMov;

    const depAcc = coaList.find((c) => c.code === '1202');
    const depMov = periodJournals
      .flatMap((j) => j.lines)
      .filter((l) => l.accountCode === '1202')
      .reduce((a, b) => a + b.credit - b.debit, 0);
    const akumPenyusutan = Math.abs((depAcc?.openingBalance || 0) + depMov);

    const totalAktivaLancar = kasTotal + totalPiutang + totalNilaiStok + depSup;
    const totalAktivaTetap = peralatanTetap - akumPenyusutan;
    const asetTotal = totalAktivaLancar + totalAktivaTetap;

    const ppnOut = sales.reduce((a, b) => a + (b.taxAmount || 0), 0);
    const kewajibanTotal = totalHutang + ppnOut + depCust;

    const ppobRev = bundle.moduleRecords
      .filter((r) => r.module === 'ppob' && r.status !== 'katalog' && r.status !== 'kategori' && filterByPeriod(r.date))
      .reduce((a, b) => a + (b.secondaryAmount || 0), 0);
    const kasMasukLain = cashFlows.filter((c) => c.flowType === 'masuk').reduce((a, b) => a + b.amount, 0);
    const grossProfit = omzet - hpp;
    const netIncome = grossProfit + ppobRev + kasMasukLain - biayaOps;

    const retainedAcc = coaList.find((c) => c.code === '3102');
    const labaDitahan = retainedAcc?.openingBalance || 0;
    const netProfit = netIncome;
    const modalPemilik = asetTotal - kewajibanTotal - labaDitahan - netProfit;
    const totalEkuitas = modalPemilik + labaDitahan + netProfit;

    const assetRows: FinancialLineItem[] = [
      { label: 'AKTIVA LANCAR', amount: 0, isHeader: true },
      { code: '1101', label: 'Kas & Bank', amount: kasTotal },
      { code: '1120', label: 'Piutang Usaha', amount: totalPiutang },
      { code: '1130', label: 'Persediaan Barang Dagang', amount: totalNilaiStok },
      { code: '1140', label: 'Perlengkapan & Deposit Supplier', amount: depSup },
      { code: '', label: 'Total Aktiva Lancar', amount: totalAktivaLancar, isSubtotal: true },
      ...(peralatanTetap !== 0 || akumPenyusutan !== 0
        ? [
            { label: 'AKTIVA TETAP', amount: 0, isHeader: true },
            { code: '1201', label: 'Peralatan & Inventaris', amount: peralatanTetap },
            ...(akumPenyusutan !== 0
              ? [{ code: '1202', label: 'Akumulasi Penyusutan Peralatan', amount: -akumPenyusutan }]
              : []),
            { code: '', label: 'Total Aktiva Tetap', amount: totalAktivaTetap, isSubtotal: true },
          ]
        : []),
      { code: '', label: 'TOTAL AKTIVA (ASET)', amount: asetTotal, isTotal: true },
    ];

    const liabilityEquityRows: FinancialLineItem[] = [
      { label: 'KEWAJIBAN / LIABILITAS', amount: 0, isHeader: true },
      { code: '2101', label: 'Hutang Dagang', amount: totalHutang },
      { code: '2102', label: 'PPN Keluaran & Deposit Pelanggan', amount: ppnOut + depCust },
      { code: '', label: 'Total Kewajiban', amount: kewajibanTotal, isSubtotal: true },
      { label: 'EKUITAS / MODAL', amount: 0, isHeader: true },
      { code: '3101', label: 'Modal Pemilik', amount: modalPemilik },
      { code: '3102', label: 'Laba Ditahan', amount: labaDitahan },
      { code: '3103', label: 'Laba Berjalan', amount: netProfit },
      { code: '', label: 'Total Ekuitas', amount: totalEkuitas, isSubtotal: true },
      { code: '', label: 'TOTAL KEWAJIBAN & EKUITAS', amount: kewajibanTotal + totalEkuitas, isTotal: true },
    ];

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

    const isLedgerAll = ledgerAccountCode === 'SEMUA';
    const acc = isLedgerAll ? coaList[0] : coaList.find((c) => c.code === ledgerAccountCode) || coaList[0];
    const buildLedgerForAcc = (targetAcc: (typeof coaList)[0]) => {
      const matched = periodJournals
        .flatMap((j) =>
          j.lines
            .filter((l) => l.accountCode === targetAcc?.code)
            .map((l) => ({
              date: j.date,
              no: j.journalNo,
              desc: j.description,
              ref: refFromSource(j.source),
              debit: l.debit,
              credit: l.credit,
            })),
        )
        .sort((a, b) => a.date.localeCompare(b.date));
      let running = targetAcc?.openingBalance || 0;
      const rows = [
        { cells: ['-', '-', 'Saldo Awal', '-', 0, 0, running], tone: 'normal' as const },
        ...matched.map((m) => {
          running += targetAcc?.normalBalance === 'Debit' ? m.debit - m.credit : m.credit - m.debit;
          return {
            cells: [formatDate(m.date), m.no, m.desc, m.ref, m.debit, m.credit, running],
            tone: 'normal' as const,
          };
        }),
        {
          cells: [
            'Total Mutasi / Saldo Akhir',
            '',
            '',
            '',
            matched.reduce((a, b) => a + b.debit, 0),
            matched.reduce((a, b) => a + b.credit, 0),
            running,
          ],
          tone: 'total' as const,
        },
      ];
      return { acc: targetAcc, rows, hasActivity: matched.length > 0 || (targetAcc?.openingBalance || 0) !== 0 };
    };

    const ledgerSections = isLedgerAll
      ? coaList.map(buildLedgerForAcc)
      : acc
      ? [buildLedgerForAcc(acc)]
      : [];
    const ledgerRows = ledgerSections[0]?.rows || [];

    const tbRows = coaList.map((c) => {
      const debitSum = periodJournals.flatMap((j) => j.lines).filter((l) => l.accountCode === c.code).reduce((a, b) => a + b.debit, 0);
      const creditSum = periodJournals.flatMap((j) => j.lines).filter((l) => l.accountCode === c.code).reduce((a, b) => a + b.credit, 0);
      const net = c.openingBalance + (c.normalBalance === 'Debit' ? debitSum - creditSum : creditSum - debitSum);
      const dCol = c.normalBalance === 'Debit' ? Math.max(0, net) : net < 0 ? Math.abs(net) : 0;
      const kCol = c.normalBalance === 'Kredit' ? Math.max(0, net) : net < 0 ? Math.abs(net) : 0;
      return { code: c.code, name: c.name, group: c.group, dCol, kCol };
    });

    const salesCash = sales.filter((s) => s.paymentMethod !== 'piutang').reduce((a, b) => a + b.grandTotal, 0);
    const otherIn = cashFlows.filter((c) => c.flowType === 'masuk').reduce((a, b) => a + b.amount, 0);
    const purOut = purchases.filter((p) => p.paymentMethod !== 'hutang').reduce((a, b) => a + b.paidAmount, 0);
    const opNet = salesCash + otherIn - purOut - biayaOps;

    return {
      asetTotal,
      kewajibanTotal,
      totalEkuitas,
      netProfit,
      assetRows,
      liabilityEquityRows,
      isLedgerAll,
      ledgerAcc: acc,
      ledgerRows,
      ledgerSections,
      tbRows,
      incomeData: { ppobRev, kasMasukLain, grossProfit, netIncome },
      cashFlowData: { salesCash, otherIn, purOut, opNet },
    };
  }, [bundle.cashAccounts, bundle.moduleRecords, totalPiutang, totalNilaiStok, totalHutang, sales, purchases, cashFlows, omzet, hpp, biayaOps, coaList, periodJournals, ledgerAccountCode, period]);

  const reportRef = useRef<HTMLDivElement>(null);
  const showSpecializedFormalFinance =
    (reportKey === 'keuangan' && activeTab !== 'Jurnal Tidak Seimbang') ||
    (reportKey === 'labarugi' && activeTab === 'Ringkasan Laba Bersih');
  const isWideLandscapeReport =
    (reportKey === 'keuangan' && activeTab === 'Neraca Lajur') ||
    (!showSpecializedFormalFinance && tableData.headers.length >= 9);

  const handleExportExcel = () => {
    if (reportKey === 'keuangan' && activeTab === 'Neraca') {
      downloadExcelXlsx(
        'laporan-neraca-rfd-store.xlsx',
        ['Kelompok', 'Nama Akun', 'Jumlah (Rp)'],
        [
          ...formalFinanceData.assetRows.map((r) => ['ASET', r.label, r.isHeader ? '' : r.amount]),
          ...formalFinanceData.liabilityEquityRows.map((r) => ['KEWAJIBAN & EKUITAS', r.label, r.isHeader ? '' : r.amount]),
        ],
      );
      return;
    }

    if (reportKey === 'keuangan' && activeTab === 'Neraca Lajur') {
      const { rows, subtotal, netProfit, balancing, balancedTotal } = worksheetSummary;
      downloadExcelXlsx(
        'laporan-neraca-lajur-rfd-store.xlsx',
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
      return;
    }

    if (reportKey === 'keuangan' && activeTab === 'Buku Besar') {
      downloadExcelXlsx(
        `laporan-buku-besar-${formalFinanceData.isLedgerAll ? 'semua-akun' : formalFinanceData.ledgerAcc?.code || 'akun'}.xlsx`,
        ['Kode Akun', 'Nama Akun', 'Tanggal', 'No. Transaksi', 'Keterangan', 'Ref', 'Debet (Rp)', 'Kredit (Rp)', 'Saldo (Rp)'],
        formalFinanceData.ledgerSections.flatMap(({ acc: a, rows }) =>
          rows.map((r) => [a.code, a.name, ...r.cells]),
        ),
      );
      return;
    }

    if ((reportKey === 'keuangan' && activeTab === 'Laba Rugi') || (reportKey === 'labarugi' && activeTab === 'Ringkasan Laba Bersih')) {
      const { ppobRev, kasMasukLain, grossProfit, netIncome } = formalFinanceData.incomeData;
      downloadExcelXlsx(
        'laporan-laba-rugi-rfd-store.xlsx',
        ['Komponen Laba Rugi', 'Jumlah (Rp)'],
        [
          ['Pendapatan Penjualan Barang & Jasa', omzet],
          ['Komisi / Laba PPOB & Produk Digital', ppobRev],
          ['Pendapatan Kas Masuk Lain-Lain', kasMasukLain],
          ['Total Pendapatan Usaha', omzet + ppobRev + kasMasukLain],
          ['Harga Pokok Barang Terjual (HPP)', hpp],
          ['Laba Kotor Usaha', grossProfit + ppobRev + kasMasukLain],
          ['Total Beban Operasional', biayaOps],
          ['Laba Bersih Periode Berjalan', netIncome],
        ],
      );
      return;
    }

    if (reportKey === 'keuangan' && activeTab === 'Arus Kas') {
      const { salesCash, otherIn, purOut, opNet } = formalFinanceData.cashFlowData;
      downloadExcelXlsx(
        'laporan-arus-kas-rfd-store.xlsx',
        ['Keterangan Arus Kas', 'Jumlah (Rp)'],
        [
          ['Penerimaan Kas Penjualan Tunai/QRIS/Transfer', salesCash],
          ['Penerimaan Kas Masuk Lain-Lain', otherIn],
          ['Pembayaran Pembelian Persediaan Supplier', -purOut],
          ['Pembayaran Beban Operasional Toko', -biayaOps],
          ['Arus Kas Bersih dari Aktivitas Operasi', opNet],
          ['Saldo Kas & Setara Kas Akhir Periode', totalKas],
        ],
      );
      return;
    }

    if (reportKey === 'keuangan' && activeTab === 'Neraca Saldo') {
      const totD = formalFinanceData.tbRows.reduce((a, b) => a + b.dCol, 0);
      const totK = formalFinanceData.tbRows.reduce((a, b) => a + b.kCol, 0);
      downloadExcelXlsx(
        'laporan-neraca-saldo-rfd-store.xlsx',
        ['Kode Akun', 'Nama Perkiraan', 'Kelompok', 'Debit (Rp)', 'Kredit (Rp)'],
        [
          ...formalFinanceData.tbRows.map((r) => [r.code, r.name, r.group, r.dCol, r.kCol]),
          ['', 'TOTAL NERACA SALDO', '', totD, totK],
        ],
      );
      return;
    }

    if (reportKey === 'keuangan' && activeTab === 'Buku Kas & Bank') {
      downloadExcelXlsx(
        'laporan-buku-kas-bank-rfd-store.xlsx',
        ['Kode Akun', 'Nama Akun Kas / Bank', 'Jenis', 'Saldo Akhir (Rp)'],
        [
          ...bundle.cashAccounts.map((a) => [a.code, a.name, a.type.toUpperCase(), a.balance]),
          ['', 'TOTAL KAS & SETARA KAS', '', totalKas],
        ],
      );
      return;
    }

    downloadExcelXlsx(`laporan-${reportKey}-${activeTab.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.xlsx`, tableData.headers, tableData.rows);
  };

  const renderFormalReport = () => {
    const docDateStr = formatDate(new Date().toISOString());

    if (reportKey === 'keuangan' && activeTab === 'Neraca Lajur') {
      return (
        <FormalDocumentFrame
          store={bundle.profile || undefined}
          design={design}
          orientation="landscape"
          meta={{
            title: 'NERACA LAJUR (WORKSHEET 12 KOLOM)',
            periodLabel: periodLabelText,
            sectionBanner: `NERACA LAJUR AKUNTANSI 12 KOLOM — ${periodLabelText}`,
            docNo: 'LK-NL/RFD/2026',
            docDate: docDateStr,
            footerLabel: `Neraca Lajur ${periodLabelText}`,
          }}
        >
          <FormalWorksheetTable summary={worksheetSummary} />
        </FormalDocumentFrame>
      );
    }

    if (reportKey === 'keuangan' && activeTab === 'Buku Besar') {
      const isAll = formalFinanceData.isLedgerAll;
      const acc = formalFinanceData.ledgerAcc;
      return (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-2 text-xs no-print max-w-[210mm] mx-auto">
            <span className="font-bold text-slate-700">Pilih Akun Buku Besar:</span>
            <select
              value={ledgerAccountCode}
              onChange={(e) => setLedgerAccountCode(e.target.value)}
              className="h-8 px-2.5 border border-slate-200 rounded-lg bg-white font-semibold"
            >
              <option value="SEMUA">Semua Akun (Full General Ledger)</option>
              {coaList.map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </select>
          </div>
          <FormalDocumentFrame
            store={bundle.profile || undefined}
            design={design}
            meta={{
              title: 'BUKU BESAR (GENERAL LEDGER)',
              periodLabel: periodLabelText,
              sectionMetaLeft: !isAll ? <span>Nama Akun : {acc?.name || '-'}</span> : undefined,
              sectionMetaRight: !isAll ? <span className="font-num tabular-nums">Kode Akun : {acc?.code || '-'}</span> : undefined,
              sectionBanner: isAll ? 'REKAPITULASI BUKU BESAR SEMUA AKUN PERKIRAAN' : undefined,
              docNo: isAll ? 'LK-BB/ALL/2026' : `LK-BB/${acc?.code || '1101'}/2026`,
              docDate: docDateStr,
              footerLabel: 'Buku Besar',
            }}
          >
            <div className="space-y-7">
              {formalFinanceData.ledgerSections.map(({ acc: sectionAcc, rows }) => (
                <div key={sectionAcc.code} className="space-y-2">
                  {isAll && (
                    <div
                      data-pdf-avoid-break="heading"
                      className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-bold text-slate-950"
                    >
                      <span>Nama Akun : {sectionAcc.name}</span>
                      <span className="font-num tabular-nums">Kode Akun : {sectionAcc.code}</span>
                    </div>
                  )}
                  <FormalStatementTable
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
                    dashZero
                  />
                </div>
              ))}
            </div>
          </FormalDocumentFrame>
        </div>
      );
    }

    if ((reportKey === 'keuangan' && activeTab === 'Laba Rugi') || (reportKey === 'labarugi' && activeTab === 'Ringkasan Laba Bersih')) {
      const { ppobRev, kasMasukLain, grossProfit, netIncome } = formalFinanceData.incomeData;

      return (
        <FormalDocumentFrame
          store={bundle.profile || undefined}
          design={design}
          meta={{
            title: 'LAPORAN LABA RUGI (INCOME STATEMENT)',
            periodLabel: periodLabelText,
            sectionBanner: 'RINCIAN PENDAPATAN, HPP & BEBAN OPERASIONAL',
            docNo: 'LK-LR/RFD/2026',
            docDate: docDateStr,
            footerLabel: 'Laporan Laba Rugi',
          }}
        >
          <FormalStatementTable
            variant="income"
            dashZero={false}
            columns={[
              { label: 'Nama Akun / Komponen Laba Rugi' },
              { label: 'Jumlah (Rp)', align: 'right' },
            ]}
            rows={[
              { cells: ['PENDAPATAN USAHA', 0], tone: 'header' },
              { cells: ['Pendapatan Penjualan Barang & Jasa', omzet], tone: 'normal' },
              { cells: ['Komisi / Laba PPOB & Produk Digital', ppobRev], tone: 'normal' },
              { cells: ['Pendapatan Kas Masuk Lain-Lain', kasMasukLain], tone: 'normal' },
              { cells: ['Total Pendapatan Usaha', omzet + ppobRev + kasMasukLain], tone: 'subtotal' },
              { cells: ['HARGA POKOK PENJUALAN (HPP)', 0], tone: 'header' },
              { cells: ['Harga Pokok Barang Terjual (HPP)', hpp], tone: 'normal' },
              { cells: ['Total Harga Pokok Penjualan (HPP)', hpp], tone: 'subtotal' },
              { cells: ['LABA KOTOR USAHA', grossProfit + ppobRev + kasMasukLain], tone: 'subtotal' },
              { cells: ['BEBAN OPERASIONAL', 0], tone: 'header' },
              { cells: ['Total Pengeluaran & Biaya Operasional', biayaOps], tone: 'normal' },
              { cells: ['Total Beban Operasional', biayaOps], tone: 'subtotal' },
              { cells: ['LABA BERSIH PERIODE BERJALAN', netIncome], tone: 'total' },
            ]}
          />
        </FormalDocumentFrame>
      );
    }

    if (reportKey === 'keuangan' && (activeTab === 'Arus Kas' || activeTab === 'Arus Kas Tidak Langsung')) {
      const { salesCash, otherIn, purOut, opNet } = formalFinanceData.cashFlowData;
      const { netIncome } = formalFinanceData.incomeData;
      if (activeTab === 'Arus Kas Tidak Langsung') {
        const netIndirect = netIncome - totalPiutang + totalHutang;
        return (
          <FormalDocumentFrame
            store={bundle.profile || undefined}
            design={design}
            meta={{
              title: 'LAPORAN ARUS KAS — METODE TIDAK LANGSUNG',
              periodLabel: periodLabelText,
              sectionBanner: `ARUS KAS METODE TIDAK LANGSUNG — ${periodLabelText}`,
              docNo: 'LK-AKTL/RFD/2026',
              docDate: docDateStr,
              footerLabel: `Laporan Arus Kas Tidak Langsung ${periodLabelText}`,
            }}
          >
            <FormalStatementTable
              heading="REKONSILIASI LABA BERSIH KE ARUS KAS OPERASI"
              columns={[
                { label: 'Keterangan Pos Rekonsiliasi' },
                { label: 'Jumlah (Rp)', align: 'right' },
              ]}
              rows={[
                { cells: ['LABA BERSIH PERIODE BERJALAN', netIncome], tone: 'subtotal' },
                { cells: ['PENYESUAIAN MODAL KERJA', 0], tone: 'header' },
                { cells: ['Kenaikan / Saldo Piutang Usaha', -totalPiutang] },
                { cells: ['Kenaikan / Saldo Hutang Usaha', totalHutang] },
                { cells: ['Arus Kas Bersih Operasi (Estimasi Tidak Langsung)', netIndirect], tone: 'subtotal' },
                { cells: ['POSISI KAS & SETARA KAS AKHIR PERIODE', totalKas], tone: 'total' },
              ]}
            />
          </FormalDocumentFrame>
        );
      }
      return (
        <FormalDocumentFrame
          store={bundle.profile || undefined}
          design={design}
          meta={{
            title: 'LAPORAN ARUS KAS (CASH FLOW STATEMENT)',
            periodLabel: periodLabelText,
            sectionBanner: `ARUS KAS METODE LANGSUNG — ${periodLabelText}`,
            docNo: 'LK-AK/RFD/2026',
            docDate: docDateStr,
            footerLabel: `Laporan Arus Kas ${periodLabelText}`,
          }}
        >
          <FormalStatementTable
            heading="AKTIVITAS OPERASIONAL, INVESTASI & PENDANAAN"
            columns={[
              { label: 'Keterangan Arus Kas' },
              { label: 'Jumlah (Rp)', align: 'right' },
            ]}
            rows={[
              { cells: ['ARUS KAS DARI AKTIVITAS OPERASI', 0], tone: 'header' },
              { cells: ['Penerimaan Kas Penjualan Tunai/QRIS/Transfer', salesCash] },
              { cells: ['Penerimaan Kas Masuk Lain-Lain', otherIn] },
              { cells: ['Pembayaran Pembelian Persediaan Supplier', -purOut] },
              { cells: ['Pembayaran Beban Operasional Toko', -biayaOps] },
              { cells: ['Arus Kas Bersih dari Aktivitas Operasi', opNet], tone: 'subtotal' },
              { cells: ['SALDO KAS & SETARA KAS AKHIR PERIODE', totalKas], tone: 'total' },
            ]}
          />
        </FormalDocumentFrame>
      );
    }

    if (reportKey === 'keuangan' && activeTab === 'Neraca Saldo') {
      const groupOrder: Array<{ label: string; match: (g: string) => boolean; subLabel: string }> = [
        { label: 'AKTIVA / ASET', match: (g) => g === 'Aset', subLabel: 'Total Aktiva' },
        { label: 'KEWAJIBAN / LIABILITAS', match: (g) => g === 'Kewajiban', subLabel: 'Total Kewajiban' },
        { label: 'EKUITAS / MODAL', match: (g) => g === 'Ekuitas', subLabel: 'Total Ekuitas' },
        { label: 'PENDAPATAN', match: (g) => g === 'Pendapatan', subLabel: 'Total Pendapatan' },
        { label: 'HPP & BEBAN OPERASIONAL', match: (g) => g === 'HPP' || g === 'Beban', subLabel: 'Total HPP & Beban' },
      ];
      const groupedRows: Array<{ cells: Array<ReactNode>; tone?: 'normal' | 'header' | 'subtotal' | 'total' }> = [];
      let totD = 0;
      let totK = 0;
      for (const grp of groupOrder) {
        const items = formalFinanceData.tbRows.filter((r) => grp.match(r.group) && (r.dCol !== 0 || r.kCol !== 0 || ['Aset', 'Kewajiban', 'Ekuitas'].includes(r.group)));
        if (items.length === 0) continue;
        groupedRows.push({ cells: [grp.label, '', 0, 0], tone: 'header' });
        let subD = 0;
        let subK = 0;
        for (const r of items) {
          subD += r.dCol;
          subK += r.kCol;
          groupedRows.push({ cells: [r.code, r.name, r.dCol, r.kCol], tone: 'normal' });
        }
        totD += subD;
        totK += subK;
        groupedRows.push({ cells: ['', grp.subLabel, subD, subK], tone: 'subtotal' });
      }
      groupedRows.push({ cells: ['', 'TOTAL NERACA SALDO', totD, totK], tone: 'total' });

      return (
        <FormalDocumentFrame
          store={bundle.profile || undefined}
          design={design}
          meta={{
            title: 'NERACA SALDO (TRIAL BALANCE)',
            periodLabel: periodLabelText,
            sectionBanner: 'DAFTAR AKUN & SALDO NERACA',
            docNo: 'LK-NS/RFD/2026',
            docDate: docDateStr,
            footerLabel: 'Neraca Saldo',
          }}
        >
          <FormalStatementTable
            dashZero
            columns={[
              { label: 'Kode Akun', className: 'w-24' },
              { label: 'Nama Akun / Komponen Neraca' },
              { label: 'Debet (Rp)', align: 'right' },
              { label: 'Kredit (Rp)', align: 'right' },
            ]}
            rows={groupedRows}
          />
        </FormalDocumentFrame>
      );
    }

    if (reportKey === 'keuangan' && activeTab === 'Buku Kas & Bank') {
      return (
        <FormalDocumentFrame
          store={bundle.profile || undefined}
          design={design}
          meta={{
            title: 'LAPORAN BUKU KAS & BANK',
            periodLabel: periodLabelText,
            sectionBanner: 'RINCIAN SALDO AKUN KAS & REKENING BANK',
            docNo: 'LK-KB/RFD/2026',
            docDate: docDateStr,
            footerLabel: 'Buku Kas & Bank',
          }}
        >
          <FormalStatementTable
            dashZero
            columns={[
              { label: 'Kode Akun' },
              { label: 'Nama Akun Kas / Bank' },
              { label: 'Jenis' },
              { label: 'Saldo Akhir (Rp)', align: 'right' },
            ]}
            rows={[
              ...bundle.cashAccounts.map((a) => ({ cells: [a.code, a.name, a.type.toUpperCase(), a.balance] })),
              { cells: ['', 'TOTAL KAS & SETARA KAS', '', totalKas], tone: 'total' },
            ]}
          />
        </FormalDocumentFrame>
      );
    }

    // Default Formal Neraca (Balance Sheet)
    return (
      <FormalDocumentFrame
        store={bundle.profile || undefined}
        design={design}
        meta={{
          title: 'NERACA (STATEMENT OF FINANCIAL POSITION)',
          periodLabel: periodLabelText,
          sectionBanner: `NERACA / LAPORAN POSISI KEUANGAN — ${periodLabelText}`,
          docNo: 'LK-N/RFD/2026',
          docDate: docDateStr,
          footerLabel: 'Laporan Neraca',
        }}
      >
        <FormalBalanceSheetBody
          assetRows={formalFinanceData.assetRows}
          liabilityEquityRows={formalFinanceData.liabilityEquityRows}
        />
      </FormalDocumentFrame>
    );
  };

  const docDateStr = formatDate(new Date().toISOString());

  const renderGenericFormalReport = () => {
    const columns = tableData.headers.map((h) => ({
      label: h,
      align: isNumericHeader(h) ? ('right' as const) : ('left' as const),
    }));
    const sourceRows = tableData.displayRows || tableData.rows;
    return (
      <FormalDocumentFrame
        store={bundle.profile || undefined}
        design={design}
        orientation={isWideLandscapeReport ? 'landscape' : 'portrait'}
        meta={{
          title: meta.title.toUpperCase(),
          periodLabel: periodLabelText,
          sectionBanner: `${activeTab}${reportKey === 'master' && activeTab === 'Daftar Item' ? ` (${masterItemVariant.replace('_', ' ').toUpperCase()})` : ''}`.toUpperCase(),
          docNo: `LAP-${reportKey.toUpperCase()}/${new Date().getFullYear()}`,
          docDate: docDateStr,
          footerLabel: `${meta.title} · ${activeTab}`,
        }}
      >
        <div className="space-y-4">
          {tableData.kpis.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 border-t border-b border-slate-200 py-3">
              {tableData.kpis.map((k) => (
                <div key={k.label} className="pr-3 border-r last:border-r-0 border-slate-200">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{k.label}</div>
                  <div className="text-sm font-bold font-num tabular-nums mt-0.5 text-slate-950">{k.value}</div>
                </div>
              ))}
            </div>
          )}

          <FormalStatementTable
            dashZero={false}
            columns={columns}
            rows={sourceRows.map((row) => ({ cells: row }))}
          />
        </div>
      </FormalDocumentFrame>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">{meta.title}</h1>
          <p className="text-xs text-slate-500">{meta.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="inline-flex bg-white border border-slate-200 rounded-lg p-0.5">
            {[
              { k: 'hari_ini', l: 'Hari ini' },
              { k: '7_hari', l: '7 hari' },
              { k: 'bulan_ini', l: 'Bulan ini' },
              { k: 'tahun_ini', l: 'Tahun ini' },
              { k: 'semua', l: 'Semua' },
            ].map((p) => (
              <button
                key={p.k}
                type="button"
                onClick={() => setPeriod(p.k as typeof period)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md ${period === p.k ? 'bg-[#126AB2] text-white' : 'text-slate-600 hover:text-slate-900'}`}
              >
                {p.l}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" /> Excel
          </button>
          {reportKey === 'pajak' && (
            <>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    `efaktur-keluaran-${new Date().toISOString().slice(0, 10)}.csv`,
                    ['FK', 'KD_JENIS_TRANSAKSI', 'FG_PENGGANTI', 'NOMOR_FAKTUR', 'MASA_PAJAK', 'TAHUN_PAJAK', 'TANGGAL_FAKTUR', 'NAMA', 'JUMLAH_DPP', 'JUMLAH_PPN'],
                    sales.map((s) => {
                      const d = new Date(s.soldAt || Date.now());
                      return ['FK', '01', '0', s.invoiceNo, d.getMonth() + 1, d.getFullYear(), formatDate(s.soldAt), s.customerName, Math.round(s.grandTotal - s.taxAmount), Math.round(s.taxAmount)];
                    }),
                  )
                }
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-[#126AB2] bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
              >
                <Download className="w-3.5 h-3.5" /> CSV e-Faktur
              </button>
              <button
                type="button"
                onClick={() => {
                  const rowsXml = sales
                    .map((s) => {
                      const dpp = Math.round(s.grandTotal - s.taxAmount);
                      const ppn = Math.round(s.taxAmount);
                      return `  <TaxInvoice>\n    <InvoiceNo>${s.invoiceNo}</InvoiceNo>\n    <TaxInvoiceDate>${(s.soldAt || '').slice(0, 10)}</TaxInvoiceDate>\n    <BuyerName>${s.customerName.replace(/&/g, '&amp;')}</BuyerName>\n    <DPP>${dpp}</DPP>\n    <VAT>${ppn}</VAT>\n  </TaxInvoice>`;
                    })
                    .join('\n');
                  const xml = `<?xml version="1.0" encoding="utf-8"?>\n<TaxInvoiceBulk>\n${rowsXml}\n</TaxInvoiceBulk>`;
                  const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(blob);
                  a.download = `faktur-pajak-keluaran-${new Date().toISOString().slice(0, 10)}.xml`;
                  a.click();
                  URL.revokeObjectURL(a.href);
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100"
              >
                <Download className="w-3.5 h-3.5" /> XML Pajak
              </button>
            </>
          )}
          <button
            type="button"
            disabled={pdfBusy}
            onClick={async () => {
              setPdfBusy(true);
              try {
                await downloadElementPdf(reportRef.current, {
                  title: `${meta.title} — ${activeTab}`,
                  orientation: isWideLandscapeReport ? 'landscape' : 'portrait',
                  marginMm: isWideLandscapeReport ? 7 : Math.max(8, design?.reportPaperMarginMm || 10),
                });
              } finally {
                setPdfBusy(false);
              }
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-[#0B4575] hover:bg-[#08355A] disabled:opacity-60 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" /> {pdfBusy ? 'Membuat PDF...' : 'Unduh PDF'}
          </button>
          <button
            type="button"
            onClick={() =>
              printElement(reportRef.current, {
                title: `${meta.title} — ${activeTab}`,
                pageSize: isWideLandscapeReport ? 'A4 landscape' : 'A4 portrait',
                margin: isWideLandscapeReport ? '7mm' : `${Math.max(8, design?.reportPaperMarginMm || 10)}mm`,
              })
            }
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak A4
          </button>
        </div>
      </div>

      {/* Horizontal Tab Bar */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 no-print">
        {meta.tabs.map((t, i) => (
          <button
            key={t}
            type="button"
            onClick={() => setTabIdx(i)}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors ${
              safeTab === i ? 'border-[#126AB2] text-[#126AB2]' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Daftar Item Format Selector for Laporan Master */}
      {reportKey === 'master' && activeTab === 'Daftar Item' && (
        <div className="bg-white border border-slate-200 rounded-xl p-2.5 flex flex-wrap items-center gap-2 text-xs no-print">
          <span className="font-bold text-slate-700 px-1">Pilih Format Daftar Item:</span>
          {([
            ['hpp', 'Harga Pokok'],
            ['jual', 'Harga Jual'],
            ['tanpa_harga', 'Tanpa Harga'],
            ['bergambar', 'Bergambar'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMasterItemVariant(key)}
              className={`px-3 py-1.5 rounded-lg font-semibold border transition-colors ${
                masterItemVariant === key
                  ? 'bg-[#126AB2] text-white border-[#126AB2]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Daftar Item {label}
            </button>
          ))}
        </div>
      )}

      {/* Realistic A4 Print Preview Canvas */}
      <div className="bg-slate-100/90 border border-slate-200 rounded-xl p-4 sm:p-6 overflow-x-auto print:bg-white print:border-0 print:p-0">
        <div ref={reportRef} className="print-area">
          {showSpecializedFormalFinance ? renderFormalReport() : renderGenericFormalReport()}
        </div>
      </div>
    </div>
  );
}
