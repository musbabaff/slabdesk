import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { scanLocalAgents } from '../src/agents.js';
import { loadConfig } from '../src/config.js';
import { probeLocalPort } from '../src/devradar.js';
import { clearRegisteredWidgets, registerWidget } from '../src/macros.js';
import { startSlabDeskServer } from '../src/server.js';
import { TelemetryCollector } from '../src/telemetry.js';

afterEach(() => {
  clearRegisteredWidgets();
});

describe('slabdesk core collectors & server', () => {
  it('collects real OS telemetry and maintains bounded sparkline history', () => {
    const collector = new TelemetryCollector(false);
    const s1 = collector.sample();
    const s2 = collector.sample();
    assert.ok(s1.memTotalBytes > 0);
    assert.ok(s1.cpuCores.length > 0);
    assert.equal(s2.cpuHistory.length, 2);
    assert.ok(s2.cpuPercent >= 0 && s2.cpuPercent <= 100);
  });

  it('parses local Claude Code JSONL transcripts offline for token & cost telemetry', () => {
    const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'slabdesk-agent-'));
    try {
      const projDir = path.join(tmpHome, '.claude', 'projects', 'demo-app');
      fs.mkdirSync(projDir, { recursive: true });
      const logFile = path.join(projDir, 'session-1.jsonl');
      const lines = [
        JSON.stringify({
          message: {
            role: 'assistant',
            model: 'claude-sonnet-4-6',
            usage: { input_tokens: 12000, output_tokens: 3000, cache_read_input_tokens: 50000 },
          },
        }),
      ];
      fs.writeFileSync(logFile, `${lines.join('\n')}\n`, 'utf8');

      const found = scanLocalAgents({ homeDir: tmpHome });
      assert.equal(found.length, 1);
      assert.equal(found[0].agent, 'claude-code');
      assert.equal(found[0].status, 'waiting');
      assert.equal(found[0].model, 'claude-sonnet-4-6');
      assert.equal(found[0].tokensToday, 65000);
      assert.ok(found[0].estimatedUsdToday > 0);
    } finally {
      fs.rmSync(tmpHome, { recursive: true, force: true });
    }
  });

  it('detects an active local TCP port via Dev Radar', async () => {
    const dummy = net.createServer();
    await new Promise<void>((resolve) => dummy.listen(0, '127.0.0.1', () => resolve()));
    const addr = dummy.address() as net.AddressInfo;
    try {
      const status = await probeLocalPort(addr.port, 300);
      assert.equal(status.open, true);
      assert.equal(status.port, addr.port);
    } finally {
      await new Promise<void>((resolve) => dummy.close(() => resolve()));
    }
  });

  it('serves desk UI, zero-JS Kindle E-Ink mode, QR studio, custom widgets, macros, and agent pings', async () => {
    registerWidget({
      id: 'coffee-level',
      title: 'Espresso',
      collect: () => ({ id: 'coffee-level', title: 'Espresso', value: '94%', detail: 'Double shot' }),
    });

    const config = loadConfig(process.cwd(), { port: 0, demo: true, name: 'Test Rig' });
    const running = await startSlabDeskServer(config, { token: 'testtoken123', pin: '654321' });
    try {
      const base = `http://127.0.0.1:${running.port}`;

      const deskRes = await fetch(`${base}/?t=testtoken123`);
      assert.equal(deskRes.status, 200);
      const deskHtml = await deskRes.text();
      assert.ok(deskHtml.includes('SLABDESK'));
      assert.ok(deskHtml.includes('data-theme="dieter"'));

      const einkRes = await fetch(`${base}/eink?t=testtoken123`);
      assert.equal(einkRes.status, 200);
      const einkHtml = await einkRes.text();
      assert.ok(einkHtml.includes('http-equiv="refresh"'));
      assert.ok(!einkHtml.includes('<script'));

      const qrRes = await fetch(`${base}/qr.svg`);
      assert.equal(qrRes.status, 200);
      assert.ok((await qrRes.text()).startsWith('<svg '));

      const pingRes = await fetch(`${base}/api/agent-ping?t=testtoken123`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent: 'Claude Code', title: 'Tests Green', message: 'All 18 suites passed' }),
      });
      assert.equal(pingRes.status, 200);

      const snapRes = await fetch(`${base}/api/snapshot?t=testtoken123`);
      const snap = (await snapRes.json()) as { alerts: Array<{ title: string }>; customWidgets: Array<{ id: string }> };
      assert.equal(snap.alerts[0].title, 'Tests Green');
      assert.equal(snap.customWidgets[0].id, 'coffee-level');

      const macroRes = await fetch(`${base}/api/macro/git-status?t=testtoken123`, { method: 'POST' });
      assert.equal(macroRes.status, 200);
      const macroBody = (await macroRes.json()) as { ok: boolean; id: string };
      assert.equal(macroBody.ok, true);
      assert.equal(macroBody.id, 'git-status');

      const badMacro = await fetch(`${base}/api/macro/nonexistent?t=testtoken123`, { method: 'POST' });
      assert.equal(badMacro.status, 404);
    } finally {
      await running.close();
    }
  });
});
