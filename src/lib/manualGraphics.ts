import type { ManualDiagramKey } from './manualData';

export interface LoadedImageAsset {
  dataUrl: string;
  width: number;
  height: number;
  format: 'PNG' | 'JPEG';
}

export async function loadImageAsset(src: string): Promise<LoadedImageAsset | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const isPng = src.toLowerCase().endsWith('.png');
        resolve({
          dataUrl: canvas.toDataURL(isPng ? 'image/png' : 'image/jpeg', isPng ? undefined : 0.9),
          width: canvas.width,
          height: canvas.height,
          format: isPng ? 'PNG' : 'JPEG',
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawArrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color = '#126AB2') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  const angle = Math.atan2(y2 - y1, x2 - x1);
  const head = 14;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  startY: number,
  maxW: number,
  lineH: number,
) {
  const words = text.split(' ');
  let line = '';
  let y = startY;
  for (let i = 0; i < words.length; i += 1) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, cx, y);
      line = words[i];
      y += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, cx, y);
}

function createBaseCanvas(w = 1400, h = 480): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#F8FAFC';
  roundRect(ctx, 0, 0, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 3;
  roundRect(ctx, 1.5, 1.5, w - 3, h - 3, 20);
  ctx.stroke();
  return { canvas, ctx };
}

function drawWorkflowOverview(): LoadedImageAsset {
  const { canvas, ctx } = createBaseCanvas(1400, 390);
  ctx.fillStyle = '#0B4575';
  ctx.font = 'bold 28px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ALUR OPERASIONAL HARIAN MINIMARKET — RFD STORE', 42, 54);
  ctx.fillStyle = '#64748B';
  ctx.font = '500 18px Inter, Arial, sans-serif';
  ctx.fillText('Setiap transaksi terhubung otomatis mulai dari kulakan stok hingga laporan keuangan pemilik', 42, 84);

  const steps = [
    { num: '1', title: 'Kulakan / PO', sub: 'Beli per Dus/Pcs dari Supplier & catat faktur', color: '#0B4575', bg: '#EFF6FF' },
    { num: '2', title: 'Stok & Rak', sub: 'Konversi otomatis ke Pcs + cetak Label Planogram', color: '#126AB2', bg: '#E0F2FE' },
    { num: '3', title: 'Kasir / Web Order', sub: 'Scan barcode, multi-satuan, QRIS & struk WA', color: '#EC248C', bg: '#FDF2F8' },
    { num: '4', title: 'Kas & Akuntansi', sub: 'Hutang-piutang, arus kas, jurnal & buku besar', color: '#059669', bg: '#ECFDF5' },
    { num: '5', title: 'Laporan Owner', sub: 'Laba rugi A4, PDF/Excel & pantau dari HP', color: '#D97706', bg: '#FFFBEB' },
  ];

  const cardW = 230;
  const cardH = 210;
  const gap = 38;
  const startX = 48;
  const startY = 128;

  steps.forEach((st, i) => {
    const x = startX + i * (cardW + gap);
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, x, startY, cardW, cardH, 18);
    ctx.fill();
    ctx.strokeStyle = st.color;
    ctx.lineWidth = 3;
    roundRect(ctx, x, startY, cardW, cardH, 18);
    ctx.stroke();

    // Top color bar
    ctx.fillStyle = st.bg;
    roundRect(ctx, x + 6, startY + 6, cardW - 12, 74, 12);
    ctx.fill();

    // Number badge
    ctx.fillStyle = st.color;
    ctx.beginPath();
    ctx.arc(x + cardW / 2, startY + 43, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(st.num, x + cardW / 2, startY + 51);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 22px Inter, Arial, sans-serif';
    ctx.fillText(st.title, x + cardW / 2, startY + 114);

    ctx.fillStyle = '#475569';
    ctx.font = '500 16px Inter, Arial, sans-serif';
    drawWrappedText(ctx, st.sub, x + cardW / 2, startY + 146, cardW - 28, 22);

    if (i < steps.length - 1) {
      drawArrow(ctx, x + cardW + 6, startY + cardH / 2, x + cardW + gap - 6, startY + cardH / 2, '#64748B');
    }
  });

  return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height, format: 'PNG' };
}

function drawPosInterface(): LoadedImageAsset {
  const { canvas, ctx } = createBaseCanvas(1400, 560);

  // Outer app window mockup
  ctx.fillStyle = '#0B4575';
  roundRect(ctx, 30, 26, 1340, 52, 12);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 21px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('KASIR (POS) — RFD STORE', 54, 59);
  ctx.fillStyle = '#FDD604';
  ctx.font = 'bold 17px Inter, Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('F2: Scan Barcode   |   F4: Cek Harga   |   F8/F9: Bayar', 1344, 58);

  // Left: Search & product grid
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 30, 94, 820, 434, 14);
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Search box
  ctx.fillStyle = '#EDF5FC';
  roundRect(ctx, 50, 114, 780, 48, 10);
  ctx.fill();
  ctx.strokeStyle = '#126AB2';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#0B4575';
  ctx.font = 'bold 17px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('[F2]  Scan barcode atau ketik nama produk (contoh: Indomie Goreng)...', 70, 144);

  const prods = [
    { name: 'Indomie Goreng 85g', price: 'Rp 3.500', sub: 'Stok: 185 Pcs · Bisa Dus (40)' },
    { name: 'Aqua Mineral 600ml', price: 'Rp 3.500', sub: 'Stok: 96 Btl · Bisa Dus (24)' },
    { name: 'Bimoli Pouch 2L', price: 'Rp 38.500', sub: 'Stok: 28 Pcs · Bisa Dus (6)' },
    { name: 'Beras Setra Ramos 5Kg', price: 'Rp 76.000', sub: 'Stok: 14 Sak · Rak A2' },
    { name: 'Gulaku Kuning 1Kg', price: 'Rp 18.500', sub: 'Stok: 42 Kg · Rak A2' },
    { name: 'Kopi Kapal Api 10s', price: 'Rp 17.000', sub: 'Stok: 9 Pack · Menipis!' },
  ];

  prods.forEach((p, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const px = 50 + col * 265;
    const py = 182 + row * 155;
    ctx.fillStyle = '#F8FAFC';
    roundRect(ctx, px, py, 248, 138, 12);
    ctx.fill();
    ctx.strokeStyle = idx === 5 ? '#F59E0B' : '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#126AB2';
    roundRect(ctx, px + 14, py + 14, 54, 54, 10);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 16px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BRG', px + 41, py + 47);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 16px Inter, Arial, sans-serif';
    ctx.textAlign = 'left';
    drawWrappedText(ctx, p.name, px + 80, py + 34, 155, 20);

    ctx.fillStyle = '#EC248C';
    ctx.font = 'bold 21px Inter, Arial, sans-serif';
    ctx.fillText(p.price, px + 14, py + 98);

    ctx.fillStyle = idx === 5 ? '#B45309' : '#64748B';
    ctx.font = '500 13.5px Inter, Arial, sans-serif';
    ctx.fillText(p.sub, px + 14, py + 122);
  });

  // Right: Cart & Pay panel
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 870, 94, 500, 434, 14);
  ctx.fill();
  ctx.strokeStyle = '#126AB2';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 20px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Keranjang Belanja (2 Item)', 894, 130);

  // Cart item 1
  ctx.fillStyle = '#F8FAFC';
  roundRect(ctx, 892, 148, 456, 72, 10);
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 16px Inter, Arial, sans-serif';
  ctx.fillText('Indomie Goreng 85g', 908, 178);
  ctx.fillStyle = '#126AB2';
  ctx.font = 'bold 14px Inter, Arial, sans-serif';
  ctx.fillText('1  [Dus v]  ×  Rp 118.000   (-40 Pcs)', 908, 204);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 17px Inter, Arial, sans-serif';
  ctx.fillText('118.000', 1332, 190);

  // Cart item 2
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F8FAFC';
  roundRect(ctx, 892, 230, 456, 72, 10);
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 16px Inter, Arial, sans-serif';
  ctx.fillText('Aqua Mineral 600ml', 908, 260);
  ctx.fillStyle = '#126AB2';
  ctx.font = 'bold 14px Inter, Arial, sans-serif';
  ctx.fillText('3  [Btl v]  ×  Rp 3.500     (-3 Btl)', 908, 286);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 17px Inter, Arial, sans-serif';
  ctx.fillText('10.500', 1332, 272);

  // Payment Summary
  ctx.fillStyle = '#EDF5FC';
  roundRect(ctx, 892, 322, 456, 104, 12);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '600 15px Inter, Arial, sans-serif';
  ctx.fillText('Pelanggan: Umum / Member  |  Metode: Tunai / QRIS / Split', 908, 352);
  ctx.fillStyle = '#0B4575';
  ctx.font = 'bold 18px Inter, Arial, sans-serif';
  ctx.fillText('TOTAL AKHIR', 908, 398);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0B4575';
  ctx.font = 'bold 34px Inter, Arial, sans-serif';
  ctx.fillText('Rp 128.500', 1332, 404);

  // Pay Button
  ctx.fillStyle = '#EC248C';
  roundRect(ctx, 892, 444, 456, 62, 12);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 21px Inter, Arial, sans-serif';
  ctx.fillText('PROSES BAYAR & CETAK STRUK  [F8 / F9]', 1120, 483);

  return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height, format: 'PNG' };
}

function drawMultiUnitFlow(): LoadedImageAsset {
  const { canvas, ctx } = createBaseCanvas(1400, 410);

  ctx.fillStyle = '#0B4575';
  ctx.font = 'bold 27px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CONTOH KONVERSI MULTI-SATUAN OTOMATIS (DUS ↔ PCS)', 42, 52);
  ctx.fillStyle = '#64748B';
  ctx.font = '500 18px Inter, Arial, sans-serif';
  ctx.fillText('Produk: Indomie Goreng 85g  •  Satuan Dasar: Pcs  •  Multi-Satuan: 1 Dus = 40 Pcs', 42, 82);

  const cards = [
    { x: 48, title: '1. BELI (Kulakan)', badge: '+5 DUS', detail: 'Sistem konversi:\n5 × 40 = +200 Pcs', foot: 'Stok Jadi: 200 Pcs', color: '#059669', bg: '#ECFDF5' },
    { x: 386, title: '2. JUAL GROSIR', badge: '-1 DUS', detail: 'Pembeli ambil dus:\n1 × 40 = -40 Pcs', foot: 'Sisa Stok: 160 Pcs', color: '#126AB2', bg: '#EFF6FF' },
    { x: 724, title: '3. JUAL ECERAN', badge: '-3 PCS', detail: 'Pembeli ambil eceran:\n3 × 1 = -3 Pcs', foot: 'Sisa Stok: 157 Pcs', color: '#EC248C', bg: '#FDF2F8' },
    { x: 1062, title: '4. STOK AKURAT', badge: '157 PCS', detail: 'Setara:\n3 Dus + 37 Pcs', foot: 'HPP & Laba Pas!', color: '#D97706', bg: '#FFFBEB' },
  ];

  cards.forEach((c, i) => {
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, c.x, 122, 288, 240, 16);
    ctx.fill();
    ctx.strokeStyle = c.color;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = c.bg;
    roundRect(ctx, c.x + 12, 134, 264, 62, 10);
    ctx.fill();

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 17px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(c.title, c.x + 144, 159);

    ctx.fillStyle = c.color;
    ctx.font = 'bold 26px Inter, Arial, sans-serif';
    ctx.fillText(c.badge, c.x + 144, 189);

    const lines = c.detail.split('\n');
    ctx.fillStyle = '#334155';
    ctx.font = '600 18px Inter, Arial, sans-serif';
    ctx.fillText(lines[0], c.x + 144, 236);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 20px Inter, Arial, sans-serif';
    ctx.fillText(lines[1], c.x + 144, 268);

    ctx.fillStyle = c.color;
    roundRect(ctx, c.x + 28, 298, 232, 42, 10);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 18px Inter, Arial, sans-serif';
    ctx.fillText(c.foot, c.x + 144, 326);

    if (i < cards.length - 1) {
      drawArrow(ctx, c.x + 296, 242, c.x + 332, 242, '#64748B');
    }
  });

  return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height, format: 'PNG' };
}

function drawWebOrderFlow(): LoadedImageAsset {
  const { canvas, ctx } = createBaseCanvas(1400, 360);
  ctx.fillStyle = '#0B4575';
  ctx.font = 'bold 27px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ALUR PESANAN ONLINE — WEBSITE ORDER PELANGGAN', 42, 52);

  const items = [
    { num: '1', t: 'Buka Link / QR', d: 'Pelanggan akses toko dari HP (bisa di-install sebagai PWA).', c: '#126AB2' },
    { num: '2', t: 'Pilih Produk', d: 'Foto produk, harga promo, voucher & ongkir tampil rapi.', c: '#EC248C' },
    { num: '3', t: 'Upload Bukti Bayar', d: 'Pelanggan bayar QRIS / Transfer atau COD.', c: '#059669' },
    { num: '4', t: 'Notifikasi & ACC Kasir', d: 'Bunyi alert di POS → ACC bayar → cetak struk & kirim!', c: '#D97706' },
  ];

  items.forEach((it, i) => {
    const x = 48 + i * 336;
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, x, 92, 294, 218, 16);
    ctx.fill();
    ctx.strokeStyle = it.c;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = it.c;
    ctx.beginPath();
    ctx.arc(x + 147, 142, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 26px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(it.num, x + 147, 151);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 21px Inter, Arial, sans-serif';
    ctx.fillText(it.t, x + 147, 206);

    ctx.fillStyle = '#475569';
    ctx.font = '500 16px Inter, Arial, sans-serif';
    drawWrappedText(ctx, it.d, x + 147, 238, 250, 22);

    if (i < items.length - 1) {
      drawArrow(ctx, x + 300, 200, x + 330, 200, '#64748B');
    }
  });

  return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height, format: 'PNG' };
}

function drawOfflineSecurityFlow(): LoadedImageAsset {
  const { canvas, ctx } = createBaseCanvas(1400, 420);
  ctx.fillStyle = '#0B4575';
  ctx.font = 'bold 27px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('KEAMANAN DATABASE, HAK AKSES & CADANGAN OFFLINE-FIRST', 42, 52);

  // Left Box: Offline-First
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 44, 88, 636, 290, 16);
  ctx.fill();
  ctx.strokeStyle = '#126AB2';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#EDF5FC';
  roundRect(ctx, 64, 108, 596, 48, 10);
  ctx.fill();
  ctx.fillStyle = '#0B4575';
  ctx.font = 'bold 20px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SISTEM SIMPAN LOKAL & AUTO-SYNC FIRESTORE', 362, 139);

  const flowNodes = [
    { x: 76, label: 'Transaksi Kasir\n(Saat Offline)', color: '#D97706' },
    { x: 274, label: 'Antrean Lokal\n(Aman di Browser)', color: '#126AB2' },
    { x: 472, label: 'Auto-Sync Cloud\n(Firestore)', color: '#059669' },
  ];
  flowNodes.forEach((n, idx) => {
    ctx.fillStyle = n.color;
    roundRect(ctx, n.x, 186, 174, 100, 14);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 16.5px Inter, Arial, sans-serif';
    const ls = n.label.split('\n');
    ctx.fillText(ls[0], n.x + 87, 228);
    ctx.font = '500 15px Inter, Arial, sans-serif';
    ctx.fillText(ls[1], n.x + 87, 254);
    if (idx < flowNodes.length - 1) {
      drawArrow(ctx, n.x + 178, 236, n.x + 196, 236, '#334155');
    }
  });
  ctx.fillStyle = '#475569';
  ctx.font = '500 15.5px Inter, Arial, sans-serif';
  drawWrappedText(
    ctx,
    'Data tetap tersimpan meski browser ditutup; ID tetap mencegah nota ganda saat sinkronisasi ulang.',
    362,
    328,
    560,
    22,
  );

  // Right Box: Security Layers
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 720, 88, 636, 290, 16);
  ctx.fill();
  ctx.strokeStyle = '#EC248C';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#FDF2F8';
  roundRect(ctx, 740, 108, 596, 48, 10);
  ctx.fill();
  ctx.fillStyle = '#9D174D';
  ctx.font = 'bold 20px Inter, Arial, sans-serif';
  ctx.fillText('3 LAPIS KEAMANAN DATA TOKO', 1038, 139);

  const layers = [
    { y: 178, b: 'Lapis 1', t: 'Hak Akses Karyawan (Role)', d: 'Kasir / Gudang / Admin hanya melihat menu yang diizinkan.', c: '#126AB2' },
    { y: 244, b: 'Lapis 2', t: 'Kode Hapus Owner (SHA-256)', d: 'Menu Reset & Restore terkunci kata kunci rahasia Pemilik.', c: '#EC248C' },
    { y: 310, b: 'Lapis 3', t: 'Ledger Keuangan Terkunci Permanen', d: 'Penjualan, pembelian, retur, mutasi stok & shift tidak bisa dihapus.', c: '#059669' },
  ];
  layers.forEach((l) => {
    ctx.fillStyle = l.c;
    roundRect(ctx, 744, l.y, 104, 48, 10);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 16px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(l.b, 796, l.y + 30);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 16.5px Inter, Arial, sans-serif';
    ctx.fillText(l.t, 864, l.y + 20);
    ctx.fillStyle = '#475569';
    ctx.font = '500 14.5px Inter, Arial, sans-serif';
    ctx.fillText(l.d, 864, l.y + 42);
  });

  return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height, format: 'PNG' };
}

async function drawReceiptAndInvoiceCombo(): Promise<LoadedImageAsset | null> {
  const [struk, faktur] = await Promise.all([
    loadImageAsset('/assets/aistudio/struk_rfd_0bcd5e3e.png'),
    loadImageAsset('/assets/aistudio/Faktur_Penjualan_RFD_7ab50d7c.png'),
  ]);
  if (!struk && !faktur) return null;

  const { canvas, ctx } = createBaseCanvas(1400, 560);
  ctx.fillStyle = '#0B4575';
  ctx.font = 'bold 26px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CONTOH HASIL CETAK RESMI — STRUK THERMAL & FAKTUR A4', 42, 48);

  const drawImgBox = (asset: LoadedImageAsset, x: number, y: number, w: number, h: number, label: string) => {
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.stroke();

    const img = new Image();
    return new Promise<void>((res) => {
      img.onload = () => {
        const pad = 16;
        const maxW = w - pad * 2;
        const maxH = h - pad * 2 - 28;
        const ratio = Math.min(maxW / img.width, maxH / img.height);
        const dw = img.width * ratio;
        const dh = img.height * ratio;
        ctx.drawImage(img, x + (w - dw) / 2, y + pad + (maxH - dh) / 2, dw, dh);

        ctx.fillStyle = '#475569';
        ctx.font = 'bold 16px Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, x + w / 2, y + h - 14);
        res();
      };
      img.onerror = () => res();
      img.src = asset.dataUrl;
    });
  };

  if (struk && faktur) {
    await drawImgBox(struk, 44, 72, 390, 460, 'Struk Thermal 58mm / 80mm');
    await drawImgBox(faktur, 462, 72, 894, 460, 'Faktur Penjualan A4 Formal');
  } else if (struk) {
    await drawImgBox(struk, 400, 72, 600, 460, 'Struk Thermal 58mm / 80mm');
  } else if (faktur) {
    await drawImgBox(faktur, 180, 72, 1040, 460, 'Faktur Penjualan A4 Formal');
  }

  return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height, format: 'PNG' };
}

export async function renderManualDiagram(key: ManualDiagramKey): Promise<LoadedImageAsset | null> {
  switch (key) {
    case 'workflow_overview':
      return drawWorkflowOverview();
    case 'pos_interface':
      return drawPosInterface();
    case 'multi_unit_flow':
      return drawMultiUnitFlow();
    case 'web_order_flow':
      return drawWebOrderFlow();
    case 'offline_security_flow':
      return drawOfflineSecurityFlow();
    case 'shelf_tag_real':
      return loadImageAsset('/assets/aistudio/image_6b33c914.png');
    case 'receipt_invoice_real':
      return drawReceiptAndInvoiceCombo();
    default:
      return null;
  }
}
