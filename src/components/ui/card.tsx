import type { ComponentProps } from "react"
import { cn } from "@/lib/utils"

/** Pembuat blok kecil: satu elemen + kelas dasar, kelas tambahan digabung. */
const block = <T extends "div" | "h3" | "p">(tag: T, base: string) => {
  const Tag = tag as "div"
  return function Block({ className, ...rest }: ComponentProps<T>) {
    return <Tag className={cn(base, className)} {...(rest as ComponentProps<"div">)} />
  }
}

export const Card = block("div", "relative rounded-3xl border bg-card text-card-foreground shadow-soft")
export const CardHeader = block("div", "flex flex-col space-y-1.5 p-5 sm:p-6")
export const CardTitle = block("h3", "font-display text-lg font-semibold leading-tight tracking-tight")
export const CardDescription = block("p", "text-sm text-muted-foreground")
export const CardContent = block("div", "p-5 pt-0 sm:p-6 sm:pt-0")
export const CardFooter = block("div", "flex items-center p-5 pt-0 sm:p-6 sm:pt-0")
