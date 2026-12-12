'use client'

// Speed over a race or timed test, second by second: net wpm (your running
// average) and raw wpm (each second's burst), with a mark wherever you made a
// mistake. Plain SVG: it's two lines, not worth a chart library.

import { useEffect, useRef, useState } from 'react'
import type { SecondStat } from '@/lib/runStats'

const HEIGHT = 200
const PAD = { top: 10, right: 12, bottom: 24, left: 34 }

/** A round top for the y-axis and the step between gridlines (about 4 of them) */
function yScale(max: number): { top: number; step: number } {
  const steps = [5, 10, 20, 25, 50, 100]
  const step = steps.find((s) => max / s <= 4) ?? Math.ceil(max / 400) * 100
  return { top: Math.max(step, Math.ceil(max / step) * step), step }
}

const path = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('')

export function SpeedChart({ data }: { data: SecondStat[] }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [hover, setHover] = useState<number | null>(null)

  // Drawn at its real width so text and line weights stay crisp
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  if (data.length === 0) return null
  const last = data[data.length - 1].second
  const first = data.length > 1 ? data[0].second : 0
  const { top, step } = yScale(Math.max(10, ...data.map((d) => Math.max(d.wpm, d.raw))))
  const plotW = Math.max(0, width - PAD.left - PAD.right)
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const x = (s: number) => PAD.left + (last === first ? plotW / 2 : ((s - first) / (last - first)) * plotW)
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH

  const yTicks: number[] = []
  for (let v = 0; v <= top; v += step) yTicks.push(v)
  // About one x label per 70px, on whole seconds
  const every = Math.max(1, Math.ceil((last - first) / Math.max(1, plotW / 70)))
  const xTicks = data.filter((d, i) => i === data.length - 1 || (Math.round(d.second) % every === 0 && last - d.second >= every / 2))

  const onMove = (ev: React.PointerEvent<SVGRectElement>) => {
    const svg = ev.currentTarget.ownerSVGElement
    if (!svg) return
    const px = ev.clientX - svg.getBoundingClientRect().left
    let best = 0
    for (let i = 1; i < data.length; i++) if (Math.abs(x(data[i].second) - px) < Math.abs(x(data[best].second) - px)) best = i
    setHover(best)
  }

  const h = hover !== null ? data[hover] : null
  const tipLeft = h ? Math.min(Math.max(x(h.second), 70), width - 70) : 0

  return (
    <figure className="w-full text-left">
      <figcaption className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">Speed over time</span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="16" height="8" aria-hidden="true"><line x1="0" y1="4" x2="16" y2="4" className="stroke-primary" strokeWidth="2" strokeLinecap="round" /></svg>
          wpm
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="16" height="8" aria-hidden="true"><line x1="0" y1="4" x2="16" y2="4" stroke="hsl(var(--muted-foreground))" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" /></svg>
          raw
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden="true"><ErrorMark cx={5} cy={5} /></svg>
          mistakes
        </span>
      </figcaption>
      <div ref={wrapRef} className="relative" style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg width={width} height={HEIGHT} role="img" aria-label={`Speed over ${Math.round(last)} seconds, ending at ${Math.round(data[data.length - 1].wpm)} wpm`} className="block overflow-visible">
            {/* Gridlines and y labels */}
            {yTicks.map((v) => (
              <g key={v}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} stroke="hsl(var(--border))" strokeWidth="1" />
                <text x={PAD.left - 6} y={y(v)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[10px] tabular-nums">{v}</text>
              </g>
            ))}
            {xTicks.map((d) => (
              <text key={d.second} x={x(d.second)} y={HEIGHT - 6} textAnchor="middle" className="fill-muted-foreground text-[10px] tabular-nums">
                {Math.round(d.second)}s
              </text>
            ))}

            <path d={path(data.map((d) => [x(d.second), y(d.raw)]))} fill="none" stroke="hsl(var(--muted-foreground))" strokeOpacity="0.45" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            <path d={path(data.map((d) => [x(d.second), y(d.wpm)]))} fill="none" className="stroke-primary" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {data.length === 1 && <circle cx={x(data[0].second)} cy={y(data[0].wpm)} r="3" className="fill-primary" />}

            {/* Mistakes sit on the raw line: that's the second's own typing */}
            {data.map((d) => d.errors > 0 && <ErrorMark key={d.second} cx={x(d.second)} cy={y(d.raw)} />)}

            {h && (
              <g pointerEvents="none">
                <line x1={x(h.second)} x2={x(h.second)} y1={PAD.top} y2={PAD.top + plotH} stroke="hsl(var(--foreground))" strokeOpacity="0.25" strokeWidth="1" />
                <circle cx={x(h.second)} cy={y(h.raw)} r="4" fill="hsl(var(--card))" stroke="hsl(var(--muted-foreground))" strokeWidth="2" />
                <circle cx={x(h.second)} cy={y(h.wpm)} r="4" fill="hsl(var(--card))" className="stroke-primary" strokeWidth="2" />
              </g>
            )}
            {/* Hit area bigger than the lines */}
            <rect
              x={PAD.left - 8}
              y={0}
              width={plotW + 16}
              height={HEIGHT}
              fill="transparent"
              onPointerMove={onMove}
              onPointerDown={onMove}
              onPointerLeave={() => setHover(null)}
            />
          </svg>
        )}
        {h && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md border bg-popover px-2.5 py-1.5 text-xs shadow-md"
            style={{ left: tipLeft }}
          >
            <p className="font-medium text-foreground tabular-nums">{Math.round(h.second * 10) / 10}s</p>
            <p className="tabular-nums text-foreground">{Math.round(h.wpm)} wpm · <span className="text-muted-foreground">{Math.round(h.raw)} raw</span></p>
            <p className="tabular-nums text-muted-foreground">{h.errors === 0 ? 'no mistakes' : h.errors === 1 ? '1 mistake' : `${h.errors} mistakes`}</p>
          </div>
        )}
      </div>
      {/* The same numbers for screen readers */}
      <table className="sr-only">
        <caption>Speed by second</caption>
        <thead><tr><th>Second</th><th>wpm</th><th>raw</th><th>mistakes</th></tr></thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.second}><td>{Math.round(d.second * 10) / 10}</td><td>{Math.round(d.wpm)}</td><td>{Math.round(d.raw)}</td><td>{d.errors}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

/** A small cross: shape as well as colour, so it reads without the red */
function ErrorMark({ cx, cy }: { cx: number; cy: number }) {
  const r = 3.5
  return (
    <path
      d={`M${cx - r},${cy - r}L${cx + r},${cy + r}M${cx + r},${cy - r}L${cx - r},${cy + r}`}
      stroke="hsl(var(--destructive))"
      strokeWidth="2"
      strokeLinecap="round"
      pointerEvents="none"
    />
  )
}
