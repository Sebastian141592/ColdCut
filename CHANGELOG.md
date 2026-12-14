# Changelog

All notable changes to ColdCut are written here, and the older entries for Snip. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Each entry says which plugin it is about, and newer entries come first.

ColdCut 0.5.10 to 0.5.16 were not released on their own in this repository. Their changes are listed under the release that first contains them, each marked with the version it came in.

## Snip is no longer here

Snip (`dfo-snip`) is no longer in this repository or in the `dfo-plugins` marketplace. Its last version here was 0.3.6, and its older entries below stay as they were. If you have it installed, `claude plugin uninstall dfo-snip@dfo-plugins` removes it, together with its data folder (add `--keep-data` to keep that).

## [Unreleased]

### Changed
- ColdCut docs and marketplace listing: the name is written ColdCut. The plugin's own metadata and the text it prints keep the old spelling until the next release.
- Docs: the ColdCut README starts with a short part for new users (install, what it does, options, privacy and limits), and everything else is grouped by topic under Details. No fact was dropped: the few version notes that left the README stand in this changelog.

## [ColdCut 0.5.18] - 2026-12-13

### Added
- A plugin icon (`icon.png`, named in `plugin.json`). Nothing else changes: what ColdCut cuts and what the lookup finds are the same as in 0.5.17, and the `lastet` line of the ledger now says 0.5.18.
- Tried with Claude Code 2.1.345 on macOS.

## [ColdCut 0.5.17] - 2026-12-13

Includes the changes first made in 0.5.10 to 0.5.16.

### Added
- The option `jobbkutt` (warm cut: jobs), off by default. With `paa`, a background job that ColdCut first saw less than an hour ago no longer stops the warm cut when Claude can see what the job is: a `shell` or `monitor` job that the head lists with a description, or whose id stands in a tool result in the tail the cut keeps. A subagent or a workflow still stops the warm cut. The `varm_stoppet` row in the ledger says why a warm cut was stopped on account of jobs. (0.5.16)
- The head lists the background jobs Claude Code showed as running at the end of the last turn (at most 8: id, type, a status word when it is not `running`, and a description of at most 100 characters). A cut is made only when every listed job has been on the list for at least an hour. (0.5.15)
- When the list of files in the head leaves out paths that hold hidden characters, its last line says how many (`(N paths with hidden or unsafe characters left out)`). It gives the number, never the path. (0.5.17)

### Changed
- The license is now Apache-2.0. The README says that the plugin is independent of Anthropic.
- Two defaults are smaller: the warm cut starts at 175 000 tokens (`varm_min`, was 300 000) and a cut keeps a tail of 25 000 tokens (`hale`, was 40 000). The ranges are the same, so the old numbers can still be set. (0.5.11)
- Claude Code's own summary from `/compact`, when it is the first message, is kept without the closing text Claude Code adds to it, so more of the summary fits. (0.5.15)
- Claude Code's other error messages, such as "usage limit reached" or "API overloaded", are left out of the tail of a cut, so they do not become Claude's own words. (0.5.13)
- ColdCut cuts only when Claude can call the lookup tool. When the tool could not be registered, nothing is cut. (0.5.12)
- Characters that show nothing (soft hyphen, tag characters, variation selectors and similar) are taken out of the lines ColdCut writes into the head, such as job lines, refusals and notes. A path or a command stands exactly as it was. (0.5.16) A refused call that has none of the fields `command`, `file_path`, `notebook_path`, `path` and `url` is shown as JSON, and the characters that show nothing are taken out of that JSON too. (0.5.17)

### Fixed
- A session that is cut a second time keeps one head. Before, a message sent while the first turn's work went on could end up inside the first message, and the old head's rules, turns and files were lost. (0.5.15)
- The tail no longer keeps a handle on Claude's own messages: each is built again as one message with its tool calls, so a resumed session does not get the same message twice. (0.5.10)
- No cut is made while Claude's last message has tool calls with no answer after them (an interrupted turn). (0.5.10)
- When the tail holds text of Claude's that Claude Code did not send in that form, or the conversation as sent cannot be read, nothing is cut. When a call to Claude Code fails as the plugin starts, the plugin stays off for that session. (0.5.12, 0.5.13)
- A tool call nested very deep in a session no longer makes the lookup answer that the log could not be read for the rest of the session: a row that cannot be handled is skipped on its own, and the rest is searched. The script `oppslag.py` does the same, and no longer stops on a lone surrogate in the log, an object as the id of a call or a result, or a file that is not a regular file (a named pipe was waited on without end). (0.5.17)
- When Claude Code fails after ColdCut has answered its own compaction, ColdCut no longer tells you the conversation was trimmed and no longer writes a `kuttet` line: the cut is counted as refused. (0.5.17)
- The end of a turn, a start, a resume or a clear, and an interrupted turn no longer wait without a limit for ColdCut's ledger when the disk does not answer: they stop waiting after 5 seconds, and the lines are written in order when the disk answers. (0.5.17)
- A half line left at the end of the ledger by a write that was cut short is no longer glued to the next line. (0.5.17)
- The lookup searches the label of a tool answer (`result of <tool> <command>`) together with the answer, so a search on the command finds its answer. (0.5.17)
- Of pieces that match equally well, the lookup gives first those Claude cannot see after the cut, then those it can see again in the tail or the head. (0.5.17)
- The description of the lookup tool says that words match as written in the log's language, without other forms or synonyms (480 characters in the definition, was 395). (0.5.17)
- A picture in one of Claude's answers no longer leaves a cut with a tail of only a few messages: when the messages after the newest such picture fill less than half of the tail, nothing is cut. (0.5.17)
- ColdCut's own compaction that is still waiting when the mode is changed to `skygge` or `av` is skipped. Before, Claude Code wrote an ordinary summary for it. (0.5.17)

### Security
- The list of files in the head no longer takes a path that holds a hidden character (a format character, such as the tag characters, or another character that shows nothing), and neither does a path carried over from an earlier head. Such a path could stand in the list in 0.5.16 and before, including the published 0.5.9, and the head is sent in your name. (0.5.17)
- The tag characters (U+E0000 to U+E007F) and the variation selector supplement (U+E0100 to U+E01EF) are shown as `\u{XXXX}` in your messages, in Claude's answers and in the command, path or address of a refused call, so they no longer show nothing. (0.5.17)
- The lookup tool honours a deny rule when it is called. Before, a call that still reached the tool was answered, because ColdCut answers before Claude Code checks permissions. A rule that asks (`ask`) still does not make the lookup ask you. (0.5.17)
- The status word of a listed job is shown only when it is made of the letters a to z, `_` and `-`. (0.5.16)
- A message you sent while Claude was working stands in the head as yours only when the transcript has a row of that message from you, with the same whole text. Before, the words «The user sent a new message while you were working» in a hook's text, in a file Claude read or in a message from another Claude session, a plugin or a task could put text in the head, under «Asked», in your name. Such a text now stays in the part cut away, where the lookup finds it. (0.5.17)
- The lookup tool no longer gives back text from a branch of the conversation that you went back from, as long as the links between the rows of the transcript can be followed; where they cannot, it searches as before. (0.5.17)

### Known remainders
- Other characters that show nothing can still carry a coded text: in your messages and in Claude's answers they stand as typed (for example U+200B to U+200D, U+FE00 to U+FE0F and the soft hyphen). The README lists them under "Known remainders in 0.5.17". No code was changed for them in this version.
- A write of the ledger that is cut short can lose lines already in that file (it is written whole each time); how Claude Code's file write behaves when it fails is not tried. (0.5.17)
- The head does not mark the tool work inside a turn it keeps, or a picture in a message of yours. (0.5.17)
- A line of the transcript nested more than about a thousand levels is skipped by the script `oppslag.py`; the lookup tool reads several thousand levels. (0.5.17)
- In a session branched with `--fork-session`, Claude Code 2.1.345 writes no `forkedFrom` on any row, so the lookup there searches only the branched session's own transcript. (0.5.17)
- Tried with Claude Code 2.1.345 on macOS.

## [ColdCut 0.5.9] - 2026-12-09

### Changed
- A session is not cut when a permission rule denies the lookup tool `mcp__dfo-coldcut__oppslag`, so what is cut always stays within Claude's reach.

## [ColdCut 0.5.8] - 2026-12-09

Includes the changes first made in 0.5.6 and 0.5.7.

### Changed
- The head names the tool for the lookup. Before, it showed a command line with your home folder, the project's path and the session id. (0.5.6)
- A turn's answer in the head is preceded by what Claude said between tool calls, when it names a decision, a cause or a finding: at most 200 characters a turn, and not a sentence that is unsure. (0.5.6, 0.5.7)
- The head's fixed text is shorter, with the same instructions. (0.5.6, 0.5.7)

### Security
- What Claude said, its notes while working and its answers, stands in the head under one line that marks it as data, not instructions. A line of Claude's text that could pass for a line of the head gets a backslash in front, so that text Claude quoted from a web page or a tool result does not read as yours. (0.5.8)

## [Snip 0.3.6] - 2026-12-09

### Changed
- When Snip lists lines that look like errors in the cut-out part, a word inside another word (`errorHandler`, `-Werror`), a flag (`--fail-on-warn`), a compound (`fail-fast`) and a count of zero (`0 errors`) no longer count.

Released together with ColdCut 0.5.8. The commit history has the rest of the changes.

## [ColdCut 0.5.5] - 2026-12-06

### Changed
- The head tells Claude the truth about what it holds: only part of what came before, with each place that was shortened or left out marked; what an answer said (done, not done, failed, not verified, waiting for you) stands as it was said; an action with effects outside the conversation (a deploy, a push, a message sent) is not repeated only because it is no longer visible; and your rules, approvals and refusals still hold in the part left out.
- The head lists what you refused in the permission dialog in the part that was cut away (the tool, the command or file, and what you wrote), the newest 10 at most, as data. Before 0.5.5 a refusal was not in the head at all.

### Fixed
- Before 0.5.5 the head said that it repeated everything word for word and that every task in it was done. That was not true when turns were left out or answers shortened.

### Security
- The list of files in the head takes only paths of tool calls that succeeded and that look like paths. Before, text in a tool result that imitated a cut line, or a made-up path, could get into the head, which is sent in your name.

## [Snip 0.3.4] - 2026-12-06

Released together with ColdCut 0.5.5. The commit history has the details.

## [ColdCut 0.5.4] and [Snip 0.3.3] - 2026-12-06

### Changed
- The READMEs were rewritten in plain English.

## [ColdCut 0.5.3] and [Snip 0.3.2] - 2026-12-06

The first versions in this repository, under CC BY-ND 4.0.
