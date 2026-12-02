import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AgentSessionSummary } from './types.js';

const ACTIVE_WINDOW_MS = 90_000;
const START_OF_DAY_MS = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

function safeReadDir(dir: string): fs.Dirent[] {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

function collectRecentJsonl(rootDir: string, maxFiles = 24, maxDepth = 3): Array<{ file: string; mtimeMs: number }> {
  const results: Array<{ file: string; mtimeMs: number }> = [];
  const walk = (dir: string, depth: number) => {
    if (depth > maxDepth) return;
    for (const entry of safeReadDir(dir)) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
      } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
        try {
          const st = fs.statSync(full);
          results.push({ file: full, mtimeMs: st.mtimeMs });
        } catch {
          // ignore unreadable files
        }
      }
    }
  };
  walk(rootDir, 0);
  results.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return results.slice(0, maxFiles);
}

function tailText(filePath: string, maxBytes = 65_536): string {
  try {
    const st = fs.statSync(filePath);
    const size = st.size;
    if (size <= maxBytes) return fs.readFileSync(filePath, 'utf8');
    const fd = fs.openSync(filePath, 'r');
    try {
      const buf = Buffer.alloc(maxBytes);
      fs.readSync(fd, buf, 0, maxBytes, size - maxBytes);
      return buf.toString('utf8');
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return '';
  }
}

function parseUsageFromJsonl(text: string): {
  tokens: number;
  usd: number;
  model?: string;
  lastRole?: string;
} {
  let tokens = 0;
  let usd = 0;
  let model: string | undefined;
  let lastRole: string | undefined;

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line.startsWith('{') || !line.endsWith('}')) continue;
    try {
      const obj = JSON.parse(line) as Record<string, unknown>;
      const msg = (obj.message ?? obj) as Record<string, unknown>;
      if (typeof msg.role === 'string') lastRole = msg.role;
      if (typeof msg.model === 'string') model = msg.model;
      const usage = (msg.usage ?? obj.usage) as Record<string, unknown> | undefined;
      if (usage && typeof usage === 'object') {
        const input = Number(usage.input_tokens ?? usage.prompt_tokens ?? 0) || 0;
        const output = Number(usage.output_tokens ?? usage.completion_tokens ?? 0) || 0;
        const cacheRead = Number(usage.cache_read_input_tokens ?? 0) || 0;
        const cacheCreate = Number(usage.cache_creation_input_tokens ?? 0) || 0;
        tokens += input + output + cacheRead + cacheCreate;
        // Blended conservative estimate per 1M tokens (Sonnet/Opus/Codex midpoints)
        usd += (input * 3 + output * 15 + cacheRead * 0.3 + cacheCreate * 3.75) / 1_000_000;
      }
    } catch {
      // skip partial lines at tail boundary
    }
  }
  return { tokens, usd, model, lastRole };
}

function scanJsonlAgent(
  homeDir: string,
  agent: AgentSessionSummary['agent'],
  label: string,
  relDir: string,
  fallbackExistsDir: string,
): AgentSessionSummary | null {
  const root = path.join(homeDir, relDir);
  const existsRoot = fs.existsSync(root);
  const existsFallback = fs.existsSync(path.join(homeDir, fallbackExistsDir));
  if (!existsRoot && !existsFallback) return null;

  const todayStart = START_OF_DAY_MS();
  const files = existsRoot ? collectRecentJsonl(root, 16, 3) : [];
  const todayFiles = files.filter((f) => f.mtimeMs >= todayStart);

  let tokensToday = 0;
  let usdToday = 0;
  let latestModel: string | undefined;
  let latestRole: string | undefined;

  for (let i = 0; i < todayFiles.length; i++) {
    const parsed = parseUsageFromJsonl(tailText(todayFiles[i].file));
    tokensToday += parsed.tokens;
    usdToday += parsed.usd;
    if (i === 0) {
      latestModel = parsed.model;
      latestRole = parsed.lastRole;
    }
  }

  const latest = files[0];
  const now = Date.now();
  let status: AgentSessionSummary['status'] = 'detected';
  if (latest) {
    const age = now - latest.mtimeMs;
    if (age <= ACTIVE_WINDOW_MS) {
      status = latestRole === 'assistant' ? 'waiting' : 'active';
    } else {
      status = 'idle';
    }
  }

  const project = latest ? path.basename(path.dirname(latest.file)).slice(-28) : undefined;

  return {
    agent,
    label,
    status,
    project,
    model: latestModel,
    tokensToday,
    estimatedUsdToday: Number(usdToday.toFixed(2)),
    lastActiveAt: latest?.mtimeMs,
    sessionsToday: todayFiles.length,
  };
}

export function scanLocalAgents(options: { demo?: boolean; homeDir?: string } = {}): AgentSessionSummary[] {
  if (options.demo) {
    const now = Date.now();
    return [
      {
        agent: 'claude-code',
        label: 'Claude Code',
        status: 'active',
        project: 'slabdesk',
        model: 'claude-opus-4-6',
        tokensToday: 1_284_500,
        estimatedUsdToday: 4.62,
        lastActiveAt: now - 12_000,
        sessionsToday: 4,
      },
      {
        agent: 'codex',
        label: 'Codex CLI',
        status: 'waiting',
        project: 'api-gateway',
        model: 'gpt-5.3-codex',
        tokensToday: 412_900,
        estimatedUsdToday: 1.48,
        lastActiveAt: now - 48_000,
        sessionsToday: 2,
      },
      {
        agent: 'antigravity',
        label: 'Antigravity',
        status: 'idle',
        project: 'web-dashboard',
        model: 'gemini-3-pro',
        tokensToday: 295_000,
        estimatedUsdToday: 0.94,
        lastActiveAt: now - 920_000,
        sessionsToday: 1,
      },
    ];
  }

  const home = options.homeDir ?? os.homedir();
  const found: AgentSessionSummary[] = [];

  const claude = scanJsonlAgent(home, 'claude-code', 'Claude Code', path.join('.claude', 'projects'), '.claude');
  if (claude) found.push(claude);

  const codex = scanJsonlAgent(home, 'codex', 'Codex CLI', path.join('.codex', 'sessions'), '.codex');
  if (codex) found.push(codex);

  const agy = scanJsonlAgent(
    home,
    'antigravity',
    'Antigravity',
    path.join('.gemini', 'antigravity', 'brain'),
    path.join('.gemini', 'antigravity'),
  );
  if (agy) found.push(agy);

  if (fs.existsSync(path.join(home, '.cursor'))) {
    found.push({
      agent: 'cursor',
      label: 'Cursor',
      status: 'detected',
      tokensToday: 0,
      estimatedUsdToday: 0,
      sessionsToday: 0,
    });
  }

  if (fs.existsSync(path.join(home, '.opencode'))) {
    found.push({
      agent: 'opencode',
      label: 'OpenCode',
      status: 'detected',
      tokensToday: 0,
      estimatedUsdToday: 0,
      sessionsToday: 0,
    });
  }

  return found;
}
