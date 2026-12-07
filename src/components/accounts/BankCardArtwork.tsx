'use client';

import type { BankCode, ThemeAccent } from '@/types/finance';
import { useAppTheme } from '@/components/theme/ThemeProvider';

export function isLightSurfaceCard(bank: BankCode, accent: ThemeAccent): boolean {
  return (bank === 'yandex_split' && accent === 'emerald') || (bank === 'halva' && accent === 'teal');
}

export function EmvChip({ dark = false }: { dark?: boolean }) {
  return (
    <svg viewBox="0 0 36 26" className="w-6 h-4 shrink-0 opacity-90" aria-hidden="true">
      <rect
        x="0.5"
        y="0.5"
        width="35"
        height="25"
        rx="5"
        fill={dark ? '#2A2D38' : '#E2C675'}
        fillOpacity={dark ? '0.9' : '0.88'}
        stroke={dark ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.45)'}
      />
      <path
        d="M12 1v24M24 1v24M1 9h11M1 17h11M24 9h11M24 17h11"
        stroke="rgba(0,0,0,0.28)"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function MirBadge({ lightSurface = false }: { lightSurface?: boolean }) {
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-extrabold tracking-wider ${
        lightSurface
          ? 'bg-black/15 text-zinc-900'
          : 'bg-white/15 backdrop-blur-sm text-white/95'
      }`}
    >
      МИР
    </span>
  );
}

const HALVA_THEME: Record<
  ThemeAccent,
  {
    bgClass: string;
    wordFill: string;
    wordSecondary: string;
    ring: string;
  }
> = {
  // Matte black + vibrant hot-pink wordmark (Top-left reference card)
  crimson: {
    bgClass: 'bg-[#101116]',
    wordFill: 'url(#halvaPink)',
    wordSecondary: 'text-zinc-300',
    ring: 'border-pink-500/45',
  },
  // Matte black + brushed silver-metallic wordmark (Bottom-left reference card)
  emerald: {
    bgClass: 'bg-[#101116]',
    wordFill: 'url(#halvaSilver)',
    wordSecondary: 'text-zinc-300',
    ring: 'border-emerald-400/35',
  },
  // Iridescent rainbow-peach-violet gradient + white wordmark (Bottom-right reference card)
  violet: {
    bgClass: 'bg-gradient-to-br from-[#8B5CF6] via-[#F472B6] to-[#FB923C]',
    wordFill: '#FFFFFF',
    wordSecondary: 'text-white/90',
    ring: 'border-violet-300/45',
  },
  // Frosted pearl-white card + deep obsidian wordmark (Top-right reference card)
  teal: {
    bgClass: 'bg-gradient-to-br from-[#EDF6F9] via-[#DCEBF0] to-[#CBE1E8]',
    wordFill: '#111319',
    wordSecondary: 'text-zinc-700',
    ring: 'border-cyan-400/50',
  },
};

const SPLIT_THEME: Record<
  ThemeAccent,
  {
    bgStyle: string;
    wedgeFill: string;
    wedgeOpacity: string;
    pieFill: string;
    pillBg: string;
    pillText: string;
  }
> = {
  // Exact Yandex Split app screenshot: bright lime green + overlapping semi-circle wedges
  emerald: {
    bgStyle: 'bg-gradient-to-br from-[#C4FA9A] via-[#B4F488] to-[#98EC67]',
    wedgeFill: '#83DF50',
    wedgeOpacity: '0.65',
    pieFill: '#121810',
    pillBg: 'bg-white',
    pillText: 'text-zinc-900',
  },
  // Deep violet Split adaptation
  violet: {
    bgStyle: 'bg-gradient-to-br from-[#2B1D4E] via-[#1C1436] to-[#120D24]',
    wedgeFill: '#7C3AED',
    wedgeOpacity: '0.32',
    pieFill: '#C4B5FD',
    pillBg: 'bg-white/12',
    pillText: 'text-white',
  },
  // Juicy berry-crimson Split adaptation
  crimson: {
    bgStyle: 'bg-gradient-to-br from-[#3D1225] via-[#240C17] to-[#14080E]',
    wedgeFill: '#F43F5E',
    wedgeOpacity: '0.28',
    pieFill: '#FDA4AF',
    pillBg: 'bg-white/12',
    pillText: 'text-white',
  },
  // Electric aqua-teal Split adaptation
  teal: {
    bgStyle: 'bg-gradient-to-br from-[#0F313B] via-[#0B222A] to-[#08151B]',
    wedgeFill: '#06B6D4',
    wedgeOpacity: '0.28',
    pieFill: '#67E8F9',
    pillBg: 'bg-white/12',
    pillText: 'text-white',
  },
};

const YPAY_ORB: Record<ThemeAccent, string> = {
  emerald: 'radial-gradient(circle at 35% 35%, #FFE100 0%, #22C55E 52%, #059669 90%, transparent 100%)',
  violet: 'radial-gradient(circle at 35% 35%, #FDE047 0%, #EC4899 48%, #7C3AED 90%, transparent 100%)',
  crimson: 'radial-gradient(circle at 35% 35%, #FDBA74 0%, #F43F5E 48%, #9F1239 90%, transparent 100%)',
  teal: 'radial-gradient(circle at 35% 35%, #FDE047 0%, #06B6D4 50%, #0F766E 90%, transparent 100%)',
};

const SBER_HALO: Record<ThemeAccent, string> = {
  emerald: 'from-[#21A038] via-[#0B7A63] to-[#0A3D7A]',
  violet: 'from-[#1E963B] via-[#0E6D6E] to-[#3B267D]',
  crimson: 'from-[#1E963B] via-[#0F6E5D] to-[#5B1637]',
  teal: 'from-[#1FA344] via-[#0D8A7B] to-[#084C6E]',
};

const ALFA_HALO: Record<ThemeAccent, string> = {
  emerald: 'from-[#EF3124] via-[#B8140C] to-[#123A30]',
  violet: 'from-[#EF3124] via-[#A9101C] to-[#341052]',
  crimson: 'from-[#F43F5E] via-[#D41717] to-[#5C060B]',
  teal: 'from-[#EF3124] via-[#B31312] to-[#0B3B45]',
};

export function getCardRingClass(bank: BankCode, accent: ThemeAccent): string {
  if (bank === 'halva') return HALVA_THEME[accent].ring;
  if (bank === 'yandex_split') {
    return accent === 'emerald'
      ? 'border-[#7ED94C]/60'
      : accent === 'violet'
        ? 'border-violet-400/45'
        : accent === 'crimson'
          ? 'border-rose-400/45'
          : 'border-cyan-400/45';
  }
  if (bank === 'yandex_pay') {
    return accent === 'emerald'
      ? 'border-emerald-400/35'
      : accent === 'violet'
        ? 'border-violet-400/35'
        : accent === 'crimson'
          ? 'border-rose-400/35'
          : 'border-cyan-400/35';
  }
  if (bank === 'sber') return 'border-emerald-400/40';
  return 'border-red-400/40';
}

export function BankCardArtwork({
  bank,
  accent: accentProp,
}: {
  bank: BankCode;
  accent?: ThemeAccent;
}) {
  const { accent: ctxAccent } = useAppTheme();
  const accent = accentProp ?? ctxAccent;

  if (bank === 'sber') {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
        <div className={`absolute inset-0 bg-gradient-to-br ${SBER_HALO[accent]}`} />
        <div className="absolute -right-8 -top-10 w-36 h-36 rounded-full bg-[#4ADE80]/30 blur-2xl" />
        <div className="absolute -left-6 -bottom-10 w-32 h-32 rounded-full bg-[#38BDF8]/25 blur-2xl" />
        <svg
          viewBox="0 0 80 80"
          className="absolute -right-2 top-1/2 -translate-y-1/2 w-24 h-24 opacity-20"
          aria-hidden="true"
        >
          <circle cx="40" cy="40" r="32" fill="none" stroke="#86EFAC" strokeWidth="7" />
          <path
            d="M24 41l11 9 23-17"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }

  if (bank === 'alfa') {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
        <div className={`absolute inset-0 bg-gradient-to-br ${ALFA_HALO[accent]}`} />
        <div className="absolute -right-6 -top-8 w-36 h-36 rounded-full bg-[#FF6B5B]/30 blur-2xl" />
        <svg
          viewBox="0 0 100 110"
          className="absolute right-1 top-1/2 -translate-y-1/2 w-24 h-24 opacity-22"
          aria-hidden="true"
        >
          <path d="M50 10L20 82h14l6-16h20l6 16h14L50 10zm-5 44l5-15 5 15H45z" fill="#FFFFFF" />
          <rect x="20" y="90" width="60" height="9" rx="2" fill="#FFFFFF" />
        </svg>
      </div>
    );
  }

  if (bank === 'halva') {
    const hTheme = HALVA_THEME[accent];
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
        <div className={`absolute inset-0 ${hTheme.bgClass}`} />
        {accent === 'violet' && (
          <div
            className="absolute inset-0 opacity-85"
            style={{
              background:
                'radial-gradient(circle at 12% 18%, #8B5CF6 0%, transparent 50%), radial-gradient(circle at 82% 85%, #38BDF8 0%, transparent 55%), linear-gradient(135deg, #EC4899 0%, #FB923C 55%, #FDE047 100%)',
            }}
          />
        )}
        {/* Iconic full-width geometric "халва" wordmark across top */}
        <svg
          viewBox="0 0 260 54"
          className="absolute top-2.5 left-3.5 w-[72%] h-7 opacity-95"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="halvaPink" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FF1F7A" />
              <stop offset="100%" stopColor="#FF5296" />
            </linearGradient>
            <linearGradient id="halvaSilver" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F1F5F9" />
              <stop offset="100%" stopColor="#94A3B8" />
            </linearGradient>
          </defs>
          <text
            x="0"
            y="38"
            fill={hTheme.wordFill}
            fontSize="44"
            fontWeight="900"
            letterSpacing="2"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            халва
          </text>
        </svg>
      </div>
    );
  }

  if (bank === 'yandex_pay') {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
        <div className="absolute inset-0 bg-gradient-to-br from-[#1C1E26] via-[#111218] to-[#0A0B0F]" />
        <div
          className="absolute -right-6 -bottom-6 w-36 h-36 rounded-full opacity-80 blur-xl"
          style={{ background: YPAY_ORB[accent] }}
        />
      </div>
    );
  }

  // yandex_split — matching user's exact Split Super screenshot with overlapping bottom wedges
  const sTheme = SPLIT_THEME[accent];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
      <div className={`absolute inset-0 ${sTheme.bgStyle}`} />
      {/* Overlapping semi-circle wedges in lower half */}
      <svg
        viewBox="0 0 260 110"
        preserveAspectRatio="none"
        className="absolute bottom-0 inset-x-0 w-full h-[58%]"
        aria-hidden="true"
      >
        <g fill={sTheme.wedgeFill} fillOpacity={sTheme.wedgeOpacity}>
          <circle cx="32" cy="86" r="46" />
          <path d="M55,88 A48,48 0 0,1 145,88 Z" />
          <circle cx="145" cy="96" r="44" />
          <path d="M168,85 A45,45 0 0,1 255,85 Z" />
          <circle cx="235" cy="100" r="36" />
        </g>
      </svg>
    </div>
  );
}

export function BankBrandLogo({
  bank,
  accent: accentProp,
}: {
  bank: BankCode;
  accent?: ThemeAccent;
}) {
  const { accent: ctxAccent } = useAppTheme();
  const accent = accentProp ?? ctxAccent;
  const lightSurface = isLightSurfaceCard(bank, accent);

  switch (bank) {
    case 'sber':
      return (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="w-4 h-4 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-3 h-3" aria-hidden="true">
              <circle cx="12" cy="12" r="9" fill="none" stroke="#86EFAC" strokeWidth="2.4" />
              <path
                d="M8 12.2l3 2.5 6.2-4.7"
                fill="none"
                stroke="#fff"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="text-[13px] font-bold tracking-tight text-white">СберКарта</span>
        </span>
      );
    case 'alfa':
      return (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="w-4 h-4 rounded bg-white text-[#EF3124] flex items-center justify-center text-[10px] font-black leading-none shrink-0">
            А
          </span>
          <span className="text-[13px] font-bold tracking-tight text-white">Альфа</span>
        </span>
      );
    case 'halva':
      // Wordmark "халва" is rendered prominently in BankCardArtwork across top, so leave top-left uncluttered
      return <span className="block h-7" aria-hidden="true" />;
    case 'yandex_pay':
      return (
        <span className="inline-flex items-center gap-1.5">
          <span className="w-5 h-5 rounded-full bg-[#FC3F1D] text-white flex items-center justify-center text-[11px] font-black">
            Я
          </span>
          <span className="text-sm font-bold tracking-tight text-white">Пэй</span>
        </span>
      );
    case 'yandex_split': {
      const pieColor = SPLIT_THEME[accent].pieFill;
      return (
        <span className="inline-flex items-center gap-1.5">
          <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
            <path d="M12 2a10 10 0 1 0 7.5 16.6L12 12V2z" fill={pieColor} />
            <path d="M14 2.3A10 10 0 0 1 21.7 10H14V2.3z" fill={pieColor} opacity="0.55" />
          </svg>
          <span
            className={`text-sm font-bold tracking-tight ${
              lightSurface ? 'text-zinc-950' : 'text-white'
            }`}
          >
            Сплит
          </span>
          <span className="-rotate-3 px-1.5 py-0.5 rounded-full bg-[#FF3B7F] text-[9px] font-black italic tracking-wide text-white shadow-sm">
            СУПЕР
          </span>
        </span>
      );
    }
  }
}

export function SplitZeroPill({
  label,
  accent: accentProp,
}: {
  label?: string | null;
  accent?: ThemeAccent;
}) {
  const { accent: ctxAccent } = useAppTheme();
  const accent = accentProp ?? ctxAccent;
  const sTheme = SPLIT_THEME[accent];

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full ${sTheme.pillBg} ${sTheme.pillText} text-[10px] font-semibold shadow-sm max-w-full`}
    >
      <span className="truncate">{label || 'Делим на 2/4/6 мес'}</span>
      <span className="px-1.5 py-0.2 rounded-full bg-[#FF3B7F] text-white text-[9px] font-extrabold shrink-0">
        0%
      </span>
    </div>
  );
}
