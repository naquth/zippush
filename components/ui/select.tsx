"use client"

import type { ComponentProps } from "react"
import * as S from "@radix-ui/react-select"
import { Check, ChevronDown, ChevronUp } from "lucide-react"
import { cn } from "@/lib/utils"

export const Select = S.Root
export const SelectValue = S.Value

export function SelectTrigger({ className, children, ...rest }: ComponentProps<typeof S.Trigger>) {
  return (
    <S.Trigger
      className={cn(
        "flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-input bg-secondary/60 px-3.5 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1",
        className
      )}
      {...rest}
    >
      {children}
      <S.Icon asChild>
        <ChevronDown className="h-4 w-4 opacity-50" />
      </S.Icon>
    </S.Trigger>
  )
}

const scrollCls = "flex cursor-default items-center justify-center py-1"

const contentCls =
  "relative z-50 max-h-96 min-w-[8rem] overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-2xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2"

const popperCls =
  "data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1"

export function SelectContent({ className, children, position = "popper", ...rest }: ComponentProps<typeof S.Content>) {
  const popper = position === "popper"
  return (
    <S.Portal>
      <S.Content className={cn(contentCls, popper && popperCls, className)} position={position} {...rest}>
        <S.ScrollUpButton className={scrollCls}>
          <ChevronUp className="h-4 w-4" />
        </S.ScrollUpButton>
        <S.Viewport
          className={cn("p-1", popper && "h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)]")}
        >
          {children}
        </S.Viewport>
        <S.ScrollDownButton className={scrollCls}>
          <ChevronDown className="h-4 w-4" />
        </S.ScrollDownButton>
      </S.Content>
    </S.Portal>
  )
}

export function SelectItem({ className, children, ...rest }: ComponentProps<typeof S.Item>) {
  return (
    <S.Item
      className={cn(
        "relative flex w-full cursor-default select-none items-center rounded-lg py-2 pl-8 pr-2 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className
      )}
      {...rest}
    >
      <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
        <S.ItemIndicator>
          <Check className="h-4 w-4" />
        </S.ItemIndicator>
      </span>
      <S.ItemText>{children}</S.ItemText>
    </S.Item>
  )
}
