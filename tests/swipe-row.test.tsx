// @vitest-environment jsdom
import { it, expect } from "vitest"
import { createRoot } from "react-dom/client"
import { act, useState } from "react"
import { SwipeRow } from "../src/components/ui/swipe-row"

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

function Demo() {
  const [open, setOpen] = useState(false)
  return (
    <SwipeRow open={open} onOpenChange={setOpen} actionsWidth={76} actions={<button aria-label="Hapus x">Hapus</button>}>
      <button aria-label="Opsi x" onClick={() => setOpen((v) => !v)}>⋯</button>
    </SwipeRow>
  )
}

it("SwipeRow: aksi tersembunyi sampai dibuka, lalu tertutup lagi", async () => {
  const el = document.createElement("div"); document.body.appendChild(el)
  await act(async () => { createRoot(el).render(<Demo />) })
  const actions = () => el.querySelector("button[aria-label='Hapus x']")!.parentElement!
  const slider = () => el.querySelector("button[aria-label='Opsi x']")!.parentElement!
  expect(actions().className).toContain("invisible")
  expect(slider().style.transform).toBe("")
  await act(async () => { (el.querySelector("button[aria-label='Opsi x']") as HTMLButtonElement).click() })
  expect(actions().className).toContain("visible")
  expect(actions().className).not.toContain("invisible")
  expect(slider().style.transform).toBe("translateX(-76px)")
  await act(async () => { (el.querySelector("button[aria-label='Opsi x']") as HTMLButtonElement).click() })
  expect(actions().className).toContain("invisible")
})

it("SwipeRow: tanpa aksi tidak bergeser", async () => {
  const el = document.createElement("div"); document.body.appendChild(el)
  await act(async () => { createRoot(el).render(<SwipeRow open onOpenChange={() => {}} actionsWidth={76}><span>isi</span></SwipeRow>) })
  expect(el.querySelector("span")!.parentElement!.style.transform).toBe("")
  expect(el.querySelectorAll(".absolute").length).toBe(0)
})
