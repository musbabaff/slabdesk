import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { scanLocalAgents } from './agents.js';
import { collectDevRadar } from './devradar.js';
import { collectCustomWidgets, executeMacro } from './macros.js';
import { renderQrSvg } from './qr.js';
import { detectLanIp, TelemetryCollector } from './telemetry.js';
import type { AgentAlert, DeskSnapshot, MacroRunResult, SlabDeskConfig } from './types.js';
import { renderDeskHtml, renderEinkHtml, renderManifest, renderStudioHtml } from './ui.js';

export interface RunningSlabDesk {
  server: http.Server;
  port: number;
  lanIp: string;
  token: string;
  pin: string;
  pairUrl: string;
  einkUrl: string;
  studioUrl: string;
  close: () => Promise<void>;
  pushAlert: (alert: Omit<AgentAlert, 'id' | 'timestamp'>) => AgentAlert;
  getSnapshot: () => Promise<DeskSnapshot>;
}

function safeTokenMatch(provided: string, expected: string): boolean {
  if (!provided || provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
}

function readJsonBody(req: http.IncomingMessage, maxBytes = 64 * 1024): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>);
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

export async function startSlabDeskServer(
  config: SlabDeskConfig,
  options: { token?: string; pin?: string; cwd?: string } = {},
): Promise<RunningSlabDesk> {
  const token = options.token ?? crypto.randomBytes(12).toString('hex');
  const pin = options.pin ?? String(crypto.randomInt(100_000, 999_999));
  const collector = new TelemetryCollector(config.demo);
  const alerts: AgentAlert[] = [];
  let lastMacroResult: MacroRunResult | undefined;
  const sseClients = new Set<http.ServerResponse>();

  const buildSnapshot = async (): Promise<DeskSnapshot> => {
    const telemetry = collector.sample();
    const [radar, customWidgets] = await Promise.all([
      collectDevRadar({
        ports: config.portsToWatch,
        repos: config.reposToWatch,
        demo: config.demo,
      }),
      collectCustomWidgets(),
    ]);
    const agents = scanLocalAgents({ demo: config.demo });
    return {
      version: '0.1.0',
      demo: config.demo,
      theme: config.theme,
      deskName: config.name,
      telemetry,
      agents,
      alerts: alerts.slice(0, 5),
      radar,
      macros: config.macros.map(({ id, label, sublabel, icon, color }) => ({
        id,
        label,
        sublabel,
        icon,
        color,
      })),
      customWidgets,
      lastMacroResult,
    };
  };

  let latestSnapshot = await buildSnapshot();

  const broadcast = (snap: DeskSnapshot) => {
    const payload = `data: ${JSON.stringify(snap)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(payload);
      } catch {
        sseClients.delete(res);
      }
    }
  };

  const pollTimer = setInterval(async () => {
    if (sseClients.size === 0) return;
    try {
      latestSnapshot = await buildSnapshot();
      broadcast(latestSnapshot);
    } catch {
      // ignore transient sampling error
    }
  }, config.pollIntervalMs);
  pollTimer.unref();

  const pushAlert = (input: Omit<AgentAlert, 'id' | 'timestamp'>): AgentAlert => {
    const entry: AgentAlert = {
      id: crypto.randomBytes(6).toString('hex'),
      timestamp: Date.now(),
      ...input,
    };
    alerts.unshift(entry);
    if (alerts.length > 10) alerts.length = 10;
    latestSnapshot = { ...latestSnapshot, alerts: alerts.slice(0, 5) };
    broadcast(latestSnapshot);
    return entry;
  };

  const lanIp = detectLanIp();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const reqToken =
      url.searchParams.get('t') ??
      url.searchParams.get('token') ??
      String(req.headers['x-slabdesk-token'] ?? '');
    const isLocalhost =
      req.socket.remoteAddress === '127.0.0.1' ||
      req.socket.remoteAddress === '::1' ||
      req.socket.remoteAddress === '::ffff:127.0.0.1';
    const isAuthed = safeTokenMatch(reqToken, token) || safeTokenMatch(reqToken, pin);

    if (url.pathname === '/manifest.webmanifest') {
      res.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8' });
      res.end(renderManifest(config.name));
      return;
    }

    if (url.pathname === '/studio') {
      if (!isLocalhost && !isAuthed) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Pairing studio is only accessible from localhost or with a valid pairing token.');
        return;
      }
      const boundPort = (server.address() as AddressInfo).port;
      const pairUrl = `http://${lanIp}:${boundPort}/?t=${token}`;
      const einkUrl = `http://${lanIp}:${boundPort}/eink?t=${token}`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        renderStudioHtml({
          deskName: config.name,
          pairUrl,
          einkUrl,
          pin,
          qrSvg: renderQrSvg(pairUrl),
        }),
      );
      return;
    }

    if (url.pathname === '/qr.svg') {
      if (!isLocalhost && !isAuthed) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      const boundPort = (server.address() as AddressInfo).port;
      const pairUrl = `http://${lanIp}:${boundPort}/?t=${token}`;
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
      res.end(renderQrSvg(pairUrl));
      return;
    }

    // All interactive & API endpoints require the session pairing token (or localhost)
    if (!isAuthed && !isLocalhost) {
      res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;background:#111;color:#fff;display:grid;place-items:center;min-height:100vh;padding:20px;text-align:center;"><div><h2>SlabDesk Pairing Required</h2><p>Scan the QR code in your terminal or enter your 6-digit PIN:</p><form method="GET" action="/"><input name="t" inputmode="numeric" placeholder="6-digit PIN" style="font-size:20px;padding:10px;border-radius:8px;border:1px solid #444;background:#222;color:#fff;text-align:center;width:180px;"/><br/><button style="margin-top:12px;padding:10px 20px;border-radius:8px;border:0;background:#ff4d00;color:#fff;font-weight:700;">Pair Device</button></form></div></body>`,
      );
      return;
    }

    const effectiveToken = isAuthed ? reqToken : token;

    if (url.pathname === '/' && req.method === 'GET') {
      latestSnapshot = await buildSnapshot();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(renderDeskHtml({ initialSnapshot: latestSnapshot, token: effectiveToken }));
      return;
    }

    if (url.pathname === '/eink' && req.method === 'GET') {
      latestSnapshot = await buildSnapshot();
      const refresh = Math.max(10, Math.min(300, Number(url.searchParams.get('refresh') ?? 30) || 30));
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(renderEinkHtml(latestSnapshot, effectiveToken, refresh));
      return;
    }

    if (url.pathname === '/api/snapshot' && req.method === 'GET') {
      latestSnapshot = await buildSnapshot();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(latestSnapshot));
      return;
    }

    if (url.pathname === '/api/stream' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(`data: ${JSON.stringify(latestSnapshot)}\n\n`);
      sseClients.add(res);
      req.on('close', () => {
        sseClients.delete(res);
      });
      return;
    }

    if (url.pathname.startsWith('/api/macro/') && req.method === 'POST') {
      const id = decodeURIComponent(url.pathname.slice('/api/macro/'.length));
      const action = config.macros.find((m) => m.id === id);
      if (!action) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: `Unknown macro "${id}"` }));
        return;
      }
      const result = await executeMacro(action, { demo: config.demo, defaultCwd: options.cwd });
      lastMacroResult = result;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(result));
      return;
    }

    if (url.pathname === '/api/agent-ping' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const alert = pushAlert({
          agent: typeof body.agent === 'string' && body.agent ? body.agent : 'AI Agent',
          title: typeof body.title === 'string' && body.title ? body.title : 'Ready for review',
          message: typeof body.message === 'string' ? body.message : 'Your coding agent finished its task.',
          level:
            body.level === 'info' || body.level === 'attention' || body.level === 'success' || body.level === 'error'
              ? body.level
              : 'attention',
        });
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, alert }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Bad request' }));
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, config.host, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  const boundPort = (server.address() as AddressInfo).port;
  const pairUrl = `http://${lanIp}:${boundPort}/?t=${token}`;
  const einkUrl = `http://${lanIp}:${boundPort}/eink?t=${token}`;
  const studioUrl = `http://127.0.0.1:${boundPort}/studio`;

  return {
    server,
    port: boundPort,
    lanIp,
    token,
    pin,
    pairUrl,
    einkUrl,
    studioUrl,
    pushAlert,
    getSnapshot: buildSnapshot,
    close: async () => {
      clearInterval(pollTimer);
      for (const client of sseClients) client.end();
      sseClients.clear();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
