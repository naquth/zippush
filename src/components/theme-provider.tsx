import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"

type Theme = "light" | "dark" | "system"
type Resolved = "light" | "dark"
type Ctx = { theme: Theme; resolvedTheme: Resolved; setTheme: (t: Theme) => void }

const KEY = "theme" // sama dengan kunci lama (next-themes), preferensi pengguna tetap terbaca
const MQ = "(prefers-color-scheme: dark)"
const Context = createContext<Ctx>({ theme: "system", resolvedTheme: "light", setTheme: () => {} })

const readStored = (): Theme => {
  try {
    const v = localStorage.getItem(KEY)
    return v === "light" || v === "dark" ? v : "system"
  } catch {
    return "system"
  }
}
const resolve = (t: Theme): Resolved => (t === "system" ? (matchMedia(MQ).matches ? "dark" : "light") : t)

/** Tema terang/gelap/sistem. Kelas awal sudah dipasang oleh skrip kecil di index.html (tanpa kedip). */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(readStored)
  const [resolvedTheme, setResolved] = useState<Resolved>(() => resolve(readStored()))

  const apply = useCallback((t: Theme) => {
    const r = resolve(t)
    const root = document.documentElement
    root.classList.remove("light", "dark")
    root.classList.add(r)
    root.style.colorScheme = r
    setResolved(r)
  }, [])

  useEffect(() => {
    apply(theme)
    if (theme !== "system") return
    const mq = matchMedia(MQ)
    const onChange = () => apply("system")
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [theme, apply])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) setThemeState(readStored()) }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [])

  const setTheme = useCallback((t: Theme) => {
    try { localStorage.setItem(KEY, t) } catch { /* mode privat: abaikan */ }
    setThemeState(t)
  }, [])

  const value = useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export const useTheme = () => useContext(Context)
