import { useState } from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"
import { Group, RowButton } from "@/components/ui/group"

export interface DiffChanges { added: string[]; modified: string[]; deleted: string[] }
export interface DiffCounts { added: number; modified: number; deleted: number; unchanged: number }

const KIND = {
  add: { sym: "+", glyph: "bg-add-bg text-add", pill: "bg-add-bg text-add", label: "baru" },
  mod: { sym: "~", glyph: "bg-mod-bg text-mod", pill: "bg-mod-bg text-mod", label: "diubah" },
  del: { sym: "−", glyph: "bg-del-bg text-del", pill: "bg-del-bg text-del", label: "dihapus" },
} as const

const LIMIT = 200
const PEEK = 5

function PathLabel({ path }: { path: string }) {
  const i = path.lastIndexOf("/")
  return (
    <span className="min-w-0 flex-1 truncate font-mono text-xs">
      <span className="text-muted-foreground">{i >= 0 ? path.slice(0, i + 1) : ""}</span>
      {i >= 0 ? path.slice(i + 1) : path}
    </span>
  )
}

/** Ringkasan diff: bar proporsi, pil jumlah, lalu daftar file dengan glyph + ~ −. */
export function DiffSummary({ counts, changes, note }: { counts: DiffCounts; changes: DiffChanges; note?: string }) {
  const [open, setOpen] = useState(false)
  const total = counts.added + counts.modified + counts.deleted
  const all = counts.unchanged + total
  const items = [
    ...changes.added.map((p) => ({ k: "add" as const, p })),
    ...changes.modified.map((p) => ({ k: "mod" as const, p })),
    ...changes.deleted.map((p) => ({ k: "del" as const, p })),
  ].slice(0, LIMIT)
  const shown = open ? items : items.slice(0, PEEK)
  const hidden = total - shown.length

  return (
    <Group>
      <div className="px-4 pb-3 pt-3.5">
        <p className="sr-only">+{counts.added} baru, ~{counts.modified} diubah, −{counts.deleted} dihapus, {counts.unchanged} tidak berubah</p>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-base font-medium">{total > 0 ? `${total} perubahan` : "Tidak ada perubahan"}</span>
          <span className="text-sm text-muted-foreground">dari {all} file</span>
        </div>
        <div className="my-2.5 flex h-2 gap-0.5" aria-hidden>
          {counts.added > 0 && <i className="rounded-sm bg-add-bar" style={{ flex: `${counts.added} 1 0%` }} />}
          {counts.modified > 0 && <i className="rounded-sm bg-mod-bar" style={{ flex: `${counts.modified} 1 0%` }} />}
          {counts.deleted > 0 && <i className="rounded-sm bg-del-bar" style={{ flex: `${counts.deleted} 1 0%` }} />}
          {counts.unchanged > 0 && <i className="rounded-sm bg-border" style={{ flex: `${counts.unchanged} 1 0%` }} />}
        </div>
        <div className="flex flex-wrap gap-1.5" aria-hidden>
          {([["add", counts.added], ["mod", counts.modified], ["del", counts.deleted]] as const).map(([k, n]) => (
            <span key={k} className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", KIND[k].pill, n === 0 && "opacity-40")}>{n} {KIND[k].label}</span>
          ))}
          <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">{counts.unchanged} sama</span>
        </div>
        {note && <p className="mt-2.5 text-xs text-muted-foreground">{note}</p>}
      </div>
      {shown.map(({ k, p }) => (
        <div key={k + p} className="flex min-h-11 items-center gap-2.5 border-t border-border/70 px-4">
          <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-md font-mono text-xs", KIND[k].glyph)} title={KIND[k].label}>{KIND[k].sym}</span>
          <PathLabel path={p} />
        </div>
      ))}
      {total > PEEK && (
        <RowButton onClick={() => setOpen((v) => !v)} aria-expanded={open} className="text-sm font-medium text-primary">
          <span>{open ? "Ciutkan daftar" : `Lihat ${hidden > 0 ? hidden : total - PEEK} file lainnya`}</span>
          <ChevronDown className={cn("ml-auto h-4 w-4 transition-transform", open && "rotate-180")} />
        </RowButton>
      )}
      {open && total > LIMIT && <p className="border-t border-border/70 px-4 py-2.5 text-xs text-muted-foreground">…dan {total - LIMIT} lainnya tidak ditampilkan.</p>}
    </Group>
  )
}
