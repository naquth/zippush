
import { useState, useRef, useCallback, useMemo } from "react"
import { useDropzone } from "react-dropzone"
import { toast } from "sonner"
import { CloudUpload, FolderUp, FileArchive, ExternalLink, CheckCircle2, AlertTriangle, ChevronDown, ChevronRight, Plus } from "lucide-react"
import { useWorkspace } from "@/lib/workspace"
import { useShell } from "@/components/shell/shell-context"
import { ViewHeader } from "@/components/shell/view-header"
import { Group, Row, RowButton } from "@/components/ui/group"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FileTree } from "@/components/dashboard/file-tree"
import { ProgressRing } from "@/components/dashboard/progress-ring"
import { RunConsole, type LogLine } from "@/components/dashboard/run-console"
import { DiffSummary } from "@/components/dashboard/diff-summary"
import { ActivityHeatmap } from "@/components/dashboard/activity-heatmap"
import { CreateRepoDialog } from "@/components/dashboard/create-repo-dialog"
import { GitHubClient } from "@/lib/zippush/github"
import { generateChangelog, buildSnippets } from "@/lib/zippush/ai"
import { runPush, type EngineResult } from "@/lib/zippush/engine"
import { prepareEntries, normalizeFolder, formatCommitMessage } from "@/lib/zippush/paths"
import { withKeepAlive } from "@/lib/zippush/runtime"
import type { ExtractedFile, LogType } from "@/lib/zippush/types"
import { cn } from "@/lib/utils"

interface QueueItem {
  id: string
  path: string
  size: number
  executable?: boolean
  load: () => Promise<Uint8Array>
}
interface Outcome { result: EngineResult; dryRun: boolean; commitUrl?: string }

let seq = 0
const nextId = () => `q${++seq}`
const fmt = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`)
const time = () => new Date().toTimeString().slice(0, 8)

function fileItem(file: File): QueueItem {
  // react-dropzone mengisi `path` (termasuk folder yang di-drop); input folder mengisi webkitRelativePath
  const raw = (file as File & { path?: string }).path || file.webkitRelativePath || file.name
  return { id: nextId(), path: raw, size: file.size, load: async () => new Uint8Array(await file.arrayBuffer()) }
}

async function zipItems(file: File): Promise<QueueItem[]> {
  const { default: JSZip } = await import("jszip") // dimuat hanya saat ZIP dipilih
  const zip = await JSZip.loadAsync(file)
  const out: QueueItem[] = []
  zip.forEach((path, entry) => {
    if (entry.dir) return
    const executable = entry.unixPermissions != null && (Number(entry.unixPermissions) & 0o111) !== 0
    const size = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0
    out.push({ id: nextId(), path, size, executable, load: () => entry.async("uint8array") })
  })
  return out
}

export function PushPanel() {
  const { setView } = useShell()
  const [createOpen, setCreateOpen] = useState(false)
  const { config, setConfig, owner, isConfigured, recordUploads, bumpContents, repositories, reposLoading, branches } = useWorkspace()
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [busy, setBusy] = useState<"" | "zip" | "run">("")
  const [progress, setProgress] = useState(0)
  const [logs, setLogs] = useState<LogLine[]>([])
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [autoStrip, setAutoStrip] = useState(true)
  const [mirror, setMirror] = useState(false)
  const [autoExtract, setAutoExtract] = useState(true)
  const [confirmInfo, setConfirmInfo] = useState<null | { deleted: number; added: number; modified: number; kept: number; sample: string[] }>(null)
  const folderRef = useRef<HTMLInputElement>(null)
  const zipRef = useRef<HTMLInputElement>(null)
  const logId = useRef(0)
  const running = busy === "run"
  const [showLog, setShowLog] = useState(true)

  const add = useCallback((items: QueueItem[]) => {
    setOutcome(null); setError(null)
    setQueue((prev) => [...prev, ...items])
  }, [])

  const onDrop = useCallback(async (files: File[]) => {
    const zips = autoExtract ? files.filter((f) => /\.zip$/i.test(f.name)) : []
    const rest = files.filter((f) => !zips.includes(f))
    if (rest.length) add(rest.map(fileItem))
    if (!zips.length) return
    setBusy("zip")
    try {
      for (const z of zips) {
        const items = await zipItems(z)
        add(items)
        toast.success(`ZIP "${z.name}" diekstrak: ${items.length} file`)
      }
    } catch {
      toast.error("Gagal membaca ZIP (file rusak atau bukan ZIP).")
    } finally {
      setBusy("")
    }
  }, [add, autoExtract])
  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop })

  const onFolder = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) add(Array.from(e.target.files).map(fileItem))
    e.target.value = ""
  }

  const onZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setBusy("zip")
    try {
      const items = await zipItems(file)
      add(items)
      toast.success(`ZIP dibaca: ${items.length} file`)
    } catch {
      toast.error("Gagal membaca ZIP (file rusak atau bukan ZIP).")
    } finally {
      setBusy("")
    }
  }

  const totalSize = useMemo(() => queue.reduce((s, q) => s + q.size, 0), [queue])
  const target = `${owner || "?"}/${config.repo || "?"} @ ${config.branch}${config.targetFolder.trim() ? ` / ${config.targetFolder.trim().replace(/^\/+|\/+$/g, "")}` : ""}`

  const execute = async (dryRun: boolean, silent = false): Promise<EngineResult | null> => {
    if (!isConfigured) { toast.error("Lengkapi pengaturan GitHub dulu (token, repo, branch)."); return null }
    if (!queue.length) { toast.error("Antrean kosong."); return null }
    let prefix: string
    try { prefix = normalizeFolder(config.targetFolder) } catch (e) { toast.error((e as Error).message); return null }

    setBusy("run"); setProgress(0); setLogs([]); setOutcome(null); setError(null); setShowLog(true)
    const log = (type: LogType, msg: string) =>
      setLogs((l) => [...l.slice(-300), { id: ++logId.current, type, msg, t: time() }])

    try {
      const result = await withKeepAlive(async () => {
        log("info", `Membaca ${queue.length} file…`)
        const files: ExtractedFile[] = []
        for (const q of queue) files.push({ path: q.path, data: await q.load(), executable: q.executable })

        const { entries, skipped, stripRoot } = prepareEntries(files, { autoStrip, prefix })
        if (stripRoot) log("info", `Folder pembungkus dibuang: ${stripRoot}/`)
        if (skipped) log("warn", `${skipped} entri dilewati (sampah macOS/Windows, .git, path tidak aman, duplikat)`)

        const gh = new GitHubClient({ token: config.token, owner, repo: config.repo.trim() }, { onRetry: (m) => log("warn", m) })
        return runPush(
          gh,
          {
            branch: config.branch.trim(),
            commitMessage: formatCommitMessage(config.commitMessageTemplate, entries.map((e) => e.path)),
            entries, clearRepo: mirror, scopePrefix: prefix, skipped, dryRun,
            composeMessage: config.aiEnabled && config.aiKey.trim()
              ? async ({ changes, summary, texts }) => generateChangelog(
                  { provider: config.aiProvider, apiKey: config.aiKey.trim(), model: config.aiModel, language: config.aiLanguage },
                  {
                    repo: `${owner}/${config.repo.trim()}`, branch: config.branch.trim(), changes, summary,
                    snippets: config.aiSnippets
                      ? buildSnippets([...changes.added, ...changes.modified].map((path) => ({ path, text: texts.get(path) ?? null })))
                      : undefined,
                  }
                )
              : undefined,
          },
          { log, progress: (p) => setProgress((prev) => Math.max(prev, p)), fileDone: () => {} }
        )
      })

      const commitUrl = result.commitSha ? `https://github.com/${owner}/${config.repo.trim()}/commit/${result.commitSha}` : undefined
      if (!silent) setOutcome({ result, dryRun, commitUrl })
      if (!dryRun) {
        recordUploads(result.summary.added + result.summary.modified)
        bumpContents()
        setQueue([]) // hanya dikosongkan saat sukses — kalau gagal, antrean tetap utuh untuk dicoba lagi
        toast.success(result.commitSha ? "Berhasil di-push dalam 1 commit" : "Repo sudah sama dengan isi antrean")
      }
      setShowLog(false) // sukses: ringkas log, tampilkan hasilnya
      return result
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unknown error"
      log("err", msg); setError(msg)
      toast.error(msg)
      return null
    } finally {
      setBusy("")
    }
  }

  const startPush = async () => {
    if (!mirror) { await execute(false); return }
    // Mirror = destruktif. Hitung dulu (tanpa menulis apa pun), lalu minta konfirmasi dengan ANGKA NYATA.
    const r = await execute(true, true)
    if (!r) return
    if (r.changes.deleted.length === 0) { await execute(false); return }
    setConfirmInfo({
      deleted: r.changes.deleted.length, added: r.changes.added.length, modified: r.changes.modified.length,
      kept: r.summary.unchanged, sample: r.changes.deleted.slice(0, 8),
    })
  }
  const ch = outcome?.result.changes
  const sm = outcome?.result.summary
  const changeCount = ch ? ch.added.length + ch.modified.length + ch.deleted.length : 0
  const phase = logs.length ? logs[logs.length - 1].msg : "Menyiapkan…"
  const reviewed = !!outcome?.dryRun && changeCount > 0
  const ctaLabel = reviewed ? `Luncurkan ${changeCount} perubahan` : `Unggah ${queue.length} file`
  const inlineSelect = "h-auto w-auto max-w-full justify-end gap-1 border-0 bg-transparent p-0 text-sm text-muted-foreground focus:ring-0 focus-visible:ring-2"
  const clearQueue = () => { setQueue([]); setOutcome(null); setError(null) }

  return (
    <div className="space-y-3">
      <ViewHeader title="Unggah" subtitle="Satu klik, satu commit. Hanya file yang berubah yang dikirim." />

      {/* ───── sumber ───── */}
      <div
        {...getRootProps()}
        className={cn(
          "cursor-pointer rounded-[20px] border-[1.5px] border-dashed transition-colors",
          isDragActive ? "border-primary bg-accent" : "border-primary/40 bg-accent/60 hover:bg-accent",
          queue.length ? "p-3.5" : "px-6 py-10 text-center sm:py-14"
        )}
      >
        <input {...getInputProps()} />
        {queue.length === 0 ? (
          <>
            <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-card text-primary"><CloudUpload className="h-7 w-7" strokeWidth={1.75} aria-hidden /></span>
            <p className="text-lg font-medium">{isDragActive ? "Lepaskan untuk menambahkan" : "Lepas file, folder, atau ZIP di sini"}</p>
            <p className="mt-1 text-sm text-muted-foreground">atau ketuk untuk memilih berkas</p>
          </>
        ) : (
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-card text-primary"><FileArchive className="h-6 w-6" aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-medium">{queue.length} file siap</p>
              <p className="truncate text-sm text-muted-foreground">{totalSize > 0 ? `${fmt(totalSize)} · ` : ""}{isDragActive ? "lepaskan untuk menambah" : "seret lagi untuk menambah"}</p>
            </div>
            <button type="button" disabled={running} onClick={(e) => { e.stopPropagation(); clearQueue() }} className="px-1 text-sm font-medium text-primary disabled:opacity-50">Ganti</button>
          </div>
        )}
      </div>

      <input type="file" ref={folderRef} className="hidden" multiple onChange={onFolder} {...({ webkitdirectory: "true", directory: "true" } as Record<string, string>)} />
      <input type="file" ref={zipRef} className="hidden" accept=".zip,application/zip" onChange={onZip} />
      <Group>
        <RowButton onClick={() => folderRef.current?.click()} disabled={running}>
          <FolderUp className="h-[18px] w-[18px] text-primary" aria-hidden /><span>Pilih folder</span><ChevronRight className="ml-auto h-4 w-4 text-muted-foreground" aria-hidden />
        </RowButton>
        <RowButton onClick={() => zipRef.current?.click()} disabled={busy === "zip" || running}>
          <FileArchive className="h-[18px] w-[18px] text-primary" aria-hidden /><span>{busy === "zip" ? "Membaca ZIP…" : "Ekstrak dan unggah ZIP"}</span><ChevronRight className="ml-auto h-4 w-4 text-muted-foreground" aria-hidden />
        </RowButton>
        <Row className="py-2">
          <label htmlFor="autozip" className="flex-1 cursor-pointer">Ekstrak otomatis file .zip yang di-drop</label>
          <Switch id="autozip" checked={autoExtract} onCheckedChange={setAutoExtract} />
        </Row>
      </Group>

      {/* ───── tujuan ───── */}
      {!config.token ? (
        <div className="flex flex-col items-start gap-3 rounded-2xl bg-accent p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-accent-foreground">Masukkan token GitHub di tab <b>Pengaturan</b> sebelum mengunggah.</p>
          <Button size="sm" onClick={() => setView("settings")}>Buka Pengaturan</Button>
        </div>
      ) : (
        <>
          <Group>
            <Row>
              <span>Repositori</span>
              <div className="ml-auto min-w-0 max-w-[65%]">
                <Select
                  value={config.repo ? `${owner}/${config.repo.trim()}` : ""}
                  onValueChange={(full) => {
                    const r = repositories.find((x) => x.full_name === full)
                    if (r) void setConfig({ ...config, username: r.owner.login, repo: r.name, branch: r.default_branch || "main" })
                  }}
                  disabled={running || reposLoading || repositories.length === 0}
                >
                  <SelectTrigger aria-label="Repositori tujuan" className={inlineSelect}>
                    <SelectValue placeholder={reposLoading ? "Memuat…" : repositories.length ? "Pilih repositori" : "Tidak ada repositori"} />
                  </SelectTrigger>
                  <SelectContent>
                    {repositories.map((r) => (
                      <SelectItem key={r.id} value={r.full_name}>{r.full_name}{r.private ? " (privat)" : ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </Row>
            <Row>
              <span>Branch</span>
              <div className="ml-auto min-w-0 max-w-[65%]">
                <Select value={config.branch} onValueChange={(b) => void setConfig({ ...config, branch: b })} disabled={running || !config.repo || branches.length === 0}>
                  <SelectTrigger aria-label="Branch" className={inlineSelect}><SelectValue placeholder="Branch" /></SelectTrigger>
                  <SelectContent>
                    {(branches.includes(config.branch) ? branches : [config.branch, ...branches]).filter(Boolean).map((b) => (
                      <SelectItem key={b} value={b}>{b}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </Row>
            <RowButton onClick={() => setCreateOpen(true)} disabled={running}>
              <Plus className="h-[18px] w-[18px] text-primary" aria-hidden /><span className="text-primary">Buat repo baru</span>
            </RowButton>
            <RowButton onClick={() => setView("settings")}>
              <span>Folder dan pesan commit</span>
              <span className="ml-auto flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
                <span className="truncate font-mono text-xs">{config.targetFolder.trim() || "/ (akar)"}</span><ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
              </span>
            </RowButton>
          </Group>
          {!isConfigured && <p className="px-1 text-xs text-destructive">Pilih repositori tujuan terlebih dulu.</p>}
        </>
      )}

      <CreateRepoDialog open={createOpen} onOpenChange={setCreateOpen} />

      {/* ───── antrean dan opsi ───── */}
      {queue.length > 0 && (
        <>
          <Group className="animate-rise">
            <div className="flex items-baseline justify-between gap-3 px-4 pt-3.5">
              <span className="text-base font-medium">Antrean</span>
              <span className="text-sm text-muted-foreground">{queue.length} file{totalSize > 0 ? ` · ${fmt(totalSize)}` : ""}</span>
            </div>
            <div className="p-2">
              <FileTree files={queue} disabled={running} onRemove={(ids) => setQueue((p) => p.filter((x) => !ids.includes(x.id)))} />
            </div>
          </Group>
          <Group>
            <Row className="py-3">
              <div className="min-w-0 flex-1">
                <Label htmlFor="strip" className="text-[15px] font-normal">Buang folder pembungkus</Label>
                <p className="mt-0.5 text-xs text-muted-foreground">Jika semua file ada di satu folder (mis. <code className="font-mono">proj/</code>), isinya dinaikkan ke root.</p>
              </div>
              <Switch id="strip" checked={autoStrip} onCheckedChange={setAutoStrip} disabled={running} />
            </Row>
            <Row className={cn("py-3 transition-colors", mirror && "bg-del-bg")}>
              <div className="min-w-0 flex-1">
                <Label htmlFor="mirror" className="text-[15px] font-normal">Hapus file lama (mirror)</Label>
                <p className="mt-0.5 text-xs text-muted-foreground">Hapus file di repo yang tidak ada di antrean{config.targetFolder.trim() ? ", hanya di dalam target folder" : ", seluruh repo"}.</p>
              </div>
              <Switch id="mirror" checked={mirror} onCheckedChange={setMirror} disabled={running} />
            </Row>
          </Group>
        </>
      )}

      {/* ───── tinjauan diff / hasil ───── */}
      {outcome && sm && ch && (
        <div className="animate-rise space-y-3">
          {!outcome.dryRun && (
            <div className="flex items-center gap-3 rounded-[20px] bg-card p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-add-bg text-add"><CheckCircle2 className="h-5 w-5" aria-hidden /></span>
              <div className="min-w-0 flex-1">
                <p className="text-base font-medium">{outcome.commitUrl ? "Selesai: 1 commit dibuat" : "Repo sudah sama dengan antrean"}</p>
                <p className="text-sm text-muted-foreground">{sm.requests} request API untuk seluruh perubahan.</p>
              </div>
              {outcome.commitUrl && (
                <Button asChild variant="secondary" size="sm"><a href={outcome.commitUrl} target="_blank" rel="noreferrer noopener"><ExternalLink className="h-4 w-4" aria-hidden /> Lihat commit</a></Button>
              )}
            </div>
          )}
          <DiffSummary counts={sm} changes={ch} note={outcome.dryRun ? "Pratinjau: belum ada yang ditulis ke GitHub." : undefined} />
        </div>
      )}

      {error && (
        <div className="animate-rise flex items-start gap-3 rounded-2xl bg-del-bg p-4 text-sm">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-del" aria-hidden />
          <div className="min-w-0">
            <p className="font-medium">Gagal. Antrean tetap utuh, aman dicoba lagi.</p>
            <p className="mt-1 break-words text-muted-foreground">{error}</p>
          </div>
        </div>
      )}

      {/* ───── log ───── */}
      {(running || logs.length > 0) && (
        <Group className="animate-rise">
          <RowButton onClick={() => setShowLog((v) => !v)} aria-expanded={showLog}>
            <span>Log</span><ChevronDown className={cn("ml-auto h-4 w-4 text-muted-foreground transition-transform", showLog && "rotate-180")} aria-hidden />
          </RowButton>
          {showLog && <div className="p-2"><RunConsole logs={logs} /></div>}
        </Group>
      )}

      {/* ───── aksi (menempel di atas tab bar) ───── */}
      {(queue.length > 0 || running) && (
        <div className="sticky bottom-24 z-20 lg:bottom-6">
          {running ? (
            <div className="flex items-center gap-3.5 rounded-[28px] bg-card p-3.5 ring-1 ring-border" aria-live="polite">
              <ProgressRing value={progress} />
              <div className="min-w-0">
                <p className="text-[15px] font-medium">Mengirim file…</p>
                <p className="truncate text-sm text-muted-foreground">{phase}</p>
              </div>
            </div>
          ) : (
            <div className="flex gap-2 rounded-[32px] bg-card p-1.5 ring-1 ring-border">
              <Button variant="secondary" className="h-12 shrink-0 px-5" onClick={() => execute(true)} disabled={!isConfigured}>Pratinjau</Button>
              <Button className="h-12 min-w-0 flex-1 px-4 text-[15px]" onClick={startPush} disabled={!isConfigured}>{ctaLabel}</Button>
            </div>
          )}
        </div>
      )}

      <ActivityHeatmap />

      <Dialog open={!!confirmInfo} onOpenChange={(o) => !o && setConfirmInfo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus {confirmInfo?.deleted} file dari repo?</DialogTitle>
            <DialogDescription>
              Mode mirror akan menghapus <b>{confirmInfo?.deleted}</b> file di <b>{target}</b>{config.targetFolder.trim() ? " (hanya di dalam target folder)" : ""},
              menambah <b>{confirmInfo?.added}</b>, mengubah <b>{confirmInfo?.modified}</b>, dan mempertahankan <b>{confirmInfo?.kept}</b>.
              Riwayat git tetap menyimpan versi lama, jadi bisa dipulihkan.
            </DialogDescription>
          </DialogHeader>
          {confirmInfo && confirmInfo.deleted > confirmInfo.kept + confirmInfo.added + confirmInfo.modified && (
            <div className="flex items-start gap-2 rounded-2xl bg-del-bg p-3 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-del" />
              <p>Antrean Anda ({queue.length} file) jauh lebih kecil dari isi repo — sebagian besar repo akan terhapus. Kalau Anda memilih sebuah <b>.zip</b>, pastikan ia diekstrak (bukan diunggah sebagai satu file).</p>
            </div>
          )}
          <div className="scroll-thin max-h-32 overflow-y-auto rounded-2xl bg-secondary p-2 font-mono text-xs text-del">
            {confirmInfo?.sample.map((p) => <div key={p}>− {p}</div>)}
            {confirmInfo && confirmInfo.deleted > confirmInfo.sample.length && <div className="text-muted-foreground">…dan {confirmInfo.deleted - confirmInfo.sample.length} lainnya</div>}
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => setConfirmInfo(null)}>Batal</Button>
            <Button variant="destructive" onClick={() => { setConfirmInfo(null); void execute(false) }}>Ya, hapus {confirmInfo?.deleted} file &amp; unggah</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
