// dfo-coldcut: when a session has been quiet so long that its prompt cache has expired, the whole conversation is written again at the next message.
// Right then it costs nothing extra to replace it with something shorter: the mod runs /compact itself and answers session.compact with a short
// verbatim head and the engine's own newest rows, so no model call is made. Only a cold, large, idle session is cut, never one at work. skygge writes
// what it would have done; kutt does it. A compaction the mod did not start always goes on unchanged; its own never reaches the engine: when anything
// is not as it was when the mod fired, or anything fails, it is skipped and the conversation stays as it is. The README has the rules and the lines.
// This file holds the state and the hooks; the rules are in regel.ts, what is kept in plan.ts, what the last turn is known from in kilde.ts, and the
// ledger in regnskap.ts.
import type { Register, SessionMessage } from 'claude-code'
import { les_ende, les_ko, les_motorfeil, motor_felt, velg, type Kilde, type Motor } from './kilde'
import { har_ko_ramme, jobb_i_halen, kommando, les_api, med_ko, med_motorfeil, plan, vakt_info, vakt_linjer, MOTORFEIL, type Api, type Melding } from './plan'
import { er_eget, er_eget_merke, etter_avvist, hinder_varm, les_hale, les_hode_valg, les_jobbkutt, les_kald_min, les_slakk, les_stubber, les_varm_min, modus, naer, stopp_grunn, ttl, vurder, vurder_varm, GRENSE_MS, HALE_STD, HODE, MERKE, MIN_TOKENS, SLAKK_MS, UT_MAKS, VARM_MIN, type Hinder, type Modus, type Okt, beskjed, foreldre, SPERRE, SPERRE_GAMMEL } from './regel'
import { OPPSLAG, PROVE, VERKTOY, hindret_av, sok_i_loggen } from './oppslag'
import { bruk_av, forbruk_rad, hoppet_rad, legg_til, okt_navn, periode_rad, skriv_linje, start_rad, stopp_rad, tall, tom, VEKKES, type Rad, type Ved } from './regnskap'

const VERSJON = '0.5.18'                               // the version of the manifest
const TIKK_MS = 30000
const HVILER = ['completed', 'failed', 'killed', 'idle']
const SKIP = { skip: 'coldcut: left as it is' }
const KILDER = ['startup', 'resume', 'clear', 'compact']

type Kald = Extract<ReturnType<typeof plan>, { grunn: 'kald' }>
// A quiet period that has begun to get its line, until the model's first answer after it. fra: when the last turn before it ended. etter: how it ended,
// unknown while the mod's own cut is on its way. eget: the engine's SessionStart for that cut is still to come.
type Stille = { fra: number; etter?: string; eget: boolean; svar?: { t: number; sendt: number; bruk: ReturnType<typeof bruk_av> } }
// A cut sent and not answered yet. nr: the start that waits for it, 0 for the timer. grense: its 'tidsgrense' line, if the start stopped waiting.
type Sendt = { nr: number; rad: Rad; grense?: Rad }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Dollar = any

let innstilt: Modus = 'av'
let varm: Modus = 'av'                                // the warm cut's switch: DFO_COLDCUT_VARM, else the option; nothing while innstilt is av
let slakk = SLAKK_MS                                  // what the cache may live past its lifetime before the cold cut: DFO_COLDCUT_SLAKK, else the option slakk
let kald_min = MIN_TOKENS                             // 0.5.3: the smallest context a cold cut is made at: the option kald_min, else MIN_TOKENS
let hale_valg = HALE_STD                              // 0.5.3: the tail and the head in real tokens: the options hale and hode, else HALE_STD (0.5.11) and HODE
let hode_valg = HODE
let stubber_valg = false                              // 0.5.3: the option stubber: large tool results in the tail become stubs (plan.ts stubb_hale)
let varm_min = VARM_MIN                               // its floor: the option varm_min, DFO_COLDCUT_VARM_MIN in the lab
let varm_grense = VARM_MIN                            // what the context must reach for the next warm cut
let varm_forsok = 0                                   // 0.5.3: the new tries made after an 'avvist' warm cut in this step of growth (etter_avvist)
let jobbkutt = false                                  // 0.5.16: a fresh job stops the warm cut only when Claude cannot see what it is (DFO_COLDCUT_JOBBKUTT, else the option)
let okt: Okt = { sett: false, opptatt: false, forsokt: false, t: 0, ttl_ms: 3600000, bakgrunn: undefined }
let kilde: Kilde = 'minne'                            // what the last turn is known from
let kjent_tokens: number | undefined                  // the count of the last answer, while kilde is 'logg' or 'motor'
let kjent_inn: number | undefined                     // its input side, what session.usage counts
let kjent_ut = 0                                      // how much of kjent_inn may be output: the engine's fields alone count it in
let fortsatt = false                                  // the conversation began as a resume or a fork: one was known before it
let motor: Motor | undefined                          // what the engine said at the last SessionStart, kept whatever the mode, for the start to read
let ny_start = false                                  // a conversation began in this process without a turn seen: what it is known from is to be read
let provd: number | undefined                         // the end of a last turn, read from the transcript, that has been decided at already
let turer_her = 0                                     // main turns this process has started: with none, no background task of its own runs
let rort = 0                                          // counts prompts and turns: has anything happened since the mod fired?
let mitt: { merke: string; rort: number; varm?: boolean } | undefined // the one compaction the mod has started; varm: a warm cut
let levert: Kald | undefined                          // the plan the mod's own compaction was answered with
let eget_start = false                                // that plan was just given; the next SessionStart is the mod's own compaction's
let sendt: Sendt | undefined
let forsok = 0                                        // the start that waits for its cut; a later number gives up one that has not sent its cut yet
let tikker = false                                    // the timer or a start is deciding
let klokke: { cancel(): void } | undefined
let venter: Rad | undefined                           // the line of this quiet period, until the next turn's usage is known
let hoppet = false                                    // this quiet period has its 'hoppet' line
let stille: Stille | undefined                        // this quiet period, until its 'vekket' line is written or can no longer be
const OKT_ID = /^[0-9A-Za-z_-]{1,128}$/              // okt is an id only (the transcript's name), never a path or other text
const meldt = new Set<string>()                       // the session ids this process has written its 'lastet' line for
let hoved = tom()                                     // the requests since the last 'forbruk' line: the main conversation's,
let under = tom()                                     //   the subagents',
let komp = tom()                                      //   and the engine's own compactions'

let verktoy: string | undefined                       // 0.5.6: the lookup tool, when this process registered it; else the Bash line of 0.5.5
let kjede: Promise<void> = Promise.resolve()
// One line at a time, in order; a failed write never stands in the way of the session. `gammel` is the line this one replaces, where it stands.
function skriv($: Dollar, rad: object, gammel?: object): Promise<void> {
  kjede = kjede.then(() => skriv_linje($, rad, gammel)).catch(() => { /* measuring only */ })
  return kjede
}

// A hook never waits for the ledger longer than GRENSE_MS. The ledger is measuring only, and a disk under the data folder that does not answer must not hold the end of a
// turn, a start or a prompt. Only the wait ends: the line is still written, in its order, when the disk answers (skriv's chain). An engine with no timer is waited for as before.
async function kort_vent($: Dollar, p: Promise<unknown>): Promise<void> {
  let ur: { cancel(): void } | undefined
  const tid = { har: true }
  const ute = new Promise<void>(res => { try { ur = $.clock.after(GRENSE_MS, () => res()) } catch { tid.har = false } })
  if (!tid.har) { await p.catch(() => { /* measuring only */ }); return }
  try { await Promise.race([p.catch(() => { /* measuring only */ }), ute]) } finally { ur?.cancel() }
}

// Proof that the app loads the mod: one line for each session id in this process, with the engine's version and its session id, null
// when it is not known.
async function meld($: Dollar): Promise<void> {
  try {
    const navn = await okt_navn($)
    if (meldt.has(navn)) return
    meldt.add(navn)
    let versjon: string | null = null
    try { versjon = (await $.session.version()).version ?? null } catch { /* not known */ }
    let oktid: string | null = null                    // the engine's session id (the transcript's name), so a child and its parent can be told apart
    try { const i: unknown = await $.session.id(); oktid = typeof i === 'string' && OKT_ID.test(i) ? i : null } catch { /* not known */ }
    await kort_vent($, skriv($, { t: await $.clock.now(), hendelse: 'lastet', versjon: VERSJON, modus: innstilt, motor: versjon, okt: oktid }))
  } catch { /* measuring only */ }
}

// an engine older than 2.1.330 has neither (measured: 2.1.325's binary holds neither name). Without them there is no ledger line and no
// lookup line, and a cut without them is not allowed: so the mod stays off when either fails at the start. They are called, since $ is only ever
// spelled $.noun.event(...) (measured: validate refuses $.process read as a value); a call the build lacks throws a TypeError where it is made (the
// engine's types), and the test engine throws 'no implementation for <call>' both when a call is missing and when its hook fails (measured), so a
// failure and a missing call are one here. plugin.json's `engines` keeps an older engine from installing the mod at all.
async function motor_klar($: Dollar): Promise<boolean> {
  try {
    await $.process.hookEnv()
    await $.session.info()
    return true
  } catch { return false }
}

// The 'vekket' line, once both are known: how the quiet period ended, and the first answer after it. None after a cut that was turned away.
async function skriv_vekket($: Dollar): Promise<void> {
  const s = stille
  if (!s?.etter || !s.svar) return
  stille = undefined
  if (VEKKES.includes(s.etter)) await kort_vent($, skriv($, { t: s.svar.t, hendelse: 'vekket', etter: s.etter, stille_ms: s.svar.sendt - s.fra, ...s.svar.bruk }))
}

// Writes the line of the quiet period; with it, how the period ended is known, and an answer that has come already gets its line after it.
async function skriv_stille($: Dollar, s: Stille, rad: Rad, gammel?: Rad): Promise<void> {
  const skrevet = skriv($, rad, gammel)
  s.etter = rad.hendelse
  await skriv_vekket($)
  await skrevet
}

async function lag_plan($: Dollar, ms: readonly Melding[], tokens: number, varm = false): Promise<ReturnType<typeof plan>> {
  let api: ReturnType<typeof les_api>
  try { api = les_api(await $.session.messages({ as: 'api' })) } catch { /* not known */ }
  if (api === undefined) return { grunn: 'form_ukjent' }   // 0.5.12: an API form that cannot be read is not known, and what is not known is not cut
  // what a reminder says a person sent while a turn worked stands in the head as the person's only when the transcript has a row of it from the
  // person (plan.ts, sendt_imens). The transcript is read, whole, only when a reminder of that kind is in the API form; one that cannot be read confirms nothing.
  if (har_ko_ramme(api)) api = med_ko(api, (await les_ko($)) ?? []) ?? api
  let oppslag: string | undefined
  let bash: string | undefined
  try { bash = kommando((await $.process.hookEnv()).CLAUDE_PLUGIN_ROOT, (await $.session.info()).transcriptPath) } catch { /* no lookup line */ }
  oppslag = verktoy ?? bash                             // the head names the tool, with no path (format 3); else 0.5.5's Bash line
  // with the tool, 0.5.5's line too, so the head has 0.5.5's room, keeps what 0.5.5's kept and is no longer
  // 0.5.15: the jobs listed (the list the last classic.Stop gave) go with every plan, so the plan made again (below) has them too
  const lag = (a: Api | undefined) => plan(ms, a, tokens, oppslag, varm, hale_valg, hode_valg, stubber_valg, verktoy ? bash : undefined, okt.vakter)
  const p = lag(api)
  // 0.5.13: the transcript is read for the rows the engine marked as its error messages, and the plan made again with them, only when
  // the tail holds a text the API form does not have (form_ukjent), or when the API form has no assistant text at all and the cut would keep an
  // assistant text row MOTORFEIL does not know (the engine sends Claude's text, so such a row is one it left out). A plan with no doubt reads
  // nothing more and is made as in 0.5.12. A transcript that cannot be read marks nothing, and the first plan stands.
  const tvil = p.grunn === 'form_ukjent' || (api.tekst === '' && p.grunn === 'kald' &&
    p.hale.some(m => m.role === 'assistant' && m.toolUses.length === 0 && m.text.trim() !== '' && !MOTORFEIL.test(m.text.trimStart())))
  if (!tvil) return p
  const feil = await les_motorfeil($)
  if (feil.length === 0) return p
  return lag(med_motorfeil(api, feil))
}

const agenter = async ($: Dollar): Promise<number> => (await $.agent.list()).filter((a: { status: string }) => !HVILER.includes(a.status)).length

// The engine's count of the context; while the last turn is known from the transcript or the engine's fields, that count, and only when the engine's
// is the same or none yet: session.usage counts the input side only, so it is held against that.
async function tokens_ved($: Dollar): Promise<number | null> {
  const naa = (await $.session.usage()).context.tokens ?? null
  if (kilde === 'minne') return naa
  const samme = (n: number, inn: number) => naer(n, inn) || (n <= inn && n >= inn - kjent_ut)   // the engine alone, less its last answer's output
  return naa === null || (kjent_inn !== undefined && samme(naa, kjent_inn)) ? kjent_tokens ?? null : null   // within AVVIK, not to the token
}

// A conversation that began in this process without a turn seen (a restart, a resume, a clear) takes its last turn from the engine's fields and the
// transcript (kilde.ts). In a process that has started no turn of its own no background task of its own runs, and one of an earlier process cannot
// reach it; in one that has, the list it knows stands.
// it says why, when the last turn stays unknown.
async function les_start($: Dollar): Promise<string | undefined> {
  ny_start = false
  if (okt.sett) return undefined
  const r = rort
  const mo = motor
  if (mo && mo.tokens < kald_min) return 'liten'   // too small to be cut whatever the transcript says, so it is not read
  const ende = await les_ende($)
  const l = ende?.logg
  if (okt.sett || rort !== r) return 'prompt'        // a prompt or a turn came while it read: the transcript's end is not the last turn
  if (ende?.ferdig && !l) return 'ingen'             // the transcript says nothing is known (a compaction after the last answer)
  const k = velg(mo, l)
  if (!k) return mo && l ? 'avvik' : 'ingen'
  if (provd !== undefined && Math.abs(k.t - provd) < 1000) return 'provd'   // either source of a start: the engine's seconds are whole, so its time may move by one
  const ny = turer_her === 0
  const neste: Okt = { ...okt, sett: true, opptatt: false, forsokt: false, t: k.t, ttl_ms: k.ttl_ms, bakgrunn: ny ? 0 : okt.bakgrunn, oppgaver: ny ? new Map() : okt.oppgaver }
  if (mo?.utgatt === false && vurder(neste, 0, Infinity, await $.clock.now(), slakk) === 'kald') return 'lever'   // the engine says its cache still lives: not known
  okt = neste
  kilde = k.kilde
  kjent_tokens = k.tokens
  kjent_inn = k.inn
  kjent_ut = l ? 0 : UT_MAKS
  return undefined
}

// cheap: everything that can be told without asking the engine
function grov(k: Okt, now: number): boolean {
  const g = vurder(k, 0, Infinity, now, slakk)
  return g === 'kald' || (g === 'bakgrunn' && !hoppet)
}

// What came of it: 'linje' when a line was written, else why not (the start writes it).
async function tikk($: Dollar, ved: Ved = 'tikk', nr = 0): Promise<string> {
  const hvorfor = ny_start ? await les_start($) : undefined
  const now: number = await $.clock.now()
  if (grov(okt, now)) return await avgjor($, now, okt, await tokens_ved($), ved, nr)
  return hvorfor ?? vurder(okt, 0, Infinity, now, slakk)
}

// A conversation that begins in this process (a start, a resume, a clear) is decided before the hook returns, so that a prompt the engine holds until
// then enters cut. It waits GRENSE_MS at most; then the start goes on. A cut not sent by then is given up, and the timer or the prompt
// decides; one sent already goes on, and its line is 'sluppet', grunn 'tidsgrense', until its answer's line replaces it.
async function ved_start($: Dollar): Promise<void> {
  ny_start = true
  if (tikker) { await skriv_start($, 'klokke'); return }   // the timer is deciding: it reads the start at its next tick
  tikker = true
  const nr = ++forsok
  let ute = false
  let ur: { cancel(): void } | undefined
  const tid = new Promise<void>(res => {
    try { ur = $.clock.after(GRENSE_MS, () => { ute = true; res() }) } catch { ute = true; res() }   // no timer: the start does not wait
  })
  const utfall = await Promise.race([tikk($, 'start', nr).catch(() => 'feil'), tid.then(() => 'tidsgrense')])   // 'feil': not known for certain
  ur?.cancel()
  if (ute) forsok++                                   // given up, if its cut was not sent
  tikker = false
  const u = sendt
  if (ute && u?.nr === nr) {
    u.grense = { ...u.rad, hendelse: 'sluppet', grunn: 'tidsgrense' }
    await kort_vent($, skriv($, u.grense))
  } else if (utfall !== 'linje') await skriv_start($, utfall)
}

// A prompt wakes a session that was due for a cut the mod has not made (the timer had not come round yet). The cut cannot come here, the engine
// refuses it, so the prompt goes on uncut; the line says what the cut would have kept, and the turn's usage and 'vekket' what it cost.
// the plan is made until frist at most (GRENSE_MS after the prompt); a plan not made by then is left out of the line.
// 0.4.5: it decides from the session as it was when the prompt came (o), so a turn that began after the frist does not take the line away.
async function for_sent($: Dollar, frist: Promise<void>): Promise<void> {
  if (ny_start) await les_start($)
  const now: number = await $.clock.now()
  const o = okt
  if (vurder(o, 0, Infinity, now, slakk) !== 'kald') return
  const tokens = await tokens_ved($)
  const n = await agenter($)
  if (tokens === null || vurder(o, n, tokens, now, slakk, kald_min) !== 'kald') return
  if (kilde !== 'minne') provd = o.t                 // either source of a start: either source of a start
  const p = await Promise.race([(async () => lag_plan($, await $.session.messages(), tokens))(), frist.then(() => undefined)])
  const sperr = await sperre($)                       // 0.4.6: a project kept uncut gets fyr's ikke_kuttet line in place of this one (README:137)
  // 0.4.6: a turn that ended since the prompt (the woken one) began a new quiet period; this line, stille and forsokt are not that period's,
  // so nothing is written. The woken turn only beginning keeps the line: the turn it is waiting for has not had its usage yet.
  if (okt.t !== o.t || !okt.sett) return            // 0.4.7: also after a SessionStart (compaction, /clear), which clears stille and venter
  okt = { ...okt, forsokt: true }
  const s: Stille = stille = { fra: o.t, eget: false }
  const rad = periode_rad(now, sperr ? 'ikke_kuttet' : 'sluppet', sperr ?? 'for_sent', tokens, o.t, 'prompt', kilde)
  if (p?.grunn === 'kald') Object.assign(rad, tall(p))
  venter = rad
  await skriv_stille($, s, rad)
}

// The timer decides with what is known of the last turn (k): a 'hoppet' line when a background task or a subagent stands in the way, else the cut.
async function avgjor($: Dollar, now: number, k: Okt, tokens: number | null, ved: Ved, nr: number): Promise<string> {
  const grunn = vurder(k, await agenter($), tokens, now, slakk, kald_min)
  if (tokens === null) return 'telling'               // the engine counts another context than the one known (beyond AVVIK)
  if ((grunn === 'bakgrunn' || grunn === 'agent') && !hoppet && tokens >= kald_min) {
    if (await sperre($)) return grunn                 // 0.4.6: in a project kept uncut no cut is due, so no hoppet line (fyr writes ikke_kuttet later)
    hoppet = true
    await skriv($, hoppet_rad(now, grunn, tokens, k, ved))
    return 'linje'
  }
  return grunn === 'kald' ? await fyr($, now, tokens, k.t, ved, nr) : grunn
}

// the person keeps a project from being cut with the file SPERRE in the session's folder or a folder above it. undefined: not
// kept; 'sperret': kept; 'sperre_ukjent': the folders could not be read, and what is not known for certain is not cut.
async function sperre($: Dollar): Promise<'sperret' | 'sperre_ukjent' | undefined> {
  try {
    const cwd: unknown = await $.session.cwd()
    if (typeof cwd !== 'string' || !/^([A-Za-z]:)?[\\/]/.test(cwd)) return 'sperre_ukjent'
    for (let dir = cwd; ; dir = foreldre(dir)) {
      for (const navn of [SPERRE, SPERRE_GAMMEL]) if (await $.fs.exists(`${dir.replace(/[\\/]+$/, '')}/${navn}`)) return 'sperret'
      if (foreldre(dir) === dir) return undefined
    }
  } catch { return 'sperre_ukjent' }
}

// 0.5.9: the head sends the model to the lookup tool, so a cut is made only when the engine says the tool may be called (hindret_av in
// oppslag.ts). A check that fails is not known for certain, and what is not known is not cut. Only where this process registered the tool: in skygge,
// and with 0.5.5's Bash line, there is no tool to ask about ($.tool.check rejects a name no tool has, measured in the engine).
// 0.5.12: in kutt a cut is made only with the tool. When it could not be registered (the call is missing, throws or answers in
// another form), the head would name 0.5.5's Bash line, which needs python3 and a Bash permission; what is not known to work is not cut.
async function oppslag_hindret($: Dollar): Promise<'oppslag_nektet' | 'oppslag_ukjent' | undefined> {
  if (!verktoy) return innstilt === 'kutt' ? 'oppslag_ukjent' : undefined
  try { return hindret_av(await $.tool.check({ tool: verktoy, input: PROVE })) } catch { return 'oppslag_ukjent' }
}

// The engine failed after the mod's compaction began: the hook may have answered, but nothing was cut. No cut is counted or shown, and the next compaction, which
// the person may start, is not taken for the mod's own.
function ingen_kutt(): void {
  levert = undefined
  eget_start = false
}

// the person sees the cut: a dim line in the session's transcript that is not sent to the model ($.ui.log, in the engine's types from 2.1.330).
// A toast would be gone before anyone came back to an idle session. A line that cannot be shown never stands in the way of the cut.
function vis($: Dollar, varm: boolean, foer: number, beholdt: number): void {
  try { $.ui.log(beskjed(varm, foer, beholdt)) } catch { /* not shown */ }
}

// The cut, or in skygge what it would have kept. fra: when the last turn ended. A project kept uncut gets an 'ikke_kuttet' line in its place,
// and so does a session where the lookup tool cannot be called.
async function fyr($: Dollar, now: number, tokens: number, fra: number, ved: Ved, nr: number): Promise<string> {
  const foer = rort
  let p: Awaited<ReturnType<typeof lag_plan>>
  try { p = await lag_plan($, await $.session.messages(), tokens) } catch (x) { okt = { ...okt, forsokt: true }; throw x }   // a plan that fails is tried once a quiet period
  const sperr = p.grunn === 'kald' ? (await sperre($)) ?? (await oppslag_hindret($)) : undefined   // as a project kept uncut, with its own grunn
  if (rort !== foer) return 'prompt'                  // a prompt came while it planned
  if (nr && nr !== forsok) return 'tidsgrense'        // the start that waited for it has given it up
  if (kilde !== 'minne') provd = fra                   // either source of a start
  okt = { ...okt, forsokt: true }
  const kald = p.grunn === 'kald' ? p : undefined
  const kutt = kald !== undefined && !sperr && innstilt === 'kutt'
  const s: Stille = stille = { fra, eget: kutt }
  const rad = periode_rad(now, sperr ? 'ikke_kuttet' : kald ? 'ville_kuttet' : 'sluppet', sperr ?? p.grunn, tokens, fra, ved, kilde)
  if (kald) Object.assign(rad, tall(kald))
  let grense: Rad | undefined
  let egen = true                                     // the next turn's usage is this line's
  if (kutt) {
    const min = mitt = { merke: MERKE + now, rort }
    levert = undefined
    const u: Sendt = sendt = { nr, rad: { ...rad } }
    let ok = false
    try { await $.command.run({ command: 'compact', args: min.merke }); ok = true } catch { /* the conversation stays as it is */ }
    if (mitt === min) mitt = undefined
    if (sendt === u) sendt = undefined
    if (!ok) ingen_kutt()
    const k = levert as Kald | undefined
    Object.assign(rad, k ? { hendelse: 'kuttet', ...tall(k) } : { hendelse: 'avvist' })
    if (k) vis($, false, tokens, k.beholdt)
    grense = u.grense
    egen = rort === min.rort                          // a turn has run since: its usage is not this line's
  }
  if (egen) venter = rad
  await skriv_stille($, s, rad, grense)
  return 'linje'
}

// the line of a start that did not cut and wrote no line. A new conversation (nothing known of it, and it is no resume or fork) gets none.
async function skriv_start($: Dollar, grunn: string): Promise<void> {
  if (grunn === 'ingen' && !fortsatt) return
  const now: number = await $.clock.now()
  let naa: number | null = null
  try { naa = (await $.session.usage()).context.tokens ?? null } catch { /* not known */ }
  await kort_vent($, skriv($, start_rad(now, grunn, kjent_tokens ?? null, naa, okt.sett ? now - okt.t : null, kilde)))
}

// the end of a main turn. A large session is cut before the next prompt, as a cold one is at its start, and the end of the turn waits GRENSE_MS
// at most for it. A cut that answers later still gets its line.
async function ved_slutt($: Dollar): Promise<void> {
  if (tikker) { await varm_stopp($, 'timer'); return }   // the timer or a start is deciding
  tikker = true
  let ur: { cancel(): void } | undefined
  const tid = new Promise<void>(res => {
    try { ur = $.clock.after(GRENSE_MS, () => res()) } catch { res() }   // no timer: the turn does not wait
  })
  await Promise.race([varmt($).catch(() => { /* not known for certain: nothing is done */ }), tid])
  ur?.cancel()
  tikker = false
}

// 0.5.3: the row of a warm cut that was due and stopped: the context is over the floor (varm_min), so a cut would have been tried, and one word says
// what stood in the way. Only there, at most one a turn, and not in a project kept uncut (no cut is due there, as for the 'hoppet' line). tokens: what
// the caller knows; else the engine's count, and a count that is not known gives no row, since it is not known to be over the floor.
// hinder (0.5.16): under jobbkutt, the word for what of the jobs stood in the way (regel.ts hinder_varm); a fixed word, never an id or a text.
function varm_stopp($: Dollar, grunn: string, tokens?: number | null, hinder?: Hinder): Promise<void> {
  return kort_vent($, varm_stopp_rad($, grunn, tokens, hinder))   // reads the folders and writes: a disk that does not answer does not hold the hook
}
async function varm_stopp_rad($: Dollar, grunn: string, tokens?: number | null, hinder?: Hinder): Promise<void> {
  try {
    const t = tokens === undefined ? await tokens_ved($) : tokens
    if (t === null || t < varm_min || await sperre($)) return
    const r = stopp_rad(await $.clock.now(), grunn, t, varm_grense)
    await skriv($, hinder ? { ...r, hinder } : r)
  } catch { /* measuring only */ }
}

async function varmt($: Dollar): Promise<void> {
  const now: number = await $.clock.now()
  const tokens = await tokens_ved($)
  if (tokens === null) return
  const h = hinder_varm(okt, now, jobbkutt)           // 0.5.16: what of the jobs stands in the way, and the fresh ones to find in the tail
  const g = vurder_varm(okt, await agenter($), tokens, now, varm_grense, jobbkutt)
  if (g !== 'klar') { await varm_stopp($, stopp_grunn(g, okt.bakgrunn), tokens, jobbkutt && g === 'bakgrunn' ? h.hinder : undefined); return }   // the row says what stood in the way
  const foer = rort
  const p = await lag_plan($, await $.session.messages(), tokens)
  const sperr = p.grunn === 'kald' ? (await sperre($)) ?? (await oppslag_hindret($)) : undefined   // in kutt and in skygge
  if (rort !== foer) { await varm_stopp($, 'prompt', tokens); return }   // a prompt came while it planned
  // 0.5.16: a fresh job the head lists with no description is known to Claude only when its id stands in a tool result of the tail the cut keeps
  // (its start's answer, as a rule). One that is not: no cut, the word ubeskrevet, and the limit is not lifted, so the next end of a turn asks again.
  if (jobbkutt && h.trenger_hale.length > 0) {
    const hale = p.grunn === 'kald' ? p.hale : []
    if (!h.trenger_hale.every(id => jobb_i_halen(hale, id))) { await varm_stopp($, 'bakgrunn', tokens, 'ubeskrevet'); return }
  }
  const jobber = jobbkutt ? { jobber: h.ferske } : {}  // 0.5.16: the warm cut's rows count the fresh jobs under jobbkutt (a number, never an id)
  const kald = p.grunn === 'kald' ? p : undefined
  const lofte = varm_min + tokens - (kald?.beholdt ?? 0)
  const forrige = varm_forsok
  varm_grense = lofte                                 // the next only after new growth, as if this had cut; a cut that lands starts it at varm_min
  varm_forsok = 0                                     // a lifted limit is a new step of growth, with its own new tries
  if (sperr && kald) {                                // a project kept uncut, in kutt and in skygge; or the lookup tool not to be called
    await skriv($, { ...periode_rad(now, 'ikke_kuttet', sperr, tokens, now, 'varm', kilde), ...tall(kald) })
    return
  }
  if (varm === 'skygge' || innstilt !== 'kutt') {     // modus skygge never cuts, whatever varm says
    if (kald) await skriv($, { t: now, hendelse: 'ville_varmkuttet', foer: tokens, beholdt: kald.beholdt, ...jobber })
    return
  }
  const rad = periode_rad(now, 'sluppet', kald ? 'varm' : p.grunn, tokens, now, 'varm', kilde)   // a warm cut's grunn is varm, not kald
  if (kald) {
    Object.assign(rad, tall(kald))
    const min = mitt = { merke: MERKE + now, rort, varm: true }
    levert = undefined
    let ok = false
    try { await $.command.run({ command: 'compact', args: min.merke }); ok = true } catch { /* the conversation stays as it is */ }
    if (mitt === min) mitt = undefined
    if (!ok) ingen_kutt()
    const k = levert as Kald | undefined
    Object.assign(rad, k ? { hendelse: 'kuttet', ...tall(k) } : { hendelse: 'avvist' })
    if (k) vis($, true, tokens, k.beholdt)
    // 0.5.3: an 'avvist' cut is tried again at the next end of a turn over the floor, up to VARM_NYE_FORSOK times per step of growth. Not when a
    // SessionStart (a resume, a clear) took the limit back to the floor while the cut was under way: that has its own count.
    else if (varm_grense === lofte) ({ grense: varm_grense, forsok: varm_forsok } = etter_avvist(varm_min, lofte, forrige))
    if (rort === min.rort) venter = rad              // the next turn's usage is this line's
  }
  Object.assign(rad, jobber)
  await skriv($, rad)
}

// 0.5.12: the setting up at session.start, apart, so that a call that fails in it leaves the mod off (register's session.start). At the top of
// the file, since the engine takes `$` passed only to a function declared there (measured: a module that passes it to an inner one does not load).
async function sett_opp($: Dollar, options: Parameters<Register>[1]): Promise<void> {
  klokke?.cancel()
  klokke = undefined
  innstilt = modus((await $.env.get('DFO_COLDCUT')) ?? await $.env.get('DFO_KALDKUTT'), options?.modus)
  if (innstilt !== 'av' && !(await motor_klar($))) innstilt = 'av'
  verktoy = undefined
  if (innstilt !== 'av') {
    // the lookup tool, in the tool list from the next prompt on, before anything can be cut; a registration that fails leaves the Bash line.
    // Only in kutt: skygge writes no head that names it, and the tool in the list would cost each request its description
    if (innstilt === 'kutt') try { verktoy = (await $.tool.register(OPPSLAG))?.tool === VERKTOY ? VERKTOY : undefined } catch { /* the Bash line of 0.5.5 */ }
    slakk = les_slakk(await $.env.get('DFO_COLDCUT_SLAKK'), options?.slakk)   // before the timer or the start decides anything
    kald_min = les_kald_min(options?.kald_min)       // the same for the smallest context a cold cut is made at
    hale_valg = les_hale(options?.hale)              // and for what a cut keeps
    hode_valg = les_hode_valg(options?.hode)
    stubber_valg = les_stubber(options?.stubber)
    varm = modus((await $.env.get('DFO_COLDCUT_VARM')) ?? await $.env.get('DFO_VARM'), options?.varm)
    jobbkutt = les_jobbkutt(await $.env.get('DFO_COLDCUT_JOBBKUTT'), options?.jobbkutt)   // 0.5.16: the environment for the lab, which runs with no options
    if (varm !== 'av') varm_min = varm_grense = les_varm_min((await $.env.get('DFO_COLDCUT_VARM_MIN')) ?? await $.env.get('DFO_VARM_MIN'), options?.varm_min)
    klokke = $.clock.every(TIKK_MS, () => {
      if (tikker) return
      tikker = true
      void tikk($).catch(() => { /* not known for certain: nothing is done */ }).then(() => { tikker = false })
    })
    // 0.5.13: the lastet line only once the timer is set, so a setup that fails before it leaves one line, with modus av
    // (the catch below), not one saying kutt. The timer writes nothing, so the ledger's order is that of 0.5.12. After the line only the start
    // stands, and it fails only when the engine's clock does (skriv never throws): then no line can be timed, this one included.
    await meld($)
    if (!okt.sett) await ved_start($)               // decided before the start goes on, GRENSE_MS at most
  }
}

export const register: Register = (on, options) => {

  // 0.5.12: a call that fails while the mod is set up leaves it off (av) for the session, never half set up; the start goes on as it would
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    try { await sett_opp($, options) } catch {
      innstilt = 'av'; varm = 'av'
      klokke?.cancel()
      klokke = undefined
      await meld($)                                      // 0.5.13: the lastet line, with modus av, when none was written (meld never throws)
    }
    return r
  })

  // another conversation in the same process (resume, clear), or a compacted one: no turn of it is seen yet
  on('classic.SessionStart', async ($, e, next) => {
    motor = undefined
    fortsatt = e.source === 'resume' || e.source === 'fork'
    varm_grense = varm_min                               // a new context: the warm count starts again
    varm_forsok = 0                                      // and so does the count of new tries after an 'avvist'
    let naa: number | undefined
    try {
      naa = await $.clock.now()
      const f = motor_felt(e)
      if (f) motor = { t: naa - f.sek * 1000, tokens: f.tokens, utgatt: f.utgatt }
    } catch { /* not known */ }
    // in another conversation every task is new to the mod: one it knows is first seen now (so it ages out, not stands until the next turn)
    const nye = okt.oppgaver && naa !== undefined ? new Map([...okt.oppgaver.keys()].map(id => [id, naa])) : undefined
    okt = { ...okt, sett: false, oppgaver: e.source === 'compact' ? okt.oppgaver : nye, vakter: e.source === 'compact' ? okt.vakter : undefined,   // 0.5.15: another conversation has other jobs
      jobber: e.source === 'compact' ? okt.jobber : undefined }                                                 // 0.5.16: and what is known of them with it
    kilde = 'minne'; kjent_tokens = undefined; kjent_inn = undefined
    const vent = e.source !== 'compact' && innstilt !== 'av'   // another conversation: what it is known from, decided before it goes on
    const eget = e.source === 'compact' && eget_start
    eget_start = false
    if (!eget) rort++                                    // the engine raises it for the mod's own cut too (measured 2026-12-01); only that one is its own, not one after it
    if (e.source === 'compact' && stille?.eget) stille.eget = false
    else stille = undefined                              // another conversation, or one somebody else compacted: its next answer wakes nothing
    if (!eget) venter = undefined                        // the first turn of another conversation, or after somebody else's compaction, is not the waiting line's usage
    if (innstilt !== 'av') {                             // where a conversation began, for the ledger
      try { await kort_vent($, skriv($, { t: await $.clock.now(), hendelse: 'samtale', grunn: KILDER.includes(e.source) ? e.source : 'annen' })) } catch { /* measuring only */ }
    }
    const r = await next(e)
    if (vent) { try { await ved_start($) } catch { /* the timer reads it */ } }
    return r
  }).catch(($, e, next) => next(e))

  // A prompt is never held. One that wakes a session that was due gets its line; never while the timer decides, whose own checks see it.
  // it waits GRENSE_MS at most for that line. Until the line is made the timer does not decide (tikker), so the period has one line.
  on('prompt.submit', async ($, e, next) => {
    if (innstilt !== 'av' && e.command === undefined && e.turnId === undefined && !tikker) {
      tikker = true
      let ur: { cancel(): void } | undefined
      const frist = new Promise<void>(res => {
        try { ur = $.clock.after(GRENSE_MS, () => res()) } catch { res() }   // no timer: the prompt does not wait
      })
      // 0.4.5: the timer waits until for_sent is done, not only until the frist
      await Promise.race([for_sent($, frist).catch(() => { /* measuring only */ }).finally(() => { tikker = false }), frist])
      ur?.cancel()
    }
    rort++
    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.start', async ($, e, next) => {
    if (!e.agentId) { rort++; turer_her++; okt = { ...okt, opptatt: true, bakgrunn: undefined, vakter: undefined, jobber: undefined } }
    return next(e)
  }).catch(($, e, next) => next(e))

  // The model's first answer in the main conversation after a quiet period: what that one request cost. The stream goes through untouched. Every
  // request's count goes into 'forbruk', main's and a subagent's apart.
  on('turn.step', async function* ($, e, next) {
    const s = stille && !stille.svar && !e.agentId ? stille : undefined
    const naar = s ? await $.clock.now() : 0
    const r = yield* next(e)
    try {
      if (innstilt !== 'av' && r.usage) legg_til(e.agentId ? under : hoved, r.usage)
      if (s && r.usage) {
        s.svar = { t: await $.clock.now(), sendt: naar, bruk: bruk_av(r.usage) }
        await skriv_vekket($)
      } else if (s && r.stopReason !== null) stille = undefined  // an answer without a count: no later one may stand in for it
    } catch { /* measuring only */ }
    return r
  }).catch(async function* ($, e, next) { return yield* next(e) })

  // the tasks listed now keep the time the mod first saw them; one that is no longer listed is forgotten. one id listed twice is one task.
  on('classic.Stop', async ($, e, next) => {
    const liste = e.background_tasks
    const now = await $.clock.now()
    okt = { ...okt, bakgrunn: liste ? new Set(liste.map(x => x.id)).size : undefined, oppgaver: liste ? new Map(liste.map(x => [x.id, okt.oppgaver?.get(x.id) ?? now])) : okt.oppgaver,
      vakter: liste ? vakt_linjer(liste) : undefined,       // 0.5.15: what the head says of them, in memory only
      jobber: liste ? new Map(vakt_info(liste).map(j => [j.id, { type: j.type, beskrevet: j.beskrevet }])) : undefined }   // 0.5.16: and what it knows of each
    return next(e)
  }).catch(($, e, next) => {
    okt = { ...okt, bakgrunn: undefined, vakter: undefined, jobber: undefined }   // a list that could not be noted is not known
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if (innstilt !== 'av' && !e.agentId) {
      rort++
      hoppet = false
      if (stille && !stille.svar && e.usage) stille = undefined   // answers were counted that the mod did not see: a later one is not the first
      okt = { ...okt, sett: true, opptatt: false, forsokt: false, ttl_ms: ttl(e.usage, okt.ttl_ms), t: await $.clock.now() }
      kilde = 'minne'; kjent_tokens = undefined; kjent_inn = undefined; ny_start = false
      const rad = venter
      venter = undefined
      if (rad && e.usage) void skriv($, { ...rad, lest: e.usage.cache_read_input_tokens ?? null, skrevet: e.usage.cache_creation_input_tokens ?? null }, rad)   // queued: the chain keeps the order
      const sum = forbruk_rad(okt.t, hoved, under, komp)
      hoved = tom(); under = tom(); komp = tom()
      await kort_vent($, skriv($, sum))                      // the last of the two: when it is written, the one before it is too
      if (varm !== 'av') {
        if (e.reason === 'answer') await ved_slutt($)    // an interrupted turn may leave a tool call behind it: no warm cut
        else await varm_stopp($, 'avbrutt')              // and it gets its row
      }
    }
    return r
  }).catch(($, e, next) => next(e))

  // The lookup tool, answered here, ahead of the permission check: it only reads this session's log (oppslag.ts). So that a rule of the person's still holds,
  // 0.5.17 asks the engine for its verdict first: a deny rule means nothing is searched. An ask rule does not make the engine ask, because this hook answers
  // before it would, so ask counts as allow (the README says so). A verdict that cannot be had does not stop the lookup: the search only reads the log.
  on('tool.call', { tool: VERKTOY }, async ($, e) => {
    const inn = e as unknown as Record<string, unknown>
    let dom: unknown
    try { dom = (await $.tool.check({ tool: VERKTOY, input: { ord: typeof inn.ord === 'string' ? inn.ord : PROVE.ord } }) as { decision?: unknown } | undefined)?.decision } catch { dom = undefined }
    if (dom === 'deny') return { deny: 'coldcut: a permission rule denies this tool, so nothing was searched. Say that you cannot see what was cut away.' }
    return sok_i_loggen($, inn)
  }).catch(() => ({ deny: 'coldcut: the lookup failed, so nothing was searched; try other words, or say that you cannot see it' }))

  // in av the mod does nothing, so every compaction goes on, also one whose text begins with the mark. 0.5.12: so in skygge too,
  // where the mod never starts one of its own, so that skygge never changes what Claude sees. One thing is not let through there: a compaction that is exactly the mod's own
  // (the mark and a time, nothing else) when the mode is not kutt. The mod queued it in kutt and the mode has changed since, so the engine would write a summary nobody asked for.
  on('session.compact', async ($, e, next) => {
    if (innstilt !== 'kutt' && er_eget_merke(e)) return SKIP
    if (innstilt !== 'kutt' || !er_eget(e)) {
      const r = await next(e)
      try { if (innstilt !== 'av' && r.skip === undefined && r.usage) legg_til(komp, r.usage) } catch { /* measuring only */ }   // what the engine's summary cost
      return r
    }
    const min = mitt
    mitt = undefined
    const uendret = () => min !== undefined && rort === min.rort && !okt.opptatt && (e.instructions ?? '').trim() === min.merke
    if (!uendret() || e.messages.some(x => !x.handle)) return SKIP
    const tokens = await tokens_ved($)                   // the count the cut was decided with
    const p = tokens === null ? undefined : await lag_plan($, e.messages, tokens, min?.varm === true)   // a warm cut's head says so
    if (p?.grunn !== 'kald' || !uendret()) return SKIP
    levert = p
    eget_start = true
    return { messages: [{ role: 'user' as const, text: p.hode, toolUses: [] }, ...p.hale] as SessionMessage[] }
  }).catch(($, e, next) => er_eget(e) && innstilt === 'kutt' ? SKIP : next(e))
}
