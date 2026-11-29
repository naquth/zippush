import type { ChangeSet, PushSummary } from './types'

export type AiProvider = 'anthropic' | 'openai' | 'groq' | 'openrouter' | 'gemini'
export type AiLanguage = 'id' | 'en'

export interface AiSettings {
  provider: AiProvider
  apiKey: string
  /** kosong = model bawaan penyedia */
  model: string
  language: AiLanguage
}

export const PROVIDERS: Record<AiProvider, { label: string; host: string; defaultModel: string }> = {
  anthropic: { label: 'Anthropic (Claude)', host: 'api.anthropic.com', defaultModel: 'claude-haiku-4-5' },
  openai: { label: 'OpenAI', host: 'api.openai.com', defaultModel: 'gpt-4o-mini' },
  gemini: { label: 'Google Gemini', host: 'generativelanguage.googleapis.com', defaultModel: 'gemini-2.0-flash' },
  groq: { label: 'Groq', host: 'api.groq.com', defaultModel: 'llama-3.3-70b-versatile' },
  openrouter: { label: 'OpenRouter (model gratis)', host: 'openrouter.ai', defaultModel: 'openrouter/free' },
}

export interface ChangeDigest {
  repo: string
  branch: string
  changes: ChangeSet
  summary: PushSummary
  /** path → cuplikan teks (hanya bila pengguna mengizinkan) */
  snippets?: Record<string, string>
}

const MAX_PATHS_PER_GROUP = 60
const MAX_SNIPPET_FILES = 10
const SNIPPET_CHARS = 500
const TIMEOUT_MS = 20_000
const RACE_SIZE = 3

/** Ambil cuplikan awal dari file teks yang baru/berubah. */
export function buildSnippets(files: { path: string; text: string | null }[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const f of files) {
    if (f.text === null || Object.keys(out).length >= MAX_SNIPPET_FILES) continue
    out[f.path] = f.text.slice(0, SNIPPET_CHARS)
  }
  return out
}

function systemPrompt(lang: AiLanguage): string {
  const bahasa = lang === 'id' ? 'Bahasa Indonesia' : 'English'
  return [
    'You write git commit messages that double as a short changelog entry.',
    `Write the ENTIRE message (subject and bullets) in ${bahasa}, regardless of the language of the file names or content.`,
    'Format: first line is a subject of at most 72 characters in imperative mood, optionally prefixed with a conventional type (feat, fix, docs, refactor, chore, style, test).',
    'Then a blank line and 2-6 bullet points ("- ") describing the notable changes, grouped logically. Mention file names only when helpful.',
    'Base everything strictly on the data given. Never invent features. No markdown fences, no preamble, no closing remarks. Output the commit message only.',
  ].join('\n')
}

function userPrompt(d: ChangeDigest): string {
  const list = (title: string, items: string[]) =>
    items.length
      ? `${title} (${items.length}):\n` +
        items.slice(0, MAX_PATHS_PER_GROUP).map((p) => `  ${p}`).join('\n') +
        (items.length > MAX_PATHS_PER_GROUP ? `\n  … +${items.length - MAX_PATHS_PER_GROUP} more` : '')
      : ''
  const parts = [
    `Repository: ${d.repo} (branch ${d.branch})`,
    list('Added', d.changes.added),
    list('Modified', d.changes.modified),
    list('Deleted', d.changes.deleted),
    `Unchanged files skipped: ${d.summary.unchanged}`,
  ]
  if (d.snippets && Object.keys(d.snippets).length) {
    parts.push('Content excerpts (start of each file):')
    for (const [p, s] of Object.entries(d.snippets)) parts.push(`--- ${p}\n${s}`)
  }
  return parts.filter(Boolean).join('\n\n')
}

async function post(url: string, headers: Record<string, string>, body: unknown, outer?: AbortSignal): Promise<any> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  const relay = () => ctl.abort()
  outer?.addEventListener('abort', relay)
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctl.signal })
    if (!res.ok) {
      let detail = ''
      try { detail = ((await res.json())?.error?.message ?? '') as string } catch { /* bukan JSON */ }
      throw new Error(`AI ${res.status}${detail ? `: ${detail.slice(0, 160)}` : ''}`)
    }
    return await res.json()
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new Error('AI tidak merespons (timeout)')
    throw e
  } finally {
    clearTimeout(timer)
    outer?.removeEventListener('abort', relay)
  }
}

/** Rapikan keluaran model: buang pagar kode/pembuka, batasi panjang subjek. */
export function cleanMessage(raw: string): string {
  let t = raw.trim().replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/, '').trim()
  t = t.replace(/^(commit message|pesan commit)\s*:\s*/i, '')
  const lines = t.split('\n')
  if (lines[0].length > 72) lines[0] = lines[0].slice(0, 69).trimEnd() + '…'
  return lines.join('\n').slice(0, 1800).trim()
}

async function request(s: AiSettings, d: ChangeDigest, model: string, signal?: AbortSignal): Promise<{ text: string; finish: string }> {
  const sys = systemPrompt(s.language)
  const usr = userPrompt(d)
  let text = ''
  let finish = ''

  if (s.provider === 'anthropic') {
    const r = await post('https://api.anthropic.com/v1/messages', {
      'x-api-key': s.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    }, { model, max_tokens: 1200, system: sys, messages: [{ role: 'user', content: usr }] }, signal)
    text = (r.content ?? []).map((b: { text?: string }) => b.text ?? '').join('')
  } else if (s.provider === 'gemini') {
    const r = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      { 'x-goog-api-key': s.apiKey },
      { systemInstruction: { parts: [{ text: sys }] }, contents: [{ role: 'user', parts: [{ text: usr }] }], generationConfig: { maxOutputTokens: 2000, temperature: 0.3 } }, signal)
    text = (r.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('')
  } else {
    const base = { openai: 'https://api.openai.com/v1', groq: 'https://api.groq.com/openai/v1', openrouter: 'https://openrouter.ai/api/v1' }[s.provider]
    const r = await post(`${base}/chat/completions`, { authorization: `Bearer ${s.apiKey}` },
      { model, max_tokens: 2000, temperature: 0.3, messages: [{ role: 'system', content: sys }, { role: 'user', content: usr }] }, signal)
    const c = r.choices?.[0]?.message?.content
    // sebagian model mengirim content berupa array bagian-bagian teks
    text = Array.isArray(c) ? c.map((x: { text?: string }) => x?.text ?? '').join('') : typeof c === 'string' ? c : ''
    finish = r.choices?.[0]?.finish_reason ?? ''
  }

  return { text, finish }
}

interface ModelInfo {
  id: string
  context_length?: number
  pricing?: { prompt?: string; completion?: string }
  architecture?: { output_modalities?: string[] }
}

const FAMILY = /(llama|gemma|mistral|qwen|gpt-oss|deepseek-(chat|v3)|glm|nemotron)/i
const THINKER = /(r1|thinking|reason|qwq|\bo[13]\b)/i
let freeCache: { at: number; ids: string[] } | null = null

/** Daftar model gratis OpenRouter yang sedang tersedia (publik, tanpa kunci), diurutkan paling layak dulu. */
export async function listFreeModels(): Promise<string[]> {
  if (freeCache && Date.now() - freeCache.at < 30 * 60_000) return freeCache.ids
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 6_000)
  try {
    const res = await fetch('https://openrouter.ai/api/v1/models', { signal: ctl.signal })
    if (!res.ok) return []
    const data = ((await res.json())?.data ?? []) as ModelInfo[]
    const ids = data
      .filter((m) => m?.id && m.pricing?.prompt === '0' && m.pricing?.completion === '0')
      .filter((m) => !m.architecture?.output_modalities || m.architecture.output_modalities.includes('text'))
      .filter((m) => (m.context_length ?? 0) >= 8000 && !THINKER.test(m.id) && !m.id.startsWith('openrouter/'))
      .sort((a, b) => Number(FAMILY.test(b.id)) - Number(FAMILY.test(a.id)) || (b.context_length ?? 0) - (a.context_length ?? 0))
      .map((m) => m.id)
    if (ids.length) freeCache = { at: Date.now(), ids }
    return ids
  } catch {
    return []
  } finally {
    clearTimeout(timer)
  }
}

/** Jalankan beberapa model sekaligus; yang pertama menghasilkan pesan menang, sisanya dibatalkan. */
async function raceModels(s: AiSettings, d: ChangeDigest, models: string[]): Promise<string> {
  const stop = new AbortController()
  const tasks = models.map(async (m) => {
    const r = await request(s, d, m, stop.signal)
    const msg = cleanMessage(r.text)
    if (!msg) throw new Error(`kosong${r.finish ? ` (${r.finish})` : ''}`)
    return msg
  })
  try {
    return await Promise.any(tasks)
  } catch (e) {
    const errs = ((e as AggregateError).errors ?? []) as Error[]
    throw new Error(`Semua model gratis gagal: ${errs.map((x) => x.message).slice(0, 2).join('; ')} — coba lagi atau isi model manual`)
  } finally {
    stop.abort()
  }
}

export async function generateChangelog(s: AiSettings, d: ChangeDigest): Promise<string> {
  const manual = s.model.trim()

  // OpenRouter tanpa model manual: balapan beberapa model gratis supaya satu yang lambat/macet tidak menahan commit.
  if (s.provider === 'openrouter' && !manual) {
    const free = (await listFreeModels()).slice(0, RACE_SIZE)
    return raceModels(s, d, free.length ? free : [PROVIDERS.openrouter.defaultModel])
  }

  const model = manual || PROVIDERS[s.provider].defaultModel
  let finish = ''
  for (let i = 0; i < 2; i++) {
    const r = await request(s, d, model)
    const msg = cleanMessage(r.text)
    if (msg) return msg
    finish = r.finish
  }
  throw new Error(`AI mengembalikan pesan kosong${finish ? ` (alasan berhenti: ${finish})` : ''} — coba model lain di Pengaturan`)
}

/** Hapus cache daftar model (dipakai tes). */
export const clearModelCache = () => { freeCache = null }
