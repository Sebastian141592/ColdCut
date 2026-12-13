#!/usr/bin/env python3
"""Searches the part of a session's log that was cut away (dfo-coldcut) and prints the best matching pieces, at most 4 000 tokens.

Usage: python3 oppslag.py <session log> <words ...>
Reads the one file it is given, and only a session log: a .jsonl file under <config>/projects/, where <config> is CLAUDE_CONFIG_DIR or ~/.claude.
Stores nothing, sends nothing.
"""
import json
import math
import os
import stat
import sys

MAKS_TEGN = 14000   # 4 000 tokens of 3.5 characters
BIT = 1200
RESULTAT = "result of "   # the label of a tool answer: «result of <tool> <command or path>»; it is searched with the answer
EGET_HODE = "[dfo-coldcut "
GAMMELT_HODE = "[dfo-kaldkutt "   # the head before the names changed


def merke(b):
    """What a call was about, short: its file, path, command or pattern."""
    inn = b.get("input") if isinstance(b.get("input"), dict) else {}
    hva = next((inn[k] for k in ("file_path", "notebook_path", "path", "command", "pattern", "url") if isinstance(inn.get(k), str)), "")
    return f"result of {b.get('name')} {hva[:200]}".strip().replace("\n", " ")


VERKTOY = "mcp__dfo-coldcut__oppslag"   # 0.5.6: the lookup as the mod's own tool (hooks/oppslag.ts)


def nokkel(x):
    """A dict key from an id in a log. An id that cannot be a key (a list or an object) is never the id of another row, as in hooks/oppslag.ts, where such an id is a Map key by identity."""
    try:
        hash(x)
    except TypeError:
        return object()
    return x


def eget_oppslag(b):
    """the mod's own lookup only, as plan.ts kommando() writes it: Bash, `python3 '<root>/oppslag.py' '<log>' <words>`. Any other call that
    names oppslag.py (a Read or an Edit of such a file, say) is searched like the rest. (0.5.6): and a call of the lookup tool."""
    if b.get("name") == VERKTOY:
        return True
    inn = b.get("input") if isinstance(b.get("input"), dict) else {}
    k = inn.get("command")
    return b.get("name") == "Bash" and isinstance(k, str) and k.startswith("python3 ") and "/oppslag.py' '" in k


def tekster(rad, egne, kall):
    """(what, text) of a row of the conversation; the engine's own rows, the mod's heads and earlier lookups are left out."""
    if isinstance(rad, dict) and rad.get("type") == "attachment" and isinstance(rad.get("attachment"), dict) and rad["attachment"].get("type") == "queued_command":
        p = rad["attachment"].get("prompt")      # sent while a turn worked: a row of the log, not of the conversation
        for x in [{"text": p}] if isinstance(p, str) else p if isinstance(p, list) else []:
            if isinstance(x, dict) and isinstance(x.get("text"), str):
                yield "user", x["text"]
        return
    if not isinstance(rad, dict) or rad.get("type") not in ("user", "assistant") or rad.get("isMeta") or not isinstance(rad.get("message"), dict):
        return
    c = rad["message"].get("content")
    for b in [{"type": "text", "text": c}] if isinstance(c, str) else c if isinstance(c, list) else []:
        if not isinstance(b, dict):
            continue
        if b.get("type") == "text" and isinstance(b.get("text"), str):
            if not b["text"].startswith((EGET_HODE, GAMMELT_HODE, "<local-command-", "<command-name>/compact")):
                yield rad["type"], b["text"]
        elif b.get("type") == "tool_use":
            t = json.dumps(b.get("input"), ensure_ascii=False)
            kall[nokkel(b.get("id"))] = merke(b)
            if eget_oppslag(b):
                egne.add(nokkel(b.get("id")))
            else:
                yield f"call {b.get('name')}", t
        elif b.get("type") == "tool_result" and nokkel(b.get("tool_use_id")) not in egne:
            r = b.get("content")
            for x in [{"text": r}] if isinstance(r, str) else r if isinstance(r, list) else []:
                if isinstance(x, dict) and isinstance(x.get("text"), str):
                    yield kall.get(nokkel(b.get("tool_use_id")), "result"), x["text"]


def biter(tekst):
    """Pieces of about BIT characters, at line breaks; a longer line is split with an overlap, so no word is lost in a seam."""
    ut = ""
    for linje in tekst.splitlines(keepends=True):
        deler = [linje] if len(linje) <= BIT else [linje[i:i + BIT] for i in range(0, len(linje), BIT - 100)]
        for d in deler:
            if ut and len(ut) + len(d) > BIT:
                yield ut
                ut = ""
            ut += d
    if ut:
        yield ut


def tillatt(sti):
    """ 4b: None when the file is a session log, a .jsonl file under <config>/projects/ (CLAUDE_CONFIG_DIR, else ~/.claude); else why not.
    Both are taken with their links resolved, so `..` or a link out of the folder is refused too."""
    konfig = os.path.expanduser(os.environ.get("CLAUDE_CONFIG_DIR") or os.path.join("~", ".claude"))
    rot = os.path.normcase(os.path.realpath(os.path.join(konfig, "projects")))
    fil = os.path.normcase(os.path.realpath(sti))
    try:
        under = fil != rot and os.path.commonpath([rot, fil]) == rot
    except ValueError:      # another drive on Windows
        under = False
    if under and fil.endswith(".jsonl"):
        return None
    return "Reads only a session log: a .jsonl file under the projects folder of Claude Code's config (CLAUDE_CONFIG_DIR or ~/.claude)."


_MANGLER = object()   # a row with no parentUuid


def utelatt(rader):
    """The uuids of the rows of a branch the person went back from, the same as hooks/oppslag.ts. The rows are a tree (uuid, parentUuid); a session that is rewound
    keeps the branch it left in the same log. The line the session stands on runs from its newest row of the conversation back through parentUuid, and over a
    compaction (a compact_boundary has parentUuid null) through logicalParentUuid. A row is left out when it is in a branch off that line: a prompt (not an answer to a
    call) whose parent is on the line, and every row under it. The answers to calls made together hang beside the line and are no branch. No newest row, a row of the line
    with no parentUuid, a parent that is not in the log, a compaction with no logical parent, or a cycle: the line is not known, and nothing is left out."""
    noder, siste = {}, None
    for r in rader:
        if not isinstance(r, dict) or not isinstance(r.get("uuid"), str) or r.get("type") not in ("user", "assistant", "attachment", "system"):
            continue
        p = r.get("parentUuid", _MANGLER)
        m = r["message"].get("content") if isinstance(r.get("message"), dict) else None
        ledetekst = r["type"] == "user" and not r.get("isMeta") and (isinstance(m, str) or (isinstance(m, list) and not any(isinstance(b, dict) and b.get("type") == "tool_result" for b in m)))
        noder[r["uuid"]] = (p if isinstance(p, str) or p is None else _MANGLER, r["logicalParentUuid"] if isinstance(r.get("logicalParentUuid"), str) else None,
                            r.get("subtype") == "compact_boundary", ledetekst, r.get("isSidechain") is True)
        if r.get("isSidechain") is not True:
            siste = r["uuid"]
    linje, id_ = set(), siste
    while True:
        n = noder.get(id_) if id_ is not None else None
        if n is None or id_ in linje:
            return set()
        linje.add(id_)
        p = n[1] if n[2] and n[1] is not None else n[0]
        if p is _MANGLER:
            return set()
        if p is None:
            break
        id_ = p
    barn = {}
    for k, n in noder.items():
        for p in (n[0], n[1]):
            if isinstance(p, str):
                barn.setdefault(p, []).append(k)
    rest = [k for k, n in noder.items() if k not in linje and not n[4] and n[3] and isinstance(n[0], str) and n[0] in linje]
    ut = set()
    while rest:
        k = rest.pop()
        if k in ut or k in linje:
            continue
        ut.add(k)
        rest.extend(barn.get(k, []))
    return ut


def hode_av(rad):
    """the text of the mod's own head in a row (tekster leaves it out of what is searched)"""
    if not isinstance(rad, dict) or rad.get("type") not in ("user", "assistant") or not isinstance(rad.get("message"), dict):
        return
    c = rad["message"].get("content")
    for b in [{"type": "text", "text": c}] if isinstance(c, str) else c if isinstance(c, list) else []:
        if isinstance(b, dict) and b.get("type") == "text" and isinstance(b.get("text"), str) and b["text"].startswith((EGET_HODE, GAMMELT_HODE)):
            yield b["text"]


def apne(sti):
    """The log, opened only when it is a regular file: a FIFO or a device is never waited for or read."""
    fd = os.open(sti, os.O_RDONLY | getattr(os, "O_NONBLOCK", 0))
    try:
        if not stat.S_ISREG(os.fstat(fd).st_mode):
            raise OSError("not a regular file")
        return os.fdopen(fd, encoding="utf-8", errors="replace")
    except BaseException:
        os.close(fd)
        raise


def finn(sti, ordene):
    rader = []
    with apne(sti) as f:
        for linje in f:
            try:
                rader.append(json.loads(linje))
            except (ValueError, RecursionError):      # a line that is not JSON, or nested too deep to read, is passed over
                pass
    ut = utelatt(rader)
    if ut:
        rader = [r for r in rader if not (isinstance(r, dict) and isinstance(r.get("uuid"), str) and r["uuid"] in ut)]
    grenser = [i for i, r in enumerate(rader) if isinstance(r, dict) and r.get("subtype") == "compact_boundary"]
    egne, kall, alle, sett = set(), {}, [], set()
    for r in rader[:grenser[-1]] if grenser else rader:
        try:
            ts = list(tekster(r, egne, kall))
        except RecursionError:     # a row that cannot be handled is passed over alone, the rest is searched
            continue
        for hva, t in ts:
            for b in biter(t):
                if b.strip() and b.strip() not in sett:
                    sett.add(b.strip())
                    alle.append((hva, b.strip(), (hva + "\n" + b if hva.startswith(RESULTAT) else b).lower()))
    # What Claude can see of the log, as far as the log says: the pieces of the rows after the last compaction (the tail the cut kept stands there again) and the mod's head there.
    # Of two pieces as good as each other, the one that is not seen is given first.
    synlig, hode = set(), ""
    for r in rader[grenser[-1] + 1:] if grenser else []:
        hode += "".join(h + "\n" for h in hode_av(r))
        try:
            for _, t in list(tekster(r, egne, kall)):
                synlig.update(b.strip() for b in biter(t) if b.strip())
        except RecursionError:
            pass
    ordene = sorted({o.lower() for o in ordene})
    vekt = {o: math.log(1 + len(alle) / (1 + sum(o in b for _, _, b in alle))) for o in ordene}
    poeng = [(sum(vekt[o] for o in ordene if o in b), 0 if (alle[i][1] in synlig or alle[i][1] in hode) else 1, i) for i, (_, _, b) in enumerate(alle)]
    ut, n = [], 0
    for p, _, i in sorted(poeng, reverse=True):
        if p <= 0:
            break
        t = f"--- {alle[i][0]} (piece {i + 1} of {len(alle)})\n{alle[i][1]}\n"
        if n + len(t) > MAKS_TEGN - 1:
            break
        ut.append(t)
        n += len(t)
    return "".join(ut) or "No matches. Try other words (a name, a path, a number).\n"


def main(arg):
    if arg and arg[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    ordene = " ".join(arg[1:]).split()
    if not ordene:
        print(__doc__, file=sys.stderr)
        return 2
    nei = tillatt(arg[0])
    if nei:
        print(nei, file=sys.stderr)
        return 2
    try:
        sys.stdout.buffer.write(finn(arg[0], ordene).encode("utf-8", "replace"))      # a lone surrogate in the log is written as ?, not an error
        sys.stdout.buffer.flush()
    except OSError as e:
        print(f"Cannot read the log: {e.strerror or e}", file=sys.stderr)
        return 2
    except Exception as e:      # whatever else is in the log: a short message, not a traceback
        print(f"Cannot search the log: {type(e).__name__}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
