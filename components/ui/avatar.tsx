"use client"

import type { ComponentProps } from "react"
import * as A from "@radix-ui/react-avatar"
import { cn } from "@/lib/utils"

export const Avatar = ({ className, ...rest }: ComponentProps<typeof A.Root>) => (
  <A.Root className={cn("relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full", className)} {...rest} />
)
export const AvatarImage = ({ className, ...rest }: ComponentProps<typeof A.Image>) => (
  <A.Image className={cn("aspect-square h-full w-full", className)} {...rest} />
)
export const AvatarFallback = ({ className, ...rest }: ComponentProps<typeof A.Fallback>) => (
  <A.Fallback className={cn("flex h-full w-full items-center justify-center rounded-full bg-muted", className)} {...rest} />
)
