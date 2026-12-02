import fs from 'node:fs';
import path from 'node:path';
import type { MacroAction, SlabDeskConfig, ThemeId } from './types.js';

export const VALID_THEMES: readonly ThemeId[] = ['dieter', 'oled', 'eink', 'amber', 'cockpit', 'swiss'];

export const DEFAULT_PORTS = [3000, 4321, 5173, 5432, 6379, 8000, 8080, 11434];

export function defaultMacros(): MacroAction[] {
  return [
    {
      id: 'git-status',
      label: 'Git Status',
      sublabel: 'Short diff',
      icon: '⎇',
      color: 'accent',
      command: 'git status -sb',
    },
    {
      id: 'git-log',
      label: 'Recent Commits',
      sublabel: 'Last 5',
      icon: '◉',
      color: 'blue',
      command: 'git log -5 --oneline',
    },
    {
      id: 'node-version',
      label: 'Runtime Info',
      sublabel: 'Node & Git',
      icon: '⚡',
      color: 'green',
      command: 'node -v',
    },
    {
      id: 'disk-check',
      label: 'Workspace Files',
      sublabel: 'Top level',
      icon: '▤',
      color: 'neutral',
      command: process.platform === 'win32' ? 'dir /b' : 'ls -1',
    },
  ];
}

export function loadConfig(cwd = process.cwd(), overrides: Partial<SlabDeskConfig> = {}): SlabDeskConfig {
  const base: SlabDeskConfig = {
    name: path.basename(path.resolve(cwd)) || 'SlabDesk',
    theme: 'dieter',
    port: 4747,
    host: '0.0.0.0',
    pollIntervalMs: 1500,
    demo: false,
    portsToWatch: [...DEFAULT_PORTS],
    reposToWatch: [cwd],
    macros: defaultMacros(),
    widgets: ['telemetry', 'agents', 'radar', 'macros', 'pomodoro'],
  };

  const configPath = path.join(cwd, 'slabdesk.json');
  if (fs.existsSync(configPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<SlabDeskConfig>;
      if (typeof parsed.name === 'string' && parsed.name.trim()) base.name = parsed.name.trim();
      if (parsed.theme && VALID_THEMES.includes(parsed.theme)) base.theme = parsed.theme;
      if (typeof parsed.port === 'number' && parsed.port > 0 && parsed.port < 65536) base.port = parsed.port;
      if (typeof parsed.pollIntervalMs === 'number' && parsed.pollIntervalMs >= 500) {
        base.pollIntervalMs = parsed.pollIntervalMs;
      }
      if (Array.isArray(parsed.portsToWatch)) {
        base.portsToWatch = parsed.portsToWatch.filter((p) => Number.isInteger(p) && p > 0 && p < 65536);
      }
      if (Array.isArray(parsed.reposToWatch)) {
        base.reposToWatch = parsed.reposToWatch.filter((r): r is string => typeof r === 'string');
      }
      if (Array.isArray(parsed.macros)) {
        base.macros = parsed.macros.filter(
          (m): m is MacroAction =>
            Boolean(m && typeof m.id === 'string' && typeof m.label === 'string' && typeof m.command === 'string'),
        );
      }
      if (Array.isArray(parsed.widgets)) {
        base.widgets = parsed.widgets.filter((w): w is string => typeof w === 'string');
      }
    } catch {
      // Fall back safely to defaults on malformed JSON
    }
  }

  return {
    ...base,
    ...overrides,
    theme: overrides.theme && VALID_THEMES.includes(overrides.theme) ? overrides.theme : base.theme,
  };
}

export function createStarterConfig(cwd = process.cwd()): string {
  const target = path.join(cwd, 'slabdesk.json');
  const starter = {
    name: path.basename(path.resolve(cwd)) || 'My Dev Desk',
    theme: 'dieter',
    port: 4747,
    portsToWatch: DEFAULT_PORTS,
    reposToWatch: ['.'],
    macros: [
      {
        id: 'git-status',
        label: 'Git Status',
        sublabel: 'Working tree',
        icon: '⎇',
        color: 'accent',
        command: 'git status -sb',
      },
      {
        id: 'run-tests',
        label: 'Run Tests',
        sublabel: 'npm test',
        icon: '▶',
        color: 'green',
        command: 'npm test',
      },
      {
        id: 'git-log',
        label: 'Last 5 Commits',
        sublabel: 'History',
        icon: '◉',
        color: 'blue',
        command: 'git log -5 --oneline',
      },
      {
        id: 'git-pull',
        label: 'Git Pull',
        sublabel: 'Fast-forward',
        icon: '↓',
        color: 'amber',
        command: 'git pull --ff-only',
      },
    ],
  };
  fs.writeFileSync(target, `${JSON.stringify(starter, null, 2)}\n`, 'utf8');
  return target;
}
