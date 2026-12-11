import { describe, it, expect, vi, afterEach } from 'vitest'
import { FakeGitHub } from './fakeGithub'
import { runPush } from '../src/lib/zippush/engine'
import { prepareEntries } from '../src/lib/zippush/paths'
import { generateChangelog, cleanMessage, buildSnippets, clearModelCache, type ChangeDigest } from '../src/lib/zippush/ai'

const digest: ChangeDigest = {
  repo: 'naquth/demo', branch: 'main',
  changes: { added: ['src/a.ts'], modified: ['README.md'], deleted: ['old.txt'] },
  summary: { added: 1, modified: 1, unchanged: 3, deleted: 1, skipped: 0, requests: 0 },
}
const base = { apiKey: 'k', model: '', language: 'id' as const }
const mockFetch = (body: unknown, ok = true, status = 200) =>
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok, status, json: async () => body })))
afterEach(() => vi.unstubAllGlobals())

describe('cleanMessage', () => {
  it('buang pagar kode & awalan, potong subjek >72', () => {
    expect(cleanMessage('```\nfeat: x\n- a\n```')).toBe('feat: x\n- a')
    expect(cleanMessage('Commit message: fix: y')).toBe('fix: y')
    expect(cleanMessage('x'.repeat(100)).split('\n')[0].length).toBe(70)
  })
})

describe('buildSnippets', () => {
  it('maks 10 file teks, 500 karakter, lewati biner', () => {
    const files = Array.from({ length: 14 }, (_, i) => ({ path: `f${i}`, text: i === 0 ? null : 'a'.repeat(900) }))
    const s = buildSnippets(files)
    expect(Object.keys(s)).toHaveLength(10)
    expect(s.f0).toBeUndefined()
    expect(s.f1).toHaveLength(500)
  })
})

describe('generateChangelog', () => {
  it('Anthropic: header browser + kunci, mengurai content[]', async () => {
    mockFetch({ content: [{ type: 'text', text: 'feat: tambah a\n\n- baru' }] })
    const out = await generateChangelog({ ...base, provider: 'anthropic' }, digest)
    expect(out).toBe('feat: tambah a\n\n- baru')
    const [url, init] = (fetch as any).mock.calls[0]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(init.headers['x-api-key']).toBe('k')
    expect(init.headers['anthropic-dangerous-direct-browser-access']).toBe('true')
    const sent = JSON.parse(init.body)
    expect(sent.messages[0].content).toContain('src/a.ts')
    expect(sent.messages[0].content).toContain('old.txt')
    expect(sent.system).toContain('Bahasa Indonesia')
    mockFetch({ content: [{ type: 'text', text: 'x' }] })
    await generateChangelog({ ...base, provider: 'anthropic', language: 'en' }, digest)
    expect(JSON.parse((fetch as any).mock.calls[0][1].body).system).toContain('ENTIRE message (subject and bullets) in English')
  })
  it('OpenAI-compatible: bearer + choices', async () => {
    mockFetch({ choices: [{ message: { content: 'fix: z' } }] })
    expect(await generateChangelog({ ...base, provider: 'groq' }, digest)).toBe('fix: z')
    const [url, init] = (fetch as any).mock.calls[0]
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions')
    expect(init.headers.authorization).toBe('Bearer k')
  })
  it('Gemini: kunci di header, bukan di URL', async () => {
    mockFetch({ candidates: [{ content: { parts: [{ text: 'docs: u' }] } }] })
    expect(await generateChangelog({ ...base, provider: 'gemini' }, digest)).toBe('docs: u')
    const [url, init] = (fetch as any).mock.calls[0]
    expect(url).not.toContain('k')
    expect(init.headers['x-goog-api-key']).toBe('k')
  })
  it('cuplikan hanya terkirim bila diberikan', async () => {
    mockFetch({ choices: [{ message: { content: 'x' } }] })
    await generateChangelog({ ...base, provider: 'openai' }, digest)
    expect(JSON.parse((fetch as any).mock.calls[0][1].body).messages[1].content).not.toContain('excerpts')
    await generateChangelog({ ...base, provider: 'openai' }, { ...digest, snippets: { 'src/a.ts': 'const a=1' } })
    expect(JSON.parse((fetch as any).mock.calls[1][1].body).messages[1].content).toContain('const a=1')
  })
  it('galat HTTP & balasan kosong melempar', async () => {
    mockFetch({ error: { message: 'bad key' } }, false, 401)
    await expect(generateChangelog({ ...base, provider: 'openai' }, digest)).rejects.toThrow(/401.*bad key/)
    mockFetch({ choices: [{ message: { content: '  ' } }] })
    await expect(generateChangelog({ ...base, provider: 'openai' }, digest)).rejects.toThrow(/kosong/)
  })
})

const models = {
  data: [
    { id: 'a/llama-free:free', context_length: 100000, pricing: { prompt: '0', completion: '0' }, architecture: { output_modalities: ['text'] } },
    { id: 'b/gemma-free:free', context_length: 50000, pricing: { prompt: '0', completion: '0' } },
    { id: 'c/qwen-free:free', context_length: 32000, pricing: { prompt: '0', completion: '0' } },
    { id: 'd/mistral-free:free', context_length: 32000, pricing: { prompt: '0', completion: '0' } },
    { id: 'e/deepseek-r1:free', context_length: 160000, pricing: { prompt: '0', completion: '0' } },
    { id: 'f/paid-model', context_length: 200000, pricing: { prompt: '0.001', completion: '0.002' } },
    { id: 'openrouter/free', context_length: 200000, pricing: { prompt: '0', completion: '0' } },
  ],
}
const chat = (text: string | null, finish = 'stop') => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: text }, finish_reason: finish }] }) })
const listRes = (body: unknown = models, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => body })

describe('OpenRouter model gratis', () => {
  afterEach(() => clearModelCache())

  it('mengambil daftar gratis, buang berbayar/pemikir/router, balapan 3 teratas', async () => {
    const used: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: any) => {
      if (url.endsWith('/models')) return listRes()
      used.push(JSON.parse(init.body).model)
      return chat('feat: ok')
    }))
    expect(await generateChangelog({ ...base, provider: 'openrouter' }, digest)).toBe('feat: ok')
    expect(used.sort()).toEqual(['a/llama-free:free', 'b/gemma-free:free', 'c/qwen-free:free'])
  })

  it('model lambat/kosong tidak menahan: yang lain menang', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: any) => {
      if (url.endsWith('/models')) return listRes()
      const m = JSON.parse(init.body).model as string
      if (m.startsWith('a/')) return chat('', 'length')
      if (m.startsWith('b/')) return new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('x'), { name: 'AbortError' }))))
      return chat('fix: dari c')
    }))
    expect(await generateChangelog({ ...base, provider: 'openrouter' }, digest)).toBe('fix: dari c')
  })

  it('semua gagal → galat jelas', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.endsWith('/models') ? listRes() : chat(null, 'length'))))
    await expect(generateChangelog({ ...base, provider: 'openrouter' }, digest)).rejects.toThrow(/Semua model gratis gagal/)
  })

  it('daftar model gagal dimuat → jatuh ke openrouter/free', async () => {
    const used: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: any) => {
      if (url.endsWith('/models')) return listRes({}, false)
      used.push(JSON.parse(init.body).model)
      return chat('chore: x')
    }))
    await generateChangelog({ ...base, provider: 'openrouter' }, digest)
    expect(used).toEqual(['openrouter/free'])
  })

  it('model manual dihormati dan tidak memanggil daftar model', async () => {
    const f = vi.fn(async () => chat('chore: x'))
    vi.stubGlobal('fetch', f)
    await generateChangelog({ ...base, provider: 'openrouter', model: 'google/gemma-3-27b-it:free' }, digest)
    expect(f).toHaveBeenCalledTimes(1)
    expect(JSON.parse((f.mock.calls[0] as any)[1].body).model).toBe('google/gemma-3-27b-it:free')
  })
})

describe('penyedia lain: balasan kosong', () => {
  it('coba ulang sekali, array content terbaca', async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(chat('', 'length'))
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: [{ text: 'feat: ok' }] } }] }) })
    vi.stubGlobal('fetch', f)
    expect(await generateChangelog({ ...base, provider: 'openai' }, digest)).toBe('feat: ok')
    expect(f).toHaveBeenCalledTimes(2)
  })
  it('tetap kosong → galat menyebut alasan berhenti', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => chat(null, 'length')))
    await expect(generateChangelog({ ...base, provider: 'openai' }, digest)).rejects.toThrow(/length/)
  })
})

describe('engine + composeMessage', () => {
  const enc = (s: string) => new TextEncoder().encode(s)
  const run = async (compose?: any) => {
    const gh = new FakeGitHub(); await gh.seed('main', {})
    const { entries, skipped } = prepareEntries([{ path: 'a.txt', data: enc('halo') }], {})
    const r = await runPush(gh, { branch: 'main', commitMessage: 'template', entries, clearRepo: false, skipped, composeMessage: compose },
      { log: () => {}, progress: () => {}, fileDone: () => {} })
    return { gh, r }
  }
  const lastMsg = (gh: any) => gh.commits.get(gh.refs.get('main')).message
  it('pesan AI dipakai & menerima perubahan nyata', async () => {
    let seen: any
    const { gh } = await run(async (ctx: any) => { seen = ctx; return 'feat: dari AI' })
    expect(seen.changes.added).toEqual(['a.txt'])
    expect(seen.texts.get('a.txt')).toBe('halo')
    expect(lastMsg(gh)).toBe('feat: dari AI')
  })
  it('AI melempar → jatuh ke template, push tetap sukses', async () => {
    const { gh, r } = await run(async () => { throw new Error('boom') })
    expect(r.commitSha).toBeTruthy()
    expect(lastMsg(gh)).toBe('template')
  })
})
