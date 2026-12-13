// The ledger: one JSON line per event in the mod's data folder, in a folder per session named by the app's session id, one file per
// process in it. No text, name or path is ever in it. The lines and their fields are described in the README.
import type { Kilde } from './kilde'
import type { Plan } from './plan'
import type { Okt } from './regel'

// ved: when a cut was decided: on the timer, as a prompt was about to enter, as a conversation began, before its hook returned, or at the
// end of a large turn (varm).
export type Ved = 'tikk' | 'prompt' | 'start' | 'varm'
// The line of a quiet period. beholdt and hode in real tokens (the estimate times faktor), and the estimate itself. foer: the context before, the same
// as tokens. lest and skrevet: the next turn's cache read and write, once it has run.
export type Rad = { t: number; hendelse: string; grunn: string; tokens: number; faktor: number | null; beholdt: number | null; beholdt_anslag: number | null; hode: number | null; hode_anslag: number | null; stille_ms: number; lest: number | null; skrevet: number | null; foer: number; ved: Ved; kilde: Kilde }
// What requests cost, summed: how many had a count, and the counts as the API reported them
export type Sum = { n: number; inn: number; lest: number; skrevet: number; skrevet_5m: number; skrevet_1h: number; ut: number }
export type Bruk = Omit<Sum, 'n'>
type Kald = Extract<Plan, { grunn: 'kald' }>

export const VEKKES = ['ville_kuttet', 'kuttet', 'sluppet']   // how a quiet period can have ended for its first answer to get a 'vekket' line
const LOKAL = /^local_[0-9a-f-]{36}$/

export const tom = (): Sum => ({ n: 0, inn: 0, lest: 0, skrevet: 0, skrevet_5m: 0, skrevet_1h: 0, ut: 0 })
const antall = (v: unknown) => typeof v === 'number' ? v : 0                 // a count the answer does not have is 0
export const bruk_av = (u: Record<string, unknown>): Bruk => ({ inn: antall(u.input_tokens), lest: antall(u.cache_read_input_tokens), skrevet: antall(u.cache_creation_input_tokens),
  skrevet_5m: antall(u.ephemeral_5m_input_tokens), skrevet_1h: antall(u.ephemeral_1h_input_tokens), ut: antall(u.output_tokens) })

export function legg_til(s: Sum, u: Record<string, unknown>): void {
  const b = bruk_av(u)
  s.n++; s.inn += b.inn; s.lest += b.lest; s.skrevet += b.skrevet; s.skrevet_5m += b.skrevet_5m; s.skrevet_1h += b.skrevet_1h; s.ut += b.ut
}
const med = (s: Sum, foran: string) => Object.fromEntries(Object.entries(s).map(([k, v]) => [foran + k, v]))

// 'forbruk': the requests since the last one, the main conversation's, the subagents' and the engine's own compactions' apart
export const forbruk_rad = (t: number, hoved: Sum, under: Sum, komp: Sum) => ({ t, hendelse: 'forbruk', ...med(hoved, ''), ...med(under, 'under_'), ...med(komp, 'komp_') })

// The line of a quiet period, before a plan is known: nothing kept, nothing measured. fra: when the last turn ended.
// a start that wrote no line says why it did not cut. grunn: what stopped it; tokens: the count the mod knows of the last turn; naa: the
// engine's count now; stille_ms: since the last turn, when it is known. Numbers and fixed codes only.
export const start_rad = (t: number, grunn: string, tokens: number | null, naa: number | null, stille_ms: number | null, kilde: Kilde) =>
  ({ t, hendelse: 'ikke_kuttet', grunn, ved: 'start' as Ved, tokens, naa, stille_ms, kilde })

export const periode_rad = (t: number, hendelse: string, grunn: string, tokens: number, fra: number, ved: Ved, kilde: Kilde): Rad =>
  ({ t, hendelse, grunn, tokens, faktor: null, beholdt: null, beholdt_anslag: null, hode: null, hode_anslag: null, stille_ms: t - fra, lest: null, skrevet: null, foer: tokens, ved, kilde })

// What a plan keeps, for the line
export const tall = (p: Kald) => ({ faktor: Math.round(p.faktor * 100) / 100, beholdt: p.beholdt, beholdt_anslag: p.beholdt_anslag, hode: p.hode_tokens, hode_anslag: p.hode_anslag })

// 0.5.3: a warm cut that was due, the context over the floor, and stopped. grunn: a fixed word (README). grense: the limit the context had to reach.
export const stopp_rad = (t: number, grunn: string, tokens: number, grense: number) => ({ t, hendelse: 'varm_stoppet', grunn, tokens, grense })

// A cut that was due in a large session, stopped by a background task or a subagent. oppgaver: the background tasks listed at the end of the last turn;
// yngste_ms: how long ago the mod first saw the youngest of them. Both null when the list is not known.
export const hoppet_rad = (t: number, grunn: 'bakgrunn' | 'agent', tokens: number, k: Okt, ved: Ved) =>
  ({ t, hendelse: 'hoppet', grunn, tokens, stille_ms: t - k.t, oppgaver: k.bakgrunn ?? null, yngste_ms: k.bakgrunn && k.oppgaver?.size ? t - Math.max(...k.oppgaver.values()) : null, ved })

// the app's id of the session: the name of its ledger's folder; never a path
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function okt_navn($: any): Promise<string> {
  const id = await $.env.get('CLAUDE_CODE_HOST_SESSION_ID')
  return typeof id === 'string' && LOKAL.test(id) ? id : 'ukjent'
}

// this process's own ledger file, named by a UUID, in the folder of the app's session (regnskap/<app id|ukjent>/<UUID>.jsonl). The
// engine's fs has no append, so a file is read and written whole: two processes never share one, and a child process, which inherits the app's
// id, writes beside its parent, not in its file. rapport.py puts the files of one session together.
export const PROSESS: string = crypto.randomUUID()
let kjede: Promise<unknown> = Promise.resolve()

// Writes one line, or replaces `gammel` with it where it stands. One at a time in this process, whoever calls; a failed write never stands in
// the way of the session or of the next line.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function skriv_linje($: any, rad: object, gammel?: object): Promise<void> {
  const neste = kjede.then(() => skriv_en($, rad, gammel))
  kjede = neste.catch(() => { /* the next line is written all the same */ })
  return neste
}

// the engine's fs rejects a read's answer or a write over FIL_MAKS (its types: 4 MiB), and a file here is read and written whole, so one
// file would take no line past it. A part is left once the next line would take it past DEL_MAKS, which leaves room for the lines later replaced
// where they stand; the next part is <PROSESS>-<n>.jsonl in the same folder (rapport.py joins it to <PROSESS>.jsonl, the one with `lastet`).
// A part that cannot be read is left the same way. Ledger lines are ASCII (numbers, null and fixed words), so a character is a byte.
export const FIL_MAKS = 4194304
export const DEL_MAKS = FIL_MAKS - 65536
let del = 0                                           // the part this process writes to now

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function skriv_en($: any, rad: object, gammel?: object): Promise<void> {
  const linje = JSON.stringify(rad) + '\n'
  const bort = gammel && JSON.stringify(gammel) + '\n'
  const dir = (await $.process.hookEnv()).CLAUDE_PLUGIN_DATA
  if (!dir) return
  const rot = `${dir}/regnskap/${await okt_navn($)}/${PROSESS}`
  const sti = (n: number) => `${rot}${n ? '-' + n : ''}.jsonl`
  const les = async (n: number): Promise<string | undefined> => {
    try { return (await $.fs.exists(sti(n))) ? String(await $.fs.read(sti(n))) : '' } catch { return undefined }
  }
  let for_ = await les(del)
  // the line it replaces is in this part, or in the one before when a part was left since it was written
  if (bort) for (const n of del ? [del, del - 1] : [del]) {
    const s = n === del ? for_ : await les(n)
    const i = s === undefined ? -1 : ('\n' + s).lastIndexOf('\n' + bort)
    if (s !== undefined && i >= 0) { await $.fs.write(sti(n), s.slice(0, i) + linje + s.slice(i + bort.length)); return }
  }
  if (for_ === undefined || for_.length + linje.length > DEL_MAKS) { del++; for_ = (await les(del)) ?? '' }   // the next part
  await $.fs.write(sti(del), for_ + (for_ && !for_.endsWith('\n') ? '\n' : '') + linje)   // a half line left at the end (a write cut short) is not glued to the next
}
