import { useRef, type ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Baris daftar yang bisa digeser ke kiri (sentuh) atau dibuka lewat tombol untuk menampilkan aksi di kanan.
 * Aksi disembunyikan dengan `visibility` saat tertutup supaya tidak bisa difokus atau diklik.
 */
export function SwipeRow({ open, onOpenChange, actionsWidth, actions, children }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  actionsWidth: number
  actions?: ReactNode
  children: ReactNode
}) {
  const x0 = useRef<number | null>(null)
  const swipeable = !!actions
  return (
    <div
      className="relative overflow-hidden border-t border-border/70 first:border-t-0"
      onTouchStart={(e) => { x0.current = e.touches[0].clientX }}
      onTouchEnd={(e) => {
        if (x0.current === null || !swipeable) return
        const dx = e.changedTouches[0].clientX - x0.current
        x0.current = null
        if (dx < -40) onOpenChange(true)
        else if (dx > 40) onOpenChange(false)
      }}
    >
      <div className="flex items-center bg-card transition-transform duration-200" style={{ transform: open && swipeable ? `translateX(-${actionsWidth}px)` : undefined }}>{children}</div>
      {swipeable && (
        <div className={cn("absolute inset-y-0 right-0 flex", open ? "visible" : "invisible")} style={{ width: actionsWidth }}>{actions}</div>
      )}
    </div>
  )
}
