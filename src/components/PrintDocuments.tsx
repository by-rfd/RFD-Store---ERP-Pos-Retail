import { formatPointReceiptMessage, type PointSettingsConfig } from '../lib/pointAndGeneralConfig';
import { formatPlainNumber, formatUsCommaNumber, numberToTerbilang, type PrintDesignConfig } from '../lib/printUtils';
import type { Customer, Sale, StoreProfile } from '../types';
import { BarcodeSvg } from './BarcodeSvg';
import { ReceiptWatermark } from './ReceiptWatermark';
import { useStoreLogo } from '../lib/StoreLogoContext';

function formatPaymentLabel(method?: string): string {
  switch ((method || '').toLowerCase()) {
    case 'tunai':
    case 'cash':
      return 'Tunai';
    case 'transfer':
    case 'tf':
      return 'TF';
    case 'qris':
      return 'QRIS';
    case 'ewallet':
    case 'e-wallet':
      return 'E-Wallet';
    case 'debit':
      return 'Debit';
    case 'piutang':
    case 'kredit':
      return 'Piutang';
    default:
      return method ? method.toUpperCase() : 'Tunai';
  }
}

function formatStrukDateTime(iso: string): { date: string; time: string } {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return { date: iso, time: '' };
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return { date: `${mm}/${dd}/${yyyy}`, time: `${hh}.${min}.${ss} WIB` };
}

function formatFakturDateTime(iso: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy}  ${hh}:${min}:${ss}`;
}

function formatDueDate(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/* =====================================================================
 * 1. STRUK / NOTA THERMAL — Exact match to struk_rfd_0bcd5e3e.png
 * ===================================================================== */
export function StrukThermalDoc({
  sale,
  store,
  customer,
  design,
  pointSettings,
}: {
  sale: Sale;
  store: StoreProfile;
  customer?: Customer;
  design: PrintDesignConfig;
  pointSettings?: PointSettingsConfig;
}) {
  const storeLogo = useStoreLogo();
  const dt = formatStrukDateTime(sale.soldAt);
  const totalQty = sale.items.reduce((sum, it) => sum + it.qty, 0);
  const isCash = sale.paymentMethod === 'tunai';
  const widthClass = design.strukPaperSize === '80mm' ? 'w-[300px]' : 'w-[240px]';
  const barcodeCode = sale.invoiceNo.replace(/[^A-Z0-9-]/gi, '').toUpperCase() || 'RFD00001';
  const customPointMsg =
    pointSettings && pointSettings.mode !== 'none'
      ? formatPointReceiptMessage(pointSettings, {
          earnedPoints: sale.pointsEarned || 0,
          totalPoints: customer?.points || 0,
          soldAtIso: sale.soldAt,
        })
      : '';

  return (
    <div
      className={`${widthClass} relative overflow-hidden mx-auto bg-white text-[#111111] px-4 py-5 font-sans text-[11px] leading-[1.4] border border-slate-200 print:border-0 print:px-1.5 print:py-2`}
    >
      <ReceiptWatermark />
      <div className="relative z-10">
      {/* Header */}
      <div className="text-center pb-3">
        {design.showLogo && (
          <img
            src={storeLogo}
            alt={design.strukStoreName || store.name}
            className="h-9 w-auto mx-auto mb-1.5 object-contain"
          />
        )}
        <div className="text-[17px] font-extrabold tracking-tight leading-tight text-[#1a1a1a]">
          {design.strukStoreName || store.name}
        </div>
        {(design.strukAddress || store.address) && (
          <div className="text-[10px] text-[#333333] mt-0.5 leading-snug">
            {design.strukAddress || store.address}
          </div>
        )}
        <div className="text-[10px] text-[#333333] mt-0.5">
          {[design.strukPhone || store.phone, design.strukWebsite].filter(Boolean).join(' | ')}
        </div>
      </div>

      {/* Meta */}
      <div className="flex items-start justify-between text-[10.5px] pb-2 gap-2">
        <div className="space-y-0.5 min-w-0">
          <div className="flex">
            <span className="w-10 shrink-0">No</span>
            <span className="truncate">: {sale.invoiceNo}</span>
          </div>
          <div className="flex">
            <span className="w-10 shrink-0">Kasir</span>
            <span className="truncate">: {sale.cashierName || 'Admin'}</span>
          </div>
          <div className="flex">
            <span className="w-10 shrink-0">Pel.</span>
            <span className="truncate">: {sale.customerName || 'Umum'}</span>
          </div>
        </div>
        <div className="text-right shrink-0 space-y-0.5 tabular-nums text-[10px]">
          <div>{dt.date}</div>
          <div>{dt.time}</div>
        </div>
      </div>

      <div className="border-t border-dotted border-slate-700 my-2" />

      {/* Items */}
      <div className="space-y-2 py-0.5">
        {sale.items.map((it, idx) => (
          <div key={`${it.productId}-${idx}`} className="text-[11px]">
            <div className="font-medium text-[#111111] leading-snug">{it.name}</div>
            <div className="flex items-center justify-between text-[10.5px] tabular-nums">
              <span>
                {it.qty} {it.unitName.toLowerCase()} &nbsp; x &nbsp; {formatPlainNumber(it.unitPrice)}
                {it.discount > 0 ? ` (-${formatPlainNumber(it.discount)})` : ''}
              </span>
              <span className="font-medium">{formatPlainNumber(it.subtotal)}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-dotted border-slate-700 my-2" />

      {/* Totals */}
      <div className="space-y-0.5 text-[11px] tabular-nums">
        <div className="flex justify-between font-bold">
          <span className="font-normal">Item : {totalQty}</span>
          <span>{formatPlainNumber(sale.grandTotal)}</span>
        </div>
        {sale.discountTotal > 0 && (
          <div className="flex justify-between text-[10.5px]">
            <span>Diskon</span>
            <span>-{formatPlainNumber(sale.discountTotal)}</span>
          </div>
        )}
        {sale.taxAmount > 0 && (
          <div className="flex justify-between text-[10.5px]">
            <span>Pajak</span>
            <span>{formatPlainNumber(sale.taxAmount)}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span>{formatPaymentLabel(sale.paymentMethod)}</span>
          <span>{sale.paidAmount > 0 ? formatPlainNumber(sale.paidAmount) : '-'}</span>
        </div>
        {(isCash || (sale.changeAmount || 0) > 0) && (
          <>
            <div className="border-t border-slate-800 my-1" />
            <div className="flex justify-between font-bold text-[12px]">
              <span>Kembali</span>
              <span>{formatPlainNumber(sale.changeAmount || 0)}</span>
            </div>
          </>
        )}
        {sale.remainingAmount > 0 && (
          <div className="flex justify-between font-bold text-[11px] pt-0.5">
            <span>Sisa Piutang</span>
            <span>{formatPlainNumber(sale.remainingAmount)}</span>
          </div>
        )}
      </div>

      {/* Notice */}
      {design.strukNotice.trim() && (
        <div className="text-center text-[10.5px] leading-snug mt-4 whitespace-pre-line text-[#222222]">
          {design.strukNotice}
        </div>
      )}

      {/* Loyalty Points */}
      {design.strukShowPoints && (!pointSettings || pointSettings.mode !== 'none' || (sale.pointsEarned || 0) > 0) && (
        <>
          <div className="border-t border-dotted border-slate-700 my-2.5" />
          <div className="text-center text-[10px] leading-snug space-y-0.5 whitespace-pre-line">
            {customPointMsg ? (
              <div>{customPointMsg}</div>
            ) : (
              <>
                <div>
                  Poin transaksi : {sale.pointsEarned || 0}, periode
                  <br />
                  poin akan hangus pada {design.strukPointExpiry || '01/01/2027'}
                </div>
                <div className="font-medium">Poin anda : {customer?.points || 0}</div>
              </>
            )}
          </div>
        </>
      )}

      {/* Debt — tampil hanya jika pelanggan memiliki utang */}
      {(() => {
        const totalDebt = Math.max(0, customer?.receivableBalance || 0, sale.remainingAmount || 0);
        if (!design.strukShowDebt || totalDebt <= 0) return null;
        return (
          <>
            <div className="border-t border-dotted border-slate-700 my-2.5" />
            <div className="text-center text-[10.5px] font-medium tabular-nums">
              Total Utang anda : Rp. {formatPlainNumber(totalDebt)}
            </div>
          </>
        );
      })()}

      {/* Barcode */}
      {design.strukShowBarcode && (
        <div className="mt-3 flex justify-center">
          <BarcodeSvg value={barcodeCode} height={30} />
        </div>
      )}
      </div>
    </div>
  );
}

/* =====================================================================
 * 2. FAKTUR PENJUALAN — Exact match to Faktur_Penjualan_RFD_7ab50d7c.png
 * ===================================================================== */
export function FakturPenjualanDoc({
  sale,
  store,
  customer,
  design,
  operatorName,
  pointSettings,
}: {
  sale: Sale;
  store: StoreProfile;
  customer?: Customer;
  design: PrintDesignConfig;
  operatorName?: string;
  pointSettings?: PointSettingsConfig;
}) {
  const totalQty = sale.items.reduce((sum, it) => sum + it.qty, 0);
  const printStamp = formatFakturDateTime(new Date().toISOString());
  const terbilangText = numberToTerbilang(sale.grandTotal);
  const otherFee = Math.max(0, sale.grandTotal - (sale.subtotal - sale.discountTotal + sale.taxAmount));
  const customPointMsg =
    pointSettings && pointSettings.mode !== 'none'
      ? formatPointReceiptMessage(pointSettings, {
          earnedPoints: sale.pointsEarned || 0,
          totalPoints: customer?.points || 0,
          soldAtIso: sale.soldAt,
        })
      : '';

  const storeLogo = useStoreLogo();
  return (
    <div className="w-full max-w-[920px] mx-auto bg-white text-[#111111] px-7 py-6 font-sans text-[12px] leading-[1.35] border border-slate-200 print:border-0 print:px-2 print:py-2 print:max-w-full">
      {/* 3-Column Header matching Faktur_Penjualan_RFD_7ab50d7c.png */}
      <div className="flex flex-col sm:flex-row items-start justify-between gap-4 pb-3 border-b-[1.5px] border-black">
        {/* Logo */}
        <div className="shrink-0 pt-2 sm:w-[190px]">
          {design.showLogo && (
            <img
              src={storeLogo}
              alt={design.fakturStoreName || store.name}
              className="h-12 w-auto object-contain"
            />
          )}
        </div>

        {/* Store Identity */}
        <div className="flex-1 min-w-0 leading-[1.28]">
          <div className="text-[19px] font-extrabold tracking-tight text-black">
            {design.fakturTitle || 'FAKTUR PENJUALAN'}
          </div>
          <div className="text-[16px] font-extrabold text-black mt-0.5">
            {design.fakturStoreName || store.name}
          </div>
          <div className="text-[11.5px] text-[#222222] mt-0.5 whitespace-pre-line max-w-[290px]">
            {design.fakturAddress || store.address}
          </div>
          {(design.fakturPhone || store.phone) && (
            <div className="text-[11.5px] text-[#222222]">{design.fakturPhone || store.phone}</div>
          )}
          {design.fakturWebsite && (
            <div className="text-[11.5px] text-[#222222]">{design.fakturWebsite}</div>
          )}
        </div>

        {/* Invoice Meta */}
        <div className="shrink-0 sm:w-[250px] text-[12px] space-y-1">
          {[
            ['No Transaksi', sale.invoiceNo],
            ['Tanggal', formatFakturDateTime(sale.soldAt)],
            ['Pelanggan', sale.customerName || 'Umum'],
            ['Alamat', customer?.address || '-'],
            ['Sales', sale.salesRepName || ''],
          ].map(([k, v]) => (
            <div key={k} className="flex items-start gap-2">
              <span className="w-[82px] shrink-0 text-[#222222]">{k}</span>
              <span className="truncate font-medium">: {v}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Line Items Table */}
      <table className="w-full border-collapse text-[12px]">
        <thead>
          <tr className="border-b-[1.5px] border-black text-left font-bold text-black">
            <th className="py-2 pr-2 w-10 text-center">No.</th>
            <th className="py-2 px-2">Nama Item</th>
            <th className="py-2 px-2 w-[140px]">Info</th>
            <th className="py-2 px-2 w-[62px] text-center">Jml</th>
            <th className="py-2 px-2 w-[72px] text-center">Satuan</th>
            <th className="py-2 px-2 w-[112px] text-right">Harga</th>
            <th className="py-2 px-2 w-[76px] text-right">Disc.</th>
            <th className="py-2 pl-2 w-[120px] text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {sale.items.map((it, idx) => (
            <tr key={`${it.productId}-${idx}`} className="align-top">
              <td className="py-2.5 pr-2 text-center tabular-nums">{idx + 1}.</td>
              <td className="py-2.5 px-2 font-medium text-black">{it.name}</td>
              <td className="py-2.5 px-2 text-[#333333]">{sale.note || ''}</td>
              <td className="py-2.5 px-2 text-center tabular-nums">{it.qty}</td>
              <td className="py-2.5 px-2 text-center uppercase">{it.unitName}</td>
              <td className="py-2.5 px-2 text-right tabular-nums whitespace-nowrap">
                Rp. {formatUsCommaNumber(it.unitPrice)}
              </td>
              <td className="py-2.5 px-2 text-right tabular-nums">
                {it.discount > 0 ? formatUsCommaNumber(it.discount) : '0'}
              </td>
              <td className="py-2.5 pl-2 text-right tabular-nums whitespace-nowrap font-medium">
                Rp. {formatUsCommaNumber(it.subtotal)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Generous Invoice Body Spacing matching PNG */}
      <div className={sale.items.length <= 3 ? 'min-h-[160px]' : 'min-h-[48px]'} />

      {/* Footer 3-Column Section matching Faktur_Penjualan_RFD_7ab50d7c.png */}
      <div className="border-t-[1.5px] border-black pt-2.5 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        {/* Left: Ket + Bank Box + Signatures */}
        <div className="md:col-span-4 space-y-3">
          <div>
            <div className="text-[11.5px] mb-1">Ket :</div>
            <div className="border border-black px-3 py-2 text-[11.5px] font-bold leading-snug bg-white">
              <div>{design.fakturBankTitle}</div>
              {design.fakturBankLine1 && <div>{design.fakturBankLine1}</div>}
              {design.fakturBankLine2 && <div>{design.fakturBankLine2}</div>}
              {design.fakturBankAccountName && <div>{design.fakturBankAccountName}</div>}
            </div>
          </div>

          {design.showSignature && (
            <div className="grid grid-cols-2 gap-3 pt-1 text-center text-[11.5px]">
              <div className="flex flex-col items-center justify-between h-[76px]">
                <div>Hormat Kami</div>
                <div className="border-b border-dotted border-slate-400 w-24 h-6" />
                <div>({design.fakturSignerName || operatorName || 'Admin'})</div>
              </div>
              <div className="flex flex-col items-center justify-between h-[76px]">
                <div>Penerima</div>
                <div className="h-6" />
                <div>(.......................)</div>
              </div>
            </div>
          )}
        </div>

        {/* Middle: Summary Details + Terbilang + Thanks */}
        <div className="md:col-span-5 flex flex-col justify-between space-y-4">
          <div className="space-y-0.5 text-[11.5px] tabular-nums">
            <div className="grid grid-cols-[90px_14px_24px_1fr] items-center">
              <span>Jml Item</span>
              <span>:</span>
              <span />
              <span className="text-right max-w-[100px]">{totalQty}</span>
            </div>
            <div className="grid grid-cols-[90px_14px_24px_1fr] items-center">
              <span>Potongan</span>
              <span>:</span>
              <span>Rp.</span>
              <span className="text-right max-w-[100px]">{formatUsCommaNumber(sale.discountTotal)}</span>
            </div>
            <div className="grid grid-cols-[90px_14px_24px_1fr] items-center">
              <span>Pajak</span>
              <span>:</span>
              <span>Rp.</span>
              <span className="text-right max-w-[100px]">{formatUsCommaNumber(sale.taxAmount)}</span>
            </div>
            <div className="grid grid-cols-[90px_14px_24px_1fr] items-center">
              <span>Biaya Lain</span>
              <span>:</span>
              <span>Rp.</span>
              <span className="text-right max-w-[100px]">{otherFee > 0 ? formatUsCommaNumber(otherFee) : ''}</span>
            </div>
            <div className="grid grid-cols-[90px_14px_1fr] items-center">
              <span>Tgl J.Tempo</span>
              <span>:</span>
              <span>{formatDueDate(sale.dueDate)}</span>
            </div>
            <div className="grid grid-cols-[90px_14px_1fr] items-start pt-0.5">
              <span>Terbilang</span>
              <span>:</span>
              <span className="italic text-[#111111] leading-snug">{terbilangText}</span>
            </div>
          </div>

          <div className="text-[10.5px] leading-snug text-[#222222] pt-2 space-y-1">
            {customPointMsg && (
              <div className="text-[10px] text-[#0D4678] font-medium whitespace-pre-line border-b border-dotted border-slate-300 pb-1">
                {customPointMsg}
              </div>
            )}
            <div className="font-medium">{design.fakturThanks}</div>
            <div className="mt-0.5 text-[10px] text-[#444444] tabular-nums">
              Tanggal cetak : {printStamp} &nbsp;&nbsp; User : {operatorName || sale.cashierName || 'Admin'}
            </div>
          </div>
        </div>

        {/* Right: Money Totals + Red Warning Box */}
        <div className="md:col-span-3 flex flex-col justify-between space-y-4">
          <div className="space-y-0.5 text-[11.5px] tabular-nums">
            {[
              ['Subtotal', formatUsCommaNumber(sale.subtotal)],
              ['Total Akhir', formatUsCommaNumber(sale.grandTotal)],
              ['Dp PO', '0'],
              ['Tunai/TF/QRIS', formatUsCommaNumber(sale.paidAmount)],
              ['Sisa', formatUsCommaNumber(sale.remainingAmount)],
            ].map(([label, val]) => (
              <div key={label} className="grid grid-cols-[1fr_10px_24px_66px] items-center">
                <span className="text-right pr-1 font-medium">{label}</span>
                <span>:</span>
                <span>Rp.</span>
                <span className={`text-right ${label === 'Total Akhir' ? 'font-bold' : ''}`}>{val}</span>
              </div>
            ))}
          </div>

          {design.fakturWarning.trim() && (
            <div className="border-[1.5px] border-red-600 px-2.5 py-2 text-center text-[10.5px] font-bold text-red-600 leading-snug whitespace-pre-line">
              {design.fakturWarning}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
