import { useId } from 'react';

interface CompanyLogoProps {
  name: string;
  logoDataUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

function getInitials(name: string): string {
  const cleaned = name
    .replace(/comptoir|société|entreprise|sarl|ets/gi, '')
    .trim();
  const words = (cleaned || name).split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return (words[0] || 'SG').slice(0, 2).toUpperCase();
}

export function CompanyLogo({ name, logoDataUrl, size = 'md' }: CompanyLogoProps) {
  const dim =
    size === 'sm'
      ? 'w-10 h-10'
      : size === 'lg'
      ? 'w-16 h-16'
      : 'w-12 h-12';

  if (logoDataUrl) {
    return (
      <div
        className={`${dim} rounded-xl border border-amber-700/25 bg-white overflow-hidden flex items-center justify-center shrink-0 p-1`}
      >
        <img
          src={logoDataUrl}
          alt={`Logo ${name}`}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  const initials = getInitials(name);
  const gradId = `sanuGoldSeal-${useId().replace(/:/g, '')}`;

  return (
    <div
      className={`${dim} rounded-xl bg-slate-950 border border-amber-500/60 flex items-center justify-center shrink-0 relative overflow-hidden`}
      aria-label={`Emblème ${name}`}
    >
      <svg
        viewBox="0 0 64 64"
        className="w-full h-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="50%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#92400E" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="12" fill="#0F172A" />
        <polygon
          points="32,7 52,18 52,46 32,57 12,46 12,18"
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="2.2"
        />
        <polygon
          points="32,12 47,21 47,43 32,52 17,43 17,21"
          fill="none"
          stroke="#F59E0B"
          strokeOpacity="0.35"
          strokeWidth="1"
        />
        <text
          x="32"
          y="38"
          textAnchor="middle"
          fill={`url(#${gradId})`}
          fontFamily="Outfit, Georgia, serif"
          fontWeight="700"
          fontSize="19"
          letterSpacing="1"
        >
          {initials}
        </text>
      </svg>
    </div>
  );
}

/**
 * Generates a high-DPI PNG data URL of the golden monogram emblem for jsPDF when no custom logo was uploaded.
 */
export function getDefaultLogoPngDataUrl(shopName: string): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 180;
    canvas.height = 180;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Dark navy rounded card
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(0, 0, 180, 180, 28);
    ctx.fill();

    // Outer gold hexagon
    const grad = ctx.createLinearGradient(20, 20, 160, 160);
    grad.addColorStop(0, '#FDE68A');
    grad.addColorStop(0.5, '#D97706');
    grad.addColorStop(1, '#92400E');

    const drawHex = (radius: number, lineWidth: number, strokeStyle: string | CanvasGradient) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i - Math.PI / 2;
        const x = 90 + radius * Math.cos(angle);
        const y = 90 + radius * Math.sin(angle);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = strokeStyle;
      ctx.stroke();
    };

    drawHex(68, 6, grad);
    drawHex(54, 2, 'rgba(245, 158, 11, 0.45)');

    ctx.fillStyle = '#FCD34D';
    ctx.font = 'bold 54px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getInitials(shopName), 90, 93);

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}
