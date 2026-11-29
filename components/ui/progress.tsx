"use client"

import type { ComponentProps } from "react"
import { Indicator, Root } from "@radix-ui/react-progress"
import { cn } from "@/lib/utils"

export function Progress({ className, value, ...rest }: ComponentProps<typeof Root>) {
  const offset = 100 - (value ?? 0)
  return (
    <Root className={cn("relative h-2.5 w-full overflow-hidden rounded-full bg-secondary", className)} value={value} {...rest}>
      <Indicator
        className="h-full w-full flex-1 rounded-full bg-brand transition-transform duration-300"
        style={{ transform: `translateX(-${offset}%)` }}
      />
    </Root>
  )
}
