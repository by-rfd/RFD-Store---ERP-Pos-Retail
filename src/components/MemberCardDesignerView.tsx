import {
  Check,
  Download,
  ImagePlus,
  Loader2,
  Printer,
  QrCode,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import html2canvas from 'html2canvas-pro';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { printElement } from '../lib/printUtils';
import { useStoreLogo } from '../lib/StoreLogoContext';
import type { Customer, ModuleKey, ModuleRecord, StoreProfile } from '../types';
import { BarcodeSvg } from './BarcodeSvg';

const LS_CUSTOM_BG_FRONT_KEY = 'rfd_member_card_custom_bg_v1';
const LS_CUSTOM_BG_BACK_KEY = 'rfd_member_card_custom_bg_back_v1';
const LS_CUSTOM_LOGO_KEY = 'rfd_member_card_custom_logo_v1';
const DEFAULT_WHITE_LOGO_URL = '/assets/rfd_store_white_tp.png';

/** Samples average perceived luminance (0..255) of an image data URL to choose dark vs light logo/text automatically. */
function measureImageIsLight(dataUrl: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = 32;
        const h = 20;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(false);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);
        let sum = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          sum += 0.299 * r + 0.587 * g + 0.114 * b;
          count += 1;
        }
        resolve(count > 0 ? sum / count >= 155 : false);
      } catch {
        resolve(false);
      }
    };
    img.onerror = () => resolve(false);
    img.src = dataUrl;
  });
}

function compressCardBgFile(file: File, maxDim = 1100, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal memproses gambar.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

type CodeMode = 'barcode' | 'qr' | 'none';

export type CardThemeId =
  | 'dark'
  | 'blue'
  | 'gold'
  | 'white'
  | 'green'
  | 'purple'
  | 'red'
  | 'cyan'
  | 'custom';

interface CardThemeDef {
  id: CardThemeId;
  name: string;
  baseBg: string;
  defaultAccent: string;
  textPrimary: string;
  textMuted: string;
  magStripeBg: string;
  isLight?: boolean;
  chipTone: 'gold' | 'silver';
}

const CARD_THEMES: CardThemeDef[] = [
  {
    id: 'dark',
    name: 'Elegan Gelap',
    baseBg: 'linear-gradient(135deg, #0B1120 0%, #1E293B 55%, #0F172A 100%)',
    defaultAccent: '#F59E0B',
    textPrimary: '#FFFFFF',
    textMuted: 'rgba(226,232,240,0.78)',
    magStripeBg: '#09090B',
    chipTone: 'gold',
  },
  {
    id: 'blue',
    name: 'Biru Korporat',
    baseBg: 'linear-gradient(135deg, #0F2A5E 0%, #0E5590 52%, #1E3A8A 100%)',
    defaultAccent: '#38BDF8',
    textPrimary: '#FFFFFF',
    textMuted: 'rgba(219,234,254,0.85)',
    magStripeBg: '#0F172A',
    chipTone: 'gold',
  },
  {
    id: 'gold',
    name: 'Emas Premium',
    baseBg: 'linear-gradient(135deg, #78350F 0%, #B45309 42%, #D97706 72%, #92400E 100%)',
    defaultAccent: '#FDE68A',
    textPrimary: '#FFFFFF',
    textMuted: 'rgba(254,243,199,0.88)',
    magStripeBg: '#271408',
    chipTone: 'gold',
  },
  {
    id: 'white',
    name: 'Minimalis Putih',
    baseBg: 'linear-gradient(135deg, #FFFFFF 0%, #F8FAFC 60%, #EDF5FC 100%)',
    defaultAccent: '#126AB2',
    textPrimary: '#0F172A',
    textMuted: '#475569',
    magStripeBg: '#1E293B',
    isLight: true,
    chipTone: 'silver',
  },
  {
    id: 'green',
    name: 'Hijau Segar',
    baseBg: 'linear-gradient(135deg, #064E3B 0%, #047857 52%, #0D9488 100%)',
    defaultAccent: '#6EE7B7',
    textPrimary: '#FFFFFF',
    textMuted: 'rgba(209,250,229,0.86)',
    magStripeBg: '#022C22',
    chipTone: 'gold',
  },
  {
    id: 'purple',
    name: 'Ungu Senja',
    baseBg: 'linear-gradient(135deg, #2E1065 0%, #6D28D9 48%, #BE185D 100%)',
    defaultAccent: '#F9A8D4',
    textPrimary: '#FFFFFF',
    textMuted: 'rgba(243,232,255,0.86)',
    magStripeBg: '#1E1B4B',
    chipTone: 'silver',
  },
  {
    id: 'red',
    name: 'Merah Berani',
    baseBg: 'linear-gradient(135deg, #450A0A 0%, #B91C1C 52%, #E11D48 100%)',
    defaultAccent: '#FDBA74',
    textPrimary: '#FFFFFF',
    textMuted: 'rgba(255,228,230,0.86)',
    magStripeBg: '#1F0505',
    chipTone: 'gold',
  },
  {
    id: 'cyan',
    name: 'Biru Laut',
    baseBg: 'linear-gradient(135deg, #083344 0%, #0284C7 55%, #06B6D4 100%)',
    defaultAccent: '#A5F3FC',
    textPrimary: '#FFFFFF',
    textMuted: 'rgba(207,250,254,0.88)',
    magStripeBg: '#082F49',
    chipTone: 'silver',
  },
  {
    id: 'custom',
    name: 'Gambar Sendiri',
    baseBg: 'linear-gradient(135deg, #1E293B 0%, #334155 100%)',
    defaultAccent: '#38BDF8',
    textPrimary: '#FFFFFF',
    textMuted: 'rgba(241,245,249,0.86)',
    magStripeBg: '#0F172A',
    chipTone: 'gold',
  },
];

const ACCENT_SWATCHES = ['#126AB2', '#F59E0B', '#10B981', '#EC4899', '#EF4444', '#8B5CF6', '#06B6D4', '#0F172A'];

interface MemberCardDesignState {
  themeId: CardThemeId;
  useThemeAccent: boolean;
  customAccent: string;
  codeMode: CodeMode;
  showPhone: boolean;
  showTier: boolean;
  showBack: boolean;
  cardTitle: string;
  termsText: string;
  websiteText: string;
  logoTone: 'auto' | 'light' | 'dark';
}

const DEFAULT_DESIGN: MemberCardDesignState = {
  themeId: 'dark',
  useThemeAccent: true,
  customAccent: '#F59E0B',
  codeMode: 'qr',
  showPhone: true,
  showTier: true,
  showBack: true,
  cardTitle: 'MEMBER CARD',
  termsText: 'Kartu ini adalah milik resmi toko. Tunjukkan saat bertransaksi di kasir untuk promo khusus member.',
  websiteText: 'www.rfdofficial.my.id',
  logoTone: 'auto',
};

/* Realistic metallic EMV Chip SVG */
function EmvChipSvg({ tone = 'gold', size = 34 }: { tone?: 'gold' | 'silver'; size?: number }) {
  const uid = useId().replace(/:/g, '');
  const gradId = tone === 'gold' ? `chipGold-${uid}` : `chipSilver-${uid}`;
  const stroke = tone === 'gold' ? '#78350F' : '#475569';
  return (
    <svg width={size} height={Math.round(size * 0.74)} viewBox="0 0 44 32" className="shrink-0 drop-shadow-xs">
      <defs>
        {tone === 'gold' ? (
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="38%" stopColor="#F59E0B" />
            <stop offset="70%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#FDE68A" />
          </linearGradient>
        ) : (
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="40%" stopColor="#CBD5E1" />
            <stop offset="75%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#E2E8F0" />
          </linearGradient>
        )}
      </defs>
      <rect x="1" y="1" width="42" height="30" rx="5" fill={`url(#${gradId})`} stroke={stroke} strokeWidth="1" />
      <path d="M1 11 H14 M30 11 H43 M1 21 H14 M30 21 H43 M14 1 V31 M30 1 V31 M14 16 H30" stroke={stroke} strokeWidth="0.9" fill="none" opacity="0.72" />
      <rect x="16.5" y="10.5" width="11" height="11" rx="2.5" stroke={stroke} strokeWidth="0.9" fill="none" opacity="0.72" />
    </svg>
  );
}

/* Contactless NFC wave icon */
function NfcWaveSvg({ color = 'rgba(255,255,255,0.75)', size = 18 }: { color?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round">
      <path d="M6.5 9.5a4.5 4.5 0 0 1 0 5" />
      <path d="M10 7a8 8 0 0 1 0 10" />
      <path d="M13.5 4.5a11.5 11.5 0 0 1 0 15" />
    </svg>
  );
}

/* Rich geometric SVG artwork overlay unique to each of the 9 themes */
function CardPatternOverlay({ themeId, accent }: { themeId: CardThemeId; accent: string }) {
  const uid = useId().replace(/:/g, '');
  const dotId = `rfdDots-${uid}`;
  if (themeId === 'dark') {
    return (
      <svg viewBox="0 0 340 214" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
        {/* Diagonal luxury mesh lines + glowing concentric gold arcs */}
        <circle cx="290" cy="40" r="120" fill="none" stroke={accent} strokeWidth="1.2" opacity="0.24" />
        <circle cx="290" cy="40" r="88" fill="none" stroke={accent} strokeWidth="0.8" opacity="0.18" />
        <circle cx="290" cy="40" r="56" fill={accent} opacity="0.10" />
        <path d="M-20 190 L180 -10 M20 220 L230 -10 M70 220 L280 -10 M120 220 L330 -10 M170 220 L360 10" stroke="#FFFFFF" strokeWidth="0.7" opacity="0.06" />
        <path d="M0 162 Q130 112 245 170 T360 128 L360 220 L0 220 Z" fill={accent} opacity="0.14" />
        <path d="M0 185 Q140 135 280 195 L360 165 L360 220 L0 220 Z" fill={accent} opacity="0.22" />
      </svg>
    );
  }
  if (themeId === 'blue') {
    return (
      <svg viewBox="0 0 340 214" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
        {/* Corporate geometric chevrons & sharp faceted polygons */}
        <polygon points="195,0 340,0 340,145 255,95" fill="#FFFFFF" opacity="0.07" />
        <polygon points="240,0 340,0 340,90" fill={accent} opacity="0.18" />
        <polygon points="145,214 340,85 340,214" fill="#0F172A" opacity="0.28" />
        <path d="M210 214 L340 125 M175 214 L340 100" stroke={accent} strokeWidth="2.5" opacity="0.45" />
        <path d="M0 0 L130 0 L70 214 L0 214 Z" fill="#FFFFFF" opacity="0.04" />
        <rect x="0" y="0" width="340" height="4" fill={accent} opacity="0.85" />
      </svg>
    );
  }
  if (themeId === 'gold') {
    return (
      <svg viewBox="0 0 340 214" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
        {/* Luxury guilloche interwoven wave curves */}
        {[0, 14, 28, 42, 56].map((offset) => (
          <path
            key={offset}
            d={`M-10 ${120 + offset} Q85 ${55 + offset} 175 ${125 + offset} T360 ${95 + offset}`}
            fill="none"
            stroke={accent}
            strokeWidth="1.1"
            opacity={0.14 + offset * 0.002}
          />
        ))}
        <circle cx="305" cy="175" r="78" fill="#FEF08A" opacity="0.10" />
        <path d="M0 0 L340 0 L340 16 Q170 42 0 10 Z" fill="#FFFFFF" opacity="0.10" />
        <rect x="10" y="10" width="320" height="194" rx="11" fill="none" stroke={accent} strokeWidth="0.9" opacity="0.35" />
      </svg>
    );
  }
  if (themeId === 'white') {
    return (
      <svg viewBox="0 0 340 214" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
        {/* Crisp minimalist dot grid + crisp accent side & corner geometry */}
        <defs>
          <pattern id={dotId} width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1" fill="#CBD5E1" opacity="0.6" />
          </pattern>
        </defs>
        <rect x="190" y="0" width="150" height="214" fill={`url(#${dotId})`} />
        <rect x="0" y="0" width="8" height="214" fill={accent} />
        <polygon points="245,0 340,0 340,86" fill={accent} opacity="0.14" />
        <path d="M220 214 Q275 160 340 172 L340 214 Z" fill={accent} opacity="0.18" />
        <path d="M0 198 H340" stroke={accent} strokeWidth="1.5" opacity="0.22" />
      </svg>
    );
  }
  if (themeId === 'green') {
    return (
      <svg viewBox="0 0 340 214" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
        {/* Organic layered botanical waves */}
        <path d="M0 130 C95 75 185 185 340 90 L340 214 L0 214 Z" fill={accent} opacity="0.14" />
        <path d="M0 158 C110 110 215 198 340 128 L340 214 L0 214 Z" fill="#FFFFFF" opacity="0.09" />
        <path d="M0 184 C120 150 240 205 340 162 L340 214 L0 214 Z" fill="#022C22" opacity="0.25" />
        <circle cx="290" cy="48" r="52" fill={accent} opacity="0.14" />
        <circle cx="290" cy="48" r="32" fill="none" stroke="#FFFFFF" strokeWidth="1" opacity="0.2" />
      </svg>
    );
  }
  if (themeId === 'purple') {
    return (
      <svg viewBox="0 0 340 214" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
        {/* Translucent angled sunset ribbons */}
        <path d="M-20 155 L270 -20 L330 -20 L-20 195 Z" fill="#FFFFFF" opacity="0.09" />
        <path d="M60 220 L360 35 L360 90 L130 220 Z" fill={accent} opacity="0.22" />
        <path d="M185 220 L360 110 L360 220 Z" fill="#1E1B4B" opacity="0.30" />
        <circle cx="62" cy="36" r="64" fill={accent} opacity="0.12" />
        <circle cx="295" cy="52" r="24" fill="#FFFFFF" opacity="0.12" />
      </svg>
    );
  }
  if (themeId === 'red') {
    return (
      <svg viewBox="0 0 340 214" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
        {/* Angular kinetic speed stripes */}
        <polygon points="150,0 195,0 115,214 70,214" fill="#FFFFFF" opacity="0.07" />
        <polygon points="210,0 240,0 160,214 130,214" fill={accent} opacity="0.18" />
        <polygon points="255,0 340,0 340,214 185,214" fill="#450A0A" opacity="0.32" />
        <path d="M265 0 L195 214" stroke={accent} strokeWidth="2.5" opacity="0.55" />
        <path d="M282 0 L212 214" stroke="#FFFFFF" strokeWidth="1" opacity="0.25" />
      </svg>
    );
  }
  if (themeId === 'cyan') {
    return (
      <svg viewBox="0 0 340 214" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
        {/* Smooth layered ocean waves + bubble highlights */}
        <path d="M0 115 Q85 82 170 118 T340 105 L340 214 L0 214 Z" fill="#FFFFFF" opacity="0.09" />
        <path d="M0 144 Q90 110 185 148 T340 132 L340 214 L0 214 Z" fill={accent} opacity="0.20" />
        <path d="M0 172 Q95 145 190 176 T340 160 L340 214 L0 214 Z" fill="#083344" opacity="0.32" />
        <circle cx="288" cy="46" r="42" fill="#FFFFFF" opacity="0.09" />
        <circle cx="242" cy="70" r="14" fill={accent} opacity="0.22" />
        <circle cx="312" cy="86" r="8" fill="#FFFFFF" opacity="0.22" />
      </svg>
    );
  }
  // Custom uploaded background theme gets a crisp readability vignette
  return (
    <div
      className="absolute inset-0 pointer-events-none"
      style={{ background: 'linear-gradient(135deg, rgba(15,23,42,0.58) 0%, rgba(15,23,42,0.22) 55%, rgba(15,23,42,0.62) 100%)' }}
    />
  );
}

/* Front Card Renderer (shared between Live Preview, Theme Thumbnails, PNG Export & Print Sheet) */
function MemberCardFront({
  customer,
  store,
  design,
  customBg,
  customBgIsLight = false,
  customLogo,
  accent,
  theme,
  compact = false,
}: {
  customer: { name: string; code: string; phone?: string; memberType?: string; points?: number };
  store: StoreProfile;
  design: MemberCardDesignState;
  customBg: string;
  customBgIsLight?: boolean;
  customLogo: string;
  accent: string;
  theme: CardThemeDef;
  compact?: boolean;
}) {
  const defaultLogo = useStoreLogo();
  const hasCustomBg = theme.id === 'custom' && Boolean(customBg);
  const surfaceIsLight = hasCustomBg ? customBgIsLight : Boolean(theme.isLight);
  const useLightTextOnDark = !surfaceIsLight;
  const resolvedTextPrimary = hasCustomBg ? (surfaceIsLight ? '#0F172A' : '#FFFFFF') : theme.textPrimary;
  const resolvedTextMuted = hasCustomBg ? (surfaceIsLight ? '#334155' : 'rgba(226,232,240,0.88)') : theme.textMuted;

  // Transparent logo with zero background box — automatically swaps white/colored based on background brightness
  const wantsLightLogo =
    design.logoTone === 'light' ? true : design.logoTone === 'dark' ? false : useLightTextOnDark;
  const logoSrc = customLogo || (wantsLightLogo ? DEFAULT_WHITE_LOGO_URL : defaultLogo);

  const bgStyle: React.CSSProperties = hasCustomBg
    ? {
        backgroundImage: `url(${customBg})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : { background: theme.baseBg };

  return (
    <div
      className={`relative overflow-hidden select-none flex flex-col justify-between ${
        compact ? 'rounded-lg p-2.5 w-full aspect-[1.586/1]' : 'rounded-2xl p-5 w-full aspect-[1.586/1] shadow-lg'
      } ${surfaceIsLight ? 'border border-slate-300' : 'border border-white/10'}`}
      style={{ ...bgStyle, color: resolvedTextPrimary }}
    >
      {hasCustomBg ? (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: surfaceIsLight
              ? 'linear-gradient(135deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.12) 55%, rgba(255,255,255,0.42) 100%)'
              : 'linear-gradient(135deg, rgba(15,23,42,0.52) 0%, rgba(15,23,42,0.18) 55%, rgba(15,23,42,0.58) 100%)',
          }}
        />
      ) : (
        <CardPatternOverlay themeId={theme.id} accent={accent} />
      )}

      {/* Subtle top-left glossy sheen */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'linear-gradient(125deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 40%)' }}
      />

      {/* Top row: Transparent Logo (no background box) + Store + Card title */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={logoSrc}
            alt={store.name}
            crossOrigin="anonymous"
            className={`${compact ? 'h-4 max-w-[54px]' : 'h-7 max-w-[92px]'} w-auto object-contain shrink-0 block`}
          />
          {!compact && (
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold tracking-tight leading-none truncate">{store.name}</div>
              <div className="text-[8.5px] uppercase tracking-[0.22em] font-semibold mt-0.5" style={{ color: accent }}>
                {design.cardTitle || 'MEMBER CARD'}
              </div>
            </div>
          )}
        </div>
        {design.showTier && !compact && (
          <span
            className="px-2 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-wider shrink-0"
            style={{
              backgroundColor: surfaceIsLight ? accent : 'rgba(255,255,255,0.16)',
              color: surfaceIsLight ? '#FFFFFF' : accent,
              border: `1px solid ${surfaceIsLight ? 'transparent' : 'rgba(255,255,255,0.22)'}`,
            }}
          >
            {customer.memberType || 'UMUM'}
          </span>
        )}
      </div>

      {/* Middle row: EMV Chip + Contactless NFC */}
      <div className={`relative z-10 flex items-center ${compact ? 'gap-1' : 'gap-2'}`}>
        <EmvChipSvg tone={surfaceIsLight ? 'silver' : theme.chipTone} size={compact ? 18 : 34} />
        {!compact && <NfcWaveSvg color={surfaceIsLight ? 'rgba(15,23,42,0.55)' : 'rgba(255,255,255,0.75)'} size={18} />}
      </div>

      {/* Bottom row: Member Code + Name + Phone (Points removed as requested) */}
      <div className="relative z-10 flex items-end justify-between gap-2">
        <div className="min-w-0">
          {!compact && (
            <div className="font-mono text-[10.5px] font-semibold tracking-[0.18em] leading-none" style={{ color: accent }}>
              {customer.code || 'MBR-0001'}
            </div>
          )}
          <div className={`${compact ? 'text-[8.5px]' : 'text-[15px] mt-1'} font-extrabold uppercase tracking-wide truncate leading-tight`}>
            {customer.name}
          </div>
          {!compact && design.showPhone && customer.phone && (
            <div className="text-[9.5px] font-medium mt-0.5 tabular-nums" style={{ color: resolvedTextMuted }}>
              {customer.phone}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* Back Card Renderer */
function MemberCardBack({
  customer,
  store,
  design,
  accent,
  theme,
  customLogo,
  customBgBack = '',
  customBgBackIsLight = true,
}: {
  customer: { name: string; code: string; phone?: string };
  store: StoreProfile;
  design: MemberCardDesignState;
  accent: string;
  theme: CardThemeDef;
  customLogo: string;
  customBgBack?: string;
  customBgBackIsLight?: boolean;
}) {
  const defaultLogo = useStoreLogo();
  const hasBackBg = Boolean(customBgBack);
  const backIsLight = hasBackBg ? customBgBackIsLight : true;
  const wantsLightLogo =
    design.logoTone === 'light' ? true : design.logoTone === 'dark' ? false : !backIsLight;
  const logoSrc = customLogo || (wantsLightLogo ? DEFAULT_WHITE_LOGO_URL : defaultLogo);

  const securityDigits = useMemo(() => {
    let h = 0;
    const s = customer.code || '001';
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 900 + 100;
    return String(h);
  }, [customer.code]);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl w-full aspect-[1.586/1] border shadow-lg flex flex-col justify-between select-none ${
        backIsLight ? 'border-slate-300 text-slate-800 bg-white' : 'border-white/15 text-white bg-slate-900'
      }`}
      style={
        hasBackBg
          ? {
              backgroundImage: `url(${customBgBack})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : undefined
      }
    >
      {hasBackBg && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: backIsLight
              ? 'linear-gradient(180deg, rgba(255,255,255,0.68) 0%, rgba(255,255,255,0.52) 100%)'
              : 'linear-gradient(180deg, rgba(15,23,42,0.72) 0%, rgba(15,23,42,0.56) 100%)',
          }}
        />
      )}

      {/* Accent top stripe */}
      <div className="relative z-10 h-1.5 w-full shrink-0" style={{ backgroundColor: accent }} />

      {/* Magnetic Stripe */}
      <div className="relative z-10 w-full h-9 shrink-0 mt-1" style={{ backgroundColor: theme.magStripeBg }} />

      {/* Signature strip + security digits */}
      <div className="relative z-10 px-4 flex items-center gap-2 mt-1">
        <div
          className="flex-1 h-7 rounded-sm border border-slate-300 px-2 flex items-center justify-between overflow-hidden"
          style={{ background: 'repeating-linear-gradient(135deg, #F8FAFC, #F8FAFC 4px, #E2E8F0 4px, #E2E8F0 6px)' }}
        >
          <span className="text-[9px] italic text-slate-500 truncate">{customer.name}</span>
          <span className="font-mono text-[8.5px] font-bold text-slate-600">{customer.code}</span>
        </div>
        <div className="w-10 h-7 bg-slate-100 border border-slate-300 rounded-sm flex items-center justify-center font-mono text-[10px] font-bold italic text-slate-800">
          {securityDigits}
        </div>
      </div>

      {/* Main Content: Terms + Barcode / QR Code */}
      <div className="relative z-10 px-4 py-1 flex items-center gap-3 flex-1 min-h-0">
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center gap-1.5">
            <img src={logoSrc} alt={store.name} crossOrigin="anonymous" className="h-4 w-auto object-contain shrink-0 block" />
            <span className={`text-[9px] font-extrabold uppercase truncate ${backIsLight ? 'text-slate-900' : 'text-white'}`}>
              {store.name}
            </span>
          </div>
          <p className={`text-[7.5px] leading-snug line-clamp-3 ${backIsLight ? 'text-slate-600' : 'text-slate-200'}`}>
            {design.termsText}
          </p>
        </div>

        {design.codeMode === 'qr' && (
          <div className="p-1.5 bg-white border border-slate-200 rounded-lg shrink-0 flex flex-col items-center">
            <QRCodeSVG value={`${store.name}|${customer.code}|${customer.name}`} size={52} level="M" />
            <span className="font-mono text-[7px] text-slate-500 mt-0.5">{customer.code}</span>
          </div>
        )}

        {design.codeMode === 'barcode' && (
          <div className="bg-white border border-slate-200 rounded-lg px-2 py-1 shrink-0 max-w-[138px]">
            <BarcodeSvg value={customer.code} height={30} />
          </div>
        )}
      </div>

      {/* Footer Info */}
      <div
        className={`relative z-10 px-4 py-1.5 border-t flex items-center justify-between text-[7.5px] gap-2 ${
          backIsLight
            ? 'border-slate-200/80 bg-white/75 text-slate-600'
            : 'border-white/15 bg-slate-900/65 text-slate-200'
        }`}
      >
        <span className="truncate">{store.address || store.name}</span>
        <span className={`font-semibold shrink-0 ${backIsLight ? 'text-slate-800' : 'text-white'}`}>
          {store.phone || design.websiteText}
        </span>
      </div>
    </div>
  );
}

export function MemberCardDesignerView({
  customers,
  store,
  records = [],
  onSaveModule,
  onNotify,
}: {
  customers: Customer[];
  store: StoreProfile;
  records?: ModuleRecord[];
  onSaveModule?: (
    data: {
      module: ModuleKey;
      code: string;
      title: string;
      status: string;
      amount: number;
      date: string;
      note?: string;
      payloadJson?: string;
    },
    id?: string,
  ) => Promise<void>;
  onNotify?: (msg: string, kind?: 'ok' | 'err') => void;
}) {
  const savedRec = useMemo(
    () => records.find((r) => r.module === 'app_settings' && r.code === 'MEMBER_CARD_DESIGN'),
    [records],
  );

  const [design, setDesign] = useState<MemberCardDesignState>(DEFAULT_DESIGN);
  const [customBg, setCustomBg] = useState('');
  const [customBgIsLight, setCustomBgIsLight] = useState(false);
  const [customBgBack, setCustomBgBack] = useState('');
  const [customBgBackIsLight, setCustomBgBackIsLight] = useState(true);
  const [customLogo, setCustomLogo] = useState('');
  const [search, setSearch] = useState('');
  const [previewId, setPreviewId] = useState<string>(customers[0]?.id || '');
  const [selectedIds, setSelectedIds] = useState<string[]>(customers[0] ? [customers[0].id] : []);
  const [saving, setSaving] = useState(false);
  const [downloadingSide, setDownloadingSide] = useState<'front' | 'back' | null>(null);

  const printSheetRef = useRef<HTMLDivElement>(null);
  const frontCardRef = useRef<HTMLDivElement>(null);
  const backCardRef = useRef<HTMLDivElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const bgBackInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  // Hydrate saved design from Firestore & images from localStorage
  useEffect(() => {
    try {
      const savedBg = localStorage.getItem(LS_CUSTOM_BG_FRONT_KEY);
      if (savedBg) {
        setCustomBg(savedBg);
        void measureImageIsLight(savedBg).then(setCustomBgIsLight);
      }
      const savedBgBack = localStorage.getItem(LS_CUSTOM_BG_BACK_KEY);
      if (savedBgBack) {
        setCustomBgBack(savedBgBack);
        void measureImageIsLight(savedBgBack).then(setCustomBgBackIsLight);
      }
      const savedLogo = localStorage.getItem(LS_CUSTOM_LOGO_KEY);
      if (savedLogo) setCustomLogo(savedLogo);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!savedRec?.payloadJson) return;
    try {
      const parsed = JSON.parse(savedRec.payloadJson) as Partial<MemberCardDesignState>;
      setDesign((prev) => ({ ...prev, ...parsed }));
    } catch {
      // ignore invalid json
    }
  }, [savedRec?.id, savedRec?.payloadJson]);

  useEffect(() => {
    if (!previewId && customers[0]) {
      setPreviewId(customers[0].id);
    }
  }, [customers, previewId]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.address || '').toLowerCase().includes(q),
    );
  }, [customers, search]);

  const previewCustomer =
    customers.find((c) => c.id === previewId) ||
    filteredCustomers[0] || {
      id: 'sample',
      name: 'Budi Santoso',
      code: 'MBR-0001',
      phone: '0812-3456-7890',
      memberType: 'gold',
      points: 1250,
    };

  const activeTheme = CARD_THEMES.find((t) => t.id === design.themeId) || CARD_THEMES[0];
  const effectiveAccent = design.useThemeAccent ? activeTheme.defaultAccent : design.customAccent;

  const allFilteredSelected =
    filteredCustomers.length > 0 && filteredCustomers.every((c) => selectedIds.includes(c.id));

  const toggleSelectCustomer = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllFiltered = () => {
    const ids = filteredCustomers.map((c) => c.id);
    if (allFilteredSelected) {
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const printCustomers = useMemo(() => {
    const chosen = customers.filter((c) => selectedIds.includes(c.id));
    if (chosen.length > 0) return chosen;
    return [previewCustomer];
  }, [customers, selectedIds, previewCustomer]);

  const handleImageUpload = async (file: File | undefined, target: 'bg_front' | 'bg_back' | 'logo') => {
    if (!file) return;
    if (file.size > 5_000_000) {
      onNotify?.('Ukuran gambar maksimal 5 MB.', 'err');
      return;
    }
    try {
      const dataUrl =
        target === 'logo'
          ? await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onerror = () => reject(new Error('Gagal membaca file logo.'));
              reader.onload = () => resolve(String(reader.result || ''));
              reader.readAsDataURL(file);
            })
          : await compressCardBgFile(file, 1100, 0.8);
      if (!dataUrl) return;

      if (target === 'bg_front') {
        const isLight = await measureImageIsLight(dataUrl);
        setCustomBg(dataUrl);
        setCustomBgIsLight(isLight);
        setDesign((prev) => ({ ...prev, themeId: 'custom' }));
        try {
          localStorage.setItem(LS_CUSTOM_BG_FRONT_KEY, dataUrl);
        } catch {
          // ignore quota exceeded
        }
        onNotify?.('Background depan berhasil diunggah.');
      } else if (target === 'bg_back') {
        const isLight = await measureImageIsLight(dataUrl);
        setCustomBgBack(dataUrl);
        setCustomBgBackIsLight(isLight);
        try {
          localStorage.setItem(LS_CUSTOM_BG_BACK_KEY, dataUrl);
        } catch {
          // ignore quota exceeded
        }
        onNotify?.('Background belakang berhasil diunggah.');
      } else {
        setCustomLogo(dataUrl);
        try {
          localStorage.setItem(LS_CUSTOM_LOGO_KEY, dataUrl);
        } catch {
          // ignore quota exceeded
        }
        onNotify?.('Logo kartu member diperbarui.');
      }
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Gagal memproses gambar.', 'err');
    } finally {
      if (bgInputRef.current) bgInputRef.current.value = '';
      if (bgBackInputRef.current) bgBackInputRef.current.value = '';
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleDownloadPng = async (side: 'front' | 'back') => {
    const el = side === 'front' ? frontCardRef.current : backCardRef.current;
    if (!el) return;
    setDownloadingSide(side);
    try {
      const canvas = await html2canvas(el, {
        scale: 4,
        useCORS: true,
        backgroundColor: null,
        logging: false,
      });
      const url = canvas.toDataURL('image/png');
      const safeName = (previewCustomer.name || 'member')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'member';
      const a = document.createElement('a');
      a.href = url;
      a.download = `kartu-member-${safeName}-${side === 'front' ? 'depan' : 'belakang'}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onNotify?.(`PNG sisi ${side === 'front' ? 'depan' : 'belakang'} berhasil diunduh.`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Gagal mengekspor PNG kartu member.', 'err');
    } finally {
      setDownloadingSide(null);
    }
  };

  const handleSaveDesign = async () => {
    if (!onSaveModule) return;
    setSaving(true);
    try {
      const payload = JSON.stringify(design);
      await onSaveModule(
        {
          module: 'app_settings',
          code: 'MEMBER_CARD_DESIGN',
          title: 'Desain Kartu Member RFD Store',
          status: 'aktif',
          amount: selectedIds.length,
          date: new Date().toISOString(),
          note: `Tema: ${activeTheme.name} · Kode: ${design.codeMode}`,
          payloadJson: payload.slice(0, 7900),
        },
        savedRec?.id,
      );
      onNotify?.('Desain kartu member berhasil disimpan.');
    } catch {
      onNotify?.('Gagal menyimpan desain kartu member.', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handlePrintBatch = () => {
    printElement(printSheetRef.current, {
      title: `Cetak Kartu Member (${printCustomers.length} pelanggan) — ${store.name}`,
      pageSize: 'A4 portrait',
      margin: '8mm',
    });
  };

  return (
    <div className="space-y-3">
      {/* Top Action Header */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div>
          <h1 className="text-base font-bold text-slate-900">Kartu Member</h1>
          <p className="text-xs text-slate-500">Desain, unduh PNG terpisah &amp; cetak kartu anggota pelanggan (standar CR80 · 85.6 × 54 mm)</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setDesign(DEFAULT_DESIGN);
              setCustomBg('');
              setCustomBgIsLight(false);
              setCustomBgBack('');
              setCustomBgBackIsLight(true);
              setCustomLogo('');
              try {
                localStorage.removeItem(LS_CUSTOM_BG_FRONT_KEY);
                localStorage.removeItem(LS_CUSTOM_BG_BACK_KEY);
                localStorage.removeItem(LS_CUSTOM_LOGO_KEY);
              } catch {
                // ignore
              }
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
          {onSaveModule && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveDesign()}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5 text-[#126AB2]" /> {saving ? 'Menyimpan...' : 'Simpan Desain'}
            </button>
          )}
          <button
            type="button"
            onClick={handlePrintBatch}
            className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-bold text-white bg-[#126AB2] hover:bg-[#0E5590] rounded-lg shadow-xs"
          >
            <Printer className="w-4 h-4" />
            Cetak {printCustomers.length}
          </button>
        </div>
      </div>

      {/* Main 2-column Workspace matching video 03:38 - 03:45 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Left Pane: Multi-select Customer List */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col max-h-[760px] shadow-xs">
          <div className="p-3 border-b border-slate-200 space-y-2.5 bg-slate-50/60">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode, nama, telp, alamat..."
                className="w-full h-9 pl-9 pr-8 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#126AB2]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between text-[11.5px]">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={toggleSelectAllFiltered}
                  className="rounded border-slate-300 text-[#126AB2]"
                />
                Pilih semua hasil
              </label>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#126AB2] font-bold text-[10.5px] tabular-nums">
                  {selectedIds.length} dipilih
                </span>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-[11px] font-semibold text-slate-500 hover:text-red-600"
                  >
                    Bersihkan
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
            {filteredCustomers.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Pelanggan tidak ditemukan.
              </div>
            ) : (
              filteredCustomers.map((c) => {
                const checked = selectedIds.includes(c.id);
                const isPreview = previewCustomer.id === c.id;
                const initials = c.name
                  .split(' ')
                  .slice(0, 2)
                  .map((w) => w[0] || '')
                  .join('')
                  .toUpperCase();
                return (
                  <div
                    key={c.id}
                    className={`px-3 py-2.5 flex items-center gap-2.5 transition-colors cursor-pointer ${
                      isPreview ? 'bg-[#EDF5FC]' : 'hover:bg-slate-50'
                    }`}
                    onClick={() => setPreviewId(c.id)}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => toggleSelectCustomer(c.id)}
                      className="rounded border-slate-300 text-[#126AB2] shrink-0"
                    />
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-[10.5px] font-bold shrink-0 ${
                        isPreview ? 'bg-[#126AB2] text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {initials || 'M'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-900 truncate">{c.name}</div>
                      <div className="flex items-center gap-2 text-[10.5px] text-slate-500 font-mono truncate">
                        <span>{c.code}</span>
                        {c.phone && <span className="truncate">· {c.phone}</span>}
                      </div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[9.5px] font-bold uppercase text-slate-600 shrink-0">
                      {c.memberType}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Live Card Preview + 9 Patterned Designs + Custom Controls */}
        <div className="xl:col-span-8 space-y-3">
          {/* Live Side-by-Side Front & Back Card Preview */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Pratinjau Kartu (Depan &amp; Belakang)
              </div>
              <span className="text-xs text-slate-500">
                Tema aktif: <strong className="text-slate-800">{activeTheme.name}</strong>
              </span>
            </div>

            <div className="bg-slate-100/80 border border-dashed border-slate-300 rounded-xl p-4 sm:p-6">
              <div className={`grid grid-cols-1 ${design.showBack ? 'md:grid-cols-2' : 'max-w-md mx-auto'} gap-5 items-start`}>
                <div className="space-y-2">
                  <div ref={frontCardRef} className="rounded-2xl overflow-hidden">
                    <MemberCardFront
                      customer={previewCustomer}
                      store={store}
                      design={design}
                      customBg={customBg}
                      customBgIsLight={customBgIsLight}
                      customLogo={customLogo}
                      accent={effectiveAccent}
                      theme={activeTheme}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <span className="text-[10.5px] font-semibold text-slate-500">Sisi Depan</span>
                    <button
                      type="button"
                      disabled={downloadingSide !== null}
                      onClick={() => void handleDownloadPng('front')}
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-white hover:bg-[#EDF5FC] text-[#126AB2] border border-blue-200 text-[10.5px] font-bold disabled:opacity-50"
                    >
                      {downloadingSide === 'front' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                      Download PNG Depan
                    </button>
                  </div>
                </div>

                {design.showBack && (
                  <div className="space-y-2">
                    <div ref={backCardRef} className="rounded-2xl overflow-hidden">
                      <MemberCardBack
                        customer={previewCustomer}
                        store={store}
                        design={design}
                        accent={effectiveAccent}
                        theme={activeTheme}
                        customLogo={customLogo}
                        customBgBack={customBgBack}
                        customBgBackIsLight={customBgBackIsLight}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <span className="text-[10.5px] font-semibold text-slate-500">Sisi Belakang</span>
                      <button
                        type="button"
                        disabled={downloadingSide !== null}
                        onClick={() => void handleDownloadPng('back')}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-white hover:bg-[#EDF5FC] text-[#126AB2] border border-blue-200 text-[10.5px] font-bold disabled:opacity-50"
                      >
                        {downloadingSide === 'back' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                        Download PNG Belakang
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="text-xs text-slate-500 text-center">
              Contoh: <strong className="text-slate-800">{previewCustomer.name}</strong> ({previewCustomer.code}) — sesuai data pelanggan yang dipilih
            </div>
          </div>

          {/* 9 Visual Design Template Picker */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Pilih Desain (9 Template)</div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => bgInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#126AB2] hover:underline"
                >
                  <ImagePlus className="w-3.5 h-3.5" /> Upload BG Depan
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => bgBackInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#126AB2] hover:underline"
                >
                  <ImagePlus className="w-3.5 h-3.5" /> Upload BG Belakang
                </button>
              </div>
              <input
                ref={bgInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleImageUpload(e.target.files?.[0], 'bg_front')}
              />
              <input
                ref={bgBackInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleImageUpload(e.target.files?.[0], 'bg_back')}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {CARD_THEMES.map((t) => {
                const active = design.themeId === t.id;
                const thumbAccent = active && !design.useThemeAccent ? design.customAccent : t.defaultAccent;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      if (t.id === 'custom' && !customBg) {
                        bgInputRef.current?.click();
                      }
                      setDesign((prev) => ({ ...prev, themeId: t.id }));
                    }}
                    className={`relative p-1.5 rounded-xl border text-left transition-all ${
                      active
                        ? 'border-[#126AB2] ring-2 ring-blue-500/25 bg-blue-50/40'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    {t.id === 'custom' && !customBg ? (
                      <div className="aspect-[1.586/1] rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-slate-400">
                        <Upload className="w-4 h-4 mb-0.5" />
                        <span className="text-[9px] font-semibold">Upload</span>
                      </div>
                    ) : (
                      <MemberCardFront
                        customer={{ name: 'NAMA MEMBER', code: 'MBR-01' }}
                        store={store}
                        design={design}
                        customBg={customBg}
                        customBgIsLight={customBgIsLight}
                        customLogo={customLogo}
                        accent={thumbAccent}
                        theme={t}
                        compact
                      />
                    )}
                    <div className="mt-1.5 flex items-center justify-between px-0.5">
                      <span className={`text-[10.5px] font-bold truncate ${active ? 'text-[#126AB2]' : 'text-slate-700'}`}>
                        {t.name}
                      </span>
                      {active && (
                        <span className="w-4 h-4 rounded-full bg-[#126AB2] text-white flex items-center justify-center shrink-0">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Customization Controls Strip matching video 03:38 - 03:45 */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Warna Aksen */}
              <div className="space-y-2">
                <div className="font-bold text-slate-800">Warna Aksen</div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={design.useThemeAccent}
                    onChange={(e) => setDesign((prev) => ({ ...prev, useThemeAccent: e.target.checked }))}
                  />
                  Warna bawaan desain
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {ACCENT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setDesign((prev) => ({ ...prev, useThemeAccent: false, customAccent: hex }))}
                      className={`w-6 h-6 rounded-full border-2 transition-transform ${
                        !design.useThemeAccent && design.customAccent === hex
                          ? 'border-slate-900 scale-110'
                          : 'border-white shadow-xs'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Pilih warna ${hex}`}
                    />
                  ))}
                  <input
                    type="color"
                    value={effectiveAccent}
                    onChange={(e) => setDesign((prev) => ({ ...prev, useThemeAccent: false, customAccent: e.target.value }))}
                    className="w-7 h-7 rounded cursor-pointer border border-slate-200 p-0.5 bg-white"
                    title="Warna kustom"
                  />
                </div>
              </div>

              {/* Kode pada kartu */}
              <div className="space-y-2">
                <div className="font-bold text-slate-800">Kode pada Kartu</div>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                  {([
                    ['barcode', 'Barcode'],
                    ['qr', 'QR Code'],
                    ['none', 'Tanpa'],
                  ] as const).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setDesign((prev) => ({ ...prev, codeMode: k }))}
                      className={`py-1.5 text-[11px] font-semibold rounded-md flex items-center justify-center gap-1 transition-colors ${
                        design.codeMode === k ? 'bg-white text-[#126AB2] shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      {k === 'qr' && <QrCode className="w-3 h-3" />}
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Logo & Background */}
              <div className="space-y-2">
                <div className="font-bold text-slate-800">Logo &amp; Background</div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                  >
                    <Upload className="w-3 h-3" /> Logo Kustom
                  </button>
                  <select
                    value={design.logoTone}
                    onChange={(e) => setDesign((p) => ({ ...p, logoTone: e.target.value as MemberCardDesignState['logoTone'] }))}
                    className="h-7 px-2 text-[11px] border border-slate-200 bg-white rounded-lg"
                    title="Warna logo otomatis menyesuaikan latar"
                  >
                    <option value="auto">Logo: Otomatis</option>
                    <option value="light">Logo: Putih</option>
                    <option value="dark">Logo: Warna</option>
                  </select>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleImageUpload(e.target.files?.[0], 'logo')}
                  />
                  {customLogo && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomLogo('');
                        try {
                          localStorage.removeItem(LS_CUSTOM_LOGO_KEY);
                        } catch {
                          // ignore
                        }
                      }}
                      className="px-2 py-1.5 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
                    >
                      Reset Logo
                    </button>
                  )}
                  {customBg && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomBg('');
                        setCustomBgIsLight(false);
                        setDesign((prev) => ({ ...prev, themeId: prev.themeId === 'custom' ? 'dark' : prev.themeId }));
                        try {
                          localStorage.removeItem(LS_CUSTOM_BG_FRONT_KEY);
                        } catch {
                          // ignore
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg"
                    >
                      <Trash2 className="w-3 h-3" /> Hapus BG Depan
                    </button>
                  )}
                  {customBgBack && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomBgBack('');
                        setCustomBgBackIsLight(true);
                        try {
                          localStorage.removeItem(LS_CUSTOM_BG_BACK_KEY);
                        } catch {
                          // ignore
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg"
                    >
                      <Trash2 className="w-3 h-3" /> Hapus BG Belakang
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Display toggles + editable labels */}
            <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
                  <input type="checkbox" checked={design.showPhone} onChange={(e) => setDesign((p) => ({ ...p, showPhone: e.target.checked }))} />
                  Tampilkan Telepon
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
                  <input type="checkbox" checked={design.showTier} onChange={(e) => setDesign((p) => ({ ...p, showTier: e.target.checked }))} />
                  Tampilkan Tipe
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 font-medium">
                  <input type="checkbox" checked={design.showBack} onChange={(e) => setDesign((p) => ({ ...p, showBack: e.target.checked }))} />
                  Cetak Sisi Belakang
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  value={design.cardTitle}
                  onChange={(e) => setDesign((p) => ({ ...p, cardTitle: e.target.value }))}
                  placeholder="Label kartu (MEMBER CARD)"
                  className="h-8 px-2.5 text-xs border border-slate-200 rounded-lg"
                />
                <input
                  value={design.termsText}
                  onChange={(e) => setDesign((p) => ({ ...p, termsText: e.target.value }))}
                  placeholder="Syarat & ketentuan belakang"
                  className="h-8 px-2.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Off-screen Batch CR80 Print Sheet (85.6mm × 54mm with cut guides on A4) */}
      <div className="hidden" aria-hidden="true">
        <div ref={printSheetRef} style={{ background: '#ffffff', padding: '4mm' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6mm' }}>
            {printCustomers.map((c) => (
              <div
                key={c.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6mm',
                  breakInside: 'avoid',
                  pageBreakInside: 'avoid',
                  padding: '2mm',
                  border: '1px dashed #CBD5E1',
                }}
              >
                <div style={{ width: '85.6mm', height: '54mm', flexShrink: 0 }}>
                  <MemberCardFront
                    customer={c}
                    store={store}
                    design={design}
                    customBg={customBg}
                    customBgIsLight={customBgIsLight}
                    customLogo={customLogo}
                    accent={effectiveAccent}
                    theme={activeTheme}
                  />
                </div>
                {design.showBack && (
                  <div style={{ width: '85.6mm', height: '54mm', flexShrink: 0 }}>
                    <MemberCardBack
                      customer={c}
                      store={store}
                      design={design}
                      accent={effectiveAccent}
                      theme={activeTheme}
                      customLogo={customLogo}
                      customBgBack={customBgBack}
                      customBgBackIsLight={customBgBackIsLight}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
