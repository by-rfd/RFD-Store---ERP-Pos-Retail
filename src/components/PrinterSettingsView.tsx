import {
  Bluetooth,
  Check,
  Monitor,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Unplug,
  Usb,
  Cable,
  Wifi,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildEscPosTestPrint,
  connectBluetoothPrinter,
  connectSerialPrinter,
  connectUsbPrinter,
  disconnectAllDirectPrinters,
  getActiveSessionPrinterInfo,
  getBrowserPrinterSupport,
  listPairedHardwarePrinters,
  sendRawEscPos,
  type DetectedHardwarePrinter,
  type PrinterConnectionType,
  type SavedPrinterProfile,
} from '../lib/printerHardware';
import { printElement, type PrintDesignConfig } from '../lib/printUtils';

interface PrinterSettingsViewProps {
  printDesign: PrintDesignConfig;
  onSave: (cfg: PrintDesignConfig) => Promise<void>;
}

const CONNECTION_LABELS: Record<PrinterConnectionType, string> = {
  system_default: 'Dialog Printer Komputer (Windows/Mac)',
  thermal_usb: 'USB Thermal Langsung (WebUSB ESC/POS)',
  thermal_serial: 'Port COM / Serial / BT-SPP (Web Serial)',
  thermal_bluetooth: 'Bluetooth Thermal (BLE ESC/POS)',
  network_ip: 'Printer Jaringan / WiFi (IP LAN)',
};

export function PrinterSettingsView({ printDesign, onSave }: PrinterSettingsViewProps) {
  const [form, setForm] = useState<{
    printerType: PrinterConnectionType;
    printerDeviceName: string;
    printerIpAddress: string;
    printerUsbVendorId?: number;
    printerUsbProductId?: number;
    printerSerialBaudRate: number;
    autoPrintStruk: boolean;
    autoPrintFaktur: boolean;
    strukPaperSize: '58mm' | '80mm';
  }>({
    printerType: printDesign.printerType || 'system_default',
    printerDeviceName: printDesign.printerDeviceName || 'Printer Default Komputer',
    printerIpAddress: printDesign.printerIpAddress || '192.168.1.100',
    printerUsbVendorId: printDesign.printerUsbVendorId,
    printerUsbProductId: printDesign.printerUsbProductId,
    printerSerialBaudRate: printDesign.printerSerialBaudRate || 9600,
    autoPrintStruk: printDesign.autoPrintStruk ?? true,
    autoPrintFaktur: printDesign.autoPrintFaktur ?? false,
    strukPaperSize: printDesign.strukPaperSize || '58mm',
  });

  const [savedPrinters, setSavedPrinters] = useState<SavedPrinterProfile[]>(
    () => (printDesign.printerSavedList as SavedPrinterProfile[] | undefined) || [],
  );
  const [detectedPrinters, setDetectedPrinters] = useState<DetectedHardwarePrinter[]>([]);
  const [sessionInfo, setSessionInfo] = useState(() => getActiveSessionPrinterInfo());
  const [scanning, setScanning] = useState(false);
  const [connecting, setConnecting] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const testSlipRef = useRef<HTMLDivElement>(null);
  const support = getBrowserPrinterSupport();

  const refreshDetected = useCallback(async () => {
    setScanning(true);
    try {
      const list = await listPairedHardwarePrinters();
      setDetectedPrinters(list);
      setSessionInfo(getActiveSessionPrinterInfo());
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    void refreshDetected();
  }, [refreshDetected]);

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    setSavedOk(false);
    try {
      await onSave({
        ...printDesign,
        ...form,
        printerSavedList: savedPrinters,
      });
      setSavedOk(true);
      window.setTimeout(() => setSavedOk(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleConnectUsb = async () => {
    setConnecting('usb');
    setStatusMsg({ type: 'ok', text: 'Membuka pemilih printer USB komputer...' });
    try {
      const res = await connectUsbPrinter();
      if (res.ok) {
        setForm((prev) => ({
          ...prev,
          printerType: 'thermal_usb',
          printerDeviceName: res.name || 'Printer USB Thermal',
          printerUsbVendorId: res.vendorId,
          printerUsbProductId: res.productId,
        }));
        setStatusMsg({ type: 'ok', text: res.msg });
        await refreshDetected();
      } else {
        setStatusMsg({ type: 'warn', text: res.msg });
      }
    } finally {
      setConnecting('');
    }
  };

  const handleConnectSerial = async () => {
    setConnecting('serial');
    setStatusMsg({ type: 'ok', text: 'Membuka daftar port COM / Serial di komputer...' });
    try {
      const res = await connectSerialPrinter(form.printerSerialBaudRate);
      if (res.ok) {
        setForm((prev) => ({
          ...prev,
          printerType: 'thermal_serial',
          printerDeviceName: res.name || 'Port COM / Serial Printer',
        }));
        setStatusMsg({ type: 'ok', text: res.msg });
        await refreshDetected();
      } else {
        setStatusMsg({ type: 'warn', text: res.msg });
      }
    } finally {
      setConnecting('');
    }
  };

  const handleConnectBluetooth = async () => {
    setConnecting('bluetooth');
    setStatusMsg({ type: 'ok', text: 'Mencari perangkat printer Bluetooth di sekitar...' });
    try {
      const res = await connectBluetoothPrinter();
      if (res.ok) {
        setForm((prev) => ({
          ...prev,
          printerType: 'thermal_bluetooth',
          printerDeviceName: res.name || 'Printer Bluetooth Thermal',
        }));
        setStatusMsg({ type: 'ok', text: res.msg });
        await refreshDetected();
      } else {
        setStatusMsg({ type: 'warn', text: res.msg });
      }
    } finally {
      setConnecting('');
    }
  };

  const handleDisconnect = async () => {
    await disconnectAllDirectPrinters();
    setSessionInfo(getActiveSessionPrinterInfo());
    setStatusMsg({ type: 'ok', text: 'Koneksi langsung printer pada sesi ini telah diputuskan.' });
  };

  const handleAddCurrentToSaved = () => {
    const cleanName = form.printerDeviceName.trim() || CONNECTION_LABELS[form.printerType];
    const id = `prn-${Date.now()}`;
    const entry: SavedPrinterProfile = {
      id,
      name: cleanName,
      type: form.printerType,
      paperSize: form.strukPaperSize,
      ipAddress: form.printerType === 'network_ip' ? form.printerIpAddress : undefined,
      vendorId: form.printerType === 'thermal_usb' ? form.printerUsbVendorId : undefined,
      productId: form.printerType === 'thermal_usb' ? form.printerUsbProductId : undefined,
      baudRate: form.printerType === 'thermal_serial' ? form.printerSerialBaudRate : undefined,
    };
    setSavedPrinters((prev) => {
      const exists = prev.some((p) => p.name === entry.name && p.type === entry.type);
      if (exists) {
        return prev.map((p) => (p.name === entry.name && p.type === entry.type ? { ...p, ...entry, id: p.id } : p));
      }
      return [...prev, entry];
    });
    setStatusMsg({ type: 'ok', text: `Printer "${cleanName}" ditambahkan ke daftar tersimpan. Klik Simpan untuk menyimpan permanen.` });
  };

  const handleSelectSaved = (profile: SavedPrinterProfile) => {
    setForm((prev) => ({
      ...prev,
      printerType: profile.type,
      printerDeviceName: profile.name,
      strukPaperSize: profile.paperSize,
      printerIpAddress: profile.ipAddress || prev.printerIpAddress,
      printerUsbVendorId: profile.vendorId,
      printerUsbProductId: profile.productId,
      printerSerialBaudRate: profile.baudRate || prev.printerSerialBaudRate,
    }));
    setStatusMsg({ type: 'ok', text: `Printer aktif diubah ke: ${profile.name}.` });
  };

  const handleTestPrint = async () => {
    const isDirect =
      form.printerType === 'thermal_usb' ||
      form.printerType === 'thermal_serial' ||
      form.printerType === 'thermal_bluetooth';

    if (isDirect) {
      const bytes = buildEscPosTestPrint(
        printDesign.strukStoreName || 'RFD STORE',
        form.strukPaperSize,
        form.printerDeviceName,
      );
      const res = await sendRawEscPos(bytes, form.printerType, {
        vendorId: form.printerUsbVendorId,
        productId: form.printerUsbProductId,
        baudRate: form.printerSerialBaudRate,
      });
      if (res.ok) {
        setStatusMsg({ type: 'ok', text: `Uji cetak langsung berhasil! ${res.msg}` });
        return;
      }
      setStatusMsg({
        type: 'warn',
        text: `${res.msg} Membuka Dialog Printer Komputer sebagai alternatif...`,
      });
    }

    printElement(testSlipRef.current, {
      title: 'Test Print - RFD Retail',
      pageSize: form.strukPaperSize === '80mm' ? '80mm auto' : '58mm auto',
      margin: '2mm',
    });
  };

  const hasActiveDirectConnection = Boolean(
    sessionInfo.usbName || sessionInfo.serialName || sessionInfo.bluetoothName,
  );

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-[#126AB2] flex items-center justify-center shrink-0">
            <Printer className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-display font-bold text-slate-900">Pengaturan &amp; Koneksi Printer</h2>
            <p className="text-xs text-slate-500">
              Pilih dan hubungkan printer yang terpasang di komputer via USB, Port COM/Serial, Bluetooth, atau Dialog Printer Sistem.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshDetected()}
            disabled={scanning}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} /> Pindai Ulang
          </button>
          <button
            type="button"
            onClick={() => void handleTestPrint()}
            className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-xl shadow-xs"
          >
            <Printer className="w-4 h-4" /> Uji Cetak
          </button>
        </div>
      </div>

      {/* Status Alert */}
      {statusMsg && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold border ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : statusMsg.type === 'err'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Hubungkan Printer dari Komputer */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-display font-bold text-slate-900">1. Pilih &amp; Hubungkan Printer di Komputer</div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Browser Chrome/Edge dapat menyambungkan printer thermal secara langsung lewat tombol di bawah ini.
            </p>
          </div>
          {hasActiveDirectConnection && (
            <button
              type="button"
              onClick={() => void handleDisconnect()}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100"
            >
              <Unplug className="w-3.5 h-3.5" /> Putuskan Koneksi
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button
            type="button"
            disabled={Boolean(connecting)}
            onClick={() => void handleConnectUsb()}
            className={`p-3 rounded-xl border text-left transition-colors ${
              form.printerType === 'thermal_usb'
                ? 'bg-blue-50 border-[#126AB2] text-[#0B4575]'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-xs">
              <Usb className="w-4 h-4 text-[#126AB2]" />
              {connecting === 'usb' ? 'Membuka USB...' : 'Pilih Printer USB'}
            </div>
            <div className="text-[10.5px] text-slate-500 mt-1">
              {sessionInfo.usbName
                ? `Aktif: ${sessionInfo.usbName}`
                : support.usb
                  ? 'Thermal USB langsung (ESC/POS)'
                  : 'Butuh Chrome / Edge desktop'}
            </div>
          </button>

          <button
            type="button"
            disabled={Boolean(connecting)}
            onClick={() => void handleConnectSerial()}
            className={`p-3 rounded-xl border text-left transition-colors ${
              form.printerType === 'thermal_serial'
                ? 'bg-blue-50 border-[#126AB2] text-[#0B4575]'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-xs">
              <Cable className="w-4 h-4 text-[#126AB2]" />
              {connecting === 'serial' ? 'Membuka Port...' : 'Pilih Port COM / Serial'}
            </div>
            <div className="text-[10.5px] text-slate-500 mt-1">
              {sessionInfo.serialName
                ? `Aktif: ${sessionInfo.serialName}`
                : support.serial
                  ? 'USB-Serial / Bluetooth COM'
                  : 'Butuh Chrome / Edge desktop'}
            </div>
          </button>

          <button
            type="button"
            disabled={Boolean(connecting)}
            onClick={() => void handleConnectBluetooth()}
            className={`p-3 rounded-xl border text-left transition-colors ${
              form.printerType === 'thermal_bluetooth'
                ? 'bg-blue-50 border-[#126AB2] text-[#0B4575]'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-xs">
              <Bluetooth className="w-4 h-4 text-[#126AB2]" />
              {connecting === 'bluetooth' ? 'Mencari...' : 'Pilih Bluetooth'}
            </div>
            <div className="text-[10.5px] text-slate-500 mt-1">
              {sessionInfo.bluetoothName
                ? `Aktif: ${sessionInfo.bluetoothName}`
                : support.bluetooth
                  ? 'Printer Thermal BLE (RPP02/MTP)'
                  : 'Gunakan Chrome / Edge'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setForm((prev) => ({
                ...prev,
                printerType: 'system_default',
                printerDeviceName: 'Printer Sistem Komputer (Windows/Mac)',
              }));
              setStatusMsg({
                type: 'ok',
                text: 'Mode Dialog Printer Komputer aktif. Saat mencetak, semua printer terpasang di PC/laptop akan muncul untuk dipilih.',
              });
            }}
            className={`p-3 rounded-xl border text-left transition-colors ${
              form.printerType === 'system_default'
                ? 'bg-blue-50 border-[#126AB2] text-[#0B4575]'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-xs">
              <Monitor className="w-4 h-4 text-[#126AB2]" />
              Dialog Printer PC
            </div>
            <div className="text-[10.5px] text-slate-500 mt-1">
              Semua printer berdriver (Epson, Xprinter, Canon, WiFi)
            </div>
          </button>
        </div>

        {/* Detected already-authorized hardware devices */}
        {detectedPrinters.length > 0 && (
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wide">
              Perangkat Terdeteksi &amp; Sudah Diizinkan ({detectedPrinters.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {detectedPrinters.map((d) => {
                const selected = form.printerType === d.type && form.printerDeviceName === d.name;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setForm((prev) => ({
                        ...prev,
                        printerType: d.type,
                        printerDeviceName: d.name,
                        printerUsbVendorId: d.vendorId,
                        printerUsbProductId: d.productId,
                      }));
                      setStatusMsg({ type: 'ok', text: `Memilih perangkat: ${d.name} (${d.detail}).` });
                    }}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                      selected
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {d.type === 'thermal_usb' ? (
                      <Usb className="w-3.5 h-3.5" />
                    ) : d.type === 'thermal_serial' ? (
                      <Cable className="w-3.5 h-3.5" />
                    ) : (
                      <Bluetooth className="w-3.5 h-3.5" />
                    )}
                    <span>{d.name}</span>
                    <span className="text-[10px] font-normal text-slate-500">{d.detail}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-600 leading-relaxed">
          <strong className="text-slate-800">Catatan Printer Komputer (Windows/Mac):</strong> Browser tidak diizinkan membaca daftar nama printer sistem secara otomatis demi keamanan. Jika printer Anda sudah terpasang driver (mis. <em>Epson TM-T82, Xprinter XP-58/80, POS-58, Canon, HP</em>), gunakan mode <strong>Dialog Printer PC</strong> agar bisa memilih semua printer tersebut saat cetak (atau tambahkan argumen <code className="bg-slate-200 px-1 rounded">--kiosk-printing</code> pada shortcut Chrome untuk cetak otomatis tanpa popup ke printer default).
        </div>
      </div>

      {/* Main Config Form */}
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-display font-bold text-slate-900">2. Konfigurasi Printer Aktif</div>
          <button
            type="button"
            onClick={handleAddCurrentToSaved}
            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-[11px]"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah ke Daftar Printer Tersimpan
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="font-semibold text-slate-700">Metode Koneksi Printer</label>
            <select
              value={form.printerType}
              onChange={(e) => setForm({ ...form, printerType: e.target.value as PrinterConnectionType })}
              className="mt-1.5 w-full h-10 px-3 border border-slate-200 rounded-xl bg-white font-medium"
            >
              <option value="system_default">{CONNECTION_LABELS.system_default}</option>
              <option value="thermal_usb">{CONNECTION_LABELS.thermal_usb}</option>
              <option value="thermal_serial">{CONNECTION_LABELS.thermal_serial}</option>
              <option value="thermal_bluetooth">{CONNECTION_LABELS.thermal_bluetooth}</option>
              <option value="network_ip">{CONNECTION_LABELS.network_ip}</option>
            </select>
          </div>

          <div>
            <label className="font-semibold text-slate-700">Lebar Kertas Struk / Nota</label>
            <select
              value={form.strukPaperSize}
              onChange={(e) => setForm({ ...form, strukPaperSize: e.target.value as '58mm' | '80mm' })}
              className="mt-1.5 w-full h-10 px-3 border border-slate-200 rounded-xl bg-white font-medium"
            >
              <option value="58mm">Kertas Thermal 58mm (Kecil / 32 Karakter)</option>
              <option value="80mm">Kertas Thermal 80mm (Standar Toko / 42 Karakter)</option>
            </select>
          </div>

          <div>
            <label className="font-semibold text-slate-700">Nama Printer Terpilih</label>
            <input
              value={form.printerDeviceName}
              onChange={(e) => setForm({ ...form, printerDeviceName: e.target.value })}
              className="mt-1.5 w-full h-10 px-3 border border-slate-200 rounded-xl font-medium"
              placeholder="Contoh: Xprinter XP-58 / EPSON TM-T82 / RPP02"
            />
          </div>

          {form.printerType === 'thermal_serial' && (
            <div>
              <label className="font-semibold text-slate-700">Baud Rate Port Serial (COM)</label>
              <select
                value={form.printerSerialBaudRate}
                onChange={(e) => setForm({ ...form, printerSerialBaudRate: Number(e.target.value) || 9600 })}
                className="mt-1.5 w-full h-10 px-3 border border-slate-200 rounded-xl bg-white font-mono"
              >
                <option value={9600}>9600 bps (Umum / Default)</option>
                <option value={19200}>19200 bps</option>
                <option value={38400}>38400 bps</option>
                <option value={115200}>115200 bps</option>
              </select>
            </div>
          )}

          {form.printerType === 'network_ip' && (
            <div>
              <label className="font-semibold text-slate-700">Alamat IP Printer (LAN / WiFi)</label>
              <div className="relative mt-1.5">
                <Wifi className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  value={form.printerIpAddress}
                  onChange={(e) => setForm({ ...form, printerIpAddress: e.target.value })}
                  className="w-full h-10 pl-9 pr-3 border border-slate-200 rounded-xl font-mono"
                  placeholder="192.168.1.100"
                />
              </div>
            </div>
          )}
        </div>

        {/* Saved printers list */}
        {savedPrinters.length > 0 && (
          <div className="border-t border-slate-200 pt-4 space-y-2.5">
            <div className="font-display font-bold text-slate-900">Daftar Printer Tersimpan</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {savedPrinters.map((p) => {
                const isActive = form.printerDeviceName === p.name && form.printerType === p.type;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${
                      isActive ? 'bg-blue-50 border-[#126AB2]' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectSaved(p)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="font-bold text-slate-900 truncate">{p.name}</div>
                      <div className="text-[10.5px] text-slate-500">
                        {p.paperSize} · {CONNECTION_LABELS[p.type]}
                      </div>
                    </button>
                    <button
                      type="button"
                      title="Hapus dari daftar"
                      onClick={() => setSavedPrinters((prev) => prev.filter((item) => item.id !== p.id))}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="border-t border-slate-200 pt-4 space-y-3">
          <div className="font-display font-bold text-slate-900">Otomatisasi Cetak (Auto-Print)</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoPrintStruk}
                onChange={(e) => setForm({ ...form, autoPrintStruk: e.target.checked })}
                className="w-4 h-4 text-[#126AB2] rounded"
              />
              <div>
                <div className="font-bold text-slate-900">Auto-Print Struk POS</div>
                <div className="text-slate-500 text-[11px]">Langsung cetak struk begitu transaksi POS selesai disimpan.</div>
              </div>
            </label>

            <label className="flex items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoPrintFaktur}
                onChange={(e) => setForm({ ...form, autoPrintFaktur: e.target.checked })}
                className="w-4 h-4 text-[#126AB2] rounded"
              />
              <div>
                <div className="font-bold text-slate-900">Auto-Print Faktur Penjualan</div>
                <div className="text-slate-500 text-[11px]">Cetak faktur A4/A5 otomatis setelah checkout faktur grosir.</div>
              </div>
            </label>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() =>
              setForm({
                printerType: 'system_default',
                printerDeviceName: 'Printer Default Komputer',
                printerIpAddress: '192.168.1.100',
                printerUsbVendorId: undefined,
                printerUsbProductId: undefined,
                printerSerialBaudRate: 9600,
                autoPrintStruk: true,
                autoPrintFaktur: false,
                strukPaperSize: '58mm',
              })
            }
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Default
          </button>

          <div className="flex items-center gap-3">
            {savedOk && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <Check className="w-4 h-4" /> Pengaturan printer tersimpan
              </span>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 h-9 px-5 bg-[#126AB2] hover:bg-[#0E5590] disabled:opacity-50 text-white font-semibold rounded-xl shadow-xs"
            >
              <Save className="w-4 h-4" /> {saving ? 'Menyimpan...' : 'Simpan Pengaturan Printer'}
            </button>
          </div>
        </div>
      </form>

      {/* Hidden test slip template used by printElement */}
      <div className="hidden">
        <div
          ref={testSlipRef}
          className="bg-white text-black font-mono text-[11px] leading-snug p-3"
          style={{ width: form.strukPaperSize === '80mm' ? '76mm' : '54mm' }}
        >
          <div className="text-center font-bold uppercase">{printDesign.strukStoreName || 'RFD STORE'} (TEST PRINT)</div>
          <div className="text-center">Koneksi Printer Berhasil!</div>
          <div className="text-center text-[10px]">
            Tipe: {form.printerType.toUpperCase()} ({form.printerDeviceName})
          </div>
          <div className="border-b border-dashed border-black my-2" />
          <div>Tanggal: {new Date().toLocaleString('id-ID')}</div>
          <div>Kertas: {form.strukPaperSize}</div>
          <div className="border-b border-dashed border-black my-2" />
          <div className="text-center">Terima Kasih!</div>
          <div className="text-center text-[10px]">RFD Retail POS System</div>
        </div>
      </div>
    </div>
  );
}
