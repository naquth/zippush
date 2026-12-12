
import { useState, useEffect, useRef, useCallback } from "react"
import { toast } from "sonner"
import { RefreshCw, ChevronRight, MoreHorizontal, Search, FolderTree, Home } from "lucide-react"
import { useWorkspace } from "@/lib/workspace"
import { useShell } from "@/components/shell/shell-context"
import { ViewHeader } from "@/components/shell/view-header"
import { FileGlyph } from "@/components/dashboard/file-glyph"
import { Group } from "@/components/ui/group"
import { SwipeRow } from "@/components/ui/swipe-row"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { GitHubError, type ContentItem } from "@/lib/zippush/github"
import { runDelete } from "@/lib/zippush/engine"
import { cn } from "@/lib/utils"

const fmt = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : b > 1024 ? `${(b / 1024).toFixed(1)} KB` : `${b} B`)

export function RepoBrowser() {
  const { config, isConfigured, client, contentsVersion, owner } = useWorkspace()
  const { setView } = useShell()
  const [items, setItems] = useState<ContentItem[]>([])
  const [path, setPath] = useState("")
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState("")
  const [notice, setNotice] = useState("")
  const [target, setTarget] = useState<ContentItem | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [openRow, setOpenRow] = useState<string | null>(null)
  const reqId = useRef(0)
  const branch = config.branch.trim()

  const load = useCallback(async (p: string) => {
    if (!isConfigured) return
    const id = ++reqId.current
    setLoading(true)
    try {
      const data = await client.listContents(p, branch)
      if (id !== reqId.current) return // respons basi (user sudah pindah folder)
      data.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1))
      setItems(data); setPath(p); setNotice("")
    } catch (e) {
      if (id !== reqId.current) return
      if (e instanceof GitHubError && e.status === 404) { setItems([]); setPath(p); setNotice(e.message) }
      else toast.error(e instanceof Error ? e.message : "Gagal mengambil file")
    } finally {
      if (id === reqId.current) setLoading(false)
    }
  }, [client, branch, isConfigured])

  // root dimuat ulang saat repo/branch berganti atau isi repo berubah (unggahan baru)
  useEffect(() => { setSearch(""); load("") }, [load, contentsVersion])
  useEffect(() => { setOpenRow(null) }, [path])

  const confirmDelete = async () => {
    if (!target) return
    setDeleting(true)
    try {
      const res = await runDelete(client, { branch, paths: [target.path], message: `Hapus ${target.path}` }, { log: () => {}, progress: () => {} })
      toast.success(`Dihapus ${res.deleted} file dalam 1 commit`)
      setTarget(null)
      load(path)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal menghapus")
    } finally {
      setDeleting(false)
    }
  }

  const filtered = items.filter((f) => f.name.toLowerCase().includes(search.toLowerCase()))
  const crumbs = path.split("/").filter(Boolean)
  const header = (
    <ViewHeader
      title="Penjelajah"
      subtitle={isConfigured ? `${owner}/${config.repo} · ${branch}` : "Telusuri dan hapus file langsung di repositori."}
      right={isConfigured && <Button variant="secondary" size="icon" className="rounded-full" onClick={() => load(path)} disabled={loading} aria-label="Muat ulang"><RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} /></Button>}
    />
  )
  if (!isConfigured) {
    return (
      <div>
        {header}
        <div className="flex flex-col items-center gap-3 rounded-[20px] border-[1.5px] border-dashed border-primary/40 bg-accent/60 px-6 py-12 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-card text-primary"><FolderTree className="h-6 w-6" /></span>
          <p className="max-w-xs text-sm text-muted-foreground">Lengkapi pengaturan GitHub untuk menjelajahi file.</p>
          <Button size="sm" onClick={() => setView("settings")}>Buka Pengaturan</Button>
        </div>
      </div>
    )
  }
  return (
    <div>
      {header}
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input placeholder="Cari file…" value={search} onChange={(e) => setSearch(e.target.value)} className="h-10 bg-foreground/[0.06] pl-9" />
      </div>
      <nav aria-label="Lokasi" className="scroll-thin mb-3 flex items-center gap-1 overflow-x-auto text-[13px]">
        <button className={cn("flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1", crumbs.length ? "bg-card text-muted-foreground" : "bg-accent font-medium text-accent-foreground")} onClick={() => load("")}>
          <Home className="h-3.5 w-3.5" aria-hidden /> {config.repo}
        </button>
        {crumbs.map((c, i) => (
          <span key={i} className="flex shrink-0 items-center gap-1">
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
            <button className={cn("rounded-full px-2.5 py-1", i === crumbs.length - 1 ? "bg-accent font-medium text-accent-foreground" : "bg-card text-muted-foreground")} onClick={() => load(crumbs.slice(0, i + 1).join("/"))}>{c}</button>
          </span>
        ))}
      </nav>

      <Group>
        {loading && items.length === 0 ? (
          [0, 1, 2, 3].map((i) => <div key={i} className="flex min-h-12 items-center gap-3 border-t border-border/70 px-4 first:border-t-0"><div className="h-[30px] w-[30px] animate-pulse rounded-[9px] bg-secondary" /><div className="h-3 w-1/3 animate-pulse rounded bg-secondary" /></div>)
        ) : filtered.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">{notice || "Tidak ada file ditemukan"}</p>
        ) : (
          filtered.map((f) => {
            const dir = f.type === "dir"
            const open = openRow === f.path
            const canDownload = !dir && !!f.download_url
            return (
              <SwipeRow
                key={f.sha + f.path} open={open} onOpenChange={(o) => setOpenRow(o ? f.path : null)} actionsWidth={canDownload ? 152 : 76}
                actions={
                  <>
                    {canDownload && <a href={f.download_url ?? undefined} target="_blank" rel="noreferrer noopener" className="flex w-[76px] items-center justify-center bg-primary text-sm font-medium text-primary-foreground">Unduh</a>}
                    <button type="button" aria-label={`Hapus ${f.name}`} className="flex w-[76px] items-center justify-center bg-destructive text-sm font-medium text-destructive-foreground" onClick={() => { setTarget(f); setOpenRow(null) }}>Hapus</button>
                  </>
                }
              >
                {dir ? (
                  <button type="button" aria-label={f.name} onClick={() => (open ? setOpenRow(null) : load(f.path))} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-4 text-left transition-colors hover:bg-secondary">
                    <FileGlyph name={f.name} dir className="h-[30px] w-[30px] rounded-[9px]" />
                    <span className="min-w-0 flex-1 truncate text-[15px]">{f.name}</span>
                    <span className="text-sm text-muted-foreground">Folder</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                ) : (
                  <a href={f.html_url} target="_blank" rel="noreferrer noopener" onClick={(e) => { if (open) { e.preventDefault(); setOpenRow(null) } }} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-4 transition-colors hover:bg-secondary">
                    <FileGlyph name={f.name} className="h-[30px] w-[30px] rounded-[9px]" />
                    <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{f.name}</span>
                    <span className="text-sm text-muted-foreground">{fmt(f.size)}</span>
                  </a>
                )}
                <button type="button" aria-label={`Opsi ${f.name}`} aria-expanded={open} onClick={() => setOpenRow(open ? null : f.path)} className="grid h-12 w-11 shrink-0 place-items-center text-muted-foreground hover:text-foreground">
                  <MoreHorizontal className="h-[18px] w-[18px]" />
                </button>
              </SwipeRow>
            )
          })
        )}
      </Group>
      <p className="mx-4 mt-2.5 text-xs text-muted-foreground">Geser baris ke kiri{" "}(atau ketuk ⋯) untuk unduh dan hapus. Setiap hapus menjadi 1 commit di {branch}.</p>

      <Dialog open={!!target} onOpenChange={(o) => !o && !deleting && setTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus {target?.type === "dir" ? "folder" : "file"}?</DialogTitle>
            <DialogDescription>
              <code className="font-mono">{target?.path}</code> akan dihapus dari branch <b>{branch}</b>
              {target?.type === "dir" ? " beserta seluruh isinya" : ""} dalam satu commit. Versi lama tetap ada di riwayat git.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => setTarget(null)} disabled={deleting}>Batal</Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>{deleting ? "Menghapus…" : "Hapus"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
