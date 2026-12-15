import type { Scenario } from "@/domain/forecast";

const W = 600, H = 220, PAD = 10;
/**
 * Two lines on one axis. Expected is solid, cautious is dashed, so the difference never relies on colour alone.
 * The SVG stretches to the width, so text and the marker for the lowest point are drawn in HTML on top.
 */
export function ForecastChart({ expected, cautious, keepMinor, fmt }: { expected: Scenario; cautious: Scenario; keepMinor: number; fmt: (minor: number) => string }) {
  const all = [...expected.points, ...cautious.points].map((p) => p.balanceMinor);
  const hi = Math.max(...all, keepMinor, 0), lo = Math.min(...all, 0);
  const span = hi - lo || 1;
  const n = expected.points.length - 1 || 1;
  const x = (i: number) => (i / n) * W;
  const y = (v: number) => PAD + ((hi - v) / span) * (H - 2 * PAD);
  const path = (s: Scenario) => s.points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(p.balanceMinor).toFixed(1)}`).join(" ");
  const li = expected.points.findIndex((p) => p.date === expected.lowest.date);
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm text-ink-soft"><span>Highest {fmt(hi)}</span><span>Lowest {fmt(lo)}</span></div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-56 w-full rounded-2xl bg-paper" aria-hidden="true" focusable="false">
          {lo < 0 && <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke="#c0392b" strokeWidth="1.5" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />}
          {keepMinor > 0 && <line x1="0" x2={W} y1={y(keepMinor)} y2={y(keepMinor)} stroke="#7a4d00" strokeWidth="1.5" strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />}
          <path d={path(cautious)} fill="none" stroke="#c0392b" strokeWidth="2.5" strokeDasharray="7 5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path d={path(expected)} fill="none" stroke="#5b3cf0" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span aria-hidden="true" className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-violet" style={{ left: `${(li / n) * 100}%`, top: `${(y(expected.lowest.balanceMinor) / H) * 100}%` }} />
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm font-bold">
        <li className="flex items-center gap-2"><svg width="28" height="6" aria-hidden="true"><line x1="0" x2="28" y1="3" y2="3" stroke="#5b3cf0" strokeWidth="3" /></svg>Expected</li>
        <li className="flex items-center gap-2"><svg width="28" height="6" aria-hidden="true"><line x1="0" x2="28" y1="3" y2="3" stroke="#c0392b" strokeWidth="2.5" strokeDasharray="7 5" /></svg>Cautious</li>
        {lo < 0 && <li className="flex items-center gap-2 text-coral-deep"><svg width="28" height="6" aria-hidden="true"><line x1="0" x2="28" y1="3" y2="3" stroke="#c0392b" strokeWidth="1.5" strokeDasharray="2 4" /></svg>Zero</li>}
      </ul>
    </div>
  );
}
