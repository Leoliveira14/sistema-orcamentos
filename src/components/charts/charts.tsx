import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { cn } from '@/lib/utils';

// Gráficos SVG leves, sem dependências: barras/linhas finas, grelha discreta,
// tooltip ao passar o rato e legenda sempre visível para ≥ 2 séries.

export const SERIES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];

function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => setW(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / exp;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return nice * exp;
}

export function Legend({ items, className }: { items: { label: string; color: string; value?: ReactNode }[]; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600', className)}>
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: i.color }} />
          {i.label}
          {i.value !== undefined && <span className="font-medium text-slate-900 tabular-nums">{i.value}</span>}
        </span>
      ))}
    </div>
  );
}

function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const left = Math.min(Math.max(x, 70), width - 70);
  return (
    <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-popover" style={{ left, top: y - 8 }}>
      {children}
    </div>
  );
}

interface LineSeries {
  name: string;
  color: string;
  values: number[];
}

/** Linhas com área suave e cruz de leitura. Um único eixo Y. */
export function LineChart({ labels, series, height = 240, format }: { labels: string[]; series: LineSeries[]; height?: number; format: (v: number) => string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { top: 12, right: 20, bottom: 26, left: 68 };
  const w = Math.max(0, width - pad.left - pad.right);
  const h = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const step = labels.length > 1 ? w / (labels.length - 1) : 0;
  const x = (i: number) => pad.left + i * step;
  const y = (v: number) => pad.top + h - (v / max) * h;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={`Gráfico de linhas: ${series.map((s) => s.name).join(', ')}`}>
          <defs>
            {series.map((s, si) => (
              <linearGradient key={si} id={`lg-${si}-${s.color.slice(1)}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.16} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="#eef0f3" />
              <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-slate-400 text-[10.5px] tabular-nums">
                {format(t)}
              </text>
            </g>
          ))}
          {labels.map((l, i) => (
            <text key={l} x={x(i)} y={height - 8} textAnchor={labels.length > 1 && i === 0 ? 'start' : labels.length > 1 && i === labels.length - 1 ? 'end' : 'middle'} className="fill-slate-500 text-[11px]">
              {l}
            </text>
          ))}
          {series.map((s, si) => {
            const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' ');
            const area = `${d} L${x(s.values.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
            return (
              <g key={si}>
                <path d={area} fill={`url(#lg-${si}-${s.color.slice(1)})`} />
                <path d={d} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              </g>
            );
          })}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + h} stroke="#cbd5e1" strokeDasharray="3 3" />
              {series.map((s, si) => (
                <circle key={si} cx={x(hover)} cy={y(s.values[hover])} r={4.5} fill={s.color} stroke="#fff" strokeWidth={2} />
              ))}
            </g>
          )}
          {labels.map((_, i) => (
            <rect
              key={i}
              x={x(i) - (step || w) / 2}
              y={pad.top}
              width={step || w}
              height={h}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onTouchStart={() => setHover(i)}
            />
          ))}
        </svg>
      )}
      {hover !== null && width > 0 && (
        <Tooltip x={x(hover)} y={Math.min(...series.map((s) => y(s.values[hover])))} width={width}>
          <p className="mb-1 font-medium text-slate-900">{labels[hover]}</p>
          {series.map((s) => (
            <p key={s.name} className="flex items-center gap-2 whitespace-nowrap text-slate-600">
              <span className="size-2 rounded-full" style={{ background: s.color }} />
              {s.name}
              <span className="ml-auto pl-3 font-medium text-slate-900 tabular-nums">{format(s.values[hover])}</span>
            </p>
          ))}
        </Tooltip>
      )}
    </div>
  );
}

/** Barras verticais agrupadas (até 3 séries). */
export function GroupedBarChart({ labels, series, height = 240, format }: { labels: string[]; series: LineSeries[]; height?: number; format: (v: number) => string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { top: 12, right: 8, bottom: 26, left: 44 };
  const w = Math.max(0, width - pad.left - pad.right);
  const h = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const band = labels.length ? w / labels.length : 0;
  const gap = 2;
  const barW = Math.max(4, Math.min(22, (band * 0.6 - gap * (series.length - 1)) / series.length));
  const groupW = barW * series.length + gap * (series.length - 1);
  const y = (v: number) => pad.top + h - (v / max) * h;
  const ticks = [0, 0.5, 1].map((t) => t * max);
  const r = Math.min(4, barW / 2);

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={`Gráfico de barras: ${series.map((s) => s.name).join(', ')}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="#eef0f3" />
              <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-slate-400 text-[10.5px] tabular-nums">
                {format(t)}
              </text>
            </g>
          ))}
          {labels.map((l, i) => {
            const gx = pad.left + i * band + (band - groupW) / 2;
            return (
              <g key={l} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onTouchStart={() => setHover(i)}>
                <rect x={pad.left + i * band} y={pad.top} width={band} height={h} fill={hover === i ? '#f6f7f9' : 'transparent'} />
                {series.map((s, si) => {
                  const v = s.values[i];
                  const bh = Math.max(0, pad.top + h - y(v));
                  const bx = gx + si * (barW + gap);
                  const by = y(v);
                  if (bh <= 0) return null;
                  const rr = Math.min(r, bh);
                  const d = `M${bx},${by + bh} L${bx},${by + rr} Q${bx},${by} ${bx + rr},${by} L${bx + barW - rr},${by} Q${bx + barW},${by} ${bx + barW},${by + rr} L${bx + barW},${by + bh} Z`;
                  return <path key={si} d={d} fill={s.color} />;
                })}
                <text x={pad.left + i * band + band / 2} y={height - 8} textAnchor="middle" className="fill-slate-500 text-[11px]">
                  {l}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && width > 0 && (
        <Tooltip x={pad.left + hover * band + band / 2} y={y(Math.max(...series.map((s) => s.values[hover])))} width={width}>
          <p className="mb-1 font-medium text-slate-900">{labels[hover]}</p>
          {series.map((s) => (
            <p key={s.name} className="flex items-center gap-2 whitespace-nowrap text-slate-600">
              <span className="size-2 rounded-full" style={{ background: s.color }} />
              {s.name}
              <span className="ml-auto pl-3 font-medium text-slate-900 tabular-nums">{format(s.values[hover])}</span>
            </p>
          ))}
        </Tooltip>
      )}
    </div>
  );
}

/** Barras horizontais com rótulos diretos (ranking por categoria). */
export function HorizontalBars({ data, format }: { data: { label: string; value: number; color: string; sub?: string }[]; format: (v: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const [hover, setHover] = useState<number | null>(null);
  return (
    <ul className="space-y-3">
      {data.map((d, i) => (
        <li key={d.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className="group">
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="flex min-w-0 items-center gap-2 text-slate-700">
              <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: d.color }} />
              <span className="truncate">{d.label}</span>
            </span>
            <span className="shrink-0 font-medium text-slate-900 tabular-nums">{format(d.value)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${(d.value / max) * 100}%`, background: d.color, opacity: hover === null || hover === i ? 1 : 0.45 }} />
          </div>
          {d.sub && <p className="mt-1 text-[11px] text-slate-400">{d.sub}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Donut com 2 px de separação entre segmentos e valor central. */
export function DonutChart({ data, size = 180, thickness = 22, center }: { data: { label: string; value: number; color: string }[]; size?: number; thickness?: number; center?: ReactNode }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = data.reduce((s, d) => s + d.value, 0);
  const r = size / 2 - thickness / 2 - 2;
  const c = 2 * Math.PI * r;
  const gapLen = data.filter((d) => d.value > 0).length > 1 ? 2 : 0;
  let offset = 0;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img" aria-label="Gráfico circular">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f1f3f6" strokeWidth={thickness} />
        {total > 0 &&
          data.map((d, i) => {
            const len = (d.value / total) * c;
            const seg = Math.max(0, len - gapLen);
            const el = (
              <circle
                key={d.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={d.color}
                strokeWidth={hover === i ? thickness + 4 : thickness}
                strokeDasharray={`${seg} ${c - seg}`}
                strokeDashoffset={-offset}
                className="cursor-pointer transition-all duration-200"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              />
            );
            offset += len;
            return el;
          })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        {hover !== null ? (
          <>
            <span className="text-xl font-semibold text-slate-900 tabular-nums">{data[hover].value}</span>
            <span className="text-xs text-slate-500">{data[hover].label}</span>
          </>
        ) : (
          center
        )}
      </div>
    </div>
  );
}
