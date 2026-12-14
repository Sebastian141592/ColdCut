# Security

This policy covers the plugin in this repository: ColdCut (`dfo-coldcut`).

## Reporting a vulnerability

Please report security problems privately through GitHub's **Private vulnerability reporting**:

1. Open the repository's **Security** tab.
2. Choose **Report a vulnerability**.
3. Describe what you found, which version of ColdCut it affects (`claude plugin list` shows the version), your Claude Code version (`claude --version`) and operating system, and the steps that show the problem.

Please do not open a public issue, pull request or discussion for a security problem, and do not report one by email. Use made-up data in your report: no real secrets, tokens, personal data or session logs.

## What to expect

This is a free project, maintained in spare time, with no paid support. There is no promise of a response time, a fix or a release date. Reports are read, and fixes are released as new versions in this repository when they are made. A report you send privately stays private until a fix is released or the report is closed.

## Supported versions

Only the newest version of ColdCut is supported. Fixes are not backported. To update:

```
claude plugin marketplace update dfo-plugins
claude plugin update dfo-coldcut@dfo-plugins
```

## What is in scope

Anything in the plugin's own code that could harm the user, their data or their machine. For example:

- reading or writing files outside what the README says
- secrets or personal data kept longer, or in more places, than the README says
- a way around Claude Code's permission rules
- text the plugin adds that could make Claude do something the user did not ask for
- a README claim about safety or privacy that the code does not keep

Problems in Claude Code itself go to Anthropic, not here.

## Checking what you installed

The plugin folder has a `MANIFEST` with the SHA-256 of every file. Claude Code keeps the installed copy in its plugin cache, by default `~/.claude/plugins/cache/dfo-plugins/dfo-coldcut/<version>/`. In that folder:

```
shasum -a 256 -c MANIFEST
```

Every line should end in `OK`.
