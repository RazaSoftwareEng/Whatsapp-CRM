"use client";

import { useEffect, useRef, useState } from "react";

export type ChartPoint = { label: string; value: number };

const MIN_PX_PER_LABEL = 56; // enough room for a "Nov 14"-style label plus breathing space

/** A small dependency-free line chart (no charting library) — real data only,
 * a hover shows the exact point's label + value. Axis labels are plain HTML
 * (not SVG <text>) so they stay a fixed, legible size however narrow the
 * card gets, and how many are shown adapts to the card's actual measured
 * width so they never crowd or overlap. */
export function SimpleLineChart({
  data,
  color = "var(--indigo)",
  height = 200,
}: {
  data: ChartPoint[];
  color?: string;
  height?: number;
}) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setContainerWidth(w);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const width = 600; // viewBox units — scales to container via CSS width 100%
  const padding = { top: 16, right: 12, bottom: 8, left: 12 };
  const innerWidth = width - padding.left - padding.right;
  const innerHeight = height - padding.top - padding.bottom;

  const maxValue = Math.max(1, ...data.map((d) => d.value));
  const stepX = data.length > 1 ? innerWidth / (data.length - 1) : 0;

  const points = data.map((d, i) => ({
    x: padding.left + i * stepX,
    y: padding.top + innerHeight - (d.value / maxValue) * innerHeight,
    ...d,
  }));

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const areaPath = `${linePath} L${points[points.length - 1]?.x ?? 0},${padding.top + innerHeight} L${points[0]?.x ?? 0},${padding.top + innerHeight} Z`;

  // How many labels actually fit the card's measured width — falls back to a
  // conservative 3 before the first real measurement comes in.
  const maxLabels = containerWidth ? Math.max(2, Math.floor(containerWidth / MIN_PX_PER_LABEL)) : 3;
  const labelEvery = Math.max(1, Math.ceil(data.length / maxLabels));

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center text-sm" style={{ height, color: "var(--text-faint)" }}>
        No data for this range yet.
      </div>
    );
  }

  return (
    <div ref={containerRef}>
      <div className="relative" style={{ height }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-full w-full"
          preserveAspectRatio="none"
          onMouseLeave={() => setHoverIndex(null)}
        >
          <defs>
            <linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.25" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill="url(#chart-fill)" stroke="none" />
          <path d={linePath} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          {points.map((p, i) => (
            <rect
              key={i}
              x={p.x - stepX / 2}
              y={0}
              width={Math.max(stepX, 1)}
              height={height}
              fill="transparent"
              onMouseEnter={() => setHoverIndex(i)}
            />
          ))}
          {hoverIndex !== null && (
            <>
              <line
                x1={points[hoverIndex].x}
                x2={points[hoverIndex].x}
                y1={padding.top}
                y2={padding.top + innerHeight}
                stroke="var(--border)"
                strokeDasharray="3 3"
              />
              <circle cx={points[hoverIndex].x} cy={points[hoverIndex].y} r={4} fill={color} />
            </>
          )}
        </svg>
        {hoverIndex !== null && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-lg border px-2.5 py-1.5 text-xs shadow-md"
            style={{
              left: `${(points[hoverIndex].x / width) * 100}%`,
              top: `${(points[hoverIndex].y / height) * 100}%`,
              background: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          >
            <p className="font-medium">{points[hoverIndex].label}</p>
            <p style={{ color }}>{points[hoverIndex].value}</p>
          </div>
        )}
      </div>

      {/* Axis labels — plain HTML, positioned by percentage, so they stay a
          fixed real font-size no matter how narrow the chart gets; clipped
          so a stray edge label never forces the page to scroll sideways. */}
      <div className="relative mt-1 h-4 overflow-hidden">
        {points.map((p, i) => {
          if (i % labelEvery !== 0) return null;
          // Keep the first/last labels fully inside the card instead of
          // centering them on the very edge (which would clip half the text).
          const align = i === 0 ? "left-0" : i === points.length - 1 ? "right-0" : "";
          return (
            <span
              key={i}
              className={`absolute whitespace-nowrap text-[10px] ${align || "-translate-x-1/2"}`}
              style={align ? { color: "var(--text-faint)" } : { left: `${(p.x / width) * 100}%`, color: "var(--text-faint)" }}
            >
              {p.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}
