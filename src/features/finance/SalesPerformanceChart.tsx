import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '../../store/useAppStore';
import type { GoldTransaction } from '../../types/domain';
import { formatGrams, formatXof } from '../../utils/goldMath';
import { t } from '../../utils/i18n';

type Granularity = 'week' | 'month';

interface SalesBucket {
  key: string;
  label: string;
  tooltipTitle: string;
  totalXof: number;
  count: number;
  pureGrams: number;
}

function getMondayStart(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function formatShortXof(val: number): string {
  if (val === 0) return '0';
  if (val >= 1_000_000) {
    const m = val / 1_000_000;
    return `${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1).replace('.', ',')}M`;
  }
  if (val >= 1_000) {
    const k = val / 1_000;
    return `${k >= 100 || k % 1 === 0 ? Math.round(k) : k.toFixed(1).replace('.', ',')}k`;
  }
  return String(Math.round(val));
}

function buildWeeklyBuckets(sales: GoldTransaction[], count = 8): SalesBucket[] {
  const today = new Date();
  const currentMonday = getMondayStart(today);
  const buckets: SalesBucket[] = [];
  const bucketMap = new Map<string, SalesBucket>();

  for (let i = count - 1; i >= 0; i -= 1) {
    const start = new Date(currentMonday);
    start.setDate(currentMonday.getDate() - i * 7);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);

    const key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(
      start.getDate()
    ).padStart(2, '0')}`;
    const shortLabel = start.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
    const title = `Sem. ${start.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
    })} - ${end.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}`;

    const entry: SalesBucket = {
      key,
      label: shortLabel,
      tooltipTitle: title,
      totalXof: 0,
      count: 0,
      pureGrams: 0,
    };
    buckets.push(entry);
    bucketMap.set(key, entry);
  }

  for (const tx of sales) {
    const d = new Date(tx.txDate);
    if (Number.isNaN(d.getTime())) continue;
    const monday = getMondayStart(d);
    const key = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(
      monday.getDate()
    ).padStart(2, '0')}`;
    const bucket = bucketMap.get(key);
    if (bucket) {
      const total = Number(tx.totalXof);
      const pure = Number(tx.netPureWeightGrams);
      bucket.totalXof += Number.isFinite(total) ? total : 0;
      bucket.count += 1;
      bucket.pureGrams += Number.isFinite(pure) ? pure : 0;
    }
  }

  return buckets;
}

function buildMonthlyBuckets(sales: GoldTransaction[], count = 6): SalesBucket[] {
  const today = new Date();
  const buckets: SalesBucket[] = [];
  const bucketMap = new Map<string, SalesBucket>();

  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const shortLabel = d
      .toLocaleDateString('fr-FR', { month: 'short' })
      .replace('.', '');
    const title = d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

    const entry: SalesBucket = {
      key,
      label: shortLabel.charAt(0).toUpperCase() + shortLabel.slice(1),
      tooltipTitle: title.charAt(0).toUpperCase() + title.slice(1),
      totalXof: 0,
      count: 0,
      pureGrams: 0,
    };
    buckets.push(entry);
    bucketMap.set(key, entry);
  }

  for (const tx of sales) {
    const d = new Date(tx.txDate);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const bucket = bucketMap.get(key);
    if (bucket) {
      const total = Number(tx.totalXof);
      const pure = Number(tx.netPureWeightGrams);
      bucket.totalXof += Number.isFinite(total) ? total : 0;
      bucket.count += 1;
      bucket.pureGrams += Number.isFinite(pure) ? pure : 0;
    }
  }

  return buckets;
}

function computeNiceScale(maxValue: number, tickCount = 4): { yMax: number; ticks: number[] } {
  const safeMax = Number.isFinite(maxValue) && maxValue > 0 ? maxValue * 1.15 : 100_000;
  const rawStep = safeMax / Math.max(1, tickCount);
  const power = Math.floor(Math.log10(rawStep));
  const mag = Math.pow(10, power);
  const norm = rawStep / mag;
  const niceFactor = norm >= 7.5 ? 10 : norm >= 3.5 ? 5 : norm >= 1.5 ? 2 : 1;
  const step = Math.max(1, niceFactor * mag);
  const yMax = Math.ceil(safeMax / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= yMax + step * 0.001; v += step) {
    ticks.push(Math.round(v * 1e6) / 1e6);
  }
  return { yMax: ticks[ticks.length - 1] || yMax, ticks };
}

export function SalesPerformanceChart({ transactions }: { transactions: GoldTransaction[] }) {
  const theme = useAppStore((s) => s.profile.theme);
  const lang = useAppStore((s) => s.profile.preferredLang);
  const [granularity, setGranularity] = useState<Granularity>('week');
  const [hovered, setHovered] = useState<{
    bucket: SalesBucket;
    x: number;
    y: number;
  } | null>(null);
  const [animProgress, setAnimProgress] = useState(1);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(640);

  const activeSales = useMemo(
    () => transactions.filter((tx) => tx.status === 'active' && tx.type === 'sell'),
    [transactions]
  );

  const buckets = useMemo(
    () =>
      granularity === 'week'
        ? buildWeeklyBuckets(activeSales, 8)
        : buildMonthlyBuckets(activeSales, 6),
    [activeSales, granularity]
  );

  const windowTotalXof = useMemo(
    () => buckets.reduce((sum, b) => sum + b.totalXof, 0),
    [buckets]
  );
  const windowSalesCount = useMemo(
    () => buckets.reduce((sum, b) => sum + b.count, 0),
    [buckets]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = Math.max(260, Math.floor(el.clientWidth));
      setContainerWidth(next);
    };
    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateWidth);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || typeof requestAnimationFrame !== 'function') {
      setAnimProgress(1);
      return;
    }

    let rafId = 0;
    const durationMs = 460;
    const start = performance.now();
    setAnimProgress(0);

    const tick = (now: number) => {
      const raw = Math.min(1, (now - start) / durationMs);
      setAnimProgress(raw);
      if (raw < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [buckets, granularity]);

  const isDark = theme === 'dark';
  const width = containerWidth;
  const height = 150;
  const margin = { top: 14, right: 8, bottom: 22, left: 46 };
  const innerWidth = Math.max(120, width - margin.left - margin.right);
  const innerHeight = height - margin.top - margin.bottom;

  const gridColor = isDark ? '#1e2942' : '#e8ecf4';
  const axisTextColor = isDark ? '#7e8ba6' : '#576582';
  const axisDomainColor = isDark ? '#283552' : '#b8c3d9';
  const barColor = isDark ? '#10b97a' : '#059662';
  const barHoverColor = isDark ? '#2dd496' : '#10b97a';
  const emptyBarColor = isDark ? '#18233d' : '#d5dce9';
  const valueLabelColor = isDark ? '#b8c3d9' : '#283552';

  const chartGeometry = useMemo(() => {
    const maxVal = buckets.reduce((acc, d) => (d.totalXof > acc ? d.totalXof : acc), 0);
    const { yMax, ticks: yTicks } = computeNiceScale(maxVal, 4);

    const padding = 0.32;
    const step = innerWidth / Math.max(1, buckets.length + padding);
    const bandWidth = Math.max(4, step * (1 - padding));
    const bandXByKey = new Map<string, number>();
    buckets.forEach((b, idx) => {
      bandXByKey.set(b.key, step * padding + idx * step);
    });

    const x = (key: string) => bandXByKey.get(key) ?? 0;
    const y = (val: number) => {
      const safe = Number.isFinite(val) ? val : 0;
      return innerHeight - (safe / (yMax || 1)) * innerHeight;
    };

    return { x, y, yTicks, bandwidth: bandWidth };
  }, [buckets, innerWidth, innerHeight]);

  const { x, y, yTicks, bandwidth } = chartGeometry;

  return (
    <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-950 dark:text-white leading-tight">
            {t(lang, 'salesPerformance')}
          </h3>
          <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
            {windowSalesCount} {t(lang, 'salesLabel').toLowerCase()} ·{' '}
            <span className="font-bold text-emerald-700 dark:text-emerald-400">
              {formatXof(windowTotalXof)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => {
              setGranularity('week');
              setHovered(null);
            }}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
              granularity === 'week'
                ? 'bg-indigo-600 text-white dark:bg-amber-400 dark:text-slate-950 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t(lang, 'byWeek')}
          </button>
          <button
            type="button"
            onClick={() => {
              setGranularity('month');
              setHovered(null);
            }}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
              granularity === 'month'
                ? 'bg-indigo-600 text-white dark:bg-amber-400 dark:text-slate-950 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t(lang, 'byMonth')}
          </button>
        </div>
      </div>

      <div ref={containerRef} className="relative w-full overflow-hidden">
        <svg
          role="img"
          aria-label={t(lang, 'salesPerformance')}
          viewBox={`0 0 ${width} ${height}`}
          width={width}
          height={height}
          className="w-full h-[150px] block select-none"
        >
          <g transform={`translate(${margin.left},${margin.top})`}>
            {/* Horizontal grid lines & Y axis labels */}
            {yTicks.map((tickVal) => {
              const tickY = y(tickVal);
              return (
                <g key={tickVal} transform={`translate(0,${tickY})`}>
                  <line
                    x1={0}
                    x2={innerWidth}
                    y1={0}
                    y2={0}
                    stroke={gridColor}
                    strokeDasharray="2,2"
                  />
                  <text
                    x={-6}
                    y={3.5}
                    textAnchor="end"
                    fill={axisTextColor}
                    fontSize={10}
                    fontFamily="JetBrains Mono, ui-monospace, monospace"
                  >
                    {formatShortXof(tickVal)}
                  </text>
                </g>
              );
            })}

            {/* X axis baseline & labels */}
            <line
              x1={0}
              x2={innerWidth}
              y1={innerHeight}
              y2={innerHeight}
              stroke={axisDomainColor}
            />

            {buckets.map((bucket, idx) => {
              const bx = x(bucket.key) ?? 0;
              const staggerSpan = 0.28;
              const barDelay = buckets.length > 1 ? (idx / (buckets.length - 1)) * staggerSpan : 0;
              const localRaw = Math.max(
                0,
                Math.min(1, (animProgress - barDelay) / (1 - staggerSpan))
              );
              const eased = 1 - Math.pow(1 - localRaw, 3);

              const targetHeight =
                bucket.totalXof > 0 ? Math.max(3, innerHeight - y(bucket.totalXof)) : 3;
              const currentHeight = bucket.totalXof > 0 ? targetHeight * eased : 3;
              const currentY = innerHeight - currentHeight;
              const isHovered = hovered?.bucket.key === bucket.key;
              const fill =
                bucket.totalXof > 0
                  ? isHovered
                    ? barHoverColor
                    : barColor
                  : emptyBarColor;

              const tooltipX = bx + margin.left + bandwidth / 2;
              const tooltipY =
                (bucket.totalXof > 0 ? y(bucket.totalXof) : innerHeight - 3) + margin.top;

              return (
                <g key={bucket.key}>
                  <rect
                    className="sales-bar cursor-pointer transition-colors duration-150"
                    x={bx}
                    width={bandwidth}
                    y={currentY}
                    height={Math.max(0, currentHeight)}
                    rx={4}
                    fill={fill}
                    onMouseEnter={() => setHovered({ bucket, x: tooltipX, y: tooltipY })}
                    onMouseLeave={() => setHovered(null)}
                    onClick={() =>
                      setHovered((prev) =>
                        prev?.bucket.key === bucket.key
                          ? null
                          : { bucket, x: tooltipX, y: tooltipY }
                      )
                    }
                  />

                  {innerWidth >= 340 && bucket.totalXof > 0 && (
                    <text
                      x={bx + bandwidth / 2}
                      y={Math.max(10, innerHeight - targetHeight - 4)}
                      textAnchor="middle"
                      fill={valueLabelColor}
                      fontSize={9.5}
                      fontWeight={700}
                      fontFamily="JetBrains Mono, ui-monospace, monospace"
                      opacity={eased}
                      className="pointer-events-none"
                    >
                      {formatShortXof(bucket.totalXof)}
                    </text>
                  )}

                  <text
                    x={bx + bandwidth / 2}
                    y={innerHeight + 14}
                    textAnchor="middle"
                    fill={axisTextColor}
                    fontSize={10}
                    fontWeight={600}
                  >
                    {bucket.label}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        {hovered && (
          <div
            style={{
              left: `${Math.min(Math.max(hovered.x, 76), containerWidth - 76)}px`,
              top: `${Math.max(4, hovered.y - 52)}px`,
              transform: 'translateX(-50%)',
            }}
            className="pointer-events-none absolute z-10 px-2.5 py-1.5 rounded-xl bg-slate-950 dark:bg-slate-800 text-white border border-slate-700 text-xs whitespace-nowrap shadow-md"
          >
            <p className="font-semibold text-slate-200">{hovered.bucket.tooltipTitle}</p>
            <p className="font-mono font-bold text-emerald-400 tabular-nums">
              {formatXof(hovered.bucket.totalXof)}
            </p>
            <p className="font-mono text-slate-400 tabular-nums">
              {hovered.bucket.count} vente{hovered.bucket.count > 1 ? 's' : ''} ·{' '}
              {formatGrams(hovered.bucket.pureGrams, 2)} pur
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
