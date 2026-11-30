import { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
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
      bucket.totalXof += tx.totalXof;
      bucket.count += 1;
      bucket.pureGrams += tx.netPureWeightGrams;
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
      bucket.totalXof += tx.totalXof;
      bucket.count += 1;
      bucket.pureGrams += tx.netPureWeightGrams;
    }
  }

  return buckets;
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

  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(640);

  const activeSales = useMemo(
    () => transactions.filter((t) => t.status === 'active' && t.type === 'sell'),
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
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const isDark = theme === 'dark';
    const width = containerWidth;
    const height = 185;
    const margin = { top: 14, right: 10, bottom: 24, left: 46 };
    const innerWidth = Math.max(120, width - margin.left - margin.right);
    const innerHeight = height - margin.top - margin.bottom;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    svg.attr('viewBox', `0 0 ${width} ${height}`).attr('width', width).attr('height', height);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const maxVal = d3.max(buckets, (d) => d.totalXof) ?? 0;
    const yMax = maxVal > 0 ? maxVal * 1.15 : 100_000;

    const x = d3
      .scaleBand<string>()
      .domain(buckets.map((d) => d.key))
      .range([0, innerWidth])
      .padding(0.32);

    const y = d3.scaleLinear().domain([0, yMax]).nice(4).range([innerHeight, 0]);

    const gridColor = isDark ? '#1e293b' : '#f1f5f9';
    const axisTextColor = isDark ? '#94a3b8' : '#64748b';
    const barColor = isDark ? '#10b981' : '#047857';
    const barHoverColor = isDark ? '#34d399' : '#059669';
    const emptyBarColor = isDark ? '#1e293b' : '#e2e8f0';

    // Horizontal grid lines
    g.append('g')
      .call(
        d3
          .axisLeft(y)
          .ticks(4)
          .tickSize(-innerWidth)
          .tickFormat(() => '')
      )
      .call((sel) => sel.select('.domain').remove())
      .call((sel) =>
        sel.selectAll('.tick line').attr('stroke', gridColor).attr('stroke-dasharray', '2,2')
      );

    // Y Axis
    g.append('g')
      .call(
        d3
          .axisLeft(y)
          .ticks(4)
          .tickSize(0)
          .tickFormat((d) => formatShortXof(Number(d)))
      )
      .call((sel) => sel.select('.domain').remove())
      .call((sel) =>
        sel
          .selectAll('text')
          .attr('fill', axisTextColor)
          .attr('font-size', '10px')
          .attr('font-family', 'JetBrains Mono, ui-monospace, monospace')
          .attr('dx', '-4')
      );

    // X Axis
    const labelByKey = new Map(buckets.map((b) => [b.key, b.label]));
    g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(
        d3
          .axisBottom(x)
          .tickSize(0)
          .tickFormat((k) => labelByKey.get(String(k)) ?? String(k))
      )
      .call((sel) => sel.select('.domain').attr('stroke', isDark ? '#334155' : '#cbd5e1'))
      .call((sel) =>
        sel
          .selectAll('text')
          .attr('fill', axisTextColor)
          .attr('font-size', '10px')
          .attr('font-weight', '600')
          .attr('dy', '10')
      );

    // Bars
    const bars = g
      .selectAll<SVGRectElement, SalesBucket>('rect.sales-bar')
      .data(buckets, (d) => d.key)
      .join('rect')
      .attr('class', 'sales-bar')
      .attr('x', (d) => x(d.key) ?? 0)
      .attr('width', x.bandwidth())
      .attr('rx', 4)
      .attr('y', innerHeight)
      .attr('height', 0)
      .attr('fill', (d) => (d.totalXof > 0 ? barColor : emptyBarColor))
      .style('cursor', 'pointer');

    bars
      .transition()
      .duration(260)
      .attr('y', (d) => (d.totalXof > 0 ? y(d.totalXof) : innerHeight - 3))
      .attr('height', (d) => (d.totalXof > 0 ? Math.max(3, innerHeight - y(d.totalXof)) : 3));

    // Value labels above non-zero bars on wider viewports
    if (innerWidth >= 340) {
      g.selectAll<SVGTextElement, SalesBucket>('text.bar-value')
        .data(buckets.filter((d) => d.totalXof > 0))
        .join('text')
        .attr('class', 'bar-value')
        .attr('x', (d) => (x(d.key) ?? 0) + x.bandwidth() / 2)
        .attr('y', (d) => Math.max(10, y(d.totalXof) - 4))
        .attr('text-anchor', 'middle')
        .attr('fill', isDark ? '#cbd5e1' : '#334155')
        .attr('font-size', '9.5px')
        .attr('font-weight', '700')
        .attr('font-family', 'JetBrains Mono, ui-monospace, monospace')
        .text((d) => formatShortXof(d.totalXof));
    }

    // Hover & touch interaction
    bars
      .on('mouseenter', function (_event, d) {
        d3.select(this).attr('fill', d.totalXof > 0 ? barHoverColor : emptyBarColor);
        const bx = (x(d.key) ?? 0) + margin.left + x.bandwidth() / 2;
        const by = (d.totalXof > 0 ? y(d.totalXof) : innerHeight - 3) + margin.top;
        setHovered({ bucket: d, x: bx, y: by });
      })
      .on('mouseleave', function (_event, d) {
        d3.select(this).attr('fill', d.totalXof > 0 ? barColor : emptyBarColor);
        setHovered(null);
      })
      .on('click', (_event, d) => {
        const bx = (x(d.key) ?? 0) + margin.left + x.bandwidth() / 2;
        const by = (d.totalXof > 0 ? y(d.totalXof) : innerHeight - 3) + margin.top;
        setHovered((prev) => (prev?.bucket.key === d.key ? null : { bucket: d, x: bx, y: by }));
      });
  }, [buckets, containerWidth, theme]);

  return (
    <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-950 dark:text-white leading-tight">
            {t(lang, 'salesPerformance')} (
            {granularity === 'week' ? t(lang, 'last8Weeks') : t(lang, 'last6Months')})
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
            className={`min-h-[34px] px-3 rounded-lg text-xs font-bold whitespace-nowrap ${
              granularity === 'week'
                ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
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
            className={`min-h-[34px] px-3 rounded-lg text-xs font-bold whitespace-nowrap ${
              granularity === 'month'
                ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t(lang, 'byMonth')}
          </button>
        </div>
      </div>

      <div ref={containerRef} className="relative w-full overflow-hidden">
        <svg
          ref={svgRef}
          role="img"
          aria-label="Graphique des performances de vente"
          className="w-full h-[185px] block select-none"
        />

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
      <p className="text-[11px] text-slate-400 dark:text-slate-500">
        Touchez une barre pour afficher le détail de la période.
      </p>
    </div>
  );
}
