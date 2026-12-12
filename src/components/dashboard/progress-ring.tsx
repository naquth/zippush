import { cn } from "@/lib/utils"

/** Cincin progres solid biru, trek tint aksen. */
export function ProgressRing({ value, size = 56, stroke = 5, className }: { value: number; size?: number; stroke?: number; className?: string }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.min(100, Math.max(0, value))
  return (
    <div className={cn("relative shrink-0", className)} style={{ width: size, height: size }} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} style={{ stroke: "var(--accent)" }} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round"
          style={{ stroke: "var(--primary)" }} strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)}
          className="transition-[stroke-dashoffset] duration-300"
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-xs font-medium tabular-nums">{Math.round(v)}%</span>
    </div>
  )
}
