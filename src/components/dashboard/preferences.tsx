
import { useState, useRef, useEffect, type ComponentProps, type ReactNode } from "react"
import { toast } from "sonner"
import { Download, Upload, Trash, CheckCircle2, XCircle, Eye, EyeOff, ShieldAlert, ExternalLink } from "lucide-react"
import { useWorkspace, defaultConfig, type PushConfig } from "@/lib/workspace"
import { ViewHeader } from "@/components/shell/view-header"
import { Group, Row, RowButton } from "@/components/ui/group"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { normalizeFolder } from "@/lib/zippush/paths"
import { cn } from "@/lib/utils"
import { PROVIDERS, type AiProvider, type AiLanguage } from "@/lib/zippush/ai"

const TOKEN_URL = "https://github.com/settings/tokens/new?scopes=repo,workflow&description=Naquth"

/** Bagian ala pengaturan native: caption di atas, grup inset, catatan kaki di bawah. */
function Section({ title, footer, children }: { title: string; footer?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 ml-4 mt-6 text-[13px] font-normal tracking-normal text-muted-foreground">{title}</h2>
      <Group>{children}</Group>
      {footer && <div className="mx-4 mt-1.5 space-y-1 text-xs text-muted-foreground">{footer}</div>}
    </section>
  )
}

/** Input satu baris, rata kanan, tanpa kotak. */
function InlineInput({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cn("min-w-0 flex-1 bg-transparent py-3 text-right text-[15px] outline-none placeholder:text-muted-foreground/60", className)} {...rest} />
}

const inlineSelect = "h-auto w-auto max-w-full justify-end gap-1 border-0 bg-transparent p-0 text-[15px] text-muted-foreground focus:ring-0 focus-visible:ring-2"
const rowLabel = "shrink-0 text-[15px] font-normal"

export function Preferences() {
  const { config, setConfig, clearAll, user, scopes, userError, owner, repositories, branches, refreshUser } = useWorkspace()
  const [form, setForm] = useState<PushConfig>(config)
  const [showToken, setShowToken] = useState(false)
  const [showAiKey, setShowAiKey] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => setForm(config), [config])
  const patch = (p: Partial<PushConfig>) => setForm((f) => ({ ...f, ...p }))

  const handleSave = async () => {
    try { normalizeFolder(form.targetFolder) } catch (e) { return toast.error((e as Error).message) }
    await setConfig({ ...form, aiKey: form.aiKey.trim(), aiModel: form.aiModel.trim(), token: form.token.trim(), username: form.username.trim(), repo: form.repo.trim(), branch: form.branch.trim() || "main" })
    toast.success("Pengaturan disimpan")
  }

  const handleClear = async () => {
    await clearAll()
    toast.info("Sesi dan data lokal dihapus")
  }

  const exportConfig = () => {
    // token & kunci AI SENGAJA tidak diekspor
    const { token: _t, aiKey: _k, rememberToken: _r, ...safe } = form
    void _t; void _k; void _r
    const url = URL.createObjectURL(new Blob([JSON.stringify(safe, null, 2)], { type: "application/json" }))
    const a = document.createElement("a")
    a.href = url; a.download = "naquth-config.json"; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const importConfig = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const d = JSON.parse(String(reader.result)) as Record<string, unknown>
        const s = (v: unknown, fb: string) => (typeof v === "string" ? v : fb)
        patch({
          username: s(d.username, ""), repo: s(d.repo, ""), branch: s(d.branch, "main"),
          targetFolder: s(d.targetFolder, ""), commitMessageTemplate: s(d.commitMessageTemplate, defaultConfig.commitMessageTemplate),
          aiEnabled: d.aiEnabled === true, aiSnippets: d.aiSnippets === true,
          aiProvider: (typeof d.aiProvider === "string" && d.aiProvider in PROVIDERS ? d.aiProvider : defaultConfig.aiProvider) as AiProvider,
          aiLanguage: (d.aiLanguage === "en" ? "en" : "id") as AiLanguage, aiModel: s(d.aiModel, ""),
        })
        toast.success("Konfigurasi diimpor (token tidak ikut). Tekan Simpan.")
      } catch {
        toast.error("File konfigurasi tidak valid")
      }
    }
    reader.readAsText(file)
  }

  const selectedFull = form.repo ? `${form.username || owner}/${form.repo}` : ""
  const onPickRepo = (full: string) => {
    const r = repositories.find((x) => x.full_name === full)
    if (r) patch({ username: r.owner.login, repo: r.name, branch: r.default_branch || "main" })
  }
  const hasRepoScope = scopes === null || scopes.includes("repo")
  const broadScopes = (scopes ?? []).filter((s) => s.startsWith("admin:"))

  return (
    <div>
      <ViewHeader title="Pengaturan" subtitle="Semuanya tersimpan hanya di browser ini." />

      {/* ───── akun ───── */}
      <Section
        title="Akun GitHub"
        footer={
          <>
            <p>Token dikirim langsung dari browser ke api.github.com, tidak lewat server kami.</p>
            {user && !userError && <p className="flex items-center gap-1.5 text-sm font-medium text-success"><CheckCircle2 className="h-4 w-4" aria-hidden /> Terhubung sebagai @{user.login}</p>}
            {userError && <p className="flex items-center gap-1.5 text-sm font-medium text-destructive"><XCircle className="h-4 w-4 shrink-0" aria-hidden /> {userError}</p>}
          </>
        }
      >
        {user && !userError && (
          <Row className="py-2.5">
            <Avatar className="h-10 w-10">
              <AvatarImage src={user.avatar_url} alt={user.login} />
              <AvatarFallback>{user.login?.substring(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate text-[15px] font-medium">{user.name || user.login}</p>
              <p className="break-words font-mono text-[11px] text-muted-foreground">
                {scopes === null ? "Fine-grained token (scope tidak ditampilkan GitHub)" : `Scope: ${scopes.join(", ") || "—"}`}
              </p>
            </div>
          </Row>
        )}
        <Row>
          <Label htmlFor="token" className={rowLabel}>Personal Access Token</Label>
          <InlineInput id="token" type={showToken ? "text" : "password"} value={form.token} onChange={(e) => patch({ token: e.target.value })}
            placeholder="ghp_… atau github_pat_…" autoComplete="off" spellCheck={false} className="font-mono text-[13px]" />
          <button type="button" onClick={() => setShowToken((v) => !v)} aria-label="Tampilkan/sembunyikan token" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary">
            {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </Row>
        <Row className="py-3">
          <div className="min-w-0 flex-1">
            <Label htmlFor="remember" className={rowLabel}>Ingat token di perangkat ini</Label>
            <p className="mt-0.5 text-xs text-muted-foreground">Mati (disarankan): token hanya hidup selama tab terbuka. Hidup: disimpan <b>tanpa enkripsi</b> di browser ini. Jangan aktifkan di perangkat bersama.</p>
          </div>
          <Switch id="remember" checked={form.rememberToken} onCheckedChange={(v) => patch({ rememberToken: v })} />
        </Row>
        <RowButton onClick={() => { if (!form.token) return toast.error("Token diperlukan"); void handleSave().then(refreshUser) }} className="font-medium text-primary">
          Simpan &amp; uji koneksi
        </RowButton>
        <a href={TOKEN_URL} target="_blank" rel="noreferrer noopener" className="flex min-h-[46px] w-full items-center gap-3 border-t border-border/70 px-4 text-[15px] text-primary transition-colors hover:bg-secondary">
          Buat token di GitHub <ExternalLink className="ml-auto h-4 w-4" aria-hidden />
        </a>
      </Section>

      {user && broadScopes.length > 0 && (
        <p className="mt-3 flex items-start gap-2 rounded-2xl bg-mod-bg p-3.5 text-sm">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-mod" aria-hidden />
          <span>Token ini punya akses sangat luas ({broadScopes.slice(0, 3).join(", ")}{broadScopes.length > 3 ? ", …" : ""}). Naquth hanya butuh <code className="font-mono">repo</code> (+ <code className="font-mono">workflow</code>). Buat token baru yang lebih sempit, idealnya fine-grained untuk satu repo, lalu cabut yang ini.</span>
        </p>
      )}
      {user && !hasRepoScope && (
        <p className="mt-3 rounded-2xl bg-mod-bg p-3.5 text-sm font-medium text-mod">Token classic ini tidak punya scope <code className="font-mono">repo</code>, jadi unggahan ke repo privat akan gagal.</p>
      )}

      {/* ───── tujuan ───── */}
      <Section
        title="Tujuan dan commit"
        footer={<p>Variabel pesan commit: <code className="font-mono">{"{filename}"}</code> <code className="font-mono">{"{count}"}</code> <code className="font-mono">{"{date}"}</code></p>}
      >
        <Row>
          <Label className={rowLabel}>Repositori</Label>
          <div className="ml-auto flex min-w-0 max-w-[70%] justify-end">
            {repositories.length > 0 ? (
              <Select value={selectedFull} onValueChange={onPickRepo}>
                <SelectTrigger aria-label="Repositori" className={inlineSelect}><SelectValue placeholder="Pilih repositori" /></SelectTrigger>
                <SelectContent>
                  {repositories.map((r) => <SelectItem key={r.id} value={r.full_name}>{r.full_name}{r.private ? " 🔒" : ""}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : (
              <div className="flex gap-2">
                <InlineInput value={form.username} onChange={(e) => patch({ username: e.target.value })} placeholder="owner" aria-label="Owner" autoComplete="off" className="w-24" />
                <InlineInput value={form.repo} onChange={(e) => patch({ repo: e.target.value })} placeholder="repo" aria-label="Repositori" autoComplete="off" className="w-28" />
              </div>
            )}
          </div>
        </Row>
        <Row>
          <Label htmlFor="branch" className={rowLabel}>Branch</Label>
          <div className="ml-auto flex min-w-0 max-w-[70%] flex-1 justify-end">
            {branches.length > 0 ? (
              <Select value={form.branch} onValueChange={(v) => patch({ branch: v })}>
                <SelectTrigger id="branch" className={inlineSelect}><SelectValue placeholder="Pilih branch" /></SelectTrigger>
                <SelectContent>{branches.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}</SelectContent>
              </Select>
            ) : (
              <InlineInput id="branch" value={form.branch} onChange={(e) => patch({ branch: e.target.value })} placeholder="main" autoComplete="off" />
            )}
          </div>
        </Row>
        <Row>
          <Label htmlFor="folder" className={rowLabel}>Target folder (opsional)</Label>
          <InlineInput id="folder" value={form.targetFolder} onChange={(e) => patch({ targetFolder: e.target.value })} placeholder="/ (akar)" autoComplete="off" className="font-mono text-[13px]" />
        </Row>
        <Row>
          <Label htmlFor="msg" className={rowLabel}>Pesan commit</Label>
          <InlineInput id="msg" value={form.commitMessageTemplate} onChange={(e) => patch({ commitMessageTemplate: e.target.value })} placeholder="Upload {filename}" className="font-mono text-[13px]" />
        </Row>
      </Section>

      {/* ───── changelog AI ───── */}
      <Section
        title="Changelog AI"
        footer={
          <>
            <p>Pesan commit dibuat dari perubahan nyata di setiap unggahan. Bila gagal atau kunci kosong, otomatis memakai template pesan commit.</p>
            {form.aiEnabled && <p>Kunci dikirim langsung dari browser ke <code className="font-mono">{PROVIDERS[form.aiProvider].host}</code>, disimpan seperti token (hanya sesi, kecuali &ldquo;ingat token&rdquo; aktif), dan tidak ikut diekspor.</p>}
            {form.aiEnabled && <p>Cuplikan isi file: bila hidup, ±500 karakter awal dari maks. 10 file teks juga dikirim ke penyedia AI. Jangan aktifkan untuk kode rahasia.</p>}
          </>
        }
      >
        <Row>
          <Label htmlFor="ai-on" className={rowLabel}>Buat pesan commit dengan AI</Label>
          <Switch id="ai-on" className="ml-auto" checked={form.aiEnabled} onCheckedChange={(v) => patch({ aiEnabled: v })} />
        </Row>
        {form.aiEnabled && (
          <>
            <Row>
              <Label className={rowLabel}>Penyedia</Label>
              <div className="ml-auto">
                <Select value={form.aiProvider} onValueChange={(v) => patch({ aiProvider: v as AiProvider })}>
                  <SelectTrigger aria-label="Penyedia" className={inlineSelect}><SelectValue /></SelectTrigger>
                  <SelectContent>{(Object.keys(PROVIDERS) as AiProvider[]).map((k) => <SelectItem key={k} value={k}>{PROVIDERS[k].label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </Row>
            <Row>
              <Label className={rowLabel}>Bahasa pesan</Label>
              <div className="ml-auto">
                <Select value={form.aiLanguage} onValueChange={(v) => patch({ aiLanguage: v as AiLanguage })}>
                  <SelectTrigger aria-label="Bahasa pesan" className={inlineSelect}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="id">Bahasa Indonesia</SelectItem>
                    <SelectItem value="en">English</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </Row>
            <Row>
              <Label htmlFor="ai-key" className={rowLabel}>API key</Label>
              <InlineInput id="ai-key" type={showAiKey ? "text" : "password"} value={form.aiKey} onChange={(e) => patch({ aiKey: e.target.value })} placeholder="Tempel API key" autoComplete="off" />
              <button type="button" onClick={() => setShowAiKey((v) => !v)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary" aria-label={showAiKey ? "Sembunyikan kunci" : "Tampilkan kunci"}>
                {showAiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </Row>
            <Row>
              <Label htmlFor="ai-model" className={rowLabel}>Model (opsional)</Label>
              <InlineInput id="ai-model" value={form.aiModel} onChange={(e) => patch({ aiModel: e.target.value })} placeholder={form.aiProvider === "openrouter" ? "Otomatis" : PROVIDERS[form.aiProvider].defaultModel} autoComplete="off" spellCheck={false} className="font-mono text-[13px]" />
            </Row>
            <Row>
              <Label htmlFor="ai-snip" className={rowLabel}>Sertakan cuplikan isi file</Label>
              <Switch id="ai-snip" className="ml-auto" checked={form.aiSnippets} onCheckedChange={(v) => patch({ aiSnippets: v })} />
            </Row>
          </>
        )}
      </Section>

      {/* ───── data ───── */}
      <Section title="Data lokal" footer={<p>Ekspor tidak menyertakan token maupun kunci AI.</p>}>
        <input type="file" ref={fileRef} className="hidden" accept=".json,application/json" onChange={importConfig} />
        <RowButton onClick={exportConfig} aria-label="Ekspor konfigurasi" className="text-primary"><Download className="h-[18px] w-[18px]" aria-hidden /> Ekspor konfigurasi</RowButton>
        <RowButton onClick={() => fileRef.current?.click()} aria-label="Impor konfigurasi" className="text-primary"><Upload className="h-[18px] w-[18px]" aria-hidden /> Impor konfigurasi</RowButton>
        <RowButton onClick={handleClear} className="text-destructive"><Trash className="h-[18px] w-[18px]" aria-hidden /> Hapus sesi di perangkat ini</RowButton>
      </Section>

      <div className="sticky bottom-24 z-20 mt-6 lg:bottom-6">
        <div className="rounded-[32px] bg-card p-1.5 ring-1 ring-border">
          <Button onClick={handleSave} className="h-12 w-full text-[15px]">Simpan</Button>
        </div>
      </div>
    </div>
  )
}
