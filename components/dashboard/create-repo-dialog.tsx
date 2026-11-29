"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Lock, Globe } from "lucide-react"
import { useWorkspace } from "@/lib/workspace"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const NAME_RE = /^[A-Za-z0-9._-]{1,100}$/

/** Dialog "Buat repositori baru" — dipakai di beranda (Unggah) dan tab Repositori. */
export function CreateRepoDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { client, config, setConfig, refreshRepositories } = useWorkspace()
  const [name, setName] = useState("")
  const [desc, setDesc] = useState("")
  const [isPrivate, setIsPrivate] = useState(true)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (!NAME_RE.test(name)) return toast.error("Nama repo hanya boleh huruf, angka, titik, strip, dan underscore.")
    setBusy(true)
    try {
      const repo = await client.createRepo(name, desc, isPrivate)
      await setConfig({ ...config, username: repo.owner.login, repo: repo.name, branch: repo.default_branch || "main" })
      toast.success(`Repositori ${repo.full_name} dibuat dan dijadikan target.`)
      setName(""); setDesc("")
      onOpenChange(false)
      refreshRepositories()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal membuat repositori")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Buat repositori baru</DialogTitle>
          <DialogDescription>Akan dibuat dengan README awal, lalu dijadikan target.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2"><Label htmlFor="rn">Nama repositori *</Label><Input id="rn" value={name} onChange={(e) => setName(e.target.value)} placeholder="my-awesome-project" autoComplete="off" /></div>
          <div className="space-y-2"><Label htmlFor="rd">Deskripsi</Label><Input id="rd" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Deskripsi singkat" /></div>
          <div className="flex items-center justify-between gap-3 rounded-2xl border bg-secondary/40 p-3.5">
            <div className="space-y-0.5">
              <Label className="flex items-center gap-2 text-sm">{isPrivate ? <Lock className="h-4 w-4" /> : <Globe className="h-4 w-4" />} Repositori Privat</Label>
              <p className="text-xs text-muted-foreground">{isPrivate ? "Hanya Anda dan kolaborator yang bisa melihat." : "Siapa pun di internet bisa melihat."}</p>
            </div>
            <Switch checked={isPrivate} onCheckedChange={setIsPrivate} />
          </div>
          <Button className="w-full" onClick={submit} disabled={busy || !name}>{busy ? "Membuat…" : "Buat Repositori"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
