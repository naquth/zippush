
import { useState } from "react"
import { toast } from "sonner"
import { Lock, Globe, Star, Plus, RefreshCw, Search, KeyRound, MoreHorizontal, CheckCircle2 } from "lucide-react"
import { useWorkspace } from "@/lib/workspace"
import { useShell } from "@/components/shell/shell-context"
import { ViewHeader } from "@/components/shell/view-header"
import { Group } from "@/components/ui/group"
import { SwipeRow } from "@/components/ui/swipe-row"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { CreateRepoDialog } from "@/components/dashboard/create-repo-dialog"
import type { GitHubRepo } from "@/lib/zippush/github"
import { cn } from "@/lib/utils"

export function RepoList() {
  const { config, setConfig, repositories, reposLoading, refreshRepositories, client, owner } = useWorkspace()
  const { setView } = useShell()
  const [search, setSearch] = useState("")
  const [openRow, setOpenRow] = useState<number | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [toDelete, setToDelete] = useState<GitHubRepo | null>(null)
  const [confirmName, setConfirmName] = useState("")
  const [deleting, setDeleting] = useState(false)

  const selectRepo = (r: GitHubRepo) => {
    void setConfig({ ...config, username: r.owner.login, repo: r.name, branch: r.default_branch || "main" })
    toast.success(`Target: ${r.full_name}`)
  }

  const handleDelete = async () => {
    if (!toDelete || confirmName !== toDelete.name) return
    setDeleting(true)
    try {
      await client.deleteRepo(toDelete.owner.login, toDelete.name)
      toast.success(`Repositori ${toDelete.full_name} dihapus.`)
      if (config.repo === toDelete.name && owner === toDelete.owner.login) void setConfig({ ...config, repo: "" })
      setToDelete(null); setConfirmName("")
      refreshRepositories()
    } catch (e) {
      const m = e instanceof Error ? e.message : ""
      toast.error(/403|404/.test(m) ? "Gagal menghapus. Token harus punya scope 'delete_repo' dan hak admin." : m || "Gagal menghapus repositori")
    } finally {
      setDeleting(false)
    }
  }

  const filtered = repositories.filter((r) => r.full_name.toLowerCase().includes(search.toLowerCase()))

  if (!config.token) {
    return (
      <div>
        <ViewHeader title="Repositori" />
        <div className="flex flex-col items-center gap-3 rounded-[20px] border-[1.5px] border-dashed border-primary/40 bg-accent/60 px-6 py-12 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-card text-primary"><KeyRound className="h-6 w-6" /></span>
          <p className="max-w-xs text-sm text-muted-foreground">Masukkan token di tab Pengaturan untuk mengelola repositori.</p>
          <Button size="sm" onClick={() => setView("settings")}>Buka Pengaturan</Button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <ViewHeader
        title="Repositori"
        subtitle={reposLoading ? "Memuat…" : `${repositories.length} repositori · ketuk untuk jadikan target`}
        right={
          <div className="flex gap-2">
            <Button variant="secondary" size="icon" className="rounded-full" onClick={refreshRepositories} disabled={reposLoading} aria-label="Segarkan daftar"><RefreshCw className={cn("h-4 w-4", reposLoading && "animate-spin")} /></Button>
            <Button size="icon" className="rounded-full" onClick={() => setCreateOpen(true)} aria-label="Buat repositori"><Plus className="h-5 w-5" /></Button>
          </div>
        }
      />
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input placeholder="Cari repositori…" value={search} onChange={(e) => setSearch(e.target.value)} className="h-10 bg-foreground/[0.06] pl-9" />
      </div>

      <Group>
        {filtered.map((r) => {
          const active = r.name === config.repo && r.owner.login === owner
          const admin = !!r.permissions?.admin
          const open = openRow === r.id
          return (
            <SwipeRow
              key={r.id} open={open} onOpenChange={(o) => setOpenRow(o ? r.id : null)} actionsWidth={76}
              actions={admin ? (
                <button type="button" aria-label={`Hapus ${r.name}`} className="flex w-full items-center justify-center bg-destructive text-sm font-medium text-destructive-foreground" onClick={() => { setToDelete(r); setConfirmName(""); setOpenRow(null) }}>Hapus</button>
              ) : undefined}
            >
              <button
                type="button" disabled={active && !open} onClick={() => (open ? setOpenRow(null) : selectRepo(r))}
                className="flex min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-secondary disabled:cursor-default disabled:hover:bg-transparent"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[15px] font-medium">
                    <span className="truncate">{r.name}</span>
                    {r.private ? <Lock className="h-3.5 w-3.5 shrink-0 text-mod" aria-label="Privat" role="img" /> : <Globe className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Publik" role="img" />}
                  </div>
                  <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{r.description || "Tidak ada deskripsi."}</p>
                  <p className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                    {r.language && <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-primary" />{r.language}</span>}
                    <span className="truncate">{r.owner.login}</span>
                    <span className="flex items-center gap-1"><Star className="h-3 w-3" aria-hidden /> {r.stargazers_count}</span>
                  </p>
                </div>
                {active && <CheckCircle2 className="h-6 w-6 shrink-0 text-primary" aria-label="Target aktif" role="img" />}
              </button>
              {admin && (
                <button type="button" aria-label={`Opsi ${r.name}`} aria-expanded={open} onClick={() => setOpenRow(open ? null : r.id)} className="grid h-12 w-11 shrink-0 place-items-center text-muted-foreground hover:text-foreground">
                  <MoreHorizontal className="h-[18px] w-[18px]" />
                </button>
              )}
            </SwipeRow>
          )
        })}
        {!reposLoading && filtered.length === 0 && <p className="px-4 py-10 text-center text-sm text-muted-foreground">Tidak ada repositori yang cocok.</p>}
      </Group>
      <p className="mx-4 mt-2.5 text-xs text-muted-foreground">
        {config.repo ? `Target aktif: ${owner}/${config.repo}. ` : ""}Geser baris ke kiri (atau ketuk ⋯) untuk opsi hapus, khusus repositori yang kamu admin.
      </p>

      <CreateRepoDialog open={createOpen} onOpenChange={setCreateOpen} />

      <Dialog open={!!toDelete} onOpenChange={(o) => !o && !deleting && setToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus repositori</DialogTitle>
            <DialogDescription>
              Tindakan ini <b>permanen</b> dan menghapus seluruh kode, issue, dan riwayat. Token harus punya scope <code>delete_repo</code>. Ketik <b className="text-foreground">{toDelete?.name}</b> untuk mengonfirmasi.
            </DialogDescription>
          </DialogHeader>
          <Input value={confirmName} onChange={(e) => setConfirmName(e.target.value)} placeholder={toDelete?.name} autoComplete="off" spellCheck={false} />
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => setToDelete(null)} disabled={deleting}>Batal</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting || confirmName !== toDelete?.name}>{deleting ? "Menghapus…" : "Hapus permanen"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
