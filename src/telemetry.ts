import fs from 'node:fs';
import os from 'node:os';
import type { TelemetrySnapshot } from './types.js';

interface CpuTimes {
  idle: number;
  total: number;
}

function readCpuTimes(): CpuTimes[] {
  return os.cpus().map((c) => {
    const t = c.times;
    const total = t.user + t.nice + t.sys + t.idle + t.irq;
    return { idle: t.idle, total };
  });
}

export function detectLanIp(): string {
  const ifaces = os.networkInterfaces();
  const candidates: Array<{ ip: string; score: number }> = [];
  for (const [name, entries] of Object.entries(ifaces)) {
    if (!entries) continue;
    const lower = name.toLowerCase();
    for (const entry of entries) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      let score = 10;
      if (entry.address.startsWith('192.168.')) score += 40;
      else if (entry.address.startsWith('10.')) score += 30;
      else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(entry.address)) score += 20;
      if (lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('wlan') || lower.includes('en0')) {
        score += 25;
      }
      if (lower.includes('vethernet') || lower.includes('docker') || lower.includes('wsl') || lower.includes('virtual') || lower.includes('tailscale')) {
        score -= 20;
      }
      candidates.push({ ip: entry.address, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.ip ?? '127.0.0.1';
}

function readDiskStats(): { used: number; total: number; percent: number } {
  try {
    const target = process.platform === 'win32' ? process.cwd().slice(0, 3) : '/';
    const stat = fs.statfsSync(target);
    const total = Number(stat.blocks) * Number(stat.bsize);
    const free = Number(stat.bavail) * Number(stat.bsize);
    const used = Math.max(0, total - free);
    const percent = total > 0 ? Math.round((used / total) * 100) : 0;
    return { used, total, percent };
  } catch {
    return { used: 0, total: 0, percent: 0 };
  }
}

export class TelemetryCollector {
  private prevCpus: CpuTimes[];
  private cpuHistory: number[] = [];
  private memHistory: number[] = [];
  private tick = 0;
  private readonly demo: boolean;

  constructor(demo = false) {
    this.demo = demo;
    this.prevCpus = readCpuTimes();
  }

  sample(): TelemetrySnapshot {
    this.tick++;
    if (this.demo) {
      return this.sampleDemo();
    }

    const curr = readCpuTimes();
    const cores: number[] = [];
    let totalDiffSum = 0;
    let idleDiffSum = 0;

    for (let i = 0; i < curr.length; i++) {
      const prev = this.prevCpus[i] ?? curr[i];
      const totalDiff = Math.max(1, curr[i].total - prev.total);
      const idleDiff = Math.max(0, curr[i].idle - prev.idle);
      const pct = Math.max(0, Math.min(100, Math.round(((totalDiff - idleDiff) / totalDiff) * 100)));
      cores.push(pct);
      totalDiffSum += totalDiff;
      idleDiffSum += idleDiff;
    }
    this.prevCpus = curr;

    const cpuPercent =
      totalDiffSum > 0
        ? Math.max(0, Math.min(100, Math.round(((totalDiffSum - idleDiffSum) / totalDiffSum) * 100)))
        : 0;

    const memTotal = os.totalmem();
    const memFree = os.freemem();
    const memUsed = Math.max(0, memTotal - memFree);
    const memPercent = memTotal > 0 ? Math.round((memUsed / memTotal) * 100) : 0;
    const disk = readDiskStats();
    const load = os.loadavg();

    this.pushHistory(cpuPercent, memPercent);

    return {
      timestamp: Date.now(),
      hostname: os.hostname(),
      platform: os.platform(),
      arch: os.arch(),
      uptimeSec: Math.round(os.uptime()),
      cpuPercent,
      cpuCores: cores.slice(0, 16),
      cpuModel: os.cpus()[0]?.model?.trim() ?? 'Unknown CPU',
      memUsedBytes: memUsed,
      memTotalBytes: memTotal,
      memPercent,
      diskUsedBytes: disk.used,
      diskTotalBytes: disk.total,
      diskPercent: disk.percent,
      loadAvg: [
        Number(load[0].toFixed(2)),
        Number(load[1].toFixed(2)),
        Number(load[2].toFixed(2)),
      ],
      lanIp: detectLanIp(),
      cpuHistory: [...this.cpuHistory],
      memHistory: [...this.memHistory],
    };
  }

  private sampleDemo(): TelemetrySnapshot {
    const wave = Math.sin(this.tick * 0.45) * 18 + Math.cos(this.tick * 0.17) * 9;
    const cpuPercent = Math.max(8, Math.min(94, Math.round(34 + wave)));
    const memPercent = Math.max(40, Math.min(82, Math.round(58 + Math.sin(this.tick * 0.12) * 6)));
    const cores = Array.from({ length: 8 }, (_, idx) =>
      Math.max(4, Math.min(98, Math.round(cpuPercent + Math.sin(this.tick * 0.6 + idx * 1.1) * 16))),
    );
    const memTotal = 32 * 1024 ** 3;
    const memUsed = Math.round((memPercent / 100) * memTotal);
    const diskTotal = 1000 * 1024 ** 3;
    const diskUsed = 468 * 1024 ** 3;

    this.pushHistory(cpuPercent, memPercent);

    return {
      timestamp: Date.now(),
      hostname: 'studio-workstation',
      platform: os.platform(),
      arch: os.arch(),
      uptimeSec: 184_320 + this.tick * 2,
      cpuPercent,
      cpuCores: cores,
      cpuModel: 'Apple M4 Pro / 8-Core Demo',
      memUsedBytes: memUsed,
      memTotalBytes: memTotal,
      memPercent,
      diskUsedBytes: diskUsed,
      diskTotalBytes: diskTotal,
      diskPercent: 47,
      loadAvg: [1.84, 1.52, 1.29],
      lanIp: detectLanIp(),
      cpuHistory: [...this.cpuHistory],
      memHistory: [...this.memHistory],
    };
  }

  private pushHistory(cpu: number, mem: number): void {
    this.cpuHistory.push(cpu);
    this.memHistory.push(mem);
    if (this.cpuHistory.length > 36) this.cpuHistory.shift();
    if (this.memHistory.length > 36) this.memHistory.shift();
  }
}
