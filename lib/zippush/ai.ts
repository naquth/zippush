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
const TIMEOUT_MS = 25_000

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
    `Write in ${bahasa}.`,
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

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<any> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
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

async function request(s: AiSettings, d: ChangeDigest): Promise<{ text: string; finish: string }> {
  const model = s.model.trim() || PROVIDERS[s.provider].defaultModel
  const sys = systemPrompt(s.language)
  const usr = userPrompt(d)
  let text = ''
  let finish = ''

  if (s.provider === 'anthropic') {
    const r = await post('https://api.anthropic.com/v1/messages', {
      'x-api-key': s.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    }, { model, max_tokens: 1200, system: sys, messages: [{ role: 'user', content: usr }] })
    text = (r.content ?? []).map((b: { text?: string }) => b.text ?? '').join('')
  } else if (s.provider === 'gemini') {
    const r = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      { 'x-goog-api-key': s.apiKey },
      { systemInstruction: { parts: [{ text: sys }] }, contents: [{ role: 'user', parts: [{ text: usr }] }], generationConfig: { maxOutputTokens: 2000, temperature: 0.3 } })
    text = (r.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('')
  } else {
    const base = { openai: 'https://api.openai.com/v1', groq: 'https://api.groq.com/openai/v1', openrouter: 'https://openrouter.ai/api/v1' }[s.provider]
    const r = await post(`${base}/chat/completions`, { authorization: `Bearer ${s.apiKey}` },
      { model, max_tokens: 2000, temperature: 0.3, messages: [{ role: 'system', content: sys }, { role: 'user', content: usr }] })
    const c = r.choices?.[0]?.message?.content
    // sebagian model mengirim content berupa array bagian-bagian teks
    text = Array.isArray(c) ? c.map((x: { text?: string }) => x?.text ?? '').join('') : typeof c === 'string' ? c : ''
    finish = r.choices?.[0]?.finish_reason ?? ''
  }

  return { text, finish }
}

/** Satu kali panggilan; model "berpikir" bisa menghabiskan token sebelum menulis jawaban → kosong. */
async function callOnce(s: AiSettings, d: ChangeDigest): Promise<{ text: string; finish: string }> {
  return request(s, d)
}

export async function generateChangelog(s: AiSettings, d: ChangeDigest): Promise<string> {
  // OpenRouter "free" memilih model acak: kalau satu menjawab kosong, coba lagi (bisa dapat model lain).
  const attempts = s.provider === 'openrouter' ? 3 : 2
  let finish = ''
  for (let i = 0; i < attempts; i++) {
    const r = await callOnce(s, d)
    const msg = cleanMessage(r.text)
    if (msg) return msg
    finish = r.finish
  }
  throw new Error(`AI mengembalikan pesan kosong${finish ? ` (alasan berhenti: ${finish})` : ''} — coba model lain di Pengaturan`)
}
