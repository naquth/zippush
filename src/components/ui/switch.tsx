import type { ComponentProps } from "react"
import { Root, Thumb } from "@radix-ui/react-switch"
import { cn } from "@/lib/utils"

/** Sakelar gaya iOS: 44×26, ibu jari putih. */
export function Switch({ className, ...rest }: ComponentProps<typeof Root>) {
  return (
    <Root
      className={cn(
        "peer inline-flex h-[26px] w-[44px] shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input",
        className
      )}
      {...rest}
    >
      <Thumb className="pointer-events-none block h-[22px] w-[22px] rounded-full bg-white transition-transform data-[state=checked]:translate-x-[18px] data-[state=unchecked]:translate-x-0" />
    </Root>
  )
}
