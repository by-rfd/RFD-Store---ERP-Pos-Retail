import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dns from 'node:dns/promises';
import net from 'node:net';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const low = ip.toLowerCase();
    return (
      low === '::1' ||
      low === '::' ||
      low.startsWith('fc') ||
      low.startsWith('fd') ||
      low.startsWith('fe80') ||
      low.startsWith('::ffff:127.') ||
      low.startsWith('::ffff:10.') ||
      low.startsWith('::ffff:192.168.')
    );
  }
  return true;
}

async function assertSafeHttpsUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS URLs are allowed');
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Blocked host');
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error('Blocked IP');
    return parsed;
  }
  const addrs = await dns.lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) {
    throw new Error('Blocked resolved IP');
  }
  return parsed;
}

async function fetchWithTimeout(url: string, timeoutMs: number, accept: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const safeUrl = await assertSafeHttpsUrl(url);
    return await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: accept,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function decodeHtmlAttr(val: string): string {
  return val
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function extractImageUrlsFromHtml(html: string, baseUrl: string): string[] {
  const found: string[] = [];
  const pushUrl = (raw?: string) => {
    if (!raw) return;
    const cleaned = decodeHtmlAttr(raw);
    if (!cleaned || cleaned.startsWith('data:') || cleaned.endsWith('.svg')) return;
    try {
      const resolved = new URL(cleaned, baseUrl).toString();
      if (resolved.startsWith('https://') && !found.includes(resolved)) {
        found.push(resolved);
      }
    } catch {
      // ignore invalid url
    }
  };

  // og:image / twitter:image meta tags
  const metaPatterns = [
    /<meta[^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["'][^>]+content=["']([^"']+)["']/gi,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image(?::src)?)["']/gi,
  ];
  for (const re of metaPatterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) pushUrl(m[1]);
  }

  // JSON-LD Product image
  const ldJsonRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let scriptMatch: RegExpExecArray | null;
  while ((scriptMatch = ldJsonRe.exec(html)) !== null) {
    try {
      const obj = JSON.parse(scriptMatch[1]);
      const visit = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) {
          node.forEach(visit);
          return;
        }
        const rec = node as Record<string, unknown>;
        if (rec.image) {
          if (typeof rec.image === 'string') pushUrl(rec.image);
          else if (Array.isArray(rec.image)) rec.image.forEach((x) => typeof x === 'string' && pushUrl(x));
          else if (typeof rec.image === 'object' && rec.image && typeof (rec.image as { url?: unknown }).url === 'string') {
            pushUrl((rec.image as { url: string }).url);
          }
        }
        if (rec['@graph']) visit(rec['@graph']);
      };
      visit(obj);
    } catch {
      // ignore malformed ld+json
    }
  }

  return found.filter((u) => !/logo|icon|favicon|avatar|banner-default|placeholder/i.test(u)).slice(0, 6);
}

async function downloadImageAsDataUrl(imageUrl: string): Promise<{ dataUrl: string; mimeType: string } | null> {
  try {
    const res = await fetchWithTimeout(imageUrl, 6500, 'image/webp,image/jpeg,image/png,image/*;q=0.8');
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
    if (!ct.startsWith('image/') || ct === 'image/svg+xml' || ct === 'image/x-icon') return null;

    const ab = await res.arrayBuffer();
    if (ab.byteLength < 3500 || ab.byteLength > 4_500_000) return null; // skip tiny icons/tracking pixels and huge blobs
    const b64 = Buffer.from(ab).toString('base64');
    return {
      mimeType: ct,
      dataUrl: `data:${ct};base64,${b64}`,
    };
  } catch {
    return null;
  }
}

async function tryCandidateUrl(
  url: string,
  title?: string,
): Promise<{ dataUrl: string; sourceUrl: string; sourceTitle?: string } | null> {
  // First check if URL itself is a direct image
  if (/\.(?:jpg|jpeg|png|webp)(?:[?#]|$)/i.test(url)) {
    const direct = await downloadImageAsDataUrl(url);
    if (direct) return { dataUrl: direct.dataUrl, sourceUrl: url, sourceTitle: title };
  }

  // Otherwise fetch HTML and extract og:image / JSON-LD product image
  try {
    const res = await fetchWithTimeout(url, 6500, 'text/html,application/xhtml+xml,image/*;q=0.7');
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.startsWith('image/') && !ct.includes('svg')) {
      const ab = await res.arrayBuffer();
      if (ab.byteLength >= 3500 && ab.byteLength <= 4_500_000) {
        const mime = ct.split(';')[0].trim();
        return {
          dataUrl: `data:${mime};base64,${Buffer.from(ab).toString('base64')}`,
          sourceUrl: url,
          sourceTitle: title,
        };
      }
      return null;
    }
    if (!ct.includes('text/html') && !ct.includes('xhtml')) return null;

    const html = (await res.text()).slice(0, 260_000);
    const imgCandidates = extractImageUrlsFromHtml(html, res.url || url);
    for (const imgUrl of imgCandidates) {
      const img = await downloadImageAsDataUrl(imgUrl);
      if (img) {
        return { dataUrl: img.dataUrl, sourceUrl: res.url || url, sourceTitle: title };
      }
    }
  } catch {
    return null;
  }
  return null;
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.post('/api/ai/product-photo', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'GEMINI_API_KEY belum terpasang di server. Silakan cek pengaturan Secrets aplikasi.',
      });
      return;
    }

    const body = (req.body || {}) as {
      productName?: unknown;
      sku?: unknown;
      barcode?: unknown;
      categoryName?: unknown;
    };
    const productName = typeof body.productName === 'string' ? body.productName.trim().slice(0, 120) : '';
    const barcode = typeof body.barcode === 'string' ? body.barcode.trim().slice(0, 40) : '';
    const categoryName = typeof body.categoryName === 'string' ? body.categoryName.trim().slice(0, 60) : '';

    if (!productName) {
      res.status(400).json({ error: 'Nama produk wajib diisi.' });
      return;
    }

    const searchQuery = [
      `Cari halaman produk atau gambar kemasan resmi untuk produk retail Indonesia: "${productName}"`,
      barcode && /^\d{8,14}$/.test(barcode) ? `(barcode ${barcode})` : '',
      categoryName ? `kategori ${categoryName}` : '',
      'Prioritaskan halaman produk dari supermarket/e-commerce Indonesia (seperti KlikIndomaret, Alfagift, Blibli, Tokopedia, Shopee, Lazada, Halodoc, atau situs resmi merek) yang menampilkan foto produk asli jelas.',
      'Tuliskan daftar singkat URL halaman produk dan URL gambar langsung yang ditemukan.',
    ]
      .filter(Boolean)
      .join(' ');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: searchQuery,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const candidates: Array<{ url: string; title?: string }> = [];
    const seen = new Set<string>();
    const addCandidate = (url?: string, title?: string) => {
      if (!url || !url.startsWith('https://')) return;
      if (seen.has(url)) return;
      seen.add(url);
      candidates.push({ url, title });
    };

    // 1. Extract grounded web citation URLs from interaction steps
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url) {
                addCandidate(ann.url, ann.title);
              }
            }
          }
        }
      }
    }

    // 2. Also extract any direct https:// image or product links in output_text
    const text = interaction.output_text || '';
    const urlMatches = text.match(/https:\/\/[^\s)"'<>]+/g) || [];
    for (const u of urlMatches) {
      const clean = u.replace(/[.,;:\]]+$/, '');
      if (/\.(?:jpg|jpeg|png|webp)(?:[?#]|$)/i.test(clean)) {
        addCandidate(clean, productName);
      }
    }
    for (const u of urlMatches) {
      const clean = u.replace(/[.,;:\]]+$/, '');
      addCandidate(clean, productName);
    }

    // Prioritize direct image URLs first, then known Indonesian retail/FMCG pages
    candidates.sort((a, b) => {
      const score = (u: string) => {
        if (/\.(?:jpg|jpeg|png|webp)(?:[?#]|$)/i.test(u)) return 10;
        if (/klikindomaret|alfagift|blibli|tokopedia|mondelez|indofood|unilever|wings|nestle|danone|halodoc|watsons|guardian|farmersmarket|superindo/i.test(u))
          return 6;
        return 2;
      };
      return score(b.url) - score(a.url);
    });

    const maxAttempts = Math.min(candidates.length, 10);
    for (let i = 0; i < maxAttempts; i += 1) {
      const c = candidates[i];
      const hit = await tryCandidateUrl(c.url, c.title);
      if (hit) {
        res.json({
          ok: true,
          imageDataUrl: hit.dataUrl,
          sourceUrl: hit.sourceUrl,
          sourceTitle: hit.sourceTitle || productName,
        });
        return;
      }
    }

    res.status(404).json({
      error: `Foto yang bisa diunduh otomatis untuk "${productName}" belum ditemukan. Coba ubah nama produk lebih spesifik atau upload manual.`,
      searchedCount: candidates.length,
    });
  } catch (err) {
    console.error('[api/ai/product-photo] error:', err);
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan saat mencari foto produk dengan AI.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      const idx = path.join(distPath, 'index.html');
      if (fs.existsSync(idx)) {
        res.sendFile(idx);
      } else {
        res.status(404).send('Build belum tersedia.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server berjalan di http://0.0.0.0:${PORT}`);
  });
}

void startServer();
