import { Check, Printer, RotateCcw, Save, Bluetooth } from 'lucide-react';
import { useRef, useState } from 'react';
import { printElement, type PrintDesignConfig } from '../lib/printUtils';

interface PrinterSettingsViewProps {
  printDesign: PrintDesignConfig;
  onSave: (cfg: PrintDesignConfig) => Promise<void>;
}

export function PrinterSettingsView({ printDesign, onSave }: PrinterSettingsViewProps) {
  const [form, setForm] = useState({
    printerType: printDesign.printerType || 'thermal_bluetooth',
    printerDeviceName: printDesign.printerDeviceName || 'Thermal Bluetooth Printer (ESC/POS)',
    printerIpAddress: printDesign.printerIpAddress || '192.168.1.100',
    autoPrintStruk: printDesign.autoPrintStruk ?? true,
    autoPrintFaktur: printDesign.autoPrintFaktur ?? false,
    strukPaperSize: printDesign.strukPaperSize || '58mm',
  });
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [bluetoothStatus, setBluetoothStatus] = useState<string>('');
  const [connectedDevice, setConnectedDevice] = useState<string>('');
  const testSlipRef = useRef<HTMLDivElement>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedOk(false);
    try {
      await onSave({
        ...printDesign,
        ...form,
      });
      setSavedOk(true);
      window.setTimeout(() => setSavedOk(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handlePairBluetooth = async () => {
    setBluetoothStatus('Mencari perangkat printer bluetooth...');
    try {
      const nav = navigator as any;
      if (!nav.bluetooth) {
        setBluetoothStatus('Web Bluetooth API tidak didukung di browser ini. Gunakan Chrome / Edge.');
        return;
      }
      const device = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb', '49535343-fe7d-4ae5-8fa9-9fafd205e455'],
      });
      setConnectedDevice(device.name || 'Printer Bluetooth Terhubung');
      setForm((prev) => ({
        ...prev,
        printerType: 'thermal_bluetooth',
        printerDeviceName: device.name || 'Thermal Bluetooth Printer',
      }));
      setBluetoothStatus(`Berhasil terhubung ke: ${device.name || 'Printer Bluetooth'}`);
    } catch (err) {
      setBluetoothStatus(`Gagal menghubungkan Bluetooth: ${err instanceof Error ? err.message : 'Dibatalkan'}`);
    }
  };

  const handleTestPrint = () => {
    printElement(testSlipRef.current, {
      title: 'Test Print - RFD Retail',
      pageSize: form.strukPaperSize === '80mm' ? '80mm auto' : '58mm auto',
      margin: '2mm',
    });
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-[#126AB2] flex items-center justify-center shrink-0">
            <Printer className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-display font-bold text-slate-900">Pengaturan Printer &amp; Bluetooth ESC/POS</h2>
            <p className="text-xs text-slate-500">Konfigurasi printer thermal via Bluetooth, USB, LAN IP, atau Dialog Sistem untuk struk &amp; faktur.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePairBluetooth}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-[#126AB2] bg-blue-50 border border-blue-200 rounded-xl hover:bg-blue-100"
          >
            <Bluetooth className="w-4 h-4" /> Pasang Bluetooth Printer
          </button>
          <button
            type="button"
            onClick={handleTestPrint}
            className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-xl shadow-xs"
          >
            <Printer className="w-4 h-4" /> Uji Cetak
          </button>
        </div>
      </div>

      {bluetoothStatus && (
        <div className="p-3 bg-blue-50 border border-blue-200 text-[#126AB2] rounded-xl text-xs font-semibold">
          {bluetoothStatus} {connectedDevice && `(Aktif: ${connectedDevice})`}
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="font-semibold text-slate-700">Metode Koneksi Printer</label>
            <select
              value={form.printerType}
              onChange={(e) => setForm({ ...form, printerType: e.target.value as any })}
              className="mt-1.5 w-full h-10 px-3 border border-slate-200 rounded-xl bg-white font-medium"
            >
              <option value="thermal_bluetooth">Thermal Bluetooth Printer (ESC/POS)</option>
              <option value="thermal_usb">Thermal USB Direct Printer</option>
              <option value="network_ip">Network IP / WiFi Printer (LAN)</option>
              <option value="system_default">System Print Dialog (Browser / PDF)</option>
            </select>
          </div>

          <div>
            <label className="font-semibold text-slate-700">Lebar Kertas Struk / Nota</label>
            <select
              value={form.strukPaperSize}
              onChange={(e) => setForm({ ...form, strukPaperSize: e.target.value as '58mm' | '80mm' })}
              className="mt-1.5 w-full h-10 px-3 border border-slate-200 rounded-xl bg-white font-medium"
            >
              <option value="58mm">Kertas Thermal 58mm (Kecil)</option>
              <option value="80mm">Kertas Thermal 80mm (Standar Toko)</option>
            </select>
          </div>

          <div>
            <label className="font-semibold text-slate-700">Nama Perangkat / Bluetooth Printer</label>
            <input
              value={form.printerDeviceName}
              onChange={(e) => setForm({ ...form, printerDeviceName: e.target.value })}
              className="mt-1.5 w-full h-10 px-3 border border-slate-200 rounded-xl font-medium"
              placeholder="Contoh: MTP-II / RPP02 / BlueTooth Printer"
            />
          </div>

          {form.printerType === 'network_ip' && (
            <div>
              <label className="font-semibold text-slate-700">Alamat IP Printer (LAN)</label>
              <input
                value={form.printerIpAddress}
                onChange={(e) => setForm({ ...form, printerIpAddress: e.target.value })}
                className="mt-1.5 w-full h-10 px-3 border border-slate-200 rounded-xl font-mono"
                placeholder="192.168.1.100"
              />
            </div>
          )}
        </div>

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
                printerType: 'thermal_bluetooth',
                printerDeviceName: 'Thermal Bluetooth Printer',
                printerIpAddress: '192.168.1.100',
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
