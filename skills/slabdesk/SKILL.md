---
name: slabdesk
description: Configure a zero-install local hardware desk panel and AI coding agent notification HUD with SlabDesk for any phone, iPad, Android device, or Kindle.
---

# SlabDesk Agent Skill

Use this skill when the user wants to:
- Turn an old iPhone, iPad, Android phone, or Kindle into a local desk monitor or touch macro deck.
- Create or customize a `slabdesk.json` macro deck for the current repository.
- Wire a Claude Code / Codex completion hook so their desk phone chimes when long agent tasks finish or wait for approval.

## Quick Commands

1. **Launch immediately (zero config):**
   ```bash
   npx slabdesk
   ```
   Scan the terminal QR code with any phone or tablet camera on the same Wi-Fi network. For legacy Kindles, open the printed `/eink` URL.

2. **Initialize a project macro deck:**
   ```bash
   npx slabdesk init
   ```
   Edit `slabdesk.json` to add safe allowlisted project macros (tests, builds, linters, dev servers).

3. **Notify the desk panel from an agent hook:**
   ```bash
   npx slabdesk ping --agent "Claude Code" --title "Ready for review" --message "Unit tests are green"
   ```

## Security Rules

- Never place secrets, tokens, or destructive commands (`rm -rf`, `git push --force`) in `slabdesk.json` macros.
- SlabDesk runs strictly over local LAN with a per-session random pairing token and executes only macros explicitly declared in `slabdesk.json`.
