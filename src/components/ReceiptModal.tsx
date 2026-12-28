import { CheckCircle2, FileText, MessageCircle, Printer, Receipt, Send, Settings, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { findMatchingMemberAccount, parseCustomerAccount } from '../lib/customerAccountUtils';
import { buildWhatsAppReceiptUrl } from '../lib/format';
import type { PointSettingsConfig } from '../lib/pointAndGeneralConfig';
import { buildEscPosSaleReceipt, sendRawEscPos } from '../lib/printerHardware';
import { printElement, type PrintDesignConfig } from '../lib/printUtils';
import type { Customer, ModuleRecord, Sale, StoreProfile } from '../types';
import { FakturPenjualanDoc, StrukThermalDoc } from './PrintDocuments';

interface ReceiptModalProps {
  sale: Sale;
  store: StoreProfile;
  customer?: Customer;
  allCustomers?: Customer[];
  customerAccounts?: ModuleRecord[];
  design: PrintDesignConfig;
  pointSettings?: PointSettingsConfig;
  operatorName?: string;
  onSendEReceipt?: (sale: Sale, targetCustomer?: Customer, targetAccountId?: string) => Promise<void>;
  onOpenDesignSettings?: () => void;
  onClose: () => void;
}

export function ReceiptModal({
  sale,
  store,
  customer,
  allCustomers = [],
  customerAccounts = [],
  design,
  pointSettings,
  operatorName,
  onSendEReceipt,
  onOpenDesignSettings,
  onClose,
}: ReceiptModalProps) {
  const [docMode, setDocMode] = useState<'struk' | 'faktur'>(design.defaultDocType || 'struk');
  const [selectedAccountId, setSelectedAccountId] = useState<string>(() => {
    const matched = findMatchingMemberAccount(customerAccounts, customer);
    return matched?.id || '';
  });
  const [sendingEReceipt, setSendingEReceipt] = useState(false);
  const [eReceiptSent, setEReceiptSent] = useState(false);
  const [printStatus, setPrintStatus] = useState<string>('');
  const printRef = useRef<HTMLDivElement>(null);

  const parsedAccounts = useMemo(
    () =>
      customerAccounts
        .filter((r) => r.module === 'customer_account')
        .map((rec) => ({ rec, acc: parseCustomerAccount(rec) }))
        .filter((x) => x.acc !== null && x.acc.status === 'aktif'),
    [customerAccounts],
  );

  const matchedAccount = useMemo(
    () => findMatchingMemberAccount(customerAccounts, customer),
    [customerAccounts, customer],
  );

  const waUrl = buildWhatsAppReceiptUrl({
    phone: customer?.phone,
    storeName: docMode === 'faktur' ? design.fakturStoreName || store.name : design.strukStoreName || store.name,
    invoiceNo: sale.invoiceNo,
    soldAt: sale.soldAt,
    customerName: sale.customerName,
    items: sale.items.map((it) => ({
      name: it.name,
      qty: it.qty,
      unitName: it.unitName,
      subtotal: it.subtotal,
    })),
    subtotal: sale.subtotal,
    discountTotal: sale.discountTotal,
    taxAmount: sale.taxAmount,
    grandTotal: sale.grandTotal,
    paidAmount: sale.paidAmount,
    changeAmount: sale.changeAmount,
    paymentMethod: sale.paymentMethod,
    footer: docMode === 'faktur' ? design.fakturThanks : design.strukNotice.replace(/\n/g, ' '),
  });

  const handlePrint = async () => {
    setPrintStatus('');
    if (docMode === 'faktur') {
      printElement(printRef.current, {
        title: `Faktur ${sale.invoiceNo} — ${design.fakturStoreName || store.name}`,
        pageSize: 'A4 landscape',
        margin: '8mm',
      });
      return;
    }

    const pType = design.printerType;
    if (pType === 'thermal_usb' || pType === 'thermal_serial' || pType === 'thermal_bluetooth') {
      const bytes = buildEscPosSaleReceipt(sale, store, design);
      const res = await sendRawEscPos(bytes, pType, {
        vendorId: design.printerUsbVendorId,
        productId: design.printerUsbProductId,
        baudRate: design.printerSerialBaudRate,
      });
      if (res.ok) {
        setPrintStatus(res.msg);
        return;
      }
    }

    const mm = design.strukPaperSize === '80mm' ? '80mm' : '58mm';
    printElement(printRef.current, {
      title: `Struk ${sale.invoiceNo} — ${design.strukStoreName || store.name}`,
      pageSize: `${mm} auto`,
      margin: '2mm',
    });
  };

  const handleSendEReceiptClick = async () => {
    if (!onSendEReceipt) return;
    setSendingEReceipt(true);
    try {
      const pickedAccEntry = parsedAccounts.find((x) => x.rec.id === (selectedAccountId || matchedAccount?.id));
      const targetCust =
        customer ||
        allCustomers.find((c) => pickedAccEntry?.acc?.customerId && c.id === pickedAccEntry.acc.customerId);
      await onSendEReceipt(sale, targetCust, pickedAccEntry?.rec.id || selectedAccountId || matchedAccount?.id);
      setEReceiptSent(true);
    } finally {
      setSendingEReceipt(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-5">
      <div
        className={`bg-white border border-slate-200 rounded-xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[92vh] ${
          docMode === 'faktur' ? 'max-w-[980px]' : 'max-w-[460px]'
        }`}
      >
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-slate-200 bg-white no-print">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-bold text-slate-900">
              {docMode === 'faktur' ? 'Faktur Penjualan' : 'Struk / Nota'} ·{' '}
              <span className="font-mono text-[#126AB2]">{sale.invoiceNo}</span>
            </h3>
          </div>

          <div className="flex items-center gap-2">
            {/* Switch Struk vs Faktur */}
            <div className="inline-flex items-center bg-slate-100 rounded-lg p-0.5 text-[11.5px] font-semibold">
              <button
                type="button"
                onClick={() => setDocMode('struk')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                  docMode === 'struk' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" /> Struk
              </button>
              <button
                type="button"
                onClick={() => setDocMode('faktur')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors ${
                  docMode === 'faktur' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> Faktur
              </button>
            </div>

            {onOpenDesignSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDesignSettings();
                }}
                title="Atur desain nota & faktur"
                className="p-1.5 text-slate-500 hover:text-[#126AB2] hover:bg-blue-50 rounded-lg transition-colors"
              >
                <Settings className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Preview Canvas */}
        <div className="flex-1 p-4 sm:p-6 bg-slate-100 overflow-auto flex justify-center items-start">
          <div ref={printRef} className="print-area w-full flex justify-center">
            {docMode === 'struk' ? (
              <StrukThermalDoc
                sale={sale}
                store={store}
                customer={customer}
                design={design}
                pointSettings={pointSettings}
              />
            ) : (
              <FakturPenjualanDoc
                sale={sale}
                store={store}
                customer={customer}
                design={design}
                operatorName={operatorName}
                pointSettings={pointSettings}
              />
            )}
          </div>
        </div>

        {/* E-Receipt Member Delivery Bar */}
        {onSendEReceipt && (
          <div className="px-4 sm:px-5 py-2.5 bg-[#EDF5FC] border-t border-blue-200/80 flex flex-wrap items-center justify-between gap-2 text-xs no-print">
            <div className="flex-1 min-w-[180px]">
              {matchedAccount ? (
                <div className="text-[11px] font-semibold text-[#0B4575]">
                  Akun Member Tertaut: <strong>{customer?.name}</strong> ({customer?.phone || matchedAccount.code})
                </div>
              ) : parsedAccounts.length > 0 ? (
                <select
                  value={selectedAccountId}
                  onChange={(e) => {
                    setSelectedAccountId(e.target.value);
                    setEReceiptSent(false);
                  }}
                  className="w-full h-8 px-2.5 bg-white border border-blue-200 rounded-lg text-[11px] font-semibold text-slate-800"
                >
                  <option value="">-- Pilih Akun Member Penerima E-Receipt --</option>
                  {parsedAccounts.map(({ rec, acc }) => (
                    <option key={rec.id} value={rec.id}>
                      {acc?.name} ({acc?.phone})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="text-[11px] text-slate-500">
                  {customer && customer.memberType !== 'umum'
                    ? `Kirim E-Receipt ke member ${customer.name}`
                    : 'Belum ada Akun Pelanggan terdaftar.'}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={sendingEReceipt || eReceiptSent || (!matchedAccount && !selectedAccountId && (!customer || customer.memberType === 'umum'))}
              onClick={() => void handleSendEReceiptClick()}
              className={`inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-[11.5px] font-extrabold transition-colors whitespace-nowrap ${
                eReceiptSent
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#EC248C] hover:bg-[#CE1A78] disabled:opacity-45 text-white'
              }`}
            >
              {eReceiptSent ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" /> E-Receipt Terkirim
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" /> {sendingEReceipt ? 'Mengirim...' : 'Kirim E-Receipt'}
                </>
              )}
            </button>
          </div>
        )}

        {/* Action Footer */}
        {printStatus && (
          <div className="px-4 sm:px-5 py-2 bg-emerald-50 border-t border-emerald-200 text-[11.5px] font-semibold text-emerald-800 no-print">
            {printStatus}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2.5 px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-white no-print">
          <button
            type="button"
            onClick={() => void handlePrint()}
            className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-[#126AB2] rounded-lg hover:bg-[#0E5590] transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            {docMode === 'faktur' ? 'Cetak Faktur' : `Cetak Struk (${design.strukPaperSize})`}
          </button>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" />
            Kirim WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
