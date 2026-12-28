import type { Sale, StoreProfile } from '../types';
import { formatPlainNumber, type PrintDesignConfig } from './printUtils';

export type PrinterConnectionType =
  | 'system_default'
  | 'thermal_usb'
  | 'thermal_serial'
  | 'thermal_bluetooth'
  | 'network_ip';

export interface SavedPrinterProfile {
  id: string;
  name: string;
  type: PrinterConnectionType;
  paperSize: '58mm' | '80mm';
  ipAddress?: string;
  vendorId?: number;
  productId?: number;
  baudRate?: number;
}

export interface DetectedHardwarePrinter {
  id: string;
  name: string;
  type: 'thermal_usb' | 'thermal_serial' | 'thermal_bluetooth';
  detail: string;
  vendorId?: number;
  productId?: number;
  baudRate?: number;
}

// Runtime session references for connected direct printers (kept in memory per browser tab)
let activeUsbDevice: any = null;
let activeSerialPort: any = null;
let activeBleDevice: any = null;
let activeBleCharacteristic: any = null;

const BLE_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ff00-0000-1000-8000-00805f9b34fb',
];

const BLE_CHAR_UUIDS = [
  '00002af1-0000-1000-8000-00805f9b34fb',
  '49535343-8841-43f4-a8d4-ecbe34729bb3',
  'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
  '0000ff02-0000-1000-8000-00805f9b34fb',
];

export function getBrowserPrinterSupport() {
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : {};
  return {
    usb: Boolean(nav.usb),
    serial: Boolean(nav.serial),
    bluetooth: Boolean(nav.bluetooth),
    bluetoothGetDevices: Boolean(nav.bluetooth && typeof nav.bluetooth.getDevices === 'function'),
  };
}

export function getActiveSessionPrinterInfo(): {
  usbName: string;
  serialName: string;
  bluetoothName: string;
} {
  return {
    usbName: activeUsbDevice
      ? activeUsbDevice.productName ||
        `USB Printer (${toHex4(activeUsbDevice.vendorId)}:${toHex4(activeUsbDevice.productId)})`
      : '',
    serialName: activeSerialPort ? formatSerialPortLabel(activeSerialPort) : '',
    bluetoothName: activeBleDevice?.name || (activeBleCharacteristic ? 'Printer Bluetooth' : ''),
  };
}

function toHex4(val?: number): string {
  if (typeof val !== 'number') return '0000';
  return val.toString(16).toUpperCase().padStart(4, '0');
}

function formatUsbName(dev: any): string {
  const prod = String(dev?.productName || '').trim();
  const mfg = String(dev?.manufacturerName || '').trim();
  if (prod && mfg && !prod.toLowerCase().includes(mfg.toLowerCase())) return `${mfg} ${prod}`;
  if (prod) return prod;
  return `Printer USB (${toHex4(dev?.vendorId)}:${toHex4(dev?.productId)})`;
}

function formatSerialPortLabel(port: any): string {
  try {
    const info = typeof port?.getInfo === 'function' ? port.getInfo() : {};
    if (info?.usbVendorId) {
      return `Port Serial / USB (${toHex4(info.usbVendorId)}:${toHex4(info.usbProductId)})`;
    }
  } catch {
    // ignore
  }
  return 'Port COM / Serial Printer';
}

/**
 * List printers already granted permission in this browser (no popup).
 */
export async function listPairedHardwarePrinters(): Promise<DetectedHardwarePrinter[]> {
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : {};
  const found: DetectedHardwarePrinter[] = [];

  if (nav.usb && typeof nav.usb.getDevices === 'function') {
    try {
      const devices: any[] = await nav.usb.getDevices();
      devices.forEach((d, idx) => {
        found.push({
          id: `usb-${d.vendorId}-${d.productId}-${idx}`,
          name: formatUsbName(d),
          type: 'thermal_usb',
          detail: `USB VID:${toHex4(d.vendorId)} PID:${toHex4(d.productId)}${d.opened ? ' (Aktif)' : ''}`,
          vendorId: d.vendorId,
          productId: d.productId,
        });
      });
    } catch {
      // ignore permission errors
    }
  }

  if (nav.serial && typeof nav.serial.getPorts === 'function') {
    try {
      const ports: any[] = await nav.serial.getPorts();
      ports.forEach((p, idx) => {
        const info = typeof p.getInfo === 'function' ? p.getInfo() : {};
        found.push({
          id: `serial-${info?.usbVendorId || 'com'}-${info?.usbProductId || idx}-${idx}`,
          name: formatSerialPortLabel(p),
          type: 'thermal_serial',
          detail: info?.usbVendorId ? `COM/Serial VID:${toHex4(info.usbVendorId)}` : 'COM / Bluetooth SPP',
          vendorId: info?.usbVendorId,
          productId: info?.usbProductId,
        });
      });
    } catch {
      // ignore
    }
  }

  if (nav.bluetooth && typeof nav.bluetooth.getDevices === 'function') {
    try {
      const devices: any[] = await nav.bluetooth.getDevices();
      devices.forEach((d, idx) => {
        found.push({
          id: `ble-${d.id || idx}`,
          name: d.name || 'Printer Bluetooth',
          type: 'thermal_bluetooth',
          detail: d.gatt?.connected ? 'Bluetooth (Terhubung)' : 'Bluetooth (Tersimpan)',
        });
      });
    } catch {
      // ignore
    }
  }

  return found;
}

/**
 * Ask user to pick & connect a USB printer via WebUSB.
 */
export async function connectUsbPrinter(): Promise<{ ok: boolean; name?: string; vendorId?: number; productId?: number; msg: string }> {
  const nav = navigator as any;
  if (!nav.usb) {
    return {
      ok: false,
      msg: 'Browser ini belum mendukung WebUSB. Gunakan Google Chrome / Microsoft Edge versi terbaru di komputer.',
    };
  }
  try {
    const device = await nav.usb.requestDevice({ filters: [] });
    await openAndClaimUsbDevice(device);
    activeUsbDevice = device;
    const name = formatUsbName(device);
    return {
      ok: true,
      name,
      vendorId: device.vendorId,
      productId: device.productId,
      msg: `Berhasil terhubung ke printer USB: ${name}.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Dibatalkan.';
    return {
      ok: false,
      msg: msg.includes('Access denied') || msg.includes('claimed')
        ? 'Printer USB sedang dipakai driver Windows/OS. Pilih metode "Dialog Printer Sistem (PC)" untuk mencetak via driver komputer.'
        : `Gagal menghubungkan USB: ${msg}`,
    };
  }
}

async function openAndClaimUsbDevice(device: any): Promise<{ endpointNumber: number }> {
  if (!device.opened) {
    await device.open();
  }
  if (!device.configuration && device.configurations?.length > 0) {
    await device.selectConfiguration(device.configurations[0].configurationValue);
  }
  const interfaces: any[] = device.configuration?.interfaces || [];
  let chosenIface = interfaces.find((iface) =>
    (iface.alternates || []).some((alt: any) => alt.interfaceClass === 7),
  );
  if (!chosenIface) chosenIface = interfaces[0];
  if (!chosenIface) throw new Error('Antarmuka USB printer tidak ditemukan.');

  try {
    await device.claimInterface(chosenIface.interfaceNumber);
  } catch (err) {
    throw err instanceof Error
      ? err
      : new Error('Antarmuka USB sedang dikunci oleh driver komputer.');
  }

  const alt =
    (chosenIface.alternates || []).find((a: any) => a.interfaceClass === 7) ||
    chosenIface.alternates?.[0];
  const outEp = (alt?.endpoints || []).find((ep: any) => ep.direction === 'out');
  if (!outEp) throw new Error('Endpoint cetak USB (OUT) tidak ditemukan.');
  return { endpointNumber: outEp.endpointNumber };
}

/**
 * Ask user to pick & connect a Serial / COM / Virtual USB-COM printer via Web Serial.
 */
export async function connectSerialPrinter(baudRate = 9600): Promise<{ ok: boolean; name?: string; msg: string }> {
  const nav = navigator as any;
  if (!nav.serial) {
    return {
      ok: false,
      msg: 'Browser ini belum mendukung Web Serial (COM). Gunakan Google Chrome / Microsoft Edge di komputer.',
    };
  }
  try {
    const port = await nav.serial.requestPort();
    if (!port.readable && !port.writable) {
      await port.open({ baudRate });
    }
    activeSerialPort = port;
    const name = formatSerialPortLabel(port);
    return { ok: true, name, msg: `Berhasil terhubung ke ${name} (${baudRate} bps).` };
  } catch (err) {
    return {
      ok: false,
      msg: `Gagal menghubungkan Port Serial: ${err instanceof Error ? err.message : 'Dibatalkan.'}`,
    };
  }
}

/**
 * Connect to an already-authorized USB or Serial device matching saved profile.
 */
export async function ensureDirectPrinterConnected(
  type: PrinterConnectionType,
  opts?: { vendorId?: number; productId?: number; baudRate?: number },
): Promise<boolean> {
  const nav = navigator as any;
  if (type === 'thermal_usb') {
    if (activeUsbDevice?.opened) return true;
    if (!nav.usb || typeof nav.usb.getDevices !== 'function') return false;
    const devices: any[] = await nav.usb.getDevices().catch(() => []);
    const target =
      devices.find((d) => opts?.vendorId && d.vendorId === opts.vendorId && d.productId === opts.productId) ||
      devices[0];
    if (!target) return false;
    try {
      await openAndClaimUsbDevice(target);
      activeUsbDevice = target;
      return true;
    } catch {
      return false;
    }
  }
  if (type === 'thermal_serial') {
    if (activeSerialPort?.writable) return true;
    if (!nav.serial || typeof nav.serial.getPorts !== 'function') return false;
    const ports: any[] = await nav.serial.getPorts().catch(() => []);
    const target =
      ports.find((p) => {
        const info = typeof p.getInfo === 'function' ? p.getInfo() : {};
        return opts?.vendorId && info.usbVendorId === opts.vendorId && info.usbProductId === opts.productId;
      }) || ports[0];
    if (!target) return false;
    try {
      if (!target.writable) await target.open({ baudRate: opts?.baudRate || 9600 });
      activeSerialPort = target;
      return true;
    } catch {
      return false;
    }
  }
  if (type === 'thermal_bluetooth') {
    return Boolean(activeBleCharacteristic);
  }
  return false;
}

/**
 * Ask user to pick & connect a BLE thermal printer via Web Bluetooth and keep its writable GATT characteristic live.
 */
export async function connectBluetoothPrinter(): Promise<{ ok: boolean; name?: string; msg: string }> {
  const nav = navigator as any;
  if (!nav.bluetooth) {
    return {
      ok: false,
      msg: 'Web Bluetooth tidak didukung di browser ini. Gunakan Chrome/Edge atau aktifkan koneksi USB / Dialog Printer Komputer.',
    };
  }
  try {
    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: BLE_SERVICE_UUIDS,
    });
    const server = await device.gatt.connect();
    let writableChar: any = null;

    for (const svcUuid of BLE_SERVICE_UUIDS) {
      try {
        const service = await server.getPrimaryService(svcUuid);
        for (const chUuid of BLE_CHAR_UUIDS) {
          try {
            const ch = await service.getCharacteristic(chUuid);
            if (ch.properties.write || ch.properties.writeWithoutResponse) {
              writableChar = ch;
              break;
            }
          } catch {
            // continue searching
          }
        }
        if (!writableChar && typeof service.getCharacteristics === 'function') {
          const chars: any[] = await service.getCharacteristics();
          writableChar = chars.find((c) => c.properties?.write || c.properties?.writeWithoutResponse) || null;
        }
        if (writableChar) break;
      } catch {
        // continue searching
      }
    }

    activeBleDevice = device;
    activeBleCharacteristic = writableChar;
    const name = device.name || 'Printer Bluetooth';
    if (!writableChar) {
      return {
        ok: true,
        name,
        msg: `Terhubung ke ${name}, namun karakteristik tulis ESC/POS belum ditemukan. Anda tetap dapat mencetak lewat Dialog Printer Komputer.`,
      };
    }
    return { ok: true, name, msg: `Berhasil terhubung & siap cetak ke Bluetooth: ${name}.` };
  } catch (err) {
    return {
      ok: false,
      msg: `Gagal menghubungkan Bluetooth: ${err instanceof Error ? err.message : 'Dibatalkan.'}`,
    };
  }
}

export async function disconnectAllDirectPrinters(): Promise<void> {
  try {
    if (activeUsbDevice?.opened) await activeUsbDevice.close();
  } catch {
    // ignore
  }
  activeUsbDevice = null;

  try {
    if (activeSerialPort?.close) await activeSerialPort.close();
  } catch {
    // ignore
  }
  activeSerialPort = null;

  try {
    if (activeBleDevice?.gatt?.connected) activeBleDevice.gatt.disconnect();
  } catch {
    // ignore
  }
  activeBleDevice = null;
  activeBleCharacteristic = null;
}

/**
 * Send raw ESC/POS bytes to the currently connected USB / Serial / Bluetooth printer.
 */
export async function sendRawEscPos(
  bytes: Uint8Array,
  type: PrinterConnectionType,
  opts?: { vendorId?: number; productId?: number; baudRate?: number },
): Promise<{ ok: boolean; msg: string }> {
  const ready = await ensureDirectPrinterConnected(type, opts);
  if (!ready) {
    return { ok: false, msg: 'Printer belum terhubung pada sesi browser ini.' };
  }

  try {
    if (type === 'thermal_usb' && activeUsbDevice) {
      const { endpointNumber } = await openAndClaimUsbDevice(activeUsbDevice);
      await activeUsbDevice.transferOut(endpointNumber, bytes);
      return { ok: true, msg: `Terkirim ke printer USB: ${formatUsbName(activeUsbDevice)}.` };
    }

    if (type === 'thermal_serial' && activeSerialPort?.writable) {
      const writer = activeSerialPort.writable.getWriter();
      try {
        await writer.write(bytes);
      } finally {
        writer.releaseLock();
      }
      return { ok: true, msg: `Terkirim ke port serial: ${formatSerialPortLabel(activeSerialPort)}.` };
    }

    if (type === 'thermal_bluetooth' && activeBleCharacteristic) {
      const chunkSize = 20;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        const chunk = bytes.slice(i, i + chunkSize);
        if (activeBleCharacteristic.properties.writeWithoutResponse) {
          await activeBleCharacteristic.writeValueWithoutResponse(chunk);
        } else {
          await activeBleCharacteristic.writeValue(chunk);
        }
      }
      return { ok: true, msg: `Terkirim ke printer Bluetooth: ${activeBleDevice?.name || 'BLE'}.` };
    }

    return { ok: false, msg: 'Metode printer tidak mendukung kirim ESC/POS langsung.' };
  } catch (err) {
    return { ok: false, msg: err instanceof Error ? err.message : 'Gagal mengirim data ke printer.' };
  }
}

/* =====================================================================
 * ESC/POS BYTE ENCODER (58mm = 32 col, 80mm = 42 col)
 * ===================================================================== */
function wrapLine(text: string, width: number): string[] {
  const clean = text.replace(/\r/g, '');
  const out: string[] = [];
  for (const raw of clean.split('\n')) {
    if (raw.length <= width) {
      out.push(raw);
      continue;
    }
    let remaining = raw;
    while (remaining.length > width) {
      const cut = remaining.lastIndexOf(' ', width);
      if (cut > 0) {
        out.push(remaining.slice(0, cut));
        remaining = remaining.slice(cut + 1);
      } else {
        out.push(remaining.slice(0, width));
        remaining = remaining.slice(width);
      }
    }
    if (remaining) out.push(remaining);
  }
  return out;
}

function pairLine(left: string, right: string, width: number): string {
  const r = right.slice(0, Math.floor(width * 0.55));
  const maxL = Math.max(1, width - r.length - 1);
  const l = left.slice(0, maxL);
  const pad = Math.max(1, width - l.length - r.length);
  return `${l}${' '.repeat(pad)}${r}`;
}

export function buildEscPosTestPrint(
  storeName: string,
  paperSize: '58mm' | '80mm',
  printerName: string,
): Uint8Array {
  const w = paperSize === '80mm' ? 42 : 32;
  const sep = '-'.repeat(w);
  const lines = [
    '\x1b\x40', // ESC @ init
    '\x1b\x61\x01', // center
    '\x1b\x45\x01', // bold on
    `${(storeName || 'RFD STORE').toUpperCase()}\n`,
    '\x1b\x45\x00', // bold off
    'UJI CETAK PRINTER BERHASIL!\n',
    `${sep}\n`,
    '\x1b\x61\x00', // left
    `Printer : ${printerName.slice(0, w - 10)}\n`,
    `Kertas  : ${paperSize}\n`,
    `Waktu   : ${new Date().toLocaleString('id-ID')}\n`,
    `${sep}\n`,
    '\x1b\x61\x01',
    'RFD Retail POS System\n\n\n\n',
    '\x1d\x56\x42\x00', // partial cut (ignored by printers without cutter)
  ];
  return new TextEncoder().encode(lines.join(''));
}

export function buildEscPosSaleReceipt(
  sale: Sale,
  store: StoreProfile,
  design: PrintDesignConfig,
): Uint8Array {
  const w = design.strukPaperSize === '80mm' ? 42 : 32;
  const sep = '-'.repeat(w);
  const out: string[] = ['\x1b\x40'];

  // Header
  out.push('\x1b\x61\x01\x1b\x45\x01');
  out.push(`${(design.strukStoreName || store.name || 'RFD STORE').toUpperCase()}\n`);
  out.push('\x1b\x45\x00');
  const addr = design.strukAddress || store.address;
  if (addr) {
    wrapLine(addr, w).forEach((l) => out.push(`${l}\n`));
  }
  const contact = [design.strukPhone || store.phone, design.strukWebsite].filter(Boolean).join(' | ');
  if (contact) out.push(`${contact.slice(0, w)}\n`);
  out.push(`${sep}\n`);

  // Meta
  out.push('\x1b\x61\x00');
  out.push(`No   : ${sale.invoiceNo}\n`);
  out.push(`Kasir: ${sale.cashierName || 'Admin'}\n`);
  out.push(`Pel. : ${sale.customerName || 'Umum'}\n`);
  out.push(`${sep}\n`);

  // Items
  for (const it of sale.items) {
    wrapLine(it.name, w).forEach((l) => out.push(`${l}\n`));
    const left = `${it.qty} ${it.unitName.toLowerCase()} x ${formatPlainNumber(it.unitPrice)}`;
    const right = formatPlainNumber(it.subtotal);
    out.push(`${pairLine(left, right, w)}\n`);
  }
  out.push(`${sep}\n`);

  // Totals
  const totalQty = sale.items.reduce((sum, it) => sum + it.qty, 0);
  out.push('\x1b\x45\x01');
  out.push(`${pairLine(`Item: ${totalQty}  TOTAL`, formatPlainNumber(sale.grandTotal), w)}\n`);
  out.push('\x1b\x45\x00');
  if (sale.discountTotal > 0) {
    out.push(`${pairLine('Diskon', `-${formatPlainNumber(sale.discountTotal)}`, w)}\n`);
  }
  if (sale.taxAmount > 0) {
    out.push(`${pairLine('Pajak', formatPlainNumber(sale.taxAmount), w)}\n`);
  }
  out.push(`${pairLine((sale.paymentMethod || 'Tunai').toUpperCase(), formatPlainNumber(sale.paidAmount), w)}\n`);
  if ((sale.changeAmount || 0) > 0 || sale.paymentMethod === 'tunai') {
    out.push(`${pairLine('Kembali', formatPlainNumber(sale.changeAmount || 0), w)}\n`);
  }
  if ((sale.remainingAmount || 0) > 0) {
    out.push(`${pairLine('Sisa Piutang', formatPlainNumber(sale.remainingAmount), w)}\n`);
  }
  out.push(`${sep}\n`);

  // Footer
  out.push('\x1b\x61\x01');
  if (design.strukNotice?.trim()) {
    wrapLine(design.strukNotice.trim(), w).forEach((l) => out.push(`${l}\n`));
  } else {
    out.push('Terima kasih atas kunjungan Anda\n');
  }
  out.push('\n\n\n\x1d\x56\x42\x00');

  return new TextEncoder().encode(out.join(''));
}
