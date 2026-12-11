// @vitest-environment jsdom
import { it, expect } from "vitest"
import "fake-indexeddb/auto"
import { createRoot } from "react-dom/client"
import { act } from "react"
import App from "../src/App"

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
window.matchMedia = window.matchMedia || ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }) as any)
;(Element.prototype as any).scrollTo = () => {}
;(Element.prototype as any).scrollIntoView = () => {}
;(globalThis as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }

it("App merender tanpa error", async () => {
  const el = document.createElement("div"); document.body.appendChild(el)
  const errors: any[] = []; const orig = console.error; console.error = (...a) => { errors.push(a); orig(...a) }
  await act(async () => { createRoot(el).render(<App />) })
  console.error = orig
  const text = el.textContent || ""
  console.log("TEXT:", text.slice(0, 300)); console.log("IMGS:", el.querySelectorAll("img").length, "BUTTONS:", el.querySelectorAll("button").length)
  expect(text.length).toBeGreaterThan(20)
  expect(errors).toEqual([])
})
