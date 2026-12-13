// 0.5.6: the lookup in the log as the mod's own tool, mcp__dfo-coldcut__oppslag. The mod answers it itself at tool.call,
// ahead of the permission check, so it needs no Bash, no Python and no permission. It reads only this session's transcript, the path the engine gives
// ($.session.info().transcriptPath), never one from the call; in a session branched from another (its rows carry forkedFrom), also the earlier
// session's transcript in the same folder, up to the branch point and FORK_MAKS steps back at most. It stores nothing and sends nothing.
// The search is oppslag.py's (0.5.5 and before), the same answer for the same log (checked against answers made with
// oppslag.py). Python counts characters by code point and has its own whitespace and line breaks; the helpers below do the same.

export const VERKTOY = 'mcp__dfo-coldcut__oppslag'

// 0.5.9: what the engine's verdict on the tool ($.tool.check) means for a cut. A deny rule takes the tool from the model's list, and a head that
// names it leaves what was cut out of reach (measured). 'allow' and 'ask' let it be called (the mod answers it at tool.call, ahead of the permission
// check); 'deny' does not; any other answer is not known for certain, and what is not known is not cut. PROVE: the call it is asked about, one word,
// since no call is there yet.
export const PROVE = { ord: 'oppslag' }
export function hindret_av(svar: unknown): 'oppslag_nektet' | 'oppslag_ukjent' | undefined {
  const d = typeof svar === 'object' && svar !== null ? (svar as { decision?: unknown }).decision : undefined
  return d === 'allow' || d === 'ask' ? undefined : d === 'deny' ? 'oppslag_nektet' : 'oppslag_ukjent'
}
export const MAKS_TEGN = 14000                         // 4 000 tokens of 3.5 characters, as oppslag.py
const BIT = 1200
const RESULTAT = 'result of '                           // the label of a tool answer: «result of <tool> <command or path>»
export const TREFF_MAKS = 100
export const FORK_MAKS = 3
export const LES = 4 * 1024 * 1024                     // the engine reads 4 MiB at most a call
const EGET_HODE = '[dfo-coldcut '
const GAMMELT_HODE = '[dfo-kaldkutt '                  // the head before the names changed
const OKT_ID = /^[0-9A-Za-z_-]{1,128}$/                // a session id, never a path or other text
export const INGEN = 'No matches. Try other words (a name, a path, a number).\n'

// 0.5.7: the definition is in front in every request of a session in kutt, so it is short (at most 480 characters as the engine sends it, with how words match said in it);
// the head already says when and how to use it. Behind ToolSearch it would cost more: one more request over the whole context per load.
export const OPPSLAG = {
  name: 'oppslag',
  description: 'Searches this session\'s own log, also the part cut away, for the best matching pieces. '
    + 'ord: words to look for, space-separated, as written in the log\'s language: part of a word counts, no other forms or synonyms (any case; rare words count most). treff: the most pieces to give back.',
  inputSchema: {
    type: 'object',
    properties: {
      ord: { type: 'string' },
      treff: { type: 'integer', minimum: 1, maximum: TREFF_MAKS },
    },
    required: ['ord'],
  },
  isDeferred: false,
} as const

// ---------------------------------------------------------------- Python's way with text
const SURR = /[\ud800-\udfff]/
const cp_len = (s: string): number => SURR.test(s) ? [...s].length : s.length          // len(): code points
const cp_slice = (s: string, a: number, b: number): string => SURR.test(s) ? [...s].slice(a, b).join('') : s.slice(a, b)
// str.isspace(), which str.strip() and str.split() use
const WS = '\\t\\n\\v\\f\\r\\x1c-\\x1f \\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000'
const KANT = new RegExp(`^[${WS}]+|[${WS}]+$`, 'g')
const MELLOM = new RegExp(`[${WS}]+`)
export const py_strip = (s: string): string => s.replace(KANT, '')
export const py_split = (s: string): string[] => s.split(MELLOM).filter(x => x !== '')
// str.splitlines(keepends=True)
const LINJESKIFT = /\r\n|[\n\r\v\f\x1c\x1d\x1e\x85\u2028\u2029]/g
function linjer(s: string): string[] {
  const ut: string[] = []
  let fra = 0
  for (const m of s.matchAll(LINJESKIFT)) { const til = m.index + m[0].length; ut.push(s.slice(fra, til)); fra = til }
  if (fra < s.length) ut.push(s.slice(fra))
  return ut
}
// sorted() of strings: by code point
function cp_cmp(a: string, b: string): number {
  const x = [...a], y = [...b]
  for (let i = 0; i < Math.min(x.length, y.length); i++) { const d = x[i]!.codePointAt(0)! - y[i]!.codePointAt(0)!; if (d) return d }
  return x.length - y.length
}
type Dict = Record<string, unknown>
const er_dict = (x: unknown): x is Dict => typeof x === 'object' && x !== null && !Array.isArray(x)
const py_sann = (x: unknown): boolean => Array.isArray(x) ? x.length > 0 : er_dict(x) ? Object.keys(x).length > 0 : Boolean(x)
// repr() of a float from a log the engine wrote (JSON.stringify): the same digits, with Python's choice of notation
function py_tall(x: number): string {
  if (Number.isInteger(x) && Math.abs(x) < 1e21) return String(x)                     // an int in Python, as JSON.stringify wrote it
  if (!Number.isFinite(x)) return x > 0 ? 'Infinity' : x < 0 ? '-Infinity' : 'NaN'
  const [m, e] = x.toExponential().split('e') as [string, string]
  const n = Number(e)
  if (n >= -4 && n < 16) return String(x)
  return `${m}e${n < 0 ? '-' : '+'}${String(Math.abs(n)).padStart(2, '0')}`
}
const ESC: Record<string, string> = { '"': '\\"', '\\': '\\\\', '\n': '\\n', '\r': '\\r', '\t': '\\t', '\b': '\\b', '\f': '\\f' }
const py_streng = (s: string): string => '"' + s.replace(/["\\\u0000-\u001f]/g, c => ESC[c] ?? '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) + '"'
// json.dumps(x, ensure_ascii=False)
export function py_dumps(x: unknown): string {
  if (x === null || x === undefined) return 'null'
  if (x === true) return 'true'
  if (x === false) return 'false'
  if (typeof x === 'number') return py_tall(x)
  if (typeof x === 'string') return py_streng(x)
  if (Array.isArray(x)) return '[' + x.map(py_dumps).join(', ') + ']'
  if (er_dict(x)) return '{' + Object.entries(x).map(([k, v]) => py_streng(k) + ': ' + py_dumps(v)).join(', ') + '}'
  return 'null'
}
// str() of a value in an f-string
const py_str = (x: unknown): string => x === null || x === undefined ? 'None' : x === true ? 'True' : x === false ? 'False' : typeof x === 'string' ? x : typeof x === 'number' ? py_tall(x) : py_dumps(x)
// a dict key: None for a missing or null id
const nokkel = (x: unknown): unknown => x === undefined ? null : x

// ---------------------------------------------------------------- oppslag.py, the same steps
function merke(b: Dict): string {
  const inn = er_dict(b.input) ? b.input : {}
  const hva = ['file_path', 'notebook_path', 'path', 'command', 'pattern', 'url'].map(k => inn[k]).find((v): v is string => typeof v === 'string') ?? ''
  return py_strip(`result of ${py_str(b.name)} ${cp_slice(hva, 0, 200)}`).replaceAll('\n', ' ')
}

// the mod's own lookups: the Bash line of 0.5.5 and before, and a call of this tool
function eget_oppslag(b: Dict): boolean {
  if (b.name === VERKTOY) return true
  const k = er_dict(b.input) ? b.input.command : undefined
  return b.name === 'Bash' && typeof k === 'string' && k.startsWith('python3 ') && k.includes("/oppslag.py' '")
}

// (what, text) of a row of the conversation; the engine's own rows, the mod's heads and its own lookups are left out
export function* tekster(rad: unknown, egne: Set<unknown>, kall: Map<unknown, string>): Generator<[string, string]> {
  if (!er_dict(rad)) return
  if (rad.type === 'attachment' && er_dict(rad.attachment) && rad.attachment.type === 'queued_command') {
    const p = rad.attachment.prompt                    // sent while a turn worked: a row of the log, not of the conversation
    for (const x of typeof p === 'string' ? [{ text: p }] : Array.isArray(p) ? p : []) if (er_dict(x) && typeof x.text === 'string') yield ['user', x.text]
    return
  }
  if ((rad.type !== 'user' && rad.type !== 'assistant') || py_sann(rad.isMeta) || !er_dict(rad.message)) return
  const c = rad.message.content
  for (const b of typeof c === 'string' ? [{ type: 'text', text: c }] : Array.isArray(c) ? c : []) {
    if (!er_dict(b)) continue
    if (b.type === 'text' && typeof b.text === 'string') {
      const t = b.text
      if (![EGET_HODE, GAMMELT_HODE, '<local-command-', '<command-name>/compact'].some(s => t.startsWith(s))) yield [rad.type, t]
    } else if (b.type === 'tool_use') {
      const t = py_dumps(b.input)
      kall.set(nokkel(b.id), merke(b))
      if (eget_oppslag(b)) egne.add(nokkel(b.id))
      else yield [`call ${py_str(b.name)}`, t]
    } else if (b.type === 'tool_result' && !egne.has(nokkel(b.tool_use_id))) {
      const r = b.content
      for (const x of typeof r === 'string' ? [{ text: r }] : Array.isArray(r) ? r : []) if (er_dict(x) && typeof x.text === 'string') yield [kall.get(nokkel(b.tool_use_id)) ?? 'result', x.text]
    }
  }
}

// the text of the mod's own head in a row (tekster leaves it out of what is searched)
function* hode_av(rad: unknown): Generator<string> {
  if (!er_dict(rad) || (rad.type !== 'user' && rad.type !== 'assistant') || !er_dict(rad.message)) return
  const c = rad.message.content
  for (const b of typeof c === 'string' ? [{ type: 'text', text: c }] : Array.isArray(c) ? c : [])
    if (er_dict(b) && b.type === 'text' && typeof b.text === 'string' && [EGET_HODE, GAMMELT_HODE].some(s => (b.text as string).startsWith(s))) yield b.text
}

// Pieces of about BIT characters, at line breaks; a longer line is split with an overlap, so no word is lost in a seam
export function biter(tekst: string): string[] {
  const ut: string[] = []
  let b = '', n = 0
  for (const linje of linjer(tekst)) {
    const l = cp_len(linje)
    let deler = [linje]
    if (l > BIT) {
      const cps = SURR.test(linje) ? [...linje] : undefined
      deler = []
      for (let i = 0; i < l; i += BIT - 100) deler.push(cps ? cps.slice(i, i + BIT).join('') : linje.slice(i, i + BIT))
    }
    for (const d of deler) {
      const dl = deler.length === 1 ? l : cp_len(d)
      if (b && n + dl > BIT) { ut.push(b); b = ''; n = 0 }
      b += d; n += dl
    }
  }
  if (b) ut.push(b)
  return ut
}

// ---------------------------------------------------------------- the rows of a branch the person left (the same in oppslag.py, utelatt)
// A session that is rewound, or a message that is edited, keeps the branch the person went back from in the same file: the rows are a tree (uuid, parentUuid), and the
// first row of the new branch has the parent the old one had. What the lookup gives back is not what stands in the branch the person left. The line the session
// stands on runs from its newest row of the conversation back through parentUuid, and over a compaction (a compact_boundary has parentUuid null) through
// logicalParentUuid. A row is left out when it is in a branch off that line: a prompt (not an answer to a call) whose parent is on the line, and every row under it.
// The answers to calls made together hang beside the line in the same way, and so do the lines of hooks; they are no branch, and nothing but a prompt starts one.
// No newest row, a row of the line without a parentUuid, a parent that is not in the log, a compaction with no logical parent, or a cycle: the line is not
// known, nothing is left out, and every row is searched as before. rot_ok: the row an earlier session was branched from; reaching it ends the line.
const TRE_TYPER = new Set(['user', 'assistant', 'attachment', 'system'])
type Node = { parent: string | null | undefined; logisk: string | undefined; grense: boolean; ledetekst: boolean; side: boolean }
export class Tre {
  private noder = new Map<string, Node>()
  private siste: string | undefined
  rad(r: unknown): void {
    if (!er_dict(r) || typeof r.uuid !== 'string' || typeof r.type !== 'string' || !TRE_TYPER.has(r.type)) return
    const m = er_dict(r.message) ? r.message.content : undefined
    const ledetekst = r.type === 'user' && !py_sann(r.isMeta) && (typeof m === 'string' || (Array.isArray(m) && !m.some(b => er_dict(b) && b.type === 'tool_result')))
    this.noder.set(r.uuid, {
      parent: typeof r.parentUuid === 'string' ? r.parentUuid : r.parentUuid === null ? null : undefined,
      logisk: typeof r.logicalParentUuid === 'string' ? r.logicalParentUuid : undefined,
      grense: r.subtype === 'compact_boundary', ledetekst, side: r.isSidechain === true,
    })
    if (r.isSidechain !== true) this.siste = r.uuid
  }
  utelatt(blad: string | undefined = this.siste, rot_ok?: string): Set<string> {
    const ut = new Set<string>()
    const linje = new Set<string>()
    let id = blad
    for (;;) {
      const n = id === undefined ? undefined : this.noder.get(id)
      if (id === undefined || n === undefined || linje.has(id)) return ut
      linje.add(id)
      const p = n.grense ? n.logisk ?? n.parent : n.parent
      if (p === undefined) return ut
      if (p === null || p === rot_ok) break
      id = p
    }
    const barn = new Map<string, string[]>()
    for (const [k, n] of this.noder) for (const p of [n.parent, n.logisk]) if (typeof p === 'string') barn.set(p, [...(barn.get(p) ?? []), k])
    const rest: string[] = []
    for (const [k, n] of this.noder) if (!linje.has(k) && !n.side && n.ledetekst && typeof n.parent === 'string' && linje.has(n.parent)) rest.push(k)
    while (rest.length) {
      const k = rest.pop()!
      if (ut.has(k) || linje.has(k)) continue
      ut.add(k)
      rest.push(...(barn.get(k) ?? []))
    }
    return ut
  }
}

type Treff = { i: number; hva: string; tekst: string; ord: number[] }
// The search, a row at a time: no row is kept. What it holds is the pieces that hold a word, the count of the rest, and each distinct piece once
// (as oppslag.py, so that a piece seen before is passed over); that grows with the distinct text of the log, not with its rows.
// What is searched is what stands before the last compaction (compact_boundary) of each part; a part without one is searched whole (oppslag.py).
// del() begins a new part: the earlier session of a branched one comes first, then the session itself.
export class Sok {
  readonly ord: string[]
  private n = 0
  private df: number[]
  private treff: Treff[] = []
  private sett = new Set<string>()
  private siden: string[] = []                          // the pieces since the last compaction of this part: taken back if no other follows
  private grense = false
  private merke = { n: 0, df: [] as number[], treff: 0 }
  private egne = new Set<unknown>()
  private kall = new Map<unknown, string>()
  private ut: ReadonlySet<string> = new Set()                  // the rows of a branch the person left (Tre.utelatt), not searched
  // What Claude can see of the log, as far as the log itself says: the pieces of the rows after the last compaction of this part (the tail the cut kept stands there again,
  // as written) and the text of the mod's head there. Of two pieces as good as each other, the one that is not seen is given first (svar).
  private synlig = new Set<string>()
  private hode = ''
  constructor(ord: readonly string[]) {
    this.ord = [...new Set(ord.map(o => o.toLowerCase()))].sort(cp_cmp)
    this.df = this.ord.map(() => 0)
    this.del()
  }
  private sett_merke(): void { this.merke = { n: this.n, df: [...this.df], treff: this.treff.length }; this.siden = [] }
  del(): void { this.slutt_del(); this.grense = false; this.sett_merke() }
  utelat(ut: ReadonlySet<string>): void { this.ut = ut }
  private slutt_del(): void {
    if (!this.grense) return
    for (const s of this.siden) this.sett.delete(s)
    this.n = this.merke.n; this.df = [...this.merke.df]; this.treff.length = this.merke.treff
    this.siden = []; this.grense = false
  }
  rad(r: unknown): void {
    if (this.ut.size > 0 && er_dict(r) && typeof r.uuid === 'string' && this.ut.has(r.uuid)) return
    if (er_dict(r) && r.subtype === 'compact_boundary') { this.grense = true; this.synlig = new Set(); this.hode = ''; this.sett_merke(); return }
    if (this.grense) for (const h of hode_av(r)) this.hode += h + '\n'
    // A row that cannot be handled (a call nested so deep that it cannot be written out, say) is passed over alone, as a line that is not JSON is: the rest is searched.
    let ts: [string, string][]
    try { ts = [...tekster(r, this.egne, this.kall)] } catch { return }
    for (const [hva, t] of ts) {
      for (const b of biter(t)) {
        const s = py_strip(b)
        if (this.grense && s) this.synlig.add(s)
        if (!s || this.sett.has(s)) continue
        this.sett.add(s)
        this.siden.push(s)
        const lav = (hva.startsWith(RESULTAT) ? hva + '\n' + b : b).toLowerCase()      // the label of a tool answer is searched with it
        const ord: number[] = []
        this.ord.forEach((o, k) => { if (lav.includes(o)) { ord.push(k); this.df[k]!++ } })
        if (ord.length) this.treff.push({ i: this.n, hva, tekst: s, ord })
        this.n++
      }
    }
  }
  svar(maks?: number): string {
    this.slutt_del()
    const N = this.n
    const vekt = this.df.map(d => Math.log(1 + N / (1 + d)))
    const sett = this.synlig.size > 0 || this.hode !== ''
    const rang = this.treff.map(t => ({ p: t.ord.reduce((s, k) => s + vekt[k]!, 0), t, syn: sett && (this.synlig.has(t.tekst) || this.hode.includes(t.tekst)) ? 1 : 0 }))
    rang.sort((a, b) => b.p - a.p || a.syn - b.syn || b.t.i - a.t.i)                  // as good: what is not seen first, then the newest
    let ut = '', n = 0, antall = 0
    for (const { p, t } of rang) {
      if (p <= 0 || (maks !== undefined && antall >= maks)) break
      const s = `--- ${t.hva} (piece ${t.i + 1} of ${N})\n${t.tekst}\n`
      const l = cp_len(s)
      if (n + l > MAKS_TEGN - 1) break
      ut += s; n += l; antall++
    }
    return ut || INGEN
  }
}

// ---------------------------------------------------------------- reading the log
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dollar = any
function bytes(b64: string): Uint8Array {
  const s = atob(b64)
  const u = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i)
  return u
}
const DEK = new TextDecoder('utf-8')
// a block of whole lines: a line break never stands inside a character, so it decodes as Python reads it (errors="replace"), a BOM kept
function tekst_av(u: Uint8Array): string {
  const t = DEK.decode(u)
  return u[0] === 0xef && u[1] === 0xbb && u[2] === 0xbf && !t.startsWith('\ufeff') ? '\ufeff' + t : t
}
// The rows of a log, read as bytes LES at a time and parsed a line at a time; a line that is not JSON is passed over. hver answers true to stop.
// slutt: read no further than that many bytes (the log as it stood at an earlier read). Gives the bytes read.
export async function les_rader($: Dollar, sti: string, hver: (r: unknown) => boolean | void, bit = LES, slutt?: number): Promise<number> {
  let off = 0
  let rest = new Uint8Array(0)
  const linje = (t: string): boolean => { let r: unknown; try { r = JSON.parse(t) } catch { return false } return hver(r) === true }
  for (;;) {
    const n = slutt === undefined ? bit : Math.min(bit, slutt - off)
    const ny = n > 0 ? bytes((await $.fs.read(sti, { as: 'bytes', offset: off, length: n })).base64) : new Uint8Array(0)
    off += ny.length
    if (ny.length === 0) { if (rest.length) linje(tekst_av(rest)); return off }
    const buf = new Uint8Array(rest.length + ny.length)
    buf.set(rest); buf.set(ny, rest.length)
    const sist = buf.lastIndexOf(0x0a)
    if (sist < 0) { rest = buf; continue }
    for (const l of tekst_av(buf.subarray(0, sist)).split('\n')) if (linje(l)) return off
    rest = buf.slice(sist + 1)
  }
}

// The earlier session a branched one came from: the last row with forkedFrom names it and the row the branch was made after (undefined: no such row).
type Forelder = { id: string; uuid: string } | undefined
function forelder(r: unknown, f: Forelder): Forelder {
  const x = er_dict(r) ? r.forkedFrom : undefined
  return er_dict(x) && typeof x.sessionId === 'string' && OKT_ID.test(x.sessionId) && typeof x.messageUuid === 'string' ? { id: x.sessionId, uuid: x.messageUuid } : f
}

// One part of what is searched: a log, and for an earlier session the row it ends with (the branch point).
export type Del = { sti: string; til?: string }
// The parts of the session, oldest first: the earlier ones of a branched session, each up to its branch point and only when that row is found in it,
// then the session's own log; and the bytes of the own log that were read. No row is kept: each row of the own log goes to hver as it is read.
export async function kjede($: Dollar, sti: string, hver: (r: unknown) => void = () => {}, bit = LES, hver_forelder?: (sti: string, r: unknown) => void): Promise<{ deler: Del[]; bytes: number }> {
  const mappe = sti.slice(0, Math.max(sti.lastIndexOf('/'), sti.lastIndexOf('\\')) + 1)
  let f: Forelder
  const bytes = await les_rader($, sti, r => { f = forelder(r, f); hver(r) }, bit)
  const deler: Del[] = [{ sti }]
  const sett = new Set([sti])
  while (f && deler.length <= FORK_MAKS) {
    const p = `${mappe}${f.id}.jsonl`, uuid = f.uuid
    if (!mappe || sett.has(p)) break
    sett.add(p)
    let neste: Forelder, funnet = false
    try { await les_rader($, p, r => { hver_forelder?.(p, r); neste = forelder(r, neste); if (er_dict(r) && r.uuid === uuid) { funnet = true; return true } }, bit) } catch { break }
    if (!funnet) break
    deler.unshift({ sti: p, til: uuid })
    f = neste
  }
  return { deler, bytes }
}

// tool.call: the answer, or why nothing was searched
export async function sok_i_loggen($: Dollar, e: Record<string, unknown>): Promise<{ result: string } | { deny: string }> {
  if (e.agentId !== undefined) return { deny: 'coldcut: oppslag searches what was cut away from the main conversation, and only the main conversation can use it; a subagent\'s own conversation is never cut. Nothing was searched.' }
  const ord = typeof e.ord === 'string' ? py_split(e.ord) : typeof e.ord === 'number' && Number.isFinite(e.ord) ? [py_tall(e.ord)] : []
  if (ord.length === 0) return { deny: 'coldcut: give `ord`, the words to look for, separated by spaces. Nothing was searched.' }
  const t = e.treff
  const treff = t === undefined || t === null ? undefined : typeof t === 'number' && Number.isInteger(t) && t >= 1 && t <= TREFF_MAKS ? t
    : typeof t === 'string' && /^\d+$/.test(t) && Number(t) >= 1 && Number(t) <= TREFF_MAKS ? Number(t) : null
  if (treff === null) return { deny: `coldcut: treff must be a whole number from 1 to ${TREFF_MAKS}. Nothing was searched.` }
  let sti: unknown
  try { sti = (await $.session.info()).transcriptPath } catch { sti = undefined }
  if (typeof sti !== 'string' || sti === '') return { deny: 'coldcut: this session keeps no log that can be read here, so nothing was searched. Say that you cannot see it.' }
  const ikke_lest = { deny: 'coldcut: the log of this session could not be read, so nothing was searched. Say that you cannot see it.' }
  let s = new Sok(ord)                                  // the own log alone, searched as it is read: the answer when the session is not branched
  const tre = new Tre()                                 // and the tree of its rows, for the branches the person left
  const trear = new Map<string, Tre>()                   // the same for each earlier session, from the read that finds its branch row (no read more than before)
  let k: { deler: Del[]; bytes: number }
  try { k = await kjede($, sti, r => { s.rad(r); tre.rad(r) }, LES, (p, r) => { let t = trear.get(p); if (t === undefined) trear.set(p, t = new Tre()); t.rad(r) }) } catch { return ikke_lest }
  const egen_ut = tre.utelatt(undefined, k.deler.length > 1 ? k.deler[k.deler.length - 2]!.til : undefined)
  if (k.deler.length > 1 || egen_ut.size > 0) {        // branched: the earlier parts come first, so the own log is searched again after them, up to the bytes
    s = new Sok(ord)                                    // the first read found; with a branch the person left, again without its rows (none: the answer above, as before)
    try {
      for (let i = 0; i < k.deler.length; i++) {
        const d = k.deler[i]!
        let ut: ReadonlySet<string> = egen_ut
        if (d.til !== undefined) ut = trear.get(d.sti)?.utelatt(d.til, i > 0 ? k.deler[i - 1]!.til : undefined) ?? new Set<string>()   // an earlier session: the line from its branch row back
        let funnet = false
        s.del(); s.utelat(ut); await les_rader($, d.sti, r => { s.rad(r); return funnet = d.til !== undefined && er_dict(r) && r.uuid === d.til }, LES, d.til === undefined ? k.bytes : undefined)
        if (d.til !== undefined && !funnet) return ikke_lest      // the branch row is gone from the earlier log: never the part after it
      }
    } catch { return ikke_lest }
  }
  return { result: s.svar(treff) }
}
