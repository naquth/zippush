/// <reference types="vitest/config" />
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import { fileURLToPath, URL } from "node:url"

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: {
    target: "es2020",
    sourcemap: false,
    rollupOptions: {
      output: {
        // react terpisah dari kode app: di-cache lama, tidak diunduh ulang saat app berubah
        manualChunks: (id) => (/node_modules\/(react|react-dom|scheduler)\//.test(id) ? "react" : undefined),
      },
    },
  },
  test: { include: ["tests/**/*.test.{ts,tsx}"] },
})
