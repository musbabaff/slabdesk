#!/usr/bin/env node
import { createStarterConfig, loadConfig, VALID_THEMES } from './config.js';
import { renderQrTerminal } from './qr.js';
import { startSlabDeskServer } from './server.js';
import type { ThemeId } from './types.js';

function printHelp(): void {
  console.log(`
slabdesk — Zero-install hardware desk panel & AI coding agent HUD
Turn any old iPhone, iPad, Android, or Kindle into a live local deck.

USAGE
  slabdesk [start] [options]     Start local server and print pairing QR code
  slabdesk init                  Create a starter slabdesk.json macro deck
  slabdesk qr <text>             Render a scannable QR code in your terminal
  slabdesk ping [options]        Send an alert chime to a running SlabDesk

OPTIONS
  --port <num>                   Port to listen on (default: 4747)
  --theme <id>                   Theme: ${VALID_THEMES.join(', ')}
  --demo                         Run with realistic simulated telemetry & AI agents
  --name <title>                 Desk title shown on the panel
  --help, -h                     Show this help message
  --version, -v                  Show version

EXAMPLES
  npx slabdesk
  npx slabdesk --theme oled --port 4747
  npx slabdesk --demo --theme dieter
  npx slabdesk init
  npx slabdesk ping --agent "Claude Code" --title "Build Green" --message "All 42 tests passed"
`);
}

function getArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return undefined;
  return args[idx + 1];
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    printHelp();
    return;
  }
  if (args.includes('--version') || args.includes('-v')) {
    console.log('0.1.0');
    return;
  }

  const cmd = args[0] && !args[0].startsWith('-') ? args[0] : 'start';

  if (cmd === 'init') {
    const file = createStarterConfig(process.cwd());
    console.log(`Created ${file}`);
    console.log('Run "npx slabdesk" and scan the QR code from your phone, iPad, or Kindle.');
    return;
  }

  if (cmd === 'qr') {
    const text = args.slice(1).join(' ').trim();
    if (!text) {
      console.error('Usage: slabdesk qr <url-or-text>');
      process.exitCode = 1;
      return;
    }
    console.log(renderQrTerminal(text));
    return;
  }

  if (cmd === 'ping') {
    const port = Number(getArg(args, '--port') ?? 4747);
    const token = getArg(args, '--token') ?? '';
    const agent = getArg(args, '--agent') ?? 'Claude Code';
    const title = getArg(args, '--title') ?? 'Ready for review';
    const message = getArg(args, '--message') ?? 'Your agent finished its task.';
    const url = `http://127.0.0.1:${port}/api/agent-ping${token ? `?t=${encodeURIComponent(token)}` : ''}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agent, title, message, level: 'attention' }),
    });
    if (!res.ok) {
      console.error(`Failed to ping SlabDesk on port ${port} (HTTP ${res.status})`);
      process.exitCode = 1;
      return;
    }
    console.log(`Chime delivered to SlabDesk on port ${port}.`);
    return;
  }

  const portArg = getArg(args, '--port');
  const themeArg = getArg(args, '--theme') as ThemeId | undefined;
  const nameArg = getArg(args, '--name');
  const demo = args.includes('--demo');

  if (themeArg && !VALID_THEMES.includes(themeArg)) {
    console.error(`Unknown theme "${themeArg}". Available: ${VALID_THEMES.join(', ')}`);
    process.exitCode = 1;
    return;
  }

  const config = loadConfig(process.cwd(), {
    ...(portArg ? { port: Number(portArg) } : {}),
    ...(themeArg ? { theme: themeArg } : {}),
    ...(nameArg ? { name: nameArg } : {}),
    demo,
  });

  const running = await startSlabDeskServer(config);

  console.log('');
  console.log('  SLABDESK // Zero-Install Hardware Desk Panel');
  console.log('  ──────────────────────────────────────────────────────────');
  console.log('');
  console.log(
    renderQrTerminal(running.pairUrl)
      .split('\n')
      .map((line) => `  ${line}`)
      .join('\n'),
  );
  console.log('');
  console.log(`  Phone / iPad / Android : ${running.pairUrl}`);
  console.log(`  Kindle / E-Ink Mode    : ${running.einkUrl}`);
  console.log(`  Desktop Pair Studio    : ${running.studioUrl}`);
  console.log(`  6-Digit Pairing PIN    : ${running.pin}`);
  console.log(`  Theme                  : ${config.theme}${config.demo ? ' (demo mode)' : ''}`);
  console.log('');
  console.log('  Press Ctrl+C to stop.');

  const shutdown = async () => {
    await running.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
