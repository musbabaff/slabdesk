# Contributing to slabdesk

Thank you for your interest in contributing to **slabdesk**!

## Great First Contributions

- **Community widgets:** Self-contained zero-dependency collectors (Docker containers, Ollama active models, GitHub PR counts, Pomodoro stats, Weather, Home Assistant).
- **New hardware themes:** Crisp CSS theme presets in `src/ui.ts` that work smoothly on mobile Safari, Chrome, and low-power devices.
- **Additional AI agent log parsers:** Offline readers in `src/agents.ts` for Aider, Cline, Roo Code, Windsurf, Zed, or Goose.

## Development Setup

```bash
git clone https://github.com/musbabaff/slabdesk.git
cd slabdesk
pnpm install
pnpm verify
```

Launch a local preview with simulated telemetry:

```bash
node dist/cli.js --demo
```

## Guidelines

1. Keep **zero runtime dependencies** (`dependencies` in `package.json` stays empty).
2. Write unit tests in `test/` using `node:test` and `node:assert/strict`.
3. Never accept arbitrary shell commands over HTTP; macros must remain strictly allowlisted from local config.
4. Ensure `pnpm verify` passes cleanly before opening a PR.
