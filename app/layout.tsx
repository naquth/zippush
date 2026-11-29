import type { Metadata, Viewport } from "next"
import "@fontsource-variable/plus-jakarta-sans"
import "@fontsource-variable/sora"
import "@fontsource-variable/jetbrains-mono"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { WorkspaceProvider } from "@/lib/workspace"
import { PwaRegister } from "@/components/pwa-register"

export const metadata: Metadata = {
  title: "Naquth — Push ZIP ke GitHub",
  description: "Push ZIP, folder, atau file ke GitHub dalam satu commit — langsung dari browser, tanpa terminal.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Naquth" },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0c" },
  ],
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <WorkspaceProvider>
            {children}
            <PwaRegister />
          </WorkspaceProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
