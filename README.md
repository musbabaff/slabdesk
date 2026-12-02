<p align="center">
  <img src="./assets/banner.svg" alt="slabdesk — Zero-install hardware desk panel and AI coding agent HUD" width="100%"/>
</p>

<p align="center">
  <a href="https://musbabaff.github.io/slabdesk/"><strong>Live Interactive Demo</strong></a> ·
  <a href="https://github.com/musbabaff/slabdesk/actions/workflows/ci.yml"><img src="https://github.com/musbabaff/slabdesk/actions/workflows/ci.yml/badge.svg" alt="CI"/></a>
  <a href="https://www.npmjs.com/package/slabdesk"><img src="https://img.shields.io/npm/v/slabdesk?color=ff4d00" alt="npm version"/></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License"/></a>
  <img src="https://img.shields.io/badge/dependencies-0-22c55e" alt="Zero Dependencies"/>
</p>

# slabdesk

**Turn any old iPhone, iPad, Android phone, or Kindle into a tactile hardware desk panel and AI coding agent HUD over local Wi-Fi — in one command.**

- **Zero app install** — no App Store, no Android APK, no ADB, no `.NET` agent.
- **Zero cloud, zero accounts** — stays 100% on your local LAN with a per-session random pairing token and 6-digit PIN.
- **Zero runtime dependencies** — includes a built-in ISO/IEC 18004 QR code encoder, SSE telemetry stream, and zero-JS Kindle E-Ink renderer.
- **Works everywhere** — old iOS Safari, iPadOS, Android Chrome, legacy Kindle Paperwhite (`/eink`), or a spare monitor.

---

## Quick Start

```bash
npx slabdesk
```

1. A scannable **QR code** prints directly in your terminal.
2. Point any old **iPhone, iPad, or Android** camera at it (same Wi-Fi).
3. Tap **Add to Home Screen** (optional) and enable **WakeLock** / **Fullscreen**.

Want to preview everything instantly without connecting a repo?

```bash
npx slabdesk --demo --theme dieter
```

---

## Why slabdesk?

| Capability | Traditional Desk Panels | `slabdesk` |
|---|---|---|
| Mobile client install | Android APK + ADB USB setup | **None** — scan QR in Safari / Chrome / Kindle |
| Old iPhone / iPad support | Often unsupported | **Full PWA + WakeLock + OLED burn-in shift** |
| Legacy Kindle / E-Ink support | None | **Dedicated `/eink` zero-JS monochrome mode** |
| AI coding agent HUD | Manual plugins | **Auto-reads local Claude Code, Codex, Antigravity, Cursor & hook chimes** |
| Runtime dependencies | Heavy native SDKs | **0 dependencies** (`npx slabdesk`) |

---

## Features

- **Real-Time OS Telemetry:** Per-core CPU equalizer bars, rolling SVG sparkline, RAM, disk usage, load average, and uptime across Windows, macOS, and Linux.
- **AI Coding Agent HUD:** Offline reader for local Claude Code (`~/.claude/projects`), Codex CLI (`~/.codex/sessions`), Antigravity, Cursor, and OpenCode — tracks today's token burn, estimated USD spend, and active/waiting state.
- **Agent Finish Chime (`slabdesk ping`):** Wire a Claude Code `Stop` or `Notification` hook so your desk phone chimes and flashes the moment a long task finishes or needs approval.
- **Local Dev Radar:** Fast parallel probe for common localhost ports (`:3000`, `:4321`, `:5173`, `:5432`, `:6379`, `:8000`, `:8080`, `:11434`) plus live Git branch & dirty-file status.
- **Tactile Macro Pad Deck:** Physical keycap-style pads with optional Web Audio switch clicks that execute **only** commands explicitly allowlisted in your local `slabdesk.json`.
- **6 Iconic Hardware Themes:** `dieter` (Braun / Teenage Engineering), `oled` (pitch black with 60s anti-burn-in drift), `eink` (1-bit Kindle paper), `amber` (retro CRT), `cockpit` (aviation HUD), and `swiss` (minimal studio).

---

## Architecture

```mermaid
flowchart LR
  A["npx slabdesk (Local PC)"] --> B["ISO 18004 QR Encoder"]
  A --> C["Telemetry + AI Agent HUD + Dev Radar"]
  A --> D["Allowlisted Macro Runner"]
  B --> E["iPhone / iPad / Android PWA (SSE)"]
  B --> F["Legacy Kindle (/eink Zero-JS)"]
  C --> E
  C --> F
  E -->|"POST /api/macro/:id (PIN Token)"| D
  G["Claude Code / Codex Hook"] -->|"slabdesk ping"| A
```

---

## Configuration (`slabdesk.json`)

Generate a starter deck in any repository:

```bash
npx slabdesk init
```

```json
{
  "name": "My Dev Desk",
  "theme": "dieter",
  "port": 4747,
  "portsToWatch": [3000, 5173, 5432, 6379, 11434],
  "reposToWatch": ["."],
  "macros": [
    {
      "id": "run-tests",
      "label": "Run Tests",
      "sublabel": "pnpm test",
      "icon": "▶",
      "color": "green",
      "command": "pnpm test"
    }
  ]
}
```

### Wire a Claude Code Completion Chime

Add a command hook that calls:

```bash
npx slabdesk ping --agent "Claude Code" --title "Ready for review" --message "Task finished"
```

### Install as an Agent Skill

```bash
npx skills add musbabaff/slabdesk
```

---

## Build a Custom Community Widget (10-Minute PR!)

`slabdesk` exposes a clean zero-dependency Widget Plugin API:

```ts
import { loadConfig, registerWidget, startSlabDeskServer } from 'slabdesk';

registerWidget({
  id: 'ci-status',
  title: 'Main CI',
  collect: async () => ({
    id: 'ci-status',
    title: 'Main CI',
    value: 'PASS',
    detail: 'All 4 checks green',
    status: 'ok',
  }),
});

await startSlabDeskServer(loadConfig());
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) and our [`good first issue`](https://github.com/musbabaff/slabdesk/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) list for community widget ideas (Docker, Ollama GPU, Spotify, GitHub PR queue, Weather, Home Assistant).

---

## Security Model

- Generates a fresh random pairing token (`crypto.randomBytes(12)`) and 6-digit PIN on every launch and validates with `crypto.timingSafeEqual`.
- Never accepts arbitrary shell strings over HTTP — `POST /api/macro/:id` can only invoke macros explicitly declared in your local `slabdesk.json`.
- Zero telemetry, zero analytics, zero outbound network calls.

---

## License

MIT © [Mustafa Babayev](https://github.com/musbabaff)
