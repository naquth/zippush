// @vitest-environment jsdom
import { it, expect } from "vitest"
import { createRoot } from "react-dom/client"
import { act } from "react"
import { DiffSummary } from "../src/components/dashboard/diff-summary"

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const names = (n: number, dir: string) => Array.from({ length: n }, (_, i) => `${dir}/file${i}.ts`)

it("DiffSummary: ringkasan, glyph, dan ekspansi daftar", async () => {
  const el = document.createElement("div"); document.body.appendChild(el)
  const changes = { added: names(12, "src/pages"), modified: names(31, "src/components"), deleted: names(3, "src/legacy") }
  await act(async () => { createRoot(el).render(<DiffSummary counts={{ added: 12, modified: 31, deleted: 3, unchanged: 168 }} changes={changes} note="Pratinjau" />) })
  const text = el.textContent || ""
  expect(text).toContain("46 perubahan")
  expect(text).toContain("dari 214 file")
  expect(text).toContain("Pratinjau")
  const rows = () => el.querySelectorAll("div.min-h-11").length
  expect(rows()).toBe(5)
  const toggle = [...el.querySelectorAll("button")].find((b) => /file lainnya/.test(b.textContent || ""))!
  expect(toggle.textContent).toContain("41")
  await act(async () => { toggle.click() })
  expect(rows()).toBe(46)
  expect(el.textContent).toContain("Ciutkan daftar")
})

it("DiffSummary: tanpa perubahan", async () => {
  const el = document.createElement("div"); document.body.appendChild(el)
  await act(async () => { createRoot(el).render(<DiffSummary counts={{ added: 0, modified: 0, deleted: 0, unchanged: 10 }} changes={{ added: [], modified: [], deleted: [] }} />) })
  expect(el.textContent).toContain("Tidak ada perubahan")
  expect(el.querySelectorAll("button").length).toBe(0)
})
