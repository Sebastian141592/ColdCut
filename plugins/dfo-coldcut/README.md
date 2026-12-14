# ColdCut

When a session has sat idle and its cache has expired, ColdCut shortens the conversation before the next message, so it costs less to continue. Runs on your machine without a model call, and cut parts can be looked up again.

## Install

Needs Claude Code 2.1.330 or newer (`claude --version`; `claude update` if it is older). Run in a terminal:

```
claude plugin marketplace add Sebastian141592/ColdCut
claude plugin install dfo-coldcut@dfo-plugins --config modus=kutt
```

Without `--config modus=kutt`, ColdCut only **measures**: `modus` is `skygge` (shadow), so it never cuts.

Restart Claude Code.

## What it does

Claude Code sends the whole conversation with every message and keeps it in a prompt cache. If you leave a long session alone for a while, the cache expires, and your next message writes the whole conversation to the cache again, at full price. ColdCut uses that moment to shorten the conversation first:

- **When it cuts.** A session has sat idle, its cache expired some minutes ago (`slakk`, 5 by default), and its context is large (at least `kald_min`, 160 000 tokens by default). ColdCut then cuts before your next message, at most once per quiet period.
- **What it keeps.** A short **head** (part of what was asked and answered before, the files used and what you refused) and the newest messages (the **tail**) word for word. Long questions and answers keep their start and their end, with a mark where the middle was left out. Older turns that do not fit in the head are left out, and the head says which and how many, where they are missing.
- **How Claude finds the rest.** The rest stays in the session's transcript file, and the shortened conversation tells Claude to search it with the plugin's own tool, `mcp__dfo-coldcut__oppslag`: it gives back the best matching pieces of the part cut away. ColdCut cuts only when Claude can call that tool.
- **No network, no model call.** To shorten a conversation, ColdCut asks Claude Code to compact it. It makes no network calls and no model call of its own.
- **When in doubt, it does not cut.** It cuts only when it is sure of what it needs. Otherwise the conversation stays as it is.
- **An optional warm cut** (`varm`, off by default) shortens a session that grows large while you use it, at the end of a turn.
- **One dim line** on screen says when a cut was made. It is not sent to the model.

## When it helps, and when it does not

**It helps** when you leave long sessions idle and come back to them. **It does not help** with short sessions (by default no cold cut is made below 160 000 tokens of context), with sessions you work in without a pause (the cache never expires; only the optional warm cut applies), or while a subagent or background task is running (it waits; a background job holds a cut back for up to an hour, counted from when ColdCut first saw it, and with `jobbkutt` at `paa` the warm cut does not wait for a job Claude can see).

## Options

Set an option later like this (`claude plugin configure dfo-coldcut@dfo-plugins` alone lists the options and shows which are unset):

```
echo '{"modus":"kutt"}' | claude plugin configure dfo-coldcut@dfo-plugins --values-stdin
```

Restart Claude Code for a change to apply.

| Option | What it does | Default |
|---|---|---|
| `modus` | `skygge` only measures what it would have cut · `kutt` cuts · `av` does nothing | `skygge` |
| `varm` | The warm cut: `av` off · `skygge` measure only · `kutt` cut. Needs `modus` at `skygge` or `kutt` | `av` |

**Numbers are a trap:** `--values-stdin` takes a number only as text (`{"slakk":"3"}`), but if you edit the settings file by hand, write a real number there (`"slakk": 3`), or ColdCut does not load.

### Advanced options

| Option | What it does | Values | Default |
|---|---|---|---|
| `varm_min` | Context size for a warm cut, in tokens | 100 000 to 2 000 000 | 175 000 |
| `slakk` | Minutes after the cache expires | 1 to 10 | 5 |
| `hale` | Most tokens kept of the newest messages | 10 000 to 40 000 | 25 000 |
| `hode` | Most tokens kept in the head | 3 000 to 12 000 | 12 000 |
| `kald_min` | Context size for a cold cut, in tokens | 100 000 to 160 000 | 160 000 |
| `stubber` | `paa`: large old tool results in the tail become stubs | `paa`, `av` | `av` |
| `jobbkutt` | `paa`: a new background job Claude can see does not stop the warm cut | `paa`, `av` | `av` |

A number outside its range counts as the default. Each option in full is under «Options in full» below. To keep a project uncut, put an empty file named `.dfo-coldcut-av` in its folder.

## Update

```
claude plugin marketplace update dfo-plugins
claude plugin update dfo-coldcut@dfo-plugins
```

Restart Claude Code to apply the update. Your options and your data folder are kept. If an update does not change the version, run the first command and try again. Claude Code keeps the files of every earlier version in its plugin cache, marked as orphaned, until it clears them.

## Uninstall

```
claude plugin uninstall dfo-coldcut@dfo-plugins
claude plugin marketplace remove dfo-plugins
```

The first command removes the plugin's options and its data folder with the ledger (unless you add `--keep-data`). The second removes the marketplace. What stays on your machine afterwards:
- Claude Code's own log of the lookup tool, in `mcp-logs-dfo-coldcut/` in Claude Code's cache (on macOS `~/Library/Caches/claude-cli-nodejs/<project path>/`). It names the project's path and the session id, not what the tool found. Delete it yourself if you want it gone.
- Claude Code's copy of the plugin's files in its plugin cache, marked as orphaned: code and docs only, nothing of yours.
- Any `.dfo-coldcut-av` files you made.
- The transcripts, with what a cut left out. They are Claude Code's.

## Privacy in short

- ColdCut runs only on your machine. It makes no network calls and sends nothing anywhere.
- It writes only a ledger: numbers, fixed words and two session ids, never message text, file names or paths. It lies in `~/.claude/plugins/data/dfo-coldcut-dfo-plugins/regnskap/`.
- It never writes to your projects or to the session's transcript. What a cut leaves out stays in the transcript.
- ColdCut never empties the ledger. To delete it, move the `regnskap` folder to the trash.
- The rest is under «Data and privacy in full» below.

## Limits in short

- Whether a shorter conversation changes the quality of Claude's answers is **not measured**. How much it saves is not measured in real use, and nothing is promised.
- Only macOS has been tried. Linux and Windows have not, so nothing is promised for them.

## Details

Everything else, grouped by topic. More detail (the rules, the ledger rows, the numbers in the code): [docs/TECHNICAL.md](docs/TECHNICAL.md).

<details><summary>How a cut is made</summary>

**Head and tail.** A cut keeps a short **head** (part of what was asked and answered before) and the newest messages (the **tail**) word for word. With `stubber` at `paa`, large tool results in the tail's older turns are kept as stubs: their start, their end and the way back. The rest stays in the session's transcript, and the lookup tool finds it (see «The lookup tool»). It does this only when it is sure of what it needs, and at most once per quiet period.

**The tail is built again.** The tail keeps no handle on Claude's own messages: each is built again as one message, with its tool calls, and their results as one message right after it (a part with thinking alone is left out). So when the session is read from its file again (`--resume`, a restart), Claude Code does not bring the same message from before the cut back a second time. Claude Code marks a message built this way as `<synthetic>` and sends it to the model like any other, but does not read the session's model or the time of the last answer from it, so until the next answer after a cut a resumed session may not get its model back (read in Claude Code 2.1.335's code, not measured in a session).

If a cut session is resumed in the terminal without `--model` before Claude has answered again, Claude Code starts it on its default model, not the session's: the model is read from Claude's last real message, and the tail's messages are built again. The desktop app passes the session's model when it starts Claude Code, so it is not affected there (measured in 2.1.335).

**An interrupted turn.** No cut is made while Claude's last message has tool calls with no answer after them (an interrupted turn): it would lose its thinking. The cut waits until a turn has ended.

**Error messages.** Only error messages are left out of the tail, so they do not become Claude's own words: one Claude Code never sent to the model (since 0.5.10; since 0.5.12 also where the conversation as Claude Code sends it has no text of Claude's at all), and Claude Code's other error messages, for instance the one when the usage limit is reached or the API is overloaded. Claude Code marks each of those in the session's transcript (`isApiErrorMessage`). The plugin reads that mark only when the tail holds a text the conversation as sent does not have, and leaves such a message out only where the conversation as sent does not have its text, so a text of Claude's own is never taken out. Before 0.5.13, such a message in the tail stopped the cut (`form_ukjent`), or, where the conversation as sent had no text of Claude's at all, stood in the tail as Claude's words.

**When nothing is cut.** When the tail holds any other text of Claude's that Claude Code did not send in that form, or the conversation as sent cannot be read, nothing is cut: no text is ever taken out of the tail. When a call to Claude Code fails as the plugin starts, it stays off for that session, and its `lastet` line in the ledger says `av` (since 0.5.13). In `skygge` it never changes what Claude sees, also not a `/compact` you start.

**What was tried.** In runs with Claude Code (made-up sessions; 2026-12-10: two runs with the plugin, three situations), no cut took apart a turn that had stopped in a tool call: when such a session is resumed, Claude Code closes the turn itself first; in a running session, nothing was cut after a turn was stopped in a Bash call, and the warm cut came after the next turn that ended. No request failed, and the questions put after the cut were answered right (three situations: this is not a measure of the quality of answers). Details in `docs/TECHNICAL.md`.

</details>

<details><summary>The lookup tool</summary>

**What it searches.** The rest of the conversation stays in the session's transcript file, and the shortened conversation tells Claude to search it with the plugin's own tool, `mcp__dfo-coldcut__oppslag`: Claude gives it the words it is looking for, and it gives back the best matching pieces of the part cut away, at most 14 000 characters. The tool only reads, a row at a time, keeping each distinct piece once, not the rows, and only this session's own transcript, the file Claude Code names for it, never one from the call, and not the rows of a branch you went back from (in a session branched from another with `--fork-session`, also the earlier session's transcript, up to the branch point, but only where Claude Code writes the link between the two sessions, `forkedFrom`: Claude Code 2.1.345 does not, so there only the branched session's own transcript is searched).

**No Bash, no Python.** It runs inside Claude Code, without Bash or Python, so it needs no permission and also works where Bash is not allowed or Python is missing. The plugin answers it before Claude Code's permission check, but a deny rule takes it out of Claude's tool list all the same, so a session where it is denied is not cut; to turn it off, set the mode to `skygge` or `av`. A subagent cannot use it: only the main conversation is ever cut.

**What it costs.** It is in the tool list only in `kutt`, where its name, description and schema (480 characters), with the line Claude Code adds to the system text for a plugin's tools (84 characters), cost each request about 161 tokens (mostly read from the cache).

**ColdCut cuts only when Claude can call that tool.** When a permission rule denies it, or Claude Code's answer about it is not known, the session is not cut (since 0.5.9). It does not cut either when the tool could not be registered at all (since 0.5.12; before, the head then named the Bash line of 0.5.5, under «Permission rules», which needs `python3` and a Bash permission). `oppslag.py` and its Bash line stay as an extra way back: heads from 0.5.5 and before name it, and you can run it yourself. ColdCut itself never runs Python.

</details>

<details><summary>What the head tells Claude</summary>

**Its instructions.** The head is sent as a message in your name. It says that it holds only part of what came before and that each place it shortened or left out is marked; that what an answer said (done, not done, failed, not verified, waiting for you) stands as it was said; not to repeat an action with effects outside the conversation (a deploy, a push, a message sent) only because it is no longer visible, but to check its state or ask; and that your rules, approvals and refusals still hold in the part left out, so Claude should search the log before such an action and say so when it cannot find something.

**The files used before the cut.** The head lists them in a block marked as data, not instructions. It takes only paths of tool calls that succeeded and that look like paths (absolute, one line, at most 300 characters), and a result Snip (dfo-snip) saved only in the form it writes it (Snip is no longer distributed). It takes no path that holds a format character (Unicode's category Cf, among them the tag characters U+E0000 to U+E007F and the soft hyphen) or one of the characters that show nothing (listed under «Hidden characters»), bar one emoji selector (U+FE0E or U+FE0F) right after a pictographic character; a path with a joiner (U+200C or U+200D) was not listed in 0.5.15 and 0.5.16 either, and still is not. When paths are left out for that, the list ends with one line that says how many, never which. Before 0.5.5, text in a tool result that imitated the cut line of Snip (dfo-snip), or a made-up path, could get into the head, which is sent in your name.

**What you refused.** The head also lists what you refused in the permission dialog in the part cut away (the tool, the command or file, and what you wrote), the newest 10 at most, as data; before 0.5.5 a refusal was not in the head at all.

**Notes said while working.** A turn's answer in the head is preceded by what Claude said between tool calls in that turn when it names a decision, a cause or a finding (at most 200 characters a turn from 0.5.7, 400 in 0.5.6, marked as said while working; from 0.5.7 not a sentence that is unsure, and never so that the head gets longer than 0.5.5's); before 0.5.6, only the last text of a turn was kept.

**Its fixed text.** The head's fixed text is shorter than 0.5.5's, with the same instructions and the same turns kept: 337 characters in 0.5.6, 278 from 0.5.7, which says again that the log holds also files changed, moved or deleted since.

**Claude's text is marked as data.** What Claude said, its notes while working and its answers, stands in the head under one line that marks it as data, not instructions, as the files and the refusals are: the head is sent in your name, and text Claude quoted from a web page or a tool result should not read as yours. A line of Claude's text that could pass for a line of the head (a heading, a quote, a tag, a code fence, the head's own first line, or one with the marking's own words, such as `not instructions`) gets a backslash in front, as markdown escapes it, also behind invisible characters, after other line breaks and in full width, and the line says that such a backslash was added by Coldcut; your own messages stay as they were. The check goes on characters: it catches the usual forms, not all (look-alike characters, for one, get no backslash). The line is 153 characters, about 44 tokens, on every head, and each backslash is one character more; the head keeps the same turns and notes as before, but is never longer than its room: where the backslashes would make it so, the oldest turns are left out, whole and with their notes. Except when only the first message and the newest turn (or only the first message) are left, so nothing more can go: then their backslashes may make it a few hundred characters longer, at most about 800 characters. A sentence of the notes also ends at a full-width `？`, `！` or `。` followed by a space.

**Heads written by earlier versions.** From 0.5.6 the head names the tool; before, the lookup line showed your home folder, the project's path and the session id. Heads written by 0.5.5 and before name the lookup as a Bash command (see «Permission rules»).

</details>

<details><summary>The head in special cases: a second cut and Claude Code's summary</summary>

ColdCut changes the head in three cases (since 0.5.15; tried in the stub of the API and with Claude Code 2.1.335, not with a real model: whether Claude uses it is not measured). The third, jobs listed as running, is under «Background jobs».
- **A session cut a second time keeps one head.** If you sent a message while the work on the first head's turn went on, 0.5.14 and before put it behind the first message before the head was read, so the old head was not recognised and ended up inside the first message: the rules twice, the old turns, the files and most of the first message lost. The old head is read first, and your message stands in the last old turn (or as a turn of its own), once, with its mark.
- **Claude Code's own summary is kept without its closing text.** When the first message is the summary Claude Code writes at `/compact`, the text it ends with (434 characters and the path of the session's log: the way to the transcript with the session id, and an order to go on without asking) is left out, so more of the summary fits. Only that exact text, and only when the message starts with Claude Code's own first sentence; a text that differs stays as it is. The lookup tool still reads the session's log, so what stood before the summary can be found.

</details>

<details><summary>Background jobs</summary>

- **Jobs listed as running.** If Claude Code listed background jobs at the end of the last turn, the head has a block marked as data, `## Listed as running at the end of the last turn`: each job's id, type, its status word when it is not `running` (the word is Claude Code's own, normally `pending`, but another, such as `killed`, can stand there; only a word of the letters a to z, `_` and `-` is shown; the type is shown trimmed and in lower case, as ColdCut's rule reads it, and only when it is then such a word of at most 16 characters), and a description of at most 100 characters, 8 at most and then `and N more`. A cut is made only when every job on the list has stood on it for at least an hour, counted from when ColdCut first saw the job, not from the job's own start. So the list is the one of the last turn's end: a job that began shortly before that turn can be on it after a long pause, and a job that ended in the pause still is: each may have ended since, and the block says so. The command is never in it, and when Claude Code gives the command as the description (it does when Claude gave none), or the description is only the start of the command, the line has no description. The list is Claude Code's own, kept in memory until the next turn or the end of the process; nothing of it goes into ColdCut's ledger. It stands in the session's log as the rest of the head does.
- **Going back to 0.5.14.** A head of 0.5.15 without this block is the head 0.5.14 writes, and 0.5.14 reads it as before. With the block, the head line has a field `B`; 0.5.14 does not read a head with the block: it takes it for a plain first message, as it does any head it does not know, so the next cut of that session holds the old head inside the first message.

**Warm cut while a job runs (`jobbkutt`).** With `jobbkutt` at `av`, the default, any job ColdCut first saw less than an hour before stops the warm cut, as until 0.5.16. With `jobbkutt` at `paa` (since 0.5.16; tried in the stub of the API and with Claude Code 2.1.335, not with a real model), a fresh job no longer stops the warm cut when Claude can see what it is: a `shell` or `monitor` job that the head lists with a description, or whose ID stands in a tool result of the tail the cut keeps (as a rule, the answer that started it). A subagent or a workflow still stops it, since Claude waits for what it brings back, and the cold cut is unchanged. When the warm cut is stopped on account of the jobs, the `varm_stoppet` row in the ledger says why in the field `hinder`, one of these words:

| `hinder` | The warm cut is stopped when |
|---|---|
| `liste` | the list of jobs is not known |
| `ukjent` | a fresh job is listed that ColdCut has no line for (no ID, say), or its ID is listed twice in different ways |
| `type` | a fresh job is of another type than `shell` or `monitor`, such as a subagent or a workflow |
| `mange` | more than 8 jobs are listed and one of them is fresh: the head lists 8 at most, so the fresh one may be missing |
| `ubeskrevet` | a fresh job has no description in the head (one with at least one letter or digit), and its ID is in no tool result of the tail the cut keeps (a result that is an error does not count, nor an ID of fewer than 6 characters) |
| `alder` | `jobbkutt` is `av` and a job is fresh: the rule before 0.5.16 (not written to the ledger, since the field is written only under `jobbkutt`) |

A job started without a description lets a warm cut through only while its start (the answer with its ID) is in the tail the cut keeps: as a rule the first warm cut after the start goes through, and later warm cuts stop until the job has stood on the list for at least an hour, counted from when ColdCut first saw it.

The rows of a warm cut (`kuttet`, `avvist`, `sluppet`, `ville_varmkuttet`) then have a field `jobber`, the number of fresh jobs. Both fields are numbers and fixed words, never an ID or a description. With `jobbkutt` at `av`, the default, ColdCut cuts as 0.5.15 does, and its ledger has neither field. Whether a warm cut made while such a job runs changes Claude's answers is not measured for answer quality: what is cut and kept is measured, not how Claude answers after it. The head never shows the command, so with `jobbkutt` at `paa` Claude may need the lookup tool to find a port or a path that only the job's start holds (its command, or the answer to it), an assumption that is not measured. A project's `.claude/settings.json` can set environment variables for Claude Code, so a project can turn `jobbkutt` on for its own sessions with `DFO_COLDCUT_JOBBKUTT=paa` (assumed from how Claude Code reads the file, not tried).

</details>

<details><summary>Hidden characters</summary>

**What is cleaned.** In every line ColdCut makes one line of (the lines of the jobs, the refusals and the notes in the head), the characters that show nothing are left out. Line breaks, control characters and the characters U+200B to U+200F, U+2028 to U+202E, U+2060 to U+2069 and U+FEFF become a space, as in 0.5.15. All other format characters (Unicode's category Cf, among them the soft hyphen U+00AD, U+061C and the tag characters U+E0000 to U+E007F) and the characters that show nothing U+034F, U+115F, U+1160, U+17B4, U+17B5, U+180B to U+180F, U+2800, U+3164, U+FFA0, U+FE00 to U+FE0F, U+E0100 to U+E01EF and U+FFF9 to U+FFFC are taken out as nothing (since 0.5.16), so a word they stand in stays one word. Accents and other combining marks stay. A path or a command (what a refused call was given: its `command`, `file_path`, `notebook_path`, `path` or `url`; and what the line for a repeated result names: its path, command, pattern or address) is the exception from 0.5.16: it stands as in 0.5.15, byte for byte, so Claude sees the path the call had. That holds for those fields only. A path that stands inside a text, such as inside what you wrote in a refusal or inside a job's description, is not one of them and is cleaned like the rest of that text.

**Where text of the conversation can stand in the head** (0.5.17): in your messages, in Claude's answers and notes, in the lines for what you refused (the tool, the command, path or address of the call, and what you wrote), in the lines of the jobs listed, and in the list of files (checked by form, see the first rule below). Nothing of a tool result stands there, other than what an answer or a note repeats of it. Of these, your messages, Claude's answers and the command, path or address of a refusal show the tag characters and the supplement selectors as `\u{XXXX}` (since 0.5.17); what Claude said between tool calls (the notes), what you wrote in a refusal, the tool's name and the lines of the jobs have such characters taken out, as before. Every other character that shows nothing stands as typed in your messages and in Claude's answers, and the variation selectors U+FE00 to U+FE0F stand as typed in a refusal's command, path or address too; a run of such characters can carry a coded text, so a text can still reach the head that way (see «Known remainders in 0.5.17» below).

**Three rules for hidden characters in the head** (0.5.17; tried in the stub of the API with Claude Code 2.1.345, not with a real model):
- **The list of files leaves out a path that holds hidden characters.** A file name can hold characters that show nothing, among them the tag characters, which can spell out a text. Until 0.5.16 such a path in a call that succeeded could stand in the head's list of files, and the head is sent in your name (the published 0.5.9 has the same hole). A path with a format character (Unicode's category Cf) or with one of the characters that show nothing named above is not listed, and neither is such a path from an earlier head. One exception: exactly one variation selector (U+FE0E or U+FE0F) right after an emoji or another pictographic character is kept, so a folder named `notes❤️` is still listed. Any other variation selector, two in a row, and one after a letter or a digit are not. The file is still in the transcript, and the lookup finds it. When a path is left out for this, the list ends with one line, such as `(2 paths with hidden or unsafe characters left out)`: only the number, never the path. A path with a line break, a control character or a backtick is left out and counted in the same way. The number goes on from the head of an earlier cut, so a path met again after a cut is counted again.
- **The tag characters in what you and Claude wrote are shown.** The tag characters (U+E0000 to U+E007F) and the variation selector supplement (U+E0100 to U+E01EF) show nothing, but a text can be written in them that only a model reads. In your messages, in Claude's answers, and in the command, path or address of a refused call (also in a refusal an earlier head holds) the head shows each of them as `\u{XXXX}` with capital hex digits, so they no longer show nothing; the cut of such a line at 80 characters counts the visible text. A hidden character in front of a mark that gets a backslash (see «Claude's text is marked as data» under «What the head tells Claude») still gets it. The other characters that show nothing are not shown: the joiners U+200C and U+200D, the bidi controls, the soft hyphen, the variation selectors U+FE00 to U+FE0F and the rest stay in running text, and a run of them can carry a coded text (see «Known remainders in 0.5.17» below). A head an earlier version wrote with such a character in it is read as before, and the next head shows it.
- **The input of a refusal with none of the five fields is cleaned.** A refused call that has no `command`, `file_path`, `notebook_path`, `path` or `url` is shown in the head as its input in JSON, which is neither a path nor a command, so the characters that show nothing (U+FE0F among them) are taken out of that JSON (since 0.5.17), as of any other line (the cleaning of 0.5.16). A refusal that has one of the five fields is shown as before.

</details>

<details><summary>Known remainders in 0.5.17</summary>

**Known remainders in 0.5.17** (not closed; no code was changed for them). Other characters that show nothing can carry a coded text: in your messages and in Claude's answers every character that is not a tag character or a supplement selector stands as typed (the zero-width characters U+200B to U+200D, U+2060 and U+FEFF, the variation selectors U+FE00 to U+FE0F, the soft hyphen, the other format characters and the unused code points below). In the command, path or address of a refusal the variation selectors U+FE00 to U+FE0F, the other format characters and the unused code points stand as typed too, while U+200B to U+200F, U+2028 to U+202E, U+2060 to U+2069 and U+FEFF become a space there. A run of such characters can stand for a text in a code of its own: the sixteen variation selectors U+FE00 to U+FE0F give four bits a character (calculated). Whether a model reads such a text is not measured. The unused code points U+FFF0 to U+FFF8, U+E0080 to U+E00FF and U+E01F0 to U+E0FFF are unassigned and are not in the list of characters that show nothing, so a path with one of them is still listed. U+2065 is unassigned too: it stands as typed in your messages and in Claude's answers, a path with it is not listed, and in a refusal it becomes a space. A code point that is given a meaning later is added to the list.

</details>

<details><summary>Options in full</summary>

Installed as it is, ColdCut only **measures**: `modus` is `skygge` (shadow), so it never cuts. To let it cut, set `modus` to `kutt` (cut), when installing or later (see «Options»). Each option, with its title:

- `modus` (Mode): `skygge` shadow: only measures what it would have cut · `kutt` cut: cuts a cold, large, idle session · `av` off: does nothing. Default `skygge`.
- `varm` (Warm cut): `av` off · `skygge` measure only · `kutt` cut. A second cut, at the end of a turn, for a session that grows large while you use it. Needs `modus` at `skygge` or `kutt`. Default `av`.
- `varm_min` (Warm cut: threshold): tokens, 100 000 to 2 000 000. Default 175 000 (before 0.5.11: 300 000).
- `slakk` (Cold cut: slack): minutes after the cache expires, 1 to 10. Default 5.
- `hale` (Cut: tail): tokens of the newest messages kept word for word, at most, 10 000 to 40 000. Default 25 000 (before 0.5.11: 40 000).
- `hode` (Cut: head): tokens of the head kept, at most, 3 000 to 12 000. Default 12 000.
- `kald_min` (Cold cut: minimum context): tokens the context must reach before a cold cut, 100 000 to 160 000. Default 160 000.
- `stubber` (Cut: stubs): `paa` on: a large tool result in an older turn of the tail keeps its first 2 000 and last 1 000 characters, with the way back, and from 0.5.6 a result with the same tool, the same input and the same text as a later one in the tail becomes a short line that points to the later one, and from 0.5.7 says which, and whether a call between gave another result · `av` off. Default `av`.
- `jobbkutt` (Warm cut: jobs): `paa` on: a background job first seen by ColdCut in the last hour does not stop the warm cut when Claude can see what it is (see «Background jobs») · `av` off: any such job stops the warm cut, as in 0.5.15. Default `av`.

The two smaller defaults of `varm_min` and `hale` came in 0.5.11. The ranges are the same, so the old numbers can still be set, and with them a cut is the same as before.

A number outside its range counts as the default. A smaller tail or head saves more and keeps less of the conversation word for word. `hale` and `hode` are upper bounds: ColdCut estimates tokens from characters and errs on the safe side, so a cut usually keeps fewer tokens than the number says. Keep a project from ever being cut by putting an empty file named `.dfo-coldcut-av` in its folder.

Numbers must be written as text when you set them with `--values-stdin`: `echo '{"slakk":"3"}' | claude plugin configure dfo-coldcut@dfo-plugins --values-stdin` works, and `{"slakk":3}` is refused. This holds for `varm_min`, `slakk`, `hale`, `hode` and `kald_min`. If you edit the settings file by hand instead, write numbers as numbers (`"slakk": 3`, not `"slakk": "3"`): with a number written as text ColdCut does not load, and the error shows only in Claude Code's debug log (seen with Claude Code 2.1.345).

</details>

<details><summary>Data and privacy in full</summary>

ColdCut runs only on your machine. **It makes no network calls and sends nothing anywhere:** the code has no network calls, starts no other programs and loads no code at run time. It makes no model call of its own to cut a conversation. Everything Claude sees after a cut, Claude Code sends to the model as it sends the rest of the conversation.

**What it reads**
- The conversation as Claude Code gives it to plugins (messages, token counts and the reason a turn ended), to decide when and where to cut.
- The end of the session's transcript: at the start of a session, at a resume or a clear, and when a plan is in doubt, ColdCut reads its last 256 KiB, and up to 4 MiB if that does not settle it, for the time of the last turn and for the messages Claude Code itself wrote as errors. It does so in `skygge` too. When a message you sent while Claude was working is among what a cut would keep, ColdCut reads the whole transcript once, in pieces, to see that the transcript has a row of that message from you (see the limits). It keeps no text from it but what it compares, and writes nothing to it.
- In `kutt` mode, when Claude calls the lookup tool `mcp__dfo-coldcut__oppslag`: the transcript of the session itself, and of the earlier sessions it was resumed or forked from (a forked one only where Claude Code writes `forkedFrom`; Claude Code 2.1.345 does not). The lookup takes no path from Claude. It refuses subagents and transcripts that are not there, and it skips lines it cannot read.
- Whether a file named `.dfo-coldcut-av` is in the project folder or above it.
- Its options, and the environment variables `DFO_COLDCUT`, `DFO_COLDCUT_SLAKK`, `DFO_COLDCUT_VARM`, `DFO_COLDCUT_VARM_MIN` and `DFO_COLDCUT_JOBBKUTT` (and the older `DFO_KALDKUTT`, `DFO_VARM` and `DFO_VARM_MIN`). A variable goes before the option with the same name, so whatever sets the environment of Claude Code can change what ColdCut does. ColdCut reads two more variables that Claude Code sets for it: `CLAUDE_PLUGIN_DATA`, its data folder, and `CLAUDE_CODE_HOST_SESSION_ID`, the app's id of the session (used as the name of a folder in the ledger).

**What it writes**
- Only a ledger, in `~/.claude/plugins/data/dfo-coldcut-dfo-plugins/regnskap/` (under your Claude config folder): one small file per Claude Code process. It holds numbers and fixed words (token counts, times, the reason for each decision) and two ids: the app's id of the session, as a folder name, and Claude Code's id of the session. It never holds message text, file names or paths.
- **The ledger is never emptied.** It grows until you delete it, by a small file per process. ColdCut cannot tidy it: the file interface Claude Code gives a plugin can read, write and list files, but has no delete and no rename. So ColdCut neither removes old ledger files nor writes a file by writing a new one and renaming it. A write that fails (a full disk, say) is skipped and the next line is written all the same; whether a failed write can leave a file half written is not measured. How much it grows: in the 39 synthetic runs of 0.4.0 that write a ledger, a run's ledger is 73 to 2 070 bytes, 850 at the median (calculated from those runs, not measured on a real machine; a long session writes more rows than one of those runs). Deleting the `regnskap` folder is safe: no decision of ColdCut reads an earlier process's file (the code reads only its own), so only your own numbers are lost; that a running process then starts a new file is read from the code, not tried in a running session.
- **One dim line after a cut.** ColdCut shows one short line in the session's transcript, such as `Coldcut · trimmed 175.8K → ~17.6K tokens · earlier messages stay in the transcript`. It is not sent to the model.
- ColdCut never writes to your projects or to the session's transcript. To shorten a conversation, it asks Claude Code to compact it, which shows as a `/compact dfo-coldcut:…` row. What a cut leaves out stays in the transcript, which belongs to Claude Code and stays where it is.

**What Claude sees after a cut**
- A short head, sent as a message in your name, with part of what was asked and answered before, the paths of files used before the cut and, when jobs were running, a list of them. What came from the conversation is marked as data, not instructions. After the head come the newest messages, word for word.

**Who can read it**
- Claude Code makes the data folder and sets its permissions, not ColdCut. With Claude Code 2.1.335 on macOS, its folders can be opened only by your user (`700`) and its files read only by your user (`600`). With 2.1.345 the data folder itself, `plugins/data/dfo-coldcut-dfo-plugins`, is `755`, while `regnskap` and the folders under it are `700` and the files `600` (measured on macOS): other users of the machine can see the names in the data folder, but cannot open the folders of the ledger or read its files. ColdCut does not change the permissions. This has not been checked on Linux or Windows, so do not count on it there.
- The folder is in your home folder, so backups such as Time Machine include it.

**Delete it**
- Move the `regnskap` folder to the trash. ColdCut makes a new file the next time it starts.
- To keep a project uncut, put an empty file named `.dfo-coldcut-av` in its folder.

</details>

<details><summary>Permission rules</summary>

- Claude Code answers a plugin's own tool before it checks permissions. ColdCut asks for the verdict on `mcp__dfo-coldcut__oppslag` before it cuts: if a rule denies the tool, or the answer is not known, the session is not cut. It asks again when the tool is called (since 0.5.17), and a deny means nothing is searched. A rule that asks (`ask`) does not make the lookup ask you first, because ColdCut answers before Claude Code would ask. If the verdict cannot be had when the tool is called, the lookup goes on. The lookup reads only the session's own transcript.
- Heads written by 0.5.5 and before name the lookup as a Bash command, `python3 '<plugin folder>/oppslag.py' …`, which Claude Code asks you about before it runs. That script reads any session log under `projects/` in your Claude config folder, from any project, so a rule that allows it without asking lets Claude read the logs of your other projects too. ColdCut does not limit the script to the project: the folder name of a project is chosen by Claude Code and is not documented, and a guess that is wrong would close the way back to what was cut. Do not add that rule unless you have heads from 0.5.5 and before; the lookup tool, which the heads from 0.5.6 name, reads only the session's own transcript.
- **The narrow rule for old heads.** Heads written by 0.5.5 and before name the lookup as a Bash command (`python3 '<plugin folder>/oppslag.py' '<transcript>' <words>`), which still works and which Claude Code asks you about before it runs; for heads from 0.5.5 and before, the narrow rule `Bash(python3 '<plugin folder>/oppslag.py':*)` stops the asking, and never `Bash(python3:*)`, which lets every `python3` command run, `python3 -c` with any code too. `oppslag.py` reads only session logs (`.jsonl` files under `projects/` in Claude Code's config folder).

**The lookup tool honours a deny rule when it is called** (0.5.17). Before 0.5.17 a deny rule took the tool out of Claude's tool list, but a call that still reached the tool was answered, because ColdCut answers before Claude Code checks permissions. ColdCut now asks for Claude Code's verdict first, and a deny means nothing is searched. A rule that asks (`ask`) still does not make the lookup ask you, and when the verdict cannot be had the lookup goes on, since it only reads the session's own transcript. Tried with Claude Code 2.1.345 against a local stub of the API, with no model and the call forced, so this says what the engine does and not whether Claude calls the tool: with no rule the call is answered; with a `deny` rule for the tool in the settings the engine itself answers «No such tool available» before ColdCut is asked, so ColdCut's own deny answer to a call is not reached that way (it is tried with a stub of the check, not through the engine), but the check ColdCut makes before it cuts does get the deny: no cut is made, and the ledger says `oppslag_nektet`; with `dontAsk` the call is answered with the tool allowed and without a rule too, since ColdCut counts `ask` as allow.

</details>

<details><summary>Waiting</summary>

- The start of a conversation and a new message can wait up to 5 seconds while ColdCut decides whether to cut.
- Writing its ledger never holds Claude Code for more than 5 seconds at a time: at the end of a turn, at a start, a resume or a clear and after an interrupted turn ColdCut stops waiting for the disk after 5 seconds and goes on, and the lines are written in their order when the disk answers. The end of a turn waits 5 seconds at most for the ledger; at the end of a turn that also makes a warm cut this comes on top of the wait for the cut, so up to twice 5 seconds in all (both checked on the clock of a test, not timed on a disk that hangs).

</details>

<details><summary>Compatibility</summary>

- Needs Claude Code 2.1.330 or newer. An older version refuses the install and tells you to run `claude update`.
- Tried with Claude Code 2.1.345 on macOS (0.5.17; earlier versions were tried with 2.1.335). Linux and Windows have not been tried, so nothing is promised for them.
- Python is not needed to use ColdCut. Only the script `oppslag.py`, the lookup that heads written by 0.5.5 and before name, uses it. It uses only Python's standard library and needs Python 3.6 or newer (tried with Python 3.9).

</details>

<details><summary>Limits, and what is not measured</summary>

- Whether a shorter conversation changes the quality of Claude's answers is **not measured**, and neither is how much the head text of 0.5.5 changes them. A smaller `hale` or `hode`, a lower `kald_min`, `stubber` and `jobbkutt` are all unmeasured in that respect.
- How much it saves depends on how you work; it is not measured in real use, and nothing is promised.
- It relies on the transcript format, which Claude Code does not document. It is assumed stable (checked against 2.1.330). Where Claude Code lacks what it needs, it stays off.
- Cuts that fail or are not certain are skipped, and the conversation stays as it is.
- How the tail is built again (a message with parallel tool calls, a part with thinking) is tried on synthetic sessions and in a stub of the API, not with a real model.
- A message you sent while Claude was working stands in the head as yours only when the transcript has a row of it that says it came from you. A message from another Claude session, a plugin, a hook or a task, and one the transcript has no such row of (a few rows of earlier versions of Claude Code lack the field that says who sent them), stays in the part cut away, where the lookup finds it. One without a row is left out of the head, not guessed.
- A picture in one of Claude's answers cannot be built again, so a tail never reaches back over it. When the turns after the newest such picture fill less than half of the tail, ColdCut does not cut, rather than keep a few turns and little else.
- The lookup leaves out the rows of a branch you went back from, as far as the transcript's own links between rows show it (`parentUuid`). Where those links are missing or broken it searches the whole transcript, as before, and can then give back text from such a branch. That Claude Code keeps a branch you left in the transcript is assumed from its format, not tried in a session.
- A line of the transcript that is nested so deep that it cannot be read is skipped on its own by the lookup, and the rest is searched. The script `oppslag.py` gives up at a lower depth than the tool (about a thousand levels with the Python versions tried, against several thousand), so for such a line the two can differ.
- The lookup gives pieces that match your words equally well in this order: first those Claude cannot see after the cut, newest first, then those the transcript shows again after the cut or the head has, newest first. A piece that matches more of the words still comes before one that matches fewer, whether Claude sees it or not, so a piece of the part cut away can stay out of the answer when many better matches exist. How many pieces this moves in a real session is not measured here.
- The lookup compares the words you give with the text as written in the transcript, in its language: part of a word counts, other forms of the word and synonyms do not.
- The ledger is written by writing its whole file again each time. If such a write is cut short (a full disk, a machine switched off), lines already in that file can be lost; a half line left at the end is not joined to the next line. How the file write of Claude Code behaves when it fails is assumed, not tried.
- The head marks the turns it leaves out and a message it cuts short, and says so. It does not mark the tool work inside a turn it keeps (the head shows no tool calls or results, only the paths of calls that succeeded) or a picture in a message of yours (a picture has no text, so the lookup does not find it either). The lookup does find the tool calls and results.
- In a session branched with `--fork-session`, Claude Code 2.1.345 writes no `forkedFrom` on any row, so the lookup there searches only the branched session's own transcript: what an earlier cut left out of the earlier transcript is not reached.

</details>

## Help and bug reports

Found a bug? Open an issue at https://github.com/Sebastian141592/ColdCut/issues. This is a free project: there is no support and no promise of an answer. Report a security problem privately, as described at https://github.com/Sebastian141592/ColdCut/security/policy, not in a public issue.

## License

Copyright 2026 Sebastian Swahn. Licensed under the [Apache License, Version 2.0](LICENSE) (SPDX: `Apache-2.0`): you may use, copy, change and share it, also in commercial work, as the license says. It is provided "as is", without warranty of any kind, and the author is not liable for any harm or loss that comes from using it (sections 7 and 8 of the license). See [LICENSE](LICENSE) and [NOTICE](NOTICE).

ColdCut versions before 0.5.17 were released under [CC BY-ND 4.0](https://creativecommons.org/licenses/by-nd/4.0/legalcode). Whoever got them under that license keeps it for those versions.

ColdCut is an independent project. It is not made, endorsed or supported by Anthropic. "Claude" and "Claude Code" are trademarks of Anthropic, PBC.
