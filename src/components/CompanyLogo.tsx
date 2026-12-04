interface CompanyLogoProps {
  name: string;
  logoDataUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

const APP_ICON_SRC = '/pwa-192x192.png';

let cachedAppIconImg: HTMLImageElement | null = null;
if (typeof window !== 'undefined') {
  const img = new Image();
  img.src = APP_ICON_SRC;
  cachedAppIconImg = img;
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

  return (
    <div
      className={`${dim} rounded-xl overflow-hidden flex items-center justify-center shrink-0`}
      aria-label={`Icône ${name}`}
    >
      <img
        src={APP_ICON_SRC}
        alt={`Icône ${name}`}
        className="w-full h-full object-cover"
      />
    </div>
  );
}

/**
 * Generates a high-DPI PNG data URL of the app icon (or monogram fallback) for jsPDF when no custom logo was uploaded.
 */
export function getDefaultLogoPngDataUrl(shopName: string): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 180;
    canvas.height = 180;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    if (cachedAppIconImg && cachedAppIconImg.complete && cachedAppIconImg.naturalWidth > 0) {
      ctx.drawImage(cachedAppIconImg, 0, 0, 180, 180);
      return canvas.toDataURL('image/png');
    }

    // Fallback: deep royal midnight rounded card with initials
    ctx.fillStyle = '#0F172B';
    ctx.beginPath();
    ctx.roundRect(0, 0, 180, 180, 28);
    ctx.fill();

    // Outer radiant 24K gold hexagon
    const grad = ctx.createLinearGradient(20, 20, 160, 160);
    grad.addColorStop(0, '#FDF1CF');
    grad.addColorStop(0.5, '#F4B728');
    grad.addColorStop(1, '#C27D06');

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
    drawHex(54, 2, 'rgba(244, 183, 40, 0.45)');

    ctx.fillStyle = '#F7CD5D';
    ctx.font = 'bold 54px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getInitials(shopName), 90, 93);

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}
