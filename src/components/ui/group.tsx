import type { ComponentProps } from "react"
import { cn } from "@/lib/utils"

/** Grup inset ala pengaturan native: satu kartu, baris dipisah garis tipis. */
export function Group({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn("overflow-hidden rounded-2xl bg-card", className)} {...rest} />
}

const rowCls = "flex min-h-[46px] w-full items-center gap-3 border-t border-border/70 px-4 text-left text-[15px] first:border-t-0"

export function Row({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn(rowCls, className)} {...rest} />
}

export function RowButton({ className, type = "button", ...rest }: ComponentProps<"button">) {
  return <button type={type} className={cn(rowCls, "transition-colors hover:bg-secondary disabled:pointer-events-none disabled:opacity-50", className)} {...rest} />
}
