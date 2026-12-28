import type { ReactNode } from 'react';
import { formatAccountingNumber, type WorksheetSummary } from '../lib/accountingEngine';
import type { PrintDesignConfig } from '../lib/printUtils';
import { useStoreLogo } from '../lib/StoreLogoContext';
import type { StoreProfile } from '../types';

export interface FinancialLineItem {
  code?: string;
  label: string;
  amount: number;
  isSubtotal?: boolean;
  isHeader?: boolean;
  isTotal?: boolean;
}

export interface FormalReportMeta {
  title: string;
  periodLabel: string;
  sectionBanner?: string;
  sectionMetaLeft?: ReactNode;
  sectionMetaRight?: ReactNode;
  docNo: string;
  docDate: string;
  statusLabel?: string;
  footerLabel: string;
}

function formatReportCellValue(
  value: number,
  options?: { dashZero?: boolean; parenthesesNegative?: boolean },
): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (options?.dashZero && Math.abs(safe) < 0.005) return '-';
  if (options?.parenthesesNegative && safe < 0) {
    return `(${formatAccountingNumber(Math.abs(safe))})`;
  }
  return formatAccountingNumber(safe);
}

function formatShortPrintDate(iso = new Date().toISOString()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function FormalDocumentFrame({
  store,
  design,
  meta,
  orientation = 'portrait',
  children,
}: {
  store?: StoreProfile;
  design?: PrintDesignConfig;
  meta: FormalReportMeta;
  orientation?: 'portrait' | 'landscape';
  children: ReactNode;
}) {
  const storeLogo = useStoreLogo();
  const storeName = (design?.fakturStoreName || store?.name || 'RFD STORE').toUpperCase();
  const tagline = (store?.tagline || 'MINIMARKET & GROSIR KEBUTUHAN HARIAN').toUpperCase();
  const address = design?.fakturAddress || store?.address || 'Jl. Merdeka No. 12, Jakarta';
  const phone = design?.fakturPhone || store?.phone || '0812-3456-7890';
  const website = design?.fakturWebsite || 'finance@rfdstore.com';
  const showSig = design?.reportShowSignature ?? true;
  const leftRole = design?.reportLeftSignerLabel || `Bagian Keuangan (${storeName})`;
  const rightRole = design?.reportRightSignerLabel || `Pemilik / Direktur (${storeName})`;
  const printedDate = formatShortPrintDate();

  const sheetSizeClass =
    orientation === 'landscape'
      ? 'w-full max-w-[297mm] min-h-[210mm]'
      : 'w-full max-w-[210mm] min-h-[297mm]';

  return (
    <div
      data-pdf-sheet="true"
      data-pdf-store={storeName}
      data-pdf-title={meta.title}
      data-pdf-period={meta.periodLabel}
      data-pdf-docno={meta.docNo}
      data-pdf-footer={meta.footerLabel}
      data-pdf-printed={printedDate}
      className={`${sheetSizeClass} mx-auto bg-white shadow-[0_2px_18px_rgba(15,23,42,0.08)] text-slate-900 font-sans flex flex-col print:max-w-full print:min-h-0 print:border-0 print:shadow-none`}
    >
      {/* Pure White Letterhead matching A4 print standard */}
      <div
        data-pdf-role="letterhead"
        className="bg-white border-b border-slate-300 px-7 py-6 sm:px-10 sm:py-7 print:px-0 print:pt-0 print:pb-4"
      >
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="space-y-2 max-w-[330px]">
            {(design?.showLogo ?? true) ? (
              <img
                src={storeLogo}
                alt={storeName}
                className="h-11 sm:h-12 w-auto object-contain object-left block"
              />
            ) : (
              <div className="text-2xl font-black tracking-tight text-slate-950 leading-none">{storeName}</div>
            )}
            <div className="text-[11px] font-bold tracking-wide text-slate-950 uppercase leading-tight pt-0.5">
              {tagline}
            </div>
            <ul className="text-[11px] text-slate-800 space-y-1 leading-snug list-none pl-0 m-0">
              <li className="flex items-start gap-2">
                <span className="shrink-0 select-none">•</span>
                <span className="min-w-0 break-words">{address}</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="shrink-0 select-none">•</span>
                <span className="min-w-0">Tel: {phone}</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="shrink-0 select-none">•</span>
                <span className="min-w-0 break-all">{website}</span>
              </li>
            </ul>
          </div>

          <div className="text-left md:text-right flex flex-col md:items-end justify-start shrink-0">
            <h2 className="text-[17px] sm:text-[19px] font-extrabold tracking-tight text-slate-950 uppercase leading-tight">
              {meta.title}
            </h2>
            <div className="text-[11.5px] font-bold tracking-wide text-slate-900 uppercase mt-1 tabular-nums">
              PERIODE: {meta.periodLabel}
            </div>
            <div className="mt-3 text-[11px] text-slate-800 space-y-0.5 leading-snug tabular-nums">
              <div>
                No. Dokumen: <span className="font-semibold text-slate-950">{meta.docNo}</span>
              </div>
              <div>
                Tanggal: <span className="text-slate-900">{meta.docDate}</span>
              </div>
              <div>
                Status: <span className="text-slate-900">{meta.statusLabel || 'Final / Audited'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Pure White Report Body */}
      <div
        data-pdf-role="body"
        className="flex-1 flex flex-col px-7 py-6 sm:px-10 sm:py-7 print:px-0 print:pt-4 print:pb-2"
      >
        <div className="space-y-5 flex-1">
          {(meta.sectionMetaLeft || meta.sectionMetaRight) ? (
            <div
              data-pdf-role="section-meta"
              className="flex flex-wrap items-center justify-between gap-3 text-[12px] font-bold text-slate-950"
            >
              <div>{meta.sectionMetaLeft}</div>
              <div>{meta.sectionMetaRight}</div>
            </div>
          ) : meta.sectionBanner ? (
            <div
              data-pdf-role="section-meta"
              className="text-[11.5px] font-bold tracking-wide text-slate-950 uppercase"
            >
              {meta.sectionBanner}
            </div>
          ) : null}

          <div>{children}</div>
        </div>

        {/* Clean Signature Block & Footer pinned nicely at bottom of A4 sheet */}
        <div className="pt-10 mt-auto space-y-8 print:pt-8">
          {showSig && (
            <div
              data-pdf-role="signature"
              className="grid grid-cols-1 sm:grid-cols-12 gap-8 text-[11px] text-slate-800 items-end print:break-inside-avoid"
            >
              <div className="sm:col-span-5">
                <div className="font-medium text-slate-900">Disiapkan Oleh:</div>
                <div className="h-14" />
                <div className="border-b border-slate-500 w-full max-w-[230px]" />
                <div className="mt-1.5 text-slate-900">{leftRole}</div>
              </div>
              <div className="sm:col-span-5">
                <div className="font-medium text-slate-900">Disetujui Oleh:</div>
                <div className="h-14" />
                <div className="border-b border-slate-500 w-full max-w-[230px]" />
                <div className="mt-1.5 text-slate-900">{rightRole}</div>
              </div>
              <div className="sm:col-span-2 text-left leading-snug pb-0.5">
                <div className="text-slate-900">Tanggal:</div>
                <div className="text-slate-900 tabular-nums">{meta.docDate}</div>
              </div>
            </div>
          )}

          <div
            data-pdf-role="footer"
            className="border-t border-slate-200 pt-3 text-center text-[10.5px] text-slate-700 tracking-wide print:hidden"
          >
            {storeName} &nbsp;•&nbsp; {meta.footerLabel} &nbsp;•&nbsp; Dokumen Internal Perusahaan &nbsp;•&nbsp; Dicetak: {printedDate} &nbsp;•&nbsp; Halaman 1 dari 1
          </div>
        </div>
      </div>
    </div>
  );
}

export function FormalBalanceSheetBody({
  assetRows,
  liabilityEquityRows,
}: {
  assetRows: FinancialLineItem[];
  liabilityEquityRows: FinancialLineItem[];
}) {
  const renderTable = (heading: string, rows: FinancialLineItem[]) => (
    <div className="bg-white">
      <div data-pdf-avoid-break="heading" className="text-[11.5px] font-bold uppercase tracking-wide text-slate-950 mb-2">
        {heading}
      </div>
      <table className="w-full text-[11px] border-collapse">
        <thead>
          <tr className="border-t border-slate-500 border-b-[3px] border-double border-slate-700 text-slate-950 font-bold">
            <th className="py-2 pr-2 text-left w-[58px] leading-tight align-middle">
              Kode<br />Akun
            </th>
            <th className="py-2 px-2 text-left align-middle">Nama Akun / Deskripsi</th>
            <th className="py-2 pl-2 text-right whitespace-nowrap align-middle w-[112px]">
              Jumlah (Rp)
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => {
            if (row.isHeader) {
              return (
                <tr key={idx}>
                  <td colSpan={3} className={`${idx === 0 ? 'pt-2.5' : 'pt-4'} pb-1 font-bold text-[11px] text-slate-950 uppercase tracking-wide`}>
                    {row.label}
                  </td>
                </tr>
              );
            }
            if (row.isTotal) {
              return (
                <tr key={idx} className="border-t border-slate-600 border-b-[3px] border-double border-slate-800 font-bold text-slate-950">
                  <td className="py-2 pr-2 font-num tabular-nums">{row.code || ''}</td>
                  <td className="py-2 px-2 uppercase">{row.label}</td>
                  <td className="py-2 pl-2 text-right font-num tabular-nums whitespace-nowrap">
                    {formatReportCellValue(row.amount, { parenthesesNegative: true })}
                  </td>
                </tr>
              );
            }
            if (row.isSubtotal) {
              return (
                <tr key={idx} className="border-t border-slate-400 font-bold text-slate-950">
                  <td className="py-2 pr-2 font-num tabular-nums">{row.code || ''}</td>
                  <td className="py-2 px-2">{row.label}</td>
                  <td className="py-2 pl-2 text-right font-num tabular-nums whitespace-nowrap">
                    {formatReportCellValue(row.amount, { parenthesesNegative: true })}
                  </td>
                </tr>
              );
            }
            return (
              <tr key={idx} className="border-b border-slate-100 text-slate-900">
                <td className="py-1.5 pr-2 font-num tabular-nums text-slate-800 whitespace-nowrap align-top">
                  {row.code || ''}
                </td>
                <td className="py-1.5 px-2 text-slate-900 leading-snug align-top">
                  {row.label}
                </td>
                <td className="py-1.5 pl-2 text-right font-num tabular-nums text-slate-900 whitespace-nowrap align-top">
                  {row.label ? formatReportCellValue(row.amount, { parenthesesNegative: true }) : ''}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-7 items-start">
      {renderTable('AKTIVA (ASET)', assetRows)}
      {renderTable('KEWAJIBAN & EKUITAS', liabilityEquityRows)}
    </div>
  );
}

export function FormalStatementTable({
  heading,
  columns,
  rows,
  dashZero = true,
  parenthesesNegative = true,
  variant = 'classic',
}: {
  heading?: string;
  columns: Array<{ label: string; align?: 'left' | 'right'; className?: string }>;
  rows: Array<{ cells: Array<ReactNode>; tone?: 'normal' | 'header' | 'subtotal' | 'total' }>;
  dashZero?: boolean;
  parenthesesNegative?: boolean;
  variant?: 'classic' | 'income';
}) {
  const isIncome = variant === 'income';
  return (
    <div className="bg-white overflow-x-auto print:overflow-visible">
      {heading ? (
        <div
          data-pdf-avoid-break="heading"
          className="text-[11.5px] font-bold uppercase tracking-wide text-slate-950 mb-2"
        >
          {heading}
        </div>
      ) : null}
      <table className="w-full text-[11.5px] border-collapse">
        <thead>
          <tr className="border-t-[3px] border-double border-slate-700 border-b-[3px] border-double border-slate-700 text-slate-950 font-bold">
            {columns.map((c, idx) => (
              <th
                key={idx}
                className={`py-2.5 whitespace-nowrap ${
                  idx === 0 ? 'pl-1.5 pr-2.5' : idx === columns.length - 1 ? 'pl-2.5 pr-1.5' : 'px-2.5'
                } ${c.align === 'right' ? 'text-right' : 'text-left'} ${c.className || ''}`}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, idx) => {
            if (r.tone === 'header') {
              return (
                <tr key={idx}>
                  <td
                    colSpan={columns.length}
                    className={`${idx === 0 ? 'pt-3.5' : 'pt-5'} pb-1.5 pl-1.5 pr-2.5 font-bold text-[11.5px] text-slate-950 uppercase tracking-wide`}
                  >
                    {r.cells[0]}
                  </td>
                </tr>
              );
            }

            if (isIncome && r.tone === 'subtotal') {
              return (
                <tr key={idx} className="font-bold text-slate-950">
                  {r.cells.map((cell, cIdx) => {
                    const isFirst = cIdx === 0;
                    const isLast = cIdx === columns.length - 1;
                    const padClass = isFirst ? 'pl-1.5 pr-2.5' : isLast ? 'pl-2.5 pr-1.5' : 'px-2.5';
                    const align = columns[cIdx]?.align === 'right' ? 'text-right font-num tabular-nums whitespace-nowrap' : 'text-left';
                    return (
                      <td
                        key={cIdx}
                        className={`py-2.5 ${padClass} ${align} ${isLast ? 'border-t border-slate-500' : ''}`}
                      >
                        {typeof cell === 'number'
                          ? formatReportCellValue(cell, { dashZero: false, parenthesesNegative })
                          : cell}
                      </td>
                    );
                  })}
                </tr>
              );
            }

            if (isIncome && r.tone === 'total') {
              return (
                <tr key={idx} className="font-bold text-slate-950 text-[12px]">
                  {r.cells.map((cell, cIdx) => {
                    const isFirst = cIdx === 0;
                    const isLast = cIdx === columns.length - 1;
                    const padClass = isFirst ? 'pl-1.5 pr-2.5' : isLast ? 'pl-2.5 pr-1.5' : 'px-2.5';
                    const align = columns[cIdx]?.align === 'right' ? 'text-right font-num tabular-nums whitespace-nowrap' : 'text-left';
                    return (
                      <td
                        key={cIdx}
                        className={`py-2.5 ${padClass} uppercase ${align} ${
                          isLast ? 'border-t border-slate-500 border-b-[3px] border-double border-slate-800' : ''
                        }`}
                      >
                        {typeof cell === 'number'
                          ? formatReportCellValue(cell, { dashZero: false, parenthesesNegative })
                          : cell}
                      </td>
                    );
                  })}
                </tr>
              );
            }

            const cls =
              r.tone === 'total'
                ? 'border-t border-slate-600 border-b-[3px] border-double border-slate-800 font-bold text-slate-950'
                : r.tone === 'subtotal'
                ? 'border-t border-slate-400 border-b border-slate-200 font-bold text-slate-950'
                : 'border-b border-slate-100 text-slate-900';

            return (
              <tr key={idx} className={cls}>
                {r.cells.map((cell, cIdx) => {
                  const isFirst = cIdx === 0;
                  const isLast = cIdx === columns.length - 1;
                  const isRight = columns[cIdx]?.align === 'right';
                  const align = isRight ? 'text-right font-num tabular-nums whitespace-nowrap' : 'text-left';
                  const shouldIndentIncomeSub = isIncome && r.tone === 'normal' && isFirst;
                  const padX = shouldIndentIncomeSub
                    ? 'pl-9 sm:pl-12 pr-2.5'
                    : isFirst
                    ? 'pl-1.5 pr-2.5'
                    : isLast
                    ? 'pl-2.5 pr-1.5'
                    : 'px-2.5';
                  const padY = r.tone === 'normal' ? 'py-2' : 'py-2.5';
                  return (
                    <td
                      key={cIdx}
                      className={`${padY} ${padX} align-top leading-snug ${align}`}
                    >
                      {typeof cell === 'number'
                        ? formatReportCellValue(cell, { dashZero, parenthesesNegative })
                        : cell}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-slate-400 border-b border-slate-200">
                Belum ada mutasi transaksi pada periode ini.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function FormalWorksheetTable({ summary }: { summary: WorksheetSummary }) {
  const { rows, subtotal, netProfit, balancing, balancedTotal } = summary;
  return (
    <div className="bg-white overflow-x-auto print:overflow-visible">
      <table className="w-full text-[10.5px] border-collapse">
        <thead>
          <tr className="border-t-[3px] border-double border-slate-700 text-slate-950 font-bold">
            <th rowSpan={2} className="px-2 py-2 text-left border-b-[3px] border-double border-slate-700 align-middle whitespace-nowrap">
              Kode
            </th>
            <th rowSpan={2} className="px-2 py-2 text-left border-b-[3px] border-double border-slate-700 align-middle min-w-[155px]">
              Nama Akun
            </th>
            <th colSpan={2} className="px-2 py-1.5 text-center border-b border-slate-300">
              Neraca Saldo
            </th>
            <th colSpan={2} className="px-2 py-1.5 text-center border-b border-slate-300">
              Jurnal Penyesuaian
            </th>
            <th colSpan={2} className="px-2 py-1.5 text-center border-b border-slate-300">
              Setelah Penyesuaian
            </th>
            <th colSpan={2} className="px-2 py-1.5 text-center border-b border-slate-300">
              Laba Rugi
            </th>
            <th colSpan={2} className="px-2 py-1.5 text-center border-b border-slate-300">
              Neraca
            </th>
          </tr>
          <tr className="border-b-[3px] border-double border-slate-700 text-slate-900 font-bold text-[10px]">
            <th className="px-2 py-1.5 text-right whitespace-nowrap">Debet</th>
            <th className="px-2 py-1.5 text-right whitespace-nowrap">Kredit</th>
            <th className="px-2 py-1.5 text-right whitespace-nowrap">Debet</th>
            <th className="px-2 py-1.5 text-right whitespace-nowrap">Kredit</th>
            <th className="px-2 py-1.5 text-right whitespace-nowrap">Debet</th>
            <th className="px-2 py-1.5 text-right whitespace-nowrap">Kredit</th>
            <th className="px-2 py-1.5 text-right whitespace-nowrap">Debet</th>
            <th className="px-2 py-1.5 text-right whitespace-nowrap">Kredit</th>
            <th className="px-2 py-1.5 text-right whitespace-nowrap">Debet</th>
            <th className="px-2 py-1.5 text-right whitespace-nowrap">Kredit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.code} className="border-b border-slate-100 text-slate-900">
              <td className="px-2 py-1.5 font-num font-semibold whitespace-nowrap">{r.code}</td>
              <td className="px-2 py-1.5">{r.name}</td>
              <td className="px-2 py-1.5 text-right font-num tabular-nums whitespace-nowrap">{formatReportCellValue(r.nsDebet, { dashZero: true })}</td>
              <td className="px-2 py-1.5 text-right font-num tabular-nums whitespace-nowrap">{formatReportCellValue(r.nsKredit, { dashZero: true })}</td>
              <td className="px-2 py-1.5 text-right font-num tabular-nums whitespace-nowrap">{formatReportCellValue(r.ajpDebet, { dashZero: true })}</td>
              <td className="px-2 py-1.5 text-right font-num tabular-nums whitespace-nowrap">{formatReportCellValue(r.ajpKredit, { dashZero: true })}</td>
              <td className="px-2 py-1.5 text-right font-num tabular-nums whitespace-nowrap">{formatReportCellValue(r.spDebet, { dashZero: true })}</td>
              <td className="px-2 py-1.5 text-right font-num tabular-nums whitespace-nowrap">{formatReportCellValue(r.spKredit, { dashZero: true })}</td>
              <td className="px-2 py-1.5 text-right font-num tabular-nums whitespace-nowrap">{formatReportCellValue(r.lrDebet, { dashZero: true })}</td>
              <td className="px-2 py-1.5 text-right font-num tabular-nums whitespace-nowrap">{formatReportCellValue(r.lrKredit, { dashZero: true })}</td>
              <td className="px-2 py-1.5 text-right font-num tabular-nums whitespace-nowrap">{formatReportCellValue(r.nerDebet, { dashZero: true })}</td>
              <td className="px-2 py-1.5 text-right font-num tabular-nums whitespace-nowrap">{formatReportCellValue(r.nerKredit, { dashZero: true })}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-slate-500 font-bold text-slate-950">
            <td colSpan={2} className="px-2 py-2 uppercase">Jumlah Mutasi Akun</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.nsDebet, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.nsKredit, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.ajpDebet, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.ajpKredit, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.spDebet, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.spKredit, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.lrDebet, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.lrKredit, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.nerDebet, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.nerKredit, { dashZero: true })}</td>
          </tr>
          <tr className="border-t border-slate-200 font-bold text-slate-900">
            <td colSpan={2} className="px-2 py-2 uppercase">
              {netProfit >= 0 ? 'Laba Bersih Periode' : 'Rugi Bersih Periode'}
            </td>
            <td colSpan={6} className="px-2 py-2 text-right font-num text-slate-400">-</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(balancing.lrDebet, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(balancing.lrKredit, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(balancing.nerDebet, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(balancing.nerKredit, { dashZero: true })}</td>
          </tr>
          <tr className="border-t border-slate-600 border-b-[3px] border-double border-slate-800 font-bold text-slate-950">
            <td colSpan={2} className="px-2 py-2 uppercase">Total Seimbang (Balanced)</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.nsDebet, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.nsKredit, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.ajpDebet, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.ajpKredit, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.spDebet, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(subtotal.spKredit, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(balancedTotal.lrDebet, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(balancedTotal.lrKredit, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(balancedTotal.nerDebet, { dashZero: true })}</td>
            <td className="px-2 py-2 text-right font-num tabular-nums">{formatReportCellValue(balancedTotal.nerKredit, { dashZero: true })}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
