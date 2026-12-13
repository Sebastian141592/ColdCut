// The rules of dfo-coldcut: its numbers, and when a session may be cut. No `$` and no import, so every other module can lean on it and it can be
// tested alone. What is kept is in plan.ts, what the last turn is known from in kilde.ts, the ledger in regnskap.ts, the hooks in register.ts.

export type Modus = 'av' | 'skygge' | 'kutt'
export type Grunn = 'ukjent' | 'opptatt' | 'forsokt' | 'varm' | 'bakgrunn' | 'agent' | 'liten' | 'kald' | 'klar'

// What the mod knows of the session's last turn. sett: it is known at all. t: when it ended. ttl_ms: the lifetime of its cache. bakgrunn: how many
// background tasks were listed at its end, undefined when that is not known. oppgaver: when the mod first saw each of the tasks it has seen listed;
// the engine says no start time. vakter (0.5.15): the lines of the head's section on the jobs listed, made from the list the last classic.Stop
// gave (id, type and a short description; never the command); in memory only, made again at each Stop, none after a turn starts or another conversation begins.
// jobber (0.5.16): what the head knows of each job on that list, by the id as the head's line has it (plan.ts vakt_info): its type, and whether the
// line has a description. The same life as vakter. Never the command or the description itself.
export type Okt = { sett: boolean; opptatt: boolean; forsokt: boolean; t: number; ttl_ms: number; bakgrunn: number | undefined; oppgaver?: ReadonlyMap<string, number>; vakter?: readonly string[]; jobber?: ReadonlyMap<string, { type: string; beskrevet: boolean }> }

// ---------------------------------------------------------------- when (the proposals for 0.4.1 are in the README; the lab measures them first)
export const MIN_TOKENS = 160000        // below this a cut is not worth it; the option kald_min (0.5.3) may set it lower, down to KALD_MIN_LAV
export const KALD_MIN_LAV = 100000      // 0.5.3: the lowest kald_min; 0.4.8's MIN_TOKENS
export const SLAKK_MS = 300000          // the cache may live a little longer than its lifetime: 5 minutes, unless the option slakk says otherwise
export const SLAKK_LAV = 1              // 0.5.1: the fewest and the most minutes slakk (and DFO_COLDCUT_SLAKK) may set
export const SLAKK_HOY = 10
export const BAKGRUNN_MS = 3600000      // a background task stands in the way of a cut until this long after the mod first saw it (1 hour)
export const JOBB_MAKS = 8              // 0.5.16: the jobs the head lists at most, the same number as VAKT_MAKS in plan.ts (this file imports nothing, so the number is
                                        // written in both and must stay at 8); a fresh job on a longer list may be one the head leaves out
export const JOBB_TYPER: readonly string[] = ['shell', 'monitor']   // 0.5.16: the types of job a warm cut may pass under jobbkutt; a subagent or a workflow brings back what Claude waits for
export const TTL_UKJENT = 3600000       // the cache lifetime when the transcript does not say it: the longer one, so a cut comes later, never sooner
export const GRENSE_MS = 5000           // how long the start of a conversation waits for its cut; no model call is in it, so it is local
                                        // work; past this the start goes on and the timer or the prompt decides
export const VARM_MIN = 175000          // the warm cut: a session is cut at the end of a turn once it has grown past this; varm_min and DFO_COLDCUT_VARM_MIN override it.
                                        // 0.5.11: 175 000 by default (0.4.3 to 0.5.10: 300 000)
export const VARM_MIN_LAV = 100000      // A (0.4.3): the lowest and highest varm_min the option may set. The app's window is 400 000 and it compacts by
export const VARM_MIN_HOY = 2000000     // itself at about 368 000, so 0.4.2's 400 000 was never reached
export const VARM_NYE_FORSOK = 3        // 0.5.3: how many new tries an 'avvist' warm cut gives per step of growth, before the limit is lifted as before
// ---------------------------------------------------------------- what is kept
export const HALE = 40000               // the verbatim tail, in real tokens: the highest the option hale may set, and plan()'s own default
export const HALE_STD = 25000           // 0.5.11: the tail when the option hale is not set (0.5.3 to 0.5.10: HALE, 40 000)
export const HODE = 12000               // the head, in real tokens
export const HALE_LAV = 10000           // 0.5.3: the lowest the option hale may set; HALE is the highest, HALE_STD the default (0.5.11)
export const HODE_LAV = 3000            // the same for the option hode; HODE is the highest and the default
export const ANDEL = 0.6                // what is kept may be at most this much of the context
export const TEGN_PER_TOKEN = 3.5
export const FORSTE_TEGN = 40000        // the first message: the brief, or the engine's own summary
export const BRIEF_TEGN = 4000          // what the first message keeps at least, whatever the faktor; ANDEL still bounds the whole
export const SPORSMAL_TEGN = 1500
export const SVAR_TEGN = 800
// 0.5.5: of SPORSMAL_TEGN and SVAR_TEGN, the characters kept from the end of a long question and answer; the rest is its start
export const SPORSMAL_SIST = 500
export const SVAR_SIST = 300
export const STI_TOKENS = 1500
// 0.5.5: the refusals in the permission dialog the head lists at most, and the longest line of one, in characters
export const AVVIST_MAKS = 10
export const AVVIST_TEGN = 240
export const STI_MAKS = 300             // 0.5.5: the longest path the head takes, in characters
// 0.5.3: the option stubber. A tool result of more than STUB_STOR characters in a finished turn of the tail is kept as its first STUB_FORST and last
// STUB_SIST characters, with a line of the way back. 8 000 is's size; the three are characters.
// 0.5.6: what the assistant said between tool calls that names a decision or a finding: at most this much a turn, each sentence at most
// UNDERVEIS_SETNING, before the answer (plan.ts underveis)
export const UNDERVEIS_TEGN = 200                 // 0.5.7: was 400; one turn's notes fit in what format 3 saves, so the head is no longer than 0.5.5's
export const UNDERVEIS_SETNING = 200
// 0.5.6: under the option stubber, a result in the tail that a later call with the same tool and input gave again, word for word, becomes a
// short stub; only one of at least this many characters
export const DUBLETT_MIN = 300
export const STUB_STOR = 8000
export const STUB_FORST = 2000
export const STUB_SIST = 1000
export const MERKE = 'dfo-coldcut:'    // first in the instructions of the mod's own /compact
export const MERKE_GAMMEL = 'dfo-kaldkutt:'   // MERKE before the names changed; its /compact rows in a session cut before are the mod's own too
// ---------------------------------------------------------------- what the last turn is known from
export const LOGG_BYTES = 4194304       // how much of the end of the transcript a process that has seen no turn reads at most
export const LOGG_FORST = 262144        // what it reads first; the rest only when the answer is not in it (the same answer, less read)
export const AVVIK = 0.05               // the engine's count and the transcript's may differ by this share of the larger; more: not known
export const UT_MAKS = 64000            // the most output one answer has (assumed: the app's own limit is 32 000 by default, 64 000 at most)

// Two counts of one context tell the same within AVVIK. Measured against the engine on 2026-12-04: right after a resume the engine counts a little
// differently from what SessionStart said, so equal to the token is never met.
export function naer(a: number, b: number): boolean {
  return Math.abs(a - b) <= AVVIK * Math.max(a, b)
}

export function modus(env: string | undefined, valg: unknown): Modus {
  if (env === 'kutt' || env === 'skygge' || env === 'av') return env
  return valg === 'skygge' || valg === 'kutt' ? valg : 'av'
}

export function ttl(bruk: { ephemeral_1h_input_tokens?: number; ephemeral_5m_input_tokens?: number } | undefined, forrige: number): number {
  if ((bruk?.ephemeral_1h_input_tokens ?? 0) > 0) return 3600000
  return (bruk?.ephemeral_5m_input_tokens ?? 0) > 0 ? 300000 : forrige
}

// The order matters: everything that is not known for certain leaves the session as it is.
// slakk: what the cache may live past its lifetime, in ms (the option slakk, les_slakk). kald_min: the smallest context it is cut at (the option
// kald_min, les_kald_min).
export function vurder(o: Okt, agenter: number, tokens: number | null, now: number, slakk = SLAKK_MS, kald_min = MIN_TOKENS): Grunn {
  if (!o.sett || tokens === null || now < o.t) return 'ukjent'
  if (o.opptatt) return 'opptatt'
  if (o.forsokt) return 'forsokt'
  if (now - o.t < o.ttl_ms + slakk) return 'varm'
  if (fersk(o, now)) return 'bakgrunn'
  if (agenter > 0) return 'agent'
  return tokens < kald_min ? 'liten' : 'kald'
}

// A background task stands in the way: the list is not known, or a task on it is younger than BAKGRUNN_MS (a listed task of unknown age is fresh).
function fersk(o: Okt, now: number): boolean {
  const gamle = [...o.oppgaver?.values() ?? []].filter(t => now - t >= BAKGRUNN_MS).length
  return o.bakgrunn === undefined || o.bakgrunn > gamle
}

// The warm cut: at the end of a main turn the model answered, with no pause, once the context has grown to `grense` (VARM_MIN, or more after
// a try). It is asked only there, where the session is known and none of its tool calls is in flight; so of what stands in the way of a cold cut,
// only the count, the background tasks and the subagents are left to ask.
// jobbkutt (0.5.16, the option jobbkutt): a fresh job stands in the way only when hinder_varm says so; false is the rule of 0.5.15, unchanged.
export function vurder_varm(o: Okt, agenter: number, tokens: number | null, now: number, grense: number, jobbkutt = false): Grunn {
  if (tokens === null) return 'ukjent'
  if (jobbkutt ? hinder_varm(o, now, true).hinder !== undefined : fersk(o, now)) return 'bakgrunn'
  if (agenter > 0) return 'agent'
  return tokens < grense ? 'liten' : 'klar'
}

// 0.5.16: what stands in the way of a warm cut on account of the jobs Claude Code listed at the end of the last turn, as one word (the field hinder
// of a 'varm_stoppet' row, written only under jobbkutt). The cold cut keeps fersk.
//   liste       the list is not known (in either mode: what is not known is not cut)
//   alder       jobbkutt is off and a job is fresh: the rule of 0.5.15
//   ukjent      a fresh job the mod has no line for (no id, or an id the head's line does not have as it is)
//   type        a fresh job of another type than shell or monitor (trimmed, in lower case)
//   mange       more than JOBB_MAKS jobs on the list and one of them fresh: the head lists only JOBB_MAKS, so the fresh one may be missing
// Old jobs (seen for BAKGRUNN_MS or more) never stand in the way, as before. ferske: how many jobs are fresh. trenger_hale: the fresh ones the head lists
// with no description; register.ts cuts only when each of their ids stands in a tool result of the tail the cut keeps (plan.ts jobb_i_halen), else
// the word is ubeskrevet, since Claude could not know what the job is without looking it up.
export type Hinder = 'liste' | 'ukjent' | 'type' | 'mange' | 'ubeskrevet' | 'alder'
export function hinder_varm(o: Okt, now: number, jobbkutt: boolean): { hinder?: Hinder; ferske: number; trenger_hale: readonly string[] } {
  if (o.bakgrunn === undefined) return { hinder: 'liste', ferske: 0, trenger_hale: [] }
  const alle = [...o.oppgaver ?? []]
  const nye = alle.filter(([, t]) => now - t < BAKGRUNN_MS)
  const ferske = Math.max(0, o.bakgrunn - (alle.length - nye.length))     // as fersk counts: the list's jobs less the old ones
  if (ferske === 0) return { ferske, trenger_hale: [] }
  if (!jobbkutt) return { hinder: 'alder', ferske, trenger_hale: [] }
  let ukjent = nye.length < ferske, type = false
  const trenger: string[] = []
  for (const [id] of nye) {
    const j = o.jobber?.get(id)
    if (j === undefined) ukjent = true
    else if (!JOBB_TYPER.includes(typeof j.type === 'string' ? j.type.trim().toLowerCase() : '')) type = true
    else if (j.beskrevet !== true) trenger.push(id)
  }
  const hinder: Hinder | undefined = ukjent ? 'ukjent' : type ? 'type' : o.bakgrunn > JOBB_MAKS ? 'mange' : undefined
  return hinder ? { hinder, ferske, trenger_hale: [] } : { ferske, trenger_hale: trenger }
}

// 0.5.16: the option jobbkutt: av (the default) or paa. DFO_COLDCUT_JOBBKUTT, for the lab, first: paa or av, as it is; any other value is passed over.
// Then the option: exactly paa turns it on, anything else is av.
export function les_jobbkutt(env: unknown, valg: unknown): boolean {
  return env === 'paa' || (env !== 'av' && valg === 'paa')
}

// 0.5.3: the word on a 'varm_stoppet' row, from what vurder_varm said. 'liten' there means under the limit, and the row is only written over the floor, so
// the word is grense. vurder_varm says 'bakgrunn' both for a fresh task and for a list that is not known (bakgrunn undefined): the row tells them apart.
export function stopp_grunn(g: Grunn, bakgrunn: number | undefined): string {
  return g === 'liten' ? 'grense' : g === 'bakgrunn' && bakgrunn === undefined ? 'liste_mangler' : g
}

// 0.5.3: the limit and the count of new tries after a warm cut that was turned away ('avvist'). forsok: the new tries made in this step of growth
// so far. Fewer than VARM_NYE_FORSOK: the limit stays at the floor, so the next end of a turn over it tries again. Otherwise the old rule holds: `lofte`,
// floor + foer - beholdt, and the count starts over. (0.5.2 lifted the limit at once, which can lie past the app's own
// compaction at about 368 000, so no warm cut came again in such a session. 3a.)
export function etter_avvist(varm_min: number, lofte: number, forsok: number): { grense: number; forsok: number } {
  return forsok < VARM_NYE_FORSOK ? { grense: varm_min, forsok: forsok + 1 } : { grense: lofte, forsok: 0 }
}

// DFO_COLDCUT_VARM_MIN, for the lab, first: a whole number of tokens above 0, digits only, not held to the option's range. Like DFO_COLDCUT, it is read as it
// is. Then the option varm_min: a whole number from VARM_MIN_LAV to VARM_MIN_HOY. Anything else is VARM_MIN.
export function les_varm_min(env: string | undefined, valg?: unknown): number {
  if (env !== undefined && /^[0-9]+$/.test(env) && Number(env) > 0) return Number(env)
  return typeof valg === 'number' && Number.isInteger(valg) && valg >= VARM_MIN_LAV && valg <= VARM_MIN_HOY ? valg : VARM_MIN
}

// 0.5.1: the minutes a session waits after its cache's lifetime before the cold cut. DFO_COLDCUT_SLAKK, for the lab, first:
// digits only, read as they are, from SLAKK_LAV to SLAKK_HOY. Then the option slakk: a whole number in the same range. Anything else is passed over,
// and with neither it is SLAKK_MS, 5 minutes, as before. Never less than a minute, so never a cut before the cache's lifetime. In milliseconds.
export function les_slakk(env?: string, valg?: unknown): number {
  if (env !== undefined && /^[0-9]+$/.test(env) && Number(env) >= SLAKK_LAV && Number(env) <= SLAKK_HOY) return Number(env) * 60000
  return typeof valg === 'number' && Number.isInteger(valg) && valg >= SLAKK_LAV && valg <= SLAKK_HOY ? valg * 60000 : SLAKK_MS
}

// 0.5.3: the option stubber: av (the default) or paa. Anything else is av.
export const les_stubber = (valg?: unknown): boolean => valg === 'paa'

// 0.5.3: the option kald_min: a whole number of tokens from KALD_MIN_LAV to MIN_TOKENS; anything else, or nothing, is MIN_TOKENS, as in 0.5.2.
export function les_kald_min(valg?: unknown): number {
  return typeof valg === 'number' && Number.isInteger(valg) && valg >= KALD_MIN_LAV && valg <= MIN_TOKENS ? valg : MIN_TOKENS
}

// 0.5.3: the options hale and hode (in real tokens, for the cold cut and the warm one): a whole number from the lowest (HALE_LAV, HODE_LAV) to the highest
// (HALE, HODE). Anything else, or nothing, is the default: HALE_STD (25 000, 0.5.11; 0.5.3 to 0.5.10: HALE) and HODE.
export function les_hale(valg?: unknown): number {
  return typeof valg === 'number' && Number.isInteger(valg) && valg >= HALE_LAV && valg <= HALE ? valg : HALE_STD
}
export function les_hode_valg(valg?: unknown): number {
  return typeof valg === 'number' && Number.isInteger(valg) && valg >= HODE_LAV && valg <= HODE ? valg : HODE
}

// A compaction the mod started itself. Every other one is left to the engine. the old mark is the mod's own too, so a /compact a 0.4.7
// process sent just before the plugin was swapped is skipped, as 0.4.7 skipped it, and does not go to the engine 
export function er_eget(e: { trigger?: string; instructions?: string; agentId?: string }): boolean {
  const i = (e.instructions ?? '').trim()
  return e.trigger === 'manual' && e.agentId === undefined && (i.startsWith(MERKE) || i.startsWith(MERKE_GAMMEL))
}

// The mod's own compaction as the mod writes it: the mark and the time, the whole of the instructions and nothing else. A /compact a person types with other words, or
// with the mark and more, is not it. It can come when the mode is no longer kutt (the mode is read again at each start of a session, and the compaction waits in the engine's queue).
export function er_eget_merke(e: { trigger?: string; instructions?: string; agentId?: string }): boolean {
  return e.trigger === 'manual' && e.agentId === undefined && new RegExp('^' + MERKE + '[0-9]+$').test((e.instructions ?? '').trim())
}

// this file in the session's folder or a folder above it keeps that project from being cut, in kutt and in skygge alike
export const SPERRE = '.dfo-coldcut-av'
export const SPERRE_GAMMEL = '.dfo-kaldkutt-av'   // the file's name before the names changed keeps a project from being cut as before

// The folder above d; d itself at the top. Either separator.
export function foreldre(d: string): string {
  const s = d.replace(/[\\/]+$/, '')
  const i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'))
  return i < 0 ? d : s.slice(0, i) || '/'
}

// the line the person sees after a cut. Numbers and fixed words only: no text of the conversation, no path.
// 0.5.14 (the person, 2026-12-10): one short line that reads at a glance; the block file is in the README, not in the line.
export function beskjed(varm: boolean, foer: number, beholdt: number): string {
  return `Coldcut · trimmed ${varm ? '' : 'while idle · '}${tal(foer)} → ~${tal(beholdt)} tokens · earlier messages stay in the transcript`
}

// 0.5.14: a count of tokens in the line, as 950, 17.6K or 1.2M (one decimal, none when it is 0). Not finite or below 0: 0.
export function tal(n: number): string {
  const v = Number.isFinite(n) && n > 0 ? Math.round(n) : 0
  if (v < 1000) return String(v)
  const k = Math.round(v / 100)                              // tenths of a thousand
  if (k < 10000) return (k / 10).toFixed(1).replace(/\.0$/, '') + 'K'
  return (Math.round(v / 100000) / 10).toFixed(1).replace(/\.0$/, '') + 'M'
}
