import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { DevRadarSnapshot, PortStatus, RepoStatus } from './types.js';

const PORT_LABELS: Record<number, string> = {
  3000: 'Next / Express',
  3001: 'API / Dev',
  4000: 'GraphQL / Dev',
  4321: 'Astro',
  5173: 'Vite',
  5174: 'Vite Alt',
  5432: 'PostgreSQL',
  6379: 'Redis',
  8000: 'Python / Uvicorn',
  8080: 'HTTP Proxy',
  8787: 'Wrangler / Edge',
  11434: 'Ollama',
};

export function probeLocalPort(port: number, timeoutMs = 120): Promise<PortStatus> {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = net.createConnection({ host: '127.0.0.1', port });
    let settled = false;

    const finish = (open: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({
        port,
        label: PORT_LABELS[port] ?? `Port ${port}`,
        open,
        latencyMs: open ? Math.max(1, Date.now() - start) : undefined,
      });
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

function readGitRepoStatus(repoPath: string): RepoStatus | null {
  if (!fs.existsSync(repoPath)) return null;
  try {
    const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd: repoPath,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 1500,
    }).trim();

    const porcelain = execFileSync('git', ['status', '--porcelain'], {
      cwd: repoPath,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 1500,
    }).trim();

    const lastCommit = execFileSync('git', ['log', '-1', '--pretty=%s'], {
      cwd: repoPath,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 1500,
    }).trim();

    const dirtyCount = porcelain ? porcelain.split('\n').length : 0;
    return {
      name: path.basename(path.resolve(repoPath)),
      path: path.resolve(repoPath),
      branch,
      dirtyCount,
      lastCommit: lastCommit.slice(0, 64),
    };
  } catch {
    return null;
  }
}

export async function collectDevRadar(options: {
  ports: number[];
  repos: string[];
  demo?: boolean;
}): Promise<DevRadarSnapshot> {
  if (options.demo) {
    return {
      ports: [
        { port: 3000, label: 'Next / Express', open: true, latencyMs: 2 },
        { port: 5173, label: 'Vite', open: true, latencyMs: 1 },
        { port: 5432, label: 'PostgreSQL', open: true, latencyMs: 3 },
        { port: 6379, label: 'Redis', open: false },
        { port: 8000, label: 'Python / Uvicorn', open: false },
        { port: 11434, label: 'Ollama', open: true, latencyMs: 4 },
      ],
      repos: [
        {
          name: 'slabdesk',
          path: '~/projects/slabdesk',
          branch: 'main',
          dirtyCount: 2,
          lastCommit: 'feat(ui): add E-Ink Kindle mode and tactile audio',
        },
        {
          name: 'api-core',
          path: '~/projects/api-core',
          branch: 'feat/rate-limiter',
          dirtyCount: 0,
          lastCommit: 'test: cover sliding window edge cases',
        },
      ],
    };
  }

  const ports = await Promise.all(options.ports.map((p) => probeLocalPort(p)));
  const repos: RepoStatus[] = [];
  for (const repoPath of options.repos) {
    const status = readGitRepoStatus(repoPath);
    if (status) repos.push(status);
  }
  return { ports, repos };
}
