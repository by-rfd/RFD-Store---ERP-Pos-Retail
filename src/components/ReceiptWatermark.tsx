import { useStoreLogo } from '../lib/StoreLogoContext';

/**
 * Repeating diagonal tiled watermark using the active store logo,
 * styled subtly across the receipt background like digital bank receipts.
 */
export function ReceiptWatermark({
  logoSrc,
}: {
  logoSrc?: string;
}) {
  const storeLogo = useStoreLogo();
  const src = logoSrc || storeLogo;
  const cells = Array.from({ length: 72 });
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-0"
    >
      <div
        className="w-[190%] h-[190%] -left-[45%] -top-[45%] relative grid grid-cols-6 gap-x-3 gap-y-5 content-center items-center justify-items-center -rotate-[28deg]"
      >
        {cells.map((_, idx) => (
          <img
            key={idx}
            src={src}
            alt=""
            className="h-3.5 w-auto object-contain grayscale opacity-[0.075] print:opacity-[0.08]"
          />
        ))}
      </div>
    </div>
  );
}
