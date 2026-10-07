---
name: helm
description: Run Helm model discovery and task-specific benchmarks with safe JSON CLI output; provide recommendations from real evidence.
disable-model-invocation: true
---

# Helm for Claude Code

You are a prompt-based skill, not a native Claude Code UI extension. `/helm` cannot create a custom `/btw` overlay.

Use the installed Helm CLI `helm-eval` in **noninteractive `--json` mode** with normal host permissions. First run `helm-eval doctor --json` and/or `helm-eval models --json`. If unavailable, explain installation. For task request `$ARGUMENTS`, use `helm-eval ask` to select curated suites; if appropriate and authorized run a bounded benchmark. Present evidence, test count and limitations; never fabricate. Do not start the interactive Ink application through a non-PTY command tool. To open the full interactive TUI, instruct the user to launch `helm-eval` in a real terminal.
