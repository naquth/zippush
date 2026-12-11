
import type { ComponentProps } from "react"
import { useTheme } from "@/components/theme-provider"
import { Toaster as Host } from "sonner"

type HostProps = ComponentProps<typeof Host>

const toastClasses = {
  toast:
    "group toast group-[.toaster]:bg-card group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-2xl group-[.toaster]:rounded-2xl group-[.toaster]:font-sans",
  description: "group-[.toast]:text-muted-foreground",
  actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
  cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
}

export function Toaster(props: HostProps) {
  const { theme = "system" } = useTheme()
  return <Host theme={theme as HostProps["theme"]} className="toaster group" toastOptions={{ classNames: toastClasses }} {...props} />
}
