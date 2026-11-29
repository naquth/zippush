"use client"
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from "react"
import { del, get, set } from "idb-keyval"
import { GitHubClient, type GitHubRepo, type GitHubUser } from "@/lib/zippush/github"
import type { AiProvider, AiLanguage } from "@/lib/zippush/ai"

export interface PushConfig {
  token: string
  /** pemilik repo (user/organisasi); kosong = akun yang login */
  username: string
  repo: string
  branch: string
  targetFolder: string
  commitMessageTemplate: string
  /** true = token & kunci AI disimpan di perangkat; false = hanya selama tab terbuka */
  rememberToken: boolean
  /** Changelog commit otomatis dari AI */
  aiEnabled: boolean
  aiProvider: AiProvider
  aiModel: string
  aiKey: string
  aiLanguage: AiLanguage
  /** sertakan cuplikan isi file (teks) ke penyedia AI — default mati */
  aiSnippets: boolean
}

export type UploadLedger = Record<string, number>

export const defaultConfig: PushConfig = {
  token: "",
  username: "",
  repo: "",
  branch: "main",
  targetFolder: "",
  commitMessageTemplate: "Upload {filename}",
  rememberToken: false,
  aiEnabled: false,
  aiProvider: "anthropic",
  aiModel: "",
  aiKey: "",
  aiLanguage: "id",
  aiSnippets: false,
}

export interface WorkspaceState {
  config: PushConfig
  setConfig: (next: PushConfig) => Promise<void>
  clearAll: () => Promise<void>
  ready: boolean
  user: GitHubUser | null
  scopes: string[] | null
  userError: string | null
  owner: string
  repositories: GitHubRepo[]
  reposLoading: boolean
  branches: string[]
  isConfigured: boolean
  client: GitHubClient
  refreshUser: () => void
  refreshRepositories: () => void
  /** naik tiap isi repo berubah → Penjelajah memuat ulang */
  contentsVersion: number
  bumpContents: () => void
  uploadHistory: UploadLedger
  recordUploads: (count: number) => void
}

const K = { config: "naquth-config", token: "naquth-token", aiKey: "naquth-ai-key", ledger: "naquth-upload-history" } as const
const SECRETS = ["token", "aiKey"] as const

const Ctx = createContext<WorkspaceState | null>(null)
const describe = (e: unknown) => (e instanceof Error ? e.message : "Terjadi kesalahan")
const today = () => new Date().toISOString().slice(0, 10)

/** Rahasia (token/kunci) dipisah dari config biasa: sesi = sessionStorage, ingat = IndexedDB. */
async function writeSecret(key: string, value: string, remember: boolean) {
  if (remember) {
    sessionStorage.removeItem(key)
    await set(key, value)
    return
  }
  await del(key)
  if (value) sessionStorage.setItem(key, value)
  else sessionStorage.removeItem(key)
}
async function readSecret(key: string, remember: boolean): Promise<string> {
  return remember ? ((await get(key)) as string | undefined) ?? "" : sessionStorage.getItem(key) ?? ""
}

type Remote = { user: GitHubUser | null; scopes: string[] | null; userError: string | null; repositories: GitHubRepo[]; reposLoading: boolean; branches: string[] }
type RemoteAction = Partial<Remote>
const remoteInit: Remote = { user: null, scopes: null, userError: null, repositories: [], reposLoading: false, branches: [] }
const remoteReducer = (s: Remote, a: RemoteAction): Remote => ({ ...s, ...a })

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [config, setConfigState] = useState<PushConfig>(defaultConfig)
  const [ready, setReady] = useState(false)
  const [remote, patchRemote] = useReducer(remoteReducer, remoteInit)
  const [ledger, setLedger] = useState<UploadLedger>({})
  const [ticks, setTicks] = useState({ user: 0, repos: 0, contents: 0 })
  const bump = (k: keyof typeof ticks) => setTicks((t) => ({ ...t, [k]: t[k] + 1 }))

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const saved = ((await get(K.config)) as Partial<PushConfig> | undefined) ?? {}
        const base: PushConfig = { ...defaultConfig, ...saved, token: "", aiKey: "" }
        const [token, aiKey] = await Promise.all([readSecret(K.token, base.rememberToken), readSecret(K.aiKey, base.rememberToken)])
        const saw = ((await get(K.ledger)) as UploadLedger | undefined) ?? {}
        if (!alive) return
        setConfigState({ ...base, token, aiKey })
        setLedger(saw)
      } catch (e) {
        console.error("Gagal memuat data lokal", e)
      } finally {
        if (alive) setReady(true)
      }
    })()
    return () => { alive = false }
  }, [])

  const setConfig = useCallback(async (next: PushConfig) => {
    setConfigState(next)
    try {
      const plain: Record<string, unknown> = { ...next }
      for (const f of SECRETS) delete plain[f]
      await set(K.config, plain)
      await writeSecret(K.token, next.token, next.rememberToken)
      await writeSecret(K.aiKey, next.aiKey, next.rememberToken)
    } catch (e) {
      console.error("Gagal menyimpan konfigurasi", e)
    }
  }, [])

  const clearAll = useCallback(async () => {
    setConfigState(defaultConfig)
    patchRemote(remoteInit)
    try {
      await Promise.all([del(K.config), del(K.token), del(K.aiKey)])
      sessionStorage.removeItem(K.token)
      sessionStorage.removeItem(K.aiKey)
    } catch (e) { console.error(e) }
  }, [])

  const recordUploads = useCallback((count: number) => {
    if (count <= 0) return
    setLedger((prev) => {
      const next = { ...prev, [today()]: (prev[today()] ?? 0) + count }
      set(K.ledger, next).catch((e) => console.error("Gagal menyimpan riwayat", e))
      return next
    })
  }, [])

  // akun + scope token
  useEffect(() => {
    if (!ready) return
    if (!config.token) { patchRemote({ user: null, scopes: null, userError: null }); return }
    let alive = true
    new GitHubClient({ token: config.token }).getUser().then(
      ({ user, scopes }) => { if (alive) patchRemote({ user, scopes, userError: null }) },
      (e) => { if (alive) patchRemote({ user: null, scopes: null, userError: describe(e) }) }
    )
    return () => { alive = false }
  }, [ready, config.token, ticks.user])

  // repo (termasuk privat/organisasi, dengan pagination)
  useEffect(() => {
    if (!ready) return
    if (!config.token) { patchRemote({ repositories: [] }); return }
    let alive = true
    patchRemote({ reposLoading: true })
    new GitHubClient({ token: config.token }).listRepos().then(
      (repositories) => { if (alive) patchRemote({ repositories, reposLoading: false }) },
      (e) => { console.error(describe(e)); if (alive) patchRemote({ reposLoading: false }) }
    )
    return () => { alive = false }
  }, [ready, config.token, ticks.repos])

  const owner = (config.username.trim() || remote.user?.login || "").trim()
  const repoName = config.repo.trim()
  const client = useMemo(() => new GitHubClient({ token: config.token, owner, repo: repoName }), [config.token, owner, repoName])

  useEffect(() => {
    patchRemote({ branches: [] })
    if (!ready || !config.token || !owner || !repoName) return
    let alive = true
    client.listBranches().then(
      (branches) => { if (alive) patchRemote({ branches }) },
      () => { if (alive) patchRemote({ branches: [] }) }
    )
    return () => { alive = false }
  }, [ready, client, config.token, owner, repoName])

  const value: WorkspaceState = {
    config, setConfig, clearAll, ready, owner, client,
    ...remote,
    isConfigured: Boolean(config.token && owner && repoName && config.branch.trim()),
    refreshUser: () => bump("user"),
    refreshRepositories: () => bump("repos"),
    contentsVersion: ticks.contents,
    bumpContents: () => bump("contents"),
    uploadHistory: ledger,
    recordUploads,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useWorkspace(): WorkspaceState {
  const v = useContext(Ctx)
  if (!v) throw new Error("useWorkspace harus dipakai di dalam WorkspaceProvider")
  return v
}
