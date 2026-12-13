# Contributing

Coldcut is a one-person, open source project. Contributions are welcome, but please read this first.

**There is no support, and no promise of replies.** Issues and pull requests are read when time allows. A report or a pull request may get no answer, and a fix or a release date is never promised. The project takes no money: no sponsorship and no paid support.

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Reporting a bug

Open an issue (choose the bug report form): <https://github.com/Sebastian141592/ColdCut/issues>. It helps most if you say:

- which version of Coldcut you use (`claude plugin list` shows it),
- your Claude Code version (`claude --version`) and your operating system,
- which options you have set (`claude plugin configure dfo-coldcut@dfo-plugins` shows them),
- what you did, what you expected and what happened instead.

**Leave out anything private.** Do not paste secrets, tokens, keys, personal data, the text of your conversations or the plugin's data folder. If a log is needed, cut out the lines that matter and replace names and paths with made-up ones.

A problem that could affect someone's security is not reported in a public issue. Follow [SECURITY.md](SECURITY.md) instead.

## Asking for a change

Open an issue with the feature request form. Say what you are trying to do and what gets in the way. A small, concrete request has the best chance.

## Where to start

Looking for something small? Issues labelled [good first issue](https://github.com/Sebastian141592/ColdCut/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) are meant to be small and self-contained: a sentence in the documentation, a missing detail in a README, a report from an operating system the plugin has not been tried on (only macOS is), or a small fix. There may be none open, and nobody is promised that an idea is accepted. A change to what the plugin does or stores needs more care: see the rules for pull requests below.

## Sending a pull request

- Keep it small and about one thing. Say in the description what changes for the user and why.
- Say how you checked it: what you ran or tried, and what you saw. This repository does not include the plugin's test suite, so describe the steps instead of adding tests.
- Use made-up data in examples and in the steps to reproduce. Never add real transcripts, tool results or paths from your machine.
- A change that alters what Claude sees in a conversation, or what the plugin stores on disk, needs a clear reason, and the README of the plugin has to say it.
- There is no promise that a pull request is merged. If you want to keep your own version going, that is what the license is for (see below).

## License of your contribution

The project is licensed under the [Apache License, Version 2.0](LICENSE). Unless you say otherwise, any contribution you send in on purpose is licensed under the same terms, without extra conditions (section 5 of the license). You keep your copyright. There is no contributor license agreement to sign.

Only send in work that is yours to give: your own code, or code whose license allows it. Do not copy code you are not allowed to share.

## Your own version

You may change and share your own version, also in commercial work, as the license says. The name "Coldcut" is not licensed beyond section 6 of the license, so give a modified version a name of its own and say what you changed.
