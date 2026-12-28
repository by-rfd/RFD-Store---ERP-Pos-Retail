import { useMemo } from 'react';

interface BarcodeSvgProps {
  value: string;
  height?: number;
  className?: string;
}

/**
 * Deterministic crisp SVG barcode renderer (no external CDN dependency).
 * Generates consistent guard bars and character bar patterns suitable for thermal/label print previews.
 */
export function BarcodeSvg({ value, height = 42, className = '' }: BarcodeSvgProps) {
  const clean = (value || '00000000').trim();

  const { bars, totalWidth } = useMemo(() => {
    const pattern: { x: number; w: number }[] = [];
    let x = 0;

    // Start guard
    [2, 1, 1, 2].forEach((w, i) => {
      if (i % 2 === 0) pattern.push({ x, w });
      x += w;
    });
    x += 1;

    for (let c = 0; c < clean.length; c++) {
      const code = clean.charCodeAt(c);
      for (let b = 0; b < 4; b++) {
        const barW = ((code >> b) & 1) ? 2 : 1;
        const spaceW = ((code >> (b + 2)) & 1) ? 2 : 1;
        pattern.push({ x, w: barW });
        x += barW + spaceW;
      }
    }

    // Stop guard
    [2, 1, 2].forEach((w, i) => {
      if (i % 2 === 0) pattern.push({ x, w });
      x += w;
    });

    return { bars: pattern, totalWidth: Math.max(x, 40) };
  }, [clean]);

  return (
    <div className={`inline-flex flex-col items-center ${className}`}>
      <svg
        viewBox={`0 0 ${totalWidth} ${height}`}
        className="w-full max-w-[180px]"
        style={{ height }}
        role="img"
        aria-label={`Barcode ${clean}`}
      >
        {bars.map((b, i) => (
          <rect key={i} x={b.x} y={0} width={b.w} height={height} fill="#0F172A" />
        ))}
      </svg>
      <span className="font-mono text-[10px] tracking-[0.16em] text-slate-800 mt-0.5 tabular-nums">
        {clean}
      </span>
    </div>
  );
}
