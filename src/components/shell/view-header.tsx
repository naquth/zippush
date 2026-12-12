import type { ReactNode } from "react"

/** Judul besar ala layar native. `eyebrow` dipertahankan di API tapi tidak ditampilkan. */
export function ViewHeader({ title, subtitle, right }: { eyebrow?: string; title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-[32px] font-semibold leading-tight tracking-[-0.02em] sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-xl text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  )
}

/** Label kecil untuk judul seksi (kalimat biasa, bukan kapital). */
export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>
}
