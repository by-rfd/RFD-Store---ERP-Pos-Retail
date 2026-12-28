import { formatPlainNumber, printElement } from '../../lib/printUtils';
import { formatRupiah } from '../../lib/format';
import { BarcodeSvg } from '../BarcodeSvg';
import { useStoreLogo } from '../../lib/StoreLogoContext';
import { ReceiptWatermark } from '../ReceiptWatermark';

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

export interface ThermalReceiptLine {
  label: string;
  value: string;
  bold?: boolean;
}

export interface ThermalReceiptItem {
  name: string;
  qty: number;
  unitName: string;
  unitPrice: number;
  subtotal: number;
  targetNumber?: string;
  tokenNumber?: string;
  isPlnToken?: boolean;
}

export interface ThermalPlnTokenEntry {
  label: string;
  meterNo?: string;
  token: string;
}

export interface ThermalReceiptData {
  header: string;
  address?: string;
  phone?: string;
  website?: string;
  title: string;
  refNo: string;
  date: string;
  drawerLabel?: string;
  operator?: string;
  customerName?: string;
  lines: ThermalReceiptLine[];
  items?: ThermalReceiptItem[];
  discount?: number;
  cashPaid?: number;
  nonCashPaid?: number;
  changeAmount?: number;
  paymentMethod?: string;
  plnTokens?: ThermalPlnTokenEntry[];
  showPoints?: boolean;
  pointsEarned?: number;
  pointBalance?: number;
  pointExpiry?: string;
  showBarcode?: boolean;
  totalLabel?: string;
  totalValue?: number;
  footer?: string;
  paperSize: '58mm' | '80mm';
}

export function formatPlnTokenDisplay(raw: string): string {
  const cleaned = (raw || '').trim().toUpperCase();
  if (!cleaned) return '';
  const digitsOnly = cleaned.replace(/[\s-]+/g, '');
  if (/^\d{8,}$/.test(digitsOnly)) {
    return digitsOnly.replace(/(.{4})/g, '$1 ').trim();
  }
  return cleaned;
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

export function buildThermalPlainText(data: ThermalReceiptData): string {
  const width = data.paperSize === '58mm' ? 32 : 42;
  const line = '-'.repeat(width);
  const dblLine = '='.repeat(width);
  const pad = (l: string, r: string) => {
    const space = Math.max(1, width - l.length - r.length);
    return `${l}${' '.repeat(space)}${r}`;
  };
  const center = (s: string) => {
    if (s.length >= width) return s.slice(0, width);
    const left = Math.floor((width - s.length) / 2);
    return `${' '.repeat(left)}${s}`;
  };
  const dt = formatStrukDateTime(data.date);
  const plnTokens = (data.plnTokens || []).filter((t) => t.token.trim());

  const out: string[] = [
    center((data.header || 'RFD STORE').toUpperCase()),
  ];
  if (data.address) out.push(center(data.address));
  const contact = [data.phone, data.website].filter(Boolean).join(' | ');
  if (contact) out.push(center(contact));
  out.push(line);
  out.push(pad(`No   : ${data.refNo}`, dt.date));
  out.push(pad(`Kasir: ${data.operator || 'Admin'}`, dt.time));
  if (data.customerName) out.push(`Pel. : ${data.customerName}`);
  else if (data.drawerLabel) out.push(`Laci : ${data.drawerLabel}`);
  out.push(line);

  if (data.items && data.items.length > 0) {
    const totalQty = data.items.reduce((sum, it) => sum + it.qty, 0);
    for (const it of data.items) {
      out.push(it.name);
      out.push(
        pad(
          `${it.qty} ${it.unitName.toLowerCase()} x ${formatPlainNumber(it.unitPrice)}`,
          formatPlainNumber(it.subtotal),
        ),
      );
      if (it.targetNumber) out.push(`  ID/No: ${it.targetNumber}`);
    }
    out.push(line);
    out.push(pad(`Item : ${totalQty}`, formatPlainNumber(data.totalValue || 0)));
    if (data.discount && data.discount > 0) {
      out.push(pad('Diskon', `-${formatPlainNumber(data.discount)}`));
    }
    const method = (data.paymentMethod || (data.nonCashPaid && data.nonCashPaid > 0 ? 'transfer' : 'tunai')).toLowerCase();
    const paidAmt = method === 'tunai' ? (data.cashPaid || 0) : (data.nonCashPaid || data.cashPaid || 0);
    out.push(pad(formatPaymentLabel(method), paidAmt > 0 ? formatPlainNumber(paidAmt) : '-'));
    if (method === 'tunai' || (data.changeAmount || 0) > 0) {
      out.push(pad('Kembali', formatPlainNumber(data.changeAmount || 0)));
    }
  } else {
    for (const item of data.lines) {
      out.push(pad(item.label, item.value));
    }
    if (typeof data.totalValue === 'number') {
      out.push(line);
      out.push(pad(data.totalLabel || 'TOTAL', formatRupiah(data.totalValue)));
    }
  }

  out.push(line);
  const notice = data.footer?.trim() || 'Barang yang sudah dibeli\ntidak dapat ditukar kembali';
  for (const nLine of notice.split('\n')) {
    out.push(center(nLine.trim()));
  }

  if (plnTokens.length > 0) {
    out.push(dblLine);
    out.push(center('NO. TOKEN PLN'));
    for (const entry of plnTokens) {
      if (entry.meterNo) out.push(center(`ID Meter: ${entry.meterNo}`));
      out.push(center(formatPlnTokenDisplay(entry.token)));
    }
    out.push(dblLine);
  }

  out.push(line);
  out.push(center(data.refNo));
  out.push('\n\n\n');
  return out.join('\n');
}

export function printThermalUsbBrowser(element: HTMLElement | null, data: ThermalReceiptData) {
  if (!element) return;
  printElement(element, {
    title: `${data.title} — ${data.refNo}`,
    pageSize: data.paperSize === '58mm' ? '58mm auto' : '80mm auto',
    margin: '2mm',
  });
}

export async function printThermalBluetooth(
  data: ThermalReceiptData,
): Promise<{ ok: boolean; msg: string }> {
  const nav = navigator as unknown as {
    bluetooth?: {
      requestDevice: (opts: Record<string, unknown>) => Promise<{
        gatt?: {
          connect: () => Promise<{
            getPrimaryServices: () => Promise<
              Array<{
                getCharacteristics: () => Promise<
                  Array<{
                    properties: { write?: boolean; writeWithoutResponse?: boolean };
                    writeValue: (val: Uint8Array) => Promise<void>;
                  }>
                >;
              }>
            >;
          }>;
        };
        name?: string;
      }>;
    };
  };

  if (!nav.bluetooth) {
    return {
      ok: false,
      msg: 'Browser ini belum mendukung Web Bluetooth langsung. Gunakan tombol Cetak USB / Browser (format thermal 58/80mm siap cetak) atau buka via Chrome Android.',
    };
  }

  try {
    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [
        '000018f0-0000-1000-8000-00805f9b34fb',
        'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
      ],
    });
    const server = await device.gatt?.connect();
    if (!server) {
      return { ok: false, msg: 'Tidak dapat terhubung ke printer Bluetooth.' };
    }
    const services = await server.getPrimaryServices();
    let writableChar: { writeValue: (v: Uint8Array) => Promise<void> } | null = null;
    for (const svc of services) {
      const chars = await svc.getCharacteristics();
      const found = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
      if (found) {
        writableChar = found;
        break;
      }
    }
    if (!writableChar) {
      return { ok: false, msg: 'Karakteristik tulis ESC/POS tidak ditemukan pada printer ini.' };
    }

    const encoder = new TextEncoder();
    const escInit = new Uint8Array([0x1b, 0x40]);
    const textBytes = encoder.encode(buildThermalPlainText(data));
    await writableChar.writeValue(escInit);

    const chunkSize = 120;
    for (let i = 0; i < textBytes.length; i += chunkSize) {
      await writableChar.writeValue(textBytes.slice(i, i + chunkSize));
    }
    return {
      ok: true,
      msg: `Struk ${data.paperSize} terkirim ke printer Bluetooth ${device.name || ''}.`,
    };
  } catch (err) {
    return {
      ok: false,
      msg: err instanceof Error ? err.message : 'Pencetakan Bluetooth dibatalkan atau gagal.',
    };
  }
}

export function ThermalReceiptPreview({ data }: { data: ThermalReceiptData }) {
  const storeLogo = useStoreLogo();
  const widthClass = data.paperSize === '80mm' ? 'w-[300px]' : 'w-[240px]';
  const dt = formatStrukDateTime(data.date);
  const plnTokens = (data.plnTokens || []).filter((t) => t.token.trim());
  const hasItems = Boolean(data.items && data.items.length > 0);
  const totalQty = hasItems ? data.items!.reduce((sum, it) => sum + it.qty, 0) : 0;
  const barcodeCode = data.refNo.replace(/[^A-Z0-9-]/gi, '').toUpperCase() || 'RFD00001';
  const contactLine = [data.phone, data.website].filter(Boolean).join(' | ');
  const noticeText = data.footer?.trim() || 'Barang yang sudah dibeli\ntidak dapat ditukar kembali';
  const showBarcode = data.showBarcode !== false;
  const resolvedMethod = (
    data.paymentMethod || (data.nonCashPaid && data.nonCashPaid > 0 ? 'transfer' : 'tunai')
  ).toLowerCase();
  const isCash = resolvedMethod === 'tunai' || resolvedMethod === 'cash';
  const paidAmt = isCash ? data.cashPaid || 0 : data.nonCashPaid || data.cashPaid || 0;

  return (
    <div
      className={`${widthClass} relative overflow-hidden mx-auto bg-white text-[#111111] px-3.5 py-5 font-sans text-[11px] leading-[1.4] border border-slate-200 print:border-0 print:px-1.5 print:py-2`}
    >
      <ReceiptWatermark />
      <div className="relative z-10">
      {/* Header matching struk_rfd_0bcd5e3e.png */}
      <div className="text-center pb-3">
        <img
          src={storeLogo}
          alt={data.header || 'RFD STORE'}
          className="h-9 w-auto mx-auto mb-1.5 object-contain"
        />
        <div className="text-[17px] font-extrabold tracking-tight leading-tight text-[#1a1a1a] uppercase">
          {data.header || 'RFD STORE'}
        </div>
        {data.address && (
          <div className="text-[10px] text-[#333333] mt-0.5 leading-snug">
            {data.address}
          </div>
        )}
        {contactLine && (
          <div className="text-[10px] text-[#333333] mt-0.5">{contactLine}</div>
        )}
      </div>

      {/* Meta */}
      <div className="flex items-start justify-between text-[10.5px] pb-2 gap-2">
        <div className="space-y-0.5 min-w-0">
          <div className="flex">
            <span className="w-10 shrink-0">No</span>
            <span className="truncate font-num">: {data.refNo}</span>
          </div>
          <div className="flex">
            <span className="w-10 shrink-0">Kasir</span>
            <span className="truncate">: {data.operator || 'Admin'}</span>
          </div>
          <div className="flex">
            <span className="w-10 shrink-0">{data.customerName ? 'Pel.' : 'Laci'}</span>
            <span className="truncate">
              : {data.customerName || data.drawerLabel || 'Umum'}
            </span>
          </div>
        </div>
        <div className="text-right shrink-0 space-y-0.5 font-num tabular-nums text-[10px]">
          <div>{dt.date}</div>
          <div>{dt.time}</div>
        </div>
      </div>

      <div className="border-t border-dotted border-slate-700 my-2" />

      {/* Items / Lines */}
      {hasItems ? (
        <div className="space-y-2 py-0.5">
          {data.items!.map((it, idx) => (
            <div key={`${it.name}-${idx}`} className="text-[11px]">
              <div className="font-medium text-[#111111] leading-snug">{it.name}</div>
              {it.targetNumber && (
                <div className="text-[10px] text-[#333333] font-num tabular-nums">
                  No/ID: {it.targetNumber}
                </div>
              )}
              <div className="flex items-center justify-between text-[10.5px] font-num tabular-nums">
                <span>
                  {it.qty} {it.unitName.toLowerCase()} &nbsp; x &nbsp; {formatPlainNumber(it.unitPrice)}
                </span>
                <span className="font-medium">{formatPlainNumber(it.subtotal)}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-1 py-0.5 text-[10.5px]">
          {data.lines.map((ln, idx) => (
            <div
              key={idx}
              className={`flex justify-between gap-2 ${ln.bold ? 'font-bold' : ''}`}
            >
              <span>{ln.label}</span>
              <span className="text-right font-num tabular-nums">{ln.value}</span>
            </div>
          ))}
        </div>
      )}

      <div className="border-t border-dotted border-slate-700 my-2" />

      {/* Totals */}
      {hasItems ? (
        <div className="space-y-0.5 text-[11px] font-num tabular-nums">
          <div className="flex justify-between font-bold">
            <span className="font-normal">Item : {totalQty}</span>
            <span>{formatPlainNumber(data.totalValue || 0)}</span>
          </div>
          {data.discount && data.discount > 0 ? (
            <div className="flex justify-between text-[10.5px]">
              <span>Diskon</span>
              <span>-{formatPlainNumber(data.discount)}</span>
            </div>
          ) : null}
          <div className="flex justify-between">
            <span>{formatPaymentLabel(resolvedMethod)}</span>
            <span>{paidAmt > 0 ? formatPlainNumber(paidAmt) : '-'}</span>
          </div>
          {(isCash || (data.changeAmount || 0) > 0) && (
            <>
              <div className="border-t border-slate-800 my-1" />
              <div className="flex justify-between font-bold text-[12px]">
                <span>Kembali</span>
                <span>{formatPlainNumber(data.changeAmount || 0)}</span>
              </div>
            </>
          )}
        </div>
      ) : (
        typeof data.totalValue === 'number' && (
          <div className="flex justify-between gap-2 font-bold text-[12px] font-num tabular-nums">
            <span>{data.totalLabel || 'TOTAL'}</span>
            <span>{formatRupiah(data.totalValue)}</span>
          </div>
        )
      )}

      {/* Notice */}
      {noticeText && (
        <div className="text-center text-[10.5px] leading-snug mt-4 whitespace-pre-line text-[#222222]">
          {noticeText}
        </div>
      )}

      {/* Middle Section: NO. TOKEN PLN (besar & tebal) khusus pembelian Token PLN — keterangan poin dihapus */}
      {plnTokens.length > 0 && (
        <>
          <div className="border-t border-dotted border-slate-700 my-2.5" />
          <div className="space-y-2 text-center">
            {plnTokens.map((entry, idx) => (
              <div key={idx} className="space-y-0.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-black">
                  NO. TOKEN PLN
                </div>
                {entry.meterNo && (
                  <div className="text-[9.5px] text-[#333333] font-num tabular-nums">
                    ID Meter: {entry.meterNo}
                  </div>
                )}
                <div
                  className={`font-black font-num tabular-nums text-black leading-snug break-all tracking-[0.04em] ${
                    data.paperSize === '80mm' ? 'text-[17px]' : 'text-[15px]'
                  }`}
                >
                  {formatPlnTokenDisplay(entry.token)}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Keterangan utang & poin dihapus pada struk Konter & PPOB sesuai permintaan */}

      {/* Barcode */}
      {showBarcode && (
        <>
          <div className="border-t border-dotted border-slate-700 my-2.5" />
          <div className="mt-2 flex justify-center">
            <BarcodeSvg value={barcodeCode} height={32} />
          </div>
        </>
      )}
      </div>
    </div>
  );
}
