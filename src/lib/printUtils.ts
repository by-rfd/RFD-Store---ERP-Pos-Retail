import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import type { ModuleRecord } from '../types';

export interface PrintDesignConfig {
  defaultDocType: 'struk' | 'faktur';
  showLogo: boolean;
  // Faktur Penjualan (A4/A5 Landscape)
  fakturTitle: string;
  fakturStoreName: string;
  fakturAddress: string;
  fakturPhone: string;
  fakturWebsite: string;
  fakturBankTitle: string;
  fakturBankLine1: string;
  fakturBankLine2: string;
  fakturBankAccountName: string;
  fakturSignerName: string;
  fakturThanks: string;
  fakturWarning: string;
  showSignature: boolean;
  // Struk / Nota Thermal (58mm / 80mm)
  strukPaperSize: '58mm' | '80mm';
  strukStoreName: string;
  strukAddress: string;
  strukPhone: string;
  strukWebsite: string;
  strukNotice: string;
  strukPointExpiry: string;
  strukShowPoints: boolean;
  strukShowDebt: boolean;
  strukShowBarcode: boolean;
  // Laporan A4 Designer
  reportHeaderTitle?: string;
  reportPaperMarginMm?: number;
  reportShowSignature?: boolean;
  reportLeftSignerLabel?: string;
  reportRightSignerLabel?: string;
  // Printer & Cetak Langsung
  printerType?: 'thermal_bluetooth' | 'thermal_usb' | 'thermal_serial' | 'network_ip' | 'system_default';
  printerDeviceName?: string;
  printerIpAddress?: string;
  printerUsbVendorId?: number;
  printerUsbProductId?: number;
  printerSerialBaudRate?: number;
  printerSavedList?: Array<{
    id: string;
    name: string;
    type: 'thermal_bluetooth' | 'thermal_usb' | 'thermal_serial' | 'network_ip' | 'system_default';
    paperSize: '58mm' | '80mm';
    ipAddress?: string;
    vendorId?: number;
    productId?: number;
    baudRate?: number;
  }>;
  autoPrintStruk?: boolean;
  autoPrintFaktur?: boolean;
}

export const DEFAULT_PRINT_DESIGN: PrintDesignConfig = {
  defaultDocType: 'struk',
  showLogo: true,
  fakturTitle: 'FAKTUR PENJUALAN',
  fakturStoreName: 'RFD STORE',
  fakturAddress: 'Dusun Cimanglid RT. 08 RW. 03, Desa Kramatjaya, Malausma, Majalengka',
  fakturPhone: '0896-6341-7979',
  fakturWebsite: 'www.rfdofficial.my.id',
  fakturBankTitle: 'Pembayaran via Rekening',
  fakturBankLine1: 'Seabank : 901150917364',
  fakturBankLine2: 'BNC Neo : 5859459403661068',
  fakturBankAccountName: 'A/N Muhamad Rifaldi',
  fakturSignerName: 'Muhamad Rifaldi',
  fakturThanks: 'Terimakasih sudah mempercayakan rfd sebagai tempat produksi anda.',
  fakturWarning: 'Transaksi yang sudah dibuat tidak bisa dibatalkan kecuali dengan perjanjian',
  showSignature: true,
  strukPaperSize: '58mm',
  strukStoreName: 'RFD STORE',
  strukAddress: 'Dusun Cimanglid Desa Kramat Jaya',
  strukPhone: '0812-1402-2859',
  strukWebsite: 'WWW.rfd.biz.id',
  strukNotice: 'Barang yang sudah dibeli\ntidak dapat ditukar kembali',
  strukPointExpiry: '01/01/2027',
  strukShowPoints: true,
  strukShowDebt: true,
  strukShowBarcode: true,
  reportHeaderTitle: 'LAPORAN OPERASIONAL & KEUANGAN',
  reportPaperMarginMm: 10,
  reportShowSignature: true,
  reportLeftSignerLabel: 'Disiapkan Oleh (Admin / Kasir)',
  reportRightSignerLabel: 'Disetujui Oleh (Pemilik Toko)',
};

export function loadPrintDesign(records: ModuleRecord[]): { config: PrintDesignConfig; recordId?: string } {
  const rec = records.find((r) => r.module === 'app_settings' && r.code === 'PRINT_DESIGN');
  if (!rec?.payloadJson) return { config: DEFAULT_PRINT_DESIGN, recordId: rec?.id };
  try {
    const parsed = JSON.parse(rec.payloadJson) as Partial<PrintDesignConfig>;
    return { config: { ...DEFAULT_PRINT_DESIGN, ...parsed }, recordId: rec.id };
  } catch {
    return { config: DEFAULT_PRINT_DESIGN, recordId: rec.id };
  }
}

/**
 * Convert a positive integer into Indonesian words ("Terbilang").
 */
export function numberToTerbilang(raw: number): string {
  const num = Math.floor(Math.abs(Number(raw) || 0));
  if (num === 0) return 'nol rupiah';

  const units = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];

  const spell = (n: number): string => {
    if (n < 12) return units[n];
    if (n < 20) return `${spell(n - 10)} belas`;
    if (n < 100) return `${spell(Math.floor(n / 10))} puluh${n % 10 ? ` ${spell(n % 10)}` : ''}`;
    if (n < 200) return `seratus${n - 100 ? ` ${spell(n - 100)}` : ''}`;
    if (n < 1000) return `${spell(Math.floor(n / 100))} ratus${n % 100 ? ` ${spell(n % 100)}` : ''}`;
    if (n < 2000) return `seribu${n - 1000 ? ` ${spell(n - 1000)}` : ''}`;
    if (n < 1_000_000) return `${spell(Math.floor(n / 1000))} ribu${n % 1000 ? ` ${spell(n % 1000)}` : ''}`;
    if (n < 1_000_000_000) return `${spell(Math.floor(n / 1_000_000))} juta${n % 1_000_000 ? ` ${spell(n % 1_000_000)}` : ''}`;
    if (n < 1_000_000_000_000) return `${spell(Math.floor(n / 1_000_000_000))} miliar${n % 1_000_000_000 ? ` ${spell(n % 1_000_000_000)}` : ''}`;
    return `${spell(Math.floor(n / 1_000_000_000_000))} triliun${n % 1_000_000_000_000 ? ` ${spell(n % 1_000_000_000_000)}` : ''}`;
  };

  return `${spell(num).replace(/\s+/g, ' ').trim()} rupiah`;
}

function waitImagesLoaded(root: ParentNode, timeoutMs = 1500): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img'));
  if (imgs.length === 0) return Promise.resolve();
  const promises = imgs.map(
    (img) =>
      new Promise<void>((res) => {
        if (img.complete) {
          res();
          return;
        }
        img.addEventListener('load', () => res(), { once: true });
        img.addEventListener('error', () => res(), { once: true });
      }),
  );
  return Promise.race([
    Promise.all(promises).then(() => undefined),
    new Promise<void>((res) => window.setTimeout(res, timeoutMs)),
  ]);
}

function sanitizeFilename(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'dokumen-rfd'
  );
}

function stripSheetBordersForExport(root: HTMLElement): void {
  const sheets = [
    ...(root.matches('[data-pdf-sheet="true"]') ? [root] : []),
    ...Array.from(root.querySelectorAll<HTMLElement>('[data-pdf-sheet="true"]')),
  ];
  sheets.forEach((sheet) => {
    sheet.style.width = '100%';
    sheet.style.maxWidth = '100%';
    sheet.style.minHeight = '0';
    sheet.style.margin = '0';
    sheet.style.border = 'none';
    sheet.style.outline = 'none';
    sheet.style.boxShadow = 'none';
    sheet.style.borderRadius = '0';
    sheet.style.background = '#ffffff';
  });

  root.querySelectorAll<HTMLElement>('[data-pdf-role="letterhead"]').forEach((lh) => {
    lh.style.paddingLeft = '0';
    lh.style.paddingRight = '0';
    lh.style.paddingTop = '0';
    lh.style.paddingBottom = '16px';
    lh.style.background = '#ffffff';
  });

  root.querySelectorAll<HTMLElement>('[data-pdf-role="body"]').forEach((bd) => {
    bd.style.paddingLeft = '0';
    bd.style.paddingRight = '0';
    bd.style.paddingTop = '16px';
    bd.style.paddingBottom = '6px';
    bd.style.background = '#ffffff';
  });

  root.querySelectorAll<HTMLElement>('.overflow-x-auto, .overflow-hidden').forEach((node) => {
    node.style.overflow = 'visible';
  });

  // Also clear accidental preview borders/shadows on root wrapper
  root.style.width = '100%';
  root.style.maxWidth = '100%';
  root.style.minHeight = '0';
  root.style.margin = '0';
  root.style.padding = '0';
  root.style.boxShadow = 'none';
  root.style.border = 'none';
  root.style.outline = 'none';
  root.style.borderRadius = '0';
  root.style.overflow = 'visible';
  root.style.background = '#ffffff';
}

function getSheetMeta(el: HTMLElement, fallbackTitle?: string) {
  const sheet = el.matches('[data-pdf-sheet="true"]')
    ? el
    : el.querySelector<HTMLElement>('[data-pdf-sheet="true"]');
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return {
    hasSheet: Boolean(sheet),
    storeName: sheet?.dataset.pdfStore || 'RFD STORE',
    title: sheet?.dataset.pdfTitle || fallbackTitle || 'LAPORAN',
    period: sheet?.dataset.pdfPeriod || '',
    docNo: sheet?.dataset.pdfDocno || '',
    footerLabel: sheet?.dataset.pdfFooter || fallbackTitle || 'Dokumen Laporan',
    printedDate: sheet?.dataset.pdfPrinted || `${dd}/${mm}/${yyyy}`,
  };
}

function showPrintFallbackToast(
  el: HTMLElement,
  options?: { title?: string; pageSize?: string; margin?: string },
): void {
  const existing = document.getElementById('rfd-print-fallback-toast');
  if (existing) existing.remove();

  const isLandscape = (options?.pageSize || '').toLowerCase().includes('landscape');
  const isReceipt = (options?.pageSize || '').includes('58mm') || (options?.pageSize || '').includes('80mm');

  const toast = document.createElement('div');
  toast.id = 'rfd-print-fallback-toast';
  toast.className = 'no-print';
  toast.style.cssText = [
    'position:fixed',
    'top:16px',
    'left:50%',
    'transform:translateX(-50%)',
    'z-index:99999',
    'background:#0F172A',
    'color:#ffffff',
    'padding:12px 16px',
    'border-radius:12px',
    'box-shadow:0 12px 32px rgba(15,23,42,0.28)',
    'display:flex',
    'align-items:center',
    'gap:12px',
    'max-width:92vw',
    'font-family:Inter,system-ui,sans-serif',
    'font-size:12px',
    'line-height:1.4',
  ].join(';');

  const msg = document.createElement('span');
  msg.textContent =
    'Jendela pratinjau ini membatasi dialog cetak langsung browser. Unduh PDF siap cetak untuk mencetak ke printer.';
  toast.appendChild(msg);

  if (!isReceipt) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Unduh PDF Siap Cetak';
    btn.style.cssText = [
      'background:#126AB2',
      'color:#ffffff',
      'border:none',
      'border-radius:8px',
      'padding:7px 12px',
      'font-size:11.5px',
      'font-weight:700',
      'cursor:pointer',
      'white-space:nowrap',
      'flex-shrink:0',
    ].join(';');
    btn.onclick = () => {
      btn.textContent = 'Menyiapkan...';
      btn.disabled = true;
      void downloadElementPdf(el, {
        title: options?.title || 'Dokumen RFD',
        orientation: isLandscape ? 'landscape' : 'portrait',
        marginMm: isLandscape ? 7 : 10,
        autoPrint: true,
      }).finally(() => {
        toast.remove();
      });
    };
    toast.appendChild(btn);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', 'Tutup');
  closeBtn.style.cssText = [
    'background:transparent',
    'color:#CBD5E1',
    'border:none',
    'font-size:18px',
    'line-height:1',
    'cursor:pointer',
    'padding:0 4px',
  ].join(';');
  closeBtn.onclick = () => toast.remove();
  toast.appendChild(closeBtn);

  document.body.appendChild(toast);
  window.setTimeout(() => {
    if (document.body.contains(toast)) toast.remove();
  }, 10000);
}

/**
 * Reliable top-window printing via #print-portal.
 * Calls window.print() synchronously to preserve user gesture activation inside browsers,
 * strips sheet borders/shadows, injects repeating @page header/footer for multi-page reports,
 * and shows a one-click PDF print fallback if an embedded preview iframe blocks window.print().
 */
export function printElement(
  el: HTMLElement | null,
  options?: { title?: string; pageSize?: string; margin?: string },
): void {
  if (!el) {
    try {
      window.print();
    } catch {
      // ignore
    }
    return;
  }

  const portal = document.getElementById('print-portal');
  if (!portal) {
    try {
      window.print();
    } catch {
      showPrintFallbackToast(el, options);
    }
    return;
  }

  const prevTitle = document.title;
  const pageSize = options?.pageSize || 'A4 portrait';
  const margin = options?.margin || '10mm';
  const meta = getSheetMeta(el, options?.title);

  // Inject dynamic @page rules (with repeating running title & Halaman X dari Y where supported)
  const styleId = 'rfd-dynamic-page-style';
  let pageStyle = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!pageStyle) {
    pageStyle = document.createElement('style');
    pageStyle.id = styleId;
    document.head.appendChild(pageStyle);
  }

  const safeFooter = `${meta.storeName} • ${meta.footerLabel} • Dokumen Internal • Dicetak: ${meta.printedDate}`
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"');
  const safeTopLeft = `${meta.storeName} — ${meta.title}`
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"');
  const safeTopRight = [meta.period ? `Periode: ${meta.period}` : '', meta.docNo ? `No: ${meta.docNo}` : '']
    .filter(Boolean)
    .join(' | ')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"');

  if (meta.hasSheet) {
    pageStyle.textContent = `
      @media print {
        @page {
          size: ${pageSize};
          margin: 14mm ${margin} 13mm ${margin};
          @top-left {
            content: "${safeTopLeft}";
            font-family: Inter, system-ui, sans-serif;
            font-size: 7.5pt;
            font-weight: 700;
            color: #334155;
            border-bottom: 0.4pt solid #CBD5E1;
            padding-bottom: 2mm;
            vertical-align: bottom;
          }
          @top-right {
            content: "${safeTopRight}";
            font-family: Inter, system-ui, sans-serif;
            font-size: 7pt;
            color: #475569;
            border-bottom: 0.4pt solid #CBD5E1;
            padding-bottom: 2mm;
            vertical-align: bottom;
          }
          @bottom-center {
            content: "${safeFooter} • Halaman " counter(page) " dari " counter(pages);
            font-family: Inter, system-ui, sans-serif;
            font-size: 7.5pt;
            color: #475569;
            border-top: 0.4pt solid #CBD5E1;
            padding-top: 2mm;
            vertical-align: top;
          }
        }
        @page :first {
          margin-top: ${margin};
          @top-left { content: none; border: none; }
          @top-right { content: none; border: none; }
        }
      }
    `;
  } else {
    pageStyle.textContent = `@media print { @page { size: ${pageSize}; margin: ${margin}; } }`;
  }

  // Populate print portal with an isolated borderless clone
  portal.innerHTML = '';
  const entry = document.createElement('div');
  entry.className = 'rfd-print-entry';
  entry.setAttribute('data-print-active', 'true');
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.no-print').forEach((n) => n.remove());
  stripSheetBordersForExport(clone);
  entry.appendChild(clone);
  portal.appendChild(entry);

  if (options?.title) document.title = options.title;
  document.body.classList.add('has-print-portal');

  let cleaned = false;
  let printDialogOpened = false;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    window.removeEventListener('beforeprint', onBeforePrint);
    window.removeEventListener('afterprint', cleanup);
    document.body.classList.remove('has-print-portal');
    portal.innerHTML = '';
    if (options?.title) document.title = prevTitle;
  };

  const onBeforePrint = () => {
    printDialogOpened = true;
  };

  window.addEventListener('beforeprint', onBeforePrint);
  window.addEventListener('afterprint', cleanup, { once: true });

  const invokePrint = () => {
    try {
      window.print();
    } catch {
      printDialogOpened = false;
    }

    // If embedded iframe silently suppressed window.print(), beforeprint never fires
    window.setTimeout(() => {
      if (!printDialogOpened) {
        cleanup();
        showPrintFallbackToast(el, options);
      } else {
        window.setTimeout(cleanup, 4000);
      }
    }, 500);
  };

  const allImagesComplete = Array.from(entry.querySelectorAll('img')).every((img) => img.complete);
  if (allImagesComplete) {
    // Synchronous call preserves browser user-gesture activation!
    invokePrint();
  } else {
    void waitImagesLoaded(entry, 1200).then(invokePrint);
  }
}

interface PdfTableInfo {
  theadTop: number;
  theadBottom: number;
  theadHeight: number;
  tbodyTop: number;
  tbodyBottom: number;
}

interface PdfBreakBlock {
  top: number;
  bottom: number;
  isHeading?: boolean;
}

/**
 * Direct high-resolution, publication-grade multi-page A4 PDF generator using html2canvas-pro + jsPDF.
 * - Zero gray border box / shadow halo
 * - Exact A4 fit with balanced margins (no double padding)
 * - Smart row-aware page breaking (never cuts table rows or signature blocks in half)
 * - Repeated store/report title header on page 2+
 * - Repeated table column headers when a table spans across multiple pages
 * - Crisp vector footer with accurate "Halaman X dari Y" on EVERY page
 */
export async function downloadElementPdf(
  el: HTMLElement | null,
  options?: {
    filename?: string;
    title?: string;
    orientation?: 'portrait' | 'landscape';
    marginMm?: number;
    autoPrint?: boolean;
  },
): Promise<void> {
  if (!el) throw new Error('Elemen laporan tidak ditemukan.');

  const orientation = options?.orientation || 'portrait';
  const marginMm = options?.marginMm ?? (orientation === 'landscape' ? 7 : 10);
  const pageWidthMm = orientation === 'landscape' ? 297 : 210;
  const pageHeightMm = orientation === 'landscape' ? 210 : 297;
  const contentWidthMm = pageWidthMm - marginMm * 2;
  const footerReserveMm = 10; // Space for hairline divider + "Halaman X dari Y"
  const contHeaderReserveMm = 12; // Space for repeated title bar on Page 2+

  // Fixed A4 pixel width >= Tailwind md breakpoint (768px) for clean desktop columns
  const renderWidthPx = orientation === 'landscape' ? 1122 : 794;
  const meta = getSheetMeta(el, options?.title);

  // Build isolated offscreen clone with zero gray border/shadow and clean white surface
  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-10000px';
  wrapper.style.top = '0';
  wrapper.style.width = `${renderWidthPx}px`;
  wrapper.style.background = '#ffffff';
  wrapper.style.zIndex = '-1';
  wrapper.style.padding = '0';
  wrapper.style.margin = '0';
  wrapper.style.boxSizing = 'border-box';

  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.no-print').forEach((n) => n.remove());
  // Hide static HTML footer because jsPDF draws accurate dynamic "Halaman X dari Y" on every page
  clone.querySelectorAll<HTMLElement>('[data-pdf-role="footer"]').forEach((f) => {
    f.style.display = 'none';
  });
  stripSheetBordersForExport(clone);

  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  try {
    if ('fonts' in document) {
      await Promise.race([
        document.fonts.ready,
        new Promise((res) => window.setTimeout(res, 1200)),
      ]);
    }
    await waitImagesLoaded(clone, 2000);
    await new Promise((res) => window.requestAnimationFrame(() => window.requestAnimationFrame(res)));

    // Measure element positions in CSS px BEFORE html2canvas capture
    const cloneRect = clone.getBoundingClientRect();
    const scaleFactor = 2;

    const blocks: PdfBreakBlock[] = [];
    const pushBlock = (node: HTMLElement, isHeading = false) => {
      const r = node.getBoundingClientRect();
      if (r.height <= 0) return;
      blocks.push({
        top: (r.top - cloneRect.top) * scaleFactor,
        bottom: (r.bottom - cloneRect.top) * scaleFactor,
        isHeading,
      });
    };

    clone.querySelectorAll<HTMLElement>('[data-pdf-role="letterhead"]').forEach((n) => pushBlock(n));
    clone.querySelectorAll<HTMLElement>('[data-pdf-role="section-meta"]').forEach((n) => pushBlock(n, true));
    clone.querySelectorAll<HTMLElement>('[data-pdf-avoid-break="heading"]').forEach((n) => pushBlock(n, true));
    clone.querySelectorAll<HTMLElement>('[data-pdf-role="signature"]').forEach((n) => pushBlock(n));
    clone.querySelectorAll<HTMLElement>('tbody tr, tfoot tr').forEach((n) => pushBlock(n));

    const tables: PdfTableInfo[] = [];
    clone.querySelectorAll<HTMLTableElement>('table').forEach((tbl) => {
      const thead = tbl.querySelector('thead');
      const tbody = tbl.querySelector('tbody');
      if (!thead || !tbody) return;
      const thRect = thead.getBoundingClientRect();
      const tbRect = tbody.getBoundingClientRect();
      if (thRect.height <= 0 || tbRect.height <= 0) return;
      tables.push({
        theadTop: (thRect.top - cloneRect.top) * scaleFactor,
        theadBottom: (thRect.bottom - cloneRect.top) * scaleFactor,
        theadHeight: thRect.height * scaleFactor,
        tbodyTop: (tbRect.top - cloneRect.top) * scaleFactor,
        tbodyBottom: (tbRect.bottom - cloneRect.top) * scaleFactor,
      });
    });

    const canvas = await html2canvas(clone, {
      scale: scaleFactor,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: renderWidthPx,
      width: renderWidthPx,
      x: 0,
      y: 0,
    });

    const pdf = new jsPDF({
      orientation,
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const imgWidthPx = canvas.width;
    const imgHeightPx = canvas.height;
    const pxPerMm = imgWidthPx / contentWidthMm;
    const actualScale = canvas.width / Math.max(cloneRect.width, 1);

    // Rescale measured DOM rects in case html2canvas adjusted final canvas ratio slightly
    const ratioFix = actualScale / scaleFactor;
    if (Math.abs(ratioFix - 1) > 0.005) {
      blocks.forEach((b) => {
        b.top *= ratioFix;
        b.bottom *= ratioFix;
      });
      tables.forEach((t) => {
        t.theadTop *= ratioFix;
        t.theadBottom *= ratioFix;
        t.theadHeight *= ratioFix;
        t.tbodyTop *= ratioFix;
        t.tbodyBottom *= ratioFix;
      });
    }

    const firstPageUsableMm = pageHeightMm - marginMm - footerReserveMm;
    const nextPageBaseUsableMm = pageHeightMm - marginMm - contHeaderReserveMm - footerReserveMm;

    const firstPageMaxPx = Math.floor(firstPageUsableMm * pxPerMm);
    const nextPageBaseMaxPx = Math.floor(nextPageBaseUsableMm * pxPerMm);

    const drawSlice = (
      srcY: number,
      srcH: number,
      destYmm: number,
    ) => {
      const clampedY = Math.max(0, Math.floor(srcY));
      const clampedH = Math.min(Math.ceil(srcH), imgHeightPx - clampedY);
      if (clampedH <= 0) return;

      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = imgWidthPx;
      sliceCanvas.height = clampedH;
      const ctx = sliceCanvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
      ctx.drawImage(canvas, 0, clampedY, imgWidthPx, clampedH, 0, 0, imgWidthPx, clampedH);

      const imgData = sliceCanvas.toDataURL('image/png');
      const sliceHeightMm = clampedH / pxPerMm;
      pdf.addImage(imgData, 'PNG', marginMm, destYmm, contentWidthMm, sliceHeightMm, undefined, 'FAST');
    };

    const drawContinuationHeader = () => {
      const headerTopY = marginMm + 3.5;
      const headerLineY = marginMm + 8;

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(15, 23, 42);
      const leftText = `${meta.storeName}  •  ${meta.title.toUpperCase()}`;
      pdf.text(leftText, marginMm, headerTopY, { maxWidth: contentWidthMm * 0.62 });

      const rightParts = [
        meta.period ? `Periode: ${meta.period}` : '',
        meta.docNo ? `No: ${meta.docNo}` : '',
      ].filter(Boolean);
      if (rightParts.length > 0) {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7.2);
        pdf.setTextColor(71, 85, 105);
        pdf.text(rightParts.join('  |  '), pageWidthMm - marginMm, headerTopY, { align: 'right' });
      }

      pdf.setDrawColor(203, 213, 225);
      pdf.setLineWidth(0.3);
      pdf.line(marginMm, headerLineY, pageWidthMm - marginMm, headerLineY);
    };

    let curY = 0;
    let pageIndex = 0;
    const maxPages = 120;

    while (curY < imgHeightPx - 3 && pageIndex < maxPages) {
      if (pageIndex > 0) {
        pdf.addPage('a4', orientation);
        drawContinuationHeader();
      }

      // Check if this continuation page starts strictly inside a multi-page table body
      let activeTable: PdfTableInfo | undefined;
      let theadSliceMm = 0;
      if (pageIndex > 0) {
        activeTable = tables.find(
          (t) =>
            t.tbodyTop + 6 < curY &&
            curY < t.tbodyBottom - 10 &&
            t.theadHeight / pxPerMm < nextPageBaseUsableMm * 0.25,
        );
        if (activeTable) {
          theadSliceMm = activeTable.theadHeight / pxPerMm;
        }
      }

      const bodyStartMm = pageIndex === 0 ? marginMm : marginMm + contHeaderReserveMm;
      let sliceStartMm = bodyStartMm;

      if (activeTable) {
        drawSlice(activeTable.theadTop, activeTable.theadHeight, sliceStartMm);
        sliceStartMm += theadSliceMm;
      }

      const availablePx =
        pageIndex === 0
          ? firstPageMaxPx
          : Math.max(Math.floor((nextPageBaseMaxPx - Math.ceil(theadSliceMm * pxPerMm))), 80);

      let endY = Math.min(curY + availablePx, imgHeightPx);

      // Smart row-aware break snapping so NO row, heading, or signature block gets sliced mid-text
      if (endY < imgHeightPx - 2) {
        let bestBreak = endY;

        for (const b of blocks) {
          // Block straddles the bottom edge of this page
          if (b.top > curY + 8 && b.top < endY && b.bottom > endY) {
            if (b.top - curY >= availablePx * 0.2) {
              bestBreak = Math.min(bestBreak, b.top);
            }
          }
          // Avoid orphaned headings / section-meta right at the very bottom edge
          if (b.isHeading && b.top > curY + availablePx * 0.78 && b.bottom <= endY) {
            bestBreak = Math.min(bestBreak, b.top);
          }
        }

        // Also avoid orphaned table headers with zero body rows below them
        for (const t of tables) {
          if (t.theadTop > curY + 8 && t.theadBottom <= endY && t.tbodyTop + 26 > endY) {
            if (t.theadTop - curY >= availablePx * 0.2) {
              bestBreak = Math.min(bestBreak, t.theadTop);
            }
          }
        }

        if (bestBreak > curY + 12) {
          endY = Math.floor(bestBreak);
        }
      }

      const sliceHeightPx = Math.max(1, endY - curY);
      drawSlice(curY, sliceHeightPx, sliceStartMm);

      curY = endY;
      pageIndex += 1;
    }

    // Stamp accurate dynamic footer "Halaman X dari Y" on EVERY page
    const totalPages = pdf.getNumberOfPages();
    const footerLineY = pageHeightMm - 8.8;
    const footerTextY = pageHeightMm - 5.2;

    for (let p = 1; p <= totalPages; p += 1) {
      pdf.setPage(p);
      pdf.setDrawColor(203, 213, 225);
      pdf.setLineWidth(0.28);
      pdf.line(marginMm, footerLineY, pageWidthMm - marginMm, footerLineY);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.2);
      pdf.setTextColor(71, 85, 105);
      const footerLine = `${meta.storeName}  •  ${meta.footerLabel}  •  Dokumen Internal Perusahaan  •  Dicetak: ${meta.printedDate}  •  Halaman ${p} dari ${totalPages}`;
      pdf.text(footerLine, pageWidthMm / 2, footerTextY, { align: 'center' });
    }

    if (options?.autoPrint) {
      pdf.autoPrint({ variant: 'non-conform' });
    }

    const baseName = options?.filename || `${sanitizeFilename(options?.title || meta.title || 'laporan-rfd')}.pdf`;
    pdf.save(baseName.endsWith('.pdf') ? baseName : `${baseName}.pdf`);
  } finally {
    wrapper.remove();
  }
}

export function formatPlainNumber(n: number): string {
  return Math.round(n || 0).toLocaleString('id-ID');
}

export function formatUsCommaNumber(n: number): string {
  return Math.round(n || 0).toLocaleString('en-US');
}
