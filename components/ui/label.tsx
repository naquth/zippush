"use client"

import type { ComponentProps } from "react"
import { Root } from "@radix-ui/react-label"
import { cn } from "@/lib/utils"

export function Label({ className, ...rest }: ComponentProps<typeof Root>) {
  return (
    <Root
      className={cn("text-sm font-semibold leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70", className)}
      {...rest}
    />
  )
}
