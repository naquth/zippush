"use client"

import type { ComponentProps } from "react"
import { ThemeProvider as Provider } from "next-themes"

export type ThemeProviderProps = ComponentProps<typeof Provider>

export const ThemeProvider = (props: ThemeProviderProps) => <Provider {...props} />
