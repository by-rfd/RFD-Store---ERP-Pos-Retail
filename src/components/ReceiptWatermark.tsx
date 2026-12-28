import { useEffect, useState } from 'react';
import { useStoreLogo } from '../lib/StoreLogoContext';

const tileCache = new Map<string, { dataUrl: string; cssW: number; cssH: number }>();

function buildSeamlessWatermarkTile(
  src: string,
  opacity = 0.085,
): Promise<{ dataUrl: string; cssW: number; cssH: number } | null> {
  const cacheKey = `${src}|${opacity}`;
  const cached = tileCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const natW = Math.max(1, img.naturalWidth || img.width);
        const natH = Math.max(1, img.naturalHeight || img.height);

        // Convert logo to crisp grayscale transparent canvas (cross-browser, no ctx.filter dependency)
        const maxDrawH = 26; // 2x retina -> 13px tall on receipt
        const maxDrawW = 96; // 2x retina -> 48px wide on receipt
        const scale = Math.min(maxDrawW / natW, maxDrawH / natH);
        const drawW = Math.max(10, Math.round(natW * scale));
        const drawH = Math.max(6, Math.round(natH * scale));

        const logoCanvas = document.createElement('canvas');
        logoCanvas.width = drawW;
        logoCanvas.height = drawH;
        const lctx = logoCanvas.getContext('2d');
        if (!lctx) {
          resolve(null);
          return;
        }
        lctx.drawImage(img, 0, 0, drawW, drawH);
        try {
          const imgData = lctx.getImageData(0, 0, drawW, drawH);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            const lum = Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
            d[i] = lum;
            d[i + 1] = lum;
            d[i + 2] = lum;
          }
          lctx.putImageData(imgData, 0, 0);
        } catch {
          // If tainted cross-origin image blocks getImageData, proceed without pixel pass
        }

        const angleDeg = -28;
        const angleRad = (angleDeg * Math.PI) / 180;
        const absCos = Math.abs(Math.cos(angleRad));
        const absSin = Math.abs(Math.sin(angleRad));
        const rotW = drawW * absCos + drawH * absSin;
        const rotH = drawW * absSin + drawH * absCos;

        // Compute brick tile size so center + 4 corners never overlap and repeat seamlessly
        const tileW = Math.round(Math.max(rotW * 1.48, 132));
        const tileH = Math.round(Math.max(rotH * 1.42, 86));

        const tileCanvas = document.createElement('canvas');
        tileCanvas.width = tileW;
        tileCanvas.height = tileH;
        const tctx = tileCanvas.getContext('2d');
        if (!tctx) {
          resolve(null);
          return;
        }

        tctx.clearRect(0, 0, tileW, tileH);
        tctx.globalAlpha = opacity;

        const placements: Array<[number, number]> = [
          [tileW / 2, tileH / 2],
          [0, 0],
          [tileW, 0],
          [0, tileH],
          [tileW, tileH],
        ];

        for (const [cx, cy] of placements) {
          tctx.save();
          tctx.translate(cx, cy);
          tctx.rotate(angleRad);
          tctx.drawImage(logoCanvas, -drawW / 2, -drawH / 2, drawW, drawH);
          tctx.restore();
        }

        const result = {
          dataUrl: tileCanvas.toDataURL('image/png'),
          cssW: tileW / 2,
          cssH: tileH / 2,
        };
        tileCache.set(cacheKey, result);
        resolve(result);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Seamless infinite diagonal tiled watermark using the active store logo.
 * Uses a canvas-generated staggered brick PNG tile repeated via CSS background-repeat
 * so 100% of the receipt (all corners, edges, and tall multi-item receipts) stays
 * evenly covered with zero empty patches in screen preview, browser print, and PDF export.
 */
export function ReceiptWatermark({
  logoSrc,
  opacity = 0.085,
}: {
  logoSrc?: string;
  opacity?: number;
}) {
  const storeLogo = useStoreLogo();
  const src = logoSrc || storeLogo;
  const cacheKey = `${src}|${opacity}`;
  const [tile, setTile] = useState<{ dataUrl: string; cssW: number; cssH: number } | null>(
    () => tileCache.get(cacheKey) || null,
  );

  useEffect(() => {
    let active = true;
    const hit = tileCache.get(cacheKey);
    if (hit) {
      setTile(hit);
      return undefined;
    }
    void buildSeamlessWatermarkTile(src, opacity).then((built) => {
      if (active && built) setTile(built);
    });
    return () => {
      active = false;
    };
  }, [cacheKey, opacity, src]);

  return (
    <div
      aria-hidden="true"
      className="rfd-receipt-watermark pointer-events-none select-none absolute inset-0 w-full h-full z-0"
      style={
        tile
          ? {
              backgroundImage: `url("${tile.dataUrl}")`,
              backgroundRepeat: 'repeat',
              backgroundSize: `${tile.cssW}px ${tile.cssH}px`,
              backgroundPosition: '0 0',
              WebkitPrintColorAdjust: 'exact',
              printColorAdjust: 'exact',
            }
          : undefined
      }
    />
  );
}
