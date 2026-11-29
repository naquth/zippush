"use client"

import type { ComponentProps } from "react"
import * as D from "@radix-ui/react-dialog"
import { X } from "lucide-react"
import { cn } from "@/lib/utils"

export const Dialog = D.Root
export const DialogTrigger = D.Trigger

const overlayCls =
  "fixed inset-0 z-50 bg-black/70 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"

const sheetCls =
  "fixed z-50 grid w-full gap-4 border bg-card p-6 shadow-2xl duration-200 inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-3xl pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:pb-6 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:slide-out-to-bottom-8 data-[state=open]:slide-in-from-bottom-8 sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:zoom-in-95 sm:data-[state=closed]:slide-out-to-bottom-0 sm:data-[state=open]:slide-in-from-bottom-0"

const closeCls =
  "absolute right-4 top-4 rounded-lg p-1 opacity-70 transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground"

export function DialogContent({ className, children, ...rest }: ComponentProps<typeof D.Content>) {
  return (
    <D.Portal>
      <D.Overlay className={overlayCls} />
      <D.Content className={cn(sheetCls, className)} {...rest}>
        {children}
        <D.Close className={closeCls}>
          <X className="h-4 w-4" />
          <span className="sr-only">Tutup</span>
        </D.Close>
      </D.Content>
    </D.Portal>
  )
}

export const DialogHeader = ({ className, ...rest }: ComponentProps<"div">) => (
  <div className={cn("flex flex-col space-y-1.5 text-left", className)} {...rest} />
)
export const DialogFooter = ({ className, ...rest }: ComponentProps<"div">) => (
  <div className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2", className)} {...rest} />
)
export const DialogTitle = ({ className, ...rest }: ComponentProps<typeof D.Title>) => (
  <D.Title className={cn("text-lg font-semibold leading-none tracking-tight", className)} {...rest} />
)
export const DialogDescription = ({ className, ...rest }: ComponentProps<typeof D.Description>) => (
  <D.Description className={cn("text-sm text-muted-foreground", className)} {...rest} />
)
