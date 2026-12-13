// What the last turn is known from. 'minne': what this process saw itself. A process that has seen no turn of the conversation
// (after a restart, a resume or a clear) knows it from 'logg', the end of the transcript, or 'motor', the engine's own fields at SessionStart, which
// come first; when both are there they must tell the same count. Anything that is not known for certain: undefined, and nothing is done.
import { naer, LOGG_BYTES, LOGG_FORST, TTL_UKJENT } from './regel'
import { les_rader } from './oppslag'

export type Kilde = 'minne' | 'logg' | 'motor'
// t: when the newest row of the conversation was written, a prompt or a tool's answer after the last answer included, so the pause is never counted
// longer than it was. tokens: the input side of the last answer the API counted (uncached, cache read and cache write), as the engine's context.tokens
// counts it. ut: the output tokens of that answer, which the engine's context_tokens at SessionStart counts too. ttl_ms: the lifetime of
// the newest cache write before it, undefined when the part read has none.
export type Logg = { t: number; tokens: number; ut: number; ttl_ms: number | undefined }
// What the engine says at SessionStart of a resume or a fork: sek, seconds_since_last_response; tokens, context_tokens (input and output of the last
// answer); utgatt, prompt_cache_likely_expired.
export type Felt = { sek: number; tokens: number; utgatt: boolean | undefined }
export type Motor = { t: number; tokens: number; utgatt: boolean | undefined }
// inn: the input side of tokens, the count session.usage is held against; the engine's alone has no input side apart, so it is all of it.
export type Kjent = { t: number; tokens: number; ttl_ms: number; kilde: Kilde; inn: number }

const positivt = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0

// undefined when any of it is not known for certain: no answer with a count, a row of the conversation without a time, or a compaction after the last
// answer (the context is not the one counted).
export function les_logg(tekst: string, hel: boolean): Logg | undefined {
  return les_slutt(tekst, hel).logg
}

// The same, and ferdig: the answer was settled inside the text, so more text before it cannot change it. The lines are read from the end;
// a read that stops at a line it has read never looks at what stands before that line.
export function les_slutt(tekst: string, hel: boolean): { logg: Logg | undefined; ferdig: boolean } {
  const linjer = tekst.split('\n')
  if (!hel) linjer.shift()                                                   // the read began inside this line
  let t = -Infinity
  let tokens: number | undefined
  let ut = 0
  for (let i = linjer.length - 1; i >= 0; i--) {
    let r
    try { r = JSON.parse(linjer[i]!) } catch { continue }
    if (typeof r !== 'object' || r === null || r.isSidechain === true) continue
    if (r.type === 'system' && r.subtype === 'compact_boundary') return { logg: tokens === undefined ? undefined : { t, tokens, ut, ttl_ms: undefined }, ferdig: true }
    if (r.type !== 'user' && r.type !== 'assistant') continue
    if (tokens === undefined) {
      const ts = typeof r.timestamp === 'string' ? Date.parse(r.timestamp) : NaN
      if (!Number.isFinite(ts)) return { logg: undefined, ferdig: true }
      t = Math.max(t, ts)
    }
    const u = r.type === 'assistant' && r.message?.model !== '<synthetic>' ? r.message?.usage : undefined
    if (typeof u !== 'object' || u === null) continue
    if (tokens === undefined) {
      const inn = positivt(u.input_tokens) + positivt(u.cache_read_input_tokens) + positivt(u.cache_creation_input_tokens)
      if (inn === 0) continue
      tokens = inn
      ut = positivt(u.output_tokens)
    }
    const c = typeof u.cache_creation === 'object' && u.cache_creation !== null ? u.cache_creation : u
    if (positivt(c.ephemeral_1h_input_tokens) > 0) return { logg: { t, tokens, ut, ttl_ms: 3600000 }, ferdig: true }
    if (positivt(c.ephemeral_5m_input_tokens) > 0) return { logg: { t, tokens, ut, ttl_ms: 300000 }, ferdig: true }
  }
  return { logg: tokens === undefined ? undefined : { t, tokens, ut, ttl_ms: undefined }, ferdig: false }
}

// The end of the transcript. It reads the last LOGG_FORST bytes, and the last LOGG_BYTES only when the answer is not settled in those: the answer
// is the one a read of LOGG_BYTES gives, with less read. Anything that fails: not known.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function les_transkript($: any): Promise<Logg | undefined> {
  return (await les_ende($))?.logg
}

// The same, and whether the transcript itself settled it (ferdig): with ferdig and no answer it says that nothing is known, a compaction after the
// last answer, and then the engine's fields alone do not stand in for it. undefined: it could not be read.
// the byte before a read says whether the read's first line is whole; it is read apart, since the engine reads 4 MiB at most a call.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function les_ende($: any): Promise<{ logg: Logg | undefined; ferdig: boolean } | undefined> {
  try {
    const sti = (await $.session.info()).transcriptPath
    if (typeof sti !== 'string' || sti === '') return undefined
    const { size } = await $.fs.stat(sti)
    for (const n of [LOGG_FORST, LOGG_BYTES]) {
      const offset = Math.max(0, size - n)
      const tekst = String(await $.fs.read(sti, { offset, length: size - offset }))
      const r = les_slutt(tekst, offset === 0 || String(await $.fs.read(sti, { offset: offset - 1, length: 1 })) === '\n')
      if (r.ferdig || offset === 0 || n === LOGG_BYTES) return r
    }
  } catch { /* not known */ }
  return undefined
}

// 0.5.13: the texts of the rows the engine marked as its own error messages (isApiErrorMessage: true on an assistant
// row of the main conversation), in the order written; their text blocks joined, as SessionMessage's text is. A read that began inside a line leaves
// that line out. A line without the mark as the engine writes it is not parsed (most are not marked); one written otherwise is not known, so its
// row stays doubt and nothing is cut.
export function motorfeil_i_logg(tekst: string, hel: boolean): string[] {
  const linjer = tekst.split('\n')
  if (!hel) linjer.shift()
  const ut: string[] = []
  for (const l of linjer) {
    if (!l.includes('"isApiErrorMessage":true')) continue
    let r
    try { r = JSON.parse(l) } catch { continue }
    if (typeof r !== 'object' || r === null || r.type !== 'assistant' || r.isApiErrorMessage !== true || r.isSidechain === true) continue
    const c: unknown = r.message?.content
    const t = typeof c === 'string' ? c : Array.isArray(c)
      ? c.filter((b: { type?: unknown; text?: unknown }) => b?.type === 'text' && typeof b.text === 'string').map((b: { text: string }) => b.text).join('') : ''
    if (t.trim() !== '') ut.push(t)
  }
  return ut
}
// The same, read from the end of the transcript (LOGG_BYTES at most, one read). Anything that fails: none known.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function les_motorfeil($: any): Promise<string[]> {
  try {
    const sti = (await $.session.info()).transcriptPath
    if (typeof sti !== 'string' || sti === '') return []
    const { size } = await $.fs.stat(sti)
    const offset = Math.max(0, size - LOGG_BYTES)
    const tekst = String(await $.fs.read(sti, { offset, length: size - offset }))
    return motorfeil_i_logg(tekst, offset === 0 || String(await $.fs.read(sti, { offset: offset - 1, length: 1 })) === '\n')
  } catch { return [] }
}

// The engine's fields at SessionStart, when they are there and are numbers that can be.
export function motor_felt(e: { source?: string; seconds_since_last_response?: unknown; context_tokens?: unknown; prompt_cache_likely_expired?: unknown }): Felt | undefined {
  const sek = e.seconds_since_last_response, tokens = e.context_tokens
  if ((e.source === 'resume' || e.source === 'fork') && typeof sek === 'number' && Number.isFinite(sek) && sek >= 0 && typeof tokens === 'number' && Number.isFinite(tokens) && tokens > 0)
    return { sek, tokens, utgatt: typeof e.prompt_cache_likely_expired === 'boolean' ? e.prompt_cache_likely_expired : undefined }
  return undefined
}

// The engine's fields first, the transcript second. Both there: they must tell the same count within AVVIK, the engine's against the transcript's
// input and output of the last answer, as the engine counts it (a long answer is no AVVIK), and the later time counts, so the pause is
// never counted longer than it was.
export function velg(mo: Motor | undefined, l: Logg | undefined): Kjent | undefined {
  if (mo && l) {
    if (!naer(mo.tokens, l.tokens + l.ut)) return undefined   // they do not tell the same: not known
    return { t: Math.max(mo.t, l.t), tokens: mo.tokens, ttl_ms: l.ttl_ms ?? TTL_UKJENT, kilde: 'motor', inn: l.tokens }
  }
  if (mo) return { t: mo.t, tokens: mo.tokens, ttl_ms: TTL_UKJENT, kilde: 'motor', inn: mo.tokens }
  if (l) return { t: l.t, tokens: l.tokens, ttl_ms: l.ttl_ms ?? TTL_UKJENT, kilde: 'logg', inn: l.tokens }
  return undefined
}

// What a person sent while a turn worked, as the transcript has it. The engine writes such a message as a row {type:'attachment', attachment:{type:
// 'queued_command', commandMode:'prompt', origin:{kind:'human'}, prompt}} and builds the reminder behind the answer («The user sent a new message while you were
// working:») from its text; a message from another session, a plugin or the coordinator is a row with another origin (kind 'peer' and isMeta, measured in
// 2.1.345's transcripts), and the engine words its reminder otherwise («Another Claude session sent a message …»). Only a row that says it is from the person
// gives a text, and then the whole text, trimmed: a string, or the text blocks of a list joined by a line break (measured: that is how the reminder has it; an
// image is no text). A row with no origin, another origin, another mode, or from a subagent (isSidechain) gives none: not known for certain, so not the person's.
export function ko_fra_rad(rad: unknown): string | undefined {
  if (typeof rad !== 'object' || rad === null) return undefined
  const r = rad as Record<string, unknown>
  const a = r.attachment
  if (r.type !== 'attachment' || r.isSidechain === true || typeof a !== 'object' || a === null) return undefined
  const k = a as Record<string, unknown>
  const o = k.origin
  if (k.type !== 'queued_command' || k.commandMode !== 'prompt' || k.isMeta === true || typeof o !== 'object' || o === null || (o as Record<string, unknown>).kind !== 'human') return undefined
  const p = k.prompt
  const t = typeof p === 'string' ? p : Array.isArray(p)
    ? p.filter((b: { type?: unknown; text?: unknown }) => typeof b === 'object' && b !== null && b.type === 'text' && typeof b.text === 'string').map((b: { text: string }) => b.text).join('\n') : ''
  return t.trim() === '' ? undefined : t.trim()
}
// The texts of those rows of the whole transcript (oppslag.ts reads it as the lookup does); undefined when it cannot be read: then nothing is confirmed.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function les_ko($: any): Promise<Set<string> | undefined> {
  try {
    const sti = (await $.session.info()).transcriptPath
    if (typeof sti !== 'string' || sti === '') return undefined
    const ut = new Set<string>()
    await les_rader($, sti, r => { const t = ko_fra_rad(r); if (t !== undefined) ut.add(t) })
    return ut
  } catch { return undefined }
}
