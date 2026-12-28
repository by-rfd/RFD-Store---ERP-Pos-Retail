import { jsPDF } from 'jspdf';
import {
  DAILY_CHECKLIST,
  KEYBOARD_SHORTCUTS,
  MANUAL_CHAPTERS,
  type ManualDiagramKey,
  type ManualSubItem,
} from './manualData';
import { loadImageAsset, renderManualDiagram, type LoadedImageAsset } from './manualGraphics';

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 14;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 182 mm
const BODY_TOP = 22;
const BODY_BOTTOM = 276;

const COLORS = {
  navy: [11, 69, 117] as const,
  blue: [18, 106, 178] as const,
  blueSoft: [237, 245, 252] as const,
  blueBorder: [191, 219, 254] as const,
  pink: [236, 36, 140] as const,
  pinkSoft: [253, 242, 248] as const,
  gold: [253, 214, 4] as const,
  amberSoft: [255, 251, 235] as const,
  amberBorder: [252, 211, 77] as const,
  amberText: [146, 64, 14] as const,
  emerald: [5, 150, 105] as const,
  emeraldSoft: [236, 253, 245] as const,
  slate900: [15, 23, 42] as const,
  slate700: [51, 65, 85] as const,
  slate600: [71, 85, 105] as const,
  slate500: [100, 116, 139] as const,
  slate300: [203, 213, 225] as const,
  slate200: [226, 232, 240] as const,
  slate50: [248, 250, 252] as const,
  white: [255, 255, 255] as const,
};

/**
 * Built-in jsPDF Helvetica uses WinAnsiEncoding, which cannot render certain
 * Unicode glyphs (like arrows or math inequalities). Normalize them cleanly
 * so the final PDF never displays garbled symbols.
 */
function sanitizePdfText(raw: string): string {
  return raw
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2194/g, '<->')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\u2014/g, '-')
    .replace(/\u2013/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/\u00b7/g, '|')
    .replace(/\u00d7/g, 'x')
    .replace(/\u201c|\u201d/g, '"')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function setFill(doc: jsPDF, rgb: readonly [number, number, number]) {
  doc.setFillColor(rgb[0], rgb[1], rgb[2]);
}

function setStroke(doc: jsPDF, rgb: readonly [number, number, number]) {
  doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
}

function setText(doc: jsPDF, rgb: readonly [number, number, number]) {
  doc.setTextColor(rgb[0], rgb[1], rgb[2]);
}

interface TocEntry {
  label: string;
  title: string;
  subtitle: string;
  page: number;
  isAppendix?: boolean;
}

function drawCoverPage(
  doc: jsPDF,
  storeName: string,
  iconAsset: LoadedImageAsset | null,
  diagramCount: number,
) {
  // Full-bleed background
  setFill(doc, COLORS.white);
  doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

  // Deep navy hero banner
  setFill(doc, COLORS.navy);
  doc.rect(0, 0, PAGE_W, 174, 'F');

  // Subtle decorative royal blue band & right circle accent
  setFill(doc, COLORS.blue);
  doc.rect(0, 122, PAGE_W, 52, 'F');
  doc.setGState(doc.GState({ opacity: 0.14 }));
  setFill(doc, COLORS.white);
  doc.circle(188, 28, 56, 'F');
  doc.circle(18, 152, 42, 'F');
  doc.setGState(doc.GState({ opacity: 1 }));

  // Pink accent divider stripe
  setFill(doc, COLORS.pink);
  doc.rect(0, 174, PAGE_W, 5, 'F');

  // Top badge
  setFill(doc, COLORS.gold);
  doc.roundedRect(PAGE_W / 2 - 36, 20, 72, 9, 4.5, 4.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  setText(doc, COLORS.navy);
  doc.text('BUKU PANDUAN LENGKAP', PAGE_W / 2, 26, { align: 'center' });

  // Official App Icon inside rounded white badge
  const iconBoxSize = 44;
  const iconBoxX = PAGE_W / 2 - iconBoxSize / 2;
  const iconBoxY = 39;
  setFill(doc, COLORS.white);
  doc.roundedRect(iconBoxX, iconBoxY, iconBoxSize, iconBoxSize, 9, 9, 'F');

  if (iconAsset) {
    const pad = 4;
    const avail = iconBoxSize - pad * 2;
    const ratio = Math.min(avail / iconAsset.width, avail / iconAsset.height);
    const dw = iconAsset.width * ratio;
    const dh = iconAsset.height * ratio;
    doc.addImage(
      iconAsset.dataUrl,
      iconAsset.format,
      iconBoxX + (iconBoxSize - dw) / 2,
      iconBoxY + (iconBoxSize - dh) / 2,
      dw,
      dh,
    );
  } else {
    setFill(doc, COLORS.pink);
    doc.roundedRect(iconBoxX + 6, iconBoxY + 6, iconBoxSize - 12, iconBoxSize - 12, 6, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    setText(doc, COLORS.white);
    doc.text('RFD', PAGE_W / 2, iconBoxY + 27, { align: 'center' });
  }

  // Main Cover Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  setText(doc, COLORS.white);
  doc.text('PANDUAN PENGGUNAAN', PAGE_W / 2, 102, { align: 'center' });

  doc.setFontSize(17);
  setText(doc, COLORS.gold);
  doc.text(sanitizePdfText(storeName.toUpperCase()), PAGE_W / 2, 113, { align: 'center' });

  // Subtitle
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  setText(doc, [224, 242, 254]);
  const subLines = doc.splitTextToSize(
    sanitizePdfText(
      'Dokumentasi Operasional Lengkap Per Menu & Sub-Menu, Dilengkapi Alur Kerja, Diagram Ilustrasi, Contoh Cetak Struk/Faktur/Label Rak, serta Panduan Offline & Keamanan Owner.',
    ),
    152,
  );
  doc.text(subLines, PAGE_W / 2, 134, { align: 'center' });

  // Metadata card overlapping cleanly below stripe
  const metaY = 192;
  setFill(doc, COLORS.slate50);
  setStroke(doc, COLORS.slate200);
  doc.setLineWidth(0.4);
  doc.roundedRect(MARGIN_X, metaY, CONTENT_W, 28, 3, 3, 'FD');

  const metaCols = [
    { label: 'APLIKASI', value: sanitizePdfText(storeName) },
    { label: 'CAKUPAN ISI', value: `${MANUAL_CHAPTERS.length} Bab + Lampiran` },
    { label: 'ILUSTRASI', value: `${diagramCount} Diagram & Sampel` },
    { label: 'EDISI / FORMAT', value: '2026 | Kertas A4' },
  ];
  const colW = CONTENT_W / metaCols.length;
  metaCols.forEach((m, idx) => {
    const cx = MARGIN_X + idx * colW + colW / 2;
    if (idx > 0) {
      setStroke(doc, COLORS.slate200);
      doc.line(MARGIN_X + idx * colW, metaY + 6, MARGIN_X + idx * colW, metaY + 22);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    setText(doc, COLORS.slate500);
    doc.text(m.label, cx, metaY + 11, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    setText(doc, COLORS.navy);
    doc.text(m.value, cx, metaY + 19, { align: 'center' });
  });

  // Ringkasan 7 Bab grid
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  setText(doc, COLORS.navy);
  doc.text('CAKUPAN MENU & SUB-MENU DALAM BUKU INI', MARGIN_X, 232);

  setStroke(doc, COLORS.pink);
  doc.setLineWidth(0.7);
  doc.line(MARGIN_X, 234.5, MARGIN_X + 34, 234.5);

  const summaryItems = [
    'BAB 1  Navigasi Utama, Dashboard & Kasir Cepat (POS)',
    'BAB 2  Master Data, Multi-Satuan & Label Rak Planogram',
    'BAB 3  Transaksi, Pembelian, Struk/Faktur & Web Order',
    'BAB 4  Back Office, Karyawan, Stok Opname & Poin',
    'BAB 5  Akuntan, Arus Kas, Jurnal, Buku Besar & Tutup Tahun',
    'BAB 6  Laporan Bisnis Lengkap (19 Sub-Menu Siap Cetak A4)',
    'BAB 7  Settings, PWA, Offline-First & Keamanan Owner',
    'LAMP.  Checklist Harian, Pintasan Keyboard & Tips Hosting',
  ];

  const cellW = (CONTENT_W - 6) / 2;
  const cellH = 9.5;
  summaryItems.forEach((text, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = MARGIN_X + col * (cellW + 6);
    const y = 239 + row * (cellH + 3.2);
    setFill(doc, i === 7 ? COLORS.amberSoft : COLORS.blueSoft);
    setStroke(doc, i === 7 ? COLORS.amberBorder : COLORS.blueBorder);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, cellW, cellH, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    setText(doc, i === 7 ? COLORS.amberText : COLORS.navy);
    doc.text(sanitizePdfText(text), x + 3.5, y + 6.1);
  });

  // Footer note on cover
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  setText(doc, COLORS.slate500);
  doc.text(
    sanitizePdfText(`Dokumen Panduan Resmi - ${storeName} | Simpan file PDF ini sebagai pegangan operator kasir, admin & gudang.`),
    PAGE_W / 2,
    290,
    { align: 'center' },
  );
}

function drawRunningHeaderFooter(doc: jsPDF, storeName: string, pageNum: number, totalPages: number) {
  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  setText(doc, COLORS.navy);
  doc.text(sanitizePdfText(`PANDUAN PENGGUNAAN - ${storeName.toUpperCase()}`), MARGIN_X, 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  setText(doc, COLORS.slate500);
  doc.text('Dokumentasi Lengkap Per Menu & Sub-Menu', PAGE_W - MARGIN_X, 11.5, { align: 'right' });

  setStroke(doc, COLORS.slate200);
  doc.setLineWidth(0.3);
  doc.line(MARGIN_X, 14, PAGE_W - MARGIN_X, 14);
  setStroke(doc, COLORS.pink);
  doc.setLineWidth(0.6);
  doc.line(MARGIN_X, 14, MARGIN_X + 20, 14);

  // Footer
  setStroke(doc, COLORS.slate200);
  doc.setLineWidth(0.3);
  doc.line(MARGIN_X, PAGE_H - 13, PAGE_W - MARGIN_X, PAGE_H - 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  setText(doc, COLORS.slate500);
  doc.text(sanitizePdfText(`Dokumen Panduan Resmi ${storeName}`), MARGIN_X, PAGE_H - 8.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  setText(doc, COLORS.navy);
  doc.text(`Halaman ${pageNum} dari ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 8.5, { align: 'right' });
}

function drawTocPage(doc: jsPDF, tocEntries: TocEntry[], storeName: string) {
  let y = BODY_TOP + 2;

  // Title banner
  setFill(doc, COLORS.navy);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 18, 3, 3, 'F');
  setFill(doc, COLORS.pink);
  doc.rect(MARGIN_X, y + 16, CONTENT_W, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  setText(doc, COLORS.white);
  doc.text('DAFTAR ISI', MARGIN_X + 7, y + 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  setText(doc, [219, 234, 254]);
  doc.text(sanitizePdfText(`Struktur lengkap panduan operasional ${storeName}`), PAGE_W - MARGIN_X - 7, y + 10.5, {
    align: 'right',
  });

  y += 26;

  tocEntries.forEach((entry) => {
    const isApp = Boolean(entry.isAppendix);
    setFill(doc, isApp ? COLORS.amberSoft : COLORS.slate50);
    setStroke(doc, isApp ? COLORS.amberBorder : COLORS.slate200);
    doc.setLineWidth(0.25);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, 18.5, 2.5, 2.5, 'FD');

    // Badge
    setFill(doc, isApp ? [217, 119, 6] : COLORS.blue);
    doc.roundedRect(MARGIN_X + 4, y + 4, 22, 10.5, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    setText(doc, COLORS.white);
    doc.text(sanitizePdfText(entry.label), MARGIN_X + 15, y + 10.6, { align: 'center' });

    // Title & dotted leader
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    setText(doc, COLORS.slate900);
    const titleStr = sanitizePdfText(entry.title);
    doc.text(titleStr, MARGIN_X + 30, y + 8.3);

    // Page number right
    const pageStr = String(entry.page);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    setText(doc, isApp ? COLORS.amberText : COLORS.navy);
    doc.text(pageStr, PAGE_W - MARGIN_X - 6, y + 10.8, { align: 'right' });

    // Subtitle
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    setText(doc, COLORS.slate500);
    const subLines = doc.splitTextToSize(sanitizePdfText(entry.subtitle), CONTENT_W - 48);
    doc.text(subLines[0] || '', MARGIN_X + 30, y + 14.2);

    // Subtle dotted leader line (measure title width at its exact bold 10pt style)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    const titleW = doc.getTextWidth(titleStr);
    const dotStart = MARGIN_X + 30 + titleW + 4;
    const dotEnd = PAGE_W - MARGIN_X - 15;
    if (dotEnd > dotStart + 6) {
      setStroke(doc, COLORS.slate300);
      doc.setLineDashPattern([0.8, 1.4], 0);
      doc.setLineWidth(0.3);
      doc.line(dotStart, y + 7.8, dotEnd, y + 7.8);
      doc.setLineDashPattern([], 0);
    }

    y += 22;
  });

  // Helpful note box at bottom of TOC
  const noteY = Math.min(y + 6, 232);
  setFill(doc, COLORS.blueSoft);
  setStroke(doc, COLORS.blueBorder);
  doc.setLineWidth(0.3);
  doc.roundedRect(MARGIN_X, noteY, CONTENT_W, 30, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  setText(doc, COLORS.navy);
  doc.text('CARA MEMBACA PANDUAN INI', MARGIN_X + 6, noteY + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  setText(doc, COLORS.slate700);
  const tips = [
    '1. Setiap menu dilengkapi label Role (Owner / Admin / Kasir / Gudang) agar pembagian tugas jelas.',
    '2. Ikuti langkah bernomor pada bagian "Cara Penggunaan" langsung sambil membuka menu terkait.',
    '3. Bagian berlatar kuning ("Tips") berisi saran praktis agar stok, kas, dan laporan tetap akurat.',
  ];
  tips.forEach((t, i) => {
    doc.text(sanitizePdfText(t), MARGIN_X + 6, noteY + 14.5 + i * 5.2);
  });
}

function drawChapterHeader(
  doc: jsPDF,
  number: string,
  title: string,
  subtitle: string,
  overview: string,
): number {
  let y = BODY_TOP;

  // Main chapter banner
  setFill(doc, COLORS.navy);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 24, 3, 3, 'F');

  // Pink accent left bar
  setFill(doc, COLORS.pink);
  doc.roundedRect(MARGIN_X, y, 4.5, 24, 2, 2, 'F');

  // Chapter badge pill
  setFill(doc, COLORS.gold);
  doc.roundedRect(MARGIN_X + 9, y + 4.5, 20, 6.5, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  setText(doc, COLORS.navy);
  doc.text(sanitizePdfText(number), MARGIN_X + 19, y + 9, { align: 'center' });

  // Title & subtitle
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  setText(doc, COLORS.white);
  doc.text(sanitizePdfText(title), MARGIN_X + 32, y + 10.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  setText(doc, [219, 234, 254]);
  const subLines = doc.splitTextToSize(sanitizePdfText(subtitle), CONTENT_W - 18);
  doc.text(subLines[0] || '', MARGIN_X + 9, y + 18.5);

  y += 28;

  // Overview box
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  const ovLines = doc.splitTextToSize(sanitizePdfText(overview), CONTENT_W - 12);
  const ovH = ovLines.length * 4.3 + 7;
  setFill(doc, COLORS.blueSoft);
  setStroke(doc, COLORS.blueBorder);
  doc.setLineWidth(0.25);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, ovH, 2.5, 2.5, 'FD');
  setText(doc, COLORS.slate700);
  doc.text(ovLines, MARGIN_X + 6, y + 5.5);

  return y + ovH + 5;
}

function drawFigureCard(
  doc: jsPDF,
  currentY: number,
  asset: LoadedImageAsset,
  caption: string,
  maxAllowedHeightMm = 76,
): number {
  const pad = 3.5;
  const captionLines = doc.splitTextToSize(sanitizePdfText(caption), CONTENT_W - 12);
  const captionH = captionLines.length * 3.8 + 4;

  const availW = CONTENT_W - pad * 2;
  const ratio = Math.min(availW / asset.width, maxAllowedHeightMm / asset.height);
  const drawW = asset.width * ratio;
  const drawH = asset.height * ratio;
  const boxH = pad * 2 + drawH + captionH;

  let y = currentY;
  if (y + boxH > BODY_BOTTOM) {
    doc.addPage();
    y = BODY_TOP;
  }

  setFill(doc, COLORS.white);
  setStroke(doc, COLORS.slate300);
  doc.setLineWidth(0.3);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, boxH, 2.5, 2.5, 'FD');

  doc.addImage(
    asset.dataUrl,
    asset.format,
    MARGIN_X + (CONTENT_W - drawW) / 2,
    y + pad,
    drawW,
    drawH,
  );

  // Thin line separating image & caption
  setStroke(doc, COLORS.slate200);
  doc.setLineWidth(0.2);
  doc.line(MARGIN_X + 4, y + pad + drawH + 1.5, PAGE_W - MARGIN_X - 4, y + pad + drawH + 1.5);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.4);
  setText(doc, COLORS.slate600);
  doc.text(captionLines, PAGE_W / 2, y + pad + drawH + 5.2, { align: 'center' });

  return y + boxH + 5;
}

function measureSubItemCard(doc: jsPDF, item: ManualSubItem): {
  totalH: number;
  purposeLines: string[];
  stepBlocks: string[][];
  tipLines: string[];
} {
  const innerW = CONTENT_W - 10;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.1);
  const purposeLines = doc.splitTextToSize(sanitizePdfText(item.purpose), innerW - 14);

  const stepBlocks: string[][] = item.steps.map((s) =>
    doc.splitTextToSize(sanitizePdfText(s), innerW - 8),
  );

  let tipLines: string[] = [];
  if (item.tip) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.6);
    tipLines = doc.splitTextToSize(sanitizePdfText(`Tips: ${item.tip}`), innerW - 8);
  }

  const headerH = 8.8;
  const purposeH = purposeLines.length * 3.9 + 2.5;
  const stepsHeaderH = 4.8;
  const stepsBodyH = stepBlocks.reduce((acc, lines) => acc + lines.length * 3.85 + 1.2, 0);
  const tipH = tipLines.length > 0 ? tipLines.length * 3.7 + 4.8 : 0;
  const bottomPad = 3.2;

  return {
    totalH: headerH + purposeH + stepsHeaderH + stepsBodyH + tipH + bottomPad,
    purposeLines,
    stepBlocks,
    tipLines,
  };
}

function drawSubItemCard(doc: jsPDF, currentY: number, item: ManualSubItem): number {
  const measured = measureSubItemCard(doc, item);
  let y = currentY;

  if (y + measured.totalH > BODY_BOTTOM) {
    doc.addPage();
    y = BODY_TOP;
  }

  const x = MARGIN_X;

  // Outer card
  setFill(doc, COLORS.white);
  setStroke(doc, COLORS.slate200);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, CONTENT_W, measured.totalH, 2.2, 2.2, 'FD');

  // Card header strip
  setFill(doc, COLORS.slate50);
  doc.roundedRect(x + 0.3, y + 0.3, CONTENT_W - 0.6, 8, 2, 2, 'F');
  doc.rect(x + 0.3, y + 5, CONTENT_W - 0.6, 3.3, 'F');
  setStroke(doc, COLORS.slate200);
  doc.setLineWidth(0.2);
  doc.line(x, y + 8.3, x + CONTENT_W, y + 8.3);

  // Left blue accent dot/bar
  setFill(doc, COLORS.blue);
  doc.rect(x, y, 1.5, measured.totalH, 'F');

  // Item Name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  setText(doc, COLORS.navy);
  doc.text(sanitizePdfText(item.name), x + 5, y + 5.7);

  // Role badge right-aligned
  const roleLabel = sanitizePdfText(item.roles);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  const roleW = doc.getTextWidth(roleLabel) + 6;
  setFill(doc, COLORS.blueSoft);
  setStroke(doc, COLORS.blueBorder);
  doc.setLineWidth(0.2);
  doc.roundedRect(x + CONTENT_W - roleW - 3.5, y + 1.8, roleW, 4.8, 1.8, 1.8, 'FD');
  setText(doc, COLORS.blue);
  doc.text(roleLabel, x + CONTENT_W - roleW / 2 - 3.5, y + 5.1, { align: 'center' });

  let cy = y + 12.2;

  // Fungsi
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.9);
  setText(doc, COLORS.slate700);
  doc.text('Fungsi:', x + 5, cy);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.1);
  setText(doc, COLORS.slate700);
  doc.text(measured.purposeLines, x + 18, cy);
  cy += measured.purposeLines.length * 3.9 + 2.2;

  // Cara Penggunaan
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  setText(doc, COLORS.blue);
  doc.text('Cara Penggunaan:', x + 5, cy);
  cy += 4.3;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.1);
  measured.stepBlocks.forEach((lines, idx) => {
    setText(doc, COLORS.pink);
    doc.setFont('helvetica', 'bold');
    doc.text(`${idx + 1}.`, x + 6, cy);
    setText(doc, COLORS.slate700);
    doc.setFont('helvetica', 'normal');
    doc.text(lines, x + 11.2, cy);
    cy += lines.length * 3.85 + 1.2;
  });

  // Optional Tip box
  if (measured.tipLines.length > 0) {
    const tipBoxH = measured.tipLines.length * 3.7 + 3.2;
    setFill(doc, COLORS.amberSoft);
    setStroke(doc, COLORS.amberBorder);
    doc.setLineWidth(0.2);
    doc.roundedRect(x + 4.5, cy + 0.3, CONTENT_W - 9, tipBoxH, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.6);
    setText(doc, COLORS.amberText);
    doc.text(measured.tipLines, x + 7.5, cy + 4.1);
  }

  return y + measured.totalH + 3.4;
}

function drawSubgroupHeading(doc: jsPDF, currentY: number, heading: string, firstItemH: number): number {
  let y = currentY;
  const headingH = 8.5;
  // Prevent orphaned subgroup header at bottom of page
  if (y + headingH + Math.min(firstItemH, 42) > BODY_BOTTOM) {
    doc.addPage();
    y = BODY_TOP;
  }

  setFill(doc, COLORS.blueSoft);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 6.8, 1.5, 1.5, 'F');
  setFill(doc, COLORS.pink);
  doc.rect(MARGIN_X, y, 2.5, 6.8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  setText(doc, COLORS.navy);
  doc.text(sanitizePdfText(heading), MARGIN_X + 5.5, y + 4.6);

  return y + 9.2;
}

function drawAppendixPage(doc: jsPDF, storeName: string) {
  let y = drawChapterHeader(
    doc,
    'LAMPIRAN',
    'Checklist Harian, Pintasan & Tips Teknis',
    'Panduan ringkas operasional harian, tombol cepat kasir, serta catatan hosting & PWA',
    'Gunakan lembar lampiran ini sebagai referensi cepat di meja kasir. Anda dapat mencetak halaman ini secara terpisah dan menempelkannya di dekat komputer kasir atau papan pengumuman staf.',
  );

  // 1. Checklist Operasional Harian
  setFill(doc, COLORS.blueSoft);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 6.8, 1.5, 1.5, 'F');
  setFill(doc, COLORS.emerald);
  doc.rect(MARGIN_X, y, 2.5, 6.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  setText(doc, COLORS.navy);
  doc.text('CHECKLIST OPERASIONAL HARIAN MINIMARKET', MARGIN_X + 5.5, y + 4.6);
  y += 9.5;

  // Table header
  const col1W = 44;
  const col2W = CONTENT_W - col1W;
  setFill(doc, COLORS.navy);
  doc.rect(MARGIN_X, y, CONTENT_W, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  setText(doc, COLORS.white);
  doc.text('WAKTU / TAHAP', MARGIN_X + 3.5, y + 5.1);
  doc.text('TUGAS UTAMA', MARGIN_X + col1W + 3.5, y + 5.1);
  y += 7.5;

  DAILY_CHECKLIST.forEach((row, idx) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const lines = doc.splitTextToSize(sanitizePdfText(row.item), col2W - 7);
    const rowH = Math.max(9.5, lines.length * 4 + 4.5);

    setFill(doc, idx % 2 === 0 ? COLORS.white : COLORS.slate50);
    setStroke(doc, COLORS.slate200);
    doc.setLineWidth(0.25);
    doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'FD');
    doc.line(MARGIN_X + col1W, y, MARGIN_X + col1W, y + rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.9);
    setText(doc, COLORS.navy);
    doc.text(sanitizePdfText(row.phase), MARGIN_X + 3.5, y + 5.6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    setText(doc, COLORS.slate700);
    doc.text(lines, MARGIN_X + col1W + 3.5, y + 5.4);
    y += rowH;
  });

  y += 8;

  // 2. Pintasan Keyboard Cepat
  setFill(doc, COLORS.blueSoft);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 6.8, 1.5, 1.5, 'F');
  setFill(doc, COLORS.pink);
  doc.rect(MARGIN_X, y, 2.5, 6.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  setText(doc, COLORS.navy);
  doc.text('PINTASAN KEYBOARD CEPAT (POS & NAVIGASI)', MARGIN_X + 5.5, y + 4.6);
  y += 9.5;

  setFill(doc, COLORS.navy);
  doc.rect(MARGIN_X, y, CONTENT_W, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  setText(doc, COLORS.white);
  doc.text('TOMBOL KEYBOARD', MARGIN_X + 3.5, y + 5.1);
  doc.text('FUNGSI UTAMA', MARGIN_X + col1W + 3.5, y + 5.1);
  y += 7.5;

  KEYBOARD_SHORTCUTS.forEach((sc, idx) => {
    const rowH = 8.6;
    setFill(doc, idx % 2 === 0 ? COLORS.white : COLORS.slate50);
    setStroke(doc, COLORS.slate200);
    doc.setLineWidth(0.25);
    doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'FD');
    doc.line(MARGIN_X + col1W, y, MARGIN_X + col1W, y + rowH);

    // Small keycap pill
    setFill(doc, COLORS.blueSoft);
    setStroke(doc, COLORS.blueBorder);
    doc.roundedRect(MARGIN_X + 3.5, y + 1.8, 25, 5, 1.2, 1.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    setText(doc, COLORS.navy);
    doc.text(sanitizePdfText(sc.key), MARGIN_X + 16, y + 5.2, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    setText(doc, COLORS.slate700);
    doc.text(sanitizePdfText(sc.desc), MARGIN_X + col1W + 3.5, y + 5.4);
    y += rowH;
  });

  y += 8;

  // 3. Catatan Hosting, Offline & Keamanan
  const notes = [
    {
      title: 'Hosting Statis vs Server Node.js (Fitur AI Foto)',
      body: 'Seluruh fitur Kasir POS, Multi-Satuan, Stok, Website Order, Laporan A4, PWA & Database Firestore berjalan normal di shared hosting statis biasa. Khusus fitur "Cari Foto Produk Otomatis via AI" memerlukan server Node.js & GEMINI_API_KEY di sisi server; di hosting biasa Anda tetap dapat mengunggah foto produk secara manual.',
    },
    {
      title: 'Sinkronisasi Offline-First Otomatis',
      body: 'Saat koneksi internet terputus atau database mengalami kendala sementara, seluruh transaksi tetap disimpan aman di perangkat lokal. Ketika koneksi kembali stabil, antrean data otomatis terkirim ke Firestore tanpa perlu input ulang.',
    },
    {
      title: 'Cadangan Data & Keamanan Owner',
      body: 'Biasakan mengunduh Backup Excel/JSON mingguan dari menu Settings -> General & Desain -> Alat Data. Simpan Kata Kunci Hapus Owner di tempat aman karena riwayat keuangan tidak dapat dihapus tanpa otorisasi Owner.',
    },
  ];

  notes.forEach((n) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.9);
    const bodyLines = doc.splitTextToSize(sanitizePdfText(n.body), CONTENT_W - 12);
    const boxH = bodyLines.length * 3.9 + 11;
    if (y + boxH > BODY_BOTTOM) {
      doc.addPage();
      y = BODY_TOP;
    }
    setFill(doc, COLORS.amberSoft);
    setStroke(doc, COLORS.amberBorder);
    doc.setLineWidth(0.25);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, boxH, 2.2, 2.2, 'FD');
    setFill(doc, [217, 119, 6]);
    doc.rect(MARGIN_X, y, 2, boxH, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    setText(doc, COLORS.amberText);
    doc.text(sanitizePdfText(n.title), MARGIN_X + 6, y + 5.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.9);
    setText(doc, COLORS.slate700);
    doc.text(bodyLines, MARGIN_X + 6, y + 10.6);
    y += boxH + 4;
  });

  // Quick closing badge
  if (y + 14 <= BODY_BOTTOM) {
    setFill(doc, COLORS.emeraldSoft);
    setStroke(doc, [110, 231, 183]);
    doc.setLineWidth(0.3);
    doc.roundedRect(MARGIN_X, y + 2, CONTENT_W, 12, 2.5, 2.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    setText(doc, COLORS.emerald);
    doc.text(
      sanitizePdfText(`Selamat Menggunakan ${storeName} - Operasional Lebih Cepat, Stok Akurat & Laporan Rapi!`),
      PAGE_W / 2,
      y + 9.4,
      { align: 'center' },
    );
  }
}

export async function generateUserManualPdf(storeName = 'RFD Store'): Promise<void> {
  const safeStoreName = (storeName || 'RFD Store').trim() || 'RFD Store';

  // Collect all unique diagram keys referenced in manual data
  const diagramKeys = new Set<ManualDiagramKey>();
  MANUAL_CHAPTERS.forEach((ch) => {
    if (ch.diagram) diagramKeys.add(ch.diagram.key);
    if (ch.secondaryDiagram) diagramKeys.add(ch.secondaryDiagram.key);
  });

  // Load official app icon & render all diagrams in parallel
  const [iconAsset, diagramEntries] = await Promise.all([
    loadImageAsset('/assets/aistudio/ICON_RFD_STORE_c6ce934e.png'),
    Promise.all(
      Array.from(diagramKeys).map(async (key) => {
        const asset = await renderManualDiagram(key);
        return [key, asset] as const;
      }),
    ),
  ]);

  const diagramMap = new Map<ManualDiagramKey, LoadedImageAsset>();
  diagramEntries.forEach(([key, asset]) => {
    if (asset) diagramMap.set(key, asset);
  });

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  // Page 1: Cover Page
  drawCoverPage(doc, safeStoreName, iconAsset, diagramMap.size);

  // Page 2: Reserve Table of Contents (filled accurately after all pages are rendered)
  doc.addPage();
  const tocPage = doc.getNumberOfPages();

  const tocEntries: TocEntry[] = [];

  // Render Chapters BAB 1 - BAB 7
  for (const chapter of MANUAL_CHAPTERS) {
    doc.addPage();
    const startPage = doc.getNumberOfPages();
    tocEntries.push({
      label: chapter.number,
      title: chapter.title,
      subtitle: chapter.subtitle,
      page: startPage,
    });

    let y = drawChapterHeader(doc, chapter.number, chapter.title, chapter.subtitle, chapter.overview);

    if (chapter.diagram) {
      const asset = diagramMap.get(chapter.diagram.key);
      if (asset) {
        y = drawFigureCard(doc, y, asset, chapter.diagram.caption, 74);
      }
    }

    if (chapter.secondaryDiagram) {
      const asset = diagramMap.get(chapter.secondaryDiagram.key);
      if (asset) {
        y = drawFigureCard(doc, y, asset, chapter.secondaryDiagram.caption, 76);
      }
    }

    for (const subgroup of chapter.subgroups) {
      const firstH = subgroup.items[0] ? measureSubItemCard(doc, subgroup.items[0]).totalH : 28;
      y = drawSubgroupHeading(doc, y, subgroup.heading, firstH);

      for (const item of subgroup.items) {
        y = drawSubItemCard(doc, y, item);
      }
      y += 2.2;
    }
  }

  // Render Appendix page
  doc.addPage();
  tocEntries.push({
    label: 'LAMPIRAN',
    title: 'Checklist Harian, Pintasan & Tips Teknis',
    subtitle: 'Rutinitas buka-tutup toko, tombol cepat kasir, PWA, offline & catatan hosting',
    page: doc.getNumberOfPages(),
    isAppendix: true,
  });
  drawAppendixPage(doc, safeStoreName);

  // Jump back and fill Table of Contents with accurate page numbers
  doc.setPage(tocPage);
  drawTocPage(doc, tocEntries, safeStoreName);

  // Running header & footer across all interior pages (2..totalPages)
  const totalPages = doc.getNumberOfPages();
  for (let p = 2; p <= totalPages; p += 1) {
    doc.setPage(p);
    drawRunningHeaderFooter(doc, safeStoreName, p, totalPages);
  }

  // Trigger clean file download via Blob URL
  const fileSlug = safeStoreName.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'RFD_Store';
  const fileName = `Panduan_Lengkap_${fileSlug}.pdf`;
  const pdfBlob = doc.output('blob');
  const blobUrl = URL.createObjectURL(pdfBlob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
}
