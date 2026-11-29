"use client"

import type { ComponentProps } from "react"
import { Root, Thumb } from "@radix-ui/react-switch"
import { cn } from "@/lib/utils"

export function Switch({ className, ...rest }: ComponentProps<typeof Root>) {
  return (
    <Root
      className={cn(
        "peer inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-transparent p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-brand data-[state=unchecked]:bg-input",
        className
      )}
      {...rest}
    >
      <Thumb className="pointer-events-none block h-6 w-6 rounded-full bg-white shadow-md ring-0 transition-all data-[state=checked]:translate-x-5 data-[state=checked]:bg-primary-foreground data-[state=unchecked]:translate-x-0" />
    </Root>
  )
}
