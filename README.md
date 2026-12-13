<p align="center">
  <img src="bilder/coldcut-ikon.png" width="96" alt="Coldcut icon">
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="bilder/cut-banner.svg">
    <source media="(prefers-color-scheme: light)" srcset="bilder/cut-banner-lys.svg">
    <img src="bilder/cut-banner.svg" alt="Cut: Coldcut. Carry less. Keep it in reach.">
  </picture>
</p>

# Coldcut

*Carry less. Keep it in reach.*

**Coldcut shortens a long Claude Code session that has sat idle, so it costs less to continue, and what it cut stays within Claude's reach.**

<!-- Demo GIF (placeholder): add a short screen recording of Coldcut here, below the tagline. -->

[![license: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![latest release](https://img.shields.io/github/v/release/Sebastian141592/ColdCut?display_name=release)](https://github.com/Sebastian141592/ColdCut/releases)
[![Claude Code ≥ 2.1.330](https://img.shields.io/badge/Claude_Code-%E2%89%A5_2.1.330-informational)](#quick-start)
[![tested on macOS](https://img.shields.io/badge/tested_on-macOS-lightgrey)](#quick-start)
[![local: no model calls · no network code](https://img.shields.io/badge/local-no_model_calls_·_no_network_code-success)](#what-is-stored-and-where)

[Quick start](#quick-start) · [What it does](#what-it-does) · [Options](#change-an-option-later) · [Update](#update) · [Pin a version](#pin-a-version) · [Uninstall](#uninstall) · [Limits](#limits) · [Troubleshooting](#troubleshooting) · [Contributing](#contributing) · [License](#license)

## Quick start

Add the marketplace and install the plugin (it only **measures** until you switch it on, see below):

```
claude plugin marketplace add Sebastian141592/ColdCut
claude plugin install dfo-coldcut@dfo-plugins
```

To install it **switched on** instead, add `--config modus=kutt`:

```
claude plugin install dfo-coldcut@dfo-plugins --config modus=kutt
```

Restart Claude Code afterwards. Run the commands in a terminal. The plugin then works both in Claude Code in the terminal and in the Code tab of the Claude app, because both use the same `~/.claude` folder.

**Requirements:** Claude Code 2.1.330 or newer. Check with `claude --version`, and run `claude update` if it is older (an older version refuses the install and tells you to run `claude update`). The plugin is developed and tested on macOS; other operating systems are not tested.

| Plugin | Measures only until you set | Switched on with |
|---|---|---|
| Coldcut | `modus` = `skygge` (shadow: measure only) | `modus` = `kutt` (cut) |

The values are Norwegian words: `av` is off, `skygge` is shadow (measure only, change nothing), `paa` is on and `kutt` is cut. The plugin's README lists every option.

## What it does

When a session has sat idle and its cache has expired, Coldcut shortens the conversation before the next message, so it costs less to continue. Runs on your machine without a model call, and cut parts can be looked up again. It contains no network code. Free means free: there is no price, no paid version, no license key and no paid support.

| Plugin | What it does | Within Claude's reach through |
|---|---|---|
| [Coldcut](plugins/dfo-coldcut) | When a session has sat idle and its cache has expired, Coldcut shortens the conversation before the next message, so it costs less to continue. | `mcp__dfo-coldcut__oppslag` |

The plugin id (`dfo-coldcut`) and the marketplace name (`dfo-plugins`) are just names. The repository also held a second plugin, Snip, which is no longer here: see [Snip is no longer here](#snip-is-no-longer-here).

<img src="bilder/coldcut.svg" alt="Coldcut" width="640">

**Coldcut.** When a session has sat idle until its prompt cache has expired, the whole conversation is written to the cache again at the next message. Coldcut uses that moment to shorten it: it keeps a short head and the newest messages word for word, and the rest stays in the transcript file, where Claude can search it with the plugin's own tool, `mcp__dfo-coldcut__oppslag`. It works locally, without a model call, only when everything it needs is known, and at most once per pause. It does not cut a session where that tool is denied, so what it cuts always stays within Claude's reach. You can keep one project from ever being cut by putting an empty file named `.dfo-coldcut-av` in its folder.

<!-- Screenshots (placeholder): add one or two screenshots here, next to the animation above. -->

## Change an option later

`claude plugin configure dfo-coldcut@dfo-plugins` lists the plugin's options and shows which are unset. To save a value:

```
echo '{"modus":"kutt"}' | claude plugin configure dfo-coldcut@dfo-plugins --values-stdin
```

Every value is written as text, in quotes, also a number: `{"slakk":"3"}` is saved, while `{"slakk":3}` is refused with "The input on stdin isn't a JSON object of strings". A word that is not allowed is refused, with a message that says which words are. A number outside its range is saved, but Coldcut counts it as the default (see the plugin's README). Restart Claude Code for a change to apply.

## Update

```
claude plugin marketplace update dfo-plugins
claude plugin update dfo-coldcut@dfo-plugins
```

Restart Claude Code to apply the update. Your options and the plugin's data folder are kept. What changed in each version is in [CHANGELOG.md](CHANGELOG.md).

### Upgrading from an earlier version

Run the two commands under «Update» above, then restart Claude Code. Tried from 0.5.9: your options and your data folder are kept, and a session that 0.5.9 had cut is cut again by 0.5.17 with one head.

- **The repository was renamed from `Token-plugins` to `ColdCut`.** If you added the marketplace under the old name, leave it: GitHub forwards the old address, and `marketplace update` and `plugin update` still work (tried against a forwarded address on a local copy, not against GitHub itself). Do not run `claude plugin marketplace add Sebastian141592/ColdCut` on top of it: Claude Code refuses («its source doesn't match») and changes nothing.
- **Two defaults changed in 0.5.11**, and they apply to you only if you never set them: `hale` is 25 000 (was 40 000) and `varm_min` is 175 000 (was 300 000). A cut keeps less of the newest messages word for word. To keep the old numbers: `echo '{"hale":"40000","varm_min":"300000"}' | claude plugin configure dfo-coldcut@dfo-plugins --values-stdin`. The new option `jobbkutt` starts unset, which means off.
- **Snip and Toolshed are no longer in this marketplace.** If you installed them, `claude plugin list` shows them as «failed to load» after the update, and they do nothing, without a message in your sessions. Remove them with `claude plugin uninstall dfo-snip@dfo-plugins` and `claude plugin uninstall dfo-toolshed@dfo-plugins`. Uninstalling Snip also deletes the tool results it saved.
- **Do not run `claude plugin marketplace remove` to fix an update.** It uninstalls the plugins from that marketplace and deletes their options and data. Run `marketplace update` again instead.
- Needs Claude Code 2.1.330 or newer; with an older one the update is skipped and says so.

**Going back** (an update cannot go to an older version). Uninstall with `--keep-data`, remove the marketplace, add it again at the release you want, and install with your options (`--keep-data` keeps the data folder, not the options):

```
claude plugin uninstall dfo-coldcut@dfo-plugins --keep-data
claude plugin marketplace remove dfo-plugins
claude plugin marketplace add Sebastian141592/ColdCut#dfo-coldcut--v0.5.9
claude plugin install dfo-coldcut@dfo-plugins --config modus=kutt
```

Tried from 0.5.17 back to 0.5.9: the data folder was kept, and 0.5.9 cut the session again with one head. Not tried: an update while a session is open.

## Pin a version

If you, or your company, want to decide when a new version arrives, add the marketplace at a release instead of at the newest files. Tags exist for 0.5.9 and for every release from 0.5.17 on, named `<plugin id>--v<version>`, for example `dfo-coldcut--v0.5.18`. A tag points to the files of that release. Add `#` and the tag to the marketplace source:

```
claude plugin marketplace add Sebastian141592/ColdCut#dfo-coldcut--v0.5.18
```

Claude Code then reads the marketplace, and so the plugin, as it was at that tag. A marketplace that you add yourself is not updated by itself in the background, so nothing changes until you run an update command.

A tag can be moved by whoever owns the repository. To fix the marketplace to one commit, use the full commit hash (40 characters) as `ref`, in your Claude Code settings (for a company, in its managed settings):

```json
{
  "extraKnownMarketplaces": {
    "dfo-plugins": {
      "source": { "source": "github", "repo": "Sebastian141592/ColdCut", "ref": "<the full 40-character commit hash>" }
    }
  }
}
```

Start Claude Code once so the marketplace is added from your settings, then run `claude plugin install dfo-coldcut@dfo-plugins`.

There is no signature on the releases. The tag, the commit hash and the plugin's `MANIFEST` (see [SECURITY.md](SECURITY.md)) let you check that you got the files you reviewed, but they do not show who made them. Claude Code's documentation on [marketplace sources](https://code.claude.com/docs/en/plugins/marketplace-reference) describes `ref`.

## Uninstall

```
claude plugin uninstall dfo-coldcut@dfo-plugins
claude plugin marketplace remove dfo-plugins
```

This also removes the plugin's data folder (see below). Add `--keep-data` to the uninstall command to keep it. The last command removes the marketplace you added. Claude Code keeps a copy of every version you have installed in its plugin cache (`plugins/cache/dfo-plugins/`, under your Claude config folder), also after you uninstall and remove the marketplace; delete that folder if you want it gone. The plugin's README lists what else Claude Code leaves behind (its own logs) and how to delete it.

## Snip is no longer here

This repository used to hold a second plugin, Snip (`dfo-snip`, last version 0.3.6). It is no longer in this repository or in the `dfo-plugins` marketplace. If you have it installed, you can remove it with:

```
claude plugin uninstall dfo-snip@dfo-plugins
```

This also removes its data folder, which holds the whole tool results it saved when it cut them out of a conversation. Add `--keep-data` to keep that folder. As for Coldcut, Claude Code keeps a copy of the installed version in its plugin cache.

## What is stored, and where

Everything stays on your machine, in the plugin's data folder under your Claude config folder (`plugins/data/`, by default `~/.claude/plugins/data/`). Nothing is stored inside your projects.

Coldcut keeps a ledger of numbers, fixed words (token counts, times, the reason for a decision) and session ids, never message text, names or paths. The plugin's README has the details: who can read the files, backups, and what stays behind after uninstall.

## Limits

- The plugin does not promise savings. How much it saves depends on how you work, and a shorter conversation changes what Claude has in front of it. Installed as it is, it only measures: it writes down what it would have cut and changes nothing.
- It relies on Claude Code's transcript format and plugin interface, which can change. Where Claude Code lacks what the plugin needs, the plugin stays off.

## Troubleshooting

- **"Run `claude update`" when installing.** Your Claude Code is older than 2.1.330. Run `claude update`, then install again.
- **Nothing seems to happen.** Installed as it is, the plugin only measures. Switch it on (see Quick start), then restart Claude Code. `claude plugin configure dfo-coldcut@dfo-plugins` shows what is set.
- **An update does not change the version.** Run `claude plugin marketplace update dfo-plugins` first, then `claude plugin update dfo-coldcut@dfo-plugins`, then restart (newer Claude Code versions may not need the first step). `claude plugin list` shows the installed version.
- **The plugin does not seem to run.** Check that it is enabled in `claude plugin list`, or run `claude plugin enable dfo-coldcut@dfo-plugins`.

## Contributing

This is a one-person, open source project, and contributions are welcome under the same license (Apache-2.0). There is **no support**, and no promise of replies, fixes, release dates or that a pull request is answered or merged. The project takes no money: no sponsorship, no paid support. [CONTRIBUTING.md](CONTRIBUTING.md) says what to include in a report, how to send a change and what to leave out (anything private). The [Code of Conduct](CODE_OF_CONDUCT.md) applies.

- [Report a bug](https://github.com/Sebastian141592/ColdCut/issues/new?template=bug_report.yml) or [suggest a change](https://github.com/Sebastian141592/ColdCut/issues/new?template=feature_request.yml) with the issue forms, or look through the [GitHub issues](https://github.com/Sebastian141592/ColdCut/issues).
- Looking for a small place to start? See the issues labelled [good first issue](https://github.com/Sebastian141592/ColdCut/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22). There may be none open.
- A problem that could affect someone's security: [SECURITY.md](SECURITY.md). Report it privately, not in a public issue.
- Sending a pull request: start from the [pull request template](.github/pull_request_template.md).

## Not affiliated with Anthropic

Coldcut is an independent project. It is not made, endorsed or supported by Anthropic. "Claude" and "Claude Code" are trademarks of Anthropic, PBC.

## License

Copyright 2026 Sebastian Swahn. Licensed under the [Apache License, Version 2.0](LICENSE) (SPDX: `Apache-2.0`): you may use, copy, change and share the plugin, also in commercial work, as the license says. It is provided "as is", without warranty of any kind, and the author is not liable for any harm or loss that comes from using it (sections 7 and 8 of the license). See [LICENSE](LICENSE) and [NOTICE](NOTICE).

Coldcut versions before 0.5.17, and all versions of Snip (up to and including 0.3.6), were released under [CC BY-ND 4.0](https://creativecommons.org/licenses/by-nd/4.0/legalcode). Whoever got them under that license keeps it for those versions.

## Names and trademarks

Coldcut is the name of this plugin. It is not claimed as a registered trademark. Other, unrelated products and companies use the same or similar names, and this plugin is not affiliated with them. In particular, the Coldcut name here has no connection to the music duo Coldcut or to other companies with similar names.

The Apache License (section 6) does not grant permission to use the names, trademarks or logos of the licensor, except for reasonable and customary use in describing the origin of the work. If you publish a modified version, give it a name of its own and say what you changed.
